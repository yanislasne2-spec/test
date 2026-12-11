// Liaisons entre appareils : la manette téléphone et le Duo en ligne.
// Un serveur public (PeerJS) met les appareils en relation. On tente ensuite une liaison directe
// (WebRTC, la plus rapide), mais beaucoup de réseaux la bloquent (4G, certaines box, Wi-Fi public…) :
// dans ce cas les messages passent par ce même serveur de connexion. Ça marche partout.
export const ID_PREFIX = "kayakeaubeme-v1-";
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O ni 1/I : facile à recopier
export const newCode = (n = 5) => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => ALPHA[v % ALPHA.length]).join("");
export const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

// PeerJS n'est chargé qu'au premier besoin
let loading = null;
export function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  return loading ||= new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = new URL("../vendor/peerjs.min.js", import.meta.url).href;
    s.onload = () => window.Peer ? ok(window.Peer) : ko(new Error("PeerJS indisponible"));
    s.onerror = () => { loading = null; ko(new Error("le module de connexion n'a pas pu être chargé")); };
    document.head.appendChild(s);
  });
}
// serveur de mise en relation : le serveur public de PeerJS, ou ?peer=hote:port (serveur local, tests)
export function peerOptions() {
  const q = new URLSearchParams(location.search).get("peer");
  if (q) { const [host, port] = q.split(":"); return { host, port: +port || 9000, path: "/", secure: false, debug: 0, config: { iceServers: [] } }; }
  return { debug: 0 };
}
export const peerQuery = () => { const q = new URLSearchParams(location.search).get("peer"); return q ? "?peer=" + encodeURIComponent(q) : ""; };

const ERRORS = {
  "peer-unavailable": "Partie introuvable : vérifie le code.",
  "network": "Impossible de joindre le serveur de connexion. Vérifie ta connexion Internet.",
  "server-error": "Le serveur de connexion ne répond pas. Réessaie dans un instant.",
  "socket-error": "Impossible de joindre le serveur de connexion. Vérifie ta connexion Internet.",
  "browser-incompatible": "Ton navigateur ne gère pas les connexions directes (WebRTC).",
  "unavailable-id": "Ce code est déjà pris.",
  "full": "Cette partie est déjà complète.",
};
export const netError = e => ERRORS[e?.type] || String(e?.message || e || "erreur de connexion");

export function openPeer(id) {
  return loadPeer().then(Peer => new Promise((ok, ko) => {
    const p = id ? new Peer(id, peerOptions()) : new Peer(peerOptions());
    const to = setTimeout(() => { p.destroy(); ko(Object.assign(new Error("Le serveur de connexion ne répond pas."), { type: "server-error" })); }, 15000);
    const fail = e => { clearTimeout(to); p.destroy(); ko(e); };
    p.once("open", () => { clearTimeout(to); p.off("error", fail); p.on("error", () => { }); ok(p); });
    p.once("error", fail);
  }));
}
async function openWithCode(kind, n) {
  for (let k = 0; ; k++) {
    const code = newCode(n);
    try { const peer = await openPeer(ID_PREFIX + kind + "-" + code); return { peer, code }; }
    catch (e) { if (e?.type !== "unavailable-id" || k >= 3) throw e; }
  }
}
// si le lien avec le serveur de mise en relation tombe, on le rétablit (les liaisons déjà ouvertes continuent)
export function keepAlive(peer) {
  peer.on("disconnected", () => { setTimeout(() => { if (!peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch { } }, 1500); });
}

// ---------- relais par le serveur de connexion ----------
// Le serveur PeerJS transmet d'un appareil à l'autre les « candidats » de connexion WebRTC.
// On glisse nos messages dans un candidat (vide) bien formé : le serveur public contrôle la forme
// des messages et coupe un appareil qui envoie autre chose, ou un message trop gros (> 4 Ko environ).
// PeerJS met de côté ce candidat d'une connexion inconnue : on l'efface aussitôt lu.
const RELAY_CID = "kr_relay", CHUNK = 1800;
let chunkId = 0;
function relayRaw(peer, dst, m) { peer.socket.send({ type: "CANDIDATE", dst, payload: { candidate: { candidate: "", sdpMid: "0", sdpMLineIndex: 0 }, type: "data", connectionId: RELAY_CID, kr: 1, m } }); }
export function relaySend(peer, dst, m) {
  try {
    if (!peer || peer.destroyed) return;
    const s = JSON.stringify(m);
    if (s.length <= CHUNK) return relayRaw(peer, dst, m);
    const c = ++chunkId, n = Math.ceil(s.length / CHUNK); // gros message : en morceaux, recollés à l'arrivée
    for (let i = 0; i < n; i++) relayRaw(peer, dst, { t: "_c", c, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
  } catch { }
}
export function onRelay(peer, fn) {
  const parts = new Map();
  peer.socket.on("message", d => {
    if (!d || d.type !== "CANDIDATE" || !d.payload?.kr) return;
    peer._lostMessages?.delete?.(RELAY_CID);
    const m = d.payload.m, src = d.src;
    if (!src || !m || typeof m !== "object") return;
    if (m.t !== "_c") return fn(src, m);
    const k = src + "/" + m.c, a = parts.get(k) || [];
    a[m.i] = m.d; parts.set(k, a);
    if (a.filter(x => x != null).length < m.n) return;
    parts.delete(k);
    try { fn(src, JSON.parse(a.join(""))); } catch { }
  });
}
// l'erreur « appareil introuvable » concerne-t-elle cet appareil ?
export const aboutPeer = (e, id) => e?.type === "peer-unavailable" && String(e.message || "").includes(id);

const now = () => performance.now();
const STALE = new Set(["st", "s"]); // états complets : un vieux message arrivé en retard est jeté
// Canal vers un autre appareil : liaison directe si elle est ouverte, sinon le relais.
// Chaque message est numéroté (q) : en passant d'un chemin à l'autre, rien ne se mélange.
export class Chan {
  constructor(peer, rid, h = {}) { this.peer = peer; this.rid = rid; this.h = h; this.dc = null; this.q = 0; this.rq = 0; this.seen = now(); this.sentAt = 0; }
  attach(dc) {
    if (this.dc && this.dc !== dc) try { this.dc.close(); } catch { }
    this.dc = dc;
    dc.on("data", m => { if (this.dc === dc && m && typeof m === "object") this.recv(m); });
    dc.on("close", () => { if (this.dc === dc) { this.dc = null; this.h.onDirect?.(false); } });
    dc.on("error", () => { });
    this.h.onDirect?.(true);
  }
  get direct() { return !!this.dc?.open; }
  recv(m) {
    this.seen = now();
    if (m.t === "p") return;
    if (m.t === "hi") this.rq = m.q || 0; // nouvelle session : on repart de son numéro
    else if (STALE.has(m.t) && m.q != null && m.q <= this.rq) return;
    if (m.q > this.rq) this.rq = m.q;
    this.h.onMsg?.(m);
  }
  send(m) {
    m = { ...m, q: ++this.q }; this.sentAt = now();
    if (this.dc?.open) try { this.dc.send(m); return; } catch { }
    relaySend(this.peer, this.rid, m);
  }
  ping() { if (now() - this.sentAt > 1500) this.send({ t: "p" }); }
  close() { const dc = this.dc; this.dc = null; this.h = {}; try { dc?.close(); } catch { } }
}
const refuse = c => { try { c.send({ t: "full" }); } catch { } setTimeout(() => { try { c.close(); } catch { } }, 300); };

// ---------- entrées venues d'ailleurs ----------
// état des boutons + appuis brefs : un tap entre deux images n'est jamais perdu
export const KEYS = ["sl", "sr", "fwd", "back", "sprint", "hit", "pow"];
export class RemoteInput {
  constructor() { this.clear(); }
  // q : numéro du message, pour ignorer un appui arrivé après son relâchement
  set(k, v, q) {
    if (!KEYS.includes(k)) return;
    if (q != null) { if (q < (this.q[k] || 0)) return; this.q[k] = q; }
    v = v ? 1 : 0; if (v && !this.s[k]) this.tap[k] = 1; this.s[k] = v;
  }
  read() { const o = {}; for (const k of KEYS) o[k] = (this.s[k] || this.tap[k]) ? 1 : 0; this.tap = {}; return o; }
  clear() { this.s = {}; this.tap = {}; this.q = {}; }
}
export const PADS = [new RemoteInput(), new RemoteInput()]; // manettes téléphone : joueur 1, joueur 2
export const PARTNER = new RemoteInput();                    // le coéquipier du Duo en ligne

// ---------- manettes téléphone (côté écran) ----------
// Le téléphone dit bonjour par le relais (instantané), et tente en même temps la liaison directe.
export class PadHub {
  constructor(h = {}) { this.h = h; this.conns = []; this.peer = null; this.code = null; this.iv = 0; }
  async start() {
    if (this.peer && !this.peer.destroyed) return this.code;
    const { peer, code } = await openWithCode("pad", 4);
    this.peer = peer; this.code = code; keepAlive(peer);
    peer.on("connection", c => c.on("open", () => {
      const e = this.find(c.peer) || this.join(c.peer, String(c.metadata?.id || ""));
      if (e) e.ch.attach(c); else refuse(c);
    }));
    onRelay(peer, (src, m) => this.relayed(src, m));
    clearInterval(this.iv); this.iv = setInterval(() => this.sweep(), 1000);
    return code;
  }
  url() { return new URL("manette.html" + peerQuery() + "#" + this.code, location.href).href; }
  find(rid) { return this.conns.find(e => e.rid === rid); }
  // un téléphone qui revient reprend sa place ; sinon, première place libre
  join(rid, id) {
    const prev = id && this.conns.find(x => x.id === id);
    if (prev) this.drop(prev, true);
    const used = new Set(this.conns.map(x => x.slot));
    const slot = prev ? prev.slot : [0, 1].find(s => !used.has(s));
    if (slot == null) { relaySend(this.peer, rid, { t: "full" }); return null; }
    const e = { rid, id, slot, name: "", ch: null };
    e.ch = new Chan(this.peer, rid, { onMsg: m => this.onData(e, m), onDirect: () => this.h.onChange?.() });
    this.conns.push(e); PADS[slot].clear();
    e.ch.send({ t: "hi", slot });
    this.h.onChange?.();
    return e;
  }
  relayed(src, m) {
    let e = this.find(src);
    if (m.t === "hello") { if (e) e.ch.send({ t: "hi", slot: e.slot }); else e = this.join(src, String(m.id || "")); }
    if (e) e.ch.recv(m);
    else if (m.t !== "hello" && m.t !== "bye") relaySend(this.peer, src, { t: "who" }); // je ne te connais plus : redis bonjour
  }
  onData(e, m) {
    if (m.t === "k") PADS[e.slot].set(m.k, m.v, m.q);
    else if (m.t === "a") this.h.onAction?.(String(m.a), e.slot);
    else if (m.t === "bye") this.drop(e);
    else if ((m.t === "name" || m.t === "hello") && m.name) { e.name = String(m.name).slice(0, 18); this.h.onChange?.(); }
  }
  // un téléphone silencieux depuis 10 s est parti (écran verrouillé, onglet fermé…)
  sweep() { const t = now(), stall = t - (this.lastSweep || t); this.lastSweep = t; for (const e of [...this.conns]) { if (stall > 2500) e.ch.seen = Math.max(e.ch.seen, t - 1000); if (t - e.ch.seen > 10000) this.drop(e); else e.ch.ping(); } }
  drop(e, quiet) {
    if (!this.conns.includes(e)) return;
    e.ch.close(); PADS[e.slot].clear(); this.conns = this.conns.filter(x => x !== e);
    if (!quiet) this.h.onChange?.();
  }
  send(slot, m) { for (const e of this.conns) if (e.slot === slot) e.ch.send(m); }
  get count() { return this.conns.length; }
  stop() { clearInterval(this.iv); this.conns.forEach(e => e.ch.close()); this.conns = []; PADS.forEach(p => p.clear()); this.peer?.destroy(); this.peer = null; }
}

// ---------- Duo en ligne : une liaison entre deux PC ----------
export class DuoLink {
  constructor(h = {}) { this.h = h; this.peer = null; this.ch = null; this.live = false; this.code = null; this.role = null; this.iv = 0; this.wait = null; this.buf = []; }
  async host() {
    const { peer, code } = await openWithCode("duo", 5);
    this.peer = peer; this.code = code; this.role = "host"; keepAlive(peer);
    peer.on("connection", c => c.on("open", () => {
      if (this.ch?.rid === c.peer) this.ch.attach(c);
      else if (this.ch) refuse(c);
      else this.welcome(c.peer, c);
    }));
    onRelay(peer, (src, m) => {
      if (this.ch?.rid === src) { if (m.t === "join") this.ch.send({ t: "welcome" }); else this.ch.recv(m); }
      else if (m.t === "join") this.ch ? relaySend(peer, src, { t: "full" }) : this.welcome(src);
    });
    peer.on("error", e => { if (this.ch && aboutPeer(e, this.ch.rid)) this.dead(); });
    this.watch();
    return code;
  }
  welcome(rid, dc) {
    this.ch = new Chan(this.peer, rid, { onMsg: m => this.got(m) });
    if (dc) this.ch.attach(dc);
    this.live = true; this.ch.send({ t: "welcome" });
    this.h.onOpen?.();
  }
  async join(code) {
    const peer = this.peer = await openPeer(null); this.role = "guest"; this.code = code; keepAlive(peer);
    const rid = ID_PREFIX + "duo-" + code, ch = this.ch = new Chan(peer, rid, { onMsg: m => this.got(m) });
    onRelay(peer, (src, m) => { if (src === rid && this.ch === ch) ch.recv(m); });
    peer.on("error", e => { if (aboutPeer(e, rid)) this.wait ? this.wait(e) : this.dead(); });
    await new Promise((ok, ko) => {
      const knock = () => ch.send({ t: "join" });
      const iv = setInterval(knock, 2000);
      const to = setTimeout(() => this.wait?.(Object.assign(new Error("Partie introuvable : vérifie le code."), { type: "peer-unavailable" })), 15000);
      this.wait = e => { clearInterval(iv); clearTimeout(to); this.wait = null; e ? ko(e) : ok(); };
      knock(); this.tryDirect(rid);
    });
    this.live = true; this.watch(); this.h.onOpen?.();
    const b = this.buf; this.buf = []; b.forEach(m => this.h.onData?.(m));
  }
  // liaison directe tentée en parallèle : si elle s'ouvre, elle prend le relais du relais
  tryDirect(rid) {
    try {
      const dc = this.peer.connect(rid, { reliable: true, serialization: "json" });
      dc.on("open", () => { if (this.ch?.rid === rid) this.ch.attach(dc); else dc.close(); });
      dc.on("error", () => { });
    } catch { }
  }
  got(m) {
    if (m.t === "welcome") return this.wait?.();
    if (m.t === "full") return this.wait?.(Object.assign(new Error("Cette partie est déjà complète."), { type: "full" }));
    if (m.t === "join") return;
    if (this.wait) { this.buf.push(m); return; }
    this.h.onData?.(m);
  }
  // l'autre PC ne répond plus (onglet fermé, réseau coupé) : fin du duo
  watch() {
    clearInterval(this.iv);
    // si c'est nous qui étions figés (chargement d'une course, onglet en veille), on ne compte pas ce temps contre l'autre
    let last = now();
    this.iv = setInterval(() => { const c = this.ch, t = now(), stall = t - last; last = t; if (!c || !this.live) return; if (stall > 2500) c.seen = Math.max(c.seen, t - 1000); if (t - c.seen > 20000) this.dead(); else c.ping(); }, 1000);
  }
  dead() {
    if (!this.ch || !this.live) return;
    const c = this.ch; this.ch = null; this.live = false; c.close(); PARTNER.clear();
    this.h.onClose?.();
  }
  url() { return new URL(location.pathname + peerQuery() + "#duo=" + this.code, location.href).href; }
  get open() { return this.live && !!this.ch; }
  get direct() { return !!this.ch?.direct; }
  send(m) { if (this.live) this.ch?.send(m); }
  close() {
    clearInterval(this.iv); this.wait?.(new Error("annulé"));
    const c = this.ch; this.ch = null; this.live = false; this.h = {}; c?.close();
    this.peer?.destroy(); this.peer = null; PARTNER.clear();
  }
}

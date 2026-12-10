// Liaisons pair-à-pair (WebRTC via PeerJS) : la manette téléphone et le Duo en ligne.
// Pas de serveur de jeu : un serveur public met seulement les deux appareils en relation,
// ensuite tout passe directement d'un appareil à l'autre.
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
};
export const netError = e => ERRORS[e?.type] || String(e?.message || e || "erreur de connexion");

export function openPeer(id) {
  return loadPeer().then(Peer => new Promise((ok, ko) => {
    const p = id ? new Peer(id, peerOptions()) : new Peer(peerOptions());
    const to = setTimeout(() => { p.destroy(); ko(Object.assign(new Error("Le serveur de connexion ne répond pas."), { type: "server-error" })); }, 15000);
    p.once("open", () => { clearTimeout(to); ok(p); });
    p.once("error", e => { clearTimeout(to); p.destroy(); ko(e); });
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

// ---------- entrées venues d'ailleurs ----------
// état des boutons + appuis brefs : un tap entre deux images n'est jamais perdu
export const KEYS = ["sl", "sr", "fwd", "back", "sprint", "hit", "pow"];
export class RemoteInput {
  constructor() { this.s = {}; this.tap = {}; }
  set(k, v) { if (!KEYS.includes(k)) return; v = v ? 1 : 0; if (v && !this.s[k]) this.tap[k] = 1; this.s[k] = v; }
  read() { const o = {}; for (const k of KEYS) o[k] = (this.s[k] || this.tap[k]) ? 1 : 0; this.tap = {}; return o; }
  clear() { this.s = {}; this.tap = {}; }
}
export const PADS = [new RemoteInput(), new RemoteInput()]; // manettes téléphone : joueur 1, joueur 2
export const PARTNER = new RemoteInput();                    // le coéquipier du Duo en ligne

// ---------- manettes téléphone (côté écran) ----------
export class PadHub {
  constructor(h = {}) { this.h = h; this.conns = []; this.peer = null; this.code = null; }
  async start() {
    if (this.peer && !this.peer.destroyed) return this.code;
    const { peer, code } = await openWithCode("pad", 4);
    this.peer = peer; this.code = code; keepAlive(peer);
    peer.on("connection", c => this.accept(c));
    return code;
  }
  url() { return new URL("manette.html" + peerQuery() + "#" + this.code, location.href).href; }
  accept(c) {
    c.on("open", () => {
      // un téléphone qui se reconnecte reprend sa place ; sinon, première place libre
      const prev = this.conns.find(x => x.id === c.metadata?.id);
      if (prev) { try { prev.c.close(); } catch { } this.conns = this.conns.filter(x => x !== prev); }
      const used = new Set(this.conns.map(x => x.slot));
      const slot = prev ? prev.slot : [0, 1].find(s => !used.has(s));
      if (slot == null) { c.send({ t: "full" }); setTimeout(() => c.close(), 300); return; }
      const e = { c, slot, id: c.metadata?.id, name: "" };
      this.conns.push(e);
      c.send({ t: "hi", slot });
      this.h.onChange?.();
      c.on("data", m => this.onData(e, m));
      c.on("close", () => { PADS[slot].clear(); this.conns = this.conns.filter(x => x !== e); this.h.onChange?.(); });
    });
  }
  onData(e, m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "k") PADS[e.slot].set(m.k, m.v);
    else if (m.t === "a") this.h.onAction?.(String(m.a), e.slot);
    else if (m.t === "name") { e.name = String(m.name || "").slice(0, 18); this.h.onChange?.(); }
  }
  send(slot, m) { for (const e of this.conns) if (e.slot === slot && e.c.open) e.c.send(m); }
  get count() { return this.conns.length; }
  stop() { this.conns.forEach(e => e.c.close()); this.conns = []; PADS.forEach(p => p.clear()); this.peer?.destroy(); this.peer = null; }
}

// ---------- Duo en ligne : une liaison entre deux PC ----------
export class DuoLink {
  constructor(h = {}) { this.h = h; this.peer = null; this.conn = null; this.code = null; this.role = null; }
  async host() {
    const { peer, code } = await openWithCode("duo", 5);
    this.peer = peer; this.code = code; this.role = "host"; keepAlive(peer);
    peer.on("connection", c => {
      if (this.conn?.open) { c.on("open", () => { c.send({ t: "full" }); setTimeout(() => c.close(), 300); }); return; }
      c.on("open", () => this.bind(c));
    });
    return code;
  }
  async join(code) {
    this.peer = await openPeer(null); this.role = "guest"; this.code = code; keepAlive(this.peer);
    const c = this.peer.connect(ID_PREFIX + "duo-" + code, { reliable: true, serialization: "json" });
    await new Promise((ok, ko) => {
      const to = setTimeout(() => ko(Object.assign(new Error("Partie introuvable : vérifie le code."), { type: "peer-unavailable" })), 15000);
      c.once("open", () => { clearTimeout(to); ok(); });
      this.peer.once("error", e => { clearTimeout(to); ko(e); });
    });
    this.bind(c);
  }
  url() { return new URL(location.pathname + peerQuery() + "#duo=" + this.code, location.href).href; }
  bind(c) {
    this.conn = c;
    c.on("data", m => { if (m && typeof m === "object") this.h.onData?.(m); });
    c.on("close", () => { if (this.conn === c) { this.conn = null; PARTNER.clear(); this.h.onClose?.(); } });
    c.on("error", () => { });
    this.h.onOpen?.();
  }
  get open() { return !!this.conn?.open; }
  send(m) { if (this.conn?.open) try { this.conn.send(m); } catch { } }
  close() { const c = this.conn; this.conn = null; this.h = {}; try { c?.close(); } catch { } this.peer?.destroy(); this.peer = null; PARTNER.clear(); }
}

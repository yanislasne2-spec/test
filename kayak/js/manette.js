// Manette téléphone : se connecte à l'écran (code du QR code), envoie l'appui de chaque touche
// et affiche l'état de la course (place, vitesse, rythme, super-pouvoir). Vibre quand ça cogne.
import { openPeer, keepAlive, ID_PREFIX, cleanCode, netError } from "./net.js?v=10";

const $ = id => document.getElementById(id);
const body = document.body;
const devId = (() => { try { let v = localStorage.getItem("kayak-pad-id"); if (!v) { v = Math.random().toString(36).slice(2, 10); localStorage.setItem("kayak-pad-id", v); } return v; } catch { return Math.random().toString(36).slice(2, 10); } })();
let code = cleanCode(location.hash.slice(1)).slice(0, 4);
let peer = null, conn = null, slot = null, st = {}, lastSt = 0, tries = 0, retryT = 0;
const held = new Map(); // touche → nombre de doigts dessus

const buzz = p => { try { navigator.vibrate?.(p); } catch { } };
const show = s => { if (body.dataset.screen !== s) body.dataset.screen = s; };
function connecting(title, msg, err) {
  show("connect");
  $("c-title").textContent = title; $("c-msg").textContent = msg || "";
  $("c-spin").hidden = !!err; $("c-actions").hidden = !err;
}

// ---------- connexion ----------
async function connect() {
  clearTimeout(retryT);
  if (code.length !== 4) { show("code"); $("code-in").value = code; return; }
  connecting(tries ? "Reconnexion…" : "Connexion…", "On rejoint ton écran (code " + code + ").");
  try {
    if (!peer || peer.destroyed) {
      peer = await openPeer(null); keepAlive(peer);
      peer.on("error", e => { if (conn && !conn.open) failed(e); });
    }
    if (conn) { const old = conn; conn = null; try { old.close(); } catch { } }
    const c = peer.connect(ID_PREFIX + "pad-" + code, { reliable: true, serialization: "json", metadata: { id: devId } });
    conn = c;
    const to = setTimeout(() => { if (conn === c && !c.open) failed({ type: "timeout" }); }, 12000);
    c.on("open", () => { clearTimeout(to); tries = 0; c.send({ t: "name", name: "Téléphone" }); });
    c.on("data", m => { if (conn === c && m && typeof m === "object") onData(m); });
    c.on("close", () => { if (conn !== c) return; conn = null; lost(); });
    c.on("error", () => { });
  } catch (e) { failed(e); }
}
function failed(e) {
  if (conn) { const c = conn; conn = null; try { c.close(); } catch { } }
  const msg = e?.type === "peer-unavailable" || e?.type === "timeout"
    ? "Écran introuvable. Sur ton écran, clique sur « Manette » et vérifie le code."
    : netError(e);
  connecting("Pas de connexion", msg, true);
  setBadge(false);
}
// connexion coupée : on réessaie tout seul quelques fois
function lost() {
  setBadge(false); releaseAll(false);
  if (++tries > 6) return failed({ message: "La connexion avec l'écran est perdue." });
  connecting("Reconnexion…", "La connexion avec l'écran a sauté, on la rétablit.");
  retryT = setTimeout(connect, 1500);
}
function setBadge(on) {
  $("badge").classList.toggle("on", on);
  $("badge").querySelector("b").textContent = on && slot != null ? "Joueur " + (slot + 1) : "Manette";
  body.classList.toggle("p1", slot === 1);
}
function send(m) { if (conn?.open) try { conn.send(m); } catch { } }

// ---------- messages de l'écran ----------
function onData(m) {
  if (m.t === "hi") { slot = m.slot; setBadge(true); buzz(40); render(); }
  else if (m.t === "full") { tries = 99; failed({ message: "Déjà deux manettes sur cet écran." }); }
  else if (m.t === "st") { const prev = st; st = m; lastSt = performance.now(); render(prev); }
}
function render(prev = {}) {
  if (slot == null) return;
  const s = st.s || "menu";
  if (s === "menu") { show("menu"); $("m-duel").hidden = (st.n || 0) < 2; $("m-hint").textContent = (st.n || 0) < 2 ? "Un 2e téléphone peut scanner le même QR code pour un duel." : "Deux manettes connectées : lancez un duel !"; releaseAll(false); return; }
  if (s === "res") {
    show("res"); releaseAll(false);
    $("r-quit").textContent = st.tandem ? "Quitter le duo" : "Accueil";
    if (prev.s !== "res") buzz([30, 60, 30]);
    return;
  }
  show("pad");
  $("paused").hidden = !st.p; $("p-restart").hidden = !!st.tandem;
  $("s-pl").innerHTML = st.pl ? `${st.pl}<small>/${st.n}</small>` : "–";
  $("s-kmh").textContent = st.kmh ?? 0;
  $("s-rh").style.width = Math.round((st.rh || 0) * 100) + "%";
  const sy = $("s-sync"); sy.hidden = !(st.sy >= 0); if (st.sy >= 0) { sy.firstChild.style.width = Math.round(st.sy * 100) + "%"; sy.classList.toggle("hot", st.sy > .6); }
  const pw = $("b-pow"), lab = st.pw || (st.rd ? st.rd + " : appuie !" : st.stun ? "💫 Étourdi" : "Super : pagaie en rythme");
  pw.classList.toggle("ready", !!st.rd && !st.pw); pw.classList.toggle("pw", !!st.pw);
  $("s-ch").style.width = Math.round((st.pw ? 1 : st.ch || 0) * 100) + "%";
  if ($("s-pow").textContent !== lab) $("s-pow").textContent = lab;
  // la pale qui travaille s'allume, la suivante (pour bien alterner) brille en bleu
  const L = document.querySelector(".paddle.left"), R = document.querySelector(".paddle.right");
  L.classList.toggle("hit", st.side > 0); R.classList.toggle("hit", st.side < 0);
  L.classList.toggle("next", !st.side && st.last < 0); R.classList.toggle("next", !st.side && st.last > 0);
  body.classList.toggle("stun", !!st.stun);
  const msg = $("s-msg");
  const text = s === "waiting" ? "En attente…" : s === "countdown" ? "Prêt ?" : st.fin ? "Arrivé !" : "";
  if (msg.textContent !== text) { msg.textContent = text; msg.className = "big-msg" + (text ? " show" : "") + (s === "waiting" ? " small" : ""); }
  // vibrations : choc, super-pouvoir prêt, départ
  if ((st.bump || 0) > (prev.bump || 0) + .25) buzz(70);
  if (st.rd && !prev.rd) buzz([50, 40, 50]);
  if (s === "racing" && prev.s === "countdown") buzz(120);
  if (st.stun && !prev.stun) buzz([80, 50, 80]);
}

// ---------- touches ----------
function press(k, on) {
  const n = Math.max(0, (held.get(k) || 0) + (on ? 1 : -1)); held.set(k, n);
  document.querySelectorAll(`[data-k="${k}"]`).forEach(b => b.classList.toggle("on", n > 0));
  if (on && n === 1) { send({ t: "k", k, v: 1 }); buzz(k === "sl" || k === "sr" ? 12 : 18); }
  if (!on && n === 0) send({ t: "k", k, v: 0 });
}
function releaseAll(notify = true) {
  for (const [k, n] of held) if (n > 0) { held.set(k, 0); if (notify) send({ t: "k", k, v: 0 }); }
  document.querySelectorAll("[data-k].on").forEach(b => b.classList.remove("on"));
}
document.querySelectorAll("[data-k]").forEach(btn => {
  const k = btn.dataset.k, ids = new Set();
  btn.addEventListener("pointerdown", e => { e.preventDefault(); wake(); if (ids.has(e.pointerId)) return; ids.add(e.pointerId); btn.setPointerCapture?.(e.pointerId); press(k, true); });
  const up = e => { if (!ids.delete(e.pointerId)) return; press(k, false); };
  btn.addEventListener("pointerup", up); btn.addEventListener("pointercancel", up); btn.addEventListener("lostpointercapture", up);
});
document.querySelectorAll("[data-a]").forEach(btn => btn.addEventListener("click", e => {
  e.preventDefault(); wake(); buzz(15);
  const a = btn.dataset.a; send({ t: "a", a });
  if (a === "again" || a === "quick" || a === "daily" || a === "duel") { btn.disabled = true; setTimeout(() => btn.disabled = false, 1500); }
}));
document.addEventListener("contextmenu", e => e.preventDefault());
document.addEventListener("visibilitychange", () => { if (document.hidden) releaseAll(); else if (!conn && code.length === 4) { tries = 0; connect(); } });

// écran allumé et plein écran (Android) dès le premier appui
let lock = null, full = false;
async function wake() {
  try { if (!lock || lock.released) lock = await navigator.wakeLock?.request("screen"); } catch { }
  if (!full && document.documentElement.requestFullscreen && matchMedia("(pointer:coarse)").matches) { full = true; document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => { }); }
}

// ---------- code tapé à la main ----------
$("code-form").addEventListener("submit", e => {
  e.preventDefault();
  code = cleanCode($("code-in").value).slice(0, 4);
  if (code.length !== 4) { $("code-in").focus(); return; }
  history.replaceState(null, "", location.pathname + location.search + "#" + code);
  tries = 0; connect();
});
$("code-in").addEventListener("input", e => e.target.value = cleanCode(e.target.value).slice(0, 4));
$("c-retry").onclick = () => { tries = 0; connect(); };
$("c-change").onclick = () => { code = ""; if (conn) { const c = conn; conn = null; try { c.close(); } catch { } } show("code"); $("code-in").value = ""; $("code-in").focus(); };
addEventListener("hashchange", () => { const c = cleanCode(location.hash.slice(1)).slice(0, 4); if (c.length === 4 && c !== code) { code = c; tries = 0; connect(); } });

// l'écran ne donne plus de nouvelles : on le signale
setInterval(() => { if (conn?.open && slot != null && lastSt && performance.now() - lastSt > 4000 && body.dataset.screen === "pad") { const m = $("s-msg"); m.textContent = "Écran en veille ?"; m.className = "big-msg show small"; } }, 1000);

connect();

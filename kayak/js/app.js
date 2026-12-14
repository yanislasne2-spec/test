// KAYAK'EAU'BéMé : navigation, accueil, défi du jour, atelier, garage, boutique, rivières, lancement des courses et résultats.
import { load, save, state, selectedBoat, addCoins, recordTime, bestTime, fmt, todayStr, HULLS, HULL_ORDER, PALETTE, COLOR_PARTS, MODES, PRESETS, RIVALS, BIOMES, CUPS, CUP_CLASSES, CUP_POINTS, DIFFS, diffById, defaultBoat } from "./data.js?v=16";
import { music, audioPrefs, saveAudio } from "./music.js?v=16";
import { SKINS, RARITY, PATTERNS, PATTERN_ORDER, colorsOf, applySkin, skinThumb, skinById } from "./skins.js?v=16";
import { buildCourse, mirrorDef, presetById, presetDef, dailyDef, sprintDef, courseKey, thumb, rng, hashStr } from "./course.js?v=16";
import { initBoard, showBoard, decodeDef } from "./board.js?v=16";
import { Race, BoatViewer, boatSnapshot } from "./race.js?v=16";
import { PadHub, DuoLink, PARTNER, cleanCode, netError } from "./net.js?v=16";
import { gfx, saveGfx, setAutoLevel, currentLevel, LABELS } from "./quality.js?v=16";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
load();

// ---------- outils ----------
let toastT;
function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2600); }
function coins() { $("coins").textContent = state().coins.toLocaleString("fr-FR"); }
document.addEventListener("coins", coins);
// lock : le fond ne ferme pas la fenêtre (salon du Duo en ligne)
function modal(html, lock) { $("modal-panel").className = "panel"; $("modal-panel").innerHTML = html; $("modal").hidden = false; $("modal").dataset.lock = lock ? "1" : ""; }
function closeModal() { $("modal").hidden = true; $("modal").dataset.lock = ""; }
$("modal").addEventListener("click", e => { if ((e.target.id === "modal" && !$("modal").dataset.lock) || e.target.closest("[data-close]")) closeModal(); });

const app = { toast, startRace, modal, pickDuo: d => pickDuo(d) };

// ---------- navigation ----------
const SCREENS = ["accueil", "modes", "coupes", "tableau", "atelier", "garage", "boutique", "rivieres", "stats", "aide"];
let current = null, heroRace = null, viewer = null;
function route() {
  const invite = location.hash.match(/^#duo=([A-Za-z0-9]+)/); // lien d'invitation au Duo en ligne
  if (invite) { history.replaceState(null, "", location.pathname + location.search + "#accueil"); if (!race) setTimeout(() => showOnline(cleanCode(invite[1])), 0); }
  const [name, query] = location.hash.slice(1).split("?");
  const scr = SCREENS.includes(name) ? name : "accueil";
  if (race) return; // une course est en cours : on ignore
  if (scr !== current) leave(current);
  current = scr;
  SCREENS.forEach(s => $("screen-" + s).hidden = s !== scr);
  document.querySelectorAll(".mainnav a").forEach(a => a.classList.toggle("on", a.dataset.nav === scr));
  $("drawer").hidden = true;
  const params = new URLSearchParams(query || "");
  ({ accueil: showHome, modes: showModes, tableau: () => { const d = params.get("r") && decodeDef(params.get("r")); showBoard(d || null); if (d) toast("Rivière partagée chargée !"); },
    atelier: showBuilder, garage: showGarage, boutique: showShop, rivieres: () => showRivers(params.get("t")), coupes: showCups, stats: showStats, aide: () => { } })[scr]();
  if (!params.get("noscroll")) scrollTo(0, 0);
}
function leave(scr) {
  if (scr === "accueil" && heroRace) { heroRace.destroy(); heroRace = null; }
  if (scr === "atelier" && viewer) { viewer.destroy(); viewer = null; }
}
addEventListener("hashchange", route);

$("burger").onclick = () => $("drawer").hidden = false;
$("drawer-x").onclick = () => $("drawer").hidden = true;
$("coins-btn").onclick = () => location.hash = "#boutique";
document.addEventListener("click", e => {
  const l = e.target.closest("[data-launch]");
  if (l) { e.preventDefault(); $("drawer").hidden = true; launchMode(l.dataset.launch); }
  const s = e.target.closest("[data-scroll]");
  if (s) { e.preventDefault(); $("drawer").hidden = true; if (current !== "accueil") location.hash = "#accueil"; setTimeout(() => $(s.dataset.scroll)?.scrollIntoView({ behavior: "smooth" }), 60); }
  const t = e.target.closest("[data-tab]");
  if (t && t.closest(".drawer")) { e.preventDefault(); location.hash = "#rivieres?t=" + t.dataset.tab; }
});

// ---------- accueil ----------
function modeCard(m, big) {
  const el = document.createElement("button"); el.className = "mode";
  el.innerHTML = `<div class="art"><canvas></canvas>${m.tag ? `<span class="pill tag ${m.id === "daily" ? "live" : ""}">${m.tag}</span>` : ""}</div><div class="txt"><h3>${m.title}</h3><p>${m.text}</p></div>`;
  el.onclick = () => launchMode(m.id);
  requestAnimationFrame(() => {
    const cv = el.querySelector("canvas");
    const def = m.art.daily ? dailyDef() : m.art.sprint ? sprintDef() : presetById(m.art.preset);
    thumb(cv, def, { bg1: big ? "#10403b" : "#0f3a35", arrows: false });
  });
  return el;
}
function showHome() {
  const hm = $("home-modes"); hm.innerHTML = "";
  MODES.slice(0, 8).forEach(m => hm.appendChild(modeCard(m)));
  // défi du jour
  const dd = dailyDef(), C = buildCourse(dd), key = courseKey(dd);
  thumb(document.querySelector("#daily-art canvas") || $("daily-art").appendChild(document.createElement("canvas")), C, { arrows: true, gateNums: false });
  const rivals = dailyRivals(C, dd);
  $("daily-record").textContent = fmt(rivals[0].t);
  $("daily-best").textContent = fmt(bestTime(key));
  tickDaily(); clearInterval(showHome.iv); showHome.iv = setInterval(tickDaily, 1000);
  $("daily-board-btn").onclick = () => dailyBoard();
  // brouillon
  const S = state();
  if (S.draft?.pts?.length > 5) { $("resume-card").hidden = false; const ra = $("resume-art"); ra.innerHTML = "<canvas></canvas>"; requestAnimationFrame(() => thumb(ra.firstChild, S.draft)); }
  else $("resume-card").hidden = true;
  // le défi du jour occupe toute la hauteur de la colonne des cartes de droite
  $("daily-card").style.gridRow = "span " + document.querySelectorAll(".grid-top .card.side:not([hidden])").length;
  // héros 3D
  if (!heroRace && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    try {
      const hero = $("hero-3d"), hud = document.createElement("div");
      const demo = ["serpent", "enfer", "lagon"][Math.floor(Math.random() * 3)];
      heroRace = new Race(hero, hud, { def: presetById(demo), mode: "demo", seed: 3 });
    } catch (e) { console.warn("3D indisponible", e); }
  }
}
function tickDaily() {
  const now = new Date(), next = new Date(now); next.setHours(24, 0, 0, 0);
  const s = Math.floor((next - now) / 1000);
  $("daily-next").textContent = `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, "0")}m`;
}
// Rivaux simulés du défi : temps tirés d'une graine du jour, calés sur la longueur du parcours.
function dailyRivals(C, dd) {
  const r = rng(hashStr(dd.daily + "rivaux"));
  const len = C.closed ? C.L * C.laps : C.raceLen;
  const avgCur = C.cur.reduce((a, b) => a + b, 0) / C.n;
  const base = len / (6.2 + avgCur * .85) + C.gates.length * .6;
  return RIVALS.slice(0, 10).map(([n], k) => ({ n, t: base * (1 + k * .025 + r() * .03) })).sort((a, b) => a.t - b.t);
}
function dailyBoard() {
  const dd = dailyDef(), C = buildCourse(dd), key = courseKey(dd);
  const mine = (state().times[key] || []).map(e => ({ n: "Toi", t: e.t, me: true }));
  const all = [...dailyRivals(C, dd), ...mine.slice(0, 1)].sort((a, b) => a.t - b.t).slice(0, 11);
  modal(`<h2>${esc(dd.name)}</h2><p class="muted small">Les rivaux sont des kayakistes simulés.</p>
    <table class="restable">${all.map((e, k) => `<tr class="${e.me ? "me" : ""}"><td>${k + 1}</td><td>${esc(e.n)}</td><td>${fmt(e.t)}</td></tr>`).join("")}</table>
    <button class="btn full" data-launch="daily">Faire un temps</button><button class="btn ghost full" data-close>Fermer</button>`);
}

// niveau des rivaux pour les courses hors championnat (Miroir est réservé aux championnats)
function renderDiff() {
  const S = state(), cur = diffById(S.settings.diff || "pro");
  document.querySelectorAll(".diff-seg").forEach(el => {
    el.innerHTML = DIFFS.filter(d => !d.mirror).map(d => `<button data-d="${d.id}" class="${d.id === cur.id ? "on" : ""}">${d.icon} ${d.name}</button>`).join("");
    el.onclick = e => { const b = e.target.closest("[data-d]"); if (!b) return; S.settings.diff = b.dataset.d; save(); renderDiff(); };
  });
  document.querySelectorAll(".diff-note").forEach(el => el.textContent = cur.note.replace(/ Débloquée par[^.]*\./, "").replace(/ Gouttes ×[\d,]+\./, ""));
}
function showModes() { renderDiff(); const el = $("all-modes"); el.innerHTML = ""; MODES.forEach(m => el.appendChild(modeCard(m, true))); }

function launchMode(id) {
  $("modal").hidden = true;
  if (id === "draw") return location.hash = "#tableau";
  if (id === "cups") return location.hash = "#coupes";
  if (id === "rivers") return location.hash = "#rivieres";
  if (id === "daily") { const d = dailyDef(); return startRace({ def: d, mode: "daily", from: "accueil" }); }
  if (id === "slalom") return startRace({ def: presetById("olympique"), mode: "race", from: "accueil" }); // ancien lien : plus de slalom
  if (id === "descente") return startRace({ def: presetById("gorges"), mode: "race", from: "accueil" });
  if (id === "sprint") return startRace({ def: sprintDef(), mode: "sprint", from: "accueil" });
  if (id === "cross") { const d = presetById("glacier"); d.gates = 0; return startRace({ def: d, mode: "cross", from: "accueil" }); }
  if (id === "duel" || id === "duo") return pickDuo();
  if (id === "volcan") return startRace({ def: presetById("volcan"), mode: "race", from: "accueil" });
  if (id === "lagon") return startRace({ def: presetById("lagon"), mode: "race", from: "accueil" });
  if (id === "online") return showOnline();
  if (id === "manette") return showPadQR();
}
function pickDuo(fromDef) {
  const S = state();
  const opt = b => S.boats.map(x => `<option value="${x.id}">${esc(x.name)} (${HULLS[x.hull].short})</option>`).join("");
  const sel = `style="background:var(--ground);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:.45em;font:600 .9rem var(--ui);max-width:100%"`;
  modal(`<p class="eyebrow">2 joueurs · écran partagé</p><h2>Jouer à deux</h2>
    <p class="muted small">Joueur 1 : Q / D pour pagayer (Z auto, S rétro, Maj gauche sprint, Espace coup de pied, E super-pouvoir). Joueur 2 : ← / → (↑ auto, ↓ rétro, Maj droite sprint, Entrée coup de pied, Ctrl droit super-pouvoir). Deux manettes marchent aussi. Sur tablette, chacun a ses boutons de son côté.</p>
    <div class="seg wide" id="duo-fmt"><button data-v="duel" class="on">Duel 1 contre 1</button><button data-v="ai">À deux + 4 rivaux</button></div>
    <label class="field" style="justify-content:space-between"><span style="color:#FF7A1A;font-weight:700">Joueur 1</span><select id="duo-b1" ${sel}>${opt()}</select></label>
    <label class="field" style="justify-content:space-between"><span style="color:#2BD4C4;font-weight:700">Joueur 2</span><select id="duo-b2" ${sel}>${opt()}</select></label>
    ${fromDef ? `<button class="btn full" data-duo="from">C'est parti !</button>` : `
    <p class="eyebrow" style="margin:.4rem 0 0">Choisis la rivière</p>
    <div class="duo-rivers">${PRESETS.map(p => `<button class="btn ghost small" data-duo="${p.id}">${BIOMES[p.biome]?.emoji || ""} ${p.name}</button>`).join("")}
    ${S.draft?.pts?.length > 5 ? `<button class="btn ghost small" data-duo="draft">✏️ Ma rivière du tableau</button>` : ""}</div>`}
    <button class="btn ghost full" data-close>Annuler</button>`);
  let fmt = "duel";
  document.querySelectorAll("#duo-fmt button").forEach(b => b.onclick = () => { fmt = b.dataset.v; document.querySelectorAll("#duo-fmt button").forEach(x => x.classList.toggle("on", x === b)); });
  const b1 = $("duo-b1"), b2 = $("duo-b2"); b1.value = S.sel; const other = S.boats.find(b => b.id !== S.sel); b2.value = (other || S.boats[0]).id;
  document.querySelectorAll("[data-duo]").forEach(b => b.onclick = () => {
    const k = b.dataset.duo;
    const def = k === "from" ? fromDef : k === "draft" ? JSON.parse(JSON.stringify(S.draft)) : presetById(k);
    $("modal").hidden = true;
    startRace({ def, mode: "duel", withAI: fmt === "ai", boat: S.boats.find(x => x.id === b1.value), boat2: S.boats.find(x => x.id === b2.value), from: fromDef ? "tableau" : "accueil" });
  });
}

// ---------- course ----------
let race = null, lastRace = null;
function startRace(opts) {
  const S = state();
  if (heroRace) { heroRace.destroy(); heroRace = null; }
  if (viewer) { viewer.destroy(); viewer = null; }
  lastRace = opts;
  const def = opts.def, key = courseKey(def) + (opts.mode === "slalom" || opts.mode === "daily" || opts.mode === "trial" ? "" : "-" + opts.mode);
  const boat = opts.boat || selectedBoat();
  const ghost = S.ghosts[courseKey(def)];
  document.body.classList.add("racing");
  $("race").hidden = false; $("pause").hidden = true; $("results").hidden = true;
  const coarse = matchMedia("(pointer:coarse)").matches;
  $("touch").hidden = !coarse; $("race").classList.toggle("touchmode", coarse);
  $("touch").classList.toggle("duo", opts.mode === "duel");
  $("p-restart").hidden = $("p-edit").hidden = opts.mode === "tandem"; // en duo en ligne, on relance depuis l'écran des résultats
  $("pause-note").hidden = opts.mode !== "tandem"; $("p-quit").textContent = opts.mode === "tandem" ? "Quitter le duo" : "Quitter";
  checkRotate();
  try {
    race = new Race($("race-canvas"), $("hud"), {
      def, mode: opts.mode, boat, boat2: opts.boat2, withAI: opts.withAI, ghost: ghost?.f ? ghost : null, ghostBoat: ghost?.boat, seed: def.seed, camMode: S.settings.cam || 0,
      role: opts.role, net: opts.net, seat: opts.seat, crew2: opts.crew2, crew: opts.crew, rivals: opts.cup?.rivals, diff: opts.cup?.cls || S.settings.diff || "pro",
      onPause: () => pause(), onResume: () => resume(), onError: raceFailed, onQuality: l => toast(`Graphismes ajustés pour rester fluide : ${LABELS[l]}`), onCam: m => { S.settings.cam = m; save(); },
      onFinish: res => { if (opts.role === "host") duo?.link.send({ t: "end", res: { ...res, ghost: null } }); showResults(res, opts, key, boat); },
    });
  } catch (e) { raceFailed(e); return; }
  race.key = key; opts.key = key; opts.boatUsed = boat;
  window.pagaieRace = race; window.kayakMusic = music; // pratique pour déboguer depuis la console
}
// plutôt qu'un écran noir : on explique et on propose de recharger
function raceFailed(e) {
  console.error(e);
  if (race) { try { race.destroy(); } catch { } race = null; }
  document.body.classList.remove("racing"); $("race").hidden = true; $("rotate").hidden = true;
  const msg = String(e?.message || e || "erreur inconnue").replace(/[<>&]/g, "");
  modal(`<h3>La course n'a pas pu démarrer</h3><p>Ton navigateur a gardé une ancienne version du jeu en mémoire, ou la 3D (WebGL) est indisponible.</p>
    <p class="muted mono">${msg}</p><div class="row"><button class="btn" id="m-reload">Recharger le jeu</button><button class="btn ghost" data-close>Fermer</button></div>`);
  $("m-reload").onclick = async () => {
    try { for (const k of await caches.keys()) await caches.delete(k); for (const r of await navigator.serviceWorker?.getRegistrations?.() || []) await r.unregister(); } catch { }
    location.reload();
  };
}
function stopRace() {
  if (race) { race.destroy(); race = null; }
  document.body.classList.remove("racing");
  $("race").hidden = true; $("rotate").hidden = true;
}
// (remote : la pause vient du coéquipier du Duo en ligne, on ne la renvoie pas)
function pause(remote) { if (!race || race.done || race.paused) return; race.pause(); renderGfx(); $("pause").hidden = false; if (race.tandem && !remote) duo?.link.send({ t: "pause", on: 1 }); }
function resume(remote) { if (!race || !race.paused) return; $("pause").hidden = true; race.resume(); if (race.tandem && !remote) duo?.link.send({ t: "pause", on: 0 }); }
$("pause-btn").onclick = () => race?.paused ? resume() : pause();
$("cam-btn").onclick = e => { e.currentTarget.blur(); race?.views.forEach(v => race.cycleCam(v)); };
$("p-resume").onclick = () => resume();
$("p-pad").onclick = () => showPadQR();
// réglages graphiques (pause) : Auto ou un préréglage, et le compteur d'images par seconde
function renderGfx() {
  const el = $("p-gfx"); if (!el) return;
  el.innerHTML = ["auto", "ultra", "haute", "moyenne", "basse"].map(l => `<button class="${gfx.level === l ? "on" : ""}" data-gfx="${l}">${LABELS[l]}</button>`).join("");
  $("p-gfx-note").textContent = gfx.level === "auto" ? `Auto : ${LABELS[currentLevel()]} pour cet appareil, ajusté en jeu pour rester fluide.` : "Si ça saccade, choisis un niveau plus bas ou Auto.";
  $("p-fps").checked = !!gfx.fps;
}
$("p-gfx").onclick = e => {
  const b = e.target.closest("[data-gfx]"); if (!b) return;
  saveGfx({ level: b.dataset.gfx }); if (b.dataset.gfx === "auto") setAutoLevel(null);
  race?.applyQuality(); renderGfx();
};
$("p-fps").onchange = e => { saveGfx({ fps: e.target.checked }); race?.showFps(gfx.fps); };
// ---------- musique ----------
// le navigateur n'autorise le son qu'après un premier geste : la musique du menu démarre au premier clic ou à la première touche
const firstGesture = () => { removeEventListener("pointerdown", firstGesture); removeEventListener("keydown", firstGesture); if (!race) music.play("menu", { intro: false, intensity: .5 }); };
addEventListener("pointerdown", firstGesture); addEventListener("keydown", firstGesture);
const syncAudioUi = () => { $("music-btn").classList.toggle("off", !!audioPrefs.mute); $("p-music").value = audioPrefs.music; $("p-sfx").value = audioPrefs.sfx; };
$("music-btn").onclick = e => { e.currentTarget.blur(); saveAudio({ mute: !audioPrefs.mute }); if (!audioPrefs.mute && !race) music.play("menu"); toast(audioPrefs.mute ? "Son coupé (touche M en course)" : "Musique activée"); };
$("p-music").oninput = e => saveAudio({ music: +e.target.value, mute: false });
$("p-sfx").oninput = e => saveAudio({ sfx: +e.target.value, mute: false });
document.addEventListener("audioprefs", syncAudioUi); syncAudioUi();
renderGfx();
$("p-restart").onclick = () => { const o = lastRace; stopRace(); startRace(o); };
$("p-edit").onclick = () => { const o = lastRace; stopRace(); if (o.def.sprint) { location.hash = "#modes"; route(); return; } showBoardFrom(o.def); };
$("p-quit").onclick = () => { const from = lastRace?.from || "accueil"; if (race?.tandem) duoQuit(); stopRace(); if (location.hash.slice(1).split("?")[0] === from) { current = null; route(); } else location.hash = "#" + from; };
function showBoardFrom(def) { const d = JSON.parse(JSON.stringify(def)); delete d.daily; delete d.preset; state().draft = d; save(); if (location.hash.startsWith("#tableau")) { current = null; route(); } else location.hash = "#tableau"; }

// tactile
document.querySelectorAll("#touch [data-k]").forEach(btn => {
  const k = btn.dataset.k;
  const p = +btn.closest(".tpad").dataset.p;
  const on = e => { e.preventDefault(); btn.classList.add("on"); if (race) race.touch[p][k] = 1; btn.setPointerCapture?.(e.pointerId); };
  const off = e => { e.preventDefault(); btn.classList.remove("on"); if (race) race.touch[p][k] = 0; };
  btn.addEventListener("pointerdown", on); btn.addEventListener("pointerup", off); btn.addEventListener("pointercancel", off); btn.addEventListener("pointerleave", off);
});
let rotateSkip = false;
function checkRotate() { $("rotate").hidden = rotateSkip || !race || !matchMedia("(pointer:coarse)").matches || innerWidth > innerHeight; }
addEventListener("resize", checkRotate);
$("rotate-skip").onclick = () => { rotateSkip = true; checkRotate(); };

function showResults(res, opts, key, boat) {
  const S = state(), me = res.boats.find(b => b.player === 0), solo = ["trial", "slalom", "daily"].includes(opts.mode);
  const gkey = courseKey(opts.def);
  let html = "", earned = 0, rank = -1;
  if (opts.mode === "duel") {
    const w = res.boats.find(b => b.player != null);
    html = `<p class="eyebrow">${opts.withAI ? "À deux contre les rivaux" : "Duel"}</p><h2 style="color:${w.color}">${esc(w.name)} gagne !</h2>
      <table class="restable">${res.boats.map(b => `<tr><td>${b.place}</td><td style="color:${b.color}">${esc(b.name)}</td><td>${b.pen ? `+${b.pen} s` : ""}</td><td>${fmt(b.total)}${b.est ? " *" : ""}</td></tr>`).join("")}</table>`;
    earned = 60;
  } else {
    const prevBest = bestTime(key);
    rank = recordTime(key, { t: me.total, boat: boat.name, hull: boat.hull, d: todayStr(), pen: me.pen });
    const record = prevBest == null || me.total < prevBest;
    if (solo && record && res.ghost) { S.ghosts[gkey] = { f: res.ghost.f, dt: res.ghost.dt, boat: { ...boat, id: "ghost" } }; }
    earned = solo ? 80 + (record ? 70 : 0) : [200, 140, 100, 70, 50, 40][me.place - 1] ?? 40;
    if (opts.mode === "daily") { const rv = dailyRivals(buildCourse(opts.def), opts.def); const better = rv.filter(r => r.t < me.total).length; earned += Math.max(0, 10 - better) * 25; }
    earned -= me.missed * 10;
    const medal = solo ? (record ? "🏆" : "") : ["🥇", "🥈", "🥉"][me.place - 1] || "";
    const list = S.times[key] || [];
    const table = solo
      ? (opts.mode === "daily" ? dailyTable(opts.def, me.total) : `<table class="restable">${list.map((e, k) => `<tr class="${k === rank ? "me" : ""}"><td>${k + 1}</td><td>${esc(e.boat)}</td><td>${e.d}</td><td>${fmt(e.t)}</td></tr>`).join("")}</table>`)
      : `<table class="restable">${res.boats.map(b => `<tr class="${b.player === 0 ? "me" : ""}"><td>${b.place}</td><td>${esc(b.name)}</td><td>${b.pen ? `+${b.pen} s` : ""}</td><td>${fmt(b.total)}${b.est ? " *" : ""}</td></tr>`).join("")}</table>`;
    html = `<p class="eyebrow">${esc(opts.def.name)}</p>
      <div class="row" style="justify-content:space-between"><h2>${solo ? (record ? "Nouveau record !" : "Arrivée") : (me.place === 1 ? "Victoire !" : me.place + "e place")}</h2><span class="medal">${medal}</span></div>
      <div class="row" style="justify-content:space-between;align-items:flex-end"><div><span class="muted small">Ton temps</span><div class="bigtime">${fmt(me.total)}</div>${me.pen ? `<span class="muted small">dont ${me.pen} s de pénalités (${me.missed} porte${me.missed > 1 ? "s" : ""} ratée${me.missed > 1 ? "s" : ""})</span>` : ""}</div>
      ${me.laps.length > 1 ? `<div class="muted small">Tours : ${me.laps.map(l => fmt(l)).join(" · ")}</div>` : ""}</div>
      ${table}
      ${!solo && res.boats.some(b => b.est) ? `<p class="muted small">* temps estimé : rival pas encore arrivé.</p>` : ""}`;
  }
  earned = Math.max(20, earned);
  addCoins(earned);
  const st = S.stats; st.races++; st.meters += Math.round(me?.meters || 0); st.seconds += Math.round(me?.time || 0); st.gates += res.gates;
  if (!solo && opts.mode !== "duel") { if (me.place === 1) st.wins++; if (me.place <= 3) st.podiums++; }
  save();
  const tandem = opts.mode === "tandem", host = opts.role === "host";
  if (tandem) html = html.replace(`<p class="eyebrow">${esc(opts.def.name)}</p>`, `<p class="eyebrow">Duo en ligne · ${esc(opts.def.name)}</p><p class="duo-crew">🛶 ${esc((opts.crew || []).join(" & "))}</p>`);
  html += `<div class="earn"><i class="drop"></i> +${earned} gouttes</div>
    ${tandem ? `<div class="row"><button class="btn" id="r-again">Rejouer</button>${host ? `<button class="btn ghost" id="r-lobby">Changer de rivière</button>` : ""}<button class="btn ghost" id="r-quit">Quitter le duo</button></div>`
    : `<div class="row"><button class="btn" id="r-again">Rejouer</button>${opts.def.sprint ? "" : `<button class="btn ghost" id="r-edit">Modifier la rivière</button>`}<button class="btn ghost" id="r-quit">Accueil</button></div>`}`;
  const win = opts.mode === "duel" || (solo ? bestTime(key) === me.total : me.place === 1);
  $("results-panel").className = "panel wide results" + (win ? " win" : "");
  $("results-panel").innerHTML = html; $("results").hidden = false;
  if (tandem) {
    $("r-again").onclick = e => { if (!duo) return goHome(); if (host) duoStart(); else { duo.link.send({ t: "again" }); e.currentTarget.disabled = true; e.currentTarget.textContent = "Demande envoyée…"; } };
    $("r-lobby") && ($("r-lobby").onclick = () => { duo?.link.send({ t: "lobby-back" }); stopRace(); duoLobby(); });
    $("r-quit").onclick = () => { duoQuit(); goHome(); };
    return;
  }
  if (opts.cup) return cupResults(res, opts);
  $("r-again").onclick = () => { stopRace(); startRace(opts); };
  $("r-edit") && ($("r-edit").onclick = () => { stopRace(); showBoardFrom(opts.def); });
  $("r-quit").onclick = () => goHome();
}
function goHome() { stopRace(); if (location.hash === "#accueil" || location.hash === "") { current = null; route(); } else location.hash = "#accueil"; }
function dailyTable(def, myT) {
  const rv = dailyRivals(buildCourse(def), def);
  const all = [...rv, { n: "Toi", t: myT, me: true }].sort((a, b) => a.t - b.t);
  const myIdx = all.findIndex(e => e.me);
  const shown = all.slice(0, 6); if (myIdx >= 6) shown.push(all[myIdx]);
  return `<table class="restable">${shown.map(e => `<tr class="${e.me ? "me" : ""}"><td>${all.indexOf(e) + 1}</td><td>${esc(e.n)}</td><td>${fmt(e.t)}</td></tr>`).join("")}</table>`;
}

// ---------- manette téléphone : le téléphone scanne un QR code et devient la manette ----------
let hub = null, padIv = 0, padSlots = new Set();
const padHub = () => hub ||= new PadHub({ onChange: padChanged, onAction: padAction });
function padChanged() {
  const now = new Set(hub.conns.map(e => e.slot));
  for (const s of now) if (!padSlots.has(s)) toast(`📱 Manette du joueur ${s + 1} connectée !`);
  for (const s of padSlots) if (!now.has(s)) toast(`📱 Manette du joueur ${s + 1} déconnectée`);
  padSlots = now;
  const b = $("pad-btn"); b.classList.toggle("on", now.size > 0); b.dataset.n = now.size || "";
  renderPadList();
  clearInterval(padIv); padIv = now.size ? setInterval(padStatus, 150) : 0;
  padStatus();
}
function renderPadList() {
  const el = $("qr-players"); if (!el) return;
  const on = new Set(hub?.conns.map(e => e.slot) || []);
  el.innerHTML = [0, 1].map(s => `<div class="qp p${s} ${on.has(s) ? "on" : ""}"><i></i><span>Joueur ${s + 1}</span><b>${on.has(s) ? "Connecté" : s ? "2e téléphone : duel" : "En attente…"}</b></div>`).join("");
  const h = $("qr-title"); if (h) h.textContent = on.size ? "Manette connectée !" : "Scanne-moi";
}
// ce que le téléphone affiche : menu, manette, pause ou résultats
function padState(slot) {
  if (!race) return { s: "menu", n: hub?.count || 0 };
  if (!$("results").hidden) return { s: "res", tandem: race.tandem, host: race.role !== "guest" };
  const st = race.status(slot) || { s: "racing" };
  return { ...st, p: race.paused ? 1 : 0, tandem: race.tandem ? 1 : 0, duel: race.mode === "duel" ? 1 : 0 };
}
function padStatus() { if (hub) for (const e of hub.conns) hub.send(e.slot, { t: "st", ...padState(e.slot) }); }
function padAction(a, slot) {
  const res = race && !$("results").hidden, rnd = () => presetById(PRESETS[Math.floor(Math.random() * PRESETS.length)].id);
  if (a === "pause") race?.paused ? resume() : pause();
  else if (a === "resume") resume();
  else if (a === "cam") race?.views.forEach(v => { if (race.views.length === 1 || v.boat.player === slot) race.cycleCam(v); });
  else if (a === "restart") { if (race && !race.tandem && !res) $("p-restart").click(); }
  else if (a === "quit") { if (res) $("r-quit")?.click(); else if (race) $("p-quit").click(); }
  else if (a === "again") { if (res) $("r-again")?.click(); }
  else if (race) return;
  else if (a === "quick") { closeModal(); startRace({ def: rnd(), mode: "race", from: "accueil" }); }
  else if (a === "daily") { closeModal(); launchMode("daily"); }
  else if (a === "duel") { closeModal(); const S = state(), b1 = selectedBoat(), b2 = S.boats.find(b => b.id !== S.sel) || b1; startRace({ def: rnd(), mode: "duel", withAI: true, boat: b1, boat2: b2, from: "accueil" }); }
  padStatus();
}
async function showPadQR() {
  modal(`<p class="eyebrow">Manette téléphone</p><h2 id="qr-title">Scanne-moi</h2>
    <div class="qr-wrap">
      <div class="qr-card"><canvas id="qr-cv" width="8" height="8"></canvas><span class="qr-wait" id="qr-wait"><i></i>Connexion…</span></div>
      <div class="qr-side">
        <ol class="qr-steps"><li>Ouvre l'appareil photo de ton téléphone</li><li>Vise le QR code et touche le lien</li><li>Ton téléphone devient la manette, la course s'affiche ici</li></ol>
        <div class="qr-code"><span>Code</span><b id="qr-code">····</b></div>
        <p class="qr-url" id="qr-url"></p>
        <div class="qr-players" id="qr-players"></div>
      </div>
    </div>
    <p class="muted small">Pagaie gauche / droite, auto, rétro, sprint, coup de pied, super-pouvoir, vue et pause : toutes les touches sont sur le téléphone. Deux téléphones = deux joueurs en écran partagé.</p>
    <div class="row"><button class="btn" data-close>${race ? "Retour à la course" : "C'est bon"}</button>${race ? "" : `<button class="btn ghost" id="qr-play">Course rapide</button>`}</div>`);
  $("modal-panel").classList.add("wide");
  renderPadList();
  $("qr-play") && ($("qr-play").onclick = () => padAction("quick"));
  try {
    const h = padHub(); await h.start();
    if (!$("qr-cv")) return; // fenêtre fermée entre-temps
    const url = h.url();
    $("qr-code").textContent = h.code; $("qr-url").textContent = url.replace(/^https?:\/\//, "");
    await drawQR($("qr-cv"), url); $("qr-wait").hidden = true;
  } catch (e) {
    console.warn(e);
    const w = $("qr-wait"); if (w) { w.textContent = netError(e); w.classList.add("err"); }
  }
}
async function drawQR(cv, text) {
  const { default: qrcode } = await import("../vendor/qrcode.mjs");
  const qr = qrcode(0, "M"); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 3, px = Math.max(4, Math.floor(300 / (n + q * 2))), W = (n + q * 2) * px;
  cv.width = cv.height = W;
  const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, W); ctx.fillStyle = "#120b44";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + q) * px, (r + q) * px, px, px);
}

// ---------- Duo en ligne : un kayak tandem, deux PC (l'un à l'avant, l'autre à l'arrière) ----------
let duo = null;
const nick = () => state().settings.nick || "";
function duoMe() { const b = selectedBoat(); return { name: (nick() || "Pagayeur").slice(0, 14), colors: { ...defaultBoat().colors, ...b.colors }, num: b.num || "7", pattern: b.pattern || "uni", stripe: b.stripe !== false }; }
function showOnline(code, err) {
  if (duo) return duoLobby();
  modal(`<p class="eyebrow">Duo en ligne · deux PC</p><h2>Un tandem pour deux</h2>
    <p class="muted">Ton pote et toi dans le même kayak K2 : l'un pagaie à l'avant, l'autre à l'arrière, chacun sur son PC. Plantez vos pales <b>du même côté au même moment</b> pour le bonus <b>Synchro</b>.</p>
    <label class="field duo-nick"><span>Ton pseudo</span><input id="duo-nick" maxlength="14" placeholder="Pagayeur" autocomplete="nickname" value="${esc(nick())}"></label>
    <div class="duo-pick">
      <button class="btn" id="duo-create">Créer une partie</button>
      <div class="duo-join"><input id="duo-code" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false" aria-label="Code de la partie" value="${esc(code || "")}"><button class="btn ghost" id="duo-join">Rejoindre</button></div>
    </div>
    <p class="duo-err" id="duo-err">${esc(err || "")}</p>
    <button class="btn ghost full" data-close>Annuler</button>`);
  const keep = () => { state().settings.nick = $("duo-nick").value.trim().slice(0, 14); save(); };
  $("duo-create").onclick = () => { keep(); duoHost(); };
  $("duo-join").onclick = () => {
    keep(); const c = cleanCode($("duo-code").value);
    if (c.length !== 5) { $("duo-err").textContent = "Entre le code à 5 caractères donné par ton pote."; $("duo-code").focus(); return; }
    duoJoin(c);
  };
  $("duo-code").oninput = e => e.target.value = cleanCode(e.target.value);
  $("duo-code").onkeydown = e => { if (e.key === "Enter") $("duo-join").click(); };
  if (code && !err) { if (nick()) $("duo-join").click(); else { $("duo-nick").focus(); $("duo-err").textContent = "Choisis ton pseudo puis « Rejoindre »."; } }
}
function duoBusy(title) {
  modal(`<p class="eyebrow">Duo en ligne</p><h2>${title}</h2><div class="duo-spin"><i></i></div><button class="btn ghost full" id="duo-cancel">Annuler</button>`, true);
  $("duo-cancel").onclick = duoQuit;
}
function duoNew(role) {
  const link = new DuoLink({ onOpen: duoOpen, onData: duoData, onClose: () => duoLost("La connexion avec ton coéquipier a été coupée.") });
  duo = { link, role, me: duoMe(), mate: null, hostSeat: 0, river: PRESETS[0].id };
  return link;
}
async function duoHost() {
  duoBusy("Création de la partie…");
  const link = duoNew("host");
  try { await link.host(); } catch (e) { return duoFail(link, e); }
  if (duo?.link === link) duoLobby();
}
async function duoJoin(code) {
  duoBusy("Connexion…");
  const link = duoNew("guest");
  try { await link.join(code); } catch (e) { return duoFail(link, e, code); }
}
function duoFail(link, e, code) {
  console.warn(e); link.close();
  if (duo?.link !== link) return; // annulé entre-temps
  duo = null; showOnline(code, netError(e));
}
function duoOpen() { duo.link.send({ t: "hello", me: duo.me }); if (!race) duoLobby(); }
function duoLost(text) {
  if (!duo) return;
  const inRace = !!race?.tandem;
  duo.link.close(); duo = null; PARTNER.clear();
  if (inRace) goHome();
  modal(`<p class="eyebrow">Duo en ligne</p><h2>Duo terminé</h2><p class="muted">${esc(text)}</p>
    <div class="row"><button class="btn" id="duo-again">Nouvelle partie</button><button class="btn ghost" data-close>Fermer</button></div>`);
  $("duo-again").onclick = () => showOnline();
}
function duoQuit() {
  const d = duo; duo = null; PARTNER.clear();
  if (d) { d.link.send({ t: "bye" }); setTimeout(() => d.link.close(), 300); }
  closeModal();
}
function duoLobby() {
  const d = duo; if (!d) return;
  const host = d.role === "host", my = host ? d.hostSeat : 1 - d.hostSeat;
  const nm = i => i === my ? `${esc(d.me.name)}<small>toi</small>` : d.mate ? esc(d.mate.name) : `<i class="wait">En attente…</i>`;
  const P = PRESETS.find(p => p.id === d.river), scroll = document.querySelector(".duo-rivers")?.scrollTop || 0;
  modal(`<p class="eyebrow">Duo en ligne · ${host ? "ta partie" : "tu as rejoint la partie"}</p><h2>${d.mate ? "Équipage au complet !" : "En attente de ton pote"}</h2>
    ${host ? `<div class="duo-share"><div class="duo-code"><span>Code</span><b>${d.link.code}</b></div><button class="btn ghost small" id="duo-copy">Copier le lien</button></div>
      <p class="muted small">Envoie ce code ou le lien à ton pote : sur son PC, « Duo en ligne » puis « Rejoindre ».</p>` : ""}
    <div class="duo-seats">
      <div class="seat ${my === 0 ? "me" : ""}"><span>Avant</span><b>${nm(0)}</b><em>donne le rythme</em></div>
      ${host ? `<button class="swap" id="duo-swap" title="Échanger les places" aria-label="Échanger les places">⇄</button>` : `<span class="swap">⇄</span>`}
      <div class="seat ${my === 1 ? "me" : ""}"><span>Arrière</span><b>${nm(1)}</b><em>tient le cap</em></div>
    </div>
    <p class="eyebrow" style="margin:.3rem 0 0">Rivière</p>
    ${host ? `<div class="duo-rivers">${PRESETS.map(p => `<button class="btn ${p.id === d.river ? "" : "ghost"} small" data-river="${p.id}">${BIOMES[p.biome]?.emoji || ""} ${esc(p.name)}</button>`).join("")}</div>
      <button class="btn big full" id="duo-go" ${d.mate ? "" : "disabled"}>${d.mate ? "C'est parti !" : "En attente du coéquipier…"}</button>`
    : `<p class="duo-river">${P ? `${BIOMES[P.biome]?.emoji || ""} ${esc(P.name)}` : "…"}</p><p class="muted small">L'hôte choisit la rivière et lance la course.</p>`}
    <button class="btn ghost full" id="duo-cancel">Quitter le duo</button>`, true);
  if (host) $("modal-panel").classList.add("wide");
  const rv = document.querySelector(".duo-rivers"); if (rv) rv.scrollTop = scroll;
  $("duo-cancel").onclick = duoQuit;
  if (!host) return;
  $("duo-copy").onclick = () => { const u = d.link.url(); navigator.clipboard?.writeText(u).then(() => toast("Lien copié : envoie-le à ton pote !"), () => prompt("Lien à envoyer :", u)); };
  $("duo-swap").onclick = () => { d.hostSeat = 1 - d.hostSeat; duoSync(); duoLobby(); };
  document.querySelectorAll("[data-river]").forEach(b => b.onclick = () => { d.river = b.dataset.river; duoSync(); duoLobby(); });
  $("duo-go").onclick = duoStart;
}
function duoSync() { duo?.link.send({ t: "lobby", hostSeat: duo.hostSeat, river: duo.river }); }
function duoData(m) {
  const d = duo; if (!d) return;
  switch (m.t) {
    case "hello":
      d.mate = { name: String(m.me?.name || "Pote").slice(0, 14), colors: { ...defaultBoat().colors, ...(m.me?.colors || {}) }, num: String(m.me?.num || "7").slice(0, 3), pattern: PATTERNS[m.me?.pattern] ? m.me.pattern : "uni", stripe: m.me?.stripe !== false };
      if (d.role === "host") { duoSync(); toast(`${d.mate.name} a rejoint ton tandem !`); }
      if (!race) duoLobby();
      break;
    case "lobby": if (d.role === "guest") { d.hostSeat = m.hostSeat ? 1 : 0; d.river = m.river; if (!race) duoLobby(); } break;
    case "start": if (d.role === "guest") duoBegin(m, "guest"); break;
    case "k": PARTNER.set(m.k, m.v, m.q); break;
    case "pause": if (race?.tandem) m.on ? pause(true) : resume(true); break;
    case "end": if (d.role === "guest" && race?.tandem && !race.done) { race.done = true; showResults(m.res, lastRace, lastRace.key, lastRace.boatUsed); } break;
    case "again": if (d.role === "host" && race?.done) { toast(`${d.mate?.name || "Ton pote"} relance !`); duoStart(); } break;
    case "lobby-back": if (d.role === "guest") { stopRace(); duoLobby(); } break;
    case "bye": duoLost(`${d.mate?.name || "Ton coéquipier"} a quitté le duo.`); break;
    default: race?.netIn(m);
  }
}
// l'hôte lance la course : même rivière, même bateau et mêmes rivaux sur les deux PC
function duoStart() {
  const d = duo; if (!d?.mate || !d.link.open) return;
  const def = presetById(d.river) || presetById(PRESETS[0].id);
  const [f, r] = d.hostSeat === 0 ? [d.me, d.mate] : [d.mate, d.me];
  const boat = { id: "tandem", hull: "k2", name: `${f.name} & ${r.name}`, num: f.num, stripe: f.stripe !== false, pattern: f.pattern || "uni", colors: { ...f.colors } };
  const crew2 = { name: r.name, vest: r.colors.vest, helmet: r.colors.helmet };
  const msg = { t: "start", def, boat, crew2, crew: [f.name, r.name], seat: 1 - d.hostSeat };
  d.link.send(msg);
  duoBegin({ ...msg, seat: d.hostSeat }, "host");
}
function duoBegin(m, role) {
  closeModal(); stopRace(); $("results").hidden = true; PARTNER.clear();
  startRace({ def: m.def, mode: "tandem", role, net: duo.link, seat: m.seat ? 1 : 0, boat: m.boat, crew2: m.crew2, crew: m.crew, from: "accueil" });
  if (role === "guest" && race) duo.link.send({ t: "ready" });
}

// ---------- atelier ----------
let edit;
function showBuilder() {
  const S = state();
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const src = S.boats.find(b => b.id === q.get("id"));
  edit = src ? JSON.parse(JSON.stringify(src)) : defaultBoat(q.get("hull") && S.owned.includes(q.get("hull")) ? q.get("hull") : "slalom");
  if (!src) edit.id = "b" + Date.now().toString(36);
  edit.colors = colorsOf(edit.colors); edit.pattern ||= "uni"; // anciens bateaux : couleurs de motif par défaut
  if (!viewer) viewer = new BoatViewer($("builder-3d"), edit);
  else viewer.set(edit);
  renderBuilder();
}
function renderBuilder() {
  const S = state();
  $("hulls").innerHTML = HULL_ORDER.map(h => { const H = HULLS[h], own = S.owned.includes(h); return `<button class="hull ${h === edit.hull ? "on" : ""} ${own ? "" : "locked"}" data-h="${h}">${H.short}<small>${own ? H.desc : H.price.toLocaleString("fr-FR") + " gouttes"}</small></button>`; }).join("");
  document.querySelectorAll("#hulls .hull").forEach(b => b.onclick = () => {
    const h = b.dataset.h;
    if (!S.owned.includes(h)) { toast("Coque verrouillée : débloque-la dans la boutique."); return; }
    edit.hull = h; viewer.set(edit); renderBuilder();
  });
  renderSkins();
  $("patterns").innerHTML = PATTERN_ORDER.map(k => `<button data-pat="${k}" class="${edit.pattern === k ? "on" : ""}">${PATTERNS[k].name}</button>`).join("");
  document.querySelectorAll("#patterns button").forEach(b => b.onclick = () => { edit.pattern = b.dataset.pat; viewer.set(edit); renderBuilder(); });
  $("colors").innerHTML = COLOR_PARTS.map(([k, label]) => `<div class="colorrow"><span>${label}</span>${PALETTE.map(c => `<button class="sw ${(edit.colors[k] || "").toLowerCase() === c.toLowerCase() ? "on" : ""}" style="background:${c}" data-p="${k}" data-c="${c}" aria-label="${label} ${c}"></button>`).join("")}<input type="color" value="${edit.colors[k]}" data-p="${k}" aria-label="${label} : autre couleur"></div>`).join("");
  document.querySelectorAll("#colors .sw").forEach(b => b.onclick = () => { edit.colors[b.dataset.p] = b.dataset.c; viewer.set(edit); renderBuilder(); });
  document.querySelectorAll("#colors input").forEach(i => i.oninput = () => { edit.colors[i.dataset.p] = i.value; viewer.set(edit); });
  $("opt-stripe").checked = !!edit.stripe; $("opt-stripe").onchange = e => { edit.stripe = e.target.checked; viewer.set(edit); };
  $("opt-name").value = edit.name; $("opt-name").oninput = e => edit.name = e.target.value || "Mon kayak";
  $("opt-num").value = edit.num; $("opt-num").oninput = e => edit.num = e.target.value.replace(/\D/g, "").slice(0, 3);
  const H = HULLS[edit.hull], all = Object.values(HULLS), nrm = (k, v) => { const a = Math.min(...all.map(h => h[k])), b = Math.max(...all.map(h => h[k])); return .15 + .85 * (v - a) / (b - a); };
  const bars = [["Vitesse", nrm("vmax", H.vmax)], ["Accélération", nrm("accel", H.accel)], ["Maniabilité", nrm("turn", H.turn)], ["Stabilité", H.stab]];
  $("builder-stats").innerHTML = bars.map(([l, v]) => `<div class="stat"><span>${l}</span><div class="bar"><i style="width:${Math.round(Math.max(.08, Math.min(1, v)) * 100)}%"></i></div></div>`).join("");
  $("builder-msg").textContent = "";
}
// galerie de skins : un clic habille le bateau (coque, nom et numéro gardés), puis tout reste modifiable
let skinFilter = "all"; const thumbs = {};
function renderSkins() {
  const rars = ["all", "c", "r", "e", "l", "m"], lab = { all: "Tous", c: "Classiques", r: "Rares", e: "Épiques", l: "Légendaires", m: "Mythique" };
  $("skin-filter").innerHTML = rars.map(r => `<button data-r="${r}" class="${skinFilter === r ? "on" : ""}">${lab[r]}</button>`).join("");
  document.querySelectorAll("#skin-filter button").forEach(b => b.onclick = () => { skinFilter = b.dataset.r; renderSkins(); });
  const list = SKINS.filter(k => skinFilter === "all" || k.rar === skinFilter);
  $("skin-count").textContent = `${SKINS.length} looks`;
  const el = $("skins");
  el.innerHTML = list.map(k => `<button class="skin r-${RARITY[k.rar][0]} ${edit.skin === k.id ? "on" : ""}" data-skin="${k.id}"><img alt="" data-t="${k.id}"><b>${esc(k.name)}</b><small>${RARITY[k.rar][1]} · ${PATTERNS[k.pattern].name}</small></button>`).join("");
  el.querySelectorAll("img[data-t]").forEach(img => { const id = img.dataset.t; img.src = thumbs[id] ||= skinThumb(skinById(id)).toDataURL(); });
  el.querySelectorAll("[data-skin]").forEach(b => b.onclick = () => { applySkin(edit, skinById(b.dataset.skin)); viewer.set(edit); renderBuilder(); });
}
$("skin-random").onclick = () => {
  const pick = a => a[Math.floor(Math.random() * a.length)], base = pick(SKINS);
  edit.pattern = pick(PATTERN_ORDER.filter(p => p !== "uni")); edit.stripe = Math.random() < .5; edit.skin = null;
  const c = base.colors, P = PALETTE.concat(["#0d1838", "#E8B32A", "#bff7e8", "#FFD1E3"]);
  edit.colors = { ...c, accent: pick(P.filter(x => x !== c.hull)), accent2: pick(P.filter(x => x !== c.hull)) };
  viewer.set(edit); renderBuilder();
};
function saveBoat() {
  const S = state(); edit.name = (edit.name || "Mon kayak").slice(0, 18);
  const i = S.boats.findIndex(b => b.id === edit.id);
  if (i >= 0) S.boats[i] = JSON.parse(JSON.stringify(edit)); else S.boats.push(JSON.parse(JSON.stringify(edit)));
  S.sel = edit.id; save();
}
$("builder-save").onclick = () => { saveBoat(); toast("« " + edit.name + " » est au garage et sélectionné."); location.hash = "#garage"; };
$("builder-race").onclick = () => { saveBoat(); const d = state().draft?.pts?.length > 5 ? state().draft : presetById("lac"); startRace({ def: JSON.parse(JSON.stringify(d)), mode: "race", from: "garage" }); };

// ---------- rareté (couleur des tuiles) ----------
const RAR = [[10000, "mythic", "Mythique"], [5000, "legend", "Légendaire"], [3000, "epic", "Épique"], [1500, "rare", "Rare"], [0, "uncommon", "Classique"]];
const rarity = h => RAR.find(r => (HULLS[h]?.price || 0) >= r[0]);
const BIOME_RAR = { foret: ["uncommon", "Forêt"], tropical: ["rare", "Tropical"], lave: ["legend", "Volcan"], banquise: ["rare", "Banquise"], canyon: ["epic", "Canyon"], marais: ["epic", "Marais"], automne: ["uncommon", "Automne"], sakura: ["rare", "Cerisiers"] };

// ---------- garage ----------
function showGarage() {
  const S = state(), el = $("garage-list");
  el.innerHTML = S.boats.map(b => `<article class="boat-card r-${rarity(b.hull)[1]} ${b.id === S.sel ? "sel" : ""}"><div class="art"><span class="rar">${rarity(b.hull)[2]}</span><img alt="" data-b="${b.id}"></div><div class="txt">
    <p class="eyebrow">${HULLS[b.hull].short} · n° ${esc(b.num)}</p><h3>${esc(b.name)}</h3>
    <div class="row">${b.id === S.sel ? `<span class="pill live">Sélectionné</span>` : `<button class="btn small" data-sel="${b.id}">Choisir</button>`}
    <a class="btn small ghost" href="#atelier?id=${b.id}">Modifier</a>${S.boats.length > 1 ? `<button class="btn small ghost" data-del="${b.id}" aria-label="Supprimer">✕</button>` : ""}</div></div></article>`).join("");
  el.querySelectorAll("[data-sel]").forEach(b => b.onclick = () => { S.sel = b.dataset.sel; save(); showGarage(); toast("Bateau sélectionné."); });
  el.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { if (!confirm("Supprimer ce bateau ?")) return; S.boats = S.boats.filter(x => x.id !== b.dataset.del); if (S.sel === b.dataset.del) S.sel = S.boats[0].id; save(); showGarage(); });
  let k = 0; const imgs = [...el.querySelectorAll("img[data-b]")];
  const next = () => { const img = imgs[k++]; if (!img) return; try { img.src = boatSnapshot(S.boats.find(b => b.id === img.dataset.b)); } catch { } setTimeout(next, 0); };
  next();
}

// ---------- boutique ----------
function showShop() {
  const S = state();
  const today = todayStr(), r = S.reward, can = r.last !== today;
  const yest = todayStr(new Date(Date.now() - 864e5));
  const streak = can ? (r.last === yest ? r.streak + 1 : 1) : r.streak;
  const amount = 100 + Math.min(6, streak - 1) * 25;
  $("reward-title").textContent = can ? `+${amount} gouttes` : "Déjà récupérée aujourd'hui";
  $("reward-text").textContent = `Série : ${streak} jour${streak > 1 ? "s" : ""}. Reviens chaque jour : jusqu'à +250 gouttes.`;
  $("reward-btn").disabled = !can;
  $("reward-btn").onclick = () => { S.reward = { last: today, streak }; save(); addCoins(amount); toast(`+${amount} gouttes !`); showShop(); };
  const el = $("shop-list");
  el.innerHTML = HULL_ORDER.filter(h => HULLS[h].price > 0).map(h => {
    const H = HULLS[h], own = S.owned.includes(h);
    const R = rarity(h);
    return `<article class="boat-card r-${R[1]}"><div class="art"><span class="rar">${R[2]}</span><img alt="" data-h="${h}"></div><div class="txt"><p class="eyebrow">${own ? "Débloqué" : "Coque"}</p><h3>${H.name}</h3><p class="muted small">${H.desc}</p>
      <div class="row">${own ? `<a class="btn small" href="#atelier?hull=${h}">Construire</a>` : `<button class="btn small" data-buy="${h}" ${S.coins < H.price ? "disabled" : ""}>${H.price.toLocaleString("fr-FR")} gouttes</button>`}</div></div></article>`;
  }).join("");
  el.querySelectorAll("[data-buy]").forEach(b => b.onclick = () => {
    const h = b.dataset.buy, H = HULLS[h];
    if (S.coins < H.price) return toast("Pas assez de gouttes : va pagayer !");
    S.owned.push(h); addCoins(-H.price); toast(H.name + " débloqué !"); showShop();
  });
  const imgs = [...el.querySelectorAll("img[data-h]")]; let k = 0;
  const next = () => { const img = imgs[k++]; if (!img) return; const h = img.dataset.h; try { img.src = boatSnapshot({ hull: h, name: "", num: "1", stripe: true, colors: { hull: HULLS[h].gold ? "#E8B32A" : "#2F7CF6", deck: HULLS[h].gold ? "#FFD966" : "#F4F1EA", stripe: "#FF7A1A", vest: "#FFC83D", helmet: "#F0553A", paddle: "#1E2428" } }); } catch { } setTimeout(next, 0); };
  next();
}

// ---------- rivières ----------
function showRivers(tab) {
  renderDiff();
  tab = tab || showRivers.tab || "celebres"; showRivers.tab = tab;
  document.querySelectorAll("#rivers-tab button").forEach(b => { b.classList.toggle("on", b.dataset.v === tab); b.onclick = () => showRivers(b.dataset.v); });
  const S = state(), el = $("rivers-list");
  const items = tab === "celebres" ? PRESETS.map(p => ({ def: presetDef(p), blurb: p.blurb, id: p.id })) : S.rivers.map(d => ({ def: d, blurb: "", id: d.id, mine: true }));
  if (!items.length) { el.innerHTML = `<div class="card"><h3>Aucune rivière enregistrée</h3><p class="muted">Dessine une rivière puis appuie sur « Enregistrer ».</p><a class="btn" href="#tableau">Dessiner</a></div>`; return; }
  el.innerHTML = items.map((it, k) => {
    const d = it.def, best = bestTime(courseKey(d));
    const R = BIOME_RAR[d.biome || "foret"] || BIOME_RAR.foret;
    return `<article class="boat-card river-card r-${R[0]}"><div class="art"><canvas data-k="${k}"></canvas><span class="rar">${R[1]}</span></div><div class="txt">
      <p class="river-meta">${BIOMES[d.biome || "foret"].emoji} ${BIOMES[d.biome || "foret"].short} · ${d.mode === "loop" ? "Boucle" + (d.laps > 1 ? " · " + d.laps + " tours" : "") : "A → B"} · courant ${d.current} % · rapides ${d.rapids} %</p>
      <h3>${esc(d.name)}</h3>${it.blurb ? `<p class="muted small">${it.blurb}</p>` : ""}
      <p class="river-meta">Ton record : ${fmt(best)}</p>
      <div class="row"><button class="btn small" data-go="${k}">Course</button><button class="btn small ghost" data-tt="${k}">Chrono</button><button class="btn small ghost" data-ed="${k}">Modifier</button>${it.mine ? `<button class="btn small ghost" data-rm="${k}" aria-label="Supprimer">✕</button>` : ""}</div></div></article>`;
  }).join("");
  requestAnimationFrame(() => el.querySelectorAll("canvas[data-k]").forEach(cv => thumb(cv, items[+cv.dataset.k].def, { arrows: true })));
  const get = k => JSON.parse(JSON.stringify(items[k].def));
  el.querySelectorAll("[data-go]").forEach(b => b.onclick = () => startRace({ def: get(+b.dataset.go), mode: "race", from: "rivieres" }));
  el.querySelectorAll("[data-tt]").forEach(b => b.onclick = () => { const d = get(+b.dataset.tt); startRace({ def: d, mode: "trial", from: "rivieres" }); });
  el.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => showBoardFrom(get(+b.dataset.ed)));
  el.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { if (!confirm("Supprimer cette rivière ?")) return; S.rivers.splice(+b.dataset.rm, 1); save(); showRivers("miennes"); });
}

// ---------- championnats : 4 rivières, des points à chaque course, un trophée au bout ----------
const TROPHY = ["", "🥇", "🥈", "🥉"];
function cupRivals(cup) { // toujours les 5 mêmes rivaux pour une coupe donnée
  const r = rng(hashStr("coupe-" + cup.id)), pool = RIVALS.slice(), out = [];
  while (out.length < 5) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}
const cupOpen = k => { const S = state(); return k < 2 || Object.keys(S.cups?.[CUPS[k - 1].id] || {}).length > 0; };
// Balade, Compétition et Élite ouvertes d'emblée ; Légende après un trophée en Élite, Miroir après un trophée en Légende
const classOpen = c => {
  const S = state(), got = cls => CUPS.some(cu => S.cups?.[cu.id]?.[cls]);
  return c === "legende" ? got("elite") : c === "miroir" ? got("legende") : true;
};
function showCups() {
  const S = state(); S.cups ||= {};
  let cls = showCups.cls || S.cupCls || "balade"; if (!classOpen(cls)) cls = "balade";
  $("cup-class").innerHTML = CUP_CLASSES.map(c => `<button data-v="${c.id}" class="${c.id === cls ? "on" : ""}" ${classOpen(c.id) ? "" : "disabled"}>${classOpen(c.id) ? c.icon : "🔒"} ${c.name}</button>`).join("");
  $("cup-class").querySelectorAll("button").forEach(b => b.onclick = () => { if (b.disabled) return; showCups.cls = S.cupCls = b.dataset.v; save(); showCups(); });
  const C = diffById(cls);
  $("cup-class-note").textContent = C.note;
  const el = $("cups-list");
  el.innerHTML = CUPS.map((cu, k) => {
    const open = cupOpen(k), got = S.cups[cu.id] || {};
    const rivers = cu.rivers.map(presetById);
    return `<article class="boat-card cup-card r-${cu.tone} ${open ? "" : "locked"}"><div class="art cup-art">${rivers.map((d, j) => `<canvas data-c="${k}" data-j="${j}"></canvas>`).join("")}<span class="cup-icon">${cu.icon}</span><span class="rar">${got[cls] ? TROPHY[got[cls]] + " " + C.name : C.name}</span></div><div class="txt">
      <h3>${cu.name}</h3><p class="muted small">${cu.blurb}</p>
      <ol class="cup-rivers">${rivers.map(d => `<li>${BIOMES[d.biome || "foret"].emoji} ${esc(d.name)}</li>`).join("")}</ol>
      <div class="cup-trophies">${CUP_CLASSES.map(c => `<span title="${c.name}" class="${got[c.id] ? "on" : ""}">${got[c.id] ? TROPHY[got[c.id]] : "·"}<small>${c.short || c.name}</small></span>`).join("")}</div>
      <div class="row">${open ? `<button class="btn small" data-cup="${k}">Lancer la coupe</button>` : `<span class="muted small">🔒 Gagne un trophée dans la ${CUPS[k - 1].name}</span>`}</div></div></article>`;
  }).join("");
  requestAnimationFrame(() => el.querySelectorAll("canvas[data-c]").forEach(cv => thumb(cv, presetById(CUPS[+cv.dataset.c].rivers[+cv.dataset.j]), {})));
  el.querySelectorAll("[data-cup]").forEach(b => b.onclick = () => startCup(CUPS[+b.dataset.cup], C));
}
function startCup(cu, C) {
  const cup = { id: cu.id, name: cu.name, icon: cu.icon, cls: C.id, clsName: C.name, mirror: !!C.mirror, coins: C.coins, rivers: cu.rivers, rivals: cupRivals(cu), i: 0, pts: {}, last: {} };
  cupRace(cup);
}
function cupRace(cup) {
  stopRace();
  const d = presetById(cup.rivers[cup.i]);
  startRace({ def: cup.mirror ? mirrorDef(d) : d, mode: "race", from: "coupes", cup });
  toast(`${cup.icon} ${cup.name} · ${cup.clsName} · course ${cup.i + 1}/${cup.rivers.length}`);
}
function cupStandings(cup, meName) {
  const rows = [{ k: "__me", n: meName, c: "var(--yellow)", me: true }, ...cup.rivals.map(([n, c]) => ({ k: n, n, c }))];
  rows.forEach(r => { r.p = cup.pts[r.k] || 0; r.l = cup.last[r.k] || 9; });
  return rows.sort((a, b) => b.p - a.p || a.l - b.l);
}
function cupResults(res, opts) {
  const cup = opts.cup, S = state(), boat = opts.boatUsed || selectedBoat();
  if (cup.done !== cup.i) { // une seule fois par course
    cup.done = cup.i;
    res.boats.forEach(b => { const k = b.player === 0 ? "__me" : b.name; cup.pts[k] = (cup.pts[k] || 0) + (CUP_POINTS[b.place - 1] || 0); cup.last[k] = b.place; cup.gain ||= {}; cup.gain[k] = CUP_POINTS[b.place - 1] || 0; });
  }
  const meName = "Toi · " + boat.name, table = cupStandings(cup, meName), last = cup.i === cup.rivers.length - 1;
  const panel = $("results-panel");
  // le classement du championnat s'ajoute sous le résultat de la course
  $("r-again")?.parentElement.remove();
  const standings = `<div class="cup-standings"><p class="eyebrow">${cup.icon} ${esc(cup.name)} · ${esc(cup.clsName)} · après ${cup.i + 1} course${cup.i ? "s" : ""} sur ${cup.rivers.length}</p>
    <table class="restable">${table.map((r, k) => `<tr class="${r.me ? "me" : ""}"><td>${k + 1}</td><td><i class="dot" style="background:${r.c}"></i>${esc(r.n)}</td><td class="gain">+${cup.gain[r.k] || 0}</td><td><b>${r.p}</b> pts</td></tr>`).join("")}</table></div>`;
  panel.insertAdjacentHTML("beforeend", standings + `<div class="row">${last ? `<button class="btn" id="r-again">Voir le podium 🏆</button>` : `<button class="btn" id="r-again">Course suivante › ${esc(presetById(cup.rivers[cup.i + 1]).name)}</button>`}<button class="btn ghost" id="r-quit">Abandonner la coupe</button></div>`);
  $("r-again").onclick = () => { if (last) return cupPodium(cup, table); cup.i++; cupRace(cup); };
  $("r-quit").onclick = () => { if (!last && !confirm("Abandonner le championnat ? Les points seront perdus.")) return; stopRace(); location.hash = "#coupes"; if (current === "coupes") { current = null; route(); } };
}
function cupPodium(cup, table) {
  const S = state(); S.cups ||= {};
  const rank = table.findIndex(r => r.me) + 1, trophy = rank <= 3 ? rank : 0;
  const prev = S.cups[cup.id]?.[cup.cls], idx = CUPS.findIndex(c => c.id === cup.id);
  const was = [idx + 1 < CUPS.length && cupOpen(idx + 1), classOpen("legende"), classOpen("miroir")];
  const better = trophy && (!prev || trophy < prev);
  if (better) (S.cups[cup.id] ||= {})[cup.cls] = trophy;
  const bonus = trophy ? Math.round([500, 300, 200][trophy - 1] * cup.coins) : Math.round(60 * cup.coins);
  addCoins(bonus); save();
  const news = [idx + 1 < CUPS.length && !was[0] && cupOpen(idx + 1) && `${CUPS[idx + 1].icon} ${CUPS[idx + 1].name} débloquée !`, !was[1] && classOpen("legende") && "👑 Niveau Légende débloqué !", !was[2] && classOpen("miroir") && "🪞 Niveau Miroir débloqué !"].filter(Boolean);
  const pod = [table[1], table[0], table[2]].map((r, j) => `<div class="pod p${[2, 1, 3][j]} ${r.me ? "me" : ""}"><span class="who"><i class="dot" style="background:${r.c}"></i>${esc(r.n)}</span><span class="pts">${r.p} pts</span><div class="step">${[2, 1, 3][j]}</div></div>`).join("");
  $("results-panel").className = "panel wide results" + (trophy === 1 ? " win" : "");
  $("results-panel").innerHTML = `<p class="eyebrow">${cup.icon} ${esc(cup.name)} · ${esc(cup.clsName)}</p>
    <div class="row" style="justify-content:space-between"><h2>${trophy === 1 ? "Champion !" : trophy ? `${rank}e du championnat` : `${rank}e : pas de trophée`}</h2><span class="medal">${TROPHY[trophy] || "🏁"}</span></div>
    <div class="podium">${pod}</div>
    ${trophy ? `<p class="cup-msg">${["", "Coupe d'or", "Coupe d'argent", "Coupe de bronze"][trophy]} ${better ? "remportée !" : "(ton meilleur trophée reste " + TROPHY[prev] + ")"}</p>` : `<p class="cup-msg">Termine dans les 3 premiers pour décrocher une coupe.</p>`}
    ${news.map(t => `<p class="cup-msg new">🔓 ${t}</p>`).join("")}
    <div class="earn"><i class="drop"></i> +${bonus} gouttes de championnat</div>
    <div class="row"><button class="btn" id="r-again">Rejouer la coupe</button><button class="btn ghost" id="r-quit">Championnats</button></div>`;
  $("results-panel").scrollTop = 0; $("results").scrollTop = 0;
  $("r-again").onclick = () => startCup(CUPS[idx], CUP_CLASSES.find(c => c.id === cup.cls));
  $("r-quit").onclick = () => { stopRace(); location.hash = "#coupes"; if (current === "coupes") { current = null; route(); } };
  padStatus();
}

// ---------- stats ----------
function showStats() {
  const s = state().stats, S = state();
  const cards = [["Courses", s.races], ["Victoires", s.wins], ["Podiums", s.podiums], ["Distance pagayée", (s.meters / 1000).toFixed(1) + " km"], ["Temps sur l'eau", Math.floor(s.seconds / 60) + " min"], ["Bateaux", S.boats.length], ["Rivières enregistrées", S.rivers.length], ["Gouttes", S.coins.toLocaleString("fr-FR")]];
  $("stats-grid").innerHTML = cards.map(([l, v]) => `<div class="card"><span class="muted small">${l}</span><b>${v}</b></div>`).join("");
}

// ---------- démarrage ----------
initBoard(app);
coins();
route();
$("pad-btn").onclick = () => showPadQR();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });

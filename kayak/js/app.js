// KAYAK'EAU'BéMé : navigation, accueil, défi du jour, atelier, garage, boutique, rivières, lancement des courses et résultats.
import { load, save, state, selectedBoat, addCoins, recordTime, bestTime, fmt, todayStr, HULLS, HULL_ORDER, PALETTE, COLOR_PARTS, MODES, PRESETS, RIVALS, BIOMES, defaultBoat } from "./data.js?v=9";
import { buildCourse, presetById, presetDef, dailyDef, sprintDef, courseKey, thumb, rng, hashStr } from "./course.js?v=9";
import { initBoard, showBoard, decodeDef } from "./board.js?v=9";
import { Race, BoatViewer, boatSnapshot } from "./race.js?v=9";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
load();

// ---------- outils ----------
let toastT;
function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2600); }
function coins() { $("coins").textContent = state().coins.toLocaleString("fr-FR"); }
document.addEventListener("coins", coins);
function modal(html) { $("modal-panel").innerHTML = html; $("modal").hidden = false; }
$("modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-close]")) $("modal").hidden = true; });

const app = { toast, startRace, modal, pickDuo: d => pickDuo(d) };

// ---------- navigation ----------
const SCREENS = ["accueil", "modes", "tableau", "atelier", "garage", "boutique", "rivieres", "stats", "aide"];
let current = null, heroRace = null, viewer = null;
function route() {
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
    atelier: showBuilder, garage: showGarage, boutique: showShop, rivieres: () => showRivers(params.get("t")), stats: showStats, aide: () => { } })[scr]();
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

function showModes() { const el = $("all-modes"); el.innerHTML = ""; MODES.forEach(m => el.appendChild(modeCard(m, true))); }

function launchMode(id) {
  $("modal").hidden = true;
  if (id === "draw") return location.hash = "#tableau";
  if (id === "rivers") return location.hash = "#rivieres";
  if (id === "daily") { const d = dailyDef(); return startRace({ def: d, mode: "daily", from: "accueil" }); }
  if (id === "slalom") return startRace({ def: presetById("olympique"), mode: "race", from: "accueil" }); // ancien lien : plus de slalom
  if (id === "descente") return startRace({ def: presetById("gorges"), mode: "race", from: "accueil" });
  if (id === "sprint") return startRace({ def: sprintDef(), mode: "sprint", from: "accueil" });
  if (id === "cross") { const d = presetById("glacier"); d.gates = 0; return startRace({ def: d, mode: "cross", from: "accueil" }); }
  if (id === "duel" || id === "duo") return pickDuo();
  if (id === "volcan") return startRace({ def: presetById("volcan"), mode: "race", from: "accueil" });
  if (id === "lagon") return startRace({ def: presetById("lagon"), mode: "race", from: "accueil" });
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
  checkRotate();
  try {
    race = new Race($("race-canvas"), $("hud"), {
      def, mode: opts.mode, boat, boat2: opts.boat2, withAI: opts.withAI, ghost: ghost?.f ? ghost : null, ghostBoat: ghost?.boat, seed: def.seed, camMode: S.settings.cam || 0,
      onPause: pause, onResume: resume, onError: raceFailed, onCam: m => { S.settings.cam = m; save(); },
      onFinish: res => showResults(res, opts, key, boat),
    });
  } catch (e) { raceFailed(e); return; }
  race.key = key;
  window.pagaieRace = race; // pratique pour déboguer depuis la console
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
function pause() { if (!race || race.done) return; race.pause(); $("pause").hidden = false; }
function resume() { if (!race) return; $("pause").hidden = true; race.resume(); }
$("pause-btn").onclick = () => race?.paused ? resume() : pause();
$("cam-btn").onclick = e => { e.currentTarget.blur(); race?.views.forEach(v => race.cycleCam(v)); };
$("p-resume").onclick = resume;
$("p-restart").onclick = () => { const o = lastRace; stopRace(); startRace(o); };
$("p-edit").onclick = () => { const o = lastRace; stopRace(); if (o.def.sprint) { location.hash = "#modes"; route(); return; } showBoardFrom(o.def); };
$("p-quit").onclick = () => { const from = lastRace?.from || "accueil"; stopRace(); if (location.hash.slice(1).split("?")[0] === from) { current = null; route(); } else location.hash = "#" + from; };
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
  html += `<div class="earn"><i class="drop"></i> +${earned} gouttes</div>
    <div class="row"><button class="btn" id="r-again">Rejouer</button>${opts.def.sprint ? "" : `<button class="btn ghost" id="r-edit">Modifier la rivière</button>`}<button class="btn ghost" id="r-quit">Accueil</button></div>`;
  const win = opts.mode === "duel" || (solo ? bestTime(key) === me.total : me.place === 1);
  $("results-panel").className = "panel wide results" + (win ? " win" : "");
  $("results-panel").innerHTML = html; $("results").hidden = false;
  $("r-again").onclick = () => { stopRace(); startRace(opts); };
  $("r-edit") && ($("r-edit").onclick = () => { stopRace(); showBoardFrom(opts.def); });
  $("r-quit").onclick = () => { stopRace(); if (location.hash === "#accueil" || location.hash === "") { current = null; route(); } else location.hash = "#accueil"; };
}
function dailyTable(def, myT) {
  const rv = dailyRivals(buildCourse(def), def);
  const all = [...rv, { n: "Toi", t: myT, me: true }].sort((a, b) => a.t - b.t);
  const myIdx = all.findIndex(e => e.me);
  const shown = all.slice(0, 6); if (myIdx >= 6) shown.push(all[myIdx]);
  return `<table class="restable">${shown.map(e => `<tr class="${e.me ? "me" : ""}"><td>${all.indexOf(e) + 1}</td><td>${esc(e.n)}</td><td>${fmt(e.t)}</td></tr>`).join("")}</table>`;
}

// ---------- atelier ----------
let edit;
function showBuilder() {
  const S = state();
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const src = S.boats.find(b => b.id === q.get("id"));
  edit = src ? JSON.parse(JSON.stringify(src)) : defaultBoat(q.get("hull") && S.owned.includes(q.get("hull")) ? q.get("hull") : "slalom");
  if (!src) edit.id = "b" + Date.now().toString(36);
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
  $("colors").innerHTML = COLOR_PARTS.map(([k, label]) => `<div class="colorrow"><span>${label}</span>${PALETTE.map(c => `<button class="sw ${edit.colors[k].toLowerCase() === c.toLowerCase() ? "on" : ""}" style="background:${c}" data-p="${k}" data-c="${c}" aria-label="${label} ${c}"></button>`).join("")}<input type="color" value="${edit.colors[k]}" data-p="${k}" aria-label="${label} : autre couleur"></div>`).join("");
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
const BIOME_RAR = { foret: ["uncommon", "Forêt"], tropical: ["rare", "Tropical"], lave: ["legend", "Volcan"] };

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
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });

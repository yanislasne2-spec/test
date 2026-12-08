// Tableau à dessin : on trace la rivière, on règle courant / rapides / portes, on lance la course.
import { buildCourse, drawCourse2D, randomDef, cleanStroke, BOARD_W, BOARD_H, BIOME_2D } from "./course.js?v=3";
import { state, save } from "./data.js?v=3";

let cv, ctx, def, course, drawing = null, undo = [], raceMode = "race", app;
const $ = id => document.getElementById(id);

export function defaultDraft() {
  return { name: "Ma rivière", mode: "loop", pts: [], width: 14, current: 40, rapids: 30, gates: 0, laps: 2, size: 1, seed: (Math.random() * 1e6) | 0, biome: "foret" };
}

export function initBoard(a) {
  app = a;
  cv = $("board-canvas"); ctx = cv.getContext("2d");
  new ResizeObserver(() => draw()).observe(cv);

  cv.addEventListener("pointerdown", e => {
    cv.setPointerCapture(e.pointerId);
    drawing = [toBoard(e)];
    $("board-hint").hidden = true;
  });
  cv.addEventListener("pointermove", e => {
    if (!drawing) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs) drawing.push(toBoard(ev));
    draw();
  });
  const up = () => {
    if (!drawing) return;
    const pts = cleanStroke(drawing, 5); drawing = null;
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (pts.length < 6 || len < 180) { app.toast("Trace une rivière plus longue."); draw(); return; }
    undo.push(def.pts); def.pts = pts; def.seed = (Math.random() * 1e6) | 0;
    // en boucle, si le tracé ne se referme pas du tout, on passe en A → B
    const f = pts[0], l = pts[pts.length - 1];
    if (def.mode === "loop" && Math.hypot(f[0] - l[0], f[1] - l[1]) > 260) { setMode("ab"); app.toast("Le tracé ne se referme pas : passage en A → B."); }
    changed();
  };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);

  document.querySelectorAll("#board-mode button").forEach(b => b.onclick = () => { setMode(b.dataset.v); changed(); });
  document.querySelectorAll("#board-biome button").forEach(b => b.onclick = () => { def.biome = b.dataset.v; syncSeg("#board-biome", def.biome); changed(); });
  document.querySelectorAll("#board-race button").forEach(b => b.onclick = () => { raceMode = b.dataset.v; syncSeg("#board-race", raceMode); });
  const bindS = (id, key, fmtv, conv = v => +v) => {
    const el = $("s-" + id), lab = $("v-" + id);
    el.oninput = () => { def[key] = conv(el.value); lab.textContent = fmtv(def[key]); changed(true); };
  };
  bindS("width", "width", v => v + " m");
  bindS("current", "current", v => v + " %");
  bindS("rapids", "rapids", v => v + " %");
  bindS("gates", "gates", v => v || "aucune");
  bindS("scale", "size", v => "×" + v.toFixed(2), v => v / 100);
  bindS("laps", "laps", v => v);
  $("board-name").oninput = e => { def.name = e.target.value || "Ma rivière"; persist(); };
  $("b-undo").onclick = () => { if (!undo.length) return; def.pts = undo.pop(); changed(); };
  $("b-clear").onclick = () => { if (def.pts.length) undo.push(def.pts); def.pts = []; changed(); };
  $("b-random").onclick = () => { undo.push(def.pts); const r = randomDef(def.mode); Object.assign(def, { pts: r.pts, seed: r.seed }); changed(); };
  $("b-save").onclick = () => {
    if (!course) return app.toast("Dessine d'abord une rivière.");
    const S = state(), id = def.id || "r" + Date.now().toString(36);
    def.id = id;
    const copy = JSON.parse(JSON.stringify(def));
    S.rivers = [copy, ...S.rivers.filter(r => r.id !== id)].slice(0, 40); save();
    app.toast("Rivière enregistrée dans « Mes rivières ».");
  };
  $("b-share").onclick = async () => {
    if (!course) return app.toast("Dessine d'abord une rivière.");
    const url = location.origin + location.pathname + "#tableau?r=" + encodeDef(def);
    try { await navigator.clipboard.writeText(url); app.toast("Lien copié : envoie-le à un ami !"); }
    catch { prompt("Copie ce lien :", url); }
  };
  $("b-go").onclick = () => {
    if (!course) return app.toast("Dessine d'abord une rivière.");
    persist();
    const d = JSON.parse(JSON.stringify(def));
    if (raceMode === "duel") return app.pickDuo(d);
    const mode = raceMode === "trial" ? (d.gates ? "slalom" : "trial") : "race";
    app.startRace({ def: d, mode, from: "tableau" });
  };
}

function setMode(m) {
  def.mode = m; syncSeg("#board-mode", m);
  $("laps-wrap").hidden = m !== "loop";
}
function syncSeg(sel, v) { document.querySelectorAll(sel + " button").forEach(b => b.classList.toggle("on", b.dataset.v === v)); }

export function showBoard(newDef) {
  const S = state();
  def = newDef ? JSON.parse(JSON.stringify(newDef)) : (S.draft || defaultDraft());
  def.laps ||= 1; def.size ||= 1;
  delete def.daily; delete def.preset;
  $("board-name").value = def.name || "Ma rivière";
  const setS = (id, v, txt) => { $("s-" + id).value = v; $("v-" + id).textContent = txt; };
  setS("width", def.width, def.width + " m"); setS("current", def.current, def.current + " %"); setS("rapids", def.rapids, def.rapids + " %");
  setS("gates", def.gates, def.gates || "aucune"); setS("scale", Math.round(def.size * 100), "×" + (+def.size).toFixed(2)); setS("laps", def.laps, def.laps);
  def.biome ||= "foret";
  setMode(def.mode); syncSeg("#board-race", raceMode); syncSeg("#board-biome", def.biome);
  $("board-hint").hidden = def.pts.length > 0;
  rebuild(); requestAnimationFrame(draw);
  if (newDef) persist();
}

function changed(light) { rebuild(); draw(); persist(); void light; }
function persist() { const S = state(); S.draft = JSON.parse(JSON.stringify(def)); save(); }
function rebuild() {
  course = def.pts.length >= 6 ? buildCourse(def) : null;
  const info = $("board-info");
  if (!course) { info.textContent = ""; return; }
  const len = course.closed ? course.L * course.laps : course.raceLen;
  const est = len / (5.8 + course.cur.reduce((a, b) => a + b, 0) / course.n * .8);
  info.textContent = `${Math.round(course.closed ? course.L : course.raceLen)} m${course.closed && course.laps > 1 ? " × " + course.laps + " tours" : ""} · ${course.zones.length} rapide${course.zones.length > 1 ? "s" : ""} · ${course.rocks.length} rocher${course.rocks.length > 1 ? "s" : ""} · ${course.gates.length} porte${course.gates.length > 1 ? "s" : ""} · ≈ ${Math.floor(est / 60)}:${String(Math.round(est % 60)).padStart(2, "0")}`;
}

// ---------- coordonnées ----------
function fit() {
  const W = cv.clientWidth, H = cv.clientHeight, pad = 18;
  const k = Math.min((W - 2 * pad) / BOARD_W, (H - 2 * pad) / BOARD_H);
  return { W, H, k, ox: (W - BOARD_W * k) / 2, oy: (H - BOARD_H * k) / 2 };
}
function toBoard(e) {
  const r = cv.getBoundingClientRect(), f = fit();
  return [Math.max(0, Math.min(BOARD_W, (e.clientX - r.left - f.ox) / f.k)), Math.max(0, Math.min(BOARD_H, (e.clientY - r.top - f.oy) / f.k))];
}

function draw() {
  if (!cv || !def) return;
  const dpr = Math.min(2, devicePixelRatio || 1), f = fit();
  if (cv.width !== Math.round(f.W * dpr) || cv.height !== Math.round(f.H * dpr)) { cv.width = f.W * dpr; cv.height = f.H * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#081a1e"; ctx.fillRect(0, 0, f.W, f.H);
  // feuille
  ctx.fillStyle = "#0c2428"; ctx.fillRect(f.ox, f.oy, BOARD_W * f.k, BOARD_H * f.k);
  ctx.strokeStyle = "rgba(43,212,196,.08)"; ctx.lineWidth = 1;
  const step = 25 * f.k;
  for (let x = 0; x <= BOARD_W; x += 25) { ctx.beginPath(); ctx.moveTo(f.ox + x * f.k, f.oy); ctx.lineTo(f.ox + x * f.k, f.oy + BOARD_H * f.k); ctx.strokeStyle = x % 100 ? "rgba(43,212,196,.06)" : "rgba(43,212,196,.14)"; ctx.stroke(); }
  for (let y = 0; y <= BOARD_H; y += 25) { ctx.beginPath(); ctx.moveTo(f.ox, f.oy + y * f.k); ctx.lineTo(f.ox + BOARD_W * f.k, f.oy + y * f.k); ctx.strokeStyle = y % 100 ? "rgba(43,212,196,.06)" : "rgba(43,212,196,.14)"; ctx.stroke(); }
  void step;
  // échelle
  const mPer = .42 * (def.size || 1), bar = 50 / mPer * f.k;
  ctx.fillStyle = "rgba(232,244,243,.5)"; ctx.font = "11px JetBrains Mono, monospace";
  ctx.fillRect(f.ox + 12, f.oy + BOARD_H * f.k - 16, bar, 3); ctx.fillText("50 m", f.ox + 12, f.oy + BOARD_H * f.k - 22);

  if (drawing) {
    ctx.strokeStyle = "#36c6d0"; ctx.lineWidth = Math.max(4, def.width / mPer * f.k); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); drawing.forEach(([x, y], i) => i ? ctx.lineTo(f.ox + x * f.k, f.oy + y * f.k) : ctx.moveTo(f.ox + x * f.k, f.oy + y * f.k)); ctx.stroke();
    if (def.mode === "loop" && drawing.length > 10) {
      const a = drawing[0], b = drawing[drawing.length - 1];
      ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.4)";
      ctx.beginPath(); ctx.moveTo(f.ox + b[0] * f.k, f.oy + b[1] * f.k); ctx.lineTo(f.ox + a[0] * f.k, f.oy + a[1] * f.k); ctx.stroke(); ctx.setLineDash([]);
    }
    return;
  }
  if (!course) return;
  const k = f.k / mPer;
  const T = { k, X: v => f.ox + v / mPer * f.k, Y: v => f.oy + v / mPer * f.k };
  const bc = BIOME_2D[def.biome] || BIOME_2D.foret;
  drawCourse2D(ctx, course, T, { arrows: true, gateNums: true, bank: bc.bank, water: bc.board });
  // drapeaux
  const flag = (i, txt, col) => { const x = T.X(course.x[i]), y = T.Y(course.z[i]); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.font = "700 12px Saira, sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(txt, x + 9, y - 8); };
  const i0 = course.closed ? 0 : course.s.findIndex(s => s >= course.sStart);
  flag(i0, course.closed ? "Départ / arrivée" : "Départ", "#FF7A1A");
  if (!course.closed) flag(course.s.findIndex(s => s >= course.sEnd), "Arrivée", "#3BD67F");
}

// ---------- partage ----------
export function encodeDef(d) {
  const pts = d.pts.filter((_, i, a) => i % 2 === 0 || i === a.length - 1).map(([x, y]) => [Math.round(x), Math.round(y)]);
  const o = { n: d.name, m: d.mode, p: pts, w: d.width, c: d.current, r: d.rapids, g: d.gates, l: d.laps, s: d.size, sd: d.seed, b: d.biome };
  return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeDef(str) {
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, "+").replace(/_/g, "/")))));
    if (!Array.isArray(o.p) || o.p.length < 3) return null;
    const num = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d;
    return { name: String(o.n || "Rivière partagée").slice(0, 28), mode: o.m === "ab" ? "ab" : "loop",
      pts: o.p.slice(0, 600).map(([x, y]) => [num(x, 0, BOARD_W, 0), num(y, 0, BOARD_H, 0)]),
      width: num(o.w, 8, 30, 14), current: num(o.c, 0, 100, 40), rapids: num(o.r, 0, 100, 30), gates: num(o.g, 0, 24, 0) | 0, laps: num(o.l, 1, 5, 1) | 0, size: num(o.s, .6, 1.6, 1), seed: num(o.sd, 0, 1e9, 1) | 0, biome: ["foret", "lave", "tropical"].includes(o.b) ? o.b : "foret" };
  } catch { return null; }
}

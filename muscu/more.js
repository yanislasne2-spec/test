"use strict";
/* Charge — course à pied (chrono, tours, fractionné), poids, objectifs, calcul des disques.
   Chargé après app.js : utilise ses fonctions (S, save, render, sheet…). */

/* ---------------- Outils ---------------- */
const pad2 = (n) => String(n).padStart(2, "0");
function chrono(ms, tenths) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? `${h}:${pad2(m)}` : `${m}`) + `:${pad2(r)}` + (tenths ? `,${Math.floor((ms % 1000) / 100)}` : "");
}
function pace(ms, km) {
  if (!(km > 0) || !(ms > 0)) return "—";
  const sec = Math.round(ms / 1000 / km);
  return `${Math.floor(sec / 60)}'${pad2(sec % 60)}"`;
}
const km = (n) => fmt(Math.round((n || 0) * 100) / 100);
const secLabel = (s) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)}:${pad2(s % 60)}` : `${s / 60} min`);
const runs = () => S.sessions.filter(isRun);

/* ---------------- Course ---------------- */
let runMode = "free";
let actx = null, wakeLock = null, lastPhase = -1, lastBeep = -1;
const runElapsed = (r) => (r.pausedAt ?? Date.now()) - r.start - r.paused;

function phases(cfg) {
  const out = [];
  if (cfg.warm) out.push({ k: "Échauffement", d: cfg.warm * 60e3 });
  for (let i = 0; i < cfg.reps; i++) {
    out.push({ k: "Effort", d: cfg.work * 1000, n: i + 1 });
    if (i < cfg.reps - 1) out.push({ k: "Récup", d: cfg.rest * 1000, n: i + 1 });
  }
  out.push({ k: "Retour au calme", d: Infinity });
  return out;
}
function phaseAt(cfg, ms) {
  const ps = phases(cfg);
  let t = 0;
  for (let i = 0; i < ps.length; i++) {
    if (ms < t + ps[i].d) return { i, ...ps[i], left: t + ps[i].d - ms, into: ms - t, next: ps[i + 1] };
    t += ps[i].d;
  }
}
const intervalName = (c) => `Fractionné ${c.reps} × ${secLabel(c.work)}`;

function beep(freq = 880, d = 0.15) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + d + 0.03);
  } catch (e) { /* pas de son disponible */ }
}
async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* écran : pas de verrouillage possible */ }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && S.run && !S.run.pausedAt) keepAwake(true);
});

function runView() {
  if (S.run) return activeRun();
  const now = Date.now(), ws = weekStart(now);
  const ms = new Date(now); ms.setDate(1); ms.setHours(0, 0, 0, 0);
  const all = runs();
  const weekKm = all.filter((r) => r.start >= ws).reduce((a, r) => a + (r.distance || 0), 0);
  const monthKm = all.filter((r) => r.start >= ms.getTime()).reduce((a, r) => a + (r.distance || 0), 0);
  const goal = S.goals.kmWeek;
  const c = S.settings.interval;
  const sel = (key, opts, label) => `
    <label class="row"><div class="main"><div class="t">${label}</div></div>
      <select data-interval="${key}">${opts.map(([v, l]) => `<option value="${v}" ${c[key] === v ? "selected" : ""}>${l}</option>`).join("")}</select><span class="chev"></span></label>`;
  const durs = [10, 15, 20, 30, 40, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600].map((v) => [v, secLabel(v)]);
  const total = (c.warm * 60 + c.reps * c.work + (c.reps - 1) * c.rest) * 1000;

  const withDist = all.filter((r) => r.distance >= 1);
  const longest = all.reduce((a, r) => ((r.distance || 0) > (a?.distance || 0) ? r : a), null);
  const fastest = withDist.reduce((a, r) => (!a || r.moving / r.distance < a.moving / a.distance ? r : a), null);
  const weeks = Array.from({ length: 8 }, (_, k) => {
    const from = ws - (7 - k) * 7 * DAY, to = from + 7 * DAY;
    const rr = all.filter((r) => r.start >= from && r.start < to);
    return { from, v: rr.reduce((a, r) => a + (r.distance || 0), 0), n: rr.length };
  });

  return `
    <div class="navrow"><span></span></div>
    <h1 class="large-title">Course</h1>
    <p class="subtitle">${cap(dLong(now))}</p>
    <div class="group"><div class="stats" style="border:0">
      <div class="stat"><b class="num">${km(weekKm)}${goal ? `<small>/${goal}</small>` : "<small>km</small>"}</b><span>Cette semaine</span></div>
      <div class="stat"><b class="num">${km(monthKm)}<small>km</small></b><span>Ce mois</span></div>
      <div class="stat"><b class="num">${all.length}</b><span>Sorties</span></div>
    </div>${goal ? `<div style="padding:0 16px 14px"><div class="bar"><i style="width:${Math.min(100, (weekKm / goal) * 100)}%"></i></div></div>` : ""}</div>

    <div class="seg" style="margin-top:20px">
      <button class="${runMode === "free" ? "on" : ""}" data-act="runMode" data-m="free">Chrono libre</button>
      <button class="${runMode === "interval" ? "on" : ""}" data-act="runMode" data-m="interval">Fractionné</button>
    </div>
    ${runMode === "interval" ? `
      <div class="group">
        ${sel("warm", [0, 5, 10, 15, 20].map((v) => [v, v ? `${v} min` : "Aucun"]), "Échauffement")}
        ${sel("work", durs, "Effort")}
        ${sel("rest", [[0, "Aucune"], ...durs], "Récupération")}
        ${sel("reps", Array.from({ length: 30 }, (_, i) => [i + 1, `${i + 1}`]), "Répétitions")}
      </div>
      <p class="footnote">${chrono(total)} au total, puis retour au calme libre. Un bip marque chaque changement, avec 3 bips courts avant. Coupe le mode silencieux pour les entendre.</p>
      <div style="height:16px"></div>`
    : `<p class="footnote" style="margin:0 16px 16px">Chrono avec tours. À la fin, entre ta distance : l'appli calcule ton allure.</p>`}
    <button class="btn" data-act="runStart">Démarrer</button>

    ${all.length ? `
      <div class="records" style="margin-top:20px">
        <div class="rec"><span>Plus longue sortie</span><b class="num">${km(longest?.distance)}<small> km</small></b><em>${longest ? dTiny(longest.start) : ""}</em></div>
        <div class="rec"><span>Meilleure allure</span><b class="num">${fastest ? pace(fastest.moving, fastest.distance) : "—"}<small> /km</small></b><em>${fastest ? `${km(fastest.distance)} km · ${dTiny(fastest.start)}` : "sur 1 km ou plus"}</em></div>
      </div>
      <div class="chart-card" style="margin-top:10px">
        <div class="rec" style="padding:0;background:none"><span>Kilomètres par semaine</span></div>
        ${barChart(weeks)}
      </div>
      <div class="caption">Dernières sorties</div>
      <div class="group">${all.slice(0, 8).map(runRow).join("")}</div>` : `
      <div class="empty"><b>Aucune sortie</b>Lance le chrono au départ de ta course. Tes sorties, tes kilomètres et ton allure s'afficheront ici.</div>`}
  `;
}

function activeRun() {
  const r = S.run, paused = !!r.pausedAt;
  const laps = r.laps.map((t, i) => ({ n: i + 1, t, d: t - (r.laps[i - 1] || 0) }));
  const best = laps.length > 1 ? Math.min(...laps.map((l) => l.d)) : -1;
  const C = 2 * Math.PI * 118;
  return `
    <div class="navrow"><span class="link danger">${r.mode === "interval" ? esc(intervalName(r.cfg)) : "Chrono libre"}</span>
      <button class="link strong" data-act="runFinish">Terminer</button></div>
    ${r.mode === "interval" ? `
      <div class="ring-wrap" data-run-ring>
        <svg viewBox="0 0 260 260" class="ring-svg">
          <circle cx="130" cy="130" r="118" class="ring-bg"/>
          <circle cx="130" cy="130" r="118" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-c="${C}"/>
        </svg>
        <div class="ring-in">
          <div class="phase-label" data-run-phase>—</div>
          <div class="ring-time num" data-run-left>0:00</div>
          <div class="ring-next" data-run-next></div>
        </div>
      </div>
      <div class="run-total num">Total <b data-run-time>0:00</b></div>` : `
      <div class="run-clock num" data-run-time>0:00,0</div>
      <div class="run-lap num" data-run-lap></div>`}
    <div class="run-ctrl">
      <button class="circle" data-act="${paused ? "runFinish" : "runLap"}">${paused ? "Terminer" : "Tour"}</button>
      ${paused ? `<div class="paused-tag">En pause</div>` : `<span></span>`}
      <button class="circle main" data-act="runPause">${paused ? "Reprendre" : "Pause"}</button>
    </div>
    ${laps.length ? `<div class="group">${laps.slice().reverse().map((l) => `
      <div class="row num"><div class="main"><div class="t">Tour ${l.n}${l.d === best ? ` <span class="pr">TOP</span>` : ""}</div></div>
      <span class="v" style="color:var(--fg)">${chrono(l.d, true)}</span><span class="v" style="width:70px;text-align:right">${chrono(l.t)}</span></div>`).join("")}</div>` : ""}
  `;
}

function runTick() {
  const r = S.run;
  if (!r) return;
  const el = runElapsed(r);
  const t = $("[data-run-time]");
  if (t) t.textContent = chrono(el, r.mode !== "interval");
  const lap = $("[data-run-lap]");
  if (lap) lap.textContent = `Tour ${r.laps.length + 1} · ${chrono(el - (r.laps[r.laps.length - 1] || 0), true)}`;
  if (r.mode !== "interval") return;
  const ph = phaseAt(r.cfg, el);
  if (!r.pausedAt) {
    if (ph.i !== lastPhase) {
      if (lastPhase !== -1) { beep(ph.k === "Effort" ? 1175 : 660, 0.45); navigator.vibrate?.(400); }
      lastPhase = ph.i;
    }
    const sl = Math.ceil(ph.left / 1000);
    if (isFinite(ph.left) && sl <= 3 && sl >= 1 && sl !== lastBeep) { beep(880, 0.08); lastBeep = sl; }
    if (sl > 3) lastBeep = -1;
  }
  const ring = $("[data-run-ring]");
  if (!ring) return;
  const work = ph.k === "Effort";
  ring.classList.toggle("work", work);
  $("[data-run-phase]").textContent = ph.n && ph.k === "Effort" ? `Effort ${ph.n}/${r.cfg.reps}` : ph.k;
  $("[data-run-left]").textContent = isFinite(ph.left) ? chrono(ph.left + 999) : chrono(ph.into);
  $("[data-run-next]").textContent = ph.next ? `Ensuite : ${ph.next.k}${isFinite(ph.next.d) ? ` ${chrono(ph.next.d)}` : ""}` : "";
  const fg = $(".ring-fg", ring), C = +fg.dataset.c;
  fg.style.strokeDashoffset = isFinite(ph.d) ? C * (1 - ph.into / ph.d) : 0;
}
setInterval(() => { if (S.run && tab === "run") runTick(); }, 100);
setInterval(() => { if (S.run && tab !== "run") runTick(); }, 250); // bips même depuis un autre onglet

function runRow(s) {
  return `
    <button class="sess" data-act="openSession" data-id="${s.id}">
      <div class="top"><span class="t">${esc(s.name)}</span><span class="d">${cap(dShort(s.start))}</span></div>
      <div class="chips"><span><b>${chrono(s.moving)}</b></span><span><b>${s.distance ? km(s.distance) : "—"}</b> km</span><span><b>${pace(s.moving, s.distance)}</b> /km</span>${s.feel ? `<span>${esc(s.feel)}</span>` : ""}</div>
    </button>`;
}

function runDetail(id) {
  const s = S.sessions.find((x) => x.id === id);
  if (!s) return null;
  const laps = (s.laps || []).map((t, i) => ({ n: i + 1, t, d: t - (s.laps[i - 1] || 0) }));
  return `
    <div class="navrow"><button class="back" data-act="back">Retour</button><button class="link" data-act="runEdit" data-id="${s.id}">Modifier</button></div>
    <h1 class="large-title">${esc(s.name)}</h1>
    <p class="subtitle">${cap(dLong(s.start))} · ${hour(s.start)}</p>
    <div class="group"><div class="stats" style="border:0">
      <div class="stat"><b class="num">${chrono(s.moving)}</b><span>Durée</span></div>
      <div class="stat"><b class="num">${s.distance ? km(s.distance) : "—"}<small>km</small></b><span>Distance</span></div>
      <div class="stat"><b class="num">${pace(s.moving, s.distance)}</b><span>Allure /km</span></div>
    </div></div>
    ${s.distance ? `<p class="footnote">Vitesse moyenne ${fmt(Math.round((s.distance / (s.moving / 3.6e6)) * 10) / 10)} km/h</p>` : ""}
    ${s.cfg ? `<div class="caption">Fractionné</div><div class="group"><div class="row"><div class="main"><div class="t">${s.cfg.reps} × ${secLabel(s.cfg.work)}</div>
      <div class="s">Récup ${secLabel(s.cfg.rest)}${s.cfg.warm ? ` · échauffement ${s.cfg.warm} min` : ""}</div></div></div></div>` : ""}
    ${laps.length ? `<div class="caption">Tours</div><div class="group">${laps.map((l) => `
      <div class="row num"><div class="main"><div class="t">Tour ${l.n}</div></div><span class="v" style="color:var(--fg)">${chrono(l.d, true)}</span><span class="v" style="width:70px;text-align:right">${chrono(l.t)}</span></div>`).join("")}</div>` : ""}
    ${s.feel || s.note ? `<div class="caption">Ressenti</div><div class="group"><div class="row" style="white-space:pre-wrap;display:block">${s.feel ? `<b>${esc(s.feel)}</b>${s.note ? "<br>" : ""}` : ""}${esc(s.note || "")}</div></div>` : ""}
    <div style="height:24px"></div>
    <button class="btn ghost" data-act="deleteSession" data-id="${s.id}">Supprimer la course</button>
  `;
}

const FEELS = ["Facile", "Bien", "Difficile", "Épuisant"];
function runSheet(run, isNew, onSave, onCancel) {
  sheet(`
    <div class="sheet-head"><button class="link" data-x="cancel">${isNew ? "Reprendre" : "Annuler"}</button><h3>${isNew ? "Fin de course" : "Modifier"}</h3><button class="link strong" data-x="ok">Enregistrer</button></div>
    <div class="sheet-body">
      <div class="summary" style="padding:4px 0 12px"><h2 class="num" style="font-size:44px">${chrono(run.moving)}</h2><p data-pace>Allure —</p></div>
      <div class="group">
        <label class="row"><div class="main"><div class="t">Distance</div></div><input name="distance" inputmode="decimal" placeholder="0,0" value="${inVal(run.distance)}" size="5"><span class="v">km</span></label>
        <label class="row"><input name="name" style="text-align:left;color:var(--fg);flex:1" value="${esc(run.name)}" placeholder="Nom"></label>
        <label class="row"><div class="main"><div class="t">Ressenti</div></div>
          <select name="feel"><option value="">—</option>${FEELS.map((f) => `<option ${run.feel === f ? "selected" : ""}>${f}</option>`).join("")}</select><span class="chev"></span></label>
      </div>
      <textarea class="note" name="note" rows="3" placeholder="Notes : parcours, météo, sensations…">${esc(run.note || "")}</textarea>
      ${isNew ? `<div style="height:16px"></div><button class="btn ghost" data-x="del">Ne pas enregistrer</button>` : ""}
    </div>`, (s, close) => {
    const dist = $('[name="distance"]', s), p = $("[data-pace]", s);
    const upd = () => { const d = parseNum(dist.value); p.textContent = d ? `Allure ${pace(run.moving, d)} /km · ${fmt(Math.round((d / (run.moving / 3.6e6)) * 10) / 10)} km/h` : "Entre ta distance pour calculer l'allure"; };
    upd(); dist.addEventListener("input", upd);
    if (isNew) setTimeout(() => dist.focus(), 350);
    s.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]")?.dataset.x;
      if (x === "cancel") { close(); onCancel?.(); }
      if (x === "del") { if (confirm("Supprimer cette course sans l'enregistrer ?")) { close(); onSave(null); } }
      if (x === "ok") {
        const v = (n) => $(`[name="${n}"]`, s).value;
        Object.assign(run, { distance: parseNum(v("distance")) || 0, name: v("name").trim() || run.name, feel: v("feel"), note: v("note").trim() });
        close(); onSave(run);
      }
    });
  });
}

/* ---------------- Poids ---------------- */
const bodySorted = () => S.body.slice().sort((a, b) => a.t - b.t);
const lastWeight = () => bodySorted().pop() || null;
function weightTrend() {
  // pente (kg / jour) sur les 4 dernières semaines, par régression linéaire
  const pts = bodySorted().filter((e) => e.t >= Date.now() - 28 * DAY);
  if (pts.length < 2 || pts[pts.length - 1].t - pts[0].t < 5 * DAY) return null;
  const n = pts.length, mx = pts.reduce((a, p) => a + p.t, 0) / n, my = pts.reduce((a, p) => a + p.kg, 0) / n;
  const num = pts.reduce((a, p) => a + (p.t - mx) * (p.kg - my), 0), den = pts.reduce((a, p) => a + (p.t - mx) ** 2, 0);
  return den ? (num / den) * DAY : null;
}
function weightDelta(days) {
  const all = bodySorted(), last = all[all.length - 1];
  if (!last) return null;
  const ref = all.find((e) => e.t >= last.t - days * DAY);
  return ref && ref !== last ? last.kg - ref.kg : null;
}
const signed = (n, u = " kg") => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(Math.round(n * 10) / 10))}${u}`;
function weightLine() {
  const g = S.goals.weight, w = lastWeight();
  const d = weightDelta(30);
  const parts = [];
  if (d != null) parts.push(`${signed(d)} sur 30 j`);
  if (g && w) parts.push(Math.abs(g.target - w.kg) < 0.15 ? "objectif atteint" : `objectif ${fmt(g.target)} kg`);
  return parts.join(" · ") || rel(w.t);
}
function weightGoalBlock() {
  const g = S.goals.weight, w = lastWeight();
  if (!g || !w) return "";
  const start = g.start ?? w.kg;
  const total = start - g.target, done = start - w.kg;
  const pct = total ? Math.max(0, Math.min(1, done / total)) : 1;
  const left = g.target - w.kg;
  const reached = Math.abs(left) < 0.15 || (total !== 0 && Math.sign(left) !== Math.sign(-total) );
  const slope = weightTrend();
  let eta = "";
  if (!reached && slope && Math.sign(slope) === Math.sign(left) && Math.abs(slope) > 0.002) {
    const days = left / slope;
    eta = days < 730 ? `À ce rythme : vers le ${new Date(Date.now() + days * DAY).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}` : "";
  } else if (!reached && slope) eta = "Ta tendance actuelle t'éloigne de l'objectif";
  return `
    <div class="goal-block">
      <div class="goal-top"><span>Objectif <b>${fmt(g.target)} kg</b></span><span>${reached ? "Atteint" : `Reste ${fmt(Math.abs(Math.round(left * 10) / 10))} kg`}</span></div>
      <div class="bar"><i style="width:${pct * 100}%"></i></div>
      ${eta ? `<div class="goal-eta">${eta}${slope ? ` · ${signed(slope * 7)}/semaine` : ""}</div>` : slope ? `<div class="goal-eta">Tendance ${signed(slope * 7)}/semaine</div>` : ""}
    </div>`;
}
function weightSheet() {
  const w = lastWeight();
  const today = new Date(); const iso = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
  sheet(`
    <div class="sheet-head"><button class="link" data-x="cancel">Annuler</button><h3>Pesée</h3><button class="link strong" data-x="ok">OK</button></div>
    <div class="sheet-body">
      <div class="group" style="margin-top:8px">
        <label class="row"><div class="main"><div class="t">Poids</div></div><input name="kg" inputmode="decimal" placeholder="${w ? inVal(w.kg) : "0,0"}" size="5"><span class="v">kg</span></label>
        <label class="row"><div class="main"><div class="t">Date</div></div><input name="date" type="date" value="${iso}" max="${iso}"></label>
      </div>
      <p class="footnote">Astuce : pèse-toi le matin, à jeun, pour des mesures comparables.</p>
    </div>`, (s, close) => {
    setTimeout(() => $('[name="kg"]', s).focus(), 350);
    s.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]")?.dataset.x;
      if (x === "cancel") close();
      if (x === "ok") {
        const kg = parseNum($('[name="kg"]', s).value) ?? (w ? w.kg : null);
        if (!(kg > 20 && kg < 400)) return toast("Poids invalide");
        const dv = $('[name="date"]', s).value;
        let t = Date.now();
        if (dv && dv !== iso) { const [y, m, d] = dv.split("-").map(Number); t = new Date(y, m - 1, d, 8).getTime(); }
        S.body = S.body.filter((e2) => dayStart(e2.t) !== dayStart(t));
        S.body.push({ id: uid(), t, kg });
        if (!S.goals.weight?.start && S.goals.weight) S.goals.weight.start = kg;
        save(); close(); render(); toast("Pesée enregistrée");
      }
    });
  });
}
function weightGoalSheet() {
  const g = S.goals.weight, w = lastWeight();
  sheet(`
    <div class="sheet-head"><button class="link" data-x="cancel">Annuler</button><h3>Objectif de poids</h3><button class="link strong" data-x="ok">OK</button></div>
    <div class="sheet-body">
      <div class="group" style="margin-top:8px">
        <label class="row"><div class="main"><div class="t">Poids visé</div></div><input name="kg" inputmode="decimal" value="${g ? inVal(g.target) : ""}" placeholder="${w ? inVal(w.kg) : "0,0"}" size="5"><span class="v">kg</span></label>
      </div>
      <p class="footnote">${w ? `Départ : ${fmt(w.kg)} kg (dernière pesée). ` : "Ajoute aussi une pesée pour suivre ta progression. "}L'appli estime la date d'arrivée à partir de ta tendance des 4 dernières semaines.</p>
      ${g ? `<div style="height:20px"></div><button class="btn ghost" data-x="del">Supprimer l'objectif</button>` : ""}
    </div>`, (s, close) => {
    setTimeout(() => $('[name="kg"]', s).focus(), 350);
    s.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]")?.dataset.x;
      if (x === "cancel") close();
      if (x === "del") { S.goals.weight = null; save(); close(); render(); }
      if (x === "ok") {
        const kg = parseNum($('[name="kg"]', s).value);
        if (!(kg > 20 && kg < 400)) return toast("Poids invalide");
        S.goals.weight = { target: kg, start: g && g.target === kg ? g.start : w?.kg ?? null, t: Date.now() };
        save(); close(); render(); toast("Objectif enregistré");
      }
    });
  });
}
function weightsView() {
  const all = bodySorted().reverse();
  return `
    <div class="navrow"><button class="back" data-act="back">Moi</button><button class="link strong" data-act="addWeight">Ajouter</button></div>
    <h1 class="large-title">Pesées</h1>
    <p class="subtitle">${plural(all.length, "pesée")}</p>
    ${all.length ? `<div class="group">${all.map((e, i) => {
      const prev = all[i + 1];
      return `<button class="row" data-act="weightMenu" data-id="${e.id}"><div class="main"><div class="t num">${fmt(e.kg)} kg</div><div class="s">${cap(dShort(e.t))}</div></div>
        <span class="v num">${prev ? signed(e.kg - prev.kg) : ""}</span></button>`;
    }).join("")}</div>` : `<div class="empty">Aucune pesée.</div>`}`;
}

/* ---------------- Objectifs de force ---------------- */
function goalStatus(g) {
  const h = history(g.exId);
  const all = h.flatMap((x) => x.sets.map((s) => ({ ...s, t: x.session.start })));
  const target = setScore({ kg: g.kg, reps: g.reps });
  const best = all.reduce((a, s) => (!a || setScore(s) > setScore(a) ? s : a), null);
  const hit = all.find((s) => s.kg >= g.kg && s.reps >= g.reps);
  const pct = hit ? 1 : best ? Math.min(0.99, setScore(best) / target) : 0;
  return { best, hit, pct };
}
function goalRow(g) {
  const st = goalStatus(g);
  const ex = exById(g.exId);
  const tgt = g.kg > 0 ? `${fmt(g.kg)} kg × ${g.reps}` : `${g.reps} reps`;
  const cur = st.best ? (st.best.kg > 0 ? `${fmt(st.best.kg)} × ${st.best.reps}` : `${st.best.reps} reps`) : "pas encore fait";
  return `
    <button class="row goal" data-act="goalMenu" data-id="${g.id}">
      <div class="main"><div class="t">${esc(ex?.name || "Exercice supprimé")}</div>
        <div class="s">Objectif ${tgt} · ${st.hit ? `atteint le ${dTiny(st.hit.t)}` : `record ${cur}`}</div>
        <div class="bar"><i style="width:${st.pct * 100}%"></i></div></div>
      <span class="v num">${st.hit ? `<span class="pr">OK</span>` : `${Math.round(st.pct * 100)} %`}</span>
    </button>`;
}
function goalSheet(exId) {
  const ex = exById(exId);
  const h = history(exId);
  const all = h.flatMap((x) => x.sets);
  const bw = all.length && all.every((s) => !(s.kg > 0));
  const best = all.reduce((a, s) => (!a || setScore(s) > setScore(a) ? s : a), null);
  const sugKg = best && best.kg > 0 ? Math.ceil((best.kg * 1.1) / (ex.inc || 2.5)) * (ex.inc || 2.5) : "";
  sheet(`
    <div class="sheet-head"><button class="link" data-x="cancel">Annuler</button><h3>Objectif</h3><button class="link strong" data-x="ok">OK</button></div>
    <div class="sheet-body">
      <p class="footnote" style="margin:4px 16px 10px;font-size:15px;color:var(--fg)">${esc(ex.name)}</p>
      <div class="group">
        <label class="row"><div class="main"><div class="t">Charge</div></div><input name="kg" inputmode="decimal" value="${bw ? 0 : inVal(sugKg)}" placeholder="0" size="5"><span class="v">kg</span></label>
        <label class="row"><div class="main"><div class="t">Répétitions</div></div><input name="reps" inputmode="numeric" value="${bw && best ? best.reps + 5 : best ? best.reps : 1}" size="4"></label>
      </div>
      <p class="footnote">${best ? `Ton record actuel : ${best.kg > 0 ? `${fmt(best.kg)} kg × ${best.reps}` : `${best.reps} reps`}.` : "Tu n'as pas encore fait cet exercice."} Mets 0 kg pour un objectif au poids du corps.</p>
    </div>`, (s, close) => {
    s.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]")?.dataset.x;
      if (x === "cancel") close();
      if (x === "ok") {
        const kg = parseNum($('[name="kg"]', s).value) || 0, reps = Math.round(parseNum($('[name="reps"]', s).value) || 0);
        if (!(reps > 0)) return toast("Indique les reps");
        S.goals.ex.push({ id: uid(), exId, kg, reps, t: Date.now() });
        save(); close(); render(); toast("Objectif ajouté");
      }
    });
  });
}

/* ---------------- Calcul des disques ---------------- */
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
function plateCalc(kg) {
  sheet(`
    <div class="sheet-head"><span></span><h3>Disques</h3><button class="link strong" data-x="ok">OK</button></div>
    <div class="sheet-body">
      <div class="group" style="margin-top:8px">
        <label class="row"><div class="main"><div class="t">Charge totale</div></div><input name="kg" inputmode="decimal" value="${kg ? inVal(kg) : ""}" placeholder="0" size="5"><span class="v">kg</span></label>
        <label class="row"><div class="main"><div class="t">Barre</div></div>
          <select name="bar">${[0, 7, 10, 15, 20].map((b) => `<option value="${b}" ${S.settings.bar === b ? "selected" : ""}>${b ? `${b} kg` : "Aucune"}</option>`).join("")}</select><span class="chev"></span></label>
      </div>
      <div class="plates" data-plates></div>
    </div>`, (s, close) => {
    const draw = () => {
      const total = parseNum($('[name="kg"]', s).value) || 0, bar = +$('[name="bar"]', s).value;
      let side = (total - bar) / 2;
      const used = [];
      for (const p of PLATES) while (side >= p - 1e-9) { used.push(p); side -= p; }
      const out = $("[data-plates]", s);
      if (total <= bar) { out.innerHTML = `<p class="footnote" style="text-align:center">${total ? "Barre seule." : "Entre une charge."}</p>`; return; }
      out.innerHTML = `
        <div class="barbell"><span class="sleeve"></span>${used.map((p) => `<span class="plate" style="height:${36 + (p / 25) * 64}%"><i>${fmt(p)}</i></span>`).join("")}<span class="collar"></span></div>
        <p class="plates-txt"><b>Par côté :</b> ${used.length ? used.map(fmt).join(" + ") + " kg" : "rien"}</p>
        ${side > 0.01 ? `<p class="footnote" style="text-align:center">Il manque ${fmt(side * 2)} kg (pas de disque assez petit).</p>` : ""}`;
    };
    draw();
    $('[name="kg"]', s).addEventListener("input", draw);
    $('[name="bar"]', s).addEventListener("change", (e) => { S.settings.bar = +e.target.value; save(); draw(); });
    s.addEventListener("click", (e) => { if (e.target.closest('[data-x="ok"]')) close(); });
  });
}

/* ---------------- Onglet Moi ---------------- */
function meView() {
  const w = lastWeight();
  const pts = bodySorted().filter((e) => e.t >= Date.now() - 120 * DAY).map((e) => ({ x: e.t, y: e.kg }));
  const d30 = weightDelta(30);
  const sel = (key, opts, unit) => `<select data-goal="${key}">${opts.map((v) => `<option value="${v}" ${S.goals[key] === v ? "selected" : ""}>${v ? `${v}${unit}` : "Aucun"}</option>`).join("")}</select>`;
  return `
    <div class="navrow"><span></span></div>
    <h1 class="large-title">Moi</h1>

    <h2 class="section-h" style="margin-top:14px">Poids ${S.body.length ? `<button class="link" data-act="openWeights">Tout voir</button>` : ""}</h2>
    <div class="chart-card">
      ${w ? `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div><div class="big num">${fmt(w.kg)}<small>kg</small></div>
          <div class="delta">${d30 != null ? `${signed(d30)} sur 30 jours · ` : ""}${rel(w.t)}</div></div>
          <button class="btn small" data-act="addWeight"><span class="plus">+</span> Pesée</button>
        </div>
        ${pts.length > 1 ? lineChart(pts, "kg") : ""}
        ${weightGoalBlock()}` : `
        <div class="empty" style="padding:20px 8px"><b>Suis ton poids</b>Ajoute une pesée de temps en temps pour voir ta courbe et ta tendance.</div>
        <button class="btn" data-act="addWeight" style="margin-bottom:6px">Ajouter une pesée</button>`}
    </div>

    <div class="caption">Objectifs</div>
    <div class="group">
      <button class="row" data-act="weightGoal"><div class="main"><div class="t">Objectif de poids</div></div><span class="v num">${S.goals.weight ? `${fmt(S.goals.weight.target)} kg` : "Aucun"}</span><span class="chev"></span></button>
      <label class="row"><div class="main"><div class="t">Séances par semaine</div></div>${sel("perWeek", [0, 1, 2, 3, 4, 5, 6, 7], "")}<span class="chev"></span></label>
      <label class="row"><div class="main"><div class="t">Course par semaine</div></div>${sel("kmWeek", [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80], " km")}<span class="chev"></span></label>
    </div>

    <div class="caption">Objectifs de force</div>
    <div class="group">
      ${S.goals.ex.map(goalRow).join("")}
      <button class="row" data-act="addGoal"><div class="main"><div class="t">Ajouter un objectif</div></div><span class="plus">+</span></button>
    </div>
    <p class="footnote">Exemple : 100 kg × 1 au développé couché, ou 15 tractions. La barre avance avec ton 1RM estimé.</p>

    <div class="caption">Bibliothèque</div>
    <div class="group">
      <button class="row" data-act="openLibrary"><div class="main"><div class="t">Exercices</div></div><span class="v">${S.exercises.length}</span><span class="chev"></span></button>
      <button class="row" data-act="plates"><div class="main"><div class="t">Calcul des disques</div></div><span class="chev"></span></button>
    </div>

    <div class="caption">Réglages</div>
    <div class="group">
      <label class="row"><div class="main"><div class="t">Repos entre les séries</div></div>
        <select data-setting="rest">${[45, 60, 75, 90, 120, 150, 180, 240, 300, 0].map((v) => `<option value="${v}" ${S.settings.rest === v ? "selected" : ""}>${v ? clock(v * 1000) : "Désactivé"}</option>`).join("")}</select><span class="chev"></span></label>
      <button class="row" data-act="export"><div class="main"><div class="t">Exporter une sauvegarde</div></div><span class="chev"></span></button>
      <button class="row" data-act="import"><div class="main"><div class="t">Importer une sauvegarde</div></div><span class="chev"></span></button>
    </div>
    <p class="footnote">Tes données restent sur ce téléphone. Exporte une sauvegarde de temps en temps pour ne rien perdre.</p>
    <input id="import-file" type="file" accept="application/json,.json" hidden>
  `;
}

/* ---------------- Actions ---------------- */
Object.assign(ACT, {
  goTab({ tab: t }) { tab = t; nav[t] = []; render(true, true); },
  openLibrary() { push({ p: "library" }); },
  openWeights() { push({ p: "weights" }); },
  addWeight() { weightSheet(); },
  weightGoal() { weightGoalSheet(); },
  plates() { plateCalc(0); },
  weightMenu({ id }) {
    const e = S.body.find((x) => x.id === id);
    actionSheet(`${fmt(e.kg)} kg · ${dShort(e.t)}`, [
      { label: "Supprimer la pesée", fn: () => { S.body = S.body.filter((x) => x.id !== id); save(); render(); } },
    ]);
  },
  addGoal() { pickExercises((ids) => goalSheet(ids[0])); },
  goalMenu({ id }) {
    const g = S.goals.ex.find((x) => x.id === id);
    actionSheet(exName(g.exId), [
      { label: "Voir l'exercice", fn: () => push({ p: "exercise", id: g.exId }) },
      { label: "Supprimer l'objectif", fn: () => { S.goals.ex = S.goals.ex.filter((x) => x.id !== id); save(); render(); } },
    ]);
  },
  runMode({ m }) { runMode = m; render(); },
  runStart() {
    beep(1175, 0.3);
    const cfg = runMode === "interval" ? { ...S.settings.interval } : null;
    S.run = { id: uid(), start: Date.now(), mode: runMode, cfg, laps: [], pausedAt: null, paused: 0 };
    lastPhase = -1; lastBeep = -1;
    save(); keepAwake(true); render(true, true);
  },
  runLap() {
    const r = S.run; if (!r) return;
    r.laps.push(runElapsed(r)); save(); render();
  },
  runPause() {
    const r = S.run; if (!r) return;
    if (r.pausedAt) { r.paused += Date.now() - r.pausedAt; r.pausedAt = null; keepAwake(true); }
    else { r.pausedAt = Date.now(); keepAwake(false); }
    save(); render();
  },
  runFinish() {
    const r = S.run; if (!r) return;
    const wasRunning = !r.pausedAt;
    if (wasRunning) ACT.runPause();
    const moving = runElapsed(r);
    const draft = { id: r.id, type: "run", name: r.mode === "interval" ? intervalName(r.cfg) : "Course", start: r.start, moving, distance: 0, laps: r.laps.slice(), mode: r.mode, cfg: r.cfg, items: [] };
    if (r.laps.length && moving - r.laps[r.laps.length - 1] > 1000) draft.laps.push(moving); // dernier tour
    else if (!r.laps.length) draft.laps = [];
    runSheet(draft, true, (saved) => {
      if (saved) {
        saved.end = Date.now();
        S.sessions.push(saved); sortSessions();
        toast(saved.distance ? `${km(saved.distance)} km · ${pace(saved.moving, saved.distance)} /km` : "Course enregistrée");
      }
      S.run = null; keepAwake(false); save();
      nav.run = saved ? [{ p: "run", id: saved.id }] : [];
      render(true, true);
    }, () => { if (wasRunning) ACT.runPause(); });
  },
  runEdit({ id }) {
    const s = S.sessions.find((x) => x.id === id);
    runSheet({ ...s }, false, (saved) => { Object.assign(s, saved); save(); render(); });
  },
});

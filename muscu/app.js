"use strict";
/* Charge — suivi de séances et surcharge progressive (double progression).
   Tout est enregistré sur le téléphone (localStorage). */

const KEY = "charge-v1";
const DAY = 864e5;
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => (Math.round((n || 0) * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const inVal = (n) => (n == null ? "" : String(n).replace(".", ","));
const parseNum = (v) => {
  if (v === "" || v == null) return null;
  const n = parseFloat(String(v).replace(",", "."));
  return isFinite(n) && n >= 0 ? n : null;
};
const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;

/* ---------------- Données ---------------- */
function newEx(name, muscle) { return { id: uid(), name, muscle, min: 8, max: 12, inc: /haltère/i.test(name) ? 2 : 2.5 }; }
function defaults() {
  return migrate({ exercises: SEED_EXERCISES.map(([n, m]) => newEx(n, m)) });
}
// Complète une sauvegarde (ancienne version ou import) avec les champs manquants
function migrate(d) {
  d.sessions = d.sessions || [];
  d.active = d.active || null;
  d.run = d.run || null;
  d.body = d.body || [];
  d.settings = Object.assign({ rest: 90, bar: 20, interval: { warm: 5, work: 60, rest: 60, reps: 8 } }, d.settings);
  d.goals = Object.assign({ perWeek: 3, kmWeek: 0, weight: null, ex: [] }, d.goals);
  return d;
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.exercises)) return migrate(d);
  } catch (e) { /* sauvegarde illisible : on repart de zéro */ }
  return defaults();
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("Stockage plein"); }
}
let saveTimer;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); };
const sortSessions = () => S.sessions.sort((a, b) => b.start - a.start);

const exById = (id) => S.exercises.find((e) => e.id === id);
const exName = (id) => exById(id)?.name || "Exercice supprimé";

/* ---------------- Calculs ---------------- */
const validSets = (item) => item.sets.filter((s) => s.reps > 0);
const e1rm = (kg, reps) => (kg > 0 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);
const setScore = (s) => (s.kg > 0 ? e1rm(s.kg, s.reps) : s.reps / 1000); // poids du corps : les reps départagent
const volumeOf = (sets) => sets.reduce((a, s) => a + (s.kg || 0) * (s.reps || 0), 0);
const sessVolume = (sess) => sess.items.reduce((a, it) => a + volumeOf(validSets(it)), 0);
const isRun = (s) => s.type === "run";
const lifts = () => S.sessions.filter((s) => !isRun(s));
const sessSets = (sess) => sess.items.reduce((a, it) => a + validSets(it).length, 0);
const isBodyweight = (hist) => hist.every((h) => h.sets.every((s) => !(s.kg > 0)));

// Dernière performance sur un exercice avant une date
function lastPerf(exId, before) {
  for (const s of S.sessions) {
    if (s.start >= before) continue;
    const item = s.items.find((i) => i.exId === exId && validSets(i).length);
    if (item) return { session: s, item };
  }
  return null;
}
// Historique d'un exercice, du plus ancien au plus récent
function history(exId) {
  const out = [];
  for (const s of S.sessions) {
    const sets = s.items.filter((i) => i.exId === exId).flatMap(validSets);
    if (sets.length) out.push({ session: s, sets });
  }
  return out.reverse();
}
function bestBefore(exId, before) {
  let best = 0;
  for (const s of S.sessions) {
    if (s.start >= before) continue;
    for (const it of s.items) if (it.exId === exId) for (const set of validSets(it)) best = Math.max(best, setScore(set));
  }
  return best;
}

/* Double progression :
   - toutes les séries à la charge de travail atteignent le haut de la fourchette → on monte la charge, retour en bas de fourchette ;
   - sinon → même charge, +1 rep sur chaque série. */
function suggest(ex, last) {
  if (!ex || !last) return null;
  const sets = validSets(last.item);
  const top = Math.max(...sets.map((s) => s.kg || 0));
  const work = sets.filter((s) => (s.kg || 0) === top);
  const allTop = work.every((s) => s.reps >= ex.max);
  if (allTop && top > 0 && ex.inc > 0) {
    const kg = Math.round((top + ex.inc) * 100) / 100;
    return {
      up: true,
      sets: sets.map((s) => ((s.kg || 0) === top ? { kg, reps: ex.min } : { kg: s.kg, reps: s.reps })),
      title: `Monte à ${fmt(kg)} kg`,
      sub: `${ex.max} reps validées partout à ${fmt(top)} kg. Vise ${ex.min}–${ex.max} reps.`,
    };
  }
  if (allTop) {
    return {
      up: true,
      sets: sets.map((s) => ({ kg: s.kg, reps: s.reps + 1 })),
      title: top > 0 ? `${fmt(top)} kg · +1 rep` : "+1 rep par série",
      sub: top > 0 ? "Haut de fourchette atteint." : "Haut de fourchette atteint : ajoute une rep ou du lest.",
    };
  }
  const missing = work.filter((s) => s.reps < ex.max).length;
  return {
    up: false,
    sets: sets.map((s) => ((s.kg || 0) === top ? { kg: s.kg, reps: Math.min(Math.max(s.reps + 1, ex.min), ex.max) } : { kg: s.kg, reps: s.reps })),
    title: top > 0 ? `Reste à ${fmt(top)} kg · +1 rep` : "+1 rep par série",
    sub: `${plural(missing, "série")} sous ${ex.max} reps. Quand tu fais ${ex.max} partout, ${top > 0 ? `tu montes de ${fmt(ex.inc)} kg` : "ajoute du lest"}.`,
  };
}
// Valeurs proposées (grisées) pour chaque série d'un exercice
function placeholders(sess, item) {
  const sug = suggest(exById(item.exId), lastPerf(item.exId, sess.start));
  const out = [];
  item.sets.forEach((set, k) => {
    let p = sug?.sets[k];
    if (!p) {
      const prev = item.sets[k - 1], pp = out[k - 1];
      p = prev ? { kg: prev.kg ?? pp.kg, reps: prev.reps ?? pp.reps } : { kg: null, reps: null };
    }
    out.push(p);
  });
  return out;
}

/* ---------------- Dates ---------------- */
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const weekStart = (t) => { const d = new Date(dayStart(t)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const dShort = (t) => new Date(t).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const dLong = (t) => new Date(t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const dTiny = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const hour = (t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function rel(t) {
  const d = Math.round((dayStart(Date.now()) - dayStart(t)) / DAY);
  if (d <= 0) return "aujourd'hui";
  if (d === 1) return "hier";
  if (d < 7) return `il y a ${d} j`;
  return dTiny(t);
}
function dur(ms) {
  const m = Math.max(1, Math.round(ms / 6e4));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(r).padStart(2, "0")}`;
}
const tons = (kg) => (kg >= 1000 ? `${fmt(Math.round(kg / 100) / 10)}<small>t</small>` : `${fmt(Math.round(kg))}<small>kg</small>`);

/* ---------------- Navigation ---------------- */
let tab = "workout";
const nav = { workout: [], run: [], history: [], progress: [], me: [] };
const page = () => nav[tab][nav[tab].length - 1];
function push(p) { nav[tab].push(p); render(true, true); }
function pop() { nav[tab].pop(); render(true, true); }
function curSess() {
  const p = page();
  if (p?.p === "edit") return S.sessions.find((s) => s.id === p.id);
  return S.active;
}

const view = $("#view");
function render(anim = false, top = false) {
  const p = page();
  let html;
  if (p) {
    if (p.p === "session") html = sessionDetail(p.id);
    else if (p.p === "exercise") html = exerciseDetail(p.id);
    else if (p.p === "edit") html = editor(curSess(), false);
    else if (p.p === "run") html = runDetail(p.id);
    else if (p.p === "library") html = libraryView();
    else if (p.p === "weights") html = weightsView();
  } else if (tab === "workout") html = S.active ? editor(S.active, true) : home();
  else if (tab === "run") html = runView();
  else if (tab === "history") html = historyView();
  else if (tab === "progress") html = progressView();
  else html = meView();
  if (html == null) { nav[tab].pop(); return render(anim, top); }
  view.innerHTML = html;
  if (anim) { view.classList.remove("anim"); void view.offsetWidth; view.classList.add("anim"); }
  if (top) scrollTo(0, 0);
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  tick();
}

/* ---------------- Accueil ---------------- */
function templates() {
  const seen = new Set(), out = [];
  for (const s of lifts()) {
    const k = (s.name || "").trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(s);
    if (out.length >= 6) break;
  }
  return out;
}
function home() {
  const now = Date.now(), ws = weekStart(now);
  const week = S.sessions.filter((s) => s.start >= ws);
  const days = new Set(week.map((s) => (new Date(s.start).getDay() + 6) % 7));
  const today = (new Date().getDay() + 6) % 7;
  const tpls = templates();
  const last = S.sessions[0];
  const goal = S.goals.perWeek;
  const w = lastWeight();
  return `
    <div class="navrow"><span></span></div>
    <h1 class="large-title">Séance</h1>
    <p class="subtitle">${cap(dLong(now))}</p>

    <div class="group">
      <div class="week">${"LMMJVSD".split("").map((l, i) => `
        <div class="day">${l}<span class="dot${days.has(i) ? " on" : ""}${i === today ? " today" : ""}"></span></div>`).join("")}
      </div>
      <div class="stats">
        <div class="stat"><b class="num">${week.length}${goal ? `<small>/${goal}</small>` : ""}</b><span>${goal && week.length >= goal ? "Objectif atteint" : "Séances"}</span></div>
        <div class="stat"><b class="num">${week.reduce((a, s) => a + sessSets(s), 0)}</b><span>Séries</span></div>
        <div class="stat"><b class="num">${tons(week.reduce((a, s) => a + sessVolume(s), 0))}</b><span>Volume</span></div>
      </div>
    </div>

    ${w ? `<div class="group" style="margin-top:14px"><button class="row" data-act="goTab" data-tab="me">
      <div class="main"><div class="t">Poids</div><div class="s">${weightLine()}</div></div><span class="v num">${fmt(w.kg)} kg</span><span class="chev"></span></button></div>` : ""}
    <div style="height:20px"></div>
    <button class="btn" data-act="start"><span class="plus">+</span> Nouvelle séance</button>

    ${tpls.length ? `
      <h2 class="section-h">Refaire une séance</h2>
      <div class="group">${tpls.map((s) => `
        <button class="tpl" data-act="startFrom" data-id="${s.id}">
          <div class="t">${esc(s.name)}<span>${rel(s.start)}</span></div>
          <div class="s">${esc(s.items.map((i) => exName(i.exId)).join(" · "))}</div>
        </button>`).join("")}
      </div>
      <p class="footnote">Reprend les mêmes exercices avec les objectifs de surcharge progressive déjà remplis.</p>`
    : last ? "" : `
      <div class="empty"><b>Première séance</b>Lance une séance, ajoute tes exercices et note tes séries.
      À la prochaine, l'appli te dira quoi faire pour progresser.</div>`}
  `;
}

/* ---------------- Éditeur de séance ---------------- */
function editor(sess, isActive) {
  if (!sess) return null;
  const items = sess.items.map((item, i) => exerciseCard(sess, item, i)).join("");
  return `
    <div class="navrow">
      ${isActive ? `<button class="link danger" data-act="cancelActive">Annuler</button>` : `<span></span>`}
      <button class="link strong" data-act="${isActive ? "finish" : "doneEdit"}">${isActive ? "Terminer" : "OK"}</button>
    </div>
    <input class="title-input" data-field="name" value="${esc(sess.name)}" placeholder="Nom de la séance" enterkeyhint="done" autocomplete="off">
    <div class="meta">${isActive ? `<b class="num" data-timer>0:00</b> ·` : ""} ${cap(dShort(sess.start))}${isActive ? "" : ` · ${hour(sess.start)}`}</div>
    ${items || `<div class="empty" style="padding:28px 24px"><b>Aucun exercice</b>Ajoute les exercices de ta séance.</div>`}
    <button class="btn ${sess.items.length ? "secondary" : ""}" data-act="addEx"><span class="plus">+</span> Ajouter des exercices</button>
    ${sess.items.length ? `<textarea class="note" data-field="note" rows="2" placeholder="Notes : sensations, réglages machine…">${esc(sess.note || "")}</textarea>` : ""}
    ${isActive && sess.items.length ? `<div style="height:10px"></div><button class="btn" data-act="finish">Terminer la séance</button>` : ""}
    ${!isActive ? `<div style="height:10px"></div><button class="btn ghost" data-act="deleteSession" data-id="${sess.id}">Supprimer la séance</button>` : ""}
  `;
}
function exerciseCard(sess, item, i) {
  const ex = exById(item.exId);
  const last = lastPerf(item.exId, sess.start);
  const sug = suggest(ex, last);
  const ph = placeholders(sess, item);
  let best = bestBefore(item.exId, sess.start);
  const hadHistory = best > 0;
  const prevSets = last ? validSets(last.item) : [];
  const rows = item.sets.map((set, k) => {
    const score = set.done && set.reps > 0 ? setScore({ kg: set.kg || 0, reps: set.reps }) : 0;
    const pr = hadHistory && score > best + 1e-9;
    if (score > best) best = score;
    const pv = prevSets[k];
    return `
      <tr class="${set.done ? "done" : ""}">
        <td class="idx"><button data-act="setMenu" data-i="${i}" data-s="${k}">${k + 1}</button></td>
        <td class="prev num">${pv ? (pv.kg > 0 ? `${fmt(pv.kg)}×${pv.reps}` : `${pv.reps} reps`) : "—"}${pr ? `<span class="pr">PR</span>` : ""}</td>
        <td><input class="cell" inputmode="decimal" enterkeyhint="next" data-i="${i}" data-s="${k}" data-f="kg" value="${inVal(set.kg)}" placeholder="${ph[k].kg != null ? inVal(ph[k].kg) : "kg"}"></td>
        <td><input class="cell" inputmode="numeric" enterkeyhint="done" data-i="${i}" data-s="${k}" data-f="reps" value="${inVal(set.reps)}" placeholder="${ph[k].reps ?? "reps"}"></td>
        <td><button class="check" data-act="check" data-i="${i}" data-s="${k}" aria-label="Série faite"></button></td>
      </tr>`;
  }).join("");
  return `
    <section class="ex">
      <div class="ex-head">
        <button class="ex-name" data-act="openEx" data-id="${item.exId}">${esc(exName(item.exId))}</button>
        <button class="ex-more" data-act="exMenu" data-i="${i}" aria-label="Options">•••</button>
      </div>
      ${sug ? `
        <div class="target">
          <span class="arrow${sug.up ? "" : " flat"}">${sug.up ? "↑" : "+1"}</span>
          <div><b>${esc(sug.title)}</b><small>${esc(sug.sub)} · Dernière fois ${rel(last.session.start)}</small></div>
        </div>` : `
        <div class="target"><span class="arrow flat">1</span><div><b>Première fois</b><small>Trouve une charge pour ${ex ? `${ex.min}–${ex.max}` : "8–12"} reps. On progressera à partir de là.</small></div></div>`}
      <table class="sets">
        <thead><tr><th>#</th><th>Précédent</th><th>kg</th><th>Reps</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <button class="add-set" data-act="addSet" data-i="${i}">+ Ajouter une série</button>
    </section>`;
}
function newSet() { return { kg: null, reps: null, done: false }; }
function emptyItem(exId) {
  const last = lastPerf(exId, Date.now());
  const n = last ? validSets(last.item).length : 3;
  return { exId, sets: Array.from({ length: n }, newSet) };
}
// Garde les séries remplies, retire le reste
function cleanSession(sess) {
  sess.items.forEach((it) => { it.sets = it.sets.filter((s) => s.reps > 0).map((s) => ({ kg: s.kg || 0, reps: s.reps, done: true })); });
  sess.items = sess.items.filter((it) => it.sets.length);
  if (!(sess.name || "").trim()) sess.name = autoName(sess);
}
function autoName(sess) {
  const count = {};
  sess.items.forEach((it) => { const m = exById(it.exId)?.muscle || "Autre"; count[m] = (count[m] || 0) + it.sets.length; });
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]);
  return top.length ? top.join(" · ") : "Séance";
}

/* ---------------- Historique ---------------- */
function historyView() {
  if (!S.sessions.length) return `
    <div class="navrow"><span></span></div><h1 class="large-title">Historique</h1>
    <div class="empty"><b>Aucune séance</b>Tes séances terminées apparaîtront ici, avec tout ce que tu as fait.</div>`;
  let html = `<div class="navrow"><span></span></div><h1 class="large-title">Historique</h1>
    <p class="subtitle">${plural(lifts().length, "séance")} · ${plural(S.sessions.length - lifts().length, "course")}</p>`;
  let month = "";
  let open = false;
  for (const s of S.sessions) {
    const m = new Date(s.start).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    if (m !== month) {
      if (open) html += `</div>`;
      html += `<div class="caption">${esc(m)}</div><div class="group">`;
      month = m; open = true;
    }
    html += isRun(s) ? runRow(s) : `
      <button class="sess" data-act="openSession" data-id="${s.id}">
        <div class="top"><span class="t">${esc(s.name)}</span><span class="d">${cap(dShort(s.start))}</span></div>
        <div class="s">${esc(s.items.map((i) => exName(i.exId)).join(" · "))}</div>
        <div class="chips"><span><b>${s.end ? dur(s.end - s.start) : "—"}</b></span><span><b>${sessSets(s)}</b> séries</span><span><b>${fmt(Math.round(sessVolume(s)))}</b> kg</span></div>
      </button>`;
  }
  return html + (open ? `</div>` : "");
}
function sessionDetail(id) {
  const s = S.sessions.find((x) => x.id === id);
  if (!s) return null;
  if (isRun(s)) return runDetail(id);
  return `
    <div class="navrow"><button class="back" data-act="back">Retour</button><button class="link" data-act="editSession" data-id="${s.id}">Modifier</button></div>
    <h1 class="large-title">${esc(s.name)}</h1>
    <p class="subtitle">${cap(dLong(s.start))} · ${hour(s.start)}</p>
    <div class="group"><div class="stats" style="border:0">
      <div class="stat"><b class="num">${s.end ? dur(s.end - s.start) : "—"}</b><span>Durée</span></div>
      <div class="stat"><b class="num">${sessSets(s)}</b><span>Séries</span></div>
      <div class="stat"><b class="num">${tons(sessVolume(s))}</b><span>Volume</span></div>
    </div></div>
    <div class="caption">Exercices</div>
    <div class="group">${s.items.map((it) => {
      let best = bestBefore(it.exId, s.start);
      const had = best > 0;
      let shown = false;
      return `
      <button class="detail-ex" style="display:block;width:100%;text-align:left" data-act="openEx" data-id="${it.exId}">
        <div class="h">${esc(exName(it.exId))}<span>${fmt(Math.round(volumeOf(validSets(it))))} kg</span></div>
        ${validSets(it).map((set, k) => {
          const pr = !shown && had && setScore(set) > best + 1e-9;
          if (pr) shown = true;
          best = Math.max(best, setScore(set));
          return `<div class="setline num"><i>${k + 1}</i>${set.kg > 0 ? `${fmt(set.kg)} kg × ${set.reps}` : `${set.reps} reps`}${pr ? `<span class="pr">PR</span>` : ""}</div>`;
        }).join("")}
      </button>`;
    }).join("")}</div>
    ${s.note ? `<div class="caption">Notes</div><div class="group"><div class="row" style="white-space:pre-wrap">${esc(s.note)}</div></div>` : ""}
    <div style="height:20px"></div>
    <button class="btn" data-act="startFrom" data-id="${s.id}">Refaire cette séance</button>
  `;
}

/* ---------------- Progrès ---------------- */
function progressView() {
  const tracked = S.exercises
    .map((ex) => ({ ex, h: history(ex.id) }))
    .filter((x) => x.h.length)
    .sort((a, b) => b.h[b.h.length - 1].session.start - a.h[a.h.length - 1].session.start);
  if (!tracked.length) return `
    <div class="navrow"><span></span></div><h1 class="large-title">Progrès</h1>
    <div class="empty"><b>Pas encore de données</b>Termine une séance : tes courbes de progression et tes records s'afficheront ici.</div>`;

  // Volume des 8 dernières semaines
  const ws = weekStart(Date.now());
  const weeks = Array.from({ length: 8 }, (_, k) => {
    const from = ws - (7 - k) * 7 * DAY, to = from + 7 * DAY;
    const ss = S.sessions.filter((s) => s.start >= from && s.start < to);
    return { from, v: ss.reduce((a, s) => a + sessVolume(s), 0), n: ss.length };
  });
  return `
    <div class="navrow"><span></span></div>
    <h1 class="large-title">Progrès</h1>
    <p class="subtitle">${plural(tracked.length, "exercice")} suivi${tracked.length > 1 ? "s" : ""}</p>
    <div class="chart-card">
      <div class="rec" style="padding:0;background:none"><span>Volume cette semaine</span></div>
      <div class="big num">${tons(weeks[7].v)}</div>
      <div class="delta">${plural(weeks[7].n, "séance")} · moyenne 8 sem. ${fmt(Math.round(weeks.reduce((a, w) => a + w.v, 0) / 8))} kg</div>
      ${barChart(weeks)}
    </div>
    <div class="caption">Exercices</div>
    <div class="group">${tracked.map(({ ex, h }) => {
      const l = h[h.length - 1];
      const topSet = l.sets.reduce((a, s) => (setScore(s) > setScore(a) ? s : a));
      const bw = isBodyweight(h);
      const pts = h.map((x) => (bw ? Math.max(...x.sets.map((s) => s.reps)) : Math.max(...x.sets.map((s) => e1rm(s.kg, s.reps)))));
      return `
      <button class="row" data-act="openEx" data-id="${ex.id}">
        <div class="main"><div class="t">${esc(ex.name)}</div>
          <div class="s">${topSet.kg > 0 ? `${fmt(topSet.kg)} kg × ${topSet.reps}` : `${topSet.reps} reps`} · ${rel(l.session.start)}</div></div>
        ${spark(pts)}<span class="chev"></span>
      </button>`;
    }).join("")}</div>`;
}
function spark(vals) {
  if (vals.length < 2) return `<svg class="spark"></svg>`;
  const w = 72, h = 28, mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${((i / (vals.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - mn) / r) * (h - 6)).toFixed(1)}`).join("");
  return `<svg class="spark" viewBox="0 0 ${w} ${h}"><path d="${d}"/></svg>`;
}
function barChart(weeks) {
  const W = 320, H = 150, pad = 18, mx = Math.max(...weeks.map((w) => w.v), 1);
  const bw = (W - 8) / weeks.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:150px">
    <line class="grid" x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}"/>
    ${weeks.map((w, i) => {
      const bh = Math.max(w.v ? 3 : 0, (w.v / mx) * (H - pad - 10));
      const x = i * bw + 6;
      return `<rect x="${x}" y="${H - pad - bh}" width="${bw - 12}" height="${bh}" rx="4" fill="currentColor" opacity="${i === 7 ? 1 : .35}"/>
        <text x="${x + (bw - 12) / 2}" y="${H - 4}" text-anchor="middle">${new Date(w.from).getDate()}/${new Date(w.from).getMonth() + 1}</text>`;
    }).join("")}
  </svg>`;
}
function lineChart(pts, unit) {
  const W = 320, H = 180, L = 4, R = 34, T = 10, B = 20;
  const ys = pts.map((p) => p.y);
  let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mx === mn) { mn -= 1; mx += 1; }
  const padY = (mx - mn) * 0.15; mn -= padY; mx += padY;
  const n = pts.length;
  const X = (i) => (n === 1 ? (W - R + L) / 2 : L + (i / (n - 1)) * (W - L - R));
  const Y = (v) => T + (1 - (v - mn) / (mx - mn)) * (H - T - B);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
  const grid = [0, 0.5, 1].map((f) => {
    const v = mn + (mx - mn) * (1 - f), y = T + f * (H - T - B);
    return `<line class="grid" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text x="${W - R + 6}" y="${y + 3}">${fmt(Math.round(v * 10) / 10)}</text>`;
  }).join("");
  const labels = n > 1 ? `<text x="${X(0)}" y="${H - 4}">${dTiny(pts[0].x)}</text><text x="${X(n - 1)}" y="${H - 4}" text-anchor="end">${dTiny(pts[n - 1].x)}</text>` : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    ${n > 1 ? `<path class="area" d="${d}L${X(n - 1)},${H - B}L${X(0)},${H - B}Z"/>` : ""}
    <path class="line" d="${d}"/>
    ${pts.map((p, i) => `<circle class="${i === n - 1 ? "last" : "pt"}" cx="${X(i)}" cy="${Y(p.y)}" r="${i === n - 1 ? 4 : n > 20 ? 0 : 2.5}"/>`).join("")}
    ${labels}
  </svg>`;
}

let metric = "e1rm";
function exerciseDetail(id) {
  const ex = exById(id);
  if (!ex) return null;
  const h = history(id);
  const head = `
    <div class="navrow"><button class="back" data-act="back">Retour</button><button class="link" data-act="editEx" data-id="${ex.id}">Modifier</button></div>
    <h1 class="large-title">${esc(ex.name)}</h1>
    <p class="subtitle">${esc(ex.muscle)} · ${ex.min}–${ex.max} reps · +${fmt(ex.inc)} kg</p>`;
  if (!h.length) return head + `<div class="empty"><b>Pas encore fait</b>Ajoute cet exercice à une séance pour commencer à suivre ta progression.</div>`;

  const bw = isBodyweight(h);
  const metrics = bw
    ? [["reps", "Reps max"], ["vol", "Reps totales"]]
    : [["e1rm", "1RM estimé"], ["kg", "Charge max"], ["vol", "Volume"]];
  if (!metrics.some((m) => m[0] === metric)) metric = metrics[0][0];
  const val = (x) => {
    if (metric === "e1rm") return Math.max(...x.sets.map((s) => e1rm(s.kg, s.reps)));
    if (metric === "kg") return Math.max(...x.sets.map((s) => s.kg));
    if (metric === "reps") return Math.max(...x.sets.map((s) => s.reps));
    return bw ? x.sets.reduce((a, s) => a + s.reps, 0) : volumeOf(x.sets);
  };
  const pts = h.map((x) => ({ x: x.session.start, y: val(x) }));
  const cur = pts[pts.length - 1].y, first = pts[0].y, diff = cur - first;
  const unit = metric === "reps" || (bw && metric === "vol") ? "reps" : "kg";

  const all = h.flatMap((x) => x.sets.map((s) => ({ ...s, t: x.session.start })));
  const heaviest = all.reduce((a, s) => (s.kg > a.kg || (s.kg === a.kg && s.reps > a.reps) ? s : a));
  const bestE = all.reduce((a, s) => (setScore(s) > setScore(a) ? s : a));
  const bestVol = h.reduce((a, x) => (volumeOf(x.sets) > volumeOf(a.sets) ? x : a));
  const sug = suggest(ex, lastPerf(id, Date.now() + 1));
  const goals = S.goals.ex.filter((g) => g.exId === id);

  return head + `
    ${goals.map(goalRow).map((r) => `<div class="group" style="margin-bottom:14px">${r}</div>`).join("")}
    ${sug ? `<div class="target" style="background:var(--card);margin:0 0 14px;padding:14px">
      <span class="arrow${sug.up ? "" : " flat"}">${sug.up ? "↑" : "+1"}</span>
      <div><b>Prochaine séance : ${esc(sug.title)}</b><small>${sug.sets.map((s) => `${s.kg > 0 ? fmt(s.kg) + "×" : ""}${s.reps}`).join(" · ")}</small></div></div>` : ""}
    <div class="seg">${metrics.map(([k, l]) => `<button class="${metric === k ? "on" : ""}" data-act="metric" data-m="${k}">${l}</button>`).join("")}</div>
    <div class="chart-card">
      <div class="big num">${fmt(Math.round(cur * 10) / 10)}<small>${unit}</small></div>
      <div class="delta">${h.length > 1 ? `${diff >= 0 ? "+" : "−"}${fmt(Math.abs(Math.round(diff * 10) / 10))} ${unit} depuis le ${dTiny(pts[0].x)}` : "Première séance enregistrée"}</div>
      ${lineChart(pts, unit)}
    </div>
    <div class="records">
      ${bw ? `
        <div class="rec"><span>Reps max</span><b class="num">${Math.max(...all.map((s) => s.reps))}</b><em>en une série</em></div>
        <div class="rec"><span>Séances</span><b class="num">${h.length}</b><em>depuis le ${dTiny(h[0].session.start)}</em></div>` : `
        <div class="rec"><span>Charge max</span><b class="num">${fmt(heaviest.kg)}<small> kg</small></b><em>× ${heaviest.reps} · ${dTiny(heaviest.t)}</em></div>
        <div class="rec"><span>1RM estimé</span><b class="num">${fmt(Math.round(e1rm(bestE.kg, bestE.reps) * 10) / 10)}<small> kg</small></b><em>${fmt(bestE.kg)} × ${bestE.reps} · ${dTiny(bestE.t)}</em></div>
        <div class="rec"><span>Meilleur volume</span><b class="num">${fmt(Math.round(volumeOf(bestVol.sets)))}<small> kg</small></b><em>${dTiny(bestVol.session.start)}</em></div>
        <div class="rec"><span>Séances</span><b class="num">${h.length}</b><em>depuis le ${dTiny(h[0].session.start)}</em></div>`}
    </div>
    <div class="caption">Historique</div>
    <div class="group">${h.slice().reverse().map((x) => `
      <button class="row" data-act="openSession" data-id="${x.session.id}">
        <div class="main"><div class="t num">${x.sets.map((s) => (s.kg > 0 ? `${fmt(s.kg)}×${s.reps}` : `${s.reps}`)).join("  ·  ")}</div>
        <div class="s">${cap(dShort(x.session.start))} · ${esc(x.session.name)}</div></div><span class="chev"></span>
      </button>`).join("")}</div>`;
}

/* ---------------- Exercices & réglages ---------------- */
let libQuery = "";
function libraryView() {
  const q = libQuery.trim().toLowerCase();
  const list = S.exercises.filter((e) => !q || e.name.toLowerCase().includes(q));
  const groups = [...GROUPS, ...new Set(S.exercises.map((e) => e.muscle).filter((m) => !GROUPS.includes(m)))];
  return `
    <div class="navrow"><button class="back" data-act="back">Moi</button><button class="link strong" data-act="newEx">Nouveau</button></div>
    <h1 class="large-title">Exercices</h1>
    <div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
      <input id="lib-q" type="search" placeholder="Rechercher" value="${esc(libQuery)}" autocomplete="off"></div>
    <div id="lib-list">${groupedList(list, groups, (e) => `
      <button class="row" data-act="openEx" data-id="${e.id}">
        <div class="main"><div class="t">${esc(e.name)}</div><div class="s">${e.min}–${e.max} reps · +${fmt(e.inc)} kg</div></div><span class="chev"></span>
      </button>`)}</div>

  `;
}
function groupedList(list, groups, row) {
  const html = groups.map((g) => {
    const items = list.filter((e) => e.muscle === g).sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return items.length ? `<div class="caption">${esc(g)}</div><div class="group">${items.map(row).join("")}</div>` : "";
  }).join("");
  return html || `<div class="empty">Aucun exercice trouvé.</div>`;
}

/* ---------------- Feuilles ---------------- */
function sheet(html, setup) {
  const o = document.createElement("div"); o.className = "overlay";
  const s = document.createElement("div"); s.className = "sheet";
  s.innerHTML = `<div class="grabber"></div>${html}`;
  document.body.append(o, s);
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    o.classList.add("out"); s.classList.add("out");
    setTimeout(() => { o.remove(); s.remove(); }, 240);
  };
  o.addEventListener("click", close);
  setup?.(s, close);
  return close;
}
function actionSheet(title, actions) {
  sheet(`<div class="sheet-body" style="padding-top:12px">
    ${title ? `<p class="footnote" style="text-align:center;margin:0 0 10px">${esc(title)}</p>` : ""}
    <div class="actions">${actions.map((a, i) => `<button class="action ${a.cls || ""}" data-i="${i}">${esc(a.label)}</button>`).join("")}
    <button class="action bold" data-i="-1">Annuler</button></div></div>`, (s, close) => {
    s.addEventListener("click", (e) => {
      const b = e.target.closest("[data-i]"); if (!b) return;
      close(); const a = actions[+b.dataset.i]; if (a) setTimeout(a.fn, 50);
    });
  });
}

function pickExercises(onDone) {
  const sel = [];
  let q = "";
  sheet(`
    <div class="sheet-head"><button class="link" data-x="cancel">Annuler</button><h3>Exercices</h3><button class="link strong" data-x="ok">Ajouter</button></div>
    <div class="sheet-body">
      <div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" placeholder="Rechercher" autocomplete="off"></div>
      <div class="pick-list"></div>
    </div>`, (s, close) => {
    const list = $(".pick-list", s), okBtn = $('[data-x="ok"]', s);
    const draw = () => {
      const ql = q.trim().toLowerCase();
      const items = S.exercises.filter((e) => !ql || e.name.toLowerCase().includes(ql));
      const groups = [...GROUPS, ...new Set(S.exercises.map((e) => e.muscle).filter((m) => !GROUPS.includes(m)))];
      const create = q.trim() && !S.exercises.some((e) => e.name.toLowerCase() === ql)
        ? `<div class="group" style="margin-top:12px"><button class="row" data-new><div class="main"><div class="t">Créer « ${esc(q.trim())} »</div></div><span class="plus">+</span></button></div>` : "";
      list.innerHTML = create + groupedList(items, groups, (e) => `
        <button class="row pick${sel.includes(e.id) ? " on" : ""}" data-id="${e.id}"><span class="radio"></span><div class="main"><div class="t">${esc(e.name)}</div></div></button>`);
      okBtn.textContent = sel.length ? `Ajouter (${sel.length})` : "Ajouter";
      okBtn.style.opacity = sel.length ? 1 : .4;
    };
    draw();
    $("input", s).addEventListener("input", (e) => { q = e.target.value; draw(); });
    s.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]");
      if (x?.dataset.x === "cancel") return close();
      if (x?.dataset.x === "ok") { if (!sel.length) return; close(); return onDone(sel); }
      if (e.target.closest("[data-new]")) {
        return editExercise(null, (ex) => { sel.push(ex.id); q = ""; $("input", s).value = ""; draw(); }, q.trim());
      }
      const r = e.target.closest(".pick"); if (!r) return;
      const i = sel.indexOf(r.dataset.id);
      if (i >= 0) sel.splice(i, 1); else sel.push(r.dataset.id);
      r.classList.toggle("on", i < 0);
      okBtn.textContent = sel.length ? `Ajouter (${sel.length})` : "Ajouter";
      okBtn.style.opacity = sel.length ? 1 : .4;
    });
  });
}

function editExercise(id, onSaved, presetName) {
  const ex = id ? exById(id) : null;
  const groups = [...new Set([...GROUPS, ...S.exercises.map((e) => e.muscle)])];
  sheet(`
    <div class="sheet-head"><button class="link" data-x="cancel">Annuler</button><h3>${ex ? "Modifier" : "Nouvel exercice"}</h3><button class="link strong" data-x="ok">OK</button></div>
    <div class="sheet-body">
      <div class="group" style="margin-top:8px">
        <label class="row"><input name="name" style="text-align:left;color:var(--fg);flex:1" placeholder="Nom de l'exercice" value="${esc(ex?.name || presetName || "")}" autocomplete="off"></label>
        <label class="row"><div class="main"><div class="t">Groupe</div></div>
          <select name="muscle">${groups.map((g) => `<option ${((ex?.muscle) || "Pectoraux") === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select><span class="chev"></span></label>
      </div>
      <div class="caption">Surcharge progressive</div>
      <div class="group">
        <label class="row"><div class="main"><div class="t">Reps minimum</div></div><input name="min" inputmode="numeric" value="${ex?.min ?? 8}" size="4"></label>
        <label class="row"><div class="main"><div class="t">Reps maximum</div></div><input name="max" inputmode="numeric" value="${ex?.max ?? 12}" size="4"></label>
        <label class="row"><div class="main"><div class="t">Incrément de charge</div></div><input name="inc" inputmode="decimal" value="${inVal(ex?.inc ?? 2.5)}" size="4"><span class="v">kg</span></label>
      </div>
      <p class="footnote">Quand toutes tes séries atteignent les reps maximum, l'appli te propose d'ajouter l'incrément et de repartir aux reps minimum.</p>
      ${ex ? `<div style="height:24px"></div><button class="btn ghost" data-x="del">Supprimer l'exercice</button>` : ""}
    </div>`, (s, close) => {
    if (!ex) setTimeout(() => $('[name="name"]', s).focus(), 350);
    s.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]")?.dataset.x;
      if (x === "cancel") close();
      if (x === "del") {
        const used = S.sessions.some((ss) => ss.items.some((i) => i.exId === ex.id));
        if (!confirm(used ? "Cet exercice a un historique. Le supprimer quand même ?" : "Supprimer cet exercice ?")) return;
        S.exercises = S.exercises.filter((e2) => e2.id !== ex.id);
        if (S.active) S.active.items = S.active.items.filter((i) => i.exId !== ex.id);
        save(); close(); nav[tab] = nav[tab].filter((p) => !(p.p === "exercise" && p.id === ex.id)); render(true);
      }
      if (x === "ok") {
        const v = (n) => $(`[name="${n}"]`, s).value;
        const name = v("name").trim();
        if (!name) return toast("Donne un nom");
        let min = Math.round(parseNum(v("min")) || 8), max = Math.round(parseNum(v("max")) || 12);
        if (min > max) [min, max] = [max, min];
        const data = { name, muscle: v("muscle"), min: Math.max(1, min), max: Math.max(1, max), inc: parseNum(v("inc")) ?? 2.5 };
        let target = ex;
        if (ex) Object.assign(ex, data);
        else { target = { id: uid(), ...data }; S.exercises.push(target); }
        save(); close(); render();
        onSaved?.(target);
      }
    });
  });
}

function finishSummary(sess, prs) {
  sheet(`
    <div class="sheet-body">
      <div class="summary">
        <div class="ring"></div>
        <h2>Séance terminée</h2>
        <p>${esc(sess.name)} · ${dur(sess.end - sess.start)}</p>
      </div>
      <div class="group"><div class="stats" style="border:0">
        <div class="stat"><b class="num">${sess.items.length}</b><span>Exercices</span></div>
        <div class="stat"><b class="num">${sessSets(sess)}</b><span>Séries</span></div>
        <div class="stat"><b class="num">${tons(sessVolume(sess))}</b><span>Volume</span></div>
      </div></div>
      ${prs.length ? `<div class="caption">Records</div><div class="group">${prs.map((p) => `
        <div class="row"><div class="main"><div class="t">${esc(p.name)}</div><div class="s">${p.kg > 0 ? `${fmt(p.kg)} kg × ${p.reps}` : `${p.reps} reps`}</div></div><span class="pr">PR</span></div>`).join("")}</div>` : ""}
      <div style="height:20px"></div>
      <button class="btn" data-x="ok">OK</button>
    </div>`, (s, close) => s.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) close(); }));
}

/* ---------------- Minuteur de repos ---------------- */
let restEnd = 0;
const restEl = $("#rest");
function startRest() {
  if (!S.settings.rest) return;
  restEnd = Date.now() + S.settings.rest * 1000;
  tick();
}
function tick() {
  const t = $("[data-timer]");
  if (t && S.active) t.textContent = clock(Date.now() - S.active.start);
  if (restEnd && S.active) {
    const left = restEnd - Date.now();
    if (left < -8000) { restEnd = 0; restEl.hidden = true; return; }
    restEl.hidden = false;
    $("#rest-time").textContent = clock(Math.max(0, left));
    if (left <= 0 && !restEl.classList.contains("over")) { restEl.classList.add("over"); navigator.vibrate?.([200, 100, 200]); }
    if (left > 0) restEl.classList.remove("over");
  } else restEl.hidden = true;
  if (typeof runTick === "function") runTick();
}
setInterval(tick, 500);
restEl.addEventListener("click", (e) => {
  const b = e.target.closest("[data-rest]"); if (!b) return;
  const v = b.dataset.rest;
  if (v === "skip") { restEnd = 0; restEl.classList.remove("over"); }
  else restEnd = Math.max(Date.now(), restEnd) + +v * 1000;
  tick();
});

/* ---------------- Toast ---------------- */
let toastT;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2000);
}

/* ---------------- Actions ---------------- */
const ACT = {
  back: pop,
  start() {
    S.active = { id: uid(), name: "", start: Date.now(), items: [] };
    save(); render(true, true);
    pickExercises((ids) => { S.active.items.push(...ids.map(emptyItem)); save(); render(); });
  },
  startFrom({ id }) {
    const src = S.sessions.find((s) => s.id === id); if (!src) return;
    if (S.active && !confirm("Une séance est déjà en cours. La remplacer ?")) return;
    S.active = { id: uid(), name: src.name, start: Date.now(), items: src.items.map((it) => ({ exId: it.exId, sets: validSets(it).map(newSet) })) };
    save(); tab = "workout"; nav.workout = []; render(true, true);
  },
  addEx() {
    const sess = curSess();
    pickExercises((ids) => { sess.items.push(...ids.map(emptyItem)); save(); render(); });
  },
  addSet({ i }) {
    const it = curSess().items[+i];
    it.sets.push(newSet()); save(); render();
  },
  check({ i, s }) {
    const sess = curSess(), it = sess.items[+i], set = it.sets[+s];
    if (!set.done) {
      const ph = placeholders(sess, it)[+s];
      if (set.kg == null) set.kg = ph.kg ?? 0;
      if (set.reps == null) set.reps = ph.reps;
      if (!(set.reps > 0)) { set.reps = null; return toast("Indique tes reps"); }
      set.done = true;
      if (sess === S.active) startRest();
    } else set.done = false;
    save(); render();
  },
  setMenu({ i, s }) {
    const sess = curSess(), it = sess.items[+i];
    actionSheet(`Série ${+s + 1}`, [
      { label: "Dupliquer la série", fn: () => { it.sets.splice(+s + 1, 0, { ...it.sets[+s], done: false }); save(); render(); } },
      { label: "Supprimer la série", fn: () => { it.sets.splice(+s, 1); save(); render(); } },
    ]);
  },
  exMenu({ i }) {
    const sess = curSess(), idx = +i, it = sess.items[idx];
    const move = (d) => { const j = idx + d; if (j < 0 || j >= sess.items.length) return; [sess.items[idx], sess.items[j]] = [sess.items[j], sess.items[idx]]; save(); render(); };
    actionSheet(exName(it.exId), [
      { label: "Voir la progression", fn: () => push({ p: "exercise", id: it.exId }) },
      { label: "Calculer les disques", fn: () => plateCalc(Math.max(0, ...it.sets.map((x, k) => x.kg ?? placeholders(sess, it)[k].kg ?? 0))) },
      { label: "Remplacer l'exercice", fn: () => pickExercises((ids) => { it.exId = ids[0]; save(); render(); }) },
      ...(idx > 0 ? [{ label: "Monter", fn: () => move(-1) }] : []),
      ...(idx < sess.items.length - 1 ? [{ label: "Descendre", fn: () => move(1) }] : []),
      { label: "Retirer de la séance", fn: () => { sess.items.splice(idx, 1); save(); render(); } },
    ]);
  },
  openEx({ id }) { push({ p: "exercise", id }); },
  editEx({ id }) { editExercise(id); },
  newEx() { editExercise(null); },
  openSession({ id }) { push({ p: "session", id }); },
  editSession({ id }) { push({ p: "edit", id }); },
  doneEdit() {
    const sess = curSess();
    cleanSession(sess);
    if (!sess.items.length) { S.sessions = S.sessions.filter((s) => s !== sess); nav[tab] = nav[tab].filter((p) => p.id !== sess.id); save(); return render(true, true); }
    save(); pop();
  },
  deleteSession({ id }) {
    if (!confirm("Supprimer définitivement cette séance ?")) return;
    S.sessions = S.sessions.filter((s) => s.id !== id);
    nav[tab] = nav[tab].filter((p) => p.id !== id);
    save(); render(true, true); toast("Séance supprimée");
  },
  cancelActive() {
    const hasData = S.active.items.some((it) => it.sets.some((s) => s.done));
    if (hasData && !confirm("Abandonner cette séance ? Les séries notées seront perdues.")) return;
    S.active = null; restEnd = 0; save(); render(true, true);
  },
  finish() {
    const sess = S.active;
    const pending = sess.items.reduce((a, it) => a + it.sets.filter((s) => !s.done && s.reps > 0).length, 0);
    cleanSession(sess);
    if (!sess.items.length) {
      if (confirm("Aucune série notée. Abandonner la séance ?")) { S.active = null; save(); render(true, true); }
      return;
    }
    sess.end = Date.now();
    const prs = [];
    sess.items.forEach((it) => {
      const best = bestBefore(it.exId, sess.start);
      const top = validSets(it).reduce((a, s) => (setScore(s) > setScore(a) ? s : a));
      if (best > 0 && setScore(top) > best + 1e-9 && !prs.some((p) => p.exId === it.exId)) prs.push({ exId: it.exId, name: exName(it.exId), kg: top.kg, reps: top.reps });
    });
    S.sessions.push(sess); sortSessions();
    S.active = null; restEnd = 0; save(); render(true, true);
    finishSummary(sess, prs);
    if (pending) toast(`${plural(pending, "série")} non cochée${pending > 1 ? "s" : ""} gardée${pending > 1 ? "s" : ""}`);
  },
  metric({ m }) { metric = m; render(); },
  async export() {
    const name = `charge-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(S, null, 1)], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Sauvegarde Charge" }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  import() { $("#import-file").click(); },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || !view.contains(b)) return;
  ACT[b.dataset.act]?.({ ...b.dataset }, b, e);
});
document.querySelector(".tabbar").addEventListener("click", (e) => {
  const b = e.target.closest(".tab"); if (!b) return;
  if (tab === b.dataset.tab) {
    if (nav[tab].length && nav[tab][nav[tab].length - 1].p === "edit") return;
    nav[tab] = [];
  }
  tab = b.dataset.tab;
  render(true, true);
});
view.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.f) {
    const set = curSess().items[+t.dataset.i].sets[+t.dataset.s];
    let v = parseNum(t.value);
    if (t.dataset.f === "reps" && v != null) v = Math.round(v);
    set[t.dataset.f] = v;
    saveSoon();
  } else if (t.dataset.field) { curSess()[t.dataset.field] = t.value; saveSoon(); }
  else if (t.id === "lib-q") {
    libQuery = t.value;
    const html = libraryView();
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    $("#lib-list").replaceWith($("#lib-list", tmp));
  }
});
view.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.setting) { S.settings[t.dataset.setting] = +t.value; save(); toast("Enregistré"); }
  if (t.dataset.goal) { S.goals[t.dataset.goal] = +t.value; save(); render(); toast("Objectif enregistré"); }
  if (t.dataset.interval) { S.settings.interval[t.dataset.interval] = +t.value; save(); render(); }
  if (t.id === "import-file" && t.files[0]) {
    t.files[0].text().then((txt) => {
      const d = JSON.parse(txt);
      if (!d || !Array.isArray(d.exercises) || !Array.isArray(d.sessions)) throw new Error();
      if (!confirm(`Remplacer tes données par cette sauvegarde (${plural(d.sessions.length, "séance")}) ?`)) return;
      S = migrate(d); sortSessions(); save(); render(true, true); toast("Sauvegarde importée");
    }).catch(() => toast("Fichier invalide"));
    t.value = "";
  }
});
view.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT" || e.target.closest(".sheet")) return;
  const t = e.target;
  if (t.dataset.f === "kg") { const n = t.closest("tr").querySelector('[data-f="reps"]'); if (n) { e.preventDefault(); return n.focus(); } }
  t.blur();
});
// Sélectionne le contenu d'une case au toucher, pour la retaper vite
view.addEventListener("focusin", (e) => { if (e.target.classList.contains("cell")) setTimeout(() => e.target.select(), 0); });
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });

// Démarrage une fois tous les scripts chargés (more.js ajoute la course, le poids et les objectifs)
addEventListener("DOMContentLoaded", () => { sortSessions(); save(); render(true); });

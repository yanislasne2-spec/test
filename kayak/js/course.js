// Géométrie d'une rivière : tracé lissé, largeur, courant, rapides, rochers, portes, hauteurs.
import { PRESETS, todayStr } from "./data.js?v=16";

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// Tableau : coordonnées 0..1000 × 0..625. 1 unité = 0,42 m × taille.
export const BOARD_W = 1000, BOARD_H = 625;
const M_PER_UNIT = 0.42;

// ---------- générateurs de tracés ----------
export function genLoop(seed, wiggle = 1) {
  const r = rng(seed), pts = [];
  const harm = [];
  for (let k = 2; k <= 5; k++) harm.push([k, (r() * 2 - 1) * 0.16 * wiggle / Math.sqrt(k - 1), r() * Math.PI * 2]);
  const rx = 360 + r() * 60, ry = 210 + r() * 40;
  for (let i = 0; i < 140; i++) {
    const th = (i / 140) * Math.PI * 2;
    let f = 1; for (const [k, a, p] of harm) f += a * Math.sin(k * th + p);
    pts.push([500 + Math.cos(th) * rx * f, 312 + Math.sin(th) * ry * f]);
  }
  return pts;
}
export function genAB(seed) {
  const r = rng(seed), pts = [];
  let x = 50, y = 160 + r() * 300, hd = (r() - .5) * .6, dh = 0;
  while (x < 950 && pts.length < 400) {
    pts.push([x, y]);
    dh += (r() - .5) * .16; dh *= .93;
    hd += dh;
    if (y < 90) hd += .06; if (y > 535) hd -= .06;
    hd = Math.max(-1.25, Math.min(1.25, hd));
    x += Math.cos(hd) * 10; y += Math.sin(hd) * 10;
  }
  return pts;
}
export function genMeander(seed) {
  const r = rng(seed), pts = [], ph = r() * 6, ph2 = r() * 6;
  for (let x = 50; x <= 950; x += 8) pts.push([x, 312 + Math.sin(x * .011 + ph) * 190 + Math.sin(x * .027 + ph2) * 40]);
  return pts;
}

export function presetDef(p) {
  const pts = p.gen === "loop" ? genLoop(p.seed, p.wiggle || 1) : p.gen === "meander" ? genMeander(p.seed) : genAB(p.seed);
  return { name: p.name, mode: p.mode, pts, width: p.width, current: p.current, rapids: p.rapids, gates: p.gates, laps: p.laps, size: p.size, seed: p.seed, cliffs: p.cliffs || 0, preset: p.id, biome: p.biome || "foret" };
}
export function presetById(id) { const p = PRESETS.find(p => p.id === id); return p && presetDef(p); }

export function sprintDef() {
  // 200 m de course + zones de départ et d'arrivée
  const pts = []; for (let x = 100; x <= 100 + 200 / M_PER_UNIT + .1; x += 200 / M_PER_UNIT / 20) pts.push([x, 312]);
  return { name: "Sprint 200 m", mode: "ab", pts, width: 46, current: 0, rapids: 0, gates: 0, laps: 1, size: 1, seed: 1, sprint: true, straight: true };
}

export function randomDef(mode, seed = (Math.random() * 1e9) | 0) {
  const r = rng(seed);
  const pts = mode === "loop" ? genLoop(seed, .8 + r() * 1.2) : r() < .3 ? genMeander(seed) : genAB(seed);
  return { name: "Rivière " + (seed % 1000), mode, pts, width: 12 + Math.round(r() * 10), current: mode === "loop" ? Math.round(r() * 6) * 10 : 30 + Math.round(r() * 6) * 10, rapids: Math.round(r() * 8) * 10, gates: 0, laps: mode === "loop" ? 2 : 1, size: mode === "loop" ? .9 : 1.05, seed };
}

export function dailyDef(date = new Date()) {
  const day = todayStr(date), seed = hashStr("pagaie-" + day), r = rng(seed);
  const mode = r() < .45 ? "loop" : "ab";
  const def = randomDef(mode, seed);
  def.name = "Défi du " + date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  def.laps = 1; def.daily = day;
  def.gates = 0;
  def.current = Math.max(def.current, 30);
  def.biome = ["foret", "lave", "tropical", "banquise", "canyon", "marais", "automne", "sakura"][Math.floor(r() * 8)];
  return def;
}

export function courseKey(def) {
  const o = { m: def.mode, p: def.pts.filter((_, i) => i % 3 === 0).map(([x, y]) => [Math.round(x), Math.round(y)]), w: def.width, c: def.current, r: def.rapids, g: def.gates, l: def.laps, s: def.size, sd: def.seed || 0, sp: !!def.sprint };
  return "c" + hashStr(JSON.stringify(o)).toString(36);
}

// ---------- outils ----------
function chaikin(P, closed, it) {
  for (let k = 0; k < it; k++) {
    const Q = [], n = P.length;
    if (!closed) Q.push(P[0]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = P[i], b = P[(i + 1) % n];
      Q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]);
    }
    if (!closed) Q.push(P[n - 1]);
    P = Q;
  }
  return P;
}
function resample(P, closed, step) {
  const out = [], n = P.length, segs = closed ? n : n - 1;
  let carry = 0;
  out.push(P[0].slice());
  for (let i = 0; i < segs; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    let t = step - carry;
    while (t <= d) { out.push([a[0] + dx * t / d, a[1] + dy * t / d]); t += step; }
    carry = d - (t - step);
  }
  if (closed) { const f = out[0], l = out[out.length - 1]; if (Math.hypot(f[0] - l[0], f[1] - l[1]) < step * .5) out.pop(); }
  else out.push(P[n - 1].slice());
  return out;
}
function smoothPts(P, closed, passes) {
  for (let k = 0; k < passes; k++) {
    const n = P.length, Q = P.map(p => p.slice());
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const a = P[(i - 1 + n) % n], b = P[(i + 1) % n];
      Q[i][0] = (a[0] + 2 * P[i][0] + b[0]) / 4; Q[i][1] = (a[1] + 2 * P[i][1] + b[1]) / 4;
    }
    P = Q;
  }
  return P;
}
function vnoise(r) { // bruit 1D lisse
  const v = Array.from({ length: 64 }, r);
  return x => { const i = Math.floor(x), f = x - i, a = v[((i % 64) + 64) % 64], b = v[(((i + 1) % 64) + 64) % 64]; const u = f * f * (3 - 2 * f); return a + (b - a) * u; };
}

// Nettoie un tracé dessiné à la main : supprime les points trop proches
export function cleanStroke(pts, minD = 6) {
  const out = [];
  for (const p of pts) { const l = out[out.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) >= minD) out.push(p); }
  return out;
}

// ---------- construction ----------
export function buildCourse(def) {
  const closed = def.mode === "loop";
  const sc = M_PER_UNIT * (def.size || 1);
  let P = cleanStroke(def.pts, 4).map(([x, y]) => [x * sc, y * sc]);
  if (P.length < 3) P = genLoop(1).map(([x, y]) => [x * sc, y * sc]);
  if (closed) { const f = P[0], l = P[P.length - 1]; if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 8) P.pop(); }
  if (!def.straight) P = chaikin(P, closed, 2);
  const EXT = closed ? 0 : 45;
  if (!closed) { // prolongements avant le départ et après l'arrivée
    const a = P[0], b = P[Math.min(3, P.length - 1)], dA = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const y = P[P.length - 1], z = P[Math.max(0, P.length - 4)], dB = Math.hypot(y[0] - z[0], y[1] - z[1]) || 1;
    P.unshift([a[0] - (b[0] - a[0]) / dA * EXT, a[1] - (b[1] - a[1]) / dA * EXT]);
    P.push([y[0] + (y[0] - z[0]) / dB * EXT, y[1] + (y[1] - z[1]) / dB * EXT]);
  }
  let S = resample(P, closed, 2);
  if (!def.straight) S = smoothPts(S, closed, 6);
  const n = S.length;
  const x = new Float32Array(n), z = new Float32Array(n), tx = new Float32Array(n), tz = new Float32Array(n), s = new Float32Array(n),
    w = new Float32Array(n), h = new Float32Array(n), cur = new Float32Array(n), foam = new Float32Array(n), zone = new Float32Array(n);
  for (let i = 0; i < n; i++) { x[i] = S[i][0]; z[i] = S[i][1]; }
  let L = 0;
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
    let dx = x[b] - x[a], dz = z[b] - z[a]; const d = Math.hypot(dx, dz) || 1; tx[i] = dx / d; tz[i] = dz / d;
    if (i > 0) L += Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
    s[i] = L;
  }
  if (closed) L += Math.hypot(x[0] - x[n - 1], z[0] - z[n - 1]);

  const r = rng((def.seed || 7) * 31 + n);
  const sStart = closed ? 0 : EXT, sEnd = closed ? L : L - EXT;
  const raceLen = sEnd - sStart;
  const W = def.width / 2, rap = (def.rapids || 0) / 100, c0 = (def.current || 0) / 100 * 3.2;

  // zones de rapides
  const zones = [];
  const nz = Math.round(rap * raceLen / 110);
  for (let k = 0; k < nz * 4 && zones.length < nz; k++) {
    const c = sStart + 40 + r() * Math.max(1, raceLen - 70), hl = 14 + r() * 16;
    if (zones.every(z2 => Math.abs(z2.c - c) > z2.hl + hl + 12)) zones.push({ c, hl });
  }
  const wn = vnoise(r);
  for (let i = 0; i < n; i++) {
    let zf = 0;
    for (const zz of zones) { let d = Math.abs(s[i] - zz.c); if (closed) d = Math.min(d, L - d); if (d < zz.hl) zf = Math.max(zf, .5 + .5 * Math.cos(Math.PI * d / zz.hl)); }
    zone[i] = zf;
    w[i] = def.sprint ? W : W * (1 + .2 * (wn(s[i] / 45) - .5) * 2) * (1 - .18 * zf);
    if (!closed && !def.sprint) { // élargit doucement les prolongements
      const e = Math.max(0, sStart - s[i], s[i] - sEnd) / EXT; w[i] *= 1 + e * .3;
    }
    cur[i] = c0 * (W / w[i]) + zf * rap * 2.8 * (c0 > 0 || rap > 0 ? 1 : 0);
    foam[i] = Math.min(1, zf * (.4 + rap) + Math.max(0, cur[i] - 2.2) * .15);
  }
  // hauteurs : l'eau descend en A → B
  if (!closed) {
    let hh = 0;
    for (let i = 0; i < n; i++) { if (i > 0) { const ds = s[i] - s[i - 1]; hh -= ds * (.006 + .012 * cur[i] / 3 + .06 * zone[i] * rap); } h[i] = hh; }
  }

  const C = { def, closed, n, x, z, tx, tz, s, w, h, cur, foam, zone, L, sStart, sEnd, raceLen, zones, rocks: [], gates: [], laps: closed ? Math.max(1, def.laps || 1) : 1 };

  // portes de slalom
  const g = 0; // plus de portes de slalom : la rivière reste libre
  if (g > 0) {
    const a = sStart + (closed ? 25 : 35), b = sEnd - (closed ? 20 : 25), sp = (b - a) / g;
    for (let k = 0; k < g; k++) {
      const gs = a + sp * (k + .5) + (r() - .5) * sp * .3;
      const i = idxAtS(C, gs);
      const side = k % 2 ? 1 : -1, lim = Math.max(0, w[i] - 2.8);
      const u = side * Math.min(lim, w[i] * (.15 + r() * .3));
      const nx = -tz[i], nz = tx[i], half = 1.5;
      C.gates.push({ k, s: s[i], i, u, half, h: h[i],
        cx: x[i] + nx * u, cz: z[i] + nz * u,
        p1: [x[i] + nx * (u - half), z[i] + nz * (u - half)], p2: [x[i] + nx * (u + half), z[i] + nz * (u + half)] });
    }
  }
  // rochers
  const tryRock = (si, uMax, rad) => {
    const i = idxAtS(C, si), u = (r() * 2 - 1) * w[i] * uMax;
    const rx = x[i] - tz[i] * u, rz = z[i] + tx[i] * u;
    if (C.rocks.some(o => Math.hypot(o.x - rx, o.z - rz) < o.r + rad + 3.2)) return;
    if (C.gates.some(gg => { let d = Math.abs(gg.s - s[i]); if (closed) d = Math.min(d, L - d); return d < 9; })) return;
    if (!closed && (s[i] < sStart + 25 || s[i] > sEnd - 8)) return;
    if (closed && (s[i] < 20 || s[i] > L - 10)) return;
    C.rocks.push({ x: rx, z: rz, r: rad, i, h: h[i] });
  };
  for (const zz of zones) {
    const cnt = Math.round(2 + rap * 5 * zz.hl / 20);
    for (let k = 0; k < cnt * 2 && k < 40; k++) tryRock(zz.c + (r() * 2 - 1) * zz.hl, .78, .7 + r() * .9);
  }
  if (rap > .3) for (let k = 0; k < raceLen / 60; k++) tryRock(sStart + r() * raceLen, .9, .6 + r() * .5);

  // bornes pour le rendu
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (let i = 0; i < n; i++) { mnx = Math.min(mnx, x[i]); mxx = Math.max(mxx, x[i]); mnz = Math.min(mnz, z[i]); mxz = Math.max(mxz, z[i]); }
  C.bounds = { mnx, mxx, mnz, mxz };
  return C;
}

export function idxAtS(C, sv) {
  if (C.closed) sv = ((sv % C.L) + C.L) % C.L; else sv = Math.max(0, Math.min(C.L, sv));
  let lo = 0, hi = C.n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (C.s[m] <= sv) lo = m; else hi = m - 1; }
  return lo;
}
export function pointAtS(C, sv, u = 0) {
  const i = idxAtS(C, sv);
  return { x: C.x[i] - C.tz[i] * u, z: C.z[i] + C.tx[i] * u, h: C.h[i], i, tx: C.tx[i], tz: C.tz[i], w: C.w[i] };
}

// Position la plus proche sur l'axe de la rivière, cherchée autour d'un indice de départ.
export function locate(C, px, pz, hint = -1, win = 40) {
  const n = C.n; let best = -1, bd = 1e18;
  if (hint < 0) { for (let i = 0; i < n; i++) { const d = (C.x[i] - px) ** 2 + (C.z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; } } }
  else for (let k = -win; k <= win; k++) {
    let i = hint + k; if (C.closed) i = (i + n) % n; else if (i < 0 || i >= n) continue;
    const d = (C.x[i] - px) ** 2 + (C.z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; }
  }
  const i = best;
  const dx = px - C.x[i], dz = pz - C.z[i];
  const along = dx * C.tx[i] + dz * C.tz[i];
  const lat = -dx * C.tz[i] + dz * C.tx[i];
  let sv = C.s[i] + along;
  if (C.closed) sv = ((sv % C.L) + C.L) % C.L;
  return { i, s: sv, d: lat, w: C.w[i], h: C.h[i], cur: C.cur[i], tx: C.tx[i], tz: C.tz[i], foam: C.foam[i] };
}

// ---------- dessin 2D (vignettes et tableau) ----------
export function fitTransform(C, W, H, pad = 14) {
  const b = C.bounds, m = Math.max(...Array.from(C.w)) + 2;
  const bw = b.mxx - b.mnx + 2 * m, bh = b.mxz - b.mnz + 2 * m;
  const k = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh);
  const ox = (W - bw * k) / 2 - (b.mnx - m) * k, oy = (H - bh * k) / 2 - (b.mnz - m) * k;
  return { k, ox, oy, X: v => v * k + ox, Y: v => v * k + oy };
}

export function drawCourse2D(ctx, C, T, opt = {}) {
  const { X, Y, k } = T, n = C.n, cl = C.closed;
  const edge = (side, extra = 0) => { const a = []; for (let i = 0; i < n; i++) { const ww = (C.w[i] + extra) * side; a.push([X(C.x[i] - C.tz[i] * ww), Y(C.z[i] + C.tx[i] * ww)]); } return a; };
  const ribbon = (extra, fill) => {
    // dessiné en segments pour supporter les croisements
    ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineWidth = 1;
    const L = edge(1, extra), R = edge(-1, extra);
    const segN = cl ? n : n - 1;
    ctx.beginPath();
    for (let i = 0; i < segN; i++) { const j = (i + 1) % n; ctx.moveTo(L[i][0], L[i][1]); ctx.lineTo(L[j][0], L[j][1]); ctx.lineTo(R[j][0], R[j][1]); ctx.lineTo(R[i][0], R[i][1]); ctx.closePath(); }
    ctx.fill(); ctx.stroke();
  };
  if (!opt.noBanks) ribbon(Math.max(2.5, 5 / k), opt.bank || "#2c5a37");
  ribbon(0, opt.water || "#1f8f9a");
  // écume des rapides
  if (!opt.simple) {
    ctx.lineCap = "round";
    for (let i = 0; i < n - (cl ? 0 : 1); i++) {
      if (C.foam[i] < .15) continue;
      const j = (i + 1) % n;
      ctx.strokeStyle = `rgba(235,250,250,${Math.min(.75, C.foam[i] * .8)})`; ctx.lineWidth = Math.max(1, C.w[i] * 1.3 * k);
      ctx.beginPath(); ctx.moveTo(X(C.x[i]), Y(C.z[i])); ctx.lineTo(X(C.x[j]), Y(C.z[j])); ctx.stroke();
    }
    ctx.fillStyle = "#5d6b6e";
    for (const rk of C.rocks) { ctx.beginPath(); ctx.arc(X(rk.x), Y(rk.z), Math.max(1.5, rk.r * k), 0, 7); ctx.fill(); }
    // flèches de courant
    if (opt.arrows) {
      ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1.5;
      const step = Math.max(14, Math.round(34 / Math.max(.3, k * 2)));
      for (let i = step >> 1; i < n; i += step) {
        if (C.cur[i] < .3) continue;
        const cx = X(C.x[i]), cy = Y(C.z[i]), dx = C.tx[i], dz = C.tz[i], a = 6;
        ctx.beginPath(); ctx.moveTo(cx - dx * a - dz * a * .6, cy - dz * a + dx * a * .6); ctx.lineTo(cx + dx * a * .4, cy + dz * a * .4); ctx.lineTo(cx - dx * a + dz * a * .6, cy - dz * a - dx * a * .6); ctx.stroke();
      }
    }
    for (const g of C.gates) {
      ctx.strokeStyle = "#3BD67F"; ctx.lineWidth = Math.max(1.5, 2.2 * Math.min(1, k * 2));
      ctx.beginPath(); ctx.moveTo(X(g.p1[0]), Y(g.p1[1])); ctx.lineTo(X(g.p2[0]), Y(g.p2[1])); ctx.stroke();
      if (opt.gateNums) { ctx.fillStyle = "#fff"; ctx.font = "600 10px JetBrains Mono, monospace"; ctx.fillText(g.k + 1, X(g.cx) + 5, Y(g.cz) - 5); }
    }
  }
  // départ / arrivée
  const line = (sv, col) => { const p = pointAtS(C, sv); const a = [p.x + p.tz * p.w, p.z - p.tx * p.w], b = [p.x - p.tz * p.w, p.z + p.tx * p.w];
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(b[0]), Y(b[1])); ctx.stroke(); };
  line(C.sStart + .01, "#FF7A1A");
  if (!C.closed) line(C.sEnd, "#ffffff");
}

export const BIOME_2D = {
  foret: { water: "#36c6d0", bank: "rgba(60,140,80,.55)", bg1: "#0f3a35", bg2: "#0a2124", board: "#2aa7b3" },
  lave: { water: "#ff7a1a", bank: "rgba(70,40,34,.9)", bg1: "#3a1710", bg2: "#140806", board: "#ff6a10" },
  tropical: { water: "#4ff0dc", bank: "rgba(240,222,160,.75)", bg1: "#0d4c44", bg2: "#08302d", board: "#3fe2cf" },
  banquise: { water: "#7fd4f0", bank: "rgba(240,248,255,.85)", bg1: "#2a4a62", bg2: "#152a3a", board: "#9fe6ff" },
  canyon: { water: "#5fc0a4", bank: "rgba(214,138,82,.85)", bg1: "#6a2e1a", bg2: "#3a160c", board: "#ffb067" },
  marais: { water: "#4f8f6a", bank: "rgba(60,80,50,.85)", bg1: "#141c34", bg2: "#0a0e1c", board: "#d8ff6a" },
  automne: { water: "#5fa890", bank: "rgba(200,140,60,.8)", bg1: "#4a2a12", bg2: "#2a170a", board: "#ffb04a" },
  sakura: { water: "#6fd0c0", bank: "rgba(255,190,214,.8)", bg1: "#4a2a3e", bg2: "#2a1424", board: "#ffb7d0" },
};
export function thumb(canvas, def, opt = {}) {
  const C = def.n ? def : buildCourse(def); def = C.def;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 300, H = canvas.clientHeight || 150;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const b2 = BIOME_2D[def.biome] || BIOME_2D.foret;
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, b2.bg1); g.addColorStop(1, b2.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = .08; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1;
  for (let i = 0; i < W; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.stroke(); }
  for (let i = 0; i < H; i += 16) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const T = fitTransform(C, W, H, opt.pad ?? 12);
  const bc = BIOME_2D[C.def.biome] || BIOME_2D.foret;
  drawCourse2D(ctx, C, T, { bank: bc.bank, water: bc.water, ...opt });
  return C;
}
// la même rivière vue dans un miroir (niveau Miroir des championnats)
export function mirrorDef(d) { return { ...d, pts: d.pts.map(([x, y]) => [1000 - x, y]), name: d.name + " · Miroir", mirror: 1 }; }

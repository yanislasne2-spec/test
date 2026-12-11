// Skins : motifs peints sur la coque (texture générée) et catalogue de looks complets.
// La texture couvre une moitié de coque, reflétée sur l'autre flanc :
//   x : poupe (0) → proue (W) · y : axe du pont (0) → bordé (128) → quille (256).
// Chaque skin reste modifiable : on garde le motif et on change chaque couleur à l'atelier.

const W = 512, H = 256;
// bandes de la coque, en y (calquées sur hullGeometry : angle autour de la coque / π × H)
const Y = { stripeC: 13, deck2: 109, stripeG: 114.4, trim: 128, hull: 133 };

export const DEFAULT_ACCENTS = { accent: "#FFC83D", accent2: "#1E2428" };
export const colorsOf = c => ({ ...DEFAULT_ACCENTS, accent: c.stripe || DEFAULT_ACCENTS.accent, ...c });

// petit générateur pseudo-aléatoire : un motif est toujours dessiné pareil
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const star = (g, x, y, r, n = 5) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
const blob = (g, x, y, rx, ry, r, k = 9) => { g.beginPath(); for (let i = 0; i <= k; i++) { const a = i / k * Math.PI * 2, f = .7 + r() * .5; g.lineTo(x + Math.cos(a) * rx * f, y + Math.sin(a) * ry * f); } g.closePath(); g.fill(); };

// motifs : y0/h = zone peinte (coque seule, ou pont + coque si deck)
export const PATTERNS = {
  uni: { name: "Uni", draw() { } },
  bicolore: { name: "Bicolore", draw(g, z, C) { g.fillStyle = C.accent; g.beginPath(); g.moveTo(W * .47, z.y0); g.lineTo(W, z.y0); g.lineTo(W, H); g.lineTo(W * .6, H); g.closePath(); g.fill(); } },
  degrade: { name: "Dégradé", draw(g, z, C) { const gr = g.createLinearGradient(W * .1, 0, W * .95, 0); gr.addColorStop(0, C.hull); gr.addColorStop(.5, C.accent); gr.addColorStop(1, C.accent2); g.fillStyle = gr; g.fillRect(0, z.y0, W, H); } },
  course: { name: "Course", draw(g, z, C) { g.fillStyle = C.accent; g.fillRect(0, z.y0 + 10, W, 9); g.fillStyle = C.accent2; g.fillRect(0, z.y0 + 23, W, 5); g.fillRect(0, z.y0 + 3, W, 3); } },
  flammes: { name: "Flammes", draw(g, z, C, r) {
    const tongue = (col, sc) => { g.fillStyle = col; for (let i = 0; i < 9; i++) { const yy = z.y0 + 4 + i * 9 * sc + r() * 4, L = W * (.3 + r() * .32) * sc, th = 9 * sc + r() * 6;
      g.beginPath(); g.moveTo(W, yy - th); g.bezierCurveTo(W - L * .4, yy - th * 1.4, W - L * .7, yy + th * .2, W - L, yy - th * .6); g.bezierCurveTo(W - L * .75, yy + th * .9, W - L * .4, yy + th * 1.2, W, yy + th); g.closePath(); g.fill(); } };
    tongue(C.accent, 1); tongue(C.accent2, .62); } },
  eclair: { name: "Éclair", draw(g, z, C) { const band = (col, w, dy) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = "miter"; g.beginPath(); for (let x = 0, k = 0; x <= W; x += 42, k++) g.lineTo(x, z.y0 + 22 + dy + (k % 2 ? 16 : -6)); g.stroke(); }; band(C.accent2, 15, 0); band(C.accent, 8, 0); } },
  damier: { name: "Damier", draw(g, z, C) { const s = 16; g.fillStyle = C.accent; for (let y = z.y0, j = 0; y < H; y += s, j++) for (let x = 0, i = 0; x < W; x += s, i++) if ((i + j) % 2) g.fillRect(x, y, s, s); } },
  camo: { name: "Camouflage", deck: true, draw(g, z, C, r) { for (const col of [C.accent, C.accent2, C.deck]) { g.fillStyle = col; for (let i = 0; i < 34; i++) blob(g, r() * W, z.y0 + r() * (H - z.y0), 14 + r() * 22, 8 + r() * 12, r); } } },
  tigre: { name: "Tigre", draw(g, z, C, r) { g.fillStyle = C.accent2; for (let x = 6; x < W; x += 15 + r() * 12) { const w = 4 + r() * 6, L = 30 + r() * 50, s = (r() - .5) * 14;
    g.beginPath(); g.moveTo(x - w, z.y0); g.quadraticCurveTo(x + s, z.y0 + L * .5, x + s * .5, z.y0 + L); g.quadraticCurveTo(x + w * .3 + s, z.y0 + L * .5, x + w, z.y0); g.closePath(); g.fill();
    if (r() < .5) { g.beginPath(); g.moveTo(x - w * .6, H); g.quadraticCurveTo(x - s, H - L * .4, x, H - L * .7); g.quadraticCurveTo(x + w * .2, H - L * .3, x + w * .6, H); g.fill(); } } } },
  zebre: { name: "Zèbre", draw(g, z, C, r) { g.fillStyle = C.accent; for (let x = 0; x < W + 20; x += 17) { const w = 5 + r() * 4, b = (r() - .5) * 24;
    g.beginPath(); g.moveTo(x, z.y0); g.bezierCurveTo(x + b, z.y0 + 40, x - b, z.y0 + 80, x + b * .5, H); g.lineTo(x + b * .5 + w, H); g.bezierCurveTo(x - b + w, z.y0 + 80, x + b + w, z.y0 + 40, x + w * 1.4, z.y0); g.closePath(); g.fill(); } } },
  pois: { name: "Pois", draw(g, z, C) { g.fillStyle = C.accent; for (let y = z.y0 + 9, j = 0; y < H; y += 18, j++) for (let x = (j % 2) * 14 + 7; x < W; x += 28) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } } },
  vagues: { name: "Vagues", draw(g, z, C) { const wave = (col, yy, amp, len) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, yy + Math.sin(x / len * Math.PI * 2) * amp); g.lineTo(W, H); g.closePath(); g.fill(); };
    wave(C.accent, z.y0 + 22, 7, 64); wave(C.accent2, z.y0 + 44, 6, 48); } },
  chevrons: { name: "Chevrons", draw(g, z, C) { g.strokeStyle = C.accent; g.lineWidth = 9; for (let x = 40; x < W; x += 46) { g.beginPath(); g.moveTo(x - 24, z.y0); g.lineTo(x, z.y0 + 34); g.lineTo(x - 24, z.y0 + 68); g.stroke(); } } },
  etoiles: { name: "Étoiles", draw(g, z, C, r) { for (let i = 0; i < 46; i++) { g.fillStyle = i % 3 ? C.accent : C.accent2; star(g, r() * W, z.y0 + 4 + r() * 80, 4 + r() * 6); } } },
  ecailles: { name: "Écailles", deck: true, draw(g, z, C) { const s = 18; g.lineWidth = 2.5;
    for (let y = z.y0, j = 0; y < H + s; y += s * .55, j++) for (let x = (j % 2) * s * .5 - s; x < W + s; x += s) { g.fillStyle = (j + Math.round(x / s)) % 4 ? C.hull : C.accent; g.strokeStyle = C.accent2; g.beginPath(); g.arc(x, y, s * .58, 0, Math.PI); g.fill(); g.stroke(); } } },
  carbone: { name: "Carbone", deck: true, draw(g, z, C) { g.fillStyle = C.accent2; g.fillRect(0, z.y0, W, H); const s = 6;
    for (let y = z.y0, j = 0; y < H; y += s, j++) for (let x = 0, i = 0; x < W; x += s, i++) { g.fillStyle = (i + j) % 2 ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.25)"; g.fillRect(x, y, s, s * .5); g.fillRect(x + s * .5, y + s * .5, s * .5, s * .5); }
    g.fillStyle = C.accent; g.fillRect(0, Y.hull + 6, W, 4); } },
  galaxie: { name: "Galaxie", deck: true, draw(g, z, C, r) { g.fillStyle = C.hull; g.fillRect(0, z.y0, W, H);
    for (let i = 0; i < 10; i++) { const x = r() * W, y = z.y0 + r() * (H - z.y0), rr = 40 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, rr), c = i % 2 ? C.accent : C.accent2;
      gr.addColorStop(0, c + "cc"); gr.addColorStop(1, c + "00"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    g.fillStyle = "#fff"; for (let i = 0; i < 160; i++) { const s = r() < .1 ? 2 : 1; g.fillRect(r() * W, z.y0 + r() * (H - z.y0), s, s); } } },
  tiedye: { name: "Tie-dye", deck: true, draw(g, z, C) { const cols = [C.hull, C.accent, C.accent2, C.deck], cx = W * .55, cy = Y.trim;
    for (let rr = 360; rr > 0; rr -= 14) { g.fillStyle = cols[(rr / 14) % cols.length | 0]; g.beginPath(); for (let a = 0; a <= 6.3; a += .12) { const k = rr + Math.sin(a * 6 + rr * .05) * 10; g.lineTo(cx + Math.cos(a) * k * 1.6, cy + Math.sin(a) * k * .7); } g.fill(); } } },
  pixels: { name: "Pixels", draw(g, z, C, r) { const s = 12, cols = [C.accent, C.accent2, C.hull]; for (let y = z.y0; y < H; y += s) for (let x = 0; x < W; x += s) { const p = r(); if (p < .45 + (x / W) * .4) { g.fillStyle = cols[(p * 7 | 0) % 3]; g.fillRect(x, y, s, s); } } } },
  leopard: { name: "Léopard", deck: true, draw(g, z, C, r) { for (let i = 0; i < 110; i++) { const x = r() * W, y = z.y0 + r() * (H - z.y0), s = 5 + r() * 6;
    g.fillStyle = C.accent; blob(g, x, y, s, s * .8, r, 7); g.fillStyle = C.accent2; for (let k = 0; k < 4; k++) { const a = k * 1.6 + r(); g.beginPath(); g.arc(x + Math.cos(a) * s * 1.05, y + Math.sin(a) * s * .9, s * .32, 0, 7); g.fill(); } } } },
  bonbon: { name: "Sucre d'orge", draw(g, z, C) { g.fillStyle = C.accent; for (let x = -H; x < W; x += 30) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + 14, H); g.lineTo(x + 14 + (H - z.y0), z.y0); g.lineTo(x + (H - z.y0), z.y0); g.closePath(); g.fill(); } } },
  requin: { name: "Requin", draw(g, z, C) {
    if (z.y0 === 0) { // pont : yeux près de la proue et ouïes
      for (const [x, y] of [[W * .9, 100]]) { g.fillStyle = "#111"; g.beginPath(); g.ellipse(x, y, 12, 8, 0, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x + 4, y - 2.5, 3, 0, 7); g.fill(); }
      g.strokeStyle = C.accent; g.lineWidth = 4; g.lineCap = "round"; for (let i = 0; i < 4; i++) { const x = W * .66 - i * 12; g.beginPath(); g.moveTo(x, 70); g.quadraticCurveTo(x - 7, 92, x, 116); g.stroke(); }
      return;
    }
    g.fillStyle = C.accent2; g.fillRect(0, z.y0 + 44, W, H); // ventre clair
    const my = z.y0 + 22; g.fillStyle = "#6a0d1c"; g.beginPath(); g.moveTo(W, my - 16); g.quadraticCurveTo(W * .8, my + 4, W, my + 26); g.closePath(); g.fill();
    g.fillStyle = "#fff"; for (let i = 0; i < 9; i++) { const x = W - 6 - i * 10, k = 1 - i / 11; g.beginPath(); g.moveTo(x - 5, my - 12 * k); g.lineTo(x, my - 2); g.lineTo(x + 4, my - 12 * k); g.fill(); g.beginPath(); g.moveTo(x - 5, my + 22 * k); g.lineTo(x, my + 9); g.lineTo(x + 4, my + 22 * k); g.fill(); }
  } },
  circuit: { name: "Circuit", draw(g, z, C, r) { g.strokeStyle = C.accent; g.fillStyle = C.accent; g.lineWidth = 2.5;
    for (let i = 0; i < 26; i++) { let x = r() * W, y = z.y0 + 6 + r() * 70; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (k % 2) y += (r() - .5) * 40; else x += 20 + r() * 60; g.lineTo(x, Math.max(z.y0 + 3, y)); } g.stroke(); g.beginPath(); g.arc(x, Math.max(z.y0 + 3, y), 4, 0, 7); g.fill(); } } },
  coeurs: { name: "Cœurs", draw(g, z, C, r) { for (let i = 0; i < 40; i++) { const x = r() * W, y = z.y0 + 8 + r() * 70, s = 5 + r() * 5; g.fillStyle = i % 2 ? C.accent : C.accent2;
    g.beginPath(); g.moveTo(x, y + s); g.bezierCurveTo(x - s * 2, y - s * .2, x - s * .7, y - s * 1.6, x, y - s * .4); g.bezierCurveTo(x + s * .7, y - s * 1.6, x + s * 2, y - s * .2, x, y + s); g.fill(); } } },
  nuages: { name: "Nuages", draw(g, z, C, r) { g.fillStyle = C.accent; for (let i = 0; i < 16; i++) { const x = r() * W, y = z.y0 + 14 + r() * 50; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + k * 9 - 18, y - (k % 2) * 6, 9 + r() * 5, 0, 7); g.fill(); } } } },
  bandes: { name: "Rallye", deck: true, draw(g, z, C) { g.fillStyle = C.accent; g.fillRect(0, 0, W, 12); g.fillRect(0, 17, W, 9); g.fillStyle = C.accent2; g.fillRect(0, 12, W, 5); g.fillStyle = C.accent; g.fillRect(W * .58, Y.hull, 22, H); g.fillRect(W * .58 + 30, Y.hull, 10, H); } },
};
export const PATTERN_ORDER = Object.keys(PATTERNS);

// ---------- texture de coque ----------
const cache = new Map();
export function hullCanvas(cfg) {
  const C = colorsOf(cfg.colors || {}), pat = PATTERNS[cfg.pattern] ? cfg.pattern : "uni";
  const key = [pat, cfg.stripe ? 1 : 0, C.hull, C.deck, C.stripe, C.accent, C.accent2].join("|");
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  // zones de base : pont, bandes, liseré, coque
  g.fillStyle = C.deck; g.fillRect(0, 0, W, Y.trim);
  g.fillStyle = C.hull; g.fillRect(0, Y.hull, W, H);
  const P = PATTERNS[pat];
  // motif « plein » : tout le bateau d'un seul tenant ; sinon il est peint sur le pont ET sur les flancs
  const zones = P.deck ? [[0, H]] : P.hullOnly ? [[Y.hull, H]] : [[0, Y.trim], [Y.hull, H]];
  for (const [a, b] of zones) { g.save(); g.beginPath(); g.rect(0, a, W, b - a); g.clip(); P.draw(g, { y0: a }, C, rng(7 + pat.length * 131)); g.restore(); }
  if (cfg.stripe) { g.fillStyle = C.stripe; g.fillRect(0, 0, W, Y.stripeC); g.fillRect(0, Y.deck2, W, Y.stripeG - Y.deck2); }
  g.fillStyle = "#15191c"; g.fillRect(0, Y.trim, W, Y.hull - Y.trim);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

// vignette de profil (cartes de skins) : silhouette de kayak peinte avec la texture
export function skinThumb(cfg, w = 168, h = 52) {
  const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2; const g = c.getContext("2d"); g.scale(2, 2);
  const src = hullCanvas(cfg), mid = h * .44;
  const shape = () => { g.beginPath(); g.moveTo(4, mid); g.bezierCurveTo(w * .25, mid - h * .32, w * .75, mid - h * .32, w - 3, mid - 2); g.bezierCurveTo(w * .75, mid + h * .52, w * .25, mid + h * .52, 4, mid); g.closePath(); };
  g.save(); shape(); g.clip();
  g.drawImage(src, 0, 0, W, Y.trim, 0, mid - h * .3, w, h * .3); // pont
  g.drawImage(src, 0, Y.trim, W, H - Y.trim, 0, mid, w, h * .46); // flanc
  const gr = g.createLinearGradient(0, mid - h * .3, 0, mid + h * .45); gr.addColorStop(0, "rgba(255,255,255,.28)"); gr.addColorStop(.45, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,.3)");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.restore();
  // pagayeur stylisé
  const C = colorsOf(cfg.colors || {});
  g.fillStyle = C.vest; g.beginPath(); g.ellipse(w * .5, mid - h * .2, w * .045, h * .17, 0, 0, 7); g.fill();
  g.fillStyle = C.helmet; g.beginPath(); g.arc(w * .5, mid - h * .44, h * .1, 0, 7); g.fill();
  g.strokeStyle = C.paddle; g.lineWidth = 2.2; g.beginPath(); g.moveTo(w * .33, mid - h * .5); g.lineTo(w * .67, mid - h * .02); g.stroke();
  return c;
}

// ---------- catalogue ----------
// [id, nom, motif, coque, pont, bande, motif 1, motif 2, gilet, casque, pagaie, bande ?, rareté]
const RAW = [
  ["classique", "Classique", "uni", "#FF7A1A", "#F4F1EA", "#1E2428", "#FFC83D", "#1E2428", "#FFC83D", "#F0553A", "#1E2428", 1, "c"],
  ["requin", "Grand blanc", "requin", "#6f8796", "#8fa6b3", "#1E2428", "#4a5f6b", "#eef3f4", "#2F7CF6", "#F4F1EA", "#1E2428", 0, "e"],
  ["flammes", "Feu follet", "flammes", "#1E2428", "#1E2428", "#FF7A1A", "#FF5A1A", "#FFC83D", "#FF7A1A", "#1E2428", "#FF7A1A", 1, "e"],
  ["flammesbleues", "Flamme bleue", "flammes", "#0d1838", "#F4F1EA", "#2BD4C4", "#2F7CF6", "#9be8ff", "#2BD4C4", "#0d1838", "#2F7CF6", 1, "l"],
  ["tigre", "Tigre du Bengale", "tigre", "#ff8a1a", "#F4F1EA", "#1E2428", "#FFC83D", "#151515", "#1E2428", "#ff8a1a", "#151515", 0, "r"],
  ["tigreblanc", "Tigre blanc", "tigre", "#f4f1ea", "#dfe4e6", "#1E2428", "#9AA5A8", "#151515", "#1E2428", "#F4F1EA", "#151515", 0, "e"],
  ["zebre", "Zèbre", "zebre", "#F4F1EA", "#1E2428", "#F4F1EA", "#151515", "#F4F1EA", "#F4F1EA", "#151515", "#151515", 0, "r"],
  ["damier", "Drapeau à damier", "damier", "#F4F1EA", "#1E2428", "#F0553A", "#151515", "#F0553A", "#F0553A", "#F4F1EA", "#1E2428", 1, "r"],
  ["camo", "Commando", "camo", "#4b5a33", "#6b7448", "#2a2f22", "#2e3a22", "#8a7a52", "#4b5a33", "#2e3a22", "#2a2f22", 0, "r"],
  ["camoneige", "Blizzard", "camo", "#e9eef0", "#cfd8dc", "#9AA5A8", "#9AA5A8", "#5d6a70", "#F4F1EA", "#9AA5A8", "#5d6a70", 0, "r"],
  ["camourbain", "Camo urbain", "camo", "#5d6a70", "#2b3236", "#FF5C9A", "#1E2428", "#9AA5A8", "#FF5C9A", "#1E2428", "#1E2428", 0, "e"],
  ["galaxie", "Galaxie", "galaxie", "#0b0a26", "#0b0a26", "#8A5CF6", "#8A5CF6", "#FF5C9A", "#8A5CF6", "#0b0a26", "#FF5C9A", 0, "l"],
  ["nebuleuse", "Nébuleuse", "galaxie", "#071a2a", "#071a2a", "#2BD4C4", "#2BD4C4", "#3BD67F", "#2BD4C4", "#071a2a", "#2BD4C4", 0, "l"],
  ["carbone", "Carbone", "carbone", "#1E2428", "#1E2428", "#FF7A1A", "#FF7A1A", "#141719", "#1E2428", "#FF7A1A", "#141719", 0, "e"],
  ["carbonerouge", "Carbone rouge", "carbone", "#1E2428", "#1E2428", "#F0553A", "#F0553A", "#141719", "#F0553A", "#1E2428", "#141719", 0, "e"],
  ["eclair", "Éclair", "eclair", "#2F7CF6", "#F4F1EA", "#FFC83D", "#FFE14a", "#1E2428", "#FFC83D", "#2F7CF6", "#1E2428", 1, "r"],
  ["orage", "Orage", "eclair", "#24283a", "#3a3f55", "#c9d6ff", "#d6e4ff", "#8A5CF6", "#8A5CF6", "#24283a", "#d6e4ff", 1, "e"],
  ["vagues", "Grande vague", "vagues", "#0f4f8a", "#F4F1EA", "#2BD4C4", "#2BD4C4", "#F4F1EA", "#2BD4C4", "#F4F1EA", "#0f4f8a", 1, "c"],
  ["couchant", "Coucher de soleil", "degrade", "#8A5CF6", "#FFE9C8", "#FF5C9A", "#FF5C9A", "#FFC83D", "#FF5C9A", "#FFC83D", "#8A5CF6", 1, "r"],
  ["lagon", "Lagon", "degrade", "#2F7CF6", "#F4F1EA", "#2BD4C4", "#2BD4C4", "#bff7e8", "#2BD4C4", "#F4F1EA", "#2F7CF6", 0, "c"],
  ["braise", "Braise", "degrade", "#1E2428", "#1E2428", "#FF7A1A", "#F0553A", "#FFC83D", "#F0553A", "#1E2428", "#FF7A1A", 0, "r"],
  ["course", "Pilote", "course", "#F0553A", "#F4F1EA", "#1E2428", "#F4F1EA", "#1E2428", "#F4F1EA", "#F0553A", "#1E2428", 1, "c"],
  ["gulf", "Endurance", "course", "#8ec9e8", "#8ec9e8", "#FF7A1A", "#FF7A1A", "#1E2428", "#FF7A1A", "#8ec9e8", "#1E2428", 1, "e"],
  ["rallye", "Rallye", "bandes", "#2F7CF6", "#2F7CF6", "#F4F1EA", "#F4F1EA", "#F0553A", "#F4F1EA", "#2F7CF6", "#1E2428", 0, "r"],
  ["rallyenoir", "Bandes noires", "bandes", "#FFC83D", "#FFC83D", "#1E2428", "#1E2428", "#F4F1EA", "#1E2428", "#FFC83D", "#1E2428", 0, "r"],
  ["bicolore", "Moitié-moitié", "bicolore", "#3BD67F", "#F4F1EA", "#1E2428", "#2F7CF6", "#1E2428", "#3BD67F", "#2F7CF6", "#1E2428", 1, "c"],
  ["pois", "Coccinelle", "pois", "#F0553A", "#1E2428", "#1E2428", "#141414", "#F4F1EA", "#F0553A", "#141414", "#141414", 0, "r"],
  ["poisblancs", "Vichy marin", "pois", "#2F7CF6", "#F4F1EA", "#F0553A", "#F4F1EA", "#F0553A", "#F0553A", "#F4F1EA", "#2F7CF6", 1, "c"],
  ["chevrons", "Chevrons", "chevrons", "#1E2428", "#F4F1EA", "#3BD67F", "#3BD67F", "#F4F1EA", "#3BD67F", "#1E2428", "#3BD67F", 1, "r"],
  ["chevronsor", "Galons d'or", "chevrons", "#0d1838", "#0d1838", "#E8B32A", "#E8B32A", "#F4F1EA", "#E8B32A", "#0d1838", "#E8B32A", 1, "l"],
  ["etoiles", "Nuit étoilée", "etoiles", "#141c44", "#141c44", "#FFC83D", "#FFE14a", "#F4F1EA", "#FFC83D", "#141c44", "#FFC83D", 0, "e"],
  ["usa", "Bannière", "etoiles", "#2F7CF6", "#F4F1EA", "#F0553A", "#F4F1EA", "#F0553A", "#F0553A", "#F4F1EA", "#2F7CF6", 1, "r"],
  ["dragon", "Dragon", "ecailles", "#1c6b3a", "#1c6b3a", "#FFC83D", "#3BD67F", "#0b2e18", "#3BD67F", "#1c6b3a", "#0b2e18", 0, "l"],
  ["sirene", "Sirène", "ecailles", "#2BD4C4", "#2BD4C4", "#8A5CF6", "#8A5CF6", "#0f4f5a", "#8A5CF6", "#2BD4C4", "#0f4f5a", 0, "l"],
  ["poisson", "Carpe koï", "ecailles", "#F4F1EA", "#F4F1EA", "#FF7A1A", "#FF7A1A", "#d97a2a", "#FF7A1A", "#F4F1EA", "#1E2428", 0, "e"],
  ["tiedye", "Tie-dye", "tiedye", "#FF5C9A", "#FFC83D", "#2BD4C4", "#2BD4C4", "#8A5CF6", "#FFC83D", "#FF5C9A", "#8A5CF6", 0, "e"],
  ["peace", "Woodstock", "tiedye", "#3BD67F", "#FFC83D", "#FF7A1A", "#FF7A1A", "#F0553A", "#3BD67F", "#FFC83D", "#6B4A2E", 0, "e"],
  ["pixels", "Rétro 8-bit", "pixels", "#1E2428", "#1E2428", "#3BD67F", "#3BD67F", "#2BD4C4", "#3BD67F", "#1E2428", "#3BD67F", 0, "r"],
  ["arcade", "Arcade", "pixels", "#8A5CF6", "#1E2428", "#FFC83D", "#FFC83D", "#FF5C9A", "#FF5C9A", "#FFC83D", "#1E2428", 0, "e"],
  ["leopard", "Léopard", "leopard", "#e8b25a", "#e8b25a", "#1E2428", "#a86a24", "#1a1410", "#1E2428", "#e8b25a", "#1a1410", 0, "e"],
  ["panthere", "Panthère rose", "leopard", "#FF5C9A", "#FF5C9A", "#1E2428", "#c23f7a", "#1E2428", "#1E2428", "#FF5C9A", "#1E2428", 0, "l"],
  ["bonbon", "Sucre d'orge", "bonbon", "#F4F1EA", "#F4F1EA", "#F0553A", "#F0553A", "#3BD67F", "#F0553A", "#F4F1EA", "#3BD67F", 1, "r"],
  ["abeille", "Abeille", "bonbon", "#FFC83D", "#1E2428", "#FFC83D", "#1E2428", "#F4F1EA", "#1E2428", "#FFC83D", "#1E2428", 1, "r"],
  ["circuit", "Néon", "circuit", "#101418", "#101418", "#2BD4C4", "#2BD4C4", "#FF5C9A", "#2BD4C4", "#101418", "#2BD4C4", 0, "l"],
  ["matrice", "Matrice", "circuit", "#08120c", "#08120c", "#3BD67F", "#3BD67F", "#08120c", "#3BD67F", "#08120c", "#3BD67F", 0, "e"],
  ["coeurs", "Coup de cœur", "coeurs", "#FFD1E3", "#F4F1EA", "#FF5C9A", "#FF5C9A", "#F0553A", "#FF5C9A", "#F4F1EA", "#FF5C9A", 1, "c"],
  ["nuages", "Ciel d'été", "nuages", "#5fb6f5", "#F4F1EA", "#2F7CF6", "#F4F1EA", "#F4F1EA", "#2F7CF6", "#F4F1EA", "#F4F1EA", 1, "c"],
  ["lave", "Coulée de lave", "flammes", "#2a1410", "#2a1410", "#FF5A1A", "#FF5A1A", "#FFE14a", "#FF5A1A", "#2a1410", "#FF5A1A", 0, "l"],
  ["orpur", "Or massif", "carbone", "#E8B32A", "#FFD966", "#8a6a10", "#FFD966", "#8a6a10", "#FFD966", "#E8B32A", "#8a6a10", 1, "m"],
];
export const RARITY = { c: ["uncommon", "Classique"], r: ["rare", "Rare"], e: ["epic", "Épique"], l: ["legend", "Légendaire"], m: ["mythic", "Mythique"] };
export const SKINS = RAW.map(([id, name, pattern, hull, deck, stripe, accent, accent2, vest, helmet, paddle, st, rar]) =>
  ({ id, name, pattern, stripe: !!st, rar, colors: { hull, deck, stripe, accent, accent2, vest, helmet, paddle } }));
export const skinById = id => SKINS.find(s => s.id === id);
// applique un skin à un bateau (coque, nom et numéro gardés)
export function applySkin(boat, skin) { boat.pattern = skin.pattern; boat.stripe = skin.stripe; boat.skin = skin.id; boat.colors = { ...skin.colors }; return boat; }

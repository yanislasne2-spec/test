// Moteur de course : physique du kayak, courant, rochers, portes, IA, fantôme, caméra, HUD, écran partagé.
import { THREE, buildWorld, makeBoat } from "./world.js?v=16";
import { setupRenderer, makeEnv } from "./gfx.js?v=16";
import { buildCourse, locate, pointAtS, idxAtS, fitTransform, drawCourse2D, rng } from "./course.js?v=16";
import { HULLS, RIVALS, fmt, diffById } from "./data.js?v=16";
import { Fauna } from "./life.js?v=16";
import { Powers, POWERS, SPEEDY } from "./powers.js?v=16";
import { PADS, PARTNER } from "./net.js?v=16";
import { Post } from "./post.js?v=16";
import { Wake } from "./wake.js?v=16";
import { SKINS } from "./skins.js?v=16";
import { music, themeFor, audioPrefs, saveAudio } from "./music.js?v=16";
import { gfx, preset, LEVELS, setAutoLevel } from "./quality.js?v=16";

const TAU = Math.PI * 2;
const CAM_NAMES = ["poursuite", "large", "ras de l'eau", "POV"];
const _eye = new THREE.Vector3();
// le HUD n'écrit dans la page que ce qui a changé (chaque écriture coûte une mise en page)
const setT = (el, t) => { if (el && el._t !== t) { el._t = t; el.textContent = t; } };
const setH = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
const setW = (el, w) => { if (el && el._w !== w) { el._w = w; el.style.width = w; } };
const wrapA = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const AI_THRUST = 2.4; // la poussée continue des rivaux : assez forte pour vaincre la traînée, comme les coups de pagaie du joueur
let CORNER_SIGN = -1; // côté intérieur du virage sur l'axe latéral u
export const _ai = { set sign(v) { CORNER_SIGN = v; } }; // réglage pour les tests
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ZERO = { sl: 0, sr: 0, fwd: 0, back: 0, sprint: 0, hit: 0, pow: 0, steer: 0 };
const newStroke = () => ({ side: 0, t: 1, dur: .44, last: 0, rhythm: 0, idle: 9, rev: false, sprint: false, held: 0, ev: 0, n: 0, sync: false });
const newPad = () => ({ pl: 0, pr: 0, q: 0, qT: 0 });

// ---------- entrées ----------
const keys = new Set();
const pressed = new Set(); // appuis vus depuis la dernière image : même un tap très bref compte
let keysBound = false;
function bindKeys() {
  if (keysBound) return; keysBound = true;
  // on retient le code physique ET la lettre : Q marche en AZERTY comme en QWERTY
  const typed = new Map();
  addEventListener("keydown", e => {
    keys.add(e.code); const k = "k:" + (e.key || "").toLowerCase(); keys.add(k); typed.set(e.code, k);
    if (!e.repeat) { pressed.add(e.code); pressed.add(k); }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) && document.body.classList.contains("racing")) e.preventDefault();
  });
  addEventListener("keyup", e => { keys.delete(e.code); keys.delete(typed.get(e.code)); keys.delete("k:" + (e.key || "").toLowerCase()); });
  addEventListener("blur", () => keys.clear());
}
// sl / sr = coup de pagaie à gauche / à droite ; fwd = pagaie automatique (alterne toute seule)
const mergeIn = (a, b) => { for (const k in b) a[k] = a[k] | b[k]; return a; };
const SCHEMES = {
  solo: { sl: ["KeyA", "k:q", "ArrowLeft"], sr: ["KeyD", "k:d", "ArrowRight"], fwd: ["KeyW", "k:z", "ArrowUp"], back: ["KeyS", "k:s", "ArrowDown"], sprint: ["ShiftLeft", "ShiftRight"], hit: ["Space"], pow: ["KeyE", "k:e"] },
  p1: { sl: ["KeyA", "k:q"], sr: ["KeyD", "k:d"], fwd: ["KeyW", "k:z"], back: ["KeyS", "k:s"], sprint: ["ShiftLeft"], hit: ["Space"], pow: ["KeyE", "k:e"] },
  p2: { sl: ["ArrowLeft"], sr: ["ArrowRight"], fwd: ["ArrowUp"], back: ["ArrowDown"], sprint: ["ShiftRight", "Numpad0"], hit: ["Enter", "NumpadEnter", "Numpad1"], pow: ["ControlRight", "Numpad2", "Slash"] },
};
const any = list => list.some(k => keys.has(k) || pressed.has(k));

// ---------- son ----------
class Sound {
  constructor() {
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; return; }
    const c = this.ctx, len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.2; }
    this.noise = buf;
    this.master = c.createGain(); this.master.gain.value = .6 * audioPrefs.sfx; this.master.connect(c.destination);
    this.onPrefs = () => { this.master.gain.value = audioPrefs.mute ? 0 : .6 * audioPrefs.sfx; }; this.onPrefs(); document.addEventListener("audioprefs", this.onPrefs);
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    this.riverF = c.createBiquadFilter(); this.riverF.type = "lowpass"; this.riverF.frequency.value = 700;
    this.riverG = c.createGain(); this.riverG.gain.value = .0;
    src.connect(this.riverF).connect(this.riverG).connect(this.master); src.start();
    const w = new Float32Array(c.sampleRate * .25); for (let i = 0; i < w.length; i++) w[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / w.length, 2);
    this.splashBuf = c.createBuffer(1, w.length, c.sampleRate); this.splashBuf.copyToChannel(w, 0);
  }
  river(level) { if (!this.ctx) return; this.riverG.gain.setTargetAtTime(.12 + level * .35, this.ctx.currentTime, .3); this.riverF.frequency.setTargetAtTime(500 + level * 1500, this.ctx.currentTime, .3); }
  splash(vol = .3, freq = 1800) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const s = this.ctx.createBufferSource(); s.buffer = this.splashBuf; s.playbackRate.value = .8 + Math.random() * .5;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = .7;
    const g = this.ctx.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(this.master); s.start();
  }
  beep(freq = 660, dur = .15, vol = .25) {
    if (!this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = "square"; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001, this.ctx.currentTime + dur); o.connect(g).connect(this.master); o.start(); o.stop(this.ctx.currentTime + dur);
  }
  thud() { this.splash(.5, 300); }
  resume() { this.ctx?.resume?.(); }
  stop() { document.removeEventListener("audioprefs", this.onPrefs); try { this.ctx?.close(); } catch { } }
}

// ---------- particules ----------
class Spray {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute("position", new THREE.BufferAttribute(this.p, 3));
    const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d");
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.5, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(this.geo, new THREE.PointsMaterial({ color: scene.userData.spray || 0xf3fbfb, size: .22, map: new THREE.CanvasTexture(c), transparent: true, opacity: .9, depthWrite: false }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 3; scene.add(this.pts);
    for (let k = 0; k < n; k++) this.p[k * 3 + 1] = -9999;
  }
  emit(x, y, z, vx, vy, vz, life = .7) {
    const k = this.i = (this.i + 1) % this.n;
    this.p[k * 3] = x; this.p[k * 3 + 1] = y; this.p[k * 3 + 2] = z; this.v[k * 3] = vx; this.v[k * 3 + 1] = vy; this.v[k * 3 + 2] = vz; this.life[k] = life;
  }
  update(dt) {
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt;
      if (this.life[k] <= 0) { this.p[k * 3 + 1] = -9999; continue; }
      this.v[k * 3 + 1] -= 9 * dt;
      this.p[k * 3] += this.v[k * 3] * dt; this.p[k * 3 + 1] += this.v[k * 3 + 1] * dt; this.p[k * 3 + 2] += this.v[k * 3 + 2] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

// ---------- course ----------
export class Race {
  constructor(root, hudRoot, opts) {
    this.root = root; this.hudRoot = hudRoot; this.o = opts;
    this.mode = opts.mode; // race | trial | slalom | daily | sprint | cross | duel | demo
    this.demo = this.mode === "demo";
    // Duo en ligne : l'hôte fait tourner la course, l'invité affiche ce que l'hôte lui envoie (« marionnette »)
    this.tandem = this.mode === "tandem"; this.role = opts.role || null; this.puppet = this.role === "guest"; this.net = opts.net || null;
    this.C = opts.course || buildCourse(opts.def);
    this.world = buildWorld(this.C, { level: this.demo ? "basse" : preset().level });
    this.scene = this.world.scene; this.scene.userData.spray = this.world.biome?.spray;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", stencil: false });
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.shadowMap.autoUpdate = false;
    setupRenderer(this.renderer, this.world.biome?.lava ? 1.0 : 1.08);
    try { this.scene.environment = makeEnv(this.renderer, this.world.biome); } catch (e) { console.warn(e); } // reflets sur coques et casques
    this.views0Far = 4000;
    root.innerHTML = ""; root.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener("webglcontextlost", e => { e.preventDefault(); if (!this.demo && !this.done && !this.dead) { this.dead = true; this.o.onError?.(new Error("contexte WebGL perdu (mémoire graphique saturée)")); } });
    this.spray = new Spray(this.scene);
    this.sound = this.demo ? null : new Sound();
    if (!this.demo) music.play(themeFor(this.C.def.biome), { intro: true, intensity: .2 }); // la musique de course démarre avec le compte à rebours
    bindKeys();
    this.rand = rng(opts.seed || 12345);
    this.setupBoats();
    this.players = this.boats.filter(b => b.player != null);
    try { this.fauna = new Fauna(this); } catch (e) { console.error(e); this.fauna = null; } // la faune ne doit jamais empêcher une course
    try { this.powers = new Powers(this); } catch (e) { console.error(e); this.powers = null; }
    this.views = (this.players.length ? this.players : [this.boats[0]]).map((b, k) => ({ boat: b, cam: new THREE.PerspectiveCamera(62, 1, .1, 6000), camMode: (opts.camMode || 0) % CAM_NAMES.length, k, camPos: null, seat: b.crew ? (opts.seat || 0) : 0 }));
    this.buildHud();
    this.applyQuality();
    this.t = 0; this.raceT = -3.2; this.state = this.tandem ? "waiting" : "countdown"; this.paused = false; this.lastCount = 4; this.started = this.demo; this.waitT = 0;
    this.endTimer = null; this.done = false;
    this.onResize = () => this.resize(); addEventListener("resize", this.onResize); this.resize();
    this.touch = [0, 1].map(() => ({ fwd: 0, back: 0, sl: 0, sr: 0, sprint: 0, hit: 0, pow: 0 }));
    this.sent = {}; this.netT = 0; this.snap = null;
    this.onKey = e => {
      if (this.demo || this.done) return;
      if (e.code === "Escape" || e.code === "KeyP") { this.paused ? this.o.onResume?.() : this.o.onPause?.(); }
      if (e.code === "KeyC") this.views.forEach(v => this.cycleCam(v));
      if (e.code === "KeyM") saveAudio({ mute: !audioPrefs.mute });
    };
    addEventListener("keydown", this.onKey);
    this.padPrev = {};
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    if (this.demo) { this.raceT = 0; this.state = "racing"; }
    if (!this.demo) this.addSpeedFx();
  }

  setupBoats() {
    const C = this.C, o = this.o, boats = [];
    const D = this.diff = typeof o.diff === "object" ? o.diff : diffById(o.diff); this.gs = this.demo ? 1 : D.speed; // niveau de difficulté
    const mk = (cfg, extra) => {
      const H = HULLS[cfg.hull] || HULLS.slalom;
      const b = Object.assign({ cfg, H, x: 0, z: 0, y: 0, a: 0, vx: 0, vz: 0, w: 0, stam: 1, phase: Math.random() * TAU, idx: -1, lap: 0, sPrev: 0, progress: 0,
        finished: false, time: null, pen: 0, gNext: 0, touched: new Set(), missed: 0, bump: 0, lapStart: 0, laps: [], skill: 1, lane: 0, laneT: 0, inp: { fwd: 0, back: 0, steer: 0, sprint: 0, sl: 0, sr: 0 }, uf: 0, meters: 0,
        pad: newPad(), st: newStroke(), spdF: 0 }, extra);
      b.mesh = makeBoat(cfg, { label: extra.label, labelColor: extra.labelColor, crew2: extra.crew2 });
      // tandem : deux sièges, chacun avec sa pagaie (0 = avant, 1 = arrière)
      if (H.tandem) b.crew = [{ st: b.st, pad: b.pad, inp: { ...ZERO } }, { st: newStroke(), pad: newPad(), inp: { ...ZERO } }];
      this.scene.add(b.mesh); boats.push(b); return b;
    };
    const ai = (n) => {
      const r0 = rng((C.def.seed || 1) * 13 + 7), names = (o.rivals || RIVALS).slice(); // championnat : toujours les mêmes rivaux
      const hulls = this.mode === "sprint" ? ["descente", "mer", "descente", "vaa"] : ["slalom", "descente", "canoe", "slalom", "descente", "canoe", "sitontop"];
      const out = [];
      for (let k = 0; k < n; k++) {
        const [name, col] = names.splice(o.rivals ? 0 : Math.floor(r0() * names.length), 1)[0];
        const r = o.rivals ? rng(name.charCodeAt(0) * 131 + name.length * 17 + 3) : r0; // en championnat, chaque rival garde son kayak d'une course à l'autre
        const cfg = { hull: hulls[k % hulls.length], name, num: String(10 + k), stripe: r() < .5,
          colors: { hull: col, deck: r() < .5 ? "#F4F1EA" : col, stripe: "#1E2428", vest: ["#FFC83D", "#F0553A", "#2BD4C4", "#F4F1EA"][k % 4], helmet: ["#F4F1EA", "#1E2428", "#FF7A1A"][k % 3], paddle: "#1E2428" } };
        // les rivaux portent souvent un skin du catalogue (même tirage chez tous les joueurs)
        if (r() < .65) { const sk = SKINS[1 + Math.floor(r() * (SKINS.length - 2))]; cfg.pattern = sk.pattern; cfg.stripe = sk.stripe; cfg.colors = { ...sk.colors }; }
        // allure : un rival pagaie en rythme comme un bon joueur (×1,2), modulée par le niveau ; chacun a son petit écart
        const pace = this.demo ? .8 : D.pace;
        out.push(mk(cfg, { ai: true, name, label: this.demo ? null : name, skill: (.96 + r() * .07) * pace * 1.2, lane: (r() * 2 - 1) * .4, color: col }));
      }
      return out;
    };
    const solo = ["trial", "slalom", "daily"].includes(this.mode);
    if (this.mode === "demo") ai(5);
    else if (this.mode === "tandem") {
      mk(o.boat, { player: 0, name: o.boat.name || "Tandem", color: "#FF7A1A", crew2: o.crew2 });
      ai(5);
    }
    else if (this.mode === "duel") {
      mk(o.boat, { player: 0, name: "Joueur 1", color: "#FF7A1A", label: "J1", labelColor: "#FF7A1A" });
      mk(o.boat2 || o.boat, { player: 1, name: "Joueur 2", color: "#2BD4C4", label: "J2", labelColor: "#2BD4C4" });
      if (o.withAI) ai(4);
    } else {
      mk(o.boat, { player: 0, name: o.boat.name || "Toi", color: "#FF7A1A" });
      if (!solo) ai(this.mode === "sprint" ? 4 : this.mode === "cross" ? 3 : 5);
    }
    // grille de départ
    const n = boats.length;
    const cols = this.mode === "sprint" ? 5 : Math.min(n, C.w[0] > 9 ? 3 : 2);
    boats.forEach((b, k) => {
      let row = Math.floor(k / cols), col = k % cols;
      if (this.mode === "sprint") { row = 0; col = k === 0 ? 2 : [0, 1, 3, 4][k - 1]; }
      const sv = C.sStart - 4 - row * 7.5;
      const sp = this.mode === "sprint" ? (2 * C.w[0]) / 5 : Math.min(3.4, (2 * C.w[0] - 2) / cols);
      const u = (col - (cols - 1) / 2) * sp;
      const p = pointAtS(C, sv, u);
      b.x = p.x; b.z = p.z; b.y = p.h; b.a = Math.atan2(p.tx, p.tz);
      const L = locate(C, b.x, b.z); b.idx = L.i; b.sPrev = L.s;
      b.lap = C.closed && L.s > C.L / 2 ? -1 : 0;
      b.lane = this.mode === "sprint" ? u / C.w[0] : b.lane;
      b.startU = u;
    });
    this.boats = boats;
    // fantôme
    this.ghost = null;
    if (o.ghost && o.ghost.f?.length && boats[0].player === 0 && ["trial", "slalom", "daily"].includes(this.mode)) {
      const gm = makeBoat(o.ghostBoat || o.boat, { ghost: true }); this.scene.add(gm);
      this.ghost = { data: o.ghost, mesh: gm };
    }
    this.rec = [];
  }

  // ---------- HUD ----------
  buildHud() {
    const h = this.hudRoot; h.innerHTML = ""; h.classList.toggle("duel", this.mode === "duel");
    if (this.demo) return;
    const solo = ["trial", "slalom", "daily"].includes(this.mode);
    const C = this.C, o2 = this.o;
    const touch = matchMedia("(pointer:coarse)").matches;
    const crewNames = this.o.crew || ["Avant", "Arrière"];
    this.views.forEach(v => {
      const p2 = this.mode === "duel" && v.boat.player === 1;
      const keyL = touch ? "G" : p2 ? "←" : "Q", keyR = touch ? "D" : p2 ? "→" : "D";
      v.powKey = touch ? "touche Super" : p2 ? "Ctrl droit" : "appuie sur E";
      const crew = v.boat.crew;
      const hint = crew
        ? `Tu pagaies à <b>${v.seat ? "l'arrière" : "l'avant"}</b> du tandem · <b>${keyL}</b> / <b>${keyR}</b> en alternance<br>plantez la pale <b>du même côté au même moment</b> que ton coéquipier : bonus <b>Synchro</b><br>${v.seat ? "à l'arrière, tes coups tournent un peu plus le bateau" : "à l'avant, donne le rythme"} · <b>${touch ? "Pied" : "Espace"}</b> coup de pied · <b>${touch ? "Super" : "E"}</b> super-pouvoir`
        : touch
        ? `Tape <b>Gauche</b> / <b>Droite</b> en alternance pour avancer · garde un côté appuyé pour virer`
        : `<b>${keyL}</b> pagaie à gauche · <b>${keyR}</b> pagaie à droite · alterne en rythme pour filer tout droit<br>maintiens un côté pour virer (${keyL} → vire à droite) · <b>${p2 ? "↑" : "Z"}</b> auto · <b>${p2 ? "↓" : "S"}</b> rétro<br><b>${p2 ? "Entrée" : "Espace"}</b> coup de pied à un rival proche · <b>${p2 ? "Ctrl" : "E"}</b> super-pouvoir quand la jauge est pleine`;
      const el = document.createElement("div"); el.className = "hud-view"; h.appendChild(el);
      el.innerHTML = `
        <canvas class="hud-speed"></canvas>
        <div class="hud-tl">
          ${solo ? "" : `<div class="hud-box"><span>Place</span><b class="h-pos">1<small>/${this.boats.length}</small></b></div>`}
          ${C.closed && C.laps > 1 ? `<div class="hud-box"><span>Tour</span><b class="h-lap">1<small>/${C.laps}</small></b></div>` : `<div class="hud-box"><span>Restant</span><b class="h-left">—</b></div>`}
          ${C.gates.length ? `<div class="hud-box"><span>Portes</span><b class="h-gates">0<small>/${C.gates.length * C.laps}</small></b></div><div class="hud-box"><span>Pénalités</span><b class="h-pen">0 s</b></div>` : ""}
        </div>
        <div class="hud-tc"><div class="hud-time">0.00</div><div class="hud-sub"></div></div>
        <canvas class="hud-map"></canvas>
        ${solo || (this.mode === "duel" && !o2.withAI) ? "" : `<div class="hud-board"></div>`}
        <div class="hud-bl"><div class="hud-box speed"><span>km/h</span><b class="h-spd">0</b><div class="stam"><i></i></div></div></div>
        <div class="hud-msg"></div>
        <div class="hud-power"><div class="pw-gauge"><i></i></div><div class="pw-label">Super : pagaie en rythme</div></div>
        <div class="hud-paddle"><b class="pk pk-l">${keyL}</b><div class="rhythm"><i></i><span>Rythme</span></div><b class="pk pk-r">${keyR}</b></div>
        <div class="hud-hint">${hint}</div>
        ${crew ? `<div class="hud-crew"><div class="cw cw-0 ${v.seat === 0 ? "me" : ""}"><span>Avant${v.seat === 0 ? " · toi" : ""}</span><b>${esc(crewNames[0])}</b></div><div class="sync"><i></i><span>Synchro</span></div><div class="cw cw-1 ${v.seat === 1 ? "me" : ""}"><span>Arrière${v.seat === 1 ? " · toi" : ""}</span><b>${esc(crewNames[1])}</b></div></div>` : ""}
        ${this.mode === "duel" ? `<div class="hud-tag" style="color:${v.boat.color}">${v.boat.name}</div>` : ""}`;
      v.el = el;
      v.q = s => el.querySelector(s);
      v.map = el.querySelector(".hud-map");
      v.speedCv = el.querySelector(".hud-speed");
    });
    // carte : tracé pré-dessiné
    this.mapImg = document.createElement("canvas");
  }
  drawMapBase(v) {
    const cv = v.map, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const base = document.createElement("canvas"); base.width = cv.width; base.height = cv.height;
    const ctx = base.getContext("2d"); ctx.scale(dpr, dpr);
    v.T = fitTransform(this.C, W, H, 8);
    drawCourse2D(ctx, this.C, v.T, { noBanks: true, water: "rgba(54,198,208,.85)", simple: false });
    v.mapBase = base; v.dpr = dpr;
  }
  msg(v, text, cls = "", dur = 1.2, local = false) {
    if (!local && this.role === "host" && v.boat.crew) this.net?.send({ t: "say", m: 1, text, cls, dur });
    const m = v.q?.(".hud-msg"); if (!m) return;
    m.textContent = text; m.className = "hud-msg " + cls; void m.offsetWidth; m.classList.add("pop"); m.style.opacity = 1;
    clearTimeout(v.msgT); if (dur) v.msgT = setTimeout(() => m.style.opacity = 0, dur * 1000);
  }
  sub(v, text, cls = "", dur = 1.6, local = false) {
    if (!local && this.role === "host" && v.boat.crew) this.net?.send({ t: "say", m: 0, text, cls, dur });
    const m = v.q?.(".hud-sub"); if (!m) return; m.textContent = text; m.className = "hud-sub " + cls;
    clearTimeout(v.subT); if (dur) v.subT = setTimeout(() => { m.textContent = ""; }, dur * 1000);
  }
  allMsg(t, cls, dur, local) { this.views.forEach(v => this.msg(v, t, cls, dur, local)); }

  // qualité graphique : préréglage choisi (ou Auto), définition, halo, ombres, distances d'affichage
  applyQuality() {
    const r = this.renderer;
    let P = preset();
    if (this.demo) P = preset(P.level === "basse" ? "basse" : "moyenne"); // la course de fond de l'accueil reste légère
    this.Q = P;
    const post = P.post && Post.ok(r);
    if (post && !this.post) this.post = new Post(r);
    if (!post && this.post) { this.post.dispose(); this.post = null; }
    if (this.post) this.post.bloom = P.bloom;
    this.prMax = P.prMax; this.prMin = P.prMin; this.pr = P.prMax;
    // avec la passe finale, la toile reste à la définition de l'écran : seule la scène est adaptée
    r.setPixelRatio(this.post ? Math.min(devicePixelRatio || 1, 2) : this.pr);
    const sh = P.shadow > 0;
    if (r.shadowMap.enabled !== sh) { r.shadowMap.enabled = sh; this.scene.traverse(o => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(mm => mm.needsUpdate = true); }); }
    this.world.shadows(sh ? P.shadow : 0, P.shadowR);
    const an = Math.min(P.aniso, r.capabilities.getMaxAnisotropy());
    this.scene.traverse(o => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(mm => { if (mm.map && mm.map.anisotropy !== an) { mm.map.anisotropy = an; mm.map.needsUpdate = true; } }); });
    this.fpsN = this.fpsT = 0; this.good = 0; this.slow = 0;
    this.showFps(gfx.fps);
    this.setupWakes(P);
    if (this.views) { this.world.lod(this.views.map(v => v.cam), P, true); this.resize(); }
  }
  // sillages simulés : une grille par écran (elle suit la caméra de chaque joueur)
  setupWakes(P) {
    const [n, S] = P.wake || [256, 96], key = n + "/" + S;
    if (this.wakeKey === key) return;
    this.views?.forEach(v => { v.wake?.dispose(); v.wake = null; });
    this.wakeKey = key; this.wakes = false;
    if (!this.views || !Wake.ok(this.renderer)) return;
    try { this.views.forEach(v => v.wake = new Wake(this.renderer, this.world.water.geometry, n, S, this.world.biome?.lava ? 1 : 0)); this.wakes = true; }
    catch (e) { console.warn(e); this.views.forEach(v => { v.wake?.dispose(); v.wake = null; }); }
  }
  wakeDrop(x, z, r, s) { if (this.wakes) for (const v of this.views) v.wake?.drop(x, z, r, s); }
  stepWakes(dt) {
    if (!this.wakes) return;
    const bodies = this.wakeBodies || (this.wakeBodies = []); bodies.length = 0;
    for (const b of this.boats) {
      if ((b.lift || 0) > .25 || b.hidden) continue;
      const f = clamp((b.relSpd || 0) / 6, 0, 1.3);
      bodies.push({ x: b.x, z: b.z, fx: Math.sin(b.a), fz: Math.cos(b.a), hl: b.H.len * .5, hw: b.H.wid * .5 + .05, depth: .025 + .07 * f, f });
    }
    // les rochers fendent le courant : bourrelet en amont, remous en aval
    const C = this.C;
    for (const v of this.views) {
      const w = v.wake; if (!w) continue;
      const cam = v.cam.position; v.cam.getWorldDirection(_eye);
      const fx = cam.x + _eye.x * w.S * .27, fz = cam.z + _eye.z * w.S * .27;
      let list = bodies;
      if (C.rocks.length) {
        list = bodies.slice();
        for (const rk of C.rocks) {
          if (Math.abs(rk.x - fx) > w.S * .5 + rk.r || Math.abs(rk.z - fz) > w.S * .5 + rk.r) continue;
          const cur = C.cur[rk.i] || 0; if (cur < .3) continue;
          list.push({ x: rk.x, z: rk.z, fx: -C.tx[rk.i], fz: -C.tz[rk.i], hl: rk.r * .95, hw: rk.r * .95, depth: 0, f: Math.min(1.1, cur / 3.5) });
        }
        if (list.length > 16) { list.sort((a, b) => Math.hypot(a.x - fx, a.z - fz) - Math.hypot(b.x - fx, b.z - fz)); }
      }
      w.step(dt, fx, fz, list);
    }
  }
  // compteur d'images par seconde (option des réglages graphiques)
  showFps(on) {
    if (on && !this.fpsEl && !this.demo) { this.fpsEl = document.createElement("div"); this.fpsEl.className = "fps-meter"; this.fpsEl.textContent = "…"; this.hudRoot.appendChild(this.fpsEl); }
    if (!on && this.fpsEl) { this.fpsEl.remove(); this.fpsEl = null; }
  }
  setPr(pr) { this.pr = pr; if (!this.post) this.renderer.setPixelRatio(pr); this.resize(); }
  resize() {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
    this.renderer.setSize(W, H, false);
    this.post?.setSize(W * this.pr, H * this.pr);
    const n = this.views.length;
    const vertical = n === 2 && W < H;
    this.views.forEach((v, k) => {
      const vw = n === 2 && !vertical ? W / 2 : W, vh = n === 2 && vertical ? H / 2 : H;
      v.rect = { x: n === 2 && !vertical ? k * vw : 0, y: n === 2 && vertical ? (1 - k) * vh : 0, w: vw, h: vh };
      v.cam.aspect = vw / vh; v.cam.updateProjectionMatrix();
      if (v.el) Object.assign(v.el.style, { left: v.rect.x + "px", top: (n === 2 && vertical ? k * vh : 0) + "px", width: vw + "px", height: vh + "px" });
      if (v.map) this.drawMapBase(v);
    });
  }

  // ---------- entrées joueurs ----------
  // clavier + tactile + manette de jeu + manette téléphone, pour un joueur de cet écran
  localInput(b, pads) {
    const sch = this.mode === "duel" ? (b.player === 0 ? SCHEMES.p1 : SCHEMES.p2) : SCHEMES.solo;
    let sl = any(sch.sl) ? 1 : 0, sr = any(sch.sr) ? 1 : 0, fwd = any(sch.fwd) ? 1 : 0, back = any(sch.back) ? 1 : 0, sprint = any(sch.sprint) ? 1 : 0;
    let hit = any(sch.hit) ? 1 : 0, pow = any(sch.pow) ? 1 : 0;
    // un seul joueur sur cet écran : n'importe quel téléphone connecté le pilote
    const T = this.touch[b.player] || this.touch[0], R = this.mode === "duel" ? (PADS[b.player]?.read() || ZERO) : mergeIn(PADS[0].read(), PADS[1].read());
    sl = Math.max(sl, T.sl, R.sl); sr = Math.max(sr, T.sr, R.sr); fwd = Math.max(fwd, T.fwd, R.fwd); back = Math.max(back, T.back, R.back); sprint = Math.max(sprint, T.sprint, R.sprint);
    hit = Math.max(hit, T.hit, R.hit); pow = Math.max(pow, T.pow, R.pow);
    const gp = pads[b.player];
    if (gp) {
      const v = i => gp.buttons[i]?.value || (gp.buttons[i]?.pressed ? 1 : 0);
      if (v(4) > .3 || v(6) > .3) sl = 1;           // LB / LT : pagaie gauche
      if (v(5) > .3 || v(7) > .3) sr = 1;           // RB / RT : pagaie droite
      if (v(0) > .5) fwd = 1;                       // A : pagaie auto
      if (v(1) > .5) back = 1;                      // B : rétro
      if (v(2) > .5) sprint = 1;                    // X : sprint
      if (v(3) > .5) hit = 1;                       // Y : coup de pied
      if (v(10) > .5 || v(11) > .5) pow = 1;        // clic d'un stick : super-pouvoir
      const ax = gp.axes[0] || 0; if (ax < -.5) sl = 1; if (ax > .5) sr = 1;
      const pp = this.padPrev[b.player] || {};
      if (gp.buttons[9]?.pressed && !pp.start) this.paused ? this.o.onResume?.() : this.o.onPause?.();
      if (gp.buttons[8]?.pressed && !pp.sel) this.views.forEach(v => { if (v.boat === b) this.cycleCam(v); });
      this.padPrev[b.player] = { start: gp.buttons[9]?.pressed, sel: gp.buttons[8]?.pressed };
    }
    return { sl, sr, fwd, back, sprint, hit, pow };
  }
  readInputs() {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    for (const b of this.players) {
      const li = this.localInput(b, pads);
      if (b.crew) {
        const me = this.o.seat || 0;
        if (this.puppet) { this.sendInputs(li); this.applyPad(b, b.crew[me], li, me, true); }
        else { this.applyPad(b, b.crew[me], li, me); this.applyPad(b, b.crew[1 - me], PARTNER.read(), 1 - me); }
        const x = b.crew[0].inp, y = b.crew[1].inp;
        b.inp = { sl: x.sl | y.sl, sr: x.sr | y.sr, fwd: x.fwd | y.fwd, back: x.back | y.back, sprint: x.sprint | y.sprint, steer: 0 };
      } else this.applyPad(b, b, li, 0);
    }
    pressed.clear();
  }
  // un appui = un coup mis en file d'attente (0,3 s) : aucun appui rapide n'est perdu
  applyPad(b, c, li, seat, cosmetic) {
    const P = c.pad;
    if (li.sl && !P.pl) { P.q = 1; P.qT = .3; }
    if (li.sr && !P.pr) { P.q = -1; P.qT = .3; }
    P.pl = li.sl; P.pr = li.sr;
    if (!cosmetic) {
      if (li.hit && !P.ph) { b.kickSeat = seat; this.powers?.tryHit(b); }
      if (li.pow && !P.pp) this.powers?.use(b);
    }
    P.ph = li.hit; P.pp = li.pow;
    c.inp = { sl: li.sl, sr: li.sr, fwd: li.fwd, back: li.back, sprint: li.sprint, steer: 0 };
  }
  // invité : on n'envoie à l'hôte que les changements d'état des touches
  sendInputs(li) {
    for (const k in li) if ((this.sent[k] || 0) !== li[k]) { this.sent[k] = li[k]; this.net?.send({ t: "k", k, v: li[k] }); }
  }

  // ---------- IA ----------
  aiThink(b) {
    const C = this.C, L = b.loc || locate(C, b.x, b.z, b.idx), D = this.diff;
    const spd = Math.hypot(b.vx, b.vz);
    const look = 7 + spd * 1.3;
    b.laneT -= 1 / 60;
    if (b.laneT <= 0 && this.mode !== "sprint") { b.laneT = 2 + this.rand() * 3; b.laneGoal = (this.rand() * 2 - 1) * .45 * (1 - D.line * .6); }
    if (b.laneGoal != null) b.lane += (b.laneGoal - b.lane) * .01;
    // trajectoire : les bons rivaux coupent les virages à la corde
    const i1 = idxAtS(C, L.s + look * .5), i2 = idxAtS(C, L.s + look * 1.5 + 8);
    const corner = clamp(wrapA(Math.atan2(C.tx[i2], C.tz[i2]) - Math.atan2(C.tx[i1], C.tz[i1])) * 1.8, -1, 1);
    b.corner = (b.corner || 0) + (corner - (b.corner || 0)) * .08;
    let u = b.lane * L.w * (1 - D.line * .6) + b.corner * CORNER_SIGN * Math.max(0, L.w - 2.4) * .6 * D.line;
    // portes
    if (C.gates.length && b.gNext < C.gates.length * C.laps) {
      const g = C.gates[b.gNext % C.gates.length], gAbs = g.s + Math.floor(b.gNext / C.gates.length) * C.L;
      const ahead = gAbs - b.progress - (C.closed ? 0 : C.sStart) * 0;
      const dist = (C.closed ? gAbs : g.s) - (C.closed ? b.progress : L.s);
      if (dist < 34 && dist > -2) u = g.u + (Math.sin(g.k * 1.7) * .3);
      void ahead;
    }
    // rochers
    for (const rk of C.rocks) {
      let ds = C.s[rk.i] - L.s; if (C.closed) { if (ds < -C.L / 2) ds += C.L; if (ds > C.L / 2) ds -= C.L; }
      if (ds < 0 || ds > 22 + 14 * D.smart) continue;
      const ru = -(rk.x - C.x[rk.i]) * C.tz[rk.i] + (rk.z - C.z[rk.i]) * C.tx[rk.i];
      if (Math.abs(ru - u) < rk.r + 1.5) u = ru + (u >= ru ? 1 : -1) * (rk.r + 1.7);
    }
    u = clamp(u, -L.w + 1.2, L.w - 1.2);
    const p = pointAtS(C, L.s + look, u);
    const want = Math.atan2(p.x - b.x, p.z - b.z);
    const diff = wrapA(want - b.a);
    b.inp.steer = clamp(diff * (2.4 + .8 * D.smart) - b.w * .35, -1, 1);
    // les bons rivaux lèvent le pied dans les épingles plutôt que de taper la berge
    b.inp.fwd = Math.abs(diff) > 1.6 ? .4 : Math.abs(diff) > .7 ? 1 - .35 * D.smart : 1;
    b.inp.back = 0;
    this.powers?.aiThink(b);
    b.inp.sprint = (b.stam > .55 - .2 * D.smart && Math.abs(diff) < .12 + .1 * D.smart) || (b.sprinting && b.stam > .15 - .1 * D.smart) ? 1 : 0;
    // coincé contre un rocher ou une berge : marche arrière en braquant ; au 3e essai, on le remet sur l'eau libre
    if (this.state === "racing" && !b.finished && !(b.stun > 0)) {
      b.stuckT = (b.stuckT || 0) + 1 / 60;
      if (b.stuckT > 1.6) {
        if (b.progress - (b.stuckP ?? -1e9) < 2.5) {
          b.stuckN = (b.stuckN || 0) + 1;
          if (b.stuckN >= 3) {
            const q = pointAtS(C, L.s + 4, 0), q2 = pointAtS(C, L.s + 9, 0);
            b.x = q.x; b.z = q.z; b.a = Math.atan2(q2.x - q.x, q2.z - q.z); b.vx = b.vz = b.w = 0; b.idx = idxAtS(C, L.s + 4); b.loc = null; b.stuckN = 0;
          } else b.unstuck = .9;
        } else b.stuckN = 0;
        b.stuckT = 0; b.stuckP = b.progress;
      }
      if (b.unstuck > 0) { b.unstuck -= 1 / 60; b.inp.fwd = 0; b.inp.back = 1; b.inp.sprint = 0; b.inp.steer = clamp(-diff * 2, -1, 1); }
    }
    // bateau trop loin devant le joueur : on lève un peu le pied
    const me = this.players[0];
    b.rubber = 1;
    if (me && !this.demo) { const gap = b.progress - me.progress; b.rubber = gap > 40 ? D.ahead : gap < -25 ? 1.1 : gap < -10 ? 1.05 : 1; }
  }

  // ---------- pagaie : un coup à gauche (Q) ou à droite (D) ----------
  // Comme un vrai kayak : un coup à gauche pousse l'avant vers la droite, et inversement.
  // Alterner Q / D en rythme = tout droit et de plus en plus vite. Maintenir un côté = virage appuyé.
  // Avec S (rétro) : le coup freine et fait pivoter dans l'autre sens.
  // Tandem : chaque siège a sa pagaie (c = siège, share = part de la poussée) ; first / last encadrent les deux appels.
  paddle(b, inp, uf, vmax0, dt, c = b, share = 1, first = true, last = true) {
    const H = b.H, S = c.st, P = c.pad, M = this.powers ? this.powers.mods(b) : { v: 1, th: 1 };
    vmax0 *= M.v;
    if (M.stun) { P.q = 0; inp = ZERO; }                                                  // étourdi : plus de pagaie
    else if (M.auto) inp = Object.assign({}, inp, { fwd: 1, sl: 0, sr: 0, back: 0 });   // bras d'acier : ça pagaie tout seul
    P.qT -= dt; if (P.qT <= 0 || this.state !== "racing") P.q = 0;
    const busy = S.side !== 0 && S.t < 1;
    if (!busy) { S.idle += dt; if (S.idle > .5) S.rhythm = Math.max(0, S.rhythm - .7 * dt); }
    let want = 0;
    if (P.q) want = P.q;                                  // appui (tap)
    else if (inp.sl && !inp.sr) want = 1;                 // côté maintenu
    else if (inp.sr && !inp.sl) want = -1;
    else if (inp.fwd || (inp.sl && inp.sr)) want = S.last ? -S.last : 1; // pagaie auto : alterne toute seule
    else if (inp.back) want = S.last ? -S.last : 1;       // rétro en alternance
    // un nouveau coup peut couper la fin du précédent : ça reste fluide quand on enchaîne vite
    if (want && (!busy || (S.t > .58 && P.q))) {
      const alt = want !== S.last && S.idle < .8;
      S.rhythm = alt ? Math.min(1, S.rhythm + .28) : S.rhythm * (want === S.last ? .7 : .85);
      S.sprint = !!inp.sprint && b.stam > .05;
      S.side = want; S.t = 0; S.rev = !!inp.back; S.last = want; S.idle = 0; P.q = 0; P.qT = 0; S.n++; S.sync = false;
      S.dur = (S.sprint ? .34 : .44) * (H.blade === "single" ? 1.08 : 1) * (M.auto ? .5 : 1);
      this.powers?.onStroke(b, alt, S.rhythm, share);
      if (b.crew && !this.puppet) this.syncCheck(b, c);
      S.ev = want; // pour l'éclaboussure et le son
      // l'attaque de la pale : un vrai coup de fouet dès qu'on appuie
      if (!S.rev) { const vm = vmax0 * (1 + .2 * S.rhythm) * (b.boost > 0 ? 1.35 : 1); uf += H.accel * .26 * share * (S.sync ? 1.25 : 1) * M.th * (S.sprint ? 1.3 : 1) * Math.max(0, 1 - Math.pow(Math.max(0, uf) / vm, 2)); }
    }
    if (first) { b.sprinting = false; b.w *= Math.exp(-4.2 * dt); } // le bateau garde son cap : la rotation s'amortit vite
    b.sprinting = b.sprinting || (busy && S.sprint);
    if (S.side && S.t < 1) {
      S.t = Math.min(1, S.t + dt / S.dur);
      const p = Math.sin(Math.PI * S.t);
      const held = S.side > 0 ? (inp.sl && !inp.sr) : (inp.sr && !inp.sl);
      S.held += ((held ? 1 : 0) - S.held) * Math.min(1, 8 * dt);
      const vmax = vmax0 * (1 + .2 * S.rhythm) * (S.sprint ? 1.2 : 1) * (b.boost > 0 ? 1.35 : 1) * (S.sync ? 1.08 : 1);
      const thrust = H.accel * 2.6 * share * (S.sync ? 1.25 : 1) * M.th * (S.sprint ? 1.35 : 1) * (1 - .3 * S.held) * p;
      if (!S.rev) uf += thrust * Math.max(0, 1 - Math.pow(Math.max(0, uf) / vmax, 2)) * dt;
      else uf -= thrust * (uf > 0 ? 1.4 : (uf > -1.8 ? .7 : 0)) * dt;
      // en tandem, le pagayeur arrière tient un peu plus la direction
      const ys = b.crew ? (c === b.crew[1] ? .72 : .55) : 1;
      const yaw = H.turn * ys * (.85 + 2 * S.held) * (S.rev ? 1.3 : 1) * p;
      b.w += yaw * -S.side * (S.rev ? -1 : 1) * dt;
      if (S.t >= 1) S.idle = 0;
    } else S.held = 0;
    if (last) {
      b.stam = clamp(b.stam + (b.sprinting ? -.32 : .12) * dt, 0, 1);
      // veine de courant : le bateau file même entre deux coups
      if (b.boost > 0) uf += H.accel * .9 * Math.max(0, 1 - Math.pow(Math.max(0, uf) / (vmax0 * 1.35), 2)) * dt;
    }
    return uf;
  }
  // Synchro : les deux pagayeurs du tandem plantent leur pale du même côté au même moment = bonus de vitesse
  syncCheck(b, c) {
    const o = b.crew[c === b.crew[0] ? 1 : 0].st, S = c.st;
    if (o.side === S.side && o.t < .32 && !o.rev && !S.rev) {
      S.sync = o.sync = true;
      b.syncN = (b.syncN || 0) + 1; b.syncLvl = Math.min(1, (b.syncLvl || 0) + .22);
      if (b.syncN % 6 === 0) { const v = this.views.find(v => v.boat === b); if (v) this.sub(v, `Synchro ×${b.syncN} !`, "good", 1.2); this.sound?.beep(1175, .07, .1); }
    } else if (o.t > .6 || o.side !== S.side) b.syncN = 0;
  }

  // ---------- physique ----------
  stepBoat(b, dt) {
    const C = this.C, H = b.H;
    let L = locate(C, b.x, b.z, b.idx); b.idx = L.i; b.loc = L;
    const racing = this.state === "racing" && !b.finished;
    let inp = (racing || b.finished) ? b.inp : { fwd: 0, back: 0, steer: 0, sprint: 0, sl: 0, sr: 0 };
    const fx = L.tx * L.cur, fz = L.tz * L.cur;
    const sa = Math.sin(b.a), ca = Math.cos(b.a);
    let ux = b.vx - (this.state === "countdown" ? 0 : fx), uz = b.vz - (this.state === "countdown" ? 0 : fz);
    let uf = ux * sa + uz * ca, ul = ux * ca - uz * sa;
    const mul = (b.skill || 1) * (b.rubber || 1) * (this.gs || 1) * (b.finished && b.player != null ? .5 : 1);
    if (b.player != null && !b.finished) {
      if (b.crew) {
        const on = racing || b.finished, [c0, c1] = b.crew;
        uf = this.paddle(b, on ? c0.inp : ZERO, uf, H.vmax * mul, dt, c0, .62, true, false);
        uf = this.paddle(b, on ? c1.inp : ZERO, uf, H.vmax * mul, dt, c1, .62, false, true);
      } else uf = this.paddle(b, inp, uf, H.vmax * mul, dt);
    } else {
      const M = this.powers ? this.powers.mods(b) : { v: 1, th: 1 };
      const inp0 = inp; if (M.stun) inp = { fwd: 0, back: 0, steer: 0, sprint: 0 };
      const sprinting = inp.sprint && b.stam > .04 && inp.fwd > 0;
      b.sprinting = sprinting;
      b.stam = clamp(b.stam + (sprinting ? -.3 : .11) * dt, 0, 1);
      const vmax = H.vmax * mul * M.v * (sprinting ? 1.22 : 1) * (b.boost > 0 ? 1.3 : 1);
      if (inp.fwd > 0) uf += H.accel * AI_THRUST * (this.gs || 1) * M.th * inp.fwd * (sprinting ? 1.5 : 1) * Math.max(0, 1 - Math.pow(Math.max(0, uf) / vmax, 2)) * dt;
      if (inp.back > 0) uf -= (uf > 0 ? H.accel * 1.5 : (uf > -1.6 ? H.accel * .7 : 0)) * inp.back * dt;
      const sgn = uf < -.4 ? -1 : 1;
      const tgt = inp.steer * H.turn * (.72 + .28 * Math.min(1, Math.abs(uf) / 3)) * sgn;
      b.w += (tgt - b.w) * Math.min(1, (b.ai ? 7 + 5 * (this.diff?.smart ?? .5) : 12) * (M.stun ? .15 : 1) * dt);
      inp = inp0;
    }
    uf -= uf * .16 * dt;
    ul *= Math.exp(-H.grip * dt);
    // le courant fait pivoter un bateau en travers
    const cross = Math.sin(wrapA(Math.atan2(L.tx, L.tz) - b.a));
    b.w -= cross * L.cur * .05 * dt * (1 - Math.abs(inp.steer));
    b.a = wrapA(b.a + b.w * dt);
    uf -= Math.abs(inp.steer) * .12 * Math.max(0, uf) * dt;
    const na = Math.sin(b.a), nc = Math.cos(b.a);
    const flowOn = this.state === "countdown" ? 0 : 1;
    b.vx = na * uf + nc * ul + fx * flowOn; b.vz = nc * uf - na * ul + fz * flowOn;
    if (this.state === "countdown") { b.vx *= .9; b.vz *= .9; }
    const ox = b.x, oz = b.z;
    b.x += b.vx * dt; b.z += b.vz * dt;
    b.uf = uf;

    // berges
    L = locate(C, b.x, b.z, b.idx); b.idx = L.i;
    const lim = L.w - H.wid / 2 - .25;
    if (Math.abs(L.d) > lim) {
      const sd = Math.sign(L.d), nx = -L.tz * sd, nz = L.tx * sd, ex = Math.abs(L.d) - lim;
      b.x -= nx * ex; b.z -= nz * ex;
      const vn = b.vx * nx + b.vz * nz;
      if (vn > 0) { b.vx -= nx * vn * 1.35; b.vz -= nz * vn * 1.35; if (vn > 1.2) this.hit(b, vn); }
      b.vx *= 1 - .6 * dt; b.vz *= 1 - .6 * dt;
    }
    if (!C.closed) { // bouts de la rivière
      if (L.s < 3) { const p = pointAtS(C, 3); b.x += (p.x - b.x) * .2; b.z += (p.z - b.z) * .2; b.vx *= .5; b.vz *= .5; }
      if (L.s > C.L - 4) { b.vx *= .8; b.vz *= .8; const p = pointAtS(C, C.L - 4); b.x += (p.x - b.x) * .2; b.z += (p.z - b.z) * .2; }
    }
    // rochers
    const pts = this.hullPts(b);
    for (const rk of C.rocks) {
      if (Math.abs(rk.x - b.x) > 6 || Math.abs(rk.z - b.z) > 6) continue;
      for (const [px, pz] of pts) {
        const dx = px - rk.x, dz = pz - rk.z, d = Math.hypot(dx, dz), m = rk.r + .32;
        if (d < m && d > 1e-4) {
          const nx = dx / d, nz = dz / d; b.x += nx * (m - d); b.z += nz * (m - d);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) { b.vx -= nx * vn * (1.4 + (1 - H.stab) * .4); b.vz -= nz * vn * (1.4 + (1 - H.stab) * .4); b.w += (this.rand() - .5) * 2.2 * (1.2 - H.stab); if (-vn > 1) this.hit(b, -vn); }
          break;
        }
      }
    }
    b.y = L.h;
    b.loc = L;
    b.meters += Math.hypot(b.x - ox, b.z - oz);

    // progression
    if (C.closed) {
      const ds = L.s - b.sPrev;
      if (ds < -C.L / 2) { b.lap++; this.onLap(b); }
      else if (ds > C.L / 2) b.lap--;
      b.progress = b.lap * C.L + L.s;
    } else b.progress = L.s - C.sStart;
    b.sPrev = L.s;

    // portes
    if (C.gates.length && racing) this.checkGates(b, L);

    // arrivée
    if (racing && !b.finished) {
      const done = C.closed ? b.lap >= C.laps : L.s >= C.sEnd;
      if (done) this.finish(b);
    }
  }
  hullPts(b) {
    const s = Math.sin(b.a), c = Math.cos(b.a), h = b.H.len / 2 - .35;
    return [[b.x + s * h, b.z + c * h], [b.x, b.z], [b.x - s * h, b.z - c * h]];
  }
  hit(b, v) {
    b.bump = Math.min(1, v / 4);
    if (b.player != null) this.sound?.thud();
    for (let k = 0; k < 10; k++) this.spray.emit(b.x, b.y + .2, b.z, (this.rand() - .5) * 3, 1.5 + this.rand() * 2, (this.rand() - .5) * 3, .6);
  }
  checkGates(b, L) {
    const C = this.C, G = C.gates.length;
    if (b.gNext >= G * C.laps) return;
    const g = C.gates[b.gNext % G], lapOf = Math.floor(b.gNext / G);
    // poteaux
    for (const gi of [b.gNext, b.gNext - 1]) {
      if (gi < 0) continue; const gg = C.gates[gi % G];
      if (b.touched.has(gi)) continue;
      for (const [px, pz] of this.hullPts(b)) for (const p of [gg.p1, gg.p2]) {
        if (Math.hypot(px - p[0], pz - p[1]) < .38) { b.touched.add(gi); b.pen += 2; this.gateEvent(b, "Piquet touché +2 s", "bad"); break; }
      }
    }
    const target = C.closed ? g.s + lapOf * C.L : g.s - C.sStart;
    if (b.progress >= target && b.progress - target < 15) {
      const ok = Math.abs(L.d - g.u) <= g.half;
      if (ok) { this.gateEvent(b, `Porte ${g.k + 1} ✓`, "good"); if (b.player != null) this.sound?.beep(990, .08, .12); }
      else { b.pen += 50; b.missed++; this.gateEvent(b, `Porte ${g.k + 1} ratée +50 s`, "bad", true); }
      b.gNext++;
    } else if (b.progress - target >= 15) { b.pen += 50; b.missed++; b.gNext++; this.gateEvent(b, `Porte ${g.k + 1} ratée +50 s`, "bad", true); }
  }
  gateEvent(b, text, cls, big) {
    if (b.player == null) return;
    const v = this.views.find(v => v.boat === b); if (!v) return;
    this.sub(v, text, cls, 1.8);
    if (big) { this.msg(v, "+50 s", "red small", 1.2); this.sound?.beep(220, .25, .2); }
  }
  onLap(b) {
    if (b.lap <= 0) { b.lapStart = this.raceT; return; }
    const lt = this.raceT - b.lapStart; b.lapStart = this.raceT; b.laps.push(lt);
    if (b.player != null && b.lap < this.C.laps) {
      const v = this.views.find(v => v.boat === b);
      this.msg(v, b.lap === this.C.laps - 1 ? "Dernier tour" : `Tour ${b.lap + 1}`, "orange small", 1.6);
      this.sub(v, "Tour en " + fmt(lt), "", 2.5);
    }
  }
  finish(b) {
    b.finished = true; b.time = this.raceT; b.total = b.time + b.pen;
    b.place = this.boats.filter(o => o.finished).length;
    if (b.player != null) {
      const v = this.views.find(v => v.boat === b);
      const solo = ["trial", "slalom", "daily"].includes(this.mode);
      this.msg(v, solo ? fmt(b.total) : (b.place === 1 ? "1er !" : b.place + "e"), b.place === 1 || solo ? "green" : "orange", 0);
      this.sound?.beep(880, .2, .2); setTimeout(() => this.sound?.beep(1320, .35, .2), 180);
      music.stinger(solo || b.place <= 3 ? "win" : "lose");
      if (this.players.every(p => p.finished) && !this.endTimer) this.endTimer = setTimeout(() => this.end(), 2600);
    }
  }
  end() {
    if (this.done) return; this.done = true;
    const C = this.C;
    // estimation pour les IA pas encore arrivées
    const total = C.closed ? C.L * C.laps : C.sEnd - C.sStart;
    for (const b of this.boats) if (!b.finished) {
      const left = Math.max(0, total - b.progress), sp = Math.max(2, b.H.vmax * b.skill * (this.gs || 1) * .9 + (C.cur[0] || 0) * .5);
      b.time = this.raceT + left / sp; b.total = b.time + b.pen; b.est = true;
    }
    const order = this.boats.slice().sort((a, b) => a.total - b.total);
    order.forEach((b, k) => b.place = k + 1);
    this.o.onFinish?.({ boats: order.map(b => ({ name: b.name, total: b.total, time: b.time, pen: b.pen, missed: b.missed, player: b.player, est: !!b.est, place: b.place, laps: b.laps, meters: b.meters, color: b.color })),
      ghost: this.rec.length ? { f: this.rec, dt: .1 } : null, gates: C.gates.length * C.laps });
  }

  // ---------- caméra ----------
  // C : poursuite → loin → au ras de l'eau → POV (dans les yeux du kayakiste)
  cycleCam(v) {
    v.camMode = (v.camMode + 1) % CAM_NAMES.length; v.camPos = null; v.fov = null;
    this.sub(v, "Vue : " + CAM_NAMES[v.camMode], "", 1.2);
    this.o.onCam?.(v.camMode);
  }
  povCam(v, dt) {
    const b = v.boat, cam = v.cam, ud0 = b.mesh.userData, ud = v.seat && ud0.crew2 ? ud0.crew2 : ud0, s = Math.sin(b.a), c = Math.cos(b.a);
    b.mesh.updateMatrixWorld(true);
    const eye = (ud.head ? ud.head.getWorldPosition(_eye) : _eye.set(b.x, b.y + 1, b.z));
    const f = b.spdF || 0;
    // les yeux sont un peu devant le centre de la tête
    cam.position.set(eye.x + s * .12, eye.y + .04, eye.z + c * .12);
    if (b.bump > 0) { cam.position.x += (this.rand() - .5) * b.bump * .12; cam.position.y += (this.rand() - .5) * b.bump * .12; b.bump = Math.max(0, b.bump - dt * 2.5); }
    // le regard suit un peu le mouvement du buste à chaque coup de pagaie
    const look = b.a + (ud.paddle ? ud.paddle.rotation.y * .25 : 0);
    v.look = v.look == null ? look : v.look + wrapA(look - v.look) * Math.min(1, 8 * dt);
    cam.lookAt(cam.position.x + Math.sin(v.look) * 10, cam.position.y - .9, cam.position.z + Math.cos(v.look) * 10);
    v.roll = (v.roll || 0) + ((ud0.body ? ud0.body.rotation.z : 0) * .5 - b.w * .02 - (v.roll || 0)) * Math.min(1, 10 * dt);
    cam.rotateZ(v.roll);
    if (b.loc?.foam > .3) cam.position.y += Math.sin(this.t * 31) * .03 * b.loc.foam;
    if (b.wakeWave > .05) cam.position.y += Math.sin(this.t * 8.5 + b.z * .7) * .05 * b.wakeWave;
    if (f > .4) { cam.position.y += Math.sin(this.t * 23) * .006 * f; cam.rotateZ(Math.sin(this.t * 17) * .004 * f); }
    // la FOV s'ouvre avec la vitesse : effet tunnel quand on file
    const fov = 72 + 16 * Math.pow(Math.min(1.2, f), 1.2) + (b.sprinting ? 4 : 0) + (b.boost > 0 ? 7 : 0) + (SPEEDY(b.pow) ? 7 : 0);
    v.fov = (v.fov || fov) + (fov - (v.fov || fov)) * Math.min(1, 4 * dt);
    cam.fov = v.fov; cam.updateProjectionMatrix();
  }
  updateCam(v, dt, first) {
    const b = v.boat, cam = v.cam;
    if (this.demo) return this.demoCam(v, dt);
    if (v.camMode === 3) return this.povCam(v, dt);
    const s = Math.sin(b.a), c = Math.cos(b.a);
    const spd = Math.hypot(b.vx, b.vz);
    const far = v.camMode === 1, low = v.camMode === 2;
    const back = (far ? 10 : low ? 3 : 5.2) + b.H.len * .3 + Math.min(spd, 12) * .1 - (b.spdF || 0) * .6, up = (far ? 5 : low ? 1.2 : 2.4) - (b.spdF || 0) * (far ? .6 : .25);
    const tx = b.x - s * back, tz = b.z - c * back;
    let ty = b.y + up;
    const ground = this.world.yAt(tx, tz) + 1;
    ty = Math.max(ty, ground);
    if (!v.camPos || first) v.camPos = new THREE.Vector3(tx, ty, tz);
    const k = 1 - Math.exp(-((low ? 10 : 5) + spd * .45) * dt); // plus on va vite, plus la caméra colle au bateau
    v.camPos.x += (tx - v.camPos.x) * k; v.camPos.y += (ty - v.camPos.y) * k; v.camPos.z += (tz - v.camPos.z) * k;
    cam.position.copy(v.camPos);
    if (b.bump > 0) { cam.position.x += (this.rand() - .5) * b.bump * .25; cam.position.y += (this.rand() - .5) * b.bump * .25; b.bump = Math.max(0, b.bump - dt * 2.5); }
    cam.lookAt(b.x + s * 5, b.y + (low ? .9 : 1.1), b.z + c * 5);
    // la caméra penche dans les virages et s'élargit avec la vitesse
    v.roll = (v.roll || 0) + (-b.w * .045 - (v.roll || 0)) * Math.min(1, 6 * dt);
    cam.rotateZ(v.roll);
    if (b.loc?.foam > .3) { cam.position.y += Math.sin(this.t * 31) * .04 * b.loc.foam; }
    if (b.wakeWave > .05) cam.position.y += Math.sin(this.t * 8.5 + b.z * .7) * .06 * b.wakeWave;
    // impression de vitesse : la caméra recule et s'abaisse, vibre légèrement et la FOV s'élargit
    const f = b.spdF || 0;
    if (f > .3) {
      const q = (f - .3) * (low ? .8 : 1);
      cam.position.x += Math.sin(this.t * 19.3) * .018 * q; cam.position.y += Math.sin(this.t * 23.7 + 1) * .022 * q;
      cam.rotateZ(Math.sin(this.t * 2.3) * .012 * q);
    }
    const fov = (far ? 58 : 60) + 24 * Math.pow(Math.min(1.2, f), 1.25) + (b.sprinting ? 5 : 0) + (b.boost > 0 ? 9 : 0) + (SPEEDY(b.pow) ? 10 : 0);
    v.fov = (v.fov || fov) + (fov - (v.fov || fov)) * Math.min(1, 4 * dt);
    cam.fov = v.fov; cam.updateProjectionMatrix();
  }
  demoCam(v, dt) {
    const lead = this.boats.slice().sort((a, b) => b.progress - a.progress)[0];
    this.demoT = (this.demoT || 0) + dt;
    const shot = Math.floor(this.demoT / 7) % 3, cam = v.cam, b = lead;
    const s = Math.sin(b.a), c = Math.cos(b.a);
    let p;
    if (shot === 0) p = new THREE.Vector3(b.x - s * 9 + c * 6, b.y + 3.2, b.z - c * 9 - s * 6);
    else if (shot === 1) p = new THREE.Vector3(b.x + c * 14, b.y + 9, b.z - s * 14);
    else p = new THREE.Vector3(b.x + s * 10 - c * 5, b.y + 1.5, b.z + c * 10 + s * 5);
    p.y = Math.max(p.y, this.world.yAt(p.x, p.z) + 1.2);
    if (!v.camPos || v.shot !== shot) { v.camPos = p.clone(); v.shot = shot; }
    v.camPos.lerp(p, 1 - Math.exp(-2.5 * dt));
    cam.position.copy(v.camPos); cam.lookAt(b.x, b.y + .8, b.z);
  }

  // ---------- boucle ----------
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    try { this.tick(now); } catch (e) { cancelAnimationFrame(this.raf); this.raf = 0; if (this.o.onError) this.o.onError(e); else console.error(e); }
  }
  tick(now) {
    const raw = (now - this.last) / 1000;
    let dt = Math.min(.05, Math.max(0, raw)); this.last = now; // (l'horodatage d'une image peut précéder la fin de la construction)
    this.adapt(raw);
    if (this.paused) { this.render(); return; }
    this.t += dt;
    // départ : attente du coéquipier (Duo en ligne), compte à rebours, course
    if (this.puppet) this.netState();
    else if (this.state === "waiting") { this.waitT += dt; if (this.netReady || this.waitT > 25) { this.state = "countdown"; this.raceT = -3.2; } }
    else if (this.state === "countdown") { this.raceT += dt; if (this.raceT >= 0) { this.state = "racing"; this.raceT = 0; this.boats.forEach(b => b.lapStart = 0); } }
    else if (!this.done) this.raceT += dt;
    this.announce();

    if (!this.demo) this.readInputs();
    if (this.puppet) this.puppetStep(dt);
    else {
      for (const b of this.boats) if (b.ai) this.aiThink(b);
      const sub = 3, h = dt / sub;
      for (let k = 0; k < sub; k++) { for (const b of this.boats) this.stepBoat(b, h); this.collideBoats(); }
      for (const b of this.players) if (b.syncLvl) b.syncLvl = Math.max(0, b.syncLvl - dt * .3);
    }
    this.fauna?.update(dt);
    this.powers?.update(dt);

    // démo : on relance quand le premier a fini
    if (this.demo && this.boats.some(b => b.finished)) { this.boats.forEach(b => { b.finished = false; b.lap = 0; }); }

    this.animateBoats(dt);
    if (!this.demo) this.musicTick();
    this.spray.update(dt);
    this.world.update(this.t, this.views[0].cam);
    this.world.lod(this.views.map(v => v.cam), this.Q);
    if (this.ghost) this.updateGhost();
    if (!this.demo && !this.puppet && this.state === "racing" && this.players[0] && !this.players[0].finished) {
      this.recT = (this.recT || 0) + dt;
      if (this.recT >= .1) { this.recT -= .1; const b = this.players[0]; this.rec.push([+b.x.toFixed(2), +b.z.toFixed(2), +b.a.toFixed(3)]); }
    }
    if (this.sound && this.players[0]) this.sound.river(Math.min(1, this.players[0].loc?.cur / 3 || 0) + (this.players[0].loc?.foam || 0) * .5);
    this.views.forEach(v => this.updateCam(v, dt, this.t === dt));
    this.stepWakes(dt);
    this.render();
    if (!this.demo) this.updateHud(dt);
    if (this.role === "host" && this.net) { this.netT += dt; if (this.netT >= (this.net.direct ? .05 : .1)) { this.netT = 0; this.net.send(this.snapshot()); } }
  }
  // musique : départ, intensité selon la vitesse, montée dans le dernier quart
  musicTick() {
    if (this.state === "racing" && this.mState !== "racing") music.stinger("go");
    this.mState = this.state;
    const b = this.players[0]; if (!b || this.state !== "racing") return;
    const C = this.C, total = C.closed ? C.L * C.laps : C.sEnd - C.sStart, fr = total > 0 ? b.progress / total : 0;
    if (fr > .76 && !this.mFinal && !b.finished) { this.mFinal = true; music.stinger("final"); }
    music.intensity(b.finished ? .35 : .5 + .28 * Math.min(1, b.spdF || 0) + (this.mFinal ? .3 : 0) + (b.boost > 0 || b.pow ? .08 : 0));
  }
  // annonces du départ (identiques chez l'hôte et chez l'invité)
  announce() {
    if (this.demo) return;
    if (this.state === "waiting") { if (!this.waitShown) { this.waitShown = true; this.allMsg(this.puppet ? "Connexion…" : "En attente du coéquipier…", "small", 0, true); } return; }
    if (this.state === "countdown") {
      const c = Math.ceil(-this.raceT);
      if (c !== this.lastCount && c >= 0) { this.lastCount = c; if (c > 0 && c <= 3) { this.allMsg(String(c), "", .8, true); this.sound?.beep(520, .15); } }
    }
    if (this.state === "racing" && !this.started) { this.started = true; this.allMsg("Partez !", "orange", .9, true); this.sound?.beep(1040, .35); }
  }

  // ---------- Duo en ligne ----------
  // hôte → invité, 20 fois par seconde (10 quand ça passe par le relais) : position et état de tous les bateaux, et des deux pagayeurs du tandem
  snapshot() {
    const r2 = v => Math.round((v || 0) * 100) / 100, r3 = v => Math.round((v || 0) * 1000) / 1000, pb = this.players[0];
    return {
      t: "s", rt: r3(this.raceT), st: this.state === "racing" ? 1 : this.state === "countdown" ? 0 : 2, ft: r2(this.fauna?.t),
      b: this.boats.map(b => [r2(b.x), r2(b.z), r3(b.a), r2(b.vx), r2(b.vz), r2(b.w), r2(b.lift), r2(b.phase % TAU), r2(b.stun), r2(b.swing), b.swingSide || 0, b.pow || 0, r2(b.powT),
        r2(b.boost), r2(b.stam), b.finished ? 1 : 0, b.lap, r2(b.progress), b.sprinting ? 1 : 0, r2(b.bump), b.kickSeat || 0, b.time == null ? -1 : r2(b.time), b.pen || 0]),
      c: pb.crew ? pb.crew.map(c => [c.st.side, r3(c.st.t), r3(c.st.dur), r2(c.st.rhythm), c.st.last, c.st.rev ? 1 : 0, c.st.sync ? 1 : 0, c.st.n]) : [],
      ch: r2(pb.charge), rd: pb.ready || 0, sy: r2(pb.syncLvl),
    };
  }
  // messages reçus de l'autre PC (l'application route ici ce qui concerne la course)
  netIn(m) {
    if (m.t === "ready") this.netReady = true;
    else if (m.t === "s") { this.snap = m; this.snapAt = performance.now(); }
    else if (m.t === "say" && this.puppet) { const v = this.views[0]; if (v) m.m ? this.msg(v, m.text, m.cls, m.dur, true) : this.sub(v, m.text, m.cls, m.dur, true); }
    else if (m.t === "fx" && this.puppet) { if (m.k === "bomb") this.fauna?.dropBomb(m); if (m.k === "trap") this.powers?.netTrap(m.i); }
  }
  netFx(m) { if (this.role === "host") this.net?.send({ t: "fx", ...m }); }
  netState() {
    const S = this.snap; if (!S) { this.state = "waiting"; return; }
    const age = Math.min(.25, (performance.now() - this.snapAt) / 1000);
    this.state = S.st === 1 ? "racing" : S.st === 0 ? "countdown" : "waiting";
    this.raceT = S.rt + (this.state === "waiting" ? 0 : age);
    if (this.state !== "waiting" && this.waitShown && !this.waitCleared) { this.waitCleared = true; this.allMsg("", "", 0, true); }
    if (this.fauna && S.ft != null) { const ft = S.ft + age; if (Math.abs(this.fauna.t - ft) > .25) this.fauna.t = ft; } // geysers et crocos à la même cadence
  }
  puppetStep(dt) {
    const S = this.snap, pb = this.players[0], me = this.o.seat || 0;
    // mon pagayeur réagit tout de suite à mes touches (l'hôte rejoue les mêmes coups de son côté)
    if (pb?.crew && this.state === "racing") this.paddle(pb, pb.crew[me].inp, 0, pb.H.vmax, dt, pb.crew[me], .62, true, true);
    if (!S) return;
    const age = Math.min(.25, (performance.now() - this.snapAt) / 1000);
    S.b.forEach((a, i) => {
      const b = this.boats[i]; if (!b) return;
      const tx = a[0] + a[3] * age, tz = a[1] + a[4] * age, err = Math.hypot(tx - b.x, tz - b.z);
      const k = err > 6 || !b.netSeen ? 1 : Math.min(1, 12 * dt); b.netSeen = true;
      b.x += (tx - b.x) * k; b.z += (tz - b.z) * k;
      b.a = wrapA(b.a + wrapA(a[2] + a[5] * age - b.a) * k);
      b.vx = a[3]; b.vz = a[4]; b.w = a[5]; b.lift = a[6];
      if (b.ai) { if (Math.abs(wrapA(a[7] - b.phase)) > .8) b.phase = a[7]; b.inp.fwd = this.state === "racing" ? 1 : 0; }
      if (a[9] > (b.swing || 0) + .3 && b.player != null) this.sound?.splash(.15, 2600); // coup de pied
      b.stun = a[8]; b.swing = a[9]; b.swingSide = a[10];
      const pw = a[11] || null;
      if (pw !== (b.netPow || null)) { if (pw) { b.pow = pw; b.powT = a[12]; this.powers?.fxStart(b, pw); } else if (b.pow) this.powers?.end(b); b.netPow = pw; }
      else if (pw) b.powT = a[12];
      b.boost = a[13]; b.stam = a[14]; b.finished = !!a[15]; b.lap = a[16]; b.progress = a[17]; b.sprinting = !!a[18];
      if (a[19] > (b.bump || 0) + .2) b.bump = a[19];
      b.kickSeat = a[20]; b.time = a[21] < 0 ? null : a[21]; b.pen = a[22];
      const L = locate(this.C, b.x, b.z, b.idx); b.idx = L.i; b.loc = L; b.y = L.h;
    });
    if (pb?.crew) {
      S.c.forEach((cs, i) => {
        const st = pb.crew[i].st;
        st.sync = !!cs[6];
        if (i === me) { st.rhythm = cs[3]; return; }
        if (cs[7] !== st.n) { st.n = cs[7]; st.ev = cs[0]; }
        st.side = cs[0]; st.dur = cs[2] || .44; st.t = Math.min(1, cs[1] + (cs[1] < 1 ? age / st.dur : 0)); st.rhythm = cs[3]; st.last = cs[4]; st.rev = !!cs[5];
      });
      pb.charge = S.ch; pb.ready = S.rd || null; pb.syncLvl = S.sy;
    }
  }

  // fluidité d'abord : on mesure les images par seconde. Si ça rame, la définition baisse un peu
  // (jamais sous le plancher du préréglage) ; si ça rame encore, le mode Auto retire des détails.
  // Quand tout va bien depuis un moment, la définition remonte.
  adapt(raw) {
    if (this.paused || raw <= 0 || raw > .25) return;
    this.fpsN++; this.fpsT += raw; this.fMin = Math.min(this.fMin ?? 1, raw); this.fMax = Math.max(this.fMax ?? 0, raw);
    if (this.fpsT < 1.5) return;
    const fps = this.fpsN / this.fpsT, steady = this.fMax - this.fMin < .006;
    this.fpsN = this.fpsT = 0; this.fMin = this.fMax = null; this.fps = fps;
    if (this.fpsEl) this.fpsEl.textContent = Math.round(fps) + " i/s · " + this.Q.level[0].toUpperCase() + this.Q.level.slice(1) + " · " + Math.round(this.pr * 100) + " %";
    if (this.t < 3 || this.demo) return; // le temps que tout se charge
    if (fps < 50 && !(steady && fps > 27)) { // (images très régulières à 30 i/s : écran ou économie d'énergie, rien à gagner)
      this.good = 0; this.upWait = Math.min(40, (this.upWait || 6) * 1.5);
      if (this.pr > this.prMin + .01) this.setPr(Math.max(this.prMin, this.pr * .88));
      else if (gfx.level === "auto" && ++this.slow >= 2) {
        const i = LEVELS.indexOf(this.Q.level);
        if (i >= 0 && i < LEVELS.length - 1) { setAutoLevel(LEVELS[i + 1]); this.applyQuality(); this.o.onQuality?.(this.Q.level); }
      }
    } else {
      this.slow = 0;
      if (fps >= 57 && this.pr < this.prMax - .01 && (this.good += 1.5) >= (this.upWait || 6)) { this.good = 0; this.setPr(Math.min(this.prMax, this.pr * 1.08)); }
    }
  }
  collideBoats() {
    const B = this.boats;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j];
      if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7) continue;
      const pa = this.hullPts(a), pb = this.hullPts(b);
      for (const p of pa) for (const q of pb) {
        const dx = p[0] - q[0], dz = p[1] - q[1], d = Math.hypot(dx, dz), m = .36 + (a.H.wid + b.H.wid) * .25;
        if (d < m && d > 1e-4) {
          const nx = dx / d, nz = dz / d, push = (m - d) / 2;
          a.x += nx * push; a.z += nz * push; b.x -= nx * push; b.z -= nz * push;
          const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (rv < 0) {
            const imp = -rv * .95 + .4; a.vx += nx * imp; a.vz += nz * imp; b.vx -= nx * imp; b.vz -= nz * imp;
            // ça fait tourner les deux bateaux, plus ou moins selon leur stabilité
            const tq = (dx * (a.vz - b.vz) - dz * (a.vx - b.vx)) * .15; a.w += tq * (1.4 - a.H.stab); b.w -= tq * (1.4 - b.H.stab);
            if (imp > .9) { if (a.player != null || b.player != null) this.sound?.thud(); a.bump = b.bump = Math.min(1, imp / 4);
              const cx = (p[0] + q[0]) / 2, cz = (p[1] + q[1]) / 2; for (let k = 0; k < 8; k++) this.spray.emit(cx, a.y + .2, cz, (this.rand() - .5) * 3, 1 + this.rand() * 2, (this.rand() - .5) * 3, .5); }
          }
        }
      }
    }
  }
  animateBoats(dt) {
    const camP = this.views[0].cam.position;
    for (const b of this.boats) {
      const m = b.mesh, ud = m.userData;
      const near = Math.abs(camP.x - b.x) + Math.abs(camP.z - b.z) < 70;
      if (b.player != null) {
        // la pagaie suit exactement les coups du joueur (tandem : chaque pagayeur suit son siège)
        const seats = b.crew ? [[ud, b.crew[0].st, 0], [ud.crew2, b.crew[1].st, 1]] : [[ud, b.st, 0]];
        for (const [u, S, i] of seats) {
          if (!u) continue;
          const t = S.t < 1 ? S.t : 1, busy = S.side && S.t < 1;
          let ph = b.crew ? (S.ph || 0) : b.phase;
          if (u.single) ph = -Math.PI / 2 + TAU * t;
          else if (S.side) ph = S.side < 0 ? Math.PI * t : Math.PI + Math.PI * t;
          if (b.crew) S.ph = ph; else b.phase = ph;
          const kicking = b.swing && (b.kickSeat || 0) === i;
          u.animate(ph, busy ? 1 : .3, 0, S.side || -1, kicking ? { k: 1 - b.swing, side: b.swingSide } : null);
          if (S.ev) {
            const side = S.ev, s = Math.sin(b.a), c = Math.cos(b.a), fz = .5 + (b.crew ? (i ? -.95 : .95) : 0);
            S.ev = 0;
            if (near) {
              const bx = b.x + c * side * 1.0 + s * fz, bz = b.z - s * side * 1.0 + c * fz;
              for (let k = 0; k < 10; k++) this.spray.emit(bx, b.y + .1, bz, (this.rand() - .5) * 1.4 + b.vx * .3 + c * side * .8, 1 + this.rand() * 1.6, (this.rand() - .5) * 1.4 + b.vz * .3 - s * side * .8, .55);
              this.wakeDrop(bx, bz, .4, 1.1);
              this.sound?.splash(.2, S.rev ? 900 : 1800);
            }
          }
        }
        if (b.crew) b.phase = b.crew[0].st.ph || 0;
      } else {
      const effort = b.inp.fwd > 0 || b.inp.back > 0 ? 1 : Math.abs(b.inp.steer) * .7;
      const rate = (b.sprinting ? 9.5 : 6.8) * (effort > 0 ? 1 : .15) * (ud.single ? .55 : 1) * (this.state === "racing" ? 1 : .2);
      const prev = b.phase;
      b.phase = (b.phase + rate * dt) % TAU;
      ud.animate(b.phase, this.state === "racing" ? Math.max(.2, effort) : .2, b.inp.steer, -1, b.swing ? { k: 1 - b.swing, side: b.swingSide } : null);
      // éclaboussures quand la pale entre dans l'eau
      if (near && effort > .2 && this.state === "racing") {
        const crosses = ud.single ? (prev < Math.PI * .5 && b.phase >= Math.PI * .5) : (Math.sin(prev) * Math.sin(b.phase) < 0);
        if (crosses) {
          const s = Math.sin(b.a), c = Math.cos(b.a), side = ud.single ? -1 : (Math.sin(b.phase) > 0 ? -1 : 1);
          const bx = b.x + c * side * 1.0, bz = b.z - s * side * 1.0;
          for (let k = 0; k < 9; k++) this.spray.emit(bx, b.y + .1, bz, (this.rand() - .5) * 1.4 + b.vx * .3, 1 + this.rand() * 1.6, (this.rand() - .5) * 1.4 + b.vz * .3, .55);
          this.wakeDrop(bx, bz, .4, 1);
        }
      }
      }
      // sillage
      const spd = Math.hypot(b.vx - (b.loc?.tx || 0) * (b.loc?.cur || 0), b.vz - (b.loc?.tz || 0) * (b.loc?.cur || 0));
      b.relSpd = spd;
      // le bateau ressent les sillages des autres : il tangue et roule en franchissant leurs vagues
      let wv = 0;
      if (near) for (const o of this.boats) {
        if (o === b || (o.spdF || 0) < .15) continue;
        const dx = b.x - o.x, dz = b.z - o.z; if (Math.abs(dx) + Math.abs(dz) > 34) continue;
        const os = Math.sin(o.a), oc = Math.cos(o.a), along = -(dx * os + dz * oc); if (along < .5) continue;
        const across = Math.abs(dx * oc - dz * os), arm = .6 + along * .36;
        wv += Math.exp(-(((across - arm) / 1.4) ** 2)) * Math.exp(-along / 20) * Math.min(1.2, o.spdF);
      }
      b.wakeWave = (b.wakeWave || 0) + (Math.min(1.2, wv) - (b.wakeWave || 0)) * Math.min(1, 6 * dt);
      if (near && b.wakeWave > .35 && (b.spdF || 0) > .4 && this.rand() < b.wakeWave * .5) {
        const s = Math.sin(b.a), c = Math.cos(b.a), h = b.H.len / 2 - .2;
        this.spray.emit(b.x + s * h, b.y + .1, b.z + c * h, (this.rand() - .5) * 1.6 + b.vx * .4, .8 + this.rand() * 1.3, (this.rand() - .5) * 1.6 + b.vz * .4, .45);
      }
      if (near && spd > 1.8 && this.rand() < .6) {
        const s = Math.sin(b.a), c = Math.cos(b.a), h = b.H.len / 2;
        this.spray.emit(b.x + s * h + (this.rand() - .5) * .3, b.y + .05, b.z + c * h, (this.rand() - .5) * .8, .5 + this.rand() * .6, (this.rand() - .5) * .8, .35);
      }
      m.position.set(b.x, b.y + (b.lift || 0), b.z);
      m.rotation.y = b.a;
      if (ud.shadow) { const L = b.lift || 0; ud.shadow.position.y = .035 - L; ud.shadow.material.opacity = ud.shadow.userData.baseOpacity * Math.max(.15, 1 - L * .35); const k = 1 + L * .15, bs = ud.shadow.userData.base; ud.shadow.scale.set(bs[0] * k, 1, bs[1] * k); }
      // roulis / tangage : plus le bateau va vite, plus la proue se lève et plus il vibre
      const g = Math.hypot(b.vx, b.vz), f0 = clamp((g - 1.5) / (b.H.vmax * 1.05 - 1.5), 0, 1.5);
      b.spdF = (b.spdF || 0) + (f0 - (b.spdF || 0)) * Math.min(1, 3 * dt);
      const f = Math.min(1.2, b.spdF), foam = b.loc?.foam || 0;
      const S0 = b.crew ? b.crew[0].st : b.st;
      const pulse = b.player != null ? (S0.side && S0.t < 1 ? Math.sin(Math.PI * S0.t) : 0) : (b.inp.fwd ? Math.max(0, Math.sin(b.phase * (ud.single ? 1 : 2))) : 0);
      const side = b.player != null ? (S0.side || 0) : (Math.sin(b.phase) > 0 ? -1 : 1);
      const ww = b.wakeWave || 0;
      const bob = Math.sin(this.t * (2.2 + 4 * f) + b.phase * .3) * (.03 - .012 * f) + .022 * f + foam * Math.sin(this.t * 9 + b.x) * .05 + ww * Math.sin(this.t * 8.5 + b.z * .7) * .07;
      ud.body.rotation.z = (b.stun > 0 ? Math.sin(this.t * 14) * .18 : 0) - b.w * .12 + Math.sin(b.phase * (ud.single ? 1 : 2)) * (.03 + .02 * f) + foam * Math.sin(this.t * 7 + b.z) * .08 + ww * Math.sin(this.t * 6.3 + b.x * .5) * .1;
      ud.body.rotation.x = ww * Math.cos(this.t * 8.5 + b.z * .7) * .06 + Math.sin(this.t * 1.7 + b.x) * .02 - (b.sprinting ? .03 : 0) - .045 * f - .025 * pulse * (.5 + f) + Math.sin(this.t * (7 + 6 * f) + b.z) * .006 * f;
      ud.body.rotation.y = -side * pulse * .035 * (.4 + .6 * f); // le bateau frétille à chaque coup
      ud.body.position.y = bob;
      // sillage en V et gerbes d'étrave à grande vitesse
      if (b.wake && this.wakes) b.wake.visible = false;
      else if (b.wake) {
        const op = clamp((f - .2) * .8, 0, .7) * (b.lift > .3 ? 0 : 1);
        b.wake.visible = op > .01; b.wake.material.opacity = op * (.85 + .15 * Math.sin(this.t * 11 + b.x));
        const k = .7 + .6 * f; b.wake.scale.set(.75 + .5 * f, 1, k); b.wake.position.z = -(b.H.len / 2 + 3.4 * k - .3);
      }
      if (near && f > .55 && this.rand() < (f - .45) * .9) {
        const s = Math.sin(b.a), c = Math.cos(b.a), h = b.H.len / 2 - .25, sd = this.rand() < .5 ? -1 : 1;
        this.spray.emit(b.x + s * h + c * sd * .2, b.y + .08, b.z + c * h - s * sd * .2, c * sd * (1.2 + this.rand()) + b.vx * .5, .9 + this.rand() * 1.2, -s * sd * (1.2 + this.rand()) + b.vz * .5, .4);
      }
    }
  }
  // sillage en V sous chaque bateau (invisible à l'arrêt)
  addSpeedFx() {
    // deux bras d'écume qui s'écartent derrière la poupe, doux et irréguliers
    const c = document.createElement("canvas"); c.width = 128; c.height = 256; const x = c.getContext("2d");
    x.filter = "blur(1.6px)";
    for (let k = 0; k < 2; k++) {
      const sd = k ? 1 : -1;
      for (let i = 0; i < 260; i++) {
        const t = Math.pow(Math.random(), .8), y = 252 - t * 250, cx = 64 + sd * (5 + t * 50) + (Math.random() - .5) * (4 + 16 * t);
        const a = (1 - t * .85) * (.32 + .4 * Math.random());
        x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        x.beginPath(); x.ellipse(cx, y, 1.5 + 4 * t * Math.random() + 1.5, 1.5 + 2 * Math.random(), 0, 0, TAU); x.fill();
      }
    }
    const grd = x.createLinearGradient(0, 256, 0, 0); grd.addColorStop(0, "rgba(255,255,255,.12)"); grd.addColorStop(.6, "rgba(255,255,255,.02)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = grd; x.beginPath(); x.moveTo(58, 256); x.lineTo(70, 256); x.lineTo(108, 0); x.lineTo(20, 0); x.closePath(); x.fill();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(4.2, 6.8).rotateX(-Math.PI / 2);
    for (const b of this.boats) {
      const w = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: this.scene.userData.spray || 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      w.position.y = .04; w.renderOrder = 2; w.visible = false; b.mesh.add(w); b.wake = w;
    }
  }
  // lignes de vitesse sur les bords de l'écran (vitesse de pointe, boost, pouvoir)
  speedLines(v, dt) {
    const cv = v.speedCv; if (!cv) return;
    const b = v.boat, want = Math.min(1, clamp(((b.spdF || 0) - .7) / .45, 0, 1) + (b.boost > 0 ? .55 : 0) + (SPEEDY(b.pow) ? .7 : 0));
    v.slK = (v.slK || 0) + (want - (v.slK || 0)) * Math.min(1, 4 * dt);
    const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    const ctx = cv.getContext("2d");
    if (cv.width !== Math.round(W / 2)) { cv.width = Math.round(W / 2); cv.height = Math.round(H / 2); }
    if (v.slK < .03) { if (v.slOn) { ctx.clearRect(0, 0, cv.width, cv.height); v.slOn = false; } return; }
    v.slOn = true;
    const w = cv.width, h = cv.height, cx = w / 2, cy = h * .45, R = Math.hypot(w, h) / 2;
    ctx.clearRect(0, 0, w, h); ctx.lineCap = "round";
    v.sl ||= Array.from({ length: 36 }, () => ({ a: Math.random() * TAU, r: .35 + Math.random() * .65, l: .06 + Math.random() * .14, s: .7 + Math.random() * .9 }));
    for (const L of v.sl) {
      L.r += dt * 1.6 * L.s * (1 + v.slK);
      if (L.r > 1) { L.r = .35; L.a = Math.random() * TAU; L.l = .06 + Math.random() * .14; L.s = .7 + Math.random() * .9; }
      const r0 = R * (.4 + L.r * .65), r1 = r0 + R * L.l * (1 + v.slK), ca = Math.cos(L.a), sa = Math.sin(L.a);
      const a = v.slK * .42 * Math.min(1, (L.r - .35) * 5) * Math.min(1, (1 - L.r) * 6);
      if (a <= .01) continue;
      ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`; ctx.lineWidth = .8 + L.s;
      ctx.beginPath(); ctx.moveTo(cx + ca * r0, cy + sa * r0); ctx.lineTo(cx + ca * r1, cy + sa * r1); ctx.stroke();
    }
  }
  updateGhost() {
    const g = this.ghost, f = g.data.f, b0 = this.boats[0];
    if (this.state !== "racing") { g.mesh.visible = true; g.mesh.position.set(f[0][0], b0.y, f[0][1]); g.mesh.rotation.y = f[0][2]; return; }
    const k = this.raceT / (g.data.dt || .1), i = Math.floor(k), t = k - i;
    if (i >= f.length - 1) { g.mesh.visible = false; return; }
    g.mesh.visible = true;
    const a = f[i], b = f[i + 1];
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const L = locate(this.C, x, z, g.idx ?? -1); g.idx = L.i;
    g.mesh.position.set(x, L.h, z); g.mesh.rotation.y = a[2] + wrapA(b[2] - a[2]) * t;
    g.mesh.userData.animate(this.t * 6.8, 1);
  }

  render() {
    const r = this.renderer, W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight, one = this.views.length === 1;
    // en POV, on cache la tête du kayakiste (sinon la caméra est dedans)
    const heads = v => { for (const b of this.players) { const ud = b.mesh.userData, me = v.camMode === 3 && v.boat === b;
      for (const m of ud.headParts || []) m.visible = !(me && !v.seat);
      for (const m of ud.crew2?.headParts || []) m.visible = !(me && v.seat); } };
    if (r.shadowMap.enabled) {
      // la zone d'ombres couvre ce que regardent les joueurs, un peu devant eux
      let x = 0, y = 0, z = 0; const R = this.Q.shadowR || 50;
      for (const v of this.views) { v.cam.getWorldDirection(_eye); x += v.cam.position.x + _eye.x * R * .7; y += v.boat.y; z += v.cam.position.z + _eye.z * R * .7; }
      const n = this.views.length; this.world.follow(x / n, y / n, z / n);
      r.shadowMap.needsUpdate = true; // une seule fois par image, même en écran partagé
    }
    const draw = rt => {
      const sx = rt ? rt.width / W : 1, sy = rt ? rt.height / H : 1;
      for (const v of this.views) {
        const { x, y, w, h } = one ? { x: 0, y: 0, w: W, h: H } : v.rect;
        if (rt) { rt.viewport.set(x * sx, y * sy, w * sx, h * sy); rt.scissor.copy(rt.viewport); rt.scissorTest = !one; r.setRenderTarget(rt); }
        else { r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(!one); }
        if (!one) this.boats.forEach(b => { if (b.mesh.userData.label) b.mesh.userData.label.visible = b !== v.boat; });
        heads(v);
        const WU = this.world.water.material.uniforms;
        if (v.wake) { WU.uWake.value = v.wake.tex; WU.uWakeO.value.copy(v.wake.u); WU.uWakeTx.value = 1 / v.wake.n; } else WU.uWakeO.value.w = 0;
        r.render(this.scene, v.cam);
      }
    };
    if (this.post) this.post.render(draw, W * r.getPixelRatio());
    else draw(null);
  }

  // ---------- HUD ----------
  updateHud(dt = 1 / 60) {
    this.hudT = (this.hudT || 0) + 1;
    const order = this.boats.slice().sort((a, b) => (b.finished - a.finished) || (a.finished && b.finished ? a.total - b.total : b.progress - a.progress));
    for (const v of this.views) {
      const b = v.boat, C = this.C;
      const t = this.state === "countdown" ? 0 : (b.finished ? b.time : this.raceT);
      setT(v.q(".hud-time"), fmt(t + (b.finished ? b.pen : 0)));
      const spdRel = Math.hypot(b.vx, b.vz) * 3.6;
      setT(v.q(".h-spd"), String(Math.round(spdRel)));
      setW(v.q(".stam i"), (b.stam * 100).toFixed(0) + "%");
      const S = b.crew ? b.crew[v.seat].st : b.st, on = S.side && S.t < 1;
      if (b.crew) {
        for (let i = 0; i < 2; i++) { const c = b.crew[i].st, el = v.q(".cw-" + i); el?.classList.toggle("on", !!c.side && c.t < .5); }
        const sy = v.q(".sync"); if (sy) { setW(sy.firstChild, ((b.syncLvl || 0) * 100).toFixed(0) + "%"); sy.classList.toggle("hot", (b.syncLvl || 0) > .6); }
      }
      this.speedLines(v, dt);
      v.q(".pk-l").classList.toggle("on", on && S.side > 0); v.q(".pk-r").classList.toggle("on", on && S.side < 0);
      v.q(".pk-l").classList.toggle("next", !on && S.last < 0); v.q(".pk-r").classList.toggle("next", !on && S.last > 0);
      setW(v.q(".rhythm i"), (S.rhythm * 100).toFixed(0) + "%");
      const pw = v.q(".hud-power");
      if (pw) {
        const st = b.pow ? "on" : b.ready ? "ready" : "charge";
        const lab = b.pow ? `${POWERS[b.pow].icon} ${POWERS[b.pow].name}` : b.ready ? `${POWERS[b.ready].icon} ${POWERS[b.ready].name} : ${v.powKey}` : b.stun > 0 ? "💫 Étourdi" : "Super : pagaie en rythme";
        if (pw.dataset.st !== st) { pw.dataset.st = st; pw.className = "hud-power " + st; }
        if (pw.dataset.l !== lab) { pw.dataset.l = lab; pw.lastChild.textContent = lab; }
        setW(pw.firstChild.firstChild, ((b.pow ? Math.max(0, b.powT / POWERS[b.pow].dur) : b.charge) * 100).toFixed(0) + "%");
      }
      // l'aide reste affichée pendant le départ, puis disparaît dès que le joueur a trouvé le rythme
      const hint = v.q(".hud-hint");
      if (hint && !v.hintGone && (this.raceT > 9 || S.rhythm > .6)) { v.hintGone = true; hint.classList.add("gone"); }
      const pos = v.q(".h-pos"); if (pos) setH(pos, `${order.indexOf(b) + 1}<small>/${this.boats.length}</small>`);
      const lap = v.q(".h-lap"); if (lap) setH(lap, `${clamp(b.lap + 1, 1, C.laps)}<small>/${C.laps}</small>`);
      const left = v.q(".h-left"); if (left) { const tot = C.closed ? C.L * C.laps : C.sEnd - C.sStart; setH(left, Math.max(0, Math.round(tot - b.progress)) + "<small> m</small>"); }
      const gates = v.q(".h-gates"); if (gates) setH(gates, `${b.gNext}<small>/${C.gates.length * C.laps}</small>`);
      const pen = v.q(".h-pen"); if (pen) setT(pen, b.pen + " s");
      if (this.hudT % 6 === 0) {
        const brd = v.q(".hud-board");
        if (brd) setH(brd, order.map((o, k) => `<div class="${o === b ? "me" : ""}"><i>${k + 1}</i>${o.name}</div>`).join(""));
      }
      // carte
      if (v.map && v.mapBase && this.hudT % 2 === 0) { // la carte : 30 fois par seconde suffit
        const ctx = v.map.getContext("2d"), d = v.dpr; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, v.map.width, v.map.height); ctx.drawImage(v.mapBase, 0, 0); ctx.setTransform(d, 0, 0, d, 0, 0);
        if (this.ghost?.mesh.visible) { ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(v.T.X(this.ghost.mesh.position.x), v.T.Y(this.ghost.mesh.position.z), 3, 0, 7); ctx.fill(); }
        for (const o of this.boats) { if (o === b) continue; ctx.fillStyle = o.color || "#fff"; ctx.beginPath(); ctx.arc(v.T.X(o.x), v.T.Y(o.z), 3, 0, 7); ctx.fill(); }
        ctx.fillStyle = "#FF7A1A"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(v.T.X(b.x), v.T.Y(b.z), 4.5, 0, 7); ctx.fill(); ctx.stroke();
      }
    }
  }

  // état résumé envoyé à la manette téléphone du joueur p
  status(p = 0) {
    const b = this.players[p] || this.players[0]; if (!b) return null;
    const v = this.views.find(v => v.boat === b), S = b.crew ? b.crew[v?.seat || 0].st : b.st;
    const order = this.boats.slice().sort((a, c) => (c.finished - a.finished) || (a.finished && c.finished ? a.total - c.total : c.progress - a.progress));
    return { s: this.done ? "end" : this.state, kmh: Math.round(Math.hypot(b.vx, b.vz) * 3.6), pl: order.indexOf(b) + 1, n: this.boats.length, rh: +S.rhythm.toFixed(2),
      ch: +(b.charge || 0).toFixed(2), rd: b.ready ? POWERS[b.ready].icon + " " + POWERS[b.ready].name : "", pw: b.pow ? POWERS[b.pow].icon + " " + POWERS[b.pow].name : "",
      side: S.side && S.t < 1 ? S.side : 0, last: S.last || 0, stun: b.stun > 0 ? 1 : 0, cam: v ? CAM_NAMES[v.camMode] : "", fin: b.finished ? 1 : 0, sy: b.crew ? +(b.syncLvl || 0).toFixed(2) : -1, bump: +(b.bump || 0).toFixed(2) };
  }

  // ---------- contrôle ----------
  pause() { this.paused = true; this.sound?.ctx?.suspend?.(); music.muffle(true); }
  resume() { this.paused = false; this.last = performance.now(); this.sound?.resume(); music.muffle(false); }
  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf); clearTimeout(this.endTimer);
    removeEventListener("resize", this.onResize); removeEventListener("keydown", this.onKey);
    this.views.forEach(v => { clearTimeout(v.msgT); clearTimeout(v.subT); });
    this.fauna?.dispose(); this.powers?.dispose(); this.world.dispose(); this.spray.geo.dispose();
    const w0 = this.boats.find(b => b.wake)?.wake; if (w0) { w0.geometry.dispose(); w0.material.map?.dispose(); this.boats.forEach(b => b.wake?.material.dispose()); }
    this.post?.dispose(); this.views.forEach(v => v.wake?.dispose()); this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.renderer.domElement.remove();
    this.sound?.stop(); this.hudRoot.innerHTML = "";
    if (!this.demo) { music.muffle(false); music.play("menu", { intro: false, intensity: .5 }); }
  }
}

// ---------- aperçu 3D d'un bateau (atelier, garage) ----------
export class BoatViewer {
  constructor(el, cfg, opts = {}) {
    this.el = el; this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.snapshot });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); setupRenderer(this.renderer, 1.1);
    this.scene.environment = makeEnv(this.renderer);
    el.innerHTML = ""; el.appendChild(this.renderer.domElement);
    this.cam = new THREE.PerspectiveCamera(32, 1, .1, 100);
    this.scene.add(new THREE.HemisphereLight(0xe6f6ff, 0x2a4a44, 1.1));
    const d = new THREE.DirectionalLight(0xfff4e6, 2.2); d.position.set(3, 5, 4); this.scene.add(d);
    const rim = new THREE.DirectionalLight(0x9fe8ff, 1.2); rim.position.set(-4, 2, -5); this.scene.add(rim);
    const water = new THREE.Mesh(new THREE.CircleGeometry(4.5, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#14606a", roughness: .12, metalness: .2, transparent: true, opacity: .8 }));
    water.position.y = .02; this.scene.add(water);
    if (!opts.snapshot) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(4.42, 4.62, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#9fe8ff", transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.y = .03; this.scene.add(ring);
      const halo = new THREE.Mesh(new THREE.RingGeometry(4.62, 5.6, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#5aa8ff", transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.y = .025; this.scene.add(halo);
    }
    this.rot = opts.angle ?? .7; this.auto = !opts.snapshot; this.t = 0;
    this.set(cfg);
    this.resize(); this.onR = () => this.resize(); addEventListener("resize", this.onR);
    if (!opts.snapshot && window.ResizeObserver) { this.ro = new ResizeObserver(this.onR); this.ro.observe(el); }
    let drag = null;
    el.addEventListener("pointerdown", e => { drag = e.clientX; this.auto = false; });
    addEventListener("pointerup", this.pu = () => drag = null);
    el.addEventListener("pointermove", e => { if (drag != null) { this.rot += (e.clientX - drag) * .01; drag = e.clientX; } });
    if (!opts.snapshot) { const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); }; loop(); } else this.frame();
  }
  set(cfg) {
    if (this.boat) { this.scene.remove(this.boat); this.boat.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
    this.boat = makeBoat(cfg); this.scene.add(this.boat);
    const len = (HULLS[cfg.hull] || HULLS.slalom).len;
    this.dist = 3.2 + len * .95;
  }
  resize() { const w = this.el.clientWidth || 300, h = this.el.clientHeight || 200; this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  frame() {
    this.t += 1 / 60; if (this.auto) this.rot += .004;
    const D = this.dist * Math.max(1, 1.3 / this.cam.aspect);
    this.cam.position.set(Math.sin(this.rot) * D, D * .42, Math.cos(this.rot) * D); this.cam.lookAt(0, .45, 0);
    this.boat.userData.animate(this.t * 3, .8); this.boat.userData.body.position.y = Math.sin(this.t * 2) * .025;
    this.renderer.render(this.scene, this.cam);
  }
  snapshot() { this.frame(); return this.renderer.domElement.toDataURL("image/png"); }
  destroy() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); removeEventListener("resize", this.onR); removeEventListener("pointerup", this.pu); this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.renderer.domElement.remove(); }
}

// Une seule fabrique d'images de bateaux (évite d'ouvrir un contexte WebGL par vignette)
let snapR = null; const snapCache = new Map();
export function boatSnapshot(cfg, w = 480, h = 260) {
  const key = JSON.stringify(cfg) + w + "x" + h;
  if (snapCache.has(key)) return snapCache.get(key);
  if (!snapR) { snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); setupRenderer(snapR, 1.1); }
  snapR.setPixelRatio(1); snapR.setSize(w, h, false);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, w / h, .1, 100);
  scene.environment = makeEnv(snapR);
  scene.add(new THREE.HemisphereLight(0xe6f6ff, 0x2a4a44, 1.1));
  const d = new THREE.DirectionalLight(0xfff4e6, 2.2); d.position.set(3, 5, 4); scene.add(d);
  const rim = new THREE.DirectionalLight(0x9fe8ff, 1.2); rim.position.set(-4, 2, -5); scene.add(rim);
  const boat = makeBoat(cfg); if (boat.userData.shadow) boat.userData.shadow.visible = false; scene.add(boat); boat.userData.animate(1.1, .8);
  const dist = 1.9 + (HULLS[cfg.hull] || HULLS.slalom).len * .7 + (cfg.hull === "sup" ? 1.1 : cfg.hull === "raft" || cfg.hull === "bain" ? .6 : 0);
  const ly = cfg.hull === "sup" ? .8 : .38;
  cam.position.set(Math.sin(.9) * dist, dist * .38 + ly, Math.cos(.9) * dist); cam.lookAt(0, ly, 0);
  snapR.render(scene, cam);
  const url = snapR.domElement.toDataURL("image/png");
  scene.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { x.map?.dispose?.(); x.dispose?.(); }); });
  snapCache.set(key, url);
  return url;
}

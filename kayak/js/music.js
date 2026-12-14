// Musique : un petit studio synthétisé en direct (Web Audio), sans aucun fichier à télécharger.
// Batterie, basse, nappes, arpèges et mélodie sont joués note à note par un séquenceur.
// Chaque ambiance a son thème (menu détente, forêt pop, volcan sombre, lagon tropical) ; la mélodie
// est composée à partir de motifs (phrase A, réponse, pont, retour) pour sonner comme un vrai morceau.
// En course, l'intensité suit la vitesse et la fin de course : de nouvelles pistes entrent en jeu.
const KEY = "kayak-audio";
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;

export const audioPrefs = (() => { try { return { music: .7, sfx: .8, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { music: .7, sfx: .8 }; } })();
export function saveAudio(p) { Object.assign(audioPrefs, p); try { localStorage.setItem(KEY, JSON.stringify(audioPrefs)); } catch { } music.applyVolume(); document.dispatchEvent(new Event("audioprefs")); }

// ---------- thèmes ----------
// prog : accords (une mesure chacun) · bass : fondamentales · scale : gamme de la mélodie (demi-tons depuis root)
const MAJ = [0, 2, 4, 5, 7, 9, 11], PHRY = [0, 1, 3, 5, 7, 8, 10], MIN = [0, 2, 3, 5, 7, 8, 10];
const THEMES = {
  menu: { bpm: 90, swing: .14, root: 72, scale: MAJ, lead: "keys", arp: "keys", bassT: "sub", pad: true,
    prog: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59], [53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 62], [55, 59, 62, 65]],
    bass: [41, 40, 38, 36, 41, 40, 38, 43],
    drums: { kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", shk: "..x...x...x...x." }, soft: true, seed: 11 },
  foret: { gain: 1.3, bpm: 124, swing: 0, root: 67, scale: MAJ, lead: "lead", arp: "pluck", bassT: "pump", pad: true,
    prog: [[55, 59, 62], [54, 57, 62], [55, 59, 64], [55, 60, 64], [55, 59, 62], [54, 57, 62], [55, 59, 64], [57, 62, 66]],
    bass: [43, 38, 40, 36, 43, 38, 40, 38],
    drums: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", hat16: "xxxxxxxxxxxxxxxx" }, seed: 3 },
  lave: { bpm: 136, swing: 0, root: 64, scale: PHRY, lead: "lead", arp: "pluck", bassT: "dist", pad: true, stabs: "x.....x.....x...",
    prog: [[52, 55, 59], [53, 57, 60], [52, 55, 59], [50, 54, 57], [52, 55, 59], [53, 57, 60], [55, 59, 62], [53, 57, 60]],
    bass: [40, 41, 40, 38, 40, 41, 43, 41],
    drums: { kick: "x..x..x...x..x..", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", hat16: "xxxxxxxxxxxxxxxx", tom: true }, seed: 21 },
  tropical: { gain: 1.7, bpm: 104, swing: .06, root: 74, scale: MAJ, lead: "steel", arp: "steel", bassT: "marimba", pad: false,
    prog: [[54, 57, 62], [54, 59, 62], [55, 59, 62], [52, 57, 61], [54, 57, 62], [54, 59, 62], [55, 59, 64], [57, 61, 64]],
    bass: [38, 35, 43, 45, 38, 35, 43, 45],
    drums: { kick: "x...x...x...x...", snare: "...x..x....x..x.", shk: "xxxxxxxxxxxxxxxx", hat: "..x...x...x...x." }, seed: 7 },
  // banquise : lydien cristallin, cloches et nappes
  glace: { gain: 1.4, bpm: 112, swing: 0, root: 69, scale: [0, 2, 4, 6, 7, 9, 11], lead: "keys", arp: "pluck", bassT: "sub", pad: true,
    prog: [[57, 61, 64], [59, 63, 66], [54, 57, 61], [50, 54, 57], [57, 61, 64], [59, 63, 66], [52, 56, 59], [50, 54, 57]],
    bass: [45, 47, 42, 38, 45, 47, 40, 38],
    drums: { kick: "x.......x..x....", snare: "....x.......x...", hat: "..x...x...x...x.", hat16: "xxxxxxxxxxxxxxxx", shk: "x.x.x.x.x.x.x.x." }, seed: 31 },
  // canyon : phrygien dominant, guitare pincée et percussions
  desert: { gain: 1.3, bpm: 116, swing: .05, root: 62, scale: [0, 1, 4, 5, 7, 8, 10], lead: "lead", arp: "pluck", bassT: "pump", pad: true, stabs: "x.....x.........",
    prog: [[50, 54, 57], [51, 55, 58], [50, 54, 57], [48, 51, 55], [50, 54, 57], [51, 55, 58], [55, 58, 62], [50, 54, 57]],
    bass: [38, 39, 38, 36, 38, 39, 43, 38],
    drums: { kick: "x..x....x..x....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", shk: "..x...x...x...x.", tom: true }, seed: 41 },
  // marais de nuit : mineur feutré, piano électrique
  nuit: { gain: 1.5, bpm: 94, swing: .1, root: 62, scale: MIN, lead: "keys", arp: "pluck", bassT: "sub", pad: true,
    prog: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53], [55, 58, 62], [57, 61, 64]],
    bass: [38, 34, 41, 36, 38, 34, 43, 45],
    drums: { kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", hat16: "xxxxxxxxxxxxxxxx", shk: ".x.x.x.x.x.x.x.x" }, seed: 51 },
  // cerisiers : pentatonique, cordes pincées et marimba
  zen: { gain: 1.5, bpm: 100, swing: .04, root: 69, scale: [0, 2, 4, 7, 9], lead: "pluck", arp: "marimba", bassT: "marimba", pad: true,
    prog: [[57, 61, 64], [54, 57, 61], [50, 54, 57], [52, 56, 59], [57, 61, 64], [54, 57, 61], [50, 54, 57], [52, 56, 59]],
    bass: [45, 42, 38, 40, 45, 42, 38, 40],
    drums: { kick: "x.......x..x....", snare: "....x.......x...", hat: "..x...x...x...x.", shk: "x.x.x.x.x.x.x.x." }, seed: 61 },
  // automne : folk-pop chaleureux
  automne: { gain: 1.3, bpm: 118, swing: .05, root: 65, scale: MAJ, lead: "keys", arp: "pluck", bassT: "pump", pad: true,
    prog: [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55], [46, 50, 53], [48, 52, 55]],
    bass: [41, 36, 38, 34, 41, 36, 34, 36],
    drums: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", shk: "x.x.x.x.x.x.x.x." }, seed: 71 },
};
// mélodie composée : 8 mesures, phrase A / réponse / pont / retour
const RHY = [
  [[0, 2], [2, 2], [4, 4], [10, 2], [12, 4]], [[0, 3], [3, 3], [6, 2], [8, 4], [12, 2], [14, 2]],
  [[2, 2], [4, 2], [6, 2], [8, 6], [14, 2]], [[0, 4], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[0, 6], [6, 2], [8, 8]],
];
function compose(T) {
  const r = rng(T.seed * 977 + 5), sc = [];
  for (let o = -12; o <= 24; o += 12) for (const d of T.scale) sc.push(T.root + o + d);
  const lo = T.root - 3, hi = T.root + 14;
  const A = Math.floor(r() * 4), B = (A + 1 + Math.floor(r() * 3)) % 4, plan = [A, A, B, A, A, (A + 2) % 4, B, 4];
  let prev = T.root + 4; const out = [];
  plan.forEach((rh, bar) => {
    const ch = T.prog[bar].map(n => { while (n < lo) n += 12; return n; });
    const tones = []; for (const n of ch) for (const o of [-12, 0, 12]) if (n + o >= lo && n + o <= hi) tones.push(n + o);
    const notes = RHY[rh].map(([s, len], k) => {
      let n;
      if (s % 4 === 0 || k === RHY[rh].length - 1) n = tones.reduce((a, b) => Math.abs(b - prev) < Math.abs(a - prev) || (Math.abs(b - prev) === Math.abs(a - prev) && r() < .5) ? b : a, tones[0]);
      else { const i = sc.indexOf(sc.reduce((a, b) => Math.abs(b - prev) < Math.abs(a - prev) ? b : a)), d = r() < .5 ? -1 : 1; n = sc[Math.max(0, Math.min(sc.length - 1, i + d * (1 + (r() < .25 ? 1 : 0))))]; }
      n = Math.max(lo, Math.min(hi, n)); prev = n; return [s, len, n];
    });
    if (bar === 7) notes[notes.length - 1][2] = T.root; // la phrase se pose sur la tonique
    out.push(notes);
  });
  return out;
}

class Music {
  constructor() { this.ctx = null; this.theme = null; this.I = .5; this.Iw = .5; this.on = false; }
  ensure() {
    if (this.ctx) return true;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" }); } catch { return false; }
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -16; this.comp.ratio.value = 3.5; this.comp.attack.value = .01; this.comp.release.value = .2;
    this.muf = c.createBiquadFilter(); this.muf.type = "lowpass"; this.muf.frequency.value = 20000; this.muf.Q.value = .5;
    this.bus = c.createGain(); this.bus.connect(this.muf).connect(this.comp).connect(this.out).connect(c.destination);
    // réverbération (salle générée) et écho rythmique
    const len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; this.revIn = c.createGain(); this.revIn.gain.value = .3; this.revIn.connect(this.rev).connect(this.bus);
    this.dly = c.createDelay(1); this.dlyFb = c.createGain(); this.dlyFb.gain.value = .32; const dl = c.createBiquadFilter(); dl.type = "lowpass"; dl.frequency.value = 2800;
    this.dlyIn = c.createGain(); this.dlyIn.connect(this.dly); this.dly.connect(dl).connect(this.dlyFb).connect(this.dly); dl.connect(this.bus);
    // « pompe » : la basse et les nappes s'effacent à chaque grosse caisse
    this.duck = c.createGain(); this.duck.connect(this.bus);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noise = nb;
    this.dist = c.createWaveShaper(); const k = 18, cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = (1 + k) * x / (1 + k * Math.abs(x)); } this.dist.curve = cv; this.dist.connect(this.duck);
    document.addEventListener("visibilitychange", () => { if (!this.ctx) return; document.hidden ? this.ctx.suspend() : (this.on && this.ctx.resume()); });
    return true;
  }
  applyVolume() { if (!this.ctx) return; const v = this.on && !audioPrefs.mute ? Math.pow(audioPrefs.music, 1.5) * .9 : 0; this.out.gain.setTargetAtTime(v, this.ctx.currentTime, .25); }
  // démarre (ou change de) thème ; le changement tombe sur une mesure
  play(name, o = {}) {
    if (!this.ensure()) return;
    const T = THEMES[name] || THEMES.menu;
    this.on = true; this.ctx.resume?.(); this.applyVolume();
    if (o.intro != null) this.intro = o.intro;
    if (o.intensity != null) { this.I = o.intensity; this.Iw = o.intensity; }
    if (this.theme === T) return;
    if (!this.theme || !this.timer) { this.setTheme(T); this.next = this.ctx.currentTime + .08; this.step = 0; }
    else this.pending = T;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 25);
  }
  setTheme(T) { this.bus.gain.setTargetAtTime(T.gain || 1, this.ctx.currentTime, .3); this.theme = T; this.mel = T.mel ||= compose(T); this.sp = 60 / T.bpm / 4; this.dly.delayTime.value = this.sp * 3; this.step = 0; }
  intensity(x) { this.Iw = Math.max(0, Math.min(1, x)); }
  muffle(on) { if (!this.ctx) return; this.muf.frequency.setTargetAtTime(on ? 600 : 20000, this.ctx.currentTime, .15); }
  stop() { this.on = false; this.applyVolume(); }
  tick() {
    const c = this.ctx; if (!c || c.state !== "running") return;
    this.I += (this.Iw - this.I) * .04;
    while (this.next < c.currentTime + .14) {
      const st = this.step % 16, bar = Math.floor(this.step / 16) % 8;
      if (st === 0 && this.pending) { this.setTheme(this.pending); this.pending = null; continue; }
      const sw = st % 2 ? this.theme.swing * this.sp : 0;
      this.play16(this.next + sw, st, bar, Math.floor(this.step / 16));
      this.next += this.sp; this.step++;
    }
  }
  play16(t, st, bar, absBar) {
    const T = this.theme, I = this.intro ? .12 : this.I, D = T.drums, on = (p, s = st) => p && p[s] === "x";
    const fill = bar === 7 && st >= 12 && I > .45;
    // batterie
    if (I > .08 && on(D.kick) && !(fill && st > 12)) this.kick(t, T.soft ? .55 : .95);
    if (I > .3 && on(D.snare)) T.soft ? this.snare(t, .28, true) : (T === THEMES.foret ? this.clap(t, .5) : this.snare(t, .55));
    if (fill) (D.tom ? this.tom(t, 180 - (st - 12) * 25, .5) : this.snare(t, .25 + (st - 12) * .08));
    if (I > .2 && on(D.hat)) this.hat(t, T.soft ? .12 : .2, !T.soft && T !== THEMES.lave);
    if (I > .7 && on(D.hat16) && st % 2) this.hat(t, .07, false);
    if (on(D.shk) && I > .15) this.shaker(t, T === THEMES.tropical ? (st % 4 === 2 ? .16 : .08) : .1);
    if (st === 0 && bar === 0 && absBar > 0 && I > .55 && !T.soft) this.crash(t, .3);
    // accords / nappes
    const ch = T.prog[bar], bass = T.bass[bar];
    if (st === 0 && T.pad) this.pad(t, ch, this.sp * 16, T.soft ? .09 : .07 + (this.intro ? .03 : 0));
    if (T === THEMES.menu && (st === 0 || st === 6 || st === 10) && I > .15) this.keysChord(t, ch, st === 0 ? .22 : .14);
    if (T.stabs && on(T.stabs) && I > .45) this.stab(t, ch, .22);
    // basse
    if (I > .12) this.bassLine(t, st, bass, T);
    // arpège (dès que ça accélère)
    if (I > .35 && !this.intro) {
      const fast = I > .6 && T !== THEMES.menu, every = fast ? 1 : 2;
      if (st % every === 0) { const seq = [0, 1, 2, 1, 2, 0, 1, 2], k = (st / every) | 0, n = ch[seq[k % seq.length] % ch.length] + 12; this.voice(T.arp, t, n, this.sp * (fast ? 1.2 : 1.8), T === THEMES.menu ? .07 : .09, -.35 + .7 * ((k % 4) / 3)); }
    }
    // mélodie
    if (I > (T === THEMES.menu ? .25 : .62) && !this.intro) for (const [s, len, n] of this.mel[bar]) if (s === st) this.voice(T.lead, t, n, this.sp * len, T === THEMES.menu ? .16 : .13, 0, true);
  }
  bassLine(t, st, n, T) {
    if (T.bassT === "sub") { if (st === 0 || st === 10) this.bass(t, n, this.sp * (st ? 6 : 10), .5, "sine"); }
    else if (T.bassT === "pump") { if (st % 2 === 0) this.bass(t, st % 4 === 2 ? n + 12 : n, this.sp * 1.6, st % 4 === 2 ? .32 : .42, "sawtooth"); }
    else if (T.bassT === "dist") { if ("x.xx.xx.x.xx.x.x"[st] === "x") this.bass(t, (st === 14 ? n + 12 : n), this.sp * .9, .3, "sawtooth", true); }
    else if (T.bassT === "marimba") { if ("x..x..x.x..x..x."[st] === "x") this.voice("marimba", t, n + 12, this.sp * 3, .3); }
  }
  // ---------- instruments ----------
  env(g, t, a, peak, d, end = .0001) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
  nz(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.start(t, Math.random() * .5); s.stop(t + dur); return s; }
  kick(t, v) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(42, t + .13);
    this.env(g, t, .002, v, .42); o.connect(g).connect(this.bus); o.start(t); o.stop(t + .5);
    const k = this.nz(t, .02), kf = c.createBiquadFilter(), kg = c.createGain(); kf.type = "highpass"; kf.frequency.value = 2500; this.env(kg, t, .001, v * .25, .015); k.connect(kf).connect(kg).connect(this.bus);
    this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(.3, t); this.duck.gain.linearRampToValueAtTime(1, t + .2);
  }
  snare(t, v, soft) {
    const c = this.ctx, n = this.nz(t, .25), f = c.createBiquadFilter(), g = c.createGain(); f.type = soft ? "lowpass" : "bandpass"; f.frequency.value = soft ? 2400 : 1900; f.Q.value = .8;
    this.env(g, t, .002, v, soft ? .16 : .2); n.connect(f).connect(g); g.connect(this.bus); g.connect(this.revIn);
    const o = c.createOscillator(), og = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + .08); this.env(og, t, .002, v * .6, .1); o.connect(og).connect(this.bus); o.start(t); o.stop(t + .15);
  }
  clap(t, v) {
    const c = this.ctx, n = this.nz(t, .3), f = c.createBiquadFilter(), g = c.createGain(); f.type = "bandpass"; f.frequency.value = 1300; f.Q.value = 1.1;
    g.gain.setValueAtTime(.0001, t); for (const d of [0, .011, .022]) { g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(v * .2, t + d + .009); }
    g.gain.setValueAtTime(v * .8, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    n.connect(f).connect(g); g.connect(this.bus); g.connect(this.revIn);
  }
  hat(t, v, open) { const c = this.ctx, n = this.nz(t, open ? .3 : .06), f = c.createBiquadFilter(), g = c.createGain(); f.type = "highpass"; f.frequency.value = 7200; this.env(g, t, .001, v, open ? .22 : .04); n.connect(f).connect(g).connect(this.bus); }
  shaker(t, v) { const c = this.ctx, n = this.nz(t, .08), f = c.createBiquadFilter(), g = c.createGain(); f.type = "bandpass"; f.frequency.value = 6500; f.Q.value = 1.6; this.env(g, t, .012, v, .05); n.connect(f).connect(g).connect(this.bus); }
  crash(t, v) { const c = this.ctx, n = this.nz(t, 1.6), f = c.createBiquadFilter(), g = c.createGain(); f.type = "highpass"; f.frequency.value = 4200; this.env(g, t, .002, v, 1.4); n.connect(f).connect(g); g.connect(this.bus); g.connect(this.revIn); }
  tom(t, fr, v) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(fr, t); o.frequency.exponentialRampToValueAtTime(fr * .6, t + .2); this.env(g, t, .002, v, .25); o.connect(g); g.connect(this.bus); g.connect(this.revIn); o.start(t); o.stop(t + .3); }
  bass(t, n, dur, v, type, dirty) {
    const c = this.ctx, o = c.createOscillator(), s = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), sg = c.createGain();
    o.type = type; o.frequency.value = mtof(n); s.type = "sine"; s.frequency.value = mtof(n - 12);
    f.type = "lowpass"; f.Q.value = dirty ? 4 : 2; f.frequency.setValueAtTime(dirty ? 1600 : 1100, t); f.frequency.exponentialRampToValueAtTime(dirty ? 380 : 240, t + Math.min(dur, .25));
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .006); g.gain.setValueAtTime(v, t + dur * .7); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    sg.gain.value = type === "sine" ? 0 : .5;
    o.connect(f).connect(g); s.connect(sg).connect(g); g.connect(dirty ? this.dist : this.duck);
    for (const x of [o, s]) { x.start(t); x.stop(t + dur + .02); }
  }
  pad(t, notes, dur, v) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(); f.type = "lowpass"; f.frequency.value = this.intro ? 700 : 1500; f.Q.value = .6;
    if (this.intro) f.frequency.exponentialRampToValueAtTime(2600, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * .25); g.gain.setValueAtTime(v, t + dur * .8); g.gain.linearRampToValueAtTime(.0001, t + dur + .3);
    f.connect(g); g.connect(this.duck); g.connect(this.revIn);
    for (const n of notes) for (const det of [-8, 7]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + .35); }
  }
  keysChord(t, ch, v) { ch.forEach((n, i) => this.voice("keys", t + i * .012, n, this.sp * 5, v / ch.length * 1.6, (i - 1.5) * .3)); }
  stab(t, ch, v) {
    const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(700, t + .25);
    this.env(g, t, .004, v, .3); f.connect(g); g.connect(this.bus); g.connect(this.revIn);
    for (const n of [ch[0] - 12, ch[0] - 5, ch[0]]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(n); o.connect(f); o.start(t); o.stop(t + .35); }
  }
  // voix mélodiques : clavier électrique, pluck, lead, steel-drum, marimba
  voice(kind, t, n, dur, v, pan = 0, melody = false) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null, f = n => mtof(n);
    if (p) { p.pan.value = pan; g.connect(p).connect(this.bus); } else g.connect(this.bus);
    const send = (a, b) => { const s1 = c.createGain(); s1.gain.value = a; g.connect(s1).connect(this.revIn); if (b) { const s2 = c.createGain(); s2.gain.value = b; g.connect(s2).connect(this.dlyIn); } };
    const osc = (type, fr, det = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = fr; o.detune.value = det; o.start(t); o.stop(t + dur + 1.2); return o; };
    if (kind === "keys") {
      const a = osc("sine", f(n)), b = osc("sine", f(n) * 2), bg = c.createGain(), m = osc("sine", f(n) * 1), mg = c.createGain();
      mg.gain.setValueAtTime(f(n) * 1.2, t); mg.gain.exponentialRampToValueAtTime(1, t + .4); m.connect(mg).connect(a.frequency);
      bg.gain.value = .18; b.connect(bg).connect(g); a.connect(g);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(v * .35, t + .5); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .9);
      send(.25, melody ? .18 : 0);
    } else if (kind === "pluck") {
      const o = osc("square", f(n)), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 3; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(500, t + .16);
      o.connect(lp).connect(g); this.env(g, t, .003, v, .22); send(.15, .22);
    } else if (kind === "lead") {
      const o1 = osc("sawtooth", f(n), -6), o2 = osc("square", f(n), 6), lp = c.createBiquadFilter(), vib = osc("sine", 5.6), vg = c.createGain();
      vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(7, t + .25); vib.connect(vg); vg.connect(o1.detune); vg.connect(o2.detune);
      lp.type = "lowpass"; lp.frequency.setValueAtTime(1200, t); lp.frequency.exponentialRampToValueAtTime(3400, t + .05); lp.frequency.exponentialRampToValueAtTime(1800, t + dur); lp.Q.value = 1.5;
      const m2 = c.createGain(); m2.gain.value = .5; o1.connect(lp); o2.connect(m2).connect(lp); lp.connect(g);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .015); g.gain.setValueAtTime(v * .85, t + dur * .85); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .12);
      send(.2, .3);
    } else if (kind === "steel") {
      const a = osc("sine", f(n)), b = osc("sine", f(n) * 2), d = osc("sine", f(n) * 3.01), bg = c.createGain(), dg = c.createGain();
      a.frequency.setValueAtTime(f(n) * 1.015, t); a.frequency.exponentialRampToValueAtTime(f(n), t + .05);
      bg.gain.value = .45; dg.gain.value = .18; b.connect(bg).connect(g); d.connect(dg).connect(g); a.connect(g);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(v * .3, t + .18); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(.5, dur) + .3);
      send(.22, melody ? .2 : .1);
    } else if (kind === "marimba") {
      const a = osc("sine", f(n)), b = osc("sine", f(n) * 4), bg = c.createGain(); bg.gain.setValueAtTime(.3, t); bg.gain.exponentialRampToValueAtTime(.001, t + .06);
      b.connect(bg).connect(g); a.connect(g); this.env(g, t, .003, v, .35); g.disconnect(); g.connect(this.duck);
    }
  }
  // ---------- jingles ----------
  stinger(kind) {
    if (!this.ensure() || !this.on) return;
    const c = this.ctx, t = c.currentTime + .03, T = this.theme || THEMES.menu, r = T.root - 12;
    if (kind === "go") { this.intro = false; this.crash(t, .4); this.kick(t, 1); this.stab(t, T.prog[0].map(n => n + 12), .3); }
    else if (kind === "final") { const n = this.nz(t, 1.6), f = c.createBiquadFilter(), g = c.createGain(); f.type = "bandpass"; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(6000, t + 1.5); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + 1.4); g.gain.exponentialRampToValueAtTime(.0001, t + 1.6); n.connect(f).connect(g).connect(this.bus); }
    else if (kind === "win") { [0, 4, 7, 12, 16].forEach((d, i) => this.voice("lead", t + i * .11, r + 12 + d, i === 4 ? .9 : .12, .16, 0, true)); this.crash(t + .44, .35); this.pad(t + .44, [r + 12, r + 16, r + 19, r + 24], 1.6, .1); }
    else if (kind === "lose") { [7, 5, 4, 0].forEach((d, i) => this.voice("keys", t + i * .18, r + 12 + d, i === 3 ? .9 : .2, .2)); }
    else if (kind === "lap") { [12, 19].forEach((d, i) => this.voice("steel", t + i * .09, r + 12 + d, .3, .14)); }
  }
}
export const music = new Music();

// ambiance de course selon le biome
export const themeFor = biome => ({ lave: "lave", tropical: "tropical", banquise: "glace", canyon: "desert", marais: "nuit", sakura: "zen", automne: "automne" })[biome] || "foret";

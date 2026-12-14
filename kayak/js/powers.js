// Combat et bonus : coup de pied (Espace), jauge « Super » qui se charge au rythme, et neuf bonus (E)
// tirés selon le classement : les premiers reçoivent plutôt de quoi se défendre, les derniers de quoi attaquer.
import { THREE } from "./world.js?v=16";
import { pointAtS } from "./course.js?v=16";

const TAU = Math.PI * 2;
// w(f) : poids du tirage, f = 0 en tête de course, 1 en dernière position
export const POWERS = {
  turbo: { name: "Turbo", icon: "🚀", dur: 2.4, v: 1.9, th: 2.6, w: f => 2.2 + f, text: "un coup d'accélérateur" },
  bulle: { name: "Bulle", icon: "🫧", dur: 9, v: 1, th: 1, w: f => .6 + 3 * (1 - f), shield: true, text: "une bulle qui encaisse la prochaine attaque" },
  bouee: { name: "Bouée piège", icon: "🛟", dur: .6, v: 1, th: 1, w: f => .6 + 3 * (1 - f), text: "une bouée à pointes lâchée derrière toi" },
  poisson: { name: "Poisson volant", icon: "🐟", dur: .6, v: 1, th: 1, w: f => .8 + 2.2 * f, text: "un poisson qui bondit sur le rival juste devant" },
  mega: { name: "Méga-pagaie", icon: "🏏", dur: 4, v: 2.2, th: 2.4, w: f => .3 + 2 * f, text: "pagaie géante : tu files et tu écrases tout" },
  bras: { name: "Bras d'acier", icon: "💪", dur: 4.5, v: 2, th: 2.1, auto: true, w: f => .3 + 1.6 * f, text: "des bras immenses qui pagaient tout seuls" },
  tornade: { name: "Tornade", icon: "🌪️", dur: 6, v: 1.15, th: 1.2, w: f => .2 + 1.8 * f, text: "une tornade file devant toi et envoie valser les rivaux" },
  vague: { name: "Vague géante", icon: "🌊", dur: 4.5, v: 1.8, th: 1.7, w: f => .2 + 1.8 * f, text: "tu surfes une vague qui balaie les bateaux autour de toi" },
  // rare : seulement pour la seconde moitié du peloton, jamais deux orages de suite
  orage: { name: "Orage", icon: "⚡", dur: 1.2, v: 1, th: 1, w: f => f > .5 ? (f - .5) * 1.6 : 0, text: "la foudre frappe les deux premiers" },
};
export const SPEEDY = k => !!k && POWERS[k]?.v > 1.3;
const KEYS = Object.keys(POWERS);
const basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));

function starGroup() {
  const g = new THREE.Group(), m = basic("#ffe14d", { fog: false });
  for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(.07, 0), m); const a = k / 4 * TAU; s.position.set(Math.cos(a) * .28, 0, Math.sin(a) * .28); g.add(s); }
  g.position.y = .32; g.visible = false; return g;
}

// bulle de savon : bord irisé, centre presque transparent
function bubbleMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {},
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }",
    fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float f=pow(1.-abs(dot(vN,vV)),2.5); vec3 c=.5+.5*cos(6.28*(f*1.3+vec3(0.,.33,.67))); gl_FragColor=vec4(mix(vec3(.6,.9,1.),c,.6)*(f*.9+.05),1.); }" });
}

export class Powers {
  constructor(race) {
    this.R = race; this.scene = race.scene; this.t = 0;
    this.group = new THREE.Group(); this.scene.add(this.group);
    const bi = race.C.def?.biome;
    this.tint = { lave: "#6b4a3e", tropical: "#e9dcb0", canyon: "#d29a6a", banquise: "#eef6ff", marais: "#6a7a6a", automne: "#d9a060", sakura: "#f4c8d8" }[bi] || "#c9d3d6";
    this.waveTint = { lave: "#ff8a2a", tropical: "#5fe0e6", canyon: "#6fc8b0", banquise: "#bfeaff", marais: "#5f9a7a" }[bi] || "#8fd6dc";
    for (const b of race.boats) {
      Object.assign(b, { charge: 0, ready: null, pow: null, powT: 0, stun: 0, hitCd: 0, swing: 0, aiPowT: 1 + Math.random() * 2 });
      const ud = b.mesh.userData;
      if (ud.head) { b.stars = starGroup(); ud.head.add(b.stars); }
    }
    this.tornados = []; this.bolts = []; this.waves = new Map(); this.traps = []; this.fish = []; this.bubbles = new Map(); this.trapN = 0; this.stormCd = 12;
  }

  // ---------- jauge ----------
  // appelé à chaque nouveau coup de pagaie d'un joueur
  // (k : part du coup en tandem, chaque pagayeur charge la jauge commune)
  onStroke(b, alt, rhythm, k = 1) {
    if (b.pow || b.ready || this.R.puppet) return;
    if (alt && rhythm > .35) b.charge = Math.min(1, b.charge + (.03 + .06 * rhythm) * (k < 1 ? .62 : 1));
    if (b.charge >= 1) this.grant(b);
  }
  // tirage pondéré par la place actuelle
  grant(b) {
    if (this.R.puppet) return;
    const R = this.R, list = R.boats.filter(o => !o.finished || o === b), n = list.length;
    const place = list.filter(o => o !== b && (o.finished || (o.progress || 0) > (b.progress || 0))).length, f = n > 1 ? place / (n - 1) : .5;
    const stormBusy = this.stormCd > 0 || R.boats.some(o => o.ready === "orage" || o.pow === "orage");
    const ws = KEYS.map(k => k === "orage" && stormBusy ? 0 : Math.max(0, POWERS[k].w(f)));
    let x = R.rand() * ws.reduce((a, c) => a + c, 0), k = 0; while (k < KEYS.length - 1 && (x -= ws[k]) > 0) k++;
    b.charge = 1; b.ready = KEYS[k];
    if (b.ready === "orage") this.stormCd = 40;
    if (b.player != null) { const P = POWERS[b.ready]; this.say(b, `${P.icon} ${P.name} prêt !`, "green", 1.6); R.sound?.beep(880, .1, .15); setTimeout(() => R.sound?.beep(1175, .14, .15), 100); }
  }
  // la bulle encaisse une attaque à la place du bateau
  guard(o) {
    if (o.pow !== "bulle" || this.R.puppet) return false;
    this.end(o); o.bump = 1;
    for (let n = 0; n < 18; n++) this.R.spray.emit(o.x, o.y + .8, o.z, (this.R.rand() - .5) * 4, 1 + this.R.rand() * 2, (this.R.rand() - .5) * 4, .5);
    this.say(o, "🫧 La bulle t'a protégé !", "green"); this.R.sound?.beep(1320, .08, .12);
    return true;
  }
  mods(b) {
    const P = b.pow && POWERS[b.pow];
    return { v: P ? P.v : 1, th: P ? P.th : 1, auto: !!P?.auto, stun: b.stun > 0 };
  }
  say(b, text, cls = "orange", dur = 1.3) { if (b.player == null || this.R.puppet) return; const v = this.R.views.find(v => v.boat === b); if (v) this.R.sub(v, text, cls, dur); }

  // ---------- coup de pied (Espace) ----------
  tryHit(b) {
    const R = this.R;
    if (R.puppet || b.hitCd > 0 || b.stun > 0 || R.state !== "racing" || b.finished) return false;
    b.hitCd = 1.1; b.swing = 1;
    let tgt = null, bd = 3.2;
    for (const o of R.boats) { if (o === b || o.finished) continue; const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < bd) { bd = d; tgt = o; } }
    // le pied part du côté de la cible
    const s = Math.sin(b.a), c = Math.cos(b.a);
    b.swingSide = tgt ? (((tgt.x - b.x) * c - (tgt.z - b.z) * s) > 0 ? 1 : -1) : (R.rand() < .5 ? 1 : -1);
    R.sound?.splash(.15, 2600);
    if (!tgt) return false;
    const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
    R.sound?.thud(); R.sound?.beep(260, .08, .2);
    for (let k = 0; k < 14; k++) R.spray.emit(tgt.x, tgt.y + .6, tgt.z, (R.rand() - .5) * 3, 1 + R.rand() * 2, (R.rand() - .5) * 3, .5);
    if (R.rand() < .5) {
      this.stunBoat(tgt, 1);
      this.say(b, "Coup de pied : étourdi ! 💫", "green"); this.say(tgt, "Coup de pied : étourdi !", "red");
    } else {
      this.knock(tgt, nx, nz, 6.5, 3.5);
      this.say(b, "Coup de pied : dégagé ! 💥", "green"); this.say(tgt, "Coup de pied : dégagé !", "red");
    }
    return true;
  }
  stunBoat(o, sec) { if (this.R.puppet || this.guard(o)) return; o.stun = Math.max(o.stun, sec); o.w += (this.R.rand() < .5 ? -1 : 1) * 4; o.vx *= .5; o.vz *= .5; o.bump = 1; }
  knock(o, nx, nz, force, lift) {
    if (this.R.puppet || this.guard(o)) return;
    const vn = o.vx * nx + o.vz * nz; if (vn < 0) { o.vx -= nx * vn; o.vz -= nz * vn; }
    o.vx += nx * force; o.vz += nz * force; o.w += (this.R.rand() - .5) * 6; o.bump = 1;
    if (lift) o.liftV = Math.max(o.liftV || 0, lift);
    if (o.player != null) this.R.sound?.thud();
  }

  // ---------- super-pouvoirs (E) ----------
  use(b) {
    const R = this.R;
    if (R.puppet || !b.ready || b.pow || R.state !== "racing" || b.finished) return false;
    const key = b.ready, P = POWERS[key];
    b.ready = null; b.charge = 0; b.pow = key; b.powT = P.dur;
    if (b.player != null) { this.say(b, `${P.icon} ${P.name} !`, "orange", 1.6); [523, 659, 784, 1046].forEach((f, k) => setTimeout(() => R.sound?.beep(f, .12, .16), k * 70)); }
    else R.players.forEach(p => { if (Math.hypot(p.x - b.x, p.z - b.z) < 45) this.say(p, `${b.name} : ${P.icon} ${P.name} !`, "red", 1.4); });
    if (P.v > 1.5) { const s = Math.sin(b.a), c = Math.cos(b.a); b.vx += s * 7; b.vz += c * 7; b.boost = Math.max(b.boost || 0, .6); } // départ canon
    this.fxStart(b, key);
    return true;
  }
  // effets visibles d'un pouvoir (l'invité du Duo en ligne les rejoue sans toucher à la physique)
  fxStart(b, key) {
    if (key === "tornade") this.spawnTornado(b);
    if (key === "orage") this.storm(b);
    if (key === "vague") this.spawnWave(b);
    if (key === "bouee") this.dropTrap(b);
    if (key === "poisson") this.throwFish(b);
    if (key === "turbo") { this.R.sound?.splash(.4, 900); }
    if (this.R.puppet && b.player != null) this.R.sound?.beep(784, .12, .14);
  }
  end(b) {
    const ud = b.mesh.userData;
    for (const u of [ud, ud.crew2]) { if (!u) continue; u.blades?.forEach(x => x.scale.setScalar(1)); u.paddle?.scale.set(1, 1, 1); }
    if (b.pow === "vague") { const w = this.waves.get(b); if (w) { this.group.remove(w); w.geometry.dispose(); this.waves.delete(b); } }
    const bu = this.bubbles.get(b); if (bu) bu.visible = false;
    b.pow = null; b.powT = 0;
  }

  spawnTornado(b) {
    const g = new THREE.Group(), m1 = basic(this.tint, { transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }), m2 = basic("#ffffff", { transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide });
    for (let k = 0; k < 5; k++) {
      const geo = new THREE.CylinderGeometry(.9 + k * .55, .35 + k * .45, 2.2, 14, 1, true);
      const ring = new THREE.Mesh(geo, k % 2 ? m2 : m1); ring.position.y = 1 + k * 1.9; g.add(ring);
    }
    this.group.add(g);
    const s0 = (b.loc?.s || 0) + 7;
    this.tornados.push({ owner: b, g, s: s0, u: 0, t: 6, hit: new Set() });
  }
  // la foudre frappe au plus les deux bateaux de tête (devant soi), moins longtemps qu'avant
  storm(b) {
    const R = this.R;
    this.stormCd = Math.max(this.stormCd, 40);
    let victims = R.boats.filter(o => o !== b && !o.finished && (o.progress || 0) > (b.progress || 0)).sort((x, y) => (y.progress || 0) - (x.progress || 0)).slice(0, 2);
    if (!victims.length) victims = R.boats.filter(o => o !== b && !o.finished).sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z)).slice(0, 1);
    victims.forEach((o, k) => setTimeout(() => {
      if (!R.boats.includes(o) || R.dead) return;
      this.bolt(o.x, o.y, o.z);
      if (this.guard(o)) return;
      this.stunBoat(o, .9); if (!R.puppet) { o.vx *= .55; o.vz *= .55; }
      this.say(o, "⚡ Foudroyé !", "red");
      for (let n = 0; n < 24; n++) R.spray.emit(o.x, o.y + .5, o.z, (R.rand() - .5) * 5, 1 + R.rand() * 3, (R.rand() - .5) * 5, .5);
    }, 150 + k * 220));
    R.sound?.splash(.7, 180);
    if (b.player != null) this.say(b, `⚡ Orage : ${victims.length} rival${victims.length > 1 ? "s" : ""} foudroyé${victims.length > 1 ? "s" : ""} !`, "green", 1.8);
  }
  // ---------- bouée piège ----------
  dropTrap(b) {
    const s = Math.sin(b.a), c = Math.cos(b.a), g = new THREE.Group();
    const red = new THREE.MeshLambertMaterial({ color: "#e8402a" }), white = new THREE.MeshLambertMaterial({ color: "#f4f1ea" }), dark = new THREE.MeshLambertMaterial({ color: "#2a2f33" });
    for (let k = 0; k < 4; k++) { const seg = new THREE.Mesh(new THREE.TorusGeometry(.55, .2, 8, 8, TAU / 4), k % 2 ? white : red); seg.rotation.set(-Math.PI / 2, 0, k * TAU / 4); g.add(seg); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, sp = new THREE.Mesh(new THREE.ConeGeometry(.07, .35, 5), dark); sp.position.set(Math.cos(a) * .75, .05, Math.sin(a) * .75); sp.rotation.set(0, 0, 0); sp.rotation.z = -Math.cos(a) * Math.PI / 2; sp.rotation.x = Math.sin(a) * Math.PI / 2; g.add(sp); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, .6, .3) })); lamp.position.y = .3; g.add(lamp);
    const x = b.x - s * 3.2, z = b.z - c * 3.2;
    g.position.set(x, b.y + .05, z); this.group.add(g);
    this.traps.push({ id: this.trapN++, g, lamp, x, z, y0: b.y + .05, owner: b, t: 28, arm: 1.2 });
    if (b.player != null) this.say(b, "🛟 Bouée piège posée !", "green");
  }
  removeTrap(i) { const T = this.traps[i]; if (!T) return; this.group.remove(T.g); T.g.traverse(o => o.geometry?.dispose?.()); this.traps.splice(i, 1); }
  netTrap(id) { const i = this.traps.findIndex(T => T.id === id); if (i >= 0) this.removeTrap(i); }
  // ---------- poisson volant : bondit de vague en vague jusqu'au rival juste devant ----------
  throwFish(b) {
    const R = this.R;
    const ahead = R.boats.filter(o => o !== b && !o.finished && (o.progress || 0) > (b.progress || 0)).sort((x, y) => x.progress - y.progress)[0]
      || R.boats.filter(o => o !== b && !o.finished).sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z))[0];
    if (!ahead) return;
    const g = new THREE.Group(), silver = new THREE.MeshLambertMaterial({ color: "#9fc3d6" }), blue = new THREE.MeshLambertMaterial({ color: "#2f6fa8" });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), silver); body.scale.set(.8, .9, 2.2); g.add(body);
    const back = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), blue); back.scale.set(.6, .5, 2); back.position.y = .08; g.add(back);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(.22, .35, 4), blue); tail.rotation.x = -Math.PI / 2; tail.scale.set(1, .25, 1); tail.position.z = -.55; g.add(tail);
    for (const sx of [-1, 1]) { const fin = new THREE.Mesh(new THREE.PlaneGeometry(.7, .25), new THREE.MeshLambertMaterial({ color: "#cfe8f5", side: THREE.DoubleSide, transparent: true, opacity: .85 })); fin.position.set(sx * .4, .05, .1); fin.rotation.set(-Math.PI / 2, 0, sx * .3); g.add(fin); }
    g.position.set(b.x, b.y + .8, b.z); this.group.add(g);
    this.fish.push({ g, owner: b, tgt: ahead, x: b.x, z: b.z, t: 0, life: 6 });
    if (b.player != null) this.say(b, `🐟 Poisson volant sur ${ahead.name || "le rival"} !`, "green");
    if (ahead.player != null) this.say(ahead, "🐟 Un poisson volant arrive !", "red", 1.2);
  }
  bolt(x, y, z) {
    const R = this.R, g = new THREE.Group(), m = basic("#f4fbff", { fog: false }), glow = basic("#8fd0ff", { transparent: true, opacity: .45, fog: false, depthWrite: false });
    let px = x + (R.rand() - .5) * 6, py = y + 45, pz = z + (R.rand() - .5) * 6;
    for (let k = 1; k <= 7; k++) {
      const f = k / 7, nx = x + (k < 7 ? (R.rand() - .5) * 3 * (1 - f) : 0), ny = y + 45 * (1 - f) + .3, nz = z + (k < 7 ? (R.rand() - .5) * 3 * (1 - f) : 0);
      const a = new THREE.Vector3(px, py, pz), bb = new THREE.Vector3(nx, ny, nz), len = a.distanceTo(bb);
      for (const [mat, r] of [[m, .09], [glow, .35]]) { const seg = new THREE.Mesh(new THREE.BoxGeometry(r, r, len), mat); seg.position.copy(a).add(bb).multiplyScalar(.5); seg.lookAt(bb); g.add(seg); }
      px = nx; py = ny; pz = nz;
    }
    this.group.add(g); this.bolts.push({ g, t: .35 });
    R.sound?.thud();
  }
  spawnWave(b) {
    // une vague qui s'enroule derrière le bateau
    const geo = new THREE.CylinderGeometry(1.4, 1.4, 7, 18, 1, true, Math.PI * .15, Math.PI * 1.1);
    geo.rotateZ(Math.PI / 2);
    const w = new THREE.Mesh(geo, basic(this.waveTint, { transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
    this.group.add(w); this.waves.set(b, w);
  }

  // ---------- IA ----------
  aiThink(b) {
    const R = this.R;
    if (R.puppet || R.state !== "racing" || b.finished || b.stun > 0) return;
    if (b.ready) { b.aiPowT -= 1 / 60; const hold = b.ready === "bulle" && b.aiPowT > -6 && !R.boats.some(o => o !== b && (o.pow === "tornade" || o.pow === "vague" || o.ready === "orage")); if (b.aiPowT <= 0 && !hold) { this.use(b); b.aiPowT = (2 + R.rand() * 4) * (1.25 - .75 * (R.diff?.smart ?? .5)); } }
    if (b.hitCd <= 0 && R.rand() < .006 + .014 * (R.diff?.smart ?? .5)) {
      const near = R.boats.some(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < 3);
      if (near) this.tryHit(b); else b.hitCd = .3;
    }
  }

  // ---------- chaque image ----------
  update(dt) {
    const R = this.R, t = this.t += dt;
    if (R.state === "racing") this.stormCd -= dt;
    for (const b of R.boats) {
      // bulle : enveloppe irisée tant que le bonus dure
      let bu = this.bubbles.get(b);
      if (b.pow === "bulle") {
        if (!bu) { bu = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), bubbleMat()); bu.renderOrder = 4; this.group.add(bu); this.bubbles.set(b, bu); }
        const L = (b.H?.len || 3.5) * .62; bu.visible = true; bu.position.set(b.x, b.y + .55, b.z); bu.rotation.y = b.a; bu.scale.set(1.25, 1.05 + Math.sin(t * 5) * .04, Math.max(1.6, L));
        if (b.powT < 1.5) bu.visible = Math.sin(t * 30) > 0;
      } else if (bu) bu.visible = false;
      if (b.hitCd > 0) b.hitCd -= dt;
      if (b.swing > 0) b.swing = Math.max(0, b.swing - dt / .6);
      if (b.stun > 0) { b.stun -= dt; }
      if (b.stars) { b.stars.visible = b.stun > 0; if (b.stun > 0) b.stars.rotation.y += dt * 8; }
      // l'IA charge sa jauge en pagayant
      if (b.ai && !b.pow && !b.ready && R.state === "racing" && !R.demo && !R.puppet) { b.charge += dt * .042 * (.75 + .45 * (R.diff?.smart ?? .5)); if (b.charge >= 1) this.grant(b); }
      if (!b.pow) continue;
      b.powT = R.puppet ? Math.max(0, b.powT - dt) : b.powT - dt;
      const ud = b.mesh.userData, k = Math.min(1, (POWERS[b.pow].dur - b.powT) * 4, b.powT * 4); // apparition / disparition en douceur
      for (const u of [ud, ud.crew2]) {
        if (!u) continue;
        if (b.pow === "mega") u.blades?.forEach(x => x.scale.setScalar(1 + 2.4 * k));
        if (b.pow === "bras") u.paddle?.scale.set(1 + 1.4 * k, 1, 1);
      }
      if (b.pow === "turbo") { const s = Math.sin(b.a), c = Math.cos(b.a); for (let n = 0; n < 2; n++) R.spray.emit(b.x - s * 1.9 + (R.rand() - .5) * .6, b.y + .15, b.z - c * 1.9 + (R.rand() - .5) * .6, -s * 5 + (R.rand() - .5), 1 + R.rand() * 1.5, -c * 5 + (R.rand() - .5), .5); }
      if (b.pow === "mega" || b.pow === "bras" || b.pow === "vague") {
        // traînée d'écume et bateaux balayés sur le passage
        const s = Math.sin(b.a), c = Math.cos(b.a);
        if (R.rand() < .9) R.spray.emit(b.x - s * 1.8 + (R.rand() - .5), b.y + .2, b.z - c * 1.8, -s * 3 + (R.rand() - .5) * 2, 1.5 + R.rand() * 2, -c * 3 + (R.rand() - .5) * 2, .6);
        const reach = b.pow === "vague" ? 5 : b.pow === "mega" ? 2.6 : 3;
        if (!R.puppet) for (const o of R.boats) {
          if (o === b || (o.sweptT || 0) > t) continue;
          const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz);
          if (d < reach) { o.sweptT = t + 1.2; this.knock(o, dx / (d || 1), dz / (d || 1), 5, b.pow === "vague" ? 3 : 2); if (b.pow === "vague") this.stunBoat(o, .6); this.say(o, b.pow === "vague" ? "🌊 Emporté par la vague !" : "💥 Balayé !", "red"); }
        }
      }
      if (b.pow === "vague") {
        const w = this.waves.get(b);
        if (w) { const s = Math.sin(b.a), c = Math.cos(b.a); w.position.set(b.x - s * 2.6, b.y + .9 + Math.sin(t * 6) * .08, b.z - c * 2.6); w.rotation.y = b.a; w.scale.setScalar(Math.max(.05, k)); }
      }
      if (b.powT <= 0 && !R.puppet) this.end(b); // chez l'invité, c'est l'hôte qui dit quand le pouvoir s'arrête
    }
    // tornades
    for (let i = this.tornados.length - 1; i >= 0; i--) {
      const T = this.tornados[i], o = T.owner, C = R.C;
      T.t -= dt;
      const spd = Math.max(11, Math.hypot(o.vx, o.vz) * 1.15);
      T.s += spd * dt; if (C.closed) T.s %= C.L;
      T.u = Math.sin(t * 1.3 + i) * .35;
      const p = pointAtS(C, T.s, T.u * C.w[pointAtS(C, T.s).i]);
      T.g.position.set(p.x, p.h, p.z);
      T.g.children.forEach((r, k) => { r.rotation.y += dt * (6 + k * 1.5); r.position.x = Math.sin(t * 3 + k) * .25 * k; r.position.z = Math.cos(t * 2.6 + k) * .25 * k; });
      for (let n = 0; n < 3; n++) { const a = R.rand() * TAU, rr = .6 + R.rand() * 2.5, hh = R.rand() * 8; R.spray.emit(p.x + Math.cos(a) * rr, p.h + hh, p.z + Math.sin(a) * rr, -Math.sin(a) * 6, 2, Math.cos(a) * 6, .4); }
      const fade = Math.min(1, T.t * 2); T.g.scale.set(fade, Math.max(.05, fade), fade);
      for (const b of R.boats) {
        if (b === o || T.hit.has(b) || R.puppet) continue;
        if (Math.hypot(b.x - p.x, b.z - p.z) < 4.5) {
          T.hit.add(b); if (this.guard(b)) continue; this.stunBoat(b, 1.3); b.vx *= .15; b.vz *= .15; b.w = 14; b.liftV = 6;
          this.say(b, "🌪️ Pris dans la tornade !", "red");
          if (o.player != null) this.say(o, `🌪️ ${b.name || "Rival"} s'envole !`, "green");
        }
      }
      if (T.t <= 0) { this.group.remove(T.g); T.g.traverse(x => x.geometry?.dispose?.()); this.tornados.splice(i, 1); }
    }
    // bouées pièges
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const T = this.traps[i]; T.t -= dt; T.arm -= dt;
      T.g.rotation.y += dt * .6; T.g.position.y = T.y0 + Math.sin(t * 2.4 + T.id) * .06;
      T.lamp.visible = Math.sin(t * 8) > 0;
      if (!R.puppet) for (const o of R.boats) {
        if (o.finished || (o === T.owner && T.arm > 0)) continue;
        if (Math.hypot(o.x - T.x, o.z - T.z) < 1.7) {
          for (let n = 0; n < 20; n++) R.spray.emit(T.x, T.g.position.y + .4, T.z, (R.rand() - .5) * 5, 1 + R.rand() * 3, (R.rand() - .5) * 5, .5);
          R.sound?.thud();
          if (!this.guard(o)) { this.stunBoat(o, 1.1); o.vx *= .4; o.vz *= .4; this.say(o, "🛟 Bouée piège !", "red"); if (T.owner.player != null && T.owner !== o) this.say(T.owner, `🛟 ${o.name || "Un rival"} est tombé dans ta bouée !`, "green"); }
          R.netFx?.({ k: "trap", i: T.id }); this.removeTrap(i); T.t = -1; break;
        }
      }
      if (T.t <= 0 && this.traps[i] === T) this.removeTrap(i);
    }
    // poissons volants
    for (let i = this.fish.length - 1; i >= 0; i--) {
      const F = this.fish[i], o = F.tgt; F.t += dt; F.life -= dt;
      const dx = o.x - F.x, dz = o.z - F.z, d = Math.hypot(dx, dz), sp = Math.max(24, Math.hypot(o.vx, o.vz) + 14);
      const st = Math.min(d, sp * dt); F.x += dx / (d || 1) * st; F.z += dz / (d || 1) * st;
      const hop = Math.abs(Math.sin(F.t * 5)) * 2.2 * Math.min(1, d / 6);
      F.g.position.set(F.x, o.y + .5 + hop, F.z); F.g.rotation.set(-Math.cos(F.t * 5) * .6 * Math.sign(Math.sin(F.t * 5)), Math.atan2(dx, dz), 0);
      if (Math.sin(F.t * 5) * Math.sin((F.t - dt) * 5) < 0) for (let n = 0; n < 6; n++) R.spray.emit(F.x, o.y + .2, F.z, (R.rand() - .5) * 2, 1 + R.rand(), (R.rand() - .5) * 2, .35);
      if (d < 1.2 || F.life <= 0 || o.finished) {
        if (d < 1.2) {
          for (let n = 0; n < 16; n++) R.spray.emit(o.x, o.y + .6, o.z, (R.rand() - .5) * 4, 1 + R.rand() * 2, (R.rand() - .5) * 4, .45);
          R.sound?.splash(.4, 1800);
          if (!R.puppet && !this.guard(o)) { this.stunBoat(o, 1.2); o.vx *= .5; o.vz *= .5; this.say(o, "🐟 Giflé par un poisson volant !", "red"); if (F.owner.player != null) this.say(F.owner, `🐟 Touché : ${o.name || "rival"} !`, "green"); }
        }
        this.group.remove(F.g); F.g.traverse(x => x.geometry?.dispose?.()); this.fish.splice(i, 1);
      }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const B = this.bolts[i]; B.t -= dt; B.g.visible = Math.sin(B.t * 90) > -.3;
      if (B.t <= 0) { this.group.remove(B.g); B.g.traverse(x => x.geometry?.dispose?.()); this.bolts.splice(i, 1); }
    }
  }

  dispose() {
    this.group.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.scene.remove(this.group);
  }
}

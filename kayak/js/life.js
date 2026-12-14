// Vie du parcours : bêtes, geysers, bombes volcaniques et veines de courant (boost).
// Chaque biome a ses habitants : grenouilles et poissons en forêt, crocodiles et dauphins
// sous les tropiques, geysers de lave et bombes volcaniques sur la rivière de lave.
import { THREE } from "./world.js?v=15";
import { pointAtS, rng } from "./course.js?v=15";

const TAU = Math.PI * 2;
const lam = c => new THREE.MeshLambertMaterial({ color: c });
const basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
const ease = t => t * t * (3 - 2 * t);

// ---------- modèles ----------
function frogMesh(color) {
  const g = new THREE.Group(), m = lam(color);
  const body = new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8), m); body.scale.set(1, .7, 1.25); body.position.y = .1; g.add(body);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), lam("#f4f1d0")); eye.position.set(sx * .09, .2, .12); g.add(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 5), basic("#111")); pup.position.set(sx * .1, .22, .17); g.add(pup);
    const leg = new THREE.Mesh(new THREE.SphereGeometry(.08, 6, 5), m); leg.scale.set(.8, .6, 1.4); leg.position.set(sx * .15, .06, -.1); g.add(leg);
  }
  return g;
}
function lilyPad() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(.55, 16, .3, TAU - .6), lam("#3f8f3a"));
  m.rotation.x = -Math.PI / 2; return m;
}
function crocMesh() {
  const g = new THREE.Group(); g.rotation.order = "YXZ";
  const skin = lam("#3e5a2b"), belly = lam("#7d8a4a");
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skin); body.scale.set(.4, .2, 1.25); g.add(body);
  for (let k = 0; k < 7; k++) for (const sx of [-1, 1]) { const sc = new THREE.Mesh(new THREE.ConeGeometry(.06, .13, 4), lam("#2f4720")); sc.position.set(sx * .13, .17 - Math.abs(k - 3) * .012, .9 - k * .3); g.add(sc); }
  const head = new THREE.Group(); head.position.z = 1.1; g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), skin); skull.scale.set(.26, .14, .3); skull.position.set(0, .04, .05); head.add(skull);
  const lower = new THREE.Mesh(new THREE.BoxGeometry(.36, .09, 1), belly); lower.position.set(0, -.06, .5); head.add(lower);
  const jaw = new THREE.Group(); jaw.position.set(0, -.02, 0); head.add(jaw);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(.44, .16, 1.02), skin); upper.position.set(0, .06, .5); jaw.add(upper);
  for (let k = 0; k < 5; k++) for (const sx of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(.025, .07, 4), lam("#f2ecd6")); t.rotation.x = Math.PI; t.position.set(sx * .19, -.04, .2 + k * .17); jaw.add(t); }
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), lam("#e8c23a")); e.position.set(sx * .14, .18, .15); jaw.add(e); const p = new THREE.Mesh(new THREE.BoxGeometry(.02, .07, .02), basic("#111")); p.position.set(sx * .14, .19, .22); jaw.add(p); }
  const tail = new THREE.Group(); tail.position.z = -1.1; g.add(tail);
  const tm = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.8, 6), skin); tm.rotation.x = -Math.PI / 2; tm.scale.set(1, 1, .45); tm.position.z = -.9; tail.add(tm);
  for (const [sx, sz] of [[-1, .8], [1, .8], [-1, -.7], [1, -.7]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.14, .08, .3), skin); l.position.set(sx * .42, -.1, sz); l.rotation.y = sx * .6; g.add(l); }
  g.userData = { jaw, tail };
  return g;
}
function dolphinMesh() {
  const g = new THREE.Group(); g.rotation.order = "YXZ";
  const m = lam("#6f8ea6"), w = lam("#dfe8ee");
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), m); body.scale.set(.34, .34, 1.15); g.add(body);
  const bel = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), w); bel.scale.set(.27, .24, 1); bel.position.y = -.1; g.add(bel);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(.1, .45, 8), m); snout.rotation.x = Math.PI / 2; snout.position.z = 1.25; g.add(snout);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(.16, .45, 4), m); fin.scale.z = .25; fin.position.set(0, .4, -.15); fin.rotation.x = -.5; g.add(fin);
  const fluke = new THREE.Mesh(new THREE.BoxGeometry(.8, .04, .25), m); fluke.position.z = -1.2; g.add(fluke);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.35, .03, .16), m); f.position.set(sx * .33, -.15, .35); f.rotation.z = sx * -.5; g.add(f); const e = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 5), basic("#111")); e.position.set(sx * .19, .07, .85); g.add(e); }
  return g;
}
function fishMesh() {
  const g = new THREE.Group(); g.rotation.order = "YXZ";
  const b = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), lam("#d9b36a")); b.scale.set(.07, .11, .28); g.add(b);
  const t = new THREE.Mesh(new THREE.ConeGeometry(.1, .14, 4), lam("#c08a3a")); t.rotation.x = Math.PI / 2; t.scale.x = .3; t.position.z = -.3; g.add(t);
  return g;
}
function chevronTex(color) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128; const x = c.getContext("2d");
  x.clearRect(0, 0, 64, 128); x.strokeStyle = color; x.lineWidth = 11; x.lineCap = "round"; x.lineJoin = "round";
  for (const y0 of [22, 86]) { x.beginPath(); x.moveTo(10, y0 + 26); x.lineTo(32, y0); x.lineTo(54, y0 + 26); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- la vie de la rivière ----------
export class Fauna {
  constructor(race) {
    this.R = race; const C = this.C = race.C, scene = this.scene = race.scene;
    const bi = C.def?.biome; this.biome = bi === "lave" || bi === "tropical" ? bi : "foret"; this.noFrogs = bi === "banquise" || bi === "canyon";
    this.lava = this.biome === "lave";
    const r = this.r = rng((C.def?.seed || 7) * 31 + 5);
    this.group = new THREE.Group(); scene.add(this.group);
    this.s0 = C.closed ? 30 : C.sStart + 40; this.s1 = C.closed ? C.L - 15 : C.sEnd - 20;
    this.span = Math.max(0, this.s1 - this.s0);
    this.boosts = []; this.geysers = []; this.frogs = []; this.crocs = []; this.bombs = [];
    this.jumpers = []; this.spawnT = 2; this.t = 0;

    // veines de courant : un tapis de chevrons qui propulse le bateau
    const tex = chevronTex(this.lava ? "#b8fbff" : "#7ff6ff");
    const nB = Math.max(2, Math.round(this.span / 115));
    for (let k = 0; k < nB; k++) {
      const s = this.pickS(k, nB, 10); if (s == null) continue;
      const p0 = pointAtS(C, s), u = (r() * 2 - 1) * Math.max(0, p0.w - 2.2) * .7, p = pointAtS(C, s, u);
      const t = tex.clone(); t.needsUpdate = true; t.repeat.set(1, 2);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.2), basic("#fff", { map: t, transparent: true, opacity: .9, depthWrite: false, blending: this.lava ? THREE.NormalBlending : THREE.AdditiveBlending, fog: false }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(p.tx, p.tz) + Math.PI; // les chevrons pointent vers l'aval
      const holder = new THREE.Group(); holder.position.set(p.x, p.h + .06, p.z); holder.rotation.y = 0; holder.add(m); m.renderOrder = 2;
      this.group.add(holder);
      this.boosts.push({ x: p.x, z: p.z, tx: p.tx, tz: p.tz, tex: t, mesh: m });
    }

    // geysers (d'eau, ou de lave sur le volcan)
    const nG = Math.max(2, Math.round(this.span / (this.lava ? 110 : 170)));
    for (let k = 0; k < nG; k++) {
      const s = this.pickS(k + .5, nG, 9); if (s == null) continue;
      const p0 = pointAtS(C, s), u = (r() * 2 - 1) * Math.max(0, p0.w - 2) * .65, p = pointAtS(C, s, u);
      const base = new THREE.Mesh(new THREE.RingGeometry(.45, 1.05, 20), basic(this.lava ? "#2a0c05" : "#d8f3f6", { transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide }));
      base.rotation.x = -Math.PI / 2; base.position.set(p.x, p.h + .05, p.z);
      const colGeo = new THREE.CylinderGeometry(.32, .75, 1, 14, 1, true); colGeo.translate(0, .5, 0);
      const col = new THREE.Mesh(colGeo, basic(this.lava ? "#fff0a0" : "#eef9ff", { transparent: true, opacity: this.lava ? .95 : .7, depthWrite: false, side: THREE.DoubleSide, fog: !this.lava }));
      col.position.set(p.x, p.h, p.z); col.scale.set(1, .01, 1); col.visible = false;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), col.material); crown.visible = false;
      this.group.add(base, col, crown);
      const period = 5.5 + r() * 3;
      this.geysers.push({ x: p.x, z: p.z, h: p.h, base, col, crown, period, ph: r() * period, on: 0 });
    }

    // grenouilles sur leurs nénuphars, au bord (forêt et tropiques)
    if (!this.lava && !this.noFrogs) {
      const nF = Math.max(3, Math.round(this.span / 45));
      const colors = this.biome === "tropical" ? ["#2fa4e0", "#ff6a1a", "#f2d22e", "#43c06a"] : ["#5fae3e", "#7bbf47", "#4c8f34"];
      for (let k = 0; k < nF; k++) {
        const s = this.s0 + r() * this.span, p0 = pointAtS(C, s), side = r() < .5 ? -1 : 1;
        const u = side * Math.max(1, p0.w - .9), p = pointAtS(C, s, u);
        const pad = lilyPad(); pad.position.set(p.x, p.h + .03, p.z); pad.rotation.z = r() * TAU;
        const frog = frogMesh(colors[k % colors.length]); frog.position.set(p.x, p.h + .05, p.z);
        frog.rotation.y = Math.atan2(-p.tz * -side, p.tx * -side); // regarde vers le milieu de la rivière
        this.group.add(pad, frog);
        this.frogs.push({ x: p.x, z: p.z, h: p.h, mesh: frog, pad, jump: -1, hidden: 0, dir: [p.tz * side, -p.tx * side], croak: r() * 4 });
      }
    }

    // crocodiles qui traversent la rivière (tropiques)
    if (this.biome === "tropical") {
      const nC = Math.max(2, Math.round(this.span / 120));
      for (let k = 0; k < nC; k++) {
        const s = this.pickS(k + .3, nC, 10); if (s == null) continue;
        const p = pointAtS(C, s), mesh = crocMesh(); this.group.add(mesh);
        this.crocs.push({ s, p, mesh, A: Math.max(.5, p.w - 1.6), w: .25 + r() * .2, ph: r() * TAU, snap: 0, cd: 0 });
      }
    }

    // pool de sauteurs : dauphins (tropiques), poissons (forêt)
    if (this.biome === "tropical") for (let k = 0; k < 3; k++) { const m = dolphinMesh(); m.visible = false; this.group.add(m); this.jumpers.push({ mesh: m, t: 1, kind: "dolphin" }); }
    if (this.biome === "foret") for (let k = 0; k < 4; k++) { const m = fishMesh(); m.visible = false; this.group.add(m); this.jumpers.push({ mesh: m, t: 1, kind: "fish" }); }

    // bombes volcaniques (lave)
    if (this.lava) for (let k = 0; k < 2; k++) {
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(.9, 1), basic("#2b1208", { fog: false })); // croûte sombre, bien visible sur la lave
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.95, 0), basic("#ff7a1a", { wireframe: true, fog: false })); ball.add(core);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 36), basic("#140302", { transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      ring.rotation.x = -Math.PI / 2; ball.visible = ring.visible = false; this.group.add(ball, ring);
      this.bombs.push({ ball, ring, t: -1, x: 0, z: 0, h: 0, sx: 0, sz: 0 });
    }
    this.bombT = 3;
  }

  // abscisse libre (loin des portes et des rochers), répartie sur le parcours
  pickS(k, n, clear) {
    const C = this.C;
    for (let tries = 0; tries < 12; tries++) {
      const s = this.s0 + this.span * ((k + .15 + this.r() * .7) / n);
      const bad = C.gates.some(g => Math.abs(g.s - s) < clear) || C.rocks.some(rk => Math.abs(C.s[rk.i] - s) < clear * .7);
      if (!bad) return s;
    }
    return null;
  }

  // une bombe volcanique part (appelé aussi chez l'invité du Duo en ligne, sur ordre de l'hôte)
  dropBomb({ i, x, z, h, sx, sz }) {
    const bomb = this.bombs[i]; if (!bomb) return;
    Object.assign(bomb, { t: 0, x, z, h, sx, sz });
    bomb.ring.position.set(x, h + .07, z); bomb.ring.visible = true; bomb.ball.visible = true;
  }
  focus() { const R = this.R; return R.players.length ? R.players : [R.boats.slice().sort((a, b) => b.progress - a.progress)[0]]; }
  say(b, text, cls = "orange") { if (b.player == null || this.R.puppet) return; const v = this.R.views.find(v => v.boat === b); if (v) this.R.sub(v, text, cls, 1.3); }
  near(x, z, d) { return this.R.boats.some(b => Math.abs(b.x - x) < d && Math.abs(b.z - z) < d); }
  splash(x, y, z, n, sp = 2, up = 2.5, life = .8) { const R = this.R; R.wakeDrop?.(x, z, .3 + Math.min(n, 40) * .03, Math.min(2.5, .4 + n * .06)); for (let k = 0; k < n; k++) R.spray.emit(x + (R.rand() - .5) * .6, y, z + (R.rand() - .5) * .6, (R.rand() - .5) * sp, up * (.6 + R.rand() * .8), (R.rand() - .5) * sp, life); }
  // repousse un bateau (vitesse + petit saut + secousse)
  knock(b, nx, nz, force, lift = 0) {
    if (this.R.puppet) { b.bump = 1; return; } // Duo en ligne : chez l'invité, c'est l'hôte qui fait la physique
    const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= nx * vn * 1.3; b.vz -= nz * vn * 1.3; }
    b.vx += nx * force; b.vz += nz * force; b.w += (this.R.rand() - .5) * 3; b.bump = 1;
    if (lift) b.liftV = Math.max(b.liftV || 0, lift);
    if (b.player != null) this.R.sound?.thud();
  }

  update(dt) {
    // (invité du Duo en ligne : la faune s'anime, mais les chocs et les bombes viennent de l'hôte)
    const R = this.R, t = this.t += dt, racing = (R.state === "racing" || R.demo) && !R.puppet;
    const boats = R.boats;

    // petits sauts des bateaux (geyser, bombe) et boost
    for (const b of boats) {
      if (!R.puppet && (b.liftV || b.lift)) { b.lift = (b.lift || 0) + (b.liftV || 0) * dt; b.liftV = (b.liftV || 0) - 14 * dt; if (b.lift <= 0) { if ((b.liftV || 0) < -2) this.splash(b.x, b.y + .1, b.z, 14, 3, 2); b.lift = 0; b.liftV = 0; } }
      if (b.boost > 0) {
        b.boost -= dt;
        const near = R.views.some(v => Math.abs(v.cam.position.x - b.x) + Math.abs(v.cam.position.z - b.z) < 60);
        if (near && R.rand() < .7) { const s = Math.sin(b.a), c = Math.cos(b.a); R.spray.emit(b.x - s * 1.6 + (R.rand() - .5) * .8, b.y + .1, b.z - c * 1.6, -s * 2, 1 + R.rand(), -c * 2, .5); }
      }
      if (b.boostCd > 0) b.boostCd -= dt;
    }

    // veines de courant
    for (const p of this.boosts) {
      p.tex.offset.y = (p.tex.offset.y - dt * 1.6 + 1) % 1;
      p.mesh.material.opacity = .65 + .3 * Math.sin(t * 6 + p.x);
      if (!racing) continue;
      for (const b of boats) {
        if (b.boostCd > 0) continue;
        const dx = b.x - p.x, dz = b.z - p.z, along = dx * p.tx + dz * p.tz, lat = -dx * p.tz + dz * p.tx;
        if (Math.abs(along) < 2.3 && Math.abs(lat) < 1.5) {
          b.boost = 1.5; b.boostCd = 1.2;
          const s = Math.sin(b.a), c = Math.cos(b.a); b.vx += s * 3.2; b.vz += c * 3.2;
          if (b.player != null) { this.say(b, "Boost !", "green"); R.sound?.beep(990, .12, .15); setTimeout(() => R.sound?.beep(1320, .15, .12), 90); }
        }
      }
    }

    // geysers : bouillonnent, puis jaillissent
    for (const g of this.geysers) {
      const ph = (t + g.ph) % g.period, warn = ph > g.period - 1.3, erupt = ph < 1.7;
      g.base.material.opacity = warn ? .5 + .45 * Math.abs(Math.sin(t * 14)) : .35;
      g.base.scale.setScalar(warn ? 1 + .15 * Math.sin(t * 20) : 1);
      const visible = this.near(g.x, g.z, 80) || R.demo;
      if (warn && visible && R.rand() < .5) R.spray.emit(g.x + (R.rand() - .5) * 1.2, g.h + .05, g.z + (R.rand() - .5) * 1.2, 0, .8 + R.rand(), 0, .35);
      if (erupt) {
        const k = ph / 1.7, hgt = (this.lava ? 7 : 6) * Math.sin(Math.PI * Math.min(1, k * 1.15));
        g.col.visible = g.crown.visible = hgt > .05; g.col.scale.set(1 + .1 * Math.sin(t * 30), Math.max(.01, hgt), 1 + .1 * Math.cos(t * 27));
        g.crown.position.set(g.x, g.h + hgt, g.z); const cs = .45 + hgt * .09; g.crown.scale.set(cs * (1 + .15 * Math.sin(t * 22)), cs * .55, cs * (1 + .15 * Math.cos(t * 19)));
        if (visible) for (let n = 0; n < 3; n++) R.spray.emit(g.x + (R.rand() - .5) * .5, g.h + hgt, g.z + (R.rand() - .5) * .5, (R.rand() - .5) * 4, 1 + R.rand() * 3, (R.rand() - .5) * 4, 1);
        if (!g.on) { g.on = 1; if (this.near(g.x, g.z, 30)) R.sound?.splash(.45, this.lava ? 400 : 900); }
        if (racing && hgt > 1) for (const b of boats) {
          const dx = b.x - g.x, dz = b.z - g.z, d = Math.hypot(dx, dz);
          if (d < 1.9 && !(b.geyCd > t)) { b.geyCd = t + 1.5; const nx = d > .01 ? dx / d : 1, nz = d > .01 ? dz / d : 0; b.vx *= .35; b.vz *= .35; this.knock(b, nx, nz, 3.5, 5); this.say(b, this.lava ? "Geyser de lave !" : "Geyser !", "red"); }
        }
      } else { g.on = 0; g.col.visible = g.crown.visible = false; }
    }

    // grenouilles : coassent, et plongent quand un bateau approche
    for (const f of this.frogs) {
      if (f.hidden > 0) { f.hidden -= dt; if (f.hidden <= 0) { f.mesh.visible = true; f.mesh.position.set(f.x, f.h + .05, f.z); f.mesh.rotation.x = 0; } continue; }
      if (f.jump < 0) {
        f.mesh.scale.y = 1 + .08 * Math.max(0, Math.sin(t * 9 + f.x)); // gorge qui gonfle
        f.croak -= dt;
        if (f.croak <= 0) { f.croak = 3 + R.rand() * 5; if (R.players.some(b => Math.abs(b.x - f.x) + Math.abs(b.z - f.z) < 25)) { R.sound?.beep(150, .07, .07); setTimeout(() => R.sound?.beep(120, .09, .06), 110); } }
        if (this.near(f.x, f.z, 7)) f.jump = 0;
      } else {
        f.jump += dt / .65; const k = Math.min(1, f.jump);
        f.mesh.position.set(f.x + f.dir[0] * 1.8 * k, f.h + .05 + Math.sin(Math.PI * k) * .9 - (k > .9 ? (k - .9) * 3 : 0), f.z + f.dir[1] * 1.8 * k);
        f.mesh.rotation.x = -.6 + k * 1.4;
        if (k >= 1) { f.jump = -1; f.hidden = 6 + R.rand() * 4; f.mesh.visible = false; this.splash(f.mesh.position.x, f.h + .05, f.mesh.position.z, 6, 1, 1.5, .5); if (this.near(f.x, f.z, 15)) R.sound?.splash(.1, 2400); }
      }
    }

    // crocodiles : traversent lentement, claquent des mâchoires, et ça cogne
    for (const c of this.crocs) {
      const u = c.A * Math.sin(t * c.w + c.ph), du = c.A * c.w * Math.cos(t * c.w + c.ph);
      const p = c.p, x = p.x - p.tz * u, z = p.z + p.tx * u;
      // il nage en travers, un peu de biais vers l'amont
      const mx = -p.tz * Math.sign(du || 1), mz = p.tx * Math.sign(du || 1);
      const a = Math.atan2(mx - p.tx * .35, mz - p.tz * .35);
      c.mesh.position.set(x, p.h + .02 + Math.sin(t * 1.3 + c.ph) * .04, z); c.mesh.rotation.y = a;
      c.mesh.userData.tail.rotation.y = Math.sin(t * 3 + c.ph) * .35;
      c.snap = Math.max(0, c.snap - dt); c.cd -= dt;
      const hx = x + Math.sin(a) * 1.9, hz = z + Math.cos(a) * 1.9;
      if (c.cd <= 0 && this.near(hx, hz, 4.5)) { c.snap = .55; c.cd = 1.6; if (this.near(x, z, 20) && R.players.some(b => Math.abs(b.x - x) + Math.abs(b.z - z) < 20)) R.sound?.splash(.3, 500); }
      c.mesh.userData.jaw.rotation.x = -Math.sin(Math.min(1, (.55 - c.snap) / .55) * Math.PI) * (c.snap > 0 ? .75 : 0);
      if (!racing) continue;
      const sa = Math.sin(a), ca = Math.cos(a), pts = [[x + sa * 1.5, z + ca * 1.5], [x, z], [x - sa * 1.3, z - ca * 1.3]];
      for (const b of boats) {
        if (Math.abs(b.x - x) > 6 || Math.abs(b.z - z) > 6) continue;
        let hit = null;
        for (const [px, pz] of R.hullPts(b)) for (const [qx, qz] of pts) { const dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz); if (d < .85 && d > 1e-4 && (!hit || d < hit.d)) hit = { d, nx: dx / d, nz: dz / d }; }
        if (hit) {
          b.x += hit.nx * (.85 - hit.d); b.z += hit.nz * (.85 - hit.d);
          if (!(b.crocCd > t)) { b.crocCd = t + 1; c.snap = .55; this.knock(b, hit.nx, hit.nz, 2.5, 2); this.splash(x, p.h + .1, z, 16, 3, 2.5); this.say(b, "Croc !", "red"); }
        }
      }
    }

    // dauphins et poissons qui sautent près des joueurs
    if (this.jumpers.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = this.biome === "tropical" ? 2.5 + R.rand() * 3 : 1.5 + R.rand() * 2.5;
        const who = this.focus()[Math.floor(R.rand() * this.focus().length)];
        if (who?.loc) {
          const dolphin = this.biome === "tropical", n = dolphin && R.rand() < .6 ? 2 : 1;
          const s = who.loc.s + 12 + R.rand() * 22, side = R.rand() < .5 ? -1 : 1;
          const p0 = pointAtS(this.C, s), u = side * Math.max(0, p0.w - (dolphin ? 1.8 : 1.2)) * (.5 + R.rand() * .5);
          for (let k = 0; k < n; k++) {
            const j = this.jumpers.find(j => j.t >= 1); if (!j) break;
            const p = pointAtS(this.C, s - k * 2.2, u + k * .9 * -side);
            const dir = R.rand() < .7 ? 1 : -1; // le plus souvent vers l'aval, comme s'ils faisaient la course
            Object.assign(j, { t: -k * .25, x: p.x, z: p.z, h: p.h, dx: p.tx * dir, dz: p.tz * dir, len: dolphin ? 6 : 1.6, hgt: dolphin ? 2.2 : .7, dur: dolphin ? 1.25 : .7, splashed: 0 });
          }
        }
      }
      for (const j of this.jumpers) {
        if (j.t >= 1) { j.mesh.visible = false; continue; }
        j.t += dt / j.dur; if (j.t < 0) continue;
        const k = Math.min(1, j.t), m = j.mesh;
        m.visible = true;
        const y = j.h - .3 + Math.sin(Math.PI * k) * (j.hgt + .3);
        m.position.set(j.x + j.dx * j.len * k, y, j.z + j.dz * j.len * k);
        m.rotation.y = Math.atan2(j.dx, j.dz); m.rotation.x = -Math.cos(Math.PI * k) * 1.0;
        if (!j.splashed && k > .08) { j.splashed = 1; this.splash(j.x, j.h + .05, j.z, j.kind === "dolphin" ? 12 : 4, 1.5, 2); }
        if (k >= 1) { this.splash(m.position.x, j.h + .05, m.position.z, j.kind === "dolphin" ? 16 : 5, 2, 2.2); if (j.kind === "dolphin" && R.players.some(b => Math.abs(b.x - m.position.x) + Math.abs(b.z - m.position.z) < 30)) R.sound?.splash(.22, 1200); }
      }
    }

    // bombes volcaniques : un cercle rouge prévient, puis ça tombe
    if (this.bombs.length && racing) {
      this.bombT -= dt;
      if (this.bombT <= 0) {
        this.bombT = 2.2 + R.rand() * 2.5;
        const bomb = this.bombs.find(b => b.t < 0), who = this.focus()[Math.floor(R.rand() * this.focus().length)];
        if (bomb && who?.loc) {
          const spd = Math.max(2, Math.hypot(who.vx, who.vz)), s = who.loc.s + spd * 1.7 + (R.rand() - .3) * 6;
          if (this.C.closed || (s > this.s0 && s < this.s1)) {
            const p0 = pointAtS(this.C, s), p = pointAtS(this.C, s, (R.rand() * 2 - 1) * Math.max(0, p0.w - 1.5));
            const m = { i: this.bombs.indexOf(bomb), x: +p.x.toFixed(2), z: +p.z.toFixed(2), h: +p.h.toFixed(2), sx: +(p.x + (R.rand() - .5) * 60).toFixed(1), sz: +(p.z + (R.rand() - .5) * 60).toFixed(1) };
            this.dropBomb(m); R.netFx?.({ k: "bomb", ...m });
          }
        }
      }
    }
    for (const bm of this.bombs) {
      if (bm.t < 0) continue;
      bm.t += dt / 1.7; const k = Math.min(1, bm.t);
      bm.ring.material.opacity = .45 + .45 * Math.abs(Math.sin(t * 12)); bm.ring.scale.setScalar(1.25 - .25 * k);
      const e = ease(k);
      bm.ball.position.set(bm.sx + (bm.x - bm.sx) * e, bm.h + 55 * (1 - k * k), bm.sz + (bm.z - bm.sz) * e);
      bm.ball.rotation.x += dt * 5; bm.ball.rotation.z += dt * 3;
      if (R.rand() < .8) R.spray.emit(bm.ball.position.x, bm.ball.position.y, bm.ball.position.z, (R.rand() - .5), 1, (R.rand() - .5), .6);
      if (k >= 1) {
        bm.t = -1; bm.ring.visible = bm.ball.visible = false;
        this.splash(bm.x, bm.h + .1, bm.z, 40, 7, 5, 1.1);
        if (this.near(bm.x, bm.z, 40)) R.sound?.splash(.6, 250);
        for (const b of boats) {
          const dx = b.x - bm.x, dz = b.z - bm.z, d = Math.hypot(dx, dz);
          if (d < 3.2) { const nx = d > .01 ? dx / d : 1, nz = d > .01 ? dz / d : 0; b.vx *= .5; b.vz *= .5; this.knock(b, nx, nz, 4.5, 4); this.say(b, "Boum !", "red"); }
          else if (d < 8 && b.player != null) b.bump = Math.max(b.bump, .5);
        }
      }
    }
  }

  dispose() {
    this.group.traverse(o => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
    this.scene.remove(this.group);
  }
}

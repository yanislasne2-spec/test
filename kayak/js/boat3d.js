// Bateaux et kayakistes détaillés : coque vernie paramétrique, accastillage, pagaie en cuillère,
// pagayeur articulé (épaules, coudes, mains sur le manche), casque, lunettes, gilet et dossard.
import { THREE, M4, merge, paint, numberTex, textTex, blobShadow } from "./gfx.js?v=14";
import { HULLS } from "./data.js?v=14";
import { hullCanvas } from "./skins.js?v=14";

const V3 = THREE.Vector3, PI = Math.PI;
const SKIN = ["#f3cdb0", "#e3b08a", "#c28a62", "#8d5a3b", "#5e3b28"];
const HAIR = ["#2a1c14", "#5a3a22", "#c89a52", "#141414", "#8a3a1e", "#d9c27a"];
const LENS = ["#ff7a1a", "#2bd4c4", "#8a5cf6", "#ffd23d", "#3bd67f", "#ff4d8d"];
const SHIRT = ["#1d2730", "#262b33", "#0f3a4a", "#3a1f2b", "#22303a", "#2b2140"];
const TANDEM_Z = .95; // position des deux cockpits du tandem (avant / arrière)
const hashOf = s => { let h = 7; for (const ch of String(s ?? "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

// texture de coque partagée entre bateaux identiques (motif + couleurs)
const texCache = new Map();
function hullTex(cfg) {
  const cv = hullCanvas(cfg);
  let t = texCache.get(cv);
  if (!t) { t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; texCache.set(cv, t); if (texCache.size > 40) texCache.delete(texCache.keys().next().value); }
  return t;
}

// ---------- coque paramétrique ----------
// zn : -1 (poupe) → 1 (proue) ; th : 0 = milieu du pont, π/2 = flanc gauche (+x), π = quille.
function hullForm(len, wid, depth, o = {}) {
  const halfW = zn => {
    const a = Math.abs(zn);
    if (o.blunt) return wid / 2 * Math.pow(Math.max(0, 1 - Math.pow(a, zn > 0 ? 2.6 : 5)), .5);
    return wid / 2 * Math.pow(Math.max(0, 1 - zn * zn), .75) * (1 - (zn < 0 ? .06 * a : 0));
  };
  const deckH = zn => (o.blunt ? depth * .55 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zn), 4)), .25) : depth * .55 * Math.sqrt(Math.max(0, 1 - zn * zn))) + (o.sheer || 0) * Math.pow(zn, 4);
  const botD = zn => o.blunt ? depth * .45 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zn), 4)), .25) : depth * Math.pow(Math.max(0, 1 - zn * zn), .45);
  const at = (zn, th, out = new V3()) => {
    const s = Math.sin(th), c = Math.cos(th), hw = halfW(zn);
    if (c >= 0) out.set(hw * Math.sign(s) * Math.pow(Math.abs(s), .85), deckH(zn) * Math.pow(c, .9), zn * len / 2);
    else out.set(hw * Math.sign(s) * Math.pow(Math.abs(s), .7), -botD(zn) * Math.pow(-c, 1.1), zn * len / 2);
    return out;
  };
  // point du pont à une position latérale relative xn ∈ [-1, 1]
  const deck = (xn, zn, lift = 0, out = new V3()) => { const s = Math.sign(xn) * Math.pow(Math.min(1, Math.abs(xn)), 1 / .85); at(zn, Math.asin(Math.max(-1, Math.min(1, s))), out); out.y += lift; return out; };
  return { at, deck, halfW, deckH, botD, len, wid, depth };
}

function hullGeometry(F, colors, o = {}) {
  const NZ = 64, H = PI / 2;
  // bandes de couleur nettes : pont, bande centrale, liseré du bordé, coque, filet décoratif
  const half = [
    [0, .16, o.stripeOn ? colors.stripe : colors.deck], [.16, H - .24, colors.deck], [H - .24, H - .17, o.stripeOn ? colors.stripe : colors.deck],
    [H - .17, H, colors.deck], [H, H + .06, colors.trim], [H + .06, PI, colors.hull],
  ];
  const ring = [];
  for (const [a0, a1, c] of half) { const n = Math.max(1, Math.round((a1 - a0) / (PI / 22))); for (let k = 0; k <= n; k++) ring.push([a0 + (a1 - a0) * k / n, c]); }
  const full = ring.concat(ring.slice().reverse().map(([a, c]) => [2 * PI - a, c]));
  const R = full.length, pos = [], cols = [], uvs = [], idx = [], v = new V3(), cc = new THREE.Color();
  for (let i = 0; i <= NZ; i++) {
    const t = -1 + 2 * i / NZ, zn = Math.sin(t * PI / 2);
    for (const [th, c] of full) {
      F.at(zn, th, v); pos.push(v.x, v.y, v.z);
      // avec un skin, la texture peinte porte les couleurs (u : poupe → proue, v : pont → quille, flancs en miroir)
      const ta = Math.min(th, 2 * PI - th); // le flanc visible (juste sous le bordé) occupe l'essentiel de la zone « coque » de la texture
      uvs.push((zn + 1) / 2, 1 - (ta <= H ? ta / PI : .5 + .5 * Math.sqrt((ta - H) / H)));
      cc.set(o.textured ? "#ffffff" : c);
      if (o.padZone && Math.cos(th) > .25 && zn > -.78 && zn < .1) cc.set(colors.pad); // tapis antidérapant (paddle)
      if (o.gold) cc.multiplyScalar(.9 + .1 * Math.sin(zn * 9));
      cols.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < NZ; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

// tube qui épouse le pont (sandows, lignes de vie)
function deckTube(F, pts, r = .007, lift = .012) {
  const P = pts.map(([xn, zn]) => F.deck(xn, zn, lift));
  const dense = []; for (let k = 0; k < P.length - 1; k++) for (let s = 0; s < 6; s++) { const zn = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * s / 6, xn = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * s / 6; dense.push(F.deck(xn, zn, lift)); }
  dense.push(P[P.length - 1]);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dense), dense.length * 2, r, 4, false);
}

// ---------- pale en cuillère ----------
function bladeGeometry(len, wTop, wBot, main, tip, single) {
  const NU = 12, NV = 8, pos = [], cols = [], idx = [], cM = new THREE.Color(main), cT = new THREE.Color(tip), cS = new THREE.Color("#15181b");
  for (let i = 0; i <= NU; i++) {
    const u = i / NU;
    let f = single ? .55 + .45 * Math.sin(Math.min(1, u / .35) * PI / 2) : .22 + .78 * Math.sin(Math.min(1, u / .6) * PI / 2);
    if (u > .8) f *= Math.sqrt(Math.max(.05, 1 - Math.pow((u - .8) / .2, 2) * .9));
    for (let j = 0; j <= NV; j++) {
      const v = -1 + 2 * j / NV, hw = v > 0 ? wTop * f : wBot * f * (single ? 1 : 1 - .18 * u);
      const cup = -.024 * (1 - v * v) * Math.sin(Math.min(1, u * 1.1) * PI * .92 + .08);
      const spine = .012 * Math.max(0, 1 - Math.abs(v) * 5) * (1 - u * .7);
      pos.push(-len / 2 + u * len, cup + spine, v * hw);
      const c = u > .9 ? cT : Math.abs(v) < .14 && u < .75 ? cS : cM;
      cols.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

// segment de membre orienté selon +z, de longueur L, articulation (boule) à l'origine
function limbGeo(r0, r1, L, c0, joint, c1, endBall) {
  const cyl = new THREE.CylinderGeometry(r1, r0, L, 10, 1).rotateX(PI / 2).translate(0, 0, L / 2);
  return merge([
    [cyl, c0],
    joint && [new THREE.SphereGeometry(joint, 10, 8), c0],
    endBall && [new THREE.SphereGeometry(endBall[0], 10, 8), c1 || c0, M4(0, -.005, L + endBall[0] * .55, 0, 0, 0, .95, .8, 1.25)],
  ]);
}

export function makeBoat(cfg, opts = {}) {
  const H = HULLS[cfg.hull] || HULLS.slalom, C = cfg.colors, ghost = !!opts.ghost, gold = !!H.gold;
  const hsh = hashOf((cfg.name || "") + (cfg.num || ""));
  const skin = SKIN[hsh % SKIN.length], hair = HAIR[(hsh >>> 3) % HAIR.length], lens = LENS[(hsh >>> 5) % LENS.length], shirt = SHIRT[(hsh >>> 7) % SHIRT.length];
  const grp = new THREE.Group(), body = new THREE.Group(); grp.add(body);

  // matériaux (le fantôme est translucide et plat)
  const G = (o = {}) => new THREE.MeshBasicMaterial({ color: o.color ?? "#fff", map: o.map || null, vertexColors: !!o.vertexColors, transparent: true, opacity: .32, depthWrite: false, side: o.side || THREE.FrontSide });
  const vc = (o = {}) => ghost ? G({ vertexColors: true, ...o }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0, ...o });
  const gloss = (o = {}) => ghost ? G({ vertexColors: true, ...o }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: gold ? .22 : .34, metalness: gold ? .85 : 0, clearcoat: 1, clearcoatRoughness: .06, ...o });
  const solid = (c, o = {}) => ghost ? G({ color: c }) : new THREE.MeshStandardMaterial({ color: c, roughness: .55, ...o });
  const trim = "#15191c";
  let seatY = .16, seatZ = 0, F = null;

  // ---------- coques ----------
  const addHull = (len, wid, depth, o2 = {}) => {
    F = hullForm(len, wid, depth, o2);
    const g = hullGeometry(F, { hull: C.hull, deck: C.deck, stripe: C.stripe, trim: gold ? "#8a6a10" : trim, pad: "#2b2f33" }, { stripeOn: cfg.stripe, padZone: o2.blunt, gold, textured: true });
    const m = new THREE.Mesh(g, gloss({ map: hullTex(cfg) })); m.position.y = .05; body.add(m); return m;
  };
  const deckParts = []; // accastillage fusionné
  const decal = (zn, side, w = .19, h = .14) => { // numéro de course sur les flancs du pont avant
    if (ghost || !F) return;
    const th = PI / 2 - .42, p = F.at(zn, th, new V3());
    const t1 = F.at(zn + .01, th, new V3()).sub(p).normalize(), t2 = F.at(zn, th + .05, new V3()).sub(p).normalize();
    const n = new V3().crossVectors(t1, t2).normalize();
    if (side < 0) { p.x *= -1; t1.x *= -1; n.x *= -1; }
    const X = side > 0 ? t1.clone().negate() : t1.clone(), Y = new V3().crossVectors(n, X).normalize();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: numberTex(cfg.num || "1", C.stripe === C.deck ? "#FF7A1A" : C.stripe), roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, n));
    m.position.copy(p).addScaledVector(n, .005); m.position.y += .05; body.add(m);
  };
  // oriente un membre : son axe x suit « dir », son axe y suit « up »
  const orient = (m, dir, up) => { const X = dir.clone().normalize(), Zb = new V3().crossVectors(X, up).normalize(), Y = new V3().crossVectors(Zb, X); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Zb)); };

  if (opts.paddlerOnly) { /* second pagayeur d'un tandem : pas de coque */ }
  else if (cfg.hull === "raft") {
    const tubeG = paint(new THREE.TorusGeometry(.95, .3, 14, 40), (c, x, y, z) => c.set(Math.abs(z) < .04 ? trim : C.hull));
    const tube = new THREE.Mesh(tubeG, gloss({ clearcoat: .3, roughness: .5 })); tube.rotation.x = PI / 2; tube.scale.set(.82, 1.6, 1); tube.position.y = .22; body.add(tube);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .1, 28), solid(C.deck, { roughness: .8 })); floor.scale.set(.82, 1, 1.6); floor.position.y = .04; body.add(floor);
    for (const z of [.55, -.55]) deckParts.push([new THREE.CapsuleGeometry(.15, 1.2, 6, 12).rotateZ(PI / 2), C.hull, M4(0, .2, z)]);
    for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2; deckParts.push([new THREE.TorusGeometry(.06, .012, 4, 8), "#e9e4d8", M4(Math.cos(a) * .95 * .82 * 1.33, .3, Math.sin(a) * .95 * 1.6 * 1.2, 0, -a, 0)]); }
    seatY = .3;
  } else if (cfg.hull === "bain") {
    const tubG = paint(new THREE.CapsuleGeometry(.42, 1, 8, 20), (c, x, y, z) => c.set(z < -.22 ? "#ffffff" : C.hull));
    const tub = new THREE.Mesh(tubG, gloss({ clearcoat: 1, roughness: .2 })); tub.rotation.x = PI / 2; tub.scale.set(1, 1, .72); tub.position.y = .2; body.add(tub);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.42, .055, 10, 32), solid("#ffffff", { roughness: .15 })); rim.rotation.x = PI / 2; rim.scale.set(1, 1.9, 1); rim.position.y = .49; body.add(rim);
    if (!ghost) {
      for (const [x, z] of [[-.3, .55], [.3, .55], [-.3, -.55], [.3, -.55]]) deckParts.push([new THREE.SphereGeometry(.07, 8, 6), "#d4a51c", M4(x, -.05, z, 0, 0, 0, 1, 1.3, 1)]);
      deckParts.push([new THREE.CylinderGeometry(.025, .025, .25, 8), "#cfd6da", M4(0, .55, -.78)], [new THREE.CylinderGeometry(.022, .022, .16, 8), "#cfd6da", M4(0, .66, -.72, PI / 2)]);
      for (let k = 0; k < 9; k++) deckParts.push([new THREE.SphereGeometry(.05 + (k % 3) * .02, 8, 6), "#ffffff", M4(Math.sin(k * 2.4) * .25, .48, Math.cos(k * 1.7) * .6)]);
      const duck = merge([[new THREE.SphereGeometry(.12, 12, 10), "#FFD23D", M4(0, 0, 0, 0, 0, 0, 1, .85, 1.15)], [new THREE.SphereGeometry(.08, 12, 10), "#FFD23D", M4(0, .13, .07)], [new THREE.ConeGeometry(.035, .09, 8), "#FF7A1A", M4(0, .12, .17, PI / 2)], [new THREE.SphereGeometry(.014, 6, 5), "#111", M4(.045, .16, .12)], [new THREE.SphereGeometry(.014, 6, 5), "#111", M4(-.045, .16, .12)]]);
      const d = new THREE.Mesh(duck, vc({ roughness: .3 })); d.position.set(0, .58, .78); body.add(d);
    }
    seatY = .22; seatZ = -.15;
  } else if (cfg.hull === "sup") {
    addHull(H.len, H.wid, .14, { blunt: true });
    if (!ghost) { deckParts.push([new THREE.TorusGeometry(.05, .012, 6, 12, PI), trim, M4(0, F.deckH(0) + .05, -.05, 0, PI / 2)]); deckParts.push([deckTube(F, [[0, -.92], [.15, -.97]], .006, .01), "#ffd23d"]); }
    seatY = .12;
  } else {
    const depth = cfg.hull === "canoe" ? .3 : cfg.hull === "vaa" ? .28 : .26;
    addHull(H.len, H.wid, depth, { sheer: cfg.hull === "vaa" ? .12 : cfg.hull === "canoe" ? .04 : .015 });
    const dY = F.deckH(0) + .05;
    if (cfg.hull !== "sitontop") {
      // hiloire et jupe néoprène (deux cockpits pour le tandem)
      for (const cz of H.tandem ? [TANDEM_Z, -TANDEM_Z] : [0]) {
        const cY = F.deckH(cz / (H.len / 2)) + .05, vest = cz < 0 && opts.crew2 ? opts.crew2.vest : C.vest;
        deckParts.push([new THREE.TorusGeometry(.27, .028, 8, 28), trim, M4(0, cY + .0, cz, PI / 2, 0, 0, 1, 1.55, 1)]);
        const sk = new THREE.CylinderGeometry(.165, .27, .16, 24, 3, true), sp = sk.attributes.position;
        for (let i = 0; i < sp.count; i++) { const k = (.08 - sp.getY(i)) / .16; sp.setZ(i, sp.getZ(i) * (1 + .55 * k)); }
        deckParts.push([sk, "#1b2126", M4(0, cY + .08, cz)]);
        deckParts.push([new THREE.TorusGeometry(.168, .018, 6, 20), vest, M4(0, cY + .16, cz, PI / 2)]);
      }
      void dY;
    } else {
      // baquet ouvert, dossier
      deckParts.push([new THREE.CylinderGeometry(.27, .24, .05, 24), "#22282d", M4(0, dY - .01, -.02, 0, 0, 0, 1, 1, 2.2)]);
      deckParts.push([new THREE.BoxGeometry(.4, .22, .05), "#22282d", M4(0, dY + .1, -.32, -.25)]);
    }
    // sandows avant / arrière + poignées
    const bung = cfg.hull === "slalom" || cfg.hull === "canoe" ? 0 : 1;
    if (bung) for (const [z0, z1] of H.tandem ? [[.56, .78], [-.58, -.8]] : [[.28, .55], [-.32, -.6]]) {
      deckParts.push([deckTube(F, [[-.75, z0], [.75, z1]]), trim], [deckTube(F, [[.75, z0], [-.75, z1]]), trim], [deckTube(F, [[-.8, z0], [.8, z0]]), trim]);
    }
    if (cfg.hull === "mer" || cfg.hull === "descente") for (const z of [.62, -.5]) { const p = F.deck(0, z, .0); deckParts.push([new THREE.CylinderGeometry(.11, .12, .03, 18), "#1b1f22", M4(p.x, p.y + .06, p.z, 0, 0, 0, 1, 1, 1.25)]); }
    for (const z of [.96, -.96]) { const p = F.deck(0, z, 0); deckParts.push([new THREE.TorusGeometry(.04, .01, 6, 12), "#1e2428", M4(p.x, p.y + .06, p.z + Math.sign(z) * .03, 0, PI / 2, 0)]); }
    if (cfg.hull === "vaa") {
      const amaF = hullForm(2.4, .22, .13), amaG = hullGeometry(amaF, { hull: C.deck, deck: C.deck, stripe: C.stripe, trim, pad: trim }, {});
      const ama = new THREE.Mesh(amaG, gloss()); ama.position.set(-1.45, .05, .15); body.add(ama);
      for (const zb of [.95, -.45]) {
        const curve = new THREE.QuadraticBezierCurve3(new V3(.12, .24, zb), new V3(-.75, .5, zb), new V3(-1.45, .16, zb));
        deckParts.push([new THREE.TubeGeometry(curve, 12, .035, 6), "#6B4A2E"]);
        deckParts.push([new THREE.CylinderGeometry(.045, .045, .1, 8), "#e9e4d8", M4(-1.45, .17, zb)], [new THREE.CylinderGeometry(.045, .045, .1, 8), "#e9e4d8", M4(.02, .25, zb)]);
      }
    }
    if (cfg.hull === "mer") deckParts.push([new THREE.BoxGeometry(.02, .26, .22), trim, M4(0, .03, -H.len / 2 - .02)]);
    decal(H.tandem ? .72 : .62, 1); decal(H.tandem ? .72 : .62, -1);
  }
  if (H.tandem && !opts.paddlerOnly) seatZ = TANDEM_Z;
  if (opts.seatZ != null) seatZ = opts.seatZ;
  if (deckParts.length) body.add(new THREE.Mesh(merge(deckParts), vc({ roughness: .5 })));

  // ---------- pagayeur ----------
  const pad = new THREE.Group(); body.add(pad);
  const kneel = H.seat === "kneel", stand = H.seat === "stand";
  const legsOut = cfg.hull === "sitontop" || cfg.hull === "raft" || cfg.hull === "bain";
  pad.position.set(0, seatY, seatZ);
  const hips = stand ? .92 : kneel ? .3 : 0;
  const shorts = "#20262c", shoe = gold ? "#d4a51c" : "#FF7A1A";
  const legs = [];
  const legGeo = (thighL, shinL) => merge([
    [new THREE.CylinderGeometry(.07, .08, thighL, 10).rotateZ(PI / 2).translate(thighL / 2, 0, 0), shorts],
    [new THREE.SphereGeometry(.068, 10, 8), shorts, M4(thighL, 0, 0)],
    [new THREE.CylinderGeometry(.052, .064, shinL, 10).rotateZ(PI / 2).translate(thighL + shinL / 2, 0, 0), skin],
    [new THREE.BoxGeometry(.11, .2, .1), shoe, M4(thighL + shinL + .02, .05, 0, 0, 0, .1)],
    [new THREE.BoxGeometry(.03, .22, .11), "#1e2428", M4(thighL + shinL + .075, .05, 0, 0, 0, .1)],
  ]);
  if (stand) {
    for (const sx of [-1, 1]) { const l = new THREE.Mesh(legGeo(.45, .45), vc()); l.position.set(sx * .11, hips - .02, 0); orient(l, new V3(sx * .06, -1, .04), new V3(0, 0, 1)); pad.add(l); legs.push(l); }
  } else if (kneel) {
    const k = merge([[new THREE.BoxGeometry(.34, .16, .42), shorts, M4(0, .12, .14, -.5)]]); pad.add(new THREE.Mesh(k, vc()));
  } else if (legsOut) {
    for (const sx of [-1, 1]) { const up = cfg.hull === "bain" ? .75 : .05; const l = new THREE.Mesh(legGeo(.42, .4), vc()); l.position.set(sx * .1, .06, .05); orient(l, new V3(sx * .08, Math.sin(up), Math.cos(up)), new V3(0, Math.cos(up), -Math.sin(up))); pad.add(l); legs.push(l); }
  }

  // buste : tee-shirt technique, gilet d'aide à la flottabilité, sangles, boucles, dossard
  const torso = new THREE.Group(); torso.position.y = hips + .02; pad.add(torso);
  const TX = 1.2, TZ = .8;
  const lath = (pts, seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg).scale(TX, 1, TZ);
  const torsoGeo = merge([
    [lath([[0, -.02], [.14, -.02], [.152, .06], [.158, .18], [.172, .3], [.186, .4], [.18, .45], [.14, .5], [.07, .525], [0, .53]]), shirt],
    [lath([[.145, .05], [.176, .055], [.18, .12], [.19, .26], [.204, .36], [.198, .42], [.168, .452], [.13, .455]], 20), C.vest],
    [new THREE.TorusGeometry(.197, .011, 4, 28).rotateX(PI / 2).scale(TX, 1, TZ), "#15191c", M4(0, .15)],
    [new THREE.TorusGeometry(.206, .011, 4, 28).rotateX(PI / 2).scale(TX, 1, TZ), "#15191c", M4(0, .3)],
    [new THREE.BoxGeometry(.06, .035, .02), "#c9ced2", M4(0, .15, .2 * TZ - .005)],
    [new THREE.BoxGeometry(.06, .035, .02), "#c9ced2", M4(0, .3, .21 * TZ)],
    [new THREE.BoxGeometry(.012, .34, .012), "#15191c", M4(.0, .27, .196 * TZ + .006)],
    [new THREE.TorusGeometry(.1, .022, 5, 10, PI), C.vest, M4(.11, .42, 0, 0, PI / 2, 0, 1, .7, 1.1)],
    [new THREE.TorusGeometry(.1, .022, 5, 10, PI), C.vest, M4(-.11, .42, 0, 0, PI / 2, 0, 1, .7, 1.1)],
    [new THREE.BoxGeometry(.09, .05, .02), "#f2f2f2", M4(.09, .37, .2 * TZ - .01, 0, .3)], // petit logo
    [new THREE.SphereGeometry(.058, 10, 8), shirt, M4(.205, .425, -.01)],
    [new THREE.SphereGeometry(.058, 10, 8), shirt, M4(-.205, .425, -.01)],
  ]);
  const torsoMesh = new THREE.Mesh(torsoGeo, vc({ roughness: .7 })); torso.add(torsoMesh);
  if (!ghost) {
    const bibG = new THREE.CylinderGeometry(.212, .212, .2, 12, 1, true, PI - .72, 1.44).scale(TX, 1, TZ);
    const bib = new THREE.Mesh(bibG, new THREE.MeshStandardMaterial({ map: numberTex(cfg.num || "1", C.helmet === "#F4F1EA" ? "#FF7A1A" : C.helmet), roughness: .7 }));
    bib.position.y = .27; torso.add(bib);
  }

  // tête : visage, cheveux, casque à visière, lunettes miroir
  const headG = new THREE.Group(); headG.position.set(0, hips + .67, .01); pad.add(headG);
  const ponytail = (hsh >>> 11) % 3 === 0;
  const face = merge([
    [new THREE.SphereGeometry(.105, 20, 16), skin, M4(0, 0, 0, 0, 0, 0, .95, 1.08, 1.02)],
    [new THREE.SphereGeometry(.08, 14, 10), skin, M4(0, -.055, .03, 0, 0, 0, .92, .8, .98)],
    [new THREE.SphereGeometry(.022, 8, 6), skin, M4(0, -.012, .106, 0, 0, 0, .75, 1, 1.15)],
    [new THREE.SphereGeometry(.026, 8, 6), skin, M4(.1, -.008, -.005, 0, 0, 0, .45, 1, .8)],
    [new THREE.SphereGeometry(.026, 8, 6), skin, M4(-.1, -.008, -.005, 0, 0, 0, .45, 1, .8)],
    [new THREE.BoxGeometry(.035, .009, .01), "#7a3b32", M4(0, -.062, .1)],
    [new THREE.CylinderGeometry(.048, .052, .12, 10), skin, M4(0, -.13, -.012)],
    [new THREE.SphereGeometry(.104, 16, 12), hair, M4(0, -.012, -.028, 0, 0, 0, 1.02, .92, 1)],
    ponytail && [new THREE.SphereGeometry(.05, 10, 8), hair, M4(0, -.075, -.13, -.5, 0, 0, .55, 1.4, .6)],
  ]);
  headG.add(new THREE.Mesh(face, vc({ roughness: .65 })));
  const helmetC = new THREE.Color(C.helmet), helmDark = helmetC.clone().multiplyScalar(.55);
  const helmet = merge([
    [new THREE.SphereGeometry(.13, 24, 14, 0, PI * 2, 0, PI * .53), C.helmet, M4(0, .018, -.006, -.12, 0, 0, 1, .96, 1.08)],
    [new THREE.BoxGeometry(.17, .012, .07), helmDark, M4(0, .04, .128, -.32)],
    [new THREE.BoxGeometry(.022, .012, .08), "#15191c", M4(.045, .128, .0, -.1, 0, 0)],
    [new THREE.BoxGeometry(.022, .012, .08), "#15191c", M4(-.045, .128, .0, -.1, 0, 0)],
    [new THREE.BoxGeometry(.022, .012, .06), "#15191c", M4(0, .132, -.06, .35, 0, 0)],
    [new THREE.CylinderGeometry(.046, .046, .022, 14), helmDark, M4(.118, -.012, 0, 0, 0, PI / 2)],
    [new THREE.CylinderGeometry(.046, .046, .022, 14), helmDark, M4(-.118, -.012, 0, 0, 0, PI / 2)],
    [new THREE.TorusGeometry(.098, .006, 4, 18, PI), "#15191c", M4(0, -.02, .012, 0, 0, PI, 1, .95, 1)],
    [new THREE.BoxGeometry(.03, .06, .004), "#ffffff", M4(0, .1, .095, -.75, 0, 0)],
  ]);
  headG.add(new THREE.Mesh(helmet, gloss({ roughness: .3 })));
  const lensMat = ghost ? G({ color: lens }) : new THREE.MeshStandardMaterial({ color: lens, metalness: 1, roughness: .12 });
  const glasses = new THREE.Mesh(new THREE.CylinderGeometry(.113, .113, .032, 18, 1, true, -1.05, 2.1), lensMat);
  glasses.position.set(0, .012, .004); headG.add(glasses);

  // bras articulés (épaule → coude → main)
  const UA = .27, FA = .27;
  const armMat = vc({ roughness: .66 });
  const arms = [0, 1].map(() => {
    const up = new THREE.Mesh(limbGeo(.054, .045, UA, shirt), armMat);
    const fo = new THREE.Mesh(limbGeo(.043, .036, FA, skin, .046, skin, [.046]), armMat);
    pad.add(up, fo); return { up, fo };
  });

  // jambe du coup de pied : repliée et cachée dans le bateau, elle jaillit par-dessus le bord
  const kick = new THREE.Group(); kick.position.set(0, hips + .3, .12); kick.visible = false; pad.add(kick);
  kick.add(new THREE.Mesh(legGeo(.5, .5), vc()));

  // ---------- pagaie ----------
  const paddle = new THREE.Group(); paddle.position.set(0, hips + .43, .32); pad.add(paddle);
  const single = H.blade === "single";
  const shaftLen = single ? 1.45 : 2.1;
  const shaftParts = [[new THREE.CylinderGeometry(.016, .016, shaftLen, 10).rotateZ(PI / 2), gold ? "#d4a51c" : "#1b1e21"]];
  const grips = single ? [-.55, .45] : [-.38, .38];
  for (const gx of grips) shaftParts.push([new THREE.CylinderGeometry(.021, .021, .16, 10).rotateZ(PI / 2), "#3a4046", M4(gx)]);
  if (single) shaftParts.push([new THREE.BoxGeometry(.035, .035, .15), "#1b1e21", M4(-shaftLen / 2 - .01)], [new THREE.CylinderGeometry(.03, .03, .03, 10), "#1b1e21", M4(-shaftLen / 2 + .03, 0, 0, 0, 0, PI / 2)]);
  else { shaftParts.push([new THREE.CylinderGeometry(.02, .02, .05, 10).rotateZ(PI / 2), "#cfd6da"]); for (const sx of [-1, 1]) shaftParts.push([new THREE.TorusGeometry(.034, .008, 6, 14), "#1e2428", M4(sx * (shaftLen / 2 - .2), 0, 0, 0, PI / 2)]); }
  paddle.add(new THREE.Mesh(merge(shaftParts), vc({ roughness: .35, metalness: gold ? .8 : .25 })));
  const tipC = C.paddle === "#F4F1EA" ? "#1E2428" : "#F4F1EA";
  const bladeMat = ghost ? G({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .35, metalness: gold ? .8 : .05, clearcoat: .7, clearcoatRoughness: .1, side: THREE.DoubleSide });
  const blades = [];
  if (single) {
    const b = new THREE.Mesh(bladeGeometry(.5, .105, .105, C.paddle, tipC, true), bladeMat); b.position.x = shaftLen / 2; paddle.add(b); blades.push(b);
  } else for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(bladeGeometry(.46, .11, .088, C.paddle, tipC, false), bladeMat);
    b.position.x = sx * shaftLen / 2; b.rotation.order = "XYZ"; b.rotation.set(sx * .5, sx < 0 ? PI : 0, 0); paddle.add(b); blades.push(b);
  }
  if (stand) paddle.position.y = hips + .38;

  // étiquette (nom)
  if (opts.label && !ghost && !opts.paddlerOnly) {
    const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(opts.label, "rgba(0,0,0,0)", opts.labelColor || "#fff", 256, 64), depthTest: false, transparent: true }));
    lab.scale.set(2.4, .6, 1); lab.position.y = hips + 1.45; lab.renderOrder = 10; grp.add(lab); grp.userData.label = lab;
  }
  // ombre douce sur l'eau
  let shadow = null;
  if (!ghost && !opts.paddlerOnly) { const L = cfg.hull === "raft" ? 3.4 : H.len, W = cfg.hull === "raft" ? 2.2 : cfg.hull === "vaa" ? 2.4 : H.wid * 2; shadow = blobShadow(W * 1.25, L * 1.12, .4); shadow.position.set(cfg.hull === "vaa" ? -.6 : 0, .035, 0); grp.add(shadow); }

  // ---------- animation ----------
  const S = new V3(), Hd = new V3(), E = new V3(), D = new V3(), P = new V3(), Z = new V3(0, 0, 1), tmp = new V3();
  const place = (mesh, from, to, L) => { D.subVectors(to, from); const d = D.length(); mesh.position.copy(from); mesh.quaternion.setFromUnitVectors(Z, D.multiplyScalar(1 / Math.max(1e-4, d))); mesh.scale.set(1, 1, d / L); };
  const shoulderY = .425;
  grp.userData = Object.assign(grp.userData, { body, paddle, blades, single, shaftLen, H, pad, head: headG, headParts: [headG], shadow,
    // phase : 0..2π, un coup de pagaie par demi-tour (double) ou par tour (simple)
    animate(phase, effort, steer = 0, side = -1, swing = null) {
      const e = Math.min(1, effort);
      if (single) {
        const ph = Math.sin(phase), sd = side > 0 ? -1 : 1; // side > 0 : pagaie passée à gauche
        paddle.rotation.set(0, 0, 0);
        paddle.rotation.z = sd * (-1.2 + .15 * ph * e);  // pagaie presque verticale, du côté choisi
        paddle.rotation.y = sd * (-ph * .7 * e) - steer * .3;
        paddle.position.x = .05;
      } else {
        paddle.rotation.z = Math.sin(phase) * .55 * Math.max(.25, e);
        paddle.rotation.y = Math.cos(phase) * .45 * e - steer * .25;
        paddle.position.x = 0;
      }
      let kickSide = 0;
      if (swing) {
        // coup de pied : on se penche du côté opposé et la jambe se détend vers le rival
        const k = swing.k, sd = swing.side || 1;
        const ek = k < .35 ? Math.sin(k / .35 * PI / 2) : Math.cos((k - .35) / .65 * PI / 2); // détente sèche, retour plus lent
        kick.visible = true; kickSide = sd;
        kick.scale.set(sd * (.25 + .85 * ek), 1, 1);
        kick.rotation.z = sd * (.9 - .65 * ek);
        pad.rotation.z = -sd * .38 * ek;
        paddle.rotation.z += -sd * .5 * ek;
      } else if (kick.visible) { kick.visible = false; pad.rotation.z = 0; }
      if (legs.length === 2) { legs[1].visible = kickSide <= 0; legs[0].visible = kickSide >= 0; }
      // buste : rotation avec le coup, penché en avant selon l'effort
      torso.rotation.y = paddle.rotation.y * .55;
      torso.rotation.x = .08 + .1 * e;
      headG.rotation.y = paddle.rotation.y * .2 - steer * .25;
      headG.position.z = .01 + .06 * torso.rotation.x;
      // mains sur le manche, coudes qui plient vers l'extérieur
      paddle.updateMatrix(); torso.updateMatrix();
      for (let k = 0; k < 2; k++) {
        const sx = k ? 1 : -1, along = single ? (k ? .45 : -.55) : (k ? .38 : -.38);
        Hd.set(along, 0, 0).applyMatrix4(paddle.matrix);
        S.set(sx * .205, shoulderY, -.01).applyMatrix4(torso.matrix);
        D.subVectors(Hd, S); let d = D.length(); const reach = UA + FA;
        const st = d > reach * .985 ? d / (reach * .985) : 1; // bras « élastiques » quand la pagaie s'allonge (pouvoir)
        const a = UA * st, b = FA * st; d = Math.max(.08, Math.min(d, (a + b) * .999));
        const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
        D.normalize();
        P.set(sx * .9, -.65, -.35); P.addScaledVector(D, -P.dot(D)).normalize();
        E.copy(S).addScaledVector(D, a * cosA).addScaledVector(P, a * sinA);
        const A = arms[k];
        place(A.up, S, E, UA); place(A.fo, E, tmp.copy(Hd), FA);
      }
    },
  });
  grp.userData.animate(0, 0);
  // tandem : un second pagayeur dans le cockpit arrière, avec ses propres couleurs
  if (H.tandem && !opts.paddlerOnly) {
    const c2 = opts.crew2 || {};
    const mate = makeBoat({ ...cfg, name: c2.name || (cfg.name || "") + " 2", num: c2.num || cfg.num, colors: { ...C, vest: c2.vest || C.vest, helmet: c2.helmet || C.helmet } }, { paddlerOnly: true, seatZ: -TANDEM_Z, ghost });
    const ud2 = mate.userData;
    body.add(ud2.pad);
    grp.userData.crew2 = ud2;
  }
  return grp;
}

// Coque seule (décor : kayaks posés sur le ponton)
export function hullProp(len, wid, colors) {
  const F = hullForm(len, wid, .24);
  const g = hullGeometry(F, { hull: colors.hull, deck: colors.deck || colors.hull, stripe: colors.stripe || "#1E2428", trim: "#15191c", pad: "#2b2f33" }, { stripeOn: true });
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.27, .028, 6, 20), new THREE.MeshStandardMaterial({ color: "#15191c", roughness: .5 }));
  ring.rotation.x = PI / 2; ring.scale.set(1, 1.55, 1); ring.position.y = F.deckH(0); m.add(ring);
  return m;
}

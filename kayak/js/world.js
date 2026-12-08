// Monde 3D : terrain, eau animée, arbres, rochers, portes, arches, et modèles de bateaux.
import * as THREE from "../vendor/three.module.min.js";
import { HULLS } from "./data.js";
import { rng, pointAtS } from "./course.js";

export { THREE };

const SKY_TOP = new THREE.Color("#5fa8d8"), SKY_HOR = new THREE.Color("#cfe6ea"), FOG = new THREE.Color("#b9d8dc");

// ---------- eau ----------
const waterVS = `
attribute float foam; attribute float cur;
varying vec2 vUv; varying float vFoam; varying float vCur; varying float vDepth;
void main(){ vUv=uv; vFoam=foam; vCur=cur; vec4 mv=modelViewMatrix*vec4(position,1.); vDepth=-mv.z; gl_Position=projectionMatrix*mv; }`;
const waterFS = `
uniform float uTime; uniform vec3 uFog; uniform float uNear; uniform float uFar;
varying vec2 vUv; varying float vFoam; varying float vCur; varying float vDepth;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return n(p)*.55+n(p*2.1+3.1)*.28+n(p*4.3+7.7)*.17; }
void main(){
  float side=abs(vUv.x);
  float v=vUv.y-uTime*(vCur+.25);
  vec2 q=vec2(vUv.x*3.,v*.18);
  float a=fbm(q+vec2(0.,uTime*.05));
  vec3 deep=vec3(.05,.27,.31), shal=vec3(.18,.55,.52), sky=vec3(.62,.82,.86);
  vec3 col=mix(deep,shal,smoothstep(.45,1.,side)*.8+a*.25);
  float rip=smoothstep(.62,.9,fbm(vec2(vUv.x*7.,v*.55)+a));
  col=mix(col,sky,rip*.35);
  float f=vFoam*smoothstep(.62-vFoam*.35,.85,fbm(vec2(vUv.x*9.,v*1.1)+a*1.5));
  f+=smoothstep(.86,1.,side)*smoothstep(.45,.8,fbm(vec2(vUv.x*12.,v*1.4)))*.8;
  col=mix(col,vec3(.93,.98,.98),clamp(f,0.,1.));
  float fogf=smoothstep(uNear,uFar,vDepth);
  gl_FragColor=vec4(mix(col,uFog,fogf),.93);
}`;

export function buildWorld(C, opts = {}) {
  const scene = new THREE.Scene();
  const r = rng((C.def.seed || 3) * 7 + C.n);
  scene.fog = new THREE.Fog(FOG, 120, 520);
  // ciel
  const skyGeo = new THREE.SphereGeometry(900, 24, 12);
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: SKY_TOP }, hor: { value: SKY_HOR } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ float t=clamp(normalize(vP).y*2.2,0.,1.); gl_FragColor=vec4(mix(hor,top,t),1.); }" });
  const sky = new THREE.Mesh(skyGeo, skyMat); sky.renderOrder = -1; scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xd8f0ff, 0x4a6a3a, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.7); sun.position.set(-120, 200, 80); scene.add(sun);

  const { mnx, mxx, mnz, mxz } = C.bounds;
  const cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2;

  // ---------- grille d'accès rapide aux échantillons ----------
  const CELL = 16, grid = new Map();
  for (let i = 0; i < C.n; i++) { const k = Math.floor(C.x[i] / CELL) + "," + Math.floor(C.z[i] / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const nearest = (px, pz, rad = 4) => {
    const gx = Math.floor(px / CELL), gz = Math.floor(pz / CELL); let best = -1, bd = 1e18;
    for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) {
      const L = grid.get((gx + a) + "," + (gz + b)); if (!L) continue;
      for (const i of L) { const d = (C.x[i] - px) ** 2 + (C.z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    return [best, Math.sqrt(bd)];
  };

  // ---------- terrain ----------
  const M = 170, sizeX = mxx - mnx + 2 * M, sizeZ = mxz - mnz + 2 * M;
  const cell = Math.max(1.6, Math.sqrt(sizeX * sizeZ / 52000));
  const nx = Math.ceil(sizeX / cell), nz = Math.ceil(sizeZ / cell);
  const tg = new THREE.PlaneGeometry(sizeX, sizeZ, nx, nz); tg.rotateX(-Math.PI / 2); tg.translate(cx, 0, cz);
  const pos = tg.attributes.position, cols = new Float32Array(pos.count * 3);
  const hMean = C.closed ? 0 : (C.h[0] + C.h[C.n - 1]) / 2;
  const cliffs = C.def.cliffs || 0;
  const noise2 = (x, z) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017 - .4) + .5 * Math.sin(x * .053 - z * .041) + .25 * Math.sin(x * .13 + z * .11);
  const cGrass = new THREE.Color("#4f8a3c"), cGrass2 = new THREE.Color("#6f9a45"), cMud = new THREE.Color("#7a6a4c"), cBed = new THREE.Color("#2f4a44"), cRock = new THREE.Color("#7d8582"), cSand = new THREE.Color("#b9a77d");
  const tmp = new THREE.Color();
  for (let v = 0; v < pos.count; v++) {
    const px = pos.getX(v), pz = pos.getZ(v);
    const [i, d] = nearest(px, pz);
    let y, col;
    const nn = noise2(px, pz);
    if (i < 0) { y = hMean + 7 + nn * 5 + cliffs * 10; col = tmp.copy(cGrass).lerp(cRock, cliffs * .5); }
    else {
      const hw = C.w[i], hs = C.h[i], t = d - hw;
      if (t < 0) { const q = d / hw; y = hs - .5 - 1.4 * (1 - q * q); col = tmp.copy(cBed); }
      else {
        const bank = Math.min(t, 5) / 5;
        const hill = THREE.MathUtils.smoothstep(t, 7, 70);
        y = hs + bank * (1.3 + cliffs * 3) + hill * (5 + nn * 5 + cliffs * 22) + Math.max(0, t - 70) * .05;
        if (t < 2.6) col = tmp.copy(C.foam[i] > .3 || cliffs ? cRock : cMud).lerp(cSand, .3);
        else col = tmp.copy(cGrass).lerp(cGrass2, .5 + .5 * Math.sin(px * .07 + pz * .05) * Math.cos(pz * .03)).lerp(cRock, Math.min(1, cliffs * (1 - hill * .2) * (t < 30 ? .9 : .3)));
      }
    }
    pos.setY(v, y); cols[v * 3] = col.r; cols[v * 3 + 1] = col.g; cols[v * 3 + 2] = col.b;
  }
  tg.setAttribute("color", new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  scene.add(terrain);
  // sol lointain
  const far = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: cliffs ? "#6b7f63" : "#4f8a3c" }));
  far.position.set(cx, hMean + 3 + cliffs * 8, cz); scene.add(far);
  // montagnes
  const mg = new THREE.ConeGeometry(1, 1, 6); const mm = new THREE.MeshLambertMaterial({ color: "#6e8f98", flatShading: true });
  const mtn = new THREE.InstancedMesh(mg, mm, 40), mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const R0 = Math.max(sizeX, sizeZ) / 2 + 160;
  for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2 + r() * .1, rr = R0 + r() * 220, hh = 60 + r() * 140 + cliffs * 60;
    pv.set(cx + Math.cos(a) * rr, hMean + hh / 2 - 4, cz + Math.sin(a) * rr); sv.set(60 + r() * 90, hh, 60 + r() * 90); q.setFromEuler(new THREE.Euler(0, r() * 3, 0)); mx.compose(pv, q, sv); mtn.setMatrixAt(k, mx); }
  scene.add(mtn);

  // ---------- eau ----------
  const segN = C.closed ? C.n + 1 : C.n;
  const wp = new Float32Array(segN * 2 * 3), wu = new Float32Array(segN * 2 * 2), wf = new Float32Array(segN * 2), wc = new Float32Array(segN * 2), idx = [];
  for (let j = 0; j < segN; j++) {
    const i = j % C.n, ww = C.w[i] + 2.2, sv2 = j === C.n ? C.L : C.s[i];
    for (let side = 0; side < 2; side++) {
      const u = side ? ww : -ww, o = (j * 2 + side);
      wp[o * 3] = C.x[i] - C.tz[i] * u; wp[o * 3 + 1] = C.h[i]; wp[o * 3 + 2] = C.z[i] + C.tx[i] * u;
      wu[o * 2] = side ? 1 : -1; wu[o * 2 + 1] = sv2 / 6;
      wf[o] = C.foam[i]; wc[o] = C.cur[i] / 6; // uv.y = s/6
    }
    if (j < segN - 1) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute("position", new THREE.BufferAttribute(wp, 3)); wg.setAttribute("uv", new THREE.BufferAttribute(wu, 2));
  wg.setAttribute("foam", new THREE.BufferAttribute(wf, 1)); wg.setAttribute("cur", new THREE.BufferAttribute(wc, 1)); wg.setIndex(idx);
  const waterMat = new THREE.ShaderMaterial({ vertexShader: waterVS, fragmentShader: waterFS, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFog: { value: FOG }, uNear: { value: 120 }, uFar: { value: 520 } } });
  const water = new THREE.Mesh(wg, waterMat); water.renderOrder = 1; scene.add(water);
  // lac au bout des prolongements (évite l'eau qui s'arrête net)
  if (!C.closed) for (const i of [0, C.n - 1]) {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(C.w[i] + 3, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#2e7f86" }));
    pool.position.set(C.x[i], C.h[i] - .02, C.z[i]); scene.add(pool);
  }

  // ---------- rochers ----------
  const rockGeo = new THREE.DodecahedronGeometry(1, 0), rockMat = new THREE.MeshLambertMaterial({ color: "#6c7472", flatShading: true });
  const foamMat = new THREE.MeshBasicMaterial({ color: "#f2fbfb", transparent: true, opacity: .55, depthWrite: false });
  const foamGeo = new THREE.RingGeometry(1, 1.6, 18).rotateX(-Math.PI / 2);
  for (const rk of C.rocks) {
    const m = new THREE.Mesh(rockGeo, rockMat); m.position.set(rk.x, rk.h + rk.r * .15, rk.z);
    m.scale.set(rk.r * 1.05, rk.r * .9, rk.r * 1.05); m.rotation.set(r() * 3, r() * 3, r() * 3); scene.add(m);
    const f = new THREE.Mesh(foamGeo, foamMat); f.position.set(rk.x, rk.h + .04, rk.z); f.scale.setScalar(rk.r); f.renderOrder = 2; scene.add(f);
  }

  // ---------- arbres et rochers de berge ----------
  const trees = [], bankRocks = [];
  const tries = Math.min(5000, sizeX * sizeZ / 90);
  for (let k = 0; k < tries && trees.length < 900; k++) {
    const px = mnx - M + r() * sizeX, pz = mnz - M + r() * sizeZ;
    const [i, d] = nearest(px, pz); const hw = i >= 0 ? C.w[i] : 0;
    if (i >= 0 && d < hw + 6) continue;
    if (i >= 0 && d < hw + 14 && r() < .5) { bankRocks.push([px, pz]); continue; }
    if (cliffs && r() < .45) continue;
    trees.push([px, pz]);
  }
  const yAt = (px, pz) => { // hauteur du terrain approchée
    const [i, d] = nearest(px, pz); if (i < 0) return hMean + 7 + noise2(px, pz) * 5 + cliffs * 10;
    const t = d - C.w[i], nn = noise2(px, pz); return C.h[i] + Math.min(t, 5) / 5 * (1.3 + cliffs * 3) + THREE.MathUtils.smoothstep(t, 7, 70) * (5 + nn * 5 + cliffs * 22) + Math.max(0, t - 70) * .05;
  };
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 5.5, 7), new THREE.MeshLambertMaterial({ color: "#2f6b3a", flatShading: true }), trees.length);
  const crown2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.3, 0), new THREE.MeshLambertMaterial({ color: "#5c8f3a", flatShading: true }), trees.length);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22, .3, 2.2, 5), new THREE.MeshLambertMaterial({ color: "#5a4130" }), trees.length);
  let c1 = 0, c2 = 0;
  trees.forEach(([px, pz], k) => {
    const y = yAt(px, pz) - .2, s2 = .8 + r() * .8;
    pv.set(px, y + 1.1 * s2, pz); sv.set(s2, s2, s2); q.identity(); mx.compose(pv, q, sv); trunk.setMatrixAt(k, mx);
    if (r() < .62) { pv.set(px, y + 4.6 * s2, pz); mx.compose(pv, q, sv); crown.setMatrixAt(c1++, mx); }
    else { pv.set(px, y + 3.6 * s2, pz); mx.compose(pv, q, sv); crown2.setMatrixAt(c2++, mx); }
  });
  crown.count = c1; crown2.count = c2;
  scene.add(trunk, crown, crown2);
  const br = new THREE.InstancedMesh(rockGeo, rockMat, bankRocks.length);
  bankRocks.forEach(([px, pz], k) => { const s2 = .5 + r() * 1.4; pv.set(px, yAt(px, pz), pz); sv.set(s2, s2 * .7, s2); q.setFromEuler(new THREE.Euler(r(), r() * 3, r())); mx.compose(pv, q, sv); br.setMatrixAt(k, mx); });
  scene.add(br);

  // ---------- portes ----------
  const gateObjs = [];
  const poleTex = stripeTex("#2fbf5f"), poleMat = new THREE.MeshLambertMaterial({ map: poleTex });
  const wireMat = new THREE.LineBasicMaterial({ color: "#222" });
  for (const g of C.gates) {
    const grp = new THREE.Group();
    const y0 = g.h + .35;
    const pls = [g.p1, g.p2].map(p => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1.9, 8), poleMat); m.position.set(p[0], y0 + .95, p[1]); grp.add(m); return m; });
    // câble au-dessus de la rivière
    const i = g.i, ww = C.w[i] + 4;
    const a = [C.x[i] + C.tz[i] * ww, C.z[i] - C.tx[i] * ww], b = [C.x[i] - C.tz[i] * ww, C.z[i] + C.tx[i] * ww];
    const wg2 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], y0 + 3.2, a[1]), new THREE.Vector3(b[0], y0 + 3.2, b[1])]);
    grp.add(new THREE.Line(wg2, wireMat));
    for (const p of [g.p1, g.p2]) grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p[0], y0 + 1.9, p[1]), new THREE.Vector3(p[0], y0 + 3.2, p[1])]), wireMat));
    // numéro
    const num = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: textTex(String(g.k + 1), "#2fbf5f", "#fff", 64), side: THREE.DoubleSide }));
    num.position.set(g.cx, y0 + 2.75, g.cz); num.rotation.y = Math.atan2(C.tx[i], C.tz[i]); grp.add(num);
    // poteaux de berge
    for (const p of [a, b]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, 4.2, 6), new THREE.MeshLambertMaterial({ color: "#444" })); m.position.set(p[0], y0 + 1.6, p[1]); grp.add(m); }
    scene.add(grp);
    gateObjs.push({ grp, pls, num });
  }

  // ---------- arches départ / arrivée ----------
  const arch = (sv, label, col) => {
    const p = pointAtS(C, sv), ww = p.w + 2.5, grp = new THREE.Group();
    const a = [p.x + p.tz * ww, p.z - p.tx * ww], b = [p.x - p.tz * ww, p.z + p.tx * ww];
    const postM = new THREE.MeshLambertMaterial({ color: "#20282b" });
    for (const q2 of [a, b]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.5, 6.5, .5), postM); m.position.set(q2[0], p.h + 3.1, q2[1]); grp.add(m); }
    const len = ww * 2;
    const ban = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, .2), [postM, postM, postM, postM, new THREE.MeshBasicMaterial({ map: bannerTex(label, col) }), new THREE.MeshBasicMaterial({ map: bannerTex(label, col) })]);
    ban.position.set(p.x, p.h + 6, p.z); ban.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI / 2 - Math.PI / 2; ban.lookAt(p.x + p.tx, p.h + 6, p.z + p.tz);
    grp.add(ban);
    // bouées
    const bm = new THREE.MeshLambertMaterial({ color: col });
    for (let k = 0; k <= 8; k++) { const u = -p.w + 2 * p.w * k / 8; const m = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), bm); m.position.set(p.x - p.tz * u, p.h + .05, p.z + p.tx * u); grp.add(m); }
    scene.add(grp);
  };
  if (C.closed) arch(0.01, "DÉPART · ARRIVÉE", "#FF7A1A");
  else { arch(C.sStart, "DÉPART", "#FF7A1A"); arch(C.sEnd, "ARRIVÉE", "#3BD67F"); }

  // couloirs (sprint)
  if (C.def.sprint) {
    const lanes = 5, lm = new THREE.MeshLambertMaterial({ color: "#ffd23d" }), lg = new THREE.SphereGeometry(.18, 8, 6);
    const total = Math.floor((C.sEnd - C.sStart) / 5);
    const inst = new THREE.InstancedMesh(lg, lm, (lanes - 1) * (total + 1)); let c = 0;
    for (let l = 1; l < lanes; l++) { const u = -C.w[0] + 2 * C.w[0] * l / lanes; for (let k = 0; k <= total; k++) { const p = pointAtS(C, C.sStart + k * 5, u); pv.set(p.x, p.h + .05, p.z); sv.set(1, 1, 1); q.identity(); mx.compose(pv, q, sv); inst.setMatrixAt(c++, mx); } }
    scene.add(inst);
    for (let k = 1; k < 4; k++) { // panneaux 50 m
      const p = pointAtS(C, C.sStart + k * 50, C.w[0] + 2.5), m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: textTex(k * 50 + " m", "#0B1D21", "#FFC83D", 128, 64), side: THREE.DoubleSide }));
      m.position.set(p.x, p.h + 2, p.z); m.lookAt(p.x - p.tx, p.h + 2, p.z - p.tz); scene.add(m);
    }
  }

  return {
    scene, water, gateObjs, yAt,
    update(t) { waterMat.uniforms.uTime.value = t; },
    dispose() { scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(mm => { mm.map?.dispose?.(); mm.dispose?.(); }); }); },
  };
}

// ---------- textures ----------
function stripeTex(col) {
  const c = document.createElement("canvas"); c.width = 8; c.height = 64; const x = c.getContext("2d");
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#ffffff" : col; x.fillRect(0, i * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function textTex(txt, bg, fg, w = 64, h = w) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = `900 ${Math.round(h * .62)}px "Saira Condensed", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bannerTex(txt, col) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 96; const x = c.getContext("2d");
  x.fillStyle = "#0B1D21"; x.fillRect(0, 0, 1024, 96); x.fillStyle = col; x.fillRect(0, 0, 1024, 8); x.fillRect(0, 88, 1024, 8);
  x.fillStyle = "#fff"; x.font = '900 60px "Saira Condensed", sans-serif'; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(txt + "  ·  PAGAIE  ·  " + txt, 512, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- bateaux ----------
function hullGeometry(len, wid, depth, opts = {}) {
  // ellipsoïde déformé : pointe à l'avant et à l'arrière, pont bombé, coque en V
  const g = new THREE.SphereGeometry(1, 28, 14);
  const p = g.attributes.position, cols = new Float32Array(p.count * 3);
  const hullC = new THREE.Color(opts.hull), deckC = new THREE.Color(opts.deck), strC = new THREE.Color(opts.stripe);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const zz = Math.min(.9999, Math.abs(z));
    const k = Math.pow(1 - zz * zz, opts.blunt ? .2 : .75) / Math.max(.0001, Math.sqrt(1 - zz * zz));
    x *= k; if (opts.blunt) y *= Math.pow(1 - zz * zz, .05) / Math.max(.0001, Math.sqrt(1 - zz * zz)) * .9 + .1;
    const top = y > 0;
    y = top ? y * .55 : y;
    let c = top ? deckC : hullC;
    if (top && opts.stripeOn && Math.abs(x) < .16) c = strC;
    p.setXYZ(i, x * wid / 2, y * depth, z * len / 2);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
  return g;
}

const SKIN = ["#f1c7a5", "#d9a47f", "#a8714e", "#6f4a33"];

export function makeBoat(cfg, opts = {}) {
  const H = HULLS[cfg.hull] || HULLS.slalom, C = cfg.colors;
  const grp = new THREE.Group(), body = new THREE.Group(); grp.add(body);
  const std = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .45, metalness: H.gold ? .8 : .05, ...extra });
  const ghost = opts.ghost;
  const mat = c => ghost ? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .35, depthWrite: false }) : std(c);
  let seatY = .16, seatZ = 0, paddlerScale = 1;

  if (cfg.hull === "raft") {
    const tube = new THREE.Mesh(new THREE.TorusGeometry(.95, .32, 10, 24), mat(C.hull)); tube.rotation.x = Math.PI / 2; tube.scale.set(.85, 1.6, 1); tube.position.y = .2; body.add(tube);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .08, 20), mat(C.deck)); floor.scale.set(.85, 1, 1.6); floor.position.y = .02; body.add(floor);
    seatY = .25;
  } else if (cfg.hull === "bain") {
    const tub = new THREE.Mesh(new THREE.CapsuleGeometry(.42, 1, 6, 14), mat(C.hull)); tub.rotation.x = Math.PI / 2; tub.scale.set(1, 1, .7); tub.position.y = .18; body.add(tub);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.42, .06, 8, 20), mat("#ffffff")); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.9, 1); rim.position.y = .46; body.add(rim);
    if (!ghost) { const duck = new THREE.Group(); const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), std("#FFD23D")); const h = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), std("#FFD23D")); h.position.set(0, .12, .06); const bk = new THREE.Mesh(new THREE.ConeGeometry(.03, .08, 6), std("#FF7A1A")); bk.rotation.x = Math.PI / 2; bk.position.set(0, .12, .15); duck.add(b, h, bk); duck.position.set(0, .55, .78); body.add(duck); }
    seatY = .2; seatZ = -.15;
  } else if (cfg.hull === "sup") {
    const board = new THREE.Mesh(hullGeometry(H.len, H.wid, .14, { hull: C.hull, deck: C.deck, stripe: C.stripe, stripeOn: cfg.stripe, blunt: true }), ghost ? mat(C.hull) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }));
    board.position.y = .03; body.add(board); seatY = .1;
  } else {
    const hm = ghost ? mat(C.hull) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: H.gold ? .75 : .05 });
    const hull = new THREE.Mesh(hullGeometry(H.len, H.wid, cfg.hull === "canoe" ? .3 : .26, { hull: C.hull, deck: C.deck, stripe: C.stripe, stripeOn: cfg.stripe }), hm);
    hull.position.y = .05; body.add(hull);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.27, .04, 6, 18), mat("#1b1f22")); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 1.5, 1); ring.position.y = .19; body.add(ring);
    if (cfg.hull === "vaa") { // balancier
      const ama = new THREE.Mesh(hullGeometry(2.2, .22, .14, { hull: C.deck, deck: C.deck, stripe: C.deck }), ghost ? mat(C.deck) : new THREE.MeshStandardMaterial({ vertexColors: true }));
      ama.position.set(-1.5, .04, .2); body.add(ama);
      for (const zb of [.9, -.4]) { const bm = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.6, 6), mat("#6B4A2E")); bm.rotation.z = Math.PI / 2; bm.position.set(-.75, .32, zb); body.add(bm); }
    }
    if (cfg.hull === "mer" && !ghost) { const rud = new THREE.Mesh(new THREE.BoxGeometry(.02, .3, .25), std("#1b1f22")); rud.position.set(0, .05, -H.len / 2 - .05); body.add(rud); }
  }

  // kayakiste
  const pad = new THREE.Group(); body.add(pad);
  const kneel = H.seat === "kneel", stand = H.seat === "stand";
  pad.position.set(0, seatY, seatZ);
  const torsoH = .52;
  const hips = stand ? .95 : kneel ? .32 : 0;
  if (stand) { for (const sx of [-.12, .12]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .9, 6), mat("#22303a")); leg.position.set(sx, .45, 0); pad.add(leg); } }
  if (kneel) { const thigh = new THREE.Mesh(new THREE.BoxGeometry(.34, .16, .4), mat("#22303a")); thigh.position.set(0, .12, .12); pad.add(thigh); }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.17, .21, torsoH, 10), mat(C.vest)); torso.position.y = hips + torsoH / 2 + .02; pad.add(torso);
  const skin = SKIN[(cfg.num?.charCodeAt?.(0) || 3) % 4];
  const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 10), mat(skin)); head.position.y = hips + torsoH + .17; pad.add(head);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(.145, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(C.helmet)); helm.position.y = head.position.y + .02; helm.rotation.x = -.15; pad.add(helm);
  // bras
  const armM = mat(C.vest);
  const arms = [0, 1].map(() => { const a = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, 1, 6), armM); a.geometry.translate(0, .5, 0); a.geometry.rotateX(Math.PI / 2); pad.add(a); return a; });
  const shoulderY = hips + torsoH - .05;
  // pagaie
  const paddle = new THREE.Group(); paddle.position.set(0, shoulderY, .32); pad.add(paddle);
  const single = H.blade === "single";
  const shaftLen = single ? 1.45 : 2.1;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, shaftLen, 6), mat("#20262a")); shaft.rotation.z = Math.PI / 2; paddle.add(shaft);
  const bladeGeo = new THREE.BoxGeometry(.42, .025, .17);
  const blades = [];
  if (single) { const b = new THREE.Mesh(bladeGeo, mat(C.paddle)); b.position.x = shaftLen / 2; paddle.add(b); blades.push(b); const tg = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, .14), mat("#20262a")); tg.position.x = -shaftLen / 2; paddle.add(tg); }
  else for (const sx of [-1, 1]) { const b = new THREE.Mesh(bladeGeo, mat(C.paddle)); b.position.x = sx * shaftLen / 2; b.rotation.x = sx * .5; paddle.add(b); blades.push(b); }
  if (stand) paddle.position.y = shoulderY - .05;
  if (opts.label && !ghost) {
    const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(opts.label, "rgba(0,0,0,0)", opts.labelColor || "#fff", 256, 64), depthTest: false, transparent: true }));
    lab.scale.set(2.4, .6, 1); lab.position.y = hips + 1.35; lab.renderOrder = 10; grp.add(lab); grp.userData.label = lab;
  }
  if (!ghost) body.traverse(o => { o.castShadow = false; });

  const hA = new THREE.Vector3(), hB = new THREE.Vector3(), sh = new THREE.Vector3();
  grp.userData = Object.assign(grp.userData, { body, paddle, blades, single, shaftLen, H, pad,
    // phase : 0..2π, un coup de pagaie par demi-tour (double) ou par tour (simple)
    animate(phase, effort, steer = 0) {
      const e = Math.min(1, effort);
      if (single) {
        const ph = Math.sin(phase);
        paddle.rotation.set(0, 0, 0);
        paddle.rotation.z = -1.2 + .15 * ph * e;        // pagaie presque verticale, côté droit
        paddle.rotation.y = -ph * .7 * e - steer * .3;
        paddle.position.x = .05;
      } else {
        paddle.rotation.z = Math.sin(phase) * .55 * Math.max(.25, e);
        paddle.rotation.y = Math.cos(phase) * .45 * e - steer * .25;
        paddle.position.x = 0;
      }
      torso.rotation.y = paddle.rotation.y * .5;
      // mains sur le manche
      paddle.updateMatrix(); paddle.updateMatrixWorld(true);
      for (let k = 0; k < 2; k++) {
        const along = single ? (k ? .45 : -.55) : (k ? .38 : -.38);
        hA.set(along, 0, 0).applyMatrix4(paddle.matrix);
        sh.set(k ? .19 : -.19, shoulderY, .02);
        if (single) sh.x = k ? .19 : -.19;
        const a = arms[k]; a.position.copy(sh); a.lookAt(hB.copy(hA).applyMatrix4(pad.matrixWorld)); a.scale.z = sh.distanceTo(hA);
      }
    },
  });
  grp.userData.animate(0, 0);
  return grp;
}

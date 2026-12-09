// Monde 3D : biomes, ciel, montagnes, terrain, eau (ou lave) animée, arbres, rochers, portes, arches, et modèles de bateaux.
import * as THREE from "../vendor/three.module.min.js";
import { HULLS } from "./data.js?v=8";
import { rng, pointAtS } from "./course.js?v=8";

export { THREE };

// ---------- biomes ----------
const col = c => new THREE.Color(c);
export const BIOME_LOOKS = {
  foret: {
    skyTop: "#2f73c0", skyHor: "#d4e6ea", sun: "#fff1d2", sunDir: [-.5, .42, .35], fog: "#c9dde2", fogNear: 160, fogFar: 900,
    hemiSky: "#dff1ff", hemiGround: "#4a6a3a", hemiI: 1.05, sunI: 2.1,
    deep: "#0b3a42", shal: "#2d7a74", foam: "#eef8f8", lava: 0,
    bed: "#3a4a40", mud: "#6d5f45", grass: "#4a7d33", grass2: "#6e9440", rock: "#7b807c", sand: "#b7a67c", snow: "#f3f6f8",
    trees: [["pine", .6], ["broad", .4]], density: 1, mtnNear: "#4f6b4f", mtnFar: "#7d8f99", snowLine: .55, clouds: "#ffffff", cloudN: 26,
    spray: "#f3fbfb", rockCol: "#6c7472",
  },
  lave: {
    skyTop: "#1c0a08", skyHor: "#d0582a", sun: "#ffb27a", sunDir: [.3, .18, -.6], fog: "#5e2618", fogNear: 70, fogFar: 520,
    hemiSky: "#ff9466", hemiGround: "#ff4d10", hemiI: .9, sunI: 1.2,
    deep: "#ff5a0a", shal: "#ffb21f", foam: "#fff0a0", lava: 1,
    bed: "#120c0a", mud: "#3a1c12", grass: "#2a2422", grass2: "#3b2e28", rock: "#4b3b35", sand: "#5a4a44", snow: "#4b3b35",
    trees: [["dead", 1]], density: .45, mtnNear: "#2a1c18", mtnFar: "#4a2a22", snowLine: 2, clouds: "#3a2a26", cloudN: 22,
    spray: "#ffb347", rockCol: "#2e2624", volcano: true, embers: true,
  },
  tropical: {
    skyTop: "#178ae0", skyHor: "#c9f2f6", sun: "#fff7e2", sunDir: [-.35, .62, .4], fog: "#c3ecf1", fogNear: 180, fogFar: 1000,
    hemiSky: "#e8fbff", hemiGround: "#d4bd84", hemiI: 1.15, sunI: 2.3,
    deep: "#05808f", shal: "#3fe2cf", foam: "#ffffff", lava: 0,
    bed: "#d9c690", mud: "#ead7a2", grass: "#2f8a35", grass2: "#62b23e", rock: "#8a8676", sand: "#f2e1ab", snow: "#2f8a35",
    trees: [["palm", .65], ["broad", .2], ["bush", .15]], density: 1.1, mtnNear: "#2f6e3e", mtnFar: "#6aa38a", snowLine: 2, clouds: "#ffffff", cloudN: 30,
    spray: "#ffffff", rockCol: "#7a7466", beach: true,
  },
};
export function biomeOf(def) { return BIOME_LOOKS[def?.biome] ? def.biome : "foret"; }

// ---------- eau / lave ----------
const waterVS = `
attribute float foam; attribute float cur;
varying vec2 vUv; varying float vFoam; varying float vCur; varying float vDepth; varying vec3 vW;
void main(){ vUv=uv; vFoam=foam; vCur=cur; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vDepth=-mv.z; gl_Position=projectionMatrix*mv; }`;
const waterFS = `
uniform float uTime; uniform vec3 uFog; uniform float uNear; uniform float uFar;
uniform vec3 uDeep; uniform vec3 uShal; uniform vec3 uFoamC; uniform vec3 uSky; uniform vec3 uSunDir; uniform vec3 uSunC; uniform float uLava;
varying vec2 vUv; varying float vFoam; varying float vCur; varying float vDepth; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return n(p)*.5+n(p*2.03+3.1)*.27+n(p*4.11+7.7)*.15+n(p*8.3+1.9)*.08; }
void main(){
  float side=abs(vUv.x);
  float v=vUv.y-uTime*(vCur+.25);
  vec2 q=vec2(vUv.x*3.,v*.18);
  float a=fbm(q+vec2(0.,uTime*.05));
  vec3 V=normalize(cameraPosition-vW);
  vec3 col;
  if(uLava>.5){
    float c=fbm(vec2(vUv.x*2.5,v*.22)+a*.6);
    float crust=smoothstep(.42,.62,c);
    float crack=1.-smoothstep(.0,.06,abs(c-.52));
    float pulse=.85+.15*sin(uTime*2.+vW.x*.1+vW.z*.13);
    col=mix(uShal*1.25*pulse,uDeep*.12,crust);
    col=mix(col,vec3(.08,.03,.02),crust*smoothstep(.6,.8,fbm(vec2(vUv.x*6.,v*.6))));
    col+=uFoamC*crack*.7*pulse;
    float f=vFoam*smoothstep(.5,.85,fbm(vec2(vUv.x*9.,v*1.1)+a*1.5));
    col=mix(col,uFoamC*1.2,clamp(f,0.,1.));
    col=mix(col,uShal,smoothstep(.88,1.,side)*.6);
  } else {
    float e=.06;
    float hx=fbm(vec2(vUv.x*7.,v*.5)+a)-fbm(vec2(vUv.x*7.+e,v*.5)+a);
    float hz=fbm(vec2(vUv.x*7.,v*.5)+a)-fbm(vec2(vUv.x*7.,v*.5+e)+a);
    vec3 N=normalize(vec3(hx*5.,1.,hz*5.));
    float fres=pow(1.-max(dot(N,V),0.),3.);
    vec3 base=mix(uDeep,uShal,smoothstep(.35,1.,side)*.85+a*.25);
    col=mix(base,uSky,clamp(fres*.75+.05,0.,.85));
    vec3 R=reflect(-uSunDir,N);
    float spec=pow(max(dot(R,V),0.),90.)*1.6+pow(max(dot(R,V),0.),12.)*.12;
    col+=uSunC*spec;
    float f=vFoam*smoothstep(.62-vFoam*.35,.85,fbm(vec2(vUv.x*9.,v*1.1)+a*1.5));
    f+=smoothstep(.84,1.,side)*smoothstep(.4,.8,fbm(vec2(vUv.x*12.,v*1.4)))*.85;
    col=mix(col,uFoamC,clamp(f,0.,1.));
  }
  float fogf=smoothstep(uNear,uFar,vDepth);
  gl_FragColor=vec4(mix(col,uFog,fogf),uLava>.5?1.:.94);
}`;

// ---------- géométrie fusionnée (arbres) ----------
function merge(parts) {
  let n = 0; const geos = parts.map(([g, c, m]) => { const gg = g.index ? g.toNonIndexed() : g.clone(); if (m) gg.applyMatrix4(m); gg.computeVertexNormals(); n += gg.attributes.position.count; return [gg, new THREE.Color(c)]; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3); let o = 0;
  for (const [g, c] of geos) {
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    for (let i = 0; i < g.attributes.position.count; i++) { Cc[(o + i) * 3] = c.r; Cc[(o + i) * 3 + 1] = c.g; Cc[(o + i) * 3 + 2] = c.b; }
    o += g.attributes.position.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(P, 3)); out.setAttribute("normal", new THREE.BufferAttribute(N, 3)); out.setAttribute("color", new THREE.BufferAttribute(Cc, 3));
  return out;
}
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sy = s, sz = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, sy, sz));
const TREE = {
  pine: () => merge([
    [new THREE.CylinderGeometry(.18, .3, 2.6, 6), "#5a3f2c", M4(0, 1.3)],
    [new THREE.ConeGeometry(2.3, 3.4, 8), "#24553a", M4(0, 3.3)],
    [new THREE.ConeGeometry(1.8, 3, 8), "#2b6340", M4(0, 4.8, 0, 0, .4)],
    [new THREE.ConeGeometry(1.2, 2.4, 8), "#347349", M4(0, 6.2, 0, 0, .8)],
  ]),
  broad: () => merge([
    [new THREE.CylinderGeometry(.22, .34, 3, 6), "#5d432f", M4(0, 1.5)],
    [new THREE.IcosahedronGeometry(1.9, 1), "#4d8a35", M4(0, 4.1, 0, 0, 0, 0, 1, .85, 1)],
    [new THREE.IcosahedronGeometry(1.4, 1), "#5e9b3d", M4(.9, 4.9, .4)],
    [new THREE.IcosahedronGeometry(1.3, 1), "#3f7a2e", M4(-.9, 3.7, -.5)],
  ]),
  palm: () => {
    const parts = []; let x = 0, y = 0;
    for (let k = 0; k < 7; k++) { const nx = x + .12 * k * .5; parts.push([new THREE.CylinderGeometry(.2 - k * .012, .24 - k * .012, 1.05, 7), k % 2 ? "#8a6a45" : "#9c7b52", M4((x + nx) / 2, y + .5, 0, 0, 0, -.06 * k)]); x = nx; y += 1; }
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; parts.push([new THREE.ConeGeometry(.42, 3.6, 4), k % 2 ? "#3d9a3a" : "#2f8030", M4(x + Math.cos(a) * 1.4, y - .2, Math.sin(a) * 1.4, 0, -a, 0).multiply(M4(0, 0, 0, 0, 0, Math.PI / 2 + .45, 1, 1, .25))]); }
    for (let k = 0; k < 3; k++) parts.push([new THREE.SphereGeometry(.2, 6, 5), "#5b3b1f", M4(x + Math.cos(k * 2.1) * .3, y - .35, Math.sin(k * 2.1) * .3)]);
    return merge(parts);
  },
  bush: () => merge([
    [new THREE.IcosahedronGeometry(1.2, 1), "#2f8a3a", M4(0, .6, 0, 0, 0, 0, 1.3, .7, 1.3)],
    [new THREE.IcosahedronGeometry(.9, 1), "#4aa542", M4(.8, .8, .3)],
  ]),
  dead: () => merge([
    [new THREE.CylinderGeometry(.14, .3, 4.2, 5), "#1a1412", M4(0, 2.1)],
    [new THREE.CylinderGeometry(.06, .12, 1.8, 4), "#1a1412", M4(.5, 3.2, 0, 0, 0, -.9)],
    [new THREE.CylinderGeometry(.05, .1, 1.4, 4), "#1f1714", M4(-.45, 2.6, .2, .3, 0, .9)],
    [new THREE.CylinderGeometry(.04, .08, 1.1, 4), "#1a1412", M4(.1, 3.9, -.4, -.8, 0, 0)],
  ]),
};

function cloudTex() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d");
  const r = rng(99);
  for (let k = 0; k < 26; k++) {
    const cx = 40 + r() * 176, cy = 50 + r() * 40 - Math.abs(cx - 128) * .12, rad = 18 + r() * 30;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildWorld(C, opts = {}) {
  const B = BIOME_LOOKS[biomeOf(C.def)];
  const scene = new THREE.Scene();
  const r = rng((C.def.seed || 3) * 7 + C.n);
  const FOG = col(B.fog), sunDir = new THREE.Vector3(...B.sunDir).normalize();
  scene.fog = new THREE.Fog(FOG, B.fogNear, B.fogFar);
  scene.background = FOG.clone(); // filet de sécurité : jamais de fond noir, même si le ciel ne s'affiche pas

  // ---------- ciel ----------
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: col(B.skyTop) }, hor: { value: col(B.skyHor) }, sunC: { value: col(B.sun) }, sunD: { value: sunDir }, fogC: { value: FOG } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=vec4(p.xy,p.w*.9999,p.w); }",
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunC; uniform vec3 sunD; uniform vec3 fogC; varying vec3 vP;
      void main(){ vec3 d=normalize(vP); float t=clamp(d.y,0.,1.);
        vec3 c=mix(hor,top,pow(t,.55));
        c=mix(fogC,c,smoothstep(-.02,.12,d.y));
        float s=max(dot(d,sunD),0.);
        c+=sunC*(pow(s,900.)*4.+pow(s,60.)*.35+pow(s,6.)*.12);
        gl_FragColor=vec4(c,1.); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), skyMat); sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);

  scene.add(new THREE.HemisphereLight(col(B.hemiSky), col(B.hemiGround), B.hemiI));
  const sun = new THREE.DirectionalLight(col(B.sun), B.sunI); sun.position.copy(sunDir).multiplyScalar(300); scene.add(sun);

  const { mnx, mxx, mnz, mxz } = C.bounds;
  const cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2;

  // ---------- accès rapide aux échantillons ----------
  const CELL = 16, grid = new Map();
  for (let i = 0; i < C.n; i++) { const k = Math.floor(C.x[i] / CELL) + "," + Math.floor(C.z[i] / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const nearest = (px, pz) => {
    const gx = Math.floor(px / CELL), gz = Math.floor(pz / CELL); let best = -1, bd = 1e18;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const L = grid.get((gx + a) + "," + (gz + b)); if (!L) continue;
      for (const i of L) { const d = (C.x[i] - px) ** 2 + (C.z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    if (best < 0) for (let i = 0; i < C.n; i += 3) { const d = (C.x[i] - px) ** 2 + (C.z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; } }
    return [best, Math.sqrt(bd)];
  };

  // ---------- terrain ----------
  let hMin = 1e9, hMax = -1e9; for (let i = 0; i < C.n; i++) { hMin = Math.min(hMin, C.h[i]); hMax = Math.max(hMax, C.h[i]); }
  const hFar = hMin - 3; // la plaine lointaine reste toujours sous le point le plus bas de la rivière
  const M = 190, sizeX = mxx - mnx + 2 * M, sizeZ = mxz - mnz + 2 * M;
  const x0 = mnx - M, z0 = mnz - M;
  const cell = Math.max(1.6, Math.sqrt(sizeX * sizeZ / 60000));
  const nx = Math.ceil(sizeX / cell), nz = Math.ceil(sizeZ / cell);
  const tg = new THREE.PlaneGeometry(sizeX, sizeZ, nx, nz); tg.rotateX(-Math.PI / 2); tg.translate(cx, 0, cz);
  const pos = tg.attributes.position, cols = new Float32Array(pos.count * 3);
  const cliffs = C.def.cliffs || 0;
  const noise2 = (x, z) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017 - .4) + .5 * Math.sin(x * .053 - z * .041) + .25 * Math.sin(x * .13 + z * .11) + .12 * Math.sin(x * .31 - z * .27);
  const cGrass = col(B.grass), cGrass2 = col(B.grass2), cMud = col(B.mud), cBed = col(B.bed), cRock = col(B.rock), cSand = col(B.sand), cSnow = col(B.snow);
  const tmp = new THREE.Color();
  const heightAt = (px, pz, i, d) => {
    const nn = noise2(px, pz), hw = C.w[i], hs = C.h[i], t = d - hw;
    let y;
    if (t < 0) { const q = d / hw; y = hs - .6 - 1.5 * (1 - q * q); }
    else {
      const bank = Math.min(t, B.beach ? 9 : 5) / (B.beach ? 9 : 5);
      const hill = THREE.MathUtils.smoothstep(t, B.beach ? 12 : 7, 80);
      y = hs + bank * (B.beach ? .9 : 1.3 + cliffs * 3) + hill * (6 + nn * 6 + cliffs * 24);
    }
    // vers le bord : on rejoint la plaine lointaine
    const edge = Math.min(px - x0, x0 + sizeX - px, pz - z0, z0 + sizeZ - pz);
    const k = THREE.MathUtils.smoothstep(edge, 10, 90);
    return y * k + (hFar + nn * 2) * (1 - k);
  };
  for (let v = 0; v < pos.count; v++) {
    const px = pos.getX(v), pz = pos.getZ(v);
    const [i, d] = nearest(px, pz);
    const y = heightAt(px, pz, i, d), t = d - C.w[i], nn = noise2(px * 1.7, pz * 1.7);
    let c;
    if (t < 0) c = tmp.copy(cBed).lerp(cMud, B.beach ? .3 * (d / C.w[i]) : 0);
    else if (t < (B.beach ? 7 : 2.6)) c = tmp.copy(B.beach ? cSand : (C.foam[i] > .3 || cliffs ? cRock : cMud)).lerp(cSand, B.beach ? 0 : .3);
    else {
      c = tmp.copy(cGrass).lerp(cGrass2, .5 + .5 * nn);
      const slope = THREE.MathUtils.smoothstep(y - C.h[i], 8 + cliffs * 6, 22 + cliffs * 10);
      c.lerp(cRock, Math.min(1, slope * .7 + cliffs * .35));
      if (y - hMin > 26 && B.snowLine < 1) c.lerp(cSnow, THREE.MathUtils.smoothstep(y - hMin, 26, 36));
    }
    if (B.lava && t >= 0 && t < 2.2) c.lerp(col("#ff5a10"), (1 - t / 2.2) * .8);
    pos.setY(v, y); cols[v * 3] = c.r; cols[v * 3 + 1] = c.g; cols[v * 3 + 2] = c.b;
  }
  tg.setAttribute("color", new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  scene.add(new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true })));
  // plaine lointaine, exactement à la hauteur du bord du terrain
  const far = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: col(B.grass).lerp(FOG, .15) }));
  far.position.set(cx, hFar - .4, cz); scene.add(far);

  // ---------- chaînes de montagnes ----------
  const R0 = Math.max(sizeX, sizeZ) / 2 + 120;
  const ridge = (radius, depth, hMinM, hMaxM, colA, colB, seed, haze) => {
    const rr = rng(seed), A = 220, Rn = 6, P = [], Cc = [], I = [];
    const ph = Array.from({ length: 6 }, () => rr() * 6.28);
    const prof = a => { let v = 0; for (let k = 0; k < 6; k++) v += Math.sin(a * (k + 2) * 1.7 + ph[k]) / (k + 1.5); return .5 + .5 * Math.max(-1, Math.min(1, v * .9)); };
    const cA = col(colA), cB = col(colB), cS = col(B.snow);
    for (let i = 0; i <= A; i++) {
      const a = i / A * Math.PI * 2, top = hMinM + (hMaxM - hMinM) * Math.pow(prof(a), 1.6);
      for (let j = 0; j <= Rn; j++) {
        const f = j / Rn, prof2 = Math.sin(f * Math.PI), jitter = (rr() - .5) * 18 * prof2;
        const y = hFar - 2 + top * Math.pow(prof2, .8) + jitter * .5, R = radius + f * depth + jitter;
        P.push(cx + Math.cos(a) * R, y, cz + Math.sin(a) * R);
        const c = cA.clone().lerp(cB, f * .6 + rr() * .15);
        if (B.snowLine < 1 && y - hFar > top * B.snowLine + 25) c.lerp(cS, .9);
        c.lerp(FOG, haze * (1 - Math.max(0, (y - hFar) / 400)) + (1 - prof2) * .15);
        Cc.push(c.r, c.g, c.b);
        if (i < A && j < Rn) { const a0 = i * (Rn + 1) + j, a1 = a0 + Rn + 1; I.push(a0, a1, a0 + 1, a1, a1 + 1, a0 + 1); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; scene.add(m);
  };
  ridge(R0, 260, 30, 110, B.mtnNear, B.mtnFar, 5, .3);
  ridge(R0 + 420, 480, 120, 330, B.mtnFar, B.skyHor, 9, .55);

  // volcan
  const fx = { embers: null, smoke: [] };
  if (B.volcano) {
    const a = -.7, R = R0 + 260, vx = cx + Math.cos(a) * R, vz = cz + Math.sin(a) * R;
    const vg = new THREE.CylinderGeometry(60, 340, 300, 28, 8, true), vp = vg.attributes.position, vr = rng(4);
    for (let i = 0; i < vp.count; i++) { const k = 1 + (vr() - .5) * .12; vp.setX(i, vp.getX(i) * k); vp.setZ(i, vp.getZ(i) * k); }
    vg.computeVertexNormals();
    const vol = new THREE.Mesh(vg, new THREE.MeshLambertMaterial({ color: col("#2a1c18").lerp(FOG, .3), flatShading: true, fog: false })); vol.position.set(vx, hFar + 146, vz); scene.add(vol);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(58, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff7a1a", fog: false })); glow.position.set(vx, hFar + 290, vz); scene.add(glow);
    // coulées
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(10, 300), new THREE.MeshBasicMaterial({ color: "#ff5a10", fog: false, side: THREE.DoubleSide })); const aa = k * 1.4 + .5; s.position.set(vx + Math.cos(aa) * 200, hFar + 146, vz + Math.sin(aa) * 200); s.lookAt(vx, hFar + 146, vz); s.rotateX(-.95); scene.add(s); }
    const st = cloudTex();
    for (let k = 0; k < 9; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: "#3a2a26", transparent: true, opacity: .7, depthWrite: false, fog: false })); sp.scale.set(260 + k * 40, 130 + k * 20, 1); sp.position.set(vx + k * 18, hFar + 330 + k * 70, vz - k * 10); scene.add(sp); fx.smoke.push(sp); }
  }
  // nuages
  const ct = cloudTex();
  for (let k = 0; k < B.cloudN; k++) {
    const a = r() * Math.PI * 2, R = 700 + r() * 1300;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, color: B.clouds, transparent: true, opacity: .55 + r() * .35, depthWrite: false, fog: false }));
    const s = 220 + r() * 380; sp.scale.set(s, s * .45, 1); sp.position.set(cx + Math.cos(a) * R, hFar + 260 + r() * 340, cz + Math.sin(a) * R); scene.add(sp);
  }

  // ---------- eau ----------
  const segN = C.closed ? C.n + 1 : C.n;
  const wp = new Float32Array(segN * 2 * 3), wu = new Float32Array(segN * 2 * 2), wf = new Float32Array(segN * 2), wc = new Float32Array(segN * 2), idx = [];
  for (let j = 0; j < segN; j++) {
    const i = j % C.n, ww = C.w[i] + 2.4, sv2 = j === C.n ? C.L : C.s[i];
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
  const waterMat = new THREE.ShaderMaterial({ vertexShader: waterVS, fragmentShader: waterFS, transparent: !B.lava, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFog: { value: FOG }, uNear: { value: B.fogNear }, uFar: { value: B.fogFar }, uDeep: { value: col(B.deep) }, uShal: { value: col(B.shal) }, uFoamC: { value: col(B.foam) },
      uSky: { value: col(B.skyHor).lerp(col(B.skyTop), .35) }, uSunDir: { value: sunDir }, uSunC: { value: col(B.sun) }, uLava: { value: B.lava } } });
  const water = new THREE.Mesh(wg, waterMat); water.renderOrder = 1; scene.add(water);
  if (!C.closed) for (const i of [0, C.n - 1]) {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(C.w[i] + 4, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: B.lava ? "#ff6a10" : col(B.shal).lerp(col(B.deep), .5), emissive: B.lava ? "#a02a00" : "#000" }));
    pool.position.set(C.x[i], C.h[i] - .03, C.z[i]); scene.add(pool);
  }

  // ---------- rochers ----------
  const rockGeo = new THREE.DodecahedronGeometry(1, 1), rp = rockGeo.attributes.position, rr2 = rng(17);
  for (let i = 0; i < rp.count; i++) { const k = .82 + rr2() * .3; rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k, rp.getZ(i) * k); }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshLambertMaterial({ color: B.rockCol, flatShading: true });
  const foamMat = new THREE.MeshBasicMaterial({ color: B.foam, transparent: true, opacity: .6, depthWrite: false });
  const foamGeo = new THREE.RingGeometry(1, 1.7, 20).rotateX(-Math.PI / 2);
  for (const rk of C.rocks) {
    const m = new THREE.Mesh(rockGeo, rockMat); m.position.set(rk.x, rk.h + rk.r * .15, rk.z);
    m.scale.set(rk.r * 1.05, rk.r * .9, rk.r * 1.05); m.rotation.set(r() * 3, r() * 3, r() * 3); scene.add(m);
    const f = new THREE.Mesh(foamGeo, foamMat); f.position.set(rk.x, rk.h + .04, rk.z); f.scale.setScalar(rk.r); f.renderOrder = 2; scene.add(f);
  }

  // ---------- végétation ----------
  const yAt = (px, pz) => { const [i, d] = nearest(px, pz); return heightAt(px, pz, i, d); };
  const spots = [], bankRocks = [];
  const tries = Math.min(7000, sizeX * sizeZ / 70) * B.density;
  for (let k = 0; k < tries && spots.length < 1400; k++) {
    const px = x0 + r() * sizeX, pz = z0 + r() * sizeZ;
    const [i, d] = nearest(px, pz), hw = C.w[i];
    if (d < hw + (B.beach ? 9 : 6)) continue;
    if (d < hw + 15 && r() < .35) { bankRocks.push([px, pz]); continue; }
    if (cliffs && r() < .45) continue;
    spots.push([px, pz, d - hw]);
  }
  const pick = () => { let x = r(), acc = 0; for (const [t, w] of B.trees) { acc += w; if (x <= acc) return t; } return B.trees[0][0]; };
  const byType = {}; for (const s of spots) { let t = pick(); if (B.beach && s[2] < 25 && t !== "palm" && r() < .7) t = "palm"; (byType[t] ||= []).push(s); }
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const [type, list] of Object.entries(byType)) {
    const im = new THREE.InstancedMesh(TREE[type](), treeMat, list.length);
    list.forEach(([px, pz], k) => { const s2 = .75 + r() * .7; pv.set(px, yAt(px, pz) - .15, pz); sv.set(s2, s2 * (.85 + r() * .3), s2); q.setFromEuler(new THREE.Euler((r() - .5) * .08, r() * 6.3, (r() - .5) * .08)); mx.compose(pv, q, sv); im.setMatrixAt(k, mx); });
    scene.add(im);
  }
  const br = new THREE.InstancedMesh(rockGeo, rockMat, bankRocks.length);
  bankRocks.forEach(([px, pz], k) => { const s2 = .5 + r() * 1.5; pv.set(px, yAt(px, pz), pz); sv.set(s2, s2 * .7, s2); q.setFromEuler(new THREE.Euler(r(), r() * 3, r())); mx.compose(pv, q, sv); br.setMatrixAt(k, mx); });
  scene.add(br);

  // braises (lave)
  if (B.embers) {
    const n = 500, p = new Float32Array(n * 3), seeds = new Float32Array(n);
    for (let k = 0; k < n; k++) { p[k * 3] = (r() - .5) * 120; p[k * 3 + 1] = r() * 30; p[k * 3 + 2] = (r() - .5) * 120; seeds[k] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: "#ffaa40", size: .35, transparent: true, opacity: .9, depthWrite: false, fog: false }));
    pts.frustumCulled = false; scene.add(pts); fx.embers = { pts, p, seeds, n };
  }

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


  const camP = new THREE.Vector3();
  return {
    scene, water, yAt, biome: B, sunDir,
    update(t, cam) {
      waterMat.uniforms.uTime.value = t;
      if (fx.embers && cam) {
        const e = fx.embers; camP.copy(cam.position);
        for (let k = 0; k < e.n; k++) {
          let x = e.p[k * 3], y = e.p[k * 3 + 1], z = e.p[k * 3 + 2];
          y += (1.5 + e.seeds[k] * 2.5) * .016; x += Math.sin(t * 1.3 + k) * .02;
          if (y > 28) y = 0;
          e.p[k * 3] = x; e.p[k * 3 + 1] = y; e.p[k * 3 + 2] = z;
        }
        e.pts.position.set(Math.round(camP.x / 60) * 60, hMin - 1, Math.round(camP.z / 60) * 60);
        e.pts.geometry.attributes.position.needsUpdate = true;
      }
      fx.smoke.forEach((sp, k) => { sp.position.x += Math.sin(t * .1 + k) * .05; sp.material.rotation = Math.sin(t * .05 + k) * .2; });
    },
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
  x.fillText(txt + "  ·  KAYAK'EAU'BéMé  ·  " + txt, 512, 50);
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
  grp.userData.head = head; grp.userData.headParts = [head, helm]; // vue POV : la caméra se place dans la tête
  // bras
  const armM = mat(C.vest);
  const arms = [0, 1].map(() => { const a = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, 1, 6), armM); a.geometry.translate(0, .5, 0); a.geometry.rotateX(Math.PI / 2); pad.add(a); return a; });
  const shoulderY = hips + torsoH - .05;
  // jambe de coup de pied : repliée et cachée dans le bateau, elle jaillit par-dessus le bord
  const kick = new THREE.Group(); kick.position.set(0, hips + .3, .12); kick.visible = false; pad.add(kick);
  const legM = mat("#22303a");
  const thigh = new THREE.Mesh(new THREE.CylinderGeometry(.075, .085, .5, 8), legM); thigh.rotation.z = Math.PI / 2; thigh.position.x = .25; kick.add(thigh);
  const shin = new THREE.Mesh(new THREE.CylinderGeometry(.06, .072, .5, 8), legM); shin.rotation.z = Math.PI / 2; shin.position.x = .75; kick.add(shin);
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(.14, .2, .3), mat("#FF7A1A")); shoe.position.set(1.04, .04, .04); kick.add(shoe);
  const sole = new THREE.Mesh(new THREE.BoxGeometry(.03, .22, .32), mat("#1e2428")); sole.position.set(1.12, .04, .04); kick.add(sole);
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
      if (swing) {
        // coup de pied : on se penche du côté opposé et la jambe se détend vers le rival
        const k = swing.k, sd = swing.side || 1;
        const e = k < .35 ? Math.sin(k / .35 * Math.PI / 2) : Math.cos((k - .35) / .65 * Math.PI / 2); // détente sèche, retour plus lent
        kick.visible = true;
        kick.scale.set(sd * (.25 + .85 * e), 1, 1);
        kick.rotation.z = sd * (.9 - .65 * e);      // genou levé, puis détente vers le rival, pied un peu en l'air
        pad.rotation.z = -sd * .38 * e;             // contrepoids : le buste bascule de l'autre côté
        paddle.rotation.z += -sd * .5 * e;          // la pagaie se lève pour l'équilibre
      } else if (kick.visible) { kick.visible = false; pad.rotation.z = 0; }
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

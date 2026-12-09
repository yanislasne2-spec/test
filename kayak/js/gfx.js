// Outils graphiques partagés : géométrie fusionnée, textures dessinées, reflets d'environnement.
import * as THREE from "../vendor/three.module.min.js";
export { THREE };

export const col = c => new THREE.Color(c);
export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sy = s, sz = s) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, sy, sz));

// Fusionne [géométrie, couleur, matrice] en une seule géométrie colorée par sommet (un seul appel de dessin).
// Les normales des primitives sont conservées : les volumes restent lisses.
export function merge(parts) {
  let n = 0;
  const geos = parts.filter(Boolean).map(([g, c, m]) => {
    let gg = g.clone(); if (m) gg.applyMatrix4(m);
    if (gg.index) gg = gg.toNonIndexed();
    if (!gg.attributes.normal) gg.computeVertexNormals();
    n += gg.attributes.position.count; g.dispose();
    return [gg, c == null ? null : new THREE.Color(c)];
  });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3); let o = 0;
  for (const [g, c] of geos) {
    const cnt = g.attributes.position.count;
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    const gc = g.attributes.color;
    for (let i = 0; i < cnt; i++) {
      if (c) { Cc[(o + i) * 3] = c.r; Cc[(o + i) * 3 + 1] = c.g; Cc[(o + i) * 3 + 2] = c.b; }
      else if (gc) { Cc[(o + i) * 3] = gc.getX(i); Cc[(o + i) * 3 + 1] = gc.getY(i); Cc[(o + i) * 3 + 2] = gc.getZ(i); }
      else Cc[(o + i) * 3] = Cc[(o + i) * 3 + 1] = Cc[(o + i) * 3 + 2] = 1;
    }
    o += cnt; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(P, 3)); out.setAttribute("normal", new THREE.BufferAttribute(N, 3)); out.setAttribute("color", new THREE.BufferAttribute(Cc, 3));
  out.computeBoundingSphere();
  return out;
}

// Colore une géométrie existante (pour la fusion d'éléments déjà colorés)
export function paint(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(t, p.getX(i), p.getY(i), p.getZ(i), i); c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g;
}

export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
export const DISPLAY = '"Saira Condensed", "Arial Narrow", sans-serif';
export function textTex(txt, bg, fg, w = 64, h = w) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = `italic 900 ${Math.round(h * .62)}px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle";
    if (bg === "rgba(0,0,0,0)") { x.lineWidth = h * .1; x.strokeStyle = "rgba(0,0,0,.65)"; x.lineJoin = "round"; x.strokeText(txt, w / 2, h / 2 + 2); }
    x.fillText(txt, w / 2, h / 2 + 2);
  });
}
// Dossard / plaque de numéro
const numCache = new Map();
export function numberTex(num, accent = "#FF7A1A") {
  const k = num + accent; if (numCache.has(k)) return numCache.get(k);
  const t = canvasTex(128, 96, (x, w, h) => {
    x.fillStyle = "#f7f5ef"; rr(x, 2, 2, w - 4, h - 4, 14); x.fill();
    x.fillStyle = accent; x.fillRect(2, 2, w - 4, 16);
    x.fillStyle = "#111"; x.font = `italic 900 66px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(num), w / 2, h / 2 + 10);
  });
  numCache.set(k, t); return t;
}
export function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }

// Ombre douce (tache sombre sous les bateaux et les bêtes)
let blob = null;
export function blobTex() {
  if (blob) return blob;
  blob = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.45, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  return blob;
}
export function blobShadow(sx, sz, opacity = .42) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x000000, transparent: true, opacity, depthWrite: false }));
  m.scale.set(sx, 1, sz); m.renderOrder = 2; m.userData.baseOpacity = opacity; m.userData.base = [sx, sz]; return m;
}

// Carte d'environnement : un ciel dégradé avec son soleil, flouté par PMREM.
// Les matériaux « standard » (coques vernies, casques, lunettes) y prennent leurs reflets.
const envCache = new WeakMap();
export function makeEnv(renderer, look = {}) {
  const key = (look.skyTop || "studio") + (look.skyHor || "") + (look.hemiGround || "");
  let per = envCache.get(renderer); if (!per) envCache.set(renderer, per = new Map());
  if (per.has(key)) return per.get(key);
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: col(look.skyTop || "#5d8fc4") }, hor: { value: col(look.skyHor || "#e6eef2") }, gnd: { value: col(look.hemiGround || "#2a3a36") }, sunC: { value: col(look.sun || "#fff4e0") }, sunD: { value: new THREE.Vector3(...(look.sunDir || [-.4, .6, .5])).normalize() }, sunI: { value: look.sunI ? 18 : 10 } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 top, hor, gnd, sunC, sunD; uniform float sunI; varying vec3 vP;
      void main(){ vec3 d=normalize(vP); vec3 c;
        if(d.y>0.){ c=mix(hor,top,pow(d.y,.5)); } else { c=mix(hor*.7,gnd,pow(-d.y,.35)); }
        float s=max(dot(d,sunD),0.); c+=sunC*(pow(s,400.)*sunI+pow(s,12.)*.5);
        gl_FragColor=vec4(c,1.); }` });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat));
  // un « softbox » de studio pour des reflets nets sur les coques
  if (!look.skyTop) { const box = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4) })); box.position.set(-10, 30, 20); box.lookAt(0, 0, 0); scene.add(box); }
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, .02).texture; pm.dispose();
  scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  per.set(key, tex); return tex;
}

// Réglages communs des moteurs de rendu : tons « cinéma », couleurs sRGB
export function setupRenderer(r, exposure = 1.05) {
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = exposure;
}

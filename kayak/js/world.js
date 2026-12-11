// Monde 3D : biomes, ciel nuageux, montagnes, terrain texturé, eau (ou lave) animée, végétation dense,
// décor d'événement (arches gonflables, tribunes et public, drapeaux, ponton, stands) et vie (oiseaux).
import { THREE, col, M4, merge, paint, canvasTex, textTex, DISPLAY, blobTex } from "./gfx.js?v=14";
import { rng, pointAtS } from "./course.js?v=14";
import { hullProp } from "./boat3d.js?v=14";

export { THREE, textTex };
export { makeBoat } from "./boat3d.js?v=14";

// ---------- biomes ----------
export const BIOME_LOOKS = {
  foret: {
    skyTop: "#2a6fc4", skyHor: "#cfe3ec", sun: "#fff0d6", sunDir: [-.5, .42, .35], fog: "#c4dbe3", fogNear: 150, fogFar: 950,
    hemiSky: "#d8ecff", hemiGround: "#4a5a34", hemiI: 1.15, sunI: 2.6,
    deep: "#0a3b44", shal: "#2f8a7e", foam: "#f2fbfb", lava: 0,
    bed: "#3a4a40", mud: "#5f5440", grass: "#4a8d2e", grass2: "#86b246", rock: "#7d8078", sand: "#bdac80", snow: "#f3f6f8",
    trees: [["pine", .45], ["fir", .2], ["broad", .25], ["birch", .1]], density: 1, mtnNear: "#4b6a4c", mtnFar: "#7d8f9c", snowLine: .55, clouds: "#ffffff", cloudN: 16, cloudAmt: .55,
    spray: "#f3fbfb", rockCol: "#73797a", moss: "#557a35", tuft: ["#3f7a28", "#8fbf4a"], flowers: ["#ffffff", "#ffd23d", "#b78cf2", "#ff6a8a"], reeds: true, birds: "#2a2a2a", mist: "#eef4f2", motes: "#ffe7a0",
  },
  lave: {
    skyTop: "#1a0907", skyHor: "#c4521f", sun: "#ffb27a", sunDir: [.3, .18, -.6], fog: "#5a2417", fogNear: 70, fogFar: 560,
    hemiSky: "#ff9466", hemiGround: "#ff4d10", hemiI: .95, sunI: 1.5,
    deep: "#ff5a0a", shal: "#ffb21f", foam: "#fff0a0", lava: 1,
    bed: "#120c0a", mud: "#3a1c12", grass: "#2a2422", grass2: "#3b2e28", rock: "#4b3b35", sand: "#5a4a44", snow: "#4b3b35",
    trees: [["dead", 1]], density: .45, mtnNear: "#2a1c18", mtnFar: "#4a2a22", snowLine: 2, clouds: "#3a2a26", cloudN: 14, cloudAmt: .85,
    spray: "#ffb347", rockCol: "#2e2624", moss: "#1a1210", volcano: true, embers: true, tuft: ["#2a1d18", "#4a2e22"], flowers: null, reeds: false, birds: null, mist: "#7a3524",
  },
  tropical: {
    skyTop: "#1585e0", skyHor: "#c6f0f6", sun: "#fff6e0", sunDir: [-.35, .62, .4], fog: "#bfe9f0", fogNear: 180, fogFar: 1050,
    hemiSky: "#e8fbff", hemiGround: "#cdb47c", hemiI: 1.2, sunI: 2.8,
    deep: "#047f91", shal: "#3fe6cf", foam: "#ffffff", lava: 0,
    bed: "#d9c690", mud: "#ead7a2", grass: "#2e8034", grass2: "#5ea83c", rock: "#8f8a78", sand: "#f2e1ab", snow: "#2f8a35",
    trees: [["palm", .62], ["broad", .2], ["bush", .18]], density: 1.1, mtnNear: "#2f6e3e", mtnFar: "#6aa38a", snowLine: 2, clouds: "#ffffff", cloudN: 18, cloudAmt: .45,
    spray: "#ffffff", rockCol: "#7a7466", moss: "#4c8a3a", beach: true, tuft: ["#3d8f2c", "#a3d65a"], flowers: ["#ff3d6e", "#ffd23d", "#ff8a1a", "#ffffff"], reeds: true, birds: "#f4f4f4",
  },
};
export function biomeOf(def) { return BIOME_LOOKS[def?.biome] ? def.biome : "foret"; }

// ---------- bruit GLSL ----------
const NOISE = `
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+3.1)*.27+vn(p*4.11+7.7)*.15+vn(p*8.3+1.9)*.08; }`;

// ---------- eau / lave ----------
// uv = (position latérale en mètres, abscisse en mètres) : le motif est isotrope et suit le courant.
const waterVS = `
attribute float foam; attribute float cur; attribute float wid; attribute vec2 tng;
varying vec2 vUv; varying float vFoam; varying float vCur; varying float vWid; varying vec2 vT; varying float vDepth; varying vec3 vW;
void main(){ vUv=uv; vFoam=foam; vCur=cur; vWid=wid; vT=tng; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vDepth=-mv.z; gl_Position=projectionMatrix*mv; }`;
const waterFS = `
uniform float uTime; uniform vec3 uFog; uniform float uNear; uniform float uFar;
uniform vec3 uDeep; uniform vec3 uShal; uniform vec3 uFoamC; uniform vec3 uSky; uniform vec3 uSkyTop; uniform vec3 uSunDir; uniform vec3 uSunC; uniform float uLava;
uniform sampler2D uWake; uniform vec4 uWakeO; uniform float uWakeTx;
varying vec2 vUv; varying float vFoam; varying float vCur; varying float vWid; varying vec2 vT; varying float vDepth; varying vec3 vW;
${NOISE}
float hgt(vec2 q, float t){
  return vn(q*vec2(.55,.3)+vec2(0.,t*.15))*.5 + vn(q*vec2(1.5,1.)+vec2(t*.35,-t*.2))*.3 + vn(q*vec2(3.6,2.6)-vec2(t*.6,t*.3))*.2;
}
void main(){
  float side=clamp(abs(vUv.x)/max(vWid,.1),0.,1.);
  float flow=uTime*(vCur*.85+1.1);
  vec2 q=vec2(vUv.x, vUv.y-flow);
  vec3 V=normalize(cameraPosition-vW);
  vec3 col; float alpha=1.;
  // sillages simulés (wake.js) : hauteur des vagues, pente et écume autour de la caméra
  float wh=0., wf=0.; vec2 wg=vec2(0.);
  if(uWakeO.w>.5){
    vec2 wu=(vW.xz-uWakeO.xy)/uWakeO.z+.5;
    float won=smoothstep(0.,.07,min(min(wu.x,wu.y),min(1.-wu.x,1.-wu.y)));
    if(won>0.){
      vec4 ws=texture2D(uWake,wu);
      wg=vec2(texture2D(uWake,wu+vec2(uWakeTx,0.)).r-texture2D(uWake,wu-vec2(uWakeTx,0.)).r,
              texture2D(uWake,wu+vec2(0.,uWakeTx)).r-texture2D(uWake,wu-vec2(0.,uWakeTx)).r)*won/(2.*uWakeTx*uWakeO.z);
      wh=ws.r*won; wf=ws.b*won;
    }
  }
  if(uLava>.5){
    float a=fbm(q*vec2(.25,.08)+vec2(0.,uTime*.03));
    float c=fbm(q*vec2(.42,.2)+a*.8);
    float crust=smoothstep(.44,.62,c);
    float crack=1.-smoothstep(.0,.05,abs(c-.53));
    float pulse=.8+.2*sin(uTime*2.2+vW.x*.1+vW.z*.13);
    col=mix(uDeep*1.15+uShal*.35*pulse,uDeep*.06,crust);
    col=mix(col,vec3(.05,.02,.015),crust*smoothstep(.58,.8,fbm(q*vec2(1.2,.7))));
    col+=uShal*crack*1.4*pulse*(1.-crust*.5);
    float f=vFoam*smoothstep(.5,.85,fbm(q*vec2(1.6,.5)+a*1.5));
    col=mix(col,uFoamC*1.5,clamp(f,0.,1.));
    col=mix(col,uShal*1.1,smoothstep(.86,1.,side)*.6);
    // la croûte se fend dans le sillage : la lave vive apparaît
    col=mix(col,uDeep*1.15+uShal*.5,clamp(wf*.9,0.,.6)*(1.-crust*.4));
    col+=uShal*clamp(wf-.25,0.,1.)*smoothstep(.45,.7,fbm(q*vec2(1.6,1.2)))*.7;
  } else {
    float e=.07, t=uTime;
    float h0=hgt(q,t), hx=hgt(q+vec2(e,0.),t), hz=hgt(q+vec2(0.,e),t);
    float k=(.9+vFoam*2.2)/(1.+vDepth*.012);
    vec3 Nq=normalize(vec3(-(hx-h0)/e*.16*k,1.,-(hz-h0)/e*.16*k));
    vec3 A=vec3(-vT.y,0.,vT.x), T=vec3(vT.x,0.,vT.y);
    vec3 N=normalize(A*Nq.x+vec3(0.,1.,0.)*Nq.y+T*Nq.z);
    N=normalize(N+vec3(-wg.x,0.,-wg.y)*3.6);
    float ndv=max(dot(N,V),0.);
    float fres=clamp(.03+.97*pow(1.-ndv,5.),0.,1.);
    float shallow=smoothstep(.5,1.,side);
    float streak=fbm(q*vec2(.32,.045));
    vec3 base=mix(uDeep,uShal,shallow*.85+(h0-.5)*.35+streak*.12);
    base+=uShal*smoothstep(.6,.95,h0)*.18;
    base+=uShal*clamp(wh*3.,-.12,.3); // la lumière traverse les crêtes
    base=mix(base,uShal*1.15+vec3(.04),clamp(wf*.4,0.,.38)); // eau brassée, pleine de bulles
    vec3 R=reflect(-V,N);
    vec3 sky=mix(uSky,uSkyTop,pow(clamp(R.y,0.,1.),.55));
    col=mix(base,sky,clamp(fres*1.25+.04,0.,.9));
    float sd=max(dot(R,uSunDir),0.);
    col+=uSunC*(pow(sd,700.)*28.+pow(sd,70.)*.55+pow(sd,10.)*.05);
    float fo=vFoam*smoothstep(.62-vFoam*.32,.82,fbm(q*vec2(.9,.3)+vec2(0.,h0)));
    fo+=vFoam*smoothstep(.7,.78,streak)*.5;
    fo+=smoothstep(.86,1.,side)*smoothstep(.4,.78,fbm(q*vec2(1.4,.55)+vec2(t*.2,0.)))*.9;
    fo+=smoothstep(.8,.86,streak)*.12;
    // écume du sillage : dentelle de bulles qui se défait en se diluant
    float bub=fbm(q*vec2(2.8,2.)+vec2(h0*1.3,0.));
    float lace=vn(q*vec2(6.5,4.8)+h0*2.);
    float wfo=clamp(wf*1.5,0.,1.)*smoothstep(.2,.8,bub+wf*.55-.18);
    wfo*=.6+.4*smoothstep(.3,.7,lace);
    wfo+=smoothstep(.62,.7,lace)*clamp(wf-.08,0.,1.)*.35;
    fo=max(fo,min(wfo,.88));
    fo=clamp(fo,0.,1.);
    col=mix(col,uFoamC*(.92+.12*h0),fo);
    alpha=mix(mix(.9,.72,shallow),1.,fo);
  }
  float fogf=smoothstep(uNear,uFar,vDepth);
  gl_FragColor=vec4(mix(col,uFog,fogf),uLava>.5?1.:alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- arbres et plantes (géométries fusionnées, colorées par sommet) ----------
const jitter = (g, amt, seed = 1) => { const p = g.attributes.position, r = rng(seed); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + (r() - .5) * amt), p.getY(i) * (1 + (r() - .5) * amt * .6), p.getZ(i) * (1 + (r() - .5) * amt)); g.computeVertexNormals(); return g; };
const TREE = {
  pine: () => merge([
    [new THREE.CylinderGeometry(.16, .32, 3, 7), "#5a3f2c", M4(0, 1.5)],
    [jitter(new THREE.ConeGeometry(2.4, 2.8, 9), .18, 1), "#1f4d33", M4(0, 2.9)],
    [jitter(new THREE.ConeGeometry(2.05, 2.6, 9), .18, 2), "#24573a", M4(0, 4.1, 0, 0, .35)],
    [jitter(new THREE.ConeGeometry(1.65, 2.4, 9), .18, 3), "#2a6240", M4(0, 5.2, 0, 0, .7)],
    [jitter(new THREE.ConeGeometry(1.2, 2.1, 8), .16, 4), "#316d46", M4(0, 6.25, 0, 0, 1.05)],
    [new THREE.ConeGeometry(.6, 1.5, 7), "#3a7a4e", M4(0, 7.3, 0, 0, 1.4)],
  ]),
  fir: () => merge([
    [new THREE.CylinderGeometry(.14, .26, 2.2, 6), "#4f3624", M4(0, 1.1)],
    ...Array.from({ length: 7 }, (_, k) => [jitter(new THREE.ConeGeometry(1.9 - k * .24, 1.5, 8), .22, 10 + k), ["#183f2a", "#1d4930", "#215236"][k % 3], M4(0, 1.9 + k * .82, 0, 0, k * .5)]),
  ]),
  broad: () => merge([
    [new THREE.CylinderGeometry(.2, .36, 3.2, 7), "#5d432f", M4(0, 1.6)],
    [new THREE.CylinderGeometry(.08, .14, 1.6, 5), "#5d432f", M4(.55, 3.2, 0, 0, 0, -.7)],
    [new THREE.CylinderGeometry(.07, .12, 1.4, 5), "#5d432f", M4(-.5, 3.4, .2, .2, 0, .7)],
    [jitter(new THREE.IcosahedronGeometry(1.8, 1), .25, 21), "#4a8634", M4(0, 4.5, 0, 0, 0, 0, 1.1, .85, 1.1)],
    [jitter(new THREE.IcosahedronGeometry(1.35, 1), .25, 22), "#5d9c3b", M4(1.2, 4.9, .4)],
    [jitter(new THREE.IcosahedronGeometry(1.25, 1), .25, 23), "#3f7a2e", M4(-1.1, 4, -.5)],
    [jitter(new THREE.IcosahedronGeometry(1.1, 1), .25, 24), "#69a843", M4(.2, 5.6, -.6)],
    [jitter(new THREE.IcosahedronGeometry(1, 1), .25, 25), "#4f8f36", M4(-.4, 4.6, 1.1)],
  ]),
  birch: () => merge([
    [paint(new THREE.CylinderGeometry(.13, .2, 5, 7, 8), (c, x, y) => c.set(Math.sin(y * 7.3 + x * 20) > .82 ? "#2a2622" : "#ece8dc")), null, M4(0, 2.5)],
    [jitter(new THREE.IcosahedronGeometry(1.2, 1), .3, 31), "#8fbf3e", M4(0, 5.2, 0, 0, 0, 0, .9, 1.2, .9)],
    [jitter(new THREE.IcosahedronGeometry(.95, 1), .3, 32), "#a5cc4a", M4(.6, 4.4, .3)],
    [jitter(new THREE.IcosahedronGeometry(.9, 1), .3, 33), "#7fae38", M4(-.5, 4.1, -.3)],
  ]),
  palm: () => {
    const parts = []; let x = 0, y = 0;
    for (let k = 0; k < 9; k++) { const nx = x + .045 * k; parts.push([new THREE.CylinderGeometry(.19 - k * .009, .23 - k * .009, .82, 6, 1, true), k % 2 ? "#8a6a45" : "#a3825a", M4((x + nx) / 2, y + .41, 0, 0, 0, -.05 * k)]); x = nx; y += .8; }
    // palmes : nervure pliée en V, folioles en dents de scie, retombantes
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2 + (k % 2) * .2, L = 3.2 + (k % 3) * .4, seg = 10, P = [], I = [];
      for (let i = 0; i <= seg; i++) {
        const u = i / seg, w = Math.sin(Math.min(1, u * 1.15) * Math.PI) * .55 * (1 - u * .3), fx = u * L, fy = .9 * u - 1.9 * u * u * L / 3.2;
        const saw = i % 2 ? .65 : 1;
        P.push(fx, fy, 0, fx, fy - .12 * w, w * saw, fx, fy - .12 * w, -w * saw);
        if (i < seg) { const o = i * 3; I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o, o + 2, o + 3, o + 2, o + 5, o + 3); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      parts.push([g, k % 2 ? "#3d9a3a" : "#2c7f2f", M4(x, y - .1, 0, 0, -a, .25)]);
    }
    for (let k = 0; k < 3; k++) parts.push([new THREE.IcosahedronGeometry(.17, 0), "#5b3b1f", M4(x + Math.cos(k * 1.6) * .25, y - .35, Math.sin(k * 1.6) * .25)]);
    return merge(parts);
  },
  bush: () => merge([
    [jitter(new THREE.IcosahedronGeometry(1.2, 1), .3, 41), "#2f8a3a", M4(0, .6, 0, 0, 0, 0, 1.3, .7, 1.3)],
    [jitter(new THREE.IcosahedronGeometry(.9, 1), .3, 42), "#4aa542", M4(.8, .8, .3)],
    [jitter(new THREE.IcosahedronGeometry(.7, 1), .3, 43), "#3b9a3e", M4(-.7, .7, -.4)],
    ...[[.5, 1.3, .6], [-.3, 1.25, .8], [.9, 1.1, -.4], [-.8, 1.05, .1], [.1, 1.4, -.5]].map(([x, y, z], k) => [new THREE.IcosahedronGeometry(.13, 0), k % 2 ? "#ff3d6e" : "#ffd23d", M4(x, y, z)]),
  ]),
  dead: () => merge([
    [new THREE.CylinderGeometry(.12, .32, 4.4, 6), "#1a1412", M4(0, 2.2)],
    [new THREE.CylinderGeometry(.05, .12, 1.9, 4), "#1a1412", M4(.55, 3.3, 0, 0, 0, -.9)],
    [new THREE.CylinderGeometry(.04, .1, 1.5, 4), "#1f1714", M4(-.5, 2.7, .2, .3, 0, .9)],
    [new THREE.CylinderGeometry(.03, .08, 1.2, 4), "#1a1412", M4(.1, 4.1, -.45, -.8, 0, 0)],
    [new THREE.CylinderGeometry(.03, .06, .9, 4), "#1a1412", M4(1.1, 3.9, 0, 0, 0, -.4)],
    [new THREE.SphereGeometry(.09, 5, 4), "#ff6a1a", M4(1.25, 4.3, 0)],
    [new THREE.SphereGeometry(.07, 5, 4), "#ff6a1a", M4(-.95, 3.15, .4)],
  ]),
};
// versions simplifiées (10 fois moins de triangles) pour les arbres lointains
const TREE_LO = {
  pine: () => merge([[new THREE.CylinderGeometry(.18, .3, 3, 5), "#5a3f2c", M4(0, 1.5)], [new THREE.ConeGeometry(2.35, 3.6, 7), "#215236", M4(0, 3.4)], [new THREE.ConeGeometry(1.6, 3.4, 7), "#2a6240", M4(0, 5.5, 0, 0, .4)], [new THREE.ConeGeometry(.9, 2.2, 6), "#337049", M4(0, 7, 0, 0, .9)]]),
  fir: () => merge([[new THREE.CylinderGeometry(.14, .26, 2.2, 5), "#4f3624", M4(0, 1.1)], [new THREE.ConeGeometry(1.95, 3.4, 7), "#1a4430", M4(0, 3.3)], [new THREE.ConeGeometry(1.3, 3.2, 7), "#1f4c33", M4(0, 5.4, 0, 0, .5)], [new THREE.ConeGeometry(.6, 1.8, 6), "#215236", M4(0, 7.2)]]),
  broad: () => merge([[new THREE.CylinderGeometry(.2, .36, 3.2, 5), "#5d432f", M4(0, 1.6)], [new THREE.IcosahedronGeometry(2.3, 0), "#4d8a36", M4(0, 4.7, 0, 0, 0, 0, 1.05, .85, 1.05)], [new THREE.IcosahedronGeometry(1.3, 0), "#5f9e3e", M4(.9, 5.4, .3)]]),
  birch: () => merge([[new THREE.CylinderGeometry(.13, .2, 5, 5), "#e4e0d4", M4(0, 2.5)], [new THREE.IcosahedronGeometry(1.45, 0), "#92c040", M4(0, 4.9, 0, 0, 0, 0, 1, 1.15, 1)]]),
  bush: () => merge([[new THREE.IcosahedronGeometry(1.35, 0), "#3a9640", M4(0, .7, 0, 0, 0, 0, 1.35, .75, 1.35)]]),
};
const TUFT = (c0, c1) => { const parts = []; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, h = .45 + (k % 3) * .18, g = new THREE.ConeGeometry(.045, h, 3, 1); paint(g, (c, x, y) => c.set(c0).lerp(new THREE.Color(c1), (y + h / 2) / h)); parts.push([g, null, M4(Math.cos(a) * .09, h / 2, Math.sin(a) * .09, Math.sin(a) * .35, 0, -Math.cos(a) * .35)]); } return merge(parts); };
const REED = () => merge([
  ...Array.from({ length: 6 }, (_, k) => { const a = k * 1.1, h = 1.3 + (k % 3) * .35; return [paint(new THREE.ConeGeometry(.03, h, 3), (c, x, y) => c.set("#3d6b2a").lerp(new THREE.Color("#a9c46a"), (y + h / 2) / h)), null, M4(Math.cos(a) * .12, h / 2, Math.sin(a) * .12, Math.sin(a) * .12, 0, -Math.cos(a) * .12)]; }),
  [new THREE.CylinderGeometry(.045, .045, .26, 5), "#5a3a1e", M4(.1, 1.75, .05, .05)], [new THREE.CylinderGeometry(.04, .04, .24, 5), "#5a3a1e", M4(-.12, 1.55, -.06, -.1)],
]);
const FLOWER = () => merge([
  [new THREE.CylinderGeometry(.012, .012, .32, 3, 1, true), "#3f7a28", M4(0, .16)],
  [new THREE.CircleGeometry(.085, 5).rotateX(-Math.PI / 2), null, M4(0, .325)], [new THREE.CircleGeometry(.085, 5).rotateX(Math.PI / 2), null, M4(0, .324)],
  [new THREE.TetrahedronGeometry(.032), "#ffcf33", M4(0, .345)],
]);
const FERN = () => merge(Array.from({ length: 7 }, (_, k) => [new THREE.ConeGeometry(.12, .9, 3, 1), k % 2 ? "#2f6b2a" : "#3c7e30", M4(Math.cos(k * .9) * .3, .3, Math.sin(k * .9) * .3, Math.sin(k * .9) * 1.1, 0, -Math.cos(k * .9) * 1.1, 1, 1, .25)]));
const MUSHROOM = () => merge([
  [new THREE.CylinderGeometry(.04, .05, .16, 6), "#f2ead8", M4(0, .08)],
  [new THREE.SphereGeometry(.11, 10, 6, 0, 6.3, 0, 1.6), "#d8282a", M4(0, .15)],
  ...[[.05, .22, .04], [-.06, .2, .03], [0, .24, -.05], [.07, .19, -.05]].map(([x, y, z]) => [new THREE.SphereGeometry(.016, 4, 3), "#ffffff", M4(x, y, z)]),
]);

// ---------- textures ----------
function cloudTex(seed = 99) {
  return canvasTex(256, 128, (x) => {
    const r = rng(seed);
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 30; k++) {
      const cx = 36 + r() * 184, cy = 58 + r() * 34 - Math.abs(cx - 128) * .14 + (pass ? -6 : 6), rad = 14 + r() * 30;
      const g = x.createRadialGradient(cx, cy - rad * .2, 0, cx, cy, rad);
      if (pass) { g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)"); }
      else { g.addColorStop(0, "rgba(190,200,212,.55)"); g.addColorStop(1, "rgba(190,200,212,0)"); }
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
    }
  });
}
function archTex(label, colA, colB) {
  const t = canvasTex(2048, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, colB); g.addColorStop(.5, colA); g.addColorStop(1, colB);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = "rgba(255,255,255,.9)"; x.fillRect(0, 118, w, 20); // liseré sur l'intrados / l'extrados
    x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8);
    const band = (cy, flip) => {
      x.save(); x.translate(w / 2, cy); if (flip) x.rotate(Math.PI);
      x.fillStyle = "#fff"; x.font = `italic 900 70px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.lineWidth = 8; x.strokeStyle = "rgba(0,0,0,.35)"; x.strokeText(label, 0, 4); x.fillText(label, 0, 4);
      x.font = `italic 900 44px ${DISPLAY}`;
      for (const dx of [-640, 640]) { x.strokeText("KAYAK'EAU'BéMé", dx, 4); x.fillText("KAYAK'EAU'BéMé", dx, 4); }
      x.restore();
    };
    band(64, false); band(192, true);
  });
  return t;
}
function flagTex(c1, c2, txt) {
  return canvasTex(128, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = "rgba(255,255,255,.18)"; x.beginPath(); x.moveTo(0, h * .7); x.lineTo(w, h * .45); x.lineTo(w, h * .55); x.lineTo(0, h * .8); x.fill();
    x.save(); x.translate(w * .45, h * .55); x.rotate(-Math.PI / 2); x.fillStyle = "#fff"; x.font = `italic 900 56px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 0, 0); x.restore();
  });
}
function boardTex(txt, bg, fg, accent) {
  return canvasTex(512, 128, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.fillStyle = accent; x.beginPath(); x.moveTo(0, 0); x.lineTo(70, 0); x.lineTo(30, h); x.lineTo(0, h); x.fill();
    x.beginPath(); x.moveTo(w, 0); x.lineTo(w - 40, 0); x.lineTo(w - 80, h); x.lineTo(w, h); x.fill();
    x.fillStyle = fg; x.font = `italic 900 76px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, w / 2 + 5, h / 2 + 4);
  });
}
function bannerTex(txt, c) {
  return canvasTex(1024, 128, (x, w, h) => {
    x.fillStyle = "#0B1D21"; x.fillRect(0, 0, w, h); x.fillStyle = c; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10);
    x.fillStyle = "#fff"; x.font = `italic 900 74px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, w / 2, h / 2 + 3);
  });
}

// matériau Lambert « animé » : herbe au vent, public qui saute, oiseaux qui battent des ailes
function liveMat(base, kind, timeU) {
  base.customProgramCacheKey = () => "live-" + kind; // sinon three.js confond les variantes (même texte de fonction)
  base.onBeforeCompile = sh => {
    sh.uniforms.uTime = timeU;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 ip=instanceMatrix[3].xyz;
  ${kind === "wind" ? "float sw=sin(uTime*1.6+ip.x*.35+ip.z*.27)*.6+sin(uTime*3.3+ip.x*.9)*.25; transformed.x+=position.y*position.y*.1*sw; transformed.z+=position.y*position.y*.07*sw;" : ""}
  ${kind === "crowd" ? "float ph=fract(sin(dot(floor(ip.xz*2.),vec2(12.9,78.2)))*437.5)*6.28; transformed.y+=max(0.,sin(uTime*(5.+ph*.4)+ph))*.16;" : ""}
  ${kind === "bird" ? "transformed.y+=sin(uTime*9.+float(gl_InstanceID)*1.7)*abs(position.x)*.7;" : ""}
  ${kind === "tree" ? "float sw=sin(uTime*.9+ip.x*.13+ip.z*.11)*.7+sin(uTime*2.1+ip.x*.5)*.3; transformed.x+=position.y*position.y*.0035*sw; transformed.z+=position.y*position.y*.0025*sw;" : ""}
#endif
  ${kind === "tree" ? "vLY=position.y; vLR=length(position.xz);" : ""}`);
    if (kind === "tree") {
      sh.vertexShader = sh.vertexShader.replace("uniform float uTime;", "uniform float uTime; varying float vLY; varying float vLR;");
      // occlusion : pied du tronc et cœur du feuillage plus sombres, bords du houppier éclairés par le ciel
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLY; varying float vLR;").replace("#include <color_fragment>", `#include <color_fragment>
  diffuseColor.rgb*=mix(.5,1.,smoothstep(0.,2.2,vLY))*(.78+.3*smoothstep(.3,2.,vLR))*mix(1.,1.12,smoothstep(3.,8.,vLY));`);
    }
  };
  return base;
}
// terrain : détail multi-échelle (fade avec la distance), prairie sèche/grasse, roche stratifiée dans les pentes,
// berge mouillée, rides de sable ; sur la lave, fissures incandescentes qui pulsent
const terrainHook = (B, timeU, lite) => sh => {
  sh.uniforms.uTime = timeU;
  sh.uniforms.uRock = { value: col(B.rock) };
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float bank; varying vec3 vWP; varying vec3 vWN; varying float vBank;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal); vBank=bank;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform vec3 uRock; varying vec3 vWP; varying vec3 vWN; varying float vBank;\n" + NOISE)
    .replace("#include <color_fragment>", `#include <color_fragment>
  vec3 base=diffuseColor.rgb;
  float camD=length(vWP-cameraPosition), nearF=1.-smoothstep(30.,110.,camD);
  float macro=${lite ? "vn(vWP.xz*.011)" : "fbm(vWP.xz*.011)"}, mid=vn(vWP.xz*.32)*.55+vn(vWP.xz*1.45)*.45;
  float micro=${lite ? ".5" : "vn(vWP.xz*5.1)*.55+vn(vWP.xz*14.3)*.45"};
  float flat_=smoothstep(.72,.9,vWN.y), land=smoothstep(${B.beach ? "6.5,9." : "2.,4."},vBank);
  // prairie : plaques plus sèches et plus grasses, comme une vraie pelouse de montagne
  base=mix(base,mix(base*vec3(.8,.98,.84),base*vec3(1.25,1.1,.66),smoothstep(.36,.68,macro)),land*flat_*${B.lava ? ".25" : ".85"});
  // roche stratifiée dans les pentes
  float slope=(1.-smoothstep(.5,.8,vWN.y))*smoothstep(1.2,3.,vBank);
  float strata=${lite ? "1." : ".78+.22*sin(vWP.y*2.1+vn(vWP.xz*.12)*7.)+.12*(vn(vec2(vWP.x+vWP.z,vWP.y*4.)*.7)-.5)"};
  base=mix(base,uRock*(.72+.5*vn(vWP.xz*.8+vWP.y*.35))*strata,slope*.92);
  base*=.76+.42*mix(mid,micro,.4*nearF)+(micro-.5)*.18*nearF;
  // berge mouillée, sombre et luisante
  float wet=1.-smoothstep(0.,${B.beach ? "2.2" : "1.3"},vBank+(vn(vWP.xz*2.)-.5)*.5);
  base*=1.-wet*${B.lava ? ".15" : ".36"};
  ${B.beach ? "float beach=smoothstep(.5,2.,vBank)*(1.-smoothstep(6.,8.5,vBank)); base*=1.+beach*(.07*sin(dot(vWP.xz,vec2(.83,.55))*3.2+vn(vWP.xz*.45)*5.)-.02);" : ""}
  diffuseColor.rgb=base;`);
  if (B.lava) sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  vec2 vp=vWP.xz*.26+vec2(vn(vWP.xz*.09),vn(vWP.xz*.09+9.))*1.6, vi=floor(vp), vf=fract(vp), cid=vi; float d1=8., d2=8.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)), o=vec2(h21(vi+g),h21(vi+g+17.3)), rr=g+o-vf; float d=dot(rr,rr); if(d<d1){d2=d1;d1=d;cid=vi+g;} else if(d<d2) d2=d; }
  float edge=sqrt(d2)-sqrt(d1), ew=max(.05,fwidth(edge)*1.5);
  float camL=length(vWP-cameraPosition), far_=1.-smoothstep(45.,170.,camL);
  float heat=1.-smoothstep(.5,16.,vBank), patchy=smoothstep(.5,.75,vn(vWP.xz*.035+4.)), live=smoothstep(.2,.8,h21(cid+3.7));
  float crack=(1.-smoothstep(0.,ew,edge))+(1.-smoothstep(0.,ew*4.,edge))*.25;
  float pulse=.7+.3*sin(uTime*1.5+vWP.x*.21+vWP.z*.13);
  totalEmissiveRadiance+=vec3(1.6,.38,.06)*crack*max(heat,patchy*.6)*mix(.12,1.,live)*pulse*(1.-slope*.75)*far_+vec3(.32,.07,.015)*exp(-max(vBank,0.)*.6);
  diffuseColor.rgb*=1.-(1.-smoothstep(0.,ew*3.,edge))*.35*far_;`);
};

export function buildWorld(C, opts = {}) {
  const B = BIOME_LOOKS[biomeOf(C.def)];
  const scene = new THREE.Scene();
  const r = rng((C.def.seed || 3) * 7 + C.n);
  const FOG = col(B.fog), sunDir = new THREE.Vector3(...B.sunDir).normalize();
  scene.fog = new THREE.Fog(FOG, B.fogNear, B.fogFar);
  scene.background = FOG.clone(); // filet de sécurité : jamais de fond noir, même si le ciel ne s'affiche pas
  const timeU = { value: 0 };

  // ---------- ciel : dégradé, soleil, voile nuageux qui dérive ----------
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: col(B.skyTop) }, hor: { value: col(B.skyHor) }, sunC: { value: col(B.sun) }, sunD: { value: sunDir }, fogC: { value: FOG }, cloudC: { value: col(B.clouds) }, cloudAmt: { value: B.cloudAmt }, uTime: timeU },
    vertexShader: "varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=vec4(p.xy,p.w*.9999,p.w); }",
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunC; uniform vec3 sunD; uniform vec3 fogC; uniform vec3 cloudC; uniform float cloudAmt; uniform float uTime; varying vec3 vP;
      ${NOISE}
      void main(){ vec3 d=normalize(vP); float t=clamp(d.y,0.,1.);
        vec3 c=mix(hor,top,pow(t,.5));
        float s=max(dot(d,sunD),0.);
        c+=sunC*(pow(s,1400.)*40.+pow(s,80.)*.6+pow(s,5.)*.16);
        if(d.y>0.){
          vec2 uv=d.xz/(d.y+.12)*1.3+vec2(uTime*.006,uTime*.002);
          float cl=fbm(uv)*.62+fbm(uv*2.6+5.)*.38;
          cl=smoothstep(.62-cloudAmt*.22,.9,cl)*smoothstep(.0,.22,d.y);
          vec3 cc=mix(cloudC*.78,cloudC*1.08,smoothstep(.35,.85,fbm(uv*1.7+2.)))+sunC*pow(s,6.)*.35;
          c=mix(c,cc,cl*.88);
        }
        c=mix(fogC,c,smoothstep(-.02,.1,d.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 40, 20), skyMat); sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);

  scene.add(new THREE.HemisphereLight(col(B.hemiSky), col(B.hemiGround), B.hemiI));
  const sun = new THREE.DirectionalLight(col(B.sun), B.sunI); sun.position.copy(sunDir).multiplyScalar(300); scene.add(sun); scene.add(sun.target);
  // repère de la lumière, pour caler la carte d'ombres sur ses pixels (sinon les ombres scintillent en avançant)
  const lf = sunDir.clone().negate(), lr = new THREE.Vector3().crossVectors(lf, new THREE.Vector3(0, 1, 0)).normalize(), lu = new THREE.Vector3().crossVectors(lr, lf).normalize();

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

  // ---------- relief ----------
  let hMin = 1e9, hMax = -1e9; for (let i = 0; i < C.n; i++) { hMin = Math.min(hMin, C.h[i]); hMax = Math.max(hMax, C.h[i]); }
  const hFar = hMin - 3; // la plaine lointaine reste toujours sous le point le plus bas de la rivière
  const M = 190, sizeX = mxx - mnx + 2 * M, sizeZ = mxz - mnz + 2 * M;
  const x0 = mnx - M, z0 = mnz - M;
  const cliffs = C.def.cliffs || 0;
  const noise2 = (x, z) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017 - .4) + .5 * Math.sin(x * .053 - z * .041) + .25 * Math.sin(x * .13 + z * .11) + .12 * Math.sin(x * .31 - z * .27);
  const heightAt = (px, pz, i, d) => {
    const nn = noise2(px, pz), hw = C.w[i], hs = C.h[i], t = d - hw;
    let y;
    if (t < 0) { const q = d / hw; y = hs - .6 - 1.5 * (1 - q * q); }
    else {
      const bank = Math.min(t, B.beach ? 9 : 5) / (B.beach ? 9 : 5);
      const hill = THREE.MathUtils.smoothstep(t, B.beach ? 12 : 7, 80);
      y = hs + bank * (B.beach ? .9 : 1.3 + cliffs * 3) + hill * (6 + nn * 6 + cliffs * 24);
    }
    const edge = Math.min(px - x0, x0 + sizeX - px, pz - z0, z0 + sizeZ - pz);
    const k = THREE.MathUtils.smoothstep(edge, 10, 90);
    return y * k + (hFar + nn * 2) * (1 - k);
  };
  const yAt = (px, pz) => { const [i, d] = nearest(px, pz); return heightAt(px, pz, i, d); };
  const bankT = (px, pz) => { const [i, d] = nearest(px, pz); return d - C.w[i]; };
  // point sur la berge : côté (±1), distance au bord de l'eau ; « face » oriente +z vers la rivière
  const bank = (s, side, t) => { const p = pointAtS(C, s), u = side * (p.w + t), x = p.x - p.tz * u, z = p.z + p.tx * u; return { x, z, y: yAt(x, z), face: Math.atan2(p.x - x, p.z - z), p, ok: bankT(x, z) > t - 1.2 }; };
  const reserved = [];
  const isFree = (x, z) => { for (const [rx, rz, rr2] of reserved) if ((x - rx) ** 2 + (z - rz) ** 2 < rr2) return false; return true; };
  const reserve = (x, z, rad) => reserved.push([x, z, rad * rad]);

  // ---------- décor d'événement (avant la végétation, qui s'écarte) ----------
  const live = []; // éléments animés
  const lam = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const propParts = []; // tout le décor statique coloré par sommet, fusionné en un seul maillage
  const put = (geo, color, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => propParts.push([geo, color, M4(x, y, z, rx, ry, rz, sx, sy, sz)]);
  const putM = (parts, x, y, z, ry) => { const m = M4(x, y, z, 0, ry, 0); for (const [g, c, mm] of parts) propParts.push([g, c, mm ? m.clone().multiply(mm) : m]); };
  const PAL = ["#FF7A1A", "#2BD4C4", "#8A5CF6", "#FFC83D", "#F0553A", "#2F7CF6", "#3BD67F", "#FF5C9A"];

  // arche gonflable au-dessus de l'eau
  const arch = (sv, label, cA, cB) => {
    const p = pointAtS(C, sv), R = p.w + 3.2, tube = .85;
    const geo = new THREE.TorusGeometry(R, tube, 18, 64, Math.PI);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: archTex(label, cA, cB), roughness: .45 }));
    m.position.set(p.x, p.h - .3, p.z); m.lookAt(p.x + p.tx, p.h - .3, p.z + p.tz); m.scale.set(1, .62, 1); scene.add(m);
    for (const sd of [-1, 1]) { const b = bank(sv, sd, 3.2); put(new THREE.CylinderGeometry(1.15, 1.25, .7, 18), cB, b.x, Math.max(b.y, p.h) + .1, b.z); reserve(b.x, b.z, 5); }
    // bouées de ligne
    for (let k = 0; k <= 8; k++) {
      const u = -p.w + 2 * p.w * k / 8, x = p.x - p.tz * u, z = p.z + p.tx * u;
      put(new THREE.SphereGeometry(.3, 12, 8), k % 2 ? "#ffffff" : cA, x, p.h + .05, z);
      put(new THREE.CylinderGeometry(.31, .31, .08, 12), "#15191c", x, p.h + .12, z);
    }
    return p;
  };

  // tribune couverte avec public
  const crowdA = [], crowdB = []; // positions des spectateurs (bras en l'air / bras le long du corps)
  const stand = (sv, side, len = 16) => {
    const b = bank(sv, side, B.beach ? 9 : 7); if (!b.ok) return;
    const ry = b.face, rows = 5, base = b.y - .1;
    const loc = (lx, ly, lz) => { const c = Math.cos(ry), s = Math.sin(ry); return [b.x + lx * c + lz * s, base + ly, b.z - lx * s + lz * c]; };
    for (let k = 0; k < rows; k++) {
      const [x, y, z] = loc(0, (k + 1) * .22, -k * .85 - .4);
      put(new THREE.BoxGeometry(len, (k + 1) * .45, .85), k % 2 ? "#d9dde0" : "#c3c9cd", x, y, z, ry);
      const [sx, sy, sz] = loc(0, (k + 1) * .45 + .06, -k * .85 - .4);
      put(new THREE.BoxGeometry(len, .12, .5), k % 2 ? "#2F7CF6" : "#FF7A1A", sx, sy, sz, ry);
      for (let j = 0; j < 15; j++) { if (r() < .12) continue; const [px, py, pz] = loc(-len / 2 + .6 + j * (len - 1.2) / 14 + (r() - .5) * .3, (k + 1) * .45 + .12, -k * .85 - .45); (r() < .45 ? crowdA : crowdB).push([px, py, pz, ry]); }
    }
    for (const lx of [-len / 2, 0, len / 2]) { const [x, y, z] = loc(lx, 2.6, -rows * .85 - .2); put(new THREE.CylinderGeometry(.1, .1, 5.2, 8), "#5c666c", x, y, z); }
    const [rx, ry2, rz] = loc(0, 5.15, -rows * .42); put(new THREE.BoxGeometry(len + 1.5, .2, rows * .85 + 2.2), "#1b2a31", rx, ry2, rz, ry, 1, 1, 1, -.12);
    // bandeau sous le toit
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(len, 1), new THREE.MeshBasicMaterial({ map: bannerTex("KAYAK'EAU'BéMé  ·  TRIBUNE OFFICIELLE", "#FF7A1A"), side: THREE.DoubleSide }));
    const [bx, by, bz] = loc(0, 4.55, .7); ban.position.set(bx, by, bz); ban.rotation.y = ry; scene.add(ban);
    reserve(b.x, b.z, len * .7);
  };
  // public debout derrière les barrières, sur la berge
  const fans = (s0, s1, side) => {
    for (let s = s0; s < s1; s += 2.2) {
      const b = bank(s, side, B.beach ? 5.5 : 3.6); if (!b.ok || !isFree(b.x, b.z)) continue;
      // barrière avec panneau
      putM([[new THREE.BoxGeometry(2.1, .6, .04), (Math.round(s / 2.2) % 2) ? "#FF7A1A" : "#f4f1ea", M4(0, .65)], [new THREE.BoxGeometry(2.15, .06, .08), "#1b2126", M4(0, 1)], [new THREE.BoxGeometry(.06, 1, .06), "#1b2126", M4(-1, .5)], [new THREE.BoxGeometry(.06, 1, .06), "#1b2126", M4(1, .5)], [new THREE.BoxGeometry(.5, .04, .6), "#1b2126", M4(-1, .02)], [new THREE.BoxGeometry(.5, .04, .6), "#1b2126", M4(1, .02)]], b.x, b.y - .05, b.z, b.face);
      for (let k = 0; k < 2; k++) { const o = bank(s + (r() - .5) * 1.6, side, (B.beach ? 6.4 : 4.5) + r() * 1.4); if (r() < .8) (r() < .5 ? crowdA : crowdB).push([o.x, o.y, o.z, o.face + (r() - .5) * .6]); }
    }
  };
  // panneaux publicitaires bas le long de l'eau
  const boardTexs = [boardTex("KAYAK'EAU'BéMé", "#0B1D21", "#ffffff", "#FF7A1A"), boardTex("PAGAIE CLUB", "#FF7A1A", "#0B1D21", "#ffffff"), boardTex("RIVIÈRE TV", "#2BD4C4", "#0B1D21", "#8A5CF6"), boardTex("ÉCLABOUSSE !", "#8A5CF6", "#ffffff", "#FFC83D")];
  const boardMats = boardTexs.map(t => new THREE.MeshLambertMaterial({ map: t }));
  const boards = (s0, s1, side) => {
    let k = 0;
    for (let s = s0; s < s1; s += 4.4) {
      const b = bank(s, side, B.beach ? 4.2 : 2.6); if (!b.ok || !isFree(b.x, b.z)) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), boardMats[k++ % boardMats.length]);
      m.position.set(b.x, b.y + .75, b.z); m.rotation.set(-.15, b.face, 0, "YXZ"); scene.add(m);
      put(new THREE.BoxGeometry(4, 1, .06), "#1b2126", b.x - Math.sin(b.face) * .05, b.y + .75, b.z - Math.cos(b.face) * .05, b.face, 1, 1, 1, -.15);
    }
  };
  // drapeaux « plume »
  const flagMats = [flagTex("#FF7A1A", "#F0553A", "KAYAK'EAU'BéMé"), flagTex("#2BD4C4", "#2F7CF6", "PAGAIE !"), flagTex("#8A5CF6", "#FF5C9A", "GO GO GO")].map(t => new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
  const sailGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(.75, .1, .9, 1.2); sh.quadraticCurveTo(1.0, 2.6, .55, 3.3); sh.quadraticCurveTo(.25, 3.55, 0, 3.5); sh.lineTo(0, 0); const g = new THREE.ShapeGeometry(sh, 10); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1, p.getY(i) / 3.55); return g; })();
  const flag = (x, y, z, k) => {
    put(new THREE.CylinderGeometry(.035, .05, 4.6, 6), "#cfd6da", x, y + 2.3, z);
    const s = new THREE.Mesh(sailGeo, flagMats[k % flagMats.length]); s.position.set(x, y + .9, z); s.rotation.y = r() * 6.28; scene.add(s);
    live.push({ kind: "flag", m: s, ph: r() * 6.28, base: s.rotation.y });
  };
  const flags = (s0, s1, side, step = 9) => { let k = 0; for (let s = s0; s < s1; s += step) { const b = bank(s, side, B.beach ? 7.5 : 5.2); if (b.ok && isFree(b.x, b.z)) { flag(b.x, b.y, b.z, k++); reserve(b.x, b.z, 1.5); } } };
  // barnums
  const tent = (b, c) => {
    const ry = b.face;
    putM([
      ...[[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].map(([lx, lz]) => [new THREE.CylinderGeometry(.05, .05, 2.4, 6), "#d9dde0", M4(lx, 1.2, lz)]),
      [new THREE.ConeGeometry(2.25, 1.1, 4, 1), c, M4(0, 2.95, 0, 0, Math.PI / 4)],
      [new THREE.BoxGeometry(3.05, .35, .04), c, M4(0, 2.25, 1.5)], [new THREE.BoxGeometry(3.05, .35, .04), c, M4(0, 2.25, -1.5)],
      [new THREE.BoxGeometry(.04, .35, 3.05), c, M4(1.5, 2.25, 0)], [new THREE.BoxGeometry(.04, .35, 3.05), c, M4(-1.5, 2.25, 0)],
      [new THREE.BoxGeometry(1.8, .75, .6), "#f4f1ea", M4(0, .38, .6)], [new THREE.BoxGeometry(1.8, .04, .62), "#1b2126", M4(0, .76, .6)],
    ], b.x, b.y, b.z, ry);
    reserve(b.x, b.z, 3.5);
  };
  // ponton de départ avec kayaks posés
  const pontoon = (sv, side) => {
    const b = bank(sv, side, -.6); if (!b.ok) return;
    const ry = b.face, L = 14, W = 2.6, y = b.p.h + .35;
    const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
    for (let k = 0; k < 56; k++) { const lx = -L / 2 + (k + .5) * L / 56, [x, z] = at(lx, 0); put(new THREE.BoxGeometry(L / 56 - .04, .08, W), ["#8a6a48", "#7c5d3e", "#94744f", "#86653f"][k % 4], x, y, z, ry); }
    for (const lx of [-L / 2, -L / 6, L / 6, L / 2]) for (const lz of [-W / 2, W / 2]) { const [x, z] = at(lx, lz); put(new THREE.CylinderGeometry(.11, .11, 2.2, 8), "#5c4632", x, y - .9, z); if (lz > 0) put(new THREE.CylinderGeometry(.12, .1, .3, 8), "#2a2f33", x, y + .18, z); }
    const [lx, lz] = at(L / 2 - 1.2, -W / 2 + .3); put(new THREE.TorusGeometry(.32, .08, 8, 18), "#ff6a1a", lx, y + .45, lz, ry, 1, 1, 1, 0, .2);
    const hulls = [["#FF7A1A", "#F4F1EA"], ["#2F7CF6", "#FFC83D"], ["#3BD67F", "#1E2428"]];
    hulls.forEach(([h, d], k) => { const hm = hullProp(3.4, .6, { hull: h, deck: d, stripe: "#1E2428" }); const [x, z] = at(-L / 2 + 3.2, -.85 + k * .85); hm.position.set(x, y + .2, z); hm.rotation.set(0, ry + Math.PI / 2 + (k - 1) * .04, 0); scene.add(hm); });
    reserve(b.x, b.z, L * .6);
  };

  const startS = C.closed ? .01 : C.sStart, endS = C.closed ? .01 : C.sEnd;
  if (C.closed) { arch(.01, "DÉPART · ARRIVÉE", "#FF7A1A", "#c24a00"); }
  else { arch(C.sStart, "DÉPART", "#FF7A1A", "#c24a00"); arch(C.sEnd, "ARRIVÉE", "#2BD4C4", "#127a8a"); }
  const sp = C.closed ? C.L : C.sEnd - C.sStart;
  const sAt = s => C.closed ? ((s % C.L) + C.L) % C.L : Math.max(1, Math.min(C.L - 1, s));
  try {
    pontoon(sAt(startS - 12), -1);
    stand(sAt(endS - (C.closed ? 30 : 14)), 1, 18);
    if (!C.closed && sp > 260) stand(sAt(startS + 18), 1, 12);
    fans(sAt(endS - 70), sAt(endS - 18), 1); fans(sAt(endS - 80), sAt(endS + 6), -1);
    fans(sAt(startS - 8), sAt(startS + 36), -1);
    boards(sAt(endS - 110), sAt(endS + 8), -1); boards(sAt(endS - 110), sAt(endS - 40), 1); boards(sAt(startS + 4), sAt(startS + 70), 1);
    flags(sAt(startS - 30), sAt(startS + 60), 1); flags(sAt(startS - 20), sAt(startS + 60), -1, 11);
    flags(sAt(endS - 120), sAt(endS + 12), 1, 8); flags(sAt(endS - 120), sAt(endS + 12), -1, 10);
    for (let k = 0; k < 3; k++) { const b = bank(sAt(endS - 20 - k * 6), -1, (B.beach ? 13 : 11) + (k % 2) * 3); if (b.ok && isFree(b.x, b.z)) tent(b, PAL[k % PAL.length]); }
    for (let k = 0; k < 2; k++) { const b = bank(sAt(startS + 6 + k * 5), 1, B.beach ? 12 : 10); if (b.ok && isFree(b.x, b.z)) tent(b, PAL[(k + 3) % PAL.length]); }
  } catch (e) { console.warn("décor d'événement", e); }

  // ---------- végétation (positions d'abord, pour l'ombre au pied des arbres) ----------
  const spots = [], bankRocks = [];
  const tries = Math.min(7000, sizeX * sizeZ / 70) * B.density;
  for (let k = 0; k < tries && spots.length < 1500; k++) {
    const px = x0 + r() * sizeX, pz = z0 + r() * sizeZ;
    const [i, d] = nearest(px, pz), hw = C.w[i];
    if (d < hw + (B.beach ? 9 : 6) || !isFree(px, pz)) continue;
    if (d < hw + 15 && r() < .35) { bankRocks.push([px, pz]); continue; }
    if (cliffs && r() < .45) continue;
    spots.push([px, pz, d - hw]);
  }
  const AOC = 6, aoGrid = new Map();
  for (const [px, pz] of spots) { const k = Math.floor(px / AOC) + "," + Math.floor(pz / AOC); (aoGrid.get(k) || aoGrid.set(k, []).get(k)).push([px, pz]); }
  const aoAt = (px, pz) => {
    let o = 0; const gx = Math.floor(px / AOC), gz = Math.floor(pz / AOC);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = aoGrid.get((gx + a) + "," + (gz + b)); if (!L) continue; for (const [tx, tz] of L) { const d2 = (tx - px) ** 2 + (tz - pz) ** 2; if (d2 < 12) o += 1 - d2 / 12; } }
    return Math.min(.45, o * .28);
  };

  // ---------- terrain ----------
  const cell = Math.max(1.5, Math.sqrt(sizeX * sizeZ / ({ ultra: 90000, haute: 70000, moyenne: 50000, basse: 34000 }[opts.level] || 70000)));
  const nx = Math.ceil(sizeX / cell), nz = Math.ceil(sizeZ / cell);
  const tg = new THREE.PlaneGeometry(sizeX, sizeZ, nx, nz); tg.rotateX(-Math.PI / 2); tg.translate(cx, 0, cz);
  const pos = tg.attributes.position, cols = new Float32Array(pos.count * 3), tArr = new Float32Array(pos.count);
  const cGrass = col(B.grass), cGrass2 = col(B.grass2), cMud = col(B.mud), cBed = col(B.bed), cRock = col(B.rock), cSand = col(B.sand), cSnow = col(B.snow), cLava = col("#ff5a10");
  const tmp = new THREE.Color();
  for (let v = 0; v < pos.count; v++) {
    const px = pos.getX(v), pz = pos.getZ(v);
    const [i, d] = nearest(px, pz);
    const y = heightAt(px, pz, i, d), t = d - C.w[i], nn = noise2(px * 1.7, pz * 1.7);
    let c;
    if (t < 0) c = tmp.copy(cBed).lerp(cMud, B.beach ? .3 * (d / C.w[i]) : 0);
    else if (t < (B.beach ? 7 : 2.6)) { c = tmp.copy(B.beach ? cSand : (C.foam[i] > .3 || cliffs ? cRock : cMud)).lerp(cSand, B.beach ? 0 : .3); if (t < 1.4) c.multiplyScalar(.72 + .2 * t / 1.4); }
    else {
      c = tmp.copy(cGrass).lerp(cGrass2, .5 + .5 * nn);
      const slope = THREE.MathUtils.smoothstep(y - C.h[i], 10 + cliffs * 6, 26 + cliffs * 10);
      c.lerp(cRock, Math.min(1, slope * .3 + cliffs * .35));
      if (y - hMin > 24 && B.snowLine < 1) { c.lerp(cRock, THREE.MathUtils.smoothstep(y - hMin, 24, 44) * .45); c.lerp(cSnow, THREE.MathUtils.smoothstep(y - hMin + nn * 4, 52, 62) * .9); }
      c.multiplyScalar(1 - aoAt(px, pz));
    }
    if (B.lava && t >= 0 && t < 2.4) c.lerp(cLava, (1 - t / 2.4) * .85);
    pos.setY(v, y); cols[v * 3] = c.r; cols[v * 3 + 1] = c.g; cols[v * 3 + 2] = c.b; tArr[v] = t;
  }
  tg.computeVertexNormals();
  tg.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  tg.setAttribute("bank", new THREE.BufferAttribute(tArr, 1));
  const terrMat = new THREE.MeshLambertMaterial({ vertexColors: true }); terrMat.onBeforeCompile = terrainHook(B, timeU, opts.level === "basse"); terrMat.customProgramCacheKey = () => "terr-" + biomeOf(C.def) + (opts.level === "basse");
  const terrain = new THREE.Mesh(tg, terrMat); terrain.userData.noCast = true; scene.add(terrain);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: col(B.grass).lerp(FOG, .15) }));
  far.position.set(cx, hFar - .4, cz); scene.add(far);

  // ---------- chaînes de montagnes ----------
  const R0 = Math.max(sizeX, sizeZ) / 2 + 120;
  // montagnes : profil fractal avec crêtes et vallées, forêt sur les flancs bas, roche puis névés découpés en haut,
  // ravines verticales dans le shader, perspective aérienne (elles se fondent dans le ciel avec la distance)
  const mtnMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  mtnMat.customProgramCacheKey = () => "mtn";
  mtnMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;\n" + NOISE).replace("#include <color_fragment>", `#include <color_fragment>
      float hz=(vWP.x*.7+vWP.z*.7);
      float gul=fbm(vec2(hz*.045,vWP.y*.006))*.6+vn(vec2(hz*.16,vWP.y*.02))*.4;
      diffuseColor.rgb*=.7+.55*gul;`);
  };
  const ridge = (radius, depth, hMinM, hMaxM, colA, colB, seed, haze) => {
    const rr2 = rng(seed), A = 320, Rn = 14, P = [], Cc = [], I = [];
    const ph = Array.from({ length: 9 }, () => rr2() * 6.28);
    const prof = a => { let v = 0; for (let k = 0; k < 6; k++) v += Math.sin(a * (k + 2) * 1.7 + ph[k]) / (k + 1.5); for (let k = 0; k < 3; k++) v += (1 - Math.abs(Math.sin(a * (k * 7 + 11) + ph[k + 6]))) * .22 / (k + 1); return .5 + .5 * Math.max(-1, Math.min(1, v * .8)); };
    const cA = col(colA), cB = col(colB), cS = col(B.snow), cR = col(B.rock).lerp(cB, .35), cF = col(B.mtnNear).multiplyScalar(.75);
    const H = [];
    for (let i = 0; i <= A; i++) {
      const a = i / A * Math.PI * 2, top = hMinM + (hMaxM - hMinM) * Math.pow(prof(a), 1.6);
      for (let j = 0; j <= Rn; j++) {
        const f = j / Rn, prof2 = Math.pow(Math.sin(f * Math.PI), .75 + .5 * f);
        const jit = (rr2() - .5) * 10 * prof2, ridgeN = 1 - Math.abs(Math.sin(a * 23 + f * 9 + ph[2]) * Math.cos(a * 37 - f * 5 + ph[3]));
        const y = hFar - 2 + top * prof2 * (.82 + .18 * ridgeN) + jit * .4, R = radius + f * depth + jit;
        P.push(cx + Math.cos(a) * R, y, cz + Math.sin(a) * R); H.push([y - hFar, top]);
      }
    }
    for (let i = 0; i <= A; i++) for (let j = 0; j <= Rn; j++) {
      const k = i * (Rn + 1) + j, [hy, top] = H[k], f = j / Rn, rel = hy / Math.max(1, top);
      const c = cA.clone().lerp(cB, f * .5 + rr2() * .1);
      if (!B.lava) c.lerp(cF, (1 - THREE.MathUtils.smoothstep(rel, .25, .55)) * .55); // forêt sur les flancs bas
      c.lerp(cR, THREE.MathUtils.smoothstep(rel, .45, .8) * .6);
      if (B.snowLine < 1) c.lerp(cS, THREE.MathUtils.smoothstep(hy + (rr2() - .5) * 14, top * B.snowLine + 18, top * B.snowLine + 30) * .95);
      c.lerp(FOG, Math.min(.92, haze * (1 - Math.max(0, hy / 420)) + (1 - Math.sin(f * Math.PI)) * .12));
      Cc.push(c.r, c.g, c.b);
      if (i < A && j < Rn) { const a1 = k + Rn + 1; I.push(k, a1, k + 1, a1, a1 + 1, k + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mtnMat); m.frustumCulled = false; scene.add(m);
  };
  ridge(R0, 260, 30, 110, B.mtnNear, B.mtnFar, 5, .3);
  ridge(R0 + 420, 480, 120, 330, B.mtnFar, B.skyHor, 9, .55);

  // volcan
  const fx = { embers: null, smoke: [], glow: null, mist: [], motes: null };
  if (B.volcano) {
    const a = -.7, R = R0 + 260, vx = cx + Math.cos(a) * R, vz = cz + Math.sin(a) * R;
    const vg = new THREE.CylinderGeometry(60, 340, 300, 32, 10, true), vp = vg.attributes.position, vr = rng(4);
    for (let i = 0; i < vp.count; i++) { const k = 1 + (vr() - .5) * .12; vp.setX(i, vp.getX(i) * k); vp.setZ(i, vp.getZ(i) * k); }
    paint(vg, (c, x, y, z) => c.set("#2a1c18").lerp(new THREE.Color("#ff5a10"), Math.max(0, Math.sin(Math.atan2(z, x) * 6) - .7) * 2.4 * (y > 0 ? 1 : .3)));
    vg.computeVertexNormals();
    const vol = new THREE.Mesh(vg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false })); vol.position.set(vx, hFar + 146, vz); scene.add(vol);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(58, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .9, .25), fog: false })); glow.position.set(vx, hFar + 290, vz); scene.add(glow);
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(10, 300), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, .55, .1), fog: false, side: THREE.DoubleSide })); const aa = k * 1.4 + .5; s.position.set(vx + Math.cos(aa) * 200, hFar + 146, vz + Math.sin(aa) * 200); s.lookAt(vx, hFar + 146, vz); s.rotateX(-.95); scene.add(s); }
    const st = cloudTex(5);
    for (let k = 0; k < 10; k++) { const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: k < 2 ? "#ff8a4a" : "#3a2a26", transparent: true, opacity: .72, depthWrite: false, fog: false })); sp2.scale.set(260 + k * 40, 130 + k * 20, 1); sp2.position.set(vx + k * 18, hFar + 320 + k * 70, vz - k * 10); scene.add(sp2); fx.smoke.push(sp2); }
  }
  // nuages bas à l'horizon
  const ct = cloudTex();
  for (let k = 0; k < B.cloudN; k++) {
    const a = r() * Math.PI * 2, R = 800 + r() * 1300;
    const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, color: B.clouds, transparent: true, opacity: .5 + r() * .35, depthWrite: false, fog: false }));
    const s = 260 + r() * 420; sp2.scale.set(s, s * .42, 1); sp2.position.set(cx + Math.cos(a) * R, hFar + 180 + r() * 260, cz + Math.sin(a) * R); scene.add(sp2);
  }

  // ---------- eau ----------
  const segN = C.closed ? C.n + 1 : C.n;
  const wp = new Float32Array(segN * 2 * 3), wu = new Float32Array(segN * 2 * 2), wf = new Float32Array(segN * 2), wc = new Float32Array(segN * 2), ww2 = new Float32Array(segN * 2), wt = new Float32Array(segN * 2 * 2), idx = [];
  for (let j = 0; j < segN; j++) {
    const i = j % C.n, ww = C.w[i] + 2.4, sv2 = j === C.n ? C.L : C.s[i];
    for (let side = 0; side < 2; side++) {
      const u = side ? ww : -ww, o = (j * 2 + side);
      wp[o * 3] = C.x[i] - C.tz[i] * u; wp[o * 3 + 1] = C.h[i]; wp[o * 3 + 2] = C.z[i] + C.tx[i] * u;
      wu[o * 2] = u; wu[o * 2 + 1] = sv2;
      wf[o] = C.foam[i]; wc[o] = C.cur[i]; ww2[o] = C.w[i]; wt[o * 2] = C.tx[i]; wt[o * 2 + 1] = C.tz[i];
    }
    if (j < segN - 1) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute("position", new THREE.BufferAttribute(wp, 3)); wg.setAttribute("uv", new THREE.BufferAttribute(wu, 2));
  wg.setAttribute("foam", new THREE.BufferAttribute(wf, 1)); wg.setAttribute("cur", new THREE.BufferAttribute(wc, 1)); wg.setAttribute("wid", new THREE.BufferAttribute(ww2, 1)); wg.setAttribute("tng", new THREE.BufferAttribute(wt, 2)); wg.setIndex(idx);
  const waterMat = new THREE.ShaderMaterial({ vertexShader: waterVS, fragmentShader: waterFS, transparent: !B.lava, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { uTime: timeU, uFog: { value: FOG }, uNear: { value: B.fogNear }, uFar: { value: B.fogFar }, uDeep: { value: col(B.deep) }, uShal: { value: col(B.shal) }, uFoamC: { value: col(B.foam) },
      uSky: { value: col(B.skyHor) }, uSkyTop: { value: col(B.skyTop) }, uSunDir: { value: sunDir }, uSunC: { value: col(B.sun) }, uLava: { value: B.lava },
      uWake: { value: null }, uWakeO: { value: new THREE.Vector4(0, 0, 1, 0) }, uWakeTx: { value: 1 / 256 } } });
  const water = new THREE.Mesh(wg, waterMat); water.renderOrder = 1; scene.add(water);
  if (!C.closed) for (const i of [0, C.n - 1]) {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(C.w[i] + 4, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: B.lava ? "#ff6a10" : col(B.shal).lerp(col(B.deep), .5), emissive: B.lava ? "#a02a00" : "#000" }));
    pool.position.set(C.x[i], C.h[i] - .03, C.z[i]); scene.add(pool);
  }

  // ---------- rochers : relief bosselé, mousse sur le dessus, base mouillée ----------
  const rockGeo = new THREE.IcosahedronGeometry(1, 2), rp = rockGeo.attributes.position;
  { const n3 = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 - x) * .5 + Math.sin(x * 7.3 - z * 5.1 + y * 3) * .2;
    for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = .86 + n3(x, y, z) * .22; rp.setXYZ(i, x * k, y * k * (y < 0 ? .7 : 1), z * k); }
    rockGeo.computeVertexNormals();
    const nrm = rockGeo.attributes.normal, cR = col(B.rockCol), cM = col(B.moss), cW = col(B.rockCol).multiplyScalar(.45);
    paint(rockGeo, (c, x, y, z, i) => { c.copy(cR).multiplyScalar(.85 + .3 * (Math.sin(x * 9 + z * 7) * .5 + .5)); if (nrm.getY(i) > .55 && B.moss) c.lerp(cM, Math.min(1, (nrm.getY(i) - .55) * 3)); if (y < -.25) c.lerp(cW, .7); }); }
  const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const foamMat = new THREE.MeshBasicMaterial({ color: B.foam, transparent: true, opacity: .6, depthWrite: false });
  const foamGeo = new THREE.RingGeometry(1, 1.7, 24).rotateX(-Math.PI / 2);
  for (const rk of C.rocks) {
    const m = new THREE.Mesh(rockGeo, rockMat); m.position.set(rk.x, rk.h + rk.r * .15, rk.z);
    m.scale.set(rk.r * 1.05, rk.r * .9, rk.r * 1.05); m.rotation.set((r() - .5) * .4, r() * 6, (r() - .5) * .4); scene.add(m);
    const f = new THREE.Mesh(foamGeo, foamMat); f.position.set(rk.x, rk.h + .04, rk.z); f.scale.setScalar(rk.r); f.renderOrder = 2; scene.add(f);
  }

  // instances regroupées par zones : ce qui est hors champ n'est pas dessiné, et selon la distance à la caméra
  // une zone d'arbres passe en version simplifiée puis disparaît dans la brume ; l'herbe ne s'affiche que de près
  const chunks = [];
  const chunked = (geo, mat, items, cell = 100, kind = "tree", lo = null) => {
    const groups = new Map();
    for (const it of items) { const e = it[0].elements, k = Math.floor(e[12] / cell) + "," + Math.floor(e[14] / cell); (groups.get(k) || groups.set(k, []).get(k)).push(it); }
    for (const list of groups.values()) {
      const mk = g => { const im = new THREE.InstancedMesh(g, mat, list.length); list.forEach(([m, c], k) => { im.setMatrixAt(k, m); if (c) im.setColorAt(k, c); }); im.computeBoundingSphere(); im.userData.kind = kind; scene.add(im); return im; };
      const hi = mk(geo), bs = hi.boundingSphere;
      chunks.push({ hi, lo: lo ? mk(lo) : null, kind, x: bs.center.x, z: bs.center.z, r: bs.radius });
    }
  };
  // ---------- arbres ----------
  const pick = () => { let x = r(), acc = 0; for (const [t, w] of B.trees) { acc += w; if (x <= acc) return t; } return B.trees[0][0]; };
  const byType = {}; for (const s of spots) { let t = pick(); if (B.beach && s[2] < 25 && t !== "palm" && r() < .7) t = "palm"; (byType[t] ||= []).push(s); }
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), cTint = new THREE.Color();
  const treeMat = liveMat(new THREE.MeshLambertMaterial({ vertexColors: true }), "tree", timeU);
  for (const [type, list] of Object.entries(byType)) {
    chunked(TREE[type](), treeMat, list.map(([px, pz]) => {
      const s2 = .75 + r() * .75; pv.set(px, yAt(px, pz) - .15, pz); sv.set(s2, s2 * (.85 + r() * .35), s2);
      q.setFromEuler(new THREE.Euler((r() - .5) * .08, r() * 6.3, (r() - .5) * .08));
      const lv = .82 + r() * .32; return [new THREE.Matrix4().compose(pv, q, sv), new THREE.Color(lv * (.94 + r() * .12), lv, lv * (.86 + r() * .18))];
    }), 90, "tree", TREE_LO[type]?.());
  }
  chunked(rockGeo, rockMat, bankRocks.map(([px, pz]) => { const s2 = .5 + r() * 1.5; pv.set(px, yAt(px, pz) - .1, pz); sv.set(s2, s2 * .75, s2); q.setFromEuler(new THREE.Euler((r() - .5) * .5, r() * 3, (r() - .5) * .5)); return [new THREE.Matrix4().compose(pv, q, sv), null]; }), 90, "rock");

  // ---------- tapis végétal : touffes d'herbe, roseaux, fleurs, fougères ----------
  const scatter = (geo, mat, n, test, scl = [.8, 1.3], tint = null, tilt = .15) => {
    const pts = [];
    for (let k = 0; k < n * 6 && pts.length < n; k++) {
      const s = C.closed ? r() * C.L : r() * C.L, side = r() < .5 ? -1 : 1, t = test.t[0] + r() * (test.t[1] - test.t[0]);
      const p = pointAtS(C, s), u = side * (p.w + t), x = p.x - p.tz * u, z = p.z + p.tx * u;
      if (Math.abs(bankT(x, z) - t) > 1.5 || !isFree(x, z)) continue;
      if (test.foamMax != null && C.foam[p.i] > test.foamMax) continue;
      pts.push([x, z, t]);
    }
    if (!pts.length) return;
    chunked(geo, mat, pts.map(([x, z]) => {
      const s2 = scl[0] + r() * (scl[1] - scl[0]); pv.set(x, yAt(x, z) - .05, z); sv.set(s2, s2 * (.8 + r() * .5), s2);
      q.setFromEuler(new THREE.Euler((r() - .5) * tilt, r() * 6.3, (r() - .5) * tilt));
      return [new THREE.Matrix4().compose(pv, q, sv), tint ? new THREE.Color(tint[Math.floor(r() * tint.length)]) : null];
    }), 40, "veg");
  };
  const windMat = liveMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "wind", timeU);
  scatter(TUFT(B.tuft[0], B.tuft[1]), windMat, B.lava ? 500 : 2600, { t: [B.beach ? 6 : 1.2, 34] }, [.7, 1.5]);
  if (B.reeds) {
    const reedSpots = { t: [-.4, 1.6], foamMax: .25 };
    scatter(REED(), windMat, B.beach ? 260 : 700, reedSpots, [.7, 1.2]);
  }
  if (B.flowers) scatter(FLOWER(), windMat, 1100, { t: [B.beach ? 9 : 3, 40] }, [.8, 1.4], B.flowers);
  if (biomeOf(C.def) === "foret") {
    scatter(FERN(), windMat, 500, { t: [6, 45] }, [.8, 1.6]);
    scatter(MUSHROOM(), new THREE.MeshLambertMaterial({ vertexColors: true }), 90, { t: [8, 40] }, [.8, 1.6], null, .2);
  }

  // ---------- décor propre au biome ----------
  const bi = biomeOf(C.def);
  const along = (n, tA, tB, fn) => { for (let k = 0; k < n; k++) { const s = C.closed ? r() * C.L : (C.sStart + 40) + r() * Math.max(10, C.sEnd - C.sStart - 80); const b = bank(s, r() < .5 ? -1 : 1, tA + r() * (tB - tA)); if (b.ok && isFree(b.x, b.z)) { fn(b, k); reserve(b.x, b.z, 6); } } };
  if (bi === "foret") {
    along(Math.max(3, Math.round(sp / 260)), 22, 45, (b) => putM([
      [paint(new THREE.BoxGeometry(5, 3, 4, 1, 8, 1), (c, x, y) => c.set(Math.round((y + 1.5) * 2.7) % 2 ? "#7a5233" : "#6a4528")), null, M4(0, 1.5)],
      [new THREE.BoxGeometry(5.8, .2, 2.75), "#7a2e22", M4(0, 3.55, 1.05, .72)], [new THREE.BoxGeometry(5.8, .2, 2.75), "#6a261c", M4(0, 3.55, -1.05, -.72)],
      [new THREE.BoxGeometry(4.9, 2.1, 2.1), "#6a4528", M4(0, 3, 0, Math.PI / 4)],
      [new THREE.BoxGeometry(.5, 1.3, .5), "#5c5c5c", M4(1.4, 4.2, -.6)],
      [new THREE.BoxGeometry(.9, 1.7, .08), "#3b2a1c", M4(0, .85, 2.02)], [new THREE.BoxGeometry(.8, .7, .08), "#ffe9a8", M4(-1.6, 1.8, 2.02)], [new THREE.BoxGeometry(.8, .7, .08), "#ffe9a8", M4(1.6, 1.8, 2.02)],
      [new THREE.BoxGeometry(2, .5, .5), "#8a6a48", M4(-1, .25, 3)], [new THREE.CylinderGeometry(.35, .35, 2.4, 10), "#7a5233", M4(3.4, .35, 1.2, 0, 0, Math.PI / 2)],
    ], b.x, b.y - .1, b.z, b.face));
    along(Math.max(4, Math.round(sp / 150)), 8, 30, (b) => putM([[new THREE.CylinderGeometry(.32, .38, 4.5, 10), "#5d432f", M4(0, .3, 0, 0, 0, Math.PI / 2)], [new THREE.CylinderGeometry(.33, .33, .05, 10), "#c9a77a", M4(2.26, .3, 0, 0, 0, Math.PI / 2)]], b.x, b.y, b.z, r() * 6));
  } else if (bi === "tropical") {
    along(Math.max(3, Math.round(sp / 240)), 16, 32, (b) => putM([
      ...[[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].map(([lx, lz]) => [new THREE.CylinderGeometry(.12, .14, 1.6, 6), "#a98a5a", M4(lx, .8, lz)]),
      [new THREE.BoxGeometry(3.6, .15, 3.6), "#b89a68", M4(0, 1.62)],
      [paint(new THREE.BoxGeometry(3.2, 1.5, 3.2, 8, 1, 8), (c, x) => c.set(Math.round(x * 2.6) % 2 ? "#c9ab72" : "#b8975c")), null, M4(0, 2.45)],
      [new THREE.ConeGeometry(3.4, 2.2, 4, 1), "#d8b56a", M4(0, 4.25, 0, 0, Math.PI / 4)], [new THREE.ConeGeometry(3.5, .5, 4, 1, true), "#c49b4e", M4(0, 3.3, 0, 0, Math.PI / 4)],
      [new THREE.BoxGeometry(.9, 1.2, .06), "#4a3220", M4(0, 2.35, 1.63)], [new THREE.BoxGeometry(.6, .5, .1), "#2bd4c4", M4(1, 2.6, 1.63)],
      [new THREE.BoxGeometry(.1, 1.7, .4), "#a98a5a", M4(.5, .8, 2.3, -.5)],
    ], b.x, b.y, b.z, b.face));
    along(Math.max(4, Math.round(sp / 120)), 2.5, 8, (b, k) => {
      const c = PAL[k % PAL.length];
      putM([
        [new THREE.CylinderGeometry(.04, .04, 2.4, 6), "#f4f1ea", M4(0, 1.2)],
        [paint(new THREE.ConeGeometry(1.5, .6, 12, 1, true), (cc, x, y, z) => cc.set(Math.floor((Math.atan2(z, x) + 3.15) / .5236) % 2 ? c : "#ffffff")), null, M4(0, 2.35)],
        [new THREE.BoxGeometry(.7, .12, 1.8), "#f4f1ea", M4(1.2, .3, .2, 0, .3)], [new THREE.BoxGeometry(.7, .12, .6), "#f4f1ea", M4(1.05, .5, -.55, -.7, .3)],
        [new THREE.BoxGeometry(.8, .02, 1.6), c, M4(-1.1, .03, .5, 0, -.4)],
        [new THREE.CapsuleGeometry(.22, 1.6, 4, 10), PAL[(k + 3) % PAL.length], M4(-.6, 1, -1, 0, 0, .12, 1, 1, .3)],
      ], b.x, b.y, b.z, b.face);
    });
  } else if (bi === "lave") {
    const obs = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const spikes = []; along(Math.max(8, Math.round(sp / 45)), 3, 30, (b) => {
      const n = 3 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) { const h = 1.5 + r() * 3.5, a = r() * 6.3, d = r() * 1.6; spikes.push([new THREE.ConeGeometry(.35 + r() * .4, h, 5), k % 3 ? "#1d1424" : "#2a1d33", M4(b.x + Math.cos(a) * d, b.y + h * .4, b.z + Math.sin(a) * d, (r() - .5) * .6, r() * 3, (r() - .5) * .6)]); }
      spikes.push([new THREE.CircleGeometry(1.6 + r(), 10).rotateX(-Math.PI / 2), "#ff6a1a", M4(b.x + 2, b.y + .08, b.z)]);
    });
    if (spikes.length) scene.add(new THREE.Mesh(merge(spikes), obs));
    // fissures incandescentes
    const glowG = []; along(Math.max(10, Math.round(sp / 30)), 4, 40, (b) => { glowG.push([new THREE.PlaneGeometry(.35, 4 + r() * 5).rotateX(-Math.PI / 2), "#ff7a1a", M4(b.x, b.y + .06, b.z, 0, r() * 6, 0)]); });
    if (glowG.length) { const gm = new THREE.Mesh(merge(glowG), new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.8, 1.2, 1) })); scene.add(gm); }
  }

  if (propParts.length) { const pm = new THREE.Mesh(merge(propParts), lam()); pm.userData.cast = true; scene.add(pm); }

  // public : corps (bras levés ou non), têtes, casquettes — animés dans le shader
  const people = [...crowdA.map(p => [p, 1]), ...crowdB.map(p => [p, 0])];
  if (people.length) {
    const bodyUp = merge([[new THREE.CapsuleGeometry(.17, .42, 3, 7), null, M4(0, .78)], [new THREE.CylinderGeometry(.07, .06, .5, 6), "#2a3036", M4(-.09, .25)], [new THREE.CylinderGeometry(.07, .06, .5, 6), "#2a3036", M4(.09, .25)], [new THREE.CapsuleGeometry(.05, .4, 2, 5), null, M4(.24, 1.22, 0, 0, 0, -.35)], [new THREE.CapsuleGeometry(.05, .4, 2, 5), null, M4(-.24, 1.22, 0, 0, 0, .35)]]);
    const bodyDn = merge([[new THREE.CapsuleGeometry(.17, .42, 3, 7), null, M4(0, .78)], [new THREE.CylinderGeometry(.07, .06, .5, 6), "#2a3036", M4(-.09, .25)], [new THREE.CylinderGeometry(.07, .06, .5, 6), "#2a3036", M4(.09, .25)], [new THREE.CapsuleGeometry(.05, .38, 2, 5), null, M4(.22, .78, .05, .3, 0, .15)], [new THREE.CapsuleGeometry(.05, .38, 2, 5), null, M4(-.22, .78, .05, .3, 0, -.15)]]);
    const headG = merge([[new THREE.SphereGeometry(.13, 8, 6), null, M4(0, 1.28)], [new THREE.SphereGeometry(.135, 8, 4, 0, 6.3, 0, 1.4), "#4a3426", M4(0, 1.32, 0, -.2)]]);
    const crowdMat = liveMat(new THREE.MeshLambertMaterial({ vertexColors: true }), "crowd", timeU);
    // public regroupé par zones : seules les tribunes proches de la caméra sont dessinées
    const mk = (geo, list, colorsFn) => {
      if (!list.length) return;
      chunked(geo, crowdMat, list.map(([x, y, z, ry]) => { pv.set(x, y, z); q.setFromEuler(new THREE.Euler(0, ry, 0)); sv.set(1, 1, 1); return [new THREE.Matrix4().compose(pv, q, sv), new THREE.Color(colorsFn())]; }), 60, "crowd");
    };
    const shirt = () => PAL[Math.floor(r() * PAL.length)];
    mk(bodyUp, crowdA, shirt); mk(bodyDn, crowdB, shirt);
    const SK = ["#f3cdb0", "#e3b08a", "#c28a62", "#8d5a3b", "#5e3b28"];
    mk(headG, crowdA.concat(crowdB), () => SK[Math.floor(r() * SK.length)]);
  }

  // oiseaux qui tournoient
  if (B.birds) {
    const bird = merge([[new THREE.ConeGeometry(.12, .7, 5).rotateX(Math.PI / 2), B.birds], [new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, .15, 0, 0, -.15, 1.1, .05, -.2, 0, 0, .15, -1.1, .05, -.2, 0, 0, -.15], 3)).setIndex([0, 1, 2, 3, 4, 5]), B.birds]]);
    bird.computeVertexNormals();
    const nB = 14, im = new THREE.InstancedMesh(bird, liveMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "bird", timeU), nB);
    im.frustumCulled = false; scene.add(im);
    fx.birds = { im, n: nB, seeds: Array.from({ length: nB }, () => [r() * 6.28, 14 + r() * 26, 22 + r() * 18, .15 + r() * .2, r()]), c: new THREE.Vector3(C.x[0], C.h[0], C.z[0]) };
  }

  // braises (lave)
  if (B.embers) {
    const n = 600, p = new Float32Array(n * 3), seeds = new Float32Array(n);
    for (let k = 0; k < n; k++) { p[k * 3] = (r() - .5) * 120; p[k * 3 + 1] = r() * 30; p[k * 3 + 2] = (r() - .5) * 120; seeds[k] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(2.2, 1.1, .35), map: blobTex(), size: .45, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false; scene.add(pts); fx.embers = { pts, p, seeds, n };
  }

  // brume qui traîne au ras de l'eau (forêt) / fumées basses (lave), en bancs le long de la rivière
  const rich = opts.level !== "basse";
  if (B.mist && rich) {
    const mt = cloudTex(17), n = Math.min(70, Math.round(C.L / 22));
    for (let k = 0; k < n; k++) {
      const s0 = (k + r()) / n * C.L, p = pointAtS(C, s0, (r() - .5) * 2 * (C.w[0] + 6));
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, color: B.mist, transparent: true, opacity: (B.lava ? .32 : .2) + r() * .14, depthWrite: false, fog: true }));
      const w = 22 + r() * 26; m.scale.set(w, w * (.16 + r() * .08), 1); m.position.set(p.x, p.h + 1.1 + r() * 1.6, p.z); m.renderOrder = 3;
      scene.add(m); fx.mist.push([m, m.position.x, m.position.z, r() * 6.28, m.material.opacity]);
    }
  }
  // pollen et poussières qui scintillent dans la lumière autour de la caméra
  if (B.motes && rich) {
    const n = 260, p = new Float32Array(n * 3), seeds = new Float32Array(n);
    for (let k = 0; k < n; k++) { p[k * 3] = (r() - .5) * 70; p[k * 3 + 1] = r() * 9; p[k * 3 + 2] = (r() - .5) * 70; seeds[k] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col(B.motes).multiplyScalar(1.3), map: blobTex(), size: .07, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false; scene.add(pts); fx.motes = { pts, p, seeds, n };
  }

  // couloirs (sprint)
  if (C.def.sprint) {
    const lanes = 5, lm = new THREE.MeshLambertMaterial({ color: "#ffd23d" }), lg = new THREE.SphereGeometry(.18, 8, 6);
    const total = Math.floor((C.sEnd - C.sStart) / 5);
    const inst = new THREE.InstancedMesh(lg, lm, (lanes - 1) * (total + 1)); let c = 0;
    for (let l = 1; l < lanes; l++) { const u = -C.w[0] + 2 * C.w[0] * l / lanes; for (let k = 0; k <= total; k++) { const p = pointAtS(C, C.sStart + k * 5, u); pv.set(p.x, p.h + .05, p.z); sv.set(1, 1, 1); q.identity(); mx.compose(pv, q, sv); inst.setMatrixAt(c++, mx); } }
    scene.add(inst);
    for (let k = 1; k < 4; k++) {
      const p = pointAtS(C, C.sStart + k * 50, C.w[0] + 2.5), m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: textTex(k * 50 + " m", "#0B1D21", "#FFC83D", 128, 64), side: THREE.DoubleSide }));
      m.position.set(p.x, p.h + 2, p.z); m.lookAt(p.x - p.tx, p.h + 2, p.z - p.tz); scene.add(m);
    }
  }

  const camP = new THREE.Vector3(), bq = new THREE.Quaternion(), be = new THREE.Euler(), fp = new THREE.Vector3();
  let lodN = 0;
  return {
    scene, water, yAt, biome: B, sunDir, sun, chunks,
    // niveau de détail selon la distance aux caméras des joueurs (P : préréglage de qualité)
    lod(cams, P, force) {
      if (!force && lodN++ % 4) return;
      const far = Math.min(P.far, B.fogFar + 60);
      for (const c of chunks) {
        let d2 = 1e18; for (const cam of cams) { const dx = cam.position.x - c.x, dz = cam.position.z - c.z; d2 = Math.min(d2, dx * dx + dz * dz); }
        const d = Math.max(0, Math.sqrt(d2) - c.r);
        if (c.kind === "veg") c.hi.visible = d < P.veg;
        else if (c.kind === "rock") c.hi.visible = d < far;
        else if (c.kind === "crowd") c.hi.visible = d < Math.max(140, P.tree * 1.4);
        else { const near = d < P.tree || !c.lo; c.hi.visible = near && d < far; if (c.lo) c.lo.visible = !near && d < far; }
      }
    },
    // ombres portées du soleil (0 = sans) ; qui projette une ombre, qui en reçoit
    shadows(size, R = 60) {
      sun.castShadow = size > 0;
      scene.traverse(o => {
        if (!o.isMesh) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const solid = !!m && !m.transparent && (m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshPhysicalMaterial);
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const big = (o.isInstancedMesh ? o.boundingSphere?.radius || 0 : o.geometry.boundingSphere.radius * o.scale.x) > 400 && !o.userData.cast;
        o.receiveShadow = solid && size > 0;
        o.castShadow = solid && size > 0 && !o.userData.noCast && o.userData.kind !== "veg" && !big;
      });
      if (!size) return;
      if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      const c = sun.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 900; c.updateProjectionMatrix();
      sun.shadow.bias = -.0005; sun.shadow.normalBias = .45; sun.shadow.radius = 2.5;
    },
    // la zone d'ombres suit la caméra, calée sur les pixels de la carte
    follow(x, y, z) {
      if (!sun.castShadow) return;
      const step = 2 * sun.shadow.camera.right / sun.shadow.mapSize.x;
      fp.set(x, y, z);
      const a = Math.round(fp.dot(lr) / step) * step, b = Math.round(fp.dot(lu) / step) * step, c = fp.dot(lf);
      fp.set(0, 0, 0).addScaledVector(lr, a).addScaledVector(lu, b).addScaledVector(lf, c);
      sun.target.position.copy(fp); sun.position.copy(fp).addScaledVector(sunDir, 450);
    },
    update(t, cam) {
      timeU.value = t;
      if (cam) camP.copy(cam.position);
      if (fx.embers && cam) {
        const e = fx.embers;
        for (let k = 0; k < e.n; k++) {
          let y = e.p[k * 3 + 1]; y += (1.5 + e.seeds[k] * 2.5) * .016; e.p[k * 3] += Math.sin(t * 1.3 + k) * .02;
          if (y > 28) y = 0; e.p[k * 3 + 1] = y;
        }
        e.pts.position.set(Math.round(camP.x / 60) * 60, hMin - 1, Math.round(camP.z / 60) * 60);
        e.pts.geometry.attributes.position.needsUpdate = true;
      }
      if (fx.motes && cam) {
        const e = fx.motes, ox = Math.round(camP.x / 35) * 35, oz = Math.round(camP.z / 35) * 35;
        for (let k = 0; k < e.n; k++) { const sd = e.seeds[k]; e.p[k * 3] += Math.sin(t * .4 + sd * 40) * .012; e.p[k * 3 + 1] += Math.sin(t * .7 + sd * 17) * .006 + .002; e.p[k * 3 + 2] += Math.cos(t * .33 + sd * 23) * .012; if (e.p[k * 3 + 1] > 9) e.p[k * 3 + 1] = 0; }
        e.pts.position.set(ox, yAt(ox, oz), oz); e.pts.geometry.attributes.position.needsUpdate = true;
      }
      for (const [m, x, z, ph, o] of fx.mist) { m.position.x = x + Math.sin(t * .05 + ph) * 4; m.position.z = z + Math.cos(t * .04 + ph) * 4; m.material.rotation = Math.sin(t * .03 + ph) * .1; if (cam) { const d = Math.hypot(m.position.x - camP.x, m.position.z - camP.z); m.material.opacity = o * THREE.MathUtils.smoothstep(d, 14, 45); m.visible = d > 14; } }
      fx.smoke.forEach((sp2, k) => { sp2.position.x += Math.sin(t * .1 + k) * .05; sp2.material.rotation = Math.sin(t * .05 + k) * .2; });
      for (const l of live) if (l.kind === "flag") l.m.rotation.y = l.base + Math.sin(t * 1.3 + l.ph) * .35 + Math.sin(t * 3.1 + l.ph * 2) * .08;
      if (fx.birds && cam) {
        const bd = fx.birds; bd.c.x += (camP.x - bd.c.x) * .004; bd.c.z += (camP.z - bd.c.z) * .004; bd.c.y = hMax;
        bd.seeds.forEach(([ph, R, h, w, o], k) => {
          const a = ph + t * w * (o < .5 ? 1 : -1);
          pv.set(bd.c.x + Math.cos(a) * R + Math.sin(t * .3 + k) * 3, bd.c.y + h + Math.sin(t * .7 + k) * 1.5, bd.c.z + Math.sin(a) * R);
          be.set(Math.sin(t * 2 + k) * .1, (o < .5 ? -a : Math.PI - a), (o < .5 ? .25 : -.25)); bq.setFromEuler(be); sv.set(1, 1, 1); mx.compose(pv, bq, sv); bd.im.setMatrixAt(k, mx);
        });
        bd.im.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() { scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(mm => { mm.map?.dispose?.(); mm.dispose?.(); }); }); },
  };
}

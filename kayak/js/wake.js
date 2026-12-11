// Sillages et vagues : une vraie petite simulation d'eau calculée par la carte graphique.
// Une grille (hauteur, vitesse verticale, écume) suit la caméra. À chaque pas :
//  - l'eau est emportée par le courant de la rivière (les sillages dérivent vers l'aval) ;
//  - les vagues se propagent (équation des ondes), se croisent, s'amortissent et meurent sur les berges ;
//  - chaque coque enfonce l'eau sous elle : en avançant plus vite que les vagues, elle laisse le V du sillage ;
//  - l'écume naît à l'étrave, le long des flancs, dans les remous derrière la poupe et sur les crêtes raides,
//    puis s'étale et se dissout ;
//  - les rochers fendent le courant, les coups de pagaie et les plongeons font des ronds dans l'eau.
// Le shader de l'eau lit cette grille pour courber les reflets et dessiner l'écume.
import * as THREE from "../vendor/three.module.min.js";

const MAXB = 16, MAXD = 16, STEP = 1 / 60;
const QUAD_VS = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }";

// carte du courant : vitesse de l'eau (m/s), masque « eau » (0 sur les berges), zones de rapides
const FLOW_VS = `attribute float cur; attribute float wid; attribute vec2 tng; attribute float foam;
uniform vec3 uO; varying vec2 vF; varying float vU; varying float vWid; varying float vFoam;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vF=tng*cur; vU=uv.x; vWid=wid; vFoam=foam; gl_Position=vec4((w.xz-uO.xy)/uO.z*2.,0.,1.); }`;
const FLOW_FS = `varying vec2 vF; varying float vU; varying float vWid; varying float vFoam;
void main(){ gl_FragColor=vec4(vF,1.-smoothstep(vWid-.5,vWid+1.6,abs(vU)),vFoam); }`;

const SIM_FS = `
#define MAXB ${MAXB}
#define MAXD ${MAXD}
uniform sampler2D uPrev; uniform sampler2D uFlow;
uniform vec2 uShift; uniform float uVisc; uniform float uS; uniform float uTx; uniform float uDt; uniform float uK; uniform float uTime;
uniform vec4 uB[MAXB]; uniform vec4 uBS[MAXB]; uniform int uNB;
uniform vec4 uD[MAXD]; uniform int uND;
varying vec2 vUv;
vec4 st(vec2 p){ return (p.x<0.||p.y<0.||p.x>1.||p.y>1.)?vec4(0.):texture2D(uPrev,p); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
// pression des coques : l'eau est poussée de côté (sans en perdre), elle se creuse sous la coque et monte autour
float hullP(vec2 x, inout float qm){ float P=0.;
  for(int i=0;i<MAXB;i++){ if(i>=uNB) break;
    vec4 B=uB[i], S=uBS[i]; vec2 d=x-B.xy;
    float al=dot(d,B.zw), ac=dot(d,vec2(-B.w,B.z));
    float q=al*al/(S.x*S.x)+ac*ac/(S.y*S.y);
    qm=min(qm,q);
    P+=S.z*(1.-smoothstep(.15,1.,q));
  }
  return P; }
void main(){
  vec4 fl=texture2D(uFlow,vUv);
  float m=fl.z;
  // les vagues sont lues pile sur les mailles (aucun flou) ; l'écume, elle, descend avec le courant
  vec2 p0=vUv+uShift, p=p0-fl.xy*uDt/uS;
  vec4 s=st(p0), n=st(p0+vec2(0.,uTx)), so=st(p0-vec2(0.,uTx)), e=st(p0+vec2(uTx,0.)), w=st(p0-vec2(uTx,0.));
  float h=s.r, v=s.g, f=st(p).b;
  float fa=(st(p+vec2(0.,uTx)).b+st(p-vec2(0.,uTx)).b+st(p+vec2(uTx,0.)).b+st(p-vec2(uTx,0.)).b)*.25;
  vec2 wp=(vUv-.5)*uS; float dx=uTx*uS;
  // propagation des vagues, poussées par la pression des coques
  float qm=1e9, qx=1e9;
  float pc=hullP(wp,qm), lp=0.;
  // les voisins ne comptent que près d'une coque (ailleurs la pression est nulle partout)
  if(qm<6.) lp=hullP(wp+vec2(0.,dx),qx)+hullP(wp-vec2(0.,dx),qx)+hullP(wp+vec2(dx,0.),qx)+hullP(wp-vec2(dx,0.),qx)-4.*pc;
  v+=uK*(n.r+so.r+e.r+w.r-4.*h+lp);
  v*=1.-uDt*(.5+uVisc*4.+(1.-m)*12.);
  h+=v*uDt;
  h*=1.-uDt*(.18+(1.-m)*5.);
  // les bords de la grille absorbent les vagues (pas de rebond artificiel)
  vec2 ed=min(vUv,1.-vUv); float edge=smoothstep(0.,.06,min(ed.x,ed.y));
  h*=mix(.93,1.,edge); v*=mix(.93,1.,edge);
  // rapides : clapot permanent qui se mêle aux sillages
  if(fl.w>.2&&uVisc<.5){ float r=hash(floor(wp*1.3)+floor(uTime*7.)*vec2(.71,.37)); v+=(r-.5)*fl.w*uDt*9.; f+=step(.93,r)*fl.w*uDt*3.; }
  // coques et rochers
  for(int i=0;i<MAXB;i++){ if(i>=uNB) break;
    vec4 B=uB[i], P=uBS[i];
    vec2 d=wp-B.xy;
    float al=dot(d,B.zw), ac=dot(d,vec2(-B.w,B.z));
    float q=al*al/(P.x*P.x)+ac*ac/(P.y*P.y);
    if(q>9.) continue;
    float rim=smoothstep(.6,1.,q)*(1.-smoothstep(1.,1.9,q));
    float bow=smoothstep(.1,.95,al/P.x);
    f+=P.w*uDt*rim*(.2+bow*1.3);
    // remous derrière la poupe : écume et turbulence
    float bk=-al-P.x*.75;
    float wash=step(0.,bk)*exp(-bk*.7)*exp(-ac*ac/(P.y*P.y*1.2));
    f+=P.w*uDt*wash*1.6;
    v+=wash*P.w*uDt*(hash(floor(wp*2.)+uTime)-.5)*1.6;
  }
  // gouttes : coups de pagaie, plongeons, chutes
  for(int i=0;i<MAXD;i++){ if(i>=uND) break;
    vec4 D=uD[i]; vec2 d=wp-D.xy; float g=exp(-dot(d,d)/(D.z*D.z));
    v-=D.w*g; f+=D.w*g*.22;
  }
  // écume sur les crêtes raides, puis elle s'étale et se dissout
  float slope=length(vec2(e.r-w.r,n.r-so.r))/(2.*uTx*uS);
  f+=smoothstep(.16,.4,slope)*uDt*1.1*m;
  f=mix(f,fa,.04);
  f*=1.-uDt*.55;
  gl_FragColor=vec4(clamp(h,-1.,1.),clamp(v,-8.,8.),clamp(f,0.,1.6),1.);
}`;

export class Wake {
  // WebGL2 + rendu en demi-flottants (même exigence que le rendu HDR)
  static ok(r) { return r.capabilities.isWebGL2 && !!(r.extensions.has("EXT_color_buffer_half_float") || r.extensions.has("EXT_color_buffer_float")); }
  // visc : 1 pour la lave (épaisse : vagues lentes et vite amorties, pas de clapot)
  constructor(r, waterGeo, n = 256, S = 96, visc = 0) {
    const c = visc ? 1.3 : 2.1;
    this.r = r; this.n = n; this.S = S; this.dx = S / n;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
    this.rt = [new THREE.WebGLRenderTarget(n, n, o), new THREE.WebGLRenderTarget(n, n, o)];
    const fn = Math.max(64, n >> 1);
    this.flowRT = new THREE.WebGLRenderTarget(fn, fn, o);
    this.cam = new THREE.Camera();
    this.mat = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: SIM_FS, depthTest: false, depthWrite: false,
      uniforms: { uPrev: { value: null }, uFlow: { value: this.flowRT.texture }, uShift: { value: new THREE.Vector2() }, uVisc: { value: visc }, uS: { value: S }, uTx: { value: 1 / n }, uDt: { value: STEP },
        uK: { value: c * c * STEP / (this.dx * this.dx) }, uTime: { value: 0 },
        uB: { value: Array.from({ length: MAXB }, () => new THREE.Vector4()) }, uBS: { value: Array.from({ length: MAXB }, () => new THREE.Vector4(1, 1, 0, 0)) }, uNB: { value: 0 },
        uD: { value: Array.from({ length: MAXD }, () => new THREE.Vector4(0, 0, 1, 0)) }, uND: { value: 0 } } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
    this.simScene = new THREE.Scene(); this.simScene.add(this.quad);
    this.flowMat = new THREE.ShaderMaterial({ vertexShader: FLOW_VS, fragmentShader: FLOW_FS, side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { uO: { value: new THREE.Vector3(0, 0, S) } } });
    const fm = new THREE.Mesh(waterGeo, this.flowMat); fm.frustumCulled = false;
    this.flowScene = new THREE.Scene(); this.flowScene.add(fm);
    this.cx = this.cz = null; this.acc = 0; this.drops = []; this.i = 0; this.t = 0;
    this.clearC = new THREE.Color();
    // uniformes lus par le shader de l'eau
    this.u = new THREE.Vector4(0, 0, S, 0);
  }
  get tex() { return this.rt[this.i].texture; }
  // rond dans l'eau en (x, z) : r rayon (m), s force (m/s)
  drop(x, z, r = .35, s = .6) {
    if (this.cx == null || Math.abs(x - this.cx) > this.S * .5 || Math.abs(z - this.cz) > this.S * .5) return;
    if (this.drops.length < MAXD) this.drops.push([x, z, r, s]);
  }
  // fx, fz : centre visé · bodies : [{ x, z, fx, fz, hl, hw, depth, f }] (coques et rochers)
  step(dt, fx, fz, bodies) {
    const r = this.r, U = this.mat.uniforms;
    this.acc = Math.min(this.acc + dt, STEP * 3);
    if (this.acc < STEP) return;
    const prevRT = r.getRenderTarget(), ca = r.getClearAlpha(); r.getClearColor(this.clearC);
    const auto = r.autoClear; r.autoClear = true;
    // la grille suit la caméra, recalée sur ses mailles pour ne pas brouiller les vagues
    const ncx = Math.round(fx / this.dx) * this.dx, ncz = Math.round(fz / this.dx) * this.dx;
    let sx = 0, sz = 0;
    if (this.cx == null) { this.cx = ncx; this.cz = ncz; sx = sz = 2; }
    else { sx = (ncx - this.cx) / this.S; sz = (ncz - this.cz) / this.S; }
    const moved = sx !== 0 || sz !== 0 || !this.flowDone;
    this.cx = ncx; this.cz = ncz;
    if (moved) {
      this.flowMat.uniforms.uO.value.set(this.cx, this.cz, this.S);
      r.setClearColor(0x000000, 0); r.setRenderTarget(this.flowRT); r.render(this.flowScene, this.cam);
      this.flowDone = true;
    }
    // coques et rochers, en mètres par rapport au centre de la grille
    let nb = 0;
    for (const b of bodies) {
      if (nb >= MAXB) break;
      const x = b.x - this.cx, z = b.z - this.cz, lim = this.S * .5 + 4;
      if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
      U.uB.value[nb].set(x, z, b.fx, b.fz); U.uBS.value[nb].set(Math.max(b.hl, this.dx * 3), Math.max(b.hw * 1.5, this.dx * 1.6), b.depth, b.f); nb++;
    }
    U.uNB.value = nb;
    let first = true;
    while (this.acc >= STEP) {
      this.acc -= STEP; this.t += STEP;
      U.uShift.value.set(first ? sx : 0, first ? sz : 0);
      U.uND.value = 0;
      if (first) { this.drops.forEach(([x, z, rr, s], k) => U.uD.value[k].set(x - this.cx, z - this.cz, rr, s)); U.uND.value = this.drops.length; this.drops.length = 0; }
      U.uTime.value = this.t;
      U.uPrev.value = this.rt[this.i].texture;
      this.i ^= 1;
      r.setRenderTarget(this.rt[this.i]); r.render(this.simScene, this.cam);
      first = false;
    }
    r.setRenderTarget(prevRT); r.setClearColor(this.clearC, ca); r.autoClear = auto;
    this.u.set(this.cx, this.cz, this.S, 1);
  }
  dispose() { this.rt.forEach(t => t.dispose()); this.flowRT.dispose(); this.mat.dispose(); this.flowMat.dispose(); this.quad.geometry.dispose(); }
}

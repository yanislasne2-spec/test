// Rendu « cinéma » : la scène est dessinée en HDR avec anticrénelage (MSAA ×4), puis une dernière passe
// ajoute le halo des lumières vives (soleil sur l'eau, lave), une légère netteté quand la définition
// est réduite, un vignettage doux, et applique les tons ACES. L'image finale est toujours à la taille
// réelle de l'écran : même quand l'appareil peine, rien n'est pixelisé.
import * as THREE from "../vendor/three.module.min.js";

const VS = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }";
const BRIGHT = `uniform sampler2D tSrc; uniform vec2 uTx; uniform float uThr; varying vec2 vUv;
  vec3 tap(vec2 o){ vec3 c=texture2D(tSrc,vUv+o*uTx).rgb; float l=max(c.r,max(c.g,c.b)); return c*clamp((l-uThr)/max(l,1e-4),0.,1.); }
  void main(){ gl_FragColor=vec4(min((tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.25,vec3(40.)),1.); }`;
const BLUR = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
  void main(){ vec3 c=texture2D(tSrc,vUv).rgb*.227;
    c+=(texture2D(tSrc,vUv+uDir*1.385).rgb+texture2D(tSrc,vUv-uDir*1.385).rgb)*.316;
    c+=(texture2D(tSrc,vUv+uDir*3.231).rgb+texture2D(tSrc,vUv-uDir*3.231).rgb)*.07;
    gl_FragColor=vec4(c,1.); }`;
const FINAL = `uniform sampler2D tScene; uniform sampler2D tB1; uniform sampler2D tB2; uniform vec2 uTx; uniform float uBloom; uniform float uSharp; uniform float uVig; varying vec2 vUv;
  void main(){
    vec3 c=texture2D(tScene,vUv).rgb;
    if(uSharp>0.){
      vec3 n=texture2D(tScene,vUv+vec2(0.,uTx.y)).rgb, s=texture2D(tScene,vUv-vec2(0.,uTx.y)).rgb, e=texture2D(tScene,vUv+vec2(uTx.x,0.)).rgb, w=texture2D(tScene,vUv-vec2(uTx.x,0.)).rgb;
      vec3 mn=min(c,min(min(n,s),min(e,w))), mx=max(c,max(max(n,s),max(e,w)));
      c=clamp(c+(c*4.-n-s-e-w)*uSharp,mn,mx); // netteté sans halo
    }
    if(uBloom>0.) c+=(texture2D(tB1,vUv).rgb*.55+texture2D(tB2,vUv).rgb*.45)*uBloom;
    float L=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(L),c,1.06),0.);
    // étalonnage façon film : ombres légèrement froides, hautes lumières chaudes, un peu plus de contraste
    c*=mix(vec3(.94,.98,1.06),vec3(1.04,1.01,.95),smoothstep(.05,.9,L));
    c=c*(1.+.08*smoothstep(.15,.7,L))-.012;
    vec2 d=vUv-.5; c*=1.-uVig*dot(d,d)*1.7;
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Post {
  static ok(r) { return r.capabilities.isWebGL2 && (r.extensions.has("EXT_color_buffer_half_float") || r.extensions.has("EXT_color_buffer_float")); }
  constructor(renderer) {
    this.r = renderer;
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: Math.min(4, renderer.capabilities.maxSamples || 0) });
    this.a = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, hdr)); // halo : 1/4 de la taille
    this.b = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, hdr)); // halo large : 1/8
    const mat = (fs, uniforms, tone = false) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: tone });
    this.mBright = mat(BRIGHT, { tSrc: { value: null }, uTx: { value: new THREE.Vector2() }, uThr: { value: 1.1 } });
    this.mBlur = mat(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mFinal = mat(FINAL, { tScene: { value: this.rt.texture }, tB1: { value: this.a[0].texture }, tB2: { value: this.b[0].texture }, uTx: { value: new THREE.Vector2() }, uBloom: { value: .35 }, uSharp: { value: 0 }, uVig: { value: .22 } }, true);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mFinal); this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.bloom = .35; this.w = this.h = 0; this.sz = new THREE.Vector2();
  }
  // w × h : taille de rendu de la scène (en pixels) ; la sortie est la toile entière
  setSize(w, h) {
    w = Math.max(4, Math.round(w)); h = Math.max(4, Math.round(h));
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.rt.setSize(w, h);
    const w4 = Math.max(2, w >> 2), h4 = Math.max(2, h >> 2), w8 = Math.max(2, w >> 3), h8 = Math.max(2, h >> 3);
    this.a.forEach(t => t.setSize(w4, h4)); this.b.forEach(t => t.setSize(w8, h8));
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  // draw(rt) dessine la scène dans rt ; outW = largeur de la toile en pixels (pour la netteté)
  render(draw, outW) {
    const r = this.r;
    r.setRenderTarget(this.rt); draw(this.rt);
    const U = this.mFinal.uniforms;
    if (this.bloom > 0) {
      const B = this.mBright.uniforms, L = this.mBlur.uniforms;
      B.tSrc.value = this.rt.texture; B.uTx.value.set(1 / this.w, 1 / this.h); this.pass(this.mBright, this.a[0]);
      const blur = (pp, w, h) => {
        L.tSrc.value = pp[0].texture; L.uDir.value.set(1 / w, 0); this.pass(this.mBlur, pp[1]);
        L.tSrc.value = pp[1].texture; L.uDir.value.set(0, 1 / h); this.pass(this.mBlur, pp[0]);
      };
      blur(this.a, this.a[0].width, this.a[0].height);
      L.tSrc.value = this.a[0].texture; L.uDir.value.set(.5 / this.a[0].width, 0); this.pass(this.mBlur, this.b[0]);
      blur(this.b, this.b[0].width, this.b[0].height);
    }
    U.uBloom.value = this.bloom; U.uTx.value.set(1 / this.w, 1 / this.h);
    U.uSharp.value = outW > this.w * 1.05 ? Math.min(.22, (outW / this.w - 1) * .3) : 0;
    r.setRenderTarget(null); r.setScissorTest(false); r.getSize(this.sz); r.setViewport(0, 0, this.sz.x, this.sz.y);
    this.pass(this.mFinal, null);
  }
  dispose() { [this.rt, ...this.a, ...this.b].forEach(t => t.dispose()); [this.mBright, this.mBlur, this.mFinal].forEach(m => m.dispose()); this.quad.geometry.dispose(); }
}

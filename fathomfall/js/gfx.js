// Renderer, camera, water, rock, lighting and the final image.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng, damp, clamp, TAU } from './util.js';

const C = (h) => new THREE.Color(h);
export const LOOK = [
  { top: '#b9f2dc', mid: '#35b3ae', bot: '#0c5f7c', ray: '#fff3c4', ridge: ['#2a9aa0', '#17768a', '#0f5872'], glow: '#0a4a66', rock: '#d98a6c', rock2: '#7d3b52', deco: ['#ff6f86', '#ffc04d', '#f7f0dd', '#ff9466'], kelp: '#1c7f6a',
    peg: '#fff4df', peg2: '#e2a58f', lit: '#ff4f6a', hemiA: '#e9fff4', hemiB: '#2a6f86', key: '#fff0d0', fog: '#1f8f98' },
  { top: '#2c5fc4', mid: '#1b2f86', bot: '#0b1240', ray: '#7fb6ff', ridge: ['#22409c', '#182a72', '#101b50'], glow: '#17398c', rock: '#5a63b8', rock2: '#1f1c55', deco: ['#4ff0d0', '#ff7ad1', '#a7c4ff', '#58b7ff'], kelp: '#1d3f8f',
    peg: '#d8f0ff', peg2: '#6f8be0', lit: '#ff6fcf', hemiA: '#b9d2ff', hemiB: '#20246a', key: '#cfe4ff', fog: '#1b2f86' },
  { top: '#40141f', mid: '#6b1f24', bot: '#c2451f', ray: '#ff9a5a', ridge: ['#591a22', '#3c1119', '#240a12'], glow: '#ff7a2a', rock: '#5b4247', rock2: '#1c0f16', deco: ['#ff7a2a', '#ffd25a', '#e8d9c8', '#d8344a'], kelp: '#3a1219',
    peg: '#fbe9d2', peg2: '#b5705a', lit: '#ffd23f', hemiA: '#ffd9bd', hemiB: '#7a2a1c', key: '#ffe3c4', fog: '#5a1b20' },
];

// One lighting model for every soft thing in the sea, so creatures, pegs and rock agree.
export const shared = { uTime: { value: 0 }, uHemiA: { value: C('#fff') }, uHemiB: { value: C('#246') }, uKey: { value: C('#fff') }, uFog: { value: C('#246') } };
const TOY_V = `
varying vec3 vN,vV,vP; varying vec3 vC; varying vec4 vF; varying float vZ;
uniform float uTime,uWob,uSway,uSeed;
#ifdef INST
attribute vec3 iCol; attribute vec4 iFx;
#endif
void main(){
  vec3 p=position; vP=position; vec3 n=normal;
  p+=normal*sin(dot(position,vec3(3.1,4.3,2.7))*2.2+uTime*3.+uSeed)*uWob;
  float sw=uSway*max(0.,abs(position.y)); p.x+=sin(uTime*1.7+position.y*.9+uSeed)*sw*.35; p.z+=cos(uTime*1.3+position.y*.8+uSeed)*sw*.2;
  vec4 q=vec4(p,1.);
  #ifdef INST
  q=instanceMatrix*q; n=mat3(instanceMatrix)*n; vC=iCol; vF=iFx;
  #else
  vC=vec3(1.); vF=vec4(0.);
  #endif
  vec4 m=modelViewMatrix*q; vN=normalMatrix*n; vV=normalize(-m.xyz); vZ=-(modelMatrix*q).z; gl_Position=projectionMatrix*m;
}`;
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;
const TOY_F = `
varying vec3 vN,vV,vP; varying vec3 vC; varying vec4 vF; varying float vZ;
uniform vec3 uA,uB,uRim,uEm,uHemiA,uHemiB,uKey,uFog; uniform float uH,uFlash,uSpots,uGloss,uAlpha,uEmis,uTime,uRimP,uFogK,uSoft,uSeed;
${NOISE}
void main(){
  vec3 N=normalize(vN+vec3(0.,0.,1e-5)),V=normalize(vV); if(!gl_FrontFacing)N=-N;
  vec3 L=normalize(vec3(-.45,.8,.55));
  float g=smoothstep(-uH,uH,vP.y); vec3 base=mix(uB,uA,g)*vC;
  if(uSpots>0.){float s=smoothstep(.42,.66,fbm(vP.xy*1.7+vP.z*1.1+uSeed));base=mix(base,uB*vC*.85,s*uSpots);}
  float d=dot(N,L); float lit=mix(smoothstep(-.35,.75,d),smoothstep(-1.,1.,d),uSoft);
  vec3 c=base*(mix(uHemiB*.75,uHemiA*.62,N.y*.5+.5)+uKey*lit*.72);
  float f=pow(clamp(1.-dot(N,V),0.,1.),uRimP); c+=uRim*f;
  vec3 R=reflect(-L,N); c+=uKey*pow(max(dot(R,V),0.),uGloss)*(uGloss>1.?.75:0.);
  c+=uEm*uEmis*(.55+.45*f);
  // instance fx: x lit, y flash, z hidden in ink, w hot
  c=mix(c,vC*1.7+f*vC*1.2,vF.x); c+=vF.y*vec3(1.6); c=mix(c,vec3(1.8,.55,.1)*(1.+.35*sin(uTime*9.+vP.x*9.)),vF.w);
  c=mix(c,vec3(.02,.02,.05),vF.z*.86);
  c=mix(c,uFog,clamp(vZ*uFogK,0.,.8)); c+=uFlash*vec3(1.5);
  gl_FragColor=vec4(c,uAlpha<1.?clamp(uAlpha+f*.6+uFlash,0.,1.):1.);
}`;
export function toy(o = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: TOY_V, fragmentShader: TOY_F, defines: o.inst ? { INST: 1 } : {},
    uniforms: { ...shared, uA: { value: C(o.a || '#ffffff') }, uB: { value: C(o.b || o.a || '#888888') }, uRim: { value: C(o.rim || '#ffffff').multiplyScalar(o.rimK ?? 0.35) }, uEm: { value: C(o.em || '#000000') }, uEmis: { value: o.emK ?? 1 },
      uH: { value: o.h ?? 1 }, uFlash: { value: 0 }, uSpots: { value: o.spots || 0 }, uGloss: { value: o.gloss ?? 40 }, uAlpha: { value: o.alpha ?? 1 }, uWob: { value: o.wob || 0 }, uSway: { value: o.sway || 0 }, uSeed: { value: o.seed ?? Math.random() * 9 }, uRimP: { value: o.rimP ?? 2.6 }, uFogK: { value: o.fog || 0 }, uSoft: { value: o.soft || 0 } },
    transparent: (o.alpha ?? 1) < 1, depthWrite: (o.alpha ?? 1) >= 1, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
  });
  return m;
}

const FINAL = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAsp: { value: 1 }, uCA: { value: 0 }, uSlow: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uDim: { value: 0 }, uHeat: { value: 0 }, uFlash: { value: 0 }, uWaves: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uTint: { value: C('#0b3040') } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uTime,uAsp,uCA,uSlow,uHurt,uLow,uDim,uHeat,uFlash;uniform vec4 uWaves[5];uniform vec3 uTint;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
    vec2 u=vUv; vec2 off=vec2(0.);
    off+=vec2(sin(u.y*14.+uTime*.9),cos(u.x*12.+uTime*.8))*.0007;
    for(int i=0;i<5;i++){vec4 w=uWaves[i];if(w.w<=0.)continue;vec2 d=(u-w.xy)*vec2(uAsp,1.);float l=length(d);float b=smoothstep(.055,0.,abs(l-w.z));off-=normalize(d+1e-5)*b*w.w*.03/vec2(uAsp,1.);}
    u+=off; vec2 q=u-.5; float r=dot(q,q); float ca=(uCA+uSlow*.35)*.006+.0006*r*4.;
    vec3 c=vec3(texture2D(tDiffuse,u+q*ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-q*ca).b);
    float lum=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(lum)*vec3(.92,1.02,1.1),uSlow*.35);
    float v=smoothstep(.95,.18,r*1.55); c=mix(uTint*.35,c,mix(1.,v,.62+uSlow*.25));
    c=mix(c,vec3(.75,.05,.06),clamp((uHurt*.55+uLow*(.16+.07*sin(uTime*4.)))*smoothstep(.04,.42,r),0.,.8));
    float beat=.5+.5*sin(uTime*11.), ang=atan(q.y,q.x*uAsp), ray=smoothstep(.55,1.,sin(ang*23.+sin(uTime*2.3)*2.)*.5+sin(ang*41.-uTime*5.)*.5);
    vec3 hc=mix(vec3(1.,.62,.12),vec3(1.,.16,.42),smoothstep(.45,1.,uHeat)); c=mix(c,(c-lum)*1.35+lum,uHeat*.5);
    c+=hc*uHeat*smoothstep(.1,.46,r)*(.3+.16*beat+.45*ray*uHeat); c+=hc*uFlash*.5*(1.-smoothstep(0.,.5,r)*.5);
    c*=1.-uDim*.55; c=c/(1.+max(c-.75,0.)*.55);
    c=mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
    c+=(h(u*vec2(917.,613.)+fract(uTime))-.5)*.018; gl_FragColor=vec4(c,1.);
  }`,
};

export class Gfx {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1, 1, 160);
    this.board = new THREE.Group(); this.scene.add(this.board);
    this.hemi = new THREE.HemisphereLight('#fff', '#246', 1.5); this.key = new THREE.DirectionalLight('#fff', 2.4); this.key.position.set(-7, 13, 10); this.scene.add(this.hemi, this.key);
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt); this.composer.addPass(new RenderPass(this.scene, this.camera));
    // One bad pixel would be smeared across the screen by the blur, so clean the image first.
    this.composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: FINAL.vertexShader, fragmentShader: 'varying vec2 vUv;uniform sampler2D tDiffuse;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;if(isnan(c.r+c.g+c.b)||isinf(c.r+c.g+c.b))c=vec3(.1,.4,.45);gl_FragColor=vec4(clamp(c,0.,12.),1.);}' }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 0.95); this.composer.addPass(this.bloom);
    this.final = new ShaderPass(FINAL); this.composer.addPass(this.final); this.fu = this.final.uniforms;
    this.shake = 0; this.heat = 0; this.heatT = 0; this.kick = { x: 0, y: 0 }; this.focus = { x: 0, y: 0, k: 0 }; this.look = { x: 0, y: 0 }; this.zoomT = 0; this.waveI = 0; this.motion = true; this.scale = 1; this.slowFrames = 0;
    this.v = new THREE.Vector3(); this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.buildWater(); this.setZone(0); this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.w = w; this.h = h;
    const pr = Math.min(devicePixelRatio || 1, 1.75) * this.scale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h; this.fu.uAsp.value = w / h;
    this.portrait = w / h < 0.95;
    // Fit the board; on phones leave room for the readouts above and below.
    const t = Math.tan((this.camera.fov * Math.PI) / 360), needH = this.portrait ? 25.5 : 21.8, needW = this.portrait ? 19.6 : 19.8;
    this.dist = Math.max(needH / 2 / t, needW / 2 / t / this.camera.aspect); this.cy = this.portrait ? -0.35 : -0.25;
    this.camera.updateProjectionMatrix();
  }
  setQuality(q) { this.quality = q; this.scale = q === 'low' ? 0.6 : 1; this.resize(); }
  setZone(z) {
    const k = LOOK[z]; this.zone = z;
    shared.uHemiA.value.set(k.hemiA); shared.uHemiB.value.set(k.hemiB); shared.uKey.value.set(k.key); shared.uFog.value.set(k.fog);
    this.hemi.color.set(k.hemiA); this.hemi.groundColor.set(k.hemiB); this.key.color.set(k.key); this.fu.uTint.value.set(k.bot);
    const u = this.water.material.uniforms; for (const n of ['top', 'mid', 'bot', 'ray', 'glow']) u['u_' + n].value.set(k[n]); k.ridge.forEach((c, i) => u.u_ridge.value[i].set(c)); u.uZone.value = z;
    this.buildEnv(k); this.buildReef(z, k);
  }
  buildWater() {
    const u = { ...shared, uZone: { value: 0 }, u_ridge: { value: [C('#fff'), C('#fff'), C('#fff')] } }; for (const n of ['top', 'mid', 'bot', 'ray', 'glow']) u['u_' + n] = { value: C('#fff') };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(150, 74), new THREE.ShaderMaterial({ depthWrite: false, uniforms: u, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 p;uniform float uTime,uZone;uniform vec3 u_top,u_mid,u_bot,u_ray,u_glow,u_ridge[3];${NOISE}
      void main(){float h=clamp((p.y+23.)/46.,0.,1.);vec3 c=mix(u_bot,u_mid,smoothstep(0.,.55,h));c=mix(c,u_top,smoothstep(.5,1.05,h));
      float a=p.x+(26.-p.y)*.42;float r=vn(vec2(a*.22+uTime*.03,1.))*vn(vec2(a*.6-uTime*.05,4.));r=smoothstep(.22,.7,r)*smoothstep(.12,1.,h);c+=u_ray*r*(uZone<.5?.5:.22);
      float ca=abs(vn(p*.55+uTime*.25)-vn(p*.6-uTime*.21+9.));c+=u_ray*pow(1.-ca,14.)*.16*smoothstep(.45,1.,h)*(uZone<.5?1.:.3);
      for(int i=0;i<3;i++){float k=float(i);float x=p.x*(.05+.022*k)+k*13.7+uZone*5.;float y=-15.5-k*2.6+fbm(vec2(x*2.,k))*(12.-k*1.5)+pow(abs(p.x)/(33.-k*3.),2.4)*9.;float m=smoothstep(0.,.5+k*.1,y-p.y);vec3 q=u_ridge[i]+u_ray*.06*smoothstep(2.2,0.,y-p.y);c=mix(c,q,m*.96);}
      float gl=exp(-max(p.y+22.,0.)*.11);c+=u_glow*gl*(uZone>1.5?1.1+.25*sin(uTime*1.3+p.x*.2):.22);
      gl_FragColor=vec4(c,1.);}` }));
    this.water.position.z = -34; this.water.renderOrder = -10; this.scene.add(this.water);
    // Drifting motes, close and far.
    const n = 340, pos = new Float32Array(n * 3), s = new Float32Array(n), R = makeRng(4);
    for (let i = 0; i < n; i++) { pos[i * 3] = R.range(-34, 34); pos[i * 3 + 1] = R.range(-16, 16); pos[i * 3 + 2] = R.range(-26, 7); s[i] = R(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uPx: { value: 1 }, uUp: { value: 0 } },
      vertexShader: 'attribute float s;uniform float uTime,uPx,uUp;varying float a;void main(){vec3 p=position;float v=(.25+s*.5)*mix(-1.,2.4,uUp);p.y=mod(p.y+uTime*v+16.,32.)-16.;p.x+=sin(uTime*.4+s*40.)*.8;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=(1.5+s*s*7.)*uPx*36./-m.z;a=.1+.32*s*(.6+.4*sin(uTime*1.4+s*60.));}',
      fragmentShader: 'uniform vec3 uKey;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uKey,a*smoothstep(.5,.05,d));}' }));
    this.scene.add(this.motes);
  }
  buildEnv(k) {
    this.pm ||= new THREE.PMREMGenerator(this.renderer);
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(20, 24, 16), c = [], p = g.attributes.position, A = C(k.top).lerp(C('#fff1dc'), 0.6).multiplyScalar(1.5), B = C(k.mid).lerp(C('#e8d8c4'), 0.55), D = C(k.bot).lerp(C('#6a4a3a'), 0.5), t = C();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20; t.copy(y > 0 ? B : D).lerp(y > 0 ? A : B, y > 0 ? y : y + 1); c.push(t.r, t.g, t.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const [x, y, z, w] of [[-8, 12, 8, 5], [9, 7, 9, 2.5]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 1.6), new THREE.MeshBasicMaterial({ color: C(k.key).multiplyScalar(9), side: THREE.DoubleSide })); q.position.set(x, y, z); q.lookAt(0, 0, 0); s.add(q); }
    this.env?.dispose(); this.env = this.pm.fromScene(s, 0.02); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.85; g.dispose();
  }
  // Rock walls with reef growing on them, and kelp behind.
  buildReef(z, k) {
    if (this.reef) { this.board.remove(this.reef); this.reef.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
    const reef = (this.reef = new THREE.Group()), R = makeRng(91 + z * 7); this.board.add(reef); this.sides = [];
    const nz = (x, y, q) => Math.sin(x * 1.7 + q * 2.1) * Math.cos(y * 1.3 + q) + Math.sin(y * 2.9 + x * 2.3) * 0.5 + Math.sin(q * 3.7 + y * 0.9) * 0.5;
    for (const s of [-1, 1]) {
      const side = new THREE.Group(); reef.add(side); this.sides.push(side);
      const g = new THREE.BoxGeometry(18, 58, 5, 44, 140, 8), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), q = p.getZ(i), inner = clamp((9 - x) / 18, 0, 1), n = nz(x * 0.8 + s * 5, y * 0.8, q), crag = 1 - Math.abs(Math.sin(x * 0.9 + s + Math.sin(y * 0.55) * 1.6) * Math.cos(y * 0.62 + Math.sin(x * 0.7) * 1.3)), fine = Math.sin(x * 4.1 + y * 2.3) * Math.sin(y * 5.3 - x * 1.7);
        const front = q > 2 ? 1 : 0; p.setX(i, x + (inner > 0.97 ? Math.max(0, n) * 0.22 + (q > 0 ? (q / 2.5) * 0.5 : 0) : n * 0.4)); p.setZ(i, q + (n * 0.4 + crag * crag * 1.5 + fine * 0.13) * front - (inner > 0.95 ? front * (inner - 0.95) * 34 : 0)); p.setY(i, y + n * 0.2);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, toy({ a: k.rock, b: k.rock2, h: 15, spots: 0.28, rim: k.ray, rimK: 0.2, gloss: 1, seed: s })); m.position.set(9, 0, -0.9);
      const flip = new THREE.Group(); flip.scale.x = s; flip.add(m); side.add(flip); side.position.x = s * 9.05;
      this.grow(flip, R, k, s);
    }
    const geos = []; for (let i = 0; i < 26; i++) { const h = R.range(8, 19), g = new THREE.PlaneGeometry(R.range(0.25, 0.6), h, 1, 40); g.translate(0, h / 2, 0); const p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) * (1 - (p.getY(j) / h) * 0.8) + Math.sin(p.getY(j) * 0.5 + i) * 0.35); const sd = R.chance(0.5) ? -1 : 1; g.translate(sd * R.range(7, 23), 0, R.range(-17, -6)); geos.push(g); }
    const kelp = new THREE.Mesh(mergeGeometries(geos), toy({ a: k.kelp, b: k.ridge[2], h: 12, sway: 0.16, double: true, gloss: 1, rimK: 0, fog: 0.018 })); kelp.position.y = -15; reef.add(kelp); geos.forEach((g) => g.dispose());
    this.motes.material.uniforms.uUp.value = z === 2 ? 1 : 0;
  }
  grow(parent, R, k) {
    const bins = k.deco.map(() => []);
    for (let i = 0; i < 66; i++) {
      const col = R.int(0, 3), y = R.range(-21, 21), x = R.chance(0.6) ? R.range(0.2, 1.6) : R.range(1.6, 6), kind = R.int(0, 2), parts = [], sc = R.range(0.55, 1.15);
      if (kind === 0) { // branching coral
        const branch = (px, py, a, l, w, d) => { const g = new THREE.CylinderGeometry(w * 0.62, w, l, 7, 1); g.translate(0, l / 2, 0); g.rotateZ(a); g.translate(px, py, R.range(-0.1, 0.1)); parts.push(g); const tip = new THREE.SphereGeometry(w * 0.66, 7, 5), ex = px - Math.sin(a) * l, ey = py + Math.cos(a) * l; tip.translate(ex, ey, 0); parts.push(tip); if (d) for (const q of [-1, 1]) branch(ex, ey, a + q * R.range(0.3, 0.7), l * 0.72, w * 0.68, d - 1); };
        branch(0, 0, R.range(-0.3, 0.3), 0.7, 0.17, 2);
      } else if (kind === 1) { // tube sponges
        for (let j = 0; j < 5; j++) { const h = R.range(0.5, 1.5), pts = [[0.08, 0], [0.16, h * 0.5], [0.24, h], [0.19, h * 1.02], [0.12, h * 0.8]].map((q) => new THREE.Vector2(...q)), g = new THREE.LatheGeometry(pts, 10); g.rotateZ(R.range(-0.35, 0.35)); g.translate(R.range(-0.45, 0.45), 0, R.range(-0.3, 0.3)); parts.push(g); }
      } else for (let j = 0; j < 6; j++) { const g = new THREE.SphereGeometry(R.range(0.14, 0.42), 11, 8); g.translate(R.range(-0.5, 0.5), R.range(-0.2, 0.35), R.range(0, 0.3)); parts.push(g); }
      const g = mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q))); parts.forEach((q) => q.dispose()); g.scale(sc, sc, sc); g.rotateZ(R.range(-0.2, 0.9)); g.translate(x, y, 1.9 + R.range(0, 0.5)); bins[col].push(g);
    }
    bins.forEach((b, i) => { if (!b.length) return; const m = new THREE.Mesh(mergeGeometries(b), toy({ a: k.deco[i], b: k.deco[i], h: 1, rim: k.ray, rimK: 0.4, gloss: 24, double: true, em: k.deco[i], emK: this.zone ? 0.35 : 0.06 })); m.material.uniforms.uB.value.multiplyScalar(0.6); parent.add(m); b.forEach((g) => g.dispose()); });
  }
  walls(l, r, open) { this.sides[0].position.x = damp(this.sides[0].position.x, l - 0.05 - (open ? 1.5 : 0), 4, 0.016); this.sides[1].position.x = damp(this.sides[1].position.x, r + 0.05 + (open ? 1.5 : 0), 4, 0.016); }

  bump(n) { if (this.motion) this.shake = Math.min(1.1, this.shake + n); }
  wave(x, y, k = 1) { const p = this.project(x, y), w = this.fu.uWaves.value[this.waveI++ % 5]; w.set(p.x / this.w, 1 - p.y / this.h, 0.01, this.motion ? k : k * 0.3); }
  project(x, y, z = 0) { this.v.set(x, y, z).applyMatrix4(this.board.matrixWorld).project(this.camera); return { x: (this.v.x * 0.5 + 0.5) * this.w, y: (-this.v.y * 0.5 + 0.5) * this.h }; }
  unproject(px, py) { this.ray.setFromCamera({ x: (px / this.w) * 2 - 1, y: -(py / this.h) * 2 + 1 }, this.camera); const o = new THREE.Vector3(); return this.ray.ray.intersectPlane(this.plane, o) ? { x: o.x, y: o.y } : { x: 0, y: 0 }; }
  frame(dt, raw) {
    shared.uTime.value += dt; const t = shared.uTime.value, f = this.focus, c = this.camera;
    this.shake = Math.max(0, this.shake - raw * 2.3); this.heat = damp(this.heat, this.heatT, this.heatT > this.heat ? 6 : 2.2, raw); const s = this.shake * this.shake * 0.55 + (this.motion ? Math.max(0, this.heat - 0.3) * 0.045 : 0);
    const k = (this.zoomT = damp(this.zoomT, f.k, f.k > this.zoomT ? 7 : 3.4, raw));
    const px = this.motion ? this.look.x * 0.7 : 0, py = this.motion ? this.look.y * 0.35 : 0;
    this.fx ??= 0; this.fy ??= 0; this.fx = damp(this.fx, f.x, 6, raw); this.fy = damp(this.fy, f.y, 6, raw);
    const tx = this.fx * k * 0.75, ty = this.cy + (this.fy - this.cy) * k * 0.75;
    c.position.set(tx + px + (Math.random() - 0.5) * s, ty + py + (Math.random() - 0.5) * s, this.dist * (1 - k * 0.42) * (1 - (this.motion ? this.heat * 0.035 : 0))); c.lookAt(tx + (Math.random() - 0.5) * s * 0.4, ty, 0); c.updateMatrixWorld();
    const u = this.fu; u.uTime.value = t; u.uHeat.value = this.heat; u.uFlash.value = damp(u.uFlash.value, 0, 6, raw); u.uCA.value = damp(u.uCA.value, 0, 5, raw); u.uHurt.value = damp(u.uHurt.value, 0, 3, raw); u.uSlow.value = damp(u.uSlow.value, f.k > 0.1 ? 1 : 0, 7, raw);
    for (const w of u.uWaves.value) if (w.w > 0) { w.z += raw * 0.75; w.w -= raw * 1.7; }
    this.motes.material.uniforms.uPx.value = this.renderer.getPixelRatio();
    this.composer.render();
    // Drop resolution if this machine is struggling.
    const nw = performance.now(), real = (nw - (this.lastF || nw)) / 1000; this.lastF = nw; // very long gaps mean a hidden tab, not a slow one
    if (this.quality !== 'high' && this.quality !== 'low' && real < 0.2) { this.slowFrames = real > 0.026 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 0.5); if (this.slowFrames > 70 && this.scale > 0.55) { this.scale = Math.max(0.55, this.scale - 0.15); this.slowFrames = 0; this.resize(); } }
  }
}
export { THREE, mergeGeometries, C, TAU };

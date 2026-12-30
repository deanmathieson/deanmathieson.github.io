// Pegs, pearls, rig fixtures and the bell.
import { THREE, mergeGeometries, toy, LOOK, C, shared } from './gfx.js';
import { CORES, FIXTURES } from './content.js';
import { PEG_R } from './world.js';
import { TAU, damp, clamp, hyp, lerp } from './util.js';

const flat = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (...gs) => { const m = mergeGeometries(gs.map(flat)); return m; };
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
export const metal = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: o.m ?? 0.9, roughness: o.r ?? 0.32, emissive: o.e || '#000', emissiveIntensity: o.k ?? 1, flatShading: !!o.flat, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

// ── pegs ─────────────────────────────────────────────────────
const GEO = {
  shell() { // a limpet, ridged toward the viewer
    const g = new THREE.SphereGeometry(0.37, 27, 12); g.rotateX(Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = hyp(x, y), a = Math.atan2(y, x), k = 1 + Math.cos(a * 9) * 0.075 * clamp(r / 0.3, 0, 1); p.setXY(i, x * k, y * k); p.setZ(i, z * (z > 0 ? 1.05 : 0.5)); }
    g.computeVertexNormals(); return g;
  },
  amber() { const g = new THREE.OctahedronGeometry(0.46, 0); g.scale(0.92, 1.05, 0.8); g.rotateY(0.5); g.computeVertexNormals(); return g; },
  pod() { const g = new THREE.SphereGeometry(0.4, 20, 14), b = [g]; for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU; b.push(at(new THREE.SphereGeometry(0.12, 10, 8), Math.cos(q) * 0.4, Math.sin(q) * 0.4, 0.12, 0, 0, 0)); } b.push(at(new THREE.SphereGeometry(0.2, 14, 10), 0, 0, 0.3, 0, 0, 0)); return merge(...b); },
  bloom() { const p = [new THREE.SphereGeometry(0.19, 14, 10).translate(0, 0, 0.2)]; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, g = new THREE.SphereGeometry(0.19, 12, 8); g.scale(1.15, 0.72, 0.5); p.push(at(g, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.03, 0, 0, a)); } return merge(...p); },
  mine() { const p = [new THREE.SphereGeometry(0.29, 18, 14)]; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; p.push(at(new THREE.ConeGeometry(0.075, 0.2, 7).translate(0, 0.35, 0), 0, 0, 0, 0, 0, a)); } for (const [x, y] of [[0.14, 0.1], [-0.14, 0.12], [0, -0.16]]) p.push(new THREE.SphereGeometry(0.06, 8, 6).translate(x, y, 0.25)); return merge(...p); },
  brass() { return merge(at(new THREE.CylinderGeometry(0.36, 0.36, 0.13, 28), 0, 0, 0, Math.PI / 2), new THREE.TorusGeometry(0.33, 0.055, 8, 28), at(new THREE.BoxGeometry(0.1, 0.32, 0.18), 0, 0, 0.02)); },
};
const TINT = (z) => ({ shell: LOOK[z].peg, amber: '#ffae1a', bloom: z === 1 ? '#8dffb0' : '#ff5fb4', mine: '#4b4763', brass: '#f3cf57', pod: '#7ff0ff' });
const LIT = (z) => ({ shell: LOOK[z].lit, amber: '#ffcf3f', bloom: z === 1 ? '#b6ffcb' : '#ff9ad2', mine: '#ff4a2e', brass: '#fff0a6', pod: '#e8feff' });
const PK = PEG_R / 0.36; // the peg shapes were drawn for this radius
const CAP = 200;

export class Pegs {
  constructor(board) {
    this.g = new THREE.Group(); board.add(this.g); this.sets = {}; this.anim = new Map(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = C('#fff');
    const add = (k, g, mat) => { const m = new THREE.InstancedMesh(g, mat, CAP); m.frustumCulled = false; g.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3)); g.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)); this.g.add(m); this.sets[k] = { m, n: 0 }; };
    for (const k in GEO) add(k, GEO[k](), toy({ inst: true, a: '#ffffff', b: k === 'shell' ? '#d9a896' : '#b9b0a8', h: 0.45, gloss: k === 'amber' ? 60 : 34, rimK: 0.3, rim: '#ffffff' }));
    add('halo', new THREE.TorusGeometry(0.47, 0.035, 6, 30), toy({ inst: true, gloss: 1, rimK: 0 }));
    const b = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.13 + i * 0.024 : 0; b.push(at(new THREE.CylinderGeometry(0.055, 0.14, 0.17, 7), Math.cos(a) * r, Math.sin(a) * r, 0.27 - r * 0.45, Math.PI / 2)); }
    add('crust', merge(...b), toy({ inst: true, a: '#e8dccb', b: '#8a7d78', h: 0.4, gloss: 1, rimK: 0.1 }));
    add('egg', new THREE.SphereGeometry(0.2, 14, 12).scale(1, 1.25, 1), toy({ inst: true, a: '#ffffff', b: '#d9ffb0', h: 0.25, gloss: 60, rimK: 0.6 }));
  }
  setZone(z) { this.tint = TINT(z); this.lit = LIT(z); this.anim.clear(); }
  put(k, x, y, z, s, rz, ry, col, fx) {
    const S = this.sets[k], i = S.n++; if (i >= CAP) return; const g = S.m.geometry;
    this.e.set(0, ry, rz); this.q.setFromEuler(this.e); this.m.compose(this.p.set(x, y, z), this.q, typeof s === 'number' ? this.s.set(s, s, s) : s); S.m.setMatrixAt(i, this.m);
    this.c.set(col); g.attributes.iCol.setXYZ(i, this.c.r, this.c.g, this.c.b); g.attributes.iFx.setXYZW(i, ...fx);
  }
  update(w, dt, t) {
    for (const k in this.sets) this.sets[k].n = 0;
    for (const p of w.pegs) {
      let a = this.anim.get(p.id); if (!a) this.anim.set(p.id, (a = { s: 0, l: 0, f: 0, h: 0, st: p.state, x: p.x, y: p.y, wait: 0.15 + (7 - p.y) * 0.045 + Math.abs(p.x) * 0.02 }));
      if (a.wait > 0) { a.wait -= dt; continue; }
      const on = p.state !== 'gone' && !p.blocked && !(p.backT > w.t), tgt = on ? 1 : 0;
      a.v = (a.v || 0) + ((tgt - a.s) * 240 - (a.v || 0) * 17) * dt; a.s = clamp(a.s + a.v * dt, 0, 1.5); if (!on) a.s = Math.max(0, a.s - dt * 7);
      if (p.state === 'lit' && a.st !== 'lit') { a.f = 1; a.v = 9; } a.st = p.state;
      a.l = damp(a.l, p.state === 'lit' ? 1 : 0, 16, dt); a.f = damp(a.f, 0, 9, dt); a.x = damp(a.x, p.x, p.orbit ? 60 : 12, dt); a.y = damp(a.y, p.y, p.orbit ? 60 : 12, dt);
      const ink = w.inks.some((k) => hyp(k.x - p.x, k.y - p.y) < k.r) ? 1 : 0; a.h = damp(a.h, ink, 5, dt);
      if (a.s < 0.02) continue;
      const ty = p.type, spin = ty === 'amber' ? t * 1.1 + p.id : ty === 'brass' ? Math.sin(t * 1.6 + p.id) * 0.7 : 0, rz = ty === 'bloom' ? t * 0.35 + p.id : ty === 'mine' ? Math.sin(t + p.id) * 0.3 : p.id * 1.7;
      const s = a.s * PK * (ty === 'bloom' ? 1 + Math.sin(t * 3 + p.id) * 0.06 : 1);
      this.put(ty, a.x, a.y, 0, s, rz, spin, a.l > 0.5 ? this.lit[ty] : this.tint[ty], [a.l, a.f * 0.7, a.h, p.hot && p.state === 'lit' ? 1 : 0]);
      if (ty === 'amber' || ty === 'bloom' || ty === 'pod') this.put('halo', a.x, a.y, -0.1, s * (1.05 + Math.sin(t * 2.4 + p.id) * 0.06), 0, 0, this.tint[ty], [0.45, 0, a.h, 0]);
      if (p.crust) this.put('crust', a.x, a.y, 0.06, a.s * PK * 1.25, p.id, 0, '#ffffff', [0, 0, a.h, 0]);
      if (p.sap) this.put('egg', a.x, a.y, 0.32, 0.62 + Math.sin(t * 16 + p.id) * 0.12, 0, 0, Math.sin(t * 16 + p.id) > 0 ? '#ff3a1a' : '#ffc04a', [0.9, 0, a.h, 0]);
      if (p.egg && p.state === 'on') { const u = 1 + Math.sin(t * (9 - p.egg * 2.4)) * 0.09; this.put('egg', a.x + 0.08, a.y + 0.18, 0.3, u * 0.8, -0.3, 0, p.egg === 1 ? '#ff9a7a' : '#eaffc9', [0.25, 0, a.h, 0]); }
    }
    for (const k in this.sets) { const S = this.sets[k], g = S.m.geometry; S.m.count = Math.min(S.n, CAP); S.m.instanceMatrix.needsUpdate = g.attributes.iCol.needsUpdate = g.attributes.iFx.needsUpdate = true; }
  }
}

// ── pearls ───────────────────────────────────────────────────
const nacre = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520], emissive: c, emissiveIntensity: 0.12, ...o });
const PART = {
  plain: (r) => [mesh(new THREE.SphereGeometry(r, 28, 20), nacre('#fff4e6'))],
  geode(r) { const g = new THREE.IcosahedronGeometry(r * 1.06, 0), q = new THREE.OctahedronGeometry(r * 0.5, 0); return [mesh(g, new THREE.MeshPhysicalMaterial({ color: '#a26bff', roughness: 0.08, metalness: 0.2, clearcoat: 1, flatShading: true, emissive: '#5a1fd0', emissiveIntensity: 0.55 })), mesh(q, metal('#ffffff', { e: '#d9b8ff', k: 0.8, flat: true }), r * 0.5, r * 0.45, r * 0.45)]; },
  anchor(r) { const m = metal('#5d6976', { r: 0.38 }), b = metal('#d9a441'); return [mesh(new THREE.SphereGeometry(r, 26, 18), m), mesh(new THREE.TorusGeometry(r * 1.0, r * 0.13, 8, 30), b), mesh(at(new THREE.TorusGeometry(r * 1.0, r * 0.13, 8, 30), 0, 0, 0, 0, Math.PI / 2), b)]; },
  grapnel(r) { const m = metal('#ffc94a', { r: 0.22 }), o = [mesh(new THREE.SphereGeometry(r * 0.78, 22, 16), m)]; for (let i = 0; i < 3; i++) o.push(mesh(at(new THREE.TorusGeometry(r * 0.52, r * 0.12, 7, 14, 2.5), r * 0.55, 0, 0, 0, 0, 0).rotateZ((i / 3) * TAU), metal('#8a4a18', { r: 0.4 }))); return o; },
  ghost: (r) => [mesh(new THREE.SphereGeometry(r, 26, 18), toy({ a: '#e6fff8', b: '#4fd0c0', h: r, alpha: 0.42, rim: '#ffffff', rimK: 0.9, gloss: 50 })), mesh(new THREE.SphereGeometry(r * 0.42, 16, 12), nacre('#bffff0', { emissive: '#5fffe0', emissiveIntensity: 0.8 }))],
  blast(r) { const o = [mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshPhysicalMaterial({ color: '#f0402e', roughness: 0.2, clearcoat: 1, emissive: '#ff2a10', emissiveIntensity: 0.25 }))]; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; o.push(mesh(new THREE.SphereGeometry(r * 0.2, 10, 8), metal('#2a2430', { r: 0.5 }), Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, 0)); } o.push(mesh(new THREE.SphereGeometry(r * 0.24, 10, 8), metal('#fff', { e: '#ffe28a', k: 1.4 }), 0, 0, r * 0.9)); return o; },
  coral(r) { const g = []; for (let i = 0; i < 16; i++) { const y = 1 - (i / 15) * 2, q = Math.sqrt(1 - y * y), a = i * 2.4; g.push(new THREE.SphereGeometry(r * 0.27, 9, 7).translate(Math.cos(a) * q * r * 0.8, y * r * 0.8, Math.sin(a) * q * r * 0.8)); } return [mesh(merge(...g), toy({ a: '#ff9dbb', b: '#cf2f68', h: r, em: '#ff3f7f', emK: 0.22, gloss: 30 }))]; },
  gemini: (r) => [mesh(new THREE.SphereGeometry(r, 26, 18, 0, Math.PI), nacre('#ffd257')), mesh(new THREE.SphereGeometry(r, 26, 18, Math.PI, Math.PI), nacre('#3f9dff')), mesh(at(new THREE.TorusGeometry(r, r * 0.09, 6, 28), 0, 0, 0), metal('#fff'))],
  nautilus(r) { const g = []; for (let i = 0; i < 20; i++) { const a = i * 0.42, q = r * (0.16 + i * 0.033), s = r * (0.1 + i * 0.023); g.push(new THREE.SphereGeometry(s, 10, 8).translate(Math.cos(a) * q, Math.sin(a) * q, 0)); } const c = []; const m = merge(...g), n = m.attributes.position.count; const A = C('#fff1dc'), B = C('#dd6a34'); for (let i = 0; i < n; i++) { const k = Math.floor((i / n) * 20) % 3 ? A : B; c.push(k.r, k.g, k.b); } m.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return [mesh(m, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 1 }))]; },
  float: (r) => [mesh(new THREE.SphereGeometry(r, 26, 18), toy({ a: '#dffaff', b: '#3fa4ea', h: r, alpha: 0.5, rimK: 1, gloss: 70 })), ...[0, 1, 2].map((i) => mesh(new THREE.SphereGeometry(r * (0.34 - i * 0.08), 12, 9), nacre('#ffffff'), Math.cos(i * 2.1) * r * 0.36, Math.sin(i * 2.1) * r * 0.36, r * 0.15))],
  sapper(r) { const o = [mesh(new THREE.SphereGeometry(r, 24, 18), metal('#e8792b', { m: 0.35, r: 0.35, e: '#7a2508', k: 0.35 })), mesh(at(new THREE.TorusGeometry(r * 1.01, r * 0.12, 8, 30), 0, 0, 0, Math.PI / 2), metal('#2c2430', { r: 0.5 }))]; for (const [x, y] of [[0.5, 0.45], [-0.5, 0.45], [0, -0.62]]) o.push(mesh(new THREE.SphereGeometry(r * 0.2, 10, 8), metal('#fff', { e: '#ff3a1a', k: 1.5 }), x * r, y * r, r * 0.72)); return o; },
  flare(r) { const o = [mesh(new THREE.SphereGeometry(r, 24, 18), nacre('#ff4f9e', { emissive: '#ff2a86', emissiveIntensity: 0.4 }))]; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = new THREE.ConeGeometry(r * 0.2, r * 0.62, 6).translate(0, r * 1.05, 0); c.rotateZ(a); o.push(mesh(c, metal('#ffd84a', { m: 0.3, e: '#ff9a1a', k: 0.7 }))); } return o; },
  lode(r) { const h = (s, c) => mesh(new THREE.SphereGeometry(r, 26, 10, 0, TAU, s > 0 ? 0 : Math.PI / 2, Math.PI / 2), metal(c, { m: 0.6, r: 0.3, e: c, k: 0.18 })); const o = [h(1, '#6f86ff'), h(-1, '#f0f4ff'), mesh(at(new THREE.TorusGeometry(r * 1.01, r * 0.1, 8, 30), 0, 0, 0, Math.PI / 2), metal('#1b2350'))]; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; o.push(mesh(new THREE.SphereGeometry(r * 0.17, 9, 7), nacre('#ffd9a0'), Math.cos(a) * r * 1.32, Math.sin(a * 1.0) * r * 0.45, Math.sin(a) * r * 1.2)); } return o; },
  storm(r) { const o = [mesh(new THREE.SphereGeometry(r, 26, 18), toy({ a: '#c9f8ff', b: '#1f6fc0', h: r, alpha: 0.55, rimK: 1, gloss: 70 })), mesh(new THREE.IcosahedronGeometry(r * 0.42, 0), metal('#ffffff', { e: '#a8f4ff', k: 1.6, flat: true }))]; for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(r * 0.8, r * 0.05, 5, 22, 3.6); t.rotateX(i * 1.1 + 0.4); t.rotateY(i * 2); o.push(mesh(t, metal('#fff', { e: '#bff6ff', k: 1.5 }))); } return o; },
  fry(r) { const b = toy({ a: '#e6ff9a', b: '#3fa24c', h: r, em: '#b8ff3a', emK: 0.35, gloss: 40 }), g = new THREE.SphereGeometry(r * 0.92, 22, 16), f = new THREE.ConeGeometry(r * 0.55, r * 0.8, 4); f.scale(1, 1, 0.3); f.rotateZ(-Math.PI / 2); return [mesh(g, b), mesh(f, b, -r * 1.15, 0, 0), mesh(new THREE.SphereGeometry(r * 0.27, 12, 9), new THREE.MeshBasicMaterial({ color: '#fff' }), r * 0.42, r * 0.22, r * 0.68), mesh(new THREE.SphereGeometry(r * 0.15, 10, 8), new THREE.MeshBasicMaterial({ color: '#10202a' }), r * 0.52, r * 0.24, r * 0.85)]; },
};
export function pearlMesh(cores, r = 0.33) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); g.body = body; g.cores = cores;
  if (cores.length === 1) PART[cores[0]](r).forEach((m) => body.add(m));
  else { // fused: the first core inside, the second worn as a broken shell
    PART[cores[0]](r * 0.8).forEach((m) => body.add(m));
    const col = CORES[cores[1]], shell = new THREE.Group();
    for (const s of [0, 1, 2]) { const m = mesh(new THREE.SphereGeometry(r * 1.06, 12, 14, (s / 3) * TAU, 0.95, 0.5, 2.1), metal(col.a, { m: 0.55, r: 0.2, e: col.b, k: 0.35, double: true })); shell.add(m); }
    shell.add(mesh(new THREE.TorusGeometry(r * 1.12, r * 0.07, 7, 30), metal(col.a, { e: col.a, k: 0.35 }))); body.add(shell); g.shell = shell;
  }
  return g;
}
export function disposeTree(o) { o.traverse((m) => { m.geometry?.dispose(); if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((k) => k.dispose()); }); }

// ── rig ──────────────────────────────────────────────────────
const brass = () => metal('#ffb347', { r: 0.3, m: 0.72, e: '#7a3c08', k: 0.28 }), iron = () => metal('#46606e', { r: 0.45 });
const RIG = {
  bumper() { const g = new THREE.Group(), a = toy({ a: '#ff8fa0', b: '#c23a5a', h: 0.8, gloss: 30 }), half = (s) => { const q = new THREE.SphereGeometry(0.85, 30, 12, 0, TAU, 0, 1.35), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.cos(an * 12) * 0.05; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } q.computeVertexNormals(); const h = new THREE.Group(); const m = mesh(q, a); m.scale.y = 0.8; m.rotation.x = s > 0 ? 0 : Math.PI; h.add(m); g.add(h); return h; }; const t = half(1), b = half(-1); g.add(mesh(new THREE.SphereGeometry(0.3, 18, 14), nacre('#fff6e6'), 0, 0, 0.5)); g.tick = (f, w, dt, T) => { const k = clamp(1 - (w.t - f.kick) * 3, 0, 1), o = 0.36 * (1 - k) + Math.sin(T * 2) * 0.03; t.rotation.x = -o; b.rotation.x = o; g.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.28); }; return g; },
  pipe(end) { const g = new THREE.Group(), m = brass(); g.add(mesh(new THREE.TorusGeometry(0.76, 0.17, 12, 34), m)); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), iron(), Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0.17)); } g.add(mesh(at(new THREE.CylinderGeometry(0.76, 0.66, 1.5, 28, 1, true), 0, 0, -0.8, Math.PI / 2), metal('#8f6422', { double: true }))); const s = mesh(new THREE.CircleGeometry(0.7, 32), new THREE.ShaderMaterial({ uniforms: { ...shared, c: { value: C(end ? '#ff9a4a' : '#5af0d8') }, d: { value: end ? -1 : 1 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy/.7;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p;uniform float uTime,d;uniform vec3 c;void main(){float r=length(p),a=atan(p.y,p.x);float s=sin(a*3.+r*9.*d-uTime*5.)*.5+.5;gl_FragColor=vec4(mix(c*.12,c*1.5,s*smoothstep(1.,.25,r)*.8+smoothstep(.35,0.,r)*.6),1.);}' }), 0, 0, -0.05); g.add(s); return g; },
  eddy() { const g = new THREE.Group(), R = FIXTURES.eddy.reach; g.add(mesh(new THREE.PlaneGeometry(R * 2, R * 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared }, vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p;uniform float uTime;uniform vec3 uKey;void main(){float r=length(p),a=atan(p.y,p.x);float s=sin(a*2.+log(r+.03)*7.+uTime*3.4);float l=smoothstep(.55,1.,s)*smoothstep(1.,.35,r);gl_FragColor=vec4(uKey,l*.5+smoothstep(.13,.02,r)*.85);}' }), 0, 0, -0.4)); return g; },
  flapper() { const g = new THREE.Group(), p = new THREE.Group(), m = toy({ a: '#ffd23f', b: '#e0701f', h: 0.4, gloss: 30 }); for (const s of [-1, 1]) { const q = new THREE.CapsuleGeometry(0.16, 1.1, 6, 14); q.rotateZ(Math.PI / 2); const h = new THREE.Group(); h.add(mesh(q, m, s * 0.68, 0, 0)); p.add(h); h.s = s; } g.add(p, mesh(at(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 20), 0, 0, 0, Math.PI / 2), brass())); g.tick = (f, w, dt) => { const k = clamp(1 - (w.t - f.kick) * 4.5, 0, 1); for (const h of p.children) h.rotation.z = h.s * Math.sin(k * Math.PI) * 0.95; }; return g; },
  vent() { const g = new THREE.Group(), q = new THREE.LatheGeometry([[0.95, -0.7], [0.8, -0.3], [0.5, 0.15], [0.42, 0.45], [0.3, 0.42], [0.25, 0]].map((v) => new THREE.Vector2(...v)), 18), p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 9 + p.getZ(i) * 5) * 0.06); q.computeVertexNormals(); g.add(mesh(q, toy({ a: '#b9776a', b: '#4a2a3a', h: 0.7, spots: 0.5, gloss: 1 }))); g.add(mesh(new THREE.PlaneGeometry(1.9, 6.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float uTime;uniform vec3 uKey;void main(){float x=abs(u.x-.5)*2.;float s=sin(u.y*24.-uTime*9.+sin(u.x*9.+uTime)*2.)*.5+.5;gl_FragColor=vec4(uKey,smoothstep(1.,.1,x)*(1.-u.y)*(.1+.24*s*s));}' }), 0, 3.4, -0.3)); return g; },
  net() { const g = new THREE.Group(), W = FIXTURES.net.w, m = metal('#f7efdc', { m: 0, r: 0.8 }), n = new THREE.Group(); const parts = []; for (let i = 0; i <= 8; i++) { const x = -W + (i / 8) * W * 2; parts.push(at(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 5), x, -0.2, 0, 0, 0, i % 2 ? 0.5 : -0.5)); } for (const y of [0.06, -0.2, -0.46]) parts.push(at(new THREE.CylinderGeometry(0.032, 0.032, W * 2, 6), 0, y, 0, 0, 0, Math.PI / 2)); n.add(mesh(merge(...parts), m)); g.add(n); for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.24, 16, 12), toy({ a: '#ff5a3c', b: '#b3261f', h: 0.2 }), s * (W + 0.1), 0.05, 0)); g.tick = (f, w) => { const k = clamp((w.t - f.kick) * 2.4, 0, 1); n.position.y = -Math.sin(k * 9) * (1 - k) * 0.6; n.scale.y = f.used ? 0.35 : 1; }; return g; },
  prism() { const g = new THREE.Group(), q = new THREE.CylinderGeometry(0.88, 0.88, 0.6, 3); q.rotateX(Math.PI / 2); const m = mesh(flat(q), new THREE.MeshPhysicalMaterial({ color: '#e9fbff', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.62, iridescence: 1, iridescenceThicknessRange: [200, 700], clearcoat: 1, flatShading: true, emissive: '#7fd8ff', emissiveIntensity: 0.2 })); g.add(m); g.tick = (f, w, dt, T) => { const k = clamp(1 - (w.t - f.kick) * 2.5, 0, 1); m.rotation.z = Math.sin(T * 0.6) * 0.12 + k * 2; m.material.emissiveIntensity = 0.2 + k * 1.6; }; return g; },
  gong() { const g = new THREE.Group(), d = new THREE.Group(), m = brass(); d.add(mesh(at(new THREE.CylinderGeometry(0.8, 0.74, 0.13, 40), 0, 0, 0, Math.PI / 2), m), mesh(new THREE.TorusGeometry(0.78, 0.075, 8, 40), m), mesh(new THREE.SphereGeometry(0.27, 20, 14).scale(1, 1, 0.55), metal('#ffd778'), 0, 0, 0.06)); g.add(d); g.tick = (f, w) => { const s = w.t - f.kick, k = Math.exp(-Math.max(0, s) * 2.2); d.rotation.y = Math.sin(s * 26) * k * 0.7; m.emissive.set('#ff9a2a'); m.emissiveIntensity = f.used ? 0 : 0.12; }; return g; },
  barrel() { const g = new THREE.Group(), b = new THREE.Group(), pr = [[0, -0.72], [0.52, -0.72], [0.68, -0.3], [0.72, 0], [0.68, 0.3], [0.52, 0.72], [0, 0.72]].map((q) => new THREE.Vector2(...q)), band = metal('#3a3440', { r: 0.45 }), lamp = metal('#fff', { e: '#ff4a1a', k: 1.4 }); b.add(mesh(new THREE.LatheGeometry(pr, 22), toy({ a: '#ff6a3c', b: '#8e2418', h: 0.7, gloss: 20 }))); for (const y of [-0.42, 0.42]) b.add(mesh(at(new THREE.TorusGeometry(0.645, 0.06, 8, 30), 0, y, 0, Math.PI / 2), band)); b.add(mesh(at(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 20), 0, 0, 0.7, Math.PI / 2), metal('#ffe9b0', { m: 0.1 })), mesh(new THREE.OctahedronGeometry(0.17, 0), lamp, 0, 0, 0.8)); g.add(b); g.tick = (f, w, dt, T) => { const k = clamp(1 - (w.t - f.kick) * 2.5, 0, 1); b.rotation.z = Math.sin(T * 1.3) * 0.08 + k * 3; b.scale.setScalar(f.used ? 0.55 + k * 0.4 : 1); lamp.emissiveIntensity = f.used ? 0 : 1 + Math.sin(T * 7) * 0.6; }; return g; },
  cannon() { const g = new THREE.Group(), p = new THREE.Group(), m = metal('#4c5f6e', { r: 0.35 }), b = brass(); p.add(mesh(at(new THREE.CylinderGeometry(0.42, 0.56, 1.35, 26, 1, true), 0, 0.45, 0), metal('#4c5f6e', { r: 0.35, double: true })), mesh(new THREE.SphereGeometry(0.58, 22, 16), m), mesh(at(new THREE.TorusGeometry(0.45, 0.1, 8, 26), 0, 1.1, 0, Math.PI / 2), b), mesh(at(new THREE.TorusGeometry(0.55, 0.07, 8, 26), 0, 0.15, 0, Math.PI / 2), b)); g.add(p, mesh(at(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 20), 0, 0, 0.55, Math.PI / 2), b)); p.a = -Math.PI * 0.8; g.tick = (f, w, dt) => { const l = w.living?.() || [], q = l.length ? l.reduce((a, c) => (hyp(c.x - f.x, c.y - f.y) < hyp(a.x - f.x, a.y - f.y) ? c : a)) : null, want = q ? Math.atan2(q.y - f.y, q.x - f.x) - Math.PI / 2 : -Math.PI * 0.8; let d = want - p.a; d = Math.atan2(Math.sin(d), Math.cos(d)); p.a += d * Math.min(1, dt * 8); p.rotation.z = p.a; const k = clamp(1 - (w.t - f.kick) * 5, 0, 1); p.scale.set(1 + k * 0.3, 1 - k * 0.35, 1 + k * 0.3); }; return g; },
  coil() { const g = new THREE.Group(), c = metal('#e08a3a', { r: 0.25, e: '#6a2c08', k: 0.3 }), ball = metal('#eaffff', { r: 0.15, e: '#8ff4ff', k: 0.7 }); g.add(mesh(at(new THREE.CylinderGeometry(0.42, 0.56, 0.28, 24), 0, -0.55, 0), iron()), mesh(at(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 14), 0, 0, 0), iron())); for (let i = 0; i < 5; i++) g.add(mesh(at(new THREE.TorusGeometry(0.34 - i * 0.03, 0.065, 8, 26), 0, -0.32 + i * 0.17, 0, Math.PI / 2 - 0.25), c)); const h = mesh(new THREE.SphereGeometry(0.32, 20, 14), ball, 0, 0.68, 0); g.add(h); g.tick = (f, w, dt, T) => { const k = clamp(1 - (w.t - f.kick) * 3, 0, 1); ball.emissiveIntensity = 0.5 + k * 2.6 + Math.sin(T * 11) * 0.12; h.scale.setScalar(1 + k * 0.4); }; return g; },
  wheel() { const g = new THREE.Group(), A = FIXTURES.wheel.arm, s = new THREE.Group(), wood = toy({ a: '#e9b57a', b: '#8a4a2a', h: 1.6, gloss: 8 }); for (let k = 0; k < 3; k++) { const h = new THREE.Group(); h.rotation.z = (k * TAU) / 3; const q = new THREE.CapsuleGeometry(0.13, A, 5, 10); q.rotateZ(Math.PI / 2); h.add(mesh(q, wood, A / 2, 0, 0), mesh(new THREE.BoxGeometry(0.3, 0.42, 0.5), iron(), A * 0.94, 0, 0)); s.add(h); } g.add(s, mesh(at(new THREE.CylinderGeometry(0.34, 0.34, 0.6, 22), 0, 0, 0, Math.PI / 2), brass())); g.tick = (f, w) => { s.rotation.z = w.t * 2.1; }; return g; },
};
export function fixtureMesh(type, end) { const g = RIG[type](end); return g; }

// ── the bell and its pilot ───────────────────────────────────
export class Bell {
  constructor(board) {
    const g = (this.g = new THREE.Group()); board.add(g); g.position.set(0, 9.35, 0.6); const m = brass(), dark = metal('#a8572a', { r: 0.42, m: 0.7, e: '#3a1505', k: 0.4 });
    const prof = [[0, 1.62], [0.35, 1.58], [0.8, 1.35], [1.08, 0.9], [1.18, 0.3], [1.22, -0.35], [1.42, -0.62], [1.42, -0.8], [1.1, -0.8]].map((q) => new THREE.Vector2(...q));
    const body = (this.body = new THREE.Group()); g.add(body); body.add(mesh(new THREE.LatheGeometry(prof, 40), m)); body.add(mesh(at(new THREE.TorusGeometry(1.2, 0.09, 8, 40), 0, -0.3, 0, Math.PI / 2), dark), mesh(at(new THREE.TorusGeometry(1.0, 0.07, 8, 40), 0, 1.02, 0, Math.PI / 2), dark));
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; body.add(mesh(new THREE.SphereGeometry(0.06, 7, 5), dark, Math.cos(a) * 1.4, -0.7, Math.sin(a) * 1.4)); }
    body.add(mesh(new THREE.TorusGeometry(0.62, 0.13, 12, 36), dark, 0, 0.32, 1.02), mesh(new THREE.CircleGeometry(0.62, 32), new THREE.MeshBasicMaterial({ color: '#12343f' }), 0, 0.32, 1.0));
    // Dot, who drives.
    const p = (this.pilot = new THREE.Group()); p.position.set(0, 0.25, 1.05); body.add(p); const skin = (this.skin = toy({ a: '#ff9270', b: '#d8486a', h: 0.45, spots: 0.25, wob: 0.01, gloss: 20 })); p.add(mesh(new THREE.SphereGeometry(0.42, 24, 18).scale(1, 1.08, 0.55), skin, 0, 0.02, 0));
    this.eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * 0.17, 0.05, 0.2); const w = mesh(new THREE.SphereGeometry(0.135, 16, 12), new THREE.MeshBasicMaterial({ color: '#fffaf0' })), b = mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ color: '#1a1430' }), 0, 0, 0.09); e.add(w, b); e.b = b; p.add(e); return e; });
    this.mouth = mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 14, Math.PI), new THREE.MeshBasicMaterial({ color: '#5a1430' }), 0, -0.14, 0.25); this.mouth.rotation.z = Math.PI; p.add(this.mouth);
    body.add(mesh(new THREE.CircleGeometry(0.6, 32), new THREE.MeshPhysicalMaterial({ color: '#cffaff', transparent: true, opacity: 0.14, roughness: 0.02, clearcoat: 1 }), 0, 0.32, 1.42));
    // Winch chain.
    const links = []; for (let i = 0; i < 16; i++) links.push(at(new THREE.TorusGeometry(0.17, 0.05, 6, 14).scale(0.75, 1.15, 1), 0, 1.85 + i * 0.3, 0, 0, i % 2 ? Math.PI / 2 : 0)); body.add(mesh(merge(...links), dark));
    // Muzzle.
    const n = (this.nozzle = new THREE.Group()); n.position.set(0, -0.8, 0.1); g.add(n); n.add(mesh(new THREE.SphereGeometry(0.55, 24, 16), dark), mesh(at(new THREE.CylinderGeometry(0.4, 0.52, 0.95, 26, 1, true), 0, -0.62, 0), metal('#ffb347', { double: true, m: 0.72, e: '#7a3c08', k: 0.28 })), mesh(at(new THREE.TorusGeometry(0.43, 0.09, 8, 28), 0, -1.08, 0, Math.PI / 2), m));
    this.sq = 0; this.hit = 0; this.a = 0; this.happy = 0; this.next = null; this.blink = 2;
  }
  load(pearl) { if (this.next) { this.nozzle.remove(this.next); disposeTree(this.next); this.next = null; } if (pearl) { this.next = pearlMesh(pearl.cores, 0.34); this.next.position.y = -0.95; this.next.pop = 0; this.nozzle.add(this.next); } }
  update(dt, t, angle, look) {
    this.a = damp(this.a, angle, 22, dt); this.nozzle.rotation.z = this.a; this.sq = damp(this.sq, 0, 9, dt); this.hit = damp(this.hit, 0, 4, dt); this.happy = damp(this.happy, 0, 1.4, dt);
    this.nozzle.scale.set(1 + this.sq * 0.25, 1 - this.sq * 0.35, 1 + this.sq * 0.25); this.body.rotation.z = Math.sin(t * 0.9) * 0.025 + this.a * 0.06 + Math.sin(t * 34) * this.hit * 0.12; this.g.position.y = 9.35 + Math.sin(t * 1.1) * 0.05 + this.sq * 0.25; this.skin.uniforms.uFlash.value = this.hit * 0.5;
    const dx = clamp((look.x - 0) / 9, -1, 1), dy = clamp((look.y - 9) / 14, -1, 0.6); this.blink -= dt; if (this.blink < 0) this.blink = 1.5 + Math.random() * 3.5; const lid = this.blink < 0.12 || this.hit > 0.35 ? 0.12 : 1;
    for (const e of this.eyes) { e.b.position.x = damp(e.b.position.x, dx * 0.07, 14, dt); e.b.position.y = damp(e.b.position.y, dy * 0.07, 14, dt); e.scale.y = damp(e.scale.y, lid * (1 + this.happy * 0.15), 30, dt); }
    this.pilot.position.x = dx * 0.08; this.pilot.position.y = 0.25 + Math.abs(Math.sin(t * 9)) * this.happy * 0.1; this.mouth.scale.set(1 + this.happy, 1 + this.happy * 1.5 - this.hit * 2, 1);
    if (this.next) { const s = (this.next.pop = damp(this.next.pop, 1, 12, dt)); this.next.scale.setScalar(s); this.next.body.rotation.y += dt; }
  }
}
export { mesh, merge, at, flat, lerp };

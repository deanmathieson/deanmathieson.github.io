// Peg layouts. Each returns {x, y, orbit?} in board units; types are dealt afterwards.
import { TAU, hyp } from './util.js';

const ring = (cx, cy, r, n, spin = 0, off = 0) => Array.from({ length: n }, (_, i) => {
  const a = off + (i / n) * TAU;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, ...(spin ? { orbit: { cx, cy, r, a, spin } } : {}) };
});
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n }, (_, i) => {
  const a = a0 + (a1 - a0) * (n === 1 ? 0.5 : i / (n - 1));
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
});
const line = (x0, y0, x1, y1, n) => Array.from({ length: n }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / (n - 1), y: y0 + ((y1 - y0) * i) / (n - 1) }));

export const LAYOUTS = {
  drift(r) { // staggered rows that sag like netting
    const out = [], s = r.range(0.4, 1.3);
    for (let j = 0; j < 10; j++) for (let i = 0; i < 15; i++) out.push({ x: -8.3 + i * 1.18 + (j % 2) * 0.59, y: 6.5 - j * 1.06 - Math.cos((i / 14 - 0.5) * TAU) * s * 0.4 });
    return out;
  },
  waves(r) {
    const out = [], ph = r.range(0, TAU);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 18; i++) { const x = -8.2 + i * 0.965; out.push({ x, y: 6 - j * 1.3 + Math.sin(x * 0.75 + ph + j * 0.7) * 0.6 }); }
    return out;
  },
  portholes(r) {
    const s = r.chance(0.5) ? 1 : -1, eye = (x, y, k) => [...ring(x, y, 2.95, 20, 0.3 * k), ...ring(x, y, 1.8, 12, -0.4 * k), ...ring(x, y, 0.7, 5, 0.5 * k)];
    return [...eye(-4.9, 3.7, s), ...eye(4.9, 3.7, -s), ...eye(0, -0.9, s), ...arc(0, 9.6, 4.6, -TAU * 0.36, -TAU * 0.14, 8), ...line(-8.2, -0.7, -4.2, -2.6, 6), ...line(8.2, -0.7, 4.2, -2.6, 6), ...line(-8.2, -1.9, -4.8, -3.6, 5), ...line(8.2, -1.9, 4.8, -3.6, 5)];
  },
  spiral(r) {
    const out = [], s = r.chance(0.5) ? 1 : -1;
    for (let i = 1; i < 230; i++) { const a = Math.sqrt((2 * i * 0.98) / 0.2), q = 0.2 * a; out.push({ x: s * Math.cos(a) * q * 1.1, y: 1.5 + Math.sin(a) * q * 0.94 }); }
    return out;
  },
  ribs() { // a whale's rib cage
    const out = [];
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8; out.push({ x: s * (0.95 + t * 7.2), y: 6.9 - k * 1.16 - t * t * 1.7 }); }
    return [...out, ...line(0, 6.9, 0, -3.4, 10)];
  },
  staircase(r) {
    const out = [], s = r.chance(0.5) ? 1 : -1;
    for (let k = 0; k < 5; k++) for (const o of [0, 0.78]) out.push(...line(s * (k % 2 ? 8.2 : -8.2), 6.6 - k * 2.05 - o, s * (k % 2 ? -3.4 : 3.4), 5.7 - k * 2.05 - o, 14));
    return out;
  },
  anemones(r) {
    const out = [];
    for (const [cx, cy] of [[-5.9, 4.7], [0, 5], [5.9, 4.7], [-3, 1.2], [3, 1.2], [-6.5, -1.7], [6.5, -1.7], [0, -2]]) out.push({ x: cx, y: cy }, ...ring(cx, cy, 0.92, 6, 0, r.range(0, 1)), ...ring(cx, cy, 1.85, 12, 0, r.range(0, 1)));
    return out;
  },
  hourglass() {
    const out = [];
    for (let j = 0; j < 12; j++) { const y = 6.7 - j * 0.94, w = 1.6 + Math.abs(j - 5.4) * 1.22, n = Math.max(3, Math.round((w * 2) / 1.08) + 1); out.push(...line(-w, y, w, y, n)); }
    return [...out, ...line(-8.1, 3.4, -8.1, -0.6, 5), ...line(8.1, 3.4, 8.1, -0.6, 5), ...line(-6.8, 2.5, -6.8, 0.3, 3), ...line(6.8, 2.5, 6.8, 0.3, 3)];
  },
  carousel(r) {
    const s = r.chance(0.5) ? 1 : -1, out = [];
    [[1.05, 6], [2.1, 12], [3.15, 18], [4.2, 23], [5.2, 28]].forEach(([q, n], i) => out.push(...ring(0, 1.6, q, n, (i % 2 ? -0.8 : 0.8) * s / (1 + i * 0.8))));
    for (const m of [-1, 1]) for (const [q, n] of [[1.1, 4], [2.1, 6], [3.1, 8]]) out.push(...arc(m * 8.6, 7.1, q, m > 0 ? Math.PI : -1.5, m > 0 ? Math.PI + 1.5 : 0, n), ...arc(m * 8.6, -3.7, q, m > 0 ? Math.PI - 1.5 : 0, m > 0 ? Math.PI : 1.5, n));
    return out;
  },
  chandlery(r) { // hanging chains
    const out = [];
    for (let i = 0; i < 14; i++) { const x = -7.95 + i * 1.22, n = 7 + ((i * 3 + r.int(0, 1)) % 4); out.push(...line(x, 6.8, x + (i % 2 ? 0.35 : -0.35), 6.8 - n * 0.92, n)); }
    return [...out, ...line(-7.4, -3.4, 7.4, -3.4, 13)];
  },
};

const BY_ZONE = [['drift', 'waves', 'anemones', 'staircase', 'hourglass'], ['portholes', 'spiral', 'chandlery', 'waves', 'ribs'], ['carousel', 'ribs', 'portholes', 'hourglass', 'chandlery', 'spiral']];

export function buildPegs(rng, zone, opts = {}) {
  const name = opts.layout || rng.pick(BY_ZONE[zone]);
  let pts = LAYOUTS[name](rng);
  if (rng.chance(0.5)) pts = pts.map((p) => ({ ...p, x: -p.x, ...(p.orbit ? { orbit: { ...p.orbit, cx: -p.orbit.cx, a: Math.PI - p.orbit.a, spin: -p.orbit.spin } } : {}) }));
  const kept = [];
  for (const p of pts) {
    if (Math.abs(p.x) > 8.45 || p.y > 7.1 || p.y < (opts.floor ?? -4)) continue;
    if (kept.every((q) => hyp(q.x - p.x, q.y - p.y) > 0.66)) kept.push(p);
  }
  const order = rng.shuffle(kept);
  const deal = [['pod', 3 + (zone > 1 ? 1 : 0)], ['amber', 7], ['bloom', 2], ['mine', 6 + zone], ['brass', 9]];
  let k = 0;
  for (const [type, n] of deal) for (let i = 0; i < n && k < order.length; i++) order[k++].type = type;
  return { name, pegs: kept.map((p) => ({ type: 'shell', ...p })) };
}

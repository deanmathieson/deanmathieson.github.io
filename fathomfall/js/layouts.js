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
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) {
      const x = -7.4 + i * 1.85 + (j % 2) * 0.92;
      if (Math.abs(x) < 8.3) out.push({ x, y: 6 - j * 1.45 - Math.cos((x / 8) * Math.PI) * s * 0.5 });
    }
    return out;
  },
  waves(r) {
    const out = [], ph = r.range(0, TAU);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 13; i++) {
      const x = -7.8 + i * 1.3;
      out.push({ x, y: 5.4 - j * 2 + Math.sin(x * 0.75 + ph + j * 0.9) * 0.75 });
    }
    return out;
  },
  portholes(r) {
    const s = r.chance(0.5) ? 1 : -1;
    return [...ring(-4.8, 3.6, 2.3, 13, 0.35 * s), ...ring(4.8, 3.6, 2.3, 13, -0.35 * s), ...ring(0, -0.4, 2.4, 14, 0.3 * s), ...ring(0, -0.4, 0.9, 5), ...arc(0, 9.5, 5.4, -TAU * 0.36, -TAU * 0.14, 8), ...line(-8, -1.6, -5, -2.8, 4), ...line(5, -2.8, 8, -1.6, 4)];
  },
  spiral(r) {
    const out = [], s = r.chance(0.5) ? 1 : -1;
    for (let i = 0; i < 56; i++) { const a = 1.2 * Math.sqrt(i * 5.2), q = 0.62 * a; out.push({ x: s * Math.cos(a) * q * 1.05, y: 1.4 + Math.sin(a) * q * 0.72 }); }
    return [...out.filter((p) => Math.abs(p.x) < 8.2 && p.y < 6.8 && p.y > -4), ...line(-8, 5.8, -6.6, -2.4, 6), ...line(8, 5.8, 6.6, -2.4, 6)];
  },
  ribs(r) { // a whale's rib cage
    const out = [];
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const t = i / 5;
      out.push({ x: s * (0.95 + t * 6.7), y: 6 - k * 1.95 - Math.sin(t * 2.4) * 0.1 - t * t * 1.5 + 0.4 });
    }
    return [...out, ...line(0, 6.8, 0, -3, 6)];
  },
  staircase(r) {
    const out = [], s = r.chance(0.5) ? 1 : -1;
    for (let k = 0; k < 5; k++) out.push(...line(s * (k % 2 ? 8 : -8), 6 - k * 2, s * (k % 2 ? -2.6 : 2.6), 4.8 - k * 2, 11));
    return out;
  },
  anemones(r) {
    const out = [];
    for (const [cx, cy] of [[-5.6, 4.4], [0, 5], [5.6, 4.4], [-3, 0.4], [3, 0.4], [-6.6, -1.8], [6.6, -1.8]]) {
      out.push({ x: cx, y: cy }, ...ring(cx, cy, 1.35, 7, 0, r.range(0, 1)));
    }
    return out;
  },
  hourglass() {
    const out = [];
    for (let j = 0; j < 8; j++) { const y = 6.2 - j * 1.32, w = 1.5 + Math.abs(j - 3.6) * 1.75, n = Math.max(3, Math.round(w * 1.05)); out.push(...line(-w, y, w, y, n)); }
    return [...out, ...line(-7.8, 2.4, -7.8, -0.4, 3), ...line(7.8, 2.4, 7.8, -0.4, 3)];
  },
  carousel(r) {
    const s = r.chance(0.5) ? 1 : -1;
    return [...ring(0, 1.5, 1.4, 7, 0.7 * s), ...ring(0, 1.5, 2.9, 14, -0.4 * s), ...ring(0, 1.5, 4.5, 18, 0.24 * s), ...arc(-8.4, 6.6, 2.4, -1.5, 0.1, 5), ...arc(8.4, 6.6, 2.4, Math.PI - 0.1, Math.PI + 1.5, 5), ...arc(-8.4, -3, 2.2, -0.1, 1.5, 4), ...arc(8.4, -3, 2.2, Math.PI - 1.5, Math.PI + 0.1, 4)];
  },
  chandlery(r) { // hanging chains
    const out = [];
    for (let i = 0; i < 8; i++) { const x = -7.35 + i * 2.1, n = 5 + ((i * 3 + r.int(0, 1)) % 4); out.push(...line(x, 6.6, x + (i % 2 ? 0.45 : -0.45), 6.6 - n * 1.18, n)); }
    return [...out, ...line(-6.3, -3.2, 6.3, -3.2, 7)];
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
    if (kept.every((q) => hyp(q.x - p.x, q.y - p.y) > 0.86)) kept.push(p);
  }
  const order = rng.shuffle(kept);
  const deal = [['amber', 4], ['bloom', zone === 0 ? 2 : 1], ['mine', 2 + (zone > 0 ? 1 : 0)], ['brass', 4]];
  let k = 0;
  for (const [type, n] of deal) for (let i = 0; i < n && k < order.length; i++) order[k++].type = type;
  return { name, pegs: kept.map((p) => ({ type: 'shell', ...p })) };
}

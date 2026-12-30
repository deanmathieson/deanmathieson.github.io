// A dive: the map, what you find, and what you keep between dives.
import { makeRng } from './util.js';
import { CORES, INLAYS, FIXTURES, OMENS, BELLS, UNLOCKS, ZONES, PRICES, EVENTS } from './content.js';
import { PACKS, placePack } from './creatures.js';

const KEY = 'fathomfall.meta.v1', RUN = 'fathomfall.run.v1';
const store = {
  get(k) { try { return JSON.parse(globalThis.localStorage?.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { v === null ? globalThis.localStorage?.removeItem(k) : globalThis.localStorage?.setItem(k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } },
};
export const loadMeta = () => ({ salvage: 0, dives: 0, wins: 0, best: 0, seen: [], opts: { music: 0.6, sfx: 0.8, motion: true, quality: 'auto' }, hints: {}, ...(store.get(KEY) || {}) });
export const saveMeta = (m) => store.set(KEY, m);
export const loadRun = () => store.get(RUN);
export const saveRun = (r) => store.set(RUN, r);

export const ROWS = 5;
export function lockedIds(meta) { return new Set(UNLOCKS.filter(([, , n]) => meta.salvage < n).map(([k, id]) => k + ':' + id)); }

export function makeMap(rng) {
  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    const n = r === 0 ? 2 : r === ROWS - 1 ? 2 : rng.int(3, 4);
    rows.push(Array.from({ length: n }, (_, i) => ({ r, i, x: (i + 0.5) / n + rng.range(-0.05, 0.05), type: 'fight', next: [], done: false })));
  }
  rows.push([{ r: ROWS, i: 0, x: 0.5, type: 'boss', next: [], done: false }]);
  const table = [null, [['fight', 5], ['event', 4], ['trader', 1]], [['fight', 4], ['elite', 3], ['event', 3], ['dock', 1]], [['fight', 4], ['elite', 2], ['trader', 3], ['event', 2]], null];
  for (let r = 1; r < ROWS - 1; r++) { const had = new Set(); for (const n of rows[r]) { let t, k = 0; do t = rng.weighted(table[r]); while (t !== 'fight' && had.has(t) && k++ < 8); had.add(t); n.type = t; } if (!rows[r].some((n) => n.type === 'fight')) rows[r][0].type = 'fight'; }
  rows[ROWS - 1][0].type = 'dock'; rows[ROWS - 1][1].type = rng.chance(0.5) ? 'trader' : 'dock';
  for (let r = 0; r < ROWS; r++) {
    const A = rows[r], B = rows[r + 1];
    A.forEach((a, i) => { const t = A.length === 1 ? 0 : (i / (A.length - 1)) * (B.length - 1); const lo = Math.floor(t), hi = Math.ceil(t); a.next = [...new Set(A.length === 1 ? B.map((_, j) => j) : rng.chance(0.55) ? [lo, hi] : [rng.chance(0.5) ? lo : hi])]; });
    B.forEach((b, j) => { if (!A.some((a) => a.next.includes(j))) { let best = 0, bd = 9; A.forEach((a, i) => { const d = Math.abs(a.x - b.x); if (d < bd) { bd = d; best = i; } }); A[best].next.push(j); A[best].next.sort(); } });
  }
  return rows;
}

export function newRun(bellId, seed) {
  const bell = BELLS.find((b) => b.id === bellId), rng = makeRng(seed);
  let n = 1;
  const run = { v: 1, seed, bell: bellId, zone: 0, row: -1, at: null, air: bell.air, maxAir: bell.air, brass: 12, step: 0, fights: 0, salvage: 0,
    satchel: bell.satchel.map((c) => ({ id: n++, cores: c, inlays: [] })), nextId: 0,
    fixtures: bell.fixtures.map((t, i) => freshFixture(t, i)), omens: bell.omens.slice(), map: makeMap(rng), offers: null };
  run.nextId = n;
  return run;
}
export function freshFixture(type, i = 0) {
  const spots = [[-5, -3.4], [5, -3.4], [0, -4.4], [-7, 0.5], [7, 0.5], [-3, 2], [3, 2]][i % 7];
  return { type, x: spots[0], y: spots[1], ...(FIXTURES[type].pair ? { x2: spots[0] > 0 ? -6.8 : 6.8, y2: 5.4 } : {}) };
}
export const stepRng = (run, salt = 0) => makeRng((run.seed ^ Math.imul(run.step + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0);

const HP = [18, 58, 92], DMG = [1.4, 1.7, 1.7], BOSS = [112, 165, 120]; // health and bite by zone: 5% here moves the win rate a lot
export function encounter(run, node) {
  const rng = stepRng(run, 1), p = PACKS[run.zone], t = node.type;
  const kinds = t === 'boss' ? p.boss : t === 'elite' ? rng.pick(p.elite) : rng.pick(node.r <= 1 ? p.easy : p.hard);
  const bossScale = BOSS[run.zone];
  const more = t === 'boss' ? 0 : (run.zone === 0 && node.r === 0 ? 1 : 2) + (t === 'elite' ? 1 : 0), waves = Array.from({ length: more }, (_, i) => placePack(rng, rng.pick(i === more - 1 && node.r > 0 ? p.hard : p.easy)));
  return { creatures: placePack(rng, kinds), waves, hpScale: t === 'boss' ? bossScale : HP[run.zone] * (1 + node.r * 0.09) * (t === 'elite' ? 1.15 : 1), dmgScale: t === 'boss' ? 1 : DMG[run.zone], seed: Math.floor(rng() * 1e9) };
}

function pool(run, meta) {
  const lock = lockedIds(meta), ok = (k) => (id) => !lock.has(k + ':' + id);
  return {
    core: Object.keys(CORES).filter((id) => id !== 'plain').filter(ok('core')),
    inlay: Object.keys(INLAYS).filter(ok('inlay')),
    fixture: Object.keys(FIXTURES).filter(ok('fixture')),
    omen: Object.keys(OMENS).filter(ok('omen')).filter((id) => !run.omens.includes(id)),
  };
}
export function rollCard(run, meta, rng, kind, avoid = new Set()) {
  const ids = pool(run, meta)[kind].filter((id) => !avoid.has(kind + ':' + id));
  if (!ids.length) return null;
  const id = rng.pick(ids); avoid.add(kind + ':' + id);
  const card = { kind, id };
  if (kind === 'core' && rng.chance(0.22 + run.zone * 0.15)) card.inlay = rng.pick(pool(run, meta).inlay);
  return card;
}
export const starters = (run, meta) => { const rng = stepRng(run, 11), avoid = new Set(); return [0, 1, 2].map(() => rollCard(run, meta, rng, 'omen', avoid)).filter(Boolean); };
export function rewards(run, meta, type, salt = 2) {
  const rng = stepRng(run, salt), avoid = new Set(), out = [];
  if (type === 'elite' || type === 'boss') { for (let i = 0; i < 3; i++) { const c = rollCard(run, meta, rng, 'omen', avoid); if (c) out.push(c); } while (out.length < 3) out.push(rollCard(run, meta, rng, 'inlay', avoid)); return out; }
  const kinds = ['core', 'inlay', rng.chance(run.fixtures.length < 5 ? 0.6 : 0.2) ? 'fixture' : rng.pick(['core', 'inlay'])];
  for (const k of kinds) { const c = rollCard(run, meta, rng, k, avoid); if (c) out.push(c); }
  return out;
}
export function shop(run, meta) {
  const rng = stepRng(run, 3), avoid = new Set();
  return ['core', 'core', 'inlay', 'inlay', 'fixture', 'omen'].map((k) => rollCard(run, meta, rng, k, avoid)).filter(Boolean).map((c) => ({ ...c, price: Math.round(PRICES[c.kind] * rng.range(0.85, 1.15)) }));
}
export function event(run) { return stepRng(run, 4).pick(EVENTS); }

export const canInlay = (p) => p.inlays.length < 2;
export function fuse(run, a, b) {
  const cores = [...new Set([...a.cores, ...b.cores])].slice(0, 2);
  const p = { id: run.nextId++, cores, inlays: [...new Set([...a.inlays, ...b.inlays])].slice(0, 2) };
  run.satchel = run.satchel.filter((q) => q !== a && q !== b); run.satchel.push(p);
  return p;
}
export const canFuse = (a, b) => a !== b && a.cores.length === 1 && b.cores.length === 1 && a.cores[0] !== b.cores[0];
export function depthOf(run) { const z = ZONES[run.zone], n = ZONES[run.zone + 1]?.depth ?? 6000; return Math.round(z.depth + ((n - z.depth) * Math.max(0, run.row + 1)) / (ROWS + 1.4)); }
export function reachable(run) { if (run.row < 0) return run.map[0].map((n) => n.i); return run.row >= ROWS ? [] : run.map[run.row][run.at].next; }

// Creature behaviour. Hooks a kind may define:
//   init(w,c,o)  plan(w,c) -> intent  act(w,c,intent) -> seconds
//   step(w,c,dt)  bodies(w,c)  mod(w,c,part,nx,ny,ball) -> damage factor (0 = armour)
//   onHit(w,c,n,info)  onDamage(w,c,n,info) -> n  onDie(w,c)  drag(w,c,ball)
import { clamp, hyp } from './util.js';

const bite = (n, say) => ({ t: 'bite', n, say: say || 'Bites the bell' });
const openPegs = (w, f = () => true) => w.pegs.filter((p) => p.state === 'on' && !p.blocked && f(p));
const idleBob = (c, ax = 0.25, ay = 0.12) => { c.x = c.bx + Math.sin(c.t * 0.7) * ax; c.y = c.by + Math.sin(c.t * 1.3) * ay; };

export const KINDS = {
  puffling: {
    name: 'Puffling', hp: 18, r: 1.08, about: 'Swells for two turns, then bursts. A solid hit lets some air out.',
    init(w, c) { c.puff = w.rng.int(0, 1); c.rT = c.r = 1.08 + c.puff * 0.38; },
    plan: (w, c) => (c.puff >= 2 ? { t: 'big', n: 9, say: 'About to burst' } : { t: 'charge', say: 'Swelling' }),
    act(w, c) { if (c.puff >= 2) { w.bite(c, 9); c.puff = 0; } else c.puff++; c.rT = 1.08 + c.puff * 0.38; return 0.7; },
    onHit(w, c, n) { if (n >= 5 && c.puff > 0 && !c.dead) { c.puff--; c.rT = 1.08 + c.puff * 0.38; c.intent = this.plan(w, c); w.emit('deflate', { x: c.x, y: c.y }); } },
  },
  hermit: {
    name: 'Tin hermit', hp: 20, r: 1.2, about: 'The tin turns pearls away from above. Hit it from the side or below, or go through it.',
    plan: () => bite(5, 'Pinches'),
    act(w, c) { w.bite(c, 5); return 0.7; },
    mod: (w, c, part, nx, ny) => (ny > 0.55 ? 0 : 1),
    step(w, c, dt) { idleBob(c, 1.1, 0.05); },
  },
  drifter: {
    name: 'Drifter', hp: 16, r: 1.1, about: 'Slides about while you shoot. Its tentacles slow whatever falls past.',
    plan: () => bite(4, 'Stings'),
    act(w, c) { w.bite(c, 4); return 0.7; },
    step(w, c, dt) { const a = 3.1; c.x = clamp(c.bx + Math.sin(c.t * 0.85) * a, w.wallL + 1.2, w.wallR - 1.2); c.y = c.by + Math.sin(c.t * 1.7) * 0.3; },
    drag: (w, c, b) => (Math.abs(b.x - c.x) < 0.9 && b.y < c.y && b.y > c.y - 2.8 ? 3.2 : 0),
  },
  scuttler: {
    name: 'Scuttler', hp: 14, r: 0.95, about: 'Climbs the wall every turn. Hits knock it back down. Do not let it reach the bell.',
    init(w, c) { c.side = c.x < 0 ? -1 : 1; c.rung = 0; c.bx = c.side * 7.9; c.ty = c.by; },
    plan: (w, c) => (c.rung >= 3 ? { t: 'big', n: 12, say: 'At the bell' } : { t: 'climb', say: `Climbing, ${3 - c.rung} to go` }),
    act(w, c) { if (c.rung >= 3) { w.bite(c, 12); c.rung = 0; } else c.rung++; c.ty = c.by + c.rung * 4; return 0.75; },
    onHit(w, c) { if (c.rung > 0) { c.rung--; c.ty = c.by + c.rung * 4; c.intent = this.plan(w, c); } },
    step(w, c, dt) { c.y += (c.ty - c.y) * Math.min(1, dt * 4); c.x = c.bx + Math.sin(c.t * 2) * 0.05; },
  },
  cuttle: {
    name: 'Cuttle', hp: 22, r: 1.15, about: 'Inks part of the board. You can still hit what you cannot see.',
    init(w, c) { c.n = w.rng.int(0, 1); },
    plan: (w, c) => (c.n % 2 ? bite(6, 'Snaps') : { t: 'ink', say: 'Inking the water' }),
    act(w, c) { if (c.n++ % 2) w.bite(c, 6); else { const k = { x: w.rng.range(-5, 5), y: w.rng.range(0, 4.5), r: 3.3, turns: 2, t: w.t }; w.inks.push(k); w.emit('ink', { ...k, c }); } return 0.8; },
    step(w, c) { idleBob(c, 1.6, 0.25); },
  },
  urchin: {
    name: 'Urchin', hp: 28, r: 1.05, about: 'Eats pegs, and grows for every one. Bites as hard as it is wide.',
    init(w, c) { c.fed = 0; },
    plan: (w, c) => ({ t: 'eat', n: 3 + c.fed, say: 'Eats three pegs, then bites' }),
    act(w, c) { for (const p of w.near(c.x, c.y, 12, (q) => q.state === 'on').slice(0, 3)) { p.state = 'gone'; w.emit('eaten', { x: p.x, y: p.y, c }); } c.fed = Math.min(6, c.fed + 1); c.rT = 1.05 + c.fed * 0.11; w.bite(c, 2 + c.fed); return 0.85; },
    onHit(w, c, n) { if (n >= 10 && c.fed > 0) { c.fed--; c.rT = 1.05 + c.fed * 0.11; c.intent = this.plan(w, c); } },
  },
  eel: {
    name: 'Ribbon eel', hp: 34, r: 0.55, about: 'Threads through the pegs while you shoot. Any part of it will do.',
    init(w, c) { c.trail = []; c.dir = w.rng.chance(0.5) ? 1 : -1; c.by = -3.2; c.y = c.by; for (let i = 0; i < 8; i++) c.trail.push({ x: c.x - i * 0.6 * c.dir, y: c.y }); },
    plan: (w, c) => (w.turn % 3 === 0 ? { t: 'big', n: 11, say: 'Coiling to strike' } : bite(5, 'Nips')),
    act(w, c, i) { w.bite(c, i?.t === 'big' ? 11 : 5); return 0.7; },
    step(w, c, dt) {
      const v = 2.3; c.x += c.dir * v * dt; if (c.x > w.wallR - 1) c.dir = -1; if (c.x < w.wallL + 1) c.dir = 1;
      c.y = c.by - 1.6 + Math.sin(c.t * 1.15) * 2.1;
      let px = c.x, py = c.y; for (const s of c.trail) { const dx = s.x - px, dy = s.y - py, d = hyp(dx, dy) || 1; if (d > 0.62) { s.x = px + (dx / d) * 0.62; s.y = py + (dy / d) * 0.62; } px = s.x; py = s.y; }
    },
    bodies: (w, c) => [{ x: c.x, y: c.y, r: 0.62, part: 'head' }, ...c.trail.map((s, i) => ({ x: s.x, y: s.y, r: 0.46 - i * 0.03, part: 'tail' }))],
  },
  brood: {
    name: 'Broodmother', hp: 36, r: 1.2, about: 'Lays eggs on pegs. Light the peg before the egg hatches.',
    plan: () => ({ t: 'lay', say: 'Laying two eggs' }),
    act(w, c) {
      for (const p of w.pegs) if (p.egg && p.state === 'on' && --p.egg === 0) { if (w.living().length < 7) { const f = w.addCreature('smallfry', { x: clamp(p.x, -7.5, 7.5), y: w.rng.range(-7.5, -5.2) }); f.x = p.x; f.y = p.y; f.intent = null; w.emit('hatchEgg', { x: p.x, y: p.y, c: f }); } }
      for (const p of w.rng.sample(openPegs(w, (q) => !q.egg && q.type === 'shell' && !q.crust), 2)) { p.egg = 3; w.emit('egg', { x: p.x, y: p.y, c }); }
      if (w.turn % 2 === 0) w.bite(c, 4);
      return 0.85;
    },
  },
  smallfry: {
    name: 'Fry', hp: 6, r: 0.6, about: 'Small, but there is never just one.',
    plan: () => bite(2, 'Nibbles'), act(w, c) { w.bite(c, 2); return 0.35; },
    step(w, c, dt) { const tx = c.bx + Math.sin(c.t * 1.1) * 1.4, ty = c.by + Math.sin(c.t * 2.1) * 0.3; c.x += (tx - c.x) * Math.min(1, dt * 2.4); c.y += (ty - c.y) * Math.min(1, dt * 2.4); },
  },
  isopod: {
    name: 'Isopod', hp: 30, r: 1.15, about: 'Curls up after the first hit and stays curled for the shot. Make the first hit count.',
    plan: () => bite(7, 'Rolls into the bell'),
    act(w, c) { w.bite(c, 7); c.curl = 0; return 0.7; },
    mod: (w, c) => (c.curl ? 0 : 1),
    onHit(w, c, n, i) { if (i.src === 'pearl' && !c.curl) { c.curl = 1; w.emit('curl', { x: c.x, y: c.y }); } },
    step(w, c, dt) { if (c.curl && w.phase === 'aim') c.curl = 0; c.x = clamp(c.bx + Math.sin(c.t * 0.5) * 2.2, w.wallL + 1.2, w.wallR - 1.2); c.y = c.by; },
  },
  snapper: {
    name: 'Snapper', hp: 30, r: 1.1, about: 'Its claw goes off like a gun and shoves the pegs around.',
    plan: () => ({ t: 'shove', n: 5, say: 'Shoves the pegs, then bites' }),
    act(w, c) {
      const cx = w.rng.range(-5, 5), cy = w.rng.range(0, 4); w.emit('shove', { x: cx, y: cy, c });
      for (const p of w.pegs) if (!p.orbit) { const dx = p.x - cx, dy = p.y - cy, d = hyp(dx, dy); if (d < 3.6) { const k = (1 - d / 3.6) * 1.5; p.sx = clamp(p.x + (dx / (d || 1)) * k, -8.4, 8.4); p.sy = clamp(p.y + (dy / (d || 1)) * k, -4.5, 7); p.x = p.sx; p.y = p.sy; } }
      w.blockPegs(); w.bite(c, 5); return 0.9;
    },
    step(w, c) { idleBob(c, 0.9, 0.08); },
  },
  smoker: {
    name: 'Smoker', hp: 32, r: 1.2, about: 'Coats pegs in barnacles. A crusted peg needs a crack before it gives anything.',
    plan: (w, c) => ({ t: 'crust', n: 4, say: 'Crusts fourteen pegs, then bites' }),
    act(w, c) { for (const p of w.rng.sample(openPegs(w, (q) => !q.crust), 14)) { p.crust = 1; w.emit('crust', { x: p.x, y: p.y, c }); } w.bite(c, 4); return 0.85; },
    step(w, c) { c.x = c.bx; c.y = c.by; },
  },

  // ── The Landlord: a hermit crab that lives in a lighthouse ──
  landlord: {
    name: 'The Landlord', hp: 78, r: 1.75, boss: true, about: 'The lighthouse soaks up everything from above until it falls. Then he takes your pegs to build another.',
    init(w, c) { c.shellMax = c.shell = Math.round(42 * (w.o.hpScale || 1)); c.beat = 0; c.bare = 0; for (const s of [-1, 1]) { const k = w.addCreature('claw', { x: s * 4.6, y: -6.6 }); k.side = s; k.owner = c; } },
    plan: (w, c) => (c.shell <= 0 ? (c.bare >= 1 ? { t: 'eat', say: 'Rebuilding with your pegs' } : { t: 'idle', say: 'Homeless and furious' }) : c.beat % 2 ? { t: 'shove', n: 4, say: 'Rent is due' } : { t: 'big', n: 8, say: 'Bringing the house down' }),
    act(w, c, i) {
      if (c.shell <= 0) {
        if (c.bare++ >= 1) { const eat = w.near(c.x, c.y, 30, (p) => p.state === 'on').slice(0, 26); for (const p of eat) { p.state = 'gone'; w.emit('eaten', { x: p.x, y: p.y, c }); } c.shell = Math.round(c.shellMax * 0.6); c.bare = 0; w.emit('rebuild', { x: c.x, y: c.y, c }); }
        else w.bite(c, 4);
      } else if (c.beat++ % 2) { const col = w.rng.range(-6, 6); for (const p of openPegs(w, (q) => Math.abs(q.x - col) < 1.1)) { p.state = 'gone'; w.emit('eaten', { x: p.x, y: p.y, c }); } w.bite(c, 4); } else w.bite(c, 8);
      return 0.95;
    },
    onDamage(w, c, n, i) {
      if (c.shell > 0 && !(i.ny !== undefined && i.ny < -0.15)) {
        const soak = Math.min(c.shell, n); c.shell -= soak; w.emit('shellHit', { x: i.x ?? c.x, y: i.y ?? c.y + 1, n: soak });
        if (c.shell <= 0) { c.bare = 0; w.emit('shellBreak', { x: c.x, y: c.y + 1.4, c }); c.intent = this.plan(w, c); }
        return n - soak;
      }
      return n;
    },
    bodies: (w, c) => (c.shell > 0 ? [{ x: c.x, y: c.y + 1.7, r: 1.45, part: 'shell' }, { x: c.x, y: c.y, r: c.r, part: 'body' }] : [{ x: c.x, y: c.y, r: c.r * 0.86, part: 'body' }]),
    step(w, c) { c.x = c.bx + Math.sin(c.t * 0.45) * 1.3; c.y = c.by + Math.sin(c.t * 0.9) * 0.08; },
    onDie(w, c) { for (const k of w.living()) if (k.kind === 'claw') w.kill(k); },
  },
  claw: {
    name: 'Claw', hp: 20, r: 0.85, about: 'Bats pearls away and pinches the bell.',
    plan: () => bite(2, 'Pinches'), act(w, c) { w.bite(c, 2); return 0.4; },
    step(w, c) { const o = c.owner; c.x = (o ? o.x : 0) + c.side * (4.3 + Math.sin(c.t * 1.1 + c.side) * 1.2); c.y = c.by + Math.sin(c.t * 1.6 + c.side) * 0.6; },
  },

  // ── The Chandelier: her lamps protect her while they are dark ──
  chandelier: {
    name: 'The Chandelier', hp: 290, r: 1.7, boss: true, about: 'While any lamp is dark she shrugs off most damage. Light all five and she takes double.',
    init(w, c) { c.lamps = [0, 1, 2, 3, 4].map((i) => ({ i, lit: 0, x: 0, y: 0 })); c.n = 0; c.by = -5.6; },
    plan: (w, c) => (c.n % 3 === 2 ? { t: 'big', n: 14, say: 'Gathering light' } : c.n % 3 === 1 ? { t: 'ink', say: 'Putting out the lights' } : bite(8, 'Trails a sting')),
    act(w, c) {
      const k = c.n++ % 3;
      if (k === 2) w.bite(c, 14); else if (k === 1) { for (const x of [-4.8, 4.8]) { const q = { x, y: w.rng.range(1, 4), r: 2.8, turns: 2, t: w.t }; w.inks.push(q); w.emit('ink', { ...q, c }); } } else w.bite(c, 8);
      for (const l of c.lamps) if (l.lit > 0) l.lit--;
      return 0.95;
    },
    step(w, c) {
      c.x = c.bx + Math.sin(c.t * 0.4) * 2.4; c.y = c.by + Math.sin(c.t * 0.8) * 0.35;
      for (const l of c.lamps) { const a = Math.PI * (0.02 + (l.i / 4) * 0.96); const R = 4 + Math.sin(c.t * 0.9 + l.i) * 0.5; l.x = clamp(c.x + Math.cos(a) * R * 1.15, w.wallL + 0.7, w.wallR - 0.7); l.y = c.y + 0.4 + Math.sin(a) * R * 0.75 + Math.sin(c.t * 1.4 + l.i * 1.7) * 0.2; }
    },
    bodies: (w, c) => [{ x: c.x, y: c.y, r: c.r, part: 'body' }, ...c.lamps.map((l) => ({ x: l.x, y: l.y, r: 0.45, part: 'lamp', lamp: l }))],
    mod(w, c, o) {
      if (o.part === 'lamp') { if (!o.lamp.lit) { o.lamp.lit = 3; w.emit('lamp', { x: o.x, y: o.y, all: c.lamps.every((l) => l.lit) }); } return 0; }
      return c.lamps.every((l) => l.lit) ? 2 : 0.4;
    },
    onDamage: (w, c, n, i) => (i.src === 'pearl' || i.src === 'chip' ? n : Math.ceil(n * (c.lamps.every((l) => l.lit) ? 2 : 0.4))),
  },

  // ── The Long Quiet: fills the trench, and squeezes it ──
  quiet: {
    name: 'The Long Quiet', hp: 520, r: 1.25, boss: true, about: 'Break its plates to shorten it. The head takes full damage. It is slowly closing the walls.',
    init(w, c) { c.segs = Array.from({ length: 9 }, (_, i) => ({ x: -12 - i, y: -6, hp: Math.round(16 * (w.o.hpScale || 1)), i })); c.n = 0; c.x = -8; c.y = -6; c.ph = 0; },
    plan: (w, c) => (c.n % 4 === 1 ? { t: 'squeeze', say: 'Closing the walls' } : c.n % 4 === 3 ? { t: 'big', n: 18, say: 'Opening its mouth' } : { t: 'crust', n: 7, say: 'Breathing ash' }),
    act(w, c) {
      const k = c.n++ % 4;
      if (k === 1) { if (w.wallR > 6.4) { w.wallL += 0.8; w.wallR -= 0.8; for (const p of w.pegs) if (!p.orbit) p.x *= (w.wallR - 0.4) / (w.wallR + 0.4); for (const f of w.fixtures) { f.x = clamp(f.x, w.wallL + 1, w.wallR - 1); if (f.x2 !== undefined) f.x2 = clamp(f.x2, w.wallL + 1, w.wallR - 1); } w.blockPegs(); w.emit('squeeze', { c }); } w.bite(c, 5); }
      else if (k === 3) w.bite(c, 18);
      else { for (const p of w.rng.sample(openPegs(w, (q) => !q.crust), 16)) { p.crust = 1; w.emit('crust', { x: p.x, y: p.y, c }); } w.bite(c, 7); }
      return 1;
    },
    step(w, c, dt) {
      c.ph += dt * 0.42; const W = w.wallR - 1.6;
      const tx = Math.sin(c.ph) * W, ty = -5.6 + Math.sin(c.ph * 2.3) * 2.2;
      c.x += (tx - c.x) * Math.min(1, dt * 2.5); c.y += (ty - c.y) * Math.min(1, dt * 2.5);
      let px = c.x, py = c.y; for (const s of c.segs) { const dx = s.x - px, dy = s.y - py, d = hyp(dx, dy) || 1, L = s.i === 0 ? 1.5 : 1.25; if (d > L) { s.x = px + (dx / d) * L; s.y = py + (dy / d) * L; } px = s.x; py = s.y; }
    },
    bodies: (w, c) => [{ x: c.x, y: c.y, r: c.r, part: 'head' }, ...c.segs.map((s, i) => ({ x: s.x, y: s.y, r: 0.86 - i * 0.035, part: 'seg', seg: s }))],
    mod(w, c, o, nx, ny, b) {
      if (o.part === 'head') return 1;
      const n = Math.max(1, Math.round(b.charge * w.shot.mult)); o.seg.hp -= n;
      if (o.seg.hp <= 0) { c.segs = c.segs.filter((s) => s !== o.seg); c.segs.forEach((s, i) => (s.i = i)); w.emit('plate', { x: o.x, y: o.y, c }); return 1.5; }
      w.emit('shellHit', { x: b.x, y: b.y, n }); return 0.5;
    },
  },
};

// Who shows up where. `tier` rises through a zone. Positions are spread automatically.
export const PACKS = [
  { easy: [['puffling', 'drifter'], ['hermit', 'puffling'], ['scuttler', 'drifter'], ['puffling', 'puffling']], hard: [['cuttle', 'hermit'], ['scuttler', 'puffling', 'scuttler'], ['hermit', 'drifter', 'hermit'], ['cuttle', 'puffling', 'drifter']], elite: [['cuttle', 'scuttler', 'cuttle'], ['hermit', 'hermit', 'hermit'], ['puffling', 'puffling', 'puffling', 'drifter']], boss: ['landlord'] },
  { easy: [['urchin', 'drifter'], ['eel'], ['brood'], ['cuttle', 'urchin']], hard: [['brood', 'urchin'], ['eel', 'cuttle'], ['urchin', 'scuttler', 'urchin'], ['brood', 'drifter', 'drifter']], elite: [['eel', 'eel'], ['brood', 'brood'], ['urchin', 'urchin', 'cuttle']], boss: ['chandelier'] },
  { easy: [['isopod', 'smoker'], ['snapper', 'smoker'], ['isopod', 'isopod']], hard: [['snapper', 'isopod', 'smoker'], ['eel', 'smoker'], ['brood', 'snapper'], ['isopod', 'urchin', 'isopod']], elite: [['smoker', 'isopod', 'isopod', 'smoker'], ['snapper', 'eel', 'snapper'], ['urchin', 'brood', 'urchin']], boss: ['quiet'] },
];

export function placePack(rng, kinds) {
  if (KINDS[kinds[0]].boss) return [{ kind: kinds[0], x: 0, y: kinds[0] === 'landlord' ? -8 : -6 }];
  const n = kinds.length, order = rng.shuffle(kinds), span = n > 3 ? 12.4 : n === 3 ? 10.8 : n === 2 ? 7.2 : 0;
  return order.map((kind, i) => ({ kind, x: n === 1 ? 0 : -span / 2 + (span * i) / (n - 1) + rng.range(-0.4, 0.4), y: kind === 'scuttler' ? -7.6 : ['hermit', 'smoker', 'isopod', 'snapper', 'urchin'].includes(kind) ? rng.range(-8.4, -7.4) : rng.range(-7.6, -6) }));
}

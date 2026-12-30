// The fight: physics, pegs, pearls, creatures and turns. No rendering here.
// The view reads this state every frame and drains `events` for effects and sound.
import { makeRng, clamp, lerp, hyp, segDist, segCross, inPoly, polyArea, TAU } from './util.js';
import { CORES, FIXTURES } from './content.js';
import { KINDS } from './creatures.js';
import { buildPegs } from './layouts.js';

export const HALF = 9, TOP = 9.6, BOT = -10.6, MUZZLE = { x: 0, y: 8.5 };
export const PEG_R = 0.25, BALL_R = 0.28, G = 18, LAUNCH = 20, STEP = 1 / 240;
const MAXV = 32;
// Pressure: lighting this much in one shot sets off the next break. What each break does is in breakPressure().
export const LEVELS = [18, 55, 115, 190, 280], BREAKS = ['surge', 'split', 'blowout', 'split', 'blowout'], LAP = 90;
export const nextBreak = (l) => (l < LEVELS.length ? LEVELS[l] : LEVELS[LEVELS.length - 1] + LAP * (l - LEVELS.length + 1)); // after the fifth they keep coming, each one a restock
const kindOf = (l) => BREAKS[l] || 'blowout', LAST = 30, LOW = 0.12, FREE = 2; // a shot's longest life in seconds, how bare the board gets before it restocks, and how many restocks come free before they start spending pearls
const MAXB = 34;
// Roe: beads that spill from popped pegs. Whatever falls out is winched up to the trough, and a full trough tips in with the next drop.
export const TROUGH = 70, ROE_R = 0.13; const MAXROE = 380, SPILL = { shell: 1, amber: 3, bloom: 5, mine: 2, brass: 3, pod: 3 };

let uid = 1;

export class World {
  constructor(o) {
    this.o = o;
    this.rng = makeRng(o.seed);
    this.zone = o.zone; this.tier = o.tier || 0;
    this.air = o.air; this.maxAir = o.maxAir;
    this.omens = new Set(o.omens || []);
    this.wallL = -HALF; this.wallR = HALF;
    this.t = 0; this.turn = 0; this.launches = 0; this.brass = 0;
    this.events = []; this.timers = [];
    this.balls = []; this.roe = []; this.trough = 0; this.ghosts = []; this.ledges = []; this.wires = []; this.inks = [];
    this.cursor = { x: 0, y: 0 }; this.auto = o.auto ?? true; this.saps = []; this.turnHurt = 0;
    this.fresh = []; this.bucketN = -1; this.bucketT = 0; this.autoT = 0; this.peltT = 0; this.odd = false; this.over = false; this.overT = 0; this.carry = 0; this.waited = 0; this.byItself = false; this.cellH = new Int16Array(256); this.cellN = new Int16Array(512); this.gridH = new Int16Array(400); this.gridN = new Int16Array(512); this.amberN = 0; this.orbiting = [];
    this.shot = null; this.lastPearl = null; this.stats = { dealt: 0, best: 0, pegs: 0 };
    const built = buildPegs(this.rng, o.zone, o.board || {});
    this.layout = built.name;
    this.pegs = built.pegs.map((p, i) => ({ id: i, type: 'shell', x: 0.1, y: 0.1, sx: undefined, sy: undefined, sap: 0, fired: undefined, r: PEG_R, state: 'on', crust: 0, egg: 0, hot: false, blocked: false, touch: -9, litT: -9, backT: -9, orbit: null, ...p }));
    this.orbiting = this.pegs.filter((p) => p.orbit);
    this.amberN = this.pegs.filter((p) => p.type === 'amber').length;
    this.fixtures = (o.fixtures || []).map((f) => ({ ...f, spin: 0, cool: -9, used: false, kick: -9 }));
    this.creatures = [];
    this.waves = (o.waves || []).slice(); this.waveN = 1; this.waveMax = 1 + this.waves.length;
    for (const c of o.creatures) this.addCreature(c.kind, c);
    this.bag = this.rng.shuffle(o.satchel.map((p) => p));
    this.queue = [];
    this.fillQueue();
    this.blockPegs();
    this.phase = 'aim';
    this.beginTurn(true);
  }

  has(id) { return this.omens.has(id); }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  after(s, fn) { this.timers.push({ at: this.t + s, fn }); }
  living() { return this.creatures.filter((c) => !c.dead); }

  // ── satchel ────────────────────────────────────────────────
  fillQueue() {
    while (this.queue.length < 3) {
      if (!this.bag.length) this.bag = this.rng.shuffle(this.o.satchel.slice());
      this.queue.push(this.bag.pop());
    }
  }
  get current() { return this.queue[0]; }
  swap() {
    if (this.phase === 'aim') { [this.queue[0], this.queue[1]] = [this.queue[1], this.queue[0]]; this.emit('swap'); return true; }
    if (this.phase === 'flight' && this.has('sleight') && !this.shot.slept && this.balls.length) {
      this.shot.slept = true;
      const next = this.queue.shift(); this.fillQueue();
      const v = this.volley(next);
      for (const b of this.balls) { b.volley = v; this.dress(b, next); this.emit('sleight', { x: b.x, y: b.y }); }
      return true;
    }
    return false;
  }

  // ── creatures ──────────────────────────────────────────────
  addCreature(kind, o = {}) {
    const k = KINDS[kind];
    const hp = Math.round((o.hp || k.hp) * (o.fixedHp ? 1 : this.o.hpScale || 1));
    const c = { id: uid++, kind, k, x: o.x ?? 0, y: o.y ?? -7, bx: o.x ?? 0, by: o.y ?? -7, r: k.r, rT: k.r, hp, max: hp, t: this.rng() * 9, hitT: -9, touch: new Map(), dead: false, boss: !!k.boss, curl: 0, barb: false, intent: null };
    if (k.init) k.init(this, c, o);
    this.creatures.push(c);
    return c;
  }
  bodies(c) { // cached for the current instant
    if (c.bT === this.t && c.bs) return c.bs;
    c.bT = this.t;
    if (c.k.bodies) c.bs = c.k.bodies(this, c);
    else { const o = (c.one ||= [{ part: 'body' }]); o[0].x = c.x; o[0].y = c.y; o[0].r = c.r; c.bs = o; }
    return c.bs;
  }
  dmgScale(n) { return Math.round(n * (this.o.dmgScale || 1)); }

  damage(c, amt, info = {}) {
    if (c.dead || amt <= 0) return 0;
    amt = Math.round(amt);
    if (c.k.onDamage) amt = c.k.onDamage(this, c, amt, info);
    const taken = Math.min(c.hp, amt);
    c.hp -= amt; c.hitT = this.t; c.lost = (c.lost || 0) + taken;
    this.stats.dealt += taken; if (this.shot) this.shot.dealt += taken;
    this.stats.best = Math.max(this.stats.best, amt);
    this.emit('damage', { c, n: amt, x: info.x ?? c.x, y: info.y ?? c.y, big: amt >= 20, src: info.src });
    if (c.k.onHit) c.k.onHit(this, c, amt, info);
    if (!info.echo) for (const d of this.living()) if (d !== c && d.barb && amt > 1) this.damage(d, Math.floor(amt / 2), { echo: true, src: 'barb' });
    if (c.hp <= 0) { this.kill(c, info); this.leap(c, amt - taken); }
    else if (c.lost >= c.max * (c.boss ? 0.34 : 0.5)) this.daze(c);
    return taken;
  }
  daze(c) { if (c.dead || c.dazed) return; c.dazed = true; this.emit('daze', { c, x: c.x, y: c.y + c.r }); } // skips its next turn; a boss bites half as hard
  leap(c, n) { // damage a dead creature had no use for goes to the next one
    if (n < 2) return;
    this.after(0.13, () => {
      const l = this.living().sort((a, b) => hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y));
      for (const q of this.has('shockwave') ? l : l.slice(0, 1)) { this.emit('leap', { a: { x: c.x, y: c.y }, b: { x: q.x, y: q.y }, n }); this.damage(q, n, { src: 'leap' }); }
    });
  }
  breathe(n, x, y) { const k = Math.min(n, this.maxAir - this.air); if (k > 0 && this.air > 0) { this.air += k; this.emit('breath', { n: k, x, y }); } }
  kill(c, info = {}) {
    if (c.dead) return;
    c.dead = true; c.hp = 0; c.diedT = this.t;
    if (c.k.onDie) c.k.onDie(this, c);
    this.emit('die', { c, x: c.x, y: c.y });
    this.breathe(1 + (info.b?.inlays.has('gills') ? 4 : 0), c.x, c.y);
    if (this.has('nerves')) { const q = this.living().sort((a, b) => hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y))[0]; if (q) this.daze(q); }
    if (this.shot && this.phase === 'flight') { this.build(4); const big = c.r > 0.9; this.after(0.07, () => this.explode(c.x, c.y, big ? 3.1 : 2, null, (big ? 6 : 2) * (1 + this.zone))); }
    if (!this.living().length && !this.over && this.waves.length) { // no breather: the next lot are already on their way
      const next = this.waves.shift(); this.waveN++; this.emit('wave', { n: this.waveN, of: this.waveMax });
      for (const o of next) { const k = this.addCreature(o.kind, o); k.fresh = true; k.intent = { t: 'idle', say: 'Just arrived. It will not act this turn' }; }
      return;
    }
    if (!this.living().length && !this.over) { this.over = true; this.overT = this.t; this.emit('lastKill', { x: c.x, y: c.y }); }
  }
  hurt(n, c) {
    if (this.over) return;
    const cap = Math.ceil(this.maxAir / 3), k = Math.min(n, cap - this.turnHurt); // the bell seals before one bad turn can finish it
    if (k < n) this.emit('sealed', {}); if (k <= 0) return; n = k; this.turnHurt += n;
    this.air = Math.max(0, this.air - n);
    this.emit('hurt', { n, c });
    if (this.air <= 0) { this.over = true; this.phase = 'lost'; this.emit('lost', { c }); }
  }
  bite(c, n) { n = this.dmgScale(n); if (c.dazed) n = Math.ceil(n / 2); this.emit('bite', { c, n }); this.after(0.42, () => this.hurt(n, c)); }

  // ── turns ──────────────────────────────────────────────────
  beginTurn(first) {
    this.turn++;
    this.shot = null; this.wires.length = 0;
    this.inks = this.inks.filter((k) => --k.turns > 0); this.turnHurt = 0; this.saps = []; for (const p of this.pegs) p.sap = 0;
    for (const c of this.creatures) { c.lost = 0; c.dazed = false; c.fresh = false; }
    const open = this.pegs.filter((p) => !p.blocked);
    if (!first && open.filter((p) => p.state === 'on').length < open.length * 0.5) this.refresh('tide');
    if (!first) this.shuffleAmber();
    for (const f of this.fixtures) f.used = false;
    if (this.has('minefield')) { const n = 22 - this.pegs.filter((p) => p.type === 'mine').length; for (const p of this.rng.sample(this.pegs.filter((q) => q.state === 'on' && q.type === 'shell' && !q.blocked && !q.egg), Math.min(6, Math.max(0, n)))) { p.type = 'mine'; p.backT = this.t; } }
    for (const c of this.living()) c.intent = c.k.plan(this, c);
    this.phase = 'aim';
    this.emit('turn', { first });
  }
  refresh(cause, x = 0, y = 0) {
    let n = 0;
    for (const p of this.pegs) if (p.state === 'gone' || ((cause === 'bloom' || cause === 'blowout') && p.state === 'lit')) {
      if (p.type === 'amber') p.type = 'shell'; // amber only counts once a shot, or the multiplier never stops
      p.state = 'on'; p.hot = false; p.touch = this.t; p.backT = this.t + hyp(p.x - x, p.y - y) * 0.035; n++;
    }
    this.emit('refresh', { cause, x, y, n });
  }
  shuffleAmber() {
    const on = this.pegs.filter((p) => p.state === 'on' && !p.blocked);
    const amb = on.filter((p) => p.type === 'amber');
    const lost = this.pegs.filter((p) => p.state === 'gone' && p.type === 'amber');
    for (const p of [...amb, ...lost]) p.type = 'shell';
    const pool = this.rng.shuffle(on.filter((p) => p.type === 'shell'));
    for (let i = 0; i < Math.min(pool.length, this.amberN); i++) { pool[i].type = 'amber'; pool[i].backT = this.t; }
  }
  blockPegs() {
    for (const p of this.pegs) {
      p.blocked = false;
      for (const f of this.fixtures) {
        const F = FIXTURES[f.type], pad = p.r + 0.42;
        const near = (x, y) => (F.w ? Math.abs(p.x - x) < F.w + pad && Math.abs(p.y - y) < F.r + pad : hyp(p.x - x, p.y - y) < (F.arm || F.r) + pad);
        if (near(f.x, f.y) || (F.pair && near(f.x2, f.y2))) p.blocked = true;
      }
    }
  }
  canRig() { return this.launches === 0 && this.phase === 'aim'; }
  moveFixture(i, x, y, end) {
    const f = this.fixtures[i];
    x = clamp(x, -7.9, 7.9); y = clamp(y, -5, 6.6);
    if (end) { f.x2 = x; f.y2 = y; } else { f.x = x; f.y = y; }
    this.blockPegs();
  }

  // ── launching ──────────────────────────────────────────────
  aimTo(x, y) { return clamp(Math.atan2(x - MUZZLE.x, -(y - MUZZLE.y)), -1.52, 1.52); } // angle from straight down
  volley(pearl) {
    const list = [];
    const uses = pearl.cores.map((c) => CORES[c].uses);
    for (let i = 0; i < Math.max(...uses); i++) pearl.cores.forEach((c, k) => { if (i < uses[k]) list.push(c); });
    const v = { pearl, abilities: list, i: 0, hold: null, pegs: 0 };
    if (this.shot) this.shot.volleys.push(v);
    return v;
  }
  dress(b, pearl) {
    b.pearl = pearl;
    b.cores = new Set(pearl.cores); b.inlays = new Set(pearl.inlays);
    b.r = b.cores.has('anchor') ? BALL_R * 1.18 : BALL_R;
    b.under = b.cores.has('ghost'); b.gs = 1; b.slam = false; b.dart = 0; b.tether = null;
    return b;
  }
  makeBall(pearl, volley, o) { // every field is here from the start: objects that keep one shape run several times quicker
    return this.dress({ id: uid++, x: 0.1, y: 0.1, vx: 0.1, vy: 0.1, r: BALL_R, gs: 1, charge: 0, volley, pearl: null, cores: null, inlays: null, path: [], pathT: 0, stuck: 0, hits: 0, touch: new Map(), cool: new Map(), born: this.t, till: this.t + 24, diveT: 0, wall: false, dry: false, gone: false, split: false, small: false, shard: false, bang: false, slam: false, under: false, returned: false, hatched: false, surfed: false, comet: 0, gsT: 0, dart: 0, dartT: 0, skipT: undefined, ledgeT: undefined, struck: 0, seed: undefined, legs: undefined, link: undefined, mark: undefined, tether: undefined, fired: undefined, prismed: undefined, piped: undefined, warped: undefined, barbed: undefined, ...o }, pearl);
  }
  launch(angle) {
    if (this.phase !== 'aim') return false;
    this.phase = 'flight'; this.launches++;
    this.shot = { mult: 1, pegs: 0, loose: 0, spill: 0, pour: 0, dealt: 0, volleys: [], t: 0, amber: null, record: [], mirror: false, stocks: 0, drops: 0, filling: false, slept: false, blooms: 0, heat: this.carry || 0, level: 0 }; this.carry = 0;
    const pearl = this.queue.shift(); this.fillQueue();
    this.send(pearl, angle);
    if (this.has('encore') && this.launches % 3 === 0 && this.lastPearl) { this.send(this.lastPearl, clamp(angle + (angle > 0 ? -0.16 : 0.16), -1.5, 1.5)); this.emit('encore'); }
    this.lastPearl = pearl;
    if (this.trough >= TROUGH) this.tip();
    return true;
  }
  send(pearl, angle) {
    const v = this.volley(pearl), s = Math.sin(angle), c = Math.cos(angle);
    const mk = (off) => this.makeBall(pearl, v, { x: MUZZLE.x + s * 0.9 + c * off, y: MUZZLE.y - c * 0.9 + s * off, vx: s * LAUNCH, vy: -c * LAUNCH });
    if (pearl.cores.includes('gemini')) { const a = mk(-0.6), b = mk(0.6); a.link = b; b.link = a; this.balls.push(a, b); }
    else this.balls.push(mk(0));
    if (pearl.inlays.includes('mirror')) this.shot.mirror = true;
    this.emit('launch', { pearl, angle });
  }
  reckless(angle) {
    if (this.phase !== 'flight' || !this.has('reckless') || this.over || this.air <= 3 || this.balls.length > 24 || !this.balls.length) return false;
    this.air -= 3; this.emit('paid', { n: 3 });
    const pearl = this.queue.shift(); this.fillQueue(); this.lastPearl = pearl;
    this.send(pearl, angle);
    return true;
  }

  // ── the ability button ─────────────────────────────────────
  press() {
    if (this.phase !== 'flight') return;
    for (const f of this.fixtures) if (f.type === 'flapper') { f.kick = this.t; this.emit('flap', { x: f.x, y: f.y }); }
    for (const v of this.shot.volleys) {
      const balls = this.balls.filter((b) => b.volley === v);
      if (!balls.length || v.i >= v.abilities.length) continue;
      const id = v.abilities[v.i++]; v.nextT = this.t + 0.7;
      if (id === 'grapnel' || id === 'coral') v.hold = id;
      this.emit('ability', { id, x: balls[0].x, y: balls[0].y });
      for (const b of balls) ABILITY[id](this, b);
    }
  }
  // Left alone, pearls use their moves when it pays: a rolling volley rather than everything at once.
  autoMoves() {
    for (const v of this.shot.volleys) {
      if (v.i >= v.abilities.length || v.hold) continue;
      if (v.nextT === undefined) v.nextT = this.t + 0.4; if (this.t < v.nextT) continue;
      const balls = this.balls.filter((b) => b.volley === v && !b.gone); if (!balls.length) continue;
      const id = v.abilities[v.i], late = this.t - v.nextT > 1.7; if (!late && !balls.slice(0, 6).some((b) => WANT[id](this, b))) continue;
      v.i++; v.nextT = this.t + 0.55; this.emit('ability', { id, x: balls[0].x, y: balls[0].y, auto: true });
      if (id === 'coral') { v.hold = id; v.nextT += 0.7; this.after(0.7, () => { if (v.hold === 'coral') v.hold = null; }); }
      if (id === 'grapnel') { v.nextT += 0.9; this.after(0.95, () => this.fling(v)); }
      balls.forEach((b, i) => this.after(Math.min(i, 10) * 0.045, () => { if (b.gone || !this.balls.includes(b) || this.phase !== 'flight') return; this.byItself = true; ABILITY[id](this, b); this.byItself = false; }));
    }
  }
  release() {
    if (!this.shot) return;
    for (const v of this.shot.volleys) {
      if (v.hold === 'grapnel') this.fling(v);
      v.hold = null;
    }
  }
  fling(v) { for (const b of this.balls) if (b.volley === v && b.tether) { b.tether = null; const sp = hyp(b.vx, b.vy) || 1, k = clamp(sp * 1.5, 15, 27) / sp; b.vx *= k; b.vy *= k; b.comet = this.t + 0.22; this.emit('fling', { x: b.x, y: b.y }); } }
  nextAbility() {
    if (!this.shot) return null;
    for (const v of this.shot.volleys) if (v.i < v.abilities.length && this.balls.some((b) => b.volley === v)) return v.abilities[v.i];
    return null;
  }

  // ── pegs ───────────────────────────────────────────────────
  light(p, b, cause) {
    if (p.state !== 'on' || p.blocked) return false;
    const s = this.shot; if (!s) return false;
    if (p.crust > 0) {
      p.crust = 0; this.emit('crack', { x: p.x, y: p.y });
      if (!this.has('farmer')) return false;
      this.give(b, 4);
    }
    p.state = 'lit'; p.litT = this.t; s.pegs++; this.stats.pegs++; this.build(1);
    if (s.level > 0 && b && !cause && s.pegs % 4 === 0) this.after(0.02, () => this.spark(p, b));
    if (b && b.inlays?.has('hot')) p.hot = true;
    this.give(b, 1);
    if (p.egg) { p.egg = 0; this.give(b, 2); this.emit('eggPop', { x: p.x, y: p.y }); }
    this.emit('peg', { p, x: p.x, y: p.y, n: s.pegs, kind: p.type, cause });
    if (this.phase === 'resolve') this.after(0.15, () => { if (p.state === 'lit') { p.state = 'gone'; this.spill(p, true); this.emit('fade', { x: p.x, y: p.y, i: 0, kind: p.type }); } });
    if (b && b.inlays?.has('spread') && p.type !== 'shell' && this.pegs.filter((q) => q.type === p.type).length < { amber: 14, bloom: 4, mine: 14, brass: 18, pod: 6 }[p.type]) {
      const near = this.near(p.x, p.y, 4, (q) => q.state === 'on' && q.type === 'shell' && q !== p)[0];
      if (near) { near.type = p.type; near.backT = this.t; this.emit('arc', { a: { x: p.x, y: p.y }, b: { x: near.x, y: near.y }, tint: 'spread' }); }
    }
    if (p.type === 'amber') {
      s.mult++; this.emit('mult', { x: p.x, y: p.y, n: s.mult });
      if (this.has('live') && s.amber && s.amber !== p) this.wire(s.amber, p, b);
      s.amber = p;
    } else if (p.type === 'bloom') { p.type = 'shell'; if (s.blooms++ < 4) this.after(0.05, () => { this.refresh('bloom', p.x, p.y); this.moveBloom(p); }); }
    else if (p.type === 'mine') { if (p.fired !== this.launches) { p.fired = this.launches; this.after(0.03, () => this.explode(p.x, p.y, 2.5, b, 6)); } }
    else if (p.type === 'pod') { if (this.balls.length < MAXB && this.phase === 'flight') { const base = { cores: ['plain'], inlays: [] }, n = this.makeBall(base, { pearl: base, abilities: [], i: 0, pegs: 0 }, { x: p.x, y: p.y + 0.3, vx: this.rng.range(-7, 7), vy: 11, small: true }); n.r = 0.23; (this.fresh ||= []).push(n); this.emit('pod', { x: p.x, y: p.y }); } }
    else if (p.type === 'brass') { this.brass += 2; this.emit('coin', { x: p.x, y: p.y, n: 2 }); }
    if (b && b.volley && !cause) {
      const n = ++b.volley.pegs;
      if (b.inlays.has('powder') && n % 8 === 0) this.after(0.02, () => this.explode(p.x, p.y, 2, b, 4));
      if (b.inlays.has('longfuse')) (b.volley.fuse ||= []).push(p);
      if (b.cores.has('sapper') && n % 3 === 0 && !p.sap) { p.sap = 1; this.saps.push(p); this.emit('sap', { x: p.x, y: p.y }); }
      if (b.cores.has('storm') && n % 5 === 0) this.after(0.02, () => this.spark(p, b));
      if (b.inlays.has('skip') && b.volley.pegs % 7 === 0) { b.vy = Math.max(b.vy, 0) + 14; b.skipT = this.t; this.emit('skip', { x: b.x, y: b.y }); }
      if (b.inlays.has('static') && b.wall) {
        b.wall = false;
        for (const q of this.near(p.x, p.y, 5, (q) => q.state === 'on' && q !== p).slice(0, 4)) { this.emit('arc', { a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y } }); this.light(q, b, 'arc'); }
      }
    }
    return true;
  }
  // ── pressure ───────────────────────────────────────────────
  build(n) { const s = this.shot; if (!s) return; s.heat += n; while (s.heat >= nextBreak(s.level) && kindOf(s.level) !== 'blowout') { const l = s.level++; this.after(0.03 + (l % 2) * 0.02, () => this.breakPressure(l)); } }
  spark(p, b) { // once the pressure has broken, every fourth peg jumps to a neighbour
    const q = this.near(p.x, p.y, 3.4, (g) => g.state === 'on')[0]; if (!q || !this.shot) return;
    this.emit('spark', { a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y } }); this.light(q, b.gone ? null : b, 'spark');
  }
  breakPressure(l) {
    this.crack(BREAKS[l]);
  }
  sweep() { // a bare board always comes back. A restock the gauge has earned waits until half the board is gone, so none is wasted
    const s = this.shot; if (!s || s.filling || this.over || s.t > LAST || (!this.balls.length && s.drops > 2)) return false;
    let on = 0, all = 0; for (const p of this.pegs) if (!p.blocked) { all++; if (p.state === 'on') on++; }
    const due = s.heat >= nextBreak(s.level) && kindOf(s.level) === 'blowout'; if (on > all * (due ? 0.5 : LOW)) return false;
    if (due) s.level++; this.crack('blowout'); return true;
  }
  crack(kind) {
    const s = this.shot; if (!s || this.over || this.phase !== 'flight' || s.t > LAST) return;
    if (!this.balls.length) { // too late to matter? Not any more: one drops in to use it
      if (s.drops++ > 2) return;
      const v = s.volleys[s.volleys.length - 1]; this.balls.push(this.makeBall(v.pearl, v, { x: clamp(this.cursor.x, -6, 6), y: TOP - 0.7, vy: -6, returned: true }));
    }
    if (s.stocks <= FREE) for (const v of s.volleys) if (v.abilities.length) { v.i = 0; v.hold = null; v.nextT = this.t + 0.35; }
    for (const f of this.fixtures) if (f.type === 'barrel') f.used = false;
    const at = this.balls[0]; this.emit('pressure', { kind, n: s.stocks + 1, x: at.x, y: at.y });
    if (kind === 'surge') for (const b of this.balls) { b.vy = Math.max(b.vy, 0) + 7; for (const p of this.near(b.x, b.y, 2.1, (q) => q.state === 'on')) this.light(p, b, 'surge'); }
    if (kind === 'split') this.split();
    if (kind === 'blowout') this.blowout(at);
  }
  split() {
    for (const b of this.balls.slice()) {
      if (b.gone || this.balls.length >= MAXB) continue;
      b.charge = Math.ceil(b.charge * 0.7);
      const sp = Math.max(14, hyp(b.vx, b.vy)), a = Math.atan2(Math.abs(b.vy) + 2, b.vx), n = this.makeBall(b.pearl, b.volley, { x: b.x, y: b.y, vx: Math.cos(a + 0.45) * sp, vy: Math.sin(a + 0.45) * sp, charge: b.charge, prismed: b.prismed && new Set(b.prismed), shard: b.shard, small: b.small, returned: b.returned, hatched: b.hatched, wall: b.wall });
      n.r = b.r; n.under = b.under; n.till = b.till; b.vx = Math.cos(a - 0.45) * sp; b.vy = Math.sin(a - 0.45) * sp; b.slam = false; b.tether = null; this.balls.push(n); this.emit('twin', { x: b.x, y: b.y });
    }
  }
  blowout(at) { // every lit peg goes off, then the board comes back for whatever is still in the water
    const s = this.shot; s.filling = true; s.stocks++; this.stats.stocks = Math.max(this.stats.stocks || 0, s.stocks);
    const lit = this.pegs.filter((p) => p.state === 'lit').sort((a, b) => hyp(a.x - at.x, a.y - at.y) - hyp(b.x - at.x, b.y - at.y)), gap = Math.min(0.02, 0.6 / (lit.length || 1));
    lit.forEach((p, i) => this.after(i * gap, () => { if (p.state === 'lit') { p.state = 'gone'; p.hot = false; this.spill(p); this.emit('pop', { x: p.x, y: p.y, i }); } }));
    this.volleyAt(lit, lit.length, gap, 'blowout');
    for (const b of this.balls) { b.vy = Math.max(b.vy, 0) + 9; b.slam = false; }
    const wait = lit.length * gap + 0.12, x = at.x, y = at.y;
    this.after(wait, () => { s.filling = false; if (this.shot !== s) return; s.booms = s.chain = 0; if (s.stocks <= FREE) for (const b of this.balls) b.till = Math.max(b.till, this.t + 10);
      else this.balls.filter((b) => !b.diveT && !b.bang).sort((a, b) => b.charge - a.charge).filter((_, i, l) => i < l.length >> 1).forEach((b, i) => { b.till = this.t + 0.1 + i * 0.05; }); // after that, half the pearls go in with it
      this.refresh('blowout', x, y); });
    return wait;
  }
  // Pegs fire themselves at whoever is still standing. Damage lands in up to five hits so it can be spread around.
  volleyAt(pegs, total, gap, src) {
    if (!pegs.length || total < 1) return 0;
    const hits = Math.min(5, total, pegs.length), tgt = Array.from({ length: hits }, () => null), pick = (h) => { let c = tgt[h]; if (!c || c.dead) c = tgt[h] = this.rng.pick(this.living()) || null; return c; };
    pegs.forEach((p, i) => { const h = Math.min(hits - 1, Math.floor((i / pegs.length) * hits)); this.after(i * gap, () => { const c = pick(h); if (c) this.emit('mote', { x: p.x, y: p.y, c, i }); }); });
    for (let h = 0; h < hits; h++) { const n = Math.floor(((h + 1) * total) / hits) - Math.floor((h * total) / hits); this.after(((h + 1) / hits) * pegs.length * gap + 0.26, () => { const c = pick(h); if (c && n > 0) this.damage(c, n, { src }); }); }
    return pegs.length * gap + 0.3;
  }
  // ── roe ────────────────────────────────────────────────────
  spill(p, wild) { for (let i = 0; i < SPILL[p.type] && this.roe.length < MAXROE; i++) this.roe.push({ x: p.x + this.rng.range(-0.15, 0.15), y: p.y, vx: this.rng.range(-4, 4), vy: this.rng.range(1, 7), k: p.type === 'shell' ? 0 : p.type === 'brass' ? 2 : 1, wild: !!wild, hits: 0, dead: false }); }
  tip() { // the trough empties: every bead lights the pegs it lands on
    const n = this.trough; this.trough = 0; this.emit('tip', { n });
    for (let i = 0; i < n; i++) this.after(0.15 + i * 0.013, () => { if (this.roe.length < MAXROE) { const s = i % 2 ? 1 : -1; this.roe.push({ x: s * this.rng.range(1.6, 8.6), y: TOP - 0.5, vx: this.rng.range(-3, 3), vy: -4, k: i % 5 === 0 ? 2 : i % 3 ? 0 : 1, wild: true, hits: 0, dead: false }); } });
  }
  stepRoe(dt) {
    const R = this.roe, H = (this.gridH ||= new Int16Array(400)), N = (this.gridN ||= new Int16Array(400)), P = this.pegs; H.fill(-1);
    for (let i = 0; i < P.length; i++) { const p = P[i]; if (p.blocked || p.state === 'gone') continue; const c = clamp(Math.floor(p.x + 10), 0, 19) + clamp(Math.floor(p.y + 11), 0, 19) * 20; N[i] = H[c]; H[c] = i; }
    const alive = this.living(), min = PEG_R + ROE_R, lode = this.balls.filter((b) => b.cores.has('lode')); let pelt = null, spillNow = false;
    for (const d of R) {
      let gx = 0; if (d.y < -4.4 && alive.length) { let q = null, bd = 5; for (const c of alive) { const e = Math.abs(c.x - d.x); if (e < bd) { bd = e; q = c; } } if (q) gx = clamp(q.x - d.x, -1, 1) * 16; } // it leans toward trouble
      for (const b of lode) { const dx = b.x - d.x, dy = b.y - d.y, q = dx * dx + dy * dy; if (q < 16 && q > 0.2) { const l = Math.sqrt(q), k = 60 * (1 - l / 4); d.vx += ((dx / l) * k - (dy / l) * k * 0.5) * dt; d.vy += ((dy / l) * k + (dx / l) * k * 0.5 + 12) * dt; } }
      d.vx += gx * dt; d.vy = Math.max(-19, d.vy - G * dt); d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.x < this.wallL + ROE_R) { d.x = this.wallL + ROE_R; d.vx = Math.abs(d.vx) * 0.6; } else if (d.x > this.wallR - ROE_R) { d.x = this.wallR - ROE_R; d.vx = -Math.abs(d.vx) * 0.6; }
      if (d.y > -5) { const cx = Math.floor(d.x + 10), cy = Math.floor(d.y + 11); for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) { if (a < 0 || b < 0 || a > 19 || b > 19) continue; for (let i = H[a + b * 20]; i >= 0; i = N[i]) { const p = P[i], dx = d.x - p.x, dy = d.y - p.y, q = dx * dx + dy * dy; if (q >= min * min || p.state === 'gone') continue; const l = Math.sqrt(q) || 1; if (d.wild && p.state === 'on') { this.light(p, null, 'roe'); } this.bounce(d, dx / l, dy / l, min - l, 0.5); } } }
      if (d.y < -2) for (const c of alive) { if (c.dead) continue; for (const o of this.bodies(c)) { const dx = d.x - o.x, dy = d.y - o.y, m = o.r + ROE_R, q = dx * dx + dy * dy; if (q >= m * m) continue; const l = Math.sqrt(q) || 1; this.bounce(d, dx / l, dy / l, m - l, 0.6); d.vy = Math.abs(d.vy) * 0.5 + 5; d.vx += this.rng.range(-3, 3); if (++d.hits > 2) d.dead = true; c.pelt = (c.pelt || 0) + 1; pelt = c; break; } if (d.dead) break; }
      if (d.y < BOT) { d.dead = true; if (this.trough < TROUGH && ++this.trough === TROUGH) { if (this.has('hatch') && this.phase === 'flight' && !this.over && (this.shot.tips = (this.shot.tips || 0) + 1) <= 3) spillNow = true; else this.emit('full'); } }
    }
    if (spillNow) this.tip();
    if (pelt) this.emit('pelt', { x: pelt.x, y: pelt.y + pelt.r });
    if (R.some((d) => d.dead)) this.roe = R.filter((d) => !d.dead);
    if ((this.peltT = (this.peltT || 0) - dt) <= 0) { this.peltT = 0.28; const m = this.shot ? 1 + Math.floor(this.shot.mult / 3) : 1; for (const c of alive) if (c.pelt && !c.dead) { const n = c.pelt * m; c.pelt = 0; this.damage(c, n, { src: 'roe' }); } }
  }
  pulse(b, r) { this.emit('pulse', { x: b.x, y: b.y, r }); for (const p of this.near(b.x, b.y, r, (q) => q.state === 'on')) this.light(p, b, 'pulse'); }

  moveBloom(old) { const q = this.rng.pick(this.pegs.filter((p) => p !== old && p.state === 'on' && p.type === 'shell' && !p.blocked) || []); if (q) { q.type = 'bloom'; q.backT = this.t; } }
  give(b, n) { if (b && !b.gone) b.charge += n; else if (this.shot) this.shot.loose += n; }
  near(x, y, r, f) { const r2 = r * r; return this.pegs.filter((q) => { const dx = q.x - x, dy = q.y - y; return dx * dx + dy * dy < r2 && !q.blocked && f(q); }).sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y)); }
  burst(p, b) { p.state = 'gone'; this.spill(p); this.emit('burst', { x: p.x, y: p.y, kind: p.type }); if (p.hot) { p.hot = false; this.explode(p.x, p.y, 1.7, b, 3); } }
  wire(a, z, b) {
    this.wires.push({ ax: a.x, ay: a.y, bx: z.x, by: z.y }); this.emit('wire', { a, b: z });
    for (const q of this.pegs) if (q.state === 'on' && !q.blocked && segDist(q.x, q.y, a.x, a.y, z.x, z.y).d < 0.55) this.light(q, b, 'wire');
    for (const c of this.living()) if (this.bodies(c).some((o) => segDist(o.x, o.y, a.x, a.y, z.x, z.y).d < o.r)) this.damage(c, 6, { src: 'wire' });
  }
  explode(x, y, r, b, dmg = 0, deliver = 0, gen = 0) {
    const s = this.shot; if (!s || (s.booms = (s.booms || 0) + 1) > 150) return;
    this.emit('explode', { x, y, r, gen });
    if (b?.inlays?.has('shrapnel')) for (let i = 0; i < 6 && this.roe.length < MAXROE; i++) { const a = (i / 6) * TAU + this.rng(); this.roe.push({ x, y, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13 + 3, k: 1, wild: true, hits: 0, dead: false }); }
    if (b?.inlays?.has('aftershock') && gen === 0) this.after(0.42, () => this.explode(x, y, r, b, dmg, 0, 1));
    if (this.has('chain')) for (const p of this.near(x, y, r + PEG_R, (q) => q.state === 'lit')) { if ((s.chain = (s.chain || 0) + 1) > 45) break; p.state = 'gone'; p.hot = false; this.spill(p); this.emit('pop', { x: p.x, y: p.y, i: s.chain }); if (s.chain % 2) this.after(0.05 + hyp(p.x - x, p.y - y) * 0.05, () => this.explode(p.x, p.y, 1.5, null, 3, 0, gen + 1)); }
    for (const p of this.near(x, y, r + PEG_R, (q) => q.state === 'on')) this.light(p, b, 'blast');
    for (const o of this.balls) { const d = hyp(o.x - x, o.y - y); if (d < r + 0.4 && o !== b) { const k = 11; o.vx += ((o.x - x) / (d || 1)) * k; o.vy += Math.abs((o.y - y) / (d || 1)) * k * 0.6 + 5; } }
    if (b && this.balls.includes(b) && hyp(b.x - x, b.y - y) < r + 0.5) { const dx = b.x - x || 0.01; b.vx += Math.sign(dx) * 3; b.vy = Math.max(b.vy, 0) + 11; }
    for (const c of this.living()) {
      const hit = this.bodies(c).some((o) => hyp(o.x - x, o.y - y) < r + o.r);
      if (hit) this.damage(c, deliver || dmg * s.mult, { src: 'blast', pierce: true, b });
    }
  }
  lasso(b) {
    const P = b.path, n = P.length; if (n < 12) return;
    const a = P[n - 2], z = P[n - 1];
    for (let i = n - 9; i > 0; i--) {
      if (P[i].cut) return;
      if (segCross(P[i - 1], P[i], a, z)) {
        const poly = P.slice(i - 1).map((q) => ({ x: q.x, y: q.y }));
        if (polyArea(poly) > 1.6) {
          this.emit('lasso', { poly });
          for (const p of this.pegs) if (p.state === 'on' && !p.blocked && inPoly(p.x, p.y, poly)) this.light(p, b, 'lasso');
        }
        b.path = [{ x: b.x, y: b.y }];
        return;
      }
    }
  }

  // Nothing stays up forever. Out of time, a pearl throws itself and all it carries at the nearest creature.
  dive(b, dt) {
    if (!b.diveT) { b.diveT = this.t; b.tether = b.mark = null; b.returned = true; b.slam = false; this.emit('dive', { x: b.x, y: b.y }); }
    const c = this.over || this.t - b.diveT > 2.5 ? null : closest(this, b);
    if (!c) { b.vx *= 0.98; b.vy = Math.max(-18, b.vy - G * dt * 1.5); b.x = clamp(b.x + b.vx * dt, this.wallL + b.r, this.wallR - b.r); b.y += b.vy * dt; return; }
    if (this.home(b, c, dt, 'dive')) { const n = Math.max(5, b.charge) * this.shot.mult; b.charge = 0; this.crash(b, c, n, 2.2, 'dive'); this.retire(b); }
  }
  home(b, c, dt, src) { // steers at a creature and lights what is in the way; true on contact
    const [x, y] = toward(b, c), k = Math.min(1, dt * 9); b.vx += (x * 30 - b.vx) * k; b.vy += (y * 30 - b.vy) * k; b.comet = this.t + 0.1; b.x = clamp(b.x + b.vx * dt, this.wallL + b.r, this.wallR - b.r); b.y += b.vy * dt;
    for (const p of this.pegs) if (p.state === 'on' && !p.blocked && Math.abs(p.x - b.x) < 0.75 && hyp(p.x - b.x, p.y - b.y) < 0.75) this.light(p, b, src);
    return this.bodies(c).some((o) => hyp(o.x - b.x, o.y - b.y) < o.r + b.r + 0.15);
  }
  crash(b, c, n, r, src) { const x = b.x, y = b.y; this.damage(c, n, { x, y, src }); this.emit('deliver', { x, y, n, c, v: 14 }); this.explode(x, y, r, null, 4); }

  // ── per-pearl physics. `dry` pearls are for the aiming line. ─
  stepBall(b, dt) {
    const dry = b.dry, t = this.t;
    if (!dry && (t > b.till || this.shot.t > LAST)) return this.dive(b, dt);
    if (b.bang && t - b.born > 1.25) return this.bang(b);
    let gx = 0, gy = -G * b.gs * (b.under ? 0.72 : 1);
    const comet = b.comet > t; if (comet) gy = 0; else if (b.comet) { b.comet = 0; const s = hyp(b.vx, b.vy); if (s > 17) { b.vx *= 17 / s; b.vy *= 17 / s; } }
    if (b.gsT && t > b.gsT) { b.gs = 1; b.gsT = 0; }
    if (!dry && this.has('tilt')) gx += clamp((this.cursor.x - b.x) / 5, -1, 1) * 10;
    for (const f of this.fixtures) {
      if (f.type === 'eddy') {
        const dx = f.x - b.x, dy = f.y - b.y, d = hyp(dx, dy), R = FIXTURES.eddy.reach;
        if (d < R && d > 0.05) { const k = 34 * (1 - d / R) + 5; gx += (dx / d) * k - (dy / d) * k * 0.35; gy += (dy / d) * k + (dx / d) * k * 0.35; }
      } else if (f.type === 'vent' && Math.abs(b.x - f.x) < 0.95 && b.y > f.y && b.y < f.y + 6.5) gy += 46 * (1 - (b.y - f.y) / 6.5);
    }
    if (b.cores.has('fry') && !b.dart && !dry) {
      const q = this.near(b.x, b.y, 4.2, (p) => p.state === 'on')[0];
      if (q) { const dx = q.x - b.x, dy = q.y - b.y, d = hyp(dx, dy) || 1; gx += (dx / d) * 15; gy += (dy / d) * 9; }
    }
    let drag = 0.06;
    for (const c of this.creatures) if (!c.dead && c.k.drag) drag += c.k.drag(this, c, b);
    if (b.slam) { b.vx = 0; b.vy = -30; gx = gy = 0; drag = 0; }
    if (b.dart) {
      const c = this.creatures.find((k) => k.id === b.dart && !k.dead);
      if (!c || t > b.dartT) b.dart = 0;
      else { const o = this.bodies(c)[0], dx = o.x - b.x, dy = o.y - b.y, d = hyp(dx, dy) || 1; b.vx = (dx / d) * 27; b.vy = (dy / d) * 27; gx = gy = 0; }
    }
    b.vx += gx * dt; b.vy += gy * dt;
    const kd = 1 - drag * dt; b.vx *= kd; b.vy *= kd;
    const sp = hyp(b.vx, b.vy); if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;

    if (b.tether) {
      const T = b.tether, dx = b.x - T.x, dy = b.y - T.y, d = hyp(dx, dy) || 1;
      if (d > T.len) { const nx = dx / d, ny = dy / d; b.x = T.x + nx * T.len; b.y = T.y + ny * T.len; const vr = b.vx * nx + b.vy * ny; if (vr > 0) { b.vx -= vr * nx; b.vy -= vr * ny; } }
      const s2 = hyp(b.vx, b.vy); if (s2 < 15 && s2 > 0.5) { b.vx *= 1 + 1.4 * dt; b.vy *= 1 + 1.4 * dt; }
      if (!dry) for (const p of this.pegs) if (p.state === 'on' && !p.blocked && segDist(p.x, p.y, T.x, T.y, b.x, b.y).d < p.r + 0.05) this.light(p, b, 'cord'); // the line cuts across everything it swings through
      if ((T.t -= dt) <= 0) b.tether = null;
    }
    if (b.link && !b.gone && !b.link.gone) {
      const o = b.link, dx = o.x - b.x, dy = o.y - b.y, d = hyp(dx, dy) || 1;
      if (d > 2.9) { const k = (d - 2.9) * 46 * dt; b.vx += (dx / d) * k; b.vy += (dy / d) * k; }
      if (b.id < o.id && d < 7 && !dry) for (const p of this.pegs) if (p.state === 'on' && !p.blocked && segDist(p.x, p.y, b.x, b.y, o.x, o.y).d < p.r) this.light(p, b, 'cord');
    }

    // walls and ceiling
    const L = this.wallL + b.r, R = this.wallR - b.r;
    if (this.has('open')) {
      const w = this.wallR - this.wallL;
      if (b.x < this.wallL) { b.x += w; this.cut(b); if (b.link) b.link.x += w; if (!dry) this.emit('wrap', { x: b.x, y: b.y }); }
      else if (b.x > this.wallR) { b.x -= w; this.cut(b); if (b.link) b.link.x -= w; if (!dry) this.emit('wrap', { x: b.x, y: b.y }); }
    } else if (b.x < L || b.x > R) {
      const s = b.x < L ? 1 : -1; b.x = s > 0 ? L : R; if (b.vx * s < 0) { const v = Math.abs(b.vx); b.vx = s * v * 0.82; b.wall = true; if (!dry && v > 2) this.emit('wall', { x: b.x, y: b.y, v, s }); }
    }
    if (b.y > TOP - b.r) { b.y = TOP - b.r; if (b.vy > 0) b.vy *= -0.6; if (b.gs < 0) b.gs = 1; }

    // fixtures
    for (let i = 0; i < this.fixtures.length; i++) this.touchFixture(b, this.fixtures[i], i, dry);
    if (b.split) return;

    // coral ledges
    for (const l of this.ledges) {
      if (t - l.t < 0.35 && !dry) continue;
      if (Math.abs(b.x - l.ax) > 1.2 || Math.abs(b.y - l.ay) > 1.2) continue;
      const s = segDist(b.x, b.y, l.ax, l.ay, l.bx, l.by), min = b.r + 0.13;
      if (s.d < min && !b.slam && !comet) {
        const nx = (b.x - s.cx) / (s.d || 1), ny = (b.y - s.cy) / (s.d || 1); this.bounce(b, nx, ny, min - s.d, 0.8);
        if (!dry && t - (b.ledgeT ?? -9) > 0.08) { b.ledgeT = t; b.vx += nx * 7; b.vy += ny * 7; this.give(b, 1); l.hits = (l.hits || 0) + 1; this.emit('ledge', { x: s.cx, y: s.cy, gone: l.hits >= 4 }); }
      }
    }
    if (!dry && this.ledges.some((l) => l.hits >= 4)) this.ledges = this.ledges.filter((l) => !(l.hits >= 4));
    if (!dry && b.volley?.hold === 'coral') this.growCoral(b);

    // pegs
    const halo = b.inlays.has('halo') && !dry;
    const col = clamp(Math.floor((b.x + 10) / 1.5), 0, 13), row = clamp(Math.floor((b.y + 11) / 1.5), 0, 13);
    for (let k = 0; k < 9; k++) for (let i = this.cellH[(col + (k % 3)) * 16 + row + Math.floor(k / 3)]; i >= 0; i = this.cellN[i]) {
      const p = this.pegs[i]; if (p.state === 'gone' || p.blocked) continue;
      const dx = b.x - p.x, dy = b.y - p.y;
      if (dx > 1.5 || dx < -1.5 || dy > 1.5 || dy < -1.5) continue;
      const d = hyp(dx, dy), min = b.r + p.r;
      if (halo && p.state === 'on' && d < min + 0.5) this.light(p, b, 'halo');
      if ((b.slam || comet) && !dry && p.state === 'on' && d < min + 0.45) this.light(p, b, 'wake');
      if (d >= min) continue;
      if (b.bang) return this.bang(b);
      const through = b.slam || b.dart || b.under || comet || b.gs < 0 || (b.tether && !dry);
      if (dry) { if (!through) { this.bounce(b, dx / (d || 1), dy / (d || 1), min - d, 0.8); b.struck = (b.struck || 0) + 1; } continue; }
      const last = b.touch.get(p.id) ?? -9; b.touch.set(p.id, t);
      if (p.state === 'on') { this.light(p, b); if (b.cores.has('anchor') && p.state === 'lit') { this.give(b, 1); this.burst(p, b); } }
      else if (p.hot && p.litT < this.shot.t0) this.burst(p, b);
      else if (t - last > 0.1 && !b.under) this.burst(p, b);
      if (!through && b.skipT !== t) {
        if (b.cores.has('anchor')) { const k = 0.93; b.vx = b.vx * k + (dx / (d || 1)) * 1.1; b.vy *= k; }
        else this.bounce(b, dx / (d || 1), dy / (d || 1), min - d, 0.8);
      }
    }

    // creatures
    for (const c of this.creatures) if (!c.dead) for (const o of this.bodies(c)) {
      const dx = b.x - o.x, dy = b.y - o.y, d = hyp(dx, dy), min = b.r + o.r;
      if (d >= min) continue;
      if (dry) { b.struck = 9; return; }
      this.strike(b, c, o, dx / (d || 1), dy / (d || 1), min - d);
      break;
    }
    if (dry) return;

    // trail bookkeeping
    if ((b.pathT -= dt) <= 0) {
      b.pathT = 1 / 60; b.path.push({ x: b.x, y: b.y }); if (b.path.length > 420) b.path.shift();
      if (this.shot.mirror && b.volley === this.shot.volleys[0] && this.balls[0] === b && this.shot.record.length < 500) this.shot.record.push({ x: b.x, y: b.y });
      if (this.has('lasso')) this.lasso(b);
    }
    // anything wedged gets worked loose
    if (hyp(b.vx, b.vy) < 1.3 && !b.tether) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt * 2);
    if (b.stuck > 0.55) { b.stuck = 0; const q = this.near(b.x, b.y, 1.2, (p) => p.state !== 'gone'); for (const p of q) { if (p.state === 'on') this.light(p, b); if (p.state === 'lit') this.burst(p, b); } b.vx += this.rng.range(-5, 5); b.vy += 5; }
  }
  cut(b) { b.path.push({ x: b.x, y: b.y, cut: true }); b.warped = this.t; }
  bounce(b, nx, ny, depth, e) {
    b.x += nx * depth; b.y += ny * depth;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
    return -vn;
  }
  growCoral(b) {
    const v = b.volley; if (v.grown > 26) { v.hold = null; return; }
    const q = b.seed;
    if (!q) { b.seed = { x: b.x, y: b.y }; return; }
    const d = hyp(b.x - q.x, b.y - q.y);
    if (d > 3) { b.seed = { x: b.x, y: b.y }; return; }
    if (d > 0.42) { this.ledges.push({ ax: q.x, ay: q.y, bx: b.x, by: b.y, t: this.t }); if (this.ledges.length > 110) this.ledges.shift(); this.emit('grow', { x: b.x, y: b.y }); v.grown = (v.grown || 0) + d; b.seed = { x: b.x, y: b.y }; }
  }

  touchFixture(b, f, i, dry) {
    const F = FIXTURES[f.type], t = this.t, dx = b.x - f.x, dy = b.y - f.y, d = hyp(dx, dy), min = b.r + F.r;
    const cool = b.cool?.get(i) ?? -9;
    switch (f.type) {
      case 'bumper':
        if (d < min) { const nx = dx / (d || 1), ny = dy / (d || 1); this.bounce(b, nx, ny, min - d, 0.5); const s = hyp(b.vx, b.vy) || 1, k = Math.max(16.5, s) / s; b.vx = lerp(b.vx * k, nx * 16.5, 0.6); b.vy = lerp(b.vy * k, ny * 16.5, 0.6); if (!dry) { f.kick = t; if (t - cool > 0.12) this.give(b, 2); b.cool.set(i, t); this.emit('bumper', { x: f.x, y: f.y, i }); } }
        break;
      case 'pipe': {
        if (t - cool < 0.35 && !dry) break; if (dry && b.piped > 0) { b.piped -= STEP; break; }
        const d2 = hyp(b.x - f.x2, b.y - f.y2), go = d < 0.72 ? 1 : d2 < 0.72 ? 2 : 0;
        if (go) { const ox = go === 1 ? f.x2 : f.x, oy = go === 1 ? f.y2 : f.y; if (!dry) this.emit('pipe', { x: b.x, y: b.y, x2: ox, y2: oy }); b.x = ox; b.y = oy; if (dry) b.piped = 0.35; else { b.cool.set(i, t); this.cut(b); } }
        break;
      }
      case 'flapper':
        if (!dry && b.vy < -2 && t - f.kick > 0.45 && Math.abs(dx) < 1.5 && dy > 0 && dy < 0.9 && (f.flaps = f.launch === this.launches ? f.flaps + 1 : 1) < 14) { f.launch = this.launches; f.kick = t; this.emit('flap', { x: f.x, y: f.y }); }
        if (!dry && t - f.kick < 0.16 && hyp(dx, dy) < 2.3 && dy > -0.9 && t - cool > 0.3) { b.cool.set(i, t); b.vy = 19; b.vx = b.vx * 0.3 + dx * 2.4; b.slam = false; this.give(b, 1); this.emit('swat', { x: b.x, y: b.y }); }
        else if (Math.abs(dx) < 1.35 && Math.abs(dy) < b.r + 0.16) this.bounce(b, 0, dy >= 0 ? 1 : -1, b.r + 0.16 - Math.abs(dy), 0.45);
        break;
      case 'net':
        if (!f.used && Math.abs(dx) < F.w && Math.abs(dy) < 0.45 && b.vy < 0) { b.vy = 18; b.vx *= 0.6; b.slam = false; if (!dry) { f.used = true; f.kick = t; this.emit('net', { x: b.x, y: f.y }); } }
        break;
      case 'prism':
        if (!dry && d < min && !b.prismed?.has(i) && this.balls.length < 26) {
          const set = new Set(b.prismed || []); set.add(i); b.prismed = set;
          const s = hyp(b.vx, b.vy), a = Math.atan2(b.vy, b.vx), n = this.makeBall(b.pearl, b.volley, { x: b.x, y: b.y, vx: Math.cos(a + 0.35) * s, vy: Math.sin(a + 0.35) * s, charge: b.charge, prismed: new Set(set), shard: b.shard, wall: b.wall });
          if (b.shard) n.r = b.r; b.vx = Math.cos(a - 0.35) * s; b.vy = Math.sin(a - 0.35) * s; n.under = b.under;
          this.fresh.push(n); f.kick = t; this.emit('prism', { x: f.x, y: f.y });
        }
        break;
      case 'gong':
        if (d < min) { this.bounce(b, dx / (d || 1), dy / (d || 1), min - d, 0.85); if (!dry && !f.used) { f.used = true; f.kick = t; this.emit('gong', { x: f.x, y: f.y }); for (const p of this.near(f.x, f.y, 4.6, (q) => q.state === 'on')) this.after(hyp(p.x - f.x, p.y - f.y) * 0.09, () => this.light(p, b, 'gong')); } }
        break;
      case 'barrel':
        if (d < min && !f.used) { this.bounce(b, dx / (d || 1), dy / (d || 1), min - d, 0.8); if (!dry) { f.used = true; f.kick = t; this.explode(f.x, f.y, 3.4, b, 8); } }
        break;
      case 'cannon':
        if (!dry && d < min && !b.fired?.has(i)) {
          (b.fired ||= new Set()).add(i); const q = this.living().sort((p, z) => hyp(p.x - f.x, p.y - f.y) - hyp(z.x - f.x, z.y - f.y))[0], tx = (q ? q.x : 0) - f.x, ty = (q ? q.y : 9) - f.y, l = hyp(tx, ty) || 1;
          b.x = f.x + (tx / l) * 0.5; b.y = f.y + (ty / l) * 0.5; b.vx = (tx / l) * 29; b.vy = (ty / l) * 29; b.comet = t + l / 29 + 0.1; b.slam = false; b.under = false; b.tether = null; b.gs = 1; f.kick = t; f.aim = Math.atan2(ty, tx); this.give(b, 3); this.cut(b); this.emit('cannon', { x: b.x, y: b.y, a: f.aim });
        }
        break;
      case 'wheel': {
        const a0 = this.t * 2.1;
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * TAU) / 3, ex = f.x + Math.cos(a) * F.arm, ey = f.y + Math.sin(a) * F.arm, s = segDist(b.x, b.y, f.x, f.y, ex, ey), m = b.r + 0.15;
          if (s.d < m) { this.bounce(b, (b.x - s.cx) / (s.d || 1), (b.y - s.cy) / (s.d || 1), m - s.d, 0.7); b.vx += -Math.sin(a) * s.t * 7; b.vy += Math.cos(a) * s.t * 7; if (!dry && t - cool > 0.2) { b.cool.set(i, t); this.give(b, 1); this.emit('clack', { x: b.x, y: b.y }); } }
        }
        break;
      }
    }
  }

  bang(b) { if (b.gone) return; b.gone = true; this.explode(b.x, b.y, 1.9, null, 5); }
  strike(b, c, o, nx, ny, depth) {
    if (b.bang) return this.bang(b);
    const t = this.t, last = c.touch.get(b.id) ?? -9;
    const slam = b.slam, vn = this.bounce(b, nx, ny, depth, 0.9);
    const s = hyp(b.vx, b.vy) || 1, want = Math.max(7, 18 * Math.pow(0.9, b.hits));
    if (s < want) { b.vx *= want / s; b.vy *= want / s; }
    if (ny > 0.2 && b.vy < want * 0.6) b.vy = want * 0.75;
    b.slam = false; b.dart = 0; b.tether = null; b.comet = 0; if (b.gs < 0) b.gs = 1;
    if (t - last < 0.14) return;
    c.touch.set(b.id, t); b.hits++;
    if (b.inlays.has('barb') && !c.barb && !b.barbed) { b.barbed = true; c.barb = true; this.emit('barb', { c, x: b.x, y: b.y }); }
    const mod = c.k.mod ? c.k.mod(this, c, o, nx, ny, b) : 1;
    const mult = this.shot.mult;
    if (mod === 0 && !slam) { this.damage(c, 1, { x: b.x, y: b.y, part: o.part, src: 'chip' }); this.emit('clank', { x: b.x, y: b.y, c }); return; }
    const raw = Math.max(1, Math.round(b.charge * mult * (slam ? Math.max(1, mod) : mod)));
    this.damage(c, raw, { x: b.x, y: b.y, part: o.part, b, src: 'pearl', nx, ny });
    b.charge = 0; // anything the creature had no use for has already leapt to the next one
    this.emit('deliver', { x: b.x, y: b.y, n: raw, c, v: vn });
    if (slam) this.after(0.03, () => this.explode(b.x, b.y, 3, b, 4));
    if (this.has('second') && raw >= 20 && b.volley.i > 0) { b.volley.i--; this.emit('second', { x: b.x, y: b.y }); }
    if (b.inlays.has('hatch') && !b.hatched && !b.small) {
      b.hatched = true;
      const base = { cores: ['plain'], inlays: [] };
      for (const k of [-1, 0, 1]) { const n = this.makeBall(base, { pearl: base, abilities: [], i: 0, pegs: 0 }, { x: b.x + k * 0.3, y: b.y + 0.4, vx: k * 6 + b.vx * 0.2, vy: 15, small: true }); n.r = 0.18; this.fresh.push(n); }
      this.emit('hatch', { x: b.x, y: b.y });
    }
  }

  exitBall(b) {
    if (b.volley.i > 0 && b.mark) { this.recall(b); return false; }
    if (b.inlays.has('ticket') && !b.returned) { b.returned = true; b.y = TOP - 0.6; b.vy = -4; b.vx *= 0.4; b.slam = false; b.gs = 1; this.cut(b); this.emit('ticket', { x: b.x, y: b.y }); return false; }
    const up = (tag) => { b.y = BOT + 0.9; b.vy = 21; b.vx = b.vx * 0.6 + this.rng.range(-4, 4); b.slam = false; b.gs = 1; b.dart = 0; b.tether = null; this.cut(b); this.emit('floor', { x: b.x, y: b.y, tag }); return false; };
    if (!this.over && this.t - b.born < 20) {
      if (b.inlays.has('sealegs') && (b.legs ??= Math.min(4, this.living().length)) > 0) { b.legs--; return up('Sea legs'); }
      if (this.has('crowd') && !b.surfed && this.balls.length >= 5) { b.surfed = true; return up('crowd'); }
    }
    this.retire(b);
    if (b.inlays.has('pour')) this.shot.pour += b.charge; else this.shot.spill += b.charge;
    this.emit('out', { x: b.x, y: BOT, charge: b.charge });
    return true;
  }
  retire(b) {
    b.gone = true; if (b.link) b.link.link = null;
    if (b.volley.fuse?.length) { const F = b.volley.fuse; b.volley.fuse = null; const step = Math.max(1, F.length / 10); for (let k = 0, i = 0; k < F.length; k += step, i++) { const p = F[Math.floor(k)]; this.after(0.05 + i * 0.07, () => this.explode(p.x, p.y, 1.7, null, 4)); } this.emit('fuse', { x: b.x }); }
  }
  recall(b) { const m = b.mark; b.mark = null; this.emit('recall', { x: b.x, y: b.y, x2: m.x, y2: m.y }); b.x = m.x; b.y = m.y; b.vx = m.vx; b.vy = m.vy; b.slam = false; this.cut(b); b.volley.i = Math.max(b.volley.i, b.volley.abilities.lastIndexOf('nautilus') + 1); }

  endShot() {
    this.phase = 'resolve';
    if (this.shot.level === 0) this.carry = Math.min(LEVELS[0] - 1, this.shot.heat); // a shot that never broke loads the next one
    const s = this.shot, alive = this.living();
    let wait = 0.35;
    if (alive.length && this.saps.length) wait += this.setOff() * 0.5;
    if (alive.length && this.has('finale')) { const at = []; for (const p of this.rng.shuffle(this.pegs.filter((q) => q.state === 'lit'))) if (at.length < 14 && !at.some((q) => hyp(q.x - p.x, q.y - p.y) < 2.2)) at.push(p); at.forEach((p, i) => this.after(0.15 + i * 0.06, () => this.explode(p.x, p.y, 2.1, null, 4))); if (at.length) this.emit('finale', {}); wait += at.length * 0.06; }
    const spill = Math.floor((s.spill * 0.5 + s.loose) * s.mult), pour = Math.floor(s.pour * s.mult);
    if (alive.length && pour > 0) { this.emit('pour', { n: pour }); this.after(0.3, () => { for (const c of this.living()) this.damage(c, pour, { src: 'pour' }); }); wait += 0.6; }
    const lit = this.pegs.filter((p) => p.state === 'lit' && !p.hot).sort((a, b) => a.litT - b.litT), gap = Math.min(0.03, 0.75 / (lit.length || 1));
    if (alive.length && lit.length) { // the parting shot: everything still lit fires at once
      const n = spill + Math.ceil(lit.length * 0.4); this.emit('parting', { n }); this.after(0.12, () => this.volleyAt(lit, n, gap, 'parting')); wait += lit.length * gap + 0.3;
    } else if (alive.length && spill > 0) { const c = this.rng.pick(alive); this.emit('wash', { c, n: spill }); this.after(0.3, () => this.damage(c, spill, { src: 'wash' })); wait += 0.35; }
    lit.forEach((p, i) => this.after(0.12 + i * gap, () => {
      if (p.state !== 'lit') return;
      p.state = 'gone'; this.emit('fade', { x: p.x, y: p.y, i, kind: p.type });
      this.spill(p, this.has('domino'));
    }));
    this.after(Math.max(wait, 0.2 + lit.length * gap), () => this.settle());
  }
  setOff() { // every charge laid on a peg, one after another
    const l = this.saps; this.saps = []; l.forEach((p, i) => this.after(i * 0.055, () => { p.sap = 0; this.explode(p.x, p.y, 1.8, null, 4); })); return l.length * 0.055;
  }
  settle() {
    if (this.roe.length > 5 && this.living().length && (this.waited = (this.waited || 0) + 1) < 24) { this.after(0.1, () => this.settle()); return; } this.waited = 0;
    if (this.over) return this.finish();
    this.phase = 'enemy';
    const list = this.living(); let k = 0;
    const next = () => {
      if (this.over) return this.finish();
      const c = list[k++];
      if (!c) { this.after(0.15, () => (this.over ? this.finish() : this.beginTurn())); return; }
      if (c.dead) return next();
      if (c.fresh || (c.dazed && !c.boss)) { this.emit('idle', { c, x: c.x, y: c.y + c.r, dazed: c.dazed }); this.after(0.22, next); return; }
      const dur = c.k.act(this, c, c.intent) ?? 0.7;
      this.emit('act', { c, intent: c.intent });
      this.after(dur * 0.8, next);
    };
    this.after(0.2, next);
  }
  finish() { if (this.air > 0 && this.phase !== 'won') { this.phase = 'won'; this.emit('won'); } }

  // Pegs by 1.5-wide cell (offset by one so a pearl reads its own cell and the eight round it).
  bucket() {
    const H = (this.cellH ||= new Int16Array(256)), N = (this.cellN ||= new Int16Array(this.pegs.length)), P = this.pegs; H.fill(-1);
    for (let i = P.length - 1; i >= 0; i--) { const c = (clamp(Math.floor((P[i].x + 10) / 1.5), 0, 13) + 1) * 16 + clamp(Math.floor((P[i].y + 11) / 1.5), 0, 13) + 1; N[i] = H[c]; H[c] = i; }
  }

  // ── clock ──────────────────────────────────────────────────
  step(dt) {
    this.t += dt;
    if (this.timers.length) {
      if (this.timers.some((q) => q.at <= this.t)) { const due = this.timers.filter((q) => q.at <= this.t); this.timers = this.timers.filter((q) => q.at > this.t); for (const q of due.sort((a, b) => a.at - b.at)) q.fn(); }
    }
    for (const p of this.orbiting) { const o = p.orbit; o.a += o.spin * dt * 0.6; p.x = o.cx + Math.cos(o.a) * o.r; p.y = o.cy + Math.sin(o.a) * o.r; }
    if (this.canRig() && this.fixtures.length && this.orbiting.length) this.blockPegs();
    for (const c of this.creatures) if (!c.dead) { c.t += dt; c.r += (c.rT - c.r) * Math.min(1, dt * 7); if (c.k.step) c.k.step(this, c, dt); else { c.x = c.bx + Math.sin(c.t * 0.7) * 0.25; c.y = c.by + Math.sin(c.t * 1.3) * 0.12; } }
    if (this.roe.length || this.peltT > 0) { this.odd = !this.odd; if (this.odd) this.stepRoe(dt * 2); }
    if (this.over && this.phase === 'aim' && this.air > 0) return this.finish();
    if (this.phase !== 'flight') return;

    const s = this.shot; s.t += dt; if (s.t0 === undefined) s.t0 = this.t;
    if (this.over && this.air > 0 && this.t - this.overT > 1.3) { for (const b of this.balls) this.emit('out', { x: b.x, y: b.y, charge: 0 }); this.balls = []; this.ghosts = []; s.mirror = false; }
    this.fresh ||= [];
    if (this.bucketN !== this.pegs.length || (this.bucketT = (this.bucketT || 0) + 1) >= 4) { this.bucketT = 0; this.bucketN = this.pegs.length; this.bucket(); } // cells are three pearls wide, so a few ticks old is fine
    if ((this.autoT = (this.autoT || 0) - dt) <= 0) {
      this.autoT = 1 / 30; this.sweep(); if (this.auto && !this.over) this.autoMoves();
      for (const f of this.fixtures) if (f.type === 'coil' && this.t - f.kick > 0.95 && this.balls.length) { const l = this.near(f.x, f.y, 4.8, (q) => q.state === 'on').slice(0, 3); if (!l.length) continue; f.kick = this.t; const b = this.balls.reduce((a, q) => (hyp(q.x - f.x, q.y - f.y) < hyp(a.x - f.x, a.y - f.y) ? q : a)); for (const p of l) { this.emit('arc', { a: { x: f.x, y: f.y + 0.6 }, b: { x: p.x, y: p.y } }); this.light(p, b, 'coil'); } }
    }
    for (const b of this.balls) {
      if (b.gone) continue;
      this.stepBall(b, dt);
      if (b.split) b.gone = true;
      else if (b.y < BOT) this.exitBall(b);
    }
    if (this.fresh.length) { this.balls.push(...this.fresh); this.fresh = []; }
    if (this.balls.some((b) => b.gone)) this.balls = this.balls.filter((b) => !b.gone);
    for (const g of this.ghosts) { // the reflection: charges up along the flipped path, then goes for a creature
      if (g.i < g.path.length - 1) {
        for (let k = Math.max(1, Math.round((dt * 60 * g.rate) / 0.5)), d = (dt * 60 * g.rate) / k; k > 0; k--) { g.i += d; const q = g.path[Math.min(g.path.length - 1, Math.floor(g.i))]; g.vx = (q.x - g.x) * 20; g.vy = (q.y - g.y) * 20; g.x = q.x; g.y = q.y; for (const p of this.pegs) if (p.state === 'on' && !p.blocked && hyp(p.x - q.x, p.y - q.y) < 0.85) this.light(p, g, 'mirror'); }
        continue;
      }
      if (!g.diveT) { g.diveT = this.t; g.vx = 0; g.vy = 12; this.emit('dive', { x: g.x, y: g.y, big: true }); }
      const c = this.t - g.diveT > 3 ? null : closest(this, g);
      if (!c) { g.gone = true; s.loose += g.charge; } else if (this.home(g, c, dt, 'mirror')) { const n = Math.max(10, g.charge) * s.mult; g.charge = 0; g.gone = true; this.crash(g, c, n, 3.2, 'mirror'); }
    }
    if (this.ghosts.length) this.ghosts = this.ghosts.filter((g) => !g.gone);
    if (!this.balls.length && !this.ghosts.length) {
      if (s.mirror && s.record.length > 5 && !this.over) { // a fresh board first, or it would have nothing to do
        s.mirror = false; const path = s.record.map((q) => ({ x: -q.x, y: q.y })), wait = s.filling ? 0.5 : this.blowout({ x: 0, y: 0 }); this.emit('mirror', { x: path[0].x, y: path[0].y });
        this.after(wait + 0.3, () => { if (this.shot === s && !this.over) this.ghosts.push({ path, rate: clamp(path.length / 190, 1.5, 2.6), i: 0, x: path[0].x, y: path[0].y, vx: 0, vy: 0, r: 0.36, charge: 0, diveT: 0, inlays: new Set(), cores: new Set() }); }); return;
      }
      if (!this.timers.length && !this.sweep()) this.endShot();
    }
  }

  // Where would this pearl go? Follows it to its first bounce and a little beyond.
  preview(angle) {
    const pearl = this.current, s = Math.sin(angle), c = Math.cos(angle);
    const b = this.makeBall(pearl, { hold: null }, { dry: true, x: MUZZLE.x + s * 0.9, y: MUZZLE.y - c * 0.9, vx: s * LAUNCH, vy: -c * LAUNCH });
    uid--;
    this.bucket(); const out = [], dt = 1 / 120; let extra = 0;
    for (let i = 0; i < 200; i++) {
      const px = b.x, py = b.y;
      this.stepBall(b, dt);
      const jump = hyp(b.x - px, b.y - py) > 1;
      out.push({ x: b.x, y: b.y, jump, after: !!b.struck });
      if (b.struck >= 9 || b.y < BOT) break;
      if (b.struck && ++extra > 20) break;
      if (b.under && i > 105) break;
      if (this.inks.some((k) => hyp(k.x - b.x, k.y - b.y) < k.r)) break;
    }
    return out;
  }
}

const toCursor = (w, b) => { const dx = w.cursor.x - b.x, dy = w.cursor.y - b.y, d = hyp(dx, dy) || 1; return [dx / d, dy / d]; };

const toward = (b, q) => { const dx = q.x - b.x, dy = q.y - b.y, d = hyp(dx, dy) || 1; return [dx / d, dy / d]; };
const closest = (w, b) => w.living().sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y))[0];
// Where a pearl sends itself: at a creature once it is carrying enough, otherwise into the thickest patch of pegs.
function toBest(w, b) {
  const c = closest(w, b); if (c && (b.charge * w.shot.mult >= c.hp * 0.25 || (b.charge > 5 && b.y < -2))) return toward(b, c);
  const on = w.near(b.x, b.y, 9, (p) => p.state === 'on'); let best = null, bs = 0;
  for (let i = 0; i < 9 && on.length; i++) { const p = on[Math.floor(w.rng() * on.length)], n = on.filter((q) => Math.abs(q.x - p.x) < 1.6 && Math.abs(q.y - p.y) < 1.6).length + (p.type !== 'shell' ? 2 : 0); if (n > bs) { bs = n; best = p; } }
  return best ? toward(b, best) : c ? toward(b, c) : [0, 1];
}
const ring = (w, b, r) => w.near(b.x, b.y, r, (p) => p.state === 'on').length, low = (b) => b.y < -2.8 && b.vy < 0;
// When each move is worth using. Every one fires sooner or later: see autoMoves().
const WANT = {
  plain: (w, b) => b.vy < 0 && (b.y < -1.5 || ring(w, b, 1.6) < 2),
  geode: (w, b) => b.charge >= 7 || ring(w, b, 2.4) >= 7 || low(b),
  anchor: (w, b) => b.charge >= 5 && w.living().some((c) => Math.abs(c.x - b.x) < c.r * 0.8),
  grapnel: (w, b) => b.vy < 0 && b.y < 3.5,
  ghost: (w, b) => (b.under ? ring(w, b, 2.2) >= 5 : b.vy < 0 && ring(w, b, 1.5) >= 2),
  blast: (w, b) => ring(w, b, 3.7) >= 16 || low(b) || (b.charge >= 6 && w.living().some((c) => hyp(c.x - b.x, c.y - b.y) < 3.7 + c.r * 0.5)),
  coral: (w, b) => b.y < -1.8 && b.vy < 0,
  gemini: (w, b) => !b.link || hyp(b.x - b.link.x, b.y - b.link.y) > 2.7 || low(b),
  nautilus: (w, b) => (b.mark ? b.charge >= 12 || low(b) : b.charge >= 4 && b.y > -2),
  float: (w, b) => low(b),
  fry: (w, b) => b.charge * w.shot.mult >= 14 || low(b),
  sapper: (w, b) => w.saps.length >= 5 || (low(b) && w.saps.length > 1),
  flare: (w, b) => b.vy < 0 && b.y < 2.5,
  lode: (w, b) => w.roe.length >= 26 || low(b),
  storm: (w, b) => b.charge >= 9 || low(b),
};

const ABILITY = {
  plain(w, b) { const [x, y] = w.byItself ? toBest(w, b) : toCursor(w, b), s = 27; b.vx = x * s; b.vy = y * s; b.slam = false; b.gs = 1; b.comet = w.t + 0.42; },
  geode(w, b) {
    if (b.small || w.balls.length >= MAXB) return;
    const n = b.shard ? 3 : 5, share = Math.ceil(b.charge * 0.4), base = Math.atan2(b.vy, b.vx) * 0 + Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.62, s = 14;
      const k = w.makeBall(b.pearl, b.volley, { x: b.x + Math.cos(a) * 0.3, y: b.y + Math.sin(a) * 0.3, vx: Math.cos(a) * s + b.vx * 0.25, vy: Math.sin(a) * s + b.vy * 0.15, charge: share, shard: true, hatched: b.hatched, returned: b.returned, prismed: b.prismed && new Set(b.prismed), wall: b.wall });
      k.r = b.cores.has('anchor') ? 0.24 : 0.2; k.under = b.under; w.balls.push(k);
    }
    if (b.link) { b.link.link = null; b.link = null; }
    b.gone = true; b.split = true; w.balls = w.balls.filter((q) => q !== b);
  },
  anchor(w, b) { b.slam = true; b.under = false; b.tether = null; b.gs = 1; },
  grapnel(w, b) {
    const q = w.near(b.x, b.y, 6.5, (p) => p.state !== 'gone' && p.y > b.y - 1.5 && hyp(p.x - b.x, p.y - b.y) > 0.9)[0];
    if (!q) { b.vy += 8; return; }
    b.slam = false; b.tether = { x: q.x, y: q.y, len: Math.max(1.3, hyp(q.x - b.x, q.y - b.y)), t: 2.6 }; w.emit('hook', { x: q.x, y: q.y });
  },
  ghost(w, b) { b.under = !b.under; if (!b.under) { w.pulse(b, 2.2); b.vy = Math.max(b.vy, 0) + 9; } },
  blast(w, b) { const n = Math.max(3, Math.round(b.charge * w.shot.mult)); w.explode(b.x, b.y, 3.7, b, 0, n); b.vy = Math.max(b.vy, 0) + 5; },
  coral(w, b) { b.seed = null; b.volley.grown = 0; },
  gemini(w, b) { const o = b.link; if (!o) { b.vy += 9; return; } const dx = b.x - o.x, s = Math.sign(dx || 1); b.vx = s * 19; b.vy = 11; o.vx = -s * 19; o.vy = 11; b.comet = o.comet = w.t + 0.3; b.link = null; o.link = null; w.emit('snap', { x: (b.x + o.x) / 2, y: (b.y + o.y) / 2 }); },
  nautilus(w, b) { if (b.mark) { const m = b.mark; if (w.balls.length < MAXB) { b.mark = null; const n = w.makeBall(b.pearl, b.volley, { x: m.x, y: m.y, vx: m.vx, vy: Math.max(m.vy, 6), charge: b.charge, shard: b.shard, returned: b.returned, wall: b.wall }); n.r = b.r; n.under = b.under; w.balls.push(n); w.emit('recall', { x: b.x, y: b.y, x2: m.x, y2: m.y }); } else w.recall(b); } else { b.mark = { x: b.x, y: b.y, vx: b.vx, vy: b.vy }; w.emit('mark', { x: b.x, y: b.y }); } },
  float(w, b) { b.gs = b.gs > 0 ? -1.8 : 1; b.gsT = b.gs < 0 ? w.t + 1.1 : 0; if (b.gs < 0) b.vy = Math.max(b.vy, 8); b.slam = false; },
  sapper(w, b) { w.setOff(); b.vy = Math.max(b.vy, 0) + 8; },
  flare(w, b) { // straight up, then six sparks that blow up on the first thing they meet
    b.vx *= 0.2; b.vy = 25; b.comet = w.t + 0.36; b.slam = false; b.under = false; b.tether = null;
    w.after(0.36, () => { if (b.gone || !w.shot) return; w.emit('flare', { x: b.x, y: b.y }); const base = { cores: ['plain'], inlays: [] }; for (let i = 0; i < 6 && w.balls.length < MAXB; i++) { const a = (i / 6) * TAU + 0.26, k = w.makeBall(base, { pearl: base, abilities: [], i: 0, pegs: 0 }, { x: b.x + Math.cos(a) * 0.4, y: b.y + Math.sin(a) * 0.4, vx: Math.cos(a) * 15, vy: Math.sin(a) * 15 + 3, small: true, bang: true }); k.r = 0.15; k.comet = 0; w.balls.push(k); } });
  },
  lode(w, b) { // every loose bead goes looking for trouble
    for (let i = 0; i < 12 && w.roe.length < MAXROE; i++) { const a = (i / 12) * TAU; w.roe.push({ x: b.x + Math.cos(a) * 0.5, y: b.y + Math.sin(a) * 0.5, vx: 0, vy: 0, k: 1, wild: true, hits: 0, dead: false }); }
    const l = w.living(); for (const d of w.roe) { const q = l.length ? l[Math.floor(w.rng() * l.length)] : null, [x, y] = toward(d, q || { x: d.x, y: 9 }); d.vx = x * 20 + w.rng.range(-3, 3); d.vy = y * 20; d.wild = true; }
    b.vy = Math.max(b.vy, 0) + 9; w.emit('hurl', { x: b.x, y: b.y });
  },
  storm(w, b) { // walks from peg to peg toward the nearest creature, then earths in it
    const c = closest(w, b), n = Math.max(1, Math.round(b.charge * w.shot.mult)), used = new Set(); let at = { x: b.x, y: b.y }, k = 0;
    for (; k < 12; k++) { const near = w.near(at.x, at.y, 3.4, (p) => p.state === 'on' && !used.has(p)); if (!near.length) break; const p = c && k > 5 ? near.reduce((a, q) => (hyp(q.x - c.x, q.y - c.y) < hyp(a.x - c.x, a.y - c.y) ? q : a)) : near[Math.min(near.length - 1, w.rng.int(0, 3))]; used.add(p); const from = at; w.after(k * 0.03, () => { w.emit('arc', { a: from, b: { x: p.x, y: p.y }, tint: 'storm' }); w.light(p, b, 'storm'); }); at = { x: p.x, y: p.y }; }
    if (c) { b.charge = 0; const from = at; w.after(k * 0.03 + 0.03, () => { const q = c.dead ? closest(w, b) : c; if (!q) return; w.emit('arc', { a: from, b: { x: q.x, y: q.y }, tint: 'storm' }); w.damage(q, n, { src: 'storm', b }); }); }
    b.vy = Math.max(b.vy, 0) + 7;
  },
  fry(w, b) { const c = w.living().sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y))[0]; if (c) { b.dart = c.id; b.dartT = w.t + 1.5; b.slam = false; b.under = false; } },
};

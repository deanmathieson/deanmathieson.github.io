// Ties it together: input, clock, run flow, and turning what happens in the fight into light and noise.
import { Gfx, LOOK } from './gfx.js';
import { Pegs, Bell, fixtureMesh, disposeTree } from './props.js';
import { Beasts } from './beasts.js';
import { Fx } from './fx.js';
import { Audio } from './audio.js';
import { Ui, Thumbs, $ } from './ui.js';
import { World, STEP, MUZZLE, HALF } from './world.js';
import * as R from './run.js';
import { ZONES, FIXTURES, OMENS, UNLOCKS, INLAYS } from './content.js';
import { KINDS } from './creatures.js';
import { THREE } from './gfx.js';
import { clamp, damp, hyp } from './util.js';

const meta = R.loadMeta(); let run = null, w = null, node = null;
const gfx = new Gfx($('#sea')), pegs = new Pegs(gfx.board), beasts = new Beasts(gfx.board), bell = new Bell(gfx.board), fx = new Fx(gfx, $('#pops')), snd = new Audio(meta.opts), ui = new Ui(new Thumbs(gfx), snd);
const rig = new THREE.Group(); gfx.board.add(rig); let rigM = [];
const S = { slow: 1, slowT: 0, stop: 0, fast: false, angle: 0, mouse: { x: 0, y: 0 }, drag: null, aim: null, aimKey: '', paused: false, touch: matchMedia('(pointer:coarse)').matches, down: false, screen: 'boot', acc: 0, shown: 0, kill: false }; ui.touch = S.touch;
const mood = (m, z) => { snd.mood = m; snd.zone = z ?? snd.zone; };
const apply = () => { snd.vol = meta.opts; snd.setVol(); gfx.motion = meta.opts.motion && !matchMedia('(prefers-reduced-motion:reduce)').matches; if (gfx.quality !== meta.opts.quality) gfx.setQuality(meta.opts.quality); R.saveMeta(meta); };
const depth = () => R.depthOf(run);

// ── flow ─────────────────────────────────────────────────────
function home() { S.screen = 'title'; w = null; scrub(); $('#hud').hidden = true; gfx.setZone(0); mood('calm', 0); const saved = R.loadRun(); ui.title({ run: saved?.v === 1 ? saved : null, cont() { run = saved; gfx.setZone(run.zone); mood('calm', run.zone); chart(); }, new: () => ui.bells(meta, begin, home), set: () => ui.settings(meta, { back: home, change: apply }) }); }
function begin(id) { run = R.newRun(id, (Math.random() * 2 ** 31) | 0); run.tally = { best: 0, pegs: 0 }; meta.dives++; R.saveMeta(meta); arrive(); }
function arrive() { gfx.setZone(run.zone); mood('calm', run.zone); scrub(); ui.banner(ZONES[run.zone].name, ZONES[run.zone].line); chart(); }
function scrub() { ui.clearTags(); fx.clear(); beasts.clear(); rigM.forEach((m) => { rig.remove(m); disposeTree(m); }); rigM = []; pegs.anim.clear(); $('#payload').hidden = true; ui.hint(''); gfx.focus.k = 0; bell.load(null); }
function chart() {
  S.screen = 'map'; w = null; scrub(); $('#hud').hidden = true; R.saveRun(run); snd.muffle(false); mood('calm', run.zone);
  const peek = (q) => R.encounter({ ...run, step: run.step + 1 }, q).creatures.map((c) => c.kind);
  ui.map(run, R.reachable(run), peek, (r) => R.depthOf({ ...run, row: r }), (r, i) => { if (run.row >= 0) run.map[run.row][run.at].done = true; run.row = r; run.at = i; run.step++; node = run.map[r][i]; node.done = true; enter(); }, () => ui.bag(run, chart));
}
function enter() { ({ fight, elite: fight, boss: fight, event: happen, trader: trade, dock })[node.type](); }
function fight() {
  ui.clear(); scrub(); S.screen = 'fight'; const e = R.encounter(run, node);
  w = new World({ ...e, zone: run.zone, air: run.air, maxAir: run.maxAir, satchel: run.satchel, fixtures: run.fixtures, omens: run.omens, board: node.type === 'boss' ? { floor: run.zone === 1 ? -1.5 : -3 } : {} });
  pegs.setZone(run.zone); fx.setZone(run.zone); rigM = []; w.fixtures.forEach((f, i) => { const a = fixtureMesh(f.type, 0); a.f = f; a.i = i; rig.add(a); rigM.push(a); if (FIXTURES[f.type].pair) { const b = fixtureMesh(f.type, 1); b.f = f; b.i = i; b.end = true; rig.add(b); rigM.push(b); } }); rigM.forEach((m) => (m.k = 0));
  $('#hud').hidden = false; S.kill = false; S.slow = 1; S.acc = 0; bell.load(w.current); mood(node.type === 'boss' ? 'boss' : 'fight', run.zone);
  if (node.type === 'boss') ui.banner(KINDS[e.creatures[0].kind].name, KINDS[e.creatures[0].kind].about); else if (node.type === 'elite') ui.banner('Something worse', 'It has an omen in its teeth.');
}
function won() {
  run.air = Math.max(1, w.air); const pay = { fight: 14, elite: 26, boss: 40 }[node.type] + w.brass; run.brass += pay; run.fights++; run.fixtures = w.fixtures.map((f) => { const o = { type: f.type, x: f.x, y: f.y }; if (f.x2 !== undefined) { o.x2 = f.x2; o.y2 = f.y2; } return o; }); note(); S.screen = 'reward'; snd.play('win'); mood('calm', run.zone);
  const boss = node.type === 'boss'; if (boss && run.zone === 2) return finish(true);
  const next = () => { if (boss) { run.zone++; run.row = -1; run.at = null; run.air = run.maxAir; run.map = R.makeMap(R.stepRng(run, 9)); run.step++; arrive(); } else chart(); };
  setTimeout(() => { $('#hud').hidden = true; ui.clearTags(); ui.reward(R.rewards(run, meta, node.type), boss ? 'An omen, from the deep' : node.type === 'elite' ? 'It dropped its omen' : 'Something settles on the sand', `Take one. You also earned ${pay} brass${boss ? ', and the tanks are filled for the next stretch' : ''}.`, (c) => take(c, next), () => { run.brass += 12; next(); }); }, 500);
}
function note() { run.tally ||= { best: 0, pegs: 0 }; run.tally.best = Math.max(run.tally.best, w.stats.best); run.tally.pegs += w.stats.pegs; }
function finish(ok, quit) {
  if (w && !ok && !quit) note(); const steps = run.zone * (R.ROWS + 1) + Math.max(0, run.row), gain = quit ? Math.floor(steps / 2) : steps + (ok ? 12 : 0) + 1, was = meta.salvage; meta.salvage += gain; meta.best = Math.max(meta.best, depth()); if (ok) meta.wins++; R.saveMeta(meta); R.saveRun(null); S.screen = 'over'; const by = w?.living()[0];
  setTimeout(() => { $('#hud').hidden = true; ui.clearTags(); ui.over({ won: ok, text: ok ? 'It is very quiet down here now. There is a door in the sea floor, and it is warm. That is for another dive.' : quit ? 'You winched yourself up. The sea keeps what you left.' : `${by ? KINDS[by.kind].name : 'The sea'} had the last word. What you learned comes back up with the chain.`, depth: depth(), best: run.tally?.best || 0, pegs: run.tally?.pegs || 0, gain, salvage: meta.salvage, found: UNLOCKS.filter(([, , n]) => n > was && n <= meta.salvage), again: () => { w = null; scrub(); $('#hud').hidden = true; gfx.setZone(0); ui.bells(meta, begin, home); }, home }); }, ok || quit ? 300 : 1100);
}
function take(c, next) {
  if (c.kind === 'core') { run.satchel.push({ id: run.nextId++, cores: [c.id], inlays: c.inlay ? [c.inlay] : [] }); next(); }
  else if (c.kind === 'fixture') { run.fixtures.push(R.freshFixture(c.id, run.fixtures.length)); meta.hints.rig = 0; next(); }
  else if (c.kind === 'omen') { run.omens.push(c.id); next(); }
  else { const ok = (p) => R.canInlay(p) && !p.inlays.includes(c.id); if (!run.satchel.some(ok)) { run.brass += 20; return next(); } ui.pick(run, { title: `Fit the ${INLAYS[c.id].name.toLowerCase()}`, sub: `${INLAYS[c.id].text} Each pearl holds two inlays.`, ok, done: (p) => { p.inlays.push(c.id); next(); } }); }
}
const canPair = () => run.satchel.some((a) => run.satchel.some((b) => R.canFuse(a, b))) && run.satchel.length > 2;
function dock() {
  S.screen = 'dock'; const heal = Math.round(run.maxAir * 0.4);
  ui.choice('Drydock', 'An air pocket, a workbench, and a kettle somebody left on. Time for one job.', [
    { label: 'Fuse two pearls', text: 'Make one pearl that has both abilities.', off: !canPair(), go: () => ui.fuse(run, R.canFuse, (a, b) => { R.fuse(run, a, b); chart(); }, dock) },
    { label: 'Patch the bell', text: `Recover ${heal} air. You have ${run.air} of ${run.maxAir}.`, off: run.air >= run.maxAir, go: () => { run.air = Math.min(run.maxAir, run.air + heal); snd.play('refresh'); chart(); } },
    { label: 'Throw a pearl overboard', text: 'A smaller satchel brings your best pearls round sooner.', off: run.satchel.length < 3, go: () => ui.pick(run, { title: 'Which one goes?', ok: () => true, done: (p) => { run.satchel = run.satchel.filter((q) => q !== p); chart(); }, back: dock, snd: 'launch' }) },
  ]);
}
function trade() { S.screen = 'trade'; const stock = (run.stock?.step === run.step ? run.stock : (run.stock = { step: run.step, list: R.shop(run, meta) })).list; const show = () => ui.shop(run, stock, { buy(c) { run.brass -= c.price; c.sold = true; take(c, show); }, patch() { run.brass -= 20; run.air = Math.min(run.maxAir, run.air + 15); snd.play('refresh'); show(); }, scrap() { ui.pick(run, { title: 'Which one goes?', ok: () => true, back: show, snd: 'launch', done: (p) => { run.brass -= 18; run.satchel = run.satchel.filter((q) => q !== p); show(); } }); }, leave: chart }); show(); }
function happen() {
  S.screen = 'event'; const e = R.event(run), rng = R.stepRng(run, 5);
  const go = (list) => { const [k, v] = (list[0] || '').split(':'), rest = () => go(list.slice(1)); if (!k) return chart(); if (k === 'air') { run.air = clamp(run.air + +v, 1, run.maxAir); rest(); } else if (k === 'brass') { run.brass += +v; snd.play('coin'); rest(); } else if (k === 'gain') { const c = R.rollCard(run, meta, rng, v) || R.rollCard(run, meta, rng, 'inlay'); ui.reward([c], v === 'omen' ? 'An omen comes aboard' : 'It is yours now', 'Take it, or do not.', (q) => take(q, rest), () => { run.brass += 12; rest(); }); } else if (k === 'fuse') ui.fuse(run, R.canFuse, (a, b) => { R.fuse(run, a, b); rest(); }, rest); else if (k === 'scrap') ui.pick(run, { title: 'Which pearl do you leave?', ok: () => true, done: (p) => { run.satchel = run.satchel.filter((q) => q !== p); rest(); } }); else if (k === 'transmute') { const p = run.satchel.find((q) => q.cores.length === 1 && q.cores[0] === 'plain') || run.satchel[0], c = R.rollCard(run, meta, rng, 'core'); p.cores = [c.id]; ui.reward([{ kind: 'core', id: c.id, inlay: p.inlays[0] }], 'The clam keeps its word', 'Your old pearl is gone. This one is stranger.', rest, () => { run.brass += 12; rest(); }); } };
  const off = (o) => (o.do.includes('fuse') && !canPair()) || (o.do.includes('scrap') && run.satchel.length < 3) || o.do.some((d) => d.startsWith('air:-') && run.air + +d.slice(4) < 1);
  ui.choice(e.title, e.text, e.opts.map((o) => ({ label: o.label, text: o.text, off: off(o), go: () => go(o.do) })));
}
function pause() { if (S.paused) return resume(); if (!['fight', 'map'].includes(S.screen)) return; S.paused = true; ui.settings(meta, { inRun: true, change: apply, back: resume, quit() { S.paused = false; finish(false, true); w = null; scrub(); $('#hud').hidden = true; } }); }
function resume() { S.paused = false; S.screen === 'map' ? chart() : ui.clear(); }
function bag() { if (S.screen !== 'fight') return; if (S.paused) return resume(); S.paused = true; ui.bag(run, resume); }

// ── input ────────────────────────────────────────────────────
const cv = $('#sea'), live = () => w && S.screen === 'fight' && !S.paused;
function aimAt(e) { S.mouse = gfx.unproject(e.clientX, e.clientY); gfx.look.x = (e.clientX / gfx.w) * 2 - 1; gfx.look.y = -((e.clientY / gfx.h) * 2 - 1); if (w) { w.cursor = S.mouse; S.angle = w.aimTo(S.mouse.x, S.mouse.y); } }
function grab(m) { if (!w?.canRig()) return null; let best = null, bd = 1.1; for (const o of rigM) { const x = o.end ? o.f.x2 : o.f.x, y = o.end ? o.f.y2 : o.f.y, d = hyp(m.x - x, m.y - y); if (d < bd) { bd = d; best = o; } } return best; }
const swap = () => { if (!live()) return; if (w.swap()) { snd.play('click'); if (w.phase === 'aim') bell.load(w.current); S.aimKey = ''; } else snd.play('nope'); };
const drop = () => { if (w.phase === 'aim') { if (w.launch(S.angle)) bell.load(null); } else if (w.phase === 'flight') w.press(); };
cv.addEventListener('pointermove', (e) => { aimAt(e); if (!live()) return; if (S.drag) { w.moveFixture(S.drag.i, S.mouse.x, S.mouse.y, S.drag.end); S.aimKey = ''; ui.tip(null); return; } const g = grab(S.mouse); cv.style.cursor = g ? 'grab' : w.phase === 'aim' ? 'crosshair' : 'pointer'; let t = null; if (g) t = `<b>${FIXTURES[g.f.type].name}</b>${FIXTURES[g.f.type].text}<em>Drag it anywhere before your first drop.</em>`; else if (w.phase === 'aim') { const c = w.living().find((c) => w.bodies(c).some((o) => hyp(o.x - S.mouse.x, o.y - S.mouse.y) < o.r + 0.25)); if (c) t = `<b>${c.k.name}</b>${c.k.about}<em>${c.intent?.say || ''}</em>${c.barb ? '<em>Barbed</em>' : ''}`; } if (t) ui.tip(t, e.clientX, e.clientY, 'sea'); else if (ui.tipOn === 'sea') ui.tip(null); });
cv.addEventListener('pointerdown', (e) => { snd.start(); S.touch = ui.touch = e.pointerType !== 'mouse'; aimAt(e); if (!live()) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } if (e.button === 2) { w.reckless(S.angle); return; } const g = grab(S.mouse); if (g) { S.drag = g; cv.style.cursor = 'grabbing'; snd.play('click'); return; } S.down = true; if (w.phase === 'flight' || !S.touch) drop(); });
const up = (e) => { if (S.touch) ui.tip(null); if (S.drag) { S.drag = null; snd.play('clank'); meta.hints.rig = 9; R.saveMeta(meta); S.down = false; return; } if (!S.down) return; S.down = false; if (!live()) return; if (w.phase === 'flight') w.release(); else if (S.touch && w.phase === 'aim' && e.type === 'pointerup' && S.mouse.y < 8.6) drop(); };
addEventListener('pointerup', up); addEventListener('pointercancel', up); cv.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { snd.start(); if (e.target.matches?.('input')) return; const k = e.key.toLowerCase(); if (k === 'escape') return pause(); if (k === 'b') return bag(); if (!live()) return; if (k === ' ' && !e.repeat && e.target.tagName !== 'BUTTON') { e.preventDefault(); drop(); } if (k === 'q' || k === 'tab') { e.preventDefault(); swap(); } if (k === 'e' && !e.repeat) w.reckless(S.angle); if (k === 'f') fast(); if (k === 'arrowleft' || k === 'arrowright') { S.angle = clamp(S.angle + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.008 : 0.03), -1.52, 1.52); S.aimKey = ''; } });
addEventListener('keyup', (e) => { if (e.key === ' ' && live()) w.release(); });
const fast = () => { S.fast = !S.fast; $('#bFast').setAttribute('aria-pressed', S.fast); };
$('#bFast').onclick = () => { fast(); snd.play('click'); }; $('#bBag').onclick = () => { snd.play('click'); bag(); }; $('#bMenu').onclick = () => { snd.play('click'); pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && live() && w.phase === 'aim') { /* nothing moves while aiming */ } if (snd.ac) document.hidden ? snd.ac.suspend() : snd.ac.resume(); });

// ── what each event looks and sounds like ────────────────────
const hot = '#ffc04a', foam = '#eafffb';
const ON = {
  launch(e) { bell.sq = 1; snd.play('launch'); fx.bubbles(MUZZLE.x, MUZZLE.y - 1, 14, 0.5); gfx.bump(0.16); },
  peg(e) { gfx.bump(0.02 + Math.min(e.n, 120) * 0.0006); const c = { amber: '#ffcf3f', bloom: '#ff8fd0', mine: '#ff6a3a', brass: '#ffe98a' }[e.kind] || LOOK[run.zone].lit; snd.peg(e.n, e.x, e.kind); fx.burst(e.x, e.y, e.kind === 'shell' ? 3 : 10, { c, v: 5, s: 0.32, life: 0.4 }); if (e.kind !== 'shell' || e.n % 2) fx.ring(e.x, e.y, e.kind === 'shell' ? 0.7 : 1.5, c, 0.3); if (e.kind === 'amber') gfx.bump(0.1); },
  mult(e) { fx.tag('×' + e.n, e.x, e.y, 'mult', 0.6); }, burst(e) { snd.play('burst'); fx.burst(e.x, e.y, 6, { k: 2, c: LOOK[run.zone].peg, v: 6, s: 0.26, g: -9, life: 0.6 }); fx.bubbles(e.x, e.y, 2); },
  fade(e) { snd.play('fade', e); fx.bubbles(e.x, e.y, 3, 0.25); fx.part(e.x, e.y, { s: 0.7, life: 0.3, c: LOOK[run.zone].lit }); }, wall(e) { snd.play('wall', e); fx.burst(e.x + e.s * -0.3, e.y, 4, { c: foam, v: 3, s: 0.16 }); }, wrap(e) { snd.play('pipe', e); ui.zap('open'); for (const s of [-1, 1]) fx.ring(s * HALF, e.y, 1.6, foam); },
  damage(e) { if (e.src === 'roe') { fx.tag(e.n, e.x + (Math.random() - 0.5) * 1.6, e.y, 'roe', 0.9); return; } const huge = e.n >= 80 * (1 + run.zone * 1.5); if (e.src !== 'chip') fx.tag(e.n, e.x, e.y, huge ? 'huge' : 'dmg', 0.8); if (!['pearl', 'chip', 'mirror'].includes(e.src)) { snd.play('hit', { n: e.n, x: e.x }); fx.burst(e.c.x, e.c.y, 10, { c: hot, v: 7, s: 0.36 }); } },
  deliver(e) { const k = clamp(e.n / (90 + run.zone * 160), 0.12, 1.3); snd.play('hit', { n: e.n, x: e.x }); gfx.bump(0.16 + k * 0.6); gfx.wave(e.x, e.y, 0.35 + k); gfx.fu.uCA.value = k * 2; fx.burst(e.x, e.y, 8 + (k * 34) | 0, { c: hot, v: 7 + k * 9, s: 0.4, life: 0.55 }); fx.burst(e.x, e.y, (k * 16) | 0, { k: 2, c: '#ffffff', v: 9, s: 0.3, g: -12, life: 0.8 }); fx.bubbles(e.x, e.y, 10 + (k * 14) | 0, 0.8); fx.ring(e.x, e.y, 1.6 + k * 2.6, hot, 0.45); if (e.n >= 12) S.stop = Math.min(0.14, 0.035 + k * 0.08); bell.happy = Math.max(bell.happy, Math.min(1, k)); },
  clank(e) { snd.play('clank', e); fx.burst(e.x, e.y, 9, { k: 2, c: '#ffffff', v: 8, s: 0.2, life: 0.35 }); fx.tag('Armoured', e.x, e.y, 'dim', 0.5); }, die(e) { snd.play('die', e); fx.bubbles(e.x, e.y, 26, 1); fx.burst(e.x, e.y, 22, { c: '#ffffff', v: 9, s: 0.4 }); fx.ring(e.x, e.y, 3, foam, 0.6); gfx.bump(0.3); }, lastKill(e) { S.slow = 0.16; S.slowT = 0.95; gfx.focus.x = e.x; gfx.focus.y = e.y; gfx.focus.k = 0.62; snd.play('last'); snd.muffle(true); gfx.wave(e.x, e.y, 1.6); bell.happy = 1.3; },
  bite(e) { snd.play('bite'); beasts.lunge(e.c); const a = Math.atan2(9 - e.c.y, -e.c.x); for (let i = 0; i < 12; i++) setTimeout(() => { const k = i / 11; fx.part(e.c.x * (1 - k), e.c.y + (9 - e.c.y) * k, { s: 0.5 + k * 0.3, life: 0.35, c: '#ff6a5a', k: 0 }); }, i * 30); if (e.c.kind === 'snapper') e.c.snapT = w.t; },
  hurt(e) { snd.play('hurt'); bell.hit = 1; gfx.bump(0.35 + e.n * 0.03); gfx.fu.uHurt.value = 1; gfx.fu.uCA.value = 2; fx.tag('−' + e.n + ' air', 0, 7.4, 'bad'); ui.jolt(); fx.bubbles(0, 8.6, 22, 1.2); }, paid(e) { fx.tag('−3 air', 0, 7.4, 'bad'); ui.zap('reckless'); ui.jolt(); }, lost() { snd.play('lose'); snd.muffle(true); S.slow = 0.35; S.slowT = 3; finish(false); }, won() { snd.muffle(false); gfx.focus.k = 0; won(); },
  ability(e) { snd.play('comet', e); fx.ring(e.x, e.y, 2.6, '#ffffff', 0.32); fx.burst(e.x, e.y, 16, { c: hot, v: 11, s: 0.4, life: 0.4 }); fx.bubbles(e.x, e.y, 6); gfx.bump(0.3); gfx.wave(e.x, e.y, 0.5); S.stop = Math.max(S.stop, 0.035); S.pressed = true; }, explode(e) { snd.play('explode'); gfx.bump(0.5); gfx.wave(e.x, e.y, 1); fx.ring(e.x, e.y, e.r * 1.25, '#ff9a4a', 0.5, 0.3); fx.burst(e.x, e.y, 34, { c: '#ff8a3a', v: 13, s: 0.6, life: 0.5 }); fx.bubbles(e.x, e.y, 18, 1.2); }, refresh(e) { snd.play('refresh'); if (e.cause === 'blowout') { fx.ring(e.x, e.y, 14, '#ff7ab8', 0.8, 0.06); } else if (e.cause === 'bloom') { fx.ring(e.x, e.y, 11, '#ff9ad2', 0.9, 0.05); fx.tag('Full bloom', e.x, e.y, 'good', 0.7); } else if (w.turn > 1) fx.tag('The tide turns', 0, 2, 'good'); },
  pressure: broke, twin(e) { fx.ring(e.x, e.y, 2, '#ff9ad2', 0.35); fx.burst(e.x, e.y, 12, { c: '#ffd0ea', v: 10, s: 0.36, life: 0.45 }); }, pop(e) { if (e.i % 2 === 0) snd.play('pop', e); fx.burst(e.x, e.y, 6, { c: '#ff7ab8', v: 9, s: 0.42, life: 0.4 }); fx.ring(e.x, e.y, 1.3, '#ffd0ea', 0.3); gfx.bump(0.05); }, pulse(e) { fx.ring(e.x, e.y, e.r * 1.25, '#9ff5e4', 0.4); }, ledge(e) { snd.play('bumper', e); fx.ring(e.x, e.y, 1.1, '#ff8fb0', 0.3); if (e.gone) fx.burst(e.x, e.y, 8, { k: 2, c: '#ff8fb0', v: 6, s: 0.24, g: -12 }); },
  pod(e) { snd.play('take'); fx.ring(e.x, e.y, 2.2, '#9ff5ff', 0.4); fx.burst(e.x, e.y, 16, { c: '#bff8ff', v: 10, s: 0.36, life: 0.5 }); gfx.bump(0.12); }, pelt(e) { snd.play('tick', e); fx.burst(e.x, e.y, 2, { c: '#ffe2a0', v: 6, s: 0.24, life: 0.25 }); },
  tip(e) { snd.play('tip'); gfx.bump(0.6); fx.tag('Tip it in', 0, 5.6, 'call surge'); if ((meta.hints.tip || 0) < 1) meta.hints.tip = 1; }, full() { snd.play('full'); fx.ring(-5.4, 9, 4, '#ff9ad2', 0.7); fx.ring(5.4, 9, 4, '#ff9ad2', 0.7); if ((meta.hints.tip || 0) < 1) ui.hint('The trough is full. Your next drop tips it in.'); },
  wave(e) { snd.play('ink'); document.querySelectorAll('.pop.call').forEach((n) => (n.className = 'pop')); fx.tag(e.n === e.of ? 'Last wave' : 'Wave ' + e.n, 0, 2.6, 'call wave'); gfx.bump(0.35); for (let i = -7; i <= 7; i += 2) fx.bubbles(i, -9, 6, 0.9); },
  spark(e) { snd.play('spark', e.a); fx.bolt(e.a, e.b, '#ffe27a', 0.2, 0.13); }, parting(e) { snd.play('parting'); gfx.bump(0.25); }, mote(e) { fx.mote(e.x, e.y, e.c); if (e.i % 2 === 0) snd.play('mote', e); },
  crack(e) { snd.play('crack', e); fx.burst(e.x, e.y, 9, { k: 2, c: '#e8dccb', v: 6, s: 0.24, g: -12 }); }, crust(e) { snd.play('crust'); fx.burst(e.x, e.y, 5, { k: 2, c: '#cbbfae', v: 2.5, s: 0.18 }); }, eggPop(e) { fx.tag('Omelette', e.x, e.y, 'good', 0.5); fx.burst(e.x, e.y, 10, { c: '#eaffb0', v: 5, s: 0.3 }); }, egg(e) { fx.ring(e.x, e.y, 0.9, '#eaffb0'); snd.play('grow'); }, hatchEgg(e) { snd.play('die', e); fx.burst(e.x, e.y, 14, { c: '#d6ff7a', v: 6 }); fx.tag('Hatched', e.x, e.y, 'bad', 0.6); }, eaten(e) { snd.play('burst'); fx.bolt({ x: e.x, y: e.y }, { x: e.c.x, y: e.c.y }, '#c58bff', 0.25, 0.12); fx.bubbles(e.x, e.y, 4); }, coin(e) { snd.play('coin'); fx.tag('+' + e.n, e.x, e.y, 'mult', 0.5); },
  arc(e) { snd.play('arc'); fx.bolt(e.a, e.b, e.tint ? '#ff8fd0' : '#fff2a0'); }, wire(e) { snd.play('arc'); ui.zap('live'); fx.bolt(e.a, e.b, '#ffe14d', 0.4, 0.3); }, lasso(e) { snd.play('lasso'); fx.loop(e.poly); ui.zap('lasso'); fx.tag('Lasso', e.poly[0].x, e.poly[0].y, 'good', 0.5); S.stop = 0.05; }, skip(e) { fx.ring(e.x, e.y, 1.3, '#9fd8ff'); snd.play('bumper', e); fx.tag('Skip', e.x, e.y, 'good', 0.5); }, bumper(e) { snd.play('bumper', e); gfx.bump(0.14); fx.ring(e.x, e.y, 1.8, '#ff8fa0'); }, pipe(e) { snd.play('pipe', e); fx.ring(e.x, e.y, 1.3, '#5af0d8'); fx.ring(e.x2, e.y2, 1.6, '#ff9a4a'); fx.bubbles(e.x2, e.y2, 8); }, swat(e) { snd.play('bumper', e); fx.ring(e.x, e.y, 1.5, '#ffd23f'); gfx.bump(0.16); }, net(e) { snd.play('bumper', e); fx.bubbles(e.x, e.y, 12); fx.tag('Caught', e.x, e.y, 'good', 0.6); }, prism(e) { snd.play('take'); fx.ring(e.x, e.y, 1.8, '#bfeaff'); fx.burst(e.x, e.y, 14, { c: '#bfeaff', v: 7 }); }, gong(e) { snd.play('gong'); fx.ring(e.x, e.y, 5.4, '#ffd778', 0.8, 0.06); gfx.wave(e.x, e.y, 0.9); gfx.bump(0.25); }, clack(e) { snd.play('wall', e); }, grow() { snd.play('grow'); },
  hook(e) { snd.play('arc'); fx.ring(e.x, e.y, 1.1, '#ffd25a'); }, fling(e) { snd.play('ability', e); }, snap(e) { snd.play('arc'); fx.burst(e.x, e.y, 14, { c: '#bfe6ff', v: 9 }); }, mark(e) { fx.ring(e.x, e.y, 1, '#ffb48a'); fx.tag('Marked', e.x, e.y, 'good', 0.5); }, recall(e) { snd.play('pipe', e); fx.bolt(e, { x: e.x2, y: e.y2 }, '#ffb48a', 0.35, 0.2); fx.ring(e.x2, e.y2, 1.8, '#ffb48a'); }, ticket(e) { snd.play('pipe', e); fx.ring(e.x, e.y, 1.8, '#ff9a8a'); fx.tag('Return ticket', e.x, e.y - 1.4, 'good'); }, sleight(e) { snd.play('take'); fx.ring(e.x, e.y, 1.6, '#ffffff'); ui.zap('sleight'); }, encore() { ui.zap('encore'); }, second(e) { ui.zap('second'); fx.tag('Second breath', e.x, e.y, 'good', 1.4); }, mirror() { snd.play('lasso'); }, hatch(e) { snd.play('take'); fx.burst(e.x, e.y, 12, { c: '#ffe0a0', v: 7 }); }, barb(e) { snd.play('clank', e); fx.tag('Barbed', e.x, e.y, 'good', 1.3); },
  out(e) { fx.bubbles(e.x, -10, 14, 0.6); if (e.charge > 0 && w.balls.length <= 1) fx.tag(e.charge, e.x, -9.4, 'dim'); }, wash(e) { for (let i = 0; i < 10; i++) fx.part(e.c.x + (Math.random() - 0.5) * 3, -10, { vx: (Math.random() - 0.5) * 2, vy: 9 + Math.random() * 5, s: 0.4, life: 0.5, c: hot }); }, pour() { for (let i = 0; i < 70; i++) setTimeout(() => fx.part((Math.random() - 0.5) * 17, 9, { vy: -26, s: 0.3, life: 0.7, c: '#8ff0df' }), i * 6); }, ink(e) { snd.play('ink'); fx.burst(e.x, e.y, 26, { c: '#5a2f9a', v: 8, s: 0.8, life: 0.8 }); }, shove(e) { snd.play('explode'); gfx.wave(e.x, e.y, 1.3); gfx.bump(0.4); fx.ring(e.x, e.y, 4, '#ffffff', 0.5, 0.05); }, shellHit(e) { snd.play('clank', e); fx.burst(e.x, e.y, 10, { k: 2, c: '#fff6ea', v: 7, s: 0.26, g: -10 }); if (e.n > 1) fx.tag(e.n, e.x, e.y, 'dim', 0.7); }, shellBreak(e) { snd.play('break'); gfx.bump(1); gfx.wave(e.x, e.y, 1.6); fx.burst(e.x, e.y, 60, { k: 2, c: '#f0503f', v: 14, s: 0.5, g: -14, life: 1.1 }); fx.burst(e.x, e.y, 40, { k: 2, c: '#fff6ea', v: 12, s: 0.45, g: -14, life: 1.1 }); fx.tag('Evicted', e.x, e.y, 'huge', 1); S.stop = 0.16; }, rebuild(e) { snd.play('fuse'); fx.ring(e.x, e.y, 5, '#fff6ea', 0.8); }, plate(e) { snd.play('break'); gfx.bump(0.6); fx.burst(e.x, e.y, 34, { k: 2, c: '#d9cfc6', v: 11, s: 0.4, g: -12, life: 0.9 }); fx.tag('Plate broken', e.x, e.y, 'good', 0.8); }, lamp(e) { snd.play('take'); fx.ring(e.x, e.y, 2, '#ffe07a'); fx.burst(e.x, e.y, 14, { c: '#ffe07a', v: 6 }); if (e.all) { fx.tag('Exposed', 0, 1, 'huge'); gfx.bump(0.5); snd.play('refresh'); } }, squeeze() { snd.play('break'); gfx.bump(1); fx.tag('The walls close in', 0, 1, 'bad'); }, deflate(e) { fx.tag('Pfft', e.x, e.y, 'good', 1.4); fx.bubbles(e.x, e.y + 1, 14, 0.4); }, curl(e) { fx.tag('Curled up', e.x, e.y, 'dim', 1.3); },
  turn() { bell.load(w.current); S.aimKey = ''; hints(); }, swap() {},
};
const CALL = { surge: 'Surge', split: 'Split', blowout: 'Blowout' };
function broke(e) {
  const big = e.kind !== 'surge', col = { surge: '#ffc04a', split: '#ff7ab8', blowout: '#ff5a3a' }[e.kind]; snd.play(e.kind); document.querySelectorAll('.pop.call').forEach((n) => (n.className = 'pop')); fx.tag(CALL[e.kind], 0, 2.6, 'call ' + e.kind);
  gfx.fu.uFlash.value = (big ? 1 : 0.55) * (gfx.motion ? 1 : 0.3) * (run.zone === 0 ? 0.5 : 1); gfx.fu.uCA.value = big ? 4 : 2; gfx.bump(e.kind === 'blowout' ? 1.1 : big ? 0.8 : 0.5); gfx.wave(e.x, e.y, big ? 1.8 : 1.1); fx.ring(e.x, e.y, big ? 9 : 5, col, 0.6, 0.08); fx.ring(e.x, e.y, big ? 5 : 3, '#ffffff', 0.4); fx.burst(e.x, e.y, big ? 60 : 30, { c: col, v: big ? 19 : 13, s: 0.5, life: 0.7 });
  if (S.slow === 1) { S.slow = big ? 0.16 : 0.35; S.slowT = big ? 0.42 : 0.18; } const h = meta.hints; if ((h.pressure || 0) < 2) { h.pressure = (h.pressure || 0) + 1; w.shot.told = 1; ui.hint(e.kind === 'surge' ? 'Pressure broke. Your pearl has its move back.' : 'Keep lighting pegs in one shot and the pressure keeps breaking.'); }
}
function hints() { const h = meta.hints; if (w.fixtures.length && w.canRig() && (h.rig || 0) < 2) { h.rig = (h.rig || 0) + 1; ui.hint('Drag your rig anywhere on the board before the first drop.'); } else if ((h.aim || 0) < 1) { h.aim = 1; ui.hint(S.touch ? 'Drag to aim, let go to drop.' : 'Aim, then click to drop.'); } else if ((h.press || 0) >= 2 && (h.fam || 0) < 1) { h.fam = 1; ui.hint((S.touch ? 'Drag your aim over a creature to see what it is up to.' : 'Hover a creature to see what it is up to.')); } else ui.hint(''); R.saveMeta(meta); }
function flightHints() { const h = meta.hints, s = w.shot; if (S.pressed) { S.pressed = false; h.press = (h.press || 0) + 1; } if ((h.press || 0) < 2 && s.t > 0.35 && w.nextAbility()) ui.hint(w.nextAbility() === 'grapnel' || w.nextAbility() === 'coral' ? 'Hold to use this pearl. Let go to release.' : (S.touch ? 'Tap now to use this pearl.' : 'Click again now to use this pearl.')); else if ((h.charge || 0) < 2 && s.pegs > 3) { if (!s.told) { s.told = 1; h.charge = (h.charge || 0) + 1; } ui.hint('Pegs charge the pearl. Creatures take the charge.'); } else if (s.t > 0.5 && !s.told) ui.hint(''); }

// The last creature, a loaded pearl, and half a second to impact.
function killCam() {
  if (w.phase !== 'flight' || S.kill || w.over) return; const L = w.living(); if (L.length !== 1) return; const c = L[0]; if (c.shell > 0 || c.curl) return;
  for (const b of w.balls) { const need = b.charge * w.shot.mult * (c.kind === 'chandelier' ? (c.lamps.every((l) => l.lit) ? 2 : 0.4) : 1); if (need < c.hp) continue; for (const o of w.bodies(c)) { if (o.part === 'lamp') continue; const dx = o.x - b.x, dy = o.y - b.y, d = hyp(dx, dy) - o.r - b.r, v = hyp(b.vx, b.vy) || 1, dir = (dx * b.vx + dy * b.vy) / (hyp(dx, dy) * v); if (d < 3.4 && d > 0 && dir > 0.93 && !(c.kind === 'hermit' && b.y > o.y + 0.5 * o.r && !b.slam)) { S.kill = true; S.slow = 0.12; S.slowT = 1.3; gfx.focus.x = (o.x + b.x) / 2; gfx.focus.y = (o.y + b.y) / 2; gfx.focus.k = 0.8; snd.muffle(true); snd.play('last'); return; } } }
}

// ── clock ────────────────────────────────────────────────────
let last = performance.now(), T = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); last = now; tick(raw);
}
function tick(raw) {
  T += raw; let dt = raw; const run1 = w && S.screen !== 'title' && !S.paused;
  if (run1) {
    if (S.stop > 0) { S.stop -= raw; dt *= 0.04; }
    if (S.slowT > 0) { S.slowT -= raw; if (S.slowT <= 0) { S.slow = 1; gfx.focus.k = 0; if (w.phase !== 'lost') snd.muffle(false); } } dt *= S.slow < 1 ? S.slow : (S.fast ? 2.2 : 1) * (w.phase === 'flight' ? 1 + clamp((w.shot.t - 12) / 8, 0, 0.8) : 1);
    S.acc = Math.min(S.acc + dt, 0.12); while (S.acc >= STEP) { S.acc -= STEP; w.step(STEP); if (S.slow === 1) killCam(); }
    const ev = w.events.splice(0); for (const e of ev) ON[e.type]?.(e); if (!w) { gfx.frame(raw, raw); return; }
    if (w.phase === 'flight') flightHints();
    if (w.phase === 'aim') { const k = [S.angle.toFixed(4), w.current.id, w.turn, w.inks.length, (T * 12) | 0].join(); if (k !== S.aimKey) { S.aimKey = k; S.aim = w.preview(S.angle); } } else S.aim = null;
    { const s = w.shot, h = s && (w.phase === 'flight' || w.phase === 'resolve') ? Math.min(1, s.level * 0.19 + Math.min(0.12, s.pegs * 0.002)) : 0; gfx.heatT = h; snd.heat = h; }
    gfx.fu.uLow.value = w.air / w.maxAir < 0.3 ? 1 : 0; if (S.screen === 'fight') { ui.hud(run, w, ZONES[run.zone], depth()); ui.load(w, swap, () => { if (live() && !w.reckless(S.angle)) snd.play("nope"); }); ui.syncTags(w, gfx); ui.tally(w, gfx); }
    const b = w.balls.reduce((a, q) => (!a || q.charge > a.charge ? q : a), null), P = $('#payload'); if (b && b.charge > 0 && w.phase === 'flight') { P.hidden = false; const q = gfx.project(b.x, b.y); P.style.transform = `translate(${clamp(q.x + 20, 8, gfx.w - 110)}px,${q.y - 40}px) scale(${Math.min(1.7, 0.9 + b.charge * 0.006)})`; if (P.c !== b.charge || P.m !== w.shot.mult) { P.c = b.charge; P.m = w.shot.mult; P.children[0].textContent = b.charge; P.children[1].textContent = w.shot.mult > 1 ? '×' + w.shot.mult : ''; } } else P.hidden = true;
    pegs.update(w, dt, T); const look = b || S.mouse; beasts.update(w, dt, T, w.phase === 'aim' ? S.mouse : look);
    for (const m of rigM) { const f = m.f; m.k = damp(m.k, 1, 6, raw); m.position.set(m.end ? f.x2 : f.x, m.end ? f.y2 : f.y, 0); const g = S.drag === m ? 1.12 : w.canRig() ? 1 + Math.sin(T * 4) * 0.025 : 1; m.tick?.(f, w, dt, T); if (f.type !== 'bumper' || w.t - f.kick > 0.4) m.scale.setScalar(m.k * g); }
    bell.update(raw, T, w.phase === 'aim' ? S.angle : bell.a, w.phase === 'aim' ? S.mouse : look); gfx.walls(w.wallL, w.wallR, w.has('open')); fx.update(w, dt, T, S.aim);
  } else { gfx.fu.uLow.value = 0; gfx.heatT = 0; snd.heat = 0; if (w) { pegs.update(w, 0, T); beasts.update(w, 0, T, S.mouse); } else { pegs.g.children.forEach((m) => (m.count = 0)); fx.aim.count = 0; fx.aimEnd.visible = false; titleLife(raw); } bell.update(raw, T, Math.sin(T * 0.5) * 0.5, w ? S.mouse : { x: gfx.look.x * 9, y: gfx.look.y * 9 - 4 }); fx.update(w && S.paused ? null : w, raw, T, null); S.screen === 'title' ? gfx.walls(-24, 10.5, false) : gfx.walls(-HALF, HALF, false); }
  gfx.board.visible = S.screen !== 'map' || !!w; gfx.board.position.x = damp(gfx.board.position.x, S.screen === 'title' && !gfx.portrait ? 5.2 : 0, 3, raw); gfx.fu.uDim.value = damp(gfx.fu.uDim.value, S.paused ? 1 : 0, 8, raw); gfx.frame(dt < raw && S.slow < 1 ? dt : raw, raw);
}
let idle = 0; function titleLife(dt) { idle -= dt; if (idle < 0) { idle = 0.5; fx.bubbles((Math.random() - 0.5) * 15, -10, 3, 0.6); } }

// ── start ────────────────────────────────────────────────────
apply(); home(); tick(0.016); requestAnimationFrame(frame);
Promise.race([document.fonts?.ready || 0, new Promise((r) => setTimeout(r, 1800))]).then(() => { $('#boot').classList.add('gone'); setTimeout(() => $('#boot').remove(), 700); });
self.claude?.hot?.snapshot?.(() => ({}));
// For testing from the console.
self.ff = { run4: (sec) => { for (let i = 0; i < sec * 60; i++) tick(1 / 60); }, get w() { return w; }, get run() { return run; }, set run(v) { run = v; }, S, meta, gfx, fx, ui, R, tick, chart, begin, enter: (n) => { node = n; enter(); }, OMENS };

// Menus and readouts. Pure DOM: main.js tells it what to show and gets callbacks.
import { LEVELS, TROUGH } from './world.js';
import { THREE, C, toy } from './gfx.js';
import { pearlMesh, fixtureMesh, disposeTree } from './props.js';
import { beastPortrait } from './beasts.js';
import { CORES, INLAYS, FIXTURES, OMENS, PEGS, BELLS, ZONES, UNLOCKS, pearlName } from './content.js';
import { KINDS } from './creatures.js';
import { GLYPH, FLAG, flag } from './icons.js';
import { clamp } from './util.js';

export const $ = (s, r = document) => r.querySelector(s);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// Little portraits, rendered once from the real 3D models.
export class Thumbs {
  constructor(gfx) { this.gfx = gfx; this.cache = new Map(); this.S = 176; this.rt = new THREE.WebGLRenderTarget(this.S, this.S, { type: THREE.FloatType, samples: 4 }); this.cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60); this.scene = new THREE.Scene(); const h = new THREE.HemisphereLight('#fff', '#2a5a70', 1.6), k = new THREE.DirectionalLight('#fff', 2.8); k.position.set(-3, 5, 5); this.scene.add(h, k); this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = this.S; this.buf = new Float32Array(this.S * this.S * 4); }
  shot(key, make, size, tick) {
    if (this.cache.has(key)) return this.cache.get(key);
    const r = this.gfx.renderer, o = make(), S = this.S; this.scene.environment = this.gfx.env.texture; this.scene.add(o); o.rotation.y = 0.35; tick?.(o); this.cam.position.set(0, 0.15 * size, size * 2.6); this.cam.lookAt(0, 0, 0);
    const cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.setClearColor('#000', 0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.readRenderTargetPixels(this.rt, 0, 0, S, S, this.buf); r.setRenderTarget(null); r.setClearColor(cc, ca);
    const x = this.cv.getContext('2d'), im = x.createImageData(S, S), b = this.buf; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = ((S - 1 - j) * S + i) * 4, k = (j * S + i) * 4, a = clamp(b[q + 3], 0, 1); for (let n = 0; n < 3; n++) { let v = b[q + n]; if (a > 0.001 && a < 1) v /= a; v = v / (1 + Math.max(v - 0.75, 0) * 0.55); im.data[k + n] = 255 * clamp(v <= 0.0031 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055, 0, 1); } im.data[k + 3] = 255 * a; } x.putImageData(im, 0, 0);
    this.scene.remove(o); disposeTree(o); const u = this.cv.toDataURL('image/png'); this.cache.set(key, u); return u;
  }
  pearl(cores) { return this.shot('p' + cores.join('+'), () => pearlMesh(cores, 0.33), 0.92, (o) => { o.body.rotation.set(0.25, cores[0] === 'gemini' ? 1.1 : -0.3, 0.2); }); }
  fixture(id) { const f = { x: 0, y: 0, kick: -9, used: false }; return this.shot('f' + id, () => { const g = new THREE.Group(), m = fixtureMesh(id, 0); if (id === 'eddy') m.scale.setScalar(0.5); if (id === 'vent') m.position.y = -1.3; g.add(m); g.m = m; return g; }, id === 'net' || id === 'eddy' ? 4 : id === 'wheel' ? 3.8 : id === 'vent' ? 4.2 : 2.5, (o) => o.m.tick?.(f, { t: 1 }, 0.1, 1)); }
  beast(kind) { const big = { landlord: 7.6, chandelier: 8.6, quiet: 6.4, eel: 5.4, claw: 3.2 }[kind] || 3.5; return this.shot('b' + kind, () => { const g = new THREE.Group(), v = beastPortrait(kind); if (kind === 'landlord') v.position.y = -1.6; if (kind === 'chandelier') v.position.y = -1; if (kind === 'eel') v.position.x = 1.2; if (kind === 'drifter') v.position.y = 0.6; g.add(v); g.v = v; return g; }, big, (o) => { const w = { t: 5, turn: 1 }; for (let i = 0; i < 12; i++) o.v.tick(o.v.c, w, 1.2, 0.1); for (const e of o.v.eyes) e.look(0.3, 0.8, 0); }); }
}

export class Ui {
  constructor(thumbs, snd) {
    this.th = thumbs; this.snd = snd; this.scr = $('#screen'); this.tipE = $('#tip'); this.tagE = $('#tags'); this.tags = new Map();
    const over = (e) => { const t = e.target.closest?.('[data-tip]'); if (t) this.tip(t.dataset.tip, e.clientX, e.clientY); else if (this.tipOn === 'dom') this.tip(null); };
    addEventListener('pointerover', over); addEventListener('pointerdown', over); this.scr.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && b !== this.lastB) this.snd.play('hover'); this.lastB = b; });
  }
  tip(html, x, y, src = 'dom') { if (!html) { this.tipE.hidden = true; this.tipOn = null; return; } this.tipOn = src; this.tipE.innerHTML = html; this.tipE.hidden = false; const r = this.tipE.getBoundingClientRect(); this.tipE.style.left = clamp(x + (x > innerWidth / 2 ? -r.width - 16 : 16), 8, innerWidth - r.width - 8) + 'px'; this.tipE.style.top = clamp(y - r.height / 2, 8, innerHeight - r.height - 8) + 'px'; }
  clear() { document.querySelectorAll('.banner').forEach((b) => b.remove()); this.scr.replaceChildren(); this.tip(null); }
  show(html, cls = '') { const n = el(`<div class="pane ${cls}">${html}</div>`); this.scr.replaceChildren(n); this.tip(null); return n; }
  on(n, sel, fn, s = 'click') { n.querySelectorAll(sel).forEach((b, i) => b.addEventListener('click', () => { this.snd.start(); if (s) this.snd.play(s); fn(b, i); })); }
  banner(t, s = '') { document.querySelectorAll('.banner').forEach((b) => b.remove()); const n = el(`<div class="banner"><h2>${t}</h2><p>${s}</p></div>`); document.body.append(n); setTimeout(() => n.remove(), 2100); }

  // ── pieces ──
  actLine(cores) { return cores.map((c) => `<b>${CORES[c].act}.</b> ${CORES[c].text}`).join(' '); }
  chips(p) { return p.inlays.length ? `<span class="inl">${p.inlays.map((i) => `<span class="chip" style="--c:${INLAYS[i].c}" data-tip="<b>${INLAYS[i].name}</b>${INLAYS[i].text}">${GLYPH[i]}${INLAYS[i].name}</span>`).join('')}</span>` : ''; }
  pearl(p, tag = 'button', dis = false) { return `<${tag} class="pearl" ${dis ? 'disabled' : ''} data-id="${p.id}"><img src="${this.th.pearl(p.cores)}" alt=""><span><h3>${pearlName(p)}</h3><p>${this.actLine(p.cores)}</p>${this.chips(p)}</span></${tag}>`; }
  card(c, i, foot = '', dis = false) {
    const D = { core: ['Pearl', CORES], inlay: ['Inlay, fits any pearl', INLAYS], fixture: ['Rig, bolts to the board', FIXTURES], omen: ['Omen, changes a rule', OMENS] }[c.kind], d = D[1][c.id];
    const pic = c.kind === 'core' ? `<img src="${this.th.pearl([c.id])}" alt="">` : c.kind === 'fixture' ? `<img src="${this.th.fixture(c.id)}" alt="">` : c.kind === 'inlay' ? `<span class="gly" style="color:${d.c}">${GLYPH[c.id]}</span>` : flag(c.id);
    const txt = c.kind === 'core' ? `<p>${d.passive}</p><p><b>${d.act}.</b> ${d.text}</p>${c.inlay ? `<span class="inl"><span class="chip" style="--c:${INLAYS[c.inlay].c}" data-tip="<b>${INLAYS[c.inlay].name}</b>${INLAYS[c.inlay].text}">${GLYPH[c.inlay]}${INLAYS[c.inlay].name}</span></span>` : ''}` : `<p>${d.text}</p>`;
    return `<button class="card ${c.kind}" style="--i:${i}" ${dis ? 'disabled' : ''}><span class="pic">${pic}</span><span class="txt"><span class="kind">${D[0]}</span><h3>${d.name}</h3>${txt}</span>${foot ? `<span class="foot">${foot}</span>` : '<span></span>'}</button>`;
  }

  // ── screens ──
  title(o) {
    const n = this.show(`<h1>Fathom<br>fall</h1><p>Drop pearls from a diving bell. Charge them on the way down, then hit something large. Build a machine that has no business working.</p><div class="row">${o.run ? '<button class="btn hot" data-k="cont">Continue the dive</button>' : ''}<button class="btn ${o.run ? 'ghost' : 'hot'}" data-k="new">New dive</button><button class="btn ghost" data-k="set">Settings</button></div>`, 'title');
    this.on(n, '[data-k]', (b) => o[b.dataset.k]());
  }
  bells(meta, pick, back) {
    const n = this.show(`<div class="head"><h2>Choose a bell</h2><p>Each one comes with its own pearls and habits.</p></div><div class="cards">${BELLS.map((b, i) => { const lock = meta.salvage < b.need; return `<button class="card bell" style="--i:${i}" ${lock ? 'disabled' : ''} data-id="${b.id}"><span class="pic"><span class="row" style="gap:0">${b.satchel.slice(0, 5).map((s) => `<img src="${this.th.pearl(s)}" alt="" style="width:62px;height:62px;margin:0 -7px">`).join('')}</span></span><span class="txt"><h3>${b.name}</h3><p>${lock ? `Salvage ${b.need - meta.salvage} more to raise this one.` : b.line}</p>${lock ? '' : `<p><b>${b.air} air.</b> ${[...b.fixtures.map((f) => FIXTURES[f].name), ...b.omens.map((f) => OMENS[f].name)].join(', ')}.</p>`}</span><span></span></button>`; }).join('')}</div><button class="btn ghost" style="color:#fff" data-back>Back</button>`, 'veil');
    this.on(n, '.card', (b) => pick(b.dataset.id)); this.on(n, '[data-back]', back);
  }
  map(run, can, peek, depth, go, bag) {
    const R = run.map, H = R.length, y = (r) => 8 + (r / (H - 1)) * 83, Z = ZONES[run.zone], names = { fight: 'Creatures', elite: 'Something worse', event: 'Unknown', trader: 'Trader', dock: 'Drydock' };
    const ph = innerWidth < 600, X = (n) => { const m = R[n.r].length; return ph && m > 1 ? 11 + (n.i / (m - 1)) * 78 + (m < 4 ? Math.sin(n.x * 90) * 3 : 0) : 12 + n.x * 80; }; let rope = ''; R.forEach((row, r) => row.forEach((a) => a.next.forEach((j) => { const b = R[r + 1][j], was = a.done && b.done, now = r === run.row && a.i === run.at; rope += `<path d="M${X(a)} ${y(r)}C${X(a)} ${y(r) + 8} ${X(b)} ${y(r + 1) - 8} ${X(b)} ${y(r + 1)}" fill="none" stroke="${was ? '#ffd23f' : now ? '#fbfdf8' : '#8fb3bf'}" stroke-opacity="${was || now ? 1 : 0.4}" stroke-width="${was || now ? 3.5 : 2}" stroke-dasharray="${was ? 'none' : '2 7'}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`; })));
    const n = this.show(`<header><div><h2>${Z.name}</h2><p>${Z.line}</p></div><div class="row"><span class="btn" style="pointer-events:none"><i class="coin"></i>${run.brass}</span><button class="btn" data-bag>Satchel</button></div></header><div class="sea"><svg class="rope" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${rope}</svg>${R.map((_, r) => `<span class="fath" style="top:${y(r)}%">${depth(r)} m</span>`).join('')}${R.flat().map((q) => { const ok = q.r === run.row + 1 && can.includes(q.i), here = q.r === run.row && q.i === run.at, f = ok && ['fight', 'elite', 'boss'].includes(q.type) ? peek(q) : q.type === 'boss' ? peek(q) : []; return `<button class="node ${q.type} ${ok ? 'can' : ''} ${q.done ? 'done' : ''} ${here ? 'here' : ''}" style="left:${X(q)}%;top:${y(q.r)}%" ${ok ? '' : 'disabled'} data-r="${q.r}" data-i="${q.i}">${q.type === 'boss' ? '' : `<span class="flag">${FLAG[q.type]}</span>`}${f.length ? `<span class="faces">${f.map((k) => `<img src="${this.th.beast(k)}" alt="${KINDS[k].name}" ${q.type === 'boss' ? 'style="width:118px;height:118px;margin-top:-34px"' : ''}>`).join('')}</span>` : ''}<span>${q.type === 'boss' ? KINDS[f[0]].name : names[q.type]}</span></button>`; }).join('')}</div>`, 'chart');
    this.on(n, '.node.can', (b) => go(+b.dataset.r, +b.dataset.i), 'launch'); this.on(n, '[data-bag]', bag); const c = n.querySelector('.node.can'); c?.scrollIntoView({ block: 'center' });
  }
  reward(cards, title, sub, take, skip) {
    const n = this.show(`<div class="head"><h2>${title}</h2><p>${sub}</p></div><div class="cards" style="--n:${cards.length}">${cards.map((c, i) => this.card(c, i)).join('')}</div><button class="btn ghost" style="color:#fff" data-skip>Leave it all, take 12 brass</button>`, 'veil');
    this.on(n, '.card', (b, i) => take(cards[i]), 'take'); this.on(n, '[data-skip]', skip, 'coin');
  }
  pick(run, o) { // choose one pearl
    const n = this.show(`<div class="head"><h2>${o.title}</h2><p>${o.sub || ''}</p></div><div class="pearls">${run.satchel.map((p) => this.pearl(p, 'button', !o.ok(p))).join('')}</div>${o.back ? '<button class="btn ghost" style="color:#fff" data-back>Back</button>' : ''}`, 'veil');
    this.on(n, '.pearl', (b) => o.done(run.satchel.find((p) => p.id === +b.dataset.id)), o.snd || 'take'); this.on(n, '[data-back]', o.back);
  }
  fuse(run, canFuse, done, back) {
    let a = null, b = null; const n = this.show(`<div class="head"><h2>Fuse two pearls</h2><p>One pearl, both abilities. The first you pick fires first. Inlays carry over, up to two.</p></div><div class="fuse"></div><div class="pearls">${run.satchel.map((p) => this.pearl(p)).join('')}</div><div class="row"><button class="btn hot" data-go disabled>Fuse them</button>${back ? '<button class="btn ghost" style="color:#fff" data-back>Back</button>' : ''}</div>`, 'veil'); const F = $('.fuse', n), go = $('[data-go]', n);
    const im = (p) => (p ? `<img src="${this.th.pearl(p.cores)}" alt="">` : '<span class="slot"></span>'), draw = () => { F.innerHTML = `${im(a)}<span>+</span>${im(b)}<span>=</span>${a && b ? `<img class="res" src="${this.th.pearl([a.cores[0], b.cores[0]])}" alt="">` : '<span class="slot res"></span>'}`; n.querySelectorAll('.pearl').forEach((e) => { const p = run.satchel.find((q) => q.id === +e.dataset.id); e.classList.toggle('on', p === a || p === b); e.disabled = p !== a && p !== b && (p.cores.length > 1 || (a && !canFuse(a, p)) || (a && b)); }); go.disabled = !(a && b); const nm = a && b && pearlName({ cores: [a.cores[0], b.cores[0]] }).toLowerCase(); go.textContent = nm ? `Make ${/^[aeiou]/.test(nm) ? 'an' : 'a'} ${nm}` : 'Fuse them'; };
    this.on(n, '.pearl', (e) => { const p = run.satchel.find((q) => q.id === +e.dataset.id); if (p === a) { a = b; b = null; } else if (p === b) b = null; else if (!a) a = p; else b = p; draw(); }); this.on(n, '[data-go]', () => { F.classList.add('go'); go.disabled = true; setTimeout(() => done(a, b), 850); }, 'fuse'); this.on(n, '[data-back]', back); draw();
  }
  choice(title, text, opts, art = '') { const n = this.show(`<div class="sheet">${art}<div style="display:grid;gap:8px"><h2>${title}</h2><p>${text}</p></div><div class="opts">${opts.map((o) => `<button class="opt" ${o.off ? 'disabled' : ''}><b>${o.label}</b><span>${o.text}</span></button>`).join('')}</div></div>`, 'veil mid'); this.on(n, '.opt', (b, i) => opts[i].go()); }
  shop(run, stock, o) {
    const n = this.show(`<div class="head"><h2>Trader</h2><p>A lantern, a counter, and nobody behind it. The prices are fair. You have <b>${run.brass} brass</b>.</p></div><div class="cards">${stock.map((c, i) => this.card(c, i, c.sold ? 'Sold' : `<i class="coin"></i>${c.price}`, c.sold || c.price > run.brass)).join('')}</div><div class="row"><button class="btn" data-k="patch" ${run.brass < 20 || run.air >= run.maxAir ? 'disabled' : ''}>Patch the bell, 15 air for 20 brass</button><button class="btn" data-k="scrap" ${run.brass < 18 || run.satchel.length < 3 ? 'disabled' : ''}>Throw a pearl overboard for 18</button><button class="btn hot" data-k="leave">Move on</button></div>`, 'veil');
    this.on(n, '.card', (b, i) => o.buy(stock[i]), 'coin'); this.on(n, '[data-k]', (b) => o[b.dataset.k]());
  }
  bag(run, back) {
    const pegs = Object.entries(PEGS).map(([k, v]) => `<div><span class="flag" style="border-radius:50%">${pegDot[k]}</span><span><b>${v.name}</b>${v.text}</span></div>`).join('');
    const n = this.show(`<div class="head"><h2>Satchel</h2><p>${run.satchel.length} pearls. You draw them in random order, then shuffle and start again.</p></div><div class="pearls">${run.satchel.map((p) => this.pearl(p, 'div')).join('')}</div>${run.fixtures.length || run.omens.length ? `<div class="legend">${run.fixtures.map((f) => `<div><img src="${this.th.fixture(f.type)}" alt=""><span><b>${FIXTURES[f.type].name}</b>${FIXTURES[f.type].text}</span></div>`).join('')}${run.omens.map((id) => `<div>${flag(id)}<span><b>${OMENS[id].name}</b>${OMENS[id].text}</span></div>`).join('')}</div>` : ''}<div class="legend">${pegs}</div><p class="press"><b>Pressure</b> builds with every peg you light in one shot, and carries over if it never breaks. At ${LEVELS[0]} pegs every pearl gets its move back. At ${LEVELS[1]} they all split in two. At ${LEVELS[2]} the whole board goes off and comes back.</p><p class="press"><b>Roe</b> spills from popped pegs and pelts anything below. What gets past is winched up to the trough. ${TROUGH} beads fills it, and your next drop tips the lot in.</p><button class="btn hot" data-back>Close</button>`, 'veil'); this.on(n, '[data-back]', back);
  }
  settings(m, o) {
    const s = m.opts, n = this.show(`<div class="sheet"><h2>${o.inRun ? 'Paused' : 'Settings'}</h2><label class="set" for="vM">Music<input id="vM" type="range" min="0" max="1" step="0.05" value="${s.music}"></label><label class="set" for="vS">Effects<input id="vS" type="range" min="0" max="1" step="0.05" value="${s.sfx}"></label><div class="set">Screen shake<span class="seg" data-o="motion"><button data-v="1">On</button><button data-v="0">Off</button></span></div><div class="set">Picture<span class="seg" data-o="quality"><button data-v="auto">Auto</button><button data-v="high">High</button><button data-v="low">Low</button></span></div><p>${this.touch ? 'Drag to aim, let go to drop. Tap mid-fall to use the pearl. Hold for pearls that say hold.' : 'Aim with the mouse, click to drop. Click again mid-fall to use the pearl. Hold for pearls that say hold. Q swaps, F doubles the speed, B opens the satchel.'}</p><div class="row" style="justify-content:flex-start"><button class="btn hot" data-back>${o.inRun ? 'Keep diving' : 'Done'}</button>${o.inRun ? '<button class="btn ghost" data-quit>Abandon the dive</button>' : ''}</div></div>`, 'veil mid');
    const paint = () => n.querySelectorAll('.seg button').forEach((b) => { const k = b.parentNode.dataset.o, v = k === 'motion' ? b.dataset.v === '1' : b.dataset.v; b.setAttribute('aria-pressed', s[k] === v); }); paint();
    $('#vM', n).oninput = (e) => { s.music = +e.target.value; o.change(); }; $('#vS', n).oninput = (e) => { s.sfx = +e.target.value; o.change(); }; $('#vS', n).onchange = () => this.snd.play('take'); this.on(n, '.seg button', (b) => { const k = b.parentNode.dataset.o; s[k] = k === 'motion' ? b.dataset.v === '1' : b.dataset.v; paint(); o.change(); }); this.on(n, '[data-back]', o.back); this.on(n, '[data-quit]', o.quit);
  }
  over(o) {
    const item = ([k, id]) => k === 'core' ? [`<img src="${this.th.pearl([id])}" alt="">`, CORES[id].name, CORES[id].text] : k === 'fixture' ? [`<img src="${this.th.fixture(id)}" alt="">`, FIXTURES[id].name, FIXTURES[id].text] : k === 'inlay' ? [`<span class="g" style="color:${INLAYS[id].c}">${GLYPH[id]}</span>`, INLAYS[id].name, INLAYS[id].text] : [flag(id), OMENS[id].name, OMENS[id].text];
    const next = UNLOCKS.find(([, , n]) => n > o.salvage), n = this.show(`<div class="sheet"><div style="display:grid;gap:8px"><h2>${o.won ? 'You reached the bottom' : 'The bell went quiet'}</h2><p>${o.text}</p></div><div class="tally"><div><b>${o.depth}</b>metres down</div><div><b>${o.best}</b>biggest hit</div><div><b>${o.pegs}</b>pegs lit</div><div><b>+${o.gain}</b>salvage</div></div>${o.found.length ? `<div class="found"><b>Found in the wreckage. These can now turn up on a dive.</b>${o.found.map((f) => { const [i, a, b] = item(f); return `<div>${i}<span><b>${a}.</b> ${b}</span></div>`; }).join('')}</div>` : next ? `<p>${next[2] - o.salvage} more salvage until the next find.</p>` : ''}<div class="row" style="justify-content:flex-start"><button class="btn hot" data-k="again">Dive again</button><button class="btn ghost" data-k="home">Surface</button></div></div>`, 'veil mid'); this.on(n, '[data-k]', (b) => o[b.dataset.k]());
  }

  // ── readouts ──
  hud(run, w, z, depth) {
    const air = w ? w.air : run.air, k = air / run.maxAir; $('#airN').textContent = air; for (const i of ['#airBar', '#airGhost']) $(i).style.transform = `scaleX(${k})`; $('#air').classList.toggle('low', k < 0.3); $('#zoneN').textContent = z.name; $('#depthN').textContent = depth + ' m'; const wv = w && w.waveMax > 1 ? `Wave ${w.waveN} of ${w.waveMax}` : ''; if (this.wv !== wv) { this.wv = wv; const q = $('#waveN'); if (q) { q.textContent = wv; q.hidden = !wv; } } $('#brassN').textContent = run.brass + (w ? w.brass : 0);
    const key = run.omens.join(); if (key !== this.omKey) { this.omKey = key; $('#omens').innerHTML = run.omens.map((id) => flag(id, `data-om="${id}" tabindex="0" data-tip="<b>${OMENS[id].name}</b>${OMENS[id].text}"`)).join(''); }
  }
  tally(w, gfx) { // the running count: grows and heats up with the shot
    const e = $('#tally'); if (!e) return; const s = w && (w.phase === 'flight' || w.phase === 'resolve') ? w.shot : null, on = !!s && s.pegs >= 6; if (this.tOn !== on) { this.tOn = on; e.classList.toggle('on', on); } if (!on) return;
    const p = gfx.project(0, -4.55), k = Math.min(1, s.pegs / 240); e.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(${(0.55 + k * 0.75).toFixed(3)})`;
    if (this.tP !== s.pegs) { this.tP = s.pegs; e.children[0].textContent = s.pegs; e.dataset.l = s.level; const b = e.children[0]; if (!this.tT || performance.now() - this.tT > 70) { this.tT = performance.now(); b.className = b.className === 'hit' ? 'hit b' : 'hit'; } } if (this.tD !== s.dealt) { this.tD = s.dealt; e.children[1].textContent = s.dealt ? s.dealt.toLocaleString() + ' damage' : 'pegs'; }
  }
  jolt() { const a = $('#air'); a.classList.remove('jolt'); void a.offsetWidth; a.classList.add('jolt'); }
  zap(id) { const e = $(`[data-om=${id}]`); if (e) { e.classList.remove('zap'); void e.offsetWidth; e.classList.add('zap'); } }
  load(w, swap, reckless) {
    const fl = w.phase === 'flight', v = fl ? w.shot.volleys[w.shot.volleys.length - 1] : null, p = fl ? v.pearl : w.current, nx = fl ? w.queue[0] : w.queue[1], key = [fl, p.id, p.cores.join(), v?.i, nx?.id, w.phase === 'aim', w.shot?.slept].join('|'); if (key === this.loadKey) return; this.loadKey = key;
    const uses = v ? v.abilities : p.cores.flatMap((c) => Array(CORES[c].uses).fill(c)), nextA = v ? v.abilities[v.i] : null, pips = `<span class="pips">${uses.map((_, i) => `<i class="${v && i < v.i ? 'off' : ''}"></i>`).join('')}</span>`, canSwap = w.phase === 'aim' || (fl && w.has('sleight') && !w.shot.slept);
    const act = fl ? (nextA ? `<b>${CORES[nextA].hold ? 'Hold' : this.touch ? 'Tap' : 'Click'}: ${CORES[nextA].act}.</b> ${CORES[nextA].text}` : 'Spent. Hope for the best.') : this.actLine(p.cores);
    $('#load').innerHTML = `<div class="now"><img src="${this.th.pearl(p.cores)}" alt=""><h3>${pearlName(p)}${pips}</h3></div><p class="act">${act}</p>${this.chips(p)}<div class="next"><img src="${this.th.pearl(nx.cores)}" alt="${pearlName(nx)}"><span>Next: ${pearlName(nx)}</span>${fl && w.has('reckless') ? '<button class="btn sm hot" data-rk>Drop too</button>' : ''}${canSwap || !(fl && w.has('reckless')) ? `<button class="btn sm" data-sw ${canSwap ? '' : 'disabled'}>Swap</button>` : ''}</div>`; const sw = $('#load [data-sw]'), rk = $('#load [data-rk]'); if (sw) sw.onclick = swap; if (rk) rk.onclick = reckless;
  }
  hint(t) { const h = $('#hint'); if (t) h.textContent = t; h.classList.toggle('on', !!t); }
  syncTags(w, gfx) {
    const seen = new Set();
    for (const c of w.creatures) { if (c.dead) continue; seen.add(c.id); let t = this.tags.get(c.id); if (!t) { t = el(`<div class="tag ${c.boss ? 'boss' : ''}"><span class="say"></span><span class="hp"><i class="g"></i><i class="h"></i><i class="s"></i><b></b></span></div>`); t.say = $('.say', t); t.g = $('.g', t); t.h = $('.h', t); t.s = $('.s', t); t.n = $('b', t); this.tagE.append(t); this.tags.set(c.id, t); }
      const top = c.kind === 'landlord' ? (c.shell > 0 ? 5 : 2) : c.r + 0.45, p = gfx.project(c.x, Math.max(-9.6, c.y - c.r) - 0.1), q = gfx.project(c.x, c.y + top); const low = p.y > gfx.h - 60, y = c.boss ? (gfx.portrait ? p.y : gfx.h - 66) : low ? q.y - 52 : p.y + 2; t.style.transform = `translate(${p.x}px,${y}px) translateX(-50%)`; t.style.opacity = c.boss || w.phase !== 'flight' || w.t - c.hitT < 1.2 ? 1 : 0.55;
      const i = c.intent, key = [i?.t, i?.n, i?.say, c.hp, c.shell, c.curl].join('|'); if (key !== t.key) { t.key = key; const k = Math.max(0, c.hp / c.max); t.h.style.transform = t.g.style.transform = `scaleX(${k})`; t.s.style.transform = `scaleX(${c.shell > 0 ? c.shell / c.shellMax : 0})`; t.n.textContent = c.shell > 0 ? `${c.shell} + ${c.hp}` : c.hp; t.say.style.display = i ? '' : 'none'; if (i) { t.say.className = 'say ' + (i.t === 'big' ? 'big' : i.n ? '' : 'calm'); t.say.innerHTML = GLYPH[i.t] + (i.n ? w.dmgScale(i.n) : ''); } } }
    for (const [id, t] of this.tags) if (!seen.has(id)) { t.remove(); this.tags.delete(id); }
  }
  clearTags() { this.tagE.replaceChildren(); this.tags.clear(); this.loadKey = null; this.tOn = null; $("#tally")?.classList.remove("on"); }
}
const dot = (a, b, d = '') => `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#0c5f7c"/><circle cx="12" cy="12" r="8" fill="${a}"/><circle cx="9.500" cy="9" r="2.500" fill="${b}"/>${d}</svg>`;
const pegDot = { pod: dot('#7ff0ff', '#ffffff', '<circle cx="12" cy="12" r="3" fill="#fff"/>'), shell: dot('#fff4df', '#fff'), amber: '<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#0c5f7c"/><path d="M12 3l8 9-8 9-8-9z" fill="#ffae1a"/><path d="M12 3l8 9h-8z" fill="#ffd77a"/></svg>', bloom: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#0c5f7c"/>${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="12" cy="7" r="3.500" fill="#ff5fb4" transform="rotate(${a} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="3" fill="#fff"/></svg>`, mine: dot('#2c2840', '#a7a2cc', '<path d="M12 1v3M12 20v3M1 12h3M20 12h3" stroke="#2c2840" stroke-width="2.500"/>'), brass: dot('#f3cf57', '#fff3b8', '<path d="M12 8v8" stroke="#a86c12" stroke-width="2.500"/>') };
export { toy, C };

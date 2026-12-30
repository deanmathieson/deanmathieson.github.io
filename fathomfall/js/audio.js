// All sound is synthesised here: no samples. Music is generated as you play.
import { clamp } from './util.js';
const SCALES = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 1, 5, 7, 8]];
const ROOT = [57, 53, 50];
const CHORDS = [[[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [2, 5, 9, 14]], [[0, 3, 7, 10], [-4, 0, 3, 8], [-7, -2, 1, 5], [3, 7, 10, 14]], [[0, 1, 7, 12], [-2, 1, 5, 10], [-4, 1, 3, 8], [0, 5, 7, 13]]];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Audio {
  constructor(o) { this.vol = o; this.zone = 0; this.mood = 'calm'; this.beat = 0; this.next = 0; this.seed = 7; this.lastPeg = 0; this.heat = 0; }
  start() {
    if (this.ac) { this.ac.state === 'suspended' && this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let a; try { a = this.ac = new AC(); } catch { return; }
    this.out = a.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.out.connect(a.destination);
    this.lp = a.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 19000; this.lp.connect(this.out);
    this.sfx = a.createGain(); this.mus = a.createGain(); this.sfx.connect(this.lp); this.mus.connect(this.lp); this.rev = a.createConvolver(); const n = a.sampleRate * 2.6, b = a.createBuffer(2, n, a.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * (0.55 - (0.45 * i) / n); d[i] = y * Math.pow(1 - i / n, 2.6); } } this.rev.buffer = b; this.wet = a.createGain(); this.wet.gain.value = 0.55; this.rev.connect(this.wet); this.wet.connect(this.lp);
    const nb = (this.noise = a.createBuffer(1, a.sampleRate, a.sampleRate)), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.setVol(); this.next = a.currentTime + 0.1; this.timer = setInterval(() => this.tick(), 60);
  }
  setVol() { if (!this.ac) return; this.sfx.gain.value = this.vol.sfx * 0.75; this.mus.gain.value = this.vol.music * 0.5; }
  muffle(on) { if (this.ac) this.lp.frequency.setTargetAtTime(on ? 520 : 19000, this.ac.currentTime, on ? 0.05 : 0.2); }
  tone(f, o = {}) {
    if (!this.ac) return; const a = this.ac, t = o.t || a.currentTime, g = a.createGain(), s = a.createOscillator(), d = o.d || 0.3; s.type = o.w || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + (o.td || d)); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v ?? 0.2, t + (o.a || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + (o.a || 0.004) + d); let n = s; if (o.lp) { const q = a.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.lp; n.connect(q); n = q; } n.connect(g); const p = a.createStereoPanner ? a.createStereoPanner() : null; if (p) { p.pan.value = clamp(o.pan || 0, -0.8, 0.8); g.connect(p); } const e = p || g; e.connect(o.bus || this.sfx); if (o.r) { const r = a.createGain(); r.gain.value = o.r * (o.bus === this.mus ? this.vol.music : this.vol.sfx); e.connect(r); r.connect(this.rev); } s.start(t); s.stop(t + d + (o.a || 0) + 0.05); if (o.det) s.detune.value = o.det;
  }
  hiss(o = {}) { if (!this.ac) return; const a = this.ac, t = o.t || a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), d = o.d || 0.2; s.buffer = this.noise; s.loop = true; f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8; f.frequency.setValueAtTime(o.f || 1200, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); g.gain.setValueAtTime(o.v ?? 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(o.bus || this.sfx); if (o.r) { const r = a.createGain(); r.gain.value = o.r; g.connect(r); r.connect(this.rev); } s.start(t, Math.random() * 0.8); s.stop(t + d + 0.05); }
  note(n, oct = 0) { const s = SCALES[this.zone], l = s.length; return ROOT[this.zone] + 12 * (oct + Math.floor(n / l)) + s[((n % l) + l) % l]; }
  bell(m, v, pan, t) { const f = hz(m); this.tone(f, { v, d: 0.55, pan, r: 0.35, t }); this.tone(f * 2.756, { v: v * 0.35, d: 0.14, pan, t }); this.tone(f * 5.4, { v: v * 0.12, d: 0.05, pan, t }); }

  // ── moments ──
  peg(n, x, kind) { if (!this.ac) return; const now = this.ac.currentTime; const t = Math.max(now, this.lastPeg + 0.022); if (t - now > 0.12) return; this.lastPeg = t; const k = n < 20 ? n : 8 + (n % 13); this.bell(this.note(k, 0), n > 60 ? 0.11 : 0.17, x / 11, t); if (kind === 'amber') { this.tone(hz(this.note(k + 2, 0)), { w: 'triangle', v: 0.13, d: 0.6, r: 0.5, t }); this.tone(hz(this.note(k + 4, 0)), { w: 'triangle', v: 0.12, d: 0.7, r: 0.5, t }); } if (kind === 'brass') this.tone(2600, { v: 0.07, d: 0.18, to: 3400, w: 'square', lp: 5000, t }); }
  play(id, o = {}) {
    if (!this.ac) return; const pan = (o.x || 0) / 11, t = this.ac.currentTime, k = clamp((o.n || 5) / 40, 0.1, 1);
    const S = {
      launch: () => { this.tone(180, { to: 62, d: 0.24, v: 0.42 }); this.hiss({ f: 500, to: 2400, d: 0.18, v: 0.16 }); },
      burst: () => this.hiss({ f: 3200, d: 0.05, v: 0.11, q: 2 }), wall: () => this.tone(230, { to: 120, d: 0.08, v: 0.12, w: 'triangle', pan }),
      fade: () => this.tone(hz(this.note(12 - ((o.i || 0) % 12), 0)), { d: 0.12, v: 0.045, w: 'triangle', pan }),
      hit: () => { this.tone(170 + k * 40, { to: 38, d: 0.26 + k * 0.4, v: 0.4 + k * 0.4, pan }); this.hiss({ f: 900 + k * 900, to: 160, d: 0.15 + k * 0.3, v: 0.2 + k * 0.32, r: k * 0.4 }); if (k > 0.45) [0, 2, 4].forEach((q) => this.tone(hz(this.note(q, -1)), { w: 'sawtooth', lp: 900, v: 0.1, d: 0.6, r: 0.6 })); },
      clank: () => { this.tone(1480, { d: 0.22, v: 0.12, pan, r: 0.3 }); this.tone(2230, { d: 0.16, v: 0.09, pan }); this.tone(340, { d: 0.06, v: 0.16, w: 'square', lp: 1200, pan }); },
      die: () => { this.tone(420, { to: 60, d: 0.45, v: 0.28, w: 'triangle', pan, r: 0.4 }); for (let i = 0; i < 5; i++) this.tone(300 + Math.random() * 700, { to: 900 + Math.random() * 900, d: 0.09, v: 0.1, t: t + 0.08 + i * 0.05, pan }); },
      explode: () => { this.tone(110, { to: 28, d: 0.55, v: 0.65 }); this.hiss({ f: 1600, to: 90, d: 0.5, v: 0.42, r: 0.4, type: 'lowpass' }); }, bumper: () => { this.tone(210, { to: 760, d: 0.13, v: 0.26, w: 'triangle', pan }); this.tone(980, { d: 0.09, v: 0.1, pan }); },
      ability: () => { this.tone(330, { to: 990, d: 0.16, v: 0.17, w: 'triangle', pan, r: 0.3 }); this.hiss({ f: 1800, to: 5200, d: 0.16, v: 0.09 }); }, refresh: () => { for (let i = 0; i < 10; i++) this.bell(this.note(i, 0), 0.075, (i - 5) / 7, t + i * 0.042); this.hiss({ f: 300, to: 2600, d: 0.7, v: 0.13, r: 0.3 }); },
      lasso: () => { [0, 2, 4, 7].forEach((q, i) => this.bell(this.note(q, 1), 0.12, 0, t + i * 0.04)); }, arc: () => this.hiss({ f: 4200, to: 1900, d: 0.11, v: 0.13, q: 5 }), spark: () => this.hiss({ f: 6000, to: 3000, d: 0.05, v: 0.06, q: 4 }),
      surge: () => { this.tone(90, { to: 44, d: 0.5, v: 0.6 }); this.tone(220, { to: 1320, d: 0.28, v: 0.2, w: 'sawtooth', lp: 3200, r: 0.4 }); [0, 2, 4].forEach((q, i) => this.bell(this.note(q + 5, 0), 0.16, 0, t + i * 0.035)); },
      split: () => { this.tone(70, { to: 34, d: 0.8, v: 0.75 }); this.hiss({ f: 400, to: 7000, d: 0.35, v: 0.3, r: 0.4 }); [0, 2, 4, 5, 7].forEach((q, i) => { this.bell(this.note(q + 5, 0), 0.17, i % 2 ? 0.6 : -0.6, t + i * 0.045); this.tone(hz(this.note(q, 0)), { w: 'sawtooth', lp: 2200, v: 0.09, d: 0.5, r: 0.5, t: t + i * 0.045 }); }); },
      blowout: () => { this.tone(58, { to: 24, d: 1.6, v: 0.95 }); this.hiss({ f: 3000, to: 80, d: 1.4, v: 0.6, r: 0.7, type: 'lowpass' }); [0, 4, 7, 12, 16].forEach((q) => this.tone(hz(ROOT[this.zone] + q - 12), { w: 'sawtooth', lp: 1800, v: 0.12, d: 1.5, r: 0.8 })); },
      tick: () => { if (t - (this.lastTick || 0) < 0.028) return; this.lastTick = t; this.tone(1500 + Math.random() * 1700, { d: 0.045, v: 0.05, w: 'triangle', pan }); }, tip: () => { this.tone(90, { to: 300, d: 0.5, v: 0.3, w: 'sawtooth', lp: 900 }); this.hiss({ f: 900, to: 5000, d: 1.1, v: 0.34, r: 0.3 }); for (let i = 0; i < 26; i++) this.tone(1300 + Math.random() * 2200, { d: 0.06, v: 0.06, w: 'triangle', t: t + 0.12 + i * 0.034, pan: Math.random() * 1.4 - 0.7 }); }, full: () => [0, 2, 4, 7].forEach((q, i) => this.bell(this.note(q + 5, 0), 0.13, 0, t + i * 0.05)),
      pop: () => this.tone(180 + (o.i || 0) * 14, { to: 60, d: 0.09, v: 0.16, w: 'triangle', pan }), parting: () => { this.hiss({ f: 500, to: 4200, d: 0.5, v: 0.24, r: 0.3 }); this.tone(140, { to: 420, d: 0.45, v: 0.2, w: 'sawtooth', lp: 1200 }); }, mote: () => this.tone(hz(this.note((o.i || 0) % 14, 0)), { d: 0.1, v: 0.07, w: 'triangle', pan }),
      comet: () => { this.tone(240, { to: 1500, d: 0.22, v: 0.24, w: 'sawtooth', lp: 3600, pan }); this.hiss({ f: 1200, to: 7000, d: 0.3, v: 0.26, pan }); this.tone(100, { to: 50, d: 0.2, v: 0.4 }); }, pipe: () => this.tone(150, { to: 620, d: 0.22, v: 0.22, w: 'sine', pan, r: 0.4 }), gong: () => [98, 147.6, 233, 312, 471].forEach((f, i) => this.tone(f, { d: 2.4 - i * 0.35, v: 0.2 / (i + 1), r: 0.6 })),
      hurt: () => { this.tone(82, { to: 40, d: 0.65, v: 0.7, w: 'triangle' }); this.tone(233, { d: 0.8, v: 0.14, r: 0.6 }); this.tone(247, { d: 0.8, v: 0.12, r: 0.6 }); this.hiss({ f: 500, d: 0.25, v: 0.3, type: 'lowpass' }); }, bite: () => this.hiss({ f: 260, to: 1500, d: 0.36, v: 0.2 }), coin: () => { this.tone(1760, { d: 0.09, v: 0.09, w: 'square', lp: 6000 }); this.tone(2349, { d: 0.22, v: 0.09, w: 'square', lp: 6000, t: t + 0.06 }); },
      ink: () => this.hiss({ f: 900, to: 120, d: 0.8, v: 0.3, type: 'lowpass' }), crust: () => this.hiss({ f: 2400, d: 0.06, v: 0.1, q: 3 }), crack: () => { this.hiss({ f: 2800, d: 0.07, v: 0.24, q: 2 }); this.tone(520, { to: 260, d: 0.06, v: 0.12, w: 'square', lp: 1800 }); }, break: () => { this.hiss({ f: 1200, to: 200, d: 0.9, v: 0.5, r: 0.5 }); this.tone(120, { to: 30, d: 0.9, v: 0.6 }); },
      click: () => { this.tone(520, { to: 380, d: 0.05, v: 0.13, w: 'triangle' }); this.hiss({ f: 2600, d: 0.02, v: 0.06 }); }, hover: () => this.tone(760, { d: 0.03, v: 0.035, w: 'triangle' }), take: () => [0, 2, 4, 5].forEach((q, i) => this.bell(this.note(q, 0), 0.15, 0, t + i * 0.06)), nope: () => this.tone(150, { to: 110, d: 0.14, v: 0.16, w: 'square', lp: 600 }), fuse: () => { this.tone(80, { to: 640, d: 0.7, v: 0.25, w: 'sawtooth', lp: 1400, r: 0.4 }); this.hiss({ f: 300, to: 5000, d: 0.7, v: 0.16 }); [0, 4, 7].forEach((q) => this.tone(hz(this.note(q, 0)), { v: 0.12, d: 1.4, r: 0.7, t: t + 0.68, w: 'triangle' })); },
      win: () => [0, 2, 4, 5, 7, 9].forEach((q, i) => { this.bell(this.note(q, 0), 0.16, 0, t + i * 0.085); this.tone(hz(this.note(q, -1)), { w: 'triangle', d: 0.9, v: 0.07, r: 0.5, t: t + i * 0.085 }); }), lose: () => [7, 5, 4, 2, 0].forEach((q, i) => this.tone(hz(this.note(q, -1)), { w: 'triangle', d: 1.3, v: 0.16, r: 0.6, t: t + i * 0.24 })), last: () => { this.tone(44, { d: 1.6, v: 0.5 }); this.hiss({ f: 6000, to: 200, d: 1.2, v: 0.12 }); }, grow: () => this.tone(480 + Math.random() * 320, { to: 900, d: 0.05, v: 0.05 }),
    }; S[id]?.();
  }
  // ── the score: slow chords, a wandering pluck, a pulse when things get tense ──
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  tick() {
    const a = this.ac; if (a.state !== 'running') { this.next = a.currentTime + 0.1; return; } const H = this.heat, spb = 60 / ((this.mood === 'boss' ? 104 : this.mood === 'fight' ? 88 : 72) + H * 34) / 2;
    while (this.next < a.currentTime + 0.25) {
      const t = this.next, b = this.beat++, bar = Math.floor(b / 16), s = b % 16, ch = CHORDS[this.zone][bar % 4], R = ROOT[this.zone], M = this.mus, hot = this.mood !== 'calm';
      if (s === 0) ch.forEach((n, i) => { for (const d of [-6, 6]) this.tone(hz(R + n), { bus: M, t, w: 'sawtooth', lp: 420 + this.zone * 60 + (hot ? 260 : 0) + H * 900, a: 1.2, d: spb * 15, v: 0.034, det: d + i, r: 0.28 }); });
      if (s % 8 === 0) this.tone(hz(R + ch[0] - 24), { bus: M, t, w: 'triangle', d: spb * 6, v: 0.2, a: 0.02 }); if (hot && (s % 8 === 3 || s % 8 === 6)) this.tone(hz(R + ch[0] - 12), { bus: M, t, w: 'triangle', d: spb * 1.2, v: 0.12, lp: 500 });
      if (this.rnd() < (hot ? 0.42 : 0.26)) { const n = ch[Math.floor(this.rnd() * 4)] + (this.rnd() < 0.4 ? 12 : 0) + 12; this.tone(hz(R + n), { bus: M, t, w: 'triangle', d: 0.6, v: 0.055, r: 0.5, pan: this.rnd() * 1.4 - 0.7 }); }
      if (hot && H > 0.1) { // the band joins in as the pressure climbs
        for (const h of [0, 0.5]) this.tone(hz(R + ch[(s + h * 2) % 4] + (s % 4 < 2 ? 12 : 24)), { bus: M, t: t + h * spb, w: 'sawtooth', lp: 900 + H * 2600, d: 0.09, v: 0.03 + H * 0.035, pan: h ? 0.5 : -0.5 });
        if (H > 0.3 && s % 2 === 0) this.tone(120, { bus: M, t, to: 38, d: 0.17, v: 0.34 }); if (H > 0.3 && s % 4 === 2) this.hiss({ bus: M, t, f: 1900, d: 0.13, v: 0.17, r: 0.2 }); if (H > 0.5) this.tone(hz(R + ch[0] - 12), { bus: M, t, w: 'sawtooth', lp: 420 + H * 900, d: spb * 0.8, v: 0.1 }); }
      if (hot) { if (s % 4 === 0) this.tone(96, { bus: M, t, to: 40, d: 0.16, v: 0.24 }); if (s % 2 === 1) this.hiss({ bus: M, t, f: 7200, d: 0.03, v: 0.035, type: 'highpass' }); if (s % 8 === 4) this.hiss({ bus: M, t, f: 1700, d: 0.09, v: 0.07 }); } if (this.mood === 'boss' && s % 2 === 0) this.tone(hz(R + ch[(s / 2) % 4] - 12), { bus: M, t, w: 'sawtooth', lp: 700, d: 0.12, v: 0.055 }); this.next += spb;
    }
  }
}

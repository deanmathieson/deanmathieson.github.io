// Glyphs and signal flags, drawn as inline SVG.
const g = (d, o = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${o} aria-hidden="true">${d}</svg>`;
const F = 'fill="currentColor" stroke="none"';
export const GLYPH = {
  // intents
  bite: g(`<path d="M3 6h18M5 6l2 6 2.500-6 2.500 6 2.500-6L17 12l2-6M4 19h16M6.500 19 8 15.500 9.800 19M14.200 19 16 15.500 17.500 19"/>`),
  big: g(`<path ${F} d="m12 1.500 2.600 6 6.400-1.600-3.200 5.700 4.700 4.500-6.500.6L14.600 23 11 17.600 5 20.300l1.700-6.200L1.500 10.500l6.300-.9z"/>`),
  charge: g(`<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>`),
  ink: g(`<path ${F} d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>`), eat: g(`<path ${F} d="M12 2a10 10 0 1 0 8.500 15.300L12 12l8.500-5.300A10 10 0 0 0 12 2z"/><circle cx="21" cy="12" r="1.600" ${F}/>`),
  lay: g(`<path d="M12 3c4 0 6.500 6 6.500 10.500a6.500 6.500 0 0 1-13 0C5.500 9 8 3 12 3z"/><path d="M9 14a3 3 0 0 0 3 3"/>`), shove: g('<path d="M9 12H2m0 0 3-3m-3 3 3 3M15 12h7m0 0-3-3m3 3-3 3M12 5v14"/>'),
  crust: g('<path d="M3 20c0-6 3-9 5-9s3 2 4 2 2-6 4-6 5 6 5 13z"/><path d="M8 15v2M16 12v3"/>'), climb: g('<path d="M12 21V4m0 0L6 10m6-6 6 6"/>'), idle: g(`<circle cx="5" cy="12" r="1.800" ${F}/><circle cx="12" cy="12" r="1.800" ${F}/><circle cx="19" cy="12" r="1.800" ${F}/>`), squeeze: g('<path d="M2 4v16M22 4v16M5 12h5m0 0L8 10m2 2-2 2M19 12h-5m0 0 2-2m-2 2 2 2"/>'),
  // inlays
  static: g(`<path ${F} d="M13.500 1.500 4 14h7l-1.500 8.500L20 9.500h-7.500z"/>`), skip: g('<path d="M2 18c2-9 5-9 7 0 1.500-6 3.500-6 5 0 1-4 2.500-4 3.500 0"/><circle cx="20.500" cy="15" r="1.800"/>'), hatch: g('<path d="M3 12c4-6 10-6 13 0-3 6-9 6-13 0zM16 12l5-4v8z"/><circle cx="7.500" cy="11" r=".8"/>'), ticket: g('<path d="M3 7h18v3.500a2 2 0 0 0 0 3.500V17H3v-3a2 2 0 0 0 0-3.500zM14 7v10" stroke-dasharray="none"/>'), halo: g(`<circle cx="12" cy="12" r="3.500" ${F}/><circle cx="12" cy="12" r="9" stroke-dasharray="3 3.300"/>`), pour: g('<path d="M4 7h16M6 11v3M10 11v6M14 11v4M18 11v7M10 20.500v.5M14 18.500v.5"/>'), mirror: g('<path d="M12 2v20M8.500 6 3 18h5.500zM15.500 6 21 18h-5.500z"/>'), hot: g('<path d="M12 22c-4.500 0-7-3-7-6.500C5 11 9 10 8.500 4c4 1.500 5 5 5 7 1-.7 1.500-2 1.500-3 2.500 2 4 4.500 4 7.500 0 3.500-2.500 6.500-7 6.500z"/>'), spread: g(`<circle cx="12" cy="12" r="3" ${F}/><circle cx="4.500" cy="6" r="2"/><circle cx="19.500" cy="6" r="2"/><circle cx="12" cy="21" r="2"/><path d="M9.500 10 6 7.200M14.500 10 18 7.200M12 15v4"/>`), barb: g('<path d="M16 3v11a5.500 5.500 0 0 1-11 0v-2l3.500 3M13 3h6"/>'),
  flag: g('<path d="M5 22V3h14l-3.500 5L19 13H5"/>'),
};
const R = '#f0443a', Y = '#ffd23f', B = '#1f55d8', W = '#fbfdf8', K = '#0b1d2c';
const f = (bg, d, w = 24) => `<svg viewBox="0 0 ${w} 24" preserveAspectRatio="none" aria-hidden="true"><rect width="${w}" height="24" fill="${bg}"/>${d}</svg>`;
const r = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`, p = (d, c) => `<path d="${d}" fill="${c}"/>`, c = (x, y, q, k) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${k}"/>`;
export const FLAG = {
  open: f(B, r(0, 5, 24, 3.500, W) + r(0, 15.500, 24, 3.500, W)), lasso: f(Y, c(12, 12, 8, K) + c(12, 12, 4.300, Y)), tilt: f(W, p('M0 24 24 0v24z', R)), domino: f(Y, r(0, 0, 12, 12, K) + r(12, 12, 12, 12, K)), farmer: f(W, [[6, 6], [18, 6], [6, 18], [18, 18], [12, 12]].map((q) => c(...q, 3, R)).join('')),
  second: f(R, r(4, 4, 16, 16, W) + r(8, 8, 8, 8, B)), reckless: f(R, r(9, 0, 6, 24, Y) + r(0, 9, 24, 6, Y)), live: f(K, p('M0 8 6 2l6 6 6-6 6 6v6l-6-6-6 6-6-6-6 6zM0 20l6-6 6 6 6-6 6 6v4H0z', Y)), encore: f(B, r(8, 0, 8, 24, Y)), sleight: f(W, r(12, 0, 12, 24, B) + c(12, 12, 6, R)),
  fight: f(R, p('M0 0h24L0 24z', W)), elite: f(K, p('M0 0 12 12 0 24zM24 0 12 12l12 12z', R)), event: f(B, c(12, 12, 6.500, W)), trader: f(Y, r(0, 8.500, 24, 7, B)), dock: f(W, r(9, 0, 6, 24, B) + r(0, 9, 24, 6, B)), boss: f(K, r(0, 0, 24, 6, Y) + r(0, 18, 24, 6, Y) + c(12, 12, 4.500, R)),
};
export const flag = (id, tip = '') => `<span class="flag" ${tip}>${FLAG[id] || FLAG.open}</span>`;

/* なんでもプレス：おさえて溜め、はなして落とす。空き缶から始めて、月までつぶす */
(() => {
'use strict';
const { rnd, irnd, pick, clamp, box, dot, poly, grad, tone, noise, TAU } = K;
const T = {
  time: 60, chargeSec: 0.7, width: 172, fall: 0.08, back: 0.3,
  mult: [0, 1, 2, 4, 8, 12],     // 同時につぶした数 → 倍率
  need: [10, 13, 15, 17, 18],      // 次の段へ進むまでの手ごたえ
};
/* 重さの書き方（kg を受け取る） */
const fw = kg => {
  if (kg < 1) return Math.round(kg * 1000) + 'g';
  if (kg < 1000) return (kg < 10 ? kg.toFixed(1) : Math.round(kg)) + 'kg';
  let t = kg / 1000; const u = ['', '万', '億', '兆', '京', '垓']; let i = 0; while (t >= 10000 && i < 5) { t /= 10000; i++; }
  return (t < 10 ? t.toFixed(1) : Math.round(t).toLocaleString()) + u[i] + 't';
};

/* つぶす物：足もとの中央が原点。hard 0＝軽く／1＝半分／2＝いっぱいまで溜める */
const I = {
  can: { n: '空き缶', w: 38, h: 62, kg: 0.016, c: '#e23b3b', d(g) { box(g, -19, -60, 38, 60, '#e23b3b', 7); box(g, -19, -42, 38, 20, '#fff', 0, null); box(g, -16, -63, 32, 7, '#cfd6dd', 3); g.fillStyle = '#e23b3b'; g.font = '900 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('COLA', 0, -32); } },
  tomato: { n: 'トマト', w: 48, h: 44, kg: 0.2, c: '#f0452f', wet: 1, d(g) { dot(g, 0, -21, 24, '#f0452f', undefined, 2.5, 21); poly(g, [[-13, -40], [0, -33], [13, -40], [5, -31], [0, -24], [-5, -31]], '#3e9b45'); dot(g, -9, -27, 5, '#ff9a85', null); } },
  egg: { n: 'たまご', w: 36, h: 46, kg: 0.06, c: '#ffd24a', wet: 1, d(g) { dot(g, 0, -23, 18, '#fff3e2', undefined, 2.5, 23); dot(g, -6, -32, 4, '#fff', null); } },
  dumbbell: { n: '鉄アレイ', w: 74, h: 40, kg: 10, hard: 2, c: '#6a7483', d(g) { box(g, -20, -26, 40, 12, '#9aa5b4', 3); for (const q of [-1, 1]) { box(g, q * 28 - 9, -40, 18, 40, '#495263', 5); box(g, q * 17 - 5, -34, 10, 28, '#6a7483', 3); } } },
  microwave: { n: '電子レンジ', w: 82, h: 52, kg: 12, hard: 1, c: '#dfe5ea', d(g) { box(g, -41, -50, 82, 48, '#eef1f3', 6); box(g, -34, -43, 50, 34, '#36424f', 4); g.fillStyle = '#ffd27a'; g.fillRect(-28, -22, 38, 8); box(g, 22, -42, 13, 8, '#7fe0a0', 1, null); for (let i = 0; i < 3; i++) dot(g, 28, -27 + i * 8, 2.6, '#8a97a5', null); } },
  tv: { n: 'テレビ', w: 76, h: 74, kg: 30, hard: 1, c: '#a86a3c', d(g) { g.strokeStyle = '#2a1a1c'; g.lineWidth = 3; g.beginPath(); g.moveTo(-16, -72); g.lineTo(0, -54); g.lineTo(18, -74); g.stroke(); box(g, -38, -56, 76, 54, '#a86a3c', 8); box(g, -31, -49, 48, 40, '#8fd6e8', 10); g.fillStyle = '#ffffff88'; g.fillRect(-24, -43, 12, 5); dot(g, 27, -40, 5, '#f3d9a4'); dot(g, 27, -24, 5, '#f3d9a4'); } },
  melon: { n: 'スイカ', w: 60, h: 56, kg: 6, c: '#e8394c', wet: 1, d(g) { dot(g, 0, -28, 29, '#46a052', undefined, 2.5, 28); g.strokeStyle = '#1f5c33'; g.lineWidth = 4; for (const k of [-0.7, 0, 0.7]) { g.beginPath(); g.moveTo(k * 10, -54); g.quadraticCurveTo(k * 40, -28, k * 10, -2); g.stroke(); } } },
  safe: { n: '金庫', w: 66, h: 68, kg: 150, hard: 2, gift: 'gold', c: '#58708a', d(g) { box(g, -33, -66, 66, 64, '#4c647d', 5); box(g, -26, -59, 52, 50, '#65809b', 3); dot(g, 0, -34, 13, '#d5dde5'); dot(g, 0, -34, 4, '#4c647d'); g.fillStyle = '#d5dde5'; g.fillRect(18, -42, 5, 16); } },
  car: { n: '車', w: 100, h: 52, kg: 1200, hard: 1, c: '#f2b632', d(g) { poly(g, [[-30, -28], [-18, -50], [18, -50], [32, -28]], '#bfe8f5'); box(g, -50, -31, 100, 22, '#f2b632', 9); g.fillStyle = '#2a1a1c'; g.fillRect(-1, -50, 3, 21); dot(g, 45, -23, 4, '#fff7c8'); for (const q of [-28, 28]) { dot(g, q, -9, 10, '#2f3238'); dot(g, q, -9, 4, '#c8d0d8', null); } } },
  vend: { n: '自販機', w: 52, h: 88, kg: 400, c: '#2f7fd0', gift: 'cans', d(g) { box(g, -26, -88, 52, 86, '#2f7fd0', 4); box(g, -20, -81, 40, 42, '#eaf6ff', 2); const c = ['#e23b3b', '#3fae5a', '#f2b632', '#7a4fd0']; for (let i = 0; i < 8; i++) { g.fillStyle = c[i % 4]; g.fillRect(-17 + (i % 4) * 9, -77 + Math.floor(i / 4) * 19, 6, 14); } box(g, -17, -22, 34, 12, '#173a5e', 2); } },
  tire: { n: 'タイヤ', w: 54, h: 54, kg: 10, c: '#3a3d44', d(g) { dot(g, 0, -27, 26, '#34373e'); dot(g, 0, -27, 13, '#b9c2cc'); dot(g, 0, -27, 4, '#34373e', null); } },
  tank: { n: '戦車', w: 112, h: 58, kg: 40000, hard: 2, c: '#6c7a45', d(g) { box(g, 10, -46, 54, 7, '#59663a', 2); box(g, -24, -56, 48, 22, '#7b8a50', 8); box(g, -50, -36, 100, 18, '#6c7a45', 6); box(g, -54, -20, 108, 19, '#3a3f2c', 10); for (let i = -2; i <= 2; i++) dot(g, i * 20, -10, 6, '#8a9268', null); } },
  house: { n: '家', w: 100, h: 90, kg: 6e4, hard: 1, c: '#e9d6b0', d(g) { box(g, -42, -52, 84, 50, '#f3e3c3', 0); poly(g, [[-54, -50], [0, -90], [54, -50]], '#c4483c'); box(g, -12, -30, 22, 28, '#8a5a34', 0); box(g, 18, -40, 18, 16, '#9fdcf0', 0); box(g, -36, -40, 18, 16, '#9fdcf0', 0); } },
  bus: { n: 'バス', w: 116, h: 56, kg: 1.1e4, c: '#3fa66a', d(g) { box(g, -58, -54, 116, 44, '#3fa66a', 7); for (let i = 0; i < 5; i++) box(g, -51 + i * 21, -47, 17, 16, '#d8f3ff', 2, null); g.fillStyle = '#fff'; g.fillRect(-57, -25, 114, 5); for (const q of [-34, 34]) { dot(g, q, -9, 10, '#2f3238'); dot(g, q, -9, 4, '#c8d0d8', null); } } },
  statue: { n: '大仏', w: 78, h: 92, kg: 1.21e5, hard: 2, gift: 'gold', c: '#5f8f7d', d(g) { poly(g, [[-39, -2], [-30, -30], [30, -30], [39, -2]], '#4f7d6c'); box(g, -27, -56, 54, 38, '#5f8f7d', 14); dot(g, 0, -68, 17, '#6fa18e'); for (let i = -2; i <= 2; i++) dot(g, i * 7, -82 + Math.abs(i) * 2, 4.5, '#4f7d6c', null); g.strokeStyle = '#234'; g.lineWidth = 2; for (const q of [-6, 6]) { g.beginPath(); g.moveTo(q - 4, -68); g.lineTo(q + 4, -68); g.stroke(); } } },
  tree: { n: '大木', w: 70, h: 88, kg: 8000, c: '#58a552', d(g) { box(g, -8, -36, 16, 35, '#8a5a34', 2); dot(g, -16, -46, 20, '#4b9448'); dot(g, 17, -48, 20, '#4b9448'); dot(g, 0, -64, 25, '#5fb159'); } },
  bldg: { n: 'ビル', w: 62, h: 122, kg: 5e7, hard: 1, c: '#7f98b8', d(g) { box(g, -31, -120, 62, 119, '#7f98b8', 0); g.fillStyle = '#ffe9a0'; for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) if ((r * 3 + c * 5) % 4) g.fillRect(-24 + c * 13, -112 + r * 13, 8, 7); } },
  tower: { n: '電波塔', w: 72, h: 142, kg: 4e6, c: '#f06a3a', d(g) { g.strokeStyle = '#f06a3a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-32, -2); g.quadraticCurveTo(-8, -50, 0, -138); g.quadraticCurveTo(8, -50, 32, -2); g.stroke(); g.lineWidth = 3; for (const [y, w] of [[-20, 22], [-46, 13], [-76, 7]]) { g.beginPath(); g.moveTo(-w, y); g.lineTo(w, y); g.stroke(); } box(g, -17, -60, 34, 11, '#fff', 2); } },
  castle: { n: 'お城', w: 104, h: 104, kg: 3e7, hard: 2, gift: 'gold', c: '#eef0ea', d(g) { box(g, -46, -22, 92, 21, '#8f9296', 2); box(g, -36, -48, 72, 26, '#fbfaf2', 0); poly(g, [[-52, -46], [-36, -60], [36, -60], [52, -46]], '#3d5a66'); box(g, -23, -76, 46, 17, '#fbfaf2', 0); poly(g, [[-36, -74], [-16, -100], [16, -100], [36, -74]], '#3d5a66'); for (const q of [-14, 14]) dot(g, q, -101, 3.5, '#ffc928'); g.fillStyle = '#2a1a1c'; for (const q of [-20, 0, 20]) g.fillRect(q - 3, -40, 6, 10); } },
  jet: { n: '飛行機', w: 122, h: 58, kg: 1.8e5, c: '#f4f7fa', d(g) { poly(g, [[-54, -30], [-62, -58], [-46, -58], [-32, -32]], '#3a78c8'); box(g, -58, -38, 116, 23, '#f7fafc', 12); poly(g, [[-6, -22], [14, -22], [-12, -3], [-24, -3]], '#cfd8e2'); g.fillStyle = '#3a78c8'; for (let i = 0; i < 8; i++) g.fillRect(-38 + i * 10, -32, 5, 5); } },
};
const STAGE = [
  { n: '台所', items: ['can', 'can', 'tomato', 'egg', 'dumbbell'] },
  { n: '家電置き場', items: ['microwave', 'tv', 'melon', 'melon', 'can', 'safe'] },
  { n: '国道', items: ['car', 'tire', 'vend', 'car', 'tire', 'tank'] },
  { n: '住宅街', items: ['house', 'bus', 'tree', 'bus', 'tree', 'statue'] },
  { n: '大都会', items: ['bldg', 'tower', 'jet', 'jet', 'tower', 'castle'] },
  { n: '宇宙', items: [] },
];
const MOON = 7.3e22;
let s = null;

function bg(g, i, W, H, F, t) {   // 段ごとの背景
  if (i === 0) { g.fillStyle = '#ffe2a8'; g.fillRect(0, 0, W, H); g.strokeStyle = '#ffd083'; g.lineWidth = 3; for (let x = -20; x < W; x += 52) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, F); g.stroke(); } for (let y = 20; y < F; y += 52) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
  else if (i === 1) { g.fillStyle = '#b8e3d6'; g.fillRect(0, 0, W, H); g.fillStyle = '#9fd2c3'; for (let k = 0; k < 6; k++) { const x = k * 84 - 20, h = 90 + (k * 53) % 90; g.fillRect(x, F - h, 70, h); } g.fillStyle = '#8ec4b4'; for (let k = 0; k < 6; k++) g.fillRect(k * 84 + 24, F - 60, 52, 60); }
  else if (i === 2) { g.fillStyle = grad(g, 0, F, '#6fc3f2', '#d5f0fb'); g.fillRect(0, 0, W, H); g.fillStyle = '#8fcf86'; g.beginPath(); g.moveTo(0, F); for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, F - 60 - Math.sin(x / 60) * 26); g.lineTo(W, F); g.fill(); }
  else if (i === 3) { g.fillStyle = grad(g, 0, F, '#ff9d6c', '#ffe1ab'); g.fillRect(0, 0, W, H); g.fillStyle = '#e98a63'; for (let k = 0; k < 8; k++) { const x = k * 62 - 24, h = 34 + (k * 31) % 22; g.fillRect(x + 6, F - h, 44, h); g.beginPath(); g.moveTo(x, F - h); g.lineTo(x + 28, F - h - 24); g.lineTo(x + 56, F - h); g.fill(); } }
  else if (i === 4) { g.fillStyle = grad(g, 0, F, '#2b2f77', '#c46a9e'); g.fillRect(0, 0, W, H); for (let k = 0; k < 13; k++) { const x = k * 38 - 16, h = 70 + (k * 71) % 150; g.fillStyle = '#26265c'; g.fillRect(x, F - h, 34, h); g.fillStyle = '#ffd98a66'; for (let r = 0; r < h / 16 - 1; r++) if ((r * 7 + k * 3) % 3) g.fillRect(x + 6 + (r % 2) * 13, F - h + 8 + r * 16, 7, 6); } }
  else { g.fillStyle = grad(g, 0, H, '#070b24', '#1d2a66'); g.fillRect(0, 0, W, H); for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.5 * Math.abs(Math.sin(t + k))) + ')'; g.fillRect(K.hash(k) * W, K.hash(k + 99) * F, 2, 2); } g.fillStyle = '#3b8fd8'; g.beginPath(); g.ellipse(W / 2, H + 210, W * 0.95, 330, 0, 0, TAU); g.fill(); g.fillStyle = '#5fb46a'; g.beginPath(); g.ellipse(W * 0.3, H - 70, 70, 20, 0.1, 0, TAU); g.ellipse(W * 0.72, H - 50, 50, 16, -0.2, 0, TAU); g.fill(); }
}
function belt(g, W, F, H, t, sp) {
  g.fillStyle = '#3b3f4a'; g.fillRect(0, F, W, 26); g.fillStyle = '#565c6a'; const o = (t * sp) % 34; for (let x = -34 - o; x < W + 34; x += 34) g.fillRect(x + 4, F + 4, 24, 7);
  g.fillStyle = '#23262e'; g.fillRect(0, F + 26, W, H); g.fillStyle = '#2d313b'; for (let x = 18; x < W; x += 60) { g.beginPath(); g.arc(x, F + 26, 11, 0, TAU); g.fill(); }
}
const HCOL = ['#f0a01e', '#e8662a', '#d93a3a', '#8a45c9', '#2f6fd8', '#e6b422'];
function head(g, x, y, w, c, st, t) {   // プレス機。y は底
  const h = 84, j = K.CALM ? 0 : c * 2.5; x += rnd(-j, j);
  g.fillStyle = '#8d96a5'; g.fillRect(x - 21, -10, 42, y - h + 10); g.fillStyle = '#c6ced9'; g.fillRect(x - 13, -10, 9, y - h + 10); g.strokeStyle = '#2a1a1c'; g.lineWidth = 2.5; g.strokeRect(x - 21, -10, 42, y - h + 10);
  box(g, x - w / 2 + 14, y - h - 12, w - 28, 18, '#6d7686', 5); box(g, x - w / 2, y - h, w, h - 18, HCOL[st], 9);
  g.fillStyle = '#fff3'; g.fillRect(x - w / 2 + 6, y - h + 6, w - 12, 8);
  box(g, x - w / 2 - 5, y - 21, w + 10, 21, '#4c5361', 3); g.save(); g.beginPath(); g.rect(x - w / 2 - 3, y - 19, w + 6, 17); g.clip(); g.fillStyle = '#ffd23c'; for (let k = -1; k < w / 24 + 1; k++) poly(g, [[x - w / 2 + k * 28, y], [x - w / 2 + k * 28 + 12, y], [x - w / 2 + k * 28 + 24, y - 21], [x - w / 2 + k * 28 + 12, y - 21]], '#ffd23c', null); g.restore();
  // 溜め：3 つのランプ
  for (let k = 0; k < 3; k++) { const on = c > [0.001, 0.48, 0.98][k]; dot(g, x - 38 + k * 38, y - 46, 12, on ? ['#aef58a', '#ffe14a', '#ff5a3a'][k] : '#00000055'); if (on) dot(g, x - 42 + k * 38, y - 50, 3.5, '#fff', null); }
}
const need = h => [0, 0.48, 0.98][h || 0];

function spawn() {
  const st = STAGE[s.st], k = s.made < 5 && s.st === 0 ? pick(['can', 'tomato', 'can']) : pick(st.items), d = I[k];
  const last = s.items[s.items.length - 1], x = Math.max(K.W + d.w, last ? last.x + last.d.w / 2 + d.w / 2 + pick([2, 3, 4, 34, 58]) : 0);
  s.items.push({ k, d, x, sq: 1, gift: d.gift || (Math.random() < 0.1 ? pick(['gold', 'cat', 'chikuwa']) : null), hint: rnd(0, 6) }); s.made++;
}
function release() {
  if (s.mode !== 'charge') return;
  s.mode = 'fall'; s.t0 = 0; s.power = s.c; noise(0.09, 0.2, 500, 2500);
}
function hit() {   // 当たった瞬間
  const F = s.F, X = K.W / 2, p = s.power; s.mode = 'back'; s.t0 = 0; s.slams++;
  if (s.st === 5) return hitMoon(p);
  const under = s.items.filter(o => !o.flat && Math.abs(o.x - X) < T.width / 2 + o.d.w * 0.12), hard = under.filter(o => need(o.d.hard) > p + 0.001);
  if (!under.length) { K.text('スカッ', X, F - 60, 26, '#fff', 0.5); tone(150, 0.12, 'sine', 0.3, 0, 0.6); K.kick(3); s.combo = 0; return; }
  if (hard.length) {   // 溜め不足：はね返される
    const o = hard[0]; s.y = F - o.d.h; s.jam = 0.35; s.combo = 0; tone(1250, 0.4, 'square', 0.07); tone(1870, 0.5, 'sine', 0.12); noise(0.06, 0.4, 4000, 2500); K.kick(5, 0.05); K.spark(X, s.y, 12, 380, ['#fff', '#ffe14a']);
    K.text('かたい！', o.x, F - o.d.h - 40, 28, '#fff', 0.7); return;
  }
  const n = under.length, m = T.mult[Math.min(n, 5)]; let kg = 0, xp = 0, wet = false, top = 0;
  under.forEach((o, i) => {
    o.flat = true; o.pop = 0; kg += o.d.kg; xp += 1 + (o.d.hard || 0) * 0.5; wet = wet || o.d.wet; top = Math.max(top, o.d.hard || 0); s.n++;
    for (let k = 0; k < 7; k++) K.bit(o.x + rnd(-20, 20), F - 6, rnd(-420, 420), rnd(-520, -120), { col: o.d.c, size: rnd(5, 13), life: 0.8 });
    if (o.gift) gift(o, i);
  });
  kg *= m; s.kg += kg; s.combo++; s.best = Math.max(s.best, n); xp += (n - 1) * 1.5; s.xp += xp;
  const size = Math.min(3, (n - 1) + (top === 2 ? 1 : 0));   // 演出の大きさ
  K.kick(5 + size * 5, 0.035 + size * 0.03, size > 1 ? 0.14 : 0); K.ring(X, F, 700 + size * 260, '#fff', 5 + size * 3, 0.3);
  tone(95 - size * 10, 0.28 + size * 0.08, 'sine', 0.55, 0, 0.35); noise(0.14 + size * 0.06, 0.5, wet ? 700 : 2600, 200); if (wet) noise(0.2, 0.3, 1400, 300, 0.03); K.arp(4 + Math.min(s.combo, 8), 1 + size * 2, 0.045, 0.1); K.buzz(15 + size * 20);
  K.text(n > 1 ? n + 'つ同時 ×' + m : under[0].d.n, X, F - 150, 24 + size * 6, n > 1 ? '#ffe14a' : '#fff', 0.75); K.text('+' + fw(kg), X, F - 112, 24 + size * 5, '#fff', 0.75);
  if (s.xp >= T.need[s.st]) { s.up = 0.55; }
}
function gift(o, i) {   // 中から意外な物
  const F = s.F;
  if (o.gift === 'gold') { s.kg += o.d.kg * 4; s.gifts++; for (let k = 0; k < 16; k++) K.bit(o.x, F - 10, rnd(-300, 300), rnd(-900, -400), { life: 1.5, draw: g => dot(g, 0, 0, 7, '#ffd23c', '#8a5a00', 2, 10) }); K.text('小判！', o.x, F - 200, 32, '#ffd23c', 1); for (let k = 0; k < 8; k++) tone(K.note(12 + (k * 3) % 8), 0.12, 'square', 0.05, 0.1 + k * 0.05); }
  if (o.gift === 'cat') { s.cats.push({ x: o.x, y: F, vy: -560, on: true }); s.gifts++; K.text('ねこは無事', o.x, F - 200, 26, '#fff', 1); tone(720, 0.22, 'sawtooth', 0.06, 0.1, 1.5); }
  if (o.gift === 'chikuwa' || o.gift === 'cans') { s.gifts++; for (let k = 0; k < 10; k++) K.bit(o.x, F - 10, rnd(-320, 320), rnd(-850, -350), { life: 1.4, draw: o.gift === 'cans' ? g => { g.scale(0.4, 0.4); I.can.d(g); } : g => { box(g, -13, -6, 26, 12, '#d9964a', 5, '#5a2d14', 2); dot(g, 13, 0, 3, '#fff3d8', '#5a2d14', 2, 6); } }); if (o.gift === 'chikuwa') K.text('ちくわ！', o.x, F - 200, 28, '#ffe0a8', 1); }
}
function hitMoon(p) {
  const X = K.W / 2, F = s.F, m = s.moon;
  if (p < 0.98 || m.y < F - 6) { s.y = F - m.r * 2 * m.sq; s.jam = 0.25; tone(1250, 0.4, 'square', 0.06); K.kick(4); K.text(p < 0.98 ? 'いっぱいまで溜めて！' : 'まだ遠い', X, F - 290, 24, '#fff', 0.8); return; }
  m.hp--; m.sq = [0.07, 0.42, 0.72][m.hp];
  if (m.hp > 0) { K.kick(18, 0.12, 0.2); tone(60, 0.6, 'sine', 0.6, 0, 0.5); noise(0.4, 0.5, 900, 100); K.spark(X, F - 60, 40, 700, ['#fff6cf', '#d9cf9f']); K.text(m.hp === 2 ? 'ミシッ' : 'メリメリッ', X, F - 270, 40, '#fff6cf', 0.9); return; }
  // 最大の演出は、ここだけ
  s.moonDone = true; const bonus = 1 + s.left / 20; s.kg += MOON * bonus; s.n++;
  K.kick(34, 0.35, 0.35, '#fff6cf'); for (let k = 0; k < 4; k++) K.ring(X, F, 500 + k * 260, ['#fff', '#ffe14a', '#ff9ad0', '#8ad8ff'][k], 14, 0.9); K.spark(X, F - 20, 160, 1100, ['#fff6cf', '#ffe14a', '#ff9ad0', '#8ad8ff']); K.confetti(X, F, 90, 1100, ['#ffe14a', '#ff7ab0', '#7ad0ff', '#aef58a', '#fff']);
  tone(45, 1.6, 'sine', 0.7, 0, 0.5); noise(1.2, 0.6, 2500, 80); K.arp(5, 14, 0.07, 0.13); K.arp(10, 14, 0.07, 0.06, 'square'); K.buzz([60, 40, 60, 40, 200]);
  K.text('月、つぶれた', X, F - 330, 50, '#fff6cf', 2.4, -8); K.text('+' + fw(MOON * bonus), X, F - 272, 32, '#ffe14a', 2.4, -8); finish(2.4);
}
function levelUp() {
  s.st++; s.xp = 0; s.items = []; s.cats = []; s.zoom = 1; s.mode = 'ready'; s.c = 0; s.jam = 0; s.y = s.top;
  K.kick(12, 0, 0.25); K.arp(3, 8, 0.055, 0.14); noise(0.6, 0.25, 300, 3000);
  K.text(s.st === 5 ? '最後は、月' : 'プレス機、巨大化！', K.W / 2, K.H * 0.33, 34, '#ffe14a', 1.3, -10); K.text(s.st === 5 ? '3回つぶせ！' : STAGE[s.st].n + 'へ', K.W / 2, K.H * 0.33 + 44, 26, '#fff', 1.3, -10);
  if (s.st === 5) s.moon = { y: -40, r: 105, sq: 1, hp: 3 }; else for (let i = 0; i < 4; i++) spawn(), s.items[i].x = K.W * 0.62 + i * 118;
}
function finish(w) {
  K.end({ score: s.kg, text: fw(s.kg), title: !s.n ? 'まだ何もつぶしていない' : s.moonDone ? '月をつぶした' : STAGE[s.st].n + 'までつぶした', stats: [['つぶした数', s.n + '個'], ['最大の同時つぶし', s.best + 'つ'], ['中から出た', s.gifts + '回'], [s.moonDone ? '残り時間' : '次の段まで', s.moonDone ? s.left.toFixed(1) + '秒' : s.st === 5 ? '月 あと' + s.moon.hp + '回' : 'あと' + Math.max(1, Math.ceil(T.need[s.st] - s.xp)) + '個くらい']], share: 'なんでもプレスで ' + fw(s.kg) + ' つぶした！' + (s.moonDone ? '月もつぶした！' : '') }, w);
}

K.games.push({
  id: 'press', title: 'なんでもプレス', line: '溜めて、落とす。空き缶から月まで。', fmt: fw,
  start() { const F = K.H * 0.78; s = { t: 0, left: T.time, kg: 0, shown: 0, n: 0, best: 0, gifts: 0, slams: 0, made: 0, combo: 0, st: 0, xp: 2, items: [], cats: [], mode: 'ready', c: 0, F, top: F - 235, y: F - 235, t0: 0, jam: 0, zoom: 0, up: 0, held: false }; for (let i = 0; i < 5; i++) { spawn(); s.items[i].x = K.W * 0.55 + i * 92; } },
  get s() { return s; }, T, need, I,
  down() { s.held = true; }, up() { s.held = false; release(); },
  update(dt) {
    s.t += dt; s.F = K.H * 0.78; s.top = s.F - (s.st === 4 ? 262 : s.st === 5 ? 300 : 235); s.shown += (s.kg - s.shown) * Math.min(1, dt * 9);
    if (K.isOver()) return;
    s.left -= dt; if (s.left <= 0) { s.left = 0; K.text('そこまで！', K.W / 2, K.H * 0.4, 46, '#fff', 1.3, 0); K.arp(5, 5, 0.09, 0.15); return finish(1.3); }
    if (Math.ceil(s.left) <= 5 && Math.ceil(s.left) !== s.tk) { s.tk = Math.ceil(s.left); tone(880, 0.06, 'square', 0.05); }
    s.zoom = Math.max(0, s.zoom - dt * 1.7);
    if (s.up > 0 && (s.up -= dt) <= 0) return levelUp();
    if (s.held && s.mode === 'ready') { s.mode = 'charge'; s.c = 0.002; s.lv = 0; tone(180, 0.08, 'square', 0.05); }
    if (s.mode === 'charge') {
      s.c = Math.min(1, s.c + dt / T.chargeSec); s.y += (s.top - 26 * s.c - s.y) * Math.min(1, dt * 14);
      const lv = s.c >= 1 ? 2 : s.c > 0.48 ? 1 : 0; if (lv > s.lv) { s.lv = lv; tone(lv === 2 ? 990 : 660, 0.12, 'square', 0.08); }
      s.hum = (s.hum || 0) - dt; if (s.hum <= 0) { s.hum = 0.07; tone(110 + s.c * 240, 0.09, 'sawtooth', 0.035); }
    } else if (s.mode === 'fall') { s.t0 += dt; const k = Math.min(1, s.t0 / T.fall), to = s.F - (s.st === 5 ? s.moon.r * 2 * s.moon.sq - 6 : 5); s.y = s.top + (to - s.top) * k * k; if (k >= 1) { s.y = to; hit(); s.c = 0; } }
    else if (s.mode === 'back') { if (s.jam > 0) s.jam -= dt; s.t0 += dt; if (s.t0 > 0.1) s.y += (s.top - s.y) * Math.min(1, dt * 16); if (s.t0 > T.back && s.jam <= 0) s.mode = 'ready'; }
    const sp = s.speed = (s.st === 5 || s.up > 0) ? 0 : 88 + s.st * 11 + (T.time - s.left) * 0.35, blocked = s.mode === 'back' && s.t0 < 0.1;
    if (!blocked) for (const o of s.items) { o.x -= sp * dt; if (o.flat) o.sq += (0.1 - o.sq) * Math.min(1, dt * 40); }
    for (const o of s.items) if (o.flat) o.sq = Math.min(o.sq, 0.35);
    s.items = s.items.filter(o => o.x > -90); if (s.st < 5) while (s.items.length < 7) spawn();
    for (const c of s.cats) { c.vy += 1600 * dt; c.y = Math.min(s.F, c.y + c.vy * dt); if (c.y >= s.F) c.vy = -230; c.x += 190 * dt; } s.cats = s.cats.filter(c => c.x < K.W + 40);
    if (s.moon) { const m = s.moon; if (m.y < s.F) { m.y = Math.min(s.F, m.y + dt * 420); if (m.y >= s.F) { K.kick(12); tone(60, 0.4, 'sine', 0.5, 0, 0.5); } } m.vs = m.vs == null ? m.sq : m.vs + (m.sq - m.vs) * Math.min(1, dt * 30); }
  },
  render(g) {
    const W = K.W, H = K.H, F = s.F; g.save();
    if (s.zoom > 0) { const z = 1 + s.zoom * s.zoom * 1.6; g.translate(W / 2, F); g.scale(z, z); g.translate(-W / 2, -F); }
    bg(g, s.st, W, H, F, s.t); if (s.st < 5) belt(g, W, F, H, s.t, s.speed || 0);
    if (s.st < 5) { g.fillStyle = '#0002'; g.fillRect(W / 2 - T.width / 2, F - 3, T.width, 6); }
    for (const o of s.items) {
      g.save(); g.translate(o.x, F); const sq = o.flat ? o.sq : 1; g.scale(1 + (1 - sq) * 0.55, sq); if (o.gift && !o.flat && !o.d.gift) g.rotate(Math.sin(s.t * 14 + o.hint) * 0.05); o.d.d(g); g.restore();
      if (!o.flat) { for (let k = 0; k < (o.d.hard || 0) + 1; k++) if (o.d.hard) dot(g, o.x + (k - o.d.hard / 2) * 13, F - o.d.h - 13, 5, ['#aef58a', '#ffe14a', '#ff5a3a'][k], '#2a1a1c', 2); if (o.gift && !o.d.gift) K.label('?', o.x, F - o.d.h - (o.d.hard ? 34 : 16), 20, '#fff'); }
    }
    if (s.moon) { const m = s.moon, sq = m.vs || 1; g.save(); g.translate(W / 2, m.y); g.scale(1 + (1 - sq) * 0.5, sq); dot(g, 0, -m.r, m.r, '#f6edbf', '#6d6440', 4); for (const [x, y, r] of [[-40, -130, 20], [30, -150, 13], [38, -80, 24], [-30, -62, 14], [-64, -92, 9]]) dot(g, x, y, r, '#dccf94', null); g.fillStyle = '#6d6440'; g.beginPath(); g.arc(-18, -104, 5, 0, TAU); g.arc(22, -104, 5, 0, TAU); g.fill(); g.strokeStyle = '#6d6440'; g.lineWidth = 4; g.beginPath(); if (m.hp < 3) g.arc(2, -78, 9, Math.PI * 1.1, Math.PI * 1.9); else g.arc(2, -90, 9, 0.2, 2.9); g.stroke(); g.restore(); }
    for (const c of s.cats) { g.save(); g.translate(c.x, c.y); box(g, -14, -20, 28, 14, '#f5a04a', 7); dot(g, 15, -23, 9, '#f5a04a'); poly(g, [[8, -29], [10, -37], [15, -31]], '#f5a04a'); poly(g, [[16, -31], [21, -37], [23, -28]], '#f5a04a'); g.strokeStyle = '#2a1a1c'; g.lineWidth = 3; g.beginPath(); g.moveTo(-13, -16); g.quadraticCurveTo(-26, -20, -22, -34); g.moveTo(-9, -7); g.lineTo(-9, 0); g.moveTo(9, -7); g.lineTo(9, 0); g.stroke(); g.fillStyle = '#2a1a1c'; g.fillRect(16, -25, 3, 3); g.restore(); }
    head(g, W / 2, s.y, T.width, s.mode === 'charge' ? s.c : s.mode === 'fall' ? s.power : 0, s.st, s.t); g.restore();
    if (s.slams < 2 && s.t < 14 && !K.isOver()) K.label(s.mode === 'charge' ? 'はなす！' : 'おさえて溜める', W / 2, F + 78, 24, '#fff');
    else if (s.slams < 8 && s.st < 2 && s.t < 24) K.label('●の数だけ溜めないと、つぶれない', W / 2, F + 78, 17, '#fff');
  },
  hud() {
    const W = K.W; K.label(fw(s.shown), 14, 34, 34, '#fff', 'left'); K.label(Math.ceil(s.left) + '', W - 14, 34, 34, s.left <= 5 ? '#ff6a4a' : '#fff', 'right');
    const k = s.st === 5 ? 1 - s.moon.hp / 3 : clamp(s.xp / T.need[s.st], 0, 1); box(K.g, 14, 60, W - 28, 13, '#0006', 7, '#1a1016', 2); if (k > 0.02) box(K.g, 14, 60, (W - 28) * k, 13, '#ffe14a', 7, null);
    K.label(s.st === 5 ? '月' : '次：' + (s.st === 4 ? '？？？' : 'もっと大きい物'), W - 16, 88, 13, '#fff', 'right');
  },
  bot(skill, dt) {   // 自動プレイ（テスト用）
    const X = K.W / 2; if (s.st === 5) { if (s.mode === 'ready') s.held = true; if (s.mode === 'charge' && s.c >= 1) { s.held = false; release(); } return; }
    const ahead = s.items.filter(o => !o.flat && Math.abs(o.x - X) < T.width / 2), h = Math.max(0, ...ahead.map(o => need(o.d.hard)));
    if (s.mode === 'ready' && s.items.some(o => !o.flat && o.x - X < T.width / 2 + 40 && o.x > X - 60)) s.held = true;
    if (s.mode === 'charge' && ahead.length && Math.random() < dt * (3 + skill * 8) && (s.c >= h + 0.02 * (s.c < 0.98) || Math.random() < (1 - skill) * 0.12) && (ahead.length > 1 || Math.random() > skill * 0.7)) { s.held = false; release(); }
  },
  thumb(g, t, W, H) { const p = t % 2.4, i = Math.floor(t / 2.4) % 4, k = ['can', 'car', 'house', 'castle'][i], F = H - 16; bg(g, [0, 2, 3, 4][i], W, H, F, t); belt(g, W, F, H, t, 0); const hit = p > 1.3; g.save(); g.translate(W / 2, F); g.scale(0.62, 0.62); if (hit) g.scale(1.5, 0.12); I[k].d(g); g.restore(); head(g, W / 2, hit ? F - 7 + clamp((p - 1.7) * 3, 0, 1) * -63 : F - 70 - clamp(p / 1.2, 0, 1) * 8, 150, hit ? 0 : p / 1.2, i, t); },
});
})();

/* 神がかった一日：朝から夜まで、曲に合わせてタップするだけで全部うまくいく。寄り道は自分で選ぶ */
(() => {
'use strict';
const { rnd, pick, clamp, ease, box, dot, poly, tone, noise, note, TAU } = K;
const T = { beat: 60 / 118, god: 0.075, ok: 0.17, early: 0.42, speed: 140, manX: 100, Z: 1.32 };
/* 一日の流れ。b＝拍の数。fork は寄り道（タップしたら 4 連続・点 2 倍、しなければ 1 回だけ） */
const DAY = [
  ['toast', '7:10', 'トースト'], ['puddle', '7:42', '水たまり'], ['signal', '7:55', '信号'],
  ['fork', '8:01', '塀の上を行く？', 'wall', '塀わたり'],
  ['train', '8:14', '電車'], ['trash', '8:50', 'ゴミ箱'], ['hanko', '10:30', 'ハンコ'], ['vend', '12:05', '自販機'],
  ['fork', '12:20', '草野球にまざる？', 'ball', '草野球'],
  ['bird', '15:20', '鳥'], ['umbrella', '17:45', '夕立'], ['darts', '19:00', 'ダーツ'],
  ['fork', '19:30', 'もう一軒いく？', 'beer', 'もう一軒'],
  ['tsumo', '21:15', '麻雀'], ['star', '23:59', '流れ星'],
];
const MIN = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
let s = null;

function build() {
  const ev = []; let b = 8;
  for (const [k, clock, name, sub, subName] of DAY) {
    if (k === 'fork') { ev.push({ k, b, clock, name, sub, subName }); b += 4; for (let i = 0; i < 4; i++) ev.push({ k: sub, b: b + i, clock, name: subName, risky: ev.length, i, need: true }); ev.push({ k: 'coin', b: b + 3, clock, name: '小銭', calm: true }); b += 7; }
    else { ev.push({ k, b, clock, name }); b += k === 'tsumo' ? 6 : 4; }
  }
  return ev;
}
const X = e => T.manX + (e.b * T.beat - s.t) * T.speed;
const px = x => x * T.Z, py = y => s.G + y * T.Z;   // できごとと主人公の座標 → 画面
const active = e => !e.off;
const lvMul = () => 1 + s.lv * 0.5;

/* ---- 曲：神がかりの段が上がるほど、音が重なる ---- */
const BASS = [0, 0, 5, 5, 7, 7, 4, 4], CH = [[0, 4, 7], [0, 4, 7], [5, 9, 12], [5, 9, 12], [7, 11, 14], [7, 11, 14], [4, 7, 11], [4, 7, 11]];
const hz = n => 130.8 * Math.pow(2, n / 12), MEL = [12, null, 16, 19, null, 16, 21, 19, 17, null, 21, 24, 21, null, 19, 17, 19, null, 23, 26, null, 23, 19, null, 16, 19, 23, null, 28, 26, 23, 19];
function music() {
  while (s.step * T.beat / 2 < s.t + 0.13) {   // 半拍ごと、少し先まで鳴らす
    const i = s.step++, w = i * T.beat / 2 - s.t; if (w < -0.05 || i >= (s.last + 4) * 2) continue;
    const bar = Math.floor(i / 4) % 8, L = s.lv;
    if (i % 2 === 0) tone(120, 0.15, 'sine', 0.42, w, 0.35); else noise(0.035, 0.1, 7000, 6000, w);
    if (i % 4 === 2) noise(0.1, 0.2, 1900, 1300, w);
    tone(hz(BASS[bar] - (i % 4 === 3 ? 0 : 12)), T.beat * 0.42, 'triangle', 0.24, w);
    if (L >= 1 && i % 4 === 1) CH[bar].forEach(n => tone(hz(n + 12), 0.16, 'triangle', 0.055, w));
    if (L >= 2) { const n = MEL[i % 32]; if (n != null) tone(hz(n + 12), 0.2, 'square', 0.032, w); }
    if (L >= 3) tone(hz(CH[bar][i % 3] + 24), 0.09, 'square', 0.02, w);
    if (L >= 4) { const n = MEL[i % 32]; if (n != null) tone(hz(n + 24), 0.25, 'sine', 0.045, w); noise(0.03, 0.07, 9000, 8000, w + T.beat / 4); }
  }
}

/* ---- 判定 ---- */
function hit(e, q) {
  e.done = true; e.q = q; e.at = s.t; const mx = px(T.manX), y = py(-120); s.n++;
  if (e.k === 'fork') return;
  if (!q) { s.lv = Math.max(0, s.lv - 1); s.streak = 0; s.trip = s.t; K.text(FAIL[e.k] || 'あれ？', mx + 40, y - 20, 28, '#e6e9f5', 0.8, 25); tone(150, 0.25, 'triangle', 0.22, 0, 0.6); K.kick(3); return; }
  s.ok++; s.streak++; s.maxStreak = Math.max(s.maxStreak, s.streak); if (q === 2) s.god++;
  const up = s.lv; s.pt += q === 2 ? 1 : 0.5; while (s.pt >= 2.5 && s.lv < 5) { s.pt -= 2.5; s.lv++; }
  const v = Math.round((q === 2 ? 300 : 150) * lvMul() * (e.need ? 2 : 1)); s.score += v; s.pose = { k: e.k, t: s.t };
  const n = e.need ? e.i : s.streak % 5; [0, 2].forEach((d, i) => tone(note(6 + n + d), 0.2, 'triangle', 0.17, i * 0.05)); if (q === 2) tone(note(11 + n), 0.35, 'sine', 0.13, 0.08);
  K.text(q === 2 ? '神' : 'よし', mx + 66, y - 30, q === 2 ? 46 : 28, q === 2 ? '#ffe14a' : '#fff', 0.55); K.text('+' + v, mx + 66, y + 8, 20, '#fff', 0.55);
  K.spark(px(T.manX + 14), py(-78), q === 2 ? 22 : 8, q === 2 ? 480 : 260, q === 2 ? ['#fff', '#ffe14a'] : '#fff'); K.kick(q === 2 ? 6 : 2); K.buzz(q === 2 ? 25 : 10);
  if (s.lv > up) { K.text(['', 'いい朝だ', 'のってきた', '後光がさす', '街がざわつく', '神がかり'][s.lv], K.W / 2, K.H * 0.27, 40, '#ffe14a', 1.1, -12); K.ring(mx, py(-60), 600, '#ffe14a', 8, 0.5); }
  if (e.k === 'star') {   // 締め：最大の演出はここだけ
    const b = q === 2 ? 3000 : 1000; s.score += b; K.kick(30, 0, 0.35, '#fff6cf'); K.spark(K.W / 2, K.H * 0.25, 180, 1000, ['#fff', '#ffe14a', '#8ad8ff', '#ff9ad0'], 240); for (let i = 0; i < 4; i++) K.ring(K.W / 2, K.H * 0.25, 300 + i * 220, '#ffe14a', 9, 1); K.confetti(K.W / 2, K.H * 0.3, 70, 800, ['#ffe14a', '#fff', '#8ad8ff', '#ff9ad0']);
    K.arp(5, 14, 0.07, 0.14); K.arp(10, 14, 0.07, 0.05, 'square'); tone(55, 1.4, 'sine', 0.6, 0, 0.5); K.text('願いごと、かなう', K.W / 2, K.H * 0.4, 44, '#fff', 2.2, -6); K.text('+' + b.toLocaleString(), K.W / 2, K.H * 0.4 + 50, 30, '#ffe14a', 2.2, -6);
  }
}
const FAIL = { toast: 'アチッ', puddle: 'バシャッ', signal: '赤だ…', wall: 'おっとっと', train: '発車…', trash: '外した', hanko: 'まがった', vend: 'はずれ', ball: 'ポロッ', bird: 'べちょ', umbrella: 'びしょぬれ', darts: '壁に…', beer: 'こぼれた', tsumo: 'ノーテン', star: '見のがした', coin: 'コロコロ…' };
function tap() {
  if (K.isOver()) return; s.press = s.t;
  const f = s.ev.find(e => e.k === 'fork' && !e.done && s.t > (e.b - 3) * T.beat && s.t < (e.b + 1.6) * T.beat);
  if (f) { f.done = f.go = true; f.at = s.t; s.det++; s.ev.forEach(e => { if (e.b > f.b && e.b < f.b + 8) { if (e.calm) e.off = true; } }); K.arp(8, 4, 0.05, 0.14); K.text('寄り道！ 点2倍', K.W / 2, K.H * 0.27, 36, '#ffe14a', 0.9, -10); return; }
  const e = s.ev.find(e => e.k !== 'fork' && active(e) && !e.done && !(e.need && !gone(e))); if (!e) return;
  const d = s.t - e.b * T.beat, a = Math.abs(d); if (a <= T.god) hit(e, 2); else if (a <= T.ok) hit(e, 1); else if (d < 0 && a < T.early && !(e.need && e.i)) hit(e, 0);
}
const forkOf = e => s.ev.filter(f => f.k === 'fork' && f.b < e.b).pop();
const gone = e => { const f = forkOf(e); return f && f.go; };

/* ---- 絵：主人公（ふつうの会社員） ---- */
function man(g, x, y, o) {   // o.w 歩きの位相、o.jump、o.arm（0〜1 で腕を上げる）、o.trip、o.god、o.hold
  const j = o.jump || 0, ph = o.w * Math.PI, st = o.jump > 2 ? 0.9 : Math.sin(ph), bob = Math.abs(Math.cos(ph)) * 3;
  g.save(); g.translate(x, y - j); g.lineCap = 'round'; g.lineJoin = 'round';
  if (o.god) { g.save(); g.translate(0, -88); g.rotate(o.t * 0.6); for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.fillStyle = 'rgba(255,232,120,' + (0.1 + o.god * 0.09) + ')'; g.beginPath(); g.moveTo(-3, -24); g.lineTo(3, -24); g.lineTo(9, -34 - o.god * 11); g.lineTo(-9, -34 - o.god * 11); g.fill(); } g.restore(); }
  g.rotate(o.trip ? Math.sin(o.trip * Math.PI) * 0.35 : 0.04); g.translate(0, -bob);
  const L = (pts, w, col) => { g.strokeStyle = '#1c1722'; g.lineWidth = w + 4; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  const leg = q => { const a = q * st * 0.62, kx = Math.sin(a) * 19, b = a - (q * Math.cos(ph) > 0 ? 0.75 : 0.1), ax = kx + Math.sin(b) * 20, ay = -40 + Math.cos(a) * 18 + Math.cos(b) * 20; L([[0, -40], [kx, -40 + Math.cos(a) * 18], [ax, ay]], 8, '#33405f'); L([[ax, ay], [ax + 8, ay]], 6, '#1c1722'); };
  leg(-1); L([[0, -66], [-8 - st * 8, -54], [-5 - st * 15, -42]], 7, '#3f4f76'); leg(1);
  box(g, -12, -72, 24, 36, '#3f4f76', 8, '#1c1722'); poly(g, [[3, -72], [12, -70], [8, -54]], '#fff', null); g.strokeStyle = '#e5402a'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(8, -68); g.lineTo(8, -53); g.stroke();
  dot(g, 1, -88, 15, '#ffd9b3', '#1c1722'); g.fillStyle = '#2a1f1c'; g.beginPath(); g.arc(-1, -92, 15, Math.PI * 0.85, Math.PI * 1.92); g.quadraticCurveTo(4, -94, -8, -86); g.fill(); g.fillStyle = '#1c1722';
  if (o.trip) { K.label('×', 9, -88, 11, '#1c1722', 'center', null); } else if (o.happy || o.god > 3) { g.strokeStyle = '#1c1722'; g.lineWidth = 2.4; g.beginPath(); g.arc(9, -87, 3.4, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } else g.fillRect(8, -91, 3, 5);
  g.strokeStyle = '#1c1722'; g.lineWidth = 2; g.beginPath(); if (o.trip) g.arc(10, -78, 3, Math.PI * 1.1, Math.PI * 1.9); else g.arc(9, -82, 3.6, 0.15, 2.4); g.stroke();
  const a = o.arm || 0, hx = 14 + st * 14 * (1 - a) + a * 18, hy = -44 - a * 52; L([[2, -66], [10 + a * 9, -56 - a * 13], [hx, hy]], 7, '#4a5c88'); dot(g, hx, hy, 5, '#ffd9b3', '#1c1722', 2);
  if (o.hold) { g.save(); g.translate(hx, hy); HOLD[o.hold] && HOLD[o.hold](g); g.restore(); } if (o.mouth) { g.save(); g.translate(18, -80); g.rotate(-0.15); bread(g, 0, 0, 0.7); g.restore(); }
  g.restore();
}
const bread = (g, x, y, k = 1) => { g.save(); g.translate(x, y); g.scale(k, k); box(g, -14, -14, 28, 27, '#f0bf74', 7); box(g, -9, -9, 18, 17, '#fbdca2', 4, null); g.restore(); };
const mug = (g, x, y) => { box(g, x - 13, y - 28, 26, 28, '#ffc83a', 3); box(g, x - 15, y - 35, 30, 11, '#fff', 5); g.strokeStyle = '#2a1a1c'; g.lineWidth = 4; g.beginPath(); g.arc(x + 15, y - 13, 8, -1.4, 1.4); g.stroke(); };
const HOLD = {
  umbrella: g => { g.strokeStyle = '#1c1722'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 6); g.lineTo(-10, -44); g.stroke(); g.save(); g.translate(-12, -44); g.beginPath(); g.moveTo(-58, 10); g.quadraticCurveTo(0, -62, 58, 10); for (let i = 0; i < 4; i++) g.quadraticCurveTo(58 - i * 29 - 14, -4, 58 - (i + 1) * 29, 10); g.fillStyle = '#e5402a'; g.fill(); g.strokeStyle = '#1c1722'; g.lineWidth = 3; g.stroke(); g.restore(); },
  beer: g => mug(g, 4, 6), ball: g => dot(g, 3, -5, 8, '#fff'), coin: g => dot(g, 3, -6, 7, '#ffd23c'), vend: g => box(g, -5, -22, 14, 22, '#2f9e55', 3), tsumo: g => box(g, -8, -26, 20, 26, '#fffdf4', 3),
};
/* ---- 絵：できごと（原点は地面。a＝決まってからの秒、-1 はまだ） ---- */
const E = {
  toast(g, e, a, d) { box(g, -34, -38, 68, 38, '#8a5a34', 2); box(g, -26, -66, 52, 30, '#dfe5ea', 8); const up = a >= 0 && e.q ? null : clamp(1 - Math.abs(d) / 0.28, 0, 1); if (up != null) bread(g, 0, -62 - up * 62); box(g, -26, -58, 52, 22, '#dfe5ea', 6); dot(g, 16, -47, 4, '#e5402a', null); },
  puddle(g) { dot(g, 0, 5, 58, '#5fb4e8', '#fff8', 3, 9); dot(g, -12, 3, 20, '#a9dcf8', null, 0, 3); },
  signal(g, e, a) { const ok = a >= 0 && e.q; box(g, 32, -200, 9, 200, '#59616e', 0); box(g, 4, -204, 66, 32, '#2a2f3a', 12); dot(g, 21, -188, 10, ok ? '#5a2420' : '#ff3b2e', null); dot(g, 53, -188, 10, ok ? '#3dffb0' : '#1f4a3a', null); if (ok) { g.globalAlpha = 0.35; dot(g, 53, -188, 24, '#3dffb0', null); g.globalAlpha = 1; } g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(-40 + i * 24, 4, 14, 26); },
  wall(g, e) { box(g, -30, -28 - e.i * 7, 60, 40 + e.i * 7, '#b9b2a6', 2); g.fillStyle = '#9d968a'; g.fillRect(-28, -14, 56, 3); if (e.i === 3) { dot(g, 14, -61, 9, '#4a4350'); box(g, -8, -60, 22, 12, '#4a4350', 6); } },
  train(g, e, a, d) { box(g, -170, -178, 340, 172, '#eceff2', 12); g.fillStyle = '#2f9e55'; g.fillRect(-168, -76, 336, 14); for (const q of [-118, 118]) box(g, q - 34, -148, 68, 56, '#9fdcf0', 6); g.fillStyle = '#ffe9b0'; g.fillRect(-44, -156, 88, 150); const k = a >= 0 && e.q ? 1 : clamp(-d / 0.75 + 0.12, 0, 1), w = 44 * (1 - k); box(g, -44, -156, w + 2, 150, '#c6ced6', 0); box(g, 44 - w - 2, -156, w + 2, 150, '#c6ced6', 0); g.strokeStyle = '#2a1a1c'; g.lineWidth = 3; g.strokeRect(-44, -156, 88, 150); },
  trash(g, e, a) { const X0 = 96; poly(g, [[X0 - 22, -46], [X0 + 22, -46], [X0 + 17, 0], [X0 - 17, 0]], '#6f8a96'); box(g, X0 - 26, -52, 52, 9, '#8aa5b0', 3); if (a >= 0 && a < 0.55) { const k = a / 0.55, sx = s.t - e.at, x0 = 28 + sx * T.speed, x = x0 + (X0 - x0) * k + (e.q ? 0 : 46 * k), y = -92 - Math.sin(k * Math.PI) * 95 + k * 46; dot(g, x, y, 8, '#fff'); } },
  hanko(g, e, a) { box(g, -46, -46, 110, 46, '#9a6a40', 3); g.save(); g.translate(14, -48); poly(g, [[-28, 0], [30, 0], [22, -15], [-20, -15]], '#fff'); if (a >= 0) { g.save(); g.translate(8, -7); g.rotate(e.q ? 0 : 0.7); g.scale(1, 0.6); dot(g, 0, 0, 9, null, '#e5402a', 3); g.restore(); } else box(g, 3, -54, 11, 26, '#e5402a', 4); g.restore(); },
  vend(g, e, a) { box(g, -4, -136, 74, 136, '#e5402a', 6); box(g, 4, -126, 58, 62, '#fff', 3); const c = ['#2f7fd0', '#ffc83a', '#2f9e55']; for (let i = 0; i < 9; i++) box(g, 9 + (i % 3) * 18, -121 + Math.floor(i / 3) * 19, 11, 15, c[(i * 2) % 3], 2, null); const w = a >= 0 && e.q; box(g, 4, -56, 58, 20, '#14201a', 3); K.label(w ? 'あたり' : '７７' + (Math.floor(s.t * 10) % 9), 33, -45, 14, w && s.t % 0.2 < 0.1 ? '#ffe14a' : '#7dff9a', 'center', null); box(g, 6, -24, 54, 14, '#5a1a12', 2); },
  ball(g, e, a, d) { if (a < 0 || !e.q) { const k = clamp(1 - Math.abs(d) / 0.9, 0, 1), x = d < 0 ? (1 - k) * 90 : d * 160, y = -96 - Math.sin(k * Math.PI) * 80 * (d < 0) + (d > 0 ? d * 260 : 0); dot(g, x, y, 9, '#fff'); g.strokeStyle = '#e5402a'; g.lineWidth = 2; g.beginPath(); g.arc(x - 6, y, 7, -0.8, 0.8); g.stroke(); } },
  bird(g, e, a, d) { const fx = 46 - d * 60; g.save(); g.translate(fx, -240); const f = Math.sin(s.t * 16) * 12; dot(g, 0, 0, 13, '#7b8698', undefined, 2.5, 9); poly(g, [[-5, -3], [5, -3], [-3, -9 - f]], '#5f6a7c'); poly(g, [[12, -2], [21, 1], [12, 4]], '#ffb02e'); g.restore(); const y = -225 + clamp((d + 0.55) / 0.72, 0, 1) * 225; if (d > -0.55) dot(g, 2, y, y > -4 ? 14 : 6, '#fff', '#2a1a1c', 2, y > -4 ? 4 : 9); },
  umbrella() {}, coin(g, e, a) { if (!(a >= 0 && e.q)) dot(g, 12, -9, 9, '#ffd23c', '#8a5a00', 3, 9); },
  darts(g, e, a) { box(g, 66, -178, 76, 90, '#5a3a26', 6); for (const [r, c] of [[32, '#1c1722'], [25, '#f3e3c3'], [16, '#2f9e55'], [7, '#e5402a']]) dot(g, 104, -134, r, c, '#1c1722', 1.5); if (a >= 0) { const k = clamp(a / 0.16, 0, 1), x0 = 34 + a * T.speed, tx = e.q ? 104 : 74, ty = e.q ? -134 : -98, x = x0 + (tx - x0) * k, y = -98 + (ty + 98) * k; g.strokeStyle = '#ffc83a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 18, y); g.lineTo(x, y); g.stroke(); poly(g, [[x - 24, y - 6], [x - 14, y], [x - 24, y + 6]], '#e5402a', null); } },
  beer(g, e, a, d) { box(g, -46, -46, 92, 46, '#8a4a28', 0); g.fillStyle = '#c98a4a'; g.fillRect(-46, -48, 92, 8); if (a < 0 || !e.q) mug(g, d < 0 ? -d * 60 : 0, -48); },
  tsumo(g, e, a) { box(g, -30, -44, 190, 44, '#1f8a5b', 4); box(g, -34, -48, 198, 8, '#8a5a34', 3); for (let i = 0; i < 9; i++) box(g, 14 + i * 14, -70, 13, 21, '#fffdf4', 2, '#2a1a1c', 1.5); if (a >= 0) { if (e.q) box(g, -14, -72, 16, 24, '#fffdf4', 2, '#e5402a', 3); } },
  star() {},
  fork(g, e) { box(g, 38, -120, 9, 120, '#8a5a34', 0); poly(g, [[-30, -166], [92, -166], [118, -140], [92, -114], [-30, -114]], '#ffe14a'); K.label(e.go ? '寄り道中' : '寄り道？', 38, -139, 24, '#201a24', 'center', null); },
};
const SKY = [[7, '#ffb98a', '#ffe9b8'], [9, '#6fc6f5', '#d8f3ff'], [15, '#4fb3f0', '#d8f3ff'], [17.6, '#8d95ad', '#c9cdd8'], [18.6, '#5a3f8c', '#ff8f6b'], [20, '#141a45', '#4a3a80'], [24, '#070a22', '#27306e']];
const mix = (a, b, k) => 'rgb(' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k)).join() + ')';

K.games.push({
  id: 'day', title: '神がかった一日', line: '曲に合わせてタップ。全部うまくいく。', fmt: v => v.toLocaleString() + '点', T,
  start() { s = { t: -0.4, step: 0, score: 0, shown: 0, lv: 0, pt: 0, n: 0, ok: 0, god: 0, streak: 0, maxStreak: 0, det: 0, trip: -9, press: -9, pose: { k: '', t: -9 }, min: 420, ev: build(), G: K.H * 0.76 }; s.last = s.ev[s.ev.length - 1].b; },
  get s() { return s; }, down: tap,
  update(dt) {
    s.t += dt; s.G = K.H * 0.76; s.shown += (s.score - s.shown) * Math.min(1, dt * 10); if (Math.abs(s.score - s.shown) < 1) s.shown = s.score; music();
    for (const e of s.ev) {
      if (e.done || e.off) continue; const d = s.t - e.b * T.beat;
      if (e.k === 'fork') { if (d > 1.6 * T.beat) { e.done = true; s.ev.forEach(o => { if (o.need && o.b > e.b && o.b < e.b + 8) o.off = true; }); } continue; }
      if (e.need && !gone(e)) continue; if (d > T.ok) hit(e, 0);
    }
    const nx = s.ev.find(e => e.b * T.beat > s.t && active(e)) || s.ev[s.ev.length - 1], pv = s.ev.filter(e => e.b * T.beat <= s.t && active(e)).pop(); const a = pv ? MIN(pv.clock) : 415, b0 = pv ? pv.b : 0; s.min = nx.b > b0 ? a + (MIN(nx.clock) - a) * clamp((s.t / T.beat - b0) / (nx.b - b0), 0, 1) : MIN(nx.clock);
    if (s.t > (s.last + 1) * T.beat && !K.isOver()) {
      const r = s.ok / Math.max(1, s.n - 3 + s.ev.filter(e => e.k === 'fork' && !e.go).length);
      K.end({ score: s.score, text: s.score.toLocaleString() + '点', title: s.lv >= 5 ? '神がかった一日' : s.lv >= 3 ? 'ずいぶんいい一日' : s.lv >= 1 ? 'わるくない一日' : 'ふつうの一日', stats: [['うまくいった', s.ok + '回'], ['神', s.god + '回'], ['最大の連続', s.maxStreak + '回'], ['寄り道', s.det + ' / 3']], share: '神がかった一日で ' + s.score.toLocaleString() + '点！ 神 ' + s.god + '回' }, 2);
    }
  },
  render(g) {
    const W = K.W, H = K.H, G = s.G, h = s.min / 60; let i = 0; while (i < SKY.length - 2 && h > SKY[i + 1][0]) i++;
    const k = clamp((h - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]), 0, 1), night = clamp((h - 17.8) / 1.6, 0, 1), top = mix(SKY[i][1], SKY[i + 1][1], k), bot = mix(SKY[i][2], SKY[i + 1][2], k);
    const l = g.createLinearGradient(0, 0, 0, G); l.addColorStop(0, top); l.addColorStop(1, bot); g.fillStyle = l; g.fillRect(-20, -20, W + 40, H + 40);
    if (night > 0) for (let n = 0; n < 50; n++) { g.fillStyle = 'rgba(255,255,255,' + night * (0.3 + 0.6 * Math.abs(Math.sin(n + s.t * 2))) + ')'; g.fillRect(K.hash(n) * W, K.hash(n + 99) * H * 0.5, 2, 2); }
    const sk = (h - 6.5) / 12; if (sk < 1.05) dot(g, W * (0.1 + sk * 0.85), H * 0.42 - Math.sin(clamp(sk, 0, 1) * Math.PI) * H * 0.2, 27, sk > 0.85 ? '#ff7a4a' : '#fff3b0', null); if (night > 0.4) { g.globalAlpha = night; dot(g, W * 0.8, H * 0.2, 24, '#fff3c4', null); g.globalAlpha = 1; }
    const beat = 1 - ((s.t / T.beat) % 1 + 1) % 1, hop = s.lv >= 4 ? beat * beat * 6 : 0, off = s.t * T.speed;
    for (const [sp, sz, c1, c2] of [[0.18, 1.25, 0.62, 0.2], [0.45, 1, 0.8, 0.32]]) { const w = 74 * sz, o = off * sp, f = Math.floor(o / w); for (let n = -1; n < W / w + 2; n++) { const id = f + n, x = n * w - (o - f * w), bh = (80 + ((id * 73) % 97 + 97) % 97 * 1.1) * sz + hop; g.fillStyle = night ? mix(sp < 0.3 ? '#8fb4cc' : '#6f94b0', sp < 0.3 ? '#1f2450' : '#171a3c', night) : sp < 0.3 ? '#8fb4cc' : '#6f94b0'; g.globalAlpha = sp < 0.3 ? 0.55 : 0.9; g.fillRect(x, G - bh, w - 5, bh); g.globalAlpha = 1; g.fillStyle = night > 0.2 ? 'rgba(255,221,130,' + night * 0.85 + ')' : 'rgba(255,255,255,.28)'; for (let r = 0; r < bh / 22 - 1; r++) for (let q = 0; q < 3; q++) if ((r * 5 + q * 3 + id * 7) % 4) g.fillRect(x + 10 + q * 20 * sz, G - bh + 12 + r * 22, 9, 10); } }
    g.fillStyle = mix('#c9c2b4', '#3a3a58', night); g.fillRect(-20, G, W + 40, 34); g.fillStyle = mix('#8b8f98', '#23243e', night); g.fillRect(-20, G + 34, W + 40, H); g.fillStyle = mix('#ffffff', '#6d70a0', night); for (let x = -(off % 90); x < W; x += 90) g.fillRect(x, G + 74, 46, 6);
    const rain = h > 17.3 && h < 18.7; if (rain) { g.strokeStyle = '#dcebff99'; g.lineWidth = 2; g.beginPath(); for (let n = 0; n < 60; n++) { const x = K.hash(n) * W, y = (K.hash(n + 50) * G + s.t * (800 + n * 5)) % G; g.moveTo(x, y); g.lineTo(x - 5, y + 18); } g.stroke(); }
    g.save(); g.translate(0, G); g.scale(T.Z, T.Z); g.translate(0, -G);
    for (const e of s.ev) { if (e.off || e.need && !gone(e)) continue; const x = X(e); if (x < -260 || x > W + 230) continue; g.save(); g.translate(x, G); E[e.k](g, e, e.done ? s.t - e.at : -1, s.t - e.b * T.beat); g.restore(); }
    g.restore();
    const st = s.ev[s.ev.length - 1], sd = s.t - st.b * T.beat; if (sd > -2.2 && !st.done) { const q = clamp((sd + 2.2) / 2.2, 0, 1), x = W * 1.05 - q * W * 0.55, y = H * 0.04 + q * H * 0.21; g.strokeStyle = '#fff6cf'; g.lineWidth = 5; g.lineCap = 'round'; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90, y - 34); g.stroke(); g.globalAlpha = 1; dot(g, x, y, 9, '#fff', null); }
    // 主人公
    const jt = s.t - s.pose.t, pk = s.pose.k, J = ['puddle', 'wall', 'train', 'bird'].includes(pk) && jt < 0.42 ? Math.sin(jt / 0.42 * Math.PI) * (pk === 'wall' ? 74 : 62) : 0, tr = s.t - s.trip; let hold = jt < 1.1 && HOLD[pk] ? pk : null; const um = s.ev.find(e => e.k === 'umbrella'), umb = um.done && um.q && rain; if (umb) hold = 'umbrella'; const wallY = s.ev.reduce((m, e) => e.k === 'wall' && gone(e) && Math.abs(X(e) - T.manX) < 34 && (s.t > e.b * T.beat - 0.02) ? 28 + e.i * 7 : m, 0), ts = s.ev[0];
    g.save(); g.translate(0, G); g.scale(T.Z, T.Z); g.translate(0, -G);
    if (s.lv >= 4) for (let n = 0; n < 5; n++) { const x = ((n * 97 - off * 0.8) % (W + 80) + W + 80) % (W + 80) - 40; g.globalAlpha = 0.8; dot(g, x, G - 34 - hop, 9, ['#ff8f6b', '#6ad8ff', '#aef58a', '#ffe14a', '#ff9ad0'][n], '#1c1722', 2); box(g, x - 9, G - 26 - hop, 18, 26, ['#ff8f6b', '#6ad8ff', '#aef58a', '#ffe14a', '#ff9ad0'][n], 6, '#1c1722', 2); g.globalAlpha = 1; }
    man(g, T.manX, G, { t: s.t, w: s.t / T.beat, jump: Math.max(J, wallY ? wallY + Math.max(0, J - 40) : 0), arm: umb ? 0.45 : jt < 0.5 ? 1 - clamp((jt - 0.3) / 0.2, 0, 1) : 0, trip: tr < 0.6 ? tr / 0.6 : 0, god: s.lv, happy: jt < 0.6, hold, mouth: ts.done && ts.q && s.t - ts.at < 3.2 }); g.restore();
    // タイミングの輪：ちぢんで重なった瞬間にタップ
    const nx = K.isOver() ? [] : s.ev.filter(e => e.k !== 'fork' && !e.done && !e.off && !(e.need && !gone(e))).slice(0, 4); nx.forEach((e, n) => { const d = e.b * T.beat - s.t; if (d > 1.5 * (e.need ? 0.9 : 1) || d < -T.ok) return; const cx = K.W / 2, cy = G + 92 > H - 60 ? H - 62 : G + 106; if (!n) { g.fillStyle = Math.abs(d) < T.ok ? '#ffe14a' : '#ffffffdd'; g.beginPath(); g.arc(cx, cy, 30, 0, TAU); g.fill(); g.strokeStyle = '#1c1722'; g.lineWidth = 3; g.stroke(); } g.strokeStyle = n ? '#ffffff88' : '#fff'; g.lineWidth = n ? 3 : 6; g.beginPath(); g.arc(cx, cy, 30 + Math.max(0, d) * 105, 0, TAU); g.stroke(); });
    const f = s.ev.find(e => e.k === 'fork' && !e.done && s.t > (e.b - 3) * T.beat); if (f && !K.isOver()) { box(g, W / 2 - 150, H * 0.3, 300, 92, '#fffdf4', 16); K.label(f.name, W / 2, H * 0.3 + 32, 25, '#201a24', 'center', null); K.label('タップで寄り道　4連続・点2倍', W / 2, H * 0.3 + 62, 15, '#e5402a', 'center', null); const r = clamp(((f.b + 1.6) * T.beat - s.t) / (5 * T.beat), 0, 1); g.fillStyle = '#e5402a'; g.fillRect(W / 2 - 134, H * 0.3 + 78, 268 * r, 5); }
    else if (nx[0] && !K.isOver() && nx[0].b * T.beat - s.t < 1.5) K.label(nx[0].name, W / 2, H * 0.2, 30, '#fff');
    if (s.t < 3) K.label('輪が重なったらタップ', W / 2, H * 0.31, 25, '#fff');
  },
  hud(g) { K.label(Math.round(s.shown).toLocaleString(), 14, 32, 32, '#fff', 'left'); const m = Math.floor(s.min); K.label(Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'), K.W - 14, 32, 30, '#fff', 'right'); for (let i = 0; i < 5; i++) { box(g, 15 + i * 25, 57, 21, 9, i < s.lv ? '#ffe14a' : '#0005', 4, '#1a1016', 2); } K.label('神がかり', 146, 62, 13, '#fff', 'left'); },
  bot(skill, dt) { const f = s.ev.find(e => e.k === 'fork' && !e.done && s.t > (e.b - 2) * T.beat); if (f) { if (!f.ask) { f.ask = true; if (Math.random() < skill) tap(); } return; } const e = s.ev.find(e => e.k !== 'fork' && !e.done && !e.off && !(e.need && !gone(e))); if (!e) return; if (e.aim == null) e.aim = (Math.random() + Math.random() - 1) * (0.42 - skill * 0.32); if (s.t >= e.b * T.beat + e.aim) tap(); },
  thumb(g, t, W, H) { const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#4fb3f0'); l.addColorStop(1, '#ffe9b8'); g.fillStyle = l; g.fillRect(0, 0, W, H); dot(g, 292, 40, 22, '#fff3b0', null); g.fillStyle = '#6f94b0'; for (let i = 0; i < 9; i++) { const x = ((i * 56 - t * 30) % 504 + 504) % 504 - 60; g.fillRect(x, H - 58 - (i * 37) % 38, 48, 90); } g.fillStyle = '#c9c2b4'; g.fillRect(0, H - 20, W, 20); const p = (t % 2.2) / 2.2, x = W * 1.1 - p * W * 1.1, d = Math.abs(x - 118) / 55; dot(g, x, H - 14, 46, '#5fb4e8', '#fff8', 3, 6); g.translate(118, H - 14); g.scale(0.72, 0.72); man(g, 0, 0, { t, w: t / 0.5, jump: d < 1 ? (1 - d * d) * 14 : 0, arm: d < 1 ? 1 : 0, god: 3, happy: true }); },
});
})();

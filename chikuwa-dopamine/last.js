/* 最後の一手だけ：いちばん気持ちいい「最後」だけを、次々に決める */
(() => {
'use strict';
const { rnd, irnd, pick, shuffle, clamp, ease, box, dot, poly, grad, tone, noise, TAU } = K;
const T = { time: 50, limit: [4.2, 2.3], intro: 0.16, hold: [0.5, 0.42, 0.62], wipe: 0.24 };   // limit：最初と最後の持ち時間
let s = null, c = null;   // c：いまの場面

/* ---- 麻雀のあがり判定（0-8 萬・9-17 筒・18-26 索・27-33 字） ---- */
const isWin = ts => { const n = new Array(34).fill(0); ts.forEach(t => n[t]++); if (n.some(v => v > 4)) return false;
  const sets = k => { const i = n.findIndex(v => v > 0); if (i < 0) return true; if (n[i] >= 3) { n[i] -= 3; const r = sets(); n[i] += 3; if (r) return true; } if (i < 27 && i % 9 < 7 && n[i + 1] && n[i + 2]) { n[i]--; n[i + 1]--; n[i + 2]--; const r = sets(); n[i]++; n[i + 1]++; n[i + 2]++; if (r) return true; } return false; };
  for (let i = 0; i < 34; i++) if (n[i] >= 2) { n[i] -= 2; const r = sets(); n[i] += 2; if (r) return true; } return false; };
const tname = t => 'mpsz'[Math.floor(t / 9)] + (t % 9 + 1), IMG = {};
const timg = t => { const k = tname(t); if (!IMG[k]) { IMG[k] = new Image(); IMG[k].src = 'img/tiles/' + k + '.png'; } return IMG[k]; };
const tile = (g, t, x, y, w) => { const m = timg(t); if (m.complete && m.naturalWidth) g.drawImage(m, x, y, w, w * 19 / 15); else box(g, x, y, w, w * 19 / 15, '#fff', 4); };

/* 場面の終わり：q 2＝神、1＝決まった、0＝はずれ。x,y は最後の一手の場所（次の場面はそこから開く） */
function done(q, x, y, col) {
  if (c.over) return; c.over = true; c.q = q; c.ot = 0; c.px = x; c.py = y; c.pc = col || '#fff'; s.count++;
  if (q) {
    s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo); s.ok++; if (q === 2) s.kami++;
    const quick = Math.max(0, 1 - c.t / c.limit), v = Math.round((q === 2 ? 300 : 120) * (1 + Math.min(s.combo - 1, 20) * 0.1) + quick * 60); s.score += v;
    if (q === 2) { K.kick(11, 0.07, 0.2, '#fff6cf'); K.ring(x, y, 900, '#fff', 10, 0.45); K.ring(x, y, 560, '#ffe14a', 7, 0.45); K.spark(x, y, 42, 620, ['#fff', '#ffe14a', '#ff7a5a']); K.arp(5 + Math.min(s.combo, 9), 5, 0.045, 0.15); tone(110, 0.25, 'sine', 0.5, 0, 0.5); K.text('神', x, y - 70, 70, '#ffe14a', 0.75, -50); }
    else { K.kick(5, 0.03); K.ring(x, y, 560, '#fff', 6, 0.35); K.spark(x, y, 16, 380, '#fff'); K.arp(4 + Math.min(s.combo, 9), 2, 0.06, 0.14); K.text('決まった', x, y - 62, 32, '#fff', 0.6); }
    K.text('+' + v, x, y - 18, 26, '#fff', 0.6); K.buzz(q === 2 ? [20, 20, 50] : 15);
  } else { s.combo = 0; tone(170, 0.3, 'triangle', 0.25, 0, 0.55); K.text('あらら', x, y - 60, 34, '#cfd6e6', 0.7, 30); K.kick(3); }
}
const V = {};
/* 1. ジグソー：動く最後の 1 片を、穴の上で止める */
V.jigsaw = { say: '残り1ピース', bg: ['#f4c95d', '#f0a83a'], init(c) { c.hx = irnd(1, 3); c.hy = irnd(1, 3); c.z = 62; c.x0 = (K.W - 310) / 2; c.y0 = K.H * 0.5 - 155; c.sp = 2.4 + s.lv * 1.7; c.ph = rnd(0, 6); c.cx = c.x0 + (c.hx + 0.5) * c.z; c.cy = c.y0 + (c.hy + 0.5) * c.z; c.px0 = c.cx; },
  upd(c) { if (!c.over) c.mx = K.W / 2 + Math.sin(c.t * c.sp + c.ph) * 158; else if (c.q) c.mx += (c.cx - c.mx) * 0.4; },
  down(c) { const d = Math.abs(c.mx - c.cx); done(d < 11 ? 2 : d < 30 ? 1 : 0, c.cx, c.cy, '#ff8f6b'); if (c.q) { noise(0.05, 0.5, 2500, 900); tone(700, 0.05, 'square', 0.1); } },
  pic(g, c, clip) { g.save(); g.beginPath(); clip(); g.clip(); const { x0: x, y0: y } = c; g.fillStyle = grad(g, y, y + 310, '#3e6fd8', '#ffb27a'); g.fillRect(x - 20, y - 20, 350, 350); dot(g, x + 225, y + 95, 34, '#fff2b0', null); poly(g, [[x - 20, y + 260], [x + 110, y + 95], [x + 150, y + 95], [x + 290, y + 260]], '#465a9c', null); poly(g, [[x + 83, y + 130], [x + 110, y + 95], [x + 150, y + 95], [x + 178, y + 130], [x + 155, y + 120], [x + 130, y + 138], [x + 108, y + 120]], '#fff', null); g.fillStyle = '#2f8f7a'; g.fillRect(x - 20, y + 245, 350, 100); g.fillStyle = '#59bd9a'; for (let i = 0; i < 9; i++) g.fillRect(x + i * 40 - 12, y + 262 + (i % 3) * 15, 26, 4); g.restore(); },
  shape(g, x, y, z) { const k = z * 0.19; g.moveTo(x, y); g.lineTo(x + z / 2 - k, y); g.arc(x + z / 2, y - k * 0.5, k, Math.PI * 0.9, Math.PI * 0.1); g.lineTo(x + z, y); g.lineTo(x + z, y + z / 2 - k); g.arc(x + z + k * 0.5, y + z / 2, k, Math.PI * 1.4, Math.PI * 0.6); g.lineTo(x + z, y + z); g.lineTo(x + z / 2 + k, y + z); g.arc(x + z / 2, y + z - k * 0.5, k, Math.PI * 0.1, Math.PI * 0.9, true); g.lineTo(x, y + z); g.lineTo(x, y + z / 2 + k); g.arc(x + k * 0.5, y + z / 2, k, Math.PI * 0.6, Math.PI * 1.4, true); g.closePath(); },
  draw(g, c) {
    const { x0: x, y0: y, z } = c; box(g, x - 9, y - 9, 328, 328, '#8a5a34', 6); this.pic(g, c, () => g.rect(x, y, 310, 310)); g.strokeStyle = '#0004'; g.lineWidth = 1.5;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { g.save(); g.beginPath(); g.rect(x, y, 310, 310); g.clip(); g.beginPath(); this.shape(g, x + i * z, y + j * z, z); g.stroke(); g.restore(); }
    g.fillStyle = '#5a3a22'; g.beginPath(); this.shape(g, c.cx - z / 2, c.cy - z / 2, z); g.fill();
    const lift = c.over && c.q ? 0 : 12, dx = (c.mx == null ? K.W / 2 : c.mx) - c.cx; g.save(); g.translate(dx, -lift); if (lift) { g.fillStyle = '#0004'; g.save(); g.translate(6, 16); g.beginPath(); this.shape(g, c.cx - z / 2, c.cy - z / 2, z); g.fill(); g.restore(); } this.pic(g, c, () => this.shape(g, c.cx - z / 2, c.cy - z / 2, z)); g.strokeStyle = lift ? '#fff' : '#0004'; g.lineWidth = lift ? 3.5 : 1.5; g.beginPath(); this.shape(g, c.cx - z / 2, c.cy - z / 2, z); g.stroke(); g.restore();
  }, bot: c => Math.abs(c.mx - c.cx) < 20 && [1, 1] };
/* 2. 麻雀：あがり牌を選ぶ */
V.mahjong = { say: 'ツモる牌は？', bg: ['#1f8a5b', '#12603f'], long: 1.35, init(c) {
    for (;;) { const suits = shuffle([0, 9, 18]), run = b => { const n = irnd(0, 6); return [b + n, b + n + 1, b + n + 2]; }; const head = irnd(27, 33); const g1 = run(suits[0]), g2 = run(suits[1]), g3 = Math.random() < 0.4 ? Array(3).fill(irnd(27, 33)) : run(suits[1]); if (g3[0] === head) continue; const w = run(suits[2]), out = irnd(0, 2); c.win = w[out]; c.part = w.filter((_, i) => i !== out); c.sets = [g1, g2, g3, [head, head]]; c.hand = [...g1, ...g2, ...g3, head, head, ...c.part]; const lo = Math.floor(w[0] / 9) * 9, no = []; for (let t = lo; t < lo + 9; t++) if (!isWin([...c.hand, t])) no.push(t); if (!isWin([...c.hand, c.win]) || no.length < 2 || Math.max(...c.hand.map(t => c.hand.filter(u => u === t).length)) > 4) continue; c.opt = shuffle([c.win, ...shuffle(no).slice(0, 2)]); break; }
    c.x = i => K.W / 2 - 150 + i * 106; c.y = K.H * 0.62; },
  down(c, x, y) { const i = c.opt.findIndex((_, i) => x > c.x(i) - 9 && x < c.x(i) + 97 && y > c.y - 14 && y < c.y + 128); if (i < 0) return; c.sel = i; const ok = c.opt[i] === c.win; done(ok ? c.t < 1.7 ? 2 : 1 : 0, c.x(i) + 44, c.y + 40, '#f4efdc'); noise(0.05, 0.6, 1800, 500); if (ok) K.text('ツモ！', K.W / 2, K.H * 0.24, 58, '#fff', 0.7, 0); },
  draw(g, c) { const w = 41; let y = K.H * 0.25; const row = (a, x) => a.forEach((t, i) => tile(g, t, x + i * w, y, w)); const X = K.W / 2; row(c.sets[0], X - 172); row(c.sets[1], X - 38); row(c.sets[3], X + 96); y += 74; row(c.sets[2], X - 172); c.part.sort((a, b) => a - b); const gx = X + 6; const all = [...c.part, c.win].sort((a, b) => a - b); box(g, gx - 8, y - 8, w * 3 + 16, 68, '#0003', 8, '#ffe14a', 3); all.forEach((t, i) => { if (t === c.win && !(c.over && c.q)) { box(g, gx + i * w + 3, y + 3, w - 6, 46, '#0004', 5, '#ffe14a', 2); K.label('？', gx + i * w + w / 2, y + 26, 24, '#ffe14a', 'center', null); } else tile(g, t, gx + i * w, y, w); });
    c.opt.forEach((t, i) => { const up = c.sel === i ? -16 : 0; if (c.over && !c.q && t === c.win) box(g, c.x(i) - 5, c.y - 5, 98, 122, '#ffe14a', 10, null); tile(g, t, c.x(i), c.y + up, 88); }); },
  bot: c => [c.x(c.opt.indexOf(c.win)) + 40, c.y + 40] };
/* 3. 777：最後の 7 を止める */
const SYM = [g => { K.label('7', 0, 3, 74, '#f0301e', 'center', '#fff', 0.12); }, g => { poly(g, [[-24, 16], [-17, -8], [0, -26], [17, -8], [24, 16]], '#ffc928'); dot(g, 0, 21, 6, '#a86a00'); }, g => { dot(g, -13, 13, 12, '#e8304a'); dot(g, 14, 10, 12, '#e8304a'); g.strokeStyle = '#3e9b45'; g.lineWidth = 4; g.beginPath(); g.moveTo(-13, 2); g.quadraticCurveTo(-2, -24, 12, -26); g.lineTo(14, -2); g.stroke(); }, g => { box(g, -32, -15, 64, 30, '#26366e', 6); K.label('BAR', 0, 1, 22, '#fff', 'center', null); }, g => { box(g, -28, -14, 54, 28, '#d9964a', 12); dot(g, 25, 0, 6, '#fff3d8', '#2a1a1c', 2.5, 13); }];
V.seven = { say: '最後の「7」', bg: ['#6a2bd1', '#2b1267'], init(c) { c.st = [0, 1, 2, 3, 4, 1]; c.p = rnd(1, 5); c.sp = 5 + s.lv * 3; c.wx = K.W / 2 + 108; c.wy = K.H * 0.46; },
  upd(c, dt) { if (!c.over) { const a = Math.floor(c.p); c.p = (c.p + dt * c.sp) % 6; if (Math.floor(c.p) !== a) tone(420, 0.03, 'square', 0.03); } else { const to = c.stop; c.p += (to - c.p) * 0.35; } },
  down(c) { let d = c.p > 3 ? c.p - 6 : c.p; const a = Math.abs(d); if (a < 0.62) { c.p = d; c.stop = 0; } else c.stop = Math.round(c.p); done(a < 0.3 ? 2 : a < 0.62 ? 1 : 0, c.wx, c.wy, '#f0301e'); noise(0.06, 0.6, 900, 300); if (c.q) for (let i = 0; i < 26; i++) K.bit(K.W / 2 + rnd(-120, 120), K.H * 0.72, rnd(-260, 260), rnd(-820, -300), { life: 1, draw: g => dot(g, 0, 0, 9, '#ffd23c', '#8a5a00', 2) }); },
  draw(g, c) { const X = K.W / 2, y = c.wy; box(g, X - 178, y - 150, 356, 330, '#d8322a', 24); box(g, X - 162, y - 72, 324, 150, '#ffd23c', 12); K.label('777', X, y - 112, 46, '#ffe14a'); for (let i = 0; i < 3; i++) { const x = X - 108 + i * 108; box(g, x - 48, y - 62, 96, 130, '#fffdf4', 6); g.save(); g.beginPath(); g.rect(x - 47, y - 61, 94, 128); g.clip(); if (i < 2) { g.translate(x, y); SYM[0](g); } else for (let k = -2; k <= 2; k++) { const j = Math.round(c.p) + k, dy = (c.p - j) * 92; g.save(); g.translate(x, y + dy); SYM[c.st[((j % 6) + 6) % 6]](g); g.restore(); } g.restore(); } g.fillStyle = '#ff5a3a'; g.fillRect(X - 162, y + 1, 324, 3); for (let i = 0; i < 3; i++) dot(g, X - 108 + i * 108, y + 130, 25, i < 2 ? '#7a2420' : c.over ? '#7a2420' : Math.sin(c.t * 18) > 0 ? '#ffe14a' : '#ff9a3a'); },
  bot: c => (c.p < 0.35 || c.p > 5.65) && [1, 1] };
/* 4. 給油：ぴったりの金額で止める */
V.gas = { say: 'ぴったりで止める', bg: ['#39a0ed', '#1b6fc4'], init(c) { c.to = irnd(2, 5) * 1000; c.yen = c.to - irnd(34, 48) * 10; c.sp = 20 + s.lv * 9; c.a = 0; },
  upd(c, dt) { if (c.over) return; c.a += dt * c.sp; while (c.a > 1) { c.a--; c.yen += 10; tone(500 + (c.to - c.yen < 60 ? 500 : 0), 0.025, 'square', 0.035); } if (c.yen > c.to + 70) done(0, K.W / 2, K.H * 0.42); },
  down(c) { const d = Math.abs(c.yen - c.to); done(d <= 10 ? 2 : d <= 40 ? 1 : 0, K.W / 2, K.H * 0.42, '#ffe14a'); tone(160, 0.12, 'square', 0.15); if (c.q === 2) { c.yen = c.to; } },
  draw(g, c) { const X = K.W / 2, y = K.H * 0.42; g.fillStyle = '#2c3440'; g.fillRect(0, K.H * 0.8, K.W, K.H); box(g, X - 140, y - 130, 280, K.H * 0.8 - y + 130, '#f4f6f8', 16); box(g, X - 140, y - 130, 280, 56, '#e5402a', 16); K.label('レギュラー', X, y - 101, 24, '#fff', 'center', null); box(g, X - 120, y - 48, 240, 96, '#14201a', 8); K.label('¥' + c.yen.toLocaleString(), X + 108, y + 2, 56, c.over && c.q ? '#ffe14a' : '#7dff9a', 'right', null); K.label('目標  ¥' + c.to.toLocaleString(), X, y + 84, 30, '#201a24', 'center', null); g.strokeStyle = '#22262e'; g.lineWidth = 11; g.beginPath(); g.moveTo(X + 140, y + 110); g.bezierCurveTo(X + 200, y + 260, X + 90, y + 250, X + 60, y + 170); g.stroke(); g.save(); g.translate(X + 58, y + 164); g.rotate(-0.5); box(g, -14, -36, 28, 50, '#e5402a', 6); box(g, -52, -34, 42, 11, '#aeb7c2', 3); g.restore(); },
  bot: c => c.yen >= c.to - 10 && [1, 1] };
/* 5. 保護フィルム：最後まで一気にはがす（なぞる） */
V.film = { say: '一気にはがす →', bg: ['#ff8aa8', '#e8547e'], init(c) { c.w = 210; c.h = 330; c.x = K.W / 2 - 105; c.y = K.H * 0.5 - 150; c.p = 0; c.tears = 0; },
  down(c, x) { c.drag = x; c.p0 = c.p; if (!c.t1) c.t1 = c.t; }, up(c) { if (c.drag != null && !c.over && c.p > 0.04) c.tears++; c.drag = null; },
  move(c, x) { if (c.drag == null || c.over) return; const p = clamp(c.p0 + (x - c.drag) / 185, c.p, 1); if (p > c.p + 0.012) noise(0.05, 0.16 + p * 0.1, 1800 + p * 3800, 2600 + p * 4200, 0, 3); c.p = p; if (p >= 1) { done(!c.tears && c.t - c.t1 < 0.75 ? 2 : 1, K.W / 2, c.y + 160, '#bfe9ff'); K.bit(K.W / 2 + 90, c.y + 150, 420, -420, { life: 1, vr: 5, draw: g => { g.globalAlpha *= 0.6; box(g, -80, -120, 160, 240, '#d8f3ff', 18, '#fff', 3); } }); } },
  draw(g, c) { box(g, c.x - 10, c.y - 12, c.w + 20, c.h + 24, '#22222b', 34); g.save(); g.beginPath(); g.roundRect(c.x, c.y, c.w, c.h, 24); g.clip(); g.fillStyle = grad(g, c.y, c.y + c.h, '#31d0c6', '#3b5be0'); g.fillRect(c.x, c.y, c.w, c.h); K.label('10:08', K.W / 2, c.y + 84, 48, '#fff', 'center', null); for (let i = 0; i < 8; i++) box(g, c.x + 22 + (i % 4) * 44, c.y + 210 + Math.floor(i / 4) * 48, 34, 34, ['#ffd23c', '#ff6a4a', '#fff', '#7be08a'][(i * 3) % 4], 9, null);
    if (c.p < 1) { const e = c.x + c.p * (c.w + 60); poly(g, [[e, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [e - 46, c.y + c.h]], '#e6f2fa99', null); for (let i = 0; i < 9; i++) if (c.x + (i * 53) % c.w > e) dot(g, c.x + (i * 53) % c.w, c.y + 30 + (i * 97) % (c.h - 50), 5 + i % 4, '#ffffff66', '#fff8', 1.5); poly(g, [[e, c.y], [e + 34 + c.p * 60, c.y], [e - 6 + c.p * 60, c.y + c.h], [e - 46, c.y + c.h]], '#ffffffdd', '#b8cfdd', 2); } else { g.globalAlpha = 0.6; const k = ((c.ot || 0) * 2.2) % 2; poly(g, [[c.x - 80 + k * 300, c.y], [c.x - 40 + k * 300, c.y], [c.x - 100 + k * 300, c.y + c.h], [c.x - 140 + k * 300, c.y + c.h]], '#fff', null); g.globalAlpha = 1; } g.restore();
    if (!c.over && c.drag == null) { const k = (c.t * 1.3) % 1; g.globalAlpha = 0.8 - k * 0.6; dot(g, c.x + 20 + k * 170, c.y + c.h * 0.55, 22, '#fff', '#22222b', 3); g.globalAlpha = 1; } },
  drag: true };
/* 6. プチプチ：最後の 1 つを見つけてつぶす */
V.bubble = { say: '残り1つ', bg: ['#7fd6c2', '#3da892'], init(c) { c.nx = 6; c.ny = 8; c.i = irnd(0, c.nx * c.ny - 1); c.x0 = K.W / 2 - 143; c.y0 = K.H * 0.5 - 180; c.seed = irnd(0, 99); },
  pos: (c, i) => [c.x0 + (i % c.nx) * 57 + (Math.floor(i / c.nx) % 2) * 0, c.y0 + Math.floor(i / c.nx) * 54],
  down(c, x, y) { const [a, b] = this.pos(c, c.i); if (Math.hypot(x - a, y - b) < 36) { done(c.t < 1.05 ? 2 : 1, a, b, '#dff7f1'); noise(0.04, 0.9, 1500, 500); tone(300, 0.07, 'sine', 0.6, 0, 2.2); } else { c.slip = (c.slip || 0) + 1; tone(120, 0.04, 'sine', 0.2); if (c.slip > 2) done(0, a, b); } },
  draw(g, c) { box(g, c.x0 - 38, c.y0 - 38, 361, 454, '#ffffff44', 12, '#fff', 3); for (let i = 0; i < c.nx * c.ny; i++) { const [x, y] = this.pos(c, i), pop = i !== c.i || c.over && c.q; if (pop) { dot(g, x, y, 22, '#ffffff33', '#ffffff99', 2); g.strokeStyle = '#fffb'; g.lineWidth = 2; g.beginPath(); const a = (i * 7 + c.seed) % 6; g.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); g.lineTo(x + Math.cos(a + 2) * 5, y + Math.sin(a + 2) * 5); g.lineTo(x + Math.cos(a + 3.4) * 13, y + Math.sin(a + 3.4) * 13); g.stroke(); } else { dot(g, x + 2, y + 4, 23, '#1b6b5a55', null); dot(g, x, y, 23, '#dffaf3', '#fff', 3); dot(g, x - 7, y - 8, 6, '#fff', null); } } },
  bot(c) { return V.bubble.pos(c, c.i); } };
/* 7. ビンゴ：呼ばれた番号をあける */
V.bingo = { say: 'リーチ！', bg: ['#ff9a3a', '#f0702a'], init(c) { const cols = [0, 1, 2, 3, 4].map(i => shuffle([...Array(15).keys()].map(k => k + 1 + i * 15)).slice(0, 5)); c.n = []; for (let r = 0; r < 5; r++) for (let k = 0; k < 5; k++) c.n.push(cols[k][r]); c.on = c.n.map(() => Math.random() < 0.42); const L = pick([[0, 6, 12, 18, 24], [4, 8, 12, 16, 20], [5, 6, 7, 8, 9], [15, 16, 17, 18, 19], [1, 6, 11, 16, 21], [3, 8, 13, 18, 23]]); L.forEach(i => c.on[i] = true); c.L = L; c.on[12] = true; c.i = pick(L.filter(i => i !== 12)); c.on[c.i] = false; c.x0 = K.W / 2 - 160; c.y0 = K.H * 0.42; },
  down(c, x, y) { const i = Math.floor((y - c.y0) / 64) * 5 + Math.floor((x - c.x0) / 64); if (x < c.x0 || x > c.x0 + 320 || y < c.y0 || y > c.y0 + 320) return; const ok = i === c.i; done(ok ? c.t < 1.3 ? 2 : 1 : 0, c.x0 + (c.i % 5) * 64 + 32, c.y0 + Math.floor(c.i / 5) * 64 + 32, '#fff'); if (ok) { c.on[i] = true; noise(0.06, 0.6, 1200, 400); K.text('ビンゴ！', K.W / 2, K.H * 0.23, 60, '#fff', 0.7, 0); } },
  draw(g, c) { const X = K.W / 2, by = K.H * 0.27; if (!(c.over && c.q)) { dot(g, X, by, 50, '#fff'); dot(g, X, by, 38, '#fff', '#e5402a', 5); K.label(c.n[c.i] + '', X, by + 2, 42, '#201a24', 'center', null); } box(g, c.x0 - 10, c.y0 - 10, 340, 340, '#fff8ea', 14); for (let i = 0; i < 25; i++) { const x = c.x0 + (i % 5) * 64, y = c.y0 + Math.floor(i / 5) * 64, win = c.over && c.q && c.L.includes(i); box(g, x + 3, y + 3, 58, 58, win ? '#ffe14a' : '#fff', 8, '#d9c9ac', 2); if (c.on[i]) dot(g, x + 32, y + 32, 23, win ? '#e5402a' : '#f7a58c', null); K.label(i === 12 ? '★' : c.n[i] + '', x + 32, y + 33, 25, c.on[i] ? '#fff' : '#201a24', 'center', null); } },
  bot: c => [c.x0 + (c.i % 5) * 64 + 32, c.y0 + Math.floor(c.i / 5) * 64 + 32] };
/* 8. キューブ：最後のひと回し。右か左か */
V.cube = { say: '最後のひと回し', bg: ['#4b5570', '#262c3d'], init(c) { c.dir = pick([-1, 1]); c.a = c.dir * 0.62; c.row = irnd(0, 2); c.col = shuffle(['#e5402a', '#ffd23c', '#2f9e55', '#2f6fd8']); },
  upd(c) { if (c.over) c.a += ((c.q ? 0 : c.dir * 1.57) - c.a) * 0.3; else c.w = Math.sin(c.t * 8) * 0.025; },
  down(c, x) { const d = x > K.W / 2 ? 1 : -1; done(d === -c.dir ? c.t < 0.95 ? 2 : 1 : 0, K.W / 2, K.H * 0.44, c.col[0]); noise(0.12, 0.35, 700, 1800); },
  draw(g, c) { const X = K.W / 2, y0 = K.H * 0.44 - 126, z = 84, R = 126; for (let r = 0; r < 3; r++) { const a = r === c.row ? c.a + (c.over ? 0 : c.w || 0) : 0, y = y0 + r * z; const face = (t, col) => { const x0 = Math.sin(t) * R - Math.cos(t) * R, x1 = Math.sin(t) * R + Math.cos(t) * R; if (x1 - x0 < 3) return; for (let k = 0; k < 3; k++) { const w = (x1 - x0) / 3, p = Math.min(5, w * 0.08); box(g, X + x0 + k * w, y, w, z, '#14161d', 5, null); box(g, X + x0 + k * w + p, y + 5, w - p * 2, z - 10, col, 9, null); } }; face(a, c.col[0]); if (Math.abs(a) > 0.02) face(a > 0 ? a - Math.PI / 2 : a + Math.PI / 2, c.col[a > 0 ? 1 : 2]); }
    const y = K.H * 0.8; for (const q of [-1, 1]) { const on = c.over && c.q && q === -c.dir; box(g, X + q * 88 - 66, y - 42, 132, 84, on ? '#ffe14a' : '#fff', 18); poly(g, [[X + q * 88 + q * 30, y], [X + q * 88 - q * 6, y - 24], [X + q * 88 - q * 6, y - 9], [X + q * 88 - q * 30, y - 9], [X + q * 88 - q * 30, y + 9], [X + q * 88 - q * 6, y + 9], [X + q * 88 - q * 6, y + 24]], '#201a24', null); } },
  bot: c => [K.W / 2 - c.dir * 80, K.H * 0.8] };
/* 締め：花火。てっぺんで開く。最大の演出はここだけ */
V.hanabi = { say: '最後の最後', bg: ['#0a1238', '#2a2c6b'], limit: 3.2, init(c) { c.top = 1.75; c.hum = 0; }, y: c => { const k = Math.min(c.t, 3.2) / c.top; return K.H * 0.86 - (2 * k - k * k) * K.H * 0.56; },
  upd(c, dt) { if (!c.over) { c.hum -= dt; if (c.hum <= 0) { c.hum = 0.06; const k = c.t / c.top; tone(700 + Math.min(k, 1) * 900 - Math.max(0, k - 1) * 700, 0.08, 'sine', 0.06); } if (c.t < c.top && Math.random() < 0.6) K.spark(K.W / 2, this.y(c) + 14, 1, 60, '#ffd98a', 300); } },
  down(c) { const d = Math.abs(c.t - c.top), q = d < 0.17 ? 2 : d < 0.5 ? 1 : 0, x = K.W / 2, y = this.y(c), v = [100, 1000, 3000][q] + s.kami * [20, 60, 150][q]; c.over = true; c.q = q; c.ot = 0; c.px = x; c.py = y; s.score += v; s.fire = q;
    const col = [['#8a93b8'], ['#ffd98a', '#ff9a6a'], ['#fff', '#ffe14a', '#ff6a9a', '#6ad8ff', '#aef58a']][q]; K.kick([4, 16, 34][q], [0, 0.1, 0.3][q], [0, 0.2, 0.35][q], '#fff6cf'); K.spark(x, y, [20, 90, 190][q], [260, 640, 1000][q], col, 260); for (let k = 0; k < [0, 2, 5][q]; k++) K.ring(x, y, 280 + k * 190, col[k % col.length], 9, 1); if (q === 2) K.confetti(x, y, 80, 900, col);
    tone(50, [0.3, 0.9, 1.6][q], 'sine', 0.7, 0, 0.5); noise([0.2, 0.7, 1.4][q], 0.6, 1600, 80); if (q) K.arp(5, q * 7, 0.07, 0.13); if (q === 2) for (let i = 0; i < 24; i++) noise(0.04, 0.2, 5000, 3000, 0.4 + i * 0.05 + Math.random() * 0.03);
    K.text(['しゅん…', 'たまや', '大輪'][q], x, K.H * 0.6, [34, 48, 84][q], q === 2 ? '#ffe14a' : '#fff', 2, -6); K.text('+' + v.toLocaleString(), x, K.H * 0.6 + 62, 32, '#fff', 2, -6); K.end(result(), q === 2 ? 2.4 : 1.7); },
  draw(g, c) { const X = K.W / 2; g.fillStyle = '#fff8'; for (let i = 0; i < 40; i++) g.fillRect(K.hash(i) * K.W, K.hash(i + 99) * K.H * 0.6, 2, 2); g.fillStyle = '#0a0d22'; for (let i = 0; i < 9; i++) g.fillRect(i * 58 - 20, K.H * 0.86 - (i * 37) % 50, 50, 200); g.fillRect(0, K.H * 0.86, K.W, 200); if (!c.over) { const y = this.y(c); g.strokeStyle = '#ffd98a66'; g.lineWidth = 4; g.beginPath(); g.moveTo(X, Math.min(y + 90, K.H * 0.86)); g.lineTo(X, y); g.stroke(); dot(g, X, y, 8, '#fff3c4', null); g.globalAlpha = 0.6; K.label('てっぺんでタップ', X, K.H * 0.92, 22, '#fff', 'center', null); g.globalAlpha = 1; } },
  bot: c => c.t > c.top - 0.08 && [1, 1] };
const ORDER = ['jigsaw', 'seven', 'mahjong', 'bubble', 'gas', 'cube', 'film', 'bingo'];

function next(last) {
  if (!s.bag.length) { s.bag = s.count < 8 ? ORDER.slice() : shuffle(ORDER.slice()); if (s.bag[0] === s.prev) s.bag.push(s.bag.shift()); }
  const k = last ? 'hanabi' : s.bag.shift(), v = V[k]; s.prev = k; s.lv = clamp(s.count / 22, 0, 1);
  c = s.c = { k, v, t: -T.intro, over: false, limit: v.limit || (T.limit[0] + (T.limit[1] - T.limit[0]) * s.lv) * (v.long || 1) }; v.init(c); noise(0.12, 0.12, 900, 2600);
}
function result() {
  const r = s.count ? s.ok / s.count : 0;
  return { score: s.score, text: s.score.toLocaleString() + '点', title: s.fire === 2 && r > 0.85 ? 'すべてを終わらせる者' : r > 0.7 ? '仕上げの名人' : r > 0.4 ? 'いいところ取り' : 'あと一歩の人', stats: [['決めた最後', s.ok + ' / ' + s.count], ['神', s.kami + '回'], ['最大の連続', s.maxCombo + '回'], ['締めの花火', ['しゅん…', 'たまや', '大輪'][s.fire || 0]]], share: '最後の一手だけで ' + s.score.toLocaleString() + '点！ 最後を ' + s.ok + '回決めた' };
}
const drawScene = (g, c) => { g.fillStyle = grad(g, 0, K.H, ...c.v.bg); g.fillRect(-20, -20, K.W + 40, K.H + 40); c.v.draw(g, c); };

K.games.push({
  id: 'last', title: '最後の一手だけ', line: '最後の1片、最後の7。おいしい所だけ。', fmt: v => v.toLocaleString() + '点', V, isWin,
  start() { for (let i = 0; i < 34; i++) timg(i); s = { left: T.time, score: 0, shown: 0, combo: 0, maxCombo: 0, ok: 0, kami: 0, count: 0, lv: 0, bag: [], old: null, wt: 1 }; next(); },
  get s() { return s; }, get c() { return c; },
  down(x, y) { if (!c.over && c.t >= 0) c.v.down(c, x, y); }, move(x, y) { if (c.v.move && c.t >= 0) c.v.move(c, x, y); }, up(x, y) { if (c.v.up) c.v.up(c, x, y); },
  update(dt) {
    s.shown += (s.score - s.shown) * Math.min(1, dt * 10); if (Math.abs(s.score - s.shown) < 1) s.shown = s.score; s.wt = Math.min(1, s.wt + dt / T.wipe);
    const h = c.k === 'hanabi'; if (!h) s.left = Math.max(0, s.left - dt);
    c.t += c.over ? 0 : dt; if (c.over) c.ot += dt; if (c.v.upd) c.v.upd(c, dt);
    if (!c.over && c.t > c.limit) { if (h) c.v.down(c); else done(0, K.W / 2, K.H * 0.45); }
    if (c.over && !h && c.ot > T.hold[c.q === 2 ? 2 : c.q ? 1 : 0]) { s.old = c; s.wt = 0; next(s.left <= 0); }
  },
  render(g) {
    if (s.wt < 1 && s.old) { drawScene(g, s.old); const R = Math.hypot(K.W, K.H) * 1.05, e = s.wt * s.wt, x = s.old.px, y = s.old.py; g.fillStyle = s.old.pc; g.beginPath(); g.arc(x, y, R * Math.min(1, e * 1.15 + 0.06), 0, TAU); g.fill(); g.save(); g.beginPath(); g.arc(x, y, R * e, 0, TAU); g.clip(); drawScene(g, c); g.restore(); }
    else drawScene(g, c);
    if (!c.over) { const k = ease((c.t + T.intro) / 0.2); K.label(c.v.say, K.W / 2, K.H * 0.155, 34 * (1.5 - k * 0.5), '#fff'); }
  },
  hud(g) {
    K.label(Math.round(s.shown).toLocaleString(), 14, 32, 32, '#fff', 'left'); if (s.combo > 1) K.label(s.combo + '連続', 15, 62, 17, '#ffe14a', 'left'); if (c.k !== 'hanabi') K.label(Math.ceil(s.left) + '', K.W - 14, 32, 32, s.left <= 5 ? '#ff6a4a' : '#fff', 'right');
    if (!c.over && c.k !== 'hanabi') { const k = clamp(1 - c.t / c.limit, 0, 1); g.fillStyle = '#0005'; g.fillRect(0, K.H - 10, K.W, 10); g.fillStyle = k < 0.3 ? '#ff5a3a' : '#ffe14a'; g.fillRect(0, K.H - 10, K.W * k, 10); }
  },
  bot(skill, dt) { if (c.over || c.t < 0.25 + (1 - skill) * 0.6) return; if (c.v.drag) { if (c.t > 0.5) { this.down(100, 300); this.move(100 + 200 * Math.min(1, (c.t - 0.45) * (1 + skill * 2)), 300); } return; } if (Math.random() < (1 - skill) * dt * 0.7) return this.down(pick([60, 330]), K.H * 0.7); const p = c.v.bot(c); if (p && (typeof c.v.pos === 'function' || c.k === 'mahjong' || c.k === 'bingo' || c.k === 'cube' ? Math.random() < dt * (1 + skill * 3) : Math.random() < 0.35 + skill * 0.4)) this.down(...p); },
  thumb(g, t, W, H) { const p = t % 2.6; g.fillStyle = grad(g, 0, H, '#6a2bd1', '#2b1267'); g.fillRect(0, 0, W, H); box(g, W / 2 - 150, 8, 300, H - 16, '#ffd23c', 14); for (let i = 0; i < 3; i++) { const x = W / 2 - 96 + i * 96; box(g, x - 43, 16, 86, H - 32, '#fffdf4', 6); g.save(); g.beginPath(); g.rect(x - 42, 17, 84, H - 34); g.clip(); if (i < 2 || p > 1.5) { g.translate(x, H / 2); const k = i === 2 ? 1 + Math.max(0, 0.35 - (p - 1.5)) : 1; g.scale(k, k); SYM[0](g); } else for (let k = 0; k < 6; k++) { g.save(); g.translate(x, ((t * 560 + k * 90) % 540) - 90); SYM[k % 5](g); g.restore(); } g.restore(); } if (p > 1.5 && p < 2.1) { g.strokeStyle = '#fff'; g.lineWidth = 6 * (2.1 - p) / 0.6; g.beginPath(); g.arc(W / 2 + 96, H / 2, (p - 1.5) * 260, 0, TAU); g.stroke(); } },
});
})();

/* ドーパミン：3つのゲームの共通部品（画面・音・演出・進行）
   座標は幅 390・高さ 640 以上の論理座標。ゲームは K.W / K.H を使う */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a), irnd = (a, b) => Math.floor(rnd(a, b + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = irnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = n => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };   // 決まったばらつき
const ease = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT = 'system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif';

const K = window.K = { TAU, clamp, rnd, irnd, pick, shuffle, ease, hash, CALM, FONT, W: 390, H: 700, games: [], game: null, mute: false, g: null };

/* ---- 音（WebAudio。ファイルはない） ---- */
let AC = null, OUT = null, NB = null;
function ac() {
  if (K.mute || !K.game) return null;
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createDynamicsCompressor(); OUT.connect(AC.destination); } catch (e) { AC = false; } }
  if (AC && AC.state !== 'running') AC.resume();
  return AC;
}
K.wake = ac;
K.tone = (f, d, type = 'triangle', vol = 0.15, when = 0, slide = 1) => {
  const a = ac(); if (!a) return;
  const t = a.currentTime + Math.max(0, when), o = a.createOscillator(), v = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(25, f * slide), t + d);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(v); v.connect(OUT); o.start(t); o.stop(t + d + 0.02);
};
K.noise = (d, vol, f0, f1 = f0, when = 0, q = 0.8) => {
  const a = ac(); if (!a) return;
  if (!NB) { NB = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const c = NB.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + Math.max(0, when), s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain();
  s.buffer = NB; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(v); v.connect(OUT); s.start(t, Math.random() * 0.8, d + 0.02);
};
const PENTA = [0, 2, 4, 7, 9];
K.note = i => 262 * Math.pow(2, (PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);
K.arp = (from, n, gap = 0.05, vol = 0.12, type = 'triangle') => { for (let i = 0; i < n; i++) K.tone(K.note(from + i), 0.22, type, vol, i * gap); };
K.buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---- 演出：小・中・大の 3 段は各ゲームが選ぶ ---- */
let sparks = [], texts = [], rings = [], bits = [], shake = 0, punch = 0, flash = 0, flashCol = '#fff';
K.freeze = 0;
K.clearFx = () => { sparks = []; texts = []; rings = []; bits = []; shake = punch = flash = 0; K.freeze = 0; };
K.text = (s, x, y, size, col, life = 0.8, vy = -45, line = '#1a1016') => { texts.push({ s, x, y, size, col, life, max: life, vy, line }); if (texts.length > 12) texts.shift(); };
K.spark = (x, y, n, v, col, grav = 700) => { for (let i = 0; i < n && sparks.length < 260; i++) { const a = rnd(0, TAU), q = rnd(0.25, 1) * v; sparks.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, life: rnd(0.25, 0.75), col: Array.isArray(col) ? pick(col) : col, w: rnd(1.5, 4.5), grav }); } };
K.ring = (x, y, v, col, w = 6, life = 0.4) => rings.push({ x, y, r: 6, v, col, w, life, max: life });
/* 物のかけら：draw(g) を渡すと絵、色だけなら紙吹雪 */
K.bit = (x, y, vx, vy, o) => { if (bits.length < 220) bits.push(Object.assign({ x, y, vx, vy, r: rnd(0, TAU), vr: rnd(-10, 10), life: 1.4, grav: 1100, size: 8, col: '#fff' }, o)); };
K.confetti = (x, y, n, v, cols) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + rnd(-1.1, 1.1), q = rnd(0.4, 1) * v; K.bit(x, y, Math.cos(a) * q, Math.sin(a) * q, { col: pick(cols), size: rnd(6, 12), life: rnd(1, 2), grav: 700 }); } };
K.kick = (sh, freeze = 0, fl = 0, col = '#fff') => {
  if (!CALM) { shake = Math.max(shake, sh); punch = Math.max(punch, sh / 300); }
  K.freeze = Math.max(K.freeze, freeze);
  if (fl && flash <= 0.02) { flash = Math.min(fl, CALM ? 0.1 : 0.35); flashCol = col; }   // 光は弱く、続けて光らせない
};
function fxUpdate(dt) {
  shake *= Math.exp(-dt * 11); punch *= Math.exp(-dt * 9); flash = Math.max(0, flash - dt * 1.5);
  for (const p of sparks) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; } sparks = sparks.filter(p => p.life > 0);
  for (const p of bits) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; p.r += p.vr * dt; } bits = bits.filter(p => p.life > 0);
  for (const t of texts) { t.life -= dt; t.y += t.vy * dt; } texts = texts.filter(t => t.life > 0);
  for (const r of rings) { r.life -= dt; r.r += r.v * dt; } rings = rings.filter(r => r.life > 0);
}
function fxDraw(g) {
  for (const r of rings) { g.globalAlpha = clamp(r.life / r.max, 0, 1); g.strokeStyle = r.col; g.lineWidth = r.w * (0.3 + r.life / r.max); g.beginPath(); g.arc(r.x, r.y, r.r, 0, TAU); g.stroke(); }
  for (const p of bits) { g.globalAlpha = clamp(p.life * 3, 0, 1); g.save(); g.translate(p.x, p.y); g.rotate(p.r); if (p.draw) p.draw(g); else { g.fillStyle = p.col; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); } g.restore(); }
  g.lineCap = 'round';
  for (const p of sparks) { g.globalAlpha = clamp(p.life * 3, 0, 1); g.strokeStyle = p.col; g.lineWidth = p.w; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); }
  g.textBaseline = 'middle';
  for (const t of texts) { const age = t.max - t.life, k = age < 0.1 ? 0.5 + age * 6.5 : 1 + Math.max(0, 0.15 - (age - 0.1)); g.globalAlpha = clamp(t.life / 0.2, 0, 1); g.font = '900 ' + t.size + 'px ' + FONT; const f = Math.min(1, (K.W - 28) / (g.measureText(t.s).width * 1.1)); K.label(t.s, t.x, t.y, t.size * k * f, t.col, 'center', t.line); }
  g.globalAlpha = 1;
}
K.label = (s, x, y, px, col, al = 'center', line = '#1a1016', st = 0.2) => { const g = K.g; g.font = '900 ' + px + 'px ' + FONT; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (line) { g.lineWidth = px * st; g.strokeStyle = line; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); };

/* ---- 絵の小道具 ---- */
K.box = (g, x, y, w, h, col, r = 0, line = '#2a1a1c', lw = 2.5) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
K.dot = (g, x, y, r, col, line = '#2a1a1c', lw = 2.5, ry = r) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, TAU); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
K.poly = (g, pts, col, line = '#2a1a1c', lw = 2.5) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); if (col) { g.fillStyle = col; g.fill(); } if (line) { g.lineJoin = 'round'; g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
K.grad = (g, y0, y1, a, b) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, a); l.addColorStop(1, b); return l; };

/* ---- 画面 ---- */
const cv = $('cv'), g = K.g = cv.getContext('2d');
let scale = 1, D = 1;
K.fit = () => {
  const r = $('app').getBoundingClientRect(); if (!r.width) return;
  D = Math.min(devicePixelRatio || 1, 2); scale = Math.min(r.width / 390, r.height / 640); K.W = r.width / scale; K.H = r.height / scale;
  cv.width = Math.round(r.width * D); cv.height = Math.round(r.height * D);
};
K.px = () => scale * D;
addEventListener('resize', K.fit);

/* ---- 進行 ---- */
let over = 0, ended = null;
K.start = id => {
  K.game = K.games.find(x => x.id === id) || K.game; ended = null; over = 0; ac(); K.clearFx();
  document.body.classList.add('playing'); $('mResult').hidden = true; K.fit(); K.game.start();
};
K.stop = () => { K.game = null; K.clearFx(); };
/* 終わり：wait 秒たってから結果を出す */
K.end = (res, wait = 1.2) => { if (!ended) { ended = res; over = wait; } };
K.tick = (dt, draw = true) => {
  const G = K.game; if (!G) return;
  fxUpdate(dt);
  if (K.freeze > 0) K.freeze -= dt; else G.update(dt);
  if (ended && over > 0 && (over -= dt) <= 0) K.onEnd(G, ended);
  if (!draw) return;
  g.setTransform(K.px(), 0, 0, K.px(), 0, 0);
  g.save(); const z = 1 + punch; g.translate(K.W / 2, K.H / 2); g.scale(z, z); g.translate(-K.W / 2 + rnd(-1, 1) * shake, -K.H / 2 + rnd(-1, 1) * shake);
  G.render(g); fxDraw(g); g.restore();
  if (flash > 0) { g.globalAlpha = flash; g.fillStyle = flashCol; g.fillRect(0, 0, K.W, K.H); g.globalAlpha = 1; }
  if (G.hud) G.hud(g);
};
K.isOver = () => !!ended;
const mem = {}; K.store = id => mem[id] = mem[id] || {};   // 保存場所。index.html が本物に差し替える

const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
const send = (n, x, y) => { if (K.game && !ended && K.game[n]) K.game[n](x, y); };
cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} send('down', ...at(e)); });
cv.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') send('move', ...at(e)); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => send('up', ...at(e)));
addEventListener('keydown', e => { if (e.code === 'Space' && K.game && $('mResult').hidden) { e.preventDefault(); if (!e.repeat) send('down', K.W / 2, K.H / 2); } });
addEventListener('keyup', e => { if (e.code === 'Space') send('up', K.W / 2, K.H / 2); });
})();

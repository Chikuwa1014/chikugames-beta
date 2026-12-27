/* 遊びの進行・判定・音・画面の文字（見た目の立体は view.js）。判定と数値は号口 1.1.0 のまま */
import { createView } from './view.js';
import { THEMES } from './themes.js';

const VERSION = 'β2.1.0';
const KEY = 'gomibako-shooter-v1';
const $ = id => document.getElementById(id);
CG.init({ game: 'gomibako-shooter', title: 'スタイリッシュゴミ箱シューター', version: VERSION });
const SAVE = Object.assign({ best: 0, bestRank: -1, plays: 0, sound: true, stages: {}, skin: 'classic', seen: ['classic'], daily: {}, dailyDays: 0, dStreak: 0, dLast: '', q: 'auto', guide: true }, CG.ls.getJSON(KEY, {}) || {});   // best・bestRank は FREE の記録。stages[n] = { s: 星, b: 点 }
const persist = () => CG.ls.setJSON(KEY, SAVE);
try { CG.move.mount(document.getElementById('move'), { keys: [KEY] }); } catch (e) {}


/* ---- 画面の拡大を止める（共通ルール 19 章） ---- */
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });


/* ---- 調整用の数値 ----
   ゲームの判定は、上から見た平面（横 360 × 縦 640。下ほど手前）で行う。立体は見た目だけ（wx・wz で平面→立体へ写す） */
const W = 360, H = 640;              // 平面の大きさ（画面の文字・HUD もこの大きさで描く）
const PX = 180, PY = 584;            // ちくわくんの位置
const WALL = 14;                     // 左右の壁（ここで跳ね返る＝BANK）
const SPAWN_Y = -210;                // ゴミ箱が出てくる所（霧の奥）
const START_TIME = 40, MAX_TIME = 60;   // FREE の時間。STAGE はステージごと（stageInfo）
const BALL_V = 820, BALL_R = 7;      // ボールの速さ（強化前）・大きさ（威力 1 のとき）
const FIRE_START = 0.7, FIRE_MIN = 0.12;  // 自動で投げる間隔（秒）。連射 Lv0 → Lv20 で FIRE_START → FIRE_MIN へ（比が一定ずつ）
const BONUS_FIRE = 0.07;             // ボーナス中の間隔（超連射）
const MOVE_V = 320;                  // キーで左右に動く速さ（px/秒）
const DRAG_K = 1.3;                  // ドラッグした量 → 動く量
const DROP_P = 0.4;                  // ゴミ箱を入れたとき強化アイテムが落ちる確率（金のゴミ箱は必ず）
const ITEM_V = 90;                   // アイテムが道の流れより速く近づく分（px/秒）
const UP_MAX = { rate: 20, multi: 20, speed: 20, power: 20 };   // どれも Lv20 で MAX
const ITEMS = {
  rate: { c: '#22e6ff', t: '連射', w: 3 },
  multi: { c: '#ff2e88', t: '数+1', h: '数', w: 1.6 },
  speed: { c: '#ffe14a', t: '速さ', w: 2.4 },
  power: { c: '#ff8a2e', t: '威力', w: 2.4 },
  time: { c: '#4dff9a', t: '時間', w: 3 },
  bonus: { c: '#ffffff', t: 'BONUS', w: 0 },
};
const fireInterval = () => G.bonus > 0 ? BONUS_FIRE : FIRE_START * Math.pow(FIRE_MIN / FIRE_START, G.up.rate / 20);
const shotCount = () => 1 + Math.floor(G.up.multi / 4);       // 数：Lv4 ごとに 1 つ増える（Lv20 で 6 つ）
const ballV = () => BALL_V * (1 + 0.04 * G.up.speed);          // 速さ：Lv20 で 1.8 倍
const power = () => 1 + Math.floor(G.up.power / 4) + (G.bonus > 0 ? 2 : 0);   // 1 回で減らせる硬さ（Lv4 ごとに +1。Lv20 で 6）
const ballR = () => BALL_R + G.up.power * 0.45 + (G.bonus > 0 ? 3 : 0);       // 威力が上がるとゴミが大きくなる
let R1 = Math.random, R2 = Math.random;   // R1：ゴミ箱・ギミックの出方（DAILY は日付で決まる）、R2：アイテム（落ちるか・何が落ちるか）
const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hashStr = str => { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const dailyKey = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // 日本時間の日付
const dayBefore = k => new Date(Date.parse(k + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
const DAILY_TIME = 45;
const diff = () => G.el + G.elOff;   // むずかしさ（走った秒数 ＋ ステージの分）
/** コースの難しさ。DAILY は、出した番号で決める（人によって時間・ランクがちがっても、同じ出方になるように） */
const cdiff = () => G.dk ? 4 + G.cN * 1.4 : diff();
/** ゴミ箱の硬さ。むずかしいほど硬いゴミ箱が増える */
const hpFor = kind => kind === 'gold' ? 1 : Math.min(8, 1 + Math.floor(R1() * Math.min(4.5, 1 + cdiff() / 20)) + (kind === 'big' ? 2 : 0));
const RANKS = [
  { k: 'D', n: 'DIRTY', c: '#9aa0bf' },
  { k: 'C', n: 'CLEAN', c: '#3fd2ff' },
  { k: 'B', n: 'BRILLIANT', c: '#4dff9a' },
  { k: 'A', n: 'AWESOME', c: '#ffe14a' },
  { k: 'S', n: 'STYLISH', c: '#ff8a2e' },
  { k: 'SS', n: 'SUPER STYLISH', c: '#ff2e88' },
  { k: 'SSS', n: 'SPOTLESS!!', c: '#c86bff' },
];
const RANK_MUL = [1, 1.2, 1.5, 2, 2.5, 3, 4];
const STYLE_PER_RANK = 100;
const styleDecay = r => 5 + r * 5;                                    // 1 秒にへるスタイル
/** 走る速さ（平面の px/秒）。障害物にぶつかると G.spd が下がる */
const curSpeed = () => Math.min(120 + diff() * 1.5 + G.rank * 18, 360) * G.spd;
const spawnGap = () => Math.max(90, 235 - diff() * 1.6);             // ゴミ箱の間隔（走った px）
const objGap = () => Math.max(230, 520 - diff() * 2.5);              // ギミック・障害物の間隔（走った px）
/** ステージ n（1〜100）の決まり。10 ステージごとに街が変わり、10 の倍数はボス */
function stageInfo(n) {
  const boss = n % 10 === 0, goal = boss ? 0 : 450 + n * 8;
  return { n, theme: Math.floor((n - 1) / 10), boss, goal, elOff: (n - 1) * 0.9, time: boss ? 60 : Math.round(32 + goal / 45), bossHp: 20 + Math.round(n * 1.5 + n * n / 40), startLv: Math.min(20, Math.floor(n / 10)) };
}
const STAGES = 100;
const stageStars = n => (SAVE.stages[n] && SAVE.stages[n].s) || 0;
const stageOpen = n => n === 1 || !!SAVE.stages[n - 1];
const GAIN = { hit: 16, flick: 10, swish: 30, bank: 32, long: 14, multi: 18, gold: 24, boss: 12, bossKill: 90, miss: -32, lost: -45 };
const TIME_GAIN = { hit: 0.8, swish: 1.4, gold: 2, bossKill: 5, trick: 0.4 };
const TIME_LOST = 2, BOSS_LOST = 4;
const view = $('view'), cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
let V = null, TH = THEMES[0];   // V：見た目（読み込みが終わると入る）
const scr = (x, y, h) => V.scr(x, y, h), spark = (...a) => V.spark(...a), burst = (...a) => V.burst(...a), ring = (...a) => V.ring(...a), canTop = c => V.canTop(c), canR = c => c.r / 17;
const BOSS_FIRST = 28, BOSS_EVERY = 34;

const OBJ = {
  kicker: { w: 74, len: 46 }, rail: { w: 14, len: 230 }, box: { w: 56, len: 120 },
  puddle: { w: 84, len: 58 }, bike: { w: 40, len: 34 }, cone: { w: 24, len: 20 },
};
const CLEAR = { puddle: 0.2, cone: 0.8, bike: 1.7 };       // この高さより上なら飛びこえられる
const HIT = { puddle: { spd: 0.6, t: 'SPLASH!', pt: 200 }, cone: { spd: 0.72, t: 'BONK!', pt: 300 }, bike: { spd: 0.45, t: 'CRASH!', pt: 600 } };
const SZ = 1 / 16, wx = x => (x - W / 2) / 30, wz = y => (y - PY) * SZ;   // 平面→立体（gl.js と同じ）
const TRICK_AIR = ['KICKFLIP', 'HEELFLIP', '360 FLIP', 'HARDFLIP', 'VARIAL', 'IMPOSSIBLE', 'DARKSLIDE', 'LASER FLIP', 'BIGSPIN', 'CASPER'];
const TRICK_GRIND = { rail: ['50-50 GRIND', '5-0 GRIND', 'CROOKED GRIND', 'SMITH GRIND', 'FEEBLE GRIND'], box: ['BOARDSLIDE', 'LIPSLIDE', 'NOSESLIDE', 'TAILSLIDE'] };

/* ---- きせかえ（色と小物。解放の条件はクリア・ベストなど） ---- */
const stDone = n => !!SAVE.stages[n];
const starsAll = () => Object.values(SAVE.stages).reduce((a, v) => a + (v.s || 0), 0);
const SKINS = [
  { id: 'classic', n: 'クラシック', cond: 'はじめから', ok: () => true, tint: 0xffffff, board: 0x15101f, wheel: 0xffe14a },
  { id: 'hachi', n: 'ハチマキ', cond: 'ステージ 3 クリア', ok: () => stDone(3), tint: 0xffffff, board: 0x2a1010, wheel: 0xff3b3b, acc: 'hachi' },
  { id: 'neon', n: 'ネオン', cond: 'ステージ 10 クリア', ok: () => stDone(10), tint: 0xbfeaff, board: 0x06283a, wheel: 0x22e6ff },
  { id: 'sakura', n: 'さくら', cond: 'ステージ 30 クリア', ok: () => stDone(30), tint: 0xffc8e0, board: 0x3a1a2a, wheel: 0xff8ac8, acc: 'flower' },
  { id: 'koori', n: 'こおり', cond: 'FREE でランク A', ok: () => SAVE.bestRank >= 3, tint: 0xcfeaff, board: 0x16304a, wheel: 0x9ad0ff },
  { id: 'gold', n: 'ゴールド', cond: '★ を 60 こ', ok: () => starsAll() >= 60, tint: 0xffd24a, board: 0x3a2a08, wheel: 0xffffff, acc: 'crown' },
  { id: 'uchu', n: 'うちゅう', cond: 'ステージ 60 クリア', ok: () => stDone(60), tint: 0x9a8aff, board: 0x120a2a, wheel: 0xc86bff, acc: 'antenna' },
  { id: 'rainbow', n: 'レインボー', cond: 'DAILY を 7 日あそぶ', ok: () => SAVE.dailyDays >= 7, tint: 0xffffff, board: 0x15101f, wheel: 0xffffff, rainbow: true, acc: 'crown' },
];

/* ---- 音（WebAudio で作る。音のファイルはない） ---- */
let AC = null, master = null, noiseBuf = null;
function ac() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = SAVE.sound ? 0.55 : 0; master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, dur, o = {}) {
  if (!AC || !SAVE.sound) return;
  const t0 = AC.currentTime + (o.at || 0), g = AC.createGain(), osc = AC.createOscillator();
  osc.type = o.type || 'square'; osc.frequency.setValueAtTime(f, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  g.gain.setValueAtTime(o.vol || 0.15, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noise(dur, o = {}) {
  if (!AC || !SAVE.sound) return;
  const t0 = AC.currentTime + (o.at || 0), s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; f.type = o.lp ? 'lowpass' : 'highpass'; f.frequency.value = o.lp || o.hp || 1000;
  g.gain.setValueAtTime(o.vol || 0.15, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur + 0.02);
}
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const SFX = {
  shoot(fast) { noise(0.06, { hp: 2500, vol: fast ? 0.05 : 0.09 }); tone(fast ? 1300 : 900, 0.07, { type: 'triangle', to: 300, vol: fast ? 0.03 : 0.06 }); },
  hit(combo) {
    const f = 440 * Math.pow(2, Math.min(combo, 24) / 12);
    tone(f, 0.12, { vol: 0.1 }); tone(f * 1.5, 0.16, { type: 'triangle', vol: 0.08, at: 0.03 }); noise(0.05, { lp: 900, vol: 0.18 });
  },
  swish() { [0, 4, 7, 12].forEach((s, i) => tone(880 * Math.pow(2, s / 12), 0.25, { type: 'triangle', vol: 0.07, at: i * 0.025 })); noise(0.2, { hp: 6000, vol: 0.06 }); },
  bank() { tone(1500, 0.05, { type: 'triangle', vol: 0.06 }); },
  clang() { tone(700, 0.05, { type: 'square', to: 400, vol: 0.05 }); noise(0.03, { hp: 3000, vol: 0.06 }); },
  item() { [0, 7, 12].forEach((s, i) => tone(660 * Math.pow(2, s / 12), 0.15, { type: 'square', vol: 0.06, at: i * 0.05 })); },
  miss() { tone(220, 0.12, { type: 'sawtooth', to: 140, vol: 0.05 }); },
  lost() { tone(160, 0.3, { type: 'sawtooth', to: 50, vol: 0.12 }); noise(0.2, { lp: 400, vol: 0.15 }); },
  rankUp() { tone(220, 0.45, { type: 'sawtooth', to: 1400, vol: 0.07 }); [0, 4, 7, 11, 14].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.4, { type: 'square', vol: 0.05, at: 0.18 + i * 0.05 })); },
  boss() { [0, 0.18, 0.36].forEach(a => tone(110, 0.15, { type: 'sawtooth', vol: 0.12, at: a })); },
  bossHit() { tone(180, 0.1, { type: 'square', to: 90, vol: 0.12 }); noise(0.08, { lp: 1200, vol: 0.2 }); },
  boom() { noise(0.9, { lp: 700, vol: 0.4 }); tone(90, 0.8, { type: 'sine', to: 30, vol: 0.4 }); [0, 4, 7, 12, 16].forEach((s, i) => tone(660 * Math.pow(2, s / 12), 0.5, { type: 'triangle', vol: 0.07, at: 0.1 + i * 0.06 })); },
  jump(big) { tone(big ? 300 : 420, big ? 0.3 : 0.15, { type: 'triangle', to: big ? 1200 : 900, vol: 0.07 }); noise(0.08, { hp: 1500, vol: 0.06 }); },
  trick(n) { [0, 5, 9].slice(0, n).forEach((s, i) => tone(740 * Math.pow(2, (s + n * 2) / 12), 0.12, { type: 'square', vol: 0.05, at: i * 0.04 })); noise(0.12, { hp: 4000, vol: 0.05 }); },
  grind() { noise(0.35, { hp: 3500, vol: 0.07 }); tone(1900, 0.3, { type: 'sawtooth', to: 1500, vol: 0.02 }); },
  crash(k) { if (k === 'puddle') noise(0.35, { lp: 1800, vol: 0.25 }); else { noise(0.25, { lp: 900, vol: 0.3 }); tone(k === 'bike' ? 260 : 520, 0.2, { type: 'square', to: 120, vol: 0.08 }); } },
  end() { [12, 7, 4, 0].forEach((s, i) => tone(440 * Math.pow(2, s / 12), 0.3, { type: 'triangle', vol: 0.1, at: i * 0.09 })); },
};
/* BGM：キック・ハット・ベース。テンポはランクで上がる。ランク A から上はアルペジオが乗る */
const BGM = { on: false, next: 0, step: 0, timer: 0 };
const BASS = [55, 55, 43.65, 43.65, 65.41, 65.41, 49, 49];
function bgmTick() {
  if (!AC || !BGM.on) return;
  const r = G.rank, bpm = Math.min(132 + r * 8, 184), st = 60 / bpm / 4;
  while (BGM.next < AC.currentTime + 0.12) {
    const at = BGM.next - AC.currentTime, s = BGM.step % 16, bar = Math.floor(BGM.step / 16) % 8;
    if (SAVE.sound && !G.paused) {
      if (s % 4 === 0) tone(140, 0.12, { type: 'sine', to: 40, vol: 0.32, at });
      if (s % 4 === 2) noise(0.04, { hp: 7000, vol: 0.05, at });
      if (r >= 2 && (s === 4 || s === 12)) noise(0.12, { hp: 1500, vol: 0.08, at });
      if (s % 2 === 0) tone(BASS[bar] * (s % 4 === 2 ? 2 : 1), st * 1.8, { type: 'sawtooth', vol: 0.05, at });
      if (r >= 3) { const ar = [0, 3, 7, 10, 12, 10, 7, 3]; tone(BASS[bar] * 8 * Math.pow(2, ar[s % 8] / 12), st * 0.9, { type: 'square', vol: 0.025, at }); }
    }
    BGM.next += st; BGM.step++;
  }
}
function bgmStart() { if (!ac()) return; BGM.on = true; BGM.next = AC.currentTime + 0.05; BGM.step = 0; clearInterval(BGM.timer); BGM.timer = setInterval(bgmTick, 25); }
function bgmStop() { BGM.on = false; clearInterval(BGM.timer); }
const sndBtn = document.getElementById('sndBtn');
const showSnd = () => sndBtn.textContent = SAVE.sound ? '🔊' : '🔇';
sndBtn.onclick = () => { SAVE.sound = !SAVE.sound; persist(); showSnd(); ac(); if (master) master.gain.value = SAVE.sound ? 0.55 : 0; };
showSnd();
$('gdBtn').onclick = e => { toggleGuide(); e.currentTarget.blur(); };   // スペースキーで押し直してしまわないように、すぐ外す


/* ---- 状態 ---- */
const G = { mode: 'title', gm: 'free', stage: 1, paused: false, t: 0, rt: 0, el: 0, elOff: 0, spd: 1, rank: 0, style: 0, scroll: 0, cans: [], balls: [], items: [], objs: [], texts: [], px: PX, lean: 0, bonus: 0, up: { rate: 0, multi: 0, speed: 0, power: 0 }, recoil: 0, shake: 0, flash: 0, punch: 0, ph: 0, spinA: 0, spinT: 0, grindRot: 0, theme: -1 };
/** gm：'free'・'stage'・'daily'。n：ステージの番号 */
function reset(gm, n) {
  clearField(); G.balls = []; V.clear();
  const S = gm === 'stage' ? stageInfo(n) : null, dk = gm === 'daily' ? dailyKey() : '';
  R1 = dk ? seeded(hashStr(dk)) : Math.random; R2 = dk ? seeded(hashStr(dk + '/item')) : Math.random;
  Object.assign(G, {
    gm, dk, stage: n || 0, info: S, elOff: S ? S.elOff : 0, spd: 1, maxTime: S ? 99 : MAX_TIME,
    objs: [], objAcc: 0, cN: 0, oN: 0, air: null, grind: null, ph: 0, spinA: 0, spinT: 0, grindRot: 0, tricksDone: 0, objHits: 0, smashes: 0,
    cleared: false, clearIn: 0,
    mode: 'play', paused: false, t: 0, rt: 0, el: 0, time: START_TIME, score: 0, disp: 0, combo: 0, maxCombo: 0,
    style: 0, rank: 0, maxRank: 0, dist: 0, spawnAcc: 150, nextBoss: S ? (S.boss ? 5 : Infinity) : BOSS_FIRST, bossN: 0, bossKills: 0,
    cans: [], balls: [], texts: [], banner: null, shake: 0, flash: 0, flashC: '#fff', slow: 0, punch: 0,
    lastShot: -9, lastHit: -9, multi: 0, swishes: 0, banks: 0, shots: 0, hits: 0, comboPop: 0, recoil: 0, aim: -Math.PI / 2,
    endT: 0, lost: 0, redEdge: 0,
    px: PX, pxPrev: PX, lean: 0, items: [], bonus: 0, bonusMax: 0, fireT: 0.5, up: { rate: 0, multi: 0, speed: 0, power: 0 }, items_got: 0,
  });
  if (S) { G.time = S.time; G.up = { rate: S.startLv, multi: S.startLv, speed: S.startLv, power: S.startLv }; }
  if (dk) G.time = DAILY_TIME;
  G.good = false; G.upPop = null;
}

/* ---- 画面の文字・光・ゆれ ---- */
function text(x, y, txt, c = '#fff', size = 22, life = 0.8, vy = -60) { G.texts.push({ x, y: Math.max(y, 140), txt, c, size, life, max: life, vy }); }
function flash(c = '#fff', a = 0.35) { G.flash = Math.max(G.flash, a); G.flashC = c; }
const shake = v => G.shake = Math.max(G.shake, v);

/* ---- スタイル（ランク） ---- */
function addStyle(v) {
  const before = G.rank;
  G.style = Math.max(0, Math.min(RANKS.length * STYLE_PER_RANK - 1, G.style + v));
  G.rank = Math.floor(G.style / STYLE_PER_RANK);
  if (G.rank > before) {
    G.maxRank = Math.max(G.maxRank, G.rank);
    G.banner = { t: 0, rank: G.rank };
    G.slow = Math.max(G.slow, 0.22); flash(RANKS[G.rank].c, 0.4); shake(8); G.punch = 1; SFX.rankUp(); buzz(30);
    for (let i = 0; i < 60; i++) spark((Math.random() - 0.5) * 10, Math.random() * 3, -Math.random() * 25, 0, 4 + Math.random() * 6, 6, 0.8, RANKS[G.rank].c, -4);
  } else if (G.rank < before) {
    text(W - 50, 150, 'RANK DOWN', '#9aa0bf', 14, 0.7, -20);
  }
}

/* ---- ゴミ箱 ---- */
const rx = () => WALL + 34 + R1() * (W - 2 * WALL - 68);
const sgn = () => R1() < 0.5 ? -1 : 1;
function mk(x, o = {}) {
  const c = Object.assign({ x, y: SPAWN_Y, r: 16, vx: 0, kind: 'n', hp: 1, max: 1, hit: 0, ph: R1() * 6, vxNow: 0 }, o);
  if (o.dy) c.y += o.dy;
  if (!o.hp) c.hp = c.max = hpFor(c.kind);
  G.cans.push(c); V.makeCanMesh(c);
}
function spawnPattern() {
  if (G.dk) R1 = seeded(hashStr(G.dk + '/c' + G.cN));   // DAILY：ゴミ箱 1 つ（1 組）ごとに、日付と番号から乱数を作り直す
  const el = cdiff(), r = R1();
  G.cN++;
  if (el < 7) { mk(rx(), r < 0.35 ? { r: 22, kind: 'big' } : {}); return; }
  if (r < 0.12) mk(rx(), { r: 11, kind: 'gold', vx: sgn() * (150 + Math.min(el, 120)) });
  else if (r < 0.42) mk(rx(), { vx: sgn() * (50 + Math.min(el, 100)) });
  else if (r < 0.58) { mk(105, { vx: el > 30 ? 40 : 0 }); mk(255, { vx: el > 30 ? -40 : 0 }); }
  else if (r < 0.68 && el > 18) { const x = rx(); mk(x); mk(x, { dy: -58 }); mk(x, { dy: -116 }); }
  else if (r < 0.74) mk(rx(), { r: 22, kind: 'big', vx: sgn() * 30 });
  else mk(rx());
}
function spawnBoss(hpSet) {
  G.bossN++;
  const hp = hpSet || 26 + G.bossN * 14;
  mk(W / 2, { dy: -30, r: 32, kind: 'boss', hp, max: hp });
  text(W / 2, 250, 'WARNING', '#ff3b3b', 34, 1.3, 0); text(W / 2, 288, 'ボスゴミ箱 接近！', '#fff', 18, 1.3, 0);
  SFX.boss(); flash('#ff3b3b', 0.25);
}

/* ---- シュート（自動で前へ投げる。数が増えると扇のように広がる） ---- */
const canSpeed = c => curSpeed() * (c.kind === 'boss' ? 0.38 : 1);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const OY = PY - 16;
function autoFire() {
  const n = shotCount(), step = 0.09, v = ballV(), pw = power(), br = ballR();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * step;
    const b = { x: G.px, y: OY, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, bounces: 0, spin: Math.random() * 6, kind: Math.random() < 0.5 ? 0 : 1, done: false, pw, r: br };
    V.makeBallMesh(b); G.balls.push(b);
  }
  G.shots += n; G.recoil = 1; V.hero.throwNow(); SFX.shoot(G.bonus > 0);
}

/* ---- 強化アイテム ---- */
function pickItem() {
  const ks = Object.keys(ITEMS).filter(k => k !== 'bonus' && (k === 'time' || G.up[k] < UP_MAX[k]));
  let r = R2() * ks.reduce((a, k) => a + ITEMS[k].w, 0);
  for (const k of ks) { r -= ITEMS[k].w; if (r <= 0) return k; }
  return 'time';
}
function dropItem(x, y, kind) {
  const it = { x: Math.max(WALL + 24, Math.min(W - WALL - 24, x)), y, kind: kind || pickItem(), t: 0 };
  V.makeItemMesh(it, ITEMS[it.kind].c); G.items.push(it);
}
function getItem(it) {
  const I = ITEMS[it.kind], s = scr(G.px, PY, 2);
  let label = I.t;
  if (it.kind === 'time') { const sec = 1 + Math.floor(R2() * 5); G.time = Math.min(G.maxTime, G.time + sec); label = '時間 +' + sec + 's'; }
  else if (it.kind === 'bonus') {
    G.bonus = G.bonusMax = 5 + R2() * 3;
    G.banner = { t: 0, bonus: true }; G.slow = 0.25; flash('#ffffff', 0.6); shake(10); G.punch = 1.2; SFX.rankUp(); buzz([40, 30, 80]);
    label = 'BONUS TIME!!';
  } else {
    const k = it.kind, n0 = shotCount(), p0 = power();
    G.up[k] = Math.min(UP_MAX[k], G.up[k] + 1); G.upPop = { k, t: G.rt };
    label = (I.h || I.t) + (G.up[k] >= UP_MAX[k] ? ' MAX!!' : ' Lv' + G.up[k]);
    if (k === 'multi' && shotCount() > n0) label += '  ' + shotCount() + 'つ投げ！';
    if (k === 'power' && power() > p0) label += '  威力' + power() + '！';
  }
  G.items_got++;
  text(s.x, s.y - 40, label, I.c, it.kind === 'bonus' ? 30 : 22, 0.9, -60);
  burst(G.px, PY, 1, I.c, 30, 7); ring(G.px, PY, 0.2, I.c, 0.5, 8, 0.4); ring(G.px, PY, 1.2, I.c, 0.4, 5, 0.35, 1);
  SFX.item(); buzz(20);
}

/* ---- 当たり ---- */
function hitCan(c, b) {
  // ずれ＝ゴミ箱から見たボールの通り道と、口の中心との距離（SWISH の判定）
  const rvx = b.vx - c.vxNow, rvy = b.vy - canSpeed(c), rl = Math.hypot(rvx, rvy) || 1;
  const d = Math.abs((rvx * (c.y - b.y) - rvy * (c.x - b.x)) / rl), col = RANKS[G.rank].c, top = canTop(c);
  const s = scr(c.x, c.y, top);
  b.done = true; c.hit = 0.15; G.hits++;
  // 硬いゴミ箱：まだ残っていればへこむだけ
  if (c.kind !== 'boss' && c.hp > b.pw) {
    c.hp -= b.pw; G.score += 10;
    burst(c.x, c.y, top, '#ffe9b0', 9, 6); ring(c.x, c.y, top, '#ffffff', 0.4, 4, 0.2); SFX.clang();
    return;
  }
  const multiNames = ['', 'DOUBLE', 'TRIPLE', 'QUAD', 'PENTA', 'HEXA', 'MEGA'];
  if (G.t - G.lastHit < 0.75) G.multi++; else G.multi = 0;
  G.lastHit = G.t;
  if (c.kind === 'boss') {
    c.hp -= b.pw; G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo); G.comboPop = 1;
    const pts = Math.round(150 * RANK_MUL[G.rank] * (1 + G.combo * 0.05)); G.score += pts;
    addStyle(GAIN.boss); burst(c.x, c.y, top, '#ff3b3b', 20, 9); ring(c.x, c.y, top, '#ffffff', 1, 6);
    text(s.x, s.y - 30, '+' + pts, '#fff', 18, 0.6); shake(5); SFX.bossHit(); buzz(15);
    if (c.hp <= 0) {
      c.dead = true; c.ko = { dir: 0 }; G.bossKills++;
      const bonus = Math.round(3000 * RANK_MUL[G.rank]); G.score += bonus; G.time = Math.min(G.maxTime, G.time + TIME_GAIN.bossKill);
      if (G.gm === 'stage' && G.info.boss) G.clearIn = 1.3;
      addStyle(GAIN.bossKill);
      for (let i = 0; i < 4; i++) burst(c.x + (Math.random() - 0.5) * 50, c.y + (Math.random() - 0.5) * 30, top * (0.3 + Math.random()), ['#ff3b3b', '#ffe14a', '#ffffff', col][i], 60, 16);
      ring(c.x, c.y, 0.1, '#ffe14a', 1, 22, 0.7); ring(c.x, c.y, top, '#ffffff', 1, 14, 0.5);
      text(W / 2, 196, 'JACKPOT!!', '#ffe14a', 44, 1.4, -10); text(W / 2, 236, '+' + bonus + '  +' + TIME_GAIN.bossKill + 's', '#fff', 20, 1.4, -10);
      G.slow = 0.6; flash('#fff', 0.7); shake(18); G.punch = 1.5; SFX.boom(); buzz([60, 40, 120]);
      dropItem(c.x, c.y, 'bonus');
    }
    return;
  }
  c.dead = true; c.ko = { dir: Math.sign(c.x - b.x) };
  const tags = []; let st = GAIN.hit, tg = TIME_GAIN.hit, base = c.kind === 'gold' ? 300 : c.kind === 'big' ? 60 : 100, big = false;
  if (d < c.r * 0.35 + 1) { tags.push('SWISH'); st += GAIN.swish; tg = TIME_GAIN.swish; base *= 1.5; G.swishes++; big = true; }
  if (c.max >= 3) { tags.push('HARD BREAK'); st += 6 * c.max; base += 40 * c.max; }
  if (b.bounces) { tags.push(b.bounces > 1 ? 'BANK ×' + b.bounces : 'BANK'); st += GAIN.bank * b.bounces; base += 150 * b.bounces; tg += TIME_GAIN.trick; G.banks++; big = true; }
  if (PY - c.y > 420) { tags.push('LONG SHOT'); st += GAIN.long; base += 80; tg += TIME_GAIN.trick; }
  if (G.multi >= 1) { tags.push(multiNames[Math.min(G.multi, 6)]); st += GAIN.multi * G.multi; base += 60 * G.multi; }
  if (c.kind === 'gold') { tags.push('GOLDEN'); st += GAIN.gold; tg = Math.max(tg, TIME_GAIN.gold); big = true; }
  G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo); G.comboPop = 1;
  const pts = Math.round(base * (1 + G.combo * 0.05) * RANK_MUL[G.rank]);
  G.score += pts; G.time = Math.min(G.maxTime, G.time + tg);
  addStyle(st);
  const fc = c.kind === 'gold' ? '#ffe14a' : col;
  burst(c.x, c.y, top, fc, big ? 70 : 34, big ? 13 : 9);
  // ゴミ箱が吹き飛ぶ（ふたのような破片）
  for (let i = 0; i < 10; i++) spark(wx(c.x), top * 0.6, wz(c.y), (Math.random() - 0.5) * 8, 6 + Math.random() * 6, (Math.random() - 0.5) * 8, 0.8, c.kind === 'gold' ? '#ffd040' : '#c5cde0', -18);
  ring(c.x, c.y, top, fc, canR(c), big ? 12 : 7); if (big) ring(c.x, c.y, 0.05, '#ffffff', canR(c), 9, 0.35);
  text(s.x, s.y - 20, '+' + pts, '#fff', 18, 0.7);
  const tx = Math.max(80, Math.min(W - 80, s.x));
  for (const t of G.texts) if (t.tag) t.life = Math.min(t.life, 0.14);   // 前の決め手の文字は、すぐ消してゆずる
  const n0 = G.texts.length;
  tags.forEach((t, i) => text(tx, s.y - 52 - i * 30, t, i ? '#fff' : fc, big && !i ? 30 : 22, 0.95, -50));
  for (let i = n0; i < G.texts.length; i++) G.texts[i].tag = true;
  if (G.combo % 25 === 0) { text(W / 2, 220, G.combo + ' COMBO!!', '#fff', 40, 1.2, -20); flash(fc, 0.3); }
  if (big) { G.slow = Math.max(G.slow, 0.1); flash(fc, 0.22); shake(7); G.punch = Math.max(G.punch, 0.6); SFX.swish(); buzz(25); } else { shake(3); G.punch = Math.max(G.punch, 0.25); buzz(8); }
  SFX.hit(G.combo);
  if (c.kind === 'gold' || R2() < DROP_P) dropItem(c.x, c.y);
}
function missBall(b) { b.done = true; }   // 自動で投げるので、はずれは罰なし（見送りだけが罰）
function lostCan(c) {
  c.dead = true;
  const bossStage = G.gm === 'stage' && G.info.boss;   // ボスステージは、ふつうのゴミ箱を見送っても時間がへらない
  const lt = c.kind === 'boss' ? BOSS_LOST : bossStage ? 0 : TIME_LOST;
  if (G.bonus <= 0) G.time -= lt;   // ボーナス中は時間がへらない
  G.combo = 0; G.lost++; addStyle(GAIN.lost); G.redEdge = 0.6;
  const s = scr(c.x, PY, 1);
  text(s.x, s.y - 70, G.bonus > 0 || !lt ? 'MISS' : '-' + lt + 's', '#ff3b3b', 26, 0.8, -30); shake(6); SFX.lost(); buzz(60);
}

/* ---- ギミック・障害物 ---- */
function pickW(w) { let r = R1() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) { r -= w[k]; if (r <= 0) return k; } return Object.keys(w)[0]; }
function spawnObj(type, x) {
  if (G.dk && !type) R1 = seeded(hashStr(G.dk + '/o' + G.oN++));
  const D = cdiff();
  if (!type) type = R1() < Math.min(0.62, 0.3 + D / 200)
    ? pickW({ puddle: 3, cone: 3, bike: D > 8 ? 2.6 : 0.6 })
    : pickW({ kicker: 3, rail: 2.2, box: 2 });
  const S = OBJ[type];
  const o = { type, w: S.w, len: S.len, x: x ?? WALL + S.w / 2 + 8 + R1() * (W - 2 * WALL - S.w - 16), y: SPAWN_Y + 40, vx: 0, fly: null };
  if (type === 'bike') o.vx = sgn() * (25 + R1() * 45);
  V.makeObjMesh(o); G.objs.push(o);
  return o;
}
const airH = a => { const k = Math.min(1, a.t / a.dur); return a.h0 * (1 - k) + 4 * a.hgt * k * (1 - k); };
function kick() {
  G.air = { t: 0, dur: 1.05, hgt: 2.5, h0: 0.95, tricks: 0 };
  const s = scr(G.px, PY, 2); text(s.x, s.y - 60, 'AIR!!', '#ffe14a', 28, 0.7, -40);
  addStyle(10); ring(G.px, PY, 0.9, '#ffe14a', 0.5, 7, 0.4); V.smoke(G.px, PY, 0.7, 6, { c: V.dust() }); G.punch = Math.max(G.punch, 0.5); SFX.jump(true); buzz(15);
}
function land() {
  const a = G.air; G.air = null;
  G.spinA -= G.spinT; G.spinT = 0;
  burst(G.px, PY, 0.1, '#ffffff', 10, 4); V.smoke(G.px, PY, 0.12, 8, { c: V.dust(), s: 0.4, w: 1.6 }); ring(G.px, PY, 0.05, a.tricks ? '#4dff9a' : '#ffffff', 0.4, a.tricks ? 9 : 5, 0.3);
  if (a.tricks > 0) {
    const pts = Math.round(150 * a.tricks * RANK_MUL[G.rank]); G.score += pts; addStyle(6 * a.tricks);
    const s = scr(G.px, PY, 2); text(s.x, s.y - 40, 'LANDED! +' + pts, '#4dff9a', 18, 0.7, -40);
  }
}
function startGrind(o) {
  o.used = true;
  if (G.air) land();
  const L = TRICK_GRIND[o.type];
  G.grind = { o, t: 0, pts: 0, sw: false, name: L[Math.floor(Math.random() * L.length)] };
  const s = scr(G.px, PY, 2); text(s.x, s.y - 60, G.grind.name, '#22e6ff', 24, 0.8, -30);
  SFX.grind(); buzz(10);
}
function endGrind(ok) {
  const g = G.grind; G.grind = null; G.tricksDone++;
  const s = scr(G.px, PY, 2);
  text(s.x, s.y - 40, (ok ? '' : 'BAIL  ') + '+' + Math.round(g.pts), ok ? '#fff' : '#9aa0bf', 18, 0.7, -40);
  if (ok) addStyle(10);
}
/** トリックの入力（タップ・上フリック・↑ W スペース）：地面ならジャンプ、空中なら技、グラインド中は SWITCH */
function trickInput() {
  if (G.mode !== 'play') return;
  const s = scr(G.px, PY, 2), mul = RANK_MUL[G.rank];
  if (G.grind) {
    if (G.grind.sw) return;
    G.grind.sw = true; const pts = Math.round(300 * mul); G.score += pts; G.grind.pts += pts; addStyle(12); G.tricksDone++;
    G.grindRot += Math.PI; text(s.x, s.y - 90, 'SWITCH!', '#ff8ac8', 22, 0.7, -30); SFX.trick(1);
  } else if (G.air) {
    if (G.air.tricks >= 3 || G.air.t > G.air.dur - 0.18) return;
    const n = ++G.air.tricks, pts = Math.round(250 * n * mul); G.score += pts; G.tricksDone++;
    addStyle(12 + n * 4); G.spinT += Math.PI * 2;
    text(s.x, s.y - 70 - n * 26, TRICK_AIR[Math.floor(Math.random() * TRICK_AIR.length)] + ' +' + pts, ['#ffe14a', '#ff8a2e', '#ff2e88'][n - 1], 20 + n * 2, 0.8, -40);
    SFX.trick(n); buzz(12);
  } else {
    G.air = { t: 0, dur: 0.6, hgt: 1.35, h0: 0, tricks: 0 }; SFX.jump(false);
  }
}
function hitObstacle(o) {
  o.hit = true; G.objHits++;
  const Hh = HIT[o.type], trick = !!(G.air || G.grind), s = scr(o.x, PY, 1), mul = RANK_MUL[G.rank];
  G.spd = Math.min(G.spd, Hh.spd);   // 速度ダウン（トリック中でも同じ）
  if (o.type === 'puddle') { for (let i = 0; i < 26; i++) spark(wx(o.x) + (Math.random() - 0.5) * 2, 0.2, 0, (Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 4, 0.6, '#9ad0ff', -16); V.smoke(o.x, PY, 0.3, 10, { c: '#bfe0ff', s: 0.5, w: 2, vy: 3 }); ring(o.x, PY, 0.05, '#9ad0ff', 0.8, 8, 0.45); }
  else { o.fly = { vx: (o.x < G.px ? -1 : 1) * (160 + Math.random() * 120), h: 0, vh: 7 + Math.random() * 3, rot: 0 }; burst(o.x, PY, 0.6, '#ffffff', 16, 7); V.smoke(o.x, PY, 0.5, 6, { c: V.dust() }); }
  if (trick) {
    const pts = Math.round(Hh.pt * mul); G.score += pts; G.smashes++; addStyle(14);
    text(s.x, s.y - 80, 'TRICK SMASH! +' + pts, '#ffe14a', 22, 0.8, -40);
  } else addStyle(-20);
  text(s.x, s.y - 50, Hh.t, '#ff6a6a', 26, 0.7, -30);
  text(W / 2, PY - 130, 'SPEED DOWN', '#ff3b3b', 18, 0.8, 0);
  shake(o.type === 'bike' ? 12 : 7); G.redEdge = Math.max(G.redEdge, 0.35); SFX.crash(o.type); buzz(o.type === 'bike' ? 70 : 35);
}
function updateObjs(dt, v) {
  let ramp = 0;
  for (const o of G.objs) {
    o.y += v * dt * (o.type === 'bike' && !o.fly ? 0.7 : 1);
    if (o.fly) { o.x += o.fly.vx * dt; o.fly.h += o.fly.vh * dt; o.fly.vh -= 22 * dt; o.fly.rot += dt * 9; }
    else if (o.type === 'bike') { o.x += o.vx * dt; if (o.x < WALL + 24 || o.x > W - WALL - 24) { o.vx = -o.vx; o.x = Math.max(WALL + 24, Math.min(W - WALL - 24, o.x)); } }
    if (o.y - o.len > PY + 80 || (o.fly && o.fly.h < -3)) { o.dead = true; continue; }
    if (G.mode !== 'play' || o.fly || o.hit) continue;
    const inY = o.y + 4 >= PY && o.y - o.len - 4 <= PY, inX = Math.abs(G.px - o.x) < o.w / 2 + (o.type === 'rail' ? 10 : 12);
    if (o.type === 'kicker') {
      if (o.used) continue;
      if (o.on && o.y - o.len >= PY - 2) { o.used = true; kick(); continue; }
      o.on = inY && inX && !G.air && !G.grind;
      if (o.on) ramp = Math.max(ramp, 0.95 * Math.max(0, Math.min(1, (o.y - PY) / o.len)));
    } else if (o.type === 'rail' || o.type === 'box') {
      if (G.grind && G.grind.o === o) { if (!inX) endGrind(false); else if (o.y - o.len > PY) endGrind(true); continue; }
      if (!G.grind && !o.used && inY && inX && (!G.air || (G.air.t > G.air.dur * 0.4 && airH(G.air) < 1.4))) startGrind(o);
    } else if (inY && inX) {
      if (G.ph > CLEAR[o.type]) {
        o.hit = true; const pts = Math.round(120 * RANK_MUL[G.rank]); G.score += pts; addStyle(6);
        const s = scr(o.x, PY, 1); text(s.x, s.y - 50, 'JUMP OVER +' + pts, '#4dff9a', 16, 0.6, -30);
      } else hitObstacle(o);
    }
  }
  for (const o of G.objs) if (o.dead) V.dropObjMesh(o);
  G.objs = G.objs.filter(o => !o.dead);
  return ramp;
}

/* ---- 進行 ---- */
function update(rdt) {
  const playing = G.mode === 'play' || G.mode === 'end';
  G.dz = G.dt = 0; if (G.paused) return;
  let ts = 1;
  if (G.slow > 0) { G.slow -= rdt; ts = 0.28; }
  if (G.mode === 'end') { ts = 0.15; G.endT += rdt; if (G.endT > 1.1) showOver(); }
  const dt = rdt * ts;
  G.t += dt; G.rt += rdt;
  if (G.mode === 'play') {
    G.el += dt;
    if (G.bonus > 0) G.bonus = Math.max(0, G.bonus - dt); else G.time -= dt;   // ボーナス中は時間が止まる
    G.fireT -= dt; if (G.fireT <= 0) { autoFire(); G.fireT = fireInterval(); }
    G.spd += (1 - G.spd) * Math.min(1, dt * 0.55);   // 速度ダウンから少しずつもどる
    if (G.gm === 'stage' && !G.info.boss && G.dist / 10 >= G.info.goal) stageClear();
    else if (G.clearIn > 0 && (G.clearIn -= rdt) <= 0) stageClear();
    else if (G.time <= 0) { G.time = 0; endGame(); }
    // FREE は 800m ごとに街が変わる
    if (G.gm === 'free') { const a = Math.floor(G.dist / 8000) % THEMES.length; if (G.dist % 8000 > 4500) V.loadCity((a + 1) % THEMES.length).catch(() => {}); if (a !== G.theme) { applyTheme(a); flash('#fff', 0.5); text(W / 2, 230, 'AREA ' + (Math.floor(G.dist / 8000) + 1), '#fff', 34, 1.4, 0); text(W / 2, 264, TH.n, TH.neon, 18, 1.4, 0); } }
  }
  const v = playing ? curSpeed() : G.mode === 'over' ? 110 : 150;
  G.scroll += v * dt; if (playing) G.dist += v * dt;
  if (playing) {
    // スタイルは何もしないと少しずつへる
    if (G.mode === 'play' && G.t - G.lastHit > 0.6) addStyle(-styleDecay(G.rank) * dt);
    // 出す
    if (G.mode === 'play') {
      G.spawnAcc += v * dt;
      const boss = G.cans.some(c => c.kind === 'boss');
      if (G.spawnAcc >= spawnGap() * (boss ? 1.8 : 1)) { G.spawnAcc = 0; spawnPattern(); }
      if (G.el >= G.nextBoss && !boss && G.clearIn <= 0) {
        if (G.gm === 'stage') { G.nextBoss = Infinity; spawnBoss(G.info.bossHp); } else { G.nextBoss = G.el + BOSS_EVERY; spawnBoss(); }
      }
      if (G.el > 2.5) { G.objAcc += v * dt; if (G.objAcc >= objGap() * (boss ? 1.6 : 1)) { G.objAcc = 0; spawnObj(); } }
    }
    // ゴミ箱
    for (const c of G.cans) {
      c.hit = Math.max(0, c.hit - dt);
      if (c.kind === 'boss') {
        const sp = 1.1 + G.bossN * 0.15, nx = W / 2 + Math.sin(c.ph + dt * sp) * 105;
        c.vxNow = (nx - c.x) / Math.max(dt, 1e-4); c.ph += dt * sp; c.x = nx; c.y += canSpeed(c) * dt;
        if (G.gm === 'stage') c.y = Math.min(c.y, PY - 240);   // ボスステージのボスは、倒すまで目の前に居すわる
      } else {
        c.x += c.vx * dt; c.vxNow = c.vx;
        if (c.x < WALL + c.r + 4) { c.x = WALL + c.r + 4; c.vx = Math.abs(c.vx); }
        if (c.x > W - WALL - c.r - 4) { c.x = W - WALL - c.r - 4; c.vx = -Math.abs(c.vx); }
        c.y += v * dt;
      }
      if (G.mode === 'play' && c.y - c.r > PY + 20) lostCan(c);
    }
    // ボール（すり抜けないよう細かく進める）
    const rc = RANKS[G.rank].c;
    for (const b of G.balls) {
      if (b.done) continue;
      b.t += dt; b.spin += dt * 18;
      const n = 4;
      for (let k = 0; k < n && !b.done; k++) {
        b.x += b.vx * dt / n; b.y += b.vy * dt / n;
        const bounce = side => { b.bounces++; ring(side, b.y, 1.2, '#22e6ff', 0.3, 5, 0.3, 2); burst(side, b.y, 1.2, '#22e6ff', 10, 5); SFX.bank(); };
        if (b.x < WALL + b.r) { b.x = 2 * (WALL + b.r) - b.x; b.vx = Math.abs(b.vx); bounce(WALL); }
        if (b.x > W - WALL - b.r) { b.x = 2 * (W - WALL - b.r) - b.x; b.vx = -Math.abs(b.vx); bounce(W - WALL); }
        for (const c of G.cans) {
          if (c.dead) continue;
          if (Math.hypot(b.x - c.x, b.y - c.y) < c.r + b.r * 0.6) { hitCan(c, b); break; }
        }
      }
      if (!b.done) {
        const h = ballH(b);
        spark(wx(b.x), h, wz(b.y), 0, 0, 0, 0.22, G.bonus > 0 ? '#ffffff' : rc, 0);
        if (b.y < SPAWN_Y - 40 || b.y > H + 30 || b.t > 1.6) missBall(b);
      }
    }
  }
  // 左右に動く（キー）
  if (G.mode === 'play') {
    const k = (KEYS.l ? -1 : 0) + (KEYS.r ? 1 : 0);
    if (k) G.px += k * MOVE_V * rdt;
    G.px = Math.max(WALL + 20, Math.min(W - WALL - 20, G.px));
    G.lean += ((G.px - (G.pxPrev ?? G.px)) / Math.max(rdt, 1e-3) / 400 - G.lean) * Math.min(1, rdt * 10); G.pxPrev = G.px;
    // アイテム（近づいてくる。ちくわくんが触れたら拾う）
    for (const it of G.items) {
      it.t += dt; it.y += (v + ITEM_V) * dt;
      if (Math.abs(it.x - G.px) < 34 && Math.abs(it.y - PY) < 36) { it.dead = true; getItem(it); }
      else if (it.y > PY + 60) it.dead = true;
    }
  }
  // ギミック・障害物・トリック
  const ramp = playing ? updateObjs(dt, v) : 0;
  if (G.mode === 'play') {
    if (G.air) { G.air.t += dt; if (G.air.t >= G.air.dur) land(); }
    if (G.grind) {
      const g = G.grind, p = 420 * dt * RANK_MUL[G.rank]; g.t += dt; g.pts += p; G.score += p; addStyle(16 * dt);
      G.px += (g.o.x - G.px) * Math.min(1, dt * 5);
      if (Math.random() < 0.7) spark(wx(G.px) + (Math.random() - 0.5) * 0.4, g.o.type === 'rail' ? 0.7 : 0.62, 0.6, (Math.random() - 0.5) * 3, 1 + Math.random() * 3, 2 + Math.random() * 4, 0.35, Math.random() < 0.5 ? '#ffe14a' : '#ffffff', -10);
    }
  } else { G.air = null; G.grind = null; }
  G.ph = G.grind ? (G.grind.o.type === 'rail' ? 0.72 : 0.62) : G.air ? airH(G.air) : ramp;
  G.score = Math.round(G.score * 100) / 100;
  for (const it of G.items) if (it.dead) V.dropItemMesh(it);
  G.items = G.items.filter(it => !it.dead);
  G.balls = G.balls.filter(b => !b.done);
  for (const c of G.cans) if (c.dead) V.dropCanMesh(c, c.ko);
  G.cans = G.cans.filter(c => !c.dead);
  // 演出
  G.dz = v * dt * SZ; G.dt = dt;
  for (const t of G.texts) { t.y += t.vy * rdt; t.life -= rdt; }
  G.texts = G.texts.filter(t => t.life > 0);
  if (G.banner) { G.banner.t += rdt; if (G.banner.t > 1.1) G.banner = null; }
  G.shake *= Math.pow(0.002, rdt); G.flash = Math.max(0, G.flash - rdt * 2.2); G.redEdge = Math.max(0, G.redEdge - rdt);
  G.comboPop = Math.max(0, G.comboPop - rdt * 4); G.recoil = Math.max(0, G.recoil - rdt * 6); G.punch = Math.max(0, G.punch - rdt * 2.5);
  if (G.mode !== 'title') { G.disp += (G.score - G.disp) * Math.min(1, rdt * 12); if (Math.abs(G.score - G.disp) < 1) G.disp = G.score; }
}
/** ボールの高さ（手から上へ放物線を描き、ゴミ箱の口あたりへ落ちる） */
function ballH(b) { const s = Math.min(1, b.t / 0.45); return 1.5 + 0.25 * s + Math.sin(s * Math.PI) * 1.25; }


/** 弾道のガイド：いま投げたら通る道すじを、autoFire と同じ角度・速さ・跳ね返りで先に計算する。動くゴミ箱は、届くころの位置で見る */
function guidePaths() {
  if (!SAVE.guide || G.mode !== 'play') return null;
  const n = shotCount(), v = ballV(), br = ballR(), dt = 0.01, lo = WALL + br, hi = W - WALL - br, cs = G.cans.filter(c => !c.dead), out = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.09; let x = G.px, y = OY, vx = Math.cos(a) * v, vy = Math.sin(a) * v, t = 0, hit = null, k = 0; const p = [[wx(x), ballH({ t: 0 }), wz(y)]];
    while (!hit && t < 1.6 && y > SPAWN_Y - 40) {
      t += dt; x += vx * dt; y += vy * dt; let turn = false; if (x < lo) { x = 2 * lo - x; vx = Math.abs(vx); turn = true; } else if (x > hi) { x = 2 * hi - x; vx = -Math.abs(vx); turn = true; }
      for (const c of cs) { let cx = c.x + c.vxNow * t; if (c.kind === 'boss') cx = W / 2 + Math.sin(c.ph + t * (1.1 + G.bossN * 0.15)) * 105; else { const l = WALL + c.r + 4, r = W - l; if (cx < l) cx = 2 * l - cx; else if (cx > r) cx = 2 * r - cx; } let cy = c.y + canSpeed(c) * t; if (c.kind === 'boss' && G.gm === 'stage') cy = Math.min(cy, PY - 240); if (Math.hypot(x - cx, y - cy) < c.r + br * 0.6) { hit = c; break; } }
      if (++k % 3 === 0 || turn || hit) p.push([wx(x), ballH({ t }), wz(y)]);
    }
    out.push({ p, hit });
  }
  return out;
}
/** ガイド線の ON・OFF（上のボタンか G キー） */
function showGuide() { const b = $('gdBtn'); b.setAttribute('aria-pressed', !!SAVE.guide); b.textContent = 'ガイド ' + (SAVE.guide ? 'ON' : 'OFF'); }
function toggleGuide() { SAVE.guide = !SAVE.guide; persist(); showGuide(); }

/** 技・グラインドの向き（見た目だけに使う） */
function poses(rdt) {
  G.spinA += (G.spinT - G.spinA) * Math.min(1, rdt * 14);
  const gTarget = G.grind ? (G.grind.o.type === 'box' ? Math.PI / 2 : 0.35) : 0;
  if (!G.grind && Math.abs(G.grindRot) > 3) G.grindRot = G.grindRot % (Math.PI * 2);
  G.grindRot += ((G.grind && G.grind.sw ? gTarget + Math.PI : gTarget) - G.grindRot) * Math.min(1, rdt * 12);
}

/* ---- 画面の上に重ねる文字（HUD）。横 360 の柱を画面の中央に置き、縦は画面の高さ（VH）まで使う ---- */
const NUM = 'Anton,Impact,"Arial Black",sans-serif', JP = '"Dela Gothic One",Impact,"Hiragino Sans","Noto Sans JP",sans-serif';
let VW = W, VH = H, SC = 1;
const HX = () => Math.min(VW, 560) / 2;                       // 端の飾りを置く幅（広い画面では少し外へ）
const isJ = s => /[^\x00-\x7f×★☆・]/.test(s), fnt = (px, t) => `${px}px ${isJ(String(t)) ? JP : NUM}`;
/** ななめの札 */
function slab(x, y, w, h, c, k = 0.22) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + h * k, y); ctx.lineTo(x + w + h * k, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); }
/** ふちどり文字。c2 があると上から下へ色が変わる */
function label(t, x, y, px, c, o = {}) {
  t = String(t); ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, o.skew ?? -0.16, 1, 0, 0); if (o.s) ctx.scale(o.s, o.s);
  ctx.font = fnt(px, t); ctx.textAlign = o.al || 'left'; ctx.textBaseline = o.bl || 'alphabetic'; ctx.lineJoin = 'round';
  if (o.line !== 0) { ctx.lineWidth = o.line || Math.max(2.5, px * 0.16); ctx.strokeStyle = o.lc || 'rgba(8,4,20,.82)'; ctx.strokeText(t, 0, 0); }
  if (o.split) { ctx.globalAlpha *= 0.9; ctx.fillStyle = '#22e6ff'; ctx.fillText(t, -o.split, 0); ctx.fillStyle = '#ff2e88'; ctx.fillText(t, o.split, 0); }
  if (o.c2) { const g = ctx.createLinearGradient(0, -px * 0.85, 0, px * 0.1); g.addColorStop(0, o.c2); g.addColorStop(0.55, c); ctx.fillStyle = g; } else ctx.fillStyle = c;
  ctx.fillText(t, 0, 0); const w = ctx.measureText(t).width; ctx.restore(); return w;
}
function bar(x, y, w, h, k, c, bg = 'rgba(8,4,20,.6)') { slab(x - 1.5, y - 1.5, w + 3, h + 3, bg, 0.4); if (k > 0) slab(x, y, w * Math.min(1, k), h, c, 0.4); }
function drawHud() {
  const R = RANKS[G.rank], hx = HX(), L = W / 2 - hx + 14, Rr = W / 2 + hx - 14, B = VH - 14;
  /* 点・コンボ */
  label('SCORE', L + 2, 20, 10, '#cfc8f0', { line: 2.5 }); label(Math.round(G.disp).toLocaleString(), L, 47, 27, '#ffffff', { c2: '#ffffff' });
  if (G.combo >= 2) { const s = 1 + G.comboPop * 0.4, w = label(G.combo, L, 76, 24, R.c, { c2: '#ffffff', s }); label('COMBO', L + w * s + 6, 75, 11, '#ffffff', { line: 2.5 }); }
  /* 時間 */
  const low = G.time < 10 && G.bonus <= 0, blink = low && Math.floor(G.rt * 4) % 2; label('TIME', Rr, 20, 10, '#cfc8f0', { al: 'right', line: 2.5 });
  const tw = G.time.toFixed(1).split('.'), ps = low ? 1 + 0.12 * (1 - (G.time % 1)) : 1, w1 = label('.' + tw[1], Rr, 47, 18, low ? '#ff5a5a' : '#ffffff', { al: 'right' }); label(tw[0], Rr - w1 - 1, 47, 29, low ? (blink ? '#ff3b3b' : '#ffb0b0') : '#ffffff', { al: 'right', c2: low ? '#ffb0b0' : '#ffffff', s: ps });
  /* ランク：大きな文字と、たまり具合 */
  const fr = (G.style % STYLE_PER_RANK) / STYLE_PER_RANK, pop = G.banner && G.banner.rank === G.rank ? 1 + Math.max(0, 0.5 - G.banner.t) : 1;
  label(R.k, Rr, 92, 42, R.c, { al: 'right', c2: '#ffffff', split: 2, s: pop }); label(R.n, Rr, 107, 9, '#ffffff', { al: 'right', line: 2.5 }); bar(Rr - 74, 112, 72, 5, fr, R.c);
  /* まん中：ステージの進み具合 */
  if (G.gm === 'stage') {
    const I = G.info; label('STAGE ' + I.n, W / 2, 24, 15, I.boss ? '#ff6a6a' : '#ffffff', { al: 'center', c2: '#ffffff' });
    if (!I.boss) { const k = Math.min(1, G.dist / 10 / I.goal); bar(W / 2 - 52, 32, 104, 6, k, TH.neon); label('▼', W / 2 - 52 + 104 * k + 1, 32, 8, '#ffffff', { al: 'center', skew: 0, line: 2 }); label(Math.floor(G.dist / 10) + ' / ' + I.goal + ' m', W / 2, 51, 9, '#e4dfff', { al: 'center', line: 2.5 }); }
    else label('ボスを倒せばクリア', W / 2, 41, 10, '#ffd0d0', { al: 'center', line: 2.5, skew: 0 });
  } else { label(G.gm === 'daily' ? 'DAILY ' + G.dk.slice(5).replace('-', '/') : 'FREE', W / 2, 24, 15, G.gm === 'daily' ? '#ffe14a' : '#ffffff', { al: 'center', c2: '#ffffff' }); label(TH.n, W / 2, 41, 10, '#e4dfff', { al: 'center', line: 2.5, skew: 0 }); }
  /* 下：強化の段階（色の棒が Lv20 でいっぱい） */
  const cw = 60; let x = L; for (const k of ['rate', 'multi', 'speed', 'power']) { const I = ITEMS[k], mx = G.up[k] >= UP_MAX[k], p = G.upPop && G.upPop.k === k ? Math.max(0, 1 - (G.rt - G.upPop.t) * 3) : 0; slab(x, B - 21 - p * 3, cw, 18, p > 0 ? I.c : 'rgba(10,6,24,.62)'); label(I.h || I.t, x + 7, B - 8 - p * 3, 9.5, p > 0 ? '#120a20' : I.c, { line: 0, skew: 0 }); label(mx ? 'MAX' : G.up[k], x + cw - 1, B - 7 - p * 3, mx ? 10 : 12, p > 0 ? '#120a20' : '#ffffff', { al: 'right', line: 0 }); bar(x - 1, B, cw - 2, 3, G.up[k] / UP_MAX[k], I.c); x += cw + 6; }
  label(Math.round(curSpeed() * 0.8), L, B - 32, 20, '#ffffff', { c2: '#ffffff' }); label('km/h', L + 32, B - 32, 9, '#cfc8f0', { line: 2.5 }); label(Math.floor(G.dist / 10) + ' m', L + 62, B - 32, 11, '#cfc8f0', { line: 2.5 });
  if (G.spd < 0.93) label('SPEED DOWN ' + Math.round(G.spd * 100) + '%', Rr, B - 32, 13, Math.floor(G.rt * 6) % 2 ? '#ff3b3b' : '#ffb0b0', { al: 'right' });
  /* ボーナスの残り */
  if (G.bonus > 0) { const c = `hsl(${(G.rt * 400) % 360},100%,68%)`; label('BONUS ' + G.bonus.toFixed(1), W / 2, 150, 24, c, { al: 'center', c2: '#ffffff', split: 1.5 }); bar(W / 2 - 62, 158, 122, 5, G.bonus / G.bonusMax, c); }
  /* アイテムの名前 */
  for (const it of G.items) { const I = ITEMS[it.kind], s = scr(it.x, it.y, 2.05); label(it.kind === 'multi' ? '数' : I.t, s.x, s.y, 12, I.c, { al: 'center', skew: 0 }); }
  /* ガイド：いま投げたら当たるゴミ箱に、ねらいの印 */
  if (G.guide) for (const c of new Set(G.guide.map(q => q.hit).filter(Boolean))) { const s = scr(c.x, c.y, canTop(c) * 0.55), e = scr(c.x + c.r * 1.35, c.y, canTop(c) * 0.55), r = Math.max(9, Math.abs(e.x - s.x)) * (1 + 0.05 * Math.sin(G.rt * 9)), q = r * 0.42; ctx.lineCap = 'round'; for (const [w, k] of [[5, 'rgba(8,4,20,.75)'], [2.4, '#ffe14a']]) { ctx.lineWidth = w; ctx.strokeStyle = k; ctx.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(s.x + sx * r, s.y + sy * (r - q)); ctx.lineTo(s.x + sx * r, s.y + sy * r); ctx.lineTo(s.x + sx * (r - q), s.y + sy * r); } ctx.stroke(); } }
  /* ゴミ箱の硬さ：残りの数の札。ボスは体力の棒 */
  for (const c of G.cans) {
    const s = scr(c.x, c.y, canTop(c) + (c.kind === 'boss' ? 2.9 : 0.62)), d = Math.max(0.62, Math.min(1.25, 0.6 + (c.y - SPAWN_Y) / 900));
    if (c.kind === 'boss') { const w = 84; bar(s.x - w / 2, s.y - 3, w, 7, c.hp / c.max, c.hit > 0 ? '#ffffff' : '#ff3b3b'); label(c.hp, s.x, s.y - 7, 14, '#ffffff', { al: 'center' }); }
    else if (c.max >= 2) { const r = 10.5 * d * (1 + (c.hit > 0 ? 0.35 : 0)), col = c.hp >= 5 ? '#c86bff' : c.hp >= 3 ? '#ff5a5a' : '#ffd23a'; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.52; ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); } ctx.closePath(); ctx.fillStyle = c.hit > 0 ? '#ffffff' : col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(8,4,20,.85)'; ctx.stroke(); label(c.hp, s.x + 0.5, s.y + 5 * d, 14 * d, '#160a22', { al: 'center', line: 0, skew: 0 }); }
  }
}
function drawTexts() {
  for (const t of G.texts) {
    const k = t.life / t.max, p = 1 - k, pop = p < 0.12 ? 0.4 + p / 0.12 * 0.95 : p < 0.22 ? 1.35 - (p - 0.12) * 3.5 : 1;
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 2.8); const big = t.size >= 26;
    label(t.txt, Math.max(W / 2 - VW / 2 + 40, Math.min(W / 2 + VW / 2 - 40, t.x)), t.y, isJ(t.txt) ? t.size * 0.86 : t.size, t.c, { al: 'center', bl: 'middle', s: pop, split: big ? 2 : 0, c2: big ? '#ffffff' : null }); ctx.restore();
  }
}
function drawBanner() {
  const b = G.banner; if (!b) return;
  const R = b.bonus ? { k: 'BONUS', n: 'TIME STOP・超連射・威力+2', c: '#ffe14a' } : RANKS[b.rank], t = b.t, a = Math.min(1, t / 0.14), z = t > 0.85 ? (t - 0.85) / 0.25 : 0, X = W / 2 - VW / 2, y = VH * 0.5, off = (1 - a * (2 - a)) * -VW + z * z * VW, h = 52 * (1 - z);
  ctx.save(); ctx.translate(off * 0.25, 0); const band = (dy, hh, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(X, y + dy + 16); ctx.lineTo(X + VW, y + dy - 16); ctx.lineTo(X + VW, y + dy - 16 + hh); ctx.lineTo(X, y + dy + 16 + hh); ctx.fill(); };
  ctx.globalAlpha = Math.min(1, a * 1.5) * (1 - z); band(-h, h * 2, 'rgba(8,4,20,.62)'); band(-h - 5, 4, R.c); band(h + 1, 4, R.c);
  for (let i = 0; i < 7; i++) { const q = ((t * 1.7 + i * 0.37) % 1); ctx.globalAlpha = 0.35 * (1 - z); band(-h + 8 + i * 13, 1.5, `rgba(255,255,255,${0.5 * Math.sin(q * 3.14)})`); }
  ctx.restore(); ctx.save(); ctx.globalAlpha = 1 - z; ctx.translate(W / 2 + off, y + 6); ctx.rotate(-0.09);
  label(R.k, 0, 0, b.bonus ? 66 : 92, R.c, { al: 'center', bl: 'middle', split: 4, c2: '#ffffff', s: 1 + Math.max(0, 0.3 - t) * 2.4 }); label(R.n, 0, 46, 17, '#ffffff', { al: 'center', bl: 'middle' }); ctx.restore();
}
function drawUi() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  if (G.mode === 'title') return;
  ctx.setTransform(SC, 0, 0, SC, (VW - W) / 2 * SC, 0); const X = W / 2 - VW / 2, cover = c => { ctx.fillStyle = c; ctx.fillRect(X, 0, VW, VH); };
  if (G.mode !== 'over') { drawHud(); drawBanner(); drawTexts(); }
  const red = Math.max(G.redEdge, G.mode === 'play' && G.time < 10 ? 0.25 + 0.2 * Math.sin(G.rt * 10) : 0);
  if (red > 0) { const r = Math.hypot(VW, VH) / 2, g = ctx.createRadialGradient(W / 2, VH / 2, r * 0.55, W / 2, VH / 2, r); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,0,40,${red})`); cover(g); }
  if (G.flash > 0) { ctx.globalAlpha = Math.min(0.75, G.flash * 0.8); cover(G.flashC); ctx.globalAlpha = 1; }
  if (G.mode === 'end') { cover('rgba(6,3,16,.4)'); const ft = G.gm === 'stage' ? (G.cleared ? 'CLEAR!!' : 'FAILED') : 'FINISH', t = Math.min(1, (G.endT + (G.cleared ? 0.6 : 0)) * 5); label(ft, W / 2, VH / 2 - 20, 70, G.cleared ? '#ffe14a' : '#ffffff', { al: 'center', bl: 'middle', split: 4, c2: '#ffffff', s: 2 - t }); }
  if (G.paused) { cover('rgba(6,3,16,.62)'); label('PAUSE', W / 2, VH / 2 - 16, 46, '#ffffff', { al: 'center', bl: 'middle', split: 3 }); label('タップで再開', W / 2, VH / 2 + 26, 15, '#ffffff', { al: 'center', bl: 'middle', skew: 0 }); }
}

/* ---- ループ ---- */
let last = performance.now();
/** 1 コマ進めて描く（nodraw：進めるだけ。確認用） */
function frame(rdt, nodraw) { update(rdt); poses(rdt); G.guide = guidePaths(); V.step(G, G.dt, rdt, G.dz, RANKS[G.rank], { ballH, guide: G.guide }); if (!nodraw) { V.render(); drawUi(); } }
const QKEY = 'gomibako-shooter-q';   // 自動で決まった画質（端末ごと。引っ越しには入れない）
function fit() {
  const r = stage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2); view.style.width = r.width + 'px'; view.style.height = r.height + 'px';
  V.fit(r.width, r.height); VW = V.S.w; VH = V.S.h; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); SC = cv.height / VH;
}
window.addEventListener('resize', () => V && fit());
function loop(now) {
  const raw = Math.max(0, (now - last) / 1000), rdt = Math.min(0.05, raw); last = now;   // 始めた直後は now が last より前のことがある
  if (!G.hold) try { frame(rdt); if (SAVE.q === 'auto' && V.autoQ(Math.min(raw, 0.2), G.mode === 'play' && !G.paused)) CG.ls.set(QKEY, V.Q.lv); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}


/* ---- 入力（左右にドラッグ・フリック、← →・A D キーで動く。投げるのは自動） ---- */
const ptrs = new Map(), KEYS = { l: false, r: false };
function toLocal(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - r.width / 2) / r.width * VW + W / 2, y: (e.clientY - r.top) / r.height * VH }; }
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); ac();
  if (G.paused) { G.paused = false; last = performance.now(); return; }
  if (G.mode !== 'play') return;
  const p = toLocal(e); ptrs.clear(); ptrs.set(e.pointerId, { x: p.x, y: p.y, px: G.px, t: performance.now(), up: false });
  try { cv.setPointerCapture(e.pointerId); } catch (er) {}
});
cv.addEventListener('pointermove', e => {
  const s = ptrs.get(e.pointerId); if (!s || G.mode !== 'play') return;
  const p = toLocal(e), dy = p.y - s.y;
  if (!s.up && dy < -40 && Math.abs(p.x - s.x) < -dy) { s.up = true; trickInput(); }   // 上へフリック＝トリック
  G.px = Math.max(WALL + 20, Math.min(W - WALL - 20, s.px + (p.x - s.x) * DRAG_K));
});
cv.addEventListener('pointerup', e => {
  const s = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
  if (!s || s.up || G.mode !== 'play') return;
  const p = toLocal(e);
  if (performance.now() - s.t < 260 && Math.abs(p.x - s.x) < 14 && Math.abs(p.y - s.y) < 14) trickInput();   // タップ＝トリック
});
cv.addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
const keyDir = k => (k === 'ArrowLeft' || k === 'a' || k === 'A') ? 'l' : (k === 'ArrowRight' || k === 'd' || k === 'D') ? 'r' : null;
document.addEventListener('keyup', e => { const d = keyDir(e.key); if (d) KEYS[d] = false; });
window.addEventListener('blur', () => { KEYS.l = KEYS.r = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play') G.paused = true; });
document.addEventListener('keydown', e => {
  if (!V || G.loading) return;
  const kd = keyDir(e.key); if (kd) { KEYS[kd] = true; e.preventDefault(); return; }
  if (G.mode === 'play' && (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) trickInput(); return; }
  if ((e.key === 'g' || e.key === 'G') && !e.repeat) { toggleGuide(); return; }
  if ((e.key === 'r' || e.key === 'R') && (G.mode === 'play' || G.mode === 'over')) { start(); }
  else if ((e.key === ' ' || e.key === 'Enter') && G.mode === 'over' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); overMain(); }
});


/* ---- 画面の流れ ---- */
function clearField() { G.cans.forEach(c => V.dropCanMesh(c)); G.cans = []; G.items.forEach(V.dropItemMesh); G.items = []; G.objs.forEach(V.dropObjMesh); G.objs = []; }
function showTitle() {
  clearField();
  G.mode = 'title'; G.rank = 0; G.style = 0; G.spd = 1; bgmStop();
  const cl = Object.keys(SAVE.stages).length, st = Object.values(SAVE.stages).reduce((a, v) => a + (v.s || 0), 0);
  const td = (SAVE.daily[dailyKey()] || {}).b || 0, streak = SAVE.dStreak > 1 && (SAVE.dLast === dailyKey() || SAVE.dLast === dayBefore(dailyKey()));
  $('tStage').innerHTML = '<b>' + cl + '</b> / ' + STAGES + '　★ <b>' + st + '</b>'; $('tFree').innerHTML = 'BEST <b>' + SAVE.best.toLocaleString() + '</b>' + (SAVE.bestRank >= 0 ? ' <i>' + RANKS[SAVE.bestRank].k + '</i>' : ''); $('tDaily').innerHTML = '今日 <b>' + td.toLocaleString() + '</b>' + (streak ? '　' + SAVE.dStreak + ' 日れんぞく' : '');
  $('mOver').hidden = true; $('mStage').hidden = true; $('mSkin').hidden = true; $('mHelp').hidden = true; $('mTitle').hidden = false; applySkin(SAVE.skin); V.setMode('title');
}
function showStages() {
  const L = $('sList'); L.innerHTML = '';
  let next = 0;
  for (let t = 0; t < THEMES.length; t++) {
    const h = document.createElement('div'); h.className = 'sgrp'; h.textContent = (t * 10 + 1) + '〜' + (t * 10 + 10) + '　' + THEMES[t].n; L.appendChild(h);
    const g = document.createElement('div'); g.className = 'sgrid'; L.appendChild(g);
    for (let n = t * 10 + 1; n <= t * 10 + 10; n++) {
      const S = stageInfo(n), b = document.createElement('button'), st = stageStars(n), open = stageOpen(n);
      b.className = 'sb' + (S.boss ? ' boss' : '') + (SAVE.stages[n] ? ' clear' : '');
      b.innerHTML = (open ? n : '🔒') + '<small>' + (SAVE.stages[n] ? '★'.repeat(st) + '☆'.repeat(3 - st) : S.boss && open ? 'BOSS' : '') + '</small>';
      b.disabled = !open; b.dataset.n = n;
      if (open && !SAVE.stages[n] && !next) { next = n; b.classList.add('next'); }
      b.onclick = () => startMode('stage', n);
      g.appendChild(b);
    }
  }
  const cl = Object.keys(SAVE.stages).length;
  $('sProg').innerHTML = 'クリア <b>' + cl + '</b> / ' + STAGES + '　★ = クリア・ランク A・ランク SS';
  $('mTitle').hidden = true; $('mOver').hidden = true; $('mStage').hidden = false;
  const nb = next && L.querySelector('[data-n="' + next + '"]');
  if (nb) setTimeout(() => nb.scrollIntoView({ block: 'center' }), 0);
}
function applySkin(id) { V.hero.skin(SKINS.find(x => x.id === id && x.ok()) || SKINS[0]); }
/** 街の絵を切りかえる（読み込みが終わるまでは前の街のまま走る） */
function applyTheme(i) { TH = THEMES[i]; G.theme = i; return V.setTheme(i).catch(e => { console.warn(e); return false; }); }
/** 街の読み込みを待つ（まだのときだけ「読み込み中」を出す） */
async function ready(i) {
  G.loading = true; const t = setTimeout(() => { $('mLoad').hidden = false; $('lTxt').textContent = THEMES[i].n + ' へ移動中…'; }, 120); let ok = false;
  try { await V.setTheme(i); ok = true; } catch (e) { alert('街のデータを読み込めませんでした。通信を確かめて、もう一度お試しください。'); }
  clearTimeout(t); $('mLoad').hidden = true; G.loading = false; return ok;
}
/** gm：'free'・'stage'・'daily'。n：ステージの番号 */
async function startMode(gm, n) {
  if (G.loading) return; ac();
  const T0 = gm === 'stage' ? stageInfo(n).theme : gm === 'daily' ? hashStr(dailyKey()) % THEMES.length : 0;
  if (V.S.theme !== T0 && !(await ready(T0))) return;
  reset(gm, n); V.setMode('play');
  const th = gm === 'stage' ? G.info.theme : gm === 'daily' ? hashStr(G.dk) % THEMES.length : 0;
  TH = THEMES[th]; G.theme = th;
  if (gm === 'daily' && SAVE.dLast !== G.dk) {   // その日はじめてのデイリー：連続日数・あそんだ日数
    SAVE.dStreak = SAVE.dLast === dayBefore(G.dk) ? SAVE.dStreak + 1 : 1; SAVE.dLast = G.dk; SAVE.dailyDays++;
    const keys = Object.keys(SAVE.daily).sort(); while (keys.length > 14) delete SAVE.daily[keys.shift()];
  }
  $('mTitle').hidden = true; $('mOver').hidden = true; $('mStage').hidden = true; $('mSkin').hidden = true; last = performance.now(); bgmStart();
  SAVE.plays++; persist();
  if (gm === 'stage') {
    text(W / 2, 250, 'STAGE ' + n, '#fff', 48, 1.3, 0);
    text(W / 2, 292, G.info.boss ? 'BOSS STAGE' : TH.n, G.info.boss ? '#ff3b3b' : TH.neon, 18, 1.3, 0);
    text(W / 2, 322, G.info.boss ? 'ボスを倒せ！' : G.info.goal + 'm 走りきれ！', '#fff', 15, 1.3, 0);
    if (G.info.startLv > 0) text(W / 2, 352, 'スタート強化 Lv' + G.info.startLv, '#ffe14a', 16, 1.3, 0);
  } else if (gm === 'daily') {
    text(W / 2, 270, 'DAILY CHALLENGE', '#ffe14a', 30, 1.3, 0); text(W / 2, 306, G.dk.replace(/-/g, '/') + '　' + TH.n, '#fff', 16, 1.3, 0); text(W / 2, 336, 'ゴミ箱の出方は、今日はみんな同じ！', '#fff', 14, 1.3, 0);
  } else text(W / 2, 300, 'GO!!', '#fff', 64, 0.9, 0);
  flash('#fff', 0.3); G.punch = 1;
}
const start = () => startMode(G.gm, G.stage);   // いまのモードでやり直す
function endGame() { G.mode = 'end'; G.endT = 0; bgmStop(); SFX.end(); }
function stageClear() {
  G.cleared = G.good = true; G.mode = 'end'; G.endT = -0.6; bgmStop(); SFX.boom(); flash('#ffe14a', 0.6); shake(10);
  for (let i = 0; i < 4; i++) burst(W / 2 + (Math.random() - 0.5) * 200, PY - 200 - Math.random() * 200, 2 + Math.random() * 2, ['#ffe14a', '#ff2e88', '#22e6ff', '#ffffff'][i], 50, 14);
}
function overBtn(label, fn, sub) { const b = document.createElement('button'); b.className = 'btn' + (sub ? ' sub' : ''); b.textContent = label; b.onclick = fn; $('oRow').appendChild(b); }
let overMain = start;
function showOver() {
  const bossLeft = Math.max(0, ...G.cans.filter(c => c.kind === 'boss').map(c => c.hp));
  G.mode = 'over'; clearField();
  const R = RANKS[G.maxRank];
  $('oGrade').textContent = R.k; $('oGrade').style.color = R.c; $('oGrade').style.setProperty('--c', R.c);
  $('oRankName').textContent = '最高ランク ' + R.n;
  $('oScore').textContent = Math.round(G.score).toLocaleString();
  $('oRow').innerHTML = '';
  if (G.gm === 'stage') {
    const n = G.stage, prev = SAVE.stages[n];
    $('oHead').textContent = G.cleared ? 'STAGE ' + n + ' CLEAR!' : 'STAGE ' + n + ' FAILED';
    if (G.cleared) {
      const st = 1 + (G.maxRank >= 3 ? 1 : 0) + (G.maxRank >= 5 ? 1 : 0);
      const rec = !prev || G.score > prev.b;
      SAVE.stages[n] = { s: Math.max(st, prev ? prev.s : 0), b: Math.round(Math.max(G.score, prev ? prev.b : 0)) };
      $('oNew').innerHTML = '<div class="stars">' + '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i></div>' + (rec && prev ? '<span class="new">NEW RECORD!!</span>' : '') + (n === STAGES ? '<span class="new">ALL STAGE CLEAR!!</span>' : '');
      if (n < STAGES) { overBtn('次のステージ', () => startMode('stage', n + 1)); overBtn('RETRY', start, true); overMain = () => startMode('stage', n + 1); }
      else { overBtn('RETRY', start); overMain = start; }
    } else {
      $('oNew').innerHTML = G.info.boss ? 'ボスの残り <b>' + (G.bossN ? bossLeft : G.info.bossHp) + '</b>' : 'ゴールまで あと <b>' + Math.max(0, G.info.goal - Math.floor(G.dist / 10)) + '</b> m';
      overBtn('RETRY', start); overMain = start;
    }
    overBtn('ステージ選択', showStages, true);
    $('oHint').textContent = G.cleared && n < STAGES ? 'スペースキーで次のステージ' : 'スペースキーでリトライ';
  } else if (G.gm === 'daily') {
    const d = SAVE.daily[G.dk] || { b: 0, n: 0 }, rec = G.score > d.b || (!d.n && G.score > 0);
    SAVE.daily[G.dk] = { b: Math.round(Math.max(G.score, d.b)), n: d.n + 1 };
    $('oHead').textContent = 'DAILY ' + G.dk.slice(5).replace('-', '/');
    $('oNew').innerHTML = (rec ? '<span class="new">今日のベスト更新！</span>' : '今日のベスト <b>' + d.b.toLocaleString() + '</b> 点まで あと <b>' + Math.round(d.b - G.score + 1).toLocaleString() + '</b> 点') + '<br><small>' + SAVE.dStreak + ' 日れんぞく・合計 ' + SAVE.dailyDays + ' 日</small>';
    overBtn('RETRY', start); overBtn('シェア', share, true); overBtn('タイトル', showTitle, true); overMain = start;
    $('oHint').textContent = 'スペースキーでもリトライ（出方は同じ）';
  } else {
    const rec = G.score > SAVE.best, prev = SAVE.best; G.good = rec;
    if (rec) SAVE.best = Math.round(G.score);
    if (G.maxRank > SAVE.bestRank) SAVE.bestRank = G.maxRank;
    $('oHead').textContent = 'FINISH!';
    $('oNew').innerHTML = rec ? '<span class="new">NEW RECORD!!</span>' : 'ベストまで あと <b>' + Math.round(prev - G.score + 1).toLocaleString() + '</b> 点';
    overBtn('RETRY', start); overBtn('シェア', share, true); overBtn('タイトル', showTitle, true); overMain = start;
    $('oHint').textContent = 'スペースキーでもリトライ';
  }
  const fresh = SKINS.filter(k => k.ok() && !SAVE.seen.includes(k.id));
  if (fresh.length) { SAVE.seen.push(...fresh.map(k => k.id)); $('oNew').innerHTML += '<div class="new" style="margin-top:6px">NEW きせかえ：' + fresh.map(k => k.n).join('・') + '</div>'; }
  persist();
  const acc = G.shots ? Math.round(G.hits / G.shots * 100) : 0;
  $('oStats').innerHTML = [
    ['最大コンボ', G.maxCombo], ['SWISH', G.swishes], ['BANK', G.banks], ['ボス撃破', G.bossKills],
    ['トリック', G.tricksDone], ['弾き飛ばし', G.smashes], ['ぶつかった', G.objHits - G.smashes], ['アイテム', G.items_got],
    ['命中率', acc + '%'], ['走った距離', Math.floor(G.dist / 10) + 'm'],
  ].map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('');
  $('mOver').hidden = false;
}
function share() {
  const what = G.gm === 'daily' ? 'デイリー ' + G.dk.slice(5).replace('-', '/') + ' で ' + Math.round(G.score) + '点' : G.gm === 'stage' ? 'STAGE ' + G.stage + (G.cleared ? ' クリア！' : '') + ' ' + Math.round(G.score) + '点' : 'FREE で ' + Math.round(G.score) + '点';
  try { CG.share.open({ msg: 'スタイリッシュゴミ箱シューターの ' + what + '！最高ランク ' + RANKS[G.maxRank].k + '！', tags: ['スタイリッシュゴミ箱シューター'], url: CG.pageUrl() }); } catch (e) {}
}
function showSkins() {
  const L = $('kList'); L.innerHTML = '';
  for (const k of SKINS) {
    const b = document.createElement('button'), open = k.ok();
    b.className = 'sk' + (SAVE.skin === k.id ? ' on' : ''); b.disabled = !open;
    b.innerHTML = (open ? k.n : '🔒 ' + k.n) + '<small>' + (open ? (SAVE.skin === k.id ? 'つかい中' : '') : k.cond) + '</small>';
    b.style.setProperty('--c', '#' + k.wheel.toString(16).padStart(6, '0')); b.style.setProperty('--d', '#' + k.tint.toString(16).padStart(6, '0'));
    b.onclick = () => { SAVE.skin = k.id; applySkin(k.id); persist(); showSkins(); };
    L.appendChild(b);
  }
  $('kProg').textContent = SKINS.filter(k => k.ok()).length + ' / ' + SKINS.length + ' 解放';
  $('mTitle').hidden = true; $('mSkin').hidden = false; V.setMode('skin');
}
$('skinBtn').onclick = () => { ac(); showSkins(); };
$('kBack').onclick = showTitle;
$('dailyBtn').onclick = () => startMode('daily');
$('stageBtn').onclick = () => { ac(); showStages(); };
$('freeBtn').onclick = () => startMode('free');
$('sBack').onclick = showTitle; $('hBack').onclick = showTitle; $('helpBtn').onclick = () => { $('mTitle').hidden = true; $('mHelp').hidden = false; };


/* ---- 画質（自動・きれい・ふつう・軽い） ---- */
const QN = { auto: '自動', 2: 'きれい', 1: 'ふつう', 0: '軽い' };
function showQ() { $('qBtn').textContent = '画質：' + QN[SAVE.q]; }
const wantQ = () => SAVE.q === 'auto' ? Math.max(0, Math.min(2, +CG.ls.get(QKEY, 2))) : +SAVE.q;
$('qBtn').onclick = async () => { const L = ['auto', '2', '1', '0']; SAVE.q = L[(L.indexOf(String(SAVE.q)) + 1) % 4]; if (SAVE.q === 'auto') CG.ls.del(QKEY); persist(); showQ(); await V.setQuality(wantQ()); };

/* ---- 読み込み ---- */
(async () => {
  let n = 0; const tick = () => { n++; $('lBar').style.width = n / 6 * 100 + '%'; }, city = import('./assets.js').then(a => a.loadCity(0)).then(tick);
  const fonts = document.fonts ? Promise.race([Promise.all([document.fonts.load('20px Anton', 'A0'), document.fonts.load('20px "Dela Gothic One"', '連射数速さ威力時間横丁夜夕焼商店街雨港倉庫雪温泉桜並木道工場地帯砂漠都市宇宙倒今日')]).catch(() => {}), new Promise(r => setTimeout(r, 2500))]) : 0;
  try { V = await createView($('gl'), tick); await city; }
  catch (e) {
    console.error(e); const gl = !document.createElement('canvas').getContext('webgl2');
    $('lTxt').innerHTML = gl ? 'この端末（ブラウザ）では立体の表示（WebGL2）が使えないため、遊べません。<br>別のブラウザか端末でお試しください。' : '読み込みに失敗しました。通信を確かめて、<a href="" style="color:#22e6ff">もう一度</a>お試しください。'; return;
  }
  const uq = new URLSearchParams(location.search).get('q'); if (uq !== null && /^[012]$/.test(uq)) SAVE.q = uq;   // ?q=0〜2 で画質を決めて開く（確認用）
  fit(); await V.setQuality(wantQ()); fit(); showQ(); showGuide(); await applyTheme(0); V.warm(); await fonts; showTitle(); window.GOMI = TEST; last = performance.now(); requestAnimationFrame(loop); $('mLoad').classList.add('out'); setTimeout(() => { $('mLoad').hidden = true; $('mLoad').classList.remove('out'); $('lTxt').textContent = ''; }, 450);
})();

/* テスト用 */
const TEST = { guidePaths, get V() { return V; }, frame, update, applySkin, SKINS, showSkins, dailyKey, G, start, startMode, stageInfo, applyTheme, spawnObj, spawnBoss, mk, trickInput, showStages, showTitle, THEMES, autoFire, dropItem, getItem, addStyle, scr, canTop, RANKS, ITEMS, W, H, PX, PY, endGame, stageClear, get camera() { return V.camera; }, SAVE };

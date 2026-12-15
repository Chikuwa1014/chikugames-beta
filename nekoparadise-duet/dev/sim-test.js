// node tests/sim-test.js — 猫の動きを入力の台本で動かして、登れる・乗れる・落ちたら戻るを確かめる
require('../js/physics.js');
require('../js/level.js');
var NP = globalThis.NP;
var lvl = NP.buildLevel();
var world = new NP.World(lvl.colliders);
var DT = NP.CFG.STEP_DT;
var fails = 0;

function mk(x, y, z, yaw) { return new NP.Cat(world, { x: x, y: y, z: z, yaw: yaw || 0 }); }
// 目標地点へ向かって歩く入力
function toward(cat, tx, tz, run) {
  var dx = tx - cat.x, dz = tz - cat.z, d = Math.hypot(dx, dz) || 1;
  if (d < 0.06) return { mx: 0, mz: 0, run: false, jumpPressed: false, jumpHeld: false };
  var s = Math.min(1, d / 0.3);
  return { mx: dx / d * s, mz: dz / d * s, run: !!run, jumpPressed: false, jumpHeld: false };
}
// 近くまで歩いてから跳び、目標に着地する
function hopTo(cat, tx, tz, near) {
  run(cat, 2.0, function (t, k) { var i = toward(k, tx, tz); if (Math.hypot(tx - k.x, tz - k.z) < (near || 0.75)) { i.mx = 0; i.mz = 0; } return i; });
  var j = true;
  run(cat, 1.2, function (t, k) { var i = toward(k, tx, tz); i.jumpPressed = j; j = false; i.jumpHeld = true; return i; });
}
function run(cat, secs, fn) {
  var n = Math.round(secs / DT);
  for (var i = 0; i < n; i++) { cat.step(DT, fn(i * DT, cat)); }
}
function check(name, ok, info) {
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) fails++;
}
function pos(c) { return '(' + c.x.toFixed(2) + ', ' + c.feet.toFixed(2) + ', ' + c.z.toFixed(2) + ') ' + c.mode + (c.grounded ? ' ground' : ' air'); }

// 1. 歩くと速さ WALK、走ると RUN
var c = mk(0, 0, -5);
run(c, 1.0, function () { return { mx: 0, mz: 1, run: false }; });
check('walk speed', Math.abs(Math.hypot(c.vx, c.vz) - NP.CFG.WALK) < 0.05, Math.hypot(c.vx, c.vz).toFixed(2));
run(c, 0.6, function () { return { mx: 0, mz: 1, run: true }; });
check('run speed', Math.abs(Math.hypot(c.vx, c.vz) - NP.CFG.RUN) < 0.1, Math.hypot(c.vx, c.vz).toFixed(2));

// 2. ジャンプの高さ（約1m）
c = mk(0, 0, -5); var peak = 0;
run(c, 1.0, function (t) { peak = Math.max(peak, c.feet); return { mx: 0, mz: 0, jumpPressed: t === 0, jumpHeld: true }; });
check('jump height ~1.0m', peak > 0.9 && peak < 1.1 && c.grounded, 'peak ' + peak.toFixed(2));
c = mk(0, 0, -5); peak = 0;
run(c, 1.0, function (t) { peak = Math.max(peak, c.feet); return { mx: 0, mz: 0, jumpPressed: t === 0, jumpHeld: t < 0.05 }; });
check('short hop when released early', peak < 0.7, 'peak ' + peak.toFixed(2));

// 3. 塀（高さ1.0）に跳び乗る
c = mk(0, 0, -10, Math.PI);
hopTo(c, 0, -12.0);
run(c, 0.5, function () { return { mx: 0, mz: 0 }; });
check('jump onto fence (1.0m)', Math.abs(c.feet - 1.0) < 0.01 && c.grounded, pos(c));

// 4. 塀の上を歩いて石塀へ上がる
run(c, 4.0, function (t, k) { return toward(k, 5.6, -12.0); });
var i0 = c.feet;
hopTo(c, 6.8, -12.0, 2);
run(c, 0.3, function () { return { mx: 0, mz: 0 }; });
check('fence -> stone wall (1.7m)', Math.abs(c.feet - 1.7) < 0.01, pos(c) + ' from ' + i0.toFixed(2));

// 5. 木にしがみついて登り、葉の上に立つ
c = mk(-4, 0, -5, 0);
run(c, 2.0, function (t, k) { var i = toward(k, -4, -3); i.jumpPressed = t > 1.0 && t < 1.02; i.jumpHeld = t > 1.0; return i; });
var grabbed = c.mode === 'climb';
run(c, 3.0, function (t, k) { return k.mode === 'climb' ? { mx: 0, mz: 1 } : { mx: 0, mz: 0 }; });
run(c, 0.3, function () { return { mx: 0, mz: 0 }; });
check('climb tree to crown top (3.2m)', grabbed && Math.abs(c.feet - 3.2) < 0.01 && c.grounded, pos(c));

// 6. ツタの格子を登って、屋根の上へ
c = mk(6.8, 0, 1.5, 0);
run(c, 1.2, function (t, k) { var i = toward(k, 6.8, 3.5); i.jumpPressed = t > 0.4 && t < 0.42; i.jumpHeld = t > 0.4; return i; });
check('grab trellis', c.mode === 'climb', pos(c));
run(c, 2.0, function () { return { mx: 0, mz: 1 }; });
check('top of trellis (2.8m)', Math.abs(c.feet - 2.8) < 0.01 && c.mode === 'move', pos(c));
run(c, 0.9, function (t, k) { var i = toward(k, 6.8, 4.5); i.jumpPressed = t < 0.02; i.jumpHeld = true; return i; });
run(c, 2.5, function (t, k) { return toward(k, 8, 5); });
run(c, 0.3, function () { return { mx: 0, mz: 0 }; });
check('walk up roof to ridge (~4.2m)', c.feet > 4.0 && c.grounded, pos(c));

// 7. 坂を上って丘の上へ
c = mk(0, 0, 6.5, -Math.PI / 2);
run(c, 4.0, function (t, k) { return toward(k, -10, 6.5); });
check('walk up hill ramp (2.2m)', Math.abs(c.feet - 2.2) < 0.01 && c.grounded, pos(c));

// 8. 棚を順に跳んで見晴らし台へ
c = mk(12.8, 0, -10.6, 0);
var shelves = [[13.7, -9.4], [13.7, -7.8], [13.7, -6.2], [13.7, -4.6], [14.15, -3.6], [15.3, -2.4]];
var heights = [];
shelves.forEach(function (s) {
  hopTo(c, s[0], s[1], 1.3);
  run(c, 0.3, function () { return { mx: 0, mz: 0 }; });
  heights.push(c.feet.toFixed(2));
});
check('shelves up to lookout deck (4.0m)', Math.abs(c.feet - 4.0) < 0.01, heights.join(' > '));

// 9. 桟橋から海に落ちると、少し前の地面に戻る
c = mk(0, 0.05, 24, 0);
run(c, 1.0, function () { return { mx: 0, mz: 1 }; });
var at = null;
run(c, 3.0, function (t, k) { if (!at && k.events.some(function (e) { return e.t === 'respawn'; })) at = pos(k); return at ? { mx: 0, mz: 0 } : { mx: 1, mz: 0, run: true }; });
check('fall in sea -> respawn on safe ground', !!at && c.grounded && Math.abs(c.feet - 0.05) < 0.01 && Math.abs(c.x) < 0.6, 'respawned at ' + at);

// 10. 島の端から落ちても戻る
c = mk(20, 0, 0, Math.PI / 2);
run(c, 4.0, function () { return { mx: 1, mz: 0, run: true }; });
check('run off island edge -> respawn', c.events.some(function (e) { return e.t === 'respawn'; }) && c.x < 23, pos(c));

// 11. 家の壁は抜けられない
c = mk(8, 0, 1.0, 0);
run(c, 3.0, function () { return { mx: 0, mz: 1, run: true }; });
check('house wall blocks', c.z < 3 - NP.CFG.R + 0.01 && c.feet === 0, pos(c));

// 12. 処理の重さ（1ステップあたり）
c = mk(0, 0, -5); var t0 = process.hrtime.bigint();
run(c, 60, function (t) { return { mx: Math.sin(t), mz: Math.cos(t * 0.7), run: true, jumpPressed: (t % 1) < DT, jumpHeld: true }; });
var us = Number(process.hrtime.bigint() - t0) / 1000 / (60 / DT);
check('step cost', us < 50, us.toFixed(2) + ' us/step, ' + lvl.colliders.length + ' colliders');

console.log(fails ? fails + ' FAILED' : 'ALL OK');
process.exit(fails ? 1 : 0);

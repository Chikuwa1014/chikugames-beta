/* 闘気のつり合い：自動運転で、フリーライドがどこまで続くか・炎に何回入るかを見る。使い方：node holy-ride/dev/ki.cjs [人数] */
const path = require('path'); ['data', 'course', 'gear', 'ride', 'ai'].forEach(f => require(path.join(__dirname, '../js', f + '.js'))); const HR = globalThis.HR, C = HR.course, N = +process.argv[2] || 6;
function run(skill, seed) {
  C.load('free', seed); const r = new HR.Ride(seed % 2 ? 'gatasu' : 'chinko'), p = new HR.Pilot(Math.max(0, skill), seed); let ft = 0, v = [0, 0], n = [0, 0], air = [0, 0], sm = 0, last = 0;
  while (!r.done && r.t < 900) { if (C.ready < r.s + 1200) C.extend(r.s + 1200); if (r.s - last > 400) { last = r.s; C.trim(r.s - 220); } const f = r.fire > 0 ? 1 : 0, I = p.input(r); if (skill < 0) { I.gt = null; I.zone = false; if (r.mode === 'ground' && Math.sin(r.t * .9 + seed) > 0) I.jump = false; } r.step(1 / 60, I); ft += f / 60; v[f] += r.speed; n[f]++; for (const e of r.ev) { if (e.t === 'smash') sm++; if (e.t === 'land' && e.real) air[f] = Math.max(air[f], e.at); } r.ev.length = 0; }
  return [r.t, r.s / 1000, r.score, r.fires, ft, n[1] ? v[1] / n[1] * 3.6 : 0, v[0] / n[0] * 3.6, sm, air[0], air[1], r.crashes, +r.out];
}
console.table([-1, 0, 1, 2].map(k => { const L = Array.from({ length: N }, (_, i) => run(k, i + 1)), m = j => +(L.reduce((a, x) => a + x[j], 0) / N).toFixed(1); return { 腕: ['初めて', 'のんびり', 'うまい', '上手'][k + 1], 秒: m(0), 幅: Math.min(...L.map(x => x[0] | 0)) + '〜' + Math.max(...L.map(x => x[0] | 0)), km: m(1), 点: m(2), 炎: m(3), 炎の秒: m(4), '速さ炎': m(5), '速さ暖': m(6), 粉砕: m(7), 滞空暖: m(8), 滞空炎: m(9), 転び: m(10), 終わった: m(11) }; }));

/* 画面なしの自動運転。時間・滞空・転び・得点の分布を見る。使い方：node holy-ride/dev/sim.cjs [v] [dawn|kemono|gake|free] [easy]（easy＝初心者モード。skill -2 は手をはなしたまま） */
const path = require('path'); ['data', 'course', 'ride', 'easy', 'ai'].forEach(f => require(path.join(__dirname, '../js', f + '.js'))); const EASY = process.argv.includes('easy'); process.argv = process.argv.filter(a => a !== 'easy'); const HR = globalThis.HR, C = HR.course, verbose = process.argv[2] === 'v', course = process.argv[verbose ? 3 : 2] || 'dawn'; C.load(course, 5); const FREE = C.L === Infinity;   // free は 6 km まで
function run(ch, skill, seed) {
  const R = HR.rng(seed), r = Object.assign(new HR.Ride(ch), { easy: EASY }), dt = 1 / 60, airs = [], pi = new HR.Pilot(Math.max(0, skill), seed), log = [];
  while (!r.done && r.t < 400 && !(FREE && r.s > 6000)) { if (FREE && C.ready < r.s + 1200) C.extend(r.s + 1200);
    let I = pi.input(r); if (skill === -2) I = { x: 0, y: 0, jump: false, grab: null }; else if (skill < 0) { I = { x: r.mode === 'air' ? R() * 2 - 1 : Math.sin(r.t * 1.3) * .5, y: 0, jump: R() < .5, grab: null }; }   // skill -1＝でたらめな操作
    r.step(dt, I); for (const e of r.ev) { if (e.t === 'land' && e.real) airs.push(r.maxAir); if (verbose && ['score', 'crash', 'land', 'finish', 'rail'].includes(e.t)) log.push(`${r.t.toFixed(1)}s s=${r.s.toFixed(0)} u=${r.u.toFixed(1)} v=${(r.speed * 3.6).toFixed(0)} ${e.t} ${e.name || e.why || ''} ${e.pt || ''} ${e.q || ''} ${e.t === 'land' ? 'vn' + e.vn.toFixed(1) : ''}`); } r.ev.length = 0;
  }
  if (verbose) console.log(log.join('\n')); const q = r.result(); return { ch, skill, seed, time: +r.t.toFixed(0), done: r.done, vmax: +(r.maxV * 3.6).toFixed(0), air: +r.maxAir.toFixed(1), crash: r.crashes, perf: r.perfects, combo: r.maxCombo, total: q.total, rank: q.rank, best: r.best && r.best.name };
}
if (verbose) console.log(run('gatasu', 2, 3)); else console.table([['gatasu', -2], ['gatasu', -1], ['gatasu', 0], ['chinko', 0], ['gatasu', 1], ['chinko', 1], ['gatasu', 2], ['chinko', 2]].flatMap(([c, k]) => [1, 2].map(s => run(c, k, s))));

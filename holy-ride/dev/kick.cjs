/* ジャンプ台と崖から、変な方向へ飛ばないか。全部の台に、いろいろな曲がり方・位置で入って、飛んだ向きと下りた所を見る。使い方：node holy-ride/dev/kick.cjs */
const path = require('path'); ['data', 'course', 'ride'].forEach(f => require(path.join(__dirname, '../js', f + '.js'))); const HR = globalThis.HR, C = HR.course; let ng = 0;
const WAYS = [['まっすぐ', 0, 0], ['ふちの直前に軽く右', 1, .35], ['深く右', 1, .5], ['深く左', -1, .5], ['左に振ってから右', 2, 1]];
for (const id of ['dawn', 'kemono', 'gake']) { C.load(id, 5); const K = C.feat.filter(f => f.t === 'kick' && !f.small || f.cliff); for (const hold of [true, false]) for (const [n, turn, at] of WAYS) {
  let N = 0, out = 0, hit = 0, side = 0, far = 0;
  for (const f of K) for (const du of [0, .6, -.6]) for (const back of [45, 45.11, 45.23]) {   // 出だしを少しずつずらして、ふちの上に来るコマの位置を変える
    const r = new HR.Ride('gatasu'), u0 = f.u + du * Math.min(f.w, 8); r.p = C.pos(f.s - back, u0); r.v = [0, -6, -21]; r.t = 5; let air = 0, ua = 0;
    for (let i = 0; i < 900; i++) {
      const d = f.s - r.s, t = d / r.speed, way = (C.cx(r.s + 12) - C.cx(r.s)) / 12; let x = 0; if (r.mode === 'ground' && !air) x = t > at || !turn ? HR.clamp(((u0 - r.u) * .08 + way - r.head) * 3, -1, 1) : turn === 2 ? (t > .5 ? -1 : 1) : turn;
      r.step(1 / 60, { x, y: 0, jump: r.mode === 'ground' && (hold ? d > 0 : d > 1.5) }); let end = false;
      for (const e of r.ev) { if (e.t === 'air' && Math.abs(d) < 3 && !air) { air = r.t; ua = r.u; } else if (e.t === 'crash') { if (air) hit++; end = true; } else if (e.t === 'land' && air) { if (Math.abs(r.u) > C.w(r.s) + .5) out++; far = Math.max(far, Math.abs(r.u - ua)); end = true; } } r.ev.length = 0;
      if (air && r.mode === 'air' && r.t - air > .32 && r.t - air < .34) { N++; if (Math.abs(Math.atan2(r.v[0], -r.v[2]) - (C.cx(r.s + 10) - C.cx(r.s)) / 10) > .45) side++; } if (end) break;
    }
  }
  const ok = !side && hit <= N * .03 && out <= N * .05; if (!ok) ng++; console.log(ok ? 'OK' : 'NG', id, hold ? '押したまま' : 'はなして', n, `跳んだ ${N}・横を向いた ${side}・道の外 ${out}・ぶつかった ${hit}・横へ最大 ${far.toFixed(1)}m`);
} } console.log(ng ? 'NG ' + ng : '全部 OK'); process.exit(ng ? 1 : 0);

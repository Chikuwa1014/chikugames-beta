/* 足場の道筋の確かめ（node だけで動く。ブラウザ不要）。
   使い方：node nekoparadise/dev/route-check.cjs
   data.js の L.routes の順に、歩きの速さ（走らない）から 1 回のジャンプで次の足場へ渡れるかを、本物の物理（physics.js）で試す。
   元の足場の上で、次の足場にいちばん近い点（縁から 0.25m 内側・壁にめり込まない所）から跳ぶ。空中では、次の足場の上に来たら入力を止めて止まる。 */
const path = require('path'), fs = require('fs'), vm = require('vm');
const dir = path.join(__dirname, '..', 'js');
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
['data.js', 'physics.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx));
const NP = ctx.NP, T = NP.T, L = NP.level;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distRect = (x, z, B) => Math.hypot(x - clamp(x, B.x0, B.x1), z - clamp(z, B.z0, B.z1));
/* この位置・高さに猫が立てるか（ほかの箱の壁に入らない） */
const standable = (x, z, y, except) => !L.cols.some(c => c !== except && c.y1 > y + T.STEP && c.y0 < y + T.H - 0.001 && x + T.R > c.x0 && x - T.R < c.x1 && z + T.R > c.z0 && z - T.R < c.z1);
let bad = 0;
for (const [rn, route] of Object.entries(L.routes)) {
  for (let i = 1; i < route.length; i++) {
    const from = route[i - 1], to = route[i], B = L.names[to];
    const p = NP.newPlayer();
    let best = null, run = 0;
    if (from === 'ground') {
      /* 地面：次の足場から 0.9m 離れた所から、歩いてジャンプ */
      const cxm = (B.x0 + B.x1) / 2, czm = (B.z0 + B.z1) / 2;
      const sides = [[B.x0 - 0.9, czm], [B.x1 + 0.9, czm], [cxm, B.z0 - 0.9], [cxm, B.z1 + 0.9]];
      best = null;
      sides.forEach(([x, z]) => { if (Math.hypot(x, z) < T.ISLAND_R - 0.5 && standable(x, z, 0, null) && (!best || Math.hypot(x, z) < Math.hypot(best.x, best.z))) best = { x, z, y: 0 }; });
      if (to === 'pier') best = { x: B.x0 - 0.9, z: czm, y: 0 };
      run = 0.6;
    } else {
      const A = L.names[from];
      for (let x = A.x0 + 0.25; x <= A.x1 - 0.25 + 1e-9; x += 0.05) for (let z = A.z0 + 0.25; z <= A.z1 - 0.25 + 1e-9; z += 0.05) {
        if (!standable(x, z, A.y1, A)) continue;
        const d = distRect(x, z, B);
        if (!best || d < best.d - 1e-9) best = { x, z, y: A.y1, d };
      }
      if (!best) { const x = (A.x0 + A.x1) / 2, z = (A.z0 + A.z1) / 2; best = { x, z, y: A.y1, d: 9 }; }
    }
    p.x = best.x; p.z = best.z; p.y = best.y; p.grounded = true; p.groundT = 1; p.safe = { x: p.x, y: p.y, z: p.z };
    NP.step(p, { x: 0, z: 0, run: false }, 1 / 60);
    const gx = clamp(p.x, B.x0 + 0.25, B.x1 - 0.25), gz = clamp(p.z, B.z0 + 0.25, B.z1 - 0.25);
    let ix = gx - p.x, iz = gz - p.z, dd = Math.hypot(ix, iz);
    if (dd < 0.02) { ix = (B.x0 + B.x1) / 2 - p.x; iz = (B.z0 + B.z1) / 2 - p.z; dd = Math.hypot(ix, iz) || 1; }
    ix /= dd; iz /= dd;
    let landed = false, t = 0, jumped = false;
    for (let f = 0; f < 60 * 4; f++) {
      let inp = { x: ix, z: iz, run: false };
      if (!jumped && t >= run) { p.jumpBuf = 0.15; jumped = true; }
      if (jumped && !p.grounded) {   // 空中では、次の足場の内側の点へ向けて操作する（その点に着いたら止まる）
        const tx = clamp(p.x, B.x0 + 0.25, B.x1 - 0.25), tz = clamp(p.z, B.z0 + 0.25, B.z1 - 0.25), d = Math.hypot(tx - p.x, tz - p.z);
        if (d > 0.04 && Math.abs(tx - p.x) + Math.abs(tz - p.z) > 0) inp = { x: (tx - p.x) / d, z: (tz - p.z) / d, run: false };
        else if (p.y >= B.y1 - 0.05) inp = { x: 0, z: 0, run: false };
      }
      NP.step(p, inp, 1 / 60); t += 1 / 60;
      if (jumped && t > run + 0.1 && p.grounded && Math.abs(p.y - B.y1) < 0.02 && p.x > B.x0 && p.x < B.x1 && p.z > B.z0 && p.z < B.z1) { landed = true; break; }
      if (p.y < -1) break;
    }
    if (!landed) bad++;
    console.log((landed ? '通った  ' : '通らない') + ' ' + rn + ': ' + from + ' → ' + to + (landed ? '' : '  (始点 ' + best.x.toFixed(2) + ',' + best.z.toFixed(2) + ' 終点 x=' + p.x.toFixed(2) + ' y=' + p.y.toFixed(2) + ' z=' + p.z.toFixed(2) + ')'));
  }
}
console.log(bad ? ('通らない足場 ' + bad + ' か所') : '全部通った');
process.exit(bad ? 1 : 0);

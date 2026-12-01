/* 荒野開拓記（仮） β0.5.0 重い場面（9 区画・建物 370 軒・大通り 100 片・人口 5000・バス・自転車に乗った主人公・歩く姿 60 人）の三角形と計算の重さを、本物のモデルで測る（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/heavy-b050.cjs [--only high|mid|low] [--out 結果の json]
   区切り 0（仮の箱で測った）は claude/測定-b050-0.md。ここ（区切り 4・5）は assets/models/ の本物の GLB で測る：
     β0.4.0 の 260 軒（heavy-b040.cjs と同じ作り）に、都市の建物 110 軒（住宅ビル 31・商業ビル 14・4×4 の浄水場・市場・大きな発電所・高校・車庫 各 11・公園 5・バス停 5。本物の MZ.place）を足して 370 軒。
     大通り 100 片（本物の avenue。視点の近くの 6 片ずつ 2 か所＝車庫つき、ほかは離れた所に 3 本）。バスは本物（js/gfx/bus.js。車庫 3 つ＝画質の台数 Q.buses まで走らせてから測る）。主人公は自転車に乗る（三人称は近く用の自転車と主人公）。
   測るのは描かずに（描画ループを止めて）、三角形・予算の手順のあとの段・都市の仕事の時間。ゲームのコード（js/）は変えない（予算の手順 budgetStep・近くの建物の係 nearTick・バスの係 bus.lodTick もそのまま）。
   視点（主人公の 6m 手前から見る）：A「混んだ所」＝ 40m 以内の建物がいちばん多い所。B「集合住宅の固まり」＝ 集合住宅 30 軒の中心。C「ビルの固まり」＝ 都市の建物 110 軒の中心（A のすぐ東）。
   一人称＝ pitch 0、三人称の高い所＝ pitch 0.5。
   ビルの最遠だけ見えなくなる距離 1.5 倍（farMul。BUILD_MODELS の欄。高・中だけ）は、表の「1.5 倍」＝あり、「1 倍」＝ なし（farMul を 0 にして測る）。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('only', ''), OUTJ = arg('out', '');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const CITY_KEYS = ['tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot', 'park'];

/* ページの中：場面を作る */
const SETUP = ({ CITY_KEYS }) => {
  const s = MZ.state, W = MZ.world, G = MZ.gfx;
  MZ.noSave = true;
  W.engine.stopRenderLoop();   // 測るだけなので描かない
  s.stage = 4; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999999; }); s.tools.bike = 1;
  G.assets.townCheck();   // 町・都市の絵を読みはじめる
  const okAll = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(c => MZ.expand(c[0], c[1]));
  /* β0.4.0 の 260 軒：今の建物 199 軒 ＋ 町の建物（集合住宅をのぞく）31 軒 ＝ 230 軒を格子（5 マスおき）に並べ、集合住宅 30 軒の固まり */
  const olds = ['house', 'bhouse', 'house', 'well', 'field', 'bigfield', 'shop', 'workshop', 'quarry', 'claypit', 'storehouse', 'lumber', 'house', 'bhouse'];
  const towns = [].concat(Array(4).fill('powerplant'), Array(3).fill('school'), Array(7).fill('watertower'), Array(14).fill('farm'), Array(3).fill('mine'));
  const seq = []; for (let i = 0; i < 199; i++) seq.push(olds[i % olds.length]);
  towns.forEach((t, i) => seq.splice(Math.round((i + 0.5) * 230 / towns.length), 0, t));
  let n = 0, k = 0, na = 0, nc = 0;
  const clear = (gx, gz, r) => W.nodes.forEach(nd => { if (Math.abs(nd.gx - gx) <= (r || 3) && Math.abs(nd.gz - gz) <= (r || 3)) W.take(nd.idx, -1); });
  const put = (gx0, gz0, cols, rows, cnt, step) => { for (let r = 0; r < rows && cnt > 0; r++) for (let c = 0; c < cols && cnt > 0; c++) { const gx = gx0 + c * step, gz = gz0 + r * step; clear(gx, gz); if (MZ.place(seq[k++ % seq.length], gx, gz, (r + c) % 4)) { n++; cnt--; } } };
  for (let g = 20; g <= 230; g++) { clear(g, 62, 2); MZ.place('stoneroad', g, 62, 0); }
  for (let g = 20; g <= 100; g++) { clear(80, g, 2); MZ.place('road', 80, g, 0); }
  for (let g = 20; g <= 60; g++) { clear(g, 100, 2); MZ.place('pavedroad', g, 100, 0); }
  put(26, 26, 10, 5, 50, 5); put(130, 30, 10, 6, 60, 5); put(26, 126, 10, 3, 20, 5); put(130, 126, 10, 2, 20, 5);
  put(26, 70, 10, 5, 50, 5); put(130, 150, 10, 3, 30, 5);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) { const gx = 90 + c * 6, gz = 26 + r * 6; clear(gx, gz, 4); if (MZ.place('apartment', gx, gz, (r + c) % 4)) na++; }
  /* 都市の建物 110 軒：混んだ所（β0.4.0 の格子）のすぐ東（全体のマス x 180〜235・z −44〜52）に 7 マスおき（14m）で 8 列 × 14 行のうち 110 か所。
     住宅ビル 31・商業ビル 14・4×4（浄水場・市場・大きな発電所・高校・車庫）55・公園 5・バス停 5 を、位置の割合で等間かくにまぜる */
  const groups = [Array(31).fill('tower'), Array(14).fill('office'), [].concat(...['waterworks', 'market', 'bigpower', 'highschool', 'depot'].map(t => Array(11).fill(t))), Array(5).fill('park'), Array(5).fill('busstop')];
  const tagged = []; groups.forEach(g => g.forEach((x, i) => tagged.push([(i + 0.5) / g.length, x])));
  const city = tagged.sort((a, b) => a[0] - b[0]).map(t => t[1]), cityCount = {};
  for (let i = 0; i < 110; i++) {
    const r = Math.floor(i / 8), c = i % 8, key = city[i], w = MZ.BUILDS[key].w, gx = 180 + c * 7, gz = -44 + r * 7;
    clear(gx + w / 2, gz + w / 2, w / 2 + 1);
    if (MZ.place(key, gx, gz, (r + c) % 4)) { nc++; cityCount[key] = (cityCount[key] || 0) + 1; }
  }
  const nonRoad = () => MZ.town.list().filter(b => !MZ.BUILDS[b.t].road && b.t !== 'hut');
  const posOf = bs => bs.map(b => MZ.town.center(b));
  let pos = posOf(nonRoad()), best = pos[0], bc = -1;
  pos.forEach(p => { const c = pos.filter(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 40).length; if (c > bc) { bc = c; best = p; } });
  const mean = list => { const ps = posOf(list); return [ps.reduce((x, p) => x + p[0], 0) / ps.length, ps.reduce((x, p) => x + p[1], 0) / ps.length]; };
  const ac = mean(MZ.town.list().filter(b => b.t === 'apartment')), cc = mean(MZ.town.list().filter(b => b.t === 'tower' || b.t === 'office'));   // ビルの固まりの中心＝住宅ビル・商業ビルの真ん中
  /* 大通り 100 片：視点 A・C の「前（北＝ +z）」の 6 片と車庫 1 つ（ぶつかる建物はこわして、同じ数を離れた所に建てなおす）＝ 2 か所、ほかは離れた所に 3 本（バスが走る 1 本には車庫もつける）。 */
  const removed = [];
  const strip = (v, name) => {
    const cx = Math.round(v[0] / 2 + 60), cz = Math.round(v[1] / 2 + 60) + 4;   // 視点の前 8m の、大通りの左端のマス
    const x0 = cx - 9, z0 = cz, x1 = cx + 9, z1 = cz + 8;
    MZ.town.list().filter(b => !MZ.BUILDS[b.t].road && b.t !== 'hut').forEach(b => { const g = MZ.town.gpos(b), w = MZ.BUILDS[b.t].w; if (g[0] < x1 + 1 && g[0] + w > x0 && g[1] < z1 + 1 && g[1] + w > z0) { removed.push(b.t); MZ.remove(b.id); } });
    MZ.town.list().filter(b => MZ.BUILDS[b.t].road && b.t !== 'hut').forEach(b => { const g = MZ.town.gpos(b), w = MZ.BUILDS[b.t].w; if (g[0] < x1 + 1 && g[0] + w > x0 && g[1] < z1 + 1 && g[1] + w > z0) MZ.remove(b.id); });
    clear(cx, cz + 4, 12);
    let ok = 0; for (let i = 0; i < 6; i++) if (MZ.place('avenue', x0 + i * 3, z0, 0)) ok++;
    const dep = MZ.place('depot', x0 + 6, z0 + 3, 0), stp = MZ.place('busstop', x0 + 15, z0 + 3, 0);
    return { name, ok, dep, stp };
  };
  const best0 = best.slice(), st = [strip(best0, 'A'), strip(cc, 'C')];
  /* 離れた所：avenue の 3 本（x −110〜、z 200・206・212 の行。1 本 28 片＝計 84 片）と、そのうち 1 本の車庫 */
  let far = 0;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 28; i++) { clear(-110 + i * 3, 200 + row * 6, 3); if (MZ.place('avenue', -110 + i * 3, 200 + row * 6, 0)) far++; }
  clear(-100, 205, 6); MZ.place('depot', -100, 203, 0);
  /* こわした建物をおぎなって、建物（小屋と道をのぞく）をちょうど 370 軒にする（離れた所 x 26〜、z 150〜 に、こわした種類を建てなおす） */
  let re = 0; const spare = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) spare.push([26 + c * 5, 150 + r * 5]);
  const need = 370 - MZ.town.list().filter(b => !MZ.BUILDS[b.t].road && b.t !== 'hut').length;
  for (let i = 0; re < need && i < spare.length; i++) { const t = removed[re % Math.max(1, removed.length)] || 'house', g = spare[i]; clear(g[0], g[1]); if (MZ.place(t === 'depot' || t === 'busstop' ? 'house' : t, g[0], g[1], 0)) re++; }
  s.pop = 5000; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
  const all = MZ.town.list(), bs = all.filter(b => !MZ.BUILDS[b.t].road && b.t !== 'hut');
  const count = {}; bs.forEach(b => { count[b.t] = (count[b.t] || 0) + 1; });
  window.VIEWS = { 混んだ所: best0, 集合住宅の固まり: ac, ビルの固まり: cc };
  const people = MZ.town.pgroups.reduce((x, g) => x + g.n, 0);
  return { n, na, nc, cityCount, buildings: bs.length, avenues: all.filter(b => b.t === 'avenue').length, strips: st, far, removed: removed.length, re, count, okAll: okAll.every(Boolean), land: s.land.length, pop: s.pop, stage: s.stage, people, A: best.map(Math.round), apt: ac.map(Math.round), city: cc.map(Math.round), crowd: bc };
};

/* ページの中：バスを走らせて、いまの画質の台数ぶんを視点の近くに集める（バスの係をそのまま使う：apply で台数を決め、step で走らせ、lodTick で姿を決める） */
const RUN_BUSES = () => {
  const G = MZ.gfx;
  G.bus.rebuild(); G.bus.apply();
  for (let i = 0; i < 1200; i++) G.bus.step(0.1);   // 120 秒走らせる（出る時間がばらけ、バス停で止まる）
  G.bus.lodTick(); G.bus.draw();
  return { count: G.bus.stats().count, depots: G.bus.stats().depots, edges: G.bus.stats().edges };
};

/* ページの中：1 つの画質・1 つの視点で測る。far15 なら、住宅ビル・商業ビルの見えなくなる距離を 1.5 倍（BUILD_MODELS の farMul）にする。主人公は自転車に乗っている */
const MEASURE = ({ q, view, vname, far15 }) => {
  const G = MZ.gfx, s = MZ.state.player, Q = G.Q[q], L = G.looks.state, V = window.VIEWS[vname];
  s.x = V[0]; s.z = V[1] - 6; s.yaw = 0;
  if (view === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }
  MZ.ride(true);
  MZ.player.updateCamera(0.016);
  G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
  L.objs.forEach(o => { o.farMul = far15 ? ((G.BUILD_MODELS[o.key] || {}).farMul || 0) : 0; });
  const tick = () => { G.looks.nearTick(1, true); G.bus.lodTick(); };
  let steps = 0;
  for (let i = 0; i < 60; i++) {
    tick(); G.nodes.flush(); G.grass.layout(s.x, s.z);
    const t = G.tris(); if (t <= Q.trisMax) break;
    G.budgetStep(t); steps++;
  }
  tick(); G.nodes.flush(); G.grass.layout(s.x, s.z);
  const ms = G.scene.meshes, cat = {}, TOWN = /^(apartment|powerplant|school|watertower|farm|mine)_/, CITY = /^(tower|office)_/, OTH = /^(waterworks|market|bigpower|highschool|depot|park|busstop)_/;
  let nearTris = 0, nearN = 0; L.objs.forEach(o => { if (o.nearOn) { nearN++; nearTris += G.looks.nearTrisOf(o.key); } });
  const big = { near: 0, far: 0, xfar: 0, cull: 0 }; L.objs.forEach(o => { if (o.key === 'tower' || o.key === 'office') big[o.nearOn ? 'near' : o.mode]++; });
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i]; if (!m.isEnabled() || !m.isVisible || !m.getTotalIndices || m._masterMesh) continue;
    let lm = m; if (m.sourceMesh && m.sourceMesh.getLODLevels().length) { lm = m.getLOD(G.cam); if (!lm) continue; }
    const nn = lm.getTotalIndices() / 3; if (!nn) continue;
    const t = nn * (m.hasThinInstances ? m.thinInstanceCount : 1), nm = (m.sourceMesh || m).name, im = m.name;
    const c = /^bus_/.test(im) ? 'バス' : /^bike_/.test(im) ? '自転車' : CITY.test(im) ? '住宅・商業ビル' : OTH.test(im) ? '都市のほかの建物' : /^grass/.test(nm) ? '草' : /tree|leaf|wood|stump/i.test(nm) ? '木' : /terrain|mount|fence|out|ground/i.test(nm) ? '地面など' : m.sourceMesh && TOWN.test(m.name) ? '町の建物（6 種）' : m.sourceMesh ? '今の建物' : /person|player|leg|arm|body/.test(nm) ? '人' : 'その他';
    cat[c] = (cat[c] || 0) + Math.round(t);
  }
  const bs = G.budgetState(), bus = G.bus.stats();
  return { tris: G.tris(), limit: Q.trisMax, steps, budget: bs, near: { n: nearN, tris: nearTris, limit: Q.nearTris, max: Q.nearMax }, big, cat, active: MZ.stats().activeMeshes, buses: bus.count, busLook: bus.buses.map(b => b.look).join(',') };
};

/* ページの中：都市の仕事の時間（20 回の平均、ms）。cityWork ＝ 世界の時間 1 秒（人の割り振りをやりなおす）＋ 近くの建物の係 ＋ バスの動き（走らせて姿を選ぶ）＋ 住民の姿の更新 */
const TIMING = () => {
  const G = MZ.gfx, s = MZ.state, avg = (f, n) => { f(); const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t0) / n).toFixed(2); };
  s.timers.migrate = -1e6;
  const out = {};
  out.tick1 = avg(() => { MZ.town.resDirty = true; MZ.tick(1); }, 20);
  out.tickNoDirty = avg(() => { MZ.tick(1); }, 20);
  out.render = avg(() => MZ.town.render(1), 20);
  out.nearTick = avg(() => G.looks.nearTick(1, true), 20);
  out.busStep = avg(() => { G.bus.step(1 / 60); G.bus.draw(); }, 60);
  out.busLod = avg(() => G.bus.lodTick(), 20);
  out.cityWork = avg(() => { MZ.town.resDirty = true; MZ.tick(1); G.looks.nearTick(1, true); G.bus.lodTick(); G.bus.step(1 / 60); G.bus.draw(); MZ.town.render(1); }, 20);
  return out;
};

/* dev/test.cjs 4 が、場面の作り方・測り方を使う（require したときは測らない） */
module.exports = { SETUP, RUN_BUSES, MEASURE, TIMING, CITY_KEYS };
if (require.main === module) (async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 480, height: 300 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('machizukuri-gfx', 'high'); } catch (e) { /* なし */ } });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push('pageerror ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(URL);
  await pg.click('#tbtn .go', { timeout: 90000 });
  await pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
  const loaded = () => pg.waitForFunction(() => { const a = MZ.gfx.assets; return a.done >= a.total; }, null, { timeout: 300000 });
  await loaded();
  const sc = await pg.evaluate(SETUP, { CITY_KEYS });
  console.log('場面', JSON.stringify(sc));
  const res = { scene: sc, rows: [], timing: null, errs };
  const quals = ONLY ? [ONLY] : ['high', 'mid', 'low'];
  for (const q of quals) {
    await pg.evaluate(q => MZ.gfx.setQuality(q), q);
    await loaded();
    await pg.waitForFunction(({ q, K }) => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles, t = ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].concat(K); return t.every(k => g[k] && (q === 'low' ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)) && v.bus && v.bike && (q === 'low' ? v.bus.xfar && v.bike.far : v.bus.near && v.bus.far && v.bus.xfar && v.bike.near && v.bike.far); }, { q, K: CITY_KEYS }, { timeout: 300000 });
    await pg.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    const rb = await pg.evaluate(RUN_BUSES);
    console.log('バス（' + q + '）', JSON.stringify(rb));
    if (q === quals[0] || q === 'mid') { const tm = await pg.evaluate(TIMING); (res.timing = res.timing || {})[q] = tm; console.log('都市の仕事の時間（' + q + '）', JSON.stringify(tm)); }
    for (const far15 of (q === 'low' ? [false] : [false, true])) for (const vname of ['混んだ所', 'ビルの固まり', '集合住宅の固まり']) {
      for (const view of ['一人称', '三人称']) {
        const r = await pg.evaluate(MEASURE, { q, view, vname, far15 });
        const row = { q, vname, view, far15, ...r };
        res.rows.push(row);
        console.log(q, far15 ? '[ビル遠 1.5 倍]' : '', vname, view, 'tris=' + r.tris, '/' + r.limit, 'steps=' + r.steps, JSON.stringify(r.budget), 'near=' + r.near.n + '軒/' + r.near.tris + '（上限 ' + r.near.limit + '・' + r.near.max + '軒）', 'ビル=' + JSON.stringify(r.big), 'バス=' + r.buses + '(' + r.busLook + ')', JSON.stringify(r.cat));
      }
    }
  }
  if (errs.length) console.log('エラー・警告', errs.slice(0, 5));
  if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1));
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

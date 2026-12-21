/* 荒野開拓記（仮） β0.6.3 区切り 4：heavy-b062 の場面に、地下鉄の入口 4・車両基地 1（GLB。車両基地の電車 2 両つき）を足して、重い場面を測りなおす。以下は heavy-b062 の説明：重い場面を、本物の高速道路の部品（β0.6.2 で分かれ道 2・インターチェンジ 2 を足した）で測りなおす（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で、POST に 204 を返す http サーバー（port 8000）を動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/heavy-b063.cjs [--only high|mid|low] [--out 結果の json]
   heavy-b060.cjs の場面（9 区画・370 軒・大都市の建物 85 軒の GLB・人口 2 万・バス・乗合馬車・街の車と高速の車の仮の箱）のうち、「高速道路 30 部品の仮の箱」だけを、
   本物の部品（G.put でまっすぐ 25・曲がり 2・出入口の坂 3・分かれ道 2・インターチェンジ 2 ＋ 柱つき。GLB。柱は部品の出し入れといっしょ）に置きかえる。x 方向に 624m の 1 本の線（z=130。x 10〜634。分かれ道・インターチェンジは視点 x=250 のまわりに集める）。
   視点は heavy-b060 の 8 つ（混んだ所・ビルの固まり・高層ビルの固まり・高速道路の上 × 一人称・三人称の高い所）に、高架の上の一人称（高さ 6m の面の上）・下からの見上げ（高架の下の地面）を足す。
   主人公の 6m 手前から見る（高速道路の上は線の真上＝上の一人称は線の真ん中）。 */
const { chromium } = require('playwright');
const fs = require('fs');
const H5 = require('./heavy-b050.cjs');
const H6 = require('./heavy-b060.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('only', ''), OUTJ = arg('out', '');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';

/* 本物の部品を置く（DUMMY_BUILD のあと。st.objs に入れて、画質を変えるときに片づける） */
const PUT_HWY = () => {
  const G = MZ.gfx, H = MZ.HWY, st = window.__dm, out = { parts: {}, piers: 0, x1: 0 };
  const seq = ['hwyramp']; for (let i = 0; i < 8; i++) seq.push('hwy'); seq.push('hwycurve'); for (let i = 0; i < 4; i++) seq.push('hwy'); seq.push('hwyfork', 'hwyfork', 'hwyic', 'hwyic'); for (let i = 0; i < 4; i++) seq.push('hwy'); seq.push('hwycurve'); for (let i = 0; i < 9; i++) seq.push('hwy'); seq.push('hwyramp', 'hwyramp');
  let cur = 10;
  seq.forEach(k => {
    const r = k === 'hwycurve' ? 0 : 1, len = k === 'hwy' ? 12 : 36, cx = cur + len / 2, cz = 130;
    st.objs.push(G.put(k, cx, cz, r * Math.PI / 2, 0));
    H.piers(k, r).forEach(p => { st.objs.push(G.put(p.k, cx + p.x, cz + p.z, p.ry, 0)); out.piers++; });
    out.parts[k] = (out.parts[k] || 0) + 1; cur += len;
  });
  out.x1 = cur;
  G.looks.state.objs.forEach(o => o.build());
  G.looks.nearTick(1, true);
  return out;
};

/* 地下鉄の入口 4 と車両基地 1：視点（混んだ所・ビルの固まり・高速道路の上）のまわりに置く（G.put。GLB の近く用が使われる距離に入るように、主人公の 6m 手前の視点から 10〜30m） */
const PUT_SUB = () => {
  const G = MZ.gfx, st = window.__dm, out = { ent: 0, depot: 0 };
  [[236, 112], [264, 112], [244, 96], [256, 150]].forEach(p => { st.objs.push(G.put('substation', p[0], p[1], 0, 0)); out.ent++; });
  st.objs.push(G.put('metrodepot', 290, 120, 0, 0)); out.depot++;
  G.looks.state.objs.forEach(o => { if (o.key === 'metrodepot') o.showCars(); });
  G.looks.nearTick(1, true);
  return out;
};

/* heavy-b060 の MEASURE2 を、(1) 高速道路（本物）の分類・(2) 高架の上の一人称（高さ 6m）・下からの見上げの視点を足して使う */
const MEASURE3 = H6.MEASURE2.toString()
  .replace("if (view === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }", "if (view === '一人称') { s.view = 1; s.pitch = 0; } else if (view === '上の一人称') { s.view = 1; s.pitch = 0; MZ.player.baseY = 6; } else if (view === '見上げ') { s.view = 1; s.pitch = -0.45; } else { s.view = 3; s.pitch = 0.5; }")
  .replace("s.z = V[1] - 6;", "s.z = V[1] - (view === '上の一人称' ? 0 : 6);")
  .replace("/^zz_(hwy|curve|ramp)/.test(im) ? '高速道路（仮）'", "/^hwy(curve|ramp|fork|ic)?_/.test(im) ? '高速道路（GLB）' : /^hwypier2?_/.test(im) ? '高速道路の柱（GLB）'")
  .replace("/^(zz_|skyapt|", "/^(zz_|hwy|skyapt|")
  .replace("  MZ.ride(true);", "  MZ.ride(true); if (view !== '上の一人称') MZ.player.baseY = 0;");
const MEASURE = new Function('return ' + MEASURE3)();

module.exports = { PUT_HWY, PUT_SUB, MEASURE3 };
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
  const sc0 = await pg.evaluate(H5.SETUP, { CITY_KEYS: H5.CITY_KEYS });
  console.log('場面（370 軒）', JSON.stringify({ buildings: sc0.buildings, land: sc0.land, avenues: sc0.avenues }));
  const sc = await pg.evaluate(H6.SETUP2, { DUMMY: H6.DUMMY });
  const layout = sc.layout.filter(p => !H6.DUMMY[p.key].hwy);   // 仮の高速道路の箱は置かない（本物に置きかえる）
  console.log('場面（足したあと）', JSON.stringify({ total: sc.total, pop: sc.pop, stage: sc.stage, stable: sc.stable, hstop: sc.hstop, dummy: layout.length }));
  const res = { scene: { sc0: { buildings: sc0.buildings, avenues: sc0.avenues }, total: sc.total, dummy: layout.length }, rows: [], timing: {}, errs };
  const quals = ONLY ? [ONLY] : ['high', 'mid', 'low'];
  const K = H5.CITY_KEYS.concat(['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer']);
  for (const q of quals) {
    await pg.evaluate(q => MZ.gfx.setQuality(q), q);
    await loaded();
    await pg.evaluate(() => { MZ.gfx.under.loadGlb(); });   // 車両基地の電車（遠く用）。駅・車両基地は建てないので、地下の組を自分で読む
    await pg.waitForFunction(({ q, K }) => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles, t = ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine', 'stable', 'horsestop'].concat(K); return t.every(k => g[k] && (q === 'low' ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)) && ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic', 'substation', 'metrodepot'].every(k => g[k] && (q === 'low' ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)) && g.hwypier && g.hwypier2 && (q === 'low' ? g.hwypier.far && g.hwypier2.far : g.hwypier.near && g.hwypier.far && g.hwypier2.near && g.hwypier2.far) && (q === 'low' || MZ.gfx.under.glb.carFar) && v.bus && v.bike && (q === 'low' ? v.bus.xfar && v.bike.far : v.bus.near && v.bus.far && v.bus.xfar && v.bike.near && v.bike.far); }, { q, K }, { timeout: 400000 });
    await pg.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    const db = await pg.evaluate(H6.DUMMY_BUILD, { q, DUMMY: H6.DUMMY, PILLAR: H6.PILLAR, HWYFAR: 1, layout });
    const hp = await pg.evaluate(PUT_HWY);
    const hs = await pg.evaluate(PUT_SUB); console.log('地下鉄の物（' + q + '）', JSON.stringify(hs));
    console.log('仮の物（' + q + '）', JSON.stringify(db), '本物の高速道路', JSON.stringify(hp));
    const rb = await pg.evaluate(H6.RUN_VEH);
    console.log('バス・乗合馬車（' + q + '）', JSON.stringify(rb));
    const tm = await pg.evaluate(H6.TIMING2); res.timing[q] = tm; console.log('街の仕事の時間（' + q + '）', JSON.stringify(tm));
    const jobs = []; ['混んだ所', 'ビルの固まり', '高層ビルの固まり', '高速道路の上'].forEach(v => ['一人称', '三人称'].forEach(w => jobs.push([v, w]))); jobs.push(['高速道路の上', '上の一人称'], ['高速道路の上', '見上げ']);
    for (const [vname, view] of jobs) {
      const r = await pg.evaluate(MEASURE, { q, view, vname });
      res.rows.push({ q, vname, view, ...r });
      console.log(q, vname, view, 'tris=' + r.tris, '/' + r.limit, (100 * r.tris / r.limit).toFixed(1) + '%', '手順の前=' + (100 * r.pre / r.limit).toFixed(1) + '%', 'steps=' + r.steps, JSON.stringify(r.budget), 'near=' + r.near.n + '軒/' + r.near.tris, 'バス=' + r.buses + '・馬車=' + r.omnis, JSON.stringify(r.cat));
    }
  }
  if (errs.length) console.log('エラー・警告', errs.slice(0, 5));
  if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1));
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

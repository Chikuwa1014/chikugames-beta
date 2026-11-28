/* 荒野開拓記（仮） β0.4.0 区切り 3：重い場面（9 区画・建物 260 軒・人口 1000）の三角形と計算の重さを測る（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/heavy-b040.cjs [--only high|mid|low] [--out 結果の json]
   区切り 0 は仮の集合住宅（箱）だった。ここは本物のモデルを使う：260 軒のうち 集合住宅 30・発電所 4・学校 3・給水塔 7・農場 14・鉱山 3 と、今の建物 199 軒（β0.3.0 の重い場面と同じ作り方の格子）。
   ゲームのコード（js/）は変えない（予算の手順 budgetStep・近くの建物の係 nearTick もそのまま）。測るのは描かずに（描画ループを止めて）、三角形・予算の手順のあとの段・町の仕事の時間。
   視点（主人公の 6m 手前から見る）：A「混んだ所」＝ 40m 以内の建物がいちばん多い所。B「集合住宅の固まり」＝ 集合住宅 30 軒の中心。
   一人称＝ pitch 0、三人称の高い所＝ pitch 0.5。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('only', ''), OUTJ = arg('out', '');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';

/* ページの中：重い場面を作る */
const SETUP = () => {
  const s = MZ.state, W = MZ.world;
  MZ.noSave = true;
  W.engine.stopRenderLoop();   // 測るだけなので描かない
  s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999999; });
  MZ.gfx.assets.townCheck();   // 町の絵を読みはじめる（段階が村以上）
  const okAll = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(c => MZ.expand(c[0], c[1]));
  /* 今の建物 199 軒 ＋ 町の建物（集合住宅をのぞく）31 軒 ＝ 230 軒を、格子（5 マスおき）に並べる。町の建物は等間かくにまぜる */
  const olds = ['house', 'bhouse', 'house', 'well', 'field', 'bigfield', 'shop', 'workshop', 'quarry', 'claypit', 'storehouse', 'lumber', 'house', 'bhouse'];
  const towns = [].concat(Array(4).fill('powerplant'), Array(3).fill('school'), Array(7).fill('watertower'), Array(14).fill('farm'), Array(3).fill('mine'));
  const seq = []; for (let i = 0; i < 199; i++) seq.push(olds[i % olds.length]);
  towns.forEach((t, i) => seq.splice(Math.round((i + 0.5) * 230 / towns.length), 0, t));
  let n = 0, k = 0, na = 0;
  const clear = (gx, gz, r) => W.nodes.forEach(nd => { if (Math.abs(nd.gx - gx) <= (r || 3) && Math.abs(nd.gz - gz) <= (r || 3)) W.take(nd.idx, -1); });
  const put = (gx0, gz0, cols, rows, cnt, step) => { for (let r = 0; r < rows && cnt > 0; r++) for (let c = 0; c < cols && cnt > 0; c++) { const gx = gx0 + c * step, gz = gz0 + r * step; clear(gx, gz); if (MZ.place(seq[k++ % seq.length], gx, gz, (r + c) % 4)) { n++; cnt--; } } };
  for (let g = 20; g <= 230; g++) { clear(g, 62, 2); MZ.place('stoneroad', g, 62, 0); }
  for (let g = 20; g <= 100; g++) { clear(80, g, 2); MZ.place('road', 80, g, 0); }
  for (let g = 20; g <= 60; g++) { clear(g, 100, 2); MZ.place('pavedroad', g, 100, 0); }
  put(26, 26, 10, 5, 50, 5); put(130, 30, 10, 6, 60, 5); put(26, 126, 10, 3, 20, 5); put(130, 126, 10, 2, 20, 5);
  put(26, 70, 10, 5, 50, 5); put(130, 150, 10, 3, 30, 5);
  /* 集合住宅：6 列 × 5 行（12m おき）の固まり。いちばん混んだ所になる */
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) { const gx = 90 + c * 6, gz = 26 + r * 6; clear(gx, gz, 4); if (MZ.place('apartment', gx, gz, (r + c) % 4)) na++; }
  s.pop = 1000; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
  const all = MZ.town.list(), bs = all.filter(b => b.t !== 'road' && b.t !== 'stoneroad' && b.t !== 'pavedroad'), pos = bs.map(b => MZ.town.center(b));
  const count = {}; bs.forEach(b => { count[b.t] = (count[b.t] || 0) + 1; });
  let best = pos[0], bc = -1; pos.forEach(p => { const c = pos.filter(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 40).length; if (c > bc) { bc = c; best = p; } });
  const aps = all.filter(b => b.t === 'apartment').map(b => MZ.town.center(b)), ac = [aps.reduce((x, p) => x + p[0], 0) / aps.length, aps.reduce((x, p) => x + p[1], 0) / aps.length];
  window.VIEWS = { 混んだ所: best, 集合住宅の固まり: ac };
  const people = MZ.town.pgroups.reduce((x, g) => x + g.n, 0);
  return { n, na, buildings: bs.length, count, okAll: okAll.every(Boolean), land: s.land.length, pop: s.pop, people, best: best.map(Math.round), apt: ac.map(Math.round), crowd: bc };
};

/* ページの中：1 つの画質・1 つの視点で測る */
const MEASURE = ({ q, view, vname }) => {
  const G = MZ.gfx, s = MZ.state.player, Q = G.Q[q], L = G.looks.state, V = window.VIEWS[vname];
  s.x = V[0]; s.z = V[1] - 6; s.yaw = 0;
  if (view === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }
  MZ.player.updateCamera(0.016);
  G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
  let steps = 0;
  for (let i = 0; i < 60; i++) {
    G.looks.nearTick(1, true); G.nodes.flush(); G.grass.layout(s.x, s.z);
    const t = G.tris(); if (t <= Q.trisMax) break;
    G.budgetStep(t); steps++;
  }
  G.looks.nearTick(1, true); G.nodes.flush(); G.grass.layout(s.x, s.z);
  const ms = G.scene.meshes, cat = {}, TOWN = /^(apartment|powerplant|school|watertower|farm|mine)_/;
  let nearTris = 0, nearN = 0; L.objs.forEach(o => { if (o.nearOn) { nearN++; nearTris += G.looks.nearTrisOf(o.key); } });
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i]; if (!m.isEnabled() || !m.isVisible || !m.getTotalIndices || m._masterMesh) continue;
    let lm = m; if (m.sourceMesh && m.sourceMesh.getLODLevels().length) { lm = m.getLOD(G.cam); if (!lm) continue; }
    const nn = lm.getTotalIndices() / 3; if (!nn) continue;
    const t = nn * (m.hasThinInstances ? m.thinInstanceCount : 1), nm = (m.sourceMesh || m).name;
    const c = /^grass/.test(nm) ? '草' : /tree|leaf|wood|stump/i.test(nm) ? '木' : /terrain|mount|fence|out|ground/i.test(nm) ? '地面など' : m.sourceMesh && TOWN.test(m.name) ? '町の建物（6 種）' : m.sourceMesh ? '今の建物' : /person|player|leg|arm|body/.test(nm) ? '人' : 'その他';
    cat[c] = (cat[c] || 0) + Math.round(t);
  }
  const st = MZ.stats(), bs = G.budgetState();
  return { tris: G.tris(), limit: Q.trisMax, steps, budget: bs, near: { n: nearN, tris: nearTris, limit: Q.nearTris, max: Q.nearMax }, cat, active: st.activeMeshes };
};

/* ページの中：町の仕事の時間（20 回の平均、ms） */
const TIMING = () => {
  const G = MZ.gfx, s = MZ.state, avg = (f, n) => { f(); const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t0) / n).toFixed(2); };
  s.timers.migrate = -1e6;
  const out = {};
  out.tick1 = avg(() => { MZ.town.resDirty = true; MZ.tick(1); }, 20);
  out.tickNoDirty = avg(() => { MZ.tick(1); }, 20);
  out.render = avg(() => MZ.town.render(1), 20);
  out.nearTick = avg(() => G.looks.nearTick(1, true), 20);
  return out;
};

(async () => {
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
  const sc = await pg.evaluate(SETUP);
  console.log('場面', JSON.stringify(sc));
  const res = { scene: sc, rows: [], timing: null, errs };
  const quals = ONLY ? [ONLY] : ['high', 'mid', 'low'];
  for (const q of quals) {
    await pg.evaluate(q => MZ.gfx.setQuality(q), q);
    await loaded();
    await pg.waitForFunction(q => { const g = MZ.gfx.looks.state.glb; return ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].every(k => g[k] && (q === 'low' ? g[k].xfar : g[k].near && g[k].far)); }, q, { timeout: 300000 });
    await pg.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    if (!res.timing) { res.timing = await pg.evaluate(TIMING); console.log('町の仕事の時間（' + q + '）', JSON.stringify(res.timing)); }
    for (const vname of ['混んだ所', '集合住宅の固まり']) for (const view of ['一人称', '三人称']) {
      const r = await pg.evaluate(MEASURE, { q, view, vname });
      const row = { q, vname, view, ...r };
      res.rows.push(row);
      console.log(q, vname, view, 'tris=' + r.tris, '/' + r.limit, 'steps=' + r.steps, JSON.stringify(r.budget), 'near=' + r.near.n + '軒/' + r.near.tris + '（上限 ' + r.near.limit + '・' + r.near.max + '軒）', JSON.stringify(r.cat));
    }
  }
  if (errs.length) console.log('エラー・警告', errs.slice(0, 5));
  if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1));
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

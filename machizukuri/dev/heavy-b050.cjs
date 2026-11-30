/* 荒野開拓記（仮） β0.5.0 区切り 0：重い場面（9 区画・建物 370 軒・人口 5000・バス・歩く姿 60 人）の三角形と計算の重さを測る（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/heavy-b050.cjs [--only high|mid|low] [--out 結果の json]
   β0.4.0 の 260 軒の場面（heavy-b040.cjs と同じ作り）に、都市の建物 110 軒（仮の形）を足す：
     住宅ビル 31（6×6・高さ 32m・近く用 3 万三角形／遠く用 1,200／最遠 150）・商業ビル 14（4×4・22m・2.5 万／1,000／150）・
     ほか 4×4 が 65（浄水場・市場・大きな発電所・高校・車庫の代わり。高さ 8m・2 万／800／300）。
     仮の建物は、細かく割った箱（前の面だけ格子に割って三角形の数を合わせる）。dev の中で MZ.BUILDS・MZ.models・G.BUILD_MODELS・looks の GLB の表（looks.state.glb）に一時的に足す
     （名前は xb_ から。GLB は取りに行かず、画質を変えるたびに作り直して入れる）。
     仮のバスは、箱 1 万三角形を、画質の上限の台数（高 8・中 4・低 2）だけ置く（動かさない）。
   ゲームのコード（js/）は変えない（予算の手順 budgetStep・近くの建物の係 nearTick もそのまま）。測るのは描かずに（描画ループを止めて）、三角形・予算の手順のあとの段・町の仕事の時間。
   視点（主人公の 6m 手前から見る）：A「混んだ所」＝ 40m 以内の建物がいちばん多い所。B「集合住宅の固まり」＝ 集合住宅 30 軒の中心。C「ビルの固まり」＝ 都市の建物 110 軒の中心（A のすぐ東）。
   一人称＝ pitch 0、三人称の高い所＝ pitch 0.5。
   「ビルの最遠だけ見えなくなる距離 1.5 倍」（far15）：住宅ビル・商業ビルだけ、建物の見えなくなる距離（bldFar）の 1.5 倍まで最遠で描く（nearTick のあとに直す。ゲームのコードは変えない）。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('only', ''), OUTJ = arg('out', '');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';

/* 仮の都市の建物：w＝マス、h＝高さ m、t＝[近く用, 遠く用, 最遠] の三角形、lod＝近く用に切りかえる距離 */
const MODELS = {
  xb_tower:  { w: 6, h: 32, t: [30000, 1200, 150], lod: 40, add: { home: 120 } },
  xb_office: { w: 4, h: 22, t: [25000, 1000, 150], lod: 36, add: { shop: 300 } },
  xb_water:  { w: 4, h: 8, t: [20000, 800, 300], lod: 36, add: { water: 600 } },
  xb_market: { w: 4, h: 8, t: [20000, 800, 300], lod: 36, add: { food: 500 } },
  xb_power:  { w: 4, h: 8, t: [20000, 800, 300], lod: 36, add: { power: 1000 } },
  xb_school: { w: 4, h: 8, t: [20000, 800, 300], lod: 36, add: { school: 600 } },
  xb_garage: { w: 4, h: 8, t: [20000, 800, 300], lod: 36, add: {} }
};
const BUS_TRIS = 10000;

/* ページの中：仮の建物の表を足す（MZ.BUILDS・MZ.models・BUILD_MODELS）。GLB の取りに行きは止める */
const DEFINE = ({ MODELS }) => {
  const G = MZ.gfx, A = G.assets, B = BABYLON;
  const om = A.model;
  A.model = (n, o) => /^xb_/.test(n) ? Promise.reject(new Error('dev')) : om.call(A, n, o);
  Object.keys(MODELS).forEach(k => {
    const M = MODELS[k];
    MZ.BUILDS[k] = Object.assign({ name: k, w: M.w, solid: true, cost: {}, stage: 0 }, M.add);
    G.BUILD_MODELS[k] = { near: k + '_near', far: k + '_far', xfar: k + '_xfar', fix: {}, lod: M.lod };
    MZ.models[k] = () => { const m = B.MeshBuilder.CreateBox('', { width: M.w * 2, height: M.h, depth: M.w * 2 }, MZ.world.scene); m.position.y = M.h / 2; m.bakeCurrentTransformIntoVertices(); m.material = MZ.modelMat; m.setEnabled(false); return m; };
  });
};

/* ページの中：細かく割った箱を作る（前の面だけ a×b の格子。三角形は 10 + 2ab）。足もとが y=0、中心が原点 */
const MAKE = () => {
  const B = BABYLON, S = MZ.world.scene;
  let mat = S.getMaterialByName('xb_mat');
  if (!mat) { mat = new B.StandardMaterial('xb_mat', S); mat.diffuseColor = new B.Color3(0.6, 0.6, 0.62); mat.specularColor = new B.Color3(0, 0, 0); mat.backFaceCulling = false; }
  window.XB_MAKE = (name, W, H, D, tris) => {
    const k = Math.max(1, Math.round((tris - 10) / 2)), a = Math.max(1, Math.round(Math.sqrt(k))), b = Math.max(1, Math.round(k / a));
    const pos = [], idx = [];
    const quad = (o, u, v, nu, nv) => {
      const base = pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(o[0] + u[0] * i / nu + v[0] * j / nv, o[1] + u[1] * i / nu + v[1] * j / nv, o[2] + u[2] * i / nu + v[2] * j / nv);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i; idx.push(p, p + 1, p + nu + 1, p + 1, p + nu + 2, p + nu + 1); }
    };
    const x0 = -W / 2, z0 = -D / 2;
    quad([x0, 0, z0], [W, 0, 0], [0, H, 0], a, b);        // 前（細かく割る）
    quad([x0, 0, -z0], [W, 0, 0], [0, H, 0], 1, 1);       // 後ろ
    quad([x0, 0, z0], [0, 0, D], [0, H, 0], 1, 1);        // 左
    quad([-x0, 0, z0], [0, 0, D], [0, H, 0], 1, 1);       // 右
    quad([x0, H, z0], [W, 0, 0], [0, 0, D], 1, 1);        // 上
    quad([x0, 0, z0], [W, 0, 0], [0, 0, D], 1, 1);        // 下
    const m = new B.Mesh(name, S), vd = new B.VertexData(), nr = [];
    vd.positions = pos; vd.indices = idx; B.VertexData.ComputeNormals(pos, idx, nr); vd.normals = nr; vd.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.receiveShadows = true; m.setEnabled(false); m.refreshBoundingInfo();
    return m;
  };
};

/* ページの中：仮の建物の姿（近く用・遠く用・最遠）を、いまの画質に合わせて作って looks の表に入れる。低は近く用なし */
const INJECT = ({ MODELS, q }) => {
  const G = MZ.gfx, L = G.looks.state;
  Object.keys(MODELS).forEach(k => {
    const M = MODELS[k], g = L.glb[k] = L.glb[k] || { near: null, far: null, xfar: null };
    ['near', 'far', 'xfar'].forEach((s, i) => {
      if (s === 'near' && q === 'low') { if (g.near) { g.near.forEach(m => m.dispose()); g.near = null; } return; }
      if (g[s] && g[s].length && !g[s][0].isDisposed()) return;
      g[s] = [window.XB_MAKE(k + '_' + s, M.w * 2, M.h, M.w * 2, M.t[i])];
    });
  });
  G.repose();
};

/* ページの中：場面を作る */
const SETUP = ({ MODELS }) => {
  const s = MZ.state, W = MZ.world;
  MZ.noSave = true;
  W.engine.stopRenderLoop();   // 測るだけなので描かない
  s.stage = 4; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999999; });
  MZ.gfx.assets.townCheck();   // 町の絵を読みはじめる（段階が村以上）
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
  /* 都市の建物 110 軒：混んだ所（β0.4.0 の格子）のすぐ東（全体のマス x 180〜235・z −44〜52）に 7 マスおき（14m）で 8 列 × 14 行のうち 110 か所。いちばん混んだ所に立つと、ビルの最遠も近くにある（いちばん重い所）。住宅ビル 31・商業ビル 14・ほか 4×4 が 65 を等間かくにまぜる */
  const mix = [].concat(Array(31).fill('xb_tower'), Array(14).fill('xb_office'));
  const others = ['xb_water', 'xb_market', 'xb_power', 'xb_school', 'xb_garage'];
  for (let i = 0; i < 65; i++) mix.push(others[i % 5]);
  /* 等間かくにまぜる：種類ごとの並びを、位置の割合で並べかえる */
  const groups = [mix.slice(0, 31), mix.slice(31, 45), mix.slice(45)], city = [];
  const tagged = []; groups.forEach(g => g.forEach((x, i) => tagged.push([(i + 0.5) / g.length, x])));
  tagged.sort((a, b) => a[0] - b[0]).forEach(t => city.push(t[1]));
  const cityCount = {};
  for (let i = 0; i < 110; i++) {
    const r = Math.floor(i / 8), c = i % 8, key = city[i], w = MZ.BUILDS[key].w, gx = 180 + c * 7, gz = -44 + r * 7;
    clear(gx + w / 2, gz + w / 2, w / 2 + 1);
    if (MZ.place(key, gx, gz, (r + c) % 4)) { nc++; cityCount[key] = (cityCount[key] || 0) + 1; }
  }
  s.pop = 5000; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
  const all = MZ.town.list(), bs = all.filter(b => b.t !== 'road' && b.t !== 'stoneroad' && b.t !== 'pavedroad'), pos = bs.map(b => MZ.town.center(b));
  const count = {}; bs.forEach(b => { count[b.t] = (count[b.t] || 0) + 1; });
  let best = pos[0], bc = -1; pos.forEach(p => { const c = pos.filter(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 40).length; if (c > bc) { bc = c; best = p; } });
  const mean = list => { const ps = list.map(b => MZ.town.center(b)); return [ps.reduce((x, p) => x + p[0], 0) / ps.length, ps.reduce((x, p) => x + p[1], 0) / ps.length]; };
  const ac = mean(all.filter(b => b.t === 'apartment')), cc = mean(all.filter(b => /^xb_/.test(b.t)));
  window.VIEWS = { 混んだ所: best, 集合住宅の固まり: ac, ビルの固まり: cc };
  const people = MZ.town.pgroups.reduce((x, g) => x + g.n, 0);
  return { n, na, nc, cityCount, buildings: bs.length, count, okAll: okAll.every(Boolean), land: s.land.length, pop: s.pop, stage: s.stage, people, best: best.map(Math.round), apt: ac.map(Math.round), city: cc.map(Math.round), crowd: bc };
};

/* ページの中：仮のバスを、画質の上限の台数だけ置く（動かさない）。1 台 1 万三角形の箱 */
const BUSES = ({ q, V, BUS_TRIS }) => {
  const G = MZ.gfx, S = MZ.world.scene, N = { high: 8, mid: 4, low: 2 }[q];
  (window.XB_BUSES || []).forEach(m => m.dispose()); window.XB_BUSES = [];
  let src = S.getMeshByName('xb_bus_src');
  if (!src) src = window.XB_MAKE('xb_bus_src', 2.5, 3, 10, BUS_TRIS);
  for (let i = 0; i < N; i++) { const m = src.createInstance('xb_bus_' + i); m.position.set(V[0] - 18 + i * 5, 0, V[1] + 14 + (i % 2) * 6); m.rotation.y = i % 2 ? Math.PI / 2 : 0; m.isPickable = false; window.XB_BUSES.push(m); }
  return N;
};

/* ページの中：1 つの画質・1 つの視点で測る。far15 なら、住宅ビル・商業ビルだけ見えなくなる距離を 1.5 倍にする */
const MEASURE = ({ q, view, vname, far15 }) => {
  const G = MZ.gfx, s = MZ.state.player, Q = G.Q[q], L = G.looks.state, V = window.VIEWS[vname];
  s.x = V[0]; s.z = V[1] - 6; s.yaw = 0;
  if (view === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }
  MZ.player.updateCamera(0.016);
  G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
  const BIG = { xb_tower: 1, xb_office: 1 };
  /* nearTick のあとに、ビルだけ見えなくなる距離を直す：bldFar〜1.5 倍は最遠で描く */
  const tick = () => {
    G.looks.nearTick(1, true);
    if (!far15) return;
    L.objs.forEach(o => {
      if (!BIG[o.key] || !o.inst.length) return;
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      if (d > Q.bldFar * 1.5) o.setMode('cull'); else if (d > Q.bldFar && !o.nearOn) o.setMode('xfar');
    });
  };
  let steps = 0;
  for (let i = 0; i < 60; i++) {
    tick(); G.nodes.flush(); G.grass.layout(s.x, s.z);
    const t = G.tris(); if (t <= Q.trisMax) break;
    G.budgetStep(t); steps++;
  }
  tick(); G.nodes.flush(); G.grass.layout(s.x, s.z);
  const ms = G.scene.meshes, cat = {}, TOWN = /^(apartment|powerplant|school|watertower|farm|mine)_/, CITY = /^xb_(tower|office)/, OTH = /^xb_(water|market|power|school|garage)/;
  let nearTris = 0, nearN = 0; L.objs.forEach(o => { if (o.nearOn) { nearN++; nearTris += G.looks.nearTrisOf(o.key); } });
  const bigCount = { near: 0, far: 0, xfar: 0, cull: 0 }; L.objs.forEach(o => { if (BIG[o.key]) bigCount[o.nearOn ? 'near' : o.mode]++; });
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i]; if (!m.isEnabled() || !m.isVisible || !m.getTotalIndices || m._masterMesh) continue;
    let lm = m; if (m.sourceMesh && m.sourceMesh.getLODLevels().length) { lm = m.getLOD(G.cam); if (!lm) continue; }
    const nn = lm.getTotalIndices() / 3; if (!nn) continue;
    const t = nn * (m.hasThinInstances ? m.thinInstanceCount : 1), nm = (m.sourceMesh || m).name, im = m.name;
    const c = /^xb_bus/.test(im) ? 'バス（仮）' : CITY.test(im) ? '住宅・商業ビル' : OTH.test(im) ? '都市のほかの建物' : /^grass/.test(nm) ? '草' : /tree|leaf|wood|stump/i.test(nm) ? '木' : /terrain|mount|fence|out|ground/i.test(nm) ? '地面など' : m.sourceMesh && TOWN.test(m.name) ? '町の建物（6 種）' : m.sourceMesh ? '今の建物' : /person|player|leg|arm|body/.test(nm) ? '人' : 'その他';
    cat[c] = (cat[c] || 0) + Math.round(t);
  }
  const st = MZ.stats(), bs = G.budgetState();
  return { tris: G.tris(), limit: Q.trisMax, steps, budget: bs, near: { n: nearN, tris: nearTris, limit: Q.nearTris, max: Q.nearMax }, big: bigCount, cat, active: st.activeMeshes };
};

/* ページの中：都市の仕事の時間（20 回の平均、ms） */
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
  await pg.evaluate(MAKE);
  await pg.evaluate(DEFINE, { MODELS });
  await pg.evaluate(INJECT, { MODELS, q: 'high' });
  const sc = await pg.evaluate(SETUP, { MODELS });
  console.log('場面', JSON.stringify(sc));
  const res = { scene: sc, rows: [], timing: null, errs };
  const quals = ONLY ? [ONLY] : ['high', 'mid', 'low'];
  for (const q of quals) {
    await pg.evaluate(q => MZ.gfx.setQuality(q), q);
    await loaded();
    await pg.waitForFunction(q => { const g = MZ.gfx.looks.state.glb; return ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].every(k => g[k] && (q === 'low' ? g[k].xfar : g[k].near && g[k].far)); }, q, { timeout: 300000 });
    await pg.evaluate(INJECT, { MODELS, q });
    await pg.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    if (!res.timing) { res.timing = await pg.evaluate(TIMING); console.log('都市の仕事の時間（' + q + '）', JSON.stringify(res.timing)); }
    for (const far15 of [false, true]) for (const vname of ['混んだ所', 'ビルの固まり', '集合住宅の固まり']) {
      const nb = await pg.evaluate(BUSES, { q, V: await pg.evaluate(v => window.VIEWS[v], vname), BUS_TRIS });
      for (const view of ['一人称', '三人称']) {
        const r = await pg.evaluate(MEASURE, { q, view, vname, far15 });
        const row = { q, vname, view, far15, buses: nb, ...r };
        res.rows.push(row);
        console.log(q, far15 ? '[ビル遠 1.5 倍]' : '', vname, view, 'tris=' + r.tris, '/' + r.limit, 'steps=' + r.steps, JSON.stringify(r.budget), 'near=' + r.near.n + '軒/' + r.near.tris + '（上限 ' + r.near.limit + '・' + r.near.max + '軒）', 'ビル=' + JSON.stringify(r.big), JSON.stringify(r.cat));
      }
    }
  }
  if (errs.length) console.log('エラー・警告', errs.slice(0, 5));
  if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1));
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

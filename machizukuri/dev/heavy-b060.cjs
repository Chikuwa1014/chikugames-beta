/* 荒野開拓記（仮） β0.6.0 区切り 0：3 つの版（β0.6.0〜β0.6.2）の終わりの重い場面を、仮の物で先に測る（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で、POST に 204 を返す http サーバー（port 8000）を動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/heavy-b060.cjs [--only high|mid|low] [--out 結果の json] [--hwyfar 2]
   区切り 4（2026-12-20）：大都市の建物 8 種は仮の箱をやめて、本物の GLB（高・中は近く用・遠く用・最遠、低は最遠）。高速道路・車（街の車と高速の車）は仮の物のまま（β0.6.1・0.6.2 用）。
   場面（ゲームのコード js/ は変えない。仮の物は dev の中で足す）：
     ・9 区画すべて・今の 370 軒（heavy-b050.cjs の SETUP をそのまま使う。本物の GLB・大通り・バス）
     ・大都市の建物 85 軒（区切り 4 から本物の GLB。以前は仮の箱）：高層マンション 8×8＝22・高層オフィス 6×6＝18（合わせて 40）、6×6・8×8 の設備 30（浄水センター 8・物流センター 8・ガス発電所 8・大学 6）、4×4 の立体駐車場 8・販売店 7（15）。
       三角形は要件 6 章の表（近く用・遠く用・最遠）。高層 2 種は最遠 120 で、見えなくなる距離は高・中で 2 倍（farMul 2。低は 1）
     ・高速道路 30 部品（仮の箱。まっすぐ 22・大きな曲がり 4・出入口 4）。表の三角形（5,000／400／60、12,000／1,000／150、8,000／700／100）。柱は部品とは別に数える（1 本 24 三角形を最遠まで）。見えなくなる距離は建物と同じ（--hwyfar で倍率）
     ・人口 2 万（歩く姿は今の上限 60 人のまま）・バス・乗合馬車（本物。厩舎 1・停留所 1 を足す）
     ・街の車と高速の車（仮の箱・画質の上限まで：高 16＋16・中 8＋8・低 3＋4）。近い 2 台だけ近く用（8,000）、ほかは遠く用 600（低は最遠 100）。全部が主人公の 45m 以内にいる最悪の置き方
   仮の物は looks.put（近くの建物の係 nearTick がそのまま切りかえる）。MZ.BUILDS・G.BUILD_MODELS・looks.state.glb に一時的に足し、GLB は取りに行かない。画質を変えるたびに作り直す。
   測るのは描かずに（描画ループを止めて）、三角形・予算の手順のあとの段・街の仕事の時間（cityWork 相当）。
   視点（主人公の 6m 手前から見る）：A 混んだ所（今の 370 軒の格子）・C 都市の建物 110 軒の固まり・D 高層ビルの固まり（大都市の建物 85 軒の真ん中）・H 高速道路の上（部品の真上）。一人称＝ pitch 0、三人称の高い所＝ pitch 0.5 */
const { chromium } = require('playwright');
const fs = require('fs');
const H5 = require('./heavy-b050.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('only', ''), OUTJ = arg('out', ''), HWYFAR = +arg('hwyfar', 1);
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';

/* 仮の物の表（種類 → 軒数・マス・近く用／遠く用／最遠の三角形・高さ m）。要件 6 章の表 */
const DUMMY = {
  zz_hrise: { real: 'skyapt', n: 22, w: 8, near: 35000, far: 1200, xfar: 120, h: 80, farMul: 2, name: '高層マンション' },
  zz_hoffice: { real: 'skyoffice', n: 18, w: 6, near: 30000, far: 1000, xfar: 120, h: 70, farMul: 2, name: '高層オフィス' },
  zz_water: { real: 'waterplant', n: 8, w: 6, near: 25000, far: 1000, xfar: 300, h: 14, name: '浄水センター' },
  zz_logi: { real: 'logistics', n: 8, w: 6, near: 25000, far: 1000, xfar: 300, h: 14, name: '物流センター' },
  zz_gas: { real: 'gasplant', n: 8, w: 6, near: 25000, far: 1000, xfar: 300, h: 20, name: 'ガス発電所' },
  zz_univ: { real: 'university', n: 6, w: 8, near: 30000, far: 1200, xfar: 300, h: 24, name: '大学' },
  zz_park: { real: 'parking', n: 8, w: 4, near: 15000, far: 600, xfar: 200, h: 14, name: '立体駐車場' },
  zz_dealer: { real: 'dealer', n: 7, w: 4, near: 15000, far: 600, xfar: 200, h: 8, name: '自動車の販売店' },
  zz_hwy: { n: 22, w: 6, near: 5000, far: 400, xfar: 60, h: 6, hwy: true, name: '高速道路（まっすぐ）' },
  zz_curve: { n: 4, w: 18, near: 12000, far: 1000, xfar: 150, h: 6, hwy: true, name: '高速道路（曲がり）' },
  zz_ramp: { n: 4, w: 6, near: 8000, far: 700, xfar: 100, h: 6, hwy: true, name: '出入口' }
};
const PILLAR = 24;   // 柱 1 本の三角形（部品とは別に数える。高速道路の部品 1 つに 1 本、最遠まで見える）

/* ページの中：大都市の建物・高速道路・車を足す（SETUP のあと。画質ごとに作り直すので、いまの画質 q で作る） */
const DUMMY_BUILD = ({ q, DUMMY, PILLAR, HWYFAR, layout }) => {
  const G = MZ.gfx, B = BABYLON, L = G.looks.state, st = window.__dm = window.__dm || { meshes: [], objs: [], cars: [] };
  /* 前の画質の物を片づける */
  st.objs.forEach(o => o.dispose()); st.objs = [];
  st.meshes.forEach(m => m.dispose(false, true)); st.meshes = []; st.cars.forEach(m => m.dispose()); st.cars = [];
  if (!st.mat) { st.mat = new B.StandardMaterial('zzmat', G.scene); st.mat.diffuseColor = new B.Color3(0.7, 0.7, 0.7); st.mat.specularColor = new B.Color3(0, 0, 0); }
  /* n 三角形の板（前の面だけ格子に割る）。元のメッシュは非表示 */
  const make = (name, tris, w, h) => {
    const k = Math.max(1, Math.round(Math.sqrt(tris / 2))), cols = k, rows = Math.max(1, Math.round(tris / 2 / k));
    const pos = [], idx = []; let n = 0;
    const quad = (x0, y0, x1, y1) => { pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0); idx.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) quad(-w / 2 + w * c / cols, h * r / rows, -w / 2 + w * (c + 1) / cols, h * (r + 1) / rows);
    let have = rows * cols * 2;
    while (have < tris) { pos.push(0, 0, 0, 0.01, 0, 0, 0, 0.01, 0); idx.push(n, n + 2, n + 1); n += 3; have++; }
    const m = new B.Mesh(name, G.scene), vd = new B.VertexData(), nor = [];
    B.VertexData.ComputeNormals(pos, idx, nor);
    vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.applyToMesh(m);
    m.material = st.mat; m.isPickable = false; m.setEnabled(false); m.receiveShadows = true;
    st.meshes.push(m); return m;
  };
  const low = q === 'low';
  Object.keys(DUMMY).forEach(k => {
    const d = DUMMY[k], width = d.w * 2, pil = d.hwy ? PILLAR : 0;
    if (d.real) return;   // 大都市の建物 8 種は本物の GLB（仮の物にしない）
    MZ.BUILDS[k] = MZ.BUILDS[k] || { name: d.name, w: d.w, solid: false, cost: {} };
    G.BUILD_MODELS[k] = { near: k + '_n', far: k + '_f', xfar: k + '_x', fix: {}, lod: d.hwy ? 30 : 36, farMul: d.hwy ? HWYFAR : (d.farMul || 0) };
    L.glb[k] = { near: low ? null : [make(k + '_srcN', d.near, width, d.h)], far: low ? null : [make(k + '_srcF', d.far, width, d.h)], xfar: [make(k + '_srcX', d.xfar + pil, width, d.h)] };
    if (low) L.glb[k].far = null;
  });
  G.looks.state.objs.forEach(o => { if (!/^zz_/.test(o.key)) o.farMul = (G.BUILD_MODELS[o.key] || {}).farMul || 0; });
  /* 置く */
  layout.forEach(p => { const o = G.put(DUMMY[p.key].real || p.key, p.x, p.z, p.ry || 0, 0); st.objs.push(o); });
  /* 車（街の車・高速の車）：近い 2 台だけ近く用 8,000、ほかは遠く用 600。低は最遠 100。全部が主人公の 45m 以内 */
  const nc = { high: [16, 16], mid: [8, 8], low: [3, 4] }[q], tot = nc[0] + nc[1], v = window.VIEWS['高層ビルの固まり'];
  for (let i = 0; i < tot; i++) {
    const tris = low ? 100 : i < 2 ? 8000 : 600, m = make('zzcar' + i, tris, 4, 1.5);
    const c = m.clone('zzcarI' + i); c.setEnabled(true); c.position.set(v[0] + (i % 8) * 4 - 14, 0, v[1] + Math.floor(i / 8) * 8 - 10); c.freezeWorldMatrix && 0; st.cars.push(c);
  }
  G.looks.state.objs.forEach(o => o.build());
  G.looks.nearTick(1, true);
  return { objs: st.objs.length, cars: st.cars.length, tot, byKey: st.objs.reduce((a, o) => { a[o.key] = (a[o.key] || 0) + 1; return a; }, {}) };
};

/* ページの中：場面を作る（heavy-b050 の SETUP のあとに、大都市の物の置き場所と視点・人口 2 万・厩舎を足す）。置き場所を返す */
const SETUP2 = ({ DUMMY }) => {
  const s = MZ.state, W = MZ.world;
  s.stage = 5;
  /* 大都市の建物 85 軒：中心 (250, 70) のまわりに 16m おきの格子（12 列 × 8 行）。中心に近い順に 高層 40 → 設備 30 → 小さい 15 */
  const slots = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) slots.push({ x: 250 + (c - 5.5) * 16, z: 70 + (r - 3.5) * 16 });
  slots.sort((a, b) => Math.hypot(a.x - 250, a.z - 70) - Math.hypot(b.x - 250, b.z - 70));
  const order = []; Object.keys(DUMMY).filter(k => !DUMMY[k].hwy).forEach(k => { for (let i = 0; i < DUMMY[k].n; i++) order.push(k); });
  /* 並べる順：高層（マンション・オフィスをまぜる）→ 設備 → 小さい。order は DUMMY の順（マンション 22・オフィス 18・設備・小さい）なので、高層だけ交互にまぜる */
  const hr = order.filter(k => k === 'zz_hrise'), ho = order.filter(k => k === 'zz_hoffice'), mix = [];
  while (hr.length || ho.length) { if (hr.length) mix.push(hr.pop()); if (ho.length) mix.push(ho.pop()); }
  const rest = order.filter(k => k !== 'zz_hrise' && k !== 'zz_hoffice');
  const seq = mix.concat(rest), layout = [];
  seq.forEach((k, i) => layout.push({ key: k, x: slots[i].x, z: slots[i].z, ry: (i % 4) * Math.PI / 2 }));
  /* 高速道路 30 部品：z=130 の線（D の北の縁）に 12m おき（x −20〜340）。出入口 4（両端 2 つずつ）・曲がり 4・まっすぐ 22 */
  const kinds = []; for (let i = 0; i < 30; i++) kinds.push((i < 2 || i >= 28) ? 'zz_ramp' : (i === 8 || i === 9 || i === 20 || i === 21) ? 'zz_curve' : 'zz_hwy');
  kinds.forEach((k, i) => layout.push({ key: k, x: -20 + i * 12, z: 130, ry: 0 }));
  /* 建物の下と敷地（T.lotR マス）の採れる物は、本物の建築と同じに片づける（高速道路は柱だけなので片づけない） */
  layout.forEach(p => { const d = DUMMY[p.key]; if (d.hwy) return; const gx = p.x / 2 + 60, gz = p.z / 2 + 60, r = d.w / 2 + MZ.T.lotR + 0.5; W.nodes.forEach(nd => { if (Math.abs(nd.gx - gx) <= r && Math.abs(nd.gz - gz) <= r) W.take(nd.idx, -1); }); });
  window.VIEWS['高層ビルの固まり'] = [250, 70]; window.VIEWS['高速道路の上'] = [250, 130];
  /* 人口 2 万・乗合馬車（厩舎 1・停留所 1 を、舗装道路 gz=100 の沿いに） */
  Object.keys(s.inv).forEach(k => { s.inv[k] = 99999999; });
  const clear = (gx, gz, r) => W.nodes.forEach(nd => { if (Math.abs(nd.gx - gx) <= r && Math.abs(nd.gz - gz) <= r) W.take(nd.idx, -1); });
  clear(30, 102, 4); clear(40, 98, 3);
  const stable = MZ.place('stable', 30, 101, 0), hstop = MZ.place('horsestop', 40, 101, 0);
  s.pop = 20000; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
  const total = MZ.town.list().filter(b => !MZ.BUILDS[b.t].road && b.t !== 'hut').length;
  return { layout, stable, hstop, total, pop: s.pop, stage: s.stage };
};

/* ページの中：バス・乗合馬車を走らせる（画質の台数まで）。バスは視点の近くへ集めない（バスの係がそのまま決める） */
const RUN_VEH = () => {
  const G = MZ.gfx;
  G.bus.rebuild(); G.bus.rebuildOmni(); G.bus.apply();
  for (let i = 0; i < 1200; i++) G.bus.step(0.1);
  G.bus.lodTick(); G.bus.draw();
  return { bus: G.bus.stats().count, depots: G.bus.stats().depots, omni: G.bus.omniStats().count, omniDepots: G.bus.omniStats().depots };
};

/* ページの中：1 つの画質・1 つの視点で測る（heavy-b050 の MEASURE に、仮の物の内わけを足した）。主人公は自転車に乗る */
const MEASURE2 = ({ q, view, vname }) => {
  const G = MZ.gfx, s = MZ.state.player, Q = G.Q[q], L = G.looks.state, V = window.VIEWS[vname];
  s.x = V[0]; s.z = V[1] - 6; s.yaw = 0;
  if (view === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }
  MZ.ride(true);
  MZ.player.updateCamera(0.016);
  G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
  /* 車は主人公の近く（45m 以内）に置き直す */
  window.__dm.cars.forEach((c, i) => c.position.set(s.x + (i % 8) * 4 - 14, 0, s.z + 6 + Math.floor(i / 8) * 8 - 10));
  const tick = () => { G.looks.nearTick(1, true); G.bus.lodTick(); };
  let steps = 0, pre = 0;
  for (let i = 0; i < 60; i++) {
    tick(); G.nodes.flush(); G.grass.layout(s.x, s.z);
    const t = G.tris(); if (i === 0) pre = t; if (t <= Q.trisMax) break;
    G.budgetStep(t); steps++;
  }
  tick(); G.nodes.flush(); G.grass.layout(s.x, s.z);
  const ms = G.scene.meshes, cat = {}, TOWN = /^(apartment|powerplant|school|watertower|farm|mine)_/, CITY = /^(tower|office)_/, OTH = /^(waterworks|market|bigpower|highschool|depot|park|busstop)_/;
  let nearTris = 0, nearN = 0; L.objs.forEach(o => { if (o.nearOn) { nearN++; nearTris += G.looks.nearTrisOf(o.key); } });
  const modes = { near: 0, far: 0, xfar: 0, cull: 0 }; L.objs.forEach(o => { if (/^(zz_|skyapt|skyoffice|waterplant|logistics|gasplant|university|parking|dealer)/.test(o.key)) modes[o.nearOn ? 'near' : o.mode]++; });
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i]; if (!m.isEnabled() || !m.isVisible || !m.getTotalIndices || m._masterMesh) continue;
    let lm = m; if (m.sourceMesh && m.sourceMesh.getLODLevels().length) { lm = m.getLOD(G.cam); if (!lm) continue; }
    const nn = lm.getTotalIndices() / 3; if (!nn) continue;
    const t = nn * (m.hasThinInstances ? m.thinInstanceCount : 1), nm = (m.sourceMesh || m).name, im = m.name;
    const c = /^zzcar/.test(im) ? '車（仮）' : /^(skyapt|skyoffice)_/.test(im) ? '高層ビル（GLB）' : /^zz_(hwy|curve|ramp)/.test(im) ? '高速道路（仮）' : /^(waterplant|logistics|gasplant|university|parking|dealer)_/.test(im) ? '大都市のほかの建物（GLB）' : /^zz_/.test(im) ? '大都市のほかの建物（仮）' : /^bus_/.test(im) ? 'バス' : /^omni/.test(im) ? '乗合馬車' : /^bike_/.test(im) ? '自転車' : CITY.test(im) ? '住宅・商業ビル' : OTH.test(im) ? '都市のほかの建物' : /^grass/.test(nm) ? '草' : /tree|leaf|wood|stump/i.test(nm) ? '木' : /terrain|mount|fence|out|ground/i.test(nm) ? '地面など' : m.sourceMesh && TOWN.test(m.name) ? '町の建物（6 種）' : m.sourceMesh ? '今の建物' : /person|player|leg|arm|body/.test(nm) ? '人' : 'その他';
    cat[c] = (cat[c] || 0) + Math.round(t);
  }
  const bs = G.budgetState();
  return { tris: G.tris(), pre, limit: Q.trisMax, steps, budget: bs, near: { n: nearN, tris: nearTris, limit: Q.nearTris, max: Q.nearMax }, modes, cat, active: MZ.stats().activeMeshes, buses: G.bus.stats().count, omnis: G.bus.omniStats().count };
};

/* ページの中：街の仕事の時間（20 回の平均、ms）。cityWork ＝ 世界の時間 1 秒（人口 2 万・住民の割り振りをやりなおす）＋ 近くの建物の係（455 軒）＋ バス・乗合馬車の動き ＋ 車 32 台の位置 ＋ 住民の姿の更新 */
const TIMING2 = () => {
  const G = MZ.gfx, s = MZ.state, avg = (f, n) => { f(); const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t0) / n).toFixed(2); };
  s.timers.migrate = -1e6;
  const cars = window.__dm.cars, out = {};
  const carStep = () => { for (let i = 0; i < cars.length; i++) { const c = cars[i]; c.position.x += 0.01; c.rotation.y += 0.001; } };
  out.tick1 = avg(() => { MZ.town.resDirty = true; MZ.tick(1); }, 20);
  out.tickNoDirty = avg(() => { MZ.tick(1); }, 20);
  out.render = avg(() => MZ.town.render(1), 20);
  out.nearTick = avg(() => G.looks.nearTick(1, true), 20);
  out.busStep = avg(() => { G.bus.step(1 / 60); G.bus.draw(); carStep(); }, 60);
  out.busLod = avg(() => G.bus.lodTick(), 20);
  out.cityWork = avg(() => { MZ.town.resDirty = true; MZ.tick(1); G.looks.nearTick(1, true); G.bus.lodTick(); G.bus.step(1 / 60); G.bus.draw(); carStep(); MZ.town.render(1); }, 20);
  return out;
};

module.exports = { DUMMY, PILLAR, DUMMY_BUILD, SETUP2, RUN_VEH, MEASURE2, TIMING2 };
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
  const sc = await pg.evaluate(SETUP2, { DUMMY });
  console.log('場面（足したあと）', JSON.stringify({ total: sc.total, pop: sc.pop, stage: sc.stage, stable: sc.stable, hstop: sc.hstop, dummy: sc.layout.length }));
  const res = { scene: { sc0: { buildings: sc0.buildings, avenues: sc0.avenues }, total: sc.total, dummy: sc.layout.length, hwyfar: HWYFAR }, rows: [], timing: {}, errs };
  const quals = ONLY ? [ONLY] : ['high', 'mid', 'low'];
  for (const q of quals) {
    await pg.evaluate(q => MZ.gfx.setQuality(q), q);
    await loaded();
    await pg.waitForFunction(({ q, K }) => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles, t = ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine', 'stable', 'horsestop'].concat(K); return t.every(k => g[k] && (q === 'low' ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)) && v.bus && v.bike && (q === 'low' ? v.bus.xfar && v.bike.far : v.bus.near && v.bus.far && v.bus.xfar && v.bike.near && v.bike.far); }, { q, K: H5.CITY_KEYS.concat(['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer']) }, { timeout: 300000 });
    await pg.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    const db = await pg.evaluate(DUMMY_BUILD, { q, DUMMY, PILLAR, HWYFAR, layout: sc.layout });
    console.log('仮の物（' + q + '）', JSON.stringify(db));
    const rb = await pg.evaluate(RUN_VEH);
    console.log('バス・乗合馬車（' + q + '）', JSON.stringify(rb));
    const tm = await pg.evaluate(TIMING2); res.timing[q] = tm; console.log('街の仕事の時間（' + q + '）', JSON.stringify(tm));
    for (const vname of ['混んだ所', 'ビルの固まり', '高層ビルの固まり', '高速道路の上']) for (const view of ['一人称', '三人称']) {
      const r = await pg.evaluate(MEASURE2, { q, view, vname });
      res.rows.push({ q, vname, view, ...r });
      console.log(q, vname, view, 'tris=' + r.tris, '/' + r.limit, (100 * r.tris / r.limit).toFixed(1) + '%', '手順の前=' + (100 * r.pre / r.limit).toFixed(1) + '%', 'steps=' + r.steps, JSON.stringify(r.budget), 'near=' + r.near.n + '軒/' + r.near.tris, '仮=' + JSON.stringify(r.modes), 'バス=' + r.buses + '・馬車=' + r.omnis, JSON.stringify(r.cat));
    }
  }
  if (errs.length) console.log('エラー・警告', errs.slice(0, 5));
  if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1));
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

/* 荒野開拓記（仮） β0.6.8 の絵を撮る（水の反射・木の葉・市場の看板・鉱山・バス停・厩舎など）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b068.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix p-]
   新しい土地の空いた帯に、見る物だけを建てる。木は、いちばん近い松・トウヒ・広葉樹を探して見る。駅の看板は shots-b063.cjs の platform・platform2。
   置き場の既定は /mnt/project-files/machizukuri/b068/。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b068/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'mid').split(','), DEVS = arg('dev', 'pc').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };

/* ページの中：大通り・バス停・車庫・舗装道路・厩舎 */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, W = MZ.world; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.horse = 1; s.tools.bike = 1; s.tools.car = 1;
  [4, 5].forEach(i => { s.pop = MZ.STAGES[i].pop; MZ.town.stageCheck(true); });
  let at = null;
  for (let gx = 0; gx < 180 && !at; gx++) for (let gz = 0; gz < 92 && !at; gz++) {
    let ok = true;
    for (let j = 0; j < 26 && ok; j++) for (let i = 0; i < 56 && ok; i++) { const ci = MZ.ci(gx + i, gz + j); if (!MZ.landAt(gx + i, gz + j) || W.owner[ci] || W.ovOwner[ci]) ok = false; }
    if (ok) at = [gx, gz];
  }
  window.__at = at; const fails = window.__fails = []; if (!at) { fails.push('no free'); return; }
  W.nodes.forEach(nd => { if (nd.gx >= at[0] - 2 && nd.gx <= at[0] + 62 && nd.gz >= at[1] - 2 && nd.gz <= at[1] + 30) W.take(nd.idx, -1); });
  const put = (k, x, z, r) => { if (!MZ.place(k, at[0] + x, at[1] + z, r || 0)) fails.push(k + x); };
  put('waterworks', 2, 3); put('waterplant', 10, 1); put('market', 22, 3); put('mine', 30, 4); put('farm', 37, 3); put('school', 45, 4); put('stable', 50, 4);
  put('house', 6, 14); put('well', 10, 15); put('claypit', 13, 14); put('kiln', 17, 15); put('busstop', 21, 15); put('watertower', 25, 14); put('bigpower', 30, 13); put('dealer', 37, 13);
  MZ.town.recalc(true); Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
};
const GND = (x, z, yaw, pitch, view) => { const s = MZ.state.player; s.x = x; s.z = z; s.yaw = yaw; s.pitch = pitch; s.view = view || 1; };
/* 目 (x, z) から物 (tx, tz) を見る。座標は帯のマスからの m */
const LOOK = (x, z, tx, tz, pitch) => { MZ.ride(null); const c = MZ.T.cell, h = MZ.T.chunk, ox = window.__at[0] * c - h, oz = window.__at[1] * c - h; GND(ox + x, oz + z, Math.atan2(tx - x, tz - z), pitch || 0, 1); };
/* 広場（帯の z 20〜26 マス。何も建てない）に住民 8 人を並べる。far は遠く用の距離、walk は歩く姿 */
const LINE = (dist, walk, yaw) => {
  const c = MZ.T.cell, h = MZ.T.chunk, ox = window.__at[0] * c - h + 40, oz = window.__at[1] * c - h + 47, R = MZ.town.residents;
  MZ.ride(null); GND(ox, oz - dist, 0, 0.03, 1); MZ.paused = true;
  while (R.length < 8) R.push({ home: 0, x: 0, z: 0, tx: 0, tz: 0, wait: 0, ry: 0, v: 0, mv: false, ph: 0 });
  R.forEach((r, i) => { r.x = i < 8 ? ox + (i - 3.5) * 0.85 : 9999; r.z = oz; r.ry = yaw; r.mv = walk; r.wait = 1e9; r.v = i % 8; r.ph = i * 0.9; });
};
const TP = (ride, dyaw, back, up) => { LOOK(30, 45, 60, 45, 0.08); const s = MZ.state.player; MZ.ride(null); if (ride) MZ.ride(ride); s.view = 3; MZ.T.view3 = { back: back || 3.2, up: up || 1.0 }; MZ.paused = true; window.__cam = { dyaw, back: back || 3.2, up: up || 1.0 }; };
/* いちばん近い、その種類の木を正面から見る */
const TREE = (type, dist, up) => { const s0 = MZ.state.player, N = MZ.gfx.nodes; let b = null, bd = 1e9; MZ.world.nodes.forEach(nd => { if (nd.k !== 'tree' || !MZ.world.nodeActive(nd.idx) || N.state.treeType(nd.idx) !== type) return; const d = Math.hypot(nd.x - s0.x, nd.z - s0.z); if (d < bd) { bd = d; b = nd; } }); window.__tree = b && [b.x, b.z]; if (b) GND(b.x - dist, b.z - 1, Math.atan2(dist, 1), up, 1); };
const SETUP = {
  water: { setup: () => { LOOK(1, 3.5, 7, 9, 0.38); MZ.player.baseY = 1.2; } },
  waterplant: { setup: () => { LOOK(22, 0.5, 27, 8, 0.3); MZ.player.baseY = 1.8; } },
  market: { setup: () => { LOOK(44, 3.5, 48, 9, 0); } },
  mine: { setup: () => { LOOK(61, 1.5, 65.6, 12, -0.12); } },
  farm: { setup: () => { LOOK(75, 1, 81, 9, 0.08); } },
  school: { setup: () => { LOOK(88, 1, 94, 10, -0.2); } },
  row: { setup: () => { LOOK(8, 22, 14, 31, 0.02); } },
  stop: { setup: () => { LOOK(40.5, 28.5, 43.4, 31, 0.0); } },
  pine: { setup: () => { TREE('tree_pine', 4.5, -0.25); } },
  spruce: { setup: () => { TREE('tree_spruce', 4.5, -0.25); } },
  cotton: { setup: () => { TREE('tree_cottonwood', 5, -0.3); } },
  poplar: { setup: () => { TREE('tree_poplar', 5, -0.3); } },
  forest: { setup: () => { TREE('tree_pine', 22, -0.05); } },
};
const ORDER = Object.keys(SETUP);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q]) => { try { localStorage.setItem('machizukuri-gfx', q); ['b051', 'b060', 'b061', 'b062', 'b063', 'b064', 'b065', 'b068'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route('**/play', r => r.fulfill({ status: 204 }));
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(`window.GND = ${GND.toString()}; window.LOOK = ${LOOK.toString()}; window.LINE = ${LINE.toString()}; window.TP = ${TP.toString()}; window.TREE = ${TREE.toString()}`);
    /* 三人称の絵は、姿を決めたあとにカメラだけ主人公のまわりへ回す */
    await page.evaluate(() => { const P = MZ.player, f = P.updateCamera; P.updateCamera = dt => { if (window.__swing) P.swing = window.__swing; f(dt); MZ.world.camera.fov = window.__fov || 1.0; const k = window.__cam; if (!k) return; const s = MZ.state.player, c = MZ.world.camera, a = s.yaw + k.dyaw; c.position.set(s.x - Math.sin(a) * k.back, (P.riding === 'horse' ? 1.6 : 0.9) + k.up * 0.5, s.z - Math.cos(a) * k.back); c.rotation.set(0.12, a, 0); }; });
    await page.evaluate(BUILD);
    console.log(dev, q, '失敗：', JSON.stringify(await page.evaluate(() => window.__fails)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    /* 読む間は描かない（描く時間が読み込みより長いため）。要る GLB がそろったら描きはじめる */
    await page.evaluate(() => { const e = MZ.world.engine; window.__loops = e.activeRenderLoops ? e.activeRenderLoops.slice() : []; e.stopRenderLoop(); });
    await page.waitForFunction(() => { const v = MZ.gfx.looks.vehicles, g = MZ.gfx.looks.state.glb, all = o => o && o.near && o.far; return MZ.gfx.nodes.state.ready.trees && ['waterworks', 'waterplant', 'market', 'mine', 'farm', 'school', 'house', 'dealer', 'busstop'].every(k => all(g[k])); }, null, { timeout: 300000, polling: 1000 })
      .catch(async () => console.log('  GLB が届かなかった', JSON.stringify(await page.evaluate(() => { const A = MZ.gfx.assets; return [A.done, A.total, A.failed, Object.keys(MZ.gfx.looks.vehicles)]; }))));
    await page.evaluate(() => { window.__loops.forEach(f => MZ.world.engine.runRenderLoop(f)); });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      const S = SETUP[name];
      await page.evaluate(() => { window.__cam = null; window.__swing = 0; window.__fov = 1.0; MZ.paused = false; MZ.cancelBuild(); MZ.metro.forceSurface && MZ.metro.forceSurface(); MZ.player.baseY = 0; MZ.T.view3 = { back: 4.5, up: 1.4 }; });
      await page.evaluate(`(${S.setup.toString()})()`);
      if (S.wait) { await page.waitForFunction(S.wait, null, { timeout: 120000 }); await page.evaluate(`(${S.post.toString()})()`); }
      if (S.wait2) { await page.waitForFunction(S.wait2, null, { timeout: 120000 }); await page.evaluate(`(${S.post2.toString()})()`); }
      await frames(q === 'high' ? 4 : 6);
      await page.evaluate(() => { MZ.paused = true; });
      await page.evaluate(() => { MZ.gfx.nodes.flush(); MZ.gfx.looks.nearTick(1, true); MZ.ui.update(1); });
      await frames(3);
      const file = OUT + PREFIX + dev + '-' + name + '-' + q + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      console.log(file.replace(OUT, ''), JSON.stringify(await page.evaluate(() => ({ tris: MZ.gfx.tris(), q: MZ.gfx.key, mode: MZ.metro.mode, map: MZ.metro.map, y: +MZ.player.baseY.toFixed(2), bm: MZ.build.mode, msg: MZ.build.msg }))));
    }
    await ctx.close();
  }
  console.log('エラー：', errs.length, errs.slice(0, 5).join(' | '));
  await br.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });

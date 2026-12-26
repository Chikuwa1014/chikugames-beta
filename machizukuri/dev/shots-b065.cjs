/* 荒野開拓記（仮） β0.6.5 の絵を撮る（人・電車・分かれ道・れんが・畑・車両基地の直し）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b065.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix p-]
   街は、新しくはじめた土地（人口だけ都市の数にする。描くのが軽い）。空いた帯（56×26 マス）に大通りと舗装道路を引き、バス停 6 つ・車庫・厩舎を建てる。
   名前：下の SETUP の鍵（people…住民 8 人、stand・walk・run・tool・swing…主人公、horse・bike・car…乗った姿、bhouse・kiln…れんが、field・fieldfar・fieldxfar…畑の近く・遠く・最遠）。電車・車両基地は shots-b063.cjs、分かれ道は shots-b062.cjs で撮る
   置き場の既定は /mnt/project-files/machizukuri/b065/。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b065/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'mid').split(','), DEVS = arg('dev', 'pc').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };

/* ページの中：大通り・バス停・車庫・舗装道路・厩舎 */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, W = MZ.world; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.horse = 1; s.tools.bike = 1; s.tools.car = 1;
  s.pop = MZ.STAGES[4].pop; MZ.town.stageCheck(true);
  s.pop = MZ.STAGES[4].pop; MZ.town.stageCheck(true);
  let at = null;
  for (let gx = 0; gx < 180 && !at; gx++) for (let gz = 0; gz < 92 && !at; gz++) {
    let ok = true;
    for (let j = 0; j < 26 && ok; j++) for (let i = 0; i < 56 && ok; i++) { const ci = MZ.ci(gx + i, gz + j); if (!MZ.landAt(gx + i, gz + j) || W.owner[ci] || W.ovOwner[ci]) ok = false; }
    if (ok) at = [gx, gz];
  }
  window.__at = at; const fails = window.__fails = []; if (!at) { fails.push('no free'); return; }
  W.nodes.forEach(nd => { if (nd.gx >= at[0] - 2 && nd.gx <= at[0] + 62 && nd.gz >= at[1] - 2 && nd.gz <= at[1] + 30) W.take(nd.idx, -1); });
  const put = (k, x, z, r) => { if (!MZ.place(k, at[0] + x, at[1] + z, r || 0)) fails.push(k + x); };
  const aw = MZ.BUILDS.avenue.w;
  for (let i = 0; i + aw <= 56; i += aw) put('avenue', i, 14);
  window.__aw = aw;
  for (let i = 0; i < 6; i++) put('busstop', 20 + i * 2, 13, 2);
  put('depot', 40, 14 + aw, 0);
  for (let i = 0; i < 40; i++) put('pavedroad', i, 4);
  put('stable', 10, 5, 0);
  put('stable', 30, 5, 0);
  put('field', 2, 21, 0); put('bigfield', 6, 20, 0);
  put('kiln', 44, 22, 0); put('furnace', 47, 22, 0); put('bhouse', 50, 21, 0);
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
const SETUP = {
  people: { setup: () => { LINE(5, false, Math.PI); } },
  peoplewalk: { setup: () => { LINE(5, true, Math.PI - 0.9); } },
  peopleback: { setup: () => { LINE(5, false, 0.3); } },
  peoplefar: { setup: () => { LINE(13, true, Math.PI - 0.9); } },
  stand: { setup: () => { TP(null, 2.6); } },
  walk: { setup: () => { TP(null, 1.6); MZ.player.moving = true; MZ.player.walkPh = 0.6; MZ.player.running = false; } },
  run: { setup: () => { TP(null, 1.9); MZ.player.moving = true; MZ.player.walkPh = 2.6; MZ.player.running = true; } },
  tool: { setup: () => { TP(null, 2.2); MZ.state.tools.axe = 2; MZ.player.lastTool = 'axe'; } },
  swing: { setup: () => { TP(null, 2.0); MZ.state.tools.axe = 2; MZ.player.lastTool = 'axe'; window.__swing = 0.55; } },
  horse: { setup: () => { TP('horse', 2.2, 4.2, 1.2); } },
  horsefp: { setup: () => { LOOK(30, 45, 60, 45, 0.1); MZ.ride('horse'); } },
  bike: { setup: () => { TP('bike', 1.9, 3.6, 1.0); } },
  bikefp: { setup: () => { LOOK(30, 45, 60, 45, 0.1); MZ.ride('bike'); } },
  car: { setup: () => { TP('car', 2.2, 4.4, 1.2); } },
  bhouse: { setup: () => { LOOK(98.5, 36, 101.5, 44, -0.12); } },
  kiln: { setup: () => { LOOK(91, 39.6, 92, 45, 0.02); } },
  field: { setup: () => { LOOK(9, 35, 10.5, 43, 0.12); } },
  fieldfar: { setup: () => { LOOK(10.5, 14, 10.5, 43.5, 0.03); window.__fov = 0.3; } },
  fieldxfar: { setup: () => { LOOK(10.5, -4, 10.5, 43.5, 0.018); window.__fov = 0.19; } },
  omni: { setup: () => { LOOK(16, 5, 26, 9, 0.05); } },
};
const ORDER = Object.keys(SETUP);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q]) => { try { localStorage.setItem('machizukuri-gfx', q); ['b051', 'b060', 'b061', 'b062', 'b063', 'b064', 'b065'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route('**/play', r => r.fulfill({ status: 204 }));
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(`window.GND = ${GND.toString()}; window.LOOK = ${LOOK.toString()}; window.LINE = ${LINE.toString()}; window.TP = ${TP.toString()}`);
    /* 三人称の絵は、姿を決めたあとにカメラだけ主人公のまわりへ回す */
    await page.evaluate(() => { const P = MZ.player, f = P.updateCamera; P.updateCamera = dt => { if (window.__swing) P.swing = window.__swing; f(dt); MZ.world.camera.fov = window.__fov || 1.0; const k = window.__cam; if (!k) return; const s = MZ.state.player, c = MZ.world.camera, a = s.yaw + k.dyaw; c.position.set(s.x - Math.sin(a) * k.back, (P.riding === 'horse' ? 1.6 : 0.9) + k.up * 0.5, s.z - Math.cos(a) * k.back); c.rotation.set(0.12, a, 0); }; });
    await page.evaluate(BUILD);
    console.log(dev, q, '失敗：', JSON.stringify(await page.evaluate(() => window.__fails)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    /* 読む間は描かない（描く時間が読み込みより長いため）。要る GLB がそろったら描きはじめる */
    await page.evaluate(() => { const e = MZ.world.engine; window.__loops = e.activeRenderLoops ? e.activeRenderLoops.slice() : []; e.stopRenderLoop(); });
    await page.waitForFunction(() => { const v = MZ.gfx.looks.vehicles, g = MZ.gfx.looks.state.glb, all = o => o && o.near && o.far; return ['horse', 'omnibus', 'bus'].every(k => all(v[k])) && ['stable', 'depot', 'busstop', 'busstop_b', 'busstop_c', 'field', 'bigfield', 'kiln', 'furnace', 'bhouse'].every(k => all(g[k])); }, null, { timeout: 300000, polling: 1000 })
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

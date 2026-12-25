/* 荒野開拓記（仮） β0.6.4 の絵を撮る（モデルの直し：馬・バス停 3 種類・バスと車の左側通行）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b064.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix p-]
   街は、新しくはじめた土地（人口だけ都市の数にする。描くのが軽い）。空いた帯（56×26 マス）に大通りと舗装道路を引き、バス停 6 つ・車庫・厩舎を建てる。
   名前：horse（厩舎の前に立つ馬）・horse2（左がわ）・ride（馬に乗る。三人称）・ridefp（一人称）・stops（バス停 3 種類）・stop1〜stop3（1 つずつ）・bus（大通りを走るバス）・omni（乗合馬車）
   置き場の既定は /mnt/project-files/machizukuri/b064/。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b064/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'mid').split(','), DEVS = arg('dev', 'pc').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };

/* ページの中：大通り・バス停・車庫・舗装道路・厩舎 */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, W = MZ.world; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.horse = 1;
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
  MZ.town.recalc(true); Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
};
const GND = (x, z, yaw, pitch, view) => { const s = MZ.state.player; s.x = x; s.z = z; s.yaw = yaw; s.pitch = pitch; s.view = view || 1; };
/* 目 (x, z) から物 (tx, tz) を見る。座標は帯のマスからの m */
const LOOK = (x, z, tx, tz, pitch) => { const c = MZ.T.cell, h = MZ.T.chunk, ox = window.__at[0] * c - h, oz = window.__at[1] * c - h; GND(ox + x, oz + z, Math.atan2(tx - x, tz - z), pitch || 0, 1); };
const SETUP = {
  horse: { setup: () => { MZ.ride(null); const P = MZ.player; P.idleAll = null; window.__h = 1; }, wait: () => MZ.player.horseIdle.isEnabled() && MZ.player.horseKey === 'near', post: () => { const P = MZ.player, a = P.idleYaw; GND(P.idleX + 3.0, P.idleZ - 1.6, 0, 0.12, 1); const s = MZ.state.player; s.yaw = Math.atan2(P.idleX - s.x, P.idleZ - s.z); } },
  horse2: { setup: () => { MZ.ride(null); }, wait: () => MZ.player.horseIdle.isEnabled(), post: () => { const P = MZ.player; GND(P.idleX - 2.6, P.idleZ - 1.9, 0, 0.12, 1); const s = MZ.state.player; s.yaw = Math.atan2(P.idleX - s.x, P.idleZ - s.z); } },
  ride: { setup: () => { LOOK(30, 20, 60, 21, 0.1); MZ.state.player.view = 3; MZ.ride('horse'); MZ.T.view3 = { back: 4.2, up: 1.2 }; } },
  ridefp: { setup: () => { LOOK(30, 20, 60, 21, 0.1); MZ.ride('horse'); } },
  stops: { setup: () => { MZ.ride(null); LOOK(34, 33.5, 47, 26, 0.02); } },
  stop1: { setup: () => { LOOK(41, 32, 41, 27, 0.02); } },
  stop2: { setup: () => { LOOK(45, 32, 45, 27, 0.02); } },
  stop3: { setup: () => { LOOK(49, 32, 49, 27, 0.02); } },
  bus: { setup: () => { LOOK(44, 25.5, 60, 29, 0.05); const B = MZ.gfx.bus, s = MZ.state.player; let b = null;
    for (let i = 0; i < 4000 && !b; i++) { B.step(0.1); b = B.stats().buses.find(b => { const d = Math.hypot(b.x - s.x, b.z - s.z); return d > 7 && d < 10 && b.x > s.x; }) || null; }
    if (b) s.yaw = Math.atan2(b.x - s.x, b.z - s.z); B.lodTick(); B.draw(); MZ.paused = true; } },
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
    await ctx.addInitScript(([q]) => { try { localStorage.setItem('machizukuri-gfx', q); ['b051', 'b060', 'b061', 'b062', 'b063', 'b064'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route('**/play', r => r.fulfill({ status: 204 }));
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(`window.GND = ${GND.toString()}; window.LOOK = ${LOOK.toString()}`);
    await page.evaluate(BUILD);
    console.log(dev, q, '失敗：', JSON.stringify(await page.evaluate(() => window.__fails)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    /* 読む間は描かない（描く時間が読み込みより長いため）。要る GLB がそろったら描きはじめる */
    await page.evaluate(() => { const e = MZ.world.engine; window.__loops = e.activeRenderLoops ? e.activeRenderLoops.slice() : []; e.stopRenderLoop(); });
    await page.waitForFunction(() => { const v = MZ.gfx.looks.vehicles, g = MZ.gfx.looks.state.glb, all = o => o && o.near && o.far; return ['horse', 'omnibus', 'bus'].every(k => all(v[k])) && ['stable', 'depot', 'busstop', 'busstop_b', 'busstop_c'].every(k => all(g[k])); }, null, { timeout: 300000, polling: 1000 })
      .catch(async () => console.log('  GLB が届かなかった', JSON.stringify(await page.evaluate(() => { const A = MZ.gfx.assets; return [A.done, A.total, A.failed, Object.keys(MZ.gfx.looks.vehicles)]; }))));
    await page.evaluate(() => { window.__loops.forEach(f => MZ.world.engine.runRenderLoop(f)); });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      const S = SETUP[name];
      await page.evaluate(() => { MZ.paused = false; MZ.cancelBuild(); MZ.metro.forceSurface && MZ.metro.forceSurface(); MZ.player.baseY = 0; MZ.T.view3 = { back: 4.5, up: 1.4 }; });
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

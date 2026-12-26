/* 荒野開拓記（仮） β0.6.3 の絵を撮る（地下鉄）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b063.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix p-]
   街は人口 1.5 万の見本（dev/fixtures/save-v7-b062-metro15k.json）。空いた帯（84×28 マス）を探して木を片づけ、道を 1 本引き、
   その南に駅 2 つ（A・B）と車両基地を建て、車両基地→A→B の線を引く。
   名前：map（地下の地図。線路をえらんでいる）・entrance（駅の入口）・depot（車両基地の口）・platform（ホーム。電車が着いて扉が開いている）・platform2（反対向き）・arrived（電車のそばで扉が開いている）・train（車内の一人称）・train2（窓の外を見る）。
   置き場の既定は /mnt/project-files/machizukuri/b063/。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b063/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'mid').split(','), DEVS = arg('dev', 'pc').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };
const RAW = fs.readFileSync(__dirname + '/fixtures/save-v7-b062-metro15k.json', 'utf8');

/* ページの中：道・駅 2 つ・車両基地・線を作る */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, Tn = MZ.town, W = MZ.world; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.car = 1;
  let at = null;
  for (let gx = 0; gx < 156 && !at; gx++) for (let gz = 0; gz < 92 && !at; gz++) {
    let ok = true;
    for (let j = 0; j < 28 && ok; j++) for (let i = 0; i < 84 && ok; i++) { const ci = MZ.ci(gx + i, gz + j); if (!MZ.landAt(gx + i, gz + j) || W.owner[ci] || W.ovOwner[ci]) ok = false; }
    if (ok) at = [gx, gz];
  }
  window.__at = at; if (!at) { window.__fails = ['no free']; return; }
  W.nodes.forEach(nd => { if (nd.gx >= at[0] - 2 && nd.gx <= at[0] + 86 && nd.gz >= at[1] - 2 && nd.gz <= at[1] + 30) W.take(nd.idx, -1); });
  const fails = [];
  for (let i = 0; i < 70; i++) if (!MZ.place('pavedroad', at[0] + 4 + i, at[1] + 2, 0)) fails.push('road' + i);
  if (!MZ.place('substation', at[0] + 20, at[1] + 3, 0)) fails.push('A');
  if (!MZ.place('substation', at[0] + 66, at[1] + 3, 0)) fails.push('B');
  if (!MZ.place('metrodepot', at[0] + 30, at[1] + 10, 0)) fails.push('D');
  const Mt = MZ.metro, st = Mt.stations().map(b => b.id), dp = Mt.depots().map(b => b.id);
  if (!Mt.draw('depot', dp[0], st[0]).ok) fails.push('line1');
  if (!Mt.draw('station', st[0], st[1]).ok) fails.push('line2');
  window.__fails = fails; window.__st = st; window.__dp = dp;
  Tn.recalc(); Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
};
const GND = (x, z, yaw, pitch, view) => { const s = MZ.state.player; s.x = x; s.z = z; s.yaw = yaw; s.pitch = pitch; s.view = view || 1; };
/* 名前：{ setup（ページの中）, wait（ページの中で true になるまで待つ）, post（待ったあと） } */
const SETUP = {
  map: { setup: () => { const at = window.__at; GND((at[0] + 40) * 2 - 120, (at[1] + 8) * 2 - 120, 0, 0, 1); MZ.startBuild('subtrack'); } },
  entrance: { setup: () => { const A = MZ.town.byId[window.__st[0]], g = MZ.metro.geomOf(A); GND(g.cx, g.cz - 3.2, 0, 0.4, 1); } },
  depot: { setup: () => { const D = MZ.town.byId[window.__dp[0]], g = MZ.metro.geomOf(D); GND(g.cx, g.cz - 22, 0, 0.5, 3); MZ.T.view3 = { back: 10, up: 7 }; } },
  face: { setup: () => { const D = MZ.town.byId[window.__dp[0]], g = MZ.metro.geomOf(D); GND(g.cx - 1.2, g.cz - 14.5, -0.32, -0.02, 1); } },
  wall: { setup: () => { const D = MZ.town.byId[window.__dp[0]], g = MZ.metro.geomOf(D); GND(g.cx + 17, g.cz - 6, -1.2, -0.06, 1); } },
  platform: { setup: () => { MZ.metro.enter(window.__st[0]); }, wait: () => MZ.metro.mode === 'platform' && !MZ.metro.fade,
    post: () => { const Mt = MZ.metro, id = window.__st[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, -22, -2.2), s = MZ.state.player; s.x = w[0]; s.z = w[1]; s.yaw = Mt.platYaw(g) + Math.PI / 2 - 0.12; s.pitch = 0.03; } },
  train: { setup: () => { MZ.metro.enter(window.__st[0]); }, wait: () => MZ.metro.mode === 'platform' && !MZ.metro.fade,
    post: () => { const Mt = MZ.metro, id = window.__st[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 0, -1.5), s = MZ.state.player; s.x = w[0]; s.z = w[1]; Mt.board(window.__st[1]); },
    wait2: () => MZ.metro.mode === 'train' && !MZ.metro.fade, post2: () => { MZ.metro.ride.t = Math.min(MZ.metro.ride.dur - 1, 3); const s = MZ.state.player; s.yaw = 0.3; s.pitch = 0; } },
  platform2: { setup: () => { MZ.metro.enter(window.__st[0]); }, wait: () => MZ.metro.mode === 'platform' && !MZ.metro.fade,
    post: () => { const Mt = MZ.metro, id = window.__st[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 22, -2.2), s = MZ.state.player; s.x = w[0]; s.z = w[1]; s.yaw = Mt.platYaw(g) + -Math.PI / 2 + 0.12; s.pitch = 0.03; } },
  arrived: { setup: () => { MZ.metro.enter(window.__st[0]); }, wait: () => MZ.metro.mode === 'platform' && !MZ.metro.fade,
    post: () => { const Mt = MZ.metro, id = window.__st[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, -6, -1.0), s = MZ.state.player; s.x = w[0]; s.z = w[1]; s.yaw = Mt.platYaw(g) + Math.PI / 2 + 0.9; s.pitch = 0.03; } },
  train2: { setup: () => { MZ.metro.enter(window.__st[0]); }, wait: () => MZ.metro.mode === 'platform' && !MZ.metro.fade,
    post: () => { const Mt = MZ.metro, id = window.__st[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 0, -1.5), s = MZ.state.player; s.x = w[0]; s.z = w[1]; Mt.board(window.__st[1]); },
    wait2: () => MZ.metro.mode === 'train' && !MZ.metro.fade, post2: () => { MZ.metro.ride.t = Math.min(MZ.metro.ride.dur - 1, 8); const s = MZ.state.player; s.yaw = 1.5; s.pitch = 0; } },
};
const ORDER = ['map', 'entrance', 'depot', 'face', 'wall', 'platform', 'platform2', 'arrived', 'train', 'train2'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q, raw]) => { try { localStorage.setItem('machizukuri-gfx', q); localStorage.setItem('machizukuri-save', raw); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q, RAW]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route('**/play', r => r.fulfill({ status: 204 }));
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(`window.GND = ${GND.toString()}`);
    await page.evaluate(BUILD);
    console.log(dev, q, '失敗：', JSON.stringify(await page.evaluate(() => window.__fails)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    await page.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 600000 }).catch(() => console.log('  GLB が届かなかった'));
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

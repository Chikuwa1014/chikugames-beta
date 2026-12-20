/* 荒野開拓記（仮） β0.6.0 区切り 2・3 の絵を撮る（大都市の新しい建物・自動車の一人称と三人称・大通りを走る車）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b060.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix glb-]
   街はこのスクリプトの中で建てる（持ち物・段階は書きかえる。ゲームには足さない。MZ.noSave）。
   名前：bld-<種類>（新しい建物 8 種の寄り）・bld-row（8 種の並び）・sky（高層ビルの並ぶ見下ろし）・car-fp-stop／run／turn（一人称）・car-tp-side／back34（三人称）・car-city（大通りを走る車）・car-hud（ボタン）・dealer-show（販売店の展示の車）・gas-steam（ガス発電所の湯気）。
   --prefix glb- を付けると、ファイル名の頭に付く（区切り 4 の GLB をつないだあとの絵。コードの形のときの絵と並べて見られるように）。
   建物 8 種の GLB（高・中は近く用・遠く用・最遠、低は最遠）が届くまで待ってから撮る。 */
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/tmp/machizukuri-b060').replace(/\/?$/, '/');
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'high,mid').split(','), DEVS = arg('dev', 'pc,port,land').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };

/* ページの中：大都市の街を建てる。東西の大通り（gz 20〜22。gx −45 から 3 マスおき 30 枚）、北側に高層マンション・高層オフィス・浄水センター・物流センター・ガス発電所・大学、南側に立体駐車場 2・販売店 */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state; s.stage = 5; s.pop = 6000; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.car = 1;
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 0 && nd.gx <= 119 && nd.gz >= 55 && nd.gz <= 100) MZ.world.take(nd.idx, -1); });
  s.player.x = 0; s.player.z = 0;
  const fails = [];
  const P = (k, x, z, r) => { if (!MZ.place(k, x, z, r || 0)) fails.push(k + ' ' + x + ',' + z); };
  for (let g = 15; g < 108; g += 3) P('avenue', g, 80);
  P('skyapt', 20, 72, 2); P('skyoffice', 38, 74, 2); P('waterplant', 48, 74, 2); P('logistics', 58, 74, 2); P('gasplant', 68, 74, 2); P('university', 78, 72, 2); P('skyapt', 92, 72, 2);
  P('parking', 30, 83); P('parking', 38, 83); P('dealer', 48, 83); P('parking', 60, 83); P('parking', 68, 83);
  window.__fails = fails;
  MZ.town.recalc(); MZ.gfx.bus.rebuild(); MZ.gfx.bus.rebuildCar && MZ.gfx.bus.rebuildCar();
  Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
};
const SETUP = {
  'car-fp-stop': () => { const s = MZ.state.player; s.x = -6; s.z = 43; s.yaw = Math.PI / 2; s.pitch = 0.04; s.view = 1; MZ.ride('car'); MZ.player.carHead = Math.PI / 2; s.yaw = Math.PI / 2; MZ.player.carV = 0; },
  'car-fp-run': () => { const s = MZ.state.player; s.x = -6; s.z = 43; s.yaw = Math.PI / 2; s.pitch = 0.04; s.view = 1; MZ.ride('car'); MZ.player.carHead = Math.PI / 2; s.yaw = Math.PI / 2; MZ.player.carV = 14; MZ.player.carWph = 1; },
  'car-fp-turn': () => { const s = MZ.state.player; s.x = -6; s.z = 43; s.yaw = Math.PI / 2; s.pitch = 0.04; s.view = 1; MZ.ride('car'); MZ.player.carHead = Math.PI / 2; s.yaw = Math.PI / 2; MZ.player.carV = 8; MZ.player.carSteer = 0.8; MZ.player.carWph = 2; },
  'car-tp-side': () => { const s = MZ.state.player; s.x = -6; s.z = 43; s.view = 3; MZ.ride('car'); MZ.player.carHead = Math.PI / 2; MZ.player.carV = 6; MZ.player.carSteer = 0.5; window.__camC = [5.0, 1.2, 0.0, 0.0]; },
  'car-tp-back34': () => { const s = MZ.state.player; s.x = -6; s.z = 43; s.view = 3; MZ.ride('car'); MZ.player.carHead = Math.PI / 2; MZ.player.carV = 6; MZ.player.carSteer = 0.5; window.__camC = [3.4, 2.2, -3.6, 1.0]; },
  'car-city': () => { const G = MZ.gfx; G.bus.apply(); for (let i = 0; i < 600; i++) G.bus.step(0.1); G.bus.draw(); const s = MZ.state.player; s.view = 3; MZ.T.view3 = { back: 28, up: 12 }; s.x = -50; s.z = 43; s.yaw = Math.PI / 2; s.pitch = 0.2; },
  sky: () => { const s = MZ.state.player; s.view = 3; MZ.T.view3 = { back: 70, up: 40 }; s.x = -4; s.z = 31; s.yaw = 0; s.pitch = 0.5; },
  'bld-row': () => { const s = MZ.state.player; s.view = 1; s.x = 0; s.z = 56; s.yaw = Math.PI; s.pitch = 0.18; s.yaw = 0; },
  'dealer-show': () => { const b = MZ.town.list().find(q => q.t === 'dealer'), c = MZ.town.center(b), s = MZ.state.player; s.view = 1; s.x = c[0] - 5.5; s.z = c[1] - 8.5; s.yaw = 0.35; s.pitch = 0.06; },
  'gas-steam': () => { const b = MZ.town.list().find(q => q.t === 'gasplant'), c = MZ.town.center(b), s = MZ.state.player; s.view = 1; s.x = c[0] - 2; s.z = c[1] - 36; s.yaw = 0; s.pitch = -0.42; for (let i = 0; i < 40; i++) MZ.gfx.fire.update(0.5, i * 0.5, s.x, s.z); },
  'car-hud': () => { const s = MZ.state.player; s.view = 1; s.x = -6; s.z = 43; s.yaw = Math.PI / 2; MZ.ui.update(1); },
};
/* 新しい建物 8 種の寄り：南の道から北向き（建物の正面は −z＝南側。大通りに面した側）に見る。建物の中心から 28m 手前 */
const BKEYS = ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'];
BKEYS.forEach(k => { SETUP['bld-' + k] = `(() => { const b = MZ.town.list().find(q => q.t === '${k}'); const c = MZ.town.center(b), s = MZ.state.player, big = ${k === 'skyapt' || k === 'skyoffice' ? 1 : 0}; const sth = ${k === 'parking' || k === 'dealer' ? 1 : 0}; s.view = 1; s.x = c[0] + 3; s.z = sth ? c[1] - 26 : c[1] + (big ? 62 : 26); s.yaw = sth ? 0 : Math.PI; s.pitch = big ? 0.5 : 0.22; })()`; });
const ORDER = ['bld-skyapt', 'bld-skyoffice', 'bld-waterplant', 'bld-logistics', 'bld-gasplant', 'bld-university', 'bld-parking', 'bld-dealer', 'sky', 'dealer-show', 'gas-steam', 'car-city', 'car-fp-stop', 'car-fp-run', 'car-fp-turn', 'car-tp-side', 'car-tp-back34', 'car-hud'];

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(q => { try { localStorage.setItem('machizukuri-gfx', q); } catch (e) { /* なし */ } }, q);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(BUILD);
    console.log(dev, q, '置けなかった：', JSON.stringify(await page.evaluate(() => window.__fails)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    /* 自動車・大都市の建物 8 種の GLB（高・中は近く用・遠く用・最遠、低は最遠が届くまで） */
    await page.waitForFunction(() => { const A = MZ.gfx.assets, v = MZ.gfx.looks.vehicles, g = MZ.gfx.looks.state.glb, low = MZ.gfx.key === 'low'; return A.done >= A.total && (low ? !!(v.car && v.car.xfar) : !!(v.car && v.car.near && v.car.far)) && ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)); }, null, { timeout: 500000 }).catch(() => console.log('  自動車・大都市の建物の GLB が届かなかった'));
    await page.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    await page.evaluate(() => { if (!window.__camHookC) { window.__camHookC = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__camC; if (!c) return; const p = MZ.state.player, cam = MZ.world.camera, h = MZ.player.carHead; const w = MZ.player.carWorld(h, p.x, p.z, c[0], c[2]); cam.position.set(w[0], c[1], w[1]); const t = MZ.player.carWorld(h, p.x, p.z, 0, c[3]); cam.setTarget(new BABYLON.Vector3(t[0], 0.9, t[1])); }); } });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      await page.evaluate(() => { window.__camC = null; MZ.paused = false; MZ.ride(null); MZ.T.view3 = { back: 4.5, up: 1.4 }; });
      await page.evaluate(SETUP[name]);
      if (/^car-(fp|tp)/.test(name)) await page.evaluate(() => { MZ.paused = true; });   // 運転の入力で舵・速さがもどらないように止める（絵だけ）
      await page.evaluate(() => { MZ.gfx.nodes.flush(); MZ.gfx.looks.nearTick(1, true); MZ.gfx.fire.smokeTick(MZ.state.player.x, MZ.state.player.z); });
      await frames(q === 'high' ? 3 : 5);
      if (process.env.DBG) console.log('  DBG', JSON.stringify(await page.evaluate(process.env.DBG)));
      const file = OUT + PREFIX + dev + '-' + name + '-' + q + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      console.log(file.replace(OUT, ''), JSON.stringify(await page.evaluate(() => ({ tris: MZ.gfx.tris(), q: MZ.gfx.key, riding: MZ.player.riding }))));
    }
    if (errs.length) console.log('  エラー', dev, q, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

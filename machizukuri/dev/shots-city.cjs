/* 荒野開拓記（仮） β0.5.0 区切り 2・3 の絵を撮る（大通りの一人称・公園・バス・自転車）。
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-city.cjs [置き場] [画質 low|mid|high]
   街はこのスクリプトの中で建てる（持ち物・段階は書きかえる。ゲームには足さない）。 */
const { chromium } = require('playwright');
const OUT = (process.argv[2] || '/tmp/machizukuri-city').replace(/\/?$/, '/'), Q = process.argv[3] || 'low';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const open = async (vp, touch) => {
    const c = await br.newContext({ viewport: vp, isMobile: !!touch, hasTouch: !!touch, deviceScaleFactor: touch ? 2 : 1 });
    await c.addInitScript(q => { try { localStorage.setItem('machizukuri-gfx', q); } catch (e) { /* なし */ } }, Q);
    const pg = await c.newPage();
    pg.on('pageerror', e => errs.push('pageerror ' + e.message)); pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
    await pg.goto(URL);
    await pg.click('#tbtn .go', { timeout: 60000 });
    await pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await pg.evaluate(() => {
      MZ.noSave = true;
      const s = MZ.state; s.stage = 4; s.pop = 300; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; }); s.tools.bike = 1;
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 110 && nd.gz >= 40 && nd.gz <= 110) MZ.world.take(nd.idx, -1); });
      s.player.x = 300; s.player.z = 300;
      const P = (k, x, z, r) => { if (!MZ.place(k, x, z, r || 0)) console.error('置けない ' + k + ' ' + x + ',' + z); };
      for (let g = 61; g <= 69; g++) P('road', g, 59);
      for (let g = 60; g <= 70; g++) P('road', 69, g);
      /* まっすぐ（70〜79）・交差点（73 の南北）・曲がり角（79 から北へ）・舗装道路とのつなぎ目（東） */
      [[70, 70], [73, 70], [76, 70], [79, 70], [73, 67], [73, 73], [79, 73], [79, 76]].forEach(a => P('avenue', a[0], a[1]));
      for (let g = 82; g <= 90; g++) P('pavedroad', g, 71);
      P('depot', 66, 71); P('busstop', 76, 69); P('tower', 84, 62); P('office', 70, 76); P('park', 84, 74); P('house', 66, 66);
      Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    });
    return { c, pg };
  };
  const fr = (pg, n) => pg.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const A = await open({ width: 960, height: 540 }, false);
  const cen = (t, gx, gz) => A.pg.evaluate(([t, gx, gz]) => { const b = MZ.town.list().find(q => q.t === t && MZ.town.gpos(q)[0] === gx && (gz === undefined || MZ.town.gpos(q)[1] === gz)); return MZ.town.center(b); }, [t, gx, gz]);
  const shoot = async (name, st) => { await A.pg.evaluate(st); await fr(A.pg, 6); await A.pg.screenshot({ path: OUT + name + '.png' }); };
  const c79n = await cen('avenue', 79, 76), c70 = await cen('avenue', 70), c73 = await cen('avenue', 73), c76 = await cen('avenue', 76);
  const look = (x, z, yaw, pitch) => () => { const s = MZ.state.player; s.view = 1; s.x = x; s.z = z; s.yaw = yaw; s.pitch = pitch; };
  const f = (a) => String(a);
  await shoot('avenue-1-straight', new Function('(' + look.toString() + ')(' + c79n[0] + ',' + (c79n[1] + 5) + ',' + Math.PI + ',0.12)()'));
  await shoot('avenue-2-cross', new Function('(' + look.toString() + ')(' + c73[0] + ',' + (c73[1] - 12) + ',0,0.12)()'));
  await shoot('avenue-3-corner', new Function('(' + look.toString() + ')(' + (c76[0] - 2) + ',' + c76[1] + ',' + Math.PI / 2 + ',0.2)()'));
  await shoot('avenue-4-paved-joint', new Function('(' + look.toString() + ')(' + (c76[0] + 4) + ',' + (c76[1] + 0.5) + ',' + Math.PI / 2 + ',0.2)()'));
  const ov = await cen('avenue', 73, 70), pk = await cen('park', 84);
  const T3 = () => { MZ.T.view3 = { back: 46, up: 34 }; };
  await shoot('avenue-5-overview', new Function('(' + T3.toString() + ')(); const s = MZ.state.player; s.view = 3; s.x = ' + (ov[0] + 6) + '; s.z = ' + (ov[1] - 8) + '; s.yaw = 0; s.pitch = 0.9;'));
  await A.pg.evaluate(() => { MZ.gfx.key = 'mid'; MZ.gfx.bus.apply(); for (let i = 0; i < 900; i++) MZ.gfx.bus.step(0.1); MZ.gfx.bus.draw(); });
  await A.pg.evaluate(() => { MZ.T.view3 = { back: 20, up: 15 }; });
  await shoot('bus-1-overview', new Function('const s = MZ.state.player; s.view = 3; s.x = ' + (ov[0] + 6) + '; s.z = ' + (ov[1] - 8) + '; s.yaw = 0; s.pitch = 0.9;'));
  await A.pg.evaluate(() => { MZ.T.view3 = { back: 46, up: 34 }; });
  await shoot('park-1', new Function('const s = MZ.state.player; s.view = 1; s.x = ' + (pk[0] - 14) + '; s.z = ' + (pk[1] - 6) + '; s.yaw = 1.1; s.pitch = 0.3;'));
  await A.pg.evaluate(() => { MZ.T.view3 = { back: 40, up: 28 }; });
  const sideCam = () => { window.__side = true; MZ.world.scene.onBeforeRenderObservable.add(() => { if (!window.__side) return; const c = MZ.world.camera, p = MZ.state.player; c.position.set(p.x + 0.6, 1.0, p.z - 2.6); c.setTarget(new BABYLON.Vector3(p.x, 0.9, p.z + 0.1)); }); };
  await A.pg.evaluate(new Function('const s = MZ.state.player; s.view = 3; s.x = ' + (ov[0] - 20) + '; s.z = ' + ov[1] + '; s.yaw = Math.PI / 2; s.pitch = 0.1; MZ.ride(true); (' + sideCam.toString() + ')();'));
  for (let i = 0; i < 3; i++) { await A.pg.evaluate(i => { MZ.player.bikeV = 6; MZ.player.pedPh += 0.8 * i; }, i); await fr(A.pg, 3); await A.pg.screenshot({ path: OUT + 'bike-1-third-' + i + '.png' }); }
  await A.pg.evaluate(() => { window.__side = false; const s = MZ.state.player; s.view = 1; s.x += 2; s.pitch = 0.05; });
  await fr(A.pg, 5); await A.pg.screenshot({ path: OUT + 'bike-2-first.png' });
  await A.c.close();
  const B = await open({ width: 360, height: 640 }, true);
  await B.pg.evaluate(() => { const s = MZ.state.player; s.view = 1; s.x = 135; s.z = 141; s.yaw = Math.PI / 2; s.pitch = 0.05; MZ.ride(true); MZ.ui.update(1); });
  await fr(B.pg, 6); await B.pg.screenshot({ path: OUT + 'bike-3-first-phone.png' });
  await B.c.close(); await br.close();
  console.log('絵を ' + OUT + ' に置いた。エラー・警告 ' + errs.length + (errs.length ? '：' + errs.slice(0, 4).join(' | ') : ''));
})();

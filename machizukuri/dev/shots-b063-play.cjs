/* 荒野開拓記（仮） β0.6.3 区切り 5：通しの試験 11 の終わりの街（人口 2 万・地下鉄の駅 4・車両基地 1。dev/fixtures/save-v8-b063-metro20k.json）の、空から斜めの絵（play-aerial）を撮る。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b063-play.cjs [置き場] [--q high,mid] [--only aerial] [--prefix glb-]
   名前：aerial（空から斜めに）・ramp（出入口を、大通りから車の三人称で）・deck（高架の上の一人称。車に乗って走る）。置き場の既定は /mnt/project-files/machizukuri/b063/、ファイル名は play-<名前>[-<画質>].png（画質が high だけのときは付けない） */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b063/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const QS = arg('q', 'high').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const RAW = fs.readFileSync(__dirname + '/fixtures/save-v8-b063-metro20k.json', 'utf8');
const ORDER = ['aerial'];
const PREFIX = arg('prefix', '');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const q of QS) {
    const ctx = await br.newContext({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q, raw]) => { try { localStorage.setItem('machizukuri-gfx', q); localStorage.setItem('machizukuri-save', raw); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q, RAW]);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(() => { MZ.noSave = true; MZ.timeFix = 5; MZ.gfx.assets.townCheck(); });
    await page.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 600000 }).catch(() => console.log('  GLB が届かなかった'));
    await page.evaluate(() => { MZ.gfx.under.loadGlb && MZ.gfx.under.loadGlb(); });
    await page.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 600000 }).catch(() => {});
    console.log(q, JSON.stringify(await page.evaluate(() => ({ stage: MZ.state.stage, pop: MZ.state.pop, subs: MZ.metro.stations().length }))));
    /* 空から斜めに撮るときのカメラ（毎フレーム置く） */
    await page.evaluate(() => { if (!window.__hook) { window.__hook = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__cam; if (!c) return; const cam = MZ.world.camera; cam.position.set(c.p[0], c.p[1], c.p[2]); cam.setTarget(new BABYLON.Vector3(c.t[0], c.t[1], c.t[2])); }); } });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    const SETUP = {
      aerial: () => {   // 駅の並び（東西）の南西の空から、北東へ向けて見下ろす
        const ss = MZ.metro.stations().map(b => MZ.metro.geomOf(b)), n = ss.length;
        const cx = ss.reduce((a, g) => a + g.cx, 0) / n, cz = ss.reduce((a, g) => a + g.cz, 0) / n;
        window.__cam = { p: [cx - 120, 105, cz + 150], t: [cx + 5, 2, cz - 15] };
        const s = MZ.state.player; s.x = cx - 120; s.z = cz + 150; s.yaw = 0.6; s.pitch = 0.5; s.view = 3;
      }
    };
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      await page.evaluate(() => { window.__cam = null; MZ.paused = false; MZ.cancelBuild(); MZ.ride(null); MZ.player.onHwy = null; MZ.player.baseY = 0; MZ.T.view3 = { back: 4.5, up: 1.4 }; });
      await page.evaluate(SETUP[name]);
      await page.evaluate(() => { MZ.paused = true; MZ.gfx.nodes.flush(); MZ.gfx.looks.nearTick(1, true); MZ.ui.update(1); });
      await frames(q === 'high' ? 5 : 8);
      const file = OUT + PREFIX + 'play-' + name + '-' + q + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      console.log(file.replace(OUT, ''), JSON.stringify(await page.evaluate(() => ({ tris: MZ.gfx.tris(), q: MZ.gfx.key, y: +MZ.player.baseY.toFixed(2), on: !!MZ.player.onHwy, riding: MZ.player.riding, aimHidden: document.querySelector('#aim').hidden, dotHidden: document.querySelector('#dot').hidden }))));
    }
    if (errs.length) console.log('  エラー', q, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

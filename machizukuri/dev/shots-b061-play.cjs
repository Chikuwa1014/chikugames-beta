/* 荒野開拓記（仮） β0.6.1 区切り 5：通しの試験 9 の終わりの街（人口 1.5 万・高速道路 3 本。dev/fixtures/save-v6-b061-metro15k.json）で、高速道路が見える絵を撮る。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b061-play.cjs [置き場] [--q high,mid] [--only aerial,ramp,deck]
   名前：aerial（空から斜めに）・ramp（出入口を、大通りから車の三人称で）・deck（高架の上の一人称。車に乗って走る）。置き場の既定は /mnt/project-files/machizukuri/b061/、ファイル名は play-<名前>[-<画質>].png（画質が high だけのときは付けない） */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b061/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const QS = arg('q', 'high').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const RAW = fs.readFileSync(__dirname + '/fixtures/save-v6-b061-metro15k.json', 'utf8');
const ORDER = ['aerial', 'ramp', 'deck'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const q of QS) {
    const ctx = await br.newContext({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q, raw]) => { try { localStorage.setItem('machizukuri-gfx', q); localStorage.setItem('machizukuri-save', raw); ['b051', 'b060', 'b061'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q, RAW]);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(() => { MZ.noSave = true; MZ.timeFix = 5; MZ.gfx.assets.townCheck(); });
    await page.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 600000 }).catch(() => console.log('  GLB が届かなかった'));
    await page.waitForFunction(() => { const g = MZ.gfx.looks.state.glb, low = MZ.gfx.key === 'low'; return ['hwy', 'hwycurve', 'hwyramp'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)); }, null, { timeout: 600000 }).catch(() => console.log('  高速道路の GLB が届かなかった'));
    console.log(q, JSON.stringify(await page.evaluate(() => ({ stage: MZ.state.stage, pop: MZ.state.pop, over: MZ.town.over.length, ramps: MZ.town.info.ramps, car: MZ.state.tools.car }))));
    /* 空から斜めに撮るときのカメラ（毎フレーム置く） */
    await page.evaluate(() => { if (!window.__hook) { window.__hook = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__cam; if (!c) return; const cam = MZ.world.camera; cam.position.set(c.p[0], c.p[1], c.p[2]); cam.setTarget(new BABYLON.Vector3(c.t[0], c.t[1], c.t[2])); }); } });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    const SETUP = {
      aerial: () => {   // 3 本の線の南西の空から、北東（大通りと出入口・東の端）へ向けて見下ろす
        const Tn = MZ.town, ps = Tn.hwy.list.map(n => n.path[Math.floor(n.path.length / 2)]);
        const cx = ps.reduce((a, p) => a + p.x, 0) / ps.length, cz = ps.reduce((a, p) => a + p.z, 0) / ps.length;
        window.__cam = { p: [cx - 100, 95, cz + 130], t: [cx + 5, 2, cz - 15] };
        const s = MZ.state.player; s.x = cx - 100; s.z = cz + 130; s.yaw = 0.6; s.pitch = 0.5; s.view = 3;
      },
      ramp: () => {   // いちばん東の出入口を、東の空き地の斜め上から（大通りから高架へのぼる坂と、そのうしろの線）
        const Tn = MZ.town, s = MZ.state.player, ids = Tn.over.filter(b => b.t === 'hwyramp').map(b => b.id), nd = Tn.hwy.nodes[ids[0]], a0 = nd.path[0];
        window.__cam = { p: [a0.x + 30, 22, a0.z + 34], t: [a0.x - 6, 2, a0.z + 4] };
        s.x = a0.x + 30; s.z = a0.z + 34; s.yaw = 0.7; s.pitch = 0.2; s.view = 3;
      },
      deck: () => {   // 3 本めの線の、東へ向かう高架の上。車の一人称（走っている）
        const Tn = MZ.town, P = MZ.player, s = MZ.state.player, H = MZ.HWY, ids = Tn.over.filter(b => b.t === 'hwyramp').map(b => b.id);
        const east = Tn.hwy.list.filter(n => n.t === 'hwy' && Math.abs(n.path[1].x - n.path[0].x) > 5 && n.path[1].x > n.path[0].x);
        const nd = east.filter(n => n.cz > Tn.hwy.nodes[ids[2]].cz + 20).sort((a, b) => a.cx - b.cx)[1] || east[east.length - 1];
        const sp = H.sample(nd.path, nd.cum, nd.len * 0.2, {}), dir = 1;
        MZ.ride('car'); P.carHead = Math.atan2(sp.tx * dir, sp.tz * dir); P.carV = 18; P.carSteer = 0;
        s.x = sp.x + sp.tz * dir * 1.9; s.z = sp.z - sp.tx * dir * 1.9; s.yaw = P.carHead; s.pitch = 0.04; s.view = 1;
        P.onHwy = { id: nd.id }; P.hwyMove(0, 0, 0); P.tilt = 0; P.baseY = sp.y;
      }
    };
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      await page.evaluate(() => { window.__cam = null; MZ.paused = false; MZ.cancelBuild(); MZ.ride(null); MZ.player.onHwy = null; MZ.player.baseY = 0; MZ.T.view3 = { back: 4.5, up: 1.4 }; });
      await page.evaluate(SETUP[name]);
      await page.evaluate(() => { MZ.paused = true; MZ.gfx.nodes.flush(); MZ.gfx.looks.nearTick(1, true); MZ.ui.update(1); });
      await frames(q === 'high' ? 5 : 8);
      const file = OUT + 'play-' + name + (QS.length > 1 || q !== 'high' ? '-' + q : '') + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      console.log(file.replace(OUT, ''), JSON.stringify(await page.evaluate(() => ({ tris: MZ.gfx.tris(), q: MZ.gfx.key, y: +MZ.player.baseY.toFixed(2), on: !!MZ.player.onHwy, riding: MZ.player.riding, aimHidden: document.querySelector('#aim').hidden, dotHidden: document.querySelector('#dot').hidden }))));
    }
    if (errs.length) console.log('  エラー', q, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

/* 荒野開拓記（仮） β0.6.1 区切り 1〜3 の絵を撮る（高速道路の高架・柱・坂・柵の外の延長・高い所からの一人称・走る車・置く見本）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b061.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix glb-]
   街は版 5 の見本の保存（dev/fixtures/save-v5-b060-metro10k.json）を読み、そこへ高速道路（出入口の坂 1・曲がり 1・まっすぐ 1。端の口まで）を建てる（持ち物は書きかえる。ゲームには足さない。MZ.noSave）。
   名前：deck-fp-straight／curve（高架の上の一人称）・deck-tp（三人称）・below（高架の下から見上げる）・ramp-front（坂を正面から）・ramp-side（坂を横から）・outside（柵の外へのびる部分）・cars（走る車）・preview-ok／ng（置く見本の緑・赤）・hud（ボタン）。
   高速道路の GLB（別の係）はつながない。コードの形のまま撮る。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b061/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'high,mid').split(','), DEVS = arg('dev', 'pc,port,land').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };
const RAW = fs.readFileSync(__dirname + '/fixtures/save-v5-b060-metro10k.json', 'utf8');

/* ページの中：高速道路を建てる。出入口の坂（gx 216, gz 24。正面が南の大通り側）→曲がり→まっすぐ（東の端まで） */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, Tn = MZ.town, H = MZ.HWY; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.car = 1;
  const fails = [];
  const P = (k, x, z, r) => { if (!MZ.place(k, x, z, r || 0)) fails.push(k + ' ' + x + ',' + z); };
  P('hwyramp', 216, 24, 0);
  for (let n = 0; n < 8; n++) {   // 口 1 の先へ、曲がり・まっすぐを端までつなぐ
    const last = Tn.hwy.list[Tn.hwy.list.length - 1], op = last.ports.find(p => p.lv === 1 && !last.links[p.idx] && !last.edge[p.idx]);
    if (!op) break;
    let best = null;
    ['hwy', 'hwycurve'].forEach(key => { for (let r = 0; r < 4; r++) { const ps = H.ports(key, r); ps.forEach((p0, j) => {
      if (p0.lv !== 1 || p0.dir !== ((op.dir + 2) & 3)) return;
      const gx = (p0.dir & 1) ? op.a - p0.a : op.line - p0.line, gz = (p0.dir & 1) ? op.line - p0.line : op.a - p0.a;
      if (!Tn.canPlace(key, gx, gz, r).ok) return;
      const sc = ps[1 - j].dir === 0 ? 0 : 1; if (!best || sc < best.sc) best = { key, gx, gz, r, sc };
    }); } });
    if (!best) { fails.push('chain'); break; }
    P(best.key, best.gx, best.gz, best.r);
  }
  window.__fails = fails;
  Tn.recalc(); MZ.gfx.bus.rebuild(); MZ.gfx.bus.rebuildCar && MZ.gfx.bus.rebuildCar();
  Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
};
/* 高架の上の車の置き方：部品 i の道すじの割合 f の所、道すじの向き dir（1：口 0 から口 1 へ）、車線の横ずれ off（右が +） */
const ONDECK = (i, f, dir, off, view, v) => {
  const Tn = MZ.town, H = MZ.HWY, P = MZ.player, s = MZ.state.player, nd = Tn.hwy.list[i];
  const sp = H.sample(nd.path, nd.cum, nd.len * f, {});
  MZ.ride('car'); P.carHead = Math.atan2(sp.tx * dir, sp.tz * dir); P.carV = v || 0; P.carSteer = 0;
  s.x = sp.x + sp.tz * dir * off; s.z = sp.z - sp.tx * dir * off; s.yaw = P.carHead; s.pitch = 0.04; s.view = view;
  P.onHwy = { id: nd.id }; P.hwyMove(0, 0, 0); P.tilt = 0; P.baseY = sp.y;
};
const GND = (x, z, yaw, pitch, view) => { const s = MZ.state.player; s.x = x; s.z = z; s.yaw = yaw; s.pitch = pitch; s.view = view || 1; };
const SETUP = {
  'deck-fp-straight': () => { const n = MZ.town.hwy.list.length - 1; window.__on = [n, 0.15, 1, 1.7, 1, 18]; },
  'deck-fp-curve': () => { window.__on = [1, 0.35, 1, 1.7, 1, 18]; },
  'deck-tp': () => { window.__on = [MZ.town.hwy.list.length - 1, 0.3, 1, 1.7, 3, 18]; },
  'below': () => {   // 曲がりの下：中心線の 45° の柱（中心から (−18 + 30cos45, −18 + 30sin45) m）を、手前から見上げる。桁の下の高さ・柱が見える
    const nd = MZ.town.hwy.list[1], pc = nd.piers[1] || nd.piers[0], px = nd.cx + pc.x, pz = nd.cz + pc.z, x = px + 7, z = pz - 12;
    window.GND(x, z, Math.atan2(px - x, pz - z), 0.0, 1);
  },
  'ramp-front': () => { const nd = MZ.town.hwy.list[0], a = nd.path[0]; window.GND(a.x + 2, a.z - 3, 0.1, 0.3, 3); MZ.T.view3 = { back: 20, up: 7 }; },
  'ramp-side': () => { const nd = MZ.town.hwy.list[0], m = nd.path[0]; window.GND(m.x - 30, m.z + 18, Math.PI / 2 - 0.1, 0.12, 1); },
  'outside': () => { const n = MZ.town.hwy.list.length - 1; window.__on = [n, 0.1, 1, 1.7, 1, 0]; window.__out = 1; },
  'cars': () => { const G = MZ.gfx; G.bus.apply(); for (let i = 0; i < 400; i++) G.bus.step(0.1); G.bus.draw(); const n = MZ.town.hwy.list.length - 1; window.__on = [n, 0.5, 1, 1.7, 3, 0]; MZ.T.view3 = { back: 12, up: 5 }; window.__tp = 1; },
  'preview-ok': () => {   // 空いた所（6×6 マス）を探して、その手前から見下ろす（置く見本は高さ 6m に出る）
    const Tn = MZ.town; let at = null;
    for (let gx = 205; gx < 225 && !at; gx++) for (let gz = 70; gz < 110 && !at; gz++) if (Tn.canPlace('hwy', gx, gz, 0).ok) at = [gx, gz];
    MZ.startBuild('hwy'); const x = (at[0] + 3) * 2 - 120, z = (at[1] + 3) * 2 - 120;
    window.GND(x, z - 2.3, 0, 0.6, 3); MZ.T.view3 = { back: 24, up: 14 };
  },
  'preview-ng': () => { const b = MZ.town.list().find(q => q.t === 'hut'), c = MZ.town.center(b); MZ.startBuild('hwycurve'); window.GND(c[0], c[1] - 2.3, 0, 0.6, 3); MZ.T.view3 = { back: 30, up: 16 }; },
  'hud': () => { window.__on = [1, 0.35, 1, 1.7, 1, 0]; }
};
const ORDER = ['ramp-front', 'ramp-side', 'below', 'deck-fp-straight', 'deck-fp-curve', 'deck-tp', 'outside', 'cars', 'preview-ok', 'preview-ng', 'hud'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q, raw]) => { try { localStorage.setItem('machizukuri-gfx', q); localStorage.setItem('machizukuri-save', raw); ['b051', 'b060', 'b061'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q, RAW]);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(`window.GND = ${GND.toString()}`);
    await page.evaluate(BUILD);
    console.log(dev, q, '置けなかった：', JSON.stringify(await page.evaluate(() => window.__fails)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    await page.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 300000 }).catch(() => console.log('  GLB が届かなかった'));
    /* 高速道路の部品の GLB（高・中は近く用・遠く用・最遠、低は最遠。柱は近く用・遠く用）が届くまで */
    await page.waitForFunction(() => { const g = MZ.gfx.looks.state.glb, low = MZ.gfx.key === 'low'; return ['hwy', 'hwycurve', 'hwyramp'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)) && g.hwypier && (low ? g.hwypier.far : g.hwypier.near && g.hwypier.far) && g.hwypier2 && (low ? g.hwypier2.far : g.hwypier2.near && g.hwypier2.far); }, null, { timeout: 500000 }).catch(() => console.log('  高速道路の GLB が届かなかった'));
    await page.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    await page.evaluate(() => { if (!window.__hook) { window.__hook = true; MZ.world.scene.onBeforeRenderObservable.add(() => { if (!window.__tp) return; const p = MZ.state.player, cam = MZ.world.camera, h = MZ.player.carHead; cam.position.set(p.x - Math.sin(h) * 14 + Math.cos(h) * 4, 8.6, p.z - Math.cos(h) * 14 - Math.sin(h) * 4); cam.setTarget(new BABYLON.Vector3(p.x + Math.sin(h) * 14, 5.2, p.z + Math.cos(h) * 14)); }); } });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      await page.evaluate(() => { window.__on = null; window.__out = 0; window.__tp = 0; MZ.paused = false; MZ.cancelBuild(); MZ.ride(null); MZ.player.onHwy = null; MZ.player.baseY = 0; MZ.T.view3 = { back: 4.5, up: 1.4 }; });
      await page.evaluate(SETUP[name]);
      await page.evaluate(`(() => { const o = window.__on; if (o) { (${ONDECK.toString()})(o[0], o[1], o[2], o[3], o[4], o[5]); if (window.__out) MZ.state.player.pitch = 0.0; MZ.paused = true; } })()`);
      await page.evaluate(() => { MZ.gfx.nodes.flush(); MZ.gfx.looks.nearTick(1, true); MZ.ui.update(1); });
      await frames(q === 'high' ? 4 : 6);
      const file = OUT + PREFIX + dev + '-' + name + '-' + q + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      console.log(file.replace(OUT, ''), JSON.stringify(await page.evaluate(() => ({ tris: MZ.gfx.tris(), q: MZ.gfx.key, y: +MZ.player.baseY.toFixed(2), on: !!MZ.player.onHwy, bm: MZ.build.mode, ok: MZ.build.ok, why: MZ.build.reason }))));
    }
    if (errs.length) console.log('  エラー', dev, q, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

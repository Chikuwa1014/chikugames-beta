/* 荒野開拓記（仮） β0.6.2 区切り 1〜2 の絵を撮る（分かれ道・インターチェンジ）。
   使い方：リポジトリ直下で POST に 204 を返すサーバーを 8000 番で動かしてから
     NODE_PATH=$(npm root -g) node machizukuri/dev/shots-b062.cjs [置き場] [--q low,mid,high] [--dev pc,port,land] [--only 名前,…] [--prefix p-]
   街は人口 1.5 万の見本（dev/fixtures/save-v6-b061-metro15k.json）。空いた帯（84×28 マス）を探して木を片づけ、そこへ東向きの線を建てる：
     まっすぐ 3 → インターチェンジ → まっすぐ 1 → 分かれ道（幹が西・枝 2 本が東）→ それぞれの枝にまっすぐ 2。
   名前：aerial（空から斜め）・fork-air（分かれ道の上から）・ic-air（インターチェンジの上から）・fork-deck（分かれ道の手前の一人称。左の線／右の線 → の表示つき）・
   ic-deck（インターチェンジの本線の外がわの車線。坂が分かれていく）・ic-ramp（坂の下から見上げる）・below（インターチェンジの下から）・preview-ok／preview-ng（置く見本）。
   区切り 3 から分かれ道・インターチェンジも GLB（--prefix glb- で GLB の絵。届かなければコードの形）。置き場の既定は /mnt/project-files/machizukuri/b062/。 */
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/mnt/project-files/machizukuri/b062/').replace(/\/?$/, '/');
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const PREFIX = arg('prefix', ''), QS = arg('q', 'mid').split(','), DEVS = arg('dev', 'pc').split(','), ONLY = arg('only', '').split(',').filter(Boolean);
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };
const RAW = fs.readFileSync(__dirname + '/fixtures/save-v6-b061-metro15k.json', 'utf8');

/* ページの中：線を建てる */
const BUILD = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, Tn = MZ.town, H = MZ.HWY, W = MZ.world; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.car = 1;
  const fails = [], all = () => Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
  /* 空いた帯 84×28 */
  let at = null;
  for (let gx = 0; gx < 156 && !at; gx++) for (let gz = 0; gz < 92 && !at; gz++) {
    let ok = true;
    for (let j = 0; j < 28 && ok; j++) for (let i = 0; i < 84 && ok; i++) { const ci = MZ.ci(gx + i, gz + j); if (!MZ.landAt(gx + i, gz + j) || W.owner[ci] || W.ovOwner[ci]) ok = false; }
    if (ok) at = [gx, gz];
  }
  window.__at = at; if (!at) { window.__fails = ['no free']; return; }
  W.nodes.forEach(nd => { if (nd.gx >= at[0] - 2 && nd.gx <= at[0] + 86 && nd.gz >= at[1] - 2 && nd.gz <= at[1] + 30) W.take(nd.idx, -1); });
  const cands = (op, key) => {
    const out = [];
    for (let r = 0; r < 4; r++) {
      const ps = H.ports(key, r);
      ps.forEach((p0, j) => {
        if (p0.lv !== 1 || p0.dir !== ((op.dir + 2) & 3)) return;
        const gx = (p0.dir & 1) ? op.a - p0.a : op.line - p0.line, gz = (p0.dir & 1) ? op.line - p0.line : op.a - p0.a;
        if (!Tn.canPlace(key, gx, gz, r).ok) return;
        out.push({ key, r, gx, gz, j, ps });
      });
    }
    return out;
  };
  const put = c => { all(); if (!MZ.place(c.key, c.gx, c.gz, c.r)) { fails.push(c.key + ' ' + c.gx + ',' + c.gz); return null; } return Tn.over[Tn.over.length - 1].id; };
  /* いま開いている東向きの口（id の新しい部品から） */
  const eastOpen = () => { const l = Tn.hwy.list.slice().reverse(); for (const n of l) { const p = n.ports.find(q => q.lv === 1 && q.dir === 0 && !n.links[q.idx] && !n.edge[q.idx]); if (p) return p; } return null; };
  all(); const y0 = at[1] + 11;   // 線の高さ（マス）。口の a（辺の上の始まり）がこの値 + 0
  // 先頭：まっすぐ（r=1 で東西）
  if (!MZ.place('hwy', at[0], at[1] + 11, 1)) fails.push('first');
  for (let n = 0; n < 2; n++) { const op = eastOpen(); const c = op && cands(op, 'hwy')[0]; if (c) put(c); else fails.push('s' + n); }
  /* インターチェンジ：口 0 か 1 がつながり、もう 1 つの本線の口が東向き */
  { const op = eastOpen(), cs = op ? cands(op, 'hwyic').filter(c => c.j < 2 && c.ps[1 - c.j].dir === 0) : []; if (cs[0]) put(cs[0]); else fails.push('ic'); }
  { const op = eastOpen(), c = op && cands(op, 'hwy')[0]; if (c) put(c); else fails.push('s3'); }
  /* 分かれ道：幹（口 0）が西、枝が東 */
  { const op = eastOpen(), cs = op ? cands(op, 'hwyfork').filter(c => c.j === 0) : []; if (cs[0]) put(cs[0]); else fails.push('fork'); }
  /* 枝それぞれにまっすぐ 2 */
  for (let k = 0; k < 2; k++) {
    const fk = Tn.hwy.list.find(n => n.t === 'hwyfork'); if (!fk) break;
    const pt = fk.ports.filter(q => q.lv === 1 && q.dir === 0)[k]; if (!pt) { fails.push('br' + k); continue; }
    let op = pt;
    for (let n = 0; n < 2; n++) { const c = cands(op, 'hwy')[0]; if (!c) { fails.push('b' + k + n); break; } const id = put(c); const nd = Tn.hwy.nodes[id]; op = nd.ports.find(q => q.lv === 1 && q.dir === 0 && !nd.links[q.idx]) || op; }
  }
  window.__fails = fails;
  Tn.recalc(); MZ.gfx.bus.rebuild(); MZ.gfx.bus.rebuildCar && MZ.gfx.bus.rebuildCar();
  all();
};
const ONDECK = (id, pi, s, dir, lat, view, v) => {
  const Tn = MZ.town, H = MZ.HWY, P = MZ.player, sp0 = MZ.state.player, nd = Tn.hwy.nodes[id], pa = nd.paths[pi];
  const q = H.sample(pa.pts, pa.cum, s, {});
  MZ.ride('car'); P.carHead = Math.atan2(q.tx * dir, q.tz * dir); P.carV = v || 0; P.carSteer = 0;
  sp0.x = q.x + q.tz * lat; sp0.z = q.z - q.tx * lat; sp0.yaw = P.carHead; sp0.pitch = 0.04; sp0.view = view;
  P.onHwy = { id, pi }; P.hwyMove(0, 0, 0); P.tilt = 0; P.baseY = q.y;
};
const SETUP = {
  'aerial': () => { const Tn = MZ.town, a = window.__at, cx = (a[0] + 42) * 2 - 120, cz = (a[1] + 14) * 2 - 120; window.__cam = { p: [cx - 70, 70, cz + 90], t: [cx + 6, 3, cz - 6] }; const s = MZ.state.player; s.x = cx - 70; s.z = cz + 90; s.yaw = 0.6; s.pitch = 0.5; s.view = 3; },
  'fork-air': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyfork'), s = MZ.state.player; window.__cam = { p: [n.cx - 34, 38, n.cz + 40], t: [n.cx + 2, 4, n.cz - 2] }; s.x = n.cx - 34; s.z = n.cz + 40; s.yaw = 0.6; s.pitch = 0.5; s.view = 3; },
  'ic-air': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyic'), s = MZ.state.player; window.__cam = { p: [n.cx - 34, 40, n.cz + 42], t: [n.cx + 2, 3, n.cz - 2] }; s.x = n.cx - 34; s.z = n.cz + 42; s.yaw = 0.6; s.pitch = 0.5; s.view = 3; },
  'fork-deck': () => { const f = MZ.town.hwy.list.find(q => q.t === 'hwyfork'), tn = MZ.town.hwy.nodes[f.links[0]], e = tn.links.indexOf(f.id), d = e === 1 ? 1 : -1; window.__on = [f.id, 0, 3, 1, 0.0, 1, 18]; window.__on = [f.id, 0, 3, 1, -2.2, 1, 18]; },
  'ic-deck': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyic'); window.__on = [n.id, 0, n.paths[0].len - 1, -1, 4, 1, 18]; },
  'ic-deck-tp': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyic'); window.__on = [n.id, 0, n.paths[0].len - 3, -1, 4, 3, 18]; MZ.T.view3 = { back: 12, up: 5 }; },
  'ic-ramp': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyic'), p = n.paths[n.exitPath].pts, a = p[0], b = p[1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L; window.GND(a.x - tx * 8, a.z - tz * 8, Math.atan2(tx, tz), 0.25, 1); },
  'below': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyic'), s = MZ.state.player, x = n.cx - 26, z = n.cz + 26; window.GND(x, z, Math.atan2(n.cx - x, n.cz - z), 0.18, 1); },
  'preview-ok': () => { MZ.startBuild('hwyic'); window.__prev = 1; },
  'preview-ng': () => { const n = MZ.town.hwy.list.find(q => q.t === 'hwyic'); MZ.startBuild('hwyfork'); window.GND(n.cx, n.cz - 2.3, 0, 0.6, 3); MZ.T.view3 = { back: 34, up: 20 }; }
};
const ORDER = ['aerial', 'fork-air', 'ic-air', 'fork-deck', 'ic-deck', 'ic-deck-tp', 'ic-ramp', 'below', 'preview-ok', 'preview-ng'];
const GND = (x, z, yaw, pitch, view) => { const s = MZ.state.player; s.x = x; s.z = z; s.yaw = yaw; s.pitch = pitch; s.view = view || 1; };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(([q, raw]) => { try { localStorage.setItem('machizukuri-gfx', q); localStorage.setItem('machizukuri-save', raw); ['b051', 'b060', 'b061', 'b062'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } catch (e) { /* なし */ } }, [q, RAW]);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(URL);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(`window.GND = ${GND.toString()}`);
    await page.evaluate(BUILD);
    console.log(dev, q, '置けなかった：', JSON.stringify(await page.evaluate(() => window.__fails)), JSON.stringify(await page.evaluate(() => window.__at)));
    await page.evaluate(() => { MZ.gfx.assets.townCheck(); });
    await page.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 600000 }).catch(() => console.log('  GLB が届かなかった'));
    await page.waitForFunction(() => { const g = MZ.gfx.looks.state.glb, low = MZ.gfx.key === 'low'; return ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far && g[k].xfar)); }, null, { timeout: 600000 }).catch(() => console.log('  高速道路の GLB が届かなかった'));
    await page.evaluate(() => { MZ.gfx.looks.nearTick(1, true); });
    await page.evaluate(() => { if (!window.__hook) { window.__hook = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__cam; if (!c) return; const cam = MZ.world.camera; cam.position.set(c.p[0], c.p[1], c.p[2]); cam.setTarget(new BABYLON.Vector3(c.t[0], c.t[1], c.t[2])); }); } });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      await page.evaluate(() => { window.__cam = null; window.__on = null; MZ.paused = false; MZ.cancelBuild(); MZ.player.onHwy = null; MZ.ride(null); MZ.player.baseY = 0; MZ.T.view3 = { back: 4.5, up: 1.4 }; });
      await page.evaluate(SETUP[name]);
      if (name === 'preview-ok') {   // 置ける所（見本が緑）を、線の北がわで探す
        const at = await page.evaluate(() => window.__at); let found = false;
        for (let dz = 40; dz >= 6 && !found; dz -= 2) for (let dx = 24; dx <= 60 && !found; dx += 4) {
          await page.evaluate(([x, z]) => { window.GND(x, z, 0, 0.6, 3); MZ.T.view3 = { back: 34, up: 20 }; }, [(at[0] + dx) * 2 - 120, (at[1] - dz) * 2 - 120 - 2.3]);
          await frames(2);
          found = await page.evaluate(() => MZ.build.ok === true);
        }
      }
      await page.evaluate(`(() => { const o = window.__on; if (o) { (${ONDECK.toString()})(o[0], o[1], o[2], o[3], o[4], o[5], o[6]); } MZ.paused = true; })()`);
      await page.evaluate(() => { MZ.gfx.nodes.flush(); MZ.gfx.looks.nearTick(1, true); MZ.ui.update(1); });
      await frames(q === 'high' ? 4 : 6);
      const file = OUT + PREFIX + dev + '-' + name + '-' + q + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      console.log(file.replace(OUT, ''), JSON.stringify(await page.evaluate(() => ({ tris: MZ.gfx.tris(), q: MZ.gfx.key, y: +MZ.player.baseY.toFixed(2), on: !!MZ.player.onHwy, hint: MZ.player.forkHint, bm: MZ.build.mode, ok: MZ.build.ok, why: MZ.build.reason }))));
    }
    if (errs.length) console.log('  エラー', dev, q, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

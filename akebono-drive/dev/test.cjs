/* アケボノドライブ 確かめ用（dev は .assetsignore で公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かして `node akebono-drive/dev/test.cjs [画像の置き場所]`
   描画ループは止めて、AD.frame(dt) で 1 コマずつ進めて撮る（swiftshader は遅いので速さは見ない）。 */
const { chromium } = require('playwright');
const path = require('path');
const OUT = (process.argv[2] || path.join(require('os').tmpdir(), 'akebono-drive-shots')) + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/akebono-drive/';
const errs = [];
const ok = (n, c, d) => console.log((c ? '通った  ' : '通らない') + ' ' + n + (d !== undefined ? '  [' + d + ']' : ''));
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push('pageerror ' + e.message));
  pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver Message|swiftshader|\/play/i.test(m.text())) errs.push(m.type() + ' ' + m.text()); });
  pg.on('response', r => { if (r.status() >= 400) errs.push('http ' + r.status() + ' ' + r.url()); });
  await pg.goto(URL);
  await pg.waitForFunction(() => !document.querySelector('#start').disabled, null, { timeout: 60000 });
  await pg.evaluate(() => { AD.stopLoop = true; });
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: OUT + '1-title.png' });
  ok('はしるボタンが使える', await pg.evaluate(() => document.querySelector('#start').textContent === 'はしる'));
  await pg.click('#start');
  const snap = async (name, secs, keys) => {
    for (let i = 0; i < Math.round(secs * 20); i++) await pg.evaluate(dt => AD.frame(dt), 0.05);
    await pg.evaluate(() => AD.frame(0.001));
    await pg.screenshot({ path: OUT + name + '.png' });
    return pg.evaluate(() => { const g = AD.game; return { s: Math.round(g.s), d: +g.d.toFixed(2), kmh: g.kmh, hits: g.hits, near: g.near, npcs: g.npcs.length }; });
  };
  console.log(await snap('2-start', 3)); await pg.evaluate(() => { AD.game.npcs.forEach(o => { o.s = AD.game.s + 22 + Math.random() * 60; }); }); console.log(await snap('2b-near', 0.3));
  await pg.keyboard.down('ArrowUp');
  console.log(await snap('3-boost', 6));
  await pg.keyboard.up('ArrowUp');
  // 時間帯を見る
  for (const p of [0.5, 0.75, 0.92]) {
    await pg.evaluate(p => { AD.game.s = AD.T.LEN * p; AD.game.npcs.forEach(o => o.s += 0); }, p);
    console.log(p, await snap('4-p' + Math.round(p * 100), 2));
  }
  ok('エラーなし', errs.length === 0, errs.join(' | '));
  await br.close();
})();

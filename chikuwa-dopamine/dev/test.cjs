// ちくわでるでる！ドーパミンのテスト：リポジトリ直下で python3 -m http.server 8765 を起動してから
//   node chikuwa-dopamine/dev/test.cjs <スクリーンショットの保存先>
const { chromium } = require('playwright');
const OUT = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:8765/chikuwa-dopamine/');
  await pg.evaluate(() => { DOPA.stop(); for (let i = 0; i < 95; i++) DOPA.step(1 / 60, false); DOPA.step(0.001); });
  await pg.screenshot({ path: OUT + '/1-title.png' });

  // 自動プレイ：上手さごとの点数。stop は「はれつまでの割合の見立て」とそのぶれ
  const sim = await pg.evaluate(() => {
    const play = (rate, aim, err) => {
      DOPA.start(); const S = DOPA.S; let acc = 0, goal = 0, c = null, t = 0;
      while (!S.done && t < 200) {
        t += 1 / 60; acc += 1 / 60;
        if (S.c !== c) { c = S.c; goal = Math.max(1, Math.round(c.N * (aim + (Math.random() * 2 - 1) * err))); }
        if (acc > 1 / rate && S.phase === 'pump' && (S.fever > 0 || c.n < goal)) { acc = 0; DOPA.tap(); }
        DOPA.step(1 / 60, false);
      }
      return { score: S.score, sec: t, combo: S.maxCombo, kami: S.kami, ok: !!S.done };
    };
    const out = {};
    for (const [name, a] of Object.entries({ 'はじめて': [5, 0.5, 0.3], 'ふつう': [6.5, 0.75, 0.3], '上手': [8, 0.88, 0.15], '欲ばり': [8, 1.15, 0.1] })) {
      const r = []; for (let i = 0; i < 6; i++) r.push(play(...a)); r.sort((x, y) => x.score - y.score);
      out[name] = { 点: [r[0].score, r[3].score, r[5].score], 秒: Math.round(r[3].sec), コンボ: r[3].combo, 紙一重: r[3].kami, 完走: r.every(x => x.ok) };
    }
    return out;
  });
  console.log(JSON.stringify(sim, null, 1));

  const shot = async (name, f) => { await pg.evaluate(f); await pg.screenshot({ path: OUT + '/' + name + '.png' }); };
  await pg.evaluate(() => {
    window.pump = (n, w = 7) => { for (let i = 0; i < n; i++) { DOPA.tap(); for (let k = 0; k < w; k++) DOPA.step(1 / 60, false); } DOPA.step(0.001); };
    window.idle = n => { for (let i = 0; i < n; i++) DOPA.step(1 / 60, false); DOPA.step(0.001); };
    DOPA.start(); DOPA.S.c.N = 14;
  });
  await shot('2-pump', () => pump(5));
  await shot('3-danger', () => { DOPA.S.gauge = 0.5; DOPA.S.combo = 4; pump(9); });
  await shot('4-kamihitoe', () => idle(34));
  await shot('5-fever', () => { DOPA.S.gauge = 1; idle(40); pump(22, 6); });
  await shot('6-burst', () => { DOPA.S.fever = 0.01; idle(60); DOPA.S.gauge = 0; const S = DOPA.S; while (S.phase !== 'pump') idle(1); S.c.N = 8; pump(9, 5); });
  await pg.evaluate(() => { DOPA.S.left = 0.01; idle(240); DOPA.go(); });
  await pg.waitForTimeout(1200);
  await pg.screenshot({ path: OUT + '/7-result.png' });
  // 本物のタップで動くか
  await pg.click('#rAgain'); await pg.mouse.click(195, 400); await pg.mouse.click(195, 400);
  console.log('tap', await pg.evaluate(() => DOPA.S.oden > 0 && DOPA.S.c.n >= 1));
  // 横長・小さい画面
  for (const [w, h] of [[1200, 700], [320, 480]]) { await pg.setViewportSize({ width: w, height: h }); await pg.evaluate(() => DOPA.toMenu()); await pg.waitForTimeout(900); await pg.screenshot({ path: OUT + '/8-' + w + '.png' }); }
  console.log('errors', errs); await b.close(); if (errs.length) process.exit(1);
})();

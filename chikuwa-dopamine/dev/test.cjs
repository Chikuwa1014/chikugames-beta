// ドーパミンのテスト：リポジトリ直下で python3 -m http.server 8765 を起動してから
//   node chikuwa-dopamine/dev/test.cjs <スクリーンショットの保存先>
const { chromium } = require('playwright');
const OUT = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 390, height: 760 } }), errs = [];
  pg.on('pageerror', e => errs.push(String(e.stack || e)));
  await pg.goto('http://localhost:8765/chikuwa-dopamine/'); await pg.waitForTimeout(400);
  await pg.evaluate(() => { DOPA.stop(); K.mute = true; DOPA.drawThumbs(1.62); });
  await pg.screenshot({ path: OUT + '/menu.png' });
  // 自動プレイ：うまさ 3 段 × 5 回。終わるか・点の幅・成功率
  const sim = await pg.evaluate(() => {
    const out = {}, end = K.onEnd; let res = null; K.onEnd = (G, r) => { res = r; };
    for (const G of K.games) for (const [n, sk] of [['はじめて', 0.15], ['ふつう', 0.55], ['上手', 0.95]]) {
      const rs = [];
      for (let i = 0; i < 5; i++) { res = null; K.start(G.id); let t = 0; while (!res && t < 120) { t += 1 / 60; if (!K.isOver() && K.freeze <= 0) G.bot(sk, 1 / 60); K.tick(1 / 60, false); } rs.push({ r: res, t }); }
      rs.sort((a, b) => (a.r ? a.r.score : 0) - (b.r ? b.r.score : 0)); const m = rs[2];
      out[G.id + ' ' + n] = [rs[0], m, rs[4]].map(x => x.r ? x.r.text : '終わらない').join(' / ') + ' | ' + Math.round(m.t) + '秒 | ' + (m.r ? m.r.title + ' ' + m.r.stats.map(a => a.join(':')).join(' ') : '');
    }
    K.onEnd = end; return out;
  });
  console.log(sim);
  // 麻雀：答えが必ず 1 つか
  console.log('麻雀', await pg.evaluate(() => { K.start('last'); const G = K.game; let bad = 0; for (let i = 0; i < 400; i++) { const c = {}; G.V.mahjong.init(c); if (c.opt.filter(t => G.isWin([...c.hand, t])).length !== 1 || c.hand.length !== 13) bad++; } return bad + ' / 400 が不良'; }));
  // 画面：上手な自動プレイの途中を撮る
  const run = (id, times) => pg.evaluate(async ([id, times]) => {
    K.start(id); const G = K.game, imgs = []; let t = 0;
    for (const at of times) { while (t < at) { t += 1 / 60; if (!K.isOver() && K.freeze <= 0) G.bot(0.95, 1 / 60); K.tick(1 / 60, false); } K.tick(0.001); imgs.push(document.getElementById('cv').toDataURL('image/jpeg', 0.9)); }
    return imgs;
  }, [id, times]);
  const fs = require('fs'), save = (n, a) => a.forEach((d, i) => fs.writeFileSync(OUT + '/' + n + i + '.jpg', Buffer.from(d.split(',')[1], 'base64')));
  save('press', await run('press', [2.4, 8, 16, 24, 31, 38, 45, 52])); save('day', await run('day', [4.1, 6.2, 8.2, 9.2, 13, 16, 18, 20, 22, 26.6, 30, 32, 34, 39.4, 43.7, 46.5]));
  // つぶれる途中：段ごとに、まとめて落とした瞬間から撮る
  save('crush', await pg.evaluate(() => { const imgs = [], cv = document.getElementById('cv'); for (const [st, ks, k] of [[0, ['can', 'tomato', 'egg'], 0.5], [1, ['tv', 'melon', 'piano'], 0.6], [2, ['car', 'vend'], 0.5], [3, ['house', 'snowman'], 0.5], [4, ['bldg', 'castle'], 0.55], [4, ['bldg', 'castle'], 2]]) { K.start('press'); const G = K.game, s = G.s; s.st = st; s.xp = G.T.need[st] * 0.8; s.rushed = true; G.update(0.001); s.w = 220; s.items = []; let x = K.W / 2 - ks.reduce((a, i) => a + G.I[i].w, 0) / 2; for (const i of ks) { const d = G.I[i]; s.items.push({ k: i, d, x: x + d.w / 2, sq: 1, gift: null, hint: 0 }); x += d.w; } s.mode = 'charge'; s.c = 1; G.up(); for (let i = 0; i < 60 && s.mode !== 'press'; i++) K.tick(0.005, false); while (s.mode === 'press' && s.pt < s.pd * k) K.tick(0.005, false); if (k > 1) for (let i = 0; i < 12; i++) K.tick(1 / 60, false); K.tick(0.0005); imgs.push(cv.toDataURL('image/jpeg', 0.9)); } return imgs; }));
  // 最後の一手だけ：場面ごと
  save('last', await pg.evaluate(async () => { const imgs = [], G = (K.start('last'), K.game); await new Promise(r => setTimeout(r, 300)); for (const k of [...Object.keys(G.V)]) { K.start('last'); for (let i = 0; i < 400 && G.c.k !== k; i++) { if (k === 'hanabi') G.s.left = 0; G.c.over = true; G.c.q = 0; G.c.ot = 9; G.update(0.001); } K.clearFx(); for (let i = 0; i < 40; i++) K.tick(1 / 60, false); K.tick(0.001); imgs.push(document.getElementById('cv').toDataURL('image/jpeg', 0.9)); } return imgs; }));
  // 本物の操作
  await pg.evaluate(() => { DOPA.menu(); DOPA.go(); });
  for (const id of ['press', 'last', 'day']) { await pg.click('[data-id=' + id + ']'); await pg.mouse.move(195, 400); await pg.mouse.down(); await pg.waitForTimeout(900); await pg.mouse.up(); await pg.waitForTimeout(300); await pg.click('#backBtn'); }
  await pg.click('[data-id=press]'); await pg.evaluate(() => { K.game.s.left = 0.1; K.game.s.got = { can: 3, tomato: 2, tv: 1, car: 1, ufo: 1, moon: 1 }; }); await pg.waitForTimeout(2600); await pg.screenshot({ path: OUT + '/result.png' }); await pg.click('#rAgain'); await pg.click('#backBtn');
  for (const [w, h] of [[1200, 700], [320, 480]]) { await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(150); await pg.screenshot({ path: OUT + '/m' + w + '.png' }); await pg.click('[data-id=day]'); await pg.waitForTimeout(2500); await pg.screenshot({ path: OUT + '/d' + w + '.png' }); await pg.click('#backBtn'); }
  console.log('errors', errs); await b.close(); if (errs.length) process.exit(1);
})();

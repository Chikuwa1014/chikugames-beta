/* ローポリ猫パラダイス 確かめ用（なかよし・子猫・家族）。dev フォルダは公開されない
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     node nekoparadise/dev/test-family.cjs [スクリーンショットを置く場所]
   描画のループを止めて、時間を自分で進める（描く速さに左右されない）。 */
const { chromium } = require('playwright');
const path = require('path');
const OUT = (process.argv[2] || path.join(require('os').tmpdir(), 'nekoparadise-family')) + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/nekoparadise/';
let bad = 0, n = 0; const errs = [];
const ok = (name, c, d) => { n++; if (!c) bad++; console.log((c ? '通った  ' : '通らない') + ' ' + name + (d !== undefined ? '  [' + d + ']' : '')); };

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver Message|status of 501/.test(m.text())) errs.push(m.text()); });
  const open = async () => {
    await pg.goto(URL); await pg.waitForFunction(() => window.NP && NP.world.ready && document.querySelector('.go'), null, { timeout: 90000 });
    await pg.evaluate(() => {
      NP.noAdapt = true; NP.world.engine.stopRenderLoop();
      window.run = (sec, each) => { for (let t = 0; t < sec; t += 1 / 30) { if (NP.birth.on) NP.birth.update(1 / 30); else if (!NP.menu) { NP.game.update(1 / 30); NP.ui.sitLabel(); NP.ui.tick(1 / 30); } each && each(t); } };
      window.draw = async () => { NP.world.update(1 / 30); await NP.world.scene.whenReadyAsync(); for (let i = 0; i < 12; i++) { NP.world.scene.render(); await new Promise(r => setTimeout(r, 16)); } };
      window.put = (x, y, z, yaw) => { const p = NP.game.p; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.yaw = yaw; p.sit = false; p.grounded = true; p.safe = { x, y, z }; NP.game.cam.yaw = yaw + 0.9; NP.game.snapCamera(); };
    });
  };
  const shot = async name => { await pg.evaluate(() => draw()); await pg.screenshot({ path: OUT + name + '.png' }); };
  const act = () => pg.evaluate(() => document.querySelector('#bAct').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

  await open(); await pg.evaluate(() => document.querySelector('.go').click());
  ok('はじめ：かぞく 0・近くに猫がいないと「座る」', await pg.evaluate(() => { run(0.2); return document.querySelector('#famN').textContent === '0' && document.querySelector('#bAct').textContent === '座る' && document.querySelector('#tag').hidden; }));
  ok('家族の計算：どの相手でも、ある模様だけが生まれる', await pg.evaluate(() => NP.level.cats.every(c => { for (let r = 0; r < 1; r += 0.01) if (!NP.COATS[NP.family.coatOf(c.skin, r)]) return false; return true; })));
  /* 14 匹ぜんぶに、同じ高さから近づける */
  const reach = await pg.evaluate(() => NP.level.cats.map(c => { for (let a = 0; a < 6.28; a += 0.3) { const x = c.x + Math.sin(a) * 0.6, z = c.z + Math.cos(a) * 0.6; put(x, c.y, z, a + 3.14); run(0.3); if (NP.family.near && NP.family.near.c === c) return true; } return c.n; }));
  ok('島の猫 14 匹ぜんぶのとなりに立って、すりすりできる', reach.length === 14 && reach.every(v => v === true), reach.join());

  /* ハチ（地面にいる）と仲よくなる */
  await pg.evaluate(() => { put(2.3, 0, -9.65, 0); run(0.3); });
  ok('近づくと、名前とハートの札が出て、ボタンが「すりすり」になる', await pg.evaluate(() => !document.querySelector('#tag').hidden && /ハチ.*♡♡♡/.test(document.querySelector('#tag').textContent) && document.querySelector('#bAct').textContent === 'すりすり'));
  await act(); await pg.evaluate(() => run(0.9)); await shot('1-rub');
  ok('すりすりの間は、主人公が動かない', await pg.evaluate(() => { NP.input.stick.y = 1; const z = NP.game.p.z; run(0.4); NP.input.stick.y = 0; return !!NP.family.act && Math.abs(NP.game.p.z - z) < 0.02; }));
  await pg.evaluate(() => run(1));
  ok('1 回でハートが 1 つ', await pg.evaluate(() => NP.family.love.hachiware === 1));
  for (let i = 0; i < 2; i++) { await act(); await pg.evaluate(() => run(2)); }
  ok('3 回で仲よし。ボタンが「家族に」になる', await pg.evaluate(() => NP.family.love.hachiware === 3 && document.querySelector('#bAct').textContent === '家族に'));
  await act(); await pg.evaluate(() => run(1.4)); await shot('2-family');
  await pg.evaluate(() => run(2.1)); await pg.waitForFunction(() => NP.birth.on, null, { timeout: 5000 });
  ok('生まれる場面が始まる。子猫はもう保存されている（途中で閉じても消えない）', await pg.evaluate(() => document.body.classList.contains('cine') && CG.ls.getJSON(NP.SAVE_KEY).fam.kids.length === NP.family.count() && NP.family.count() > 0));
  await pg.evaluate(() => run(6)); await pg.waitForTimeout(800); await shot('2b-night');
  ok('夜になって、相手が寝床にいる', await pg.evaluate(() => { const w = NP.world.cats[2].root.position, n = NP.level.nest; return NP.world.moodV.x > 0.9 && Math.hypot(w.x - n.x, w.z - n.z) < 0.6; }));
  await pg.evaluate(() => run(4.5)); await shot('2c-born');
  ok('1 匹めが寝床に出てくる', await pg.evaluate(() => { const r = NP.family.kids[0].cat.root, n = NP.level.nest; return r.scaling.x > 0.4 && Math.hypot(r.position.x - n.x, r.position.z - n.z) < 0.6; }));
  ok('最後まで見ると、カードが出る', await pg.evaluate(() => { run(14); return !document.querySelector('#birth').hidden && NP.world.moodV.x === 0; }));
  const kids = await pg.evaluate(() => NP.family.kids.map(k => k.d.n + ':' + k.d.skin));
  ok('子猫が 1〜3 匹うまれて、名前と模様が出る', kids.length >= 1 && kids.length <= 3 && await pg.evaluate(c => document.querySelectorAll('.kid').length === c && NP.menu, kids.length), kids.join(' '));
  await shot('3-birth');
  await pg.evaluate(() => document.querySelector('#birthOk').click()); await pg.waitForFunction(() => !NP.birth.on, null, { timeout: 5000 }); await pg.evaluate(() => run(0.4));
  ok('場面のあと、もとの場所と昼にもどる', await pg.evaluate(() => { const c = NP.level.cats[2], w = NP.world.cats[2].root.position, r = NP.world.cat.root.position, p = NP.game.p; return Math.hypot(w.x - c.x, w.z - c.z) < 0.01 && Math.hypot(r.x - p.x, r.z - p.z) < 0.01 && !NP.menu && !document.body.classList.contains('cine') && NP.world.hemi.intensity === 0.8; }));
  ok('子育て中は「すりすり」にもどる（続けて生まれない）', await pg.evaluate(() => document.querySelector('#bAct').textContent === 'すりすり' && /子育て中/.test(document.querySelector('#tag').textContent)));
  await shot('4-kittens');

  /* ついてくる */
  const f = await pg.evaluate(() => { put(2.3, 0, -10.4, 3.14); NP.game.cam.yaw = 3.14; NP.input.stick.y = 0.7; run(4.5); NP.input.stick.y = 0; run(1.5); const p = NP.game.p; return { z: p.z, d: NP.family.kids.map(k => +Math.hypot(k.b.x - p.x, k.b.z - p.z).toFixed(2)) }; });
  ok('歩くと、子猫がついてくる（2.5m 以内）', f.z < -13 && f.d.every(d => d < 2.5), JSON.stringify(f)); await shot('5-follow');
  const far = await pg.evaluate(() => { put(0, 0, 11, 0); run(6); const p = NP.game.p; return NP.family.kids.map(k => +Math.hypot(k.b.x - p.x, k.b.z - p.z).toFixed(2)); });
  ok('遠くへはなれても、追いついてくる', far.every(d => d < 3.5), far.join());
  ok('子猫が埋まったり浮いたりしない', await pg.evaluate(() => NP.family.kids.every(k => k.b.y > NP.H(k.b.x, k.b.z) - 0.01 && k.b.grounded)));

  /* 保存 → 読み直し */
  await pg.evaluate(() => { NP.family.kids[0].d.age = 200; NP.ui.save(); });
  await open();
  ok('読み直すと「つづきから」にかぞくの数が出る', await pg.evaluate(() => /かぞく/.test(document.querySelector('.go').textContent)), await pg.evaluate(() => document.querySelector('.go').textContent));
  await pg.evaluate(() => document.querySelector('.go.sub').click());
  ok('「さいしょから」は、家族がいると一度たしかめる', await pg.evaluate(() => !NP.started && /もう一度/.test(document.querySelector('.go.sub').textContent)));
  await pg.evaluate(() => { document.querySelector('.go').click(); run(1); });
  ok('子猫と仲よし度が戻る', await pg.evaluate(k => NP.family.kids.map(k => k.d.n + ':' + k.d.skin).join() === k && NP.family.love.hachiware === 3 && NP.family.kids[0].d.age >= 200, kids.join()));

  /* 育つ・旅に出す */
  const g = await pg.evaluate(() => { const F = NP.family, k = F.kids[0], s0 = k.s; k.d.age = F.GROW - 0.5; run(1.2); return { s0, s: k.s, kid: F.isKid(k), note: document.querySelector('#notes').textContent }; });
  ok('時間がたつと、おとなの大きさになる', !g.kid && g.s === 1 && g.s0 < 0.9 && /おとなになった/.test(g.note), JSON.stringify(g));
  const w = await pg.evaluate(() => { const F = NP.family, k = F.kids[0]; put(0, 0, -12, 0); let m = 0; run(60, () => { m = Math.max(m, Math.hypot(k.b.x - k.d.x, k.b.z - k.d.z)); }); return m; });
  ok('おとなは住みかのまわりで暮らす', w < 6, w.toFixed(1) + 'm');
  await pg.evaluate(() => document.querySelector('#famB').click()); await shot('6-list');
  ok('一覧に、子どもたちと島の猫 14 匹が出る', await pg.evaluate(c => !document.querySelector('#fam').hidden && document.querySelectorAll('#famK .row').length === c && document.querySelectorAll('#famF .row').length === 14, kids.length));
  const off = await pg.evaluate(() => { const q = () => document.querySelector('#famK .mini'); const a = NP.family.count(); q().click(); const b = NP.family.count(); q().click(); return [a, b, NP.family.count()]; });
  ok('「旅に出す」は 2 回おすと、1 匹へる', off[0] === off[1] && off[2] === off[0] - 1, off.join());
  await pg.evaluate(() => document.querySelector('#famX').click());

  /* とばす */
  const sk = await pg.evaluate(async () => { const F = NP.family; F.rest = {}; F.love.usumike = 3; const c = NP.level.cats.find(c => c.skin === 'usumike'), b = F.count(); put(c.x, c.y, c.z - 0.6, 0); run(0.3); F.doAct(); run(3.5); await new Promise(r => setTimeout(r, 500)); run(0.5); const on = NP.birth.on; document.querySelector('#skip').click(); return { on, card: !document.querySelector('#birth').hidden, more: F.count() - b, big: F.kids.slice(b).every(k => k.cat.root.scaling.x > 0.4) }; });
  ok('「とばす」で、すぐカードが出る（子猫はちゃんと増える）', sk.on && sk.card && sk.more >= 1 && sk.big, JSON.stringify(sk));
  await pg.evaluate(() => document.querySelector('#birthOk').click()); await pg.waitForFunction(() => !NP.birth.on, null, { timeout: 5000 });

  /* いっぱい（20 匹）：全部の模様をならべて撮る */
  const full = await pg.evaluate(() => {
    const F = NP.family, o = F.dump(); o.rest = {}; o.love.hachiware = 3; o.kids = Object.keys(NP.COATS).map((s, i) => ({ id: i, n: 'ねこ' + i, skin: s, eye: NP.cat.EYES[s], pa: 'calico', age: i < 10 ? 60 : 300, x: 0, z: -12 })); F.restore(o);
    put(2.3, 0, -9.65, 0); run(0.3); F.doAct(); run(3); const c = F.count(), note = document.querySelector('#notes').textContent;
    put(0, 0, -15.2, 0); NP.game.cam.yaw = 0; NP.game.cam.pitch = 0.5; NP.game.cam.dist = 4.4; run(0.1); F.kids.forEach((k, i) => { k.b.x = (i % 10 - 4.5) * 0.42; k.b.z = -13.9 + (i / 10 | 0) * 0.7; k.b.y = 0; k.b.yaw = 3.14 + (i % 3 - 1) * 0.5; k.wait = 99; k.goal = null; k.d.age = i < 10 ? 60 : 300; }); NP.game.snapCamera(); return { c, note };
  });
  ok('20 匹でいっぱい。それより増えず、お知らせが出る', full.c === 20 && /いっぱい/.test(full.note), JSON.stringify(full));
  await pg.evaluate(() => { const F = NP.family; F.kids.forEach(k => { k.cat.root.position.set(k.b.x, 0, k.b.z); k.cat.root.rotation.y = k.b.yaw; k.blob.position.set(k.b.x, 0.014, k.b.z); k.cat.play(k.d.id % 2 ? 'Sit' : 'Idle'); }); }); await shot('7-coats');
  ok('こわれた家族の保存でも止まらない', await pg.evaluate(() => { const F = NP.family; return [null, 5, { kids: [null, { skin: 'x' }, { skin: 'cream', age: 'a' }] }, { love: 3, kids: 'z' }].every(o => F.clean(o).kids.length === 0); }));
  ok('β0.2 までの保存（にぼしだけ）が読める', await pg.evaluate(() => { CG.ls.setJSON(NP.SAVE_KEY, { v: 1, nibo: [1, 2], saved: 1 }); const r = NP.ui.load(); return r.status === 'ok' && r.nibo.length === 2 && r.fam.kids.length === 0; }));
  ok('コンソールにエラーなし', !errs.length, errs.slice(0, 3).join(' / '));
  await br.close(); console.log('\n' + (bad ? '通らない ' + bad + ' 件 / ' : '全部通った ') + n + ' 件  画像：' + OUT); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e, errs); process.exit(2); });

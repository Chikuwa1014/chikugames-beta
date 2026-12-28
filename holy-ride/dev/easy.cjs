/* 初心者モードの確かめ。画面なし：いろいろな押し方で全コースを滑り、転ばないこと。画面あり：切りかえ・手ばなしで完走・記録が別に残ること
   使い方：NODE_PATH=$(npm root -g) node holy-ride/dev/easy.cjs [撮影の出力先] */
const path = require('path'), out = process.argv[2]; ['data', 'course', 'ride', 'easy'].forEach(f => require(path.join(__dirname, '../js', f + '.js'))); const HR = globalThis.HR, C = HR.course; let ng = 0;
const say = (n, ok, v = '') => { if (!ok) ng++; console.log(ok ? 'OK' : 'NG', n, v); };
const WAYS = { 手ばなし: () => ({}), 上へ少し: a => a.t > .1 && a.t < .5 ? { y: -1 } : {}, 上へ倒したまま: a => a.t > .1 ? { y: -1 } : {}, 右へ倒したまま: a => a.t > .1 ? { x: 1 } : {}, ななめとつかむ: a => a.t > .1 ? { x: 1, y: -1, jump: true } : { jump: true }, おそい宙返り: a => a.t > .6 && a.t < 1 ? { y: 1 } : {} };
for (const id of ['dawn', 'kemono', 'gake']) for (const who of ['gatasu', 'chinko']) for (const [n, f] of Object.entries(WAYS)) {
  C.load(id, 5); const r = new HR.Ride(who); r.easy = true; let air = 0, bad = 0, off = 0;
  while (!r.done && r.t < 400) { r.step(1 / 60, Object.assign({ x: 0, y: 0, jump: false }, r.mode === 'air' ? f(r.air) : {})); for (const e of r.ev) if (e.t === 'land' && e.real) { air++; if (e.q === 'sketchy') bad++; if (Math.abs(r.u) > C.w(r.s) + 1 && C.pipe(r.s) < .3) off++; } r.ev.length = 0; }
  say(`${id} ${who} ${n}`, r.done && !r.crashes && !bad && !off && air > 14, `跳んだ ${air}・転び ${r.crashes}・道の外 ${off}・${r.result().total} 点 ${r.result().rank}`);
}
for (let seed = 1; seed <= 12; seed++) {   // フリーライドは地形の種を変えて 4 km。闘気は減らさない
  C.load('free', seed); const r = new HR.Ride(seed % 2 ? 'gatasu' : 'chinko'); r.easy = true; r.ki = null; while (r.s < 4000 && r.t < 400) { if (C.ready < r.s + 1200) C.extend(r.s + 1200); r.step(1 / 60, { x: 0, y: 0, jump: false }); r.ev.length = 0; } say('free 種 ' + seed, r.crashes < 2, '転び ' + r.crashes);
}
(async () => {
  const { serve, launch } = require('./shot.cjs'), s = await serve(), b = await launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), url = `http://localhost:${s.address().port}/holy-ride/?manual&nointro&shot&seed=3&mobile&lang=ja`; p.on('pageerror', e => say('エラー', false, e.stack.slice(0, 300)));
  const open = async () => { await p.goto(url); await p.waitForFunction('window.ready', null, { timeout: 90000, polling: 200 }); await p.evaluate(() => HR.game.tick(1 / 60)); }, snap = async n => { if (out) { await p.evaluate(() => { for (let i = 0; i < 2; i++) HR.game.tick(1 / 60); }); await p.screenshot({ path: `${out}/easy_${n}.jpg`, type: 'jpeg', quality: 85 }); } };
  const T = k => p.evaluate(k => { const g = HR.game, sc = g.scene, rs = sc.render; sc.render = () => 0; for (let i = 0; i < k; i++) g.tick(1 / 60); sc.render = rs; return g.st; }, k), save = () => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith(HR.KEY)))));
  await open(); say('はじめはオフ', await p.textContent('#ezS') === 'オフ'); await p.click('#bEasy'); say('押すとオン', await p.textContent('#ezS') === 'オン'); await snap('title'); await open(); say('開き直してもオン', await p.textContent('#ezS') === 'オン');
  await p.click('#bStart'); await p.waitForTimeout(2100); await T(20); say('はじめの案内', /ひとりでに/.test(await p.textContent('#call'))); await snap('hint'); for (let i = 0; i < 40 && await p.evaluate(() => !(HR.game.r.mode === 'air' && HR.game.r.air.t > .4)); i++) await T(12); await snap('air');
  let st = ''; for (let i = 0; i < 60 && st !== 'result'; i++) st = await T(400); await snap('res'); const v = await save(); say('手をはなしたまま完走', st === 'result'); say('記録が別に残る', v.ez.b.dawn.gatasu > 0 && !v.best.gatasu, JSON.stringify([v.ez.b, v.best])); say('結果に書いてある', /初心者/.test(await p.textContent('#rc')));
  await p.click('#bTitle'); await T(2); const a = await p.textContent('#cb'); await p.click('#bEasy'); say('ベストが切りかわる', a !== await p.textContent('#cb'), a + ' → ' + await p.textContent('#cb'));
  const old = async best => { await p.evaluate(b => { const k = Object.keys(localStorage).find(k => k.endsWith(HR.KEY)); localStorage.setItem(k, JSON.stringify({ best: { gatasu: b }, bc: {}, free: {}, course: 'dawn', intro: 1, char: 'gatasu', plays: 3 })); }, best); await open(); return p.evaluate(() => !document.querySelector('.cs[data-k=kemono]').disabled); };
  say('前の基準で開いたコースは開いたまま', await old(30000)); say('前の基準に届いていなければ閉じたまま', !await old(27000));
  await b.close(); s.close(); console.log(ng ? 'NG ' + ng : '全部 OK'); process.exit(ng ? 1 : 0);
})();

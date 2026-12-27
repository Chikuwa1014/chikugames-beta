// 遊びのテスト。リポジトリ直下で python3 -m http.server 8770 を起動してから
//   node shisaku/gomibako-shooter/dev/test.cjs [組の番号 1〜5。なしで全部] [絵の保存先]
// 画面の描画を止めて、コマ（1/60 秒）を手で進めるので、GPU の無い所でも短い時間で終わる
const { chromium } = require('playwright');
const which = process.argv[2] ? [+process.argv[2]] : [1, 2, 3, 4, 5], out = process.argv[3] || '/tmp', URL_ = (process.env.BASE || 'http://localhost:8770') + '/shisaku/gomibako-shooter/?q=0';
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok ' : 'NG ', n, x); if (!v) bad++; };
const PARTS = {
  async 1(pg, ev, run) {   // 操作・ギミック・ボーナス・結果・やり直し
    await pg.click('#freeBtn'); await pg.waitForFunction(() => GOMI.G.mode === 'play'); const px = () => ev(() => GOMI.G.px), x0 = await px();
    await pg.keyboard.down('ArrowLeft'); await run(0.3); await pg.keyboard.up('ArrowLeft'); const x1 = await px(); await pg.keyboard.down('d'); await run(0.3); await pg.keyboard.up('d'); const x2 = await px(); ok('キーで動く', x1 < x0 - 60 && x2 > x1 + 60, [x0, x1, x2].map(Math.round));
    const bx = await pg.locator('#cv').boundingBox(), cx = bx.x + bx.width / 2, cy = bx.y + bx.height * 0.85; await pg.mouse.move(cx, cy); await pg.mouse.down(); await pg.mouse.move(cx + 60, cy, { steps: 4 }); await pg.mouse.up(); ok('ドラッグで動く', await px() > x2 + 40);
    await pg.keyboard.press('ArrowUp'); await run(0.1); const air = await ev(() => !!GOMI.G.air); await pg.keyboard.press('w'); await run(0.1); ok('ジャンプ・技', air && await ev(() => GOMI.G.tricksDone) === 1); await run(1);
    const put = (t, d) => ev(([t, d]) => { const M = GOMI, G = M.G; G.objs.forEach(o => o.dead = o.hit = true); G.objAcc = -1e9; G.time = 40; const o = M.spawnObj(t, G.px); o.vx = 0; o.y = M.PY - d; }, [t, d]);
    await put('kicker', 70); let seen = 0; for (let i = 0; i < 12; i++) { await run(0.1); if (await ev(() => GOMI.G.air && GOMI.G.air.hgt > 2)) seen = 1; } ok('キッカーで飛ぶ', seen); await run(1);
    const t0 = await ev(() => GOMI.G.tricksDone); await put('rail', 60); await run(0.7); const gr = await ev(() => !!GOMI.G.grind); await run(3); ok('レールで滑る', gr && await ev(() => GOMI.G.tricksDone) > t0);
    for (const t of ['cone', 'bike', 'puddle']) { const h = await ev(() => GOMI.G.objHits); await put(t, 60); await run(0.7); const s = await ev(() => GOMI.G.spd); ok(t + ' にぶつかる', await ev(() => GOMI.G.objHits) === h + 1 && s < 0.95, s.toFixed(2)); await run(1.5); }
    const u = await ev(() => { for (const k of ['rate', 'multi', 'speed', 'power', 'time']) GOMI.getItem({ kind: k }); return Object.values(GOMI.G.up).join(); }); ok('強化アイテム', u.split(',').every(v => +v >= 1), u);
    await ev(() => GOMI.getItem({ kind: 'bonus' })); await run(0.5); const a = await ev(() => GOMI.G.time); await run(1); ok('ボーナス中は時間が止まる', await ev(() => GOMI.G.time) >= a);
    await ev(() => { GOMI.G.bonus = 0; GOMI.G.time = 0.01; }); await run(2); ok('結果画面', await pg.isVisible('#mOver')); await pg.keyboard.press('r'); await run(0.2); ok('R でやり直し', await ev(() => GOMI.G.mode === 'play' && GOMI.G.gm === 'free' && GOMI.G.score < 500));
    await ev(() => { GOMI.G.dist = 7990; }); await run(1.2); await pg.waitForFunction(() => GOMI.V.S.theme === 1, null, { timeout: 15000 }); ok('FREE で街が変わる', await ev(() => GOMI.G.theme) === 1);
  },
  async 2(pg, ev, run) {   // STAGE・ボス
    await pg.click('#stageBtn'); ok('ステージ 100 こ・はじめは 1 だけ', await pg.locator('.sb').count() === 100 && await pg.locator('.sb:not([disabled])').count() === 1); await pg.click('.sb[data-n="1"]'); await pg.waitForFunction(() => GOMI.G.mode === 'play');
    await ev(() => { GOMI.G.dist = GOMI.G.info.goal * 10 + 5; }); await run(3); ok('ステージ 1 クリア・記録', await ev(() => GOMI.G.cleared && !!GOMI.SAVE.stages[1]) && await pg.isVisible('#mOver')); await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('Space'); await pg.waitForTimeout(100); ok('次のステージへ', await ev(() => GOMI.G.stage) === 2);
    await ev(() => GOMI.startMode('stage', 10)); await run(9); const hp = await ev(() => { const c = GOMI.G.cans.find(c => c.kind === 'boss'); return c && c.max; }); ok('ボスの体力は 1.1.0 と同じ', hp === 38, hp);
    await ev(() => { GOMI.G.cans.find(c => c.kind === 'boss').hp = 1; }); await ev(() => { for (let i = 0; i < 900 && !GOMI.G.bossKills; i++) { const c = GOMI.G.cans.find(c => c.kind === 'boss'); if (c) GOMI.G.px = c.x; GOMI.frame(1 / 60, 1); } }); await run(5); ok('ボスを倒してクリア', await ev(() => GOMI.G.cleared && !!GOMI.SAVE.stages[10])); await pg.screenshot({ path: out + '/gomi-clear.png' });
    await ev(() => { GOMI.showStages(); document.getElementById('sBack').click(); }); await pg.click('#skinBtn'); ok('きせかえ 8 種・解放', await pg.locator('.sk').count() === 8 && await pg.locator('.sk:not([disabled])').count() === 2); await pg.locator('.sk').nth(2).click(); ok('きせかえを選ぶ', await ev(() => GOMI.SAVE.skin) === 'neon'); await pg.click('#kBack'); await pg.click('#helpBtn'); ok('あそびかた', await pg.isVisible('#mHelp .rule')); await pg.click('#hBack');
    const s = await ev(() => JSON.parse(localStorage.getItem('gomibako-shooter-v1'))); ok('保存', s.stages[10] && s.skin === 'neon');
  },
  async 3(pg, ev, run) {   // DAILY：遊び方がちがっても、出方が同じ
    const seq = chase => ev(async chase => { await GOMI.startMode('daily'); const M = GOMI, G = M.G, A = [], B = [], s = new Set(); for (let i = 0; i < 60 * 70 && A.length < 30; i++) { G.time = 30; if (chase) { const t = G.cans.filter(k => k.y > -100 && k.y < M.PY - 60).sort((a, b) => b.y - a.y)[0]; if (t) G.px += Math.max(-7, Math.min(7, t.x - G.px)); } M.frame(1 / 60, 1); for (const c of G.cans) if (!s.has(c)) { s.add(c); if (c.kind !== 'boss') A.push((c.vx ? 'm' : Math.round(c.x)) + c.kind + c.max); } for (const o of G.objs) if (!s.has(o)) { s.add(o); B.push(o.type + (o.vx ? '' : Math.round(o.x))); } } return [A, B]; }, chase);
    const a = await seq(false), b = await seq(true), n = Math.min(a[0].length, b[0].length), m = Math.min(a[1].length, b[1].length); ok('ゴミ箱の出方が同じ', n >= 25 && a[0].slice(0, n).join() === b[0].slice(0, n).join(), n); ok('ギミックの出方が同じ', m >= 5 && a[1].slice(0, m).join() === b[1].slice(0, m).join(), m);
    await ev(() => GOMI.endGame()); await run(12); ok('DAILY の結果', /DAILY/.test(await pg.textContent('#oHead')) && await ev(() => GOMI.SAVE.dailyDays) === 1);
  },
  async 4(pg, ev, run) {   // 長く遊んでも物がたまらない・10 の街をぜんぶ通る
    const r = await ev(async () => { const M = GOMI, G = M.G, L = [], cnt = () => { let n = 0; M.V.gl.scene.traverse(() => n++); return n; }; for (let i = 0; i < 10; i++) { await M.startMode('stage', i * 10 + 5); for (let k = 0; k < 60 * 12; k++) { G.time = 30; G.dist = 100; const t = G.items[0] || G.cans.filter(c => c.y > -100 && c.y < M.PY - 60).sort((a, b) => b.y - a.y)[0]; if (t) G.px += Math.max(-8, Math.min(8, t.x - G.px)); if (k % 97 === 0) M.trickInput(); M.frame(1 / 60, 1); } M.frame(1 / 60); L.push([cnt(), M.V.gl.renderer.info.memory.geometries, M.V.gl.renderer.info.memory.textures, G.hits, G.rank]); } return L; }); console.log(JSON.stringify(r)); ok('物がたまらない', Math.max(...r.map(x => x[0])) < 420 && r[9][1] < 260); ok('10 の街で当たる', r.every(x => x[3] > 5));
  },
  async 5(pg, ev, run) {   // ガイド線：予想したゴミ箱に、ほんとうに当たる・ON/OFF
    const r = await ev(async () => { const M = GOMI, G = M.G; await M.startMode('free'); let n = 0, same = 0, bank = 0; for (let i = 0; i < 60; i++) { G.cans.forEach(c => c.dead = true); G.objAcc = G.spawnAcc = -1e9; G.time = 40; G.fireT = 1e9; G.el = 5; G.up = { rate: 0, multi: i % 21, speed: i % 21, power: 0 }; G.balls.forEach(b => b.done = true); M.frame(1 / 60, 1); G.slow = 0; const k = i % 4; M.mk(60 + (i * 37) % 240, { y: 60 + (i * 53) % 250, r: [16, 22, 11, 16][k], kind: ['n', 'big', 'gold', 'n'][k], vx: [0, 30, 160, -80][k], hp: 9, max: 9 }); const c = G.cans[G.cans.length - 1]; G.px = 40 + (i * 71) % 280; M.frame(1 / 60, 1); const g = M.guidePaths(), want = g.some(q => q.hit === c); if (want && g.some(q => q.hit && q.p.some((a, j) => j > 1 && (a[0] - q.p[j - 1][0]) * (q.p[1][0] - q.p[0][0]) < -1e-6))) bank++; M.autoFire(); const h0 = G.hits; for (let f = 0; f < 110; f++) M.frame(1 / 60, 1); n++; if ((G.hits > h0) === want) same++; } return [n, same, bank]; }); ok('ガイドの予想と結果が合う', r[1] >= r[0] - 2, r);
    ok('はじめは ON', await ev(() => !!GOMI.G.guide)); await pg.click('#gdBtn'); await run(0.05); ok('ボタンで OFF・保存', await ev(() => !GOMI.G.guide && JSON.parse(localStorage.getItem('gomibako-shooter-v1')).guide === false)); await pg.keyboard.press('g'); await run(0.05); ok('G キーで ON', await ev(() => !!GOMI.G.guide && GOMI.G.mode === 'play'));
  },
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(which.map(async k => {
    const pg = await (await b.newContext({ viewport: { width: 390, height: 780 } })).newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text())); await pg.route(/fonts\.g/, r => r.abort());
    await pg.goto(URL_); await pg.waitForFunction(() => window.GOMI, null, { timeout: 60000 }); await pg.evaluate(() => { GOMI.G.hold = true; document.getElementById('mLoad').hidden = true; });
    const run = s => pg.evaluate(n => { for (let i = 0; i < n; i++) GOMI.frame(1 / 60, 1); }, Math.round(s * 60)); await PARTS[k](pg, (f, a) => pg.evaluate(f, a), run); ok('組 ' + k + ' エラーなし', !errs.length, errs.slice(0, 3).join(' | '));
  })); await b.close(); console.log(bad ? 'NG ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });

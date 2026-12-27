/* ローポリ猫パラダイス 確かめ用スクリプト（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     node nekoparadise/dev/test.cjs [スクリーンショットを置く場所]
   Playwright の Chromium は WebGL のために --use-gl=angle --use-angle=swiftshader を付ける（FPS は低い。速さは見ない）。
   足場の道筋は dev/route-check.cjs（物理だけを node で）でも確かめる。 */
const { chromium } = require('playwright');
const path = require('path'), cp = require('child_process');
const OUT = (process.argv[2] || path.join(require('os').tmpdir(), 'nekoparadise-shots')) + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/nekoparadise/';
const results = [], errs = [];
const ok = (name, cond, detail) => { results.push({ name, ok: !!cond }); console.log((cond ? '通った  ' : '通らない') + ' ' + name + (detail !== undefined ? '  [' + detail + ']' : '')); };

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const watch = page => {
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver Message|status of 501/.test(m.text())) errs.push(m.type() + ' ' + m.text()); });
    page.on('requestfailed', r => errs.push('requestfailed ' + r.url()));
    page.on('response', r => { if (r.status() >= 400 && !/\/play$/.test(r.url()))   /* プレイ回数の送り先は、手元のサーバーには無い */ errs.push('http ' + r.status() + ' ' + r.url()); });
  };
  const P = page => page.evaluate(() => { const p = NP.game.p; return { x: p.x, y: p.y, z: p.z, g: p.grounded, sit: p.sit, vy: p.vy, safe: p.safe, got: NP.game.got.length, resp: NP.game.respawns }; });
  const tp = (page, x, y, z, yaw) => page.evaluate(([x, y, z, yaw]) => { const p = NP.game.p; p.x = x; p.y = y; p.z = z; p.vx = p.vz = p.vy = 0; p.grounded = false; p.sit = false; p.groundT = 0; p.safe = { x, y, z }; NP.game.cam.yaw = yaw || 0; p.yaw = yaw || 0; NP.game.snapCamera(); }, [x, y, z, yaw]);
  const ready = async page => { await page.waitForFunction(() => window.NP && NP.world && NP.world.ready && document.querySelector('.go'), null, { timeout: 90000 }); await page.evaluate(() => { NP.noAdapt = true; }); await page.waitForTimeout(800); };
  const settle = page => page.waitForFunction(() => NP.game.p.grounded, null, { timeout: 8000 });

  /* ================= PC ================= */
  {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
    const pg = await ctx.newPage(); watch(pg);
    await pg.goto(URL); await ready(pg);
    ok('PC：タイトルに題名と「はじめる」と版数が出る', await pg.evaluate(() => /ローポリ猫パラダイス/.test(document.querySelector('h1').textContent) && !!document.querySelector('.go') && document.querySelector('#ver').textContent === 'β0.4.1'), await pg.evaluate(() => document.querySelector('.go').textContent));
    ok('PC：タイトルに PC の操作説明が出て、スマホの説明は出ない', await pg.evaluate(() => { const a = document.querySelector('.pc-only'), b = document.querySelector('.touch-only'); return a.offsetParent !== null && getComputedStyle(b).display === 'none'; }));
    ok('戻るリンク「← ちくわゲームズ」', await pg.evaluate(() => { const a = document.querySelector('header a'); return a && a.textContent.indexOf('ちくわゲームズ') >= 0 && a.getAttribute('href') === '../'; }));
    await pg.screenshot({ path: OUT + 'pc-title.png' });
    await pg.click('.go'); await pg.waitForTimeout(1500);
    ok('PC：はじめるでタイトルが消えて、にぼし 0/12 が出る', await pg.evaluate(() => document.querySelector('#title').hidden && /0\/12/.test(document.querySelector('#nibo').textContent)), await pg.evaluate(() => document.querySelector('#nibo').textContent));
    await settle(pg);
    await pg.screenshot({ path: OUT + 'pc-play.png' });

    /* 歩く */
    let a = await P(pg);
    await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyW');
    let b = await P(pg);
    ok('PC：W で前へ歩く（z が増える）', b.z - a.z > 0.5, (b.z - a.z).toFixed(2) + 'm');
    /* 歩き（約 1.2m/s）と走り（約 3.5m/s） */
    const spd = await pg.evaluate(() => { const p = NP.game.p, I = NP.input; const out = {}; for (const run of [false, true]) { p.x = 0; p.z = -15; p.y = 0; p.vx = p.vz = p.vy = 0; p.grounded = true; const x0 = p.z; for (let i = 0; i < 90; i++) NP.step(p, { x: 0, z: 1, run }, 1 / 60); out[run ? 'run' : 'walk'] = p.speed; } return out; });
    ok('速さ：歩き 1.2m/s・走り 3.5m/s', Math.abs(spd.walk - 1.2) < 0.05 && Math.abs(spd.run - 3.5) < 0.05, JSON.stringify(spd));
    /* ジャンプの高さと距離（物理だけ） */
    const jmp = await pg.evaluate(() => { const p = NP.newPlayer(); p.x = 0; p.z = -15; for (let i = 0; i < 30; i++) NP.step(p, { x: 0, z: 0 }, 1 / 60); p.jumpBuf = 0.2; let maxY = 0, z0 = p.z, dist = 0; for (let i = 0; i < 120; i++) { NP.step(p, { x: 0, z: 1, run: false }, 1 / 60); maxY = Math.max(maxY, p.y); if (!p.grounded) dist = p.z - z0; if (p.grounded && i > 5) break; } const q = NP.newPlayer(); q.x = 0; q.z = -15; for (let i = 0; i < 30; i++) NP.step(q, { x: 0, z: 0 }, 1 / 60); q.jumpBuf = 0.2; let mx2 = 0; for (let i = 0; i < 120; i++) { NP.step(q, { x: 0, z: 0 }, 1 / 60); mx2 = Math.max(mx2, q.y); if (q.grounded && i > 5) break; } return { maxY, dist: p.z - z0, still: mx2 }; });
    ok('ジャンプ：高さ約 1.3m・歩きから前へ約 2m', Math.abs(jmp.maxY - 1.3) < 0.1 && jmp.dist > 1.7 && jmp.dist < 2.4, JSON.stringify(jmp));

    /* 木箱に乗る：低い木箱 crateA（高さ 0.6）へ W で歩いて Space */
    await tp(pg, 3.0, 0, -4.4, 0); await settle(pg);
    await pg.keyboard.down('KeyW');
    await pg.waitForFunction(() => NP.game.p.z > -3.12, null, { timeout: 8000 });   // 木箱の壁に当たって止まるまで歩く
    await pg.keyboard.press('Space');
    await pg.waitForFunction(() => NP.game.p.z > -2.6 && (window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true })), true), null, { timeout: 8000 }).catch(() => { }); await pg.keyboard.up('KeyW');   // 木箱の上に来たコマで手をはなす（描画がおそい環境でも通りすぎない）
    await pg.waitForTimeout(1200);
    b = await P(pg);
    ok('PC：歩いてジャンプで木箱の上に乗れる（y が 0.6 になる）', b.y > 0.55 && b.y < 0.65 && b.g, 'y=' + b.y.toFixed(2) + ' x=' + b.x.toFixed(2) + ' z=' + b.z.toFixed(2));
    await pg.screenshot({ path: OUT + 'pc-crate.png' });
    /* 続けて、次の木箱・小屋の屋根へ（高さ 1.3 → 2.1） */
    await tp(pg, 3.0, 1.3, -1.0, 0); await settle(pg);
    await pg.keyboard.down('KeyD'); await pg.waitForTimeout(200); await pg.keyboard.press('Space'); await pg.waitForTimeout(1800); await pg.keyboard.up('KeyD');
    b = await P(pg);
    ok('PC：木箱から小屋の屋根へ跳び移れる（y が 2.1 になる）', b.y > 2.05 && b.y < 2.15, 'y=' + b.y.toFixed(2) + ' x=' + b.x.toFixed(2));
    await pg.screenshot({ path: OUT + 'pc-shed-roof.png' });

    /* 低い塀（高さ 0.5）：押しこむと小さく跳んで乗る */
    await pg.evaluate(() => { window.__max = 0; (function f() { __max = Math.max(__max, NP.game.p.y); requestAnimationFrame(f); })(); });
    await tp(pg, -3.6, 0, -5.5, 0); await settle(pg);
    await pg.evaluate(() => { window.__max = 0; });
    await pg.keyboard.down('KeyD'); await pg.waitForTimeout(2200); await pg.keyboard.up('KeyD');
    const mx = await pg.evaluate(() => window.__max);
    ok('PC：高さ 0.5m の低い壁は、押しこむと小さく跳んで乗る', mx > 0.45 && mx < 0.8, 'いちばん高い y=' + mx.toFixed(2));
    /* 段差 0.15m 以下は跳ばずに乗る（高さ 0.1 の仮の箱で） */
    const stp = await pg.evaluate(() => { NP.level.cols.push({ n: 'tmp', x0: 3, x1: 5, z0: -16.5, z1: -15.5, y0: -1, y1: 0.12 }); const p = NP.newPlayer(); p.x = 2.2; p.z = -16; p.y = 0; p.grounded = true; let mxy = 0; for (let i = 0; i < 120; i++) { NP.step(p, { x: 1, z: 0 }, 1 / 60); mxy = Math.max(mxy, p.y); } NP.level.cols.pop(); return { x: p.x, mxy }; });
    ok('0.12m の段は跳ばずにそのまま乗り越える', stp.x > 4 && stp.mxy < 0.14, JSON.stringify(stp));

    /* 座る */
    await tp(pg, 0, 0, -14, 0); await settle(pg);
    await pg.keyboard.press('KeyE'); await pg.waitForTimeout(400);
    let s1 = (await P(pg)).sit;
    await pg.screenshot({ path: OUT + 'pc-sit.png' });
    await pg.keyboard.press('KeyE'); await pg.waitForTimeout(400);
    let s2 = (await P(pg)).sit;
    ok('E で座り、もう一度で立つ', s1 === true && s2 === false, s1 + '→' + s2);

    /* カメラ：壁のそばで、間に物があれば寄る */
    await tp(pg, 6.0, 0, -2.9, Math.PI); await settle(pg); await pg.waitForTimeout(600);
    const cd = await pg.evaluate(() => { NP.game.updateCamera(1, true); return { d: NP.game.camDist, want: NP.game.cam.dist }; });
    ok('カメラ：後ろが壁のとき、めり込まず猫に寄る', cd.d < 1.2 && cd.d >= 0.6, JSON.stringify(cd));
    await tp(pg, 0, 0, -14, 0);
    const cdopen = await pg.evaluate(() => { NP.game.updateCamera(1, true); return NP.game.camDist; });
    ok('カメラ：ひらけた所では決まった距離', Math.abs(cdopen - 3.4) < 0.01, cdopen.toFixed(2));
    /* マウスのドラッグでカメラが回る */
    const y0 = await pg.evaluate(() => NP.game.cam.yaw);
    await pg.mouse.move(640, 360); await pg.mouse.down(); await pg.mouse.move(760, 360, { steps: 6 }); await pg.mouse.up();
    const y1 = await pg.evaluate(() => NP.game.cam.yaw);
    ok('マウスのドラッグでカメラの向きが変わる', Math.abs(y1 - y0) > 0.3, (y1 - y0).toFixed(2));

    /* 海に落ちたら、少し前の安全な地面へ戻る */
    await tp(pg, 21.5, 0, 0, 0); await settle(pg); await pg.waitForTimeout(700);
    const r0 = (await P(pg)).resp;
    await pg.keyboard.down('KeyD'); await pg.keyboard.down('ShiftLeft');
    await pg.waitForFunction(n => NP.game.respawns > n, r0, { timeout: 20000 }).catch(() => { });
    await pg.keyboard.up('KeyD'); await pg.keyboard.up('ShiftLeft');
    await pg.waitForTimeout(800);
    b = await P(pg);
    ok('海へ落ちたら戻る（島の上・y が 0 付近・落ち続けない）', b.resp === r0 + 1 && b.y > -0.6, 'resp=' + b.resp + ' x=' + b.x.toFixed(2) + ' y=' + b.y.toFixed(2));
    await pg.screenshot({ path: OUT + 'pc-respawn.png' });

    /* にぼし */
    await pg.evaluate(() => { localStorage.removeItem('nekoparadise-save'); NP.game.setGot([]); NP.ui.count(); });
    await tp(pg, -3.5, 0, -9.5, 0);
    await pg.waitForFunction(() => NP.game.got.length >= 1, null, { timeout: 8000 }).catch(() => { });
    b = await P(pg);
    ok('にぼしに触れると拾えて、数が増える（1/12）', b.got === 1 && /1\/12/.test(await pg.evaluate(() => document.querySelector('#nibo').textContent)), b.got);
    ok('拾った分が localStorage に保存される（キー nekoparadise-save・版つき）', await pg.evaluate(() => { const d = JSON.parse(localStorage.getItem('nekoparadise-save') || 'null'); return d && d.v === 1 && d.nibo.length === 1 && d.nibo[0] === 0; }));
    await pg.screenshot({ path: OUT + 'pc-nibo.png' });
    await pg.reload(); await ready(pg);
    ok('読み直すと「つづきから」が出て、にぼしの数が戻る', await pg.evaluate(() => document.querySelector('.go').textContent.indexOf('つづきから') >= 0), await pg.evaluate(() => document.querySelector('.go').textContent));
    await pg.click('.go'); await pg.waitForTimeout(600);
    ok('つづきから：1/12', await pg.evaluate(() => NP.game.got.length === 1 && /1\/12/.test(document.querySelector('#nibo').textContent)));
    /* 灯台の上まで：道筋の順に足場へ（物理で）。にぼし 12 個を全部拾うとお祝い */
    await pg.evaluate(() => { NP.level.nibo.forEach((d, i) => { const p = NP.game.p; p.x = d.x; p.y = d.y; p.z = d.z; p.vy = 0; NP.game.update(0.02); }); });
    await pg.waitForTimeout(500);
    ok('12 個ぜんぶ拾うとお祝いが出る', await pg.evaluate(() => !document.querySelector('#cele').hidden && NP.game.got.length === 12 && /12\/12/.test(document.querySelector('#nibo').textContent)));
    await pg.screenshot({ path: OUT + 'pc-celebrate.png' });
    await ctx.close();
  }

  /* ================= スマホ横（iPhone 14 相当の横向き） ================= */
  {
    const ctx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
    const pg = await ctx.newPage(); watch(pg);
    await pg.goto(URL); await ready(pg);
    ok('スマホ横：タッチ端末の判定（body.touch）・スマホの説明が出る', await pg.evaluate(() => document.body.classList.contains('touch') && getComputedStyle(document.querySelector('.touch-only')).display !== 'none' && document.querySelector('.pc-only').offsetParent === null));
    ok('スマホ横：「横にしてください」は出ない', await pg.evaluate(() => getComputedStyle(document.querySelector('#rotate')).display === 'none'));
    await pg.screenshot({ path: OUT + 'phone-title.png' });
    await pg.tap('.go'); await pg.waitForTimeout(1500); await settle(pg);
    ok('スマホ横：スティック・ジャンプ・座るボタンが出る', await pg.evaluate(() => ['#stick', '#bJump', '#bAct'].every(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 40 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })));
    ok('スマホ横：ジャンプボタンは大きい（96px 以上）', await pg.evaluate(() => document.querySelector('#bJump').getBoundingClientRect().width >= 96));
    await pg.screenshot({ path: OUT + 'phone-play.png' });
    /* スティックで歩く（合成の pointer イベント。小さく倒す＝歩き、大きく倒す＝走り） */
    const sc = await pg.evaluate(() => { const r = document.querySelector('#stick').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
    const ptr = (type, x, y, id) => pg.evaluate(([type, x, y, id]) => { const cv = document.querySelector('#cv'); cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true })); }, [type, x, y, id]);
    await tp(pg, 0, 0, -14, 0); await settle(pg);
    let a = await P(pg);
    await ptr('pointerdown', sc.x, sc.y - sc.r * 0.45, 7); await pg.waitForTimeout(2000);
    const slow = await pg.evaluate(() => NP.game.p.speed);
    await ptr('pointermove', sc.x, sc.y - sc.r * 0.98, 7); await pg.waitForTimeout(1500);
    const fast = await pg.evaluate(() => NP.game.p.speed);
    await ptr('pointerup', sc.x, sc.y - sc.r, 7); await pg.waitForTimeout(500);
    b = await P(pg);
    ok('スマホ横：スティックで前へ歩ける（z が増える）', b.z - a.z > 0.8, (b.z - a.z).toFixed(2) + 'm');
    ok('スマホ横：小さく倒すと歩き・大きく倒すと走り', slow > 0.9 && slow < 1.5 && fast > 3, 'walk=' + slow.toFixed(2) + ' run=' + fast.toFixed(2));
    /* 画面右側のドラッグでカメラ */
    const yy0 = await pg.evaluate(() => NP.game.cam.yaw);
    await ptr('pointerdown', 600, 200, 9); await ptr('pointermove', 700, 200, 9); await ptr('pointerup', 700, 200, 9);
    const yy1 = await pg.evaluate(() => NP.game.cam.yaw);
    ok('スマホ横：画面右側のドラッグでカメラが回る', Math.abs(yy1 - yy0) > 0.3, (yy1 - yy0).toFixed(2));
    /* ジャンプボタン（タップ） */
    await tp(pg, 0, 0, -14, 0); await settle(pg);
    await pg.evaluate(() => { window.__max = 0; (function f() { __max = Math.max(__max, NP.game.p.y); requestAnimationFrame(f); })(); });
    await pg.tap('#bJump'); await pg.waitForTimeout(1500);
    const jm = await pg.evaluate(() => window.__max);
    ok('スマホ横：ジャンプボタンで跳ぶ', jm > 1.0, jm.toFixed(2));
    await pg.tap('#bAct'); await pg.waitForTimeout(500);
    const sit = (await P(pg)).sit, lab = await pg.evaluate(() => document.querySelector('#bAct').textContent);
    ok('スマホ横：行動ボタンで座る（もう一度で立つ）', sit === true && lab === '立つ', lab);
    await pg.screenshot({ path: OUT + 'phone-sit.png' });
    await pg.tap('#bAct'); await pg.waitForTimeout(300);
    ok('スマホ横：もう一度押すと立つ', (await P(pg)).sit === false);
    await tp(pg, 6.0, 2.1, -1.0, 0.8); await settle(pg); await pg.waitForTimeout(500);
    await pg.screenshot({ path: OUT + 'phone-high.png' });
    await ctx.close();
  }

  /* ================= スマホ縦（横にしてくださいの画面） ================= */
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const pg = await ctx.newPage(); watch(pg);
    await pg.goto(URL); await ready(pg);
    ok('スマホ縦：「よこ向きにしてあそんでね」の画面が出る', await pg.evaluate(() => { const r = document.querySelector('#rotate'); return getComputedStyle(r).display !== 'none' && /よこ向き/.test(r.textContent); }));
    await pg.screenshot({ path: OUT + 'phone-portrait.png' });
    await ctx.close();
  }

  await br.close();

  /* 足場の道筋（node の物理だけ） */
  let rc = '', rcOk = true;
  try { rc = cp.execFileSync('node', [path.join(__dirname, 'route-check.cjs')], { encoding: 'utf8' }); } catch (e) { rc = e.stdout || String(e); rcOk = false; }
  ok('足場の道筋：地面から灯台のてっぺんまで、ジャンプで順に渡れる（route-check.cjs）', rcOk && /全部通った/.test(rc), rc.trim().split('\n').pop());

  ok('コンソールにエラー・警告が出ない', errs.length === 0, errs.length ? errs.slice(0, 5).join(' | ') : '');
  const bad = results.filter(r => !r.ok);
  console.log('\n' + (bad.length ? '通らない ' + bad.length + ' 件 / ' + results.length : '全部通った ' + results.length + ' 件') + '  画像：' + OUT);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

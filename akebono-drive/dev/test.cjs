/* アケボノドライブの確かめ（dev は公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かして `node akebono-drive/dev/test.cjs [画像の置き場所]`
   描画の輪を止めて AD.game / AD.frame で時間を進める。3Dの描画は GPU なしだと遅いので、速さは見ない。 */
const { chromium } = require('playwright'), path = require('path');
const OUT = (process.argv[2] || path.join(require('os').tmpdir(), 'akebono-drive-shots')) + '/'; require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/akebono-drive/';
let bad = 0; const errs = [], ok = (n, c, d) => { if (!c) bad++; console.log((c ? '通った  ' : '通らない') + ' ' + n + (d !== undefined ? '  [' + d + ']' : '')); };
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async opt => {
    const pg = await (await br.newContext({ locale: 'ja-JP', ...opt })).newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|501/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    await pg.addInitScript(() => { let v; Object.defineProperty(window, 'AD', { get() { return v; }, set(x) { v = x; x.stopLoop = true; } }); });
    await pg.goto(URL + (opt.stage ? '?stage=' + opt.stage : '')); await pg.waitForFunction(w => document.querySelector('#start').textContent === w, opt.locale === 'en-US' ? 'Drive' : '走る', { timeout: 90000 }); return pg;
  };
  const pc = async () => {
    const pg = await open({ viewport: { width: 1280, height: 720 } });
    await pg.click('#start'); await pg.waitForTimeout(1200);
    const a = await pg.evaluate(() => ({ p: AD.audio.el.paused, t: AD.audio.el.currentTime, d: AD.audio.el.duration }));
    ok('「走る」で曲が鳴る', !a.p && a.t > .3, a.t.toFixed(2) + ' / ' + a.d.toFixed(1) + '秒');
    const s = await pg.evaluate(() => { AD.game.step(.02); return Math.abs(AD.game.t - AD.audio.el.currentTime); }); ok('時間が曲の秒に合う', s < .25, s.toFixed(3));
    const lab = () => pg.textContent('#bMute'); await pg.click('#bMute'); await pg.waitForTimeout(900);
    const m = await pg.evaluate(() => ({ s: AD.audio.el.src === AD.audio.url.inst && AD.audio.url.inst !== AD.audio.url.song, p: AD.audio.el.paused, e: Math.abs(AD.audio.el.currentTime - AD.game.t), t: AD.audio.el.currentTime })); ok('走りながら歌なしに切りかわり、同じ秒から続く', m.s && !m.p && m.t > 1 && m.e < 1.5 && await lab() === '曲：歌なし', JSON.stringify(m));
    await pg.click('#bMute'); ok('曲を消せる', await pg.evaluate(() => AD.audio.el.muted) && await lab() === '曲：オフ'); await pg.click('#bMute'); await pg.waitForTimeout(300); ok('歌ありにもどる', await pg.evaluate(() => !AD.audio.el.muted && AD.audio.el.src === AD.audio.url.song));
    await pg.keyboard.press('KeyC'); ok('C で車内視点', await pg.evaluate(() => AD.game.view === 1)); await pg.keyboard.press('KeyC');
    const d = async k => { const a = await pg.evaluate(() => AD.game.d); await pg.keyboard.down(k); await pg.evaluate(() => { for (let i = 0; i < 12; i++) AD.game.step(.03); }); await pg.keyboard.up(k); return (await pg.evaluate(() => AD.game.d)) - a; };
    ok('→ で右、← で左', (await d('ArrowRight')) > .3 && (await d('ArrowLeft')) < 0);
    /* 曲の最後まで、前の車をよける簡単な運転で通す（描画なし） */
    const run = (mode, way) => pg.evaluate(([mode, way]) => {
      const B = () => way === 'ramp' ? -AD.T.K * AD.smooth(1470, 1660, G.u) : 0;   // 分岐で左へ寄るか
      AD.audio.stop(); AD.begin(); AD.audio.stop(); const G = AD.game, log = [], K = { gas: 'KeyW', brake: 'KeyS' }[mode], ev = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }));
      if (K) ev('keydown', K); const br = mode === 'cruise' || mode === 'gas'; let fin = null, wall = 0, min = 99; const of = AD.onFinish; AD.onFinish = r => { fin = r; of(r); };
      for (let i = 0; i < 4200 && !fin; i++) {
        const ah = l => { const a = G.npc.filter(o => (o.r === G.r || o.u < 1900) && Math.abs(o.d - B() - l) < 1.5 && o.u > G.u - 8).map(o => o.u - G.u); return a.length ? Math.min(...a) : 999; }, L = AD.T.LANES;
        const me = G.d - B() < 0 ? 0 : 1, to = mode === 'none' ? me : (ah(L[me]) < 55 && ah(L[1 - me]) > ah(L[me]) + 12) ? 1 - me : me, e = L[to] + B() - G.d;
        ev('keyup', 'KeyA'); ev('keyup', 'KeyD'); if (mode !== 'none' && Math.abs(e) > .25) ev('keydown', e > 0 ? 'KeyD' : 'KeyA');
        if (br) { const h = ah(L[me]) < 17 + (G.v - 20) && ah(L[to]) < 40; ev(h ? 'keydown' : 'keyup', 'KeyS'); } G.step(1 / 30); if (i % 300 === 0) log.push([Math.round(G.t), Math.round(G.u), G.npc.length].join(':')); min = Math.min(min, G.v); if (![G.u, G.d, G.v].every(Number.isFinite)) return { nan: i };
      }
      for (const c of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) ev('keyup', c); AD.onFinish = of; return { fin, r: G.r, t: G.t, u: G.u, log: log.join(' '), min };
    }, [mode, way]);
    for (const [m, w] of [['gas', 'main'], ['brake', 'main'], ['none', 'main'], ['gas', 'ramp'], ['cruise', 'main'], ['cruise', 'ramp']]) { const r = await run(m, w); ok('曲の終わりで結果が出る（' + m + '・' + w + '）', r.fin && r.t > 115 && r.t < 116 && r.r === (m === 'brake' ? 'main' : w), JSON.stringify(r)); }
    ok('結果の画面', await pg.evaluate(() => !document.querySelector('#fin').hidden && /km/.test(document.querySelector('#finP').textContent)));
    /* 走りをPVで見る */
    const film = await pg.evaluate(() => {
      const G = AD.game, S = AD.replay.snaps, end = G.u; document.querySelector('#bFilm').click(); AD.audio.stop(); const st = G.state, cuts = new Set(); let gap = 0, bad = 0, n = 0;
      for (let t = 0; t < 118; t += .25) { G.t = t; G.step(0); const v = AD.replay.camera(G); cuts.add(AD.replay.shot.i); const s = S.find(x => x.t >= t); if (s) gap = Math.max(gap, Math.abs(s.u - G.u)); if (!v.incar && ![...v.eye, ...v.look, v.fov].every(Number.isFinite)) bad++; n++; }
      return { st, cuts: cuts.size, gap, bad, n, ui: document.body.classList.contains('film') && document.querySelector('#fin').hidden };
    });
    ok('走りをPVで見る：16カット、記録と同じ所を走る', film.st === 'film' && film.cuts === 16 && film.gap < 4 && !film.bad && film.ui, JSON.stringify(film));
    ok('PVが終わると結果にもどる', await pg.evaluate(() => { AD.game.t = AD.replay.END; AD.game.step(.01); AD.frame(.01); return AD.game.state === 'leave' && !document.querySelector('#fin').hidden && !document.body.classList.contains('film') && document.querySelector('#film').hidden; }));
    await pg.click('#bFilm'); await pg.evaluate(() => AD.frame(.01)); await pg.mouse.move(300, 300); await pg.click('#bClose'); ok('PVを途中でとじられる', await pg.evaluate(() => AD.game.state === 'leave' && !document.querySelector('#fin').hidden && AD.audio.el.paused));
    /* 分岐：1330〜分かれ目で、道いっぱいに動ける。橋脚はほかの道に立たない */
    const fork = await pg.evaluate(() => { const G = AD.game, T = AD.T, out = []; for (const [u, key] of [[1600, 'KeyA'], [1600, 'KeyD'], [1800, 'KeyA'], [1800, 'KeyD']]) { AD.begin(); AD.audio.stop(); G.npc = []; G.sp = 999; G.u = u; G.d = key === 'KeyA' ? 1.75 : -13; G.v = 0; dispatchEvent(new KeyboardEvent('keydown', { code: key })); let h = 0; for (let i = 0; i < 400 && !G.hits; i++) { G.v = 20; G.u = u; G.step(.02); h = G.hits; } dispatchEvent(new KeyboardEvent('keyup', { code: key })); const q = AD.course(G.u, G.d, {}, G.r), e = key === 'KeyA' ? AD.at('main', G.u, -21.6, {}) : AD.at('main', G.u, -T.MEDIAN, {}); out.push(+Math.hypot(q.x - e.x, q.z - e.z).toFixed(2)); } return out; });
    ok('分岐で、見えている壁まで寄れる', fork.every(x => x > .85 && x < 1.3), fork.join());
    const seam = await pg.evaluate(() => { let m = 0; for (const [r, d] of [['main', 0], ['ramp', -AD.T.K]]) { AD.begin(); AD.audio.stop(); const G = AD.game; G.npc = []; G.sp = 999; G.u = 1650; G.d = d + 3; let p = null; while (G.u < 2050) { G.step(1 / 60); const q = AD.course(G.u, G.d, {}, G.r); if (p) m = Math.max(m, Math.hypot(q.x - p.x, q.z - p.z)); p = q; } if (G.r !== r || G.hits) return 'x' + r; } return m; });
    ok('分かれ目で車がとばない', seam < .8, String(seam));
    ok('橋脚が道と重ならない', await pg.evaluate(() => AD.w.piers.every(([r, s]) => { const q = AD.at(r, s, 0, {}); return ['main', 'ramp', 'rampB'].every(n => { if (n === r) return true; const P = AD.PATHS[n], o = n === 'main' ? -1500 : 0; for (let k = 0; k <= P.n; k++) if (Math.hypot(P.X[k] - q.x, P.Z[k] - q.z) < (n === 'main' ? 14.5 : 8.7) && AD.height(n, k + o) < q.y - 1) return false; return true; }); })));
    ok('非常駐車帯で、見えている壁まで寄れる', await pg.evaluate(() => { const T = AD.T, u = T.BAY + 35; return AD.limits(u, 'main')[0] < AD.limits(T.BAY - 5, 'main')[0] - 2.9 && Math.abs(AD.limits(u, 'main')[0] + T.MID - AD.mainLeft(u) - 1.05) < .01; }));
    ok('標識が壁に埋まらない', await pg.evaluate(() => AD.w.speedSigns.every(s => s.y > s.wall)));
    await pg.click('#again'); ok('もう一度走れる', await pg.evaluate(() => AD.game.state === 'drive' && AD.game.t < 1 && document.querySelector('#fin').hidden));
    await pg.click('#bDial'); ok('メーターに切りかわり、針が速さを指す', await pg.evaluate(() => { AD.game.v = 25; AD.hud(AD.game); const a = +document.querySelector('[data-n]').getAttribute('transform').match(/-?[\d.]+/)[0]; return getComputedStyle(document.querySelector('#hud')).display === 'none' && Math.abs(a - AD.meter.ang(90)) < .3 && document.querySelector('[data-v]').textContent === '90'; }));
    await pg.keyboard.press('KeyM'); ok('M で数字にもどる', await pg.evaluate(() => getComputedStyle(document.querySelector('#dial')).display === 'none'));
    /* PVの最後と同じ、走り去る場面 */
    await pg.evaluate(() => { AD.audio.stop(); const G = AD.game; G.r = 'ramp'; G.d = -13; G.t = 106; G.u = 2860; G.npc = []; G.sp = 99; AD.stream(G.u, true); for (let i = 0; i < 30; i++) G.step(.04); for (let i = 0; i < 3; i++) AD.frame(.03); }); await pg.waitForTimeout(200); await pg.screenshot({ path: OUT + 'leave1.png' });
    await pg.evaluate(() => { for (let i = 0; i < 100; i++) AD.game.step(.045); for (let i = 0; i < 3; i++) AD.frame(.03); }); await pg.waitForTimeout(200); await pg.screenshot({ path: OUT + 'leave2.png' });
    await pg.evaluate(() => { for (let i = 0; i < 90; i++) AD.game.step(.05); for (let i = 0; i < 2; i++) AD.frame(.03); }); await pg.waitForTimeout(2600); await pg.screenshot({ path: OUT + 'fin.png' });
  };
  /* 面の移り変わり：1つ目の面を直進 → 結果に「湾岸へ進む」→ 湾岸を走りきる → PV → 1つ目の面へもどる */
  const bay = async () => {
    const pg = await open({ viewport: { width: 844, height: 390 }, hasTouch: true }), until = d => pg.evaluate(d => { AD.audio.stop(); const G = AD.game; let n = 0, k = 0; while (!G.done && n++ < 5000) { G.inv = 9; if (d !== null && G.u > 1450) G.d += Math.max(-.12, Math.min(.12, d - G.d)); if (AD.stage.id === 'bay') { const q = AD.course(G.u, G.d, {}, G.r); k = Math.max(k, Math.abs(q.p)); } G.step(1 / 30); } return { t: G.t, u: G.u, r: G.r, slope: k, ok: G.done && [G.u, G.d, G.v].every(Number.isFinite) }; }, d);
    const vis = q => pg.evaluate(q => !document.querySelector(q).hidden, q);
    ok('はじめは面の切りかえを出さない', !await vis('#bStage'));
    await pg.click('#start'); let r = await until(-13); ok('ランプへ行くと、次の面は出ず、行き方を伝える', r.ok && r.r === 'ramp' && !await vis('#bNext') && await vis('#finN'), JSON.stringify(r));
    await pg.click('#again'); r = await until(0); ok('直進すると「湾岸へ進む」が出る', r.ok && r.r === 'main' && await vis('#bNext') && !await vis('#finN'), JSON.stringify(r));
    ok('スマホの大きさで、結果のボタンが画面に収まる', await pg.evaluate(() => [...document.querySelectorAll('#fin button')].every(b => { const r = b.getBoundingClientRect(); return b.hidden || (r.top > 0 && r.bottom < innerHeight && r.left > 0 && r.right < innerWidth); }))); await pg.waitForTimeout(2600); await pg.screenshot({ path: OUT + 'next.png' });
    await pg.click('#bNext'); await pg.waitForFunction(() => AD.stage.id === 'bay' && AD.game.state === 'drive', null, { timeout: 60000 }); await pg.waitForTimeout(700);
    const a = await pg.evaluate(() => ({ src: AD.audio.el.src === AD.audio.urls.bay.song, p: AD.audio.el.paused, d: AD.audio.el.duration })); ok('湾岸の曲が鳴る', a.src && !a.p && Math.abs(a.d - 120) < .3, JSON.stringify(a));
    r = await until(null); ok('湾岸を走りきる', r.ok && r.r === 'main' && r.t > 115 && r.slope > .02 && r.slope < .06 && !await vis('#bNext') && !await vis('#finN') && /WANGAN/.test(await pg.textContent('#fin h2')), JSON.stringify(r));
    const f = await pg.evaluate(() => { document.querySelector('#bFilm').click(); AD.audio.stop(); const G = AD.game, cuts = new Set(); let bad = 0, wet = 0; for (let t = 0; t < 118; t += .25) { G.t = t; G.step(0); const v = AD.replay.camera(G); cuts.add(AD.replay.shot.i); if (!v.incar) { if (![...v.eye, ...v.look, v.fov].every(Number.isFinite)) bad++; if (v.eye[1] < -7) wet++; } } AD.endFilm(); return { cuts: cuts.size, bad, wet }; }); ok('湾岸のPV：16カット、カメラが海にもぐらない', f.cuts === 16 && !f.bad && !f.wet, JSON.stringify(f));
    ok('橋の塔とケーブルが、走る所と重ならない', await pg.evaluate(() => { const p = AD.w.tower.getVerticesData('position'); let m = 99; for (let i = 0; i < p.length; i += 3) { if (p[i + 1] < 10 || p[i + 1] > 30) continue; for (const u of [1750, 2250]) { const q = AD.at('main', u, 0, {}); if (Math.abs(p[i + 2] - q.z) < 12 && p[i + 1] > q.y - .2 && p[i + 1] < q.y + 8) m = Math.min(m, Math.abs((p[i] - q.x) * Math.cos(q.h) - (p[i + 2] - q.z) * Math.sin(q.h))); } } return m > 12.5; }));
    await pg.reload(); await pg.waitForFunction(() => document.querySelector('#start').textContent === '走る', null, { timeout: 90000 }); ok('着いたあとは、題の画面で面をえらべる', await vis('#bStage') && await pg.textContent('#bStage') === '面：曙');
    const cnt = () => pg.evaluate(() => [AD.scene.meshes.length, AD.mats.length, AD.scene.materials.length].join()), c0 = await cnt(), flip = async id => { await pg.click('#bStage'); await pg.waitForFunction(i => AD.stage.id === i && !document.querySelector('#start').disabled, id, { timeout: 60000 }); };
    await flip('bay'); await flip('akebono'); ok('面を行き来しても、前の面の物が残らない', await cnt() === c0, c0 + ' → ' + await cnt()); ok('1つ目の面にもどって走れる', await pg.evaluate(() => { document.querySelector('#start').click(); AD.audio.stop(); AD.frame(.02); return AD.game.state === 'drive' && !!AD.PATHS.ramp && AD.T.RS === 1700; }));
  };
  /* 急に現れる物がないか：1コマごとに、画面に入っている物の濃さ（0〜1）の変化を見る */
  const popbay = () => pop('bay'), pop = async stage => {
    const pg = await open({ viewport: { width: 480, height: 216 }, stage });
    for (const [name, r, d, film] of stage ? [['湾岸', 'main', 0], ['湾岸の見返し', 'main', 0, 1]] : [['本線', 'main', 0], ['ランプ', 'ramp', -11.25], ['見返し', 'ramp', -11.25, 1]]) {
      const res = await pg.evaluate(([r, d, film]) => {
        document.querySelector('#start').click(); AD.audio.stop(); const G = AD.game, sm = AD.smooth, W = AD.w, V = BABYLON.Matrix, _ = 0; let worst = 0, n = 0, name = '';
        const render = AD.scene.render; AD.scene.render = () => { };   // 絵は描かず、置き方だけを見る
        const pools = () => W.city.map(c => c.pool).concat(W.lampBody, W.dotPool, AD.cars.near, AD.cars.low);
        const look = () => { const m = new Map(), e = AD.eye, cam = AD.cam, f = { x: Math.sin(cam.rotation.y), z: Math.cos(cam.rotation.y) }, h = Math.cos(cam.fov / 2 + .03); for (const p of pools()) { const u = p.mesh.material._vectors4.uFade, base = p.mesh.name.replace('Low', '');
          for (let i = 0; i < p.n; i++) { const x = p.mx[i * 16 + 12], z = p.mx[i * 16 + 14], X = x - e.x, Z = z - e.z, D = Math.hypot(X, Z); const a = sm(u.x, u.y, D) * (1 - sm(u.z, u.w, D)); const key = /sedan|hatch|van|truck|trailer/.test(base) ? null : base + x.toFixed(1) + ',' + z.toFixed(1); if (key) { const o = m.get(key) || { a: 0 }; o.a += a; o.see = X * f.x + Z * f.z > D * h && D > 3; m.set(key, o); } } } return m; };
        if (film) { for (let i = 0; i < 4000 && G.t < 117; i++) { G.npc.length = 0; if (r === 'ramp' && G.u > 1450) G.d = Math.max(-13, G.d - .1); G.step(1 / 30); } document.querySelector('#bFilm').click(); AD.audio.stop(); }
        for (const u0 of film ? [6, 20, 38, 58, 75, 84, 95, 101] : [250, 900, 1500, 2100, 2500, 2950]) {
          let prev = null; if (film) G.t = u0; else { G.t = 60; G.u = u0; G.r = u0 > 1900 ? r : 'main'; G.d = u0 > 1900 ? d : 0; } AD.frame(.001);
          for (let k = 0; k < 110; k++) { if (!film) { G.t = 60; G.npc.length = 0; G.v = 30; G.inv = 9; } AD.frame(1 / 30); if (film && AD.replay.cut) { prev = null; continue; } const cur = look(); if (prev) { for (const [key, o] of cur) if (o.see) { const q = prev.get(key), j = Math.abs(o.a - (q ? q.a : 0)); if (j > worst) { worst = j; name = key + (q ? '' : ' 新'); } n++; } for (const [key, q] of prev) if (q.see && !cur.has(key) && q.a > worst) { worst = q.a; name = key + ' 消'; } } prev = cur; }
        }
        AD.scene.render = render; if (film) AD.endFilm(); return { n, worst: +worst.toFixed(3), name };
      }, [r, d, film]);
      console.log(name, JSON.stringify(res)); ok('急に現れる物がない（' + name + '）', res.n > 1e5 && res.worst < .12);
    }
    const car = await pg.evaluate(() => { AD.begin(); AD.audio.stop(); const G = AD.game; let min = 1e9; const seen = new Set(G.npc); for (let i = 0; i < 2600; i++) { G.inv = 9; G.step(1 / 30); for (const o of G.npc) if (!seen.has(o)) { seen.add(o); min = Math.min(min, o.u - G.u); } } return min; });
    ok('ほかの車は見えない遠さで出す', car > 1440, car.toFixed(0) + 'm');
    /* 見返しで、画面に映っている車が急に消えたり現れたりしないか（1.4km より近い車。カットの変わり目は除く） */
    for (const way of stage ? ['main'] : ['main', 'ramp']) {
      const v = await pg.evaluate(way => {
        const G = AD.game, B = BABYLON, R = AD.replay, rs = AD.scene.render, mr = Math.random; let sd = 5; Math.random = () => (sd = sd * 16807 % 2147483647) / 2147483647; AD.scene.render = () => { };
        AD.begin(); AD.audio.stop(); let lane = 0;
        while (!G.done) { G.inv = 9; const w = way === 'ramp' ? -AD.T.K * AD.smooth(1470, 1660, G.u) : 0; if (G.npc.find(o => o.u > G.u && o.u - G.u < 50 && Math.abs(o.d - G.d) < 1.6)) lane = 1 - lane; G.d += ((lane ? 1.75 : -1.75) + w - G.d) * .06; G.step(1 / 30); }
        const ev = []; let prev = new Map(), pc = -1, n = 0; AD.playFilm(true); AD.audio.stop();
        for (let t = 0; t < 118; t += 1 / 24) {
          G.t = t - 1 / 24; AD.frame(1 / 24); const cut = R.shot.i, m = AD.cam.getViewMatrix(true).multiply(AD.cam.getProjectionMatrix(true)), e = AD.cam.position, now = new Map(), drawn = new Set(), key = (x, z) => Math.fround(x).toFixed(1) + ',' + Math.fround(z).toFixed(1);
          for (const s of AD.cars.near.concat(AD.cars.low)) for (let i = 0; i < s.n; i++) drawn.add(key(s.mx[i * 16 + 12], s.mx[i * 16 + 14]));
          const put = (o, q, y) => { const p = B.Vector3.TransformCoordinates(new B.Vector3(q.x, y + .7, q.z), m); now.set(o, { vis: p.z > 0 && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < .95, D: Math.hypot(q.x - e.x, q.z - e.z), on: drawn.has(key(q.x, q.z)), x: q.x, z: q.z }); };
          for (const o of G.npc) { const q = AD.course(o.u, o.d, {}, o.r); put(o, q, q.y); } for (const o of G.opp) { const q = AD.at('main', o.u, o.d, {}); put(o, q, q.y); }
          if (cut === pc) { for (const [o, a] of prev) { const b = now.get(o); if (!a.vis || a.D > 1400) continue; n++; if (!b || Math.hypot(a.x - b.x, a.z - b.z) > 30 || (a.on && !b.on && !R.view.incar)) ev.push([cut + 1, t.toFixed(1), a.D | 0].join(':')); } for (const [o, b] of now) if (!prev.has(o) && b.vis && b.D < 1400) ev.push([cut + 1, t.toFixed(1), '+' + (b.D | 0)].join(':')); }
          prev = now; pc = cut;
        }
        Math.random = mr; AD.scene.render = rs; AD.endFilm(); return { n, ev };
      }, way);
      ok('見返しで車が急に消えない・現れない（' + way + '）', v.n > 5000 && !v.ev.length, JSON.stringify(v).slice(0, 300));
    }
  };
  const sp = async () => {
    const pg = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    await pg.screenshot({ path: OUT + 'sp-title0.png' }); await pg.evaluate(() => { AD.frame(.01); AD.frame(.01); }); await pg.waitForTimeout(200); await pg.screenshot({ path: OUT + 'sp-title.png' });
    await pg.tap('#start'); await pg.evaluate(() => AD.audio.stop());
    const hold = async (id, n) => { await pg.dispatchEvent(id, 'pointerdown', { pointerId: 1 }); const v = await pg.evaluate(n => { const a = { d: AD.game.d, v: AD.game.v }; for (let i = 0; i < n; i++) AD.game.step(.03); return { d: AD.game.d - a.d, v: AD.game.v - a.v }; }, n); await pg.dispatchEvent(id, 'pointerup', { pointerId: 1 }); return v; };
    ok('スマホ：▶ で右', (await hold('#bR', 14)).d > .3); ok('スマホ：◀ で左', (await hold('#bL', 20)).d < 0); ok('スマホ：加速', (await hold('#bA', 30)).v > 0); ok('スマホ：ブレーキ', (await hold('#bB', 20)).v < -1);
    await pg.evaluate(() => { const G = AD.game, u = 420; G.npc.forEach((o, i) => { o.u = u + 24 + i * 26; o.d = AD.T.LANES[(i + 1) % 2]; }); G.u = u; G.t = 24; G.r = 'main'; G.d = -1.75; G.inv = 0; G.v = 28; G.shake = 0; G.lat = 0; AD.stream(u, true); for (let i = 0; i < 3; i++) AD.frame(.01); }); await pg.waitForTimeout(1800); await pg.screenshot({ path: OUT + 'sp-play.png' });
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(400); ok('縦持ちで案内が出て止まる', await pg.evaluate(() => AD.paused && getComputedStyle(document.querySelector('#rotate')).display !== 'none'));
  };
  const en = async () => {
    const pg = await open({ viewport: { width: 1280, height: 720 }, locale: 'en-US' }), jp = () => pg.evaluate(() => [...document.querySelectorAll('header *,#title *,#fin *,#saveS *,#hud *,.rb,#rotate *,#dial text')].filter(e => !e.children.length && e.id !== 'bLang' && /[ぁ-んァ-ヶ一-龠]/.test(e.textContent)).map(e => e.textContent));
    const left = await jp(); ok('英語版：日本語が残らない', !left.length, left.join());
    ok('英語・日本語の項目がそろう', await pg.evaluate(() => Object.keys(AD.dict.ja).join() === Object.keys(AD.dict.en).join()));
    await pg.click('#bLang'); ok('日本語に切りかえて、覚えておく', await pg.evaluate(() => document.querySelector('#start').textContent === '走る' && localStorage.getItem('akebono-drive:lang') === 'ja' && document.documentElement.lang === 'ja'));
  };
  /* 動画の保存。GPU なしでは1コマが重いので、書き出しは頭の 1 秒だけ。通しの長さは、絵をほとんど描かずに確かめる */
  const save = async () => {
    const pg = await open({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
    await pg.click('#start'); await pg.evaluate(() => { AD.audio.stop(); const G = AD.game; while (!G.done) { G.inv = 9; G.step(1 / 30); } window.WID = AD.engine.getRenderWidth(); const mk = AD.save.make; AD.save.make = o => (window.opt = o, mk({ ...o, small: true, len: window.LEN || 1 })); });
    const boxes = b => { const o = {}; for (let p = 0; p < b.length;) { const n = b.readUInt32BE(p); o[b.toString('latin1', p + 4, p + 8)] = n; p += n; } return { o, tracks: b.toString('latin1').split('trak').length - 1, len: b.length }; };
    for (const [k, n] of [['song', 2], ['off', 1]]) {
      await pg.click('#bSave'); if (n === 2) await pg.screenshot({ path: OUT + 'save-pick.png' }); await pg.click(`[data-sound=${k}]`); if (n === 2) { await pg.waitForTimeout(6000); await pg.screenshot({ path: OUT + 'save-make.png' }); }
      await pg.waitForSelector('#svGet:not([hidden])', { timeout: 90000 }); if (n === 2) await pg.screenshot({ path: OUT + 'save-done.png' });
      const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#svGet')]), f = OUT + 'pv-' + k + '.mp4'; await d.saveAs(f); const b = boxes(require('fs').readFileSync(f));
      ok('PVを動画で保存できる（' + k + '）', Object.keys(b.o).join() === 'ftyp,moov,mdat' && b.tracks === n && d.suggestedFilename().endsWith('.mp4'), JSON.stringify(b)); await pg.click('#svX');
    }
    ok('保存のあと、結果と画面の大きさがもどる', await pg.evaluate(() => !document.querySelector('#fin').hidden && document.querySelector('#saveS').hidden && !AD.save.busy && AD.engine.getRenderWidth() === window.WID && AD.game.state === 'leave'));
    await pg.evaluate(() => { window.LEN = 60; }); await pg.click('#bSave'); await pg.click('[data-sound=inst]'); await pg.waitForTimeout(2500); await pg.click('#svX'); await pg.waitForFunction(() => !AD.save.busy, null, { timeout: 20000 }); ok('とちゅうでやめられる', await pg.evaluate(() => !document.querySelector('#fin').hidden && document.querySelector('#saveS').hidden));
    const full = await pg.evaluate(async () => { const fr = AD.frame; let n = 0; AD.frame = dt => { n++ % 480 ? AD.game.t += dt : fr(dt); }; window.LEN = 120; const b = await AD.save.make({ sound: 'inst', view: document.createElement('canvas') }); AD.frame = fr; const v = document.createElement('video'); v.src = URL.createObjectURL(b); await new Promise((r, x) => { v.onloadedmetadata = r; v.onerror = () => x(v.error.message); }); v.currentTime = 100; await new Promise(r => { v.onseeked = r; }); return [v.duration, v.videoWidth, v.videoHeight].join(); });
    ok('曲の終わりまで入り、再生できる', full === '120,1280,720', full);
    await pg.click('#again'); ok('保存のあと、もう一度走れる', await pg.evaluate(() => { AD.frame(.02); return AD.game.state === 'drive'; }));
    await pg.evaluate(() => { AD.audio.stop(); AD.save.can = () => false; document.querySelector('#fin').hidden = false; document.querySelector('#bSave').click(); }); ok('保存できないブラウザでは、わけを出す', await pg.evaluate(() => /保存できません/.test(document.querySelector('#svP').textContent) && document.querySelector('#svPick').hidden));
  };
  /* 街灯がちらつかない：いちばん粗い画質で、1/60 秒ごとのランプの明るさ（いちばん明るい点）の変わり方をはかる。β0.6.0 は 11〜21% */
  const flick = async () => {
    const pg = await open({ viewport: { width: 844, height: 390 } }); await pg.click('#start');
    const r = await pg.evaluate(async () => {
      const G = AD.game, W = AD.w, V = BABYLON.Vector3; AD.audio.stop(); AD.pipe.grainEnabled = false; AD.engine.setHardwareScalingLevel(1); while (G.t < 17) { G.inv = 9; G.step(1 / 60); }
      for (let i = 0; i < 6; i++) { AD.frame(0); await new Promise(r => setTimeout(r, 250)); }
      const gl = AD.engine.getRenderingCanvas(), c = document.createElement('canvas'), w = c.width = gl.width, h = c.height = gl.height, x = c.getContext('2d', { willReadFrequently: true }), at = new Map();
      for (let f = 0; f < 20; f++) {
        AD.frame(1 / 60); x.drawImage(gl, 0, 0); const d = x.getImageData(0, 0, w, h).data, M = AD.scene.getTransformMatrix();
        W.lamps.forEach((l, i) => { const X = l[1] + Math.cos(l[4]) * 2.43, Z = l[3] - Math.sin(l[4]) * 2.43, D = Math.hypot(X - AD.eye.x, Z - AD.eye.z), p = V.TransformCoordinates(new V(X, l[2] + 10.02, Z), M); if (D < 100 || D > 800 || p.z < 0 || p.z > 1 || Math.abs(p.x) > .95 || Math.abs(p.y) > .9) return; const a = Math.round((p.x * .5 + .5) * w), b = Math.round((.5 - p.y * .5) * h); let m = 0; for (let j = -6; j <= 6; j++) for (let k = -6; k <= 6; k++) { const o = ((b + j) * w + a + k) * 4; m = Math.max(m, d[o] + d[o + 1] + d[o + 2]); } (at.get(i) || at.set(i, []).get(i)).push(m); });
      }
      const L = [...at.values()].filter(a => a.length > 15).map(a => { let s = 0; for (let i = 1; i < a.length - 1; i++) s += Math.abs(a[i - 1] - 2 * a[i] + a[i + 1]) / 2; return 100 * s / (a.length - 2) / (a.reduce((p, q) => p + q) / a.length); }); return { n: L.length, avg: L.reduce((p, q) => p + q, 0) / L.length };
    });
    ok('街灯がちらつかない', r.n > 10 && r.avg < 2, JSON.stringify(r));
  };
  const all = { pc, sp, en, bay, pop, popbay, save, flick }, only = process.env.ONLY; await Promise.all(Object.keys(all).filter(k => !only || only.split(',').includes(k)).map(k => all[k]()));
  ok('エラーなし', !errs.length, errs.join(' | ')); await br.close(); process.exit(bad ? 1 : 0);
})();

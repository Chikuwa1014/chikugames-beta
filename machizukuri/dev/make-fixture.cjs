/* 荒野開拓記（仮） 古い版の保存の見本を作る（dev フォルダは .assetsignore で公開されない）
   使い方：古い版を別の場所へ取り出して（`git archive <コミット> machizukuri common | tar -x -C <場所>`）そこで別の http.server を動かし、
     node machizukuri/dev/make-fixture.cjs --base http://localhost:8001/machizukuri/ --out machizukuri/dev/fixtures/save-v1-b010.json
   中では window.MZ の関数だけで次の街を作り、localStorage['machizukuri-save'] の文字列をそのまま書き出す：
   小屋から土の道 10 マス・木の家 3・れんがの家 1・井戸 1・畑 3・作業台・かまど・炉・たき火・きこり小屋 1（1 軒はこわして作り直す）、
   採れる物を 10 個ほど採る（taken に正の数。建物の下で −1 も入る）、人口 10・段階 1、三人称。MZ.tick で timers.jobs を進める。 */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const TOWN = process.argv.includes('--town');   // 人口 200 をこえて「町」になった版 2 の街（β0.3.2 の作りで作る：node ... --v 2 --town --out dev/fixtures/save-v2-b032-town.json）
const CITY = process.argv.includes('--city');   // 人口 1000 の都市の版 3 の街（β0.4.0 の作りで作る：node ... --city --out dev/fixtures/save-v3-b040-city.json。--v は 3）
const METRO = process.argv.includes('--metro');   // 人口 5000 の大都市の版 4 の街（β0.5.2 の作りで作る：node ... --metro --out dev/fixtures/save-v4-b052-metro.json。--v は 4。都市の作りに大通り・住宅ビルなどを足す）
const WANT_V = +arg('v', 1);   // 作る見本の保存の版（版 2 は区切り 1 のコミット 3585c05 の作りで作る：node ... --v 2 --out dev/fixtures/save-v2-b030-1.json）
const BASE = arg('base', 'http://localhost:8000/machizukuri/'), OUT = arg('out', path.join(__dirname, 'fixtures', 'save-v1.json'));
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 780 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('machizukuri-gfx', 'low'); } catch (e) { /* なし */ } });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push('pageerror ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(BASE);
  await pg.click('#tbtn .go', { timeout: 90000 });
  await pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
  const info = await pg.evaluate(([TOWN, CITY, METRO]) => {
    const W = MZ.world, s = MZ.state.player, inArea = nd => nd.gx >= 52 && nd.gx <= 76 && nd.gz >= 57 && nd.gz <= 69;
    /* 採れる物を 10 個ほど採る（草むら・石ころ。建てる場所の外で） */
    const near = W.nodes.filter(nd => (nd.k === 'bush' || nd.k === 'stone') && !inArea(nd)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 10);
    near.forEach(nd => { s.x = nd.x; s.z = nd.z - 1.4; s.yaw = 0; s.pitch = 0; MZ.hit(); });
    /* 建てる場所の採れる物は、時間つきで消す（建物の下になった物は −1 になる） */
    W.nodes.forEach(nd => { if (inArea(nd) && W.nodeActive(nd.idx)) W.take(nd.idx, 400); });
    s.x = -12; s.z = -6; s.yaw = 0.15; s.pitch = 0.1;
    Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 9999; });   // 試験用：材料を持たせる
    MZ.state.pop = 10; MZ.town.stageCheck(true);                              // 試験用：人口 10・段階 1（れんがの家・きこり小屋を建てるため）
    const P = (k, x, z, r) => { if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); };
    for (let g = 59; g <= 68; g++) P('road', g, 61);
    [59, 62, 65].forEach(g => P('house', g, 62));
    P('bhouse', 68, 62);
    P('well', 57, 62); P('bench', 56, 59); P('kiln', 54, 61); P('furnace', 54, 63); P('fire', 57, 64);
    [59, 62, 65].forEach(g => P('field', g, 65));
    P('lumber', 70, 59);
    P('house', 71, 64);
    const id = MZ.town.list().find(b => b.t === 'house' && b.x === 71).id;
    if (!MZ.remove(id)) throw new Error('こわせない');
    P('house', 71, 64, 1);
    MZ.state.player.view = 3;
    MZ.state.timers.migrate = 0; MZ.tick(30);
    if (TOWN) {
      /* 町の街：村の建物と、東の区画（"1,0"。小屋の東）を広げて建物を 1 つ。人口は 210・段階は町（試験用に直接入れる） */
      MZ.state.pop = 60; MZ.town.stageCheck(true);
      Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 9999; });
      P('stoneroad', 69, 61); P('shop', 60, 67); P('workshop', 63, 67); P('bigfield', 67, 66); P('storehouse', 70, 66); P('quarry', 73, 60);
      const why = MZ.canExpand(1, 0); if (why) throw new Error('広げられない ' + why);
      if (!MZ.expand(1, 0)) throw new Error('広げられない');
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 122 && nd.gx <= 140 && nd.gz >= 58 && nd.gz <= 68 && MZ.world.nodeActive(nd.idx)) MZ.world.take(nd.idx, 400); });
      P('house', 125, 62); P('bhouse', 130, 62); P('well', 135, 62);
      MZ.state.pop = 210; MZ.town.stageCheck(true);
      MZ.state.inv.stone = 130; MZ.state.inv.plank = 55; MZ.state.inv.brick = 8; MZ.state.inv.grass = 40; MZ.state.inv.clay = 12;
    }
    if (CITY) {
      /* 都市の街：町の街のうえに、東の区画で舗装道路の通りと町の建物をならべ、人口 1000・段階 4（都市）にする（人口と材料は試験用に直接入れる） */
      MZ.state.pop = 210; MZ.town.stageCheck(true);
      Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 9999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 120 && nd.gx <= 239 && nd.gz >= 40 && nd.gz <= 100 && MZ.world.nodeActive(nd.idx)) MZ.world.take(nd.idx, 400); });
      for (let g = 136; g <= 170; g++) P('pavedroad', g, 70);
      [138, 144, 150, 156].forEach(g => { P('apartment', g, 64); P('apartment', g, 72); });
      P('powerplant', 162, 64); P('school', 166, 64); P('watertower', 162, 72); P('watertower', 165, 72); P('farm', 140, 80); P('farm', 146, 80); P('mine', 152, 80); P('shop', 160, 76); P('shop', 164, 76);
      MZ.state.pop = 1000; MZ.town.stageCheck(true);
      MZ.state.inv.stone = 410; MZ.state.inv.plank = 135; MZ.state.inv.brick = 28; MZ.state.inv.concrete = 77; MZ.state.inv.ingot = 12; MZ.state.inv.grass = 60; MZ.state.inv.clay = 22; MZ.state.inv.log = 30; MZ.state.inv.stick = 25; MZ.state.inv.ore = 5; MZ.state.inv.rope = 14;
    }
    if (METRO) {
      /* 大都市の街：都市の街のうえに、大通り 8 片・住宅ビル 2・商業ビル・浄水場・市場・大きな発電所・高校・車庫・バス停・公園・厩舎を並べ、人口 5000・段階 5（大都市）。自転車・馬を持つ */
      Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 120 && nd.gx <= 239 && nd.gz >= 40 && nd.gz <= 119 && MZ.world.nodeActive(nd.idx)) MZ.world.take(nd.idx, 400); });
      MZ.state.tools.bike = 1; MZ.state.tools.horse = 1;
      for (let i = 0; i < 8; i++) P('avenue', 138 + i * 3, 90);
      P('tower', 138, 94); P('tower', 146, 94); P('office', 154, 94); P('waterworks', 160, 94); P('market', 180, 94); P('bigpower', 166, 94); P('highschool', 172, 94);
      P('depot', 138, 86); P('busstop', 150, 87); P('park', 160, 86); P('stable', 170, 86);
      MZ.state.pop = 5000; MZ.town.stageCheck(true);
      MZ.state.inv.stone = 410; MZ.state.inv.plank = 135; MZ.state.inv.brick = 28; MZ.state.inv.concrete = 77; MZ.state.inv.steel = 33; MZ.state.inv.glass = 21; MZ.state.inv.ingot = 12;
    }
    MZ.saveNow();
    return { houses: MZ.town.list().length, nextId: MZ.state.nextId, pop: MZ.state.pop, stage: MZ.state.stage };
  }, [TOWN || CITY || METRO, CITY || METRO, METRO]);
  const raw = await pg.evaluate(() => localStorage.getItem('machizukuri-save'));
  const box = JSON.parse(raw), d = box.data, ch = d.chunks['0,0'];
  const tk = Object.values(ch.taken);
  console.log(JSON.stringify(info), 'v=' + box.v, 'chunks=' + Object.keys(d.chunks).join('|'), 'taken+=' + tk.filter(v => v > 0).length, 'taken-=' + tk.filter(v => v < 0).length, 'jobs=' + JSON.stringify(d.timers.jobs));
  const bad = METRO ? (box.v !== 4 || d.land.join('|') !== '0,0|1,0' || d.pop !== 5000 || d.stage !== 5 || d.tools.horse !== 1 || !(d.inv.steel >= 0)) : CITY ? (box.v !== 3 || d.land.join('|') !== '0,0|1,0' || d.pop !== 1000 || d.stage !== 4 || 'steel' in d.inv || 'glass' in d.inv) : TOWN ? (box.v !== 2 || d.land.join('|') !== '0,0|1,0' || d.pop !== 210 || d.stage !== 3) : (box.v !== WANT_V || (WANT_V === 2 && JSON.stringify(d.land) !== '["0,0"]') || Object.keys(d.chunks).join() !== '0,0' || d.pop < 10 || d.stage !== 1);
  if (bad || errs.length) { console.error('見本がおかしい', errs.slice(0, 3)); process.exit(3); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, raw);
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

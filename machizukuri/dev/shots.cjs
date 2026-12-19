/* 荒野開拓記（仮） 同じ構図のスクリーンショット（dev フォルダは .assetsignore で公開されない）
   使い方（リポジトリ直下で `python3 -m http.server 8000` を動かしてから）：
     node machizukuri/dev/shots.cjs <置き場> [--base URL] [--q low,mid,high] [--dev pc,port,land] [--only start,wide] [--tag 名前の頭] [--fixed]
   --fixed：決まった絵（毎回ほぼ同じ）を撮る。Math.random を固定の種にし（住民の歩きはじめ）、お知らせ・バナーを消し、世界の時間と草のゆれの時間を止める（MZ.timeFix）。前後の見くらべ用
   構図（開発指示書 7.2）：start・wide・near（木）・near2（岩）・build（見本）・town（三人称）・panel。
   β0.1.0 と見比べるときは、コミット 9f196aa を `git archive 9f196aa machizukuri common | tar -x -C <別の場所>` で取り出して
   そこで別の http.server（例 8001）を動かし、--base http://localhost:8001/machizukuri/ --tag b010 で撮る（画質の指定は効かない）。
   swiftshader では高の 1 フレームが数十秒かかるので、気長に待つ（待ち時間は長めにしてある）。 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(require('os').tmpdir(), 'machizukuri-shots')) + '/';
fs.mkdirSync(OUT, { recursive: true });
const BASE = arg('base', 'http://localhost:8000/machizukuri/');
const QS = arg('q', 'low,mid,high').split(',');
const DEVS = arg('dev', 'pc,port,land').split(',');
const ONLY = arg('only', '').split(',').filter(Boolean);
const TAG = arg('tag', '');
const FIXED = process.argv.includes('--fixed');
const DEV = { pc: { w: 1200, h: 750, touch: false }, port: { w: 390, h: 780, touch: true }, land: { w: 780, h: 390, touch: true } };

/* ページの中：構図ごとの準備（β0.1.0 でも同じ MZ の関数で動く） */
const SETUP = {
  start: () => { /* 最初の場所のまま */ },
  wide: () => { const s = MZ.state.player; s.x = 0; s.z = -30; s.yaw = 0; s.pitch = -0.05; },
  near: () => {
    const s = MZ.state.player; let b = null, bd = 1e9;
    MZ.world.nodes.forEach(nd => { if (nd.k !== 'tree' || !MZ.world.nodeActive(nd.idx)) return; const d = Math.hypot(nd.x - 0, nd.z + 7); if (d < bd) { bd = d; b = nd; } });
    s.x = b.x; s.z = b.z - 3; s.yaw = 0; s.pitch = 0.05; MZ.player.updateAim(); MZ.hit();   // たたいた直後（ゆれ）
  },
  near2: () => {
    const s = MZ.state.player; let b = null, bd = 1e9;
    MZ.world.nodes.forEach(nd => { if (nd.k !== 'rock' || !MZ.world.nodeActive(nd.idx)) return; const d = Math.hypot(nd.x - 0, nd.z + 7); if (d < bd) { bd = d; b = nd; } });
    s.x = b.x; s.z = b.z - 3; s.yaw = 0; s.pitch = 0.1;
  },
  build: () => {
    Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99; });
    const s = MZ.state.player; s.x = -2; s.z = -9; s.yaw = 0; s.pitch = 0.3;
    MZ.startBuild('house');
  },
  town: () => {
    MZ.cancelBuild();
    MZ.noSave = true;
    Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 70 && nd.gz >= 52 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
    for (let g = 47; g <= 62; g++) MZ.place('road', g, 61, 0);
    [48, 52, 56].forEach(g => MZ.place('house', g, 62, 0));
    MZ.place('well', 57, 59, 0); MZ.place('field', 49, 57, 0); MZ.place('bench', 62, 58, 0); MZ.place('fire', 64, 62, 0);
    MZ.state.timers.migrate = 0; MZ.state.pop = 6; MZ.town.resDirty = true; MZ.tick(2);
    const s = MZ.state.player; s.x = -12; s.z = -6; s.yaw = 0.15; s.pitch = 0.2; s.view = 3;
  },
  /* β0.3.0：仕事場タブ・石畳（土の道とのつなぎ目と縁）・新しい建物のコードの形・村の全景 */
  work: () => {
    MZ.cancelBuild(); MZ.noSave = true;
    const s = MZ.state; s.stage = 2; s.pop = 30;
    Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 40 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
    s.timers.migrate = -1e6;
    const wid = [['lumber', 62, 52], ['quarry', 66, 52], ['claypit', 70, 52], ['workshop', 74, 52], ['shop', 78, 52], ['storehouse', 70, 56]].map(a => { MZ.place(a[0], a[1], a[2], 0); return MZ.town.list()[MZ.town.list().length - 1].id; })[3];
    MZ.setMake(wid, 'brick'); s.inv.stone = 120; s.inv.clay = 0; s.inv.stick = 0;
    MZ.tick(7); s.player.x = 10; s.player.z = -2; s.player.yaw = 0.3; s.player.pitch = 0.05; s.player.view = 1;
    MZ.ui.panel(true); MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.render();
  },
  cobble: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 50 && nd.gx <= 75 && nd.gz >= 52 && nd.gz <= 72) MZ.world.take(nd.idx, -1); });
    for (let g = 59; g <= 62; g++) MZ.place('road', 64, g, 0);       // 土の道（小屋のとなりから）
    for (let g = 63; g <= 72; g++) MZ.place('stoneroad', 64, g, 0);   // 石畳
    for (let g = 59; g <= 63; g++) MZ.place('stoneroad', g, 66, 0);   // 石畳の枝
    MZ.place('road', 61, 66, 0);
    MZ.place('house', 65, 66, 0); MZ.place('house', 62, 67, 0);
    s.player.x = 9; s.player.z = 0; s.player.yaw = 0; s.player.pitch = 0.4; s.player.view = 1;
  },
  newb: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 36 && nd.gx <= 90 && nd.gz >= 48 && nd.gz <= 66) MZ.world.take(nd.idx, -1); });
    [['stoneroad', 46], ['quarry', 49], ['claypit', 54], ['workshop', 59], ['shop', 64], ['storehouse', 69], ['bigfield', 75]].forEach(a => MZ.place(a[0], a[1], 56, 0));
    s.player.x = 4; s.player.z = -34; s.player.yaw = 0; s.player.pitch = 0.12; s.player.view = 1;
  },
  /* 新しい建物 6 種の GLB の寄り（newbnear：近く用）と 60m 先（newbfar：最遠）。一人称。近くの建物の係を、すぐ回す */
  newbnear: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 36 && nd.gx <= 100 && nd.gz >= 48 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
    [['quarry', 40], ['claypit', 46], ['workshop', 52], ['shop', 58], ['storehouse', 64], ['bigfield', 71]].forEach(a => MZ.place(a[0], a[1], 56, 0));
    s.player.x = -2; s.player.z = -20; s.player.yaw = 0.0; s.player.pitch = 0.1; s.player.view = 1;
  },
  newbfar: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 100 && nd.gz >= 0 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
    [['quarry', 40], ['claypit', 46], ['workshop', 52], ['shop', 58], ['storehouse', 64], ['bigfield', 71]].forEach(a => MZ.place(a[0], a[1], 56, 0));
    s.player.x = -8; s.player.z = -72; s.player.yaw = 0.0; s.player.pitch = 0.04; s.player.view = 1;
  },
  /* 工房の煙：工房を 2 つ、仕事場が動く状態（人口・材料を持たせて tick）で */
  smoke: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; s.pop = 30; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 44 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
    [['workshop', 56, 0], ['workshop', 64, 1], ['house', 48, 0], ['house', 72, 0]].forEach(a => MZ.place(a[0], a[1], 56, a[2]));
    MZ.town.list().filter(b => b.t === 'workshop').forEach(b => MZ.setMake(b.id, 'brick'));
    s.inv.stone = 100; s.inv.clay = 100; s.inv.brick = 0; s.timers.migrate = -1e6; MZ.tick(8);
    s.player.x = 4; s.player.z = -20; s.player.yaw = 0; s.player.pitch = -0.28; s.player.view = 1;
  },
  /* 大きな畑の土（地面の塗り分け）の寄り */
  bigsoil: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 44 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
    MZ.place('bigfield', 60, 56, 0); MZ.place('field', 66, 56, 0);
    s.player.x = 2; s.player.z = -14; s.player.yaw = 0; s.player.pitch = 0.45; s.player.view = 1;
  },
  village: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 28 && nd.gx <= 94 && nd.gz >= 28 && nd.gz <= 94) MZ.world.take(nd.idx, -1); });
    const kinds = ['house', 'bhouse', 'house', 'field', 'bigfield', 'quarry', 'claypit', 'workshop', 'shop', 'storehouse', 'well', 'house', 'bhouse', 'lumber'];
    let n = 0;
    for (let g = 30; g <= 56; g++) { MZ.place('stoneroad', g, 62, 0); }
    for (let r = 0; r < 12 && n < 100; r++) for (let c = 0; c < 12 && n < 100; c++) {
      const gx = 30 + c * 5, gz = 30 + r * 5 + (r > 5 ? 2 : 0);
      if (gz >= 58 && gz <= 64 && gx >= 56 && gx <= 64) continue;
      if (MZ.place(kinds[(r * 12 + c) % kinds.length], gx, gz, (r + c) % 4)) n++;
    }
    s.pop = 200; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1);
    s.player.x = 0; s.player.z = -78; s.player.yaw = 0; s.player.pitch = -0.02; s.player.view = 1;
  },
  /* β0.3.0 区切り 3：土地を広げる（材料はこの場だけで持たせる）。lshape＝L 字（東と北）・land9＝9 区画・landtab＝土地タブ・kind*＝岩場・森・粘土の土地の中 */
  lshape: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    MZ.expand(1, 0); MZ.expand(0, 1);
    MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 140 && nd.gz >= 40 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
    for (let g = 61; g <= 125; g++) MZ.place('road', g, 60, 0);
    MZ.place('house', 119, 50, 0); MZ.place('house', 126, 61, 0); MZ.place('house', 100, 62, 0); MZ.place('field', 112, 64, 0);
    MZ.T.view3 = { back: 700, up: 0 };
    s.player.x = 120; s.player.z = 100; s.player.yaw = 0; s.player.pitch = 1.15; s.player.view = 3;
  },
  land9: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(c => MZ.expand(c[0], c[1]));
    MZ.T.view3 = { back: 900, up: 0 };
    s.player.x = 0; s.player.z = 0; s.player.yaw = 0; s.player.pitch = 1.05; s.player.view = 3;
  },
  landtab: () => {
    MZ.cancelBuild(); MZ.noSave = true;
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.inv.brick = 10;
    MZ.expand(1, 0); MZ.expand(0, 1);
    s.player.x = 100; s.player.z = 100; s.player.yaw = 0.4; s.player.pitch = 0.1; s.player.view = 1;
    MZ.ui.landSel = '-1,1'; MZ.ui.panel(true); MZ.ui.tab = 'land'; MZ.ui.sig = ''; MZ.ui.render();
  },
  landedge: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    s.player.x = 112; s.player.z = 20; s.player.yaw = Math.PI / 2; s.player.pitch = 0.05; s.player.view = 1;
    MZ.ui.update(0.2);
  },
  kindrock: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    MZ.expand(1, 0);
    s.player.x = 226; s.player.z = 10; s.player.yaw = 0.2; s.player.pitch = 0.05; s.player.view = 1;
  },
  kindforest: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    MZ.expand(0, 1);
    s.player.x = 12; s.player.z = 226; s.player.yaw = 0.2; s.player.pitch = 0.05; s.player.view = 1;
  },
  kindclay: () => {
    MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
    const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
    MZ.expand(0, -1);
    s.player.x = 12; s.player.z = -226; s.player.yaw = 0.2; s.player.pitch = 0.05; s.player.view = 1;
  },
  panel: () => { const s = MZ.state.player; s.view = 1; s.x = 0; s.z = -7; s.yaw = 0; s.pitch = 0; MZ.ui.panel(true); }
};
/* β0.4.0 区切り 4：町の建物 6 種の寄り（tn-<種類>-10m。建物の正面から 10m・一人称）と遠景（tn-<種類>-60m）、舗装道路の通り（paved）、集合住宅が並ぶ町の見下ろし（aptview）。
   文字列の SETUP は、そのまま実行する（種類と距離を埋めこむため） */
const TOWNK = { apartment: [4, 12.4, -0.3], powerplant: [3, 16.5, -0.35], school: [3, 8, -0.1], watertower: [2, 11.1, -0.35], farm: [4, 5, 0.05], mine: [3, 9, -0.1] };
const townShot = (k, dist) => `(() => {
  MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
  MZ.town.list().filter(b => b.t !== 'hut').forEach(b => MZ.remove(b.id));
  const s = MZ.state; s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 20 && nd.gx <= 100 && nd.gz >= -20 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
  const w = ${TOWNK[k][0]}, gx = 60, gz = 52;
  MZ.place(${JSON.stringify(k)}, gx, gz, 0);
  const cx = (gx - 60) * 2 + w, cz = (gz - 60) * 2 + w;
  s.player.x = cx + 1.5; s.player.z = cz - w - ${dist}; s.player.yaw = -0.12; s.player.pitch = ${dist >= 60 ? 0.02 : TOWNK[k][2]}; s.player.view = 1;
})()`;
Object.keys(TOWNK).forEach(k => { SETUP['tn-' + k + '-10m'] = townShot(k, 10); SETUP['tn-' + k + '-60m'] = townShot(k, 60); });
/* 舗装道路の通り（一人称）：石畳から舗装道路へつながる通りの両側に集合住宅・家・学校・給水塔（縁石と、石畳との境が見える） */
SETUP.paved = () => {
  MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
  MZ.town.list().filter(b => b.t !== 'hut').forEach(b => MZ.remove(b.id));
  const s = MZ.state; s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 40 && nd.gz <= 75) MZ.world.take(nd.idx, -1); });
  for (let g = 40; g <= 59; g++) MZ.place('stoneroad', g, 64, 0);
  for (let g = 60; g <= 88; g++) MZ.place('pavedroad', g, 64, 0);
  for (let g = 44; g <= 63; g++) MZ.place('pavedroad', 66, g, 0);
  [62, 68, 74, 80].forEach(g => MZ.place('apartment', g, 60, 0));
  [62, 68, 72].forEach(g => MZ.place('house', g, 65, 0));
  MZ.place('school', 76, 65, 0); MZ.place('watertower', 81, 65, 0);
  s.player.x = 2; s.player.z = 9; s.player.yaw = Math.PI / 2; s.player.pitch = 0.06; s.player.view = 1;
};
/* 集合住宅が並ぶ町の見下ろし（三人称・高い所） */
SETUP.aptview = () => {
  MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
  MZ.town.list().filter(b => b.t !== 'hut').forEach(b => MZ.remove(b.id));
  const s = MZ.state; s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 100 && nd.gz >= 30 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
  for (let g = 34; g <= 96; g++) MZ.place('pavedroad', g, 58, 0);
  for (let c = 0; c < 6; c++) MZ.place('apartment', 36 + c * 6, 54, 0);
  for (let c = 0; c < 5; c++) MZ.place('apartment', 62 + c * 6, 59, 2);
  MZ.place('powerplant', 88, 66, 0); MZ.place('school', 90, 52, 0); MZ.place('watertower', 78, 69, 0);
  MZ.T.view3 = { back: 60, up: 0 };
  s.player.x = 4; s.player.z = -32; s.player.yaw = 0; s.player.pitch = 0.62; s.player.view = 3;
};

/* β0.5.0 区切り 5：都市の建物 9 種の寄り（ci-<種類>-10m。正面から 10m・一人称）と遠景（ci-<種類>-60m）、ビルの並ぶ大通りの一人称（city-avenue）、ビルの街の見下ろし（city-view。120m ほど）、走るバス（bus-run）、自転車（bike-side・bike-back34・bike-fp）。
   絵を撮る間は世界の時間を止める（MZ.timeFix）。バス・自転車は動く部品の向きだけ決めて撮る */
const CITYK = { tower: [6, 32.8, -0.55], office: [4, 22.9, -0.5], waterworks: [4, 6, 0.05], market: [4, 9, -0.1], bigpower: [4, 27.8, -0.55], highschool: [4, 12, -0.25], busstop: [1, 3.5, 0.02], depot: [4, 6, 0.0], park: [3, 4.5, 0.05] };
const cityShot = (k, dist) => `(() => {
  MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
  MZ.town.list().filter(b => b.t !== 'hut').forEach(b => MZ.remove(b.id));
  const s = MZ.state; s.stage = 4; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 20 && nd.gx <= 100 && nd.gz >= -20 && nd.gz <= 70) MZ.world.take(nd.idx, -1); });
  const w = ${CITYK[k][0]}, gx = 60, gz = 52;
  s.player.x = 60; s.player.z = -60;   // 建てる所から離れる（自分の体と重なると置けない）
  MZ.place(${JSON.stringify(k)}, gx, gz, 0);
  const cx = (gx - 60) * 2 + w, cz = (gz - 60) * 2 + w;
  s.player.x = cx + 1.5; s.player.z = cz - w - ${dist}; s.player.yaw = -0.12; s.player.pitch = ${dist >= 60 ? 0.02 : CITYK[k][2]}; s.player.view = 1;
})()`;
Object.keys(CITYK).forEach(k => { SETUP['ci-' + k + '-10m'] = cityShot(k, 10); SETUP['ci-' + k + '-60m'] = cityShot(k, 60); });
/* ビルの並ぶ大通り：東西の大通り（gz 70〜72）の両側に住宅ビル・商業ビル。city-avenue は一人称（大通りの上から東を見る）、city-view は見下ろし（三人称の高い所） */
const cityStreet = () => {
  MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
  MZ.town.list().filter(b => b.t !== 'hut').forEach(b => MZ.remove(b.id));
  const s = MZ.state; s.stage = 4; s.pop = 3000; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; }); s.tools.bike = 1;
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 20 && nd.gx <= 130 && nd.gz >= 30 && nd.gz <= 110) MZ.world.take(nd.idx, -1); });
  for (let g = 61; g <= 69; g++) MZ.place('road', g, 59, 0);
  for (let g = 60; g <= 70; g++) MZ.place('road', 69, g, 0);
  for (let k = 0; k < 14; k++) MZ.place('avenue', 70 + k * 3, 70, 0);
  [70, 77, 84, 91].forEach(g => MZ.place('tower', g, 73, 0)); [98, 103].forEach(g => MZ.place('office', g, 73, 0)); MZ.place('market', 108, 73, 0);
  [70, 76].forEach(g => MZ.place('tower', g, 64, 0)); [83, 88].forEach(g => MZ.place('office', g, 66, 0)); MZ.place('depot', 94, 66, 0); MZ.place('highschool', 99, 66, 0); MZ.place('busstop', 106, 69, 0);
  MZ.place('waterworks', 62, 73, 0); MZ.place('bigpower', 62, 80, 0); MZ.place('park', 109, 66, 0);
  s.timers.migrate = -1e6; MZ.town.resDirty = true;
};
/* 関数をつないで、ページの中でそのまま実行する文字列にする（SETUP の関数は文字列にして送るので、外の変数は使えない） */
const chain = (...fns) => '(() => { ' + fns.map(f => '(' + f.toString() + ')();').join(' ') + ' })()';
SETUP['city-avenue'] = chain(cityStreet, () => { const s = MZ.state.player; s.view = 1; s.x = 2 * (74 - 60) + 3; s.z = 2 * (71 - 60) + 1 + 0.5; s.yaw = Math.PI / 2; s.pitch = 0.08; });
SETUP['city-view'] = chain(cityStreet, () => { MZ.T.view3 = { back: 100, up: 60 }; const s = MZ.state.player; s.view = 3; s.x = 2 * (88 - 60); s.z = 2 * (71 - 60) - 55; s.yaw = 0; s.pitch = 0.55; });
SETUP['city-far'] = chain(cityStreet, () => { const s = MZ.state.player; s.view = 1; s.x = 2 * (90 - 60); s.z = 2 * (71 - 60) - 330; s.yaw = 0; s.pitch = 0.0; });
/* 走るバス：車庫・バス停・大通りを建て、バスを走らせてから、近くの 1 台のうしろに立つ */
SETUP['bus-run'] = chain(cityStreet, () => {
  const G = MZ.gfx; G.bus.apply(); for (let i = 0; i < 900; i++) G.bus.step(0.1);
  G.bus.lodTick(); G.bus.draw(); MZ.timeFix = 5;
  const b = G.bus.state.buses.filter(q => q.on && q.root.isEnabled())[0] || G.bus.state.buses[0], s = MZ.state.player;
  s.view = 1; s.x = b.x - b.hx * 9 + b.hz * 3; s.z = b.z - b.hz * 9 - b.hx * 3; s.yaw = Math.atan2(b.hx, b.hz) - 0.2; s.pitch = 0.1;
});
/* バスの車線（β0.5.0 区切り 6）：まっすぐな大通りの上から、走るバスを真上に近い角度で見る（車体の幅が車線・歩道の縁に収まるか）。カメラは bikeBase と同じ window.__cam（主人公からのずれ） */
SETUP['bus-lane'] = chain(cityStreet, () => {
  const G = MZ.gfx; G.bus.apply(); for (let i = 0; i < 900; i++) G.bus.step(0.1);
  G.bus.lodTick(); G.bus.draw(); MZ.timeFix = 5;
  const bs = G.bus.state.buses.filter(q => q.on && q.root.isEnabled()), s = MZ.state.player;
  const b = bs.find(q => Math.abs(q.hx) > 0.9) || bs[0];   // 東西にまっすぐ走っているバス
  s.view = 1; s.x = b.x; s.z = b.z; s.yaw = 0; s.pitch = 0;
  G.bus.lodTick(); G.bus.draw(); if (G.looks.nearTick) G.looks.nearTick(1, true);   // 主人公が動いたので、近い 2 台を近く用にする
  if (!window.__camHook2) { window.__camHook2 = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__cam2; if (!c) return; const p = MZ.state.player, cam = MZ.world.camera; cam.position.set(p.x + c[0], c[1], p.z + c[2]); cam.setTarget(new BABYLON.Vector3(p.x, 0, p.z)); }); }
  window.__cam2 = [0, 12, -0.5];
});
/* 自転車：三人称（横・斜め後ろ）と一人称。横・斜めはカメラを直接置く（window.__cam） */
const bikeBase = () => {
  MZ.timeFix = 5;
  const s = MZ.state.player; s.x = 2 * (80 - 60); s.z = 2 * (71 - 60) + 1; s.yaw = Math.PI / 2; s.pitch = 0.1;
  MZ.ride(true); MZ.player.bikeV = 6; MZ.player.pedPh = 0.6;
  if (!window.__camHook) { window.__camHook = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__cam; if (!c) return; const p = MZ.state.player, cam = MZ.world.camera; cam.position.set(p.x + c[0], c[1], p.z + c[2]); cam.setTarget(new BABYLON.Vector3(p.x + (c[3] || 0), 0.95, p.z)); }); }
};
SETUP['bike-side'] = chain(cityStreet, bikeBase, () => { MZ.state.player.view = 3; window.__cam = [0.3, 1.0, -2.8, 0.2]; });
SETUP['bike-back34'] = chain(cityStreet, bikeBase, () => { MZ.state.player.view = 3; window.__cam = [-2.2, 1.5, -1.9, 0.2]; });
SETUP['bike-front34'] = chain(cityStreet, bikeBase, () => { MZ.state.player.view = 3; window.__cam = [2.2, 1.4, -1.9, 0.0]; });
SETUP['bike-fp'] = chain(cityStreet, bikeBase, () => { window.__cam = null; const s = MZ.state.player; s.view = 1; s.pitch = 0.05; });
/* β0.5.1 手順 2：町の厩舎・乗合馬車の停留所・乗合馬車・馬（hs-…。段階 3＝町）。東西の舗装道路（gz=59。gx 61〜90）の北に厩舎（向き 2＝正面が南の道を向く。gx 64・gz 56）、南に停留所 2 つ（向き 0＝正面が北の道を向く。gx 70・74、gz 60）。
   馬は厩舎の前（道の上）に立つ。乗合馬車は道を走らせてから近くの 1 台を撮る。馬に乗った絵は window.__camH（主人公からのずれ x・y・z と、見る高さ）でカメラを直接置く */
const townHs = () => {
  MZ.cancelBuild(); MZ.noSave = true; MZ.ui.panel(false);
  MZ.town.list().filter(b => b.t !== 'hut').forEach(b => MZ.remove(b.id));
  const s = MZ.state; s.stage = 3; s.pop = 12; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
  MZ.world.nodes.forEach(nd => { if (nd.gx >= 20 && nd.gx <= 130 && nd.gz >= 30 && nd.gz <= 110) MZ.world.take(nd.idx, -1); });
  s.player.x = 300; s.player.z = 300;
  for (let g = 61; g <= 90; g++) MZ.place('pavedroad', g, 59, 0);
  MZ.place('stable', 64, 56, 2); MZ.place('stable', 80, 56, 2); MZ.place('horsestop', 70, 60, 0); MZ.place('horsestop', 74, 60, 0);
  MZ.place('house', 84, 63, 0); MZ.place('house', 88, 63, 0);   // 撮る場所（厩舎・停留所の前後）をふさがない所
  s.timers.migrate = -1e6; MZ.town.resDirty = true;
};
SETUP['hs-stable-10m'] = `(() => {
  (${townHs.toString()})();
  const s = MZ.state.player, o = MZ.town.list().find(b => b.t === 'stable'), c = MZ.town.center(o);
  s.view = 1; s.x = c[0] + 1.5; s.z = c[1] + 12; s.yaw = Math.PI + 0.12; s.pitch = 0.0;   // 向き 2 の厩舎：正面は +z（南）
  MZ.gfx.bus.omni.buses.forEach(b => { b.on = false; if (b.root) b.root.setEnabled(false); }); MZ.gfx.bus.omni.count = 0;   // 乗合馬車は隠す（厩舎と立つ馬を撮る）
})()`;
SETUP['hs-stable-60m'] = SETUP['hs-stable-10m'].replace('c[1] + 12', 'c[1] + 60').replace('s.pitch = 0.0', 's.pitch = 0.02');
SETUP['hs-stop-10m'] = `(() => {
  (${townHs.toString()})();
  const s = MZ.state.player, o = MZ.town.list().find(b => b.t === 'horsestop'), c = MZ.town.center(o);
  s.view = 1; s.x = c[0] + 0.6; s.z = c[1] - 9; s.yaw = -0.05; s.pitch = 0.08;   // 向き 0 の停留所：正面は −z（北。道の側）…道の上から見る
})()`;
SETUP['hs-stop-60m'] = SETUP['hs-stop-10m'].replace('c[1] - 9', 'c[1] - 60').replace('s.pitch = 0.08', 's.pitch = 0.02');
const omniBase = () => {
  const G = MZ.gfx; G.bus.apply();
  for (let i = 0; i < 900; i++) G.bus.step(0.1);
  G.bus.lodTick(); G.bus.draw(); MZ.timeFix = 5;
};
SETUP['hs-omni-run'] = chain(townHs, omniBase, () => {
  const G = MZ.gfx, bs = G.bus.omni.buses.filter(q => q.on && q.root.isEnabled()), s = MZ.state.player, b = bs[0] || G.bus.omni.buses[0];
  s.view = 1; s.x = b.x - b.hx * 10 + b.hz * 2.5; s.z = b.z - b.hz * 10 - b.hx * 2.5; s.yaw = Math.atan2(b.hx, b.hz) - 0.2; s.pitch = 0.08;
  G.bus.lodTick(); G.bus.draw();
});
SETUP['hs-omni-side'] = chain(townHs, omniBase, () => {
  const G = MZ.gfx, bs = G.bus.omni.buses.filter(q => q.on && q.root.isEnabled()), s = MZ.state.player, b = bs[0] || G.bus.omni.buses[0];
  s.view = 1; s.x = b.x; s.z = b.z; s.yaw = 0; s.pitch = 0;
  G.bus.lodTick(); G.bus.draw(); if (G.looks.nearTick) G.looks.nearTick(1, true);
  if (!window.__camHook2) { window.__camHook2 = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__cam2; if (!c) return; const p = MZ.state.player, cam = MZ.world.camera; cam.position.set(p.x + c[0], c[1], p.z + c[2]); cam.setTarget(new BABYLON.Vector3(p.x + (c[3] || 0), c[4] || 1.3, p.z + (c[5] || 0))); }); }
  const dirx = Math.abs(b.hx) > Math.abs(b.hz);   // 東西に走っていれば南側から横を見る
  window.__cam2 = dirx ? [0, 2.2, -9, 0, 1.3, 0] : [-9, 2.2, 0, 0, 1.3, 0];
});
SETUP['hs-omni-60m'] = chain(townHs, omniBase, () => {
  const G = MZ.gfx, bs = G.bus.omni.buses.filter(q => q.on && q.root.isEnabled()), s = MZ.state.player, b = bs[0] || G.bus.omni.buses[0];
  s.view = 1; s.x = b.x - b.hx * 60; s.z = b.z - b.hz * 60; s.yaw = Math.atan2(b.hx, b.hz); s.pitch = 0.02;
  G.bus.lodTick(); G.bus.draw();
});
/* 馬に乗った主人公：舗装道路の上で、速さを常歩（4）にして脚の位相を決める。カメラは window.__camH */
const rideBase = () => {
  MZ.timeFix = 5;
  const s = MZ.state.player; s.x = 2 * (74 - 60) + 1; s.z = 2 * (59 - 60) + 1; s.yaw = Math.PI / 2; s.pitch = 0.1;
  MZ.ride('horse'); const P = MZ.player; P.horseV = 4; P.horseVd = 4; P.horsePh = 0.9;
  if (!window.__camHookH) { window.__camHookH = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__camH; if (!c) return; const p = MZ.state.player, cam = MZ.world.camera; cam.position.set(p.x + c[0], c[1], p.z + c[2]); cam.setTarget(new BABYLON.Vector3(p.x + (c[3] || 0), c[4] || 1.3, p.z)); }); }
};
SETUP['hs-ride-side'] = chain(townHs, rideBase, () => { MZ.state.player.view = 3; window.__camH = [0.4, 1.4, -4.2, 0.0, 1.3]; });
SETUP['hs-ride-back34'] = chain(townHs, rideBase, () => { MZ.state.player.view = 3; window.__camH = [-3.2, 2.3, -3.4, 0.0, 1.5]; });
SETUP['hs-ride-front34'] = chain(townHs, rideBase, () => { MZ.state.player.view = 3; window.__camH = [3.0, 1.9, 3.8, 0.0, 1.4]; });
SETUP['hs-ride-fp'] = chain(townHs, rideBase, () => { window.__camH = null; const s = MZ.state.player; s.view = 1; s.pitch = 0.05; });
/* β0.5.2：馬に乗った主人公（三人称の 4 方向。止まる・駈歩）、一人称の馬・自転車（PC・スマホ縦・スマホ横）。馬の歩きは window.__gait（速さ v・位相 ph）を毎フレーム当てて止める。
   三人称のカメラは window.__camH（主人公からのずれ。馬は +x へ向かう）。自転車は町の舗装道路の上。待つ：GLB（近く用）が届くまで（townHs の後は shots が待つ） */
const gaitH = (v, ph) => '(() => { window.__gait = { v: ' + v + ', ph: ' + ph + ' }; if (!window.__gaitHook) { window.__gaitHook = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const g = window.__gait; if (!g) return; const P = MZ.player; P.horseV = g.v; P.horseVd = g.v; P.horsePh = g.ph; }); } })()';
const g52 = (v, ph, cam) => '(() => { ' + chain(townHs, rideBase) + '; ' + gaitH(v, ph) + '; MZ.state.player.view = 3; window.__camH = ' + JSON.stringify(cam) + '; })()';
[['stop', 0, 0], ['gallop', 8, 1.2]].forEach(([n, v, ph]) => {
  SETUP['b52-ride-side-' + n] = g52(v, ph, [0.0, 1.3, -3.6, 0.0, 1.2]);
  SETUP['b52-ride-back34-' + n] = g52(v, ph, [-3.2, 2.0, -3.0, 0.0, 1.3]);
  SETUP['b52-ride-front34-' + n] = g52(v, ph, [3.0, 1.9, 3.8, 0.0, 1.3]);
  SETUP['b52-ride-rear-' + n] = g52(v, ph, [-4.5, 1.9, 0.0, 0.0, 1.4]);
  SETUP['b52-fp-horse-' + n] = '(() => { ' + chain(townHs, rideBase) + '; ' + gaitH(v, ph) + '; window.__camH = null; const s = MZ.state.player; s.view = 1; s.pitch = 0.05; })()';
});
const bike52 = () => { MZ.timeFix = 5; const s = MZ.state.player; s.x = 2 * (74 - 60) + 1; s.z = 2 * (59 - 60) + 1; s.yaw = Math.PI / 2; s.pitch = 0.05; MZ.state.tools.bike = 1; MZ.ride('bike'); MZ.player.bikeV = 6; MZ.player.pedPh = 0.6; window.__gait = null; };
SETUP['b52-fp-bike'] = chain(townHs, bike52, () => { window.__camH = null; MZ.state.player.view = 1; });
SETUP['b52-bike-side'] = chain(townHs, bike52, () => {
  MZ.state.player.view = 3;
  if (!window.__camHookB) { window.__camHookB = true; MZ.world.scene.onBeforeRenderObservable.add(() => { const c = window.__camB; if (!c) return; const p = MZ.state.player, cam = MZ.world.camera; cam.position.set(p.x + c[0], c[1], p.z + c[2]); cam.setTarget(new BABYLON.Vector3(p.x + (c[3] || 0), 1.0, p.z)); }); }
  window.__camB = [0.3, 1.0, -2.8, 0.2];
});
SETUP['hs-town'] = chain(townHs, omniBase, () => {
  MZ.ride(false); MZ.T.view3 = { back: 30, up: 14 };
  const s = MZ.state.player; s.view = 3; s.x = 2 * (70 - 60); s.z = 2 * (59 - 60) + 14; s.yaw = Math.PI; s.pitch = 0.35;
});
const ORDER = ['b52-ride-side-stop', 'b52-ride-back34-stop', 'b52-ride-front34-stop', 'b52-ride-rear-stop', 'b52-ride-side-gallop', 'b52-ride-back34-gallop', 'b52-ride-front34-gallop', 'b52-ride-rear-gallop', 'b52-fp-horse-stop', 'b52-fp-horse-gallop', 'b52-fp-bike', 'b52-bike-side', 'hs-town', 'hs-stable-10m', 'hs-stable-60m', 'hs-stop-10m', 'hs-stop-60m', 'hs-omni-run', 'hs-omni-side', 'hs-omni-60m', 'hs-ride-side', 'hs-ride-back34', 'hs-ride-front34', 'hs-ride-fp', 'ci-tower-10m', 'ci-tower-60m', 'ci-office-10m', 'ci-office-60m', 'ci-waterworks-10m', 'ci-waterworks-60m', 'ci-market-10m', 'ci-market-60m', 'ci-bigpower-10m', 'ci-bigpower-60m', 'ci-highschool-10m', 'ci-highschool-60m', 'ci-busstop-10m', 'ci-busstop-60m', 'ci-depot-10m', 'ci-depot-60m', 'ci-park-10m', 'ci-park-60m', 'city-avenue', 'city-view', 'city-far', 'bus-run', 'bus-lane', 'bike-side', 'bike-back34', 'bike-front34', 'bike-fp', 'tn-apartment-10m', 'tn-apartment-60m', 'tn-powerplant-10m', 'tn-powerplant-60m', 'tn-school-10m', 'tn-school-60m', 'tn-watertower-10m', 'tn-watertower-60m', 'tn-farm-10m', 'tn-farm-60m', 'tn-mine-10m', 'tn-mine-60m', 'paved', 'aptview', 'start', 'wide', 'near', 'near2', 'build', 'town', 'panel', 'work', 'cobble', 'newb', 'newbnear', 'newbfar', 'smoke', 'bigsoil', 'village', 'lshape', 'land9', 'landtab', 'landedge', 'kindrock', 'kindforest', 'kindclay'];

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of DEVS) for (const q of QS) {
    const D = DEV[dev];
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.touch, hasTouch: D.touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(q => { try { localStorage.setItem('machizukuri-gfx', q); } catch (e) { /* なし */ } }, q);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (FIXED) {
      await ctx.addInitScript(() => { let a = 1014 >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
      await ctx.addInitScript(() => { const st = document.createElement('style'); st.textContent = '#notes,#banner,#bgLoad{display:none!important}'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(st)); });
    }
    await page.goto(BASE);
    await page.click('#tbtn .go', { timeout: 90000 });
    await page.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 180000 });
    await page.evaluate(() => new Promise(r => { const t = setInterval(() => { const a = window.MZ.gfx && MZ.gfx.assets; if (!a || a.done >= a.total) { clearInterval(t); r(); } }, 300); setTimeout(r, 120000); }));
    if (FIXED) await page.evaluate(() => { MZ.timeFix = 5; });
    const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    for (const name of ORDER) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      await page.evaluate(() => { window.__cam = null; window.__cam2 = null; });
      await page.evaluate(typeof SETUP[name] === 'string' ? SETUP[name] : '(' + SETUP[name].toString() + ')()');
      /* β0.4.0：段階が村以上なら、町の組（町の建物・舗装道路の絵）を読んで待つ（β0.1.0 には無い） */
      await page.evaluate(() => { const A = window.MZ.gfx && MZ.gfx.assets; if (A && A.townCheck) A.townCheck(); });
      await page.waitForFunction(nm => {
        const G = window.MZ.gfx, A = G && G.assets; if (!A || !A.townOn) return true;
        if (A.done < A.total) return false; if (!A.townOn()) return true;
        const g = G.looks.state.glb, low = G.key === 'low';
        if (A.townOn() && !['stable', 'horsestop'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far)) || (A.townOn() && !low && !(G.looks.vehicles.horse && G.looks.vehicles.horse.near && G.looks.vehicles.omnibus && G.looks.vehicles.omnibus.near && G.looks.vehicles.omnibus.far && G.looks.vehicles.horse.far))) return false;   // β0.5.1：厩舎・停留所・馬・乗合馬車
        if (/^b52-.*bike/.test(nm) && G.key !== 'low' && !(G.looks.vehicles.bike && G.looks.vehicles.bike.near)) return false;   // β0.5.2：自転車（近く用）
        const okT = ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far)) && !!G.ground.plugin.asp;
        if (!okT || !A.cityOn || !A.cityOn()) return okT;
        const v = G.looks.vehicles;   // β0.5.0：都市の組（建物 9 種・バス・自転車）
        return ['tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot', 'park'].every(k => g[k] && (low ? g[k].xfar : g[k].near && g[k].far)) && !!(v.bus && v.bus.xfar) && !!(v.bike && v.bike.far) && (low || !!(v.bus.near && v.bike.near));
      }, name, { timeout: 240000 }).catch(() => { console.log('  町の絵が届かなかった', name); });
      /* 並べ直しを待たずに強制（β0.2.0 のときだけ）。そのあと描かせる */
      await page.evaluate(() => { if (window.MZ.gfx && MZ.gfx.nodes) { const s = MZ.state.player; MZ.gfx.nodes.flush(); MZ.gfx.grass.layout(s.x, s.z); if (MZ.gfx.looks.nearTick) MZ.gfx.looks.nearTick(1, true); if (MZ.gfx.fire.smokeTick) MZ.gfx.fire.smokeTick(s.x, s.z); } });
      await frames(q === 'high' ? 2 : 4);
      const file = OUT + (TAG ? TAG + '-' : '') + dev + '-' + name + '-' + (TAG === 'b010' ? 'x' : q) + '.png';
      await page.screenshot({ path: file, timeout: 600000 });
      const info = await page.evaluate(() => (window.MZ.gfx ? { tris: MZ.gfx.tris(), q: MZ.gfx.key } : {}));
      console.log(path.basename(file), JSON.stringify(info));
      if (name === 'panel' || name === 'work' || name === 'landtab') await page.evaluate(() => MZ.ui.panel(false));
    }
    if (errs.length) console.log('  エラー', dev, q, errs.slice(0, 3).join(' | '));
    await ctx.close();
    if (TAG === 'b010') break;   // β0.1.0 は画質の指定が効かないので 1 回だけ
  }
  await br.close();
})().catch(e => { console.error(e); process.exit(2); });

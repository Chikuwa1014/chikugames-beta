/* ローポリ猫パラダイス — 調整用の数値と、島の配置（見た目 vis・当たり判定 cols・にぼし nibo）
   このファイルは DOM も Babylon も使わない（dev/route-check.cjs が node で読み込んで、足場の道筋を確かめる）。
   座標：x 東、z 北、y 上（メートル）。猫は足元（y）が基準。 */
(function () {
  const NP = window.NP = window.NP || {};
  NP.VERSION = 'β0.1.0';
  NP.SAVE_KEY = 'nekoparadise-save';
  NP.SAVE_VER = 1;

  NP.T = {
    R: 0.2,            // 猫の体の半幅（壁との押し戻し）
    FR: 0.12,          // 足場に立てる半幅（縁では少しはみ出しても落ちない）
    H: 0.4,            // 猫の背の高さ（天井に頭をぶつける）
    STEP: 0.15,        // この高さまでの段は自動で乗り越える
    HOP: 0.5,          // この高さまでの段は、押しこむと小さく跳んで乗る
    G: 22,             // 重力
    JUMP_H: 1.3,       // ジャンプの高さ
    WALK: 1.2, RUN: 3.5,
    LEAP: 2.8,         // ジャンプの瞬間の前への速さ（歩きから跳んでも約 2m 進む）
    RUN_STICK: 0.85,   // スティックをこれ以上倒すと走る
    ISLAND_R: 23.4,    // 島の当たり判定の半径
    FALL_Y: -2.2,      // これより下に落ちたら安全な地面へ戻す
    SEA_Y: -0.8,
    NIBO_N: 12,
    catGlb: false,     // true にすると assets/models/cat.glb を読む（ファイルを置いてから true にする。無い・読めないときは仮の猫）
    catGlbDir: 'assets/models/', catGlbFile: 'cat.glb'
  };

  const L = NP.level = { vis: [], cols: [], nibo: [], names: {}, routes: {}, spawn: { x: 0, y: 0, z: -12, yaw: 0 }, lighthouse: { x: 0, z: 4 } };
  const K = NP.COLORS = {
    grass: '#A7E3A0', grass2: '#8FD78C', sand: '#F7E7BA', cliff: '#C9A97E', cliff2: '#B58F68',
    wood: '#E8B887', woodD: '#C98F5C', woodL: '#F5D3A8', white: '#FFFDF6', cream: '#FFF1D2', pink: '#F7A8B8', red: '#F28B82',
    blue: '#8DBDF0', navy: '#5C7FB8', rock: '#BDB8CC', rockD: '#A29DB8', leaf: '#6FCB8B', leaf2: '#58B97A', trunk: '#B98A62',
    yellow: '#FFE08A', door: '#9C6B4A', glass: '#CFEFFF', dark: '#4A4660'
  };
  const col = (name, cx, cz, w, d, y0, y1) => {
    const c = { n: name || '', x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1 };
    L.cols.push(c); if (name) L.names[name] = c; return c;
  };
  const box = (cx, cz, w, d, y0, y1, c, ry) => L.vis.push({ t: 'box', x: cx, z: cz, w, d, y0, y1, c, ry: ry || 0 });
  const cyl = (cx, cz, r, y0, y1, c, sides, rt) => L.vis.push({ t: 'cyl', x: cx, z: cz, r, rt: rt == null ? r : rt, y0, y1, c, s: sides || 8 });
  const ball = (cx, cy, cz, r, c, sy) => L.vis.push({ t: 'ico', x: cx, y: cy, z: cz, r, sy: sy || 1, c });
  const solid = (name, cx, cz, w, d, y0, y1, c) => { col(name, cx, cz, w, d, y0, y1); box(cx, cz, w, d, y0, y1, c); };
  NP.rect = c => c;

  /* 木箱（上の面に板の帯） */
  const crate = (name, x, z, s, top) => {
    col(name, x, z, s, s, 0, top); box(x, z, s, s, 0, top, K.wood);
    box(x, z, s + 0.04, s + 0.04, top - 0.14, top - 0.02, K.woodD); box(x, z, s + 0.04, s + 0.04, 0.02, 0.14, K.woodD);
  };
  /* 低い屋根の家・小屋（当たり判定は屋根の大きさの箱。壁は少し内側） */
  const house = (name, x, z, w, d, top, wall, roof, nowin) => {
    col(name, x, z, w, d, 0, top);
    box(x, z, w - 0.35, d - 0.35, 0, top - 0.3, wall);
    box(x, z, w, d, top - 0.3, top, roof);
    const fz = z - d / 2 + 0.16;
    box(x - w * 0.22, fz - 0.02, 0.7, 0.06, 0, Math.min(1.5, top - 0.5), K.door);
    if (!nowin) box(x + w * 0.2, fz - 0.02, 0.6, 0.06, 0.8, Math.min(1.5, top - 0.5), K.glass);
  };
  /* 木（幹と丸いこずえ。collide なら幹に当たり判定） */
  const tree = (x, z, h, c1, c2, collide) => {
    cyl(x, z, 0.28, 0, h, K.trunk, 7, 0.2);
    ball(x, h + 0.5, z, 1.25 + h * 0.08, c1 || K.leaf, 0.9);
    ball(x + 0.55, h - 0.2, z + 0.3, 0.85 + h * 0.05, c2 || K.leaf2, 0.9);
    if (collide) col('', x, z, 0.5, 0.5, 0, h);
  };

  /* ---------- 島 ---------- */
  cyl(0, 0, 24.2, -3.5, -0.05, K.sand, 22, 24.0);        // 砂浜（外側）と島の側面
  cyl(0, 0, 24.0, -3.5, -2.0, K.cliff2, 22, 23.4);
  cyl(0, 0, 21.8, -0.4, 0.0, K.grass, 22, 21.8);           // 草の地面
  cyl(0, 0, 21.8, -0.8, -0.4, K.cliff, 22, 22.4);
  const sp = L.spawn;

  /* ---------- 灯台（0,4）。足場の道筋の終点 ---------- */
  const LX = L.lighthouse.x, LZ = L.lighthouse.z;
  col('tower', LX, LZ, 2.0, 2.0, 0, 8.2);
  const bands = [K.red, K.white, K.red, K.white];
  for (let i = 0; i < 4; i++) {
    const y0 = i * 2.05, y1 = y0 + 2.05, r0 = 1.4 - i * 0.1, r1 = 1.4 - (i + 1) * 0.1;
    cyl(LX, LZ, r0, y0, y1, bands[i], 10, r1);
  }
  box(LX, LZ - 1.27, 0.7, 0.12, 0, 1.3, K.door);
  box(LX, LZ - 1.1, 0.4, 0.1, 4.6, 5.3, K.glass);
  col('gallery', LX, LZ, 4.4, 4.4, 7.0, 8.5);   // 下は見えない壁（下から頭をぶつけて入りこまないように）
  cyl(LX, LZ, 2.45, 8.2, 8.5, K.cream, 12, 2.45);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; box(LX + Math.cos(a) * 2.1, LZ + Math.sin(a) * 2.1, 0.1, 0.1, 8.5, 9.0, K.white); }
  cyl(LX, LZ, 0.85, 8.5, 9.1, K.glass, 8, 0.85);
  col('lantern', LX, LZ, 1.4, 1.4, 8.5, 9.3);
  cyl(LX, LZ, 1.15, 9.1, 9.3, K.dark, 8, 1.15);      // 屋根の板（ここが一番高い所。猫が立つ）
  cyl(LX + 0.5, LZ + 0.5, 0.04, 9.3, 10.2, K.dark, 5);   // 風見の棒
  ball(LX + 0.5, 10.3, LZ + 0.5, 0.13, K.yellow);
  /* 灯台のまわりの足場（らせん）。地上からの道筋の終わり。光る台のように見える木の棚 */
  const ledge = (name, x, z, top) => {
    col(name, x, z, 1.6, 1.6, top - 1.2, top); box(x, z, 1.6, 1.6, top - 0.35, top, K.woodL);
    box(x, z, 1.7, 1.7, top - 0.5, top - 0.35, K.woodD);
    cyl(x, z, 0.1, 0, top - 0.5, K.woodD, 6);   // 支えの柱
  };
  ledge('LE1', 2.9, 2.4, 5.3); ledge('LE2', 3.0, 5.0, 6.1); ledge('LE3', 1.9, 6.95, 6.9); ledge('LE4', -0.6, 7.4, 7.7);

  /* ---------- 東の道筋：木箱 → 小屋の屋根 → 木の枝 → 物干し台 → 灯台 ---------- */
  crate('crateA', 3.0, -2.4, 1.0, 0.6);
  crate('crateB', 3.0, -1.0, 1.0, 1.3);
  house('shed', 6.0, -1.0, 3.2, 3.2, 2.1, K.cream, K.red);
  cyl(9.5, -1.0, 0.45, 0, 7.2, K.trunk, 7, 0.3);
  col('trunkE', 9.5, -1.0, 0.8, 0.8, 0, 7.2);
  const branch = (name, cx, cz, w, d, top) => { col(name, cx, cz, w, d, top - 1.2, top); box(cx, cz, w, d, top - 0.3, top, K.trunk); };
  branch('b1', 8.55, -1.0, 1.1, 0.8, 3.0);
  branch('b2', 8.9, 0.3, 0.8, 1.8, 3.9);
  ball(9.5, 8.0, -1.0, 2.6, K.leaf, 0.85); ball(8.2, 7.2, -0.2, 1.8, K.leaf2, 0.85); ball(10.8, 7.1, -1.6, 1.6, K.leaf2, 0.85);
  /* 物干し台：板と、両はしの柱、ひも、洗濯物 */
  col('plank', 6.65, 1.6, 5.3, 0.8, 3.3, 4.5); box(6.65, 1.6, 5.3, 0.8, 4.2, 4.5, K.woodL);
  cyl(4.3, 1.6, 0.1, 0, 4.2, K.woodD, 6); cyl(9.0, 1.6, 0.1, 0, 4.2, K.woodD, 6);
  cyl(4.5, 1.6, 0.06, 4.5, 6.0, K.woodD, 6); cyl(8.7, 1.6, 0.06, 4.5, 6.0, K.woodD, 6);
  box(6.6, 1.6, 4.3, 0.04, 5.92, 5.98, K.white);
  [[5.2, K.pink], [5.9, K.blue], [6.7, K.yellow], [7.5, K.pink]].forEach(([x, c]) => box(x, 1.6, 0.5, 0.04, 5.3, 5.92, c));

  /* ---------- 西の道筋：階段状の岩 → 岩山の上 → 家の屋根 ---------- */
  [[-9, -4.0, 0.7], [-9, -1.8, 1.4], [-9, 0.4, 2.1], [-9, 2.6, 2.8]].forEach(([x, z, t], i) => {
    col('R' + (i + 1), x, z, 2.4, 2.4, 0, t); box(x, z, 2.4, 2.4, 0, t - 0.12, i % 2 ? K.rock : K.rockD); box(x, z, 2.5, 2.5, t - 0.12, t, K.rock);
  });
  col('R5', -9.2, 5.0, 3.4, 3.2, 0, 3.5); box(-9.2, 5.0, 3.4, 3.2, 0, 3.38, K.rock); box(-9.2, 5.0, 3.5, 3.3, 3.38, 3.5, K.grass2);
  house('H2', -12.8, 2.6, 3.6, 3.2, 3.4, K.cream, K.blue);

  /* ---------- 北の道筋：木箱 → 小屋の屋根 ---------- */
  crate('C0', -0.5, 15.4, 1.0, 0.6); crate('C1', 1.0, 15.4, 1.0, 1.3);
  house('hut', 4.0, 15.4, 3.2, 3.0, 2.0, K.cream, K.pink);

  /* ---------- 桟橋（東の海へ。高さ 0.3 の段なので小さく跳んで乗る） ---------- */
  col('pier', 26.0, -6.0, 11.0, 1.6, -0.5, 0.3); box(26.0, -6.0, 11.0, 1.6, -0.5, 0.3, K.woodL);
  for (let i = 0; i < 6; i++) { cyl(21.5 + i * 2, -6.8, 0.1, -1.2, 0.5, K.woodD, 6); cyl(21.5 + i * 2, -5.2, 0.1, -1.2, 0.5, K.woodD, 6); }
  for (let i = 0; i < 10; i++) box(21.4 + i * 1.1, -6.0, 0.05, 1.6, 0.3, 0.32, K.woodD);

  /* ---------- 塀・ベンチ・低い段（小さく跳ぶ練習） ---------- */
  col('wall1', -5.0, -5.5, 4.4, 0.5, 0, 0.9); box(-5.0, -5.5, 4.4, 0.5, 0, 0.78, K.rock); box(-5.0, -5.5, 4.5, 0.6, 0.78, 0.9, K.rockD);
  solid('wall2', -2.4, -5.5, 0.5, 2.6, 0, 0.5, K.rock);
  solid('bench', 6.0, -9.0, 1.6, 0.5, 0.0, 0.45, K.woodL); box(6.0, -9.2, 1.6, 0.08, 0.45, 0.9, K.woodL);
  col('', 6.0, -9.2, 1.6, 0.1, 0.45, 0.9);
  solid('step', 12.0, -12.0, 2.0, 2.0, 0, 0.35, K.rock);
  /* 低い柵（小さく跳んで乗れる） */
  for (let i = 0; i < 5; i++) { const x = -14 + i * 0.9; box(x, -9.0, 0.12, 0.12, 0, 0.5, K.woodD); }
  col('fence', -12.0, -9.0, 4.0, 0.14, 0, 0.5); box(-12.0, -9.0, 4.0, 0.06, 0.28, 0.4, K.woodL);

  /* ---------- 木・草・花・岩（飾り。当たり判定はなく、大きい木だけ幹に当たる） ---------- */
  let seed = 20261210;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const free = (x, z, pad) => !L.cols.some(c => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad)
    && Math.hypot(x - sp.x, z - sp.z) > 2.5 && Math.hypot(x - LX, z - LZ) > 3.2;
  [[-16, -12, 3.4], [16, -14, 3.0], [14, 8, 3.6], [-6, 12, 3.2], [-17, 10, 3.4], [8, 19, 3.0], [-3, -17, 2.8], [18, -2, 3.2], [-18, -3, 3.0], [0, 20, 3.4]].forEach(([x, z, h]) => {
    if (free(x, z, 1.2)) tree(x, z, h, rnd() < 0.5 ? K.leaf : '#8ADCA0', K.leaf2, true);
  });
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 17, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, 1.0)) continue;
    ball(x, 0.2, z, 0.35 + rnd() * 0.25, rnd() < 0.5 ? K.leaf : K.leaf2, 0.7);
  }
  const fl = [K.pink, K.yellow, K.white, '#B9A7F0'];
  for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2, r = 3 + rnd() * 18.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, 0.5)) continue;
    box(x, z, 0.1, 0.1, 0.0, 0.14, K.leaf2); box(x, z, 0.2, 0.2, 0.14, 0.2, fl[(rnd() * 4) | 0]);
  }
  for (let i = 0; i < 16; i++) {   // 浜の岩
    const a = rnd() * Math.PI * 2, r = 19.5 + rnd() * 3, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, 1.0) || (x > 19 && Math.abs(z + 6) < 3)) continue;
    ball(x, 0.15, z, 0.4 + rnd() * 0.5, rnd() < 0.5 ? K.rock : K.rockD, 0.7);
  }

  /* ---------- にぼし 12 個（足元の y と一緒に。多くは高い所） ---------- */
  [
    [-3.5, 0, -9.5], [3.0, 1.3, -1.0], [6.0, 2.1, -1.0], [8.55, 3.0, -1.0], [6.8, 4.5, 1.6], [1.9, 6.9, 6.95],
    [-1.4, 8.5, 4.0], [0.0, 9.3, 4.0], [-9.2, 3.5, 5.0], [-12.8, 3.4, 2.6], [29.5, 0.3, -6.0], [4.0, 2.0, 15.4]
  ].forEach(([x, y, z]) => L.nibo.push({ x, y, z }));

  /* ---------- 足場の道筋（dev/route-check.cjs が、順にジャンプで渡れることを確かめる）。'ground' は地面 ---------- */
  L.routes = {
    east: ['ground', 'crateA', 'crateB', 'shed', 'b1', 'b2', 'plank', 'LE1', 'LE2', 'LE3', 'LE4', 'gallery', 'lantern'],
    west: ['ground', 'R1', 'R2', 'R3', 'R4', 'R5'],
    westHouse: ['R4', 'H2'],
    north: ['ground', 'C0', 'C1', 'hut'],
    wall: ['ground', 'wall1'],
    pier: ['ground', 'pier']
  };
})();

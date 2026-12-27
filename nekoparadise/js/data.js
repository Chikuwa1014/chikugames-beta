/* ローポリ猫パラダイス — 調整用の数値と、島の配置（地面の高さ NP.H・当たり判定 cols・飾り deco・木 trees・にぼし nibo・住んでいる猫 cats）
   見た目の形は Blender で作った assets/models/ の GLB（dev/blender/）。Blender 側もこのファイルを読む（dev/blender/level.cjs）ので、
   配置を変えたら GLB を作り直す。このファイルは DOM も Babylon も使わない（dev/route-check.cjs も node で読む）。
   座標：x 東、z 北、y 上（メートル）。猫は足元（y）が基準。 */
(function () {
  const NP = window.NP = window.NP || {};
  NP.VERSION = 'β0.4.0';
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
    SEA_Y: -0.8,
    WET_Y: -1.0,       // 足元がこれより下（海の中）になったら、安全な地面へ戻す
    NIBO_N: 12
  };

  const L = NP.level = { cols: [], nibo: [], names: {}, routes: {}, deco: [], trees: [], props: [], cats: [], spawn: { x: 0, y: 0, z: -12, yaw: 0 }, lighthouse: { x: 0, z: 4 } };
  const col = (name, cx, cz, w, d, y0, y1) => {
    const c = { n: name || '', x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1 };
    L.cols.push(c); if (name) L.names[name] = c; return c;
  };

  /* ---------- 地面の高さ（式。Blender の dev/blender/lib.py と、海の絵 js/sea.js にも同じ式がある） ---------- */
  const HILLS = L.hills = [
    { x: 13.5, z: 12.5, r: 6.0, h: 1.1 }, { x: -13, z: -14.5, r: 5.2, h: 0.95 }, { x: -9.5, z: 14.5, r: 5.4, h: 1.0 }, { x: 10.5, z: -16.8, r: 3.8, h: 0.5 }
  ];
  /* 浜のはじまる半径（向きによって出入りする） */
  NP.coast = a => 20.6 + 0.8 * Math.sin(2 * a + 1.0) + 0.5 * Math.sin(3 * a + 2.0) + 0.3 * Math.sin(5 * a);
  NP.H = function (x, z) {
    let h = 0;
    for (let i = 0; i < HILLS.length; i++) { const q = HILLS[i], d = Math.hypot(x - q.x, z - q.z) / q.r; if (d < 1) h += q.h * (0.5 + 0.5 * Math.cos(d * Math.PI)); }
    const r = Math.hypot(x, z); if (r < 18) return h;
    const d = r - NP.coast(Math.atan2(z, x)); if (d <= 0) return h;
    return h * Math.max(0, 1 - d / 3) - (d < 5 ? 0.05 * d * d : 1.25 + 0.5 * (d - 5));   // 沖はまっすぐ深くなる
  };
  /* 土の道（折れ線）。道の上には草を生やさない */
  L.paths = [
    [[0, -14.5], [0.3, -9.5], [1.0, -5.2], [1.5, -2.4], [1.2, 0.4], [0, 2.4]],
    [[1.0, -5.2], [4.8, -4.4], [8.5, -4.8], [14, -6.2], [20.6, -6]], [[5.2, -4.4], [5.3, -2.6]],
    [[0.4, -8.2], [-4, -7.7], [-8.6, -7.2], [-12.4, -5.2], [-13.6, 0.8]],
    [[1.2, 0.4], [-2.6, 1.4], [-4.2, 5], [-3.0, 10], [0.4, 12.9], [3.3, 13.7]]
  ];
  const pathD = NP.pathD = (x, z) => {
    let m = 99;
    L.paths.forEach(P => { for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } });
    return m;
  };

  const sq = (name, x, z, s, top) => col(name, x, z, s, s, 0, top);
  const sp = L.spawn;

  /* ---------- 灯台（0,4）。足場の道筋の終点 ---------- */
  const LX = L.lighthouse.x, LZ = L.lighthouse.z;
  col('tower', LX, LZ, 2.0, 2.0, 0, 8.2);
  col('gallery', LX, LZ, 4.4, 4.4, 7.0, 8.5);   // 下は見えない壁（下から頭をぶつけて入りこまないように）
  col('lantern', LX, LZ, 1.4, 1.4, 8.5, 9.3);   // 屋根の板（ここが一番高い所。猫が立つ）
  /* 灯台のまわりの足場（らせん）。地上からの道筋の終わり */
  const ledge = (name, x, z, top) => col(name, x, z, 1.6, 1.6, top - 1.2, top);
  ledge('LE1', 2.9, 2.4, 5.3); ledge('LE2', 3.0, 5.0, 6.1); ledge('LE3', 1.9, 6.95, 6.9); ledge('LE4', -0.6, 7.4, 7.7);

  /* ---------- 東の道筋：木箱 → 小屋の屋根 → 木の枝 → 物干し台 → 灯台 ---------- */
  sq('crateA', 3.0, -2.4, 1.0, 0.6);
  sq('crateB', 3.0, -1.0, 1.0, 1.3);
  col('shed', 6.0, -1.0, 3.2, 3.2, 0, 2.1);
  col('trunkE', 9.5, -1.0, 0.8, 0.8, 0, 7.2);
  col('b1', 8.55, -1.0, 1.1, 0.8, 1.8, 3.0);
  col('b2', 8.9, 0.3, 0.8, 1.8, 2.7, 3.9);
  col('plank', 6.65, 1.6, 5.3, 0.8, 3.3, 4.5);

  /* ---------- 西の道筋：階段状の岩 → 岩山の上 → 家の屋根 ---------- */
  [[-9, -4.0, 0.7], [-9, -1.8, 1.4], [-9, 0.4, 2.1], [-9, 2.6, 2.8]].forEach(([x, z, t], i) => sq('R' + (i + 1), x, z, 2.4, t));
  col('R5', -9.2, 5.0, 3.4, 3.2, 0, 3.5);
  col('H2', -12.8, 2.6, 3.6, 3.2, 0, 3.4);

  /* ---------- 北の道筋：木箱 → 小屋の屋根 ---------- */
  sq('C0', -0.5, 15.4, 1.0, 0.6); sq('C1', 1.0, 15.4, 1.0, 1.3);
  col('hut', 4.0, 15.4, 3.2, 3.0, 0, 2.0);

  /* ---------- 桟橋（東の海へ。高さ 0.3 の段なので小さく跳んで乗る） ---------- */
  col('pier', 26.0, -6.0, 11.0, 1.6, -0.5, 0.3);

  /* ---------- 塀・ベンチ・低い段（小さく跳ぶ練習） ---------- */
  col('wall1', -5.0, -5.5, 4.4, 0.5, 0, 0.9);
  col('wall2', -2.4, -5.5, 0.5, 2.6, 0, 0.5);
  col('bench', 6.0, -9.0, 1.6, 0.5, 0.0, 0.45); col('', 6.0, -9.2, 1.6, 0.1, 0.45, 0.9);
  col('step', 12.0, -12.0, 2.0, 2.0, 0, 0.35);
  col('fence', -12.0, -9.0, 4.0, 0.14, 0, 0.5);

  /* ---------- 島の暮らしの小物（β0.2.0。上に乗れる。道筋には重ねない） ---------- */
  const prop = (t, x, z, w, d, h, ry) => { const y = NP.H(x, z); L.props.push({ t, x, y, z, ry: ry || 0 }); if (h) col('', x, z, w, d, y - 0.2, y + h); };
  prop('well', -5.4, 1.6, 1.5, 1.5, 0.75);
  prop('barrel', 7.95, -2.2, 0.6, 0.6, 0.8); prop('barrel', 8.0, -2.85, 0.6, 0.6, 0.8);
  prop('barrel', 21.6, -7.6, 0.6, 0.6, 0.8);
  prop('cathouse', 3.6, -7.2, 1.3, 1.2, 1.05, 0);
  prop('boat', 17.6, -10.6, 1.5, 3.0, 0.55);
  prop('rack', 7.4, 16.6, 1.8, 0.7, 0);
  prop('sign', 2.0, -6.4, 0.2, 0.2, 0);
  prop('mailbox', -11.6, 0.5, 0.35, 0.35, 0.95);
  prop('veg', -16.3, 4.2, 2.0, 3.0, 0.22);
  prop('logs', -14.0, 5.0, 1.4, 0.8, 0.75);
  prop('bowls', 4.9, -6.6, 0, 0, 0);
  prop('nets', 20.6, -4.1, 1.0, 0.9, 0.45);
  prop('pots', 2.2, 13.55, 0.5, 0.5, 0); prop('pots', -10.7, 0.75, 0, 0, 0); prop('pots', 1.9, 1.9, 0, 0, 0);
  prop('lamp', -1.0, -7.0, 0.24, 0.24, 2.3); prop('lamp', 12.4, -5.0, 0.24, 0.24, 2.3); prop('lamp', -5.1, 7.4, 0.24, 0.24, 2.3);
  prop('arch', 1.6, 18.6, 0, 0, 0);
  prop('table', 12.6, 12.0, 0.9, 0.9, 0.55);
  prop('stones', -15.5, -15.8, 0, 0, 0);

  /* ---------- 木（形は props.glb。幹に当たり判定） ---------- */
  let seed = 20261210;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const free = (x, z, pad) => !L.cols.some(c => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad)
    && Math.hypot(x - LX, z - LZ) > 2.2;
  [
    ['oak', -16, -12, 1.1], ['pine', -14.2, -17.2, 1.0], ['sakura', -11.2, -13, 1.0], ['oak', 16, -13.6, 1.0], ['sakura', 14.2, 14.2, 1.15], ['oak', 9.8, 11.2, 0.95],
    ['sakura', -6.6, 12.2, 1.0], ['oak', -11.6, 15.6, 1.15], ['pine', -17.4, 9.6, 1.05], ['pine', 8, 19, 0.95], ['sakura', -3.4, -17, 0.95], ['oak', 17.4, 0.6, 1.05],
    ['pine', -18, -3.2, 0.95], ['oak', -1.6, 19.6, 0.9], ['pine', 13.6, 5.6, 1.1], ['pine', 15.2, 7.6, 0.9],
    ['palm', 20.8, 3.2, 1.0], ['palm', 19.4, -13.2, 0.95], ['palm', 5.6, -20.6, 1.05], ['palm', -8.4, -20.4, 0.9], ['palm', -21, 3.4, 1.0], ['palm', 5.4, 21.2, 0.9]
  ].forEach(([t, x, z, s]) => {
    const y = NP.H(x, z); L.trees.push({ t, x, y: y - 0.04, z, ry: rnd() * 6.28, s }); col('', x, z, 0.5, 0.5, y - 0.3, y + 2.6 * s);
  });

  /* ---------- 草・花・しげみ・石・貝がら（飾り。当たり判定なし。形は props.glb） ---------- */
  const nearNibo = (x, z) => Math.hypot(x + 3.5, z + 9.5) < 1.6;   // 地面のにぼしを、しげみでかくさない
  const put = (t, x, z, s, c) => L.deco.push({ t, x, y: NP.H(x, z), z, ry: rnd() * 6.28, s, c: c || 0 });
  const any = (r0, r1) => { const a = rnd() * 6.2832, r = Math.sqrt(r0 * r0 + rnd() * (r1 * r1 - r0 * r0)); return [Math.cos(a) * r, Math.sin(a) * r]; };
  const inland = (x, z) => Math.hypot(x, z) - NP.coast(Math.atan2(z, x));   // 負なら草地、正なら浜
  for (let i = 0; i < 4800; i++) {
    const [x, z] = any(0, 21.5), d = pathD(x, z), n = Math.sin(x * 0.55 + 1.3) * Math.cos(z * 0.5 - x * 0.2) + 0.55 * Math.sin(x * 1.3 + z * 1.1);
    if (d < 0.75 || inland(x, z) > -0.35 || !free(x, z, 0.02)) continue;
    if (n < -0.25 && rnd() < 0.72) continue;                     // 草の多い所と少ない所
    put(n > 0.55 && rnd() < 0.45 ? 'tall' : 'grass', x, z, 0.75 + rnd() * 0.6, (rnd() * 3) | 0);
  }
  for (let i = 0; i < 46; i++) {                                  // 花は何本かずつ、かたまって咲く
    const [cx, cz] = any(2, 19.5), k = ['daisy', 'tulip', 'bell', 'poppy'][(rnd() * 4) | 0], c = (rnd() * 3) | 0;
    for (let j = 0, m = 4 + rnd() * 8; j < m; j++) {
      const x = cx + (rnd() - 0.5) * 2.2, z = cz + (rnd() - 0.5) * 2.2;
      if (pathD(x, z) > 0.7 && inland(x, z) < -0.5 && free(x, z, 0.12)) put(k, x, z, 0.8 + rnd() * 0.5, c);
    }
  }
  for (let i = 0; i < 60; i++) {
    const [x, z] = any(4, 19.6);
    if (pathD(x, z) > 1.3 && inland(x, z) < -0.8 && free(x, z, 0.7) && Math.hypot(x - sp.x, z - sp.z) > 2.6) nearNibo(x, z) || put(rnd() < 0.35 ? 'berry' : 'bush', x, z, 0.7 + rnd() * 0.55);
  }
  [[4.1, 0.75], [7.9, 0.72], [-14.9, 0.7], [-11, 4.6], [2.1, 17.2], [5.9, 14], [-7.4, -3], [-10.6, -5.2], [-7.3, 6.8]].forEach(([x, z]) => put('bush', x, z, 0.55 + rnd() * 0.3));
  for (let i = 0; i < 24; i++) { const [x, z] = any(5, 19); if (pathD(x, z) > 1 && free(x, z, 0.3)) for (let j = 0; j < 3; j++) put('shroom', x + rnd() * 0.5, z + rnd() * 0.5, 0.6 + rnd() * 0.7); }
  for (let i = 0; i < 260; i++) { const [x, z] = any(1, 23.5), d = pathD(x, z); if ((d > 0.45 && d < 0.95 || (inland(x, z) > 0.2 && rnd() < 0.5)) && free(x, z, 0.05)) put('pebble', x, z, 0.6 + rnd() * 1.0, (rnd() * 3) | 0); }
  for (let i = 0; i < 120; i++) { const [x, z] = any(20, 24.5), d = inland(x, z); if (d > 0.7 && d < 3.7 && free(x, z, 0.1)) put(rnd() < 0.6 ? 'shell' : 'star', x, z, 0.7 + rnd() * 0.6, (rnd() * 3) | 0); }
  for (let i = 0; i < 90; i++) { const [x, z] = any(19.5, 22.5), d = inland(x, z); if (d > -0.4 && d < 1.3 && pathD(x, z) > 0.7 && free(x, z, 0.1)) put('beachgrass', x, z, 0.8 + rnd() * 0.6); }

  for (let i = 0; i < 64; i++) {                                  // 西の岩山の上（R5）の草と花
    const a = (rnd() - 0.5) * 3.1, b = (rnd() - 0.5) * 2.9, r5 = L.names.R5;
    if (Math.hypot(a, b) > 0.45) L.deco.push({ t: i % 6 ? 'grass' : ['daisy', 'bell', 'poppy'][(i / 6 | 0) % 3], x: (r5.x0 + r5.x1) / 2 + a, y: r5.y1, z: (r5.z0 + r5.z1) / 2 + b, ry: rnd() * 6.28, s: 0.6 + rnd() * 0.35, c: i % 3 });
  }

  /* ---------- 子猫の寝床（南の桜の下。birth.js）。yaw は正面の向き ---------- */
  L.nest = { x: -1.3, y: 0, z: -16.5, yaw: 0.45 };
  L.deco = L.deco.filter(d => Math.hypot(d.x - L.nest.x, d.z - L.nest.z) > 1.25 && Math.hypot(d.x - L.nest.x - 0.75, d.z - L.nest.z - 1.45) > 0.9);   // 寝床と、その正面は草をあける
  col('nest', L.nest.x, L.nest.z, 1.1, 0.95, -0.1, 0.2);

  /* ---------- 猫の模様（名前と、一覧の丸の色）。茶白・キジ白・クリーム・さび・レッドポイントは子猫にだけ出る ---------- */
  NP.COATS = {
    orange: ['茶トラ', '#f3a344', '#cf6d1c'], kijitora: ['キジトラ', '#b08a62', '#46342a'], calico: ['三毛', '#fffaf2', '#e88f35'], hachiware: ['ハチワレ', '#34323c', '#fffaf2'],
    white: ['白', '#fdf8ef', '#efe3d0'], gray: ['グレー', '#8795aa', '#64738a'], sabashiro: ['サバ白', '#a3abb8', '#ffffff'], black: ['黒', '#33323d', '#23222b'],
    chashiro: ['茶白', '#f3a344', '#fffaf2'], kijishiro: ['キジ白', '#b08a62', '#fffaf2'], cream: ['クリーム', '#f8ddb0', '#e6b678'], sabi: ['さび', '#3a3138', '#d5782f'], redpoint: ['レッドポイント', '#fff3df', '#e8a157'],
    siam: ['シャム', '#f6e8d2', '#4e3932'], ushi: ['牛柄', '#fffaf2', '#2d2b34'], bengal: ['ベンガル', '#dba052', '#4a2c1b'], silver: ['シルバー', '#d3d7de', '#3e444f'],
    abi: ['アビシニアン', '#b9743f', '#3d241a'], usumike: ['うす三毛', '#fffaf2', '#98a2b4'], choco: ['チョコ', '#7a4e38', '#56321f']
  };

  /* ---------- 島に住んでいる猫（n 名前・at いる所。仲よくなると家族になれる。family.js） ---------- */
  L.cats = [
    { skin: 'calico', x: 5.7, y: 0.45, z: -8.95, yaw: 3.0, anim: 'Loaf', n: 'モモ', at: 'ベンチの上' },
    { skin: 'kijitora', x: -5.6, y: 0.9, z: -5.5, yaw: 1.5, anim: 'Sleep', n: 'トラ', at: '石の塀の上' },
    { skin: 'hachiware', x: 2.3, y: 0, z: -9.0, yaw: -2.3, anim: 'Sit', n: 'ハチ', at: 'ベンチの近く' },
    { skin: 'white', x: -3.4, y: 0, z: 4.4, yaw: -2.6, anim: 'Groom', n: 'ユキ', at: '灯台の西' },
    { skin: 'gray', x: 4.9, y: 2.0, z: 16.1, yaw: 3.6, anim: 'Sleep', n: 'ソラ', at: '北の小屋の屋根' },
    { skin: 'sabashiro', x: 27.0, y: 0.3, z: -5.6, yaw: 1.2, anim: 'Sit', n: 'サバ', at: '東の桟橋' },
    { skin: 'black', x: -13.8, y: 3.4, z: 3.5, yaw: 2.6, anim: 'Loaf', n: 'クロ', at: '西の家の屋根' },
    { skin: 'ushi', x: -15.6, y: 0, z: 7.4, yaw: 2.2, anim: 'Loaf', n: 'ウシオ', at: '畑の北' },
    { skin: 'abi', x: 17.6, y: 0, z: -4.0, yaw: -1.7, anim: 'Sit', n: 'アビ', at: '桟橋の手前' },
    { skin: 'usumike', x: -1.6, y: 0, z: 16.8, yaw: 2.6, anim: 'Groom', n: 'ミルク', at: '北の木箱の近く' },
    { skin: 'choco', x: -14.2, y: 0.75, z: 5.0, yaw: 2.9, anim: 'Sleep', n: 'ココ', at: 'まきの上' },
    { skin: 'siam', x: 12.7, y: NP.H(12.6, 12) + 0.55, z: 12.1, yaw: -2.4, anim: 'Sit', n: 'シャル', at: '丘のテーブルの上' },
    { skin: 'bengal', x: -9.6, y: 2.1, z: 1.1, yaw: 2.4, anim: 'PoseElegant', n: 'レオ', at: '岩の階段の3段目' },
    { skin: 'silver', x: 1.6, y: 8.5, z: 2.6, yaw: 2.5, anim: 'Loaf', n: 'ギン', at: '灯台の上' }
  ];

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

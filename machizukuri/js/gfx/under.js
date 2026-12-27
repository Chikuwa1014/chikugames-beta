/* 荒野開拓記（仮） — 描画の層：地下鉄（β0.6.3。5p 章）
   ・地下の地図：地下の部品（車両基地・駅・線路）をえらぶと、カメラが空から見下ろす（地面・線路・ホーム・電車の点だけ。ほかはカメラの layerMask で描かない）。地面を暗くするのは GroundPlugin の
     uniform（gMapDark。写真・sampler は足さない）。
   ・ホーム：地下 12m の、その駅の真下。ホームにいる間は地上の物（地面・建物・草・木・人・車・空）を描かない（カメラの layerMask が UG の物だけ）。ホーム・電車は GLB（b_subway_platform・b_train_mid・b_train_head。高・中。
     低と読めないときはコードの形）。GLB の材質は地下だけの光（ugHemi・ugDir。太陽・半球光は UG を照らさない）と、霧なし（_noAir）で描く。
   ・電車の中：車内の一人称。窓の外をトンネルの壁と明かりが流れる。
   描く物はどれも専用の layerMask（地下 UG・地図 MAP）を持つ。ふだんのカメラの layerMask は 0x0FFFFFFF（元のまま）。 */
(function () {
  const MZ = window.MZ, B = BABYLON, G = MZ.gfx, T = MZ.T;
  const UG = 0x10000000, MAP = 0x20000000, NORM = 0x0FFFFFFF;
  const U = G.under = { UG, MAP, NORM, mats: {}, ver: -1, platRoot: null, intRoot: null, mapRoot: null, dots: [], lamps: [], sc: null };
  const Mt = () => MZ.metro;
  const mat = (hex, alpha) => {
    const key = hex + '|' + (alpha || 1);
    if (!U.mats[key]) {
      const m = new B.StandardMaterial('ug_' + key, G.scene), c = B.Color3.FromHexString(hex).toLinearSpace();
      m.disableLighting = true; m.emissiveColor = c; m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); m.fogEnabled = false; m.backFaceCulling = false;
      if (alpha && alpha < 1) { m.alpha = alpha; m.transparencyMode = B.Material.MATERIAL_ALPHABLEND; }
      U.mats[key] = m;
    }
    return U.mats[key];
  };
  const fin = (m, mask, parent) => { m.layerMask = mask; m.isPickable = false; m.receiveShadows = false; m.alwaysSelectAsActiveMesh = true; if (parent) m.parent = parent; return m; };
  const bx = (parent, mask, w, h, d, x, y, z, hex, alpha) => {
    const m = B.MeshBuilder.CreateBox('', { width: w, height: h, depth: d }, G.scene);
    m.position.set(x, y, z); m.material = mat(hex, alpha); return fin(m, mask, parent);
  };
  const cy = (parent, mask, dia, h, x, y, z, hex, alpha, tess) => {
    const m = B.MeshBuilder.CreateCylinder('', { diameter: dia, height: h, tessellation: tess || 20 }, G.scene);
    m.position.set(x, y, z); m.material = mat(hex, alpha); return fin(m, mask, parent);
  };
  const dispose = n => { if (!n) return; n.getChildMeshes(false).forEach(m => m.dispose(false, false)); n.dispose(false, false); };

  /* ---------- GLB（β0.6.3 区切り 4）：ホーム b_subway_platform・電車 b_train_mid・b_train_head（中間車・先頭車。近く用。写真 tile・stain） ----------
     読み込んだ GLB の座標（左手系に直した後。x は GLB の README と逆向き）：ホームの床 y=0・レールの頭 y=−1.1。線路は x=+4.98（track_L）と −4.98（track_R）、島式ホームは x ±3.5（β0.6.6 で広げた）、階段は真ん中（z −2.7〜+2.76）。
     ゲームのホームの局所座標（u＝のびる向き・v＝階段がわが −）へは、GLB を y まわりに 90° 回し（u＝z・v＝−x）、島の真ん中を v＝−4.15（歩ける v −7.6〜−0.7 の真ん中）に置く。電車は x=−4.98 の線路（局所 v＝+0.83）に止め、島がわ（+x）の扉 door_L1〜4 が開く。 */
  const GL = U.glb = { plat: null, car: null, head: null, carFar: null, pend: {} }, VC = -4.15, TRX = -4.98;
  const lineHex = c => Mt().COLORS[c].hex;
  const prepGlb = ms => ms.forEach(m => { m.layerMask = UG; const mt = m.material; if (mt) { mt._noAir = true; if (mt.environmentIntensity !== undefined) mt.environmentIntensity = 0.3; mt.maxSimultaneousLights = 4; } });
  U.loadGlb = () => {
    const a = G.assets; if (!a || !a.loaderOk || !a.loaderOk() || !G.key || G.key === 'low') return;
    [['plat', 'b_subway_platform'], ['car', 'b_train_mid'], ['head', 'b_train_head'], ['carFar', 'b_train_depot_far']].forEach(k => {
      if (GL[k[0]] || GL.pend[k[0]]) return;
      GL.pend[k[0]] = true;
      a.model(k[1]).then(ms => { if (k[0] !== 'carFar') prepGlb(ms); GL[k[0]] = ms; U.glbVer = (U.glbVer || 0) + 1; if (k[0] === 'carFar' && G.looks && G.looks.trainsChanged) G.looks.trainsChanged(); }, () => { GL.pend[k[0]] = false; });   // 読めなければコードの形のまま（carFar は車両基地の電車。地上に出る）
    });
  };
  U.glbOk = () => G.key !== 'low' && !!GL.plat && !!GL.car && !!GL.head;
  /* 地下だけの光。太陽・半球光（・たき火の光）は UG の物を照らさない。ホーム・電車の GLB の材質だけが使う */
  U.ensureLights = () => {
    if (U.lt) return; const sc = G.scene;
    const h = new B.HemisphericLight('ugHemi', new B.Vector3(0.15, 1, 0.1), sc); h.diffuse = new B.Color3(1, 0.96, 0.88); h.groundColor = new B.Color3(0.45, 0.45, 0.5); h.specular = B.Color3.Black(); h.intensity = 1.5; h.includeOnlyWithLayerMask = UG;
    const d = new B.DirectionalLight('ugDir', new B.Vector3(-0.35, -1, 0.25), sc); d.diffuse = new B.Color3(1, 0.95, 0.86); d.specular = new B.Color3(0.3, 0.3, 0.3); d.intensity = 1.2; d.includeOnlyWithLayerMask = UG;
    [G.sun, G.hemi, G.fire && G.fire.light].forEach(l => { if (l) l.excludeWithLayerMask = (l.excludeWithLayerMask | UG) >>> 0; });
    U.lt = [h, d];
  };
  /* 線の色の物：材質 M_line を、線の色 c（Mt.COLORS の番号。−1 は線に入っていない駅の灰色）にした複製（元のメッシュごとに色ごと 1 つだけ作る。形は元と共有） */
  U.lineSrc = (m, c) => {
    if (!m.material || m.material.name !== 'M_line') return m;
    const key = c >= 0 ? c : 'x'; m._lv = m._lv || {};
    if (!m._lv[key]) {
      const v = m.clone(m.name + '_L' + key), mt = m.material.clone('M_line_' + key);
      mt.albedoColor = B.Color3.FromHexString(c >= 0 ? lineHex(c) : '#9AA0A6').toLinearSpace();
      mt._noAir = m.material._noAir;
      v.material = mt; v.setEnabled(false); v.layerMask = m.layerMask; m._lv[key] = v;
    }
    return m._lv[key];
  };
  const inst = (src, parent) => {
    const i = src.createInstance(src.name + '_i'); i.parent = parent; i.layerMask = UG; i.isPickable = false; i.alwaysSelectAsActiveMesh = true;
    return i;
  };
  const lineCOf = b => { const li = b ? Mt().lineOfStation(b.id) : -1; return li >= 0 ? Mt().lines()[li].c : -1; };

  /* ---------- カメラの見えるもの・地面の暗さ ---------- */
  let clear0 = null;
  function applyMask() {
    const cam = G.cam, m = Mt().mode;
    cam.layerMask = m === 'platform' || m === 'train' ? UG : Mt().map ? MAP : NORM;
    const dark = m === 'surface' && Mt().map;
    if (G.ground.plugin) G.ground.plugin.mapDark = dark ? 1 : 0;
    if (!clear0) clear0 = G.scene.clearColor.clone();
    G.scene.clearColor = m !== 'surface' ? new B.Color4(0.02, 0.02, 0.03, 1) : dark ? new B.Color4(0.02, 0.025, 0.035, 1) : clear0;
    U.maskGround();
  }
  /* 地面のメッシュ（土地の中・外の起伏）は、地図のときも描く */
  U.maskGround = () => { [G.ground.hi, G.ground.lo].forEach(m => { if (m) m.layerMask = NORM | MAP; }); };
  U.setMode = m => { applyMask(); if (m === 'surface') { U.dropInterior(); } };
  U.setMap = on => { applyMask(); if (on) U.mapBuild(); };

  /* ---------- 地下の地図 ---------- */
  U.mapBuild = () => {
    dispose(U.mapRoot); const M = Mt(), root = U.mapRoot = new B.TransformNode('mapRoot', G.scene), Y = 0.12;
    U.dots.forEach(d => d.dispose(false, false)); U.dots = [];
    /* ホーム・車両基地 */
    MZ.town.all.forEach(b => {
      const d = MZ.BUILDS[b.t]; if (d.sub !== 'station' && d.sub !== 'depot') return;
      const g = M.geomOf(b), r = g.rect, w = r.x1 - r.x0, dd = r.z1 - r.z0;
      bx(root, MAP, w, 0.06, dd, g.cx, Y, g.cz, d.sub === 'depot' ? '#6B7480' : '#59606C');
      if (d.sub === 'station') {
        const li = M.lineOfStation(b.id), hex = li >= 0 ? lineHex(M.lines()[li].c) : '#E8E4D8';
        cy(root, MAP, 7.5, 0.1, g.cx, Y + 0.25, g.cz, '#F1ECDC', 1, 24); cy(root, MAP, 5.2, 0.12, g.cx, Y + 0.3, g.cz, hex, 1, 24);
      } else bx(root, MAP, 8, 0.08, 8, g.cx, Y + 0.08, g.cz + 0, '#262B33');
    });
    /* 線路 */
    M.tracks().forEach(t => {
      for (let i = 1; i < t.pts.length; i++) {
        const a = t.pts[i - 1], c = t.pts[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]), horiz = Math.abs(c[0] - a[0]) >= Math.abs(c[1] - a[1]);
        bx(root, MAP, (horiz ? L : 0) + 3, 0.1, (horiz ? 0 : L) + 3, (a[0] + c[0]) / 2, Y + 0.14, (a[1] + c[1]) / 2, lineHex(t.c));
      }
    });
    /* えらんだ始まり */
    if (M.sel) { const b = MZ.town.byId[M.sel.id]; if (b) { const g = M.geomOf(b), r = g.rect; bx(root, MAP, r.x1 - r.x0 + 3, 0.05, r.z1 - r.z0 + 3, g.cx, Y + 0.02, g.cz, '#FFFFFF', 0.45); } }
    U.ver = M.ver;
  };
  const cursor = () => {
    if (U.cur) return U.cur;
    const c = U.cur = new B.TransformNode('mapCur', G.scene);
    const ring = B.MeshBuilder.CreateTorus('', { diameter: 7, thickness: 0.7, tessellation: 28 }, G.scene); ring.material = mat('#FFFFFF'); fin(ring, MAP, c); ring.position.y = 0.6;
    const dot = cy(c, MAP, 1.6, 0.2, 0, 0.6, 0, '#FFFFFF');
    U.hov = bx(null, MAP, 1, 0.08, 1, 0, 0.5, 0, '#FFE066', 0.45);
    U.foot = bx(null, MAP, 1, 0.08, 1, 0, 0.45, 0, '#6BD16B', 0.4); U.footR = mat('#E0665C', 0.45); U.footG = mat('#6BD16B', 0.4);
    U.foot2 = bx(null, MAP, 4, 0.1, 4, 0, 0.5, 0, '#FFFFFF', 0.5);
    return c;
  };
  U.dispCursor = () => { if (U.cur) { dispose(U.cur); U.cur = null; [U.hov, U.foot, U.foot2].forEach(m => m && m.dispose(false, false)); U.hov = U.foot = U.foot2 = null; } };
  function mapUpdate() {
    const M = Mt(), s = MZ.state.player, b = MZ.build;
    if (U.ver !== M.ver) U.mapBuild();
    if (U.maskT === undefined || (U.maskT = (U.maskT + 1) % 30) === 0) U.maskGround();
    const c = cursor(); c.position.set(s.x, 0, s.z);
    /* ねらっている物 */
    if (M.hover) { const bd = MZ.town.byId[M.hover.id]; if (bd) { const g = M.geomOf(bd), r = g.rect; U.hov.setEnabled(true); U.hov.position.set(g.cx, 0.5, g.cz); U.hov.scaling.set(r.x1 - r.x0 + 1, 1, r.z1 - r.z0 + 1); } } else U.hov.setEnabled(false);
    /* 置く場所の四角（駅は、入口 4m とホーム 8×72m） */
    const d = b.key && MZ.BUILDS[b.key];
    if (d && (d.sub === 'station' || d.sub === 'depot') && b.gx !== undefined) {
      const g = M.geom(b.key, b.gx, b.gz, b.r), r = g.rect;
      U.foot.setEnabled(true); U.foot.position.set(g.cx, 0.45, g.cz); U.foot.scaling.set(r.x1 - r.x0, 1, r.z1 - r.z0); U.foot.material = b.ok ? U.footG : U.footR;
      if (d.sub === 'station') { U.foot2.setEnabled(true); U.foot2.position.set(g.cx, 0.5, g.cz); } else U.foot2.setEnabled(false);
    } else { U.foot.setEnabled(false); U.foot2.setEnabled(false); }
    /* 電車の点（線ごと） */
    M.lines().forEach((l, i) => {
      if (!U.dots[i]) U.dots[i] = cy(null, MAP, 6, 0.3, 0, 0.7, 0, '#FFFFFF', 1, 16);
      const p = M.lineTrain(i, M.clock);
      U.dots[i].setEnabled(!!p); if (p) U.dots[i].position.set(p.x, 0.75, p.z);
    });
    for (let i = M.lines().length; i < U.dots.length; i++) U.dots[i].setEnabled(false);
  }

  /* ---------- ホーム ---------- */
  const DEPTH = () => -T.subDepth;
  U.buildPlatform = b => {
    U.dropPlatform(); U.platGlb = false;
    const M = Mt(), g = M.geomOf(b), root = U.platRoot = new B.TransformNode('plat', G.scene);
    root.position.set(g.cx, DEPTH(), g.cz); root.rotation.y = M.platYaw(g);
    const li = M.lineOfStation(b.id), lh = li >= 0 ? lineHex(M.lines()[li].c) : '#9AA0A6', P = root, L = 110;
    if (U.glbOk()) { U.platGlb = true; glbSigns(b, buildPlatformGlb(root, li >= 0 ? M.lines()[li].c : -1)); return; }
    /* 床：ホーム（v −8〜−0.5・y 0）と線路の床（y −1）。トンネルは u ±110 まで */
    bx(P, UG, 72, 1.0, 7.5, 0, -0.5, -4.25, '#B9B6AC'); bx(P, UG, 72, 0.02, 7.5, 0, 0.01, -4.25, '#C9C6BC');
    bx(P, UG, 2 * L, 0.2, 8, 0, -1.1, 0, '#2E2D2B');
    bx(P, UG, 72, 0.02, 0.35, 0, 0.02, -0.7, '#E8C440');   // 縁の黄色い線
    for (let k = 0; k < 2; k++) bx(P, UG, 2 * L, 0.12, 0.12, 0, -0.95, 1.1 + (k ? 0.72 : -0.72), '#8D9298');   // レール
    for (let u = -L; u < L; u += 1) bx(P, UG, 0.3, 0.1, 2.4, u, -1.0, 1.1, '#4A3F34');
    /* かべ・天井 */
    bx(P, UG, 2 * L, 6.6, 0.3, 0, 2.3, 4.15, '#3C4048');   // 線路のうしろのかべ
    bx(P, UG, 2 * L, 0.3, 12.6, 0, 5.75, -2, '#43474F');     // 天井
    for (const sg of [-1, 1]) bx(P, UG, L - 36, 6.6, 0.3, sg * (L + 36) / 2, 2.3, -4.15, '#3C4048'); // 走る所の前のかべ（ホームの外）
    bx(P, UG, 34, 5.5, 0.3, -19, 2.75, -8.15, '#7B7F86'); bx(P, UG, 34, 5.5, 0.3, 19, 2.75, -8.15, '#7B7F86');   // ホームのうしろのかべ（階段の口 4m をあける）
    bx(P, UG, 4, 2.2, 0.3, 0, 4.4, -8.15, '#7B7F86');   // 階段の口の上
    bx(P, UG, 0.4, 5.5, 12.4, -36.2, 2.75, -2, '#2A2D33'); bx(P, UG, 0.4, 5.5, 12.4, 36.2, 2.75, -2, '#2A2D33');   // 仮の柱（ホームの両はし。トンネルの口は上と下の枠）
    bx(P, UG, 72, 0.9, 0.3, 0, 5.0, -8.0, lh); bx(P, UG, 70, 0.4, 0.05, 0, 3.5, -7.98, lh, 1);   // 線の色の帯
    /* 階段の口：明るい通路が上へ */
    for (let i = 0; i < 8; i++) bx(P, UG, 3.4, 0.35 * (i + 1), 0.9, 0, 0.175 * (i + 1), -8.8 - i * 0.9, i % 2 ? '#BEB9AE' : '#A9A59A');
    bx(P, UG, 3.6, 4.5, 0.2, 0, 4.1, -16.2, '#FFF2C8'); bx(P, UG, 4, 0.3, 8, 0, 4.6, -12.6, '#4A4E56');
    bx(P, UG, 1.0, 0.5, 0.1, 0, 3.9, -8.05, '#F1ECDC');
    /* 照明（天井の白い線）・柱・ベンチ・駅名の看板 */
    for (let u = -33; u <= 33; u += 6) { bx(P, UG, 0.5, 0.08, 10.4, u, 5.55, -2, '#FFFFFF'); }
    for (let u = -30; u <= 30; u += 12) { if (Math.abs(u) < 3) continue; for (const v of [-2.25, -6.05]) { bx(P, UG, 0.7, 5.6, 0.7, u, 2.8, v, '#9EA2A8'); bx(P, UG, 0.2, 0.9, 1.4, u, 3.9, v, lh); } }
    [-24, -14, 14, 24].forEach(u => { bx(P, UG, 2.4, 0.15, 0.6, u, 0.5, -7.5, '#8A6A45'); bx(P, UG, 2.4, 0.6, 0.12, u, 0.9, -7.85, '#8A6A45'); });
    for (let u = -L; u < L; u += 10) { bx(P, UG, 0.4, 0.25, 0.2, u, 3.2, 3.9, '#FFE9A8'); }
    for (let u = -L; u < -36; u += 10) bx(P, UG, 0.4, 0.25, 0.2, u, 3.2, -3.95, '#FFE9A8');
    for (let u = 36; u < L; u += 10) bx(P, UG, 0.4, 0.25, 0.2, u, 3.2, -3.95, '#FFE9A8');
    /* 駅の看板（うしろのかべ・階段の口の上） */
    signs(b, P, [-30, -18, -8, 8, 18, 30].map(u => ['name', u, 2.3, -7.97, 0, 1, 3.2, 0.8]).concat([['exit', 0, 3.9, -7.99, 0, 1, 1.4, 0.42]]), 0.95);
    /* 電車（4 両） */
    const tr = U.train = { root: new B.TransformNode('train', G.scene), doors: [] };
    tr.root.parent = P;
    for (let k = 0; k < T.trainCars; k++) {
      const cu = (k - (T.trainCars - 1) / 2) * T.trainCar, car = new B.TransformNode('car' + k, G.scene); car.parent = tr.root; car.position.x = cu;
      bx(car, UG, 19.6, 3.2, 2.9, 0, 1.7, 1.1, '#DADCD8'); bx(car, UG, 19.62, 0.3, 2.92, 0, 0.95, 1.1, lh); bx(car, UG, 19.4, 0.2, 2.7, 0, 3.4, 1.1, '#9AA0A6'); bx(car, UG, 19.0, 0.5, 2.5, 0, 0.0, 1.1, '#26292E');
      [[-8, 3.4], [0, 5.2], [8, 3.4]].forEach(w => bx(car, UG, w[1], 1.0, 0.06, w[0], 2.1, -0.39, '#26384A'));
      [-4.5, 4.5].forEach(du => {
        bx(car, UG, 1.5, 2.3, 0.04, du, 1.25, -0.2, '#F6E7B8');
        const p1 = bx(car, UG, 0.72, 2.3, 0.08, du - 0.36, 1.25, -0.38, '#C9CCC8'), p2 = bx(car, UG, 0.72, 2.3, 0.08, du + 0.36, 1.25, -0.38, '#C9CCC8');
        tr.doors.push({ p1, p2, du });
      });
    }
    tr.root.setEnabled(false);
  };
  /* 駅の看板（β0.6.8。真っ白だった）：駅の名前（線の名前と何駅めか）・となりの駅・線の色・出口・ポスターを、1 枚の絵（計算で描く）にまとめ、1 つのメッシュで描く。
     quads：[絵の名前, 中心 x・y・z, 面の向き nx・nz, 幅, 高さ]（ホームの局所座標） */
  const SG = { name: [0, 0, 1024, 256], hang: [0, 260, 840, 256], num: [848, 264, 172, 172], exit: [0, 520, 504, 150], p0: [512, 520, 508, 232], p1: [0, 760, 508, 232], p2: [512, 760, 508, 232] };
  function signTex(b) {
    const M = Mt(), li = M.lineOfStation(b.id), ln = li >= 0 ? M.lines()[li] : null, k = ln ? ln.s.indexOf(b.id) : -1, hex = ln ? lineHex(ln.c) : '#9AA0A6';
    const t = new B.DynamicTexture('ugSign', { width: 1024, height: 1024 }, G.scene, true), c = t.getContext(), F = '"Hiragino Sans","Noto Sans JP","Yu Gothic","Meiryo",sans-serif';
    const nm = ln ? M.lineName(li) : '地下鉄', no = ln ? (k + 1) + ' 駅め' : '駅';
    const tx = (s, x, y, px, col, al, mw) => { c.font = '700 ' + px + 'px ' + F; c.fillStyle = col; c.textAlign = al || 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y, mw || 900); };
    const box = (r, col) => { c.fillStyle = col; c.fillRect(r[0], r[1], r[2], r[3]); };
    const dot = (x, y, r, s) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = hex; c.fill(); c.lineWidth = r * 0.14; c.strokeStyle = '#FFFFFF'; c.stroke(); tx(s, x, y + r * 0.06, r * 1.15, '#FFFFFF'); };
    c.fillStyle = '#F4F3EE'; c.fillRect(0, 0, 1024, 1024);
    /* 駅名の板：上に名前、下に線の色の帯と、となりの駅 */
    let r = SG.name; box(r, '#F7F6F1'); tx(nm + ' ' + no, 540, 84, 96, '#1F2328', 'center', 760); if (ln) dot(98, 84, 62, String(k + 1));
    c.fillStyle = hex; c.fillRect(0, 164, 1024, 92);
    if (ln) {
      const loop = !!ln.loop, n = ln.s.length, pv = k > 0 ? k : 0, nx = k + 1 < n ? k + 2 : 0;
      tx(pv ? '◀ ' + pv + ' 駅め' : loop ? '' : '線のはし', 40, 212, 50, '#FFFFFF', 'left'); tx(nx ? nx + ' 駅め ▶' : loop ? '' : '線のはし', 984, 212, 50, '#FFFFFF', 'right');
    } else tx('この駅は まだ線に つながっていません', 512, 212, 46, '#FFFFFF');
    /* つり下げの板 */
    r = SG.hang; box(r, '#1F2A3A'); c.fillStyle = hex; c.fillRect(r[0], r[1] + 210, r[2], 46); if (ln) dot(r[0] + 100, r[1] + 105, 66, String(k + 1));
    tx(nm + ' のりば', r[0] + 500, r[1] + 108, 92, '#FFFFFF', 'center', 620);
    /* 柱の板 */
    r = SG.num; box(r, '#F7F6F1'); if (ln) dot(r[0] + 86, r[1] + 70, 54, String(k + 1)); tx(ln ? nm : '駅', r[0] + 86, r[1] + 148, 36, '#1F2328', 'center', 160);
    r = SG.exit; box(r, '#0E7A43'); tx('出口', r[0] + 330, r[1] + 78, 96, '#FFFFFF');
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 15; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(60, r[1] + 118); c.lineTo(94, r[1] + 118); c.lineTo(94, r[1] + 92); c.lineTo(128, r[1] + 92); c.lineTo(128, r[1] + 66); c.lineTo(162, r[1] + 66); c.lineTo(162, r[1] + 40); c.lineTo(196, r[1] + 40); c.stroke();   // 階段の絵
    [['p0', '#2F6E3B', 'とれたて やさい', '市場で まいにち'], ['p1', '#8A3B22', '馬車で お出かけ', '停留所で お待ちください'], ['p2', '#24507F', '電車で となりの町へ', 'かけこみ乗車は あぶないです']].forEach(p => {
      const q = SG[p[0]]; box(q, '#FBFAF6'); c.fillStyle = p[1]; c.fillRect(q[0], q[1], q[2], 26); c.fillRect(q[0], q[1] + q[3] - 26, q[2], 26); tx(p[2], q[0] + q[2] / 2, q[1] + 96, 54, p[1], 'center', 480); tx(p[3], q[0] + q[2] / 2, q[1] + 166, 32, '#3A3A3A', 'center', 480);
    });
    t.update(true); t.anisotropicFilteringLevel = 8; return t;
  }
  function signs(b, parent, quads, bright) {
    const t = signTex(b), pos = [], uv = [], ix = [], nor = [];
    quads.forEach(q => {
      const [k, x, y, z, nx, nz, w, h] = q, r = SG[k], rx = -nz, rz = nx, n = pos.length / 3;   // 見る人の右＝上 × 視線（視線は −n）
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(p => {
        pos.push(x + rx * p[0] * w / 2, y + p[1] * h / 2, z + rz * p[0] * w / 2); nor.push(nx, 0, nz);
        uv.push((r[0] + (p[0] + 1) / 2 * r[2]) / 1024, 1 - (r[1] + (1 - p[1]) / 2 * r[3]) / 1024);
      });
      ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    const m = new B.Mesh('ugSigns', G.scene), vd = new B.VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ix; vd.applyToMesh(m);
    const mt = new B.StandardMaterial('ugSignM', G.scene); mt.disableLighting = true; mt.emissiveTexture = t; t.level = bright; mt.emissiveColor = B.Color3.Black(); mt.diffuseColor = B.Color3.Black(); mt.specularColor = B.Color3.Black(); mt.fogEnabled = false; mt.backFaceCulling = false;
    m.material = mt; fin(m, UG, parent); U.signM = mt; return m;
  }
  const dropSigns = () => { if (U.signM) { if (U.signM.emissiveTexture) U.signM.emissiveTexture.dispose(); U.signM.dispose(); U.signM = null; } };
  /* GLB のホームの看板の場所（subway_platform.py の「駅名の板」「柱の板」「つり下げの板」「出口の灯り」「ポスター」と同じ。x は左右同じ形） */
  function glbSigns(b, gl) {
    const Q = [], WX = 6.5;
    for (const s of [1, -1]) {
      [-27, -15, -3, 3, 15, 27].forEach(z => Q.push(['name', (WX - 0.225) * s, 1.85, z, -s, 0, 2.4, 0.6]));
      [-33, -21, -9, 9, 21, 33].forEach((z, i) => Q.push(['p' + ((i + (s > 0 ? 1 : 0)) % 3), (WX - 0.245) * s, 1.625, z, -s, 0, 1.2, 0.55]));
    }
    [-30, -24, -18, -12, -6, 6, 12, 18, 24, 30].forEach(z => [1.9, -1.9].forEach(x => [-1, 1].forEach(e => Q.push(['num', x, 2.4, z + e * 0.296, 0, e, 0.4, 0.4]))));
    [-33, -9, 9, 33].forEach(z => [-1, 1].forEach(e => Q.push(['hang', 0, 2.775, z + e * 0.042, 0, e, 1.8, 0.55])));
    [-4.5, 5].forEach(z => [-1, 1].forEach(e => Q.push(['exit', 0, 2.85, z + e * 0.042, 0, e, 1.0, 0.3])));
    signs(b, gl, Q, 0.8);
  }
  /* ホーム（GLB）：GLB を回して置き、電車 4 両（20m）を x=−4.98 の線路に止める。電車は tr.root.position.z（局所の u）で前後に動かし、両開きの扉 door_L*a・b を左右へ 0.62m ずつ戸袋へすべらせて開く */
  function buildPlatformGlb(P, c) {
    U.ensureLights();
    const gl = new B.TransformNode('platGl', G.scene); gl.parent = P; gl.position.set(0, 0, VC); gl.rotation.y = Math.PI / 2;
    GL.plat.forEach(m => inst(U.lineSrc(m, c), gl));
    const tr = U.train = { root: new B.TransformNode('train', G.scene), doors: [], glb: true };
    tr.root.parent = gl; tr.root.position.set(TRX, 0, 0);
    /* 両はしは先頭車（顔は GLB の前 −z。進む向き +z の先頭は半回転させる）、あいだは中間車。先頭では前照灯だけ、最後尾では尾灯だけを光らせる */
    for (let k = 0; k < T.trainCars; k++) {
      const car = new B.TransformNode('car' + k, G.scene), last = k === T.trainCars - 1, end = k === 0 || last; car.parent = tr.root; car.position.z = (k - (T.trainCars - 1) / 2) * T.trainCar;
      if (last) car.rotation.y = Math.PI;
      const side = last ? 'R' : 'L';   // 島がわの扉。半回転した車は反対の側
      (end ? GL.head : GL.car).forEach(m => {
        const mn = m.material && m.material.name; if (mn === (last ? 'M_taill' : 'M_headl') && end) return;
        const i = inst(U.lineSrc(m, c), car), dm = /^door_([LR])\d([ab])/.exec(m.name);
        if (dm && dm[1] === side) tr.doors.push({ m: i, dir: dm[2] === 'a' ? -1 : 1 });   // 両開き：a は −z、b は +z へ、かべの中の戸袋に入る
      });
    }
    tr.root.setEnabled(false);
    return gl;
  }
  U.dropPlatform = () => { dropSigns(); dispose(U.platRoot); U.platRoot = null; U.train = null; };

  function platUpdate() {
    const M = Mt(), tr = U.train; if (!tr) return;
    const ts = M.trainState(M.cur, M.clock);
    tr.root.setEnabled(ts.present); if (!ts.present) return;
    if (tr.glb) { tr.root.position.z = ts.u; tr.doors.forEach(d => { d.m.position.z = d.dir * 0.62 * ts.open; }); return; }
    tr.root.position.x = ts.u;
    const o = ts.open * 0.78;
    tr.doors.forEach(d => { d.p1.position.x = d.du - 0.36 - o; d.p2.position.x = d.du + 0.36 + o; });
  }

  /* ---------- 電車の中 ---------- */
  U.buildInterior = () => {
    U.dropInterior();
    const root = U.intRoot = new B.TransformNode('int', G.scene), P = root, W = 1.45, M = Mt();
    root.position.set(M.INT.x, DEPTH(), M.INT.z - M.INT.z); // 床の高さ（x・z は世界の原点まわり）
    const li = M.ride ? M.ride.li : 0, lh = li >= 0 && M.lines()[li] ? lineHex(M.lines()[li].c) : '#3FA7E0';
    if (U.glbOk()) {   // GLB の車内：電車 1 両（空ノード eye＝車の真ん中の目の高さ 1.6 が、主人公の目）。扉は閉まっている
      U.ensureLights();
      root.position.set(M.INT.x, DEPTH(), M.INT.z);
      const c = li >= 0 && M.lines()[li] ? M.lines()[li].c : -1;
      GL.car.forEach(m => inst(U.lineSrc(m, c), root));
      tunnelOutside(P, true);
      return;
    }
    bx(P, UG, 2 * W, 0.1, 19.6, 0, -0.05, 0, '#7B6C5A'); bx(P, UG, 2 * W, 0.1, 19.6, 0, 2.45, 0, '#EDEAE0');
    for (const sg of [-1, 1]) {
      bx(P, UG, 0.1, 0.85, 19.6, sg * W, 0.425, 0, '#C9CCC8'); bx(P, UG, 0.1, 0.5, 19.6, sg * W, 2.2, 0, '#C9CCC8'); bx(P, UG, 0.12, 0.12, 19.6, sg * W, 0.92, 0, lh);
      for (let z = -9.6; z <= 9.7; z += 2.4) bx(P, UG, 0.1, 1.1, 0.3, sg * W, 1.4, z, '#D9DBD7');
      [-4.5, 4.5].forEach(z => bx(P, UG, 0.12, 1.1, 1.3, sg * W, 1.4, z, '#9AA0A6'));
      [[-9.4, -5.4], [-3.3, 3.3], [5.4, 9.4]].forEach(r => { const c = (r[0] + r[1]) / 2, w = r[1] - r[0]; bx(P, UG, 0.5, 0.35, w, sg * 1.1, 0.45, c, '#2E5E8E'); bx(P, UG, 0.12, 0.6, w, sg * 1.32, 0.9, c, '#2E5E8E'); });
      for (let z = -9; z <= 9; z += 3) cy(P, UG, 0.06, 2.4, sg * 0.6, 1.2, z, '#C9CCC8', 1, 6);
    }
    bx(P, UG, 2 * W, 2.5, 0.1, 0, 1.2, -9.8, '#B7BBB6'); bx(P, UG, 2 * W, 2.5, 0.1, 0, 1.2, 9.8, '#B7BBB6'); bx(P, UG, 1.0, 1.9, 0.05, 0, 1.0, -9.74, '#8A9096'); bx(P, UG, 1.0, 1.9, 0.05, 0, 1.0, 9.74, '#8A9096');
    for (let z = -8; z <= 8; z += 3.2) bx(P, UG, 0.5, 0.05, 1.6, 0, 2.38, z, '#FFFFFF');
    tunnelOutside(P, false);
  };
  /* 窓の外：トンネルのかべ（明るい灰色のタイル）・ケーブルの棚・床の道床とレール、流れる物（9m ごと：明かりの帯と、かべの照らされた所、うしろの柱形。床の枕木）。
     窓は床から 0.88〜1.82m なので、明かりは目の高さ（1.55m）に置く（前は 2.2m で窓から見えず真っ黒だった）。tall: GLB の電車（床が y=0・窓の外が近い） */
  function tunnelOutside(P, tall) {
    const X = 2.5;
    for (const sg of [-1, 1]) {
      bx(P, UG, 0.2, 4.4, 180, sg * (X + 0.1), 1.6, 0, '#8E959E');
      bx(P, UG, 0.12, 0.18, 180, sg * (X - 0.02), 0.95, 0, '#2A2E34'); bx(P, UG, 0.12, 0.18, 180, sg * (X - 0.02), 2.05, 0, '#2A2E34');
      bx(P, UG, 0.08, 0.1, 180, sg * (X - 0.03), 1.25, 0, '#C26A3A');   // 銅色のケーブル
    }
    bx(P, UG, 5.4, 0.2, 180, 0, -0.3, 0, '#3A3835'); bx(P, UG, 5.4, 0.2, 180, 0, 3.7, 0, '#2A2D33');
    for (const sg of [-1, 1]) bx(P, UG, 0.1, 0.1, 180, sg * 0.72, -0.12, 0, '#8A8F96');   // レール
    U.lamps = [];
    for (const sg of [-1, 1]) for (let i = 0; i < 20; i++) {
      U.lamps.push({ m: bx(P, UG, 0.12, 0.3, 1.6, sg * (X - 0.05), 1.55, 0, '#FFFFFF'), i, off: 0 });          // 明かりの帯
      U.lamps.push({ m: bx(P, UG, 0.04, 1.5, 4.6, sg * (X - 0.02), 1.35, 0, '#D2D0C6'), i, off: 0 });           // 明かりに照らされたかべ
      U.lamps.push({ m: bx(P, UG, 0.3, 4.0, 0.5, sg * (X - 0.1), 1.6, 0, '#4C525B'), i, off: 4.5 });             // かべのうしろの柱形
    }
    for (let i = 0; i < 20; i++) U.lamps.push({ m: bx(P, UG, 4.0, 0.06, 0.28, 0, -0.17, 0, '#4A3F34'), i, off: 4.5, flat: true });   // 枕木
  }
  U.dropInterior = () => { dispose(U.intRoot); U.intRoot = null; U.lamps = []; };
  function intUpdate() {
    const M = Mt(), t = M.ride ? M.ride.t : 0, v = T.trainSpeed, per = 9, n = 20, span = per * n;
    const k = Math.min(1, t / 2.5, M.ride ? (M.ride.dur - t) / 2.5 + 0.15 : 1), sp = Math.max(0.15, k) * v;   // 出発・到着でゆっくり
    U.lampPh = (U.lampPh || 0) + sp * (U.dtLast || 0.016);
    U.lamps.forEach(l => { let z = ((l.i * per + (l.off || 0) - U.lampPh) % span + span) % span - span / 2; l.m.position.z = z; });
  }

  U.update = dt => {
    U.dtLast = dt;
    const M = Mt();
    if (M.mode === 'surface') { if (M.map) mapUpdate(); else if (U.cur) U.dispCursor(); }
    else if (M.mode === 'platform') platUpdate();
    else if (M.mode === 'train') intUpdate();
    if (M.mode !== 'surface' && U.cur) U.dispCursor();
    if (!M.map && U.mapRoot) { dispose(U.mapRoot); U.mapRoot = null; U.dots.forEach(d => d.dispose(false, false)); U.dots = []; U.ver = -1; }
  };
})();

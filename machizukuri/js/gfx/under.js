/* 荒野開拓記（仮） — 描画の層：地下鉄（β0.6.3。5p 章）
   ・地下の地図：地下の部品（車両基地・駅・線路）をえらぶと、カメラが空から見下ろす（地面・線路・ホーム・電車の点だけ。ほかはカメラの layerMask で描かない）。地面を暗くするのは GroundPlugin の
     uniform（gMapDark。写真・sampler は足さない）。
   ・ホーム：地下 12m の、その駅の真下。ホームにいる間は地上の物（地面・建物・草・木・人・車・空）を描かない（カメラの layerMask が UG の物だけ）。ホーム・電車はコードの形（GLB は区切り 4）。
   ・電車の中：車内の一人称。窓の外をトンネルの明かりが流れる。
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
  const lineHex = c => Mt().COLORS[c].hex;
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
    U.dropPlatform();
    const M = Mt(), g = M.geomOf(b), root = U.platRoot = new B.TransformNode('plat', G.scene);
    root.position.set(g.cx, DEPTH(), g.cz); root.rotation.y = M.platYaw(g);
    const li = M.lineOfStation(b.id), lh = li >= 0 ? lineHex(M.lines()[li].c) : '#9AA0A6', P = root, L = 110;
    /* 床：ホーム（v −4〜−0.5・y 0）と線路の床（y −1）。トンネルは u ±110 まで */
    bx(P, UG, 72, 1.0, 3.5, 0, -0.5, -2.25, '#B9B6AC'); bx(P, UG, 72, 0.02, 3.5, 0, 0.01, -2.25, '#C9C6BC');
    bx(P, UG, 2 * L, 0.2, 8, 0, -1.1, 0, '#2E2D2B');
    bx(P, UG, 72, 0.02, 0.35, 0, 0.02, -0.7, '#E8C440');   // 縁の黄色い線
    for (let k = 0; k < 2; k++) bx(P, UG, 2 * L, 0.12, 0.12, 0, -0.95, 1.1 + (k ? 0.72 : -0.72), '#8D9298');   // レール
    for (let u = -L; u < L; u += 1) bx(P, UG, 0.3, 0.1, 2.4, u, -1.0, 1.1, '#4A3F34');
    /* かべ・天井 */
    bx(P, UG, 2 * L, 6.6, 0.3, 0, 2.3, 4.15, '#3C4048');   // 線路のうしろのかべ
    bx(P, UG, 2 * L, 0.3, 8.6, 0, 5.75, 0, '#43474F');     // 天井
    bx(P, UG, 2 * L - 76, 6.6, 0.3, 0, 2.3, -4.15, '#3C4048'); // 走る所の前のかべ（ホームの外）
    bx(P, UG, 34, 5.5, 0.3, -19, 2.75, -4.15, '#7B7F86'); bx(P, UG, 34, 5.5, 0.3, 19, 2.75, -4.15, '#7B7F86');   // ホームのうしろのかべ（階段の口 4m をあける）
    bx(P, UG, 4, 2.2, 0.3, 0, 4.4, -4.15, '#7B7F86');   // 階段の口の上
    bx(P, UG, 0.4, 5.5, 8.4, -36.2, 2.75, 0, '#2A2D33'); bx(P, UG, 0.4, 5.5, 8.4, 36.2, 2.75, 0, '#2A2D33');   // 仮の柱（ホームの両はし。トンネルの口は上と下の枠）
    bx(P, UG, 72, 0.9, 0.3, 0, 5.0, -4.0, lh); bx(P, UG, 70, 0.4, 0.05, 0, 3.5, -3.98, lh, 1);   // 線の色の帯
    /* 階段の口：明るい通路が上へ */
    for (let i = 0; i < 8; i++) bx(P, UG, 3.4, 0.35 * (i + 1), 0.9, 0, 0.175 * (i + 1), -4.8 - i * 0.9, i % 2 ? '#BEB9AE' : '#A9A59A');
    bx(P, UG, 3.6, 4.5, 0.2, 0, 4.1, -12.2, '#FFF2C8'); bx(P, UG, 4, 0.3, 8, 0, 4.6, -8.6, '#4A4E56');
    bx(P, UG, 1.0, 0.5, 0.1, 0, 3.9, -4.05, '#F1ECDC');
    /* 照明（天井の白い線）・柱・ベンチ・駅名の看板 */
    for (let u = -33; u <= 33; u += 6) { bx(P, UG, 0.5, 0.08, 6.4, u, 5.55, 0, '#FFFFFF'); }
    for (let u = -30; u <= 30; u += 12) { if (Math.abs(u) < 3) continue; bx(P, UG, 0.7, 5.6, 0.7, u, 2.8, -2.0, '#9EA2A8'); bx(P, UG, 0.2, 0.9, 1.4, u, 3.9, -2.0, lh); }
    [-24, -14, 14, 24].forEach(u => { bx(P, UG, 2.4, 0.15, 0.6, u, 0.5, -3.5, '#8A6A45'); bx(P, UG, 2.4, 0.6, 0.12, u, 0.9, -3.85, '#8A6A45'); });
    for (let u = -L; u < L; u += 10) { bx(P, UG, 0.4, 0.25, 0.2, u, 3.2, 3.9, '#FFE9A8'); }
    for (let u = -L; u < -36; u += 10) bx(P, UG, 0.4, 0.25, 0.2, u, 3.2, -3.95, '#FFE9A8');
    for (let u = 36; u < L; u += 10) bx(P, UG, 0.4, 0.25, 0.2, u, 3.2, -3.95, '#FFE9A8');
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
  U.dropPlatform = () => { dispose(U.platRoot); U.platRoot = null; U.train = null; };

  function platUpdate() {
    const M = Mt(), tr = U.train; if (!tr) return;
    const ts = M.trainState(M.cur, M.clock);
    tr.root.setEnabled(ts.present); if (!ts.present) return;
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
    /* 窓の外：トンネルのかべと、流れる明かり */
    for (const sg of [-1, 1]) bx(P, UG, 0.2, 3.6, 180, sg * 2.4, 1.4, 0, '#15181C');
    bx(P, UG, 5, 0.2, 180, 0, -0.3, 0, '#1F1E1C');
    U.lamps = [];
    for (const sg of [-1, 1]) for (let i = 0; i < 20; i++) U.lamps.push({ m: bx(P, UG, 0.2, 0.25, 1.4, sg * 2.28, 2.2, 0, '#FFE9A8'), i });
  };
  U.dropInterior = () => { dispose(U.intRoot); U.intRoot = null; U.lamps = []; };
  function intUpdate() {
    const M = Mt(), t = M.ride ? M.ride.t : 0, v = T.trainSpeed, per = 9, n = 20, span = per * n;
    const k = Math.min(1, t / 2.5, M.ride ? (M.ride.dur - t) / 2.5 + 0.15 : 1), sp = Math.max(0.15, k) * v;   // 出発・到着でゆっくり
    U.lampPh = (U.lampPh || 0) + sp * (U.dtLast || 0.016);
    U.lamps.forEach(l => { let z = ((l.i * per - U.lampPh) % span + span) % span - span / 2; l.m.position.z = z; });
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

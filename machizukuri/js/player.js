/* 荒野開拓記（仮） — 主人公（移動・当たり判定・視点・PC とスマホの入力・ねらい・採集のたたき）
   向き：yaw 0 が +z。pitch は正で下向き。 */
(function () {
  const MZ = window.MZ, B = BABYLON, T = MZ.T;
  const P = MZ.player = { keys: {}, mv: [0, 0], runStick: false, hitHeld: false, cool: 0, aimT: 0, walkPh: 0, swing: 0, moving: false, riding: null, bikeV: 0, horseV: 0, horseVd: 0, horsePh: 0, horseT: 0, horseLean: 0.1, wheelPh: 0, pedPh: 0, lean: 0, camPos: new B.Vector3(), camDir: new B.Vector3(0, 0, 1), lastTool: 'axe' };
  MZ.aim = null;
  MZ.touch = false;
  const V = { eye: new B.Vector3(), des: new B.Vector3(), last: new B.Vector3(), q: new B.Vector3(), a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: 0, z: 0 } };
  const HR = { out: 0.6, fwd: 0.55, sole: -0.04, toe: -0.1 };   // 馬の上の脚：太ももの開く角・前へ出る角（ラジアン）、足の裏をあぶみの高さ・前後からずらす量（m）   // 毎フレーム作らない作業用

  /* ---------- 準備 ---------- */
  P.init = function () {
    const scene = MZ.world.scene;
    P.model = MZ.gfx.looks.playerModel(); P.model.setEnabled(false);
    /* 一人称の手の道具：根（カメラの子）の下に、コードの形と GLB（段ごと）を置き、段と読み込みで出し分ける */
    P.hands = {};
    ['axe', 'pick'].forEach(k => {
      const h = new B.TransformNode('hand_' + k, scene); h.parent = MZ.world.camera;
      h.position.set(0.34, -0.30, 0.55); h.rotation.set(0.7, 0.0, P.HAND_RZ);
      const code = MZ.getModel(k + 'Hand'); code.parent = h; code.scaling.setAll(0.4); code.isVisible = true; code.renderingGroupId = 1;
      P.hands[k] = { root: h, code, glb: {}, on: false };
      h.setEnabled(false);
    });
    /* 自転車（β0.5.0 区切り 3・5）：三人称は P.bike（根。車輪・ペダルの節を回す。GLB の b_bike か、読めるまで・低でないときの代わりにコードの形）、一人称はカメラの子のハンドル P.bikeFp（GLB は bar・wheelF の部品。コードの形は bikeHand） */
    P.bike = MZ.getModel('bike'); P.bike.setEnabled(false);
    P.bikeKey = 'code'; P.bikeRoots = {}; P.fpRoots = {};
    const fp = new B.TransformNode('bikeFp', scene); fp.parent = MZ.world.camera; fp.setEnabled(false);
    const hm = MZ.getModel('bikeHand'); hm.parent = fp; hm.isVisible = true; hm.renderingGroupId = 1; hm.isPickable = false;
    P.bikeFp = fp; P.bikeHand = hm; P.fpRoot = null;
    /* 馬（β0.5.1）：三人称は乗った姿の馬 P.horseRide（鞍に主人公が座る）、降りているときは厩舎の前に立つ馬 P.horseIdle、一人称はカメラの子の首と耳 P.horseFp。コードの形（GLB は手順 2） */
    P.horseRide = MZ.models.horse(); P.horseRide.setEnabled(false);
    P.horseIdle = MZ.models.horse(); P.horseIdle.setEnabled(false);
    P.horseCode = { ride: P.horseRide, idle: P.horseIdle }; P.horseGlb = {}; P.horseKey = 'code';   // GLB の馬（β0.5.1 手順 2）は pickHorse が切りかえる
    const hf = new B.TransformNode('horseFp', scene); hf.parent = MZ.world.camera; hf.setEnabled(false);
    const hh = MZ.getModel('horseHand'); hh.parent = hf; hh.isVisible = true; hh.renderingGroupId = 1; hh.isPickable = false;
    P.horseFp = hf; HKH.aspect = 0; P.idleAll = null; P.idleB = null;
    P.bindInput();
  };
  /* ---------- 乗り物（自転車・馬）に乗る・降りる（乗っているかは保存しない。MZ.state には入れない） ---------- */
  /* P.riding は null（歩き）・'bike'・'horse'。MZ.ride(on)：'bike'・'horse'（true は 'bike'）でその乗り物に乗る（持っているときだけ。もう片方に乗っていたら降りる）、false・null で降りる。いま乗っているか（真偽）を返す */
  const VEH = { bike: { tool: 'bike', name: '自転車', lack: '自転車を持っていない（作業台で作る）' }, horse: { tool: 'horse', name: '馬', lack: '馬を持っていない（厩舎を建てると手に入る）' } };
  MZ.ride = function (on) {
    const s = MZ.state, kind = on === true ? 'bike' : (on === 'bike' || on === 'horse') ? on : null;
    if (kind === P.riding) return !!P.riding;
    if (kind && !(s.tools[VEH[kind].tool] >= 1)) { MZ.ui.notice(VEH[kind].lack, 'warn'); return !!P.riding; }
    const was = P.riding;
    P.riding = kind; P.bikeV = 0; P.horseV = 0;
    if (kind === 'horse') { P.horseVd = 0; P.horsePh = 0; }
    MZ.ui.notice(kind ? VEH[kind].name + 'に乗った' : VEH[was].name + 'から降りた');
    MZ.ui.dirty = true;
    return !!P.riding;
  };
  MZ.toggleBike = () => MZ.ride(P.riding === 'bike' ? null : 'bike');
  MZ.toggleHorse = () => MZ.ride(P.riding === 'horse' ? null : 'horse');
  /* 一人称のハンドルの大きさ・位置は、画面の縦横比で決める（縦持ちでも画面の中央のまわりだけ。スマホの丸いボタンと重ならない：棒の半分の長さを画面の幅の 19% にする） */
  const BKH = { half: 0.215, aspect: 0 };
  /* 自転車の姿の選びなおし：低は遠く用、高・中は近く用（読めていなければ下りて、無ければコードの形）。GLB が届いた・片づけたとき（looks.js の vehChanged）は作った根を捨てる */
  const bikeKeyNow = () => { const lv = MZ.gfx.looks.vehicleLevel('bike', MZ.gfx.key === 'low' ? 'far' : 'near'); return lv || 'code'; };
  P.pickBike = function () {
    const key = bikeKeyNow();
    if (key === P.bikeKey && P.bike) return;
    P.bike.setEnabled(false);
    if (P.fpRoot) P.fpRoot.setEnabled(false);
    P.bikeKey = key;
    if (key === 'code') { P.bike = MZ.getModel('bike'); P.fpRoot = null; P.bikeHand.setEnabled(true); BKH.half = 0.215; }
    else {
      if (!P.bikeRoots[key]) P.bikeRoots[key] = MZ.gfx.looks.vehicle('bike', key);
      P.bike = P.bikeRoots[key];
      /* 一人称：同じ GLB をもう 1 つ作り、bar（ハンドル・フォーク）と wheelF だけ残して、ハンドルの中心を原点にして、カメラの子にする（描く順は手前） */
      if (!P.fpRoots[key]) {
        const r = MZ.gfx.looks.vehicle('bike', key), pr = r.metadata.parts;
        r.getChildren().forEach(c => { if (c !== pr.bar && c !== pr.wheelF) c.setEnabled(false); });
        r.position.set(-r.metadata.marks.bar.x, -r.metadata.marks.bar.y, -r.metadata.marks.bar.z);
        r.getChildMeshes().forEach(m => { m.renderingGroupId = 1; m.receiveShadows = false; });
        r.parent = P.bikeFp; P.fpRoots[key] = r;
      }
      P.fpRoot = P.fpRoots[key]; P.fpRoot.setEnabled(true); P.bikeHand.setEnabled(false); BKH.half = 0.4;
    }
    BKH.aspect = 0;   // 画面の大きさに合わせる計算をやりなおす
  };
  /* 馬の姿の選びなおし：高・中は近く用（読めていなければ下りて、無ければコードの形）、低はコードの形。GLB が届いた・片づけたとき（looks.js の vehChanged）は作った根を捨てる。
     乗った姿 P.horseRide と降りている姿 P.horseIdle は別の根（片方だけが出る） */
  P.pickHorse = function () {
    const key = MZ.gfx.looks.vehicleLevel('horse', 'near') || 'code';
    if (key === P.horseKey) return;
    P.horseRide.setEnabled(false); P.horseIdle.setEnabled(false);
    P.horseKey = key;
    if (key === 'code') { P.horseRide = P.horseCode.ride; P.horseIdle = P.horseCode.idle; return; }
    if (!P.horseGlb[key]) P.horseGlb[key] = { ride: MZ.gfx.looks.vehicle('horse', key), idle: MZ.gfx.looks.vehicle('horse', key) };
    P.horseRide = P.horseGlb[key].ride; P.horseIdle = P.horseGlb[key].idle;
  };
  P.relookHorse = function () {
    if (!P.horseGlb) return;   // まだ準備前
    Object.keys(P.horseGlb).forEach(k => { P.horseGlb[k].ride.dispose(false, false); P.horseGlb[k].idle.dispose(false, false); delete P.horseGlb[k]; });
    P.horseRide.setEnabled(false); P.horseIdle.setEnabled(false);
    P.horseRide = P.horseCode.ride; P.horseIdle = P.horseCode.idle; P.horseKey = 'code';
  };
  P.relookBike = function () {
    P.relookHorse();
    if (!P.bikeRoots) return;   // まだ準備前
    [P.bikeRoots, P.fpRoots].forEach(o => Object.keys(o).forEach(k => { o[k].dispose(false, false); delete o[k]; }));
    P.bikeKey = ''; P.fpRoot = null;
    P.bike = MZ.getModel('bike');
    if (P.bikeHand) { P.bikeHand.setEnabled(true); }
  };
  /* すねを太ももと 1 本にもどす（歩く・自転車。回転 0・伸び縮み 1） */
  P.straightLegs = function (md) { const sh = md && md.shins; if (sh) [sh.legL, sh.legR].forEach(n => { if (n) { n.rotation.set(0, 0, 0); n.scaling.y = 1; } }); };
  const BIKE_LEAN = 0.3, BIKE_HIP = 0.1;   // 乗った姿：上半身を前へ傾ける角度（ラジアン）、腰（脚の付け根）を seat より上にのせる高さ（m）
  /* 一人称の馬の首と耳：画面の縦横比で決める（スマホ縦でも画面の下の中央だけ。丸いボタンと重ならない）。耳の先が画面の高さの 17%（丸いボタンの列の下） */
  const HKH = { aspect: 0 };
  P.layoutHorse = function () {
    const e = MZ.world.engine, cam = MZ.world.camera;
    if (!e || !cam) return;
    const asp = e.getRenderWidth() / Math.max(1, e.getRenderHeight());
    if (Math.abs(asp - HKH.aspect) < 1e-3) return;
    HKH.aspect = asp;
    const th = Math.tan(cam.fov / 2) * 0.55;
    P.horseFp.scaling.setAll(0.34 * th / 0.72);
    P.horseFp.position.set(0, -th, 0.55);
    P.horseFp.rotation.x = 0.25;
  };
  P.layoutBike = function () {
    const e = MZ.world.engine, cam = MZ.world.camera;
    if (!e || !cam) return;
    const asp = e.getRenderWidth() / Math.max(1, e.getRenderHeight());
    if (Math.abs(asp - BKH.aspect) < 1e-3) return;
    BKH.aspect = asp;
    const th = Math.tan(cam.fov / 2) * 0.55, hw = th * asp;   // 手前 0.55m での画面の半分の高さ・幅
    P.bikeFp.scaling.setAll(Math.max(0.0473, Math.min(0.2365, 0.38 * hw)) / BKH.half);   // 棒の半分の長さ（m）を画面の半幅の 38%（画面の幅の 19%）に。0.0473〜0.2365m の間（コードのハンドルは half 0.215＝今までの 0.22〜1.1 倍）
    P.bikeFp.position.set(0, -0.78 * th, 0.55);
    P.bikeFp.rotation.x = 0.35;
  };
  /* 手の道具を、段（lv）と読み込みに合わせて出す。lv 0 や建築中は隠す */
  P.showHand = function (k, lv, on) {
    const H = P.hands[k], gl = MZ.gfx.looks, key = lv + (on ? 'y' : 'n') + (H.glb[lv] ? 'g' : 'c');
    if (H.key === key && !(on && lv > 0 && !H.glb[lv])) return;   // 段・見え方・読み込みが変わったときだけ
    H.key = key;
    if (on && lv > 0 && !H.glb[lv]) {
      const cl = gl.toolClones(k, lv, H.root);
      if (cl) { cl.forEach(c => { c.scaling.setAll(P.TOOL_SCALE); c.renderingGroupId = 1; }); H.glb[lv] = cl; }
    }
    const g = H.glb[lv];
    H.root.setEnabled(on && lv > 0);
    H.code.setEnabled(!g);
    [1, 2, 3].forEach(l => { if (H.glb[l]) H.glb[l].forEach(c => c.setEnabled(on && l === lv && !!g)); });
  };
  P.TOOL_SCALE = 0.38; P.HAND_RZ = 0.5;
  /* 手の位置は、画面の縦横比で決める（視野は縦固定なので、縦持ちは幅が狭く、そのままだと画面の外に出る）。向きが変わったら追従 */
  const HB = { x: 0.34, y: -0.30, s: 1, aspect: 0 };
  P.handBase = HB;
  P.layoutHand = function () {
    const e = MZ.world.engine, cam = MZ.world.camera;
    if (!e || !cam) return;
    const asp = e.getRenderWidth() / Math.max(1, e.getRenderHeight());
    if (Math.abs(asp - HB.aspect) < 1e-3) return;
    HB.aspect = asp;
    const hw = Math.tan(cam.fov / 2) * 0.55 * asp;   // 手の奥行き 0.55m での画面の半幅
    HB.x = Math.min(0.34, hw * 0.72);
    HB.y = asp < 1 ? -0.255 : -0.30;
    HB.s = asp < 0.8 ? 0.85 : 1;
    ['axe', 'pick'].forEach(k => { P.hands[k].root.scaling.setAll(HB.s); });
  };
  /* 画質を低に下げて近く用の道具を片づけるとき：一人称の手の複製も片づける（材質が無くなって白く描かれないように）。コードの形にもどる */
  P.releaseHands = function () {
    if (!P.hands) return;
    ['axe', 'pick'].forEach(k => {
      const H = P.hands[k];
      Object.keys(H.glb).forEach(l => H.glb[l].forEach(c => c.dispose(false, false)));
      H.glb = {}; H.key = null;
    });
  };

  const fwd = () => { const p = MZ.state.player; return [Math.sin(p.yaw), Math.cos(p.yaw)]; };

  /* ---------- 毎フレーム ---------- */
  P.update = function (dt) {
    const s = MZ.state.player;
    let f = 0, r = 0;
    if (P.keys.KeyW || P.keys.ArrowUp) f += 1; if (P.keys.KeyS || P.keys.ArrowDown) f -= 1;
    if (P.keys.KeyD || P.keys.ArrowRight) r += 1; if (P.keys.KeyA || P.keys.ArrowLeft) r -= 1;
    f += -P.mv[1]; r += P.mv[0];
    const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
    const run = P.keys.ShiftLeft || P.keys.ShiftRight || P.runStick;
    /* 自転車に乗っている間は、走るキーが効かず、速さは一定（道の外 T.bike、足もとが舗装道路・大通りのとき T.bikeRoad）。馬も同じ（道の外 T.horse、足もとがどの道でも T.horseRoad） */
    const rd = P.riding;
    const sp = rd === 'bike' ? (l > 0.05 ? (MZ.town.pavedAt(s.x, s.z) ? T.bikeRoad : T.bike) : 0)
      : rd === 'horse' ? (l > 0.05 ? (MZ.town.roadAt(s.x, s.z) ? T.horseRoad : T.horse) : 0)
      : (run ? T.run : T.walk) * Math.min(1, l > 0 ? Math.max(l, 0.35) : 0);
    P.moving = l > 0.05;
    P.bikeV = rd === 'bike' && P.moving ? sp : 0;
    P.horseV = rd === 'horse' && P.moving ? sp : 0;
    if (P.moving) {
      const [fx, fz] = fwd(), dx = (fx * f + fz * r) * sp * dt, dz = (fz * f - fx * r) * sp * dt;
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
      for (let i = 0; i < n; i++) { const q = MZ.world.collide(s.x + dx / n, s.z + dz / n, T.radius); s.x = q[0]; s.z = q[1]; }
      P.walkPh += dt * (run ? 11 : 8);
    }
    /* くり返したたく */
    P.cool -= dt;
    if (P.hitHeld && MZ.build.mode === 'none' && P.cool <= 0) { MZ.hit(); P.cool = T.hitCool; }
    P.aimT -= dt;
    if (P.aimT <= 0) { P.aimT = 0.1; P.updateAim(); }
  };

  /* ---------- カメラ・見た目（止まっていても毎フレーム） ---------- */
  P.updateCamera = function (dt) {
    const s = MZ.state.player, cam = MZ.world.camera;
    const cp = Math.cos(s.pitch), f = P.camDir;
    f.set(Math.sin(s.yaw) * cp, -Math.sin(s.pitch), Math.cos(s.yaw) * cp);
    cam.rotation.set(s.pitch, s.yaw, 0);
    const eye = V.eye.set(s.x, T.eye, s.z);
    const third = s.view === 3;
    if (!third) cam.position.copyFrom(eye);
    else {
      const des = V.des.set(eye.x - f.x * T.view3.back, eye.y - f.y * T.view3.back + T.view3.up, eye.z - f.z * T.view3.back);
      const last = V.last.copyFrom(eye);
      for (let t = 0.05; t <= 1.0001; t += 0.05) {
        const q = B.Vector3.LerpToRef(eye, des, t, V.q);
        if (q.y < 0.3 || (q.y < 6 && MZ.world.solidAtPoint(q.x, q.z))) break;
        last.copyFrom(q);
      }
      cam.position.copyFrom(last);
    }
    P.camPos.copyFrom(cam.position);
    /* 主人公の姿（GLB が届いたら、画質に合うほうに替える） */
    const pm = MZ.gfx.looks.playerModel();
    if (pm !== P.model) { P.model.setEnabled(false); P.model = pm; }
    P.model.setEnabled(third);
    const rid = P.riding, bk = rid === 'bike', hs = rid === 'horse';
    if (bk) P.pickBike();
    P.pickHorse();
    P.bike.setEnabled(third && bk); P.bikeFp.setEnabled(!third && bk);
    P.horseRide.setEnabled(third && hs); P.horseFp.setEnabled(!third && hs);
    P.horseT += dt;
    if (hs) {   // 見た目の速さは目標へなめらかに（止まる・走り出すとき脚の振りが飛ばない）。位相は歩いた距離で進める
      const dv = P.horseV - P.horseVd, mx = 30 * dt; P.horseVd += dv > mx ? mx : dv < -mx ? -mx : dv;
      P.horsePh += P.horseVd * dt * MZ.horseStride(P.horseVd);
      P.horseLean += ((P.horseVd >= 6 ? 0.3 : 0.1) - P.horseLean) * Math.min(1, dt * 5);
    }
    P.updateIdleHorse(dt);
    if (third) {
      const tn = P.lastTool, tl = MZ.state.tools[tn] || 0;
      MZ.gfx.looks.holdTool(P.model, tn, rid ? 0 : tl);
      const pt = P.model.metadata.parts;
      if (hs) {
        /* 馬に乗った姿：馬の鞍 saddle の位置が主人公の足もと（s.x, s.z）。腰を鞍の少し上にのせ、上半身を horseLean だけ前へ傾ける。脚はあぶみ stirrupL/R、手は手綱 reinL/R へ向ける（自転車と同じやり方） */
        const hm = P.horseRide.metadata, mk = hm.marks, md = P.model.metadata;
        const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), py = pt.legL.position.y, L = P.horseLean, lc = Math.cos(L), ls = Math.sin(L);
        const rootY = mk.saddle.y + 0.03 - py * lc, rootZ = mk.saddle.z - py * ls;
        const hx = s.x - sy * mk.saddle.z, hz = s.z - cy * mk.saddle.z;
        P.horseRide.position.set(hx, 0, hz); P.horseRide.rotation.y = s.yaw;
        MZ.horsePose(P.horseRide, P.horsePh, P.horseVd, P.horseT);
        P.model.position.set(hx + sy * rootZ, rootY, hz + cy * rootZ); P.model.rotation.set(L, s.yaw, 0);
        const legLen = (md && md.legLen) || 0.78, armLen = (md && md.armLen) || 0.6;
        /* 目標（高さ ty・前 tz・横 tx）へ、付け根から部品を向けて伸び縮みさせる。前後は rotation.x、横（脚は外へ開く・腕は内へ）は rotation.z（Babylon は z を先に回してから x を回す）。
           馬の背は幅があるので、脚がまっすぐだと胴にめり込む。あぶみ・手綱の横の位置まで開く */
        const aim = (part, ty, tz, tx, len, lo, hi) => {
          const dy0 = ty - rootY, dz0 = tz - rootZ, dy = dy0 * lc + dz0 * ls - part.position.y, dz = -dy0 * ls + dz0 * lc - part.position.z, dx = tx - part.position.x, d = Math.sqrt(dz * dz + dy * dy + dx * dx);
          part.rotation.x = Math.atan2(-dz, -dy); part.rotation.z = d > 1e-4 ? Math.asin(Math.max(-0.9, Math.min(0.9, dx / d))) : 0; part.scaling.y = Math.max(lo, Math.min(hi, d / len));
        };
        const side = (a, b, leg) => (a.x > 0) === (leg.position.x > 0) ? a : b;   // 付け根と同じ側（x の符号）の印
        /* 脚（β0.5.2）：太ももは股から胴の外側に沿って前下へ（横へ HR.out・前へ HR.fwd ラジアン）、すねは膝からあぶみの足の位置へ（長さは伸び縮みで合わせる）。膝は胴の横の外に出る */
        const sh = md.shins;
        [pt.legL, pt.legR].forEach(leg => {
          const m = side(mk.stirrupR, mk.stirrupL, leg), sg = leg.position.x > 0 ? 1 : -1, tl = legLen * 0.5, shin = sh && sh[leg === pt.legL ? 'legL' : 'legR'];
          let ux = sg * Math.tan(HR.out), uy = -1, uz = Math.tan(HR.fwd); const un = Math.hypot(ux, uy, uz); ux = ux / un * tl; uy = uy / un * tl; uz = uz / un * tl;
          const kx = leg.position.x + ux, ky = mk.saddle.y + 0.03 + uy, kz = mk.saddle.z + uz;   // 膝（馬の座標）
          const lean = (x, y, z, o) => { o.x = x; o.y = y * lc + z * ls; o.z = -y * ls + z * lc; return o; };   // 馬の座標の向きを、傾けた上半身の座標へ
          const a = lean(ux, uy, uz, V.a);
          const ta = Math.atan2(-a.z, -a.y), tb = Math.asin(Math.max(-0.9, Math.min(0.9, a.x / tl)));
          leg.rotation.x = ta; leg.rotation.z = tb; leg.scaling.y = 1;
          if (!shin) return;
          const w = lean(m.x - kx, m.y + HR.sole - ky, m.z + HR.toe - kz, V.b), wl = Math.hypot(w.x, w.y, w.z);
          /* 太ももの座標へ：z まわり（−tb）と x まわり（−ta）の逆 */
          const y1 = w.y * Math.cos(ta) + w.z * Math.sin(ta), z1 = -w.y * Math.sin(ta) + w.z * Math.cos(ta);
          const x2 = w.x * Math.cos(tb) + y1 * Math.sin(tb), y2 = -w.x * Math.sin(tb) + y1 * Math.cos(tb);
          shin.rotation.x = Math.atan2(-z1, -y2); shin.rotation.z = Math.asin(Math.max(-0.9, Math.min(0.9, x2 / Math.max(wl, 1e-4))));
          shin.scaling.y = Math.max(0.6, Math.min(1.25, wl / (legLen - tl)));
        });
        [pt.armL, pt.armR].forEach(arm => { const g = side(mk.reinR, mk.reinL, arm); aim(arm, g.y, g.z, g.x, armLen, 0.6, 1.1); });
        P.rodeLast = true;
      } else if (bk) {
        /* 乗った姿：腰（脚の付け根）を自転車の seat の少し上にのせ、上半身を LEAN だけ前へ傾ける。脚は左右で半周ずれたペダル（crank のまわりを回る pedalL/R）を、手は gripL/R を追う。
           脚・腕は 1 つの部品なので、向きと長さ（scaling.y）だけを、付け根から目標へ向けて決める（曲げは無い）。位置は自転車の座標（前が +z）で考えて、最後に向き yaw で回す */
        const bm = P.bike.metadata, mk = bm.marks, bp = bm.parts, md = P.model.metadata;
        P.wheelPh += P.bikeV / 0.34 * dt; P.pedPh += P.bikeV * 0.8 * dt;
        pt.legL.rotation.z = pt.legR.rotation.z = pt.armL.rotation.z = pt.armR.rotation.z = 0;   // 馬から乗りかえたとき、開いた脚・腕をもどす
        P.straightLegs(md);
        const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), py = pt.legL.position.y, lc = Math.cos(BIKE_LEAN), ls = Math.sin(BIKE_LEAN);
        const rootY = mk.seat.y + BIKE_HIP - py * lc, rootZ = mk.seat.z - py * ls;
        const bx = s.x - sy * mk.seat.z, bz = s.z - cy * mk.seat.z;
        P.bike.position.set(bx, 0, bz); P.bike.rotation.y = s.yaw;
        P.model.position.set(bx + sy * rootZ, rootY, bz + cy * rootZ); P.model.rotation.set(BIKE_LEAN, s.yaw, 0);
        bp.wheelF.rotation.x = bp.wheelR.rotation.x = P.wheelPh; bp.crank.rotation.x = P.pedPh;
        const legLen = (md && md.legLen) || 0.78, armLen = (md && md.armLen) || 0.6;
        const aim = (part, ty, tz, len, lo, hi) => {   // 自転車の座標の目標（高さ ty・前 tz）へ、部品を向けて伸び縮みさせる
          const dy0 = ty - rootY, dz0 = tz - rootZ, dy = dy0 * lc + dz0 * ls - part.position.y, dz = -dy0 * ls + dz0 * lc - part.position.z, d = Math.hypot(dz, dy);
          part.rotation.x = Math.atan2(-dz, -dy); part.scaling.y = Math.max(lo, Math.min(hi, d / len));
        };
        const ca = Math.cos(P.pedPh), sa = Math.sin(P.pedPh);
        [pt.legL, pt.legR].forEach(leg => {
          const rest = leg.position.x > 0 ? mk.pedalR : mk.pedalL, ry = rest.y - mk.crank.y, rz = rest.z - mk.crank.z;
          aim(leg, mk.crank.y + ry * ca - rz * sa, mk.crank.z + ry * sa + rz * ca, legLen, 0.4, 1.1);
        });
        [pt.armL, pt.armR].forEach(arm => { const g = arm.position.x > 0 ? mk.gripR : mk.gripL; aim(arm, g.y, g.z, armLen, 0.6, 1.1); });
        P.rodeLast = true;
      } else {
        if (P.rodeLast) { P.rodeLast = false; P.model.rotation.x = 0; [pt.legL, pt.legR, pt.armL, pt.armR].forEach(m => { m.scaling.y = 1; m.rotation.z = 0; }); P.straightLegs(P.model.metadata); }
        P.model.position.set(s.x, 0, s.z); P.model.rotation.y = s.yaw;
        const sw = P.moving ? Math.sin(P.walkPh) * 0.7 : 0;
        pt.legL.rotation.x = sw; pt.legR.rotation.x = -sw; pt.armL.rotation.x = -sw * 0.8; pt.armR.rotation.x = sw * 0.8 - (P.swing > 0 ? Math.sin(P.swing * Math.PI) * 1.4 : 0);
      }
    } else if (bk) {
      P.wheelPh += P.bikeV / 0.34 * dt; P.pedPh += P.bikeV * 0.8 * dt;
      if (P.fpRoot) P.fpRoot.metadata.parts.wheelF.rotation.x = P.wheelPh;
      P.layoutBike();
    } else if (hs) P.layoutHorse();
    /* 一人称：手に持つ道具を振る（自転車に乗っている間は持たない） */
    const k = P.lastTool;
    ['axe', 'pick'].forEach(n => P.showHand(n, MZ.state.tools[n] | 0, !third && !rid && MZ.build.mode === 'none' && n === k && MZ.state.tools[n] > 0));
    if (P.swing > 0) P.swing = Math.max(0, P.swing - dt / 0.28);
    const h = P.hands[k].root, bob = P.moving ? Math.sin(P.walkPh) * 0.012 : 0;
    const sw = Math.sin(P.swing * Math.PI);   // 振るときは、頭が画面の中央へ来る弧
    P.layoutHand();
    h.rotation.x = 0.7 + sw * 0.9; h.rotation.z = P.HAND_RZ + sw * 0.5; h.position.x = HB.x - sw * 0.14 * Math.min(1, HB.aspect); h.position.y = HB.y + bob;
  };

  /* 降りている間の馬：いちばん番号の小さい厩舎の正面に、厩舎のほうを向いて立つ（首を少し振る）。馬を持っていて、厩舎が建っていて、馬に乗っていないときだけ出す。
     厩舎の探し直しは建物の一覧（Tn.all）が作り直されたときだけ */
  P.updateIdleHorse = function (dt) {
    const Tn = MZ.town, h = P.horseIdle;
    if (P.idleAll !== Tn.all) {
      P.idleAll = Tn.all; P.idleB = Tn.all.find(b => MZ.BUILDS[b.t].horse) || null;
      if (P.idleB) {
        const b = P.idleB, c = Tn.center(b), th = b.r * Math.PI / 2, d = MZ.BUILDS[b.t].w * T.cell / 2 + 1.3;   // 正面（向き 0 で −z）の 1.3m 先
        P.idleX = c[0] - Math.sin(th) * d; P.idleZ = c[1] - Math.cos(th) * d; P.idleYaw = th;
      }
    }
    const show = !!(P.idleB && MZ.state.tools.horse >= 1 && P.riding !== 'horse');
    h.setEnabled(show);
    if (!show) return;
    h.position.set(P.idleX, 0, P.idleZ); h.rotation.y = P.idleYaw;
    MZ.horsePose(h, 0, 0, P.horseT);
  };

  /* ---------- ねらい（数式で選ぶ。scene.pick は使わない） ---------- */
  P.updateAim = function () {
    const s = MZ.state.player, W = MZ.world, [fx, fz] = fwd();
    let best = null, bc = -2, bd = 0;
    const gx = MZ.cellOf(s.x), gz = MZ.cellOf(s.z), R = Math.ceil((T.reach + 3.5) / T.cell), g0 = MZ.G0, g1 = MZ.G0 + MZ.GN - 1;   // 近くのマスだけ調べる（世界の範囲で切る）
    for (let cz = Math.max(g0, gz - R); cz <= Math.min(g1, gz + R); cz++) for (let cx = Math.max(g0, gx - R); cx <= Math.min(g1, gx + R); cx++) {
      const i = W.cellNode[MZ.ci(cx, cz)];
      if (i < 0 || !W.nodeActive(i)) continue;
      const nd = W.nodes[i], dx = nd.x - s.x, dz = nd.z - s.z, d = Math.hypot(dx, dz), rr = MZ.NODES[nd.k].r * nd.s;
      if (d > T.reach + rr) continue;
      const c = d < 0.01 ? 1 : (dx * fx + dz * fz) / d;
      if (c < T.aimCos) continue;
      if (!best || c > bc + 0.03 || (Math.abs(c - bc) <= 0.03 && d < bd)) { best = nd; bc = c; bd = d; }
    }
    MZ.aim = best;
    if (best && MZ.NODES[best.k].tool) P.lastTool = MZ.NODES[best.k].tool;
  };
  /* 今ねらっている物を 1 回たたく（くり返しの間かくは呼ぶ側が見る）。何かしたら true */
  MZ.hit = function () {
    P.updateAim();
    const nd = MZ.aim, s = MZ.state;
    if (!nd) return false;
    if (P.riding) MZ.ride(null);   // 乗っている間にたたくと、降りてからたたく（ねらっている物があるときだけ）
    const d = MZ.NODES[nd.k];
    let dmg = 1;
    if (d.tool) {
      const lv = s.tools[d.tool];
      if (lv < d.need) { MZ.ui.notice(MZ.TOOLS[d.tool][d.need] + 'が必要', 'warn'); P.swing = 1; return false; }
      dmg = 1 + (lv - d.need);
    }
    P.swing = 1;
    if (nd.hp < 0) nd.hp = d.hp;
    nd.hp -= dmg;
    MZ.gfx.nodes.hit(nd.idx);          // たたいたゆれ（根もとを中心に 0.25 秒）
    if (nd.hp <= 0) {
      const txt = [];
      Object.keys(d.drops).forEach(k => { s.inv[k] += d.drops[k]; txt.push('＋' + d.drops[k] + ' ' + MZ.ITEMS[k]); });
      MZ.world.take(nd.idx, d.back);
      MZ.ui.notice(txt.join('  '));
      MZ.aim = null;
      MZ.ui.dirty = true;
    }
    return true;
  };

  /* ---------- 建てる位置：画面の真ん中から出した線と地面（y=0）の交わる点 ---------- */
  P.rayPoint = function () {
    const s = MZ.state.player, o = P.camPos, d = P.camDir;
    const fall = () => { const [fx, fz] = fwd(); return { x: s.x + fx * T.buildMax, z: s.z + fz * T.buildMax }; };
    let q = null;
    if (d.y < -0.01) { const t = -o.y / d.y; q = { x: o.x + d.x * t, z: o.z + d.z * t }; }
    if (!q || Math.hypot(q.x - s.x, q.z - s.z) > T.buildMax) q = fall();
    const c = MZ.world.clampLand(q.x, q.z, 0.01); q.x = c[0]; q.z = c[1];   // 持っている土地の中へ
    return q;
  };

  /* ---------- 視点の切りかえ ---------- */
  MZ.toggleView = function () { const s = MZ.state.player; s.view = s.view === 3 ? 1 : 3; MZ.saveNow(); MZ.ui.notice(s.view === 3 ? '三人称' : '一人称'); };

  /* ---------- 入力（PC とスマホ） ---------- */
  P.bindInput = function () {
    const $ = s => document.querySelector(s), canvas = $('#cv'), st = MZ.state.player;
    MZ.touch = matchMedia('(pointer:coarse)').matches;
    document.body.classList.toggle('touch', MZ.touch);
    const locked = () => document.pointerLockElement === canvas;
    const primary = () => {
      if (MZ.build.mode === 'place') MZ.placeHere();
      else if (MZ.build.mode === 'remove') MZ.removeHere();
      else P.hitHeld = true;
    };
    addEventListener('keydown', e => {
      if (!MZ.started) return;
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Tab' || e.code === 'KeyI') { e.preventDefault(); MZ.ui.panel(!MZ.ui.open); return; }
      if (e.code === 'Escape' && MZ.ui.open) { MZ.ui.panel(false); return; }
      if (MZ.ui.open || MZ.ui.modal) return;
      P.keys[e.code] = true;
      if (e.code === 'KeyE') primary();
      else if (e.code === 'KeyV') MZ.toggleView();
      else if (e.code === 'KeyB') MZ.toggleBike();   // 自転車に乗る・降りる
      else if (e.code === 'KeyH') MZ.toggleHorse();   // 馬に乗る・降りる
      else if (e.code === 'KeyL') MZ.ui.openTab('land');   // 土地タブ
      else if (e.code === 'KeyR') MZ.rotate();
      else if (e.code === 'KeyQ' || e.code === 'Escape') MZ.cancelBuild();
    });
    addEventListener('keyup', e => { P.keys[e.code] = false; if (e.code === 'KeyE') P.hitHeld = false; });
    addEventListener('blur', () => { P.keys = {}; P.hitHeld = false; });

    let look = null, stickId = null, stickO = null;
    const stick = $('#stick'), knob = stick.querySelector('i');
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      if (!MZ.started || MZ.ui.open || MZ.ui.modal) return;
      if (e.pointerType === 'mouse') {
        if (locked()) { if (e.button === 0) primary(); else if (e.button === 2) MZ.cancelBuild(); return; }
        if (e.button === 0 && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (_) { } }
        if (e.button === 0) look = { id: e.pointerId, x: e.clientX, y: e.clientY };   // マウスを固定できないときはドラッグで見回す
        return;
      }
      const leftLow = e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.5;
      if (leftLow && stickId === null) {
        stickId = e.pointerId; stickO = [e.clientX, e.clientY];
        stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.hidden = false;
      } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
    });
    const turn = (dx, dy, k) => { st.yaw += dx * k; st.pitch = Math.max(-1.3, Math.min(1.3, st.pitch + dy * k)); };
    document.addEventListener('mousemove', e => { if (locked() && MZ.started && !MZ.ui.open) turn(e.movementX, e.movementY, T.sens); });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId === stickId) {
        let dx = e.clientX - stickO[0], dy = e.clientY - stickO[1]; const l = Math.hypot(dx, dy), m = 50;
        if (l > m) { dx *= m / l; dy *= m / l; }
        knob.style.transform = `translate(${dx}px,${dy}px)`; P.mv = [dx / m, dy / m]; P.runStick = Math.hypot(dx, dy) >= m * 0.98;
      } else if (look && e.pointerId === look.id && !locked()) {
        turn(e.clientX - look.x, e.clientY - look.y, e.pointerType === 'mouse' ? T.sens * 1.6 : T.touchSens);
        look.x = e.clientX; look.y = e.clientY;
      }
    });
    const up = e => {
      if (e.pointerId === stickId) { stickId = null; stick.hidden = true; knob.style.transform = ''; P.mv = [0, 0]; P.runStick = false; }
      if (look && e.pointerId === look.id) look = null;
      if (e.pointerType === 'mouse' && e.button === 0) P.hitHeld = false;
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

    /* スマホの丸いボタン */
    const hold = (el, on, off) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { } if (MZ.started && !MZ.ui.open) on(); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, () => off && off()));
      el.addEventListener('contextmenu', e => e.preventDefault());
    };
    hold($('#bHit'), () => { P.hitHeld = true; }, () => { P.hitHeld = false; });
    hold($('#bPlace'), () => { if (MZ.build.mode === 'place') MZ.placeHere(); else MZ.removeHere(); });
    hold($('#bBike'), () => MZ.toggleBike());
    hold($('#bHorse'), () => MZ.toggleHorse());
    hold($('#bRot'), () => MZ.rotate());
    hold($('#bCancel'), () => MZ.cancelBuild());
  };
})();

/* 荒野開拓記（仮） — 主人公（移動・当たり判定・視点・PC とスマホの入力・ねらい・採集のたたき）
   向き：yaw 0 が +z。pitch は正で下向き。 */
(function () {
  const MZ = window.MZ, B = BABYLON, T = MZ.T;
  const P = MZ.player = { keys: {}, mv: [0, 0], runStick: false, hitHeld: false, cool: 0, aimT: 0, walkPh: 0, swing: 0, moving: false, riding: null, carV: 0, carSteer: 0, carWph: 0, carSpot: null, onHwy: null, baseY: 0, tilt: 0, edgeT: 0, bikeV: 0, horseV: 0, horseVd: 0, horsePh: 0, horseT: 0, horseLean: 0.1, wheelPh: 0, pedPh: 0, lean: 0, camPos: new B.Vector3(), camDir: new B.Vector3(0, 0, 1), lastTool: 'axe' };
  MZ.aim = null;
  MZ.touch = false;
  const V = { eye: new B.Vector3(), des: new B.Vector3(), last: new B.Vector3(), q: new B.Vector3(), a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: 0, z: 0 } };
  const HR = { out: 0.75, sole: 0.0, toe: -0.02 };   // 馬の上の脚：ひざを外へ出す割合、足の裏をあぶみの高さ・前後からずらす量（m）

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
    P.horseFp = hf; FPH.key = ''; P.idleAll = null; P.idleB = null;
    /* 自動車（β0.6.0）：根は 1 台（P.carRoots[段]：GLB の近く用・遠く用・最遠、'code'：コードの形）。止めた場所 P.carSpot（降りた場所。無ければ販売店の前）。乗っている間は s.x・s.z が車の中心、P.carHead が車の向き（s.yaw は見回す向き） */
    P.carRoots = {}; P.carKey = ''; P.car = null; P.carHead = 0; P.carArms = null;
    P.bindInput();
  };
  /* ---------- 乗り物（自転車・馬）に乗る・降りる（乗っているかは保存しない。MZ.state には入れない） ---------- */
  /* P.riding は null（歩き）・'bike'・'horse'。MZ.ride(on)：'bike'・'horse'（true は 'bike'）でその乗り物に乗る（持っているときだけ。もう片方に乗っていたら降りる）、false・null で降りる。いま乗っているか（真偽）を返す */
  const VEH = { car: { tool: 'car', name: '自動車', lack: '自動車を持っていない（自動車の販売店を建てると手に入る）' }, bike: { tool: 'bike', name: '自転車', lack: '自転車を持っていない（作業台で作る）' }, horse: { tool: 'horse', name: '馬', lack: '馬を持っていない（厩舎を建てると手に入る）' } };
  MZ.ride = function (on) {
    const s = MZ.state, kind = on === true ? 'bike' : (on === 'bike' || on === 'horse' || on === 'car') ? on : null;
    if (kind === P.riding) return !!P.riding;
    if (kind && !(s.tools[VEH[kind].tool] >= 1)) { MZ.ui.notice(VEH[kind].lack, 'warn'); return !!P.riding; }
    if (P.onHwy && kind !== 'car') { MZ.ui.notice('高速道路の上では降りられない（出口まで走る）', 'warn'); return !!P.riding; }   // β0.6.1
    const was = P.riding;
    if (was === 'car') P.carPark();          // 車から降りる（ほかの乗り物に乗りかえる）：その場に止める
    if (kind === 'car') P.carBoard();        // 車に乗る：止めた車か、100m より遠ければ近い道の上に出した車に
    P.riding = kind; P.bikeV = 0; P.horseV = 0; P.carV = 0;
    if (kind === 'horse') { P.horseVd = 0; P.horsePh = 0; }
    MZ.ui.notice(kind ? VEH[kind].name + 'に乗った' : VEH[was].name + 'から降りた');
    MZ.ui.dirty = true;
    return !!P.riding;
  };
  MZ.toggleBike = () => MZ.ride(P.riding === 'bike' ? null : 'bike');
  MZ.toggleHorse = () => MZ.ride(P.riding === 'horse' ? null : 'horse');
  MZ.toggleCar = () => MZ.ride(P.riding === 'car' ? null : 'car');

  /* ---------- 自動車（β0.6.0） ---------- */
  const CAR_HEX = '#B8452E';   // 主人公の車の色（街を走る車の 5 色とは別の赤）
  const carWorld = (h, cx, cz, lx, lz) => [cx + lx * Math.cos(h) + lz * Math.sin(h), cz - lx * Math.sin(h) + lz * Math.cos(h)];   // 車の座標（右 +x・前 +z）→ 世界
  P.carWorld = carWorld;
  /* 降りている車の場所：降りた場所 P.carSpot。まだ無ければ、いちばん番号の小さい販売店の正面の外 2.6m（外向き）。販売店も無ければ null */
  P.carIdleSpot = function () {
    if (P.carSpot) return P.carSpot;
    const Tn = MZ.town;
    if (P.idleCarAll !== Tn.all) { P.idleCarAll = Tn.all; P.idleCarB = Tn.all.find(b => MZ.BUILDS[b.t].car) || null; P.idleCar = null; }
    if (P.idleCarB && !P.idleCar) {
      const b = P.idleCarB, c = Tn.center(b), th = b.r * Math.PI / 2, d = MZ.BUILDS[b.t].w * T.cell / 2 + 2.6;
      P.idleCar = { x: c[0] - Math.sin(th) * d, z: c[1] - Math.cos(th) * d, yaw: th + Math.PI };
    }
    return P.idleCar;
  };
  /* 近い道の上（足もとが道のマス）と、その道に沿った向き。半径 R マスまで輪の順に探す。無ければ null */
  P.carFindRoad = function (x, z, yaw) {
    const Tn = MZ.town, C = T.cell, gx = MZ.cellOf(x), gz = MZ.cellOf(z), g0 = MZ.G0, g1 = MZ.G0 + MZ.GN - 1;
    let best = null, bd = 1e18;
    for (let R = 0; R <= 80; R++) {
      if (best && R * C > Math.sqrt(bd) + C * 1.5) break;
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== R) continue;
        const cx = gx + dx, cz = gz + dz; if (cx < g0 || cx > g1 || cz < g0 || cz > g1) continue;
        const wx = (cx + 0.5) * C, wz = (cz + 0.5) * C;
        if (!Tn.roadAt(wx, wz)) continue;
        const d = (wx - x) * (wx - x) + (wz - z) * (wz - z); if (d < bd) { bd = d; best = [wx, wz]; }
      }
    }
    if (!best) return null;
    let by = yaw, bs = -1;   // 道の向き：前後 4・8・12m が道のものを選び（同じなら今の向きに近いもの）
    for (let k = 0; k < 4; k++) {
      const yw = k * Math.PI / 2; let sc = 0;
      for (let m = -3; m <= 3; m++) if (m && Tn.roadAt(best[0] + Math.sin(yw) * m * 4, best[1] + Math.cos(yw) * m * 4)) sc++;
      sc = sc * 10 - Math.abs(Math.atan2(Math.sin(yw - yaw), Math.cos(yw - yaw)));
      if (sc > bs) { bs = sc; by = yw; }
    }
    return { x: best[0], z: best[1], yaw: by };
  };
  /* 乗る：止めた車（降りた所か販売店の前）が T.carFind（100m）以内ならそこへ、遠いか無いときは、いちばん近い道の上（道が無ければ今の場所）に車を出して乗る */
  P.carBoard = function () {
    const s = MZ.state.player, sp = P.carIdleSpot();
    let at = sp && Math.hypot(sp.x - s.x, sp.z - s.z) <= T.carFind ? sp : P.carFindRoad(s.x, s.z, s.yaw);
    if (!at) at = { x: s.x, z: s.z, yaw: s.yaw };
    s.x = at.x; s.z = at.z; P.carHead = at.yaw; s.yaw = at.yaw; s.pitch = Math.min(s.pitch, 0.4); P.carSpot = null; P.carSteer = 0; P.carV = 0;
  };
  /* 降りる：その場に止めて描く。主人公は運転席の側（右）へ 1.8m（ぶつかるなら少し手前） */
  P.carPark = function () {
    const s = MZ.state.player, h = P.carHead;
    P.carSpot = { x: s.x, z: s.z, yaw: h };
    for (const d of [1.8, 1.4, 1.0, 0]) { const q = carWorld(h, s.x, s.z, d, 0), c = MZ.world.collide(q[0], q[1], T.radius); if (Math.hypot(c[0] - q[0], c[1] - q[1]) < 0.05) { s.x = q[0]; s.z = q[1]; break; } }
    P.carV = 0; P.carSteer = 0;
  };
  /* 足もとの速さ（m/s）：道の外 T.car・土の道と石畳 T.carDirt・舗装道路 T.carRoad・大通り T.carAve */
  P.carSpeedAt = (x, z) => P.onHwy ? T.carHwy : [T.car, T.carDirt, T.carRoad, T.carAve][MZ.town.roadKind(x, z)];
  /* 運転（毎フレーム）：前後で進む・下がる（速さはなめらかに目標へ）、左右でハンドル（自転車の模型：前輪の切れ角から向きの変わる速さ。速いほど切れにくい）。横には動かない。
     当たりは前と後ろの 2 つの円（T.carCircle）で collide を 2 回。s.yaw（見回す向き）は、車の向きが変わったぶんだけいっしょに回す（カメラは車の向き＋見回しの差） */
  P.carDrive = function (dt, f, r) {
    const s = MZ.state.player, W = MZ.world;
    const spd = P.carSpeedAt(s.x, s.z), vt = f > 0 ? f * spd : f * spd * T.carBack;
    let v = P.carV; const dv = vt - v;
    const rate = (v === 0 || (vt * v > 0 && Math.abs(vt) > Math.abs(v))) ? T.carAcc : (f === 0 ? T.carAcc * 0.7 : T.carBrake);
    v += Math.abs(dv) <= rate * dt ? dv : Math.sign(dv) * rate * dt;
    P.carSteer += (r - P.carSteer) * Math.min(1, dt * 6);
    const k = 1 + (v * v) / (T.carSteerV * T.carSteerV), delta = P.carSteer * T.carSteer / k;
    const dh = v * Math.tan(delta) / T.carBase * dt;
    P.carHead += dh; s.yaw += dh;
    const hx = Math.sin(P.carHead), hz = Math.cos(P.carHead), step = v * dt, n = Math.max(1, Math.ceil(Math.abs(step) / 0.25)), cz = T.carCircleZ;
    if (P.onHwy) {   // 高速道路の上（β0.6.1）：地面の当たりは使わない。道すじに沿って走る
      v = P.hwyMove(dt, v, step);
      P.carV = Math.abs(v) < 0.02 && vt === 0 ? 0 : v; P.carWph += P.carV * dt / 0.30; P.moving = Math.abs(P.carV) > 0.05;
      return;
    }
    let cx0 = s.x, cz0 = s.z, moved = 0;
    W.carPass = true;   // 坂の入口のマス（W.ovSolid 2）は車だけ通れる
    for (let i = 0; i < n; i++) {
      let x = s.x + hx * step / n, z = s.z + hz * step / n;
      const a = W.collide(x + hx * cz, z + hz * cz, T.carCircle);
      x += a[0] - (x + hx * cz); z += a[1] - (z + hz * cz);
      const b = W.collide(x - hx * cz, z - hz * cz, T.carCircle);
      x += b[0] - (x - hx * cz); z += b[1] - (z - hz * cz);
      s.x = x; s.z = z;
    }
    W.carPass = false;
    moved = (s.x - cx0) * hx + (s.z - cz0) * hz;
    if (P.hwyBoard(hx, hz, v)) return;
    if (Math.abs(step) > 1e-4 && moved / step < 0.5) v *= Math.max(0, 1 - dt * 8);   // ぶつかったら速さを落とす（壁をこすって止まる）
    P.carV = Math.abs(v) < 0.02 && vt === 0 ? 0 : v;
    P.carWph += P.carV * dt / 0.30;
    P.moving = Math.abs(P.carV) > 0.05;
  };
  /* 車の根を選ぶ：一人称は近く用が読めていればそれ、無ければコードの形（ハンドル・計器盤がある）。三人称は低なら遠く用。GLB が届いた・片づけたとき（relookBike から）は根を捨てる */
  /* ---------- 高速道路の上を走る（β0.6.1） ----------
     P.onHwy = { id }（高架の部品。保存しない）。P.baseY は面の高さ（地面は 0）、P.tilt は車の鼻の下がり（上りは負）。位置 s.x・s.z・向き P.carHead はそのまま使い、
     毎フレーム、いまの部品の道すじ（Tn.hwy.nodes[id].path）へ落として、横のはみ出しを ±(T.hwyWall − T.carCircle) に収め、高さを面にそろえる。部品の端を越えたらつながった部品へ移る */
  const HP = {}, HQ = {};
  P.hwyBoard = function (hx, hz, v) {   // 坂の入口へ前の先が入ったら乗る
    if (P.onHwy || v < 0.5) return false;
    const s = MZ.state.player, Tn = MZ.town, tip = T.carCircleZ + T.carCircle + 0.2;
    const ci = MZ.ci(MZ.cellOf(s.x + hx * tip), MZ.cellOf(s.z + hz * tip)), id = Tn.entry[ci], nd = id && Tn.hwy.nodes[id], pi = Tn.entryPath[ci] || 0;
    if (!nd || !nd.paths[pi]) return false;
    const pts = nd.paths[pi].pts, a = pts[0], b = pts[1], L = Math.hypot(b.x - a.x, b.z - a.z);
    if ((hx * (b.x - a.x) + hz * (b.z - a.z)) / L < 0.3) return false;   // 坂へ向かっていないときは乗らない
    P.onHwy = { id, pi }; P.hwyRode = true; P.hwyMove(0, v, 0);
    MZ.ui.notice('高速道路に入った'); MZ.ui.dirty = true;
    return true;
  };
  /* 部品 nd の道すじ pi へ点 (x, z) を落とす */
  const projPath = (nd, pi, x, z) => MZ.HWY.project(nd.paths[pi].pts, nd.paths[pi].cum, x, z, HP);
  /* 分かれ道の幹：2 本の枝（split のある道すじ）の、いまの長さ pr.s の点の真ん中を通る線からの横の位置（道すじの向きの右が +）。枝が 1 本なら pr.lat */
  const FK = {};
  const forkLat = (nd, pa, pr, s) => {
    const ot = nd.paths.find(q => q.split && q !== pa); if (!ot) return pr.lat;
    const q = MZ.HWY.sample(ot.pts, ot.cum, Math.min(pr.s, ot.len), FK), mx = (pr.px + q.x) / 2, mz = (pr.pz + q.z) / 2;
    return (s.x - mx) * pr.tz - (s.z - mz) * pr.tx;
  };
  /* 1 フレームぶん進める。step は進む長さ。返すのは（壁・行き止まりで落とした）速さ */
  P.hwyMove = function (dt, v, step) {
    const s = MZ.state.player, Tn = MZ.town, on = P.onHwy, tip = T.carCircleZ + T.carCircle, lim = T.hwyWall - T.carCircle;
    let nd = Tn.hwy.nodes[on.id];
    if (!nd) { P.hwyGone(); return v; }
    if (!nd.paths[on.pi]) on.pi = 0;
    const hx = Math.sin(P.carHead), hz = Math.cos(P.carHead);
    s.x += hx * step; s.z += hz * step;
    let pa = nd.paths[on.pi], pr = projPath(nd, on.pi, s.x, s.z);
    for (let g = 0; g < 4; g++) {   // 端を越えたらつながった部品へ（坂の上の終わりは本線の道すじへ合流）
      const up = pr.s > pa.len, dn = pr.s < 0;
      if (!up && !dn) break;
      const e = up ? pa.to : pa.from;
      if (e < 0) { on.pi = pa.joins; pa = nd.paths[on.pi]; pr = projPath(nd, on.pi, s.x, s.z); continue; }
      const l = nd.links[e];
      if (!l || !Tn.hwy.nodes[l]) break;
      const m = Tn.hwy.nodes[l], j = m.links.indexOf(nd.id);
      let pi = m.paths.findIndex(q => q.from === j || q.to === j); if (pi < 0) pi = 0;
      nd = m; on.id = l; on.pi = pi; pa = nd.paths[pi]; on.fk = 0;
      pr = projPath(nd, pi, s.x, s.z);
    }
    if (pa.bottom && pr.s < -(tip + 1.5)) {   // 坂の正面から出た：地面の運転へもどる（インターチェンジの坂なら、降りたことを覚える）
      if (nd.t === 'hwyic') P.hwyIcExit = true;
      P.onHwy = null; P.baseY = 0; P.tilt = 0; P.forkHint = 0; MZ.ui.notice('高速道路から出た'); MZ.ui.dirty = true; return v;
    }
    const dotT = hx * pr.tx + hz * pr.tz;
    /* 分かれ道：幹の分かれ始め（口から 6m）で、道の中心より左にいれば左の枝・右にいれば右の枝（枝から幹へは合流するだけ） */
    P.forkHint = 0;
    if (pa.split && dotT > 0) {
      const fl = forkLat(nd, pa, pr, s);   // 2 本の枝の真ん中からの横の位置（GLB の S 字は分かれ始めで 2 本が少しはなれている）
      if (pr.s < pa.split + 4) P.forkHint = fl < -0.01 ? -1 : 1;   // 画面に「← 左の線／右の線 →」を出す。-1＝いま左、1＝いま右
      if (pr.s >= pa.split && on.fk !== nd.id) {
        on.fk = nd.id;
        const want = fl < 0 ? -1 : 1, pi = nd.paths.findIndex(q => q.split && q.side === want);
        if (pi >= 0 && pi !== on.pi) { on.pi = pi; pa = nd.paths[pi]; pr = projPath(nd, pi, s.x, s.z); P.forkPick = want; }
        else P.forkPick = want;
      }
    } else if (pa.split && pr.s < pa.split - 2) on.fk = 0;
    /* インターチェンジ：本線を正面（F）へ向かって走るとき、外がわの車線（中心から 3m より外）にいて、その側の坂の中心線（横 3.2m 以内）に近づいたら、その坂へ入る（横にはとばない） */
    if (pa.joins < 0 && dotT < -0.3 && Math.abs(pr.lat) > 3) {
      const ri = nd.paths.findIndex(q => q.joins === on.pi && q.side === (pr.lat > 0 ? 1 : -1));
      if (ri >= 0) { const pq = MZ.HWY.project(nd.paths[ri].pts, nd.paths[ri].cum, s.x, s.z, HQ); if (Math.abs(pq.lat) < 3.2 && pq.s > 0 && pq.s < nd.paths[ri].len) { on.pi = ri; pa = nd.paths[ri]; pr = projPath(nd, ri, s.x, s.z); } }   // 坂の中心線に近づいたら（横にとびはしない）その坂へ
    }
    /* 行き止まり・端：先の端まで車の先が来たら止める */
    const upDead = pa.to >= 0 && !nd.links[pa.to], dnDead = !pa.bottom && !(pa.from >= 0 && nd.links[pa.from]) && pa.joins < 0;
    const endUp = pr.s > pa.len - tip, endDn = pr.s < tip;
    const mv = v * dotT;   // 道すじの向きの速さ
    if (endUp && upDead) { const d = pr.s - (pa.len - tip); s.x -= pr.tx * d; s.z -= pr.tz * d; if (mv > 0) { v = 0; if (nd.edge[pa.to]) P.edgeNote(); } }
    else if (endDn && dnDead) { const d = tip - pr.s; s.x += pr.tx * d; s.z += pr.tz * d; if (mv < 0) { v = 0; if (nd.edge[pa.from]) P.edgeNote(); } }
    /* 横：壁 */
    if (Math.abs(pr.lat) > lim) {
      const ex = pr.lat > 0 ? pr.lat - lim : pr.lat + lim;
      s.x -= ex * pr.tz; s.z += ex * pr.tx;
      const ang = Math.abs(hx * pr.tz - hz * pr.tx);   // 道すじとの角（sin）。はげしいほどよく止まる
      v *= Math.max(0, 1 - Math.min(1, dt * 10 * ang));
    }
    pr = projPath(nd, on.pi, s.x, s.z);
    P.baseY = pr.y;
    const sl = pr.dy * (hx * pr.tx + hz * pr.tz), tt = -Math.atan(sl);
    P.tilt += (tt - P.tilt) * Math.min(1, dt ? dt * 8 : 1);
    return v;
  };
  P.edgeNote = function () {
    P.carV = 0;
    if (P.edgeT <= 0) { MZ.ui.notice('ここから先は街の外', 'warn'); P.edgeT = 4; }
  };
  /* 高速道路の上から降ろす（部品が消えた・保存のとき）：位置は呼ぶ側が決める */
  P.hwyDown = function () { P.onHwy = null; P.baseY = 0; P.tilt = 0; P.carV = 0; P.forkHint = 0; MZ.ui.dirty = true; };
  P.hwyGone = function () { const sp = MZ.town.groundSpot(), s = MZ.state.player; s.x = sp[0]; s.z = sp[1]; P.hwyDown(); };
  P.hwyChanged = function () { if (P.onHwy && !MZ.town.hwy.nodes[P.onHwy.id]) P.hwyGone(); };
  const carKeyNow = third => {
    const gl = MZ.gfx.looks, lv = gl.vehicleLevel('car', MZ.gfx.key === 'low' ? 'far' : 'near') || 'code';
    return !third && lv !== 'near' ? 'code' : lv;
  };
  P.pickCar = function (third) {
    const key = carKeyNow(third);
    if (key === P.carKey && P.car) return;
    if (P.car) P.car.setEnabled(false);
    P.disposeCarArms();
    P.carKey = key;
    if (!P.carRoots[key]) {
      const r = key === 'code' ? MZ.models.car(CAR_HEX) : MZ.gfx.makeCar(key, CAR_HEX);
      if (key !== 'code') r.metadata.wheelAxis = new B.Vector3(MZ.CAR_AXIS[0], MZ.CAR_AXIS[1], MZ.CAR_AXIS[2]);
      r.setEnabled(false); P.carRoots[key] = r;
    }
    P.car = P.carRoots[key];
  };
  P.relookCar = function () {
    if (!P.carRoots) return;
    P.disposeCarArms();
    Object.keys(P.carRoots).forEach(k => { P.carRoots[k].dispose(false, false); delete P.carRoots[k]; });
    P.car = null; P.carKey = '';
  };
  P.disposeCarArms = function () { if (P.carArms) { P.carArms.dispose(false, false); P.carArms = null; } };
  /* ハンドルを切った角度（ラジアン。ハンドルいっぱいで ±2.4＝約 140°）に、ハンドルの節・つかむ位置（gripL/R。ハンドルの中心のまわりに同じだけ回す）・前輪・車輪を合わせる。戻りは回したあとの gripL・gripR（車の座標） */
  const CAR_WHEEL_MAX = 2.4;
  const _q = new B.Quaternion(), _m = new B.Matrix(), _gl = new B.Vector3(), _gr = new B.Vector3(), _v = new B.Vector3();
  P.poseCar = function (root, steer, wph, v, ws, dx, dy) {
    const md = root.metadata, pt = md.parts, mk = md.marks, ang = steer * CAR_WHEEL_MAX, ax = md.wheelAxis;
    ws = ws || 1; dx = dx || 0; dy = dy || 0;
    if (pt.wheel && mk.wheel) { pt.wheel.scaling.setAll(ws); pt.wheel.position.set(mk.wheel.x + dx, mk.wheel.y + dy, mk.wheel.z); }   // スマホの一人称：ハンドルを小さくして左へ寄せる（丸いボタンと重ならないように）
    if (pt.wheel && ax) { B.Quaternion.RotationAxisToRef(ax, ang, _q); pt.wheel.rotationQuaternion = pt.wheel.rotationQuaternion || new B.Quaternion(); pt.wheel.rotationQuaternion.copyFrom(_q); }
    const cu = T.carSteer / (1 + (v * v) / (T.carSteerV * T.carSteerV)), fa = steer * cu;
    ['wheelFL', 'wheelFR'].forEach(n => { if (pt[n]) pt[n].rotation.set(wph, fa, 0); });
    ['wheelRL', 'wheelRR'].forEach(n => { if (pt[n]) pt[n].rotation.set(wph, 0, 0); });
    if (ax && mk.wheel) B.Matrix.RotationAxisToRef(ax, ang, _m); else B.Matrix.IdentityToRef(_m);   // 遠く用・最遠はハンドルが無い（つかむ位置はそのまま）
    [[mk.gripL, _gl], [mk.gripR, _gr]].forEach(a => { const c = mk.wheel || a[0]; _v.copyFrom(a[0]).subtractInPlace(c); B.Vector3.TransformCoordinatesToRef(_v, _m, a[1]); a[1].scaleInPlace(ws).addInPlace(c); a[1].x += dx; a[1].y += dy; });
    return [_gl, _gr];
  };
  /* 一人称の両手（区切り 3 の直し）：握りこぶし（M.carArms。親指が輪の内側・手の甲と指の付け根が運転手がわ）を、握る位置 gripL/R（回したハンドルの輪の芯）に重ね、
     手首から肩（目の下・左右 ±0.2m・うしろ 0.1m）まで袖の腕がのびる。車の根の子。ハンドルを回すと手も回る。スマホは肩を握る位置の下・うしろにして、画面の下からのびる */
  const _n = new B.Vector3(), _r = new B.Vector3(), _t = new B.Vector3(), _w = new B.Vector3(), _d = new B.Vector3(), _c = new B.Vector3(), _q2 = new B.Quaternion();
  /* 本物の形の手（β0.6.9。b_carhand.glb：主人公と同じ体・上着から作った右手 hand とそで fore。元は models/b069/carhand.py）。はじめて車に乗ったときに読み、届くまで・読めないときは M.carArms の形。
     手は 1 つだけ持ち、左手は輪にそった向き（y）を裏返す。返す形は M.carArms と同じ（metadata.parts の armL・armR、その fist・fore） */
  let hand = null;
  const loadHand = () => { if (hand) return; hand = 'load'; MZ.gfx.assets.model('b_carhand').then(ms => { hand = ms; P.disposeCarArms(); }, () => { hand = 'none'; }); };
  /* ルームミラーに映る景色（β0.6.9）：うしろの景色を毎コマ描くと重いので、ゲームの中で撮った 1 周ぶんの景色の帯（assets/tex/mirror.jpg。真ん中の高さ +8°・上下 28°・左はしが北）を、車の向きに合わせてずらして貼る */
  const MIR = { x: 0.11, y: 1.325, z: 0.382, w: 0.108, h: 0.028, span: 80 / 360 };   // GLB の M_mirror の板（dev/glbfix-b060-car.py）の少し手前
  let mirMat = null;
  const mirror = root => {
    if (!mirMat) {
      mirMat = new B.StandardMaterial('carMirrorM', MZ.world.scene);
      const t = new B.Texture('assets/tex/mirror.jpg', MZ.world.scene); t.wrapU = 1; t.wrapV = 0; t.level = 0.95;
      mirMat.emissiveTexture = t; mirMat.emissiveColor = B.Color3.Black(); mirMat.diffuseColor = B.Color3.Black(); mirMat.specularColor = B.Color3.Black(); mirMat.disableLighting = true; mirMat.fogEnabled = false;
    }
    const m = B.MeshBuilder.CreatePlane('carMirror', { width: MIR.w, height: MIR.h }, MZ.world.scene), uv = m.getVerticesData('uv'), v = MIR.h / MIR.w * 80 / 28;
    for (let i = 0; i < uv.length; i += 2) { uv[i] = (0.5 - uv[i]) * MIR.span; uv[i + 1] = 0.5 + (uv[i + 1] - 0.5) * v; }   // 鏡なので左右が逆
    m.setVerticesData('uv', uv); m.material = mirMat; m.parent = root; m.position.set(MIR.x, MIR.y, MIR.z);
  };
  const glbArms = () => {
    const S = MZ.world.scene, root = new B.TransformNode('carArms', S), parts = {}, by = n => hand.find(m => m.name === n);
    ['armL', 'armR'].forEach((nm, k) => {
      const nd = new B.TransformNode(nm, S), fore = new B.TransformNode(nm + 'Fore', S), sg = k ? 1 : -1; nd.parent = root; fore.parent = nd;
      const fist = by('hand').clone(nm + 'Fist', nd), sl = by('fore').clone(nm + 'Sleeve', fore); [fist, sl].forEach(m => { m.setEnabled(true); m.isVisible = true; });
      nd.metadata = { sg, fist, fore, glb: true, wrist: hand.marks.wrist }; parts[nm] = nd;
    });
    root.metadata = { parts }; return root;
  };
  P.carHandSlip = ang => 0.8 * Math.tanh(ang / 0.8) - ang;   // 輪の回り → 手だけもどす角度
  P.layoutCar = function (grips) {
    const key = P.carKey; loadHand();
    if (!P.carArms || P.carArms.key !== key) {
      P.disposeCarArms();
      const ar = Array.isArray(hand) ? glbArms() : MZ.models.carArms(); ar.key = key; ar.parent = P.car; P.carArms = ar;
      if (key === 'near') mirror(ar);
      ar.getChildMeshes().forEach(m => { m.receiveShadows = false; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; });
    }
    P.carArms.setEnabled(true);
    if (mirMat) mirMat.emissiveTexture.uOffset = P.carHead / (2 * Math.PI) + 0.5;
    const mk = P.car.metadata.marks, pt = P.carArms.metadata.parts, ax = P.car.metadata.wheelAxis, cv = P.carView();
    if (!mk.wheel || !ax) { P.carArms.setEnabled(false); return; }
    _n.copyFrom(ax); _c.set(mk.wheel.x + cv.dx, mk.wheel.y + cv.dy, mk.wheel.z);
    const hs = P.carArms.metadata.parts.armL.metadata.glb ? cv.ws : Math.max(cv.ws, 0.4);   // 本物の形の手は、輪と同じ割合で小さくする（指が輪からはなれない）
    [pt.armL, pt.armR].forEach(arm => {
      const sg = arm.metadata.sg, g = sg > 0 ? grips[1] : grips[0];
      /* 輪の座標：x＝輪の中心→握る位置の向き（面の中）・z＝運転手のほう・y＝輪にそった向き（z × x の逆でなく、x × y = z になる向き） */
      _r.copyFrom(g).subtractInPlace(_c); _r.addInPlace(_n.scale(-B.Vector3.Dot(_r, _n))); _r.normalize();
      /* 大きく切ったときは、手は輪の上をすべる（輪は 137° まで回るが、手は約 46° まで。腕が目の前をふさがない・交差しない） */
      const over = P.carHandSlip(P.carSteer * CAR_WHEEL_MAX); if (over) { B.Quaternion.RotationAxisToRef(ax, over, _q); _r.applyRotationQuaternionInPlace(_q); }
      B.Vector3.CrossToRef(_n, _r, _t);
      B.Quaternion.RotationQuaternionFromAxisToRef(_r, _t, _n, _q2);
      const f = arm.metadata.fist, fo = arm.metadata.fore;
      f.rotationQuaternion = f.rotationQuaternion || new B.Quaternion(); f.rotationQuaternion.copyFrom(_q2); const real = arm.metadata.glb, wm = arm.metadata.wrist; f.scaling.set(hs, real && sg < 0 ? -hs : hs, hs);
      const rc = (key === 'near' ? 0.195 : 0.19) * (real ? cv.ws : hs);   // 輪の芯（輪の太さの中心）の半径。GLB の車は 0.195、コードの車は 0.19
      _w.copyFrom(_c).addInPlace(_r.scale(rc)); f.position.copyFrom(_w);
      /* 手首：こぶしの手首の根もと（z +0.088 の先）。肩のほうへ */
      if (real) _w.addInPlace(_r.scale(wm.x * hs)).addInPlace(_t.scale(wm.y * hs * sg)).addInPlace(_n.scale(wm.z * hs));
      else _w.addInPlace(_n.scale(0.112 * hs)).addInPlace(_r.scale(0.014 * hs));
      const sx = MZ.touch ? _w.x + (real ? sg * 0.12 : 0) : mk.eye.x + sg * (real ? 0.3 : 0.2), sy = MZ.touch ? _w.y - 0.5 : mk.eye.y - (real ? 0.52 : 0.3), sz = MZ.touch ? _w.z - 0.45 : mk.eye.z - (real ? -0.05 : 0.1);
      _d.set(sx - _w.x, sy - _w.y, sz - _w.z); _d.normalize();
      fo.position.copyFrom(_w); fo.scaling.setAll(hs);
      if (real) {   // そでの平たい向きを手のひらの向きに合わせる（z＝手のひら）
        fo.scaling.x = sg * hs; fo.rotationQuaternion = fo.rotationQuaternion || new B.Quaternion();
        const pz = _r.scale(-0.83).addInPlace(_n.scale(0.56)); pz.subtractInPlace(_d.scale(B.Vector3.Dot(pz, _d))).normalize();
        B.Quaternion.RotationQuaternionFromAxisToRef(B.Vector3.Cross(_d, pz), _d, pz, fo.rotationQuaternion); return;
      }
      const ca = B.Vector3.Cross(B.Axis.Y, _d), sn = ca.length();
      fo.rotationQuaternion = fo.rotationQuaternion || new B.Quaternion();
      if (sn > 1e-6) B.Quaternion.RotationAxisToRef(ca.scale(1 / sn), Math.acos(Math.max(-1, Math.min(1, _d.y))), fo.rotationQuaternion); else fo.rotationQuaternion.set(0, 0, 0, 1);
    });
  };
  /* 一人称のハンドルの大きさ・位置は、画面の縦横比で決める（縦持ちでも画面の中央のまわりだけ。スマホの丸いボタンと重ならない：棒の半分の長さを画面の幅の 19% にする） */
  const BKH = { half: 0.215, aspect: 0, tilt: -0.3, py: 0.6 };
  P.BKH = BKH;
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
  /* 馬具の姿（β0.6.4。近く用の GLB だけ）：乗っているときは、足の下のあぶみと手へのびる手綱（tackRide）。人がいないときは、鞍のわきに下げたあぶみ（tackRest）と首にかけた手綱（reinRest。首の子にして、首といっしょにゆれる） */
  const horseTack = function (h, ride) {
    const p = h && h.metadata.parts; if (!p || !p.tackRide) return h;
    p.tackRide.setEnabled(ride); p.tackRest.setEnabled(!ride); p.reinRest.setEnabled(!ride);
    if (p.neck && p.reinRest.parent !== p.neck) { p.reinRest.parent = p.neck; p.reinRest.position.set(0, 0, 0); }
    return h;
  };
  /* 馬の姿の選びなおし：高・中は近く用（読めていなければ下りて、無ければコードの形）、低はコードの形。GLB が届いた・片づけたとき（looks.js の vehChanged）は作った根を捨てる。
     乗った姿 P.horseRide と降りている姿 P.horseIdle は別の根（片方だけが出る） */
  P.pickHorse = function () {
    const key = MZ.gfx.looks.vehicleLevel('horse', 'near') || 'code';
    if (key === P.horseKey) return;
    P.horseRide.setEnabled(false); P.horseIdle.setEnabled(false);
    P.horseKey = key;
    if (key === 'code') { P.horseRide = P.horseCode.ride; P.horseIdle = P.horseCode.idle; return; }
    if (!P.horseGlb[key]) P.horseGlb[key] = { ride: horseTack(MZ.gfx.looks.vehicle('horse', key), true), idle: horseTack(MZ.gfx.looks.vehicle('horse', key), false) };
    P.horseRide = P.horseGlb[key].ride; P.horseIdle = P.horseGlb[key].idle;
  };
  P.relookHorse = function () {
    if (!P.horseGlb) return;   // まだ準備前
    Object.keys(P.horseGlb).forEach(k => { P.horseGlb[k].ride.dispose(false, false); P.horseGlb[k].idle.dispose(false, false); delete P.horseGlb[k]; });
    P.horseRide.setEnabled(false); P.horseIdle.setEnabled(false);
    P.horseRide = P.horseCode.ride; P.horseIdle = P.horseCode.idle; P.horseKey = 'code';
    P.disposeHorseFp();
  };
  P.relookBike = function () {
    P.relookHorse(); P.relookCar();
    if (!P.bikeRoots) return;   // まだ準備前
    [P.bikeRoots, P.fpRoots].forEach(o => Object.keys(o).forEach(k => { o[k].dispose(false, false); delete o[k]; }));
    P.bikeKey = ''; P.fpRoot = null;
    if (P.bikeArms && P.bikeArms.root) { P.bikeArms.root.dispose(false, false); P.bikeArms.root = null; P.bikeArms.key = ''; }
    P.bike = MZ.getModel('bike');
    if (P.bikeHand) { P.bikeHand.setEnabled(true); }
  };
  /* すねを太ももと 1 本にもどす（歩く・自転車。回転 0・伸び縮み 1） */
  const limb = (md, nm, x, y, z, px, py, pz) => MZ.gfx.looks.limb(md, nm, x, y, z, px, py, pz), LEGS = ['legL', 'legR'], ARMS = ['armL', 'armR'];   // 手足の先を、根の座標の目標へ置く（gfx/looks.js）
  const BIKE_LEAN = 0.3, BIKE_HIP = 0.1;   // 乗った姿：上半身を前へ傾ける角度（ラジアン）、腰（脚の付け根）を seat より上にのせる高さ（m）
  /* 一人称の馬（β0.5.2）：カメラの子 P.horseFp の下に、馬の首と頭（GLB の neck＝たてがみ・耳・おもがい付き。無ければコードの馬の首）の複製 1 つ、主人公の腕の先（手）2 本、手綱 2 本を置く。
     首は「鞍の上の目の高さ（FPH.eyeUp）から見下ろした本当の位置」に置く（目は鞍より FPH.eyeUp 上。カメラはそのままなので、馬を −eyeUp 下げて置く）。首の根もとの軸で前を 0.45rad 下へ傾け（上から見下ろす角度）、耳の先は画面の上から 62〜68%・首と頭は下から約 35% の中。首の根もとは画面の下の外。
     手は画面の下の左右（中央から幅の ±17%＝縦持ち ±18%・上から約 93%・こぶしは幅の 7〜8%。腕は下・うしろへ向け、手と手首だけ見える。丸いボタンと重ならない）。手綱は馬の口（はみ）から手へ。歩き・駈歩で首が上下する（MZ.horsePose。脚の振りの位相）。描く順は手前（renderingGroupId 1） */
  const FPH = { key: '', hr: null, arms: null, reins: [], bits: [], eyeUp: 0.66, eyeUpPort: 0.77 };
  P.fpHorse = FPH;
  const fpMesh = r => r.getChildMeshes().forEach(m => { m.renderingGroupId = 1; m.receiveShadows = false; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; });
  P.disposeHorseFp = function () {
    if (FPH.hr) FPH.hr.dispose(false, false);
    if (FPH.arms) FPH.arms.dispose(false, false);
    FPH.reins.forEach(m => m.dispose(false, false));
    FPH.hr = FPH.arms = null; FPH.reins = []; FPH.bits = []; FPH.key = '';
  };
  const buildHorseFp = function () {
    const gl = MZ.gfx.looks, kind = P.model && P.model.metadata && P.model.metadata.glb || 'code', key = P.horseKey + '|' + kind;
    if (key === FPH.key && FPH.hr) return;
    P.disposeHorseFp(); FPH.key = key;
    FPH.hr = P.horseKey === 'code' ? null : gl.vehicle('horse', P.horseKey);
    if (FPH.hr && !FPH.hr.metadata.parts.neck) { FPH.hr.dispose(false, false); FPH.hr = null; }   // 最遠の GLB は 1 つのメッシュ（首が無い）。コードの首にする
    const code = !FPH.hr; FPH.code = code;
    if (code) FPH.hr = MZ.models.horse();
    const hr = FPH.hr, neck = hr.metadata.parts.neck;
    hr.getChildren().forEach(c => { if (c !== neck) c.setEnabled(false); });
    hr.setEnabled(true); neck.setEnabled(true); hr.parent = P.horseFp; hr.position.set(0, -FPH.eyeUp - hr.metadata.marks.saddle.y - 0.03, -hr.metadata.marks.saddle.z - 0.04);
    fpMesh(hr);
    if (MZ.gfx.post && MZ.gfx.post.removeCaster) hr.getChildMeshes().forEach(m => MZ.gfx.post.removeCaster(m));   // 影は落とさない（カメラの子。本当の馬の影は三人称だけ）
    /* はみ（口）の位置：首の節からの位置（GLB は口の先の少し手前、コードの形は鼻の先の下） */
    FPH.bits = [-1, 1].map(sg => { const n = new B.TransformNode('fpBit', MZ.world.scene); n.parent = neck; n.position.set(sg * 0.085, code ? 0.44 : -0.01, code ? 0.88 : 0.875); return n; });
    FPH.arms = gl.fpArms(kind); FPH.arms.parent = P.horseFp; fpMesh(FPH.arms);
    const pa = FPH.arms.metadata.parts;
    [pa.armL, pa.armR].forEach(a => { a.metadata = { sg: a.position.x > 0 ? 1 : -1 }; });   // 腕のメッシュのある側（右が +x）
    FPH.side = [pa.armL, pa.armR].sort((a, b) => a.metadata.sg - b.metadata.sg);   // 左（−x）・右（+x）の順
    FPH.grips = FPH.side.map(a => { const n = new B.TransformNode('fpGrip', MZ.world.scene); n.parent = a; const h = handOf(a); n.position.set(h.x, h.y, h.z); return n; });
    if (!P.reinMat) { const m = P.reinMat = new B.StandardMaterial('reinMat', MZ.world.scene); m.diffuseColor = new B.Color3(0.2, 0.11, 0.06); m.emissiveColor = new B.Color3(0.26, 0.15, 0.08); m.specularColor = new B.Color3(0, 0, 0); }
    FPH.reins = [0, 1].map(i => { const c = B.MeshBuilder.CreateCylinder('fpRein' + i, { height: 1, diameter: 0.011, tessellation: 5 }, MZ.world.scene); c.material = P.reinMat; c.parent = P.horseFp; c.rotationQuaternion = new B.Quaternion(); c.renderingGroupId = 1; c.isPickable = false; c.alwaysSelectAsActiveMesh = true; return c; });
  };
  const FV = { up: new B.Vector3(0, 1, 0), a: new B.Vector3(), b: new B.Vector3(), d: new B.Vector3(), ax: new B.Vector3(), inv: new B.Matrix() };
  /* 腕（肩の節 arm。メッシュは下へのび、手は少し外へ開いている）の「手の中心」を、目標 H に合わせる。t は肩から手への向き（単位ベクトル）。肩の位置・回転 x・z を決める（伸び縮みは 1）。
     手の中心 a は、メッシュの下から 12cm の頂点の平均（節からの位置。キャッシュする）。z まわり → x まわりの順に回す（Babylon の rotation）：z で x 成分を t.x に合わせ、x で y・z を t に合わせる */
  const handOf = arm => {
    if (arm.handC) return arm.handC;
    let ymin = 1e9; const ms = arm.getChildMeshes(), data = ms.map(m => { const v = m.getVerticesData('position'); if (v) for (let i = 1; i < v.length; i += 3) ymin = Math.min(ymin, v[i] + m.position.y); return v; });
    let n = 0, x = 0, y = 0, z = 0;
    ms.forEach((m, k) => { const v = data[k]; if (v) for (let i = 0; i < v.length; i += 3) if (v[i + 1] + m.position.y < ymin + 0.12) { x += v[i] + m.position.x; y += v[i + 1] + m.position.y; z += v[i + 2] + m.position.z; n++; } });
    return (arm.handC = n ? { x: x / n, y: y / n, z: z / n } : { x: 0, y: -0.6, z: 0 });
  };
  P.aimArm = function (arm, hx, hy, hz, tx, ty, tz, sc) {
    sc = sc || 1;
    const h0 = handOf(arm), a = { x: h0.x * sc, y: h0.y * sc, z: h0.z * sc }, A = Math.hypot(a.x, a.y, a.z), rr = Math.hypot(a.x, a.y), ph = Math.atan2(a.y, a.x);
    let tz_ = Math.acos(Math.max(-1, Math.min(1, A * tx / rr))) - ph, t2 = -Math.acos(Math.max(-1, Math.min(1, A * tx / rr))) - ph;
    const wrap = v => { while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
    tz_ = wrap(tz_); t2 = wrap(t2); const bz = Math.abs(tz_) < Math.abs(t2) ? tz_ : t2, cz = Math.cos(bz), sz = Math.sin(bz);
    const uy = a.x * sz + a.y * cz, uz = a.z, bx = Math.atan2(tz, ty) - Math.atan2(uz, uy);
    arm.rotation.set(bx, 0, bz); arm.scaling.setAll(sc);
    arm.position.set(hx - A * tx, hy - A * ty, hz - A * tz);
  };
  P.layoutHorse = function () {
    const e = MZ.world.engine, cam = MZ.world.camera;
    if (!e || !cam) return;
    buildHorseFp();
    const asp = e.getRenderWidth() / Math.max(1, e.getRenderHeight()), th = Math.tan(cam.fov / 2), hz = 0.62;
    const mv = P.horseVd > 0.25, bob = mv ? Math.sin(P.horsePh * (P.horseVd >= 6 ? 1 : 2)) * 0.008 : Math.sin(P.horseT * 1.3) * 0.002;
    MZ.horsePose(FPH.hr, P.horsePh, P.horseVd, P.horseT);
    const tight = MZ.touch;   // スマホは、右下に丸いボタンが並ぶので、首も手も画面の中央へ寄せて小さくする（首のゆれも小さく）
    const nk = FPH.hr.metadata.parts.neck; nk.scaling.setAll(tight ? (asp < 1 ? 0.62 : 0.75) : 1); if (tight) nk.rotation.y *= 0.4;
    const eu = (asp < 1 ? (tight ? 0.32 : 0.3) : (tight ? 0.19 : 0.3)) + (FPH.code ? 0.06 : 0);   // 目の高さ（鞍から。小さいほど首が画面の上に出る）。コードの首は耳が 6cm 高いので下げる
    const rx = 0.45, N = nk.position, c = Math.cos(rx), sn = Math.sin(rx);   // 首の根もとを軸に、前を下へ傾ける（上から見下ろす角度）
    FPH.hr.rotation.x = rx;
    FPH.hr.position.set(0, -eu - FPH.hr.metadata.marks.saddle.y - 0.03 + N.y - (N.y * c - N.z * sn), -FPH.hr.metadata.marks.saddle.z - 0.04 + N.z - (N.y * sn + N.z * c));
    const W = 2 * th * hz * asp, hx = W * (asp < 1 ? (tight ? 0.14 : 0.18) : (tight ? 0.06 : 0.17)), sc = 0.9 * W, hy = -th * hz * 0.86 + bob;   // 手：中央から画面の幅の ±17%（縦持ちは ±18%）・上から約 93%。こぶしは幅の 7〜8% ほど
    FPH.hands = FPH.hands || [{}, {}];
    FPH.side.forEach((arm, i) => {
      const sg = arm.metadata.sg;
      P.aimArm(arm, sg * hx, hy, hz, 0, 0.862, 0.507, sc);   // 腕は画面の外の下・うしろから来る（肩→手の向き。手とすこしの手首だけが見える）
      FPH.hands[i].x = sg * hx; FPH.hands[i].y = hy; FPH.hands[i].z = hz;
    });
    /* 手綱：はみ → 手（カメラの子の座標。首の節が動くので毎フレーム） */
    P.horseFp.computeWorldMatrix(true); P.horseFp.getWorldMatrix().invertToRef(FV.inv);
    FPH.reins.forEach((c, i) => {
      FPH.bits[i].computeWorldMatrix(true);
      B.Vector3.TransformCoordinatesFromFloatsToRef(0, 0, 0, FPH.bits[i].getWorldMatrix(), FV.a); B.Vector3.TransformCoordinatesToRef(FV.a, FV.inv, FV.a);
      FPH.grips[i].computeWorldMatrix(true); B.Vector3.TransformCoordinatesFromFloatsToRef(0, 0, 0, FPH.grips[i].getWorldMatrix(), FV.b); B.Vector3.TransformCoordinatesToRef(FV.b, FV.inv, FV.b);
      FV.b.subtractToRef(FV.a, FV.d); const len = FV.d.length(); FV.d.scaleInPlace(1 / Math.max(len, 1e-4));
      c.position.set((FV.a.x + FV.b.x) / 2, (FV.a.y + FV.b.y) / 2, (FV.a.z + FV.b.z) / 2); c.scaling.y = len;
      B.Vector3.CrossToRef(FV.up, FV.d, FV.ax); const sn = FV.ax.length();
      if (sn < 1e-5) c.rotationQuaternion.set(0, 0, 0, 1); else { FV.ax.scaleInPlace(1 / sn); B.Quaternion.RotationAxisToRef(FV.ax, Math.atan2(sn, B.Vector3.Dot(FV.up, FV.d)), c.rotationQuaternion); }
    });
  };
  /* 一人称の自転車の手（β0.5.2）：GLB のハンドル（fpRoot）と同じ位置（ハンドルの真ん中が原点）に、主人公の腕（肩から手）2 本を、肩（乗った姿の肩の高さ）からグリップ gripL/R まで向けて置く。
     腕は bikeFp の子の別の節 P.bikeArms（fpRoot の子にはしない）。主人公の GLB の段（near・far・コードの形）が変わったら作り直す */
  const bikeArms = function () {
    const r = P.fpRoot, ba = P.bikeArms = P.bikeArms || { holder: null, root: null, key: '' };
    if (!r) { if (ba.root) { ba.root.dispose(false, false); ba.root = null; ba.key = ''; } return; }
    const kind = P.model && P.model.metadata && P.model.metadata.glb || 'code', key = P.bikeKey + '|' + kind;
    if (ba.key === key && ba.root && ba.tilt === BKH.tilt) return;
    if (ba.root) ba.root.dispose(false, false);
    if (!ba.holder) { ba.holder = new B.TransformNode('bikeFpArms', MZ.world.scene); ba.holder.parent = P.bikeFp; }
    const mk = r.metadata.marks, ar = ba.root = MZ.gfx.looks.fpArms(kind), pt = ar.metadata.parts;
    ba.key = key; ar.parent = ba.holder; ba.holder.position.set(-mk.bar.x, -mk.bar.y, -mk.bar.z);
    ar.getChildMeshes().forEach(m => { m.renderingGroupId = 1; m.receiveShadows = false; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; });
    /* 腕は、グリップから「画面の下の外・うしろ」（カメラの座標で (∓0.1, −0.55, −0.82)＝内側へ）へ向かって肩までのびる。bikeFp の傾き（BKH.tilt）を戻して、ハンドルの座標の向きにする */
    const ct = Math.cos(BKH.tilt), st = Math.sin(BKH.tilt);
    [pt.armL, pt.armR].forEach(arm => {
      const g = arm.position.x > 0 ? mk.gripR : mk.gripL, sg = g.x > 0 ? 1 : -1;
      const cx = -sg * 0.1, cy = -0.55, cz = -0.82, cl = Math.hypot(cx, cy, cz), bx = cx / cl, by = (cy * ct + cz * st) / cl, bz = (-cy * st + cz * ct) / cl;
      P.aimArm(arm, g.x, g.y, g.z, -bx, -by, -bz);
    });
    ba.tilt = BKH.tilt;
  };
  P.layoutBike = function () {
    const e = MZ.world.engine, cam = MZ.world.camera;
    if (!e || !cam) return;
    bikeArms();
    if (P.bikeArms && P.bikeArms.holder) P.bikeArms.holder.setEnabled(!!P.fpRoot);
    /* 走っているとき、ペダルの位相で左右へ小さくゆれる（1〜2°） */
    P.bikeFp.rotation.z = P.bikeV > 0.3 ? Math.sin(P.pedPh) * 0.03 : 0;
    const asp = e.getRenderWidth() / Math.max(1, e.getRenderHeight());
    if (Math.abs(asp - BKH.aspect) < 1e-3) return;
    BKH.aspect = asp;
    const th = Math.tan(cam.fov / 2) * 0.55, hw = th * asp;   // 手前 0.55m での画面の半分の高さ・幅
    P.bikeFp.scaling.setAll(Math.max(0.0473, Math.min(0.2365, (asp > 1.5 ? 0.31 : asp < 0.8 ? 0.34 : 0.38) * hw)) / BKH.half);   // 棒の半分の長さ（m）を画面の半幅の 38%（画面の幅の 19%）に。横長（縦横比 1.5 より上）は 31%・縦持ちは 34%（右の丸いボタンに手がかからない）。0.0473〜0.2365m の間（コードのハンドルは half 0.215＝今までの 0.22〜1.1 倍）
    P.bikeFp.position.set(0, -BKH.py * th, 0.55);
    P.bikeFp.rotation.x = BKH.tilt;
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

  const UG = () => !!(MZ.metro && MZ.metro.mode !== 'surface');   // 地下（駅のホーム・電車の中）にいる（β0.6.3）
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
    if (rd === 'car') {   // 自動車：前後（f）で進む・下がる、左右（r）でハンドル（斜めにしても長さを 1 にしない）
      let cf = 0, cr = 0;
      if (P.keys.KeyW || P.keys.ArrowUp) cf += 1; if (P.keys.KeyS || P.keys.ArrowDown) cf -= 1;
      if (P.keys.KeyD || P.keys.ArrowRight) cr += 1; if (P.keys.KeyA || P.keys.ArrowLeft) cr -= 1;
      cf = Math.max(-1, Math.min(1, cf - P.mv[1])); cr = Math.max(-1, Math.min(1, cr + P.mv[0]));
      P.carDrive(dt, cf, cr); P.bikeV = 0; P.horseV = 0;
    } else {
    const sp = rd === 'bike' ? (l > 0.05 ? (MZ.town.pavedAt(s.x, s.z) ? T.bikeRoad : T.bike) : 0)
      : rd === 'horse' ? (l > 0.05 ? (MZ.town.roadAt(s.x, s.z) ? T.horseRoad : T.horse) : 0)
      : (run ? T.run : T.walk) * Math.min(1, l > 0 ? Math.max(l, 0.35) : 0);
    P.moving = l > 0.05;
    P.bikeV = rd === 'bike' && P.moving ? sp : 0;
    P.horseV = rd === 'horse' && P.moving ? sp : 0;
    if (P.moving) {
      const [fx, fz] = fwd(), dx = (fx * f + fz * r) * sp * dt, dz = (fz * f - fx * r) * sp * dt;
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
      if (UG()) { if (MZ.metro.mode === 'platform') { s.x += dx; s.z += dz; } }   // 地下（β0.6.3）：地上の物にぶつからない。ホームの幅は metro.step がおさえる。電車の中は歩かない
      else for (let i = 0; i < n; i++) { const q = MZ.world.collide(s.x + dx / n, s.z + dz / n, T.radius); s.x = q[0]; s.z = q[1]; }
      P.running = !!run; P.walkPh += dt * (run ? 11 : 8);
    }
    }
    P.edgeT -= dt;
    /* くり返したたく */
    P.cool -= dt;
    if (P.onHwy || UG()) P.hitHeld = false;
    if (P.hitHeld && MZ.build.mode === 'none' && P.cool <= 0) { MZ.hit(); P.cool = T.hitCool; }
    P.aimT -= dt;
    if (P.aimT <= 0) { P.aimT = 0.1; P.updateAim(); }
  };

  /* ---------- カメラ・見た目（止まっていても毎フレーム） ---------- */
  P.updateCamera = function (dt) {
    const s = MZ.state.player, cam = MZ.world.camera;
    const ug = UG();
    const cp = Math.cos(s.pitch), f = P.camDir;
    f.set(Math.sin(s.yaw) * cp, -Math.sin(s.pitch), Math.cos(s.yaw) * cp);
    const by = P.baseY, drv0 = P.riding === 'car';
    cam.rotation.set(s.pitch + (drv0 && P.onHwy ? P.tilt : 0), s.yaw, 0);
    const eye = V.eye.set(s.x, T.eye + by, s.z);
    const third = s.view === 3 && !ug, drv = P.riding === 'car';
    if (!third && drv) {   // 一人称の運転：運転席の目（車の空ノード eye。右ハンドル）の位置から見る
      P.pickCar(false);
      const ce = P.car.metadata.marks.eye, w = P.carWorld(P.carHead, s.x, s.z, ce.x, ce.z);
      cam.position.set(w[0], ce.y + by, w[1]);
    } else if (!third) cam.position.copyFrom(eye);
    else {
      const vb = drv ? T.carView3 : T.view3.back, vu = drv ? T.view3.up + 0.4 : T.view3.up;
      const des = V.des.set(eye.x - f.x * vb, eye.y - f.y * vb + vu, eye.z - f.z * vb);
      const last = V.last.copyFrom(eye);
      for (let t = 0.05; t <= 1.0001; t += 0.05) {
        const q = B.Vector3.LerpToRef(eye, des, t, V.q);
        if (q.y < by + 0.3 || (!P.onHwy && q.y < 6 && MZ.world.solidAtPoint(q.x, q.z))) break;
        last.copyFrom(q);
      }
      cam.position.copyFrom(last);
    }
    if (MZ.metro && MZ.metro.map) {   // 地下の地図（β0.6.3）：真上から見おろす（地面は平らなので、ねらう点は主人公の足もと）
      cam.position.set(MZ.metro.mapX(), MZ.metro.MAP_H, MZ.metro.mapZ()); cam.rotation.set(Math.PI / 2 - 1e-4, s.yaw, 0); f.set(0, -1, 0);
    }
    P.camPos.copyFrom(cam.position);
    /* 主人公の姿（GLB が届いたら、画質に合うほうに替える） */
    const pm = MZ.gfx.looks.playerModel();
    if (pm !== P.model) { P.model.setEnabled(false); P.model = pm; }
    P.model.setEnabled(third);
    const rid = P.riding, bk = rid === 'bike', hs = rid === 'horse', cr = rid === 'car';
    P.updateCar(dt, third, cr);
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
      if (cr) {
        /* 自動車に座った姿：腰を運転席 seat（車の座標）の少し上にのせ、上半身は立てる。脚は前へ（太ももは少し膝を上げて・すねはペダルのほうへ。足が車の床より下へ出ない）、手は回したハンドルの握る位置 gripL/R へ向ける */
        const mk = P.car.metadata.marks, md = P.model.metadata, py = pt.legL.position.y, hip = -0.08;
        const w = P.carWorld(P.carHead, s.x, s.z, mk.seat.x, mk.seat.z);
        P.model.position.set(w[0], by + mk.seat.y + hip - py, w[1]); P.model.rotation.set(P.tilt, P.carHead, 0);
        /* 目標は主人公の根の座標（車の座標から腰の位置を引く）。足は腰の少し下・前（床）、手はハンドルの握る位置 */
        const rootY = mk.seat.y + hip - py, rootZ = mk.seat.z;
        if (md.body) md.body.position.y = 0;
        LEGS.forEach(nm => { const sg = pt[nm].position.x > 0 ? 1 : -1; limb(md, nm, sg * 0.13, py - 0.15, 0.62, sg * 0.1, 1, 0.3); });
        ARMS.forEach(nm => { const sg = pt[nm].position.x > 0 ? 1 : -1, g = sg > 0 ? P.carGrips[1] : P.carGrips[0]; limb(md, nm, g.x - mk.seat.x, g.y - rootY, g.z - rootZ, sg * 0.7, -1, -0.2); });
        P.rodeLast = true;
      } else if (hs) {
        /* 馬に乗った姿：馬の鞍 saddle の位置が主人公の足もと（s.x, s.z）。腰を鞍の少し上にのせ、上半身を horseLean だけ前へ傾ける。脚はあぶみ stirrupL/R、手は手綱 reinL/R へ向ける（自転車と同じやり方） */
        const hm = P.horseRide.metadata, mk = hm.marks, md = P.model.metadata;
        const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), py = pt.legL.position.y, L = P.horseLean, lc = Math.cos(L), ls = Math.sin(L);
        const rootY = mk.saddle.y + 0.03 - py * lc, rootZ = mk.saddle.z - py * ls;
        const hx = s.x - sy * mk.saddle.z, hz = s.z - cy * mk.saddle.z;
        P.horseRide.position.set(hx, 0, hz); P.horseRide.rotation.y = s.yaw;
        MZ.horsePose(P.horseRide, P.horsePh, P.horseVd, P.horseT);
        P.model.position.set(hx + sy * rootZ, rootY, hz + cy * rootZ); P.model.rotation.set(L, s.yaw, 0);
        /* 馬の座標の点 (x, y, z) を、傾けた上半身（主人公の根）の座標へ直して、手足の先を置く */
        const put = (nm, x, y, z, px, py_, pz) => { const dy = y - rootY, dz = z - rootZ; limb(md, nm, x, dy * lc + dz * ls, -dy * ls + dz * lc, px, py_ * lc + pz * ls, -py_ * ls + pz * lc); };
        const side = (a, b, part) => (a.x > 0) === (part.position.x > 0) ? a : b;   // 付け根と同じ側（x の符号）の印
        if (md.body) md.body.position.y = 0;
        /* 脚：足の裏をあぶみにのせ、ひざは前・外へ（馬の胴の外に出る）。腕：手を手綱へ、ひじは下・外へ */
        LEGS.forEach(nm => { const m = side(mk.stirrupR, mk.stirrupL, pt[nm]), sg = pt[nm].position.x > 0 ? 1 : -1; put(nm, m.x, m.y + HR.sole, m.z + HR.toe, sg * HR.out, 0.2, 1); });
        ARMS.forEach(nm => { const g = side(mk.reinR, mk.reinL, pt[nm]), sg = pt[nm].position.x > 0 ? 1 : -1; put(nm, g.x, g.y, g.z, sg * 0.45, -1, -0.5); });
        P.rodeLast = true;
      } else if (bk) {
        /* 乗った姿：腰（脚の付け根）を自転車の seat の少し上にのせ、上半身を LEAN だけ前へ傾ける。脚は左右で半周ずれたペダル（crank のまわりを回る pedalL/R）を、手は gripL/R を追う。
           脚・腕は 1 つの部品なので、向きと長さ（scaling.y）だけを、付け根から目標へ向けて決める（曲げは無い）。位置は自転車の座標（前が +z）で考えて、最後に向き yaw で回す */
        const bm = P.bike.metadata, mk = bm.marks, bp = bm.parts, md = P.model.metadata;
        P.wheelPh += P.bikeV / 0.34 * dt; P.pedPh += P.bikeV * 0.8 * dt;
        if (md.body) md.body.position.y = 0;
        const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), py = pt.legL.position.y, lc = Math.cos(BIKE_LEAN), ls = Math.sin(BIKE_LEAN);
        const rootY = mk.seat.y + BIKE_HIP - py * lc, rootZ = mk.seat.z - py * ls;
        const bx = s.x - sy * mk.seat.z, bz = s.z - cy * mk.seat.z;
        P.bike.position.set(bx, 0, bz); P.bike.rotation.y = s.yaw;
        P.model.position.set(bx + sy * rootZ, rootY, bz + cy * rootZ); P.model.rotation.set(BIKE_LEAN, s.yaw, 0);
        bp.wheelF.rotation.x = bp.wheelR.rotation.x = P.wheelPh; bp.crank.rotation.x = P.pedPh;
        /* 自転車の座標の点へ、手足の先を置く（ひざは前へ、ひじは下・外へ曲がる） */
        const put = (nm, x, y, z, px, py_, pz) => { const dy = y - rootY, dz = z - rootZ; limb(md, nm, x, dy * lc + dz * ls, -dy * ls + dz * lc, px, py_, pz); };
        const ca = Math.cos(P.pedPh), sa = Math.sin(P.pedPh);
        LEGS.forEach(nm => {
          const sg = pt[nm].position.x > 0 ? 1 : -1, rest = sg > 0 ? mk.pedalR : mk.pedalL, ry = rest.y - mk.crank.y, rz = rest.z - mk.crank.z;
          put(nm, rest.x, mk.crank.y + ry * ca - rz * sa + 0.02, mk.crank.z + ry * sa + rz * ca, sg * 0.12, 0.3, 1);
        });
        ARMS.forEach(nm => { const sg = pt[nm].position.x > 0 ? 1 : -1, g = sg > 0 ? mk.gripR : mk.gripL; put(nm, g.x, g.y, g.z, sg * 0.8, -1, -0.3); });
        P.rodeLast = true;
      } else {
        if (P.rodeLast) { P.rodeLast = false; P.model.rotation.x = 0; MZ.gfx.looks.straight(P.model.metadata); }
        P.model.position.set(s.x, 0, s.z); P.model.rotation.y = s.yaw;
        if (P.moving) MZ.gfx.looks.walkPose(P.model.metadata, P.walkPh, P.running ? 0.72 : 0.5, P.running ? 1 : 0); else MZ.gfx.looks.straight(P.model.metadata);
        if (P.swing > 0) { const sw = Math.sin(P.swing * Math.PI), fo = P.model.metadata.fores; pt.armR.rotation.x -= sw * 1.5; if (fo && fo.armR) fo.armR.rotation.x -= sw * 0.7; }   // 道具を振る
      }
    } else if (bk) {
      P.wheelPh += P.bikeV / 0.34 * dt; P.pedPh += P.bikeV * 0.8 * dt;
      if (P.fpRoot) P.fpRoot.metadata.parts.wheelF.rotation.x = P.wheelPh;
      P.layoutBike();
    } else if (hs) P.layoutHorse();
    else if (cr) P.layoutCar(P.carGrips);
    /* 一人称：手に持つ道具を振る（自転車に乗っている間は持たない） */
    const k = P.lastTool;
    ['axe', 'pick'].forEach(n => P.showHand(n, MZ.state.tools[n] | 0, !third && !rid && !ug && MZ.build.mode === 'none' && n === k && MZ.state.tools[n] > 0));
    if (P.swing > 0) P.swing = Math.max(0, P.swing - dt / 0.28);
    const h = P.hands[k].root, bob = P.moving ? Math.sin(P.walkPh) * 0.012 : 0;
    const sw = Math.sin(P.swing * Math.PI);   // 振るときは、頭が画面の中央へ来る弧
    P.layoutHand();
    h.rotation.x = 0.7 + sw * 0.9; h.rotation.z = P.HAND_RZ + sw * 0.5; h.position.x = HB.x - sw * 0.14 * Math.min(1, HB.aspect); h.position.y = HB.y + bob;
  };

  /* 降りている間の馬：いちばん番号の小さい厩舎の正面に、厩舎のほうを向いて立つ（首を少し振る）。馬を持っていて、厩舎が建っていて、馬に乗っていないときだけ出す。
     厩舎の探し直しは建物の一覧（Tn.all）が作り直されたときだけ */
  /* 車の根の置き方（毎フレーム）：乗っている間は s.x・s.z・P.carHead、降りている間は止めた場所（無ければ販売店の前。車を持っていなければ出さない）。ハンドル・車輪を合わせる */
  P.carGrips = [new B.Vector3(), new B.Vector3()];
  /* スマホの一人称：ハンドル（と握る手）を、画面の左寄りに小さく置く（右下の丸いボタンと重ならない。自転車のハンドルを小さくしたのと同じ考え）。
     目からハンドルまで約 0.6m の奥行きでの画面の幅 W から、縦持ちは中心を画面の 40%・半幅を 30%、横持ちは中心 34%・半幅 17% に（β0.6.0）。PC は実物の大きさ */
  const CV = { asp: 0, ws: 1, dx: 0, dy: 0 };
  P.carView = function () {
    const e = MZ.world.engine, cam = MZ.world.camera;
    if (!MZ.touch || !e || !cam) { CV.ws = 1; CV.dx = 0; CV.dy = 0; return CV; }
    const asp = e.getRenderWidth() / Math.max(1, e.getRenderHeight());
    if (Math.abs(asp - CV.asp) < 1e-3) return CV;
    CV.asp = asp;
    const H = 2 * Math.tan(cam.fov / 2) * 0.6, W = H * asp, fx = asp < 1 ? 0.40 : 0.28, fw = asp < 1 ? 0.30 : 0.15, fy = asp < 1 ? 1.03 : 0.95;   // fy：まっすぐ前を見たときの、ハンドルの中心の画面の高さ（上から）。縦持ちは下の端ぎりぎり（ボタンの列の下）
    CV.ws = Math.max(0.2, Math.min(1, fw * W / 0.38)); CV.dx = (fx - 0.5) * W; CV.dy = (0.5 - fy) * H + 0.28;
    return CV;
  };
  P.updateCar = function (dt, third, drv) {
    const s = MZ.state.player, sp = drv ? null : MZ.state.tools.car >= 1 ? P.carIdleSpot() : null;
    if (!drv && !sp) { if (P.car) P.car.setEnabled(false); P.disposeCarArms(); return; }
    P.pickCar(drv ? third : true);
    const r = P.car; r.setEnabled(true);
    if (drv) { r.position.set(s.x, P.baseY, s.z); r.rotation.set(P.tilt, P.carHead, 0); } else { r.position.set(sp.x, 0, sp.z); r.rotation.set(0, sp.yaw, 0); }
    const cv = drv && !third ? P.carView() : null;
    const g = P.poseCar(r, drv ? P.carSteer : 0, drv ? P.carWph : 0, drv ? P.carV : 0, cv ? cv.ws : 1, cv ? cv.dx : 0, cv ? cv.dy : 0);
    P.carGrips[0].copyFrom(g[0]); P.carGrips[1].copyFrom(g[1]);
    if (!drv || third) P.disposeCarArms();
    else if (P.carArms) P.carArms.setEnabled(true);
  };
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
    if (P.onHwy || UG()) { MZ.aim = null; return; }   // 高速道路の上では、地面の物をねらわない（β0.6.1）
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
    if (P.onHwy || UG()) return false;
    if (P.onHwy) return false;   // 高速道路の上では何もたたかない（β0.6.1）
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
      if (UG()) { MZ.metro.action(); return; }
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
      else if (e.code === 'KeyC') MZ.toggleCar();     // 自動車に乗る・降りる（持っているとき）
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
    hold($('#bCar'), () => MZ.toggleCar());
    hold($('#bRot'), () => MZ.rotate());
    hold($('#bCancel'), () => MZ.cancelBuild());
  };
})();

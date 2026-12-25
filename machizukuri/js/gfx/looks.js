/* 荒野開拓記（仮） — 描画の層：建物・人・道具の見た目の受け皿
   - MZ.gfx.look(種類)    … { src: 'glb' | 'code', lod: [{ meshes, dist }] }。GLB があれば GLB、無い・読めないときは MZ.getModel（今のコードの形）。
   - MZ.gfx.put(種類, x, z, 回転) … 置いた物を返す。.dispose() で消える。建物は 3 段：近く用（主人公に近い nearMax 軒だけ。「近くの建物の係」nearTick が 0.5 秒に 1 回選ぶ）→ 遠く用 → 最遠（xfarDist m から）→ bldFar m で見えなくなる。切りかえは近くの建物の係が自分でする（Babylon の LOD は使わない）。
   - MZ.gfx.preview(種類) … 緑と赤の見本（遠く用の部品を複製して、見本の材質にする）。
   - MZ.gfx.people        … 住民の thin instance の入れ物（近い人だけ近く用）。
   モデルは 1 つずつ足せる：assets/models/ にファイルを置き、assets.js の MANIFEST と BUILD_MODELS に 1 行足すだけ（コードの側は何も変えない。
   BUILD_MODELS に 1 行足すと、その種類は GLB に切りかわる）。
   当たりは今までどおりマスの表（solid）。モデルに当たりの形は要らない。 */
(function () {
  const MZ = window.MZ, B = BABYLON, G = MZ.gfx, T = MZ.T, A = G.assets;
  const L = { glb: {}, chr: {}, tool: {}, pl: { near: null, far: null }, objs: new Set(), lodDone: new Map(), pv: null, pvKey: '', pvOk: null, pvBad: null, key: 'low' };

  /* ---------- 見た目（look） ---------- */
  function codeMesh(key) { return MZ.getModel((G.BUILD_MODELS[key] || {}).variantOf || key); }
  /* 種類 → { src, key, base, xfar, near }。
     base ＝ いつも置く物（高・中は遠く用、低は最遠。GLB が無い・読めないときはコードの形）。xfar ＝ base に LOD でつなぐ最遠（遠く用と別の物があるときだけ）。
     near ＝ 近くの建物の係が置く近く用（低・GLB 無しは null） */
  function look(key) {
    const g = L.glb[key] || {}, q = G.Q[L.key], has = a => !!(a && a.length);
    const sep = !!((G.BUILD_MODELS[key] || {}).xfar && G.BUILD_MODELS[key].xfar !== G.BUILD_MODELS[key].far), gx = sep ? g.xfar : g.far;
    let base = null, xfar = null;
    if (L.key === 'low') base = has(gx) ? gx : null;
    else {
      base = has(g.far) ? g.far : (has(gx) ? gx : null);
      if (base && sep && has(gx) && gx !== base) xfar = gx;
    }
    const near = (L.key !== 'low' && q.nearMax > 0 && has(g.near) && q.models.indexOf('buildings') >= 0) ? g.near : null;
    if (!base) return { src: 'code', key, base: [codeMesh(key)], xfar: null, near: null };
    return { src: 'glb', key, base, xfar, near };
  }
  /* 近く用に切りかえる距離（m）。予算で縮めた分（G.dyn.houseCut）だけ近くなる。BUILD_MODELS の lod（大きい建物）は、その分だけ縮める */
  function nearDist(key) {
    const q = G.Q[L.key], cut = G.dyn ? G.dyn.houseCut : 0, d = (G.BUILD_MODELS[key] || {}).lod || 0;
    return Math.max(q.houseNear - cut, d ? d - cut : 0);
  }
  /* 足もとの高さを確かめる（y の最小が 0 からずれていたら直す。開発中だけ console.warn） */
  function fixFoot(meshes, key, fix) {
    let ymin = Infinity;
    meshes.forEach(m => { m.refreshBoundingInfo(); ymin = Math.min(ymin, m.getBoundingInfo().boundingBox.minimum.y); });
    if (fix && fix.yaw) meshes.forEach(m => { m.bakeTransformIntoVertices(B.Matrix.RotationY(fix.yaw)); m.refreshBoundingInfo(); });
    if (isFinite(ymin) && Math.abs(ymin) > 0.03) {
      console.warn('[gfx] ' + key + ' の足もとが y=0 からずれていたので直した（' + ymin.toFixed(3) + 'm）');
      meshes.forEach(m => { m.bakeTransformIntoVertices(B.Matrix.Translation(0, -ymin, 0)); m.refreshBoundingInfo(); });
    }
  }
  /* 種類ごとに GLB を読む（読めなかったら何もしない＝コードの形のまま）。低は最遠だけ、高・中は近く用・遠く用・最遠 */
  function loadBuild(key) {
    const d = G.BUILD_MODELS[key];
    if (!d) return;
    if (d.town && !A.townOn()) return;   // 町の建物の GLB は、村になってから取りに行く
    if (d.city && !A.cityOn()) return;   // 都市の建物の GLB は、町になってから取りに行く
    if (d.metro && !A.metroOn()) return;   // 大都市の建物の GLB は、都市になってから取りに行く（β0.6.0 区切り 4）
    const g = L.glb[key] = L.glb[key] || { near: null, far: null, xfar: null };
    L.pend = L.pend || {};
    const low = L.key === 'low', todo = [];
    const one = (slot, name, caster, after) => {
      const pk = key + ':' + slot;
      if (g[slot] || !name || L.pend[pk]) return;
      L.pend[pk] = true;
      todo.push(A.model(name).then(m => { if (!d.hwy && !d.keepY) fixFoot(m, key, d.fix); else if (d.fix && d.fix.yaw) m.forEach(x => { x.bakeTransformIntoVertices(B.Matrix.RotationY(d.fix.yaw)); x.refreshBoundingInfo(); });   // 高速道路の部品は、上の面が y=6（足もとが y=0 ではない）ので足もとは調べない
         if (caster) m.forEach(x => { if (G.post) G.post.addCaster(x); }); g[slot] = m; if (after) after(); }).then(repose, () => { /* コードの形のまま。画質を変えたとき、読み直せるように印をもどす */ L.pend[pk] = false; }));
    };
    const sep = !!(d.xfar && d.xfar !== d.far);   // 最遠のファイルが遠く用と別にあるか（無ければ遠く用を最遠にも使う）
    if (!low) one('near', d.near, true, () => { if (L.key === 'low') releaseNear(); });
    if (!low || !sep) one('far', d.far, true);
    if (sep) one('xfar', d.xfar, true);
  }
  /* 町の建物の GLB を読みはじめる（村になったとき。assets.js の loadTown から） */
  function loadTown() { Object.keys(G.BUILD_MODELS).forEach(k => { if (G.BUILD_MODELS[k].town) loadBuild(k); }); loadVehicles(); }   // 馬・乗合馬車（β0.5.1。town: true の乗り物）もここから
  /* 都市の建物・バス・自転車の GLB を読みはじめる（町になったとき。assets.js の cityCheck から） */
  /* 大都市の組（自動車。β0.6.0）を読みはじめる（都市になったとき。assets.js の metroCheck から） */
  function loadMetro() { Object.keys(G.BUILD_MODELS).forEach(k => { if (G.BUILD_MODELS[k].metro) loadBuild(k); }); loadVehicles(); }   // 大都市の建物 8 種（β0.6.0 区切り 4）も
  function loadCity() { Object.keys(G.BUILD_MODELS).forEach(k => { if (G.BUILD_MODELS[k].city) loadBuild(k); }); loadVehicles(); }
  /* ---------- 乗り物（バス・自転車）：b_bus・b_bike の GLB ---------- */
  /* G.VEHICLE_MODELS の種類ごとに、近く用・遠く用・最遠の GLB を読む（画質：低は最遠か遠く用だけ）。A.model が焼いた頂点の前は −z なので、y まわりに 180° 回して前を +z にそろえる（コードの形と同じ）。
     動く部品（車輪・crank・bar）は、回す中心 marks（A.model が持つ）の節に複製を並べて、車輪・ペダルを回せるようにする（buildPlayer と同じやり方）。 */
  const VH = {};   // 種類 → { near, far, xfar }（読めた物の meshes の配列。_rot は回した印）
  const _vr = B.Matrix.RotationY(Math.PI);
  function loadVehicles() {
    Object.keys(G.VEHICLE_MODELS).forEach(key => {
      const d = G.VEHICLE_MODELS[key];
      if (d.metro ? !A.metroOn() : d.town ? !A.townOn() : !A.cityOn()) return;   // 町の組（馬・乗合馬車）は村から、都市の組（バス・自転車）は町から、大都市の組（自動車）は都市から
      if (d.noLow && L.key === 'low') return;           // 低は GLB を読まない（コードの形のまま）
      const g = VH[key] = VH[key] || {};
      L.pend = L.pend || {};
      [['near', d.near], ['far', d.far], ['xfar', d.xfar]].forEach(a => {
        const slot = a[0], name = a[1], pk = 'v:' + key + ':' + slot;
        if (!name || g[slot] || L.pend[pk]) return;
        if (slot === 'near' && L.key === 'low') return;
        if (slot === 'far' && L.key === 'low' && d.xfar) return;   // 低は最遠だけ（自転車は最遠が無いので遠く用）
        L.pend[pk] = true;
        A.model(name).then(ms => {
          if (!ms._rot) {
            ms._rot = true;
            ms.forEach(m => { m.bakeTransformIntoVertices(_vr); m.refreshBoundingInfo(); });
            Object.keys(ms.marks || {}).forEach(k => { const v = ms.marks[k]; v.x = -v.x; v.z = -v.z; });
          }
          ms.forEach(m => { if (G.post && slot === 'near') G.post.addCaster(m); });
          g[slot] = ms; vehChanged();
        }, () => { L.pend[pk] = false; });
      });
    });
  }
  /* 乗り物の GLB が届いた（画質を変えて片づけた）ときに、使う側（バス・自転車）へ知らせる */
  function vehChanged() { VH.ver = (VH.ver || 0) + 1; L.objs.forEach(o => { if (o.key === 'dealer') o.showCars(); }); if (G.bus && G.bus.relook) G.bus.relook(); if (MZ.player && MZ.player.relookBike) MZ.player.relookBike(); }
  /* 乗り物の根（TransformNode）。level（'near'|'far'|'xfar'）が読めていなければ null。
     根の metadata：parts（部品の節。車輪・crank・bar の名前 → TransformNode）、marks（根からの位置 seat・gripL/R・pedalL/R・crank・bar など。Vector3）、len（全長）、width（幅。部品の x の範囲）、wheelR（車輪の半径）、glb（level） */
  function vehicle(key, level) {
    const d = G.VEHICLE_MODELS[key], g = VH[key], ms = g && g[level];
    if (!d || !ms || !ms.length) return null;
    const root = new B.TransformNode(key + '_' + level, G.scene), parts = {}, marks = {};
    Object.keys(ms.marks || {}).forEach(k => { marks[k] = ms.marks[k].clone(); });
    const inPart = m => d.parts.find(p => m.name === p || m.name.indexOf(p + '_') === 0);
    ms.forEach((m, i) => {
      const pn = inPart(m);
      let holder = root;
      if (pn && marks[pn]) {
        holder = parts[pn];
        if (!holder) { holder = parts[pn] = new B.TransformNode(pn + '_' + level, G.scene); holder.parent = root; holder.position.copyFrom(marks[pn]); }
      }
      const c = m.clone(key + '_' + level + '_' + i, holder);
      c.setEnabled(true); c.isVisible = true; c.isPickable = false; c.receiveShadows = true;
      if (holder !== root) c.position.set(-marks[pn].x, -marks[pn].y, -marks[pn].z);
      else c.position.set(0, 0, 0);
      if (level === 'near' && G.post) G.post.addCaster(c);
    });
    /* 長さ・車輪の半径（バス）：メッシュの範囲から */
    let zmin = 1e9, zmax = -1e9, xmin = 1e9, xmax = -1e9, wr = 0; const wrs = {};
    ms.forEach(m => { const b = m.getBoundingInfo().boundingBox; zmin = Math.min(zmin, b.minimum.z); zmax = Math.max(zmax, b.maximum.z); xmin = Math.min(xmin, b.minimum.x); xmax = Math.max(xmax, b.maximum.x); if (inPart(m) && /^wheel/.test(inPart(m))) { const r = (b.maximum.y - b.minimum.y) / 2; wr = Math.max(wr, r); wrs[inPart(m)] = Math.max(wrs[inPart(m)] || 0, r); } });
    /* 車輪の半径：車軸の高さ（回す中心の y。地面に立っているので半径に等しい）があればそれ。無ければ範囲から（フランジの分だけ大きい） */
    Object.keys(wrs).forEach(k => { if (marks[k] && marks[k].y > 0.1) wrs[k] = marks[k].y; });
    wr = Object.keys(wrs).reduce((a, k) => Math.max(a, wrs[k]), 0);
    root.metadata = { parts, marks, len: zmax - zmin, width: xmax - xmin, wheelR: wr || 0.5, wheelRs: wrs, glb: level };
    root.setEnabled(false);
    return root;
  }
  /* 読めている level（想定の level から、近く用 → 遠く用 → 最遠の順に下りながら探す）。無ければ ''（コードの形） */
  function vehicleLevel(key, want) {
    const g = VH[key]; if (!g) return '';
    if (L.key === 'low' && (G.VEHICLE_MODELS[key] || {}).noLow) return '';
    const order = want === 'near' ? ['near', 'far', 'xfar'] : want === 'far' ? ['far', 'xfar'] : ['xfar', 'far'];
    for (const l of order) if (g[l] && g[l].length) return l;
    return '';
  }
  /* 低に下げたとき、乗り物の近く用を片づける */
  function releaseVehicles() {
    Object.keys(VH).forEach(k => { const g = VH[k]; if (g && g.near) { g.near.forEach(m => m.dispose(false, true)); g.near = null; const d = G.VEHICLE_MODELS[k]; if (d) { A.forget2(d.near); if (L.pend) L.pend['v:' + k + ':near'] = false; } } });
  }

  function apply(key) {
    L.key = key;
    Object.keys(G.BUILD_MODELS).forEach(loadBuild);
    loadVehicles();
    if (G.under && G.under.loadGlb && A.underOn && A.underOn()) G.under.loadGlb();   // 画質を変えたとき、ホーム・電車の GLB も（低はコードの形）
    applyChars();
    repose();
    if (L.key === 'low') releaseNear();
    if (G.people) G.people.refresh();
  }

  /* ---------- 置く（put） ---------- */
  /* 建物は 4 つの姿を、近くの建物の係（nearTick。0.5 秒に 1 回）が切りかえる：近く用（近い nearMax 軒）→ 遠く用（いつも置く）→ 最遠（xfarDist m から）→ 見えない（bldFar m から）。
     Babylon の LOD（addLODLevel）は使わない：インスタンスの LOD の先のメッシュが描かれなかったため（試験で確かめた）。切りかえは各インスタンスの有効・無効と、近く用・最遠のインスタンスを作る・片づけるで行う。 */
  /* 高速道路の部品と柱（β0.6.1）：見えなくなる距離は 2 倍（高・中。低は 1）、コードの形は影を落とす（高架の下が暗くなる） */
  const hwyKey = k => !!(MZ.BUILDS[k] && MZ.BUILDS[k].over) || k === 'hwypier' || k === 'hwypier2';
  const isGlbMesh = (key, m) => { const g = L.glb[key]; return !!g && ['near', 'far', 'xfar'].some(k => g[k] && g[k].indexOf(m) >= 0); };
  /* 見た目が何種類もある建物（BUILD_MODELS の variants。いまはバス停だけ）：置いたマスの位置で、どれにするかを決める（いつも同じ。保存はしない）。その種類の GLB がまだ無ければ、もとの種類 */
  function variant(key, x, z) {
    const vs = (G.BUILD_MODELS[key] || {}).variants; if (!vs) return key;
    const c = T.cell, k = Math.abs(Math.floor(x / c) * 7 + Math.floor(z / c) * 5) % (vs.length + 1), v = k ? vs[k - 1] : key;
    return v !== key && L.glb[v] && look(v).src === 'glb' ? v : key;
  }
  function put(key, x, z, ry, bid) {
    const obj = { key, lk: key, x, z, ry, bid, inst: [], near: [], xf: [], mode: 'far', nearOn: false, fx: null, smoke: null, farMul: (G.BUILD_MODELS[key] || {}).farMul || (hwyKey(key) ? 2 : 0) };
    const mk = (m, i, tag) => {
      m.receiveShadows = true;   // 影を受けるかは元のメッシュで決まる（インスタンスでは効かない）
      const inst = m.createInstance(key + tag + Math.round(x) + '_' + Math.round(z) + '_' + i);
      /* インスタンスは元のメッシュの rotationQuaternion を写して持つ（GLB の部品は単位の回転）。それがあると rotation.y が効かず、
         どの向きで建てても同じ向きになったので、ここで外す（元の回転は A.model で頂点に焼いてある） */
      const q = m.rotationQuaternion;
      if (q && Math.abs(q.w) < 0.9999) inst.rotationQuaternion = B.Quaternion.RotationAxis(B.Axis.Y, ry).multiply(q);
      else { inst.rotationQuaternion = null; inst.rotation.set(0, ry, 0); }
      inst.position.set(x, 0, z);
      const yk = (G.BUILD_MODELS[key] || {}).yk;   // 坂の柱：GLB の柱を縮めて置く（コードの形の柱は別の形なので縮めない）
      if (yk && isGlbMesh(key, m)) inst.scaling.y = yk;
      inst.isPickable = false;
      inst.freezeWorldMatrix();   // 動かない物なので、行列を固定する
      return inst;
    };
    const drop = a => { a.forEach(i => i.dispose()); a.length = 0; };
    /* 駅の入口・車両基地の近く用は、線の色の帯（材質 M_line）を、その線の色にした複製を使う（線に入っていない駅は灰色）。遠く用・最遠は焼き込みで、色は変わらない */
    const lineVar = m => {
      if ((key !== 'substation' && key !== 'metrodepot') || !G.under || !G.under.lineSrc || !MZ.metro) return m;
      const Mt = MZ.metro, li = key === 'substation' ? Mt.lineOfStation(bid) : Mt.lineOfDepot(bid);
      return G.under.lineSrc(m, li >= 0 && Mt.lines()[li] ? Mt.lines()[li].c : -1);
    };
    obj.reline = function () { if (obj.nearOn) { drop(obj.near); obj.nearOn = false; obj.setNear(true); } };
    obj.build = function () {
      drop(obj.inst); drop(obj.near); drop(obj.xf); obj.nearOn = false; obj.mode = 'far';
      obj.dropCars();
      if ((MZ.BUILDS[key] || {}).road) return;   // 道（土の道・石畳の道。road の欄がある建物）は、どの画質でもメッシュを置かず、地面のマスの表で描く
      obj.lk = variant(key, x, z);
      look(obj.lk).base.forEach((m, i) => { obj.inst.push(mk(m, i, '_')); if (hwyKey(key) && G.post && G.post.addCaster) G.post.addCaster(m); });
      L.nacc = 9;   // 近くの建物の係を、次のフレームで回す
      if (key === 'dealer' || key === 'metrodepot') obj.showCars();
    };
    /* いまの姿を、near・mode から決めて、有効・無効を直す */
    obj.show = function () {
      const nearV = obj.nearOn, xfarV = !nearV && obj.mode === 'xfar' && obj.xf.length > 0, farV = !nearV && !xfarV && obj.mode !== 'cull';
      obj.inst.forEach(i => i.setEnabled(farV)); obj.xf.forEach(i => i.setEnabled(xfarV)); obj.near.forEach(i => i.setEnabled(nearV));
      obj.cars.forEach(c => c.setEnabled(nearV || farV));   // 販売店の展示の車は、近く用・遠く用のとき（最遠・見えないでは出さない）
    };
    /* 自動車の販売店（GLB のとき）：空ノード show1・show2（展示台の上の地面）に、展示の車（b_car の遠く用か最遠。色は街の車の 5 色から 2 色）を置く。向きは前が建物の正面（−z＝道のほう）。
       コードの形の販売店は、車を自分で持っている。自動車の GLB が届いたとき（vehChanged）・建物を置き直したとき（build）に作り直す */
    obj.cars = [];
    obj.dropCars = function () { obj.cars.forEach(c => c.dispose(false, false)); obj.cars.length = 0; };
    /* 車両基地（GLB のとき）：外の 2 本の線路（空ノード rail_L・rail_R）に電車（b_train_car_far。短く縮めた 1 両）を止めて並べる。真ん中の線路はトンネルの口へ下りるので空ける
       （電車の高さ 3.6m は口の 2.5m に入らないので、電車を口へ出入りさせず、地上に止めたまま）。GLB は yaw=π で焼いてあるので、空ノードの位置も（x・z の符号を）回す */
    function depotTrains() {
      const U = G.under, ms = U && U.glb && U.glb.carFar, g = L.glb[key] || {}, mks = (g.near && g.near.marks) || (g.far && g.far.marks) || (g.xfar && g.xfar.marks) || {};
      if (!ms || !ms.length || look(key).src !== 'glb' || L.key === 'low') return;
      const TR = (G.BUILD_MODELS[key] || {}).trains || { z0: 4.8, k: 0.4 };
      ['rail_L', 'rail_R'].forEach(nm => {
        const m = mks[nm]; if (!m) return;
        B.Matrix.RotationYToRef(ry, _sm); B.Vector3.TransformCoordinatesToRef(new B.Vector3(-m.x, m.y, TR.z0), _sm, _cv);
        const root = new B.TransformNode('depotTrain', G.scene); root.position.set(x + _cv.x, m.y + 1.1, z + _cv.z); root.rotation.y = ry; root.scaling.z = TR.k;
        ms.forEach((mm, i) => { const c = mm.createInstance('dt' + i); c.parent = root; c.isPickable = false; c.alwaysSelectAsActiveMesh = true; });
        obj.cars.push(root);
      });
      obj.show();
    }
    obj.showCars = function () {
      obj.dropCars();
      if (key === 'metrodepot') { depotTrains(); return; }
      if (key !== 'dealer' || look(key).src !== 'glb') return;
      const g = L.glb[key] || {}, mks = (g.far && g.far.marks) || (g.near && g.near.marks) || (g.xfar && g.xfar.marks) || {}, lv = vehicleLevel('car', 'far');
      if (!lv || !G.makeCar) return;
      ['show1', 'show2'].forEach((nm, i) => {
        const m = mks[nm]; if (!m) return;
        const r = G.makeCar(lv, (G.CAR_COLORS || [])[[1, 3][i]] || '#C9C2A8');
        B.Matrix.RotationYToRef(ry, _sm); B.Vector3.TransformCoordinatesToRef(m, _sm, _cv);
        r.position.set(x + _cv.x, m.y, z + _cv.z); r.rotation.y = ry + Math.PI;   // 車の前は +z。建物の正面（−z）へ向ける
        r.getChildMeshes().forEach(c => { c.isPickable = false; c.receiveShadows = true; });
        obj.cars.push(r);
      });
      obj.show();
    };
    /* 近く用に切りかえる・もどす */
    obj.setNear = function (on) {
      if (on === obj.nearOn) return true;
      if (on) {
        const lk = look(obj.lk); if (!lk.near) return false;
        obj.near = lk.near.map((m, i) => mk(lineVar(m), i, '_n'));
      } else drop(obj.near);
      obj.nearOn = on; obj.show(); return true;
    };
    /* 遠く用・最遠・見えないを切りかえる（d は主人公からの距離） */
    obj.setMode = function (mode) {
      if (mode === obj.mode) return;
      if (mode === 'xfar' && !obj.xf.length) { const lk = look(obj.lk); if (!lk.xfar) mode = 'far'; else obj.xf = lk.xfar.map((m, i) => mk(m, i, '_x')); }
      obj.mode = mode; obj.show();
    };
    obj.dispose = function () {
      drop(obj.inst); drop(obj.near); drop(obj.xf); obj.nearOn = false; obj.dropCars();
      if (obj.fx) { G.fire.remove(obj.fx); obj.fx = null; }
      if (obj.smoke) { G.fire.removeSmoke(obj.smoke); obj.smoke = null; }
      L.objs.delete(obj);
    };
    obj.build();
    if (key === 'fire') obj.fx = G.fire.add(x, z);
    if ((MZ.BUILDS[key] || {}).smoke) obj.smoke = G.fire.addSmoke(obj);   // 煙を出す建物（smoke の欄。工房は動いているときだけ、人手の無い発電所はいつも。近い順に 4 つまで）
    L.objs.add(obj);
    return obj;
  }
  /* 画質・読み込みが変わったとき、置いた物を置き直す（ゲームの状態は触らない） */
  function repose() { L.objs.forEach(o => o.build()); if (G.ground && G.ground.hwyExtLook) G.ground.hwyExtLook(); }   // 柵の外へのびる高架（ground.js）の GLB も、届いたら差しかえる

  /* 近くの建物の係：0.5 秒に 1 回、(1) 主人公からの距離で 遠く用／最遠／見えない を決め（境は 3m の余裕をもたせる）、(2) 近く用の距離以内の建物を近い順に並べ、上位 nearMax 軒だけに近く用を置く（遠く用は隠す）。
     はずれた建物は近く用を片づけて遠く用にもどす。近く用を置くのは 1 回に 2 軒まで（ちらつき・かたまりを防ぐ）。上位 nearMax 軒、かつ近く用の三角形の合計が Q.nearTris 以下（β0.4.0）。force が true なら、数をかぎらず今すぐ（試験用） */
  const _cand = [];
  function nearTick(dt, force) {
    L.nacc += dt;
    if (!force && L.nacc < 0.5) return;
    L.nacc = 0;
    if (G.assets && (!G.assets.townAsked || !G.assets.cityAsked || !G.assets.metroAsked)) G.assets.townCheck();   // 村になっていたら、町の絵を読みはじめる（段階が上がったとき・つづきから・画質を変えたときは、そこからも呼ぶ）
    const q = G.Q[L.key], st = MZ.state && MZ.state.player;
    if (!st) return;
    const useNear = L.key !== 'low' && q.nearMax > 0;
    _cand.length = 0;
    L.objs.forEach(o => {
      if (!o.inst.length) return;
      const dx = o.x - st.x, dz = o.z - st.z, d2 = dx * dx + dz * dz, d = Math.sqrt(d2);
      const out = q.bldFar * (L.key !== 'low' && o.farMul ? o.farMul : 1) + (o.mode === 'cull' ? -3 : 0), xo = q.xfarDist + (o.mode === 'xfar' ? -3 : 0);
      o.setMode(d > out ? 'cull' : (q.xfarDist && d > xo) ? 'xfar' : 'far');
      const g = L.glb[o.lk];
      if (!useNear || !g || !g.near || o.mode === 'cull') { if (o.nearOn) o.setNear(false); return; }
      const nd = nearDist(o.key) + (o.nearOn ? 2 : 0);
      if (d2 <= nd * nd) { o.d2 = d2; _cand.push(o); }
      else if (o.nearOn) o.setNear(false);
    });
    _cand.sort((a, b) => a.d2 - b.d2);
    /* 近い順に、近く用の三角形の合計が q.nearTris に収まる（かつ nearMax 軒まで）所まで使う。入らない建物に当たったら、そこから先（遠い建物）は使わない */
    let sum = 0, cut = _cand.length;
    for (let i = 0; i < _cand.length; i++) {
      const t = nearTrisOf(_cand[i].lk);
      if (i >= q.nearMax || sum + t > q.nearTris) { cut = i; break; }
      sum += t;
    }
    for (let i = cut; i < _cand.length; i++) if (_cand[i].nearOn) _cand[i].setNear(false);
    L.nearSum = sum;
    let add = force ? 1e9 : 2;
    for (let i = 0; i < cut && add > 0; i++) if (!_cand[i].nearOn && _cand[i].setNear(true)) add--;
  }
  /* 種類ごとの近く用の三角形（読んだ近く用の GLB のメッシュの合計。種類ごとに 1 回数えて、そのメッシュの配列に持つ）。近く用が無い（コードの形・低）は 0 */
  function nearTrisOf(key) {
    const g = L.glb[key], ms = g && g.near;
    if (!ms) return 0;
    if (ms._tris == null) ms._tris = Math.round(ms.reduce((a, m) => a + m.getTotalIndices() / 3, 0));
    return ms._tris;
  }
  L.nacc = 0;
  /* 煙の出る位置（世界の座標）。GLB の空ノード smoke（近く用か遠く用）があればその位置、無ければ（コードの形も）既定の位置を、建物の向きで回して足す */
  const SMOKE0 = new B.Vector3(-1.48, 5.5, 0.3);   // 左手系（Babylon）に直した GLB の値（glTF の [1.48, 5.5, 0.3] は x が反対向きになる）。GLB が読めたらその空ノードの値を使う。コードの形の煙突も同じ位置
  /* 建物の表の smokeAt：[x, y, z] か、煙突が 2 本なら [[x, y, z], [x, y, z]]。どちらも Vector3 の配列にして持つ */
  const SMK = {}; Object.keys(MZ.BUILDS).forEach(k => { const a = MZ.BUILDS[k].smokeAt; if (a) SMK[k] = (Array.isArray(a[0]) ? a : [a]).map(v => new B.Vector3(v[0], v[1], v[2])); });
  const _sm = new B.Matrix(), _cv = new B.Vector3();
  /* which：0 が 1 本めの煙突（GLB の空ノード smoke）、1 が 2 本めの煙突（smoke2）。2 本めが無い建物は false（out は触らない） */
  function smokePos(obj, out, which) {
    which = which || 0;
    const g = L.glb[obj.key] || {}, nm = which ? 'smoke2' : 'smoke';
    const mk = (g.near && g.near.marks && g.near.marks[nm]) || (g.far && g.far.marks && g.far.marks[nm]) || (g.xfar && g.xfar.marks && g.xfar.marks[nm]) || (SMK[obj.key] && SMK[obj.key][which]) || (which ? null : SMOKE0);
    if (!mk) return false;
    B.Matrix.RotationYToRef(obj.ry, _sm);
    B.Vector3.TransformCoordinatesToRef(mk, _sm, out);
    out.x += obj.x; out.z += obj.z;
    return true;
  }
  /* その建物の煙突の数（1 か 2） */
  function smokeCount(obj) {
    const g = L.glb[obj.key] || {};
    return ((g.near && g.near.marks && g.near.marks.smoke2) || (g.far && g.far.marks && g.far.marks.smoke2) || (g.xfar && g.xfar.marks && g.xfar.marks.smoke2) || (SMK[obj.key] && SMK[obj.key].length > 1)) ? 2 : 1;
  }
  /* 近く用で描いている建物の数（試験・MZ.stats 用） */
  function nearCount() { let n = 0; L.objs.forEach(o => { if (o.nearOn) n++; }); return n; }

  /* ---------- 見本（preview：緑＝置ける、赤＝置けない） ---------- */
  function pvMat(name, hex) {
    const m = new B.StandardMaterial(name, G.scene), c = B.Color3.FromHexString(hex);
    m.diffuseColor = c; m.emissiveColor = c.scale(0.5); m.specularColor = new B.Color3(0, 0, 0); m.alpha = 0.55; m.backFaceCulling = false;
    return m;
  }
  /* 返すのは根（TransformNode）。position・rotation・scaling で動かし、setPreviewOk で緑と赤を切りかえる */
  function preview(key) {
    if (!L.pvOk) { L.pvOk = pvMat('pvOk', '#5FBF5F'); L.pvBad = pvMat('pvBad', '#D9534F'); }
    const root = new B.TransformNode('previewRoot', G.scene);
    root.metadata = { parts: [] };
    let srcs;
    if (MZ.BUILDS[key].road) {
      srcs = [codeMesh(key)];   // 道の見本は平たい板（2m。石畳は丸い石をのせた板）
    } else {
      srcs = look(key).base;   // いつも置く物（遠く用）の部品を複製
    }
    srcs.forEach((s, i) => {
      const c = s.clone(i === 0 ? 'preview' : 'preview' + i);
      c.parent = root; c.useVertexColors = false; c.isVisible = true; c.isPickable = false;
      c.setEnabled(true); c.alwaysSelectAsActiveMesh = true; c.renderingGroupId = 1;   // 手前の建物に隠れない
      c.receiveShadows = false; c.material = L.pvBad;
      root.metadata.parts.push(c);
    });
    return root;
  }
  function setPreviewOk(root, ok) {
    const m = ok ? L.pvOk : L.pvBad;
    root.metadata.parts.forEach(c => { c.material = m; });
  }

  /* ---------- 人（主人公・住民）：b_player・b_person_a〜c の GLB ---------- */
  /* 根の子が body・legL・legR・armL・armR。A.model は頂点を世界の位置に焼いてあるので、脚・腕を回す中心（股・肩）を表で持つ。
     L は Babylon で −x 側（コードの形と同じ）。x の符号は、読めたメッシュの位置から決める */
  const PIV = {
    player: { lx: 0.095, ly: 0.900, ax: 0.200, ay: 1.415, az: 0 },
    person_a: { lx: 0.094, ly: 0.926, ax: 0.197, ay: 1.455, az: 0 },
    person_b: { lx: 0.078, ly: 0.838, ax: 0.158, ay: 1.299, az: 0 },
    person_c: { lx: 0.096, ly: 0.869, ax: 0.203, ay: 1.360, az: 0.029 }
  };
  const PARTS = ['body', 'legL', 'legR', 'armL', 'armR'];
  const partOf = (ms, nm) => ms.find(m => m.name === nm || m.name.indexOf(nm + '_') === 0 || m.name.endsWith('_' + nm));
  /* 部品ごとの回す中心（Babylon の座標）。LR の符号は legL / armL のメッシュの中心 x から決める */
  function pivots(key, ms) {
    const d = PIV[key], l = partOf(ms, 'legL'), a = partOf(ms, 'armL');
    const sg = m => { if (!m) return -1; const b = m.getBoundingInfo().boundingBox; return (b.minimum.x + b.maximum.x) * 0.5 >= 0 ? 1 : -1; };
    const sl = sg(l), sa = sg(a);
    return {
      body: null,
      legL: new B.Vector3(sl * d.lx, d.ly, 0), legR: new B.Vector3(-sl * d.lx, d.ly, 0),
      armL: new B.Vector3(sa * d.ax, d.ay, d.az), armR: new B.Vector3(-sa * d.ax, d.ay, d.az)
    };
  }
  function loadChar(key, tier) {
    const g = L.chr[key] = L.chr[key] || { near: null, far: null };
    L.pend = L.pend || {};
    if (tier === 'near' && !g.near && L.key !== 'low' && !L.pend[key + ':n']) {
      L.pend[key + ':n'] = true;
      A.model('b_' + key).then(ms => { ms.forEach(m => { if (G.post) G.post.addCaster(m); }); g.near = ms; g.piv = pivots(key, ms); onChars(); if (L.key === 'low') releaseNear(); }, () => { L.pend[key + ':n'] = false; });
    }
    if (tier === 'far' && !g.far && !L.pend[key + ':f']) {
      L.pend[key + ':f'] = true;
      A.model('b_' + key + '_far').then(ms => { g.far = ms; g.farPiv = pivots(key, ms); onChars(); }, () => { L.pend[key + ':f'] = false; });
    }
  }
  function onChars() { peopleRefresh(); if (G.looks && G.looks.onPlayer) G.looks.onPlayer(); if (L.drvMissing) { L.drvMissing = false; vehChanged(); } }   // 御者が間に合わなかった馬車は、人が届いたら作り直す

  /* 主人公の根：GLB の部品を複製して、足もとの根（TransformNode）の下に並べる。metadata.parts に legL・legR・armL・armR（コードの形と同じ） */
  function buildPlayer(kind) { return buildChar('player', kind); }
  /* key：'player'・'person_a' など（L.chr の名前）。乗合馬車の御者（sitter）も同じ作り方 */
  function buildChar(key, kind, armsOnly) {
    const g = L.chr[key], ms = g && g[kind];
    if (!ms || !ms.length) return null;
    const pv = kind === 'near' ? g.piv : g.farPiv, tag = kind === 'near' ? 'n' : 'f';
    const root = new B.TransformNode(key + '_' + tag, G.scene), parts = {}, clones = {};
    root.metadata = { parts, glb: kind, tools: {}, shins: {} };
    PARTS.forEach(nm => {
      if (armsOnly && nm !== 'armL' && nm !== 'armR') return;   // 一人称の腕だけ（馬・自転車に乗った手）
      const src = partOf(ms, nm); if (!src) return;
      let holder = root;
      if (pv[nm]) { holder = new B.TransformNode(nm + '_' + tag, G.scene); holder.parent = root; holder.position.copyFrom(pv[nm]); parts[nm] = holder; }
      const c = src.clone(key + '_' + nm + '_' + tag, holder);
      c.setEnabled(true); c.isVisible = true; c.isPickable = false; c.receiveShadows = true;
      if (pv[nm]) c.position.set(-pv[nm].x, -pv[nm].y, -pv[nm].z);
      if (kind === 'near' && G.post && !armsOnly) G.post.addCaster(c);
      clones[nm] = c;
    });
    if ((!armsOnly && (!parts.legL || !parts.legR)) || !parts.armL || !parts.armR) { root.dispose(false, false); return null; }
    /* 脚・腕の長さ（付け根から先まで。自転車に乗せるとき伸び縮みの基準にする） */
    const ln = nm => { const src = partOf(ms, nm); return src && pv[nm] ? pv[nm].y - src.getBoundingInfo().boundingBox.minimum.y : 0; };
    root.metadata.legLen = armsOnly ? 0.8 : (ln('legL') || 0.8); root.metadata.armLen = ln('armL') || 0.6;
    /* 主人公の脚は、膝（股から脚の長さの半分）で太もも・すねの 2 つに分ける（β0.5.2。馬に乗ったとき膝を曲げる）。すねは太ももの子（metadata.shins）。歩く・自転車では回転 0・伸び縮み 1 で 1 本に見える */
    if (key === 'player' && !armsOnly) ['legL', 'legR'].forEach(nm => { root.metadata.shins[nm] = splitLeg(parts[nm], clones[nm], root.metadata.legLen * 0.5, tag); });
    root.setEnabled(false);
    return root;
  }
  /* 脚のメッシュ c（holder の子。頂点は holder から見た位置 + c.position）を、holder の原点から kd 下で上下に分ける。三角形の重心の高さで分ける。下は新しい節 shin（holder の子。位置 (0, −kd, 0)）の下へ */
  function splitLeg(holder, c, kd, tag) {
    const pos = c.getVerticesData('position'), ind = c.getIndices(), oy = c.position.y, up = [], lo = [];
    c.makeGeometryUnique();
    for (let i = 0; i < ind.length; i += 3) {
      const a = ind[i], b = ind[i + 1], d = ind[i + 2], y = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[d * 3 + 1]) / 3 + oy;
      (y < -kd ? lo : up).push(a, b, d);
    }
    const shin = new B.TransformNode('shin_' + holder.name, G.scene); shin.parent = holder; shin.position.set(0, -kd, 0);
    const c2 = c.clone(c.name + '_shin', shin); c2.makeGeometryUnique();
    c.setIndices(up); c2.setIndices(lo);
    c2.position.set(c.position.x, c.position.y + kd, c.position.z);
    c.refreshBoundingInfo(); c2.refreshBoundingInfo();
    if (tag === 'n' && G.post) G.post.addCaster(c2);
    return shin;
  }
  /* 乗合馬車の御者（座った姿）：住民 a の部品から作る。level は馬車の姿（'near'・'far'・'xfar'）。near は近く用、それ以外は遠く用（無ければ読めているほう）。
     根の足もと（足の裏）が原点、metadata.hip が腰の高さ。脚は前へ、腕は少し前へ向けて座らせる。読めていなければ null（そのとき L.drvMissing を立て、人が届いたら馬車を作り直す） */
  function sitter(level) {
    const g = L.chr.person_a, kind = g && ((level === 'near' && g.near) ? 'near' : g.far ? 'far' : g.near ? 'near' : null);
    if (!kind) { L.drvMissing = true; return null; }
    const r = buildChar('person_a', kind); if (!r) { L.drvMissing = true; return null; }
    const pt = r.metadata.parts;
    pt.legL.rotation.x = pt.legR.rotation.x = -1.25; pt.armL.rotation.x = pt.armR.rotation.x = -0.75;
    r.metadata.hip = pt.legL.position.y;
    return r;
  }
  /* 一人称（馬・自転車に乗った手）用の腕だけの根。kind：'near'・'far'（主人公の GLB の段）。GLB が無いとき（kind が別）はコードの形から腕以外を消して返す。metadata.parts に armL・armR、metadata.armLen */
  function fpArms(kind) {
    if (kind === 'near' || kind === 'far') { const r = buildChar('player', kind, true); if (r) { r.setEnabled(true); return r; } }
    const r = MZ.models.player(), pt = r.metadata.parts;
    r.getChildren().forEach(c => { if (c !== pt.armL && c !== pt.armR) c.setEnabled(false); });
    r.metadata.armLen = 0.6; r.setEnabled(true);
    return r;
  }
  /* いまの画質で使う主人公の根。低は遠く用（無ければコードの形）、高・中は近く用 → 遠く用 → コードの形の順 */
  function playerModel() {
    if (L.key !== 'low') { if (!L.pl.near) L.pl.near = buildPlayer('near'); if (L.pl.near) return L.pl.near; }
    if (!L.pl.far) L.pl.far = buildPlayer('far');
    if (L.pl.far) return L.pl.far;
    return MZ.getModel('player');
  }

  /* ---------- 道具：b_tool_axe1〜3・b_tool_pick1〜3（近く用だけ。低はコードの形） ---------- */
  const TOOL_NAMES = ['axe', 'pick'];
  function loadTools() {
    if (L.key === 'low') return;
    TOOL_NAMES.forEach(n => [1, 2, 3].forEach(lv => {
      const k = n + lv;
      if (L.tool[k] || (L.pend && L.pend['t' + k])) return;
      L.pend = L.pend || {}; L.pend['t' + k] = true;
      A.model('b_tool_' + k).then(ms => { ms.forEach(m => { m.receiveShadows = false; }); L.tool[k] = ms; if (L.key === 'low') releaseNear(); }, () => { L.pend['t' + k] = false; });
    }));
  }
  /* 道具 1 本（段 lv）の複製を parent の下に作る。まだ読めていなければ null。複製は非表示で返す */
  function toolClones(name, lv, parent) {
    const ms = L.tool[name + lv]; if (!ms) return null;
    return ms.map((m, i) => { const c = m.clone('tool_' + name + lv + '_' + i, parent); c.setEnabled(false); c.isVisible = true; c.isPickable = false; return c; });
  }
  /* 主人公（三人称）の右手の道具。name='axe'|'pick'、lv=0 なら何も持たない */
  function holdTool(root, name, lv) {
    const md = root.metadata; if (!md || !md.parts || !md.glb) return;
    const arm = md.parts.armR, pose = md.glb === 'near' ? { y: -0.62, z: 0.06, rx: 1.0 } : null;
    if (!pose) return;
    const hk = name + lv + ':' + Object.keys(L.tool).length + ':' + Object.keys(md.tools).length;
    if (md.hk === hk) return;   // 持つ物・読み込みが変わったときだけ
    TOOL_NAMES.forEach(n => [1, 2, 3].forEach(l => {
      const k = n + l;
      if (!md.tools[k]) {
        const holder = new B.TransformNode('hold_' + k, G.scene); holder.parent = arm;
        holder.position.set(0, pose.y, pose.z); holder.rotation.x = pose.rx;
        const cl = toolClones(n, l, holder); if (!cl) return;
        md.tools[k] = { holder, cl };
      }
      const t = md.tools[k], on = n === name && l === lv;
      t.cl.forEach(c => c.setEnabled(on));
    }));
    md.hk = name + lv + ':' + Object.keys(L.tool).length + ':' + Object.keys(md.tools).length;
  }

  /* ---------- 住民 ---------- */
  /* 住民は種類ごとの thin instance。近い人（peopleNear m 以内）は近く用（部品ごと。脚と腕が振れる）、遠い人は遠く用（部品をまとめた 1 つ）、
     GLB が無いあいだはコードの形。groups は { meshes, bufs, n, parts, piv } の一覧。pick(v, d2) でその人の入れ物を返し、write(g, 行列, 振り) で書く */
  const PE = { groups: [], code: [], near: [], far: [] };
  function mkGroup(meshes, max, parts, piv) {
    const bufs = meshes.map(() => new Float32Array(max * 16));
    const g = { meshes, mesh: meshes[0], bufs, n: 0, parts, piv };
    meshes.forEach((m, i) => {
      m.thinInstanceSetBuffer('matrix', bufs[i], 16, false); m.thinInstanceCount = 0;
      m.setEnabled(true); m.isVisible = true; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.receiveShadows = true;
    });
    return g;
  }
  function peopleInit(max) {
    PE.max = max; PE.code = []; PE.near = [null, null, null]; PE.far = [null, null, null]; PE.groups = [];
    for (let v = 0; v < 4; v++) { const g = mkGroup([codeMesh('person' + v)], max); PE.code.push(g); PE.groups.push(g); }
    return PE.groups;
  }
  /* GLB の住民が届いたら入れ物を作る（3 種：a・b・c。4 色目はもう一度 a） */
  function peopleRefresh() {
    if (!PE.max) return;
    for (let k = 0; k < 3; k++) {
      const key = 'person_' + 'abc'[k], gl = L.chr[key];
      if (!gl) continue;
      if (gl.near && !PE.near[k] && L.key !== 'low') {
        const ms = PARTS.map(nm => partOf(gl.near, nm));
        if (ms.every(Boolean)) { const g = mkGroup(ms, PE.max, PARTS, gl.piv); PE.near[k] = g; PE.groups.push(g); }
      }
      if (gl.far && !PE.far[k]) {
        let ms = PARTS.map(nm => partOf(gl.far, nm)).filter(Boolean), merged = null;
        if (ms.length > 1) { try { merged = B.Mesh.MergeMeshes(ms, false, true, undefined, false, false); } catch (_) { merged = null; } }
        if (merged) { merged.name = key + '_farAll'; ms = [merged]; }
        if (ms.length) { const g = mkGroup(ms, PE.max, null, null); PE.far[k] = g; PE.groups.push(g); }
      }
    }
  }
  function peoplePick(v, d2) {
    const k = v % 3, n = PE.near[k], q = G.Q[L.key];
    if (n && q.peopleNear > 0 && d2 < q.peopleNear * q.peopleNear) return n;
    return PE.far[k] || PE.code[v];
  }
  const _tm = [new B.Matrix(), new B.Matrix(), new B.Matrix(), new B.Matrix()];
  /* 1 人書く。M は根の行列（足もと）。sw は脚の振り（ラジアン。0 で立ち）。腕は逆向きに脚の 0.8 倍 */
  function peopleWrite(g, M, sw, amp) {
    const i = g.n++;
    if (!g.parts) { for (let b = 0; b < g.bufs.length; b++) M.copyToArray(g.bufs[b], i * 16); return; }
    for (let b = 0; b < g.parts.length; b++) {
      const nm = g.parts[b], out = g.bufs[b];
      if (nm === 'body' || !sw) { M.copyToArray(out, i * 16); continue; }
      const p = g.piv[nm], a = (nm === 'legL' ? sw : nm === 'legR' ? -sw : nm === 'armL' ? -sw * 0.8 : sw * 0.8);
      B.Matrix.TranslationToRef(-p.x, -p.y, -p.z, _tm[0]);
      B.Matrix.RotationXToRef(a, _tm[1]);
      B.Matrix.TranslationToRef(p.x, p.y, p.z, _tm[2]);
      _tm[0].multiplyToRef(_tm[1], _tm[3]); _tm[3].multiplyToRef(_tm[2], _tm[1]); _tm[1].multiplyToRef(M, _tm[3]);
      _tm[3].copyToArray(out, i * 16);
    }
  }
  function peopleFlush() {
    PE.groups.forEach(g => g.meshes.forEach((m, b) => { m.thinInstanceCount = g.n; if (g.n) { m.thinInstanceBufferUpdated('matrix'); } }));
  }
  /* 脚の振りの大きさ（ラジアン）。スカートの女の人（b）は裾を突きぬけないよう小さめ */
  const SWING = [0.55, 0.3, 0.5];
  const swingOf = v => SWING[v % 3];

  /* 画質を「低」に下げたとき、使わない近く用の GLB（建物・人・道具・採れる物）を片づけてメモリを空ける。
     置いてある物は、先に repose で遠く用に置き直してある */
  function releaseNear() {
    if (MZ.player && MZ.player.releaseHands) MZ.player.releaseHands();
    const names = [], unlod = m => { while (m.getLODLevels().length) m.removeLODLevel(m.getLODLevels()[0].mesh); };   // 遠く用が次の元メッシュでも使えるよう、LOD の結びつきを外す
    Object.keys(L.glb).forEach(k => { const g = L.glb[k]; if (g.near) { g.near.forEach(m => { unlod(m); L.lodDone.delete(m); m.dispose(false, true); }); g.near = null; if (G.BUILD_MODELS[k]) names.push(G.BUILD_MODELS[k].near); if (L.pend) L.pend[k + ':near'] = false; } });
    L.objs.forEach(o => { if (o.nearOn) { o.near = []; o.nearOn = false; o.show(); } });
    releaseVehicles(); vehChanged();
    Object.keys(L.chr).forEach(k => { const g = L.chr[k]; if (g.near) { g.near.forEach(m => m.dispose(false, true)); g.near = null; names.push('b_' + k); if (L.pend) L.pend[k + ':n'] = false; } });
    Object.keys(L.tool).forEach(k => { L.tool[k].forEach(m => m.dispose(false, true)); names.push('b_tool_' + k); if (L.pend) L.pend['t' + k] = false; delete L.tool[k]; });
    if (L.pl.near) { L.pl.near.dispose(false, false); L.pl.near = null; }
    if (PE.near) PE.near.forEach((g, i) => { if (g) { const j = PE.groups.indexOf(g); if (j >= 0) PE.groups.splice(j, 1); PE.near[i] = null; } });
    names.forEach(n => A.forget2(n));
  }


  /* 画質を中 → 高に上げたとき、共通の写真（法線が 512 だった物）を使う近く用の建物を、高の写真で読み直す。
     新しい物が届いてから入れかえる（そのあいだは今の物のまま）。高 → 中はそのまま（高の写真のままで困らない） */
  function reloadBtex() {
    const users = G.BTEX_USERS || [];
    Object.keys(L.glb).forEach(k => {
      const g = L.glb[k], d = G.BUILD_MODELS[k];
      if (!g.near || !d || users.indexOf(d.near) < 0) return;
      A.forget2(d.near);
      A.model(d.near).then(m => {
        fixFoot(m, k, d.fix); m.forEach(x => { if (G.post) G.post.addCaster(x); });
        const old = g.near;
        old.forEach(x => { while (x.getLODLevels().length) x.removeLODLevel(x.getLODLevels()[0].mesh); L.lodDone.delete(x); });   // 遠く用との結びつきを先に外す
        g.near = m; repose();
        old.forEach(x => x.dispose(false, true));
      }, () => { /* 読めなければ今の物のまま */ });
    });
    /* 道具の写真は高でも中でも 512 で同じなので、読み直さない（手の道具がちらつくだけ） */
  }

  /* ---------- 読み込みの入口：画質が決まったとき・変わったとき ---------- */
  function applyChars() {
    ['player', 'person_a', 'person_b', 'person_c'].forEach(k => { loadChar(k, 'near'); loadChar(k, 'far'); });
    loadTools();
    peopleRefresh();
  }

  G.look = look; G.put = put; G.preview = preview; G.setPreviewOk = setPreviewOk; G.repose = repose;
  G.glbSlot = (key, slot) => { const a = L.glb[key] && L.glb[key][slot]; return a && a.length ? a : null; };   // 読めている GLB（近く用 near・遠く用 far・最遠 xfar）のメッシュ。無ければ null（ground.js の柵の外の高架が使う）
  /* 線が変わったとき、入口・車両基地の近く用の帯の色を直す。電車の GLB が届いたとき、車両基地の電車を置く */
  function relineAll() { L.objs.forEach(o => { if (o.key === 'substation' || o.key === 'metrodepot') o.reline(); }); }
  function trainsChanged() { L.objs.forEach(o => { if (o.key === 'metrodepot') o.showCars(); }); }
  G.looks = { relineAll, trainsChanged, apply, loadTown, loadCity, loadMetro, vehicle, vehicleLevel, sitter, vehicles: VH, loadVehicles, nearTrisOf, releaseNear, reloadBtex, state: L, loadBuild, nearTick, nearCount, nearDist, smokePos, smokeCount, playerModel, fpArms, holdTool, toolClones, onPlayer: null };
  G.people = { init: peopleInit, refresh: peopleRefresh, pick: peoplePick, write: peopleWrite, flush: peopleFlush, swing: swingOf, state: PE, get groups() { return PE.groups; } };
})();

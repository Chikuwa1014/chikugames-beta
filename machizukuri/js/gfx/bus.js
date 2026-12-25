/* 荒野開拓記（仮） — 描画の層：バス（見た目だけの乗り物。β0.5.0 区切り 3）
   - 大通りのつながりの表：大通り（wide の欄がある建物）の「部品」の中心を点、辺がとなりあう部品を線にして、道を建てた・こわしたとき（town.js が rebuild を呼ぶ）だけ作る。毎フレームは作らない。
   - バスは車庫（depot の欄）に面した大通りの部品から出て、部品の中心から中心へ T.busSpeed m/s で走る。車線は進む向きの左側（左側通行。部品の中心から T.busLane m。−が左）。
     交差点では種（T.seed とバスの番号と選んだ回数）から決まる乱数で向きを選び、行き止まりで折り返す。バス停（transit の欄）に面した部品で T.busStop 秒止まる。
     前 T.busGap m に主人公がいると止まる。主人公・住民とはぶつからない（通りぬける）。前に同じ向きのバスがいると、そのうしろで止まる。
   - バスの姿（β0.5.0 区切り 5）：GLB（b_bus・_far・_xfar。looks.js の vehicle）の近く用・遠く用・最遠を、バスごとに先に作らず必要になったときだけ作って切りかえる（0.5 秒に 1 回、主人公からの距離で）。GLB が無い・読めないときはコードの形。
   - 描く台数は min(画質の Q.buses（高 8・中 4・低 1）, 車庫の数 × buses)。バスの形は毎フレーム作らず、台数ぶんの入れ物を使い回す（有効・無効だけ切りかえる）。車輪（車軸の節）を回す。
   - 乗合馬車（β0.5.1。kinds.omnibus）：舗装道路（paved で wide でない道＝舗装道路 1 マス）のマスを点、となりのマスを辺にした表（rebuildOmni。道・厩舎・停留所を建てた・こわしたときだけ）。
     厩舎（horse の欄）に面した舗装道路のマスから出て、T.omniSpeed m/s で、マスの中心から中心へ（車線は中心）。停留所（horseStop の欄）の前のマスで T.omniStop 秒止まる。台数は min(画質の Q.omnis（高 4・中 2・低 1）, 厩舎の数 × omni)。
     バスとは別の「組」（fleet）で数える。バス用の関数をそのまま使い回す（組を引数に取る）。
   - 乗り物の種類は G.bus.kinds に登録する（bus・omnibus）：make() は根（TransformNode。前が +z、metadata.parts に車軸の節 axle…、metadata.len と wheelR）、speed() は m/s、len は全長。 */
(function () {
  const MZ = window.MZ, B = BABYLON, G = MZ.gfx, T = MZ.T, C = T.cell;
  const mkFleet = kind => ({ nodes: [], byId: {}, depots: [], buses: [], count: 0, kind, rebuilds: 0, acc: 0, lodAcc: 9 });
  const S = mkFleet('bus'), O = mkFleet('omnibus'), R = mkFleet('car'), HF = mkFleet('car');   // 組：バス（大通り）と乗合馬車（舗装道路）。S は今までどおり（試験が G.bus.state で見る）
  const FLEETS = [S, O, R, HF];   // HF＝高速を走る車（β0.6.1。高架の上・片側 2 車線・端の口から入る。表は rebuildHwy が Tn.hwy から作る）   // R＝街を走る車（β0.6.0。大通りの上・バス停で止まらない。前の車・バスで止まり carWait 秒で通りぬける）
  /* 組ごとの決まり：lane＝車線（部品の中心からの m）、stopSec＝停留所で止まる秒、q＝画質の表の台数の欄 */
  const lane = F => F === O ? 0 : T.busLane, stopSec = F => F === O ? T.omniStop : T.busStop;
  const qCount = (q, F) => F === O ? (q.omnis || 0) : F === R ? (q.cars || 0) : (q.buses || 0);
  const SALT = F => F === O ? 4999 : F === R ? 7777 : 0;   // 乗り物ごとの乱数の種のずらし

  /* 乗り物の種類（差しかえられる形）。make：根を作る、speed：速さ m/s、len：全長（前に主人公がいるかの測りに使う） */
  /* GLB のバスは幅 2.9m ほどで、大通りの車線（片側 2.25m）と歩道の縁にかかるので、横（x）だけ T.busWidth（2.5m）に縮める（車輪の回る向きは x 軸なので、縮めてもそのまま回る）。
     make(level)：level は 'near'|'far'|'xfar'|''（読めている GLB の姿。'' はコードの形）。len：GLB のバスの全長（コードの形は 8m。前の人・バスとの間の測りは長いほうに合わせる） */
  const kinds = {
    omnibus: { make: lv => (lv && makeOmnibusGlb(lv)) || MZ.models.omnibus(), level: want => G.looks.vehicleLevel('omnibus', want), speed: () => T.omniSpeed, len: 7.0, anim: (r, v, ph, t) => { const hs = r.metadata.horses; for (let i = 0; i < hs.length; i++) MZ.horsePose(hs[i], ph + i * 0.7, v, t + i * 1.9); } },
    /* 街の車（β0.6.0）：GLB の自動車（b_car）か、コードの形（M.car）。車体の色（材質 M_paint の albedoColor）は台の番号ごとの 5 色（b.idx）。make(level, b) の b は台 */
    car: { make: (lv, b) => makeCar(lv, CAR_COLORS[(b ? b.idx : 0) % CAR_COLORS.length]), level: want => G.looks.vehicleLevel('car', want), speed: () => T.carCity, len: 4.6 },
    bus: { make: lv => { const r = lv && G.looks.vehicle('bus', lv); if (r) { const w = r.metadata.width; if (w > T.busWidth) r.scaling.x = T.busWidth / w; return r; } return MZ.models.bus(); }, level: want => G.looks.vehicleLevel('bus', want), speed: () => T.busSpeed, len: 10.0 }
  };
  /* 乗合馬車の GLB（b_omnibus。根の子 body・wheelFL/FR/RL/RR と空ノード horseL/R・driver）。馬（b_horse。鞍 tack は隠す）を horseL/R の位置に 2 頭、御者（座った人）を driver の位置に置く。
     馬の姿は馬車の姿と同じ段（読めていなければ下りる。馬が全く無いときはコードの馬）。根の metadata.horses に馬の根（MZ.horsePose で脚を振る） */
  function makeOmnibusGlb(lv) {
    const r = G.looks.vehicle('omnibus', lv); if (!r) return null;
    const mk = r.metadata.marks, hl = G.looks.vehicleLevel('horse', lv), horses = [];
    ['horseL', 'horseR'].forEach(n => {
      const h = hl ? G.looks.vehicle('horse', hl) : MZ.models.horse(), at = mk[n];
      if (!h) return;
      ['tack', 'tackRide', 'tackRest', 'reinRest'].forEach(k => { if (h.metadata.parts[k]) h.metadata.parts[k].setEnabled(false); });
      h.parent = r; if (at) h.position.set(at.x, at.y, at.z);
      h.setEnabled(true); horses.push(h);
    });
    const d = G.looks.sitter(lv);
    if (d && mk.driver) { d.parent = r; d.position.set(mk.driver.x, mk.driver.y - d.metadata.hip + 0.04, mk.driver.z); d.setEnabled(true); }
    r.metadata.horses = horses;
    return r;
  }
  /* 自動車の色（5 色。同じ形で材質の色だけ変える） */
  const CAR_COLORS = ['#2F5E8E', '#C9C2A8', '#4E7A4A', '#8E3B35', '#6D7378'];
  G.CAR_COLORS = CAR_COLORS;
  const paintMats = {};   // 'level|hex' → 色を変えた塗装の材質（GLB の M_paint の複製。台をまたいで使い回す）
  /* 自動車の根（GLB なら材質の色を hex に。コードの形は M.car(hex)）。主人公の車（player.js）も使う */
  function makeCar(lv, hex) {
    const r = lv && G.looks.vehicle('car', lv);
    if (!r) return MZ.models.car(hex);
    r.getChildMeshes().forEach(m => {
      const mt = m.material; if (!mt || !/paint/i.test(mt.name)) return;
      const k = lv + '|' + hex + '|' + mt.name;
      if (!paintMats[k]) { const c = paintMats[k] = mt.clone(mt.name + '_' + hex); if ('albedoColor' in c) c.albedoColor = B.Color3.FromHexString(hex).toLinearSpace(); }
      m.material = paintMats[k];
    });
    return r;
  }
  G.makeCar = makeCar;
  /* 近く用で描くのは、主人公に近い NEAR_N 台だけ。ほかは遠く用、xfarDist m（高・中 45m）より先は最遠。低はいつも最遠。 */
  const NEAR_N = 2;

  /* 種から決まる乱数（0〜1 未満）。a・b・c は整数 */
  function hash3(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /* ---------- つながりの表 ---------- */
  /* F の表を作る。isNode(建物の表)：点にする部品、stopOf(建物の表)：その前の部品で止まる建物、depotOf(建物の表)：出る所になる建物（出せる台数を返す）。道を建てた・こわしたときだけ呼ぶ */
  function build(F, isNode, stopOf, depotOf) {
    if (!MZ.state || !MZ.town || !MZ.town.list) return;
    const Tn = MZ.town, W = MZ.world, D = MZ.BUILDS, list = Tn.list();
    F.rebuilds++;
    const oldIds = {}; F.buses.forEach(b => { oldIds[b.idx] = b; });
    const nodes = [], byId = {};
    list.forEach(b => {
      if (!isNode(D[b.t])) return;
      const c = Tn.center(b), g = Tn.gpos(b), n = { id: b.id, x: c[0], z: c[1], g, w: D[b.t].w, nb: [], stop: false };
      nodes.push(n); byId[b.id] = n;
    });
    /* 辺：4 つの辺のすぐ外のマスのうち、2 マス以上（1 マス幅の部品どうしは 1 マス）が同じ部品なら、その部品とつながる（中心から中心へ走れる所だけ） */
    const ownerAt = (gx, gz) => { const ci = MZ.ci(gx, gz); return ci < 0 ? 0 : W.owner[ci]; };
    nodes.forEach(n => {
      const cnt = {};
      for (let k = 0; k < n.w; k++) {
        [ownerAt(n.g[0] + n.w, n.g[1] + k), ownerAt(n.g[0] - 1, n.g[1] + k), ownerAt(n.g[0] + k, n.g[1] + n.w), ownerAt(n.g[0] + k, n.g[1] - 1)].forEach(id => { if (id && byId[id] && id !== n.id) cnt[id] = (cnt[id] || 0) + 1; });
      }
      Object.keys(cnt).forEach(id => { const m = byId[id]; if (cnt[id] >= Math.min(2, n.w, m.w) && n.nb.indexOf(m) < 0) { n.nb.push(m); if (m.nb.indexOf(n) < 0) m.nb.push(n); } });
    });
    /* 建物（b）のまわり 1 マスにある部品 */
    const ringNodes = b => {
      const w = D[b.t].w, g = Tn.gpos(b), out = [];
      for (let gz = g[1] - 1; gz <= g[1] + w; gz++) for (let gx = g[0] - 1; gx <= g[0] + w; gx++) {
        if (gx >= g[0] && gx < g[0] + w && gz >= g[1] && gz < g[1] + w) continue;
        if ((gx < g[0] || gx >= g[0] + w) && (gz < g[1] || gz >= g[1] + w)) continue;   // 角（斜め）は面していない
        const id = ownerAt(gx, gz), n = id && byId[id];
        if (n && out.indexOf(n) < 0) out.push(n);
      }
      return out;
    };
    const depots = [];
    list.forEach(b => {
      const d = D[b.t];
      if (stopOf(d)) ringNodes(b).forEach(n => { n.stop = true; });
      const k = depotOf(d);
      if (k != null) depots.push({ id: b.id, nodes: ringNodes(b), buses: k });
    });
    F.nodes = nodes; F.byId = byId; F.depots = depots;
    setCount(F, oldIds);
  }
  /* 大通りの表（バス）：大通り（wide）の部品、バス停（transit。乗合馬車の停留所 horseStop はのぞく）の前で止まる、車庫（depot） */
  function rebuild() { build(S, d => d.wide, d => d.transit && !d.horseStop, d => d.depot ? (d.buses || 4) : null); }
  /* 舗装道路の表（乗合馬車）：paved で wide でない道の部品、停留所（horseStop）の前で止まる、厩舎（horse。omni 台） */
  function rebuildOmni() { build(O, d => d.paved && !d.wide, d => d.horseStop, d => d.horse ? (d.omni || 1) : null); }
  /* 街の車の表：大通り（wide）の部品、止まる所は無い、出る所は立体駐車場（台数 carPerPark）と販売店（台数は数えない。出る所だけ） */
  function rebuildCar() { build(R, d => d.wide, () => false, d => d.parking ? T.carPerPark : d.car ? 0 : null); }

  /* 描く台数：画質の台数と、道に面した車庫・厩舎の台数の合計の小さいほう */
  function wantCount(F) {
    const q = G.Q[G.key] || G.Q.low;
    let cap = 0; F.depots.forEach(d => { if (d.nodes.length) cap += d.buses; });
    return Math.min(qCount(q, F), cap);
  }
  /* 台数を合わせる。残せるバス（いまの道の上にまだいる）は残し、残せないバスは車庫に面した部品から出し直す */
  function setCount(F, old) {
    const want = wantCount(F), usable = F.depots.filter(d => d.nodes.length);
    F.count = want;
    while (F.buses.length < want) {
      F.buses.push({ idx: F.buses.length, root: null, rootKey: '', roots: {}, axles: [], axleK: [], wr: 0.5, from: null, to: null, s: 0, v: 0, stopT: 0, waiting: false, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, hx: 0, hz: 1, n: 0, on: false, dep: 0, ph: 0, hph: 0 });
    }
    F.buses.forEach((b, i) => {
      const on = i < want && usable.length > 0;
      if (on) {
        /* いまの道にまだいるか（点が残っていて、いまも線でつながっている）。残っていなければ出し直す */
        const f = b.from && F.byId[b.from.id], t = b.to && F.byId[b.to.id];
        if (f && t && f.nb.indexOf(t) >= 0) { b.from = f; b.to = t; }
        else spawn(F, b, usable);
      }
      if (!b.root) pick(F, b, 'far');
      if (on !== b.on) { b.on = on; show(b); }
      else if (on && b.hold > 0 && b.root.isEnabled()) show(b);
    });
    F.lodAcc = 9;
  }
  /* 出す・隠す（出ているのは、使っていて、まだ出る時間が来ていない間でないとき） */
  function show(b) { if (b.root) b.root.setEnabled(b.on && !(b.hold > 0)); }
  /* バスの姿を want（'near'|'far'|'xfar'）に切りかえる。読めている姿に下りながら選び（無ければコードの形）、根は 1 度作ったら使い回す */
  function pick(F, b, want) {
    const kind = kinds[F.kind], lv = kind.level ? kind.level(want) : '', key = lv || 'code';
    if (b.root && b.rootKey === key) return;
    let r = b.roots[key];
    if (!r) { r = b.roots[key] = kind.make(lv, b); r.setEnabled(false); }
    if (b.root && b.root !== r) b.root.setEnabled(false);
    b.root = r; b.rootKey = key; b.wr = r.metadata.wheelR || 0.5;
    let pk = Object.keys(r.metadata.parts); const wrs = r.metadata.wheelRs || {};
    pk = pk.filter(k => k !== 'wheel' && k !== 'dash');   // 自動車のハンドル・計器盤は車輪ではない
    b.axles = pk.map(k => r.metadata.parts[k]);
    b.axleK = pk.map(k => { const q = wrs[k] ? b.wr / wrs[k] : 1; return Math.abs(q - 1) < 0.03 ? 1 : q; });   // 半径の小さい車輪（乗合馬車の前輪）は、同じ距離で多く回る
    show(b);
  }
  /* 主人公からの距離で姿を決める（0.5 秒に 1 回）。近い NEAR_N 台だけ近く用、xfarDist m より先は最遠、低はいつも最遠 */
  function lodTick(F) {
    if (!F) { lodTick(S); lodTick(O); lodTick(R); lodTick(HF); return; }
    const q = G.Q[G.key] || G.Q.low, p = MZ.state && MZ.state.player;
    if (!p) return;
    const xd = q.xfarDist, near = [];
    F.buses.forEach(b => { if (b.on) { b.d = Math.hypot(b.x - p.x, b.z - p.z); near.push(b); } });
    near.sort((a, c) => a.d - c.d);
    F.buses.forEach(b => {
      if (!b.on) return;
      let want = 'xfar';
      if (xd) { const lim = xd + (b.rootKey === 'far' || b.rootKey === 'near' ? 3 : 0); if (b.d <= lim) want = q.nearMax > 0 && near.indexOf(b) < NEAR_N ? 'near' : 'far'; }
      pick(F, b, want);
    });
  }
  /* GLB が届いた・片づけたとき：作った根を捨てて、姿を選び直す */
  function relook() {
    FLEETS.forEach(F => {
      F.buses.forEach(b => { Object.keys(b.roots).forEach(k => b.roots[k].dispose(false, false)); b.roots = {}; b.root = null; b.rootKey = ''; b.axles = []; b.axleK = []; });
      F.buses.forEach(b => { pick(F, b, 'far'); });
      F.lodAcc = 9;
    });
  }
  /* 車庫（番号は、バスの番号を使える車庫の数で割った余り）に面した部品から、決まった乱数で出す */
  function spawn(F, b, usable) {
    const dp = usable[b.idx % usable.length], cand = dp.nodes.filter(m => !m.stop), pool = cand.length ? cand : dp.nodes, nd = pool[Math.floor(hash3(T.seed, b.idx, SALT(F) + 999) * pool.length) % pool.length];   // 停留所の前の部品（止まる所）はさける
    b.from = nd; b.to = null; b.prev = null; b.s = 0; b.v = 0; b.stopT = 0; b.waiting = false; b.n = 0; b.dep = b.idx;
    b.hold = b.idx * 2.5; b.wait = 0;   // 同じ所から出るバスが重ならないよう、番号ぶん時間をずらして出す（出る所があくまで待つ）
    chooseNext(F, b, nd, null);
    b.x = nd.x; b.z = nd.z;
    const dx = b.to ? b.to.x - nd.x : 0, dz = b.to ? b.to.z - nd.z : 1, L = Math.hypot(dx, dz) || 1, ln = lane(F);
    b.hx = dx / L; b.hz = dz / L; b.yaw = Math.atan2(b.hx, b.hz); b.ox = b.hz * ln; b.oz = -b.hx * ln;
    place(b);
  }
  /* 点 nd にいるバスの次の行き先（来た点 prev 以外から、決まった乱数で。行き止まりは prev へ折り返す。つながりが無ければ止まったまま） */
  function chooseNext(F, b, nd, prev) {
    const c = nd.nb.filter(m => m !== prev);
    let nx = null;
    if (c.length) nx = c[c.length === 1 ? 0 : Math.floor(hash3(T.seed + SALT(F), b.idx, b.n++ + 1) * c.length) % c.length];
    else if (prev) nx = prev;
    b.from = nd; b.to = nx; b.s = 0;
    if (nx) { const dx = nx.x - nd.x, dz = nx.z - nd.z, L = Math.hypot(dx, dz) || 1; b.hx = dx / L; b.hz = dz / L; }
  }
  function place(b) {
    const f = b.from, t = b.to;
    if (!t) { b.x = f.x + b.ox; b.z = f.z + b.oz; return; }
    const dx = t.x - f.x, dz = t.z - f.z, L = Math.hypot(dx, dz) || 1, k = Math.min(b.s, L) / L;
    b.x = f.x + dx * k + b.ox; b.z = f.z + dz * k + b.oz;
  }

  /* ---------- 動かす ---------- */
  const ACC = 8, BRAKE = 14;
  function step(dt, F) {
    if (!F) { step(dt, S); step(dt, O); step(dt, R); stepH(dt); return; }
    if (F === HF) return stepH(dt);
    if (!F.count) return;
    const kind = kinds[F.kind], p = MZ.state && MZ.state.player, len = kind.len, sp = kind.speed(), ln = lane(F), buses = F.buses;
    for (let i = 0; i < buses.length; i++) {
      const b = buses[i]; if (!b.on) continue;
      if (b.hold > 0) {
        /* まだ出ていない：時間が来て、出る所に（長さのぶん）ほかのバスがいなければ出る */
        b.hold -= dt;
        if (b.hold <= 0) {
          let clear = true;
          for (let j = 0; j < buses.length; j++) { const o = buses[j]; if (o !== b && o.on && !(o.hold > 0) && Math.hypot(o.x - b.x, o.z - b.z) < len * 0.75) { clear = false; break; } }
          b.wait += 0.5;
          if (clear || b.wait > 12) show(b); else b.hold = 0.5;   // あかないときは 12 秒まで待って出る
        }
        continue;
      }
      let vt = sp;
      if (!b.to) vt = 0;
      if (b.waiting) { b.stopT -= dt; vt = 0; if (b.stopT <= 0) { b.waiting = false; chooseNext(F, b, b.from, b.prev || null); } }
      /* 前 T.busGap m に主人公がいると止まる（前の端から測る。横は車線ぶんの幅） */
      if (p && vt > 0) {
        const rx = p.x - b.x, rz = p.z - b.z, f = rx * b.hx + rz * b.hz, lat = rx * b.hz - rz * b.hx;
        if (f > 0 && f - len / 2 < T.busGap && Math.abs(lat) < 2.0) vt = 0;
        /* 同じ向きの前のバスの、うしろで止まる（番号の小さいほうが先に行く）。街の車は、前の車とバス（別の組）でも止まり、carWait 秒止まったら通りぬける（止まりっぱなしにしない） */
        let blocked = false;
        for (let g = 0; g < (F === R ? 2 : 1) && !blocked; g++) {
          const list = g === 0 ? buses : S.buses;
          for (let j = 0; j < list.length; j++) {
            const o = list[j]; if (o === b || !o.on || o.hold > 0) continue;
            const ox = o.x - b.x, oz = o.z - b.z, fo = ox * b.hx + oz * b.hz, la = ox * b.hz - oz * b.hx;
            if (b.hx * o.hx + b.hz * o.hz > 0.7 && Math.abs(la) < 1.6 && (fo > 0.05 || (fo > -0.05 && (g === 1 || o.idx < b.idx))) && fo < len + 2.5) { blocked = true; break; }
          }
        }
        if (F === R) {
          if (blocked) { b.blk = (b.blk || 0) + dt; if (b.blk <= T.carWait) vt = 0; } else b.blk = 0;
        } else if (blocked) vt = 0;
      }
      b.v += Math.max(-BRAKE * dt, Math.min(ACC * dt, vt - b.v));
      if (b.to) {
        b.s += b.v * dt;
        const L = Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z) || 1;
        if (b.s >= L) {
          /* 点に着いた：停留所の前の部品なら止まる（バス T.busStop 秒・乗合馬車 T.omniStop 秒）。そうでなければそのまま次の線へ */
          const nd = b.to, prev = b.from;
          b.from = nd; b.prev = prev; b.s = 0;
          if (nd.stop) { b.waiting = true; b.stopT = stopSec(F); b.v = 0; }
          else chooseNext(F, b, nd, prev);
        }
      }
      /* 向き・車線の寄り・位置・車輪 */
      const tx = b.hz * ln, tz = -b.hx * ln, k = Math.min(1, dt * 4);
      b.ox += (tx - b.ox) * k; b.oz += (tz - b.oz) * k;
      let dy = Math.atan2(b.hx, b.hz) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += dy * Math.min(1, dt * 6);
      place(b);
      b.ph += b.v * dt / (b.wr || 0.5);
      b.hph += b.v * dt * MZ.horseStride(b.v);
    }
  }

  /* ---------- 高速を走る車（β0.6.1。HF＝G.bus.hwy） ----------
     点は高架の部品（Tn.hwy.nodes。道すじの上の長さ s）、辺はつながり（links）。車線は片側 2 つ（進む向きの左がわ・中心から T.hwyLane1・T.hwyLane2）。速さ T.hwyCar。
     台数は min(Q.hwyCars, 端の口の数 × 8)（端の口が無ければ 0）。端の口の外 HWY_LEAD m から入ってくる。行き止まり（つながっていない口・坂の下）に着いたら消えて、別の端から入り直す。
     前の同じ車線の車・主人公の車（高架の上にいるとき）がいると止まる（ぶつからない）。 */
  const HWY_LEAD = 60, HWY_PER = 8;
  const hq = () => (G.Q[G.key] || G.Q.low).hwyCars || 0;
  function hwyWant() { const e = (MZ.town && MZ.town.hwy && MZ.town.hwy.edges) ? MZ.town.hwy.edges.length : 0; return e ? Math.min(hq(), e * HWY_PER) : 0; }
  function setCountH() {
    if (!MZ.state || !MZ.town || !MZ.town.hwy) return;
    const want = hwyWant();
    HF.count = want; HF.rebuilds++;
    while (HF.buses.length < want) HF.buses.push({ idx: HF.buses.length, root: null, rootKey: '', roots: {}, axles: [], axleK: [], wr: 0.5, x: 0, z: 0, y: 0, yaw: 0, pitch: 0, v: 0, on: false, hold: 0, ph: 0, hph: 0, nid: 0, pi: 0, ps: 0, dir: 1, s: 0, lane: 1, hx: 0, hz: 1, d: 0, blk: 0 });
    HF.buses.forEach((b, i) => {
      const on = i < want;
      if (on) spawnH(b);
      if (!b.root) pick(HF, b, 'far');
      b.on = on; show(b);
    });
    HF.lodAcc = 9;
  }
  /* 車 b を、部品 n の口 port から入れる（over：口から道すじの上へ入った長さ m。負なら口の外）。口から始まる（または終わる）道すじが 2 本あれば（分かれ道の幹）、車ごとに半々で選ぶ */
  function enterAt(b, n, port, over) {
    const ci = []; n.paths.forEach((pa, i) => { if (pa.from === port || pa.to === port) ci.push(i); });
    if (!ci.length) { b.on = false; return; }
    b.pk = (b.pk || 0) + 1;
    const pi = ci.length > 1 ? ci[hash3(T.seed, b.idx, b.pk * 7 + 3) < 0.5 ? 0 : 1] : ci[0], pa = n.paths[pi];
    b.nid = n.id; b.pi = pi;
    if (pa.from === port) { b.dir = 1; b.s = over; } else { b.dir = -1; b.s = pa.len - over; }
    b.ps = b.dir < 0 ? pa.len + 1 : -1;
  }
  /* 車 b を端の口から出し直す（出る時間を b.hold だけ待つ） */
  function spawnH(b, soon) {
    const es = MZ.town.hwy.edges; if (!es.length) { b.on = false; return; }
    const e = es[(b.idx + (b.respawn || 0)) % es.length];
    enterAt(b, e.node, e.port.idx, -HWY_LEAD); b.lane = 1 + (b.idx & 1); b.v = T.hwyCar * 0.9; b.blk = 0; b.joff = 0;
    b.hold = soon ? 1 + hash3(T.seed, b.idx, (b.respawn || 0) + 31) * 5 : b.idx * 1.3 + 0.1;
    b.respawn = (b.respawn || 0) + 1;
    placeH(b); b.yaw = Math.atan2(b.hx, b.hz); b.pitch = b.slope;
    if (b.root) show(b);
  }
  /* 車 b を、インターチェンジ n の入口の坂の下から出し直す（坂を下りて消えた分がここから入ってくる） */
  function spawnRamp(b, n) {
    b.nid = n.id; b.pi = n.entPath; b.dir = 1; b.s = 0; b.ps = -1; b.lane = 1 + (b.idx & 1); b.v = T.hwyCar * 0.5; b.blk = 0; b.joff = 0;
    b.hold = 1 + hash3(T.seed, b.idx, (b.respawn || 0) + 57) * 4; b.respawn = (b.respawn || 0) + 1;
    placeH(b); b.yaw = Math.atan2(b.hx, b.hz); b.pitch = b.slope;
    if (b.root) show(b);
  }
  const _sp = {};
  /* 道すじを乗りかえた（坂が本線へ合流・本線から坂へ）あと、乗りかえる前の位置 (px, pz) から飛ばないよう、横のずれ joff を持たせる（走った長さの 0.5 倍ずつ 0 へ。GLB の坂は本線の横を平行に走るので、道すじの横の位置が数 m ちがう） */
  function blendFrom(b, px, pz) {
    b.joff = 0; placeH(b);
    b.joff = Math.max(-9, Math.min(9, (px - b.x) * -b.hz + (pz - b.z) * b.hx));
  }
  function placeH(b) {
    const n = MZ.town.hwy.nodes[b.nid]; if (!n) return;
    const pa = n.paths[b.pi];
    const sp = MZ.HWY.sample(pa.pts, pa.cum, b.s, _sp), tx = sp.tx * b.dir, tz = sp.tz * b.dir, off = (b.lane === 1 ? T.hwyLane1 : T.hwyLane2) + (b.joff || 0);   // joff：道すじを乗りかえた所の横のずれ（だんだん 0 へ。下の blendFrom）
    b.x = sp.x - tz * off; b.z = sp.z + tx * off; b.y = sp.y; b.hx = tx; b.hz = tz; b.slope = -Math.atan(sp.dy * b.dir);
  }
  function stepH(dt) {
    if (!HF.count || !MZ.town.hwy) return;
    const hw = MZ.town.hwy, p = MZ.player, cars = HF.buses, len = kinds.car.len;
    for (let i = 0; i < cars.length; i++) {
      const b = cars[i]; if (!b.on) continue;
      if (b.hold > 0) {
        b.hold -= dt;
        if (b.hold <= 0) {   // 出る所の同じ車線に、出たばかりの車がいたら少し待つ（重ならない）
          const busy = cars.some(o => o !== b && o.on && o.hold <= 0 && o.lane === b.lane && o.nid === b.nid && o.pi === b.pi && o.dir === b.dir && Math.abs(o.s - b.s) < len + 6);
          if (busy) b.hold = 0.25; else show(b);
        }
        continue;
      }
      const n = hw.nodes[b.nid]; if (!n) { spawnH(b, true); continue; }
      let vt = T.hwyCar;
      for (let j = 0; j < cars.length && vt > 0; j++) {   // 同じ車線の前の車
        const o = cars[j]; if (o === b || !o.on || o.hold > 0) continue;
        const ox = o.x - b.x, oz = o.z - b.z, fo = ox * b.hx + oz * b.hz, la = ox * b.hz - oz * b.hx;
        if (b.hx * o.hx + b.hz * o.hz > 0.7 && Math.abs(la) < 1.6 && (fo > 0.05 || (fo > -0.05 && o.idx < b.idx)) && fo < len + 3 + b.v * b.v / (2 * BRAKE * 0.8)) vt = Math.min(vt, Math.max(0, o.v - 2));   // 前の車が遅いか止まっていれば、止まれる間隔で落とす（同じ速さなら走り続ける）
      }
      if (vt > 0 && p && p.onHwy) {   // 主人公の車が前にいても止まる
        const st = MZ.state.player, ox = st.x - b.x, oz = st.z - b.z, fo = ox * b.hx + oz * b.hz, la = ox * b.hz - oz * b.hx;
        if (b.hx * Math.sin(p.carHead) + b.hz * Math.cos(p.carHead) > 0.7 && Math.abs(la) < 1.6 && fo > 0.05 && fo < len + 3 + b.v * b.v / (2 * BRAKE * 0.8)) vt = Math.min(vt, Math.max(0, p.carV - 2));
      }
      b.v += Math.max(-BRAKE * dt, Math.min(ACC * dt, vt - b.v));
      b.s += b.dir * b.v * dt;
      /* 道すじの端をこえた：つながった部品へ（分かれ道の幹では半々で枝を選ぶ）。坂が本線へ合流する終わりは本線の道すじへ。端の口は柵の外へ HWY_LEAD m 出たら消える。行き止まり・坂の下は消えて出し直す */
      for (let g = 0; g < 3; g++) {
        const nn = hw.nodes[b.nid]; if (!nn) break;
        const pa = nn.paths[b.pi], over = b.dir > 0 ? b.s - pa.len : -b.s;
        if (over <= 0) break;
        const e = b.dir > 0 ? pa.to : pa.from;
        if (e < 0) { const px = b.x, pz = b.z; b.pi = pa.joins; b.s = pa.joinS + over; b.ps = -1; blendFrom(b, px, pz); continue; }   // 合流
        const l = nn.links[e], pt = nn.ports.find(q => q.idx === e);
        if (l && hw.nodes[l]) {
          const m = hw.nodes[l];
          enterAt(b, m, m.links.indexOf(nn.id), over);
          if (b.on === false) break;
        } else if (nn.edge[e] && pt.lv === 1) { if (over > HWY_LEAD) { spawnH(b, true); } break; }
        else if (pa.bottom && nn.entPath >= 0 && b.dir < 0) { spawnRamp(b, nn); break; }   // インターチェンジの坂を下りた：入口の坂の下から出し直す
        else { spawnH(b, true); break; }
      }
      {   // インターチェンジ：本線を F へ向かって走る車の 3 割は、坂（本線の進む向きの右がわ＝左車線の外がわ）へ下りる
        const nn = hw.nodes[b.nid];
        if (nn && nn.exitPath >= 0 && b.pi === 0 && b.dir < 0 && b.ps > nn.paths[0].len && b.s <= nn.paths[0].len) {
          b.xk = (b.xk || 0) + 1;
          if (hash3(T.seed, b.idx, b.xk * 13 + 5) < 0.3) { const rp = nn.paths[nn.exitPath], px = b.x, pz = b.z; b.pi = nn.exitPath; b.s = rp.len - (nn.paths[0].len - b.s); b.exits = (b.exits || 0) + 1; blendFrom(b, px, pz); }
        }
        b.ps = b.s;
      }
      if (b.joff) { const dj = Math.abs(b.v * dt) * 0.5; b.joff = Math.abs(b.joff) <= dj ? 0 : b.joff - Math.sign(b.joff) * dj; }
      placeH(b);
      let dy = Math.atan2(b.hx, b.hz) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += dy * Math.min(1, dt * 8); b.pitch += (b.slope - b.pitch) * Math.min(1, dt * 6);
      b.ph += b.v * dt / (b.wr || 0.5);
    }
  }
  function drawH() {
    for (let i = 0; i < HF.buses.length; i++) {
      const b = HF.buses[i]; if (!b.on || b.hold > 0 || !b.root) continue;
      b.root.position.set(b.x, b.y, b.z); b.root.rotation.set(b.pitch, b.yaw, 0);
      for (let a = 0; a < b.axles.length; a++) b.axles[a].rotation.x = b.ph * b.axleK[a];
    }
  }
  /* 高架のつながりの表を作り直したとき（Tn.refreshOver から。高架の部品を建てた・こわしたときだけ）：台数を合わせて、全部の車を出し直す */
  function rebuildHwy() { setCountH(); }
  const hwyStats = () => ({ count: HF.count, rebuilds: HF.rebuilds, entries: MZ.town.hwy ? MZ.town.hwy.edges.length : 0,
    cars: HF.buses.filter(b => b.on).map(b => ({ idx: b.idx, x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), v: +b.v.toFixed(2), lane: b.lane, dir: b.dir, nid: b.nid, pi: b.pi, s: +b.s.toFixed(1), hold: +b.hold.toFixed(1), hx: +b.hx.toFixed(2), hz: +b.hz.toFixed(2), enabled: !!(b.root && b.root.isEnabled()) })) });

  /* 描く物の位置を書く（毎フレーム。作らない） */
  function draw(F) {
    if (!F) { draw(S); draw(O); draw(R); drawH(); return; }
    if (F === HF) return drawH();
    const kind = kinds[F.kind], t = G.time || 0;
    for (let i = 0; i < F.buses.length; i++) {
      const b = F.buses[i]; if (!b.on || b.hold > 0) continue;
      b.root.position.set(b.x, 0, b.z); b.root.rotation.y = b.yaw;
      for (let a = 0; a < b.axles.length; a++) b.axles[a].rotation.x = b.ph * b.axleK[a];
      if (kind.anim) kind.anim(b.root, b.v, b.hph, t);
    }
  }
  /* メインループから：決まった絵を撮る間（MZ.timeFix）は世界の時間と同じく止める */
  function update(dt) {
    FLEETS.forEach(F => {
      if (!F.count) return;
      F.lodAcc += dt; if (F.lodAcc >= 0.5) { F.lodAcc = 0; lodTick(F); }
      if (MZ.timeFix == null) step(dt, F);
      draw(F);
    });
  }
  function apply() { if (MZ.state && MZ.town && MZ.town.list) FLEETS.forEach(F => { if (F === HF) setCountH(); else setCount(F, {}); }); }
  /* 試験・手元の確かめ用 */
  function statsOf(F) {
    return { nodes: F.nodes.length, edges: F.nodes.reduce((a, n) => a + n.nb.length, 0) / 2, depots: F.depots.length, count: F.count, rebuilds: F.rebuilds, kind: F.kind,
      buses: F.buses.filter(b => b.on).map(b => ({ idx: b.idx, x: +b.x.toFixed(2), z: +b.z.toFixed(2), v: +b.v.toFixed(2), waiting: b.waiting, from: b.from && b.from.id, to: b.to && b.to.id, enabled: b.root.isEnabled(), look: b.rootKey })) };
  }
  const stats = () => statsOf(S);

  G.bus = { rebuild, rebuildOmni, rebuildCar, rebuildHwy, hwy: HF, hwyStats, apply, update, step, draw, stats, omniStats: () => statsOf(O), carStats: () => statsOf(R), car: R, kinds, relook, lodTick, state: S, omni: O };
})();

/* 荒野開拓記（仮） — 描画の層：バス（見た目だけの乗り物。β0.5.0 区切り 3）
   - 大通りのつながりの表：大通り（wide の欄がある建物）の「部品」の中心を点、辺がとなりあう部品を線にして、道を建てた・こわしたとき（town.js が rebuild を呼ぶ）だけ作る。毎フレームは作らない。
   - バスは車庫（depot の欄）に面した大通りの部品から出て、部品の中心から中心へ T.busSpeed m/s で走る。車線は進む向きの右側（部品の中心から T.busLane m）。
     交差点では種（T.seed とバスの番号と選んだ回数）から決まる乱数で向きを選び、行き止まりで折り返す。バス停（transit の欄）に面した部品で T.busStop 秒止まる。
     前 T.busGap m に主人公がいると止まる。主人公・住民とはぶつからない（通りぬける）。前に同じ向きのバスがいると、そのうしろで止まる。
   - 描く台数は min(画質の Q.buses（高 8・中 4・低 1）, 車庫の数 × buses)。バスの形は毎フレーム作らず、台数ぶんの入れ物を使い回す（有効・無効だけ切りかえる）。車輪（車軸の節）を回す。
   - 乗り物の種類は G.bus.kinds に登録する（今は bus だけ。次の版の乗合馬車は、同じ形で足す）：make() は根（TransformNode。前が +z、metadata.parts に車軸の節 axle…、metadata.len と wheelR）、speed() は m/s、len は全長。 */
(function () {
  const MZ = window.MZ, B = BABYLON, G = MZ.gfx, T = MZ.T, C = T.cell;
  const S = { nodes: [], byId: {}, depots: [], buses: [], count: 0, kind: 'bus', rebuilds: 0, acc: 0 };

  /* 乗り物の種類（差しかえられる形）。make：根を作る、speed：速さ m/s、len：全長（前に主人公がいるかの測りに使う） */
  const kinds = {
    bus: { make: () => MZ.models.bus(), speed: () => T.busSpeed, len: 8.0 }
  };

  /* 種から決まる乱数（0〜1 未満）。a・b・c は整数 */
  function hash3(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /* ---------- 大通りのつながりの表 ---------- */
  function rebuild() {
    if (!MZ.state || !MZ.town || !MZ.town.list) return;
    const Tn = MZ.town, W = MZ.world, D = MZ.BUILDS, list = Tn.list();
    S.rebuilds++;
    const oldIds = {}; S.buses.forEach(b => { oldIds[b.idx] = b; });
    const nodes = [], byId = {};
    list.forEach(b => {
      if (!D[b.t].wide) return;
      const c = Tn.center(b), g = Tn.gpos(b), n = { id: b.id, x: c[0], z: c[1], g, w: D[b.t].w, nb: [], stop: false };
      nodes.push(n); byId[b.id] = n;
    });
    /* 辺：4 つの辺のすぐ外のマスのうち、2 マス以上が同じ大通りなら、その部品とつながる（中心から中心へ走れる所だけ） */
    const ownerAt = (gx, gz) => { const ci = MZ.ci(gx, gz); return ci < 0 ? 0 : W.owner[ci]; };
    nodes.forEach(n => {
      const cnt = {};
      for (let k = 0; k < n.w; k++) {
        [ownerAt(n.g[0] + n.w, n.g[1] + k), ownerAt(n.g[0] - 1, n.g[1] + k), ownerAt(n.g[0] + k, n.g[1] + n.w), ownerAt(n.g[0] + k, n.g[1] - 1)].forEach(id => { if (id && byId[id] && id !== n.id) cnt[id] = (cnt[id] || 0) + 1; });
      }
      Object.keys(cnt).forEach(id => { const m = byId[id]; if (cnt[id] >= 2 && n.nb.indexOf(m) < 0) { n.nb.push(m); if (m.nb.indexOf(n) < 0) m.nb.push(n); } });
    });
    /* 建物（b）のまわり 1 マスにある大通りの部品 */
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
      if (d.transit) ringNodes(b).forEach(n => { n.stop = true; });
      if (d.depot) { const ns = ringNodes(b); depots.push({ id: b.id, nodes: ns, buses: d.buses || 4 }); }
    });
    S.nodes = nodes; S.byId = byId; S.depots = depots;
    setCount(oldIds);
  }

  /* 描く台数：画質の Q.buses と、大通りに面した車庫の数 × buses の小さいほう */
  function wantCount() {
    const q = G.Q[G.key] || G.Q.low;
    let cap = 0; S.depots.forEach(d => { if (d.nodes.length) cap += d.buses; });
    return Math.min(q.buses || 0, cap);
  }
  /* 台数を合わせる。残せるバス（いまの道の上にまだいる）は残し、残せないバスは車庫に面した部品から出し直す */
  function setCount(old) {
    const want = wantCount(), usable = S.depots.filter(d => d.nodes.length);
    S.count = want;
    const kind = kinds[S.kind];
    while (S.buses.length < want) {
      const root = kind.make(); root.setEnabled(false);
      const parts = root.metadata.parts, axles = Object.keys(parts).map(k => parts[k]);
      S.buses.push({ idx: S.buses.length, root, axles, from: null, to: null, s: 0, v: 0, stopT: 0, waiting: false, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, hx: 0, hz: 1, n: 0, on: false, dep: 0, ph: 0 });
    }
    S.buses.forEach((b, i) => {
      const on = i < want && usable.length > 0;
      if (on) {
        /* いまの道にまだいるか（点が残っていて、いまも線でつながっている）。残っていなければ出し直す */
        const f = b.from && S.byId[b.from.id], t = b.to && S.byId[b.to.id];
        if (f && t && f.nb.indexOf(t) >= 0) { b.from = f; b.to = t; }
        else spawn(b, usable);
      }
      if (on !== b.on) { b.on = on; b.root.setEnabled(on && !(b.hold > 0)); }
      else if (on && b.hold > 0 && b.root.isEnabled()) b.root.setEnabled(false);
    });
  }
  /* 車庫（番号は、バスの番号を使える車庫の数で割った余り）に面した部品から、決まった乱数で出す */
  function spawn(b, usable) {
    const dp = usable[b.idx % usable.length], cand = dp.nodes.filter(m => !m.stop), pool = cand.length ? cand : dp.nodes, nd = pool[Math.floor(hash3(T.seed, b.idx, 999) * pool.length) % pool.length];   // バス停の前の部品（止まる所）はさける
    b.from = nd; b.to = null; b.prev = null; b.s = 0; b.v = 0; b.stopT = 0; b.waiting = false; b.n = 0; b.dep = b.idx;
    b.hold = b.idx * 2.5; b.wait = 0;   // 同じ所から出るバスが重ならないよう、番号ぶん時間をずらして出す（出る所があくまで待つ）
    chooseNext(b, nd, null);
    b.x = nd.x; b.z = nd.z;
    const dx = b.to ? b.to.x - nd.x : 0, dz = b.to ? b.to.z - nd.z : 1, L = Math.hypot(dx, dz) || 1;
    b.hx = dx / L; b.hz = dz / L; b.yaw = Math.atan2(b.hx, b.hz); b.ox = b.hz * T.busLane; b.oz = -b.hx * T.busLane;
    place(b);
  }
  /* 点 nd にいるバスの次の行き先（来た点 prev 以外から、決まった乱数で。行き止まりは prev へ折り返す。つながりが無ければ止まったまま） */
  function chooseNext(b, nd, prev) {
    const c = nd.nb.filter(m => m !== prev);
    let nx = null;
    if (c.length) nx = c[c.length === 1 ? 0 : Math.floor(hash3(T.seed, b.idx, b.n++ + 1) * c.length) % c.length];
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
  function step(dt) {
    if (!S.count) return;
    const kind = kinds[S.kind], p = MZ.state && MZ.state.player, len = kind.len, sp = kind.speed();
    for (let i = 0; i < S.buses.length; i++) {
      const b = S.buses[i]; if (!b.on) continue;
      if (b.hold > 0) {
        /* まだ出ていない：時間が来て、出る所に（長さのぶん）ほかのバスがいなければ出る */
        b.hold -= dt;
        if (b.hold <= 0) {
          let clear = true;
          for (let j = 0; j < S.buses.length; j++) { const o = S.buses[j]; if (o !== b && o.on && !(o.hold > 0) && Math.hypot(o.x - b.x, o.z - b.z) < len * 0.75) { clear = false; break; } }
          b.wait += 0.5;
          if (clear || b.wait > 12) b.root.setEnabled(true); else b.hold = 0.5;   // あかないときは 12 秒まで待って出る
        }
        continue;
      }
      let vt = sp;
      if (!b.to) vt = 0;
      if (b.waiting) { b.stopT -= dt; vt = 0; if (b.stopT <= 0) { b.waiting = false; chooseNext(b, b.from, b.prev || null); } }
      /* 前 T.busGap m に主人公がいると止まる（前の端から測る。横は車線ぶんの幅） */
      if (p && vt > 0) {
        const rx = p.x - b.x, rz = p.z - b.z, f = rx * b.hx + rz * b.hz, lat = rx * b.hz - rz * b.hx;
        if (f > 0 && f - len / 2 < T.busGap && Math.abs(lat) < 2.0) vt = 0;
        /* 同じ向きの前のバスの、うしろで止まる（番号の小さいほうが先に行く） */
        for (let j = 0; j < S.buses.length && vt > 0; j++) {
          const o = S.buses[j]; if (o === b || !o.on || o.hold > 0) continue;
          const ox = o.x - b.x, oz = o.z - b.z, fo = ox * b.hx + oz * b.hz, la = ox * b.hz - oz * b.hx;
          if (b.hx * o.hx + b.hz * o.hz > 0.7 && Math.abs(la) < 1.6 && (fo > 0.05 || (fo > -0.05 && o.idx < b.idx)) && fo < len + 2.5) vt = 0;
        }
      }
      b.v += Math.max(-BRAKE * dt, Math.min(ACC * dt, vt - b.v));
      if (b.to) {
        b.s += b.v * dt;
        const L = Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z) || 1;
        if (b.s >= L) {
          /* 点に着いた：バス停の前の部品なら T.busStop 秒止まる。そうでなければそのまま次の線へ */
          const nd = b.to, prev = b.from;
          b.from = nd; b.prev = prev; b.s = 0;
          if (nd.stop) { b.waiting = true; b.stopT = T.busStop; b.v = 0; }
          else chooseNext(b, nd, prev);
        }
      }
      /* 向き・車線の寄り・位置・車輪 */
      const tx = b.hz * T.busLane, tz = -b.hx * T.busLane, k = Math.min(1, dt * 4);
      b.ox += (tx - b.ox) * k; b.oz += (tz - b.oz) * k;
      let dy = Math.atan2(b.hx, b.hz) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += dy * Math.min(1, dt * 6);
      place(b);
      b.ph += b.v * dt / (kind.wheelR || 0.5);
    }
  }
  /* 描く物の位置を書く（毎フレーム。作らない） */
  function draw() {
    for (let i = 0; i < S.buses.length; i++) {
      const b = S.buses[i]; if (!b.on || b.hold > 0) continue;
      b.root.position.set(b.x, 0, b.z); b.root.rotation.y = b.yaw;
      for (let a = 0; a < b.axles.length; a++) b.axles[a].rotation.x = b.ph;
    }
  }
  /* メインループから：決まった絵を撮る間（MZ.timeFix）は世界の時間と同じく止める */
  function update(dt) {
    if (!S.count) return;
    if (MZ.timeFix == null) step(dt);
    draw();
  }
  function apply() { if (MZ.state && MZ.town && MZ.town.list) setCount({}); }
  /* 試験・手元の確かめ用 */
  function stats() {
    return { nodes: S.nodes.length, edges: S.nodes.reduce((a, n) => a + n.nb.length, 0) / 2, depots: S.depots.length, count: S.count, rebuilds: S.rebuilds, kind: S.kind,
      buses: S.buses.filter(b => b.on).map(b => ({ idx: b.idx, x: +b.x.toFixed(2), z: +b.z.toFixed(2), v: +b.v.toFixed(2), waiting: b.waiting, from: b.from && b.from.id, to: b.to && b.to.id, enabled: b.root.isEnabled() })) };
  }

  G.bus = { rebuild, apply, update, step, draw, stats, kinds, state: S };
})();

/* 荒野開拓記（仮） — 街（建築・道のつながり・移住者・住民の姿と仕事・段階）
   建物は state.chunks[区画のキー].layers.ground の配列（{ id, t, x, z, r }。x,z は「左上のマスがある区画の中」の座標、r は 0〜3）で持つ（保存の形）。
   動いている間は全体のマス（gx,gz）で扱う（Tn.gpos(b)）。持っている区画すべての建物を id の順に並べた配列が Tn.all。 */
(function () {
  const MZ = window.MZ, B = BABYLON, T = MZ.T, N = T.chunk, C = T.cell;
  const Tn = MZ.town = {
    meshes: {}, byId: {}, info: { homeSum: 0, water: 0, food: 0, shop: 0, power: 0, school: 0, transit: 0, stops: 0, stopsAll: 0, depotCap: 0, hstops: 0, hstopsAll: 0, hstopCap: 0, hcut: 0, htransit: 0, tBus: 0, tCar: 0, tHwy: 0, tSub: 0, ramps: 0, rampsAll: 0, parks: 0, parksAll: 0, cap: 0, live: 0, come: 0, unconnected: 0, paved: 0, autoCap: T.autoCap, low: {} },
    residents: [], resDirty: true, clock: 0, lastNote: {}, jobsRun: {}, people: []
  };
  MZ.build = { mode: 'none', key: null, r: 0, gx: 0, gz: 0, ok: false, reason: '', target: 0 };

  Tn.over = []; Tn.hwy = { nodes: {}, list: [], edges: [] }; Tn.pierObjs = {}; Tn.ovCells = []; Tn.entry = {}; Tn.entryPath = {}; Tn.rampWhy = {};   // 高架の部品（id 順）・高架のつながりの表・柱の見た目・高架が決めたマス・坂の入口のマス → 坂の id・数えない坂の理由（β0.6.1）
  const H = MZ.HWY;
  Tn.all = []; Tn.ck = {}; Tn.gp = {};   // 全建物（id 順）・建物 id → 区画のキー・建物 id → [gx, gz]（全体の左上のマス）。保存には入れない
  const list = () => Tn.all;
  /* 持っている区画の建物から Tn.all・Tn.ck・Tn.gp を作り直す（Tn.init・MZ.place・MZ.remove のときだけ） */
  function rebuildAll() {
    const all = [], ov = [];
    MZ.world.landKeys.forEach(key => {
      const ch = MZ.state.chunks[key]; if (!ch) return;
      const c = key.indexOf(','), cx = +key.slice(0, c), cz = +key.slice(c + 1);
      ch.layers.ground.forEach(b => { Tn.ck[b.id] = key; Tn.gp[b.id] = [cx * N + b.x, cz * N + b.z]; all.push(b); });
      (ch.layers.over || []).forEach(b => { Tn.ck[b.id] = key; Tn.gp[b.id] = [cx * N + b.x, cz * N + b.z]; ov.push(b); });
    });
    all.sort((a, b) => a.id - b.id); ov.sort((a, b) => a.id - b.id);
    Tn.all = all; Tn.over = ov;
  }
  Tn.gpos = b => Tn.gp[b.id];
  const rand = (a, b) => a + Math.random() * (b - a);
  Tn.list = list;

  function cellsOf(b, f) {
    const d = MZ.BUILDS[b.t], w = d.w;
    const g = Tn.gp[b.id];
    if (d.over) { H.cells(b.t, b.r).forEach(q => f(MZ.ci(g[0] + q[0], g[1] + q[1]))); return; }   // 高架の部品：道にかかるマスだけ（曲がりの内がわは空く）
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) f(MZ.ci(g[0] + i, g[1] + j));
  }
  const center = b => { const d = MZ.BUILDS[b.t], g = Tn.gp[b.id]; let w = d.w, dd = w; if (d.over) { const q = H.dims(b.t, b.r); w = q.fw; dd = q.fd; } return [(g[0] - N / 2) * C + w * C / 2, (g[1] - N / 2) * C + dd * C / 2]; };
  Tn.center = center;

  /* ---------- 初期化（保存から作り直す） ---------- */
  Tn.init = function () {
    const W = MZ.world;
    W.owner.fill(0); W.solid.fill(0); W.ovOwner.fill(0); W.ovSolid.fill(0); Tn.byId = {}; Tn.ck = {}; Tn.gp = {}; Tn.ovCells = [];
    rebuildAll();
    Object.values(Tn.meshes).forEach(m => m.dispose()); Tn.meshes = {};
    list().forEach(b => addBuilding(b, true));
    Tn.over.forEach(b => addOver(b));
    Tn.refreshOver();
    MZ.gfx.ground.markAll();   // 塗り分けの表は、全部置いてから 1 回で書く
    /* 住民：部品ごとの thin instance の入れ物（服の色ちがいが 4 種。近い人だけ近く用）。決まりは gfx/looks.js */
    Tn.pgroups = MZ.gfx.people.init(T.maxPeople);
    if (MZ.metro) MZ.metro.init();
    Tn.recalc(true); Tn.stageCheck(true);
    if (MZ.gfx.assets && MZ.gfx.assets.underCheck) MZ.gfx.assets.underCheck();
    if (MZ.gfx.bus) { MZ.gfx.bus.rebuild(); MZ.gfx.bus.rebuildOmni(); if (MZ.gfx.bus.rebuildCar) MZ.gfx.bus.rebuildCar(); }   // 大通りのつながりの表（バス）・舗装道路の表（乗合馬車）は、道を建てた・こわしたときと、ここだけで作る
  };

  function addBuilding(b, bulk) {
    const W = MZ.world, d = MZ.BUILDS[b.t];
    Tn.byId[b.id] = b;
    cellsOf(b, ci => { W.owner[ci] = b.id; if (d.solid) W.solid[ci] = 1; });
    const c = center(b);
    Tn.meshes[b.id] = MZ.gfx.put(b.t, c[0], c[1], b.r * Math.PI / 2, b.id);   // .dispose() で消える
    if (!bulk) MZ.gfx.ground.mark(b);                                   // 道・畑・踏み固めの塗り分け、草のマス
    /* 建物と重なる採れる物は、二度と出ない */
    cellsOf(b, ci => { const ni = W.cellNode[ci]; if (ni >= 0 && W.takenOf(ni) !== undefined) W.forbid(ni); });
    /* 敷地の地面（lot）を敷く建物：まわり T.lotR マスの空いたマスの木・岩などを片づける（二度と出ない。持ち物には入れない）。
       古い保存を読んだとき（bulk）も同じに片づける */
    if (d.lot) {
      const g = Tn.gp[b.id], R = T.lotR, w = d.w;
      for (let gz = g[1] - R; gz < g[1] + w + R; gz++) for (let gx = g[0] - R; gx < g[0] + w + R; gx++) {
        const ci = MZ.ci(gx, gz); if (ci < 0 || W.owner[ci]) continue;
        const ni = W.cellNode[ci]; if (ni < 0 || W.takenOf(ni) === -1) continue;
        if (W.nodeActive(ni)) W.take(ni, -1); else W.forbid(ni);
      }
    }
  }
  const has = t => list().some(b => b.t === t) || Tn.over.some(b => b.t === t);
  Tn.has = has;
  Tn.count = t => list().filter(b => b.t === t).length + Tn.over.filter(b => b.t === t).length;

  /* 大通り・バス停・車庫を建てた・こわしたときだけ、バスの大通りのつながりの表を作り直す */
  const busDirty = d => {
    const bus = MZ.gfx.bus; if (!bus) return;
    if (d.wide || (d.transit && !d.horseStop) || d.depot) bus.rebuild();
    if (bus.rebuildCar && (d.wide || d.parking || d.car)) bus.rebuildCar();   // 街の車の大通りの表（β0.6.0。大通り・立体駐車場・販売店）
    if ((d.paved && !d.wide) || d.horse || d.horseStop) bus.rebuildOmni();   // 乗合馬車の舗装道路の表（β0.5.1）
  };

  /* ---------- 高架の層（β0.6.1：高速道路の部品。layers.over）----------
     高架の部品は建物と同じ { id, t, x, z, r }（左上のマスがある区画の layers.over）。Tn.byId・Tn.gp・Tn.ck は建物と共有（MZ.remove が使える）。Tn.all には入れない（Tn.over）。
     マスの表：W.ovOwner（高架の部品が占めるマスの id）・W.ovSolid（1＝柱・坂の低い所の下＝歩いて入れない、2＝坂の入口＝車だけ通れる）。W.solid は、地面の建物の solid か W.ovSolid（Tn.fixSolid）。
     柱は、立つ位置の 2×2 マスのどこにも大通り（wide）が無いときだけ立つ（動的：大通りをこわしたら立つ）。 */
  const groundAt = (gx, gz) => { const ci = MZ.ci(gx, gz); if (ci < 0) return null; const id = MZ.world.owner[ci]; return id ? Tn.byId[id] : null; };
  Tn.fixSolid = ci => {
    const W = MZ.world, id = W.owner[ci], b = id && Tn.byId[id];
    W.solid[ci] = (b && MZ.BUILDS[b.t].solid) ? 1 : W.ovSolid[ci];
  };
  /* 立てられる柱（部品 t・向き r・左上のマス gx, gz。[{ x, z, ry, k, cells }]）：2×2 マスのどれにも大通りが無い物 */
  function standPiers(t, r, gx, gz) {
    return H.piers(t, r).filter(p => p.cells.every(q => { const g = groundAt(gx + q[0], gz + q[1]); return !(g && MZ.BUILDS[g.t].wide); }));
  }
  /* 高架のつながりの表（部品の一覧 parts：[{ id, t, r, gx, gz }]）。{ nodes: { id: ノード }, list, comps }。
     ノード：{ id, t, r, gx, gz, ports（世界の口）, links（口ごとのつながった id か 0）, edge（口ごとに世界の端か）, comp（つながりの組の番号）, reach（組に端の部品があるか）, nopier } 
     （refreshOver が足す：piers・path・cum・len（＝道すじ 0）・paths（道すじの全部：H.worldPaths）・cx・cz）。
     つながりの組 comps：[{ ids, edge }]。口で向かい合ってつながった部品の集まり（分かれ道があるので線は木の形）。組に端の部品が 1 つでもあれば、組の全部が「端につながる」（reach） */
  function buildGraph(parts) {
    const nodes = {}, list = [], map = {}, G0 = MZ.G0, GE = MZ.G0 + MZ.GN;
    parts.forEach(q => {
      const ports = H.worldPorts(q.t, q.r, q.gx, q.gz);
      const n = { id: q.id, t: q.t, r: q.r, gx: q.gx, gz: q.gz, ports, links: ports.map(() => 0), edge: ports.map(() => false), comp: -1, reach: false };
      n.ports.forEach(p => {
        if (p.lv !== 1) return;
        n.edge[p.idx] = (p.dir === 0 && p.line === GE) || (p.dir === 2 && p.line === G0) || (p.dir === 1 && p.line === GE) || (p.dir === 3 && p.line === G0);
        map[p.dir + '|' + p.line + '|' + p.a] = { n, p };
      });
      nodes[q.id] = n; list.push(n);
    });
    list.forEach(n => n.ports.forEach(p => {
      if (p.lv !== 1) return;
      const o = map[((p.dir + 2) & 3) + '|' + p.line + '|' + p.a];
      if (o && o.n !== n) n.links[p.idx] = o.n.id;
    }));
    const comps = [];
    list.forEach(n => {
      if (n.comp >= 0) return;
      const c = { ids: [], edge: false }, st = [n.id]; n.comp = comps.length;
      while (st.length) {
        const m = nodes[st.pop()]; c.ids.push(m.id); if (m.edge.some(e => e)) c.edge = true;
        m.links.forEach(l => { if (l && nodes[l].comp < 0) { nodes[l].comp = comps.length; st.push(l); } });
      }
      comps.push(c);
    });
    list.forEach(n => { n.reach = comps[n.comp].edge; });
    return { nodes, list, comps };
  }
  /* 柱なしの部品が 3 つ以上つながっているか（つながった「柱なし」だけを数える。分かれ道があっても、3 つつながった組は 3 つの列ができる） */
  function pierlessRun(g, startId) {
    const seen = new Set([startId]), st = [startId];
    while (st.length) { const id = st.pop(); g.nodes[id].links.forEach(l => { if (l && g.nodes[l].nopier && !seen.has(l)) { seen.add(l); st.push(l); } }); }
    return seen.size >= 3;
  }
  /* 置く前の調べ：高架の部品を (gx, gz)・向き r に置けるか。{ ok, reason } */
  Tn.canPlaceOver = function (key, gx, gz, r) {
    const W = MZ.world; r = r & 3;
    const cs = H.cells(key, r), low = new Set(H.lowCells(key, r).map(q => q[0] + ',' + q[1]));
    for (const q of cs) if (!MZ.landAt(gx + q[0], gz + q[1])) return { ok: false, reason: '土地の外' };
    for (const q of cs) {
      const ci = MZ.ci(gx + q[0], gz + q[1]);
      if (W.ovOwner[ci]) return { ok: false, reason: '高速道路と重なる' };
    }
    for (const q of cs) {
      const ci = MZ.ci(gx + q[0], gz + q[1]), id = W.owner[ci];
      if (!id) continue;
      if (low.has(q[0] + ',' + q[1])) return { ok: false, reason: '坂の下は空き地だけ（建物・道があるとだめ）' };
      if (!MZ.BUILDS[Tn.byId[id].t].under) return { ok: false, reason: '下に建物がある' };
    }
    /* 柱が立てられない部品が 3 つ続くとだめ */
    const parts = Tn.over.map(b => { const g = Tn.gp[b.id]; return { id: b.id, t: b.t, r: b.r, gx: g[0], gz: g[1] }; });
    parts.push({ id: -1, t: key, r, gx, gz });
    const g = buildGraph(parts);
    g.list.forEach(n => { n.nopier = H.piers(n.t, n.r).length > 0 && standPiers(n.t, n.r, n.gx, n.gz).length === 0; });
    if (g.nodes[-1].nopier && pierlessRun(g, -1)) return { ok: false, reason: '柱が立てられないので長すぎる' };
    return { ok: true, reason: '' };
  };
  /* 高架の部品の置き場所の吸いつき（4 マス以内に、まだつながっていない向かい合う口があれば、その口にそろえる。向きは今のまま）。[gx, gz] */
  Tn.snapHwy = function (key, gx, gz, r) {
    r = r & 3;
    const mine = H.ports(key, r).filter(p => p.lv === 1), free = [];
    Tn.hwy.list.forEach(n => n.ports.forEach(p => { if (p.lv === 1 && !n.links[p.idx] && !n.edge[p.idx]) free.push(p); }));
    let best = null, bd = 1e9; const lim = T.hwySnap, d = H.dims(key, r);
    mine.forEach(q => free.forEach(e => {
      if (((q.dir + 2) & 3) !== e.dir) return;
      let nx, nz;
      if (q.dir === 0) { nx = e.line - d.fw; nz = e.a - q.a; } else if (q.dir === 2) { nx = e.line; nz = e.a - q.a; }
      else if (q.dir === 1) { nz = e.line - d.fd; nx = e.a - q.a; } else { nz = e.line; nx = e.a - q.a; }
      const cheb = Math.max(Math.abs(nx - gx), Math.abs(nz - gz));
      if (cheb <= lim && cheb < bd) { bd = cheb; best = [nx, nz]; }
    }));
    return best || [gx, gz];
  };
  /* 高架の部品の見た目を置く（部品の根は Tn.meshes[id]。柱は Tn.pierObjs[id] で部品といっしょに出し入れ） */
  function addOver(b) {
    const W = MZ.world, c = center(b), ry = b.r * Math.PI / 2;
    Tn.byId[b.id] = b;
    const obj = MZ.gfx.put(b.t, c[0], c[1], ry, b.id);
    Tn.meshes[b.id] = { obj, dispose() { obj.dispose(); (Tn.pierObjs[b.id] || []).forEach(o => o.obj.dispose()); delete Tn.pierObjs[b.id]; } };
    /* 部品の下の採れる物は片づける（二度と出ない。持ち物には入れない） */
    cellsOf(b, ci => { const ni = W.cellNode[ci]; if (ni < 0 || W.takenOf(ni) === -1) return; if (W.nodeActive(ni)) W.take(ni, -1); else W.forbid(ni); });
    /* 部品のまわり 2 マス（4m）の木も片づける：枝が車線に入りこむため（β0.6.8。岩や鉱脈は残す。古い保存を読んだときも同じ） */
    const near = new Set(); cellsOf(b, ci => near.add(ci));
    Array.from(near).forEach(ci => {
      const gx = ci % MZ.GN + MZ.G0, gz = Math.floor(ci / MZ.GN) + MZ.G0;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const c2 = MZ.ci(gx + i, gz + j); if (c2 < 0 || near.has(c2)) continue; near.add(c2);
        const ni = W.cellNode[c2]; if (ni < 0 || W.takenOf(ni) === -1 || !W.nodes[ni] || W.nodes[ni].k !== 'tree') continue;
        if (W.nodeActive(ni)) W.take(ni, -1); else W.forbid(ni);
      }
    });
  }
  /* 高架の層のマスの表・柱・つながり・柵の外の高架を作り直す（高架の部品を建てた・こわした・大通りをこわした・起動のときだけ） */
  Tn.refreshOver = function () {
    const W = MZ.world, old = Tn.ovCells;
    W.ovOwner.fill(0); W.ovSolid.fill(0); Tn.entry = {}; Tn.entryPath = {};
    const cells = [], parts = [];
    Tn.over.forEach(b => {
      const g = Tn.gp[b.id];
      parts.push({ id: b.id, t: b.t, r: b.r, gx: g[0], gz: g[1] });
      cellsOf(b, ci => { W.ovOwner[ci] = b.id; cells.push(ci); });
      H.lowCells(b.t, b.r).forEach(q => { const ci = MZ.ci(g[0] + q[0], g[1] + q[1]); W.ovSolid[ci] = 1; });
      H.entryPath(b.t, b.r).forEach(e => { const ci = MZ.ci(g[0] + e.cell[0], g[1] + e.cell[1]); W.ovSolid[ci] = 2; Tn.entry[ci] = b.id; Tn.entryPath[ci] = e.path; });
    });
    const gr = buildGraph(parts);
    gr.list.forEach(n => {
      const b = Tn.byId[n.id], g = Tn.gp[n.id], c = center(b);
      n.piers = standPiers(n.t, n.r, n.gx, n.gz);
      n.nopier = H.piers(n.t, n.r).length > 0 && n.piers.length === 0;
      n.paths = H.worldPaths(n.t, n.r, c[0], c[1]); n.path = n.paths[0].pts; n.cum = n.paths[0].cum; n.len = n.paths[0].len; n.cx = c[0]; n.cz = c[1];
      n.paths.forEach(pa => {   // 合流する道すじの終わりが本線のどこか・本線のどちら側か、分かれ道の枝がどちら側か（本線 or 幹の進む向きの右が +）
        const t0 = pa.joins >= 0 ? n.paths[pa.joins] : pa, a = pa.joins >= 0 ? pa.pts[0] : pa.pts[0], b = pa.joins >= 0 ? pa.pts[pa.pts.length - 1] : pa.pts[pa.pts.length - 1];
        if (pa.joins >= 0) {
          const pj = H.project(t0.pts, t0.cum, b.x, b.z, {}), ps = H.project(t0.pts, t0.cum, a.x, a.z, {});
          pa.joinS = pj.s; pa.side = ps.lat > 0 ? 1 : -1;
        } else if (pa.split) {
          const u = H.sample(pa.pts, pa.cum, pa.split, {}), e = pa.pts[pa.pts.length - 1];
          pa.side = ((e.x - u.x) * u.tz - (e.z - u.z) * u.tx) > 0 ? 1 : -1;
        }
      });
      n.exitPath = n.paths.findIndex(pa => pa.joins >= 0 && pa.side > 0);   // 本線を F へ向かって走る車が出る側（本線の進む向きの右）の坂。無ければ −1
      n.entPath = n.paths.findIndex(pa => pa.joins >= 0 && pa.side < 0);
      n.piers.forEach(p => p.cells.forEach(q => { const ci = MZ.ci(g[0] + q[0], g[1] + q[1]); if (W.ovSolid[ci] === 0) W.ovSolid[ci] = 1; cells.push(ci); }));
    });
    Tn.hwy = gr; Tn.hwy.edges = [];
    gr.list.forEach(n => n.ports.forEach(p => { if (p.lv === 1 && n.edge[p.idx]) gr.edges.push({ node: n, port: p }); }));
    Tn.ovCells = cells;
    old.concat(cells).forEach(ci => Tn.fixSolid(ci));
    /* 柱の見た目：立つ柱だけ（柱が立った・立たなくなった部品は作り直す） */
    Object.keys(Tn.pierObjs).forEach(id => { if (!gr.nodes[id]) { Tn.pierObjs[id].forEach(o => o.obj.dispose()); delete Tn.pierObjs[id]; } });
    gr.list.forEach(n => {
      const have = Tn.pierObjs[n.id] || [], sig = n.piers.map(p => p.cells[0].join()).join('|');
      if (have.sig === sig && Tn.pierObjs[n.id]) return;
      have.forEach(o => o.obj.dispose());
      const c = center(Tn.byId[n.id]), out = n.piers.map(p => ({ obj: MZ.gfx.put(p.k, c[0] + p.x, c[1] + p.z, p.ry, n.id) }));
      out.sig = sig; Tn.pierObjs[n.id] = out;
    });
    if (MZ.gfx.ground && MZ.gfx.ground.setHwy) MZ.gfx.ground.setHwy(gr.edges);
    if (MZ.gfx.bus && MZ.gfx.bus.rebuildHwy) MZ.gfx.bus.rebuildHwy();
    if (MZ.player && MZ.player.hwyChanged) MZ.player.hwyChanged();
  };
  /* 交通に数える出入口：端までつながった線の上にあり、正面の口の外のマスの 2 つ以上が小屋までつながった大通りで、id の小さい順に T.rampMax こまで。
     {n, all, why}（why：id → ''（数える）か数えない理由）。Tn.recalc が Tn.wideConn を作ったあとに呼ぶ */
  Tn.countRamps = function () {
    const why = {}, gr = Tn.hwy; let all = 0, n = 0;
    /* 出入口：坂（正面の口 1 つ）とインターチェンジ（坂の下の口 2 つ＝12 マス）。端の部品が 1 つでもある組につながっていれば「端につながっている」（reach） */
    Tn.over.filter(b => MZ.BUILDS[b.t].hwy === 'ramp' || MZ.BUILDS[b.t].hwy === 'ic').forEach(b => {
      all++;
      const nd = gr.nodes[b.id], low = nd.ports.filter(p => p.lv === 0);
      if (!nd.reach) { why[b.id] = '土地の端までつながっていない'; return; }
      let wc = 0; low.forEach(fp => H.outsideCells(fp).forEach(q => { const ci = MZ.ci(q[0], q[1]); if (ci >= 0 && Tn.wideConn && Tn.wideConn.has(ci)) wc++; }));
      if (wc < 2) { why[b.id] = '大通りに面していない（' + (low.length > 1 ? '坂の下の正面' : '正面') + 'を小屋につながった大通りに）'; return; }
      if (n >= T.rampMax) { why[b.id] = T.rampMax + ' こまでしか数えない'; return; }
      n++; why[b.id] = '';
    });
    Tn.rampWhy = why;
    return { n, all };
  };
  /* 高架の上から地上の出入口の外の場所（保存・降ろすとき）：いちばん近い出入口の正面の外 3m。出入口が無ければ小屋の前 */
  Tn.groundSpot = function () {
    const p = MZ.state.player; let best = null, bd = 1e18;
    Tn.over.forEach(b => {
      const nd = Tn.hwy.nodes[b.id]; if (!nd) return;
      nd.paths.forEach(pa => {   // 坂の下（地面の口）から始まる道すじ（出入口の坂・インターチェンジの坂）
        if (!pa.bottom) return;
        const a = pa.pts[0], d = (a.x - p.x) * (a.x - p.x) + (a.z - p.z) * (a.z - p.z);
        if (d < bd) { bd = d; const tx = pa.pts[0].x - pa.pts[1].x, tz = pa.pts[0].z - pa.pts[1].z, L = Math.hypot(tx, tz); best = [a.x + tx / L * 3, a.z + tz / L * 3]; }
      });
    });
    if (best) return best;
    const hut = list().find(b => b.t === 'hut'), c = hut ? center(hut) : [0, 0];
    return [c[0], c[1] - 4];
  };

  /* ---------- 置けるか ---------- */
  Tn.canPlace = function (key, gx, gz, r) {
    const W = MZ.world, d = MZ.BUILDS[key], w = d.w;
    if (d.over) return Tn.canPlaceOver(key, gx, gz, r || 0);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) if (!MZ.landAt(gx + i, gz + j)) return { ok: false, reason: '土地の外' };
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const ci = MZ.ci(gx + i, gz + j);
      if (W.owner[ci]) return { ok: false, reason: '建物と重なる' };
      if (W.ovOwner[ci] && (!d.under || W.ovSolid[ci])) return { ok: false, reason: '上に高速道路がある' };   // 高架の下には under の建物だけ。柱・坂の下のマスはどれもだめ
      const ni = W.cellNode[ci];
      if (ni >= 0 && W.nodeActive(ni)) return { ok: false, reason: MZ.NODES[W.nodes[ni].k].name + 'と重なる' };
    }
    if (d.solid) {
      const p = MZ.state.player, x0 = (gx - N / 2) * C, z0 = (gz - N / 2) * C, s = w * C;
      const px = Math.max(x0, Math.min(x0 + s, p.x)), pz = Math.max(z0, Math.min(z0 + s, p.z));
      if (Math.hypot(p.x - px, p.z - pz) < T.radius + 0.05) return { ok: false, reason: '自分の体と重なる' };
    }
    if (d.sub) return MZ.metro.canPlaceSub(key, gx, gz, r || 0);   // 地下鉄：道に面している・地下のホームが重ならない（β0.6.3）
    return { ok: true, reason: '' };
  };
  /* えらべるか（空なら OK、そうでなければ理由） */
  Tn.lockReason = function (key) {
    const d = MZ.BUILDS[key], st = d.stage || 0;
    if (st > MZ.state.stage) return MZ.STAGES[st].name + '（人口 ' + MZ.STAGES[st].pop + '）で解放';
    return '';
  };
  MZ.afford = cost => Object.keys(cost || {}).every(k => MZ.state.inv[k] >= cost[k]);
  MZ.lacking = cost => Object.keys(cost || {}).filter(k => MZ.state.inv[k] < cost[k]);

  /* 建てる（テストからも使う）。成功したら true */
  MZ.place = function (key, gx, gz, r) {
    const d = MZ.BUILDS[key], s = MZ.state;
    if (!d || d.fixed || Tn.lockReason(key) || !MZ.afford(d.cost)) return false;
    if (!Tn.canPlace(key, gx, gz, r).ok) return false;
    const o = MZ.chunkOfCell(gx, gz), ch = s.chunks[o.key];   // 左上のマスがある区画に入れる
    if (!ch) return false;
    Object.keys(d.cost).forEach(k => { s.inv[k] -= d.cost[k]; });
    const b = { id: s.nextId++, t: key, x: o.lx, z: o.lz, r: r || 0 };
    if (d.over) {   // 高架の部品（β0.6.1）
      ch.layers.over.push(b); rebuildAll(); addOver(b); Tn.refreshOver();
      Tn.recalc(); MZ.saveNow(); MZ.ui.notice(d.name + 'を建てた'); MZ.ui.dirty = true;
      return true;
    }
    ch.layers.ground.push(b); rebuildAll(); addBuilding(b);
    if (d.sub) MZ.metro.onPlace(b);   // 地下のホーム・地下の組（β0.6.3）
    if (d.horse && !(s.tools.horse >= 1)) { s.tools.horse = 1; MZ.ui.notice('馬を手に入れた'); MZ.ui.dirty = true; }   // 厩舎を建てると馬を 1 頭（こわしても残る。2 頭目は無い）
    if (d.car && !(s.tools.car >= 1)) { s.tools.car = 1; MZ.ui.notice('自動車を手に入れた'); MZ.ui.dirty = true; }   // 自動車の販売店を建てると自動車を 1 台（β0.6.0。こわしても残る。2 台目は無い）
    Tn.recalc(); busDirty(d); MZ.saveNow();
    MZ.ui.notice(d.name + 'を建てた');
    return true;
  };
  /* こわす（材料が半分もどる。切り捨て） */
  MZ.remove = function (id) {
    const W = MZ.world, b = Tn.byId[id], s = MZ.state;
    if (!b) return false;
    const d = MZ.BUILDS[b.t];
    if (d.fixed) return false;
    const back = [];
    Object.keys(d.cost).forEach(k => { const n = Math.floor(d.cost[k] / 2); if (n > 0) { s.inv[k] += n; back.push(MZ.ITEMS[k] + n); } });
    if (d.over) {   // 高架の部品：その上にいる主人公は地上へ降ろす
      const pl = MZ.player;
      if (pl && pl.onHwy && pl.onHwy.id === id) { const sp = Tn.groundSpot(); s.player.x = sp[0]; s.player.z = sp[1]; pl.hwyDown(); }
      Tn.meshes[id].dispose(); delete Tn.meshes[id];
      const L = s.chunks[Tn.ck[id]].layers.over; L.splice(L.indexOf(b), 1);
      delete Tn.byId[id]; delete Tn.ck[id]; delete Tn.gp[id]; rebuildAll(); Tn.refreshOver();
      Tn.recalc(); MZ.saveNow();
      MZ.ui.notice(d.name + 'をこわした' + (back.length ? '（' + back.join('・') + ' もどる）' : '')); MZ.ui.dirty = true;
      return true;
    }
    if (d.sub) { const bk = MZ.metro.onRemove(b); if (bk.length) back.push.apply(back, bk); }   // 地下のホーム・つながる線路をかたづける（β0.6.3）
    cellsOf(b, ci => { W.owner[ci] = 0; Tn.fixSolid(ci); });
    Tn.meshes[id].dispose(); delete Tn.meshes[id]; delete Tn.byId[id];
    MZ.gfx.ground.mark(b);
    const L = s.chunks[Tn.ck[id]].layers.ground; L.splice(L.indexOf(b), 1);
    delete Tn.ck[id]; delete Tn.gp[id]; rebuildAll();
    if (d.wide) Tn.refreshOver();   // 大通りをこわすと、下にあった高架の柱が立つ
    delete s.timers.jobs[id];
    Tn.recalc(); busDirty(d); MZ.saveNow();
    MZ.ui.notice(d.name + 'をこわした' + (back.length ? '（' + back.join('・') + ' もどる）' : ''));
    return true;
  };

  /* ---------- 道のつながり・移住の上限 ---------- */
  Tn.recalc = function (silent) {
    const W = MZ.world, conn = new Set(), q = [];
    /* そのマスの建物の表（無ければ null）。道は表の road の欄で決める（土の道・石畳がまざってつながる） */
    const defAt = ci => { const id = W.owner[ci]; return id ? MZ.BUILDS[Tn.byId[id].t] : null; };
    const isRd = ci => { const d = defAt(ci); return !!(d && d.road); };
    /* となりの 4 マス（全体の表の中。世界の外は入れない。番号から (gx, gz) へ戻すときは G0 を足す） */
    const GN = MZ.GN;
    const nb = ci => { const x = ci % GN, z = (ci - x) / GN, r = []; if (x > 0) r.push(ci - 1); if (x < GN - 1) r.push(ci + 1); if (z > 0) r.push(ci - GN); if (z < GN - 1) r.push(ci + GN); return r; };
    list().filter(b => b.t === 'hut').forEach(h => cellsOf(h, ci => nb(ci).forEach(n => { if (isRd(n) && !conn.has(n)) { conn.add(n); q.push(n); } })));
    while (q.length) { const c = q.shift(); nb(c).forEach(n => { if (isRd(n) && !conn.has(n)) { conn.add(n); q.push(n); } }); }
    let home = 0, water = 0, food = 0, shopSum = 0, unc = 0, paved = 0, store = 0, powerSum = 0, schoolSum = 0, depotSum = 0;
    const stops = [];   // 小屋までつながった大通りに面したバス停の transit
    const hstops = []; let hstopSum = 0;
    const parks = [];   // 小屋までつながった大通りに面した立体駐車場の parking（β0.6.0）
    /* 建物 b が、小屋までつながった大通り（wide）に面しているか（needWide の food・parking） */
    const faceWide = b => { let wd = false; cellsOf(b, ci => nb(ci).forEach(n => { if (conn.has(n) && defAt(n).wide) wd = true; })); return wd; };   // 小屋までつながった paved の道に面した乗合馬車の停留所（番号の小さい順）。厩舎の horseStops の合計まで数える
    conn.forEach(ci => { if (defAt(ci).pave) paved++; });
    list().forEach(b => {
      const d = MZ.BUILDS[b.t];
      if (d.water) water += d.water;
      if (d.food && (!d.needWide || faceWide(b))) food += d.food;   // 物流センター（needWide）は、大通りに面しているときだけ
      if (d.parking && faceWide(b)) parks.push(d.parking);
      if (d.power) powerSum += d.power;
      if (d.school) schoolSum += d.school;
      if (d.depot) depotSum += d.depot;
      if (d.horseStops) hstopSum += d.horseStops;
      if (d.horseStop) {
        let pv = false;
        cellsOf(b, ci => nb(ci).forEach(n => { if (conn.has(n) && defAt(n).paved) pv = true; }));
        if (pv) hstops.push(d);
      } else if (d.transit) {
        /* バス停は、小屋までつながった wide（大通り）の道に面しているものだけ数える */
        let wd = false;
        cellsOf(b, ci => nb(ci).forEach(n => { if (conn.has(n) && defAt(n).wide) wd = true; }));
        if (wd) stops.push(d.transit);
      }
      if (d.shop) {
        /* 小屋までつながった paved の道に面した商店は pavedShop 人分（家の pave と同じ「面している」）。needWide の店（商業ビル）は wide の道に面していないと 0 */
        let pv = false, wd = false;
        cellsOf(b, ci => nb(ci).forEach(n => { if (conn.has(n)) { if (d.pavedShop && defAt(n).paved) pv = true; if (defAt(n).wide) wd = true; } }));
        shopSum += d.needWide ? (wd ? d.shop : 0) : (pv ? d.pavedShop : d.shop);
      }
      if (d.store) store += d.store;   // 自動でたまる上限は、ここで 1 回だけ数えて Tn.info.autoCap に持つ
      if (d.home) {
        /* つながった道に 1 マスでも面した家だけ数える。面した道に pave があれば、その家は pave（いちばん大きい物）だけ多く住める（1 軒に 1 回）。
           公園（park）に面した家は floor(home × park) ふえる（いちばん大きい物を 1 回。道につながっていなくてよい公園）。needPaved・needWide の家は、その道に面していないと 0 */
        let ok = false, pv = 0, pd = false, wd = false, pk = 0;
        cellsOf(b, ci => nb(ci).forEach(n => {
          const dn = defAt(n);
          if (dn && dn.park) pk = Math.max(pk, dn.park);
          if (conn.has(n)) { ok = true; pv = Math.max(pv, dn.pave || 0); if (dn.paved) pd = true; if (dn.wide) wd = true; }
        }));
        if (!ok) unc++;
        else if ((!d.needPaved || pd) && (!d.needWide || wd)) home += d.home + pv + Math.floor(d.home * pk + 1e-9);
      }
    });
    Tn.pavedConn = new Set(); Tn.wideConn = new Set(); conn.forEach(ci => { const dc = defAt(ci); if (dc.paved) Tn.pavedConn.add(ci); if (dc.wide) Tn.wideConn.add(ci); });   // 画面（facesPaved・facesWide）用
    water += T.baseWater; food += T.baseFood;
    const shop = T.shopFree + shopSum;   // 店：商店に人手が無くても数える
    /* 住める上限 live（出ていくかどうかはこれだけで決める。cap も同じ値）と、来る上限 come（電気・学校・交通もふくむ） */
    const power = T.powerFree + powerSum, school = T.schoolFree + schoolSum;
    /* 交通：T.transitFree ＋ 数えるバス停（車庫 1 つにつき depot こまで）の transit の合計。車庫が無ければバス停は数えない */
    stops.sort((a, c) => c - a);
    const counted = Math.min(stops.length, depotSum);
    let busSum = 0; for (let i = 0; i < counted; i++) busSum += stops[i];
    /* 乗合馬車の停留所：数えるのは厩舎の horseStops の合計まで（番号の小さい順）。町では移住の間かくが（Σ migrateCut・T.migrateCutMax まで）短くなり、交通には Σ transit が足される（効き目は段階で出し分ける） */
    const hcount = Math.min(hstops.length, hstopSum);
    let hcut = 0, htransit = 0; for (let i = 0; i < hcount; i++) { htransit += hstops[i].transit || 0; hcut += hstops[i].migrateCut || 0; }
    /* 交通の内わけ（β0.6.0）：何もなくても transitFree ＋ バス停と停留所の合計（busCap まで）＋ 立体駐車場（parkMax こまで）＋ 高速道路（β0.6.1）＋ 地下鉄（β0.6.2）。
       上限をこえても人は出ていかない（来なくなるだけ） */
    parks.sort((a, c) => c - a);
    const parkN = Math.min(parks.length, T.parkMax); let tCar = 0; for (let i = 0; i < parkN; i++) tCar += parks[i];
    const rc = Tn.countRamps();   // 高速道路の出入口（β0.6.1。端までつながり、大通りに面した物を T.rampMax こまで）
    const tBus = Math.min(busSum + htransit, T.busCap), tHwy = rc.n * T.rampTransit, tSub = MZ.metro ? MZ.metro.countStations() * T.subTransit : 0;   // 地下鉄：車両基地とつながった線の上の駅（β0.6.3）
    const transit = T.transitFree + tBus + tCar + tHwy + tSub;
    hcut = Math.min(hcut, T.migrateCutMax);
    const cap = Math.min(home, water, food, shop), come = Math.min(cap, power, school, transit), mn = come;
    Tn.info = { homeSum: home, water, food, shop, power, school, transit, stops: counted, stopsAll: stops.length, depotCap: depotSum, hstops: hcount, hstopsAll: hstops.length, hstopCap: hstopSum, hcut, htransit, tBus, tCar, tHwy, tSub, ramps: rc.n, rampsAll: rc.all, parks: parkN, parksAll: parks.length, cap, live: cap, come, unconnected: unc, paved, autoCap: T.autoCap + store, low: { home: home === mn, water: water === mn, food: food === mn, shop: shop === mn, power: power === mn, school: school === mn, transit: transit === mn }, roads: conn.size };
    Tn.resDirty = true; Tn.jobsDirty = true;
    Tn.rescue = true;
    if (!silent && MZ.state.pop > cap) MZ.state.timers.migrate = 0;
  };

  /* 建物 b が、小屋までつながった paved の道に面しているか（recalc のあとの Tn.pavedCells で見る） */
  Tn.facesPaved = function (b) {
    let ok = false; const GN = MZ.GN;
    cellsOf(b, ci => { [ci - 1, ci + 1, ci - GN, ci + GN].forEach(n => { if (Tn.pavedConn && Tn.pavedConn.has(n)) ok = true; }); });
    return ok;
  };

  /* 世界の座標 (x, z) の足もとのマスが paved の道（舗装道路・大通り）か。つながっていなくてよい（自転車の速さ） */
  Tn.pavedAt = function (x, z) {
    const ci = MZ.ci(MZ.cellOf(x), MZ.cellOf(z)); if (ci < 0) return false;
    const id = MZ.world.owner[ci], b = id && Tn.byId[id];
    return !!(b && MZ.BUILDS[b.t].paved);
  };
  /* 世界の座標 (x, z) の足もとのマスが道（road の欄がある建物：土の道・石畳・舗装道路・大通り）か。つながっていなくてよい（馬の速さ） */
  Tn.roadAt = function (x, z) {
    const ci = MZ.ci(MZ.cellOf(x), MZ.cellOf(z)); if (ci < 0) return false;
    const id = MZ.world.owner[ci], b = id && Tn.byId[id];
    return !!(b && MZ.BUILDS[b.t].road);
  };
  /* 世界の座標 (x, z) の足もとの道の種類（自動車の速さ。β0.6.0）：0＝道の外（草地・敷地）、1＝土の道・石畳、2＝舗装道路、3＝大通り（建物の表の road・paved・wide）。つながっていなくてよい */
  Tn.roadKind = function (x, z) {
    const ci = MZ.ci(MZ.cellOf(x), MZ.cellOf(z)); if (ci < 0) return 0;
    const id = MZ.world.owner[ci], b = id && Tn.byId[id];
    if (!b) return 0;
    const d = MZ.BUILDS[b.t];
    return d.wide ? 3 : d.paved ? 2 : d.road ? 1 : 0;
  };
  /* 建物 b が、小屋までつながった wide（大通り）の道に面しているか */
  Tn.facesWide = function (b) {
    let ok = false; const GN = MZ.GN;
    cellsOf(b, ci => { [ci - 1, ci + 1, ci - GN, ci + GN].forEach(n => { if (Tn.wideConn && Tn.wideConn.has(n)) ok = true; }); });
    return ok;
  };

  /* ---------- 仕事 ---------- */
  /* 人の割り当て：jobs のある建物へ id の順に。足りなければその建物は止まる（商店の staff は割り当てに入れない＝人口から引かない）。
     makes があって jobs が無い建物（大きな畑）は、人手 0 のいつも動く仕事場として入れる（人口から引かない・人の割り当ての順には入れない） */
  Tn.jobs = function () {
    if (Tn.jobsCache && !Tn.jobsDirty && Tn.jobsPop === MZ.state.pop) return Tn.jobsCache;   // 建物・人口が変わったときだけ作り直す
    Tn.jobsDirty = false; Tn.jobsPop = MZ.state.pop;
    let left = MZ.state.pop; const r = [];
    list().forEach(b => {
      const d = MZ.BUILDS[b.t];
      if (d.jobs) { const run = left >= d.jobs; const staff = Math.min(left, d.jobs); if (run) left -= d.jobs; r.push({ id: b.id, t: b.t, running: run, need: d.jobs, staff }); }
      else if (d.makes) r.push({ id: b.id, t: b.t, running: true, need: 0, staff: 0 });
    });
    Tn.jobsCache = r; Tn.jobsById = {}; r.forEach(j => { Tn.jobsById[j.id] = j; });
    return r;
  };
  /* 自動でたまる上限（どの物も同じ）：T.autoCap ＋ 倉庫の store。Tn.recalc が 1 回だけ数えて持つ */
  MZ.autoCap = () => Tn.info.autoCap;
  const recipeOf = key => MZ.RECIPES.find(r => r.key === key);
  const RBY = {}; MZ.RECIPES.forEach(r => { RBY[r.key] = r; });   // step で使う（find を毎回かけない）
  const givesOf = (d, b) => { if (d.craft) { const r = b.mk && recipeOf(b.mk); return r ? r.give : null; } return d.makes; };
  /* 仕事場の状態だけを返す軽い関数（文字列も配列も作らない。step が 0.5 秒ごとに全仕事場へ呼ぶ）：'run' | 'staff' | 'off' | 'short' | 'full'。
     文は画面の側（workState）で作る */
  Tn.workSt = function (b) {
    const d = MZ.BUILDS[b.t], inv = MZ.state.inv, cap = Tn.info.autoCap;
    Tn.jobs();
    const j = Tn.jobsById[b.id];
    if (!j) return 'off';
    if (!j.running) return 'staff';
    let give = d.makes;
    if (d.craft) {
      const r = b.mk && RBY[b.mk];
      if (!r) return 'off';
      for (const k in r.cost) if (inv[k] < r.cost[k]) return 'short';
      give = r.give;
    }
    for (const k in give) if (inv[k] < cap) return 'run';
    return 'full';
  };
  /* 仕事場ごとの状態：{ st: 'run' | 'staff' | 'off' | 'short' | 'full', text, what }。what は「何をつくるか」（板・石 3 など。表示用）。画面用（文字列を作る） */
  Tn.workState = function (b) {
    const d = MZ.BUILDS[b.t], s = MZ.state, st = Tn.workSt(b), cap = Tn.info.autoCap, j = Tn.jobsById[b.id];
    if (st === 'off' && (!j || !d.craft)) return { st, text: '', what: '' };
    if (st === 'staff') return { st, text: '人が足りない（あと ' + (j.need - j.staff) + ' 人）', what: '' };
    if (d.craft) {
      const r = b.mk && recipeOf(b.mk);
      if (!r) return { st: 'off', text: '止めている（つくる物をえらぶ）', what: '' };
      const what = r.name;
      if (st === 'short') return { st, text: '材料が足りない（' + r.name + 'には ' + Object.keys(r.cost).map(k => MZ.ITEMS[k] + ' ' + r.cost[k]).join('・') + '）', what };
      if (st === 'full') { const gk = Object.keys(r.give).find(k => s.inv[k] >= cap); return { st, text: '上限いっぱい（' + MZ.ITEMS[gk] + ' ' + s.inv[gk] + '／' + cap + '。倉庫で上限がふえる）', what }; }
      return { st, text: runText(b, d), what };
    }
    const what = Object.keys(d.makes).map(k => MZ.ITEMS[k] + (d.makes[k] > 1 ? ' ' + d.makes[k] : '')).join('・');
    if (st === 'full') { const gk = Object.keys(d.makes).find(k => s.inv[k] >= cap); return { st, text: '上限いっぱい（' + MZ.ITEMS[gk] + ' ' + s.inv[gk] + '／' + cap + '。倉庫で上限がふえる）', what }; }
    return { st: 'run', text: runText(b, d), what };
  };
  function runText(b, d) {
    const t = MZ.state.timers.jobs[b.id] === undefined ? d.every : MZ.state.timers.jobs[b.id];
    return '動いている（次まで ' + Math.max(1, Math.ceil(t)) + ' 秒）';
  }
  /* 工房でその物をえらべない理由（えらべるなら空）：レシピの stage の段階になるまで */
  Tn.makeReason = function (k) {
    const r = recipeOf(k);
    return r && r.stage && MZ.state.stage < r.stage ? MZ.STAGES[r.stage].name + '（人口 ' + MZ.STAGES[r.stage].pop + '）で解放' : '';
  };
  /* 工房のつくる物をえらぶ。k は craft の中の物か null（止める）。保存して true。工房でない・知らない物なら false */
  MZ.setMake = function (id, k) {
    const b = Tn.byId[id]; if (!b) return false;
    const d = MZ.BUILDS[b.t];
    if (!d.craft || !(k === null || d.craft.indexOf(k) >= 0)) return false;
    if (k !== null && Tn.makeReason(k)) return false;   // 段階がまだ（コンクリートは町から）
    if (k === null) delete b.mk; else b.mk = k;
    MZ.state.timers.jobs[id] = d.every;   // えらびなおしたら、数えなおす
    MZ.ui.dirty = true; MZ.saveNow();
    return true;
  };
  /* 店がいちばん少なく、ほかの 3 つ（家・水・食料）より小さいときだけ（段階 2 より前の街で、同じ数のときには出さない） */
  const shopShort = () => { const I = Tn.info; return I.shop < I.homeSum && I.shop < I.water && I.shop < I.food; };
  Tn.stageCheck = function (silent) {
    const s = MZ.state;
    for (let i = MZ.STAGES.length - 1; i > s.stage; i--) {
      if (s.pop >= MZ.STAGES[i].pop) {
        s.stage = i;
        if (MZ.gfx.assets) MZ.gfx.assets.townCheck();   // 村になったら、町の建物・舗装道路の絵を裏で読みはじめる
        if (!silent) {
          MZ.ui.banner(MZ.STAGES[i].banner || MZ.STAGES[i].name + 'になった！');
          MZ.saveNow();
        }
        break;
      }
    }
  };

  /* ---------- 土地を広げる ---------- */
  const NB4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  /* 広げる材料：持っている区画の数 n（もとの区画は数えない。広げる 1 回めが 1）に対して、upto が n 以上の最初の行（表を出た n は最後の行） */
  MZ.landCost = n => (MZ.LAND_COST.find(r => r.upto >= n) || MZ.LAND_COST[MZ.LAND_COST.length - 1]).cost;
  /* 区画 (cx,cz) の状態：'out'（世界の外）・'own'（持っている）・'adj'（持っている区画の上下左右のとなり＝広げられる所）・'far'（となりが無い） */
  MZ.landState = function (cx, cz) {
    const lh = (T.span - 1) / 2, land = MZ.state.land;
    if (!Number.isInteger(cx) || !Number.isInteger(cz) || cx < -lh || cx > lh || cz < -lh || cz > lh) return 'out';
    if (land.indexOf(cx + ',' + cz) >= 0) return 'own';
    return NB4.some(d => land.indexOf((cx + d[0]) + ',' + (cz + d[1])) >= 0) ? 'adj' : 'far';
  };
  /* 広げられない理由（広げられるなら空）：世界の外・もう持っている・となりの区画を先に・村で解放・材料が足りない（この順に見る） */
  MZ.canExpand = function (cx, cz) {
    const st = MZ.landState(cx, cz);
    if (st === 'out') return '世界の外';
    if (st === 'own') return 'もう持っている';
    if (st === 'far') return 'となりの区画を先に';
    if (MZ.state.stage < T.villageStage) return MZ.STAGES[T.villageStage].name + '（人口 ' + MZ.STAGES[T.villageStage].pop + '）で解放';
    if (!MZ.afford(MZ.landCost(MZ.state.land.length))) return '材料が足りない';
    return '';
  };
  /* 広げる（テストからも使う）。成功したら true。順番：材料を払う → state.land と区画を足す → W.setLand → 採れる物（その区画の種類の倍率）→
     採れる物の描画の入れ物 → 消えている物 → 草・塗り分け（その区画のマス）→ 柵・外の起伏・山・柵の外の飾り → 保存 → お知らせ */
  MZ.expand = function (cx, cz) {
    if (MZ.canExpand(cx, cz)) return false;
    const s = MZ.state, W = MZ.world, G = MZ.gfx, key = cx + ',' + cz, cost = MZ.landCost(s.land.length);
    Object.keys(cost).forEach(k => { s.inv[k] -= cost[k]; });
    s.land.push(key);
    s.chunks[key] = { layers: { ground: [], under: [], over: [] }, taken: {} };
    W.setLand(s.land);
    W.buildChunkNodes(key);
    G.nodes.rebuild(W.nodes);
    W.applyTaken();
    G.ground.markChunk(key);   // 塗り分けの表（その区画のマス）。草の密度も直す
    G.ground.rebuild();        // 柵・地形・山・柵の外の飾り
    rebuildAll();
    Tn.resDirty = true;
    MZ.saveNow();
    MZ.ui.notice('土地を広げた（' + MZ.KINDS[MZ.CHUNK_KINDS[key]].name + '）');
    MZ.ui.dirty = true;
    return true;
  };

  /* ---------- 世界の時間（移住・仕事・また出る・自動保存） ---------- */
  MZ.tick = function (sec) {
    while (sec > 0) {
      const dt = Math.min(sec, 0.5); sec -= dt;
      step(dt);
    }
  };
  /* 移住の間かく（秒）。町（段階 townStage 以上、cityStage より前）は、数える乗合馬車の停留所ぶん（hcut）短い。都市からは今のまま */
  function migrateEvery() {
    const st = MZ.state.stage;
    if (st >= T.metroStage) return T.migrateMetro;
    if (st >= T.cityStage) return T.migrateCity;
    if (st >= T.townStage) return T.migrateTown * (1 - Tn.info.hcut);
    return st >= T.villageStage ? T.migrateVillage : T.migrate;
  }
  Tn.migrateEvery = migrateEvery;
  function step(dt) {
    const s = MZ.state;
    Tn.clock += dt;
    MZ.world.regrow(dt);
    /* 移住 */
    s.timers.migrate += dt;
    if (s.timers.migrate >= migrateEvery()) {
      s.timers.migrate = 0;
      const cap = Tn.info.live, come = Tn.info.come;   // 来るのは come まで、出ていくのは live をこえたときだけ（電気・学校では減らない）
      if (s.pop < come) { s.pop++; Tn.resDirty = true; MZ.ui.notice('1 人移住してきた（人口 ' + s.pop + '）'); Tn.stageCheck(); MZ.saveNow(); }
      else if (s.pop > cap) {
        /* 古い保存で、人口が 50 をこえていて商店が無い街：最初に出ていくときに 1 回だけ、わけを伝える */
        if (shopShort() && !Tn.shopWarned) { Tn.shopWarned = true; MZ.ui.notice('店が足りないので人が出ていく。商店を建てよう', 'warn'); }
        s.pop--; Tn.resDirty = true; MZ.ui.notice('1 人出ていった（人口 ' + s.pop + '）'); MZ.saveNow();
      }
    }
    /* 仕事：動いている（run）ときだけ残り秒を減らす。止まっている間（full・short・off）は every のまま止めておく */
    Tn.jobs().forEach(j => {
      const b = Tn.byId[j.id], d = MZ.BUILDS[j.t];
      if (!j.running || !b) return;
      if (Tn.workSt(b) !== 'run') { s.timers.jobs[j.id] = d.every; return; }
      let t = s.timers.jobs[j.id]; if (t === undefined) t = d.every;
      t -= dt;
      if (t <= 0) {
        t += d.every;
        const txt = [], cap = Tn.info.autoCap;
        if (d.craft) {
          const r = recipeOf(b.mk);
          Object.keys(r.cost).forEach(k => { s.inv[k] -= r.cost[k]; });
          Object.keys(r.give).forEach(k => { s.inv[k] += r.give[k]; txt.push('＋' + r.give[k] + ' ' + MZ.ITEMS[k]); });
        } else {
          /* 1 つずつ見て、上限に達していない物だけ足す（1 回で上限を少しこえてよい） */
          Object.keys(d.makes).forEach(k => { if (s.inv[k] < cap) { s.inv[k] += d.makes[k]; txt.push('＋' + d.makes[k] + ' ' + MZ.ITEMS[k]); } });
        }
        if (txt.length && !(Tn.lastNote[j.t] > Tn.clock - 60)) { Tn.lastNote[j.t] = Tn.clock; MZ.ui.notice(d.name + '：' + txt.join(' ')); }
      }
      s.timers.jobs[j.id] = t;
    });
    /* 住民 */
    if (Tn.resDirty) syncResidents();
    if (Tn.rescue) { Tn.rescue = false; Tn.residents.forEach(rescueRes); }
    Tn.residents.forEach(r => walk(r, dt));
    /* 自動保存 */
    MZ.saveAcc = (MZ.saveAcc || 0) + dt;
    if (MZ.saveAcc >= T.autosave) MZ.saveNow();
  }

  /* ---------- 住民の姿 ---------- */
  /* 歩く姿は min(人口, T.maxPeople) 人。それぞれに「よりどころ」の建物（r.home に id）を 1 つ決め、そのまわり 3〜8m を歩く（家でも仕事場でも同じ）。
     分け方：働く人の数 W ＝（人を割り当てた仕事場の人数）＋（商店の数 × staff）。W は人口を上限とする。
     仕事場に round(描く数 × W ／ 人口) 人を、仕事場ごとの人数の割合で割り振り、残りは家に home の割合で割り振る。
     割り振りを直すのは Tn.resDirty が立ったときだけ（建てた・こわした・人口が変わった）。よりどころがまだ残っている人は、数があふれないかぎり動かさない */
  function share(slots, n) {   // slots：[{ id, w }]。重みの割合で n 人を割り振る（最大剰余法）。返すのは { id: 人数 }
    const out = {}, tot = slots.reduce((a, x) => a + x.w, 0);
    if (!slots.length || n <= 0 || tot <= 0) return out;
    let used = 0; const rem = [];
    slots.forEach(x => { const q = n * x.w / tot, f = Math.floor(q); out[x.id] = f; used += f; rem.push([q - f, x.id]); });
    rem.sort((p, q) => q[0] - p[0]);
    for (let i = 0; used < n; i++, used++) out[rem[i % rem.length][1]]++;
    return out;
  }
  function syncResidents() {
    Tn.resDirty = false;
    const s = MZ.state, want = Math.min(s.pop, T.maxPeople), R = Tn.residents;
    while (R.length > want) R.pop();
    while (R.length < want) R.push({ home: 0, x: 0, z: 0, tx: 0, tz: 0, wait: rand(0, 3), ry: rand(0, 6.28), v: R.length % 8, mv: false, ph: rand(0, 6), fresh: true });
    /* 仕事場（人を割り当てた物と商店）・家 */
    const work = [], homes = [];
    Tn.jobs().forEach(j => { if (j.running && j.need > 0) work.push({ id: j.id, w: j.need }); });   // 人手 0（大きな畑）のまわりには人を立たせない
    list().forEach(b => { const d = MZ.BUILDS[b.t]; if (d.staff) work.push({ id: b.id, w: d.staff }); if (d.home) homes.push({ id: b.id, w: d.home }); if (d.spot) homes.push({ id: b.id, w: d.spot }); });   // 公園（spot）のまわりを歩く人も少し出す
    const W = Math.min(s.pop, work.reduce((a, x) => a + x.w, 0));
    const nW = s.pop > 0 && work.length ? Math.min(want, Math.round(want * W / s.pop)) : 0;
    const target = share(work, nW), th = share(homes, want - nW);
    Object.keys(th).forEach(k => { target[k] = th[k]; });
    if (!Object.keys(target).length || Object.keys(target).every(k => !target[k])) { if (Tn.byId[1]) target[1] = want; }   // 家も仕事場もなければ小屋のまわり
    /* よりどころが残っていて、数があふれない人は動かさない。それ以外の人を、足りない所へ */
    const cnt = {}; Object.keys(target).forEach(k => { cnt[k] = 0; });
    const loose = [];
    R.forEach(r => { if (r.home && target[r.home] !== undefined && cnt[r.home] < target[r.home]) cnt[r.home]++; else loose.push(r); });
    loose.forEach(r => {
      let best = null; Object.keys(target).forEach(k => { if (cnt[k] < target[k] && (best === null || target[k] - cnt[k] > target[best] - cnt[best])) best = k; });
      if (best === null) best = Object.keys(target)[0];
      if (best === undefined) return;
      cnt[best] = (cnt[best] || 0) + 1;
      r.home = +best;
      if (r.fresh) {   // 新しい住民は、よりどころの前に現れる。動かされた人は、いまの場所から歩いていく
        r.fresh = false;
        const h = Tn.byId[r.home], c = h ? center(h) : [0, 0];
        r.x = c[0]; r.z = c[1] - 3; pickTarget(r, true); r.x = r.tx; r.z = r.tz;
      } else pickTarget(r);
    });
  }
  /* 建物の中に入ってしまった住民を、家の前へ移す */
  function rescueRes(r) {
    if (!MZ.world.solidAtPoint(r.x, r.z)) return;
    const h = Tn.byId[r.home], c = h ? center(h) : [0, 0];
    r.x = c[0]; r.z = c[1] - 3;
    for (let k = 0; k < 40 && (MZ.world.solidAtPoint(r.x, r.z) || !MZ.world.inLand(r.x, r.z, 1)); k++) { const a = rand(0, 6.283), d = 3 + k * 0.3; r.x = c[0] + Math.cos(a) * d; r.z = c[1] + Math.sin(a) * d; }
    pickTarget(r); r.wait = 0.5;
  }
  function pickTarget(r, spawn) {
    const h = Tn.byId[r.home], c = h ? center(h) : [0, 0];
    for (let k = 0; k < 12; k++) {
      const a = rand(0, 6.283), d = rand(3, 8), x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d;
      if (MZ.world.inLand(x, z, 1) && !MZ.world.solidAtPoint(x, z)) { r.tx = x; r.tz = z; return; }
    }
    r.tx = r.x; r.tz = r.z;
  }
  function walk(r, dt) {
    if (r.wait > 0) { r.wait -= dt; r.mv = false; return; }
    const dx = r.tx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz);
    if (d < 0.2) { r.wait = rand(1, 5); pickTarget(r); r.mv = false; return; }
    const sp = 1.0 * dt, nx = r.x + dx / d * Math.min(sp, d), nz = r.z + dz / d * Math.min(sp, d);
    if (MZ.world.solidAtPoint(nx, nz)) { pickTarget(r); r.wait = 0.5; r.mv = false; return; }
    r.x = nx; r.z = nz; r.ry = Math.atan2(dx, dz); r.mv = true;
  }
  /* 毎フレームの描き直し */
  const _s = new B.Vector3(1, 1, 1), _t = new B.Vector3(), _q = new B.Quaternion(), _m = new B.Matrix();   // 毎フレーム作らない作業用
  Tn.render = function (time) {
    const G = MZ.gfx, cam = MZ.world.camera.position;
    Tn.pgroups.forEach(g => { g.n = 0; });
    Tn.residents.forEach(r => {
      const dx = r.x - cam.x, dz = r.z - cam.z, g = G.people.pick(r.v, dx * dx + dz * dz);
      B.Quaternion.RotationAxisToRef(B.Axis.Y, r.ry, _q); _t.set(r.x, 0, r.z);
      B.Matrix.ComposeToRef(_s, _q, _t, _m);
      G.people.write(g, _m, r.mv ? time * 5.2 + r.ph : null);
    });
    G.people.flush();
  };

  /* ---------- 建築モード（見本・回す・置く・こわす） ---------- */
  let pv = null, pvKey = '';
  /* 見本（緑＝置ける、赤＝置けない）。形は gfx/looks.js の preview が作る（根の TransformNode） */
  function pvMesh(key) {
    if (pvKey !== key) {
      if (pv) pv.dispose();
      pv = MZ.gfx.preview(key); pvKey = key;
    }
    pv.setEnabled(true);
    return pv;
  }
  function hidePreview() { if (pv) pv.setEnabled(false); }

  MZ.startBuild = function (key) {
    const d = MZ.BUILDS[key];
    if (!d || Tn.lockReason(key) || !MZ.afford(d.cost)) return false;
    Object.assign(MZ.build, { mode: 'place', key, ok: false, reason: '', target: 0 });
    MZ.ui.panel(false); MZ.ui.modeChanged(); return true;
  };
  MZ.startRemove = function () { Object.assign(MZ.build, { mode: 'remove', key: null, target: 0 }); MZ.ui.panel(false); MZ.ui.modeChanged(); };
  MZ.cancelBuild = function () { if (MZ.build.mode === 'none') return; MZ.build.mode = 'none'; hidePreview(); MZ.ui.modeChanged(); };
  MZ.rotate = function () { if (MZ.build.mode === 'place') MZ.build.r = (MZ.build.r + 1) % 4; };
  MZ.placeHere = function () {
    const b = MZ.build;
    if (b.mode !== 'place') return false;
    if (MZ.BUILDS[b.key].track) return MZ.metro.trackPick();
    if (!b.ok) { MZ.ui.notice('ここには置けない（' + b.reason + '）'); return false; }
    const key = b.key;
    if (!MZ.place(key, b.gx, b.gz, b.r)) return false;
    if (!MZ.afford(MZ.BUILDS[key].cost)) { MZ.cancelBuild(); MZ.ui.notice('材料が足りなくなったので、建てるのを終わる'); }
    return true;
  };
  MZ.removeHere = function () {
    const b = MZ.build;
    if (b.mode !== 'remove' || !b.target) return false;
    if (Tn.byId[b.target].t === 'hut') { MZ.ui.notice('小屋はこわせない'); return false; }
    return MZ.remove(b.target);
  };

  Tn.updatePreview = function () {
    const b = MZ.build, W = MZ.world;
    if (b.mode === 'none') return;
    const p = MZ.player.rayPoint();
    if (b.mode === 'place' && MZ.BUILDS[b.key].track) { MZ.metro.trackPreview(p); hidePreview(); return; }   // 線路：2 つを指して引く（β0.6.3）
    if (b.mode === 'place') {
      b.msg = '';
      const d = MZ.BUILDS[b.key];
      let w = d.w, dd = w;
      if (d.over) { const q = H.dims(b.key, b.r); w = q.fw; dd = q.fd; }
      b.gx = Math.round(p.x / C + N / 2 - w / 2); b.gz = Math.round(p.z / C + N / 2 - dd / 2);
      if (d.wide) { const sn = Tn.snapWide(b.key, b.gx, b.gz); b.gx = sn[0]; b.gz = sn[1]; }   // となりの大通りがあれば、その 3 マスの並びにそろえる
      if (d.over) { const sn = Tn.snapHwy(b.key, b.gx, b.gz, b.r); b.gx = sn[0]; b.gz = sn[1]; }   // となりの高速道路の口があれば、向かい合わせにそろえる
      const r = Tn.canPlace(b.key, b.gx, b.gz, b.r); b.ok = r.ok; b.reason = r.reason;
      const m = pvMesh(b.key);
      m.position.set((b.gx - N / 2) * C + w * C / 2, d.over ? 0 : 0.02, (b.gz - N / 2) * C + dd * C / 2); m.rotation.y = b.r * Math.PI / 2; m.scaling.setAll(1);
      MZ.gfx.setPreviewOk(m, b.ok);
    } else {
      const gx = MZ.cellOf(p.x), gz = MZ.cellOf(p.z);
      let id = MZ.inWorld(gx, gz) ? W.owner[MZ.ci(gx, gz)] : 0;
      /* 高架の部品：視線が上の面（高さ T.hwyY）と交わるマスに部品があれば、それをねらう。地面のマスに建物が無いか、柱・坂の下のマスなら、地面のマスの部品 */
      const cp = MZ.player.camPos, cd = MZ.player.camDir;
      if (Tn.over.length && cd.y < -0.01 && cp.y > T.hwyY) {
        const t6 = (T.hwyY - cp.y) / cd.y, ox = MZ.cellOf(cp.x + cd.x * t6), oz = MZ.cellOf(cp.z + cd.z * t6), oi = MZ.inWorld(ox, oz) ? MZ.ci(ox, oz) : -1;
        if (oi >= 0 && W.ovOwner[oi]) id = W.ovOwner[oi];
      } else if (MZ.inWorld(gx, gz) && W.ovOwner[MZ.ci(gx, gz)] && (!id || W.ovSolid[MZ.ci(gx, gz)])) id = W.ovOwner[MZ.ci(gx, gz)];
      b.target = id;
      if (id) {
        const bd = Tn.byId[id], m = pvMesh(bd.t), c = center(bd);
        m.position.set(c[0], MZ.BUILDS[bd.t].over ? 0 : 0.02, c[1]); m.rotation.y = bd.r * Math.PI / 2; m.scaling.setAll(1.03); MZ.gfx.setPreviewOk(m, false);
      } else hidePreview();
    }
  };
  /* 大通りの吸いつき（β0.5.0 区切り 5）：置く位置（左上のマス gx, gz）のまわり SNAP_R（4）マス以内に大通り（wide）の部品があれば、いちばん近い部品の 3 マスの並び（部品の左上のマス ＋ 3 の倍数）にそろえた [gx, gz] を返す。
     無ければそのまま。大通りの部品だけ（ほかの建物は触らない）。見本の位置と建てる位置の両方がこれを通る（updatePreview） */
  const SNAP_R = 4;
  Tn.snapWide = function (key, gx, gz) {
    const d = MZ.BUILDS[key];
    if (!d || !d.wide) return [gx, gz];
    const w = d.w;
    let best = null, bd = Infinity;
    list().forEach(b => {
      if (!MZ.BUILDS[b.t].wide) return;
      const g = Tn.gpos(b), dx = gx - g[0], dz = gz - g[1], cheb = Math.max(Math.abs(dx), Math.abs(dz));
      if (cheb > SNAP_R) return;
      const e = dx * dx + dz * dz;
      if (e < bd) { bd = e; best = g; }
    });
    if (!best) return [gx, gz];
    return [best[0] + w * Math.round((gx - best[0]) / w), best[1] + w * Math.round((gz - best[1]) / w)];
  };
  /* 主人公から T.near + w m 以内にある仕事場か商店のうち、いちばん近い 1 つ（無ければ null）。画面の下の 1 行（#wk）に使う */
  Tn.nearWork = function () {
    const p = MZ.state.player; let best = null, bd = Infinity;
    list().concat(Tn.over.filter(b => MZ.BUILDS[b.t].hwy === 'ramp' || MZ.BUILDS[b.t].hwy === 'ic')).forEach(b => {
      const d = MZ.BUILDS[b.t]; if (!d.jobs && !d.shop && !d.power && !d.school && !d.staff && !d.transit && !d.horse && !d.parking && !d.car && !d.depot && d.hwy !== 'ramp' && d.hwy !== 'ic' && d.sub !== 'station') return;
      const c = center(b), dist = Math.hypot(c[0] - p.x, c[1] - p.z);
      if (dist <= T.near + (d.d || d.w) && dist < bd) { bd = dist; best = b; }
    });
    return best;
  };
  /* 主人公から建物 b への向き（北＝ +z、東＝ +x。八方位）と距離（m、四捨五入） */
  const DIRS = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  Tn.bearing = function (b) {
    const p = MZ.state.player, c = center(b), dx = c[0] - p.x, dz = c[1] - p.z;
    const a = Math.atan2(dx, dz), i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
    return { dir: DIRS[i], dist: Math.round(Math.hypot(dx, dz)) };
  };
  /* 主人公から T.near m 以内に、その種類の建物があるか */
  MZ.nearBuilding = function (t) {
    const p = MZ.state.player;
    return list().some(b => b.t === t && Math.hypot(center(b)[0] - p.x, center(b)[1] - p.z) <= T.near + MZ.BUILDS[t].w);
  };
})();

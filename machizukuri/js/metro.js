/* 荒野開拓記（仮） — 地下鉄（β0.6.3。5p 章）
   部品：車両基地（地上 8×8）・駅（地上の入口 2×2＋地下のホーム 4×36 マス＝8m×72m）・線路（地下。駅と駅を結ぶ。6m ごとの材料）。
   地上の入口と車両基地は建物（layers.ground。MZ.place）。地下のホームは入口から決まる（layers.under の { t:'subplat', st: 入口の id }）、
   線路は layers.under の { t:'track', c, f, to, pts }（c＝線の色の番号・f＝始まり（車両基地か前の駅）の id・to＝着く駅の id・pts＝世界の座標 m の折れ線）。
   線は MZ.state.lines＝[{ c: 色（0〜2）, d: 車両基地の id, s: [駅の id…] }]。ここは、幾何・線を引く・数え方・ホームに入る・電車・乗る（状態の流れ）。描くのは gfx/under.js。
   乗っているか・地下にいるか・電車の位置は保存しない（つづきからは入口の前）。 */
(function () {
  const MZ = window.MZ, T = MZ.T, N = T.chunk, C = T.cell;
  const Mt = MZ.metro = { mode: 'surface', cur: 0, map: false, mapH: 150, clock: 0, fade: null, ride: null, sel: null, ver: 0, rode: false, pickOpen: false, graceT: 0, hover: null, msg: '', INT: { x: 0, z: -2 } };
  Mt.COLORS = [{ name: '赤', hex: '#E8574B' }, { name: '青', hex: '#3FA7E0' }, { name: '黄', hex: '#F2C14E' }];
  const cellX = g => (g - N / 2) * C;   // 全体のマス → 世界の座標（そのマスの左・手前のふち）
  const Tn = () => MZ.town;
  const BD = t => MZ.BUILDS[t];

  /* ---------- 幾何（純粋） ---------- */
  /* 前（−z）の向き（向き r：rotation.y = r·π/2 のとき、(x,z) → (z, −x) を r 回） */
  Mt.front = r => { let x = 0, z = -1; for (let i = 0; i < (r & 3); i++) { const nx = z, nz = -x; x = nx; z = nz; } return [x, z]; };
  /* 部品 t（左上のマス gx, gz・向き r）の地下の形：中心・四角。駅は ax（ホームののびる向き 'x'＝東西・'z'＝南北）も。 */
  Mt.geom = (t, gx, gz, r) => {
    const d = BD(t), w = d.w, cx = cellX(gx) + w * C / 2, cz = cellX(gz) + w * C / 2;
    if (d.sub === 'depot') return { cx, cz, rect: { x0: cx - w * C / 2, x1: cx + w * C / 2, z0: cz - w * C / 2, z1: cz + w * C / 2 } };
    const ax = (r & 1) ? 'z' : 'x', L = 36, W = 4;
    return { cx, cz, ax, rect: ax === 'x' ? { x0: cx - L, x1: cx + L, z0: cz - W, z1: cz + W } : { x0: cx - W, x1: cx + W, z0: cz - L, z1: cz + L } };
  };
  const ovl = (a, b, m) => a.x0 < b.x1 + (m || 0) && a.x1 > b.x0 - (m || 0) && a.z0 < b.z1 + (m || 0) && a.z1 > b.z0 - (m || 0);
  Mt.rectsOverlap = ovl;
  const inR = (r, x, z, m) => x > r.x0 - (m || 0) && x < r.x1 + (m || 0) && z > r.z0 - (m || 0) && z < r.z1 + (m || 0);
  /* 穴のマス（地面のシェーダーが描かない）：駅の入口は 4 マスとも・車両基地は正面（−z）中央の 4×4 マス。b は建物（x,z は使わず、左上のマス g と向き） */
  Mt.isHole = (b, gx, gz) => {
    const d = BD(b.t); if (!d || !d.hole) return false;
    const g = Tn().gp[b.id]; if (!g) return false;
    let i = gx - g[0], j = gz - g[1]; const w = d.w;
    if (i < 0 || j < 0 || i >= w || j >= w) return false;
    if (d.sub === 'station') return true;
    for (let k = 0; k < (b.r & 3); k++) { const ni = w - 1 - j, nj = i; i = ni; j = nj; }   // 向きを 0 にもどす（(i, j) → (j, w−1−i) の逆）
    return i >= 2 && i <= 5 && j >= 0 && j <= 3;
  };
  const geomOf = b => { const g = Tn().gp[b.id]; return Mt.geom(b.t, g[0], g[1], b.r); };
  Mt.geomOf = geomOf;
  Mt.stations = () => Tn().all.filter(b => b.t === 'substation');
  Mt.depots = () => Tn().all.filter(b => b.t === 'metrodepot');
  Mt.lines = () => MZ.state.lines || (MZ.state.lines = []);
  Mt.lineOfStation = id => Mt.lines().findIndex(l => l.s.indexOf(id) >= 0);
  Mt.lineOfDepot = id => Mt.lines().findIndex(l => l.d === id);
  Mt.tracks = () => {
    const out = [];
    MZ.world.landKeys.forEach(k => { const ch = MZ.state.chunks[k]; if (ch) (ch.layers.under || []).forEach(u => { if (u.t === 'track') out.push(u); }); });
    return out;
  };
  Mt.plats = () => {
    const out = [];
    MZ.world.landKeys.forEach(k => { const ch = MZ.state.chunks[k]; if (ch) (ch.layers.under || []).forEach(u => { if (u.t === 'subplat') out.push(u); }); });
    return out;
  };
  /* 線の名前・駅の名前 */
  Mt.lineName = li => { const l = Mt.lines()[li]; return l ? Mt.COLORS[l.c].name + '線' : ''; };
  Mt.stName = id => { const li = Mt.lineOfStation(id); if (li < 0) return '駅'; return Mt.lineName(li) + ' ' + (Mt.lines()[li].s.indexOf(id) + 1) + ' 駅め'; };
  Mt.countStations = () => Mt.lines().reduce((a, l) => a + l.s.length, 0);

  /* 線 li の道すじ：{ pts:[{x,z}], cum:[], total, arc:{ 駅の id: 始まりからの長さ（m）}, stops:[0, a1, a2…] } */
  Mt.linePath = li => {
    const l = Mt.lines()[li]; if (!l) return null;
    const tr = Mt.tracks(), pts = [], arc = {}, stops = [0]; let cum = [0], total = 0;
    l.s.forEach((sid, k) => {
      const t = tr.find(q => q.c === l.c && q.to === sid); if (!t) return;
      t.pts.forEach((p, i) => {
        if (k === 0 && i === 0) { pts.push({ x: p[0], z: p[1] }); return; }
        if (i === 0) return;
        const a = pts[pts.length - 1]; total += Math.hypot(p[0] - a.x, p[1] - a.z); pts.push({ x: p[0], z: p[1] }); cum.push(total);
      });
      arc[sid] = total; stops.push(total);
    });
    return { pts, cum, total, arc, stops };
  };
  Mt.pointOn = (path, s) => {
    const p = path.pts, c = path.cum; if (!p.length) return { x: 0, z: 0 };
    if (s <= 0) return { x: p[0].x, z: p[0].z };
    for (let i = 1; i < p.length; i++) if (s <= c[i] || i === p.length - 1) { const k = Math.min(1, Math.max(0, (s - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]))); return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * k, z: p[i - 1].z + (p[i].z - p[i - 1].z) * k }; }
    return { x: p[p.length - 1].x, z: p[p.length - 1].z };
  };

  /* ---------- 置く決まり（駅・車両基地） ---------- */
  Mt.canPlaceSub = (key, gx, gz, r) => {
    const d = BD(key), W = MZ.world, Tw = Tn();
    const g = Mt.geom(key, gx, gz, r || 0);
    if (d.sub === 'station') {
      /* 道に面している：入口（2×2）のとなりのマスに道 */
      let road = false;
      for (let i = -1; i <= 2 && !road; i++) for (let j = -1; j <= 2; j++) {
        if ((i >= 0 && i <= 1 && j >= 0 && j <= 1) || ((i === -1 || i === 2) && (j === -1 || j === 2))) continue;
        const ci = MZ.ci(gx + i, gz + j); if (ci < 0) continue;
        const id = W.owner[ci], b = id && Tw.byId[id];
        if (b && BD(b.t).road) { road = true; break; }
      }
      if (!road) return { ok: false, reason: '道に面していない（入口は道のとなりに）' };
      /* 地下のホームは土地の中 */
      for (let x = g.rect.x0 + 1; x < g.rect.x1; x += C) for (let z = g.rect.z0 + 1; z < g.rect.z1; z += C) if (!MZ.landAt(MZ.cellOf(x), MZ.cellOf(z))) return { ok: false, reason: '地下のホームが土地の外に出る' };
    }
    for (const o of Tw.all) {
      const od = BD(o.t); if (!od.sub || od.sub === 'track') continue;
      if (ovl(g.rect, geomOf(o).rect, 0.01)) return { ok: false, reason: od.sub === 'depot' ? '地下で車両基地と重なる' : '地下でほかのホームと重なる' };
    }
    return { ok: true, reason: '' };
  };

  /* ---------- 置いた・こわした ---------- */
  Mt.onPlace = b => {
    const d = BD(b.t), s = MZ.state;
    if (d.sub === 'station') {
      const key = Tn().ck[b.id], ch = s.chunks[key], g = Tn().gp[b.id], c = key.indexOf(','), cx = +key.slice(0, c), cz = +key.slice(c + 1);
      ch.layers.under.push({ id: s.nextId++, t: 'subplat', st: b.id, x: g[0] - cx * N, z: g[1] - cz * N, r: b.r });
    }
    Mt.ver++;
    if (MZ.gfx.assets && MZ.gfx.assets.underCheck) MZ.gfx.assets.underCheck();   // 地下の組（ホーム・電車・車両基地の近く用）は、最初の駅か車両基地を建てたときに読む
  };
  const refundTrack = t => {
    const inv = MZ.state.inv, c = BD('subtrack').cost, n = Math.ceil(Mt.trackLen(t.pts) / T.subSeg), back = [];
    Object.keys(c).forEach(k => { const q = Math.floor(c[k] * n / 2); if (q > 0) { inv[k] += q; back.push(MZ.ITEMS[k] + q); } });
    return back;
  };
  Mt.trackLen = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  const dropUnder = pred => { MZ.world.landKeys.forEach(k => { const ch = MZ.state.chunks[k]; if (!ch) return; const L = ch.layers.under; for (let i = L.length - 1; i >= 0; i--) if (pred(L[i])) L.splice(i, 1); }); };
  /* 駅・車両基地をこわす前に呼ぶ：地下のホーム・つながる線路をかたづける（駅は、その駅から先の線を切る。車両基地は線ぜんぶ） */
  Mt.onRemove = b => {
    const d = BD(b.t), s = MZ.state, ls = Mt.lines(), tr = Mt.tracks(), drop = new Set(), back = [];
    if (Mt.mode !== 'surface') Mt.forceSurface();
    if (d.sub === 'depot') {
      const li = Mt.lineOfDepot(b.id);
      if (li >= 0) { const l = ls[li]; tr.filter(t => t.c === l.c).forEach(t => drop.add(t)); ls.splice(li, 1); }
    } else if (d.sub === 'station') {
      dropUnder(u => u.t === 'subplat' && u.st === b.id);
      const li = Mt.lineOfStation(b.id);
      if (li >= 0) {
        const l = ls[li], k = l.s.indexOf(b.id), gone = l.s.slice(k);
        tr.filter(t => t.c === l.c && gone.indexOf(t.to) >= 0).forEach(t => drop.add(t));
        l.s = l.s.slice(0, k);
      }
    }
    drop.forEach(t => { refundTrack(t).forEach(x => back.push(x)); });
    dropUnder(u => drop.has(u));
    Mt.sel = null; Mt.ver++;
    if (MZ.gfx.looks && MZ.gfx.looks.relineAll) MZ.gfx.looks.relineAll();
    return back;
  };

  /* ---------- 線を引く ---------- */
  const SAMP = 2;
  /* 道すじ：A・B は { x, z, ax?（'x'|'z'＝その駅のホームののびる向き）, ids:[通れる駅・車両基地の id] }。まっすぐか L 字（先にどちらを通るかは、ホームの向きに合うほうを先に）。通れなければ null */
  Mt.route = (A, B, skip) => {
    const ax0 = A.ax, bx0 = B.ax, opt = [];
    if (A.x === B.x || A.z === B.z) opt.push([[A.x, A.z], [B.x, B.z]]);
    else {
      const o1 = { pts: [[A.x, A.z], [B.x, A.z], [B.x, B.z]], f: 'x', l: 'z' }, o2 = { pts: [[A.x, A.z], [A.x, B.z], [B.x, B.z]], f: 'z', l: 'x' };
      const sc = o => (ax0 === o.f ? 1 : 0) + (bx0 === o.l ? 1 : 0);
      (sc(o2) > sc(o1) ? [o2, o1] : [o1, o2]).forEach(o => opt.push(o.pts));
    }
    const blocks = [];
    Tn().all.forEach(o => { const od = BD(o.t); if (od.sub !== 'station' && od.sub !== 'depot') return; if (skip.indexOf(o.id) >= 0) return; blocks.push(geomOf(o).rect); });
    for (const pts of opt) {
      let ok = true;
      for (let i = 1; i < pts.length && ok; i++) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / SAMP));
        for (let k = 0; k <= n && ok; k++) {
          const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n;
          if (!MZ.landAt(MZ.cellOf(x), MZ.cellOf(z))) ok = false;
          else if (blocks.some(r => inR(r, x, z, 1.5))) ok = false;
        }
      }
      if (ok) return pts;
    }
    return null;
  };
  const endOf = (kind, id) => {
    const b = Tn().byId[id]; if (!b) return null;
    const g = geomOf(b); return { x: g.cx, z: g.cz, ax: g.ax, ids: [id], b };
  };
  /* 線の始まりに使えるか（車両基地：線がまだ無い／駅：その線の最後の駅）。{ ok, reason, kind, id, li } */
  Mt.startOf = (kind, id) => {
    const ls = Mt.lines();
    if (kind === 'depot') {
      if (Mt.lineOfDepot(id) >= 0) return { ok: false, reason: 'この車両基地はもう線を引いてある（1 つで線 1 本）' };
      if (ls.length >= T.subLines) return { ok: false, reason: '線は ' + T.subLines + ' 本まで' };
      return { ok: true, reason: '', kind, id, li: -1 };
    }
    const li = Mt.lineOfStation(id);
    if (li < 0) return { ok: false, reason: 'この駅はどの線にも入っていない（車両基地から引く）' };
    if (ls[li].s[ls[li].s.length - 1] !== id) return { ok: false, reason: 'この駅は線の端ではない' };
    if (ls[li].s.length >= T.subStations) return { ok: false, reason: '1 本の線に駅は ' + T.subStations + ' こまで' };
    return { ok: true, reason: '', kind, id, li };
  };
  /* 引く：始まり（kind・id）から駅 to へ。cost は材料。{ ok, reason, len, n, cost, pts } を返す（実際に引くのは MZ.metro.draw） */
  Mt.plan = (kind, id, to) => {
    const st = Mt.startOf(kind, id); if (!st.ok) return st;
    const tb = Tn().byId[to]; if (!tb || tb.t !== 'substation') return { ok: false, reason: '次は駅を指す' };
    if (Mt.lineOfStation(to) >= 0) return { ok: false, reason: 'この駅はもう線に入っている' };
    const A = endOf(kind, id), B = endOf('station', to);
    if (!A || !B) return { ok: false, reason: '駅が見つからない' };
    const pts = Mt.route(A, B, [id, to]);
    if (!pts) return { ok: false, reason: '道すじが通れない（ほかのホーム・車両基地・土地の外）' };
    const len = Mt.trackLen(pts), n = Math.ceil(len / T.subSeg), cost = {}, c = BD('subtrack').cost;
    Object.keys(c).forEach(k => { cost[k] = c[k] * n; });
    if (!MZ.afford(cost)) return { ok: false, reason: '材料が足りない', len, n, cost, pts };
    return { ok: true, reason: '', len, n, cost, pts, li: st.li };
  };
  Mt.draw = (kind, id, to) => {
    const p = Mt.plan(kind, id, to); if (!p.ok) { if (p.reason) MZ.ui.notice(p.reason, 'warn'); return p; }
    const s = MZ.state, ls = Mt.lines();
    Object.keys(p.cost).forEach(k => { s.inv[k] -= p.cost[k]; });
    let li = p.li, from = id;
    if (li < 0) { const used = new Set(ls.map(l => l.c)); let c = 0; while (used.has(c)) c++; ls.push({ c, d: id, s: [] }); li = ls.length - 1; }
    const l = ls[li], first = p.pts[0], key = MZ.chunkOfCell(MZ.cellOf(first[0]), MZ.cellOf(first[1]));
    s.chunks[key.key].layers.under.push({ id: s.nextId++, t: 'track', c: l.c, f: from, to, x: key.lx, z: key.lz, pts: p.pts.map(q => [q[0], q[1]]) });
    l.s.push(to);
    Mt.sel = null; Mt.ver++; Tn().recalc(); MZ.saveNow(); MZ.ui.dirty = true;
    if (MZ.gfx.looks && MZ.gfx.looks.relineAll) MZ.gfx.looks.relineAll();   // 入口・車両基地の近く用の帯の色
    MZ.ui.notice(Mt.lineName(li) + 'を引いた（' + Math.round(p.len) + 'm・' + Mt.stName(to) + '）');
    p.li = li;
    return p;
  };
  /* ねらった所（世界の座標）が何か：{ kind: 'depot'|'station', id } か null。駅は入口のまわり 3m か、地下のホームの四角の中 */
  Mt.pointAt = (x, z) => {
    let best = null;
    Tn().all.forEach(b => {
      const d = BD(b.t); if (d.sub !== 'station' && d.sub !== 'depot') return;
      const g = geomOf(b);
      if (inR(g.rect, x, z, 0.5)) best = { kind: d.sub, id: b.id };
    });
    return best;
  };
  /* 線路をえらんでいる間の「ねらい」（updatePreview から。p は画面の真ん中の地面の点）。MZ.build.ok・msg を決める */
  Mt.trackPreview = p => {
    const b = MZ.build, h = Mt.pointAt(p.x, p.z); Mt.hover = h; b.msg = '';
    if (!Mt.sel) {
      if (!h) { b.ok = false; b.reason = ''; b.msg = '線の始まり（車両基地か、線の端の駅）を指して「置く」'; return; }
      const st = Mt.startOf(h.kind, h.id); b.ok = st.ok; b.reason = st.reason;
      b.msg = st.ok ? (h.kind === 'depot' ? '車両基地：ここから線を引く（置く）' : Mt.lineName(st.li) + 'の端の駅：ここからのばす（置く）') : '';
      return;
    }
    if (!h || h.kind !== 'station') { b.ok = false; b.reason = ''; b.msg = '次の駅を指して「置く」（もう一度同じ所を指して置くと、えらびなおし）'; return; }
    if (h.id === Mt.sel.id) { b.ok = true; b.reason = ''; b.msg = 'いま始まりにえらんでいる所（置くと、えらびなおし）'; return; }
    const pl = Mt.plan(Mt.sel.kind, Mt.sel.id, h.id); b.ok = pl.ok; b.reason = pl.reason;
    b.msg = pl.ok ? '引く：長さ ' + Math.round(pl.len) + 'm（材料 コンクリート ' + pl.cost.concrete + '・鋼材 ' + pl.cost.steel + '）' : '';
  };
  Mt.trackPick = () => {
    const b = MZ.build, h = Mt.hover;
    if (!h) { MZ.ui.notice('車両基地か駅を指す', 'warn'); return false; }
    if (!Mt.sel) {
      const st = Mt.startOf(h.kind, h.id);
      if (!st.ok) { MZ.ui.notice(st.reason, 'warn'); return false; }
      Mt.sel = { kind: h.kind, id: h.id }; Mt.ver++; MZ.ui.notice('始まりをえらんだ。次の駅を指して「置く」'); return true;
    }
    if (h.id === Mt.sel.id) { Mt.sel = null; Mt.ver++; MZ.ui.notice('えらびなおす'); return true; }
    if (h.kind !== 'station') { MZ.ui.notice('次は駅を指す', 'warn'); return false; }
    const r = Mt.draw(Mt.sel.kind, Mt.sel.id, h.id);
    if (r.ok && !MZ.afford(BD('subtrack').cost)) { MZ.cancelBuild(); MZ.ui.notice('材料が足りなくなったので、引くのを終わる'); }
    return !!r.ok;
  };
  Mt.trackHint = () => (MZ.build.msg || '') + (MZ.build.ok || !MZ.build.reason ? '' : '　<em>' + MZ.build.reason + '</em>');

  /* ---------- 電車（時刻から位置を決める簡単な形） ---------- */
  /* 着く・出るのにかかる秒・電車を出す／消す所（電車の真ん中とホームの中心の距離 m）。電車は長さ 80m（真ん中から 40m）で、トンネルの突き当たりは 44m なので、
     84m より先で出し入れしないと、最後尾（着くときは先頭）がホームの中で急に消える・現れる（β0.6.7 で 4 秒・60m から直した） */
  const SPAN = 8, SRUN = 90; Mt.SPAN = SPAN;
  /* 駅 stId のホームの電車：{ present, u（電車の真ん中のホームの中心からの位置 m。のびる向きが +）, open（扉 0〜1）, phase, state }。駅が線に入っていなければ来ない */
  Mt.trainState = (stId, t) => {
    if (Mt.lineOfStation(stId) < 0) return { present: false, u: 0, open: 0, phase: 0, state: 'none' };
    const E = T.trainEvery, O = T.trainOpen, off = (stId * 7) % E, ph = (((t + off) % E) + E) % E;
    if (ph < O) return { present: true, u: 0, open: Math.max(0, Math.min(1, ph - 0.3, O - 0.3 - ph)), phase: ph, state: 'stop' };
    if (ph < O + SPAN) { const e = (ph - O) / SPAN; return { present: true, u: SRUN * e * e, open: 0, phase: ph, state: 'leave' }; }
    if (ph > E - SPAN) { const e = (ph - (E - SPAN)) / SPAN; return { present: true, u: -SRUN * (1 - e) * (1 - e), open: 0, phase: ph, state: 'arrive' }; }
    return { present: false, u: 0, open: 0, phase: ph, state: 'away' };
  };
  /* 線 li の電車の点（地図用）：車両基地から最後の駅まで往復。駅ごとに扉の秒だけ止まり、駅と駅の間は max(20 秒, 距離 ÷ 速さ) */
  Mt.lineTrain = (li, t) => {
    const path = Mt.linePath(li); if (!path || !path.pts.length) return null;
    const st = path.stops, n = st.length, O = T.trainOpen, E = T.trainEvery;
    const seq = []; for (let k = 0; k < n; k++) seq.push(k); for (let k = n - 2; k >= 1; k--) seq.push(k);
    if (n < 2) return Mt.pointOn(path, 0);
    const segs = []; let tot = 0;
    for (let i = 0; i < seq.length; i++) {
      const a = seq[i], b = seq[(i + 1) % seq.length], h = Math.abs(st[b] - st[a]), hop = Math.max(E - O, h / T.trainSpeed);
      segs.push({ a, b, t0: tot, dwell: O, hop }); tot += O + hop;
    }
    let q = ((t % tot) + tot) % tot;
    for (const sg of segs) {
      if (q < sg.dwell) return Mt.pointOn(path, st[sg.a]);
      q -= sg.dwell;
      if (q < sg.hop) { const e = q / sg.hop, k = e * e * (3 - 2 * e); return Mt.pointOn(path, st[sg.a] + (st[sg.b] - st[sg.a]) * k); }
      q -= sg.hop;
    }
    return Mt.pointOn(path, 0);
  };

  /* ---------- ホームの座標 ---------- */
  /* ホームの局所座標（u＝のびる向き・v＝のびる向きに直角。階段の側が −）。世界 ⇄ 局所 */
  Mt.toLocal = (g, x, z) => g.ax === 'x' ? [x - g.cx, z - g.cz] : [z - g.cz, g.cx - x];
  Mt.toWorld = (g, u, v) => g.ax === 'x' ? [g.cx + u, g.cz + v] : [g.cx - v, g.cz + u];
  Mt.platYaw = g => g.ax === 'x' ? 0 : -Math.PI / 2;   // 局所のむき（v の正のほう＝線路のほう）を向く yaw
  Mt.STAIR = [0, -7.5];   // 階段の足もと（u, v）（コードの形のホーム。壁がわの真ん中）
  Mt.STAIR_G = { u: [-3.6, -2.2], v0: -4.15, hw: 1.6, ub: [-2.2, 3.1] };   // GLB のホーム：階段は島の真ん中（u −2.7〜+2.76・幅 2.4、てすりの壁まで 2.7）。足もと（u の範囲 u・v は v0 ± hw）に入ると上がる。階段の上は歩けない（ub の範囲）
  Mt.PLAT_V = [-7.6, -0.7];   // 歩ける v の範囲（島式ホーム 7.0m の幅。β0.6.6 で 3.0m から広げた。置くときの地下の四角 8m は変えていない＝駅の中は駅ごとに別の場面なので、となりの駅と重ならない）
  const glbPlat = () => !!(MZ.gfx.under && MZ.gfx.under.platGlb);
  const curStation = () => Tn().byId[Mt.cur];
  const curGeom = () => { const b = curStation(); return b ? geomOf(b) : null; };
  Mt.clampPlat = (x, z) => {
    const g = curGeom(); if (!g) return [x, z];
    const q = Mt.toLocal(g, x, z), u = Math.max(-35.4, Math.min(35.4, q[0]));
    let v = Math.max(Mt.PLAT_V[0], Math.min(Mt.PLAT_V[1], q[1]));
    if (glbPlat()) { const S = Mt.STAIR_G; if (u > S.ub[0] && u < S.ub[1] && Math.abs(v - S.v0) < S.hw) v = v > S.v0 ? S.v0 + S.hw : S.v0 - S.hw; }   // 階段（島の真ん中）の上は歩けない：左右のわきを通る
    return Mt.toWorld(g, u, v);
  };
  /* 入口の前の地上の場所（保存・降りるとき）：{ x, z, yaw } */
  Mt.exitSpot = b => {
    const g = geomOf(b), W = MZ.world, f = Mt.front(b.r), dirs = [f, [-f[0], -f[1]], [f[1], -f[0]], [-f[1], f[0]]];
    for (let dist = 3.4; dist < 9; dist += 1) for (const dv of dirs) {
      const x = g.cx + dv[0] * dist, z = g.cz + dv[1] * dist;
      if (!W.solidAtPoint(x, z) && W.inLand(x, z, 1)) return { x, z, yaw: Math.atan2(dv[0], dv[1]) };
    }
    return { x: g.cx + f[0] * 3.4, z: g.cz + f[1] * 3.4, yaw: Math.atan2(f[0], f[1]) };
  };
  Mt.groundSpot = () => { const b = curStation() || (Mt.ride && Tn().byId[Mt.ride.from]); return b ? Mt.exitSpot(b) : null; };

  /* ---------- 状態の流れ（暗転・ホームに入る・乗る・降りる） ---------- */
  const $ = s => document.querySelector(s);
  const fadeEl = () => $('#fade');
  /* 暗転：T.subFade 秒（暗くなる半分・明るくなる半分）。真っ暗になった所で fn を呼ぶ */
  Mt.fadeDo = fn => {
    if (Mt.fade) return false;
    Mt.fade = { t: 0, fn, phase: 'out' };
    return true;
  };
  const fadeStep = dt => {
    const f = Mt.fade, h = T.subFade / 2, el = fadeEl();
    if (!f) { if (el && el.style.opacity !== '0') el.style.opacity = '0'; return; }
    f.t += dt;
    if (f.phase === 'out') {
      if (f.t >= h) { f.phase = 'in'; f.t = Math.min(f.t - h, h); f.fn(); }
      else if (el) el.style.opacity = String(f.t / h);
    }
    if (f.phase === 'in') {
      if (f.t >= h) { Mt.fade = null; if (el) el.style.opacity = '0'; }
      else if (el) el.style.opacity = String(1 - f.t / h);
    }
  };
  const P = () => MZ.player;
  const setMode = m => {
    Mt.mode = m; document.body.classList.toggle('under', m !== 'surface');
    if (MZ.gfx.under) MZ.gfx.under.setMode(m);
    MZ.ui.dirty = true;
  };
  /* 地上の入口の階段を下りる：ホームに出る */
  Mt.enter = stId => {
    const b = Tn().byId[stId]; if (!b || b.t !== 'substation' || Mt.mode !== 'surface' || Mt.fade) return false;
    Mt.fadeDo(() => {
      if (P().riding) MZ.ride(null);
      Mt.arrive(stId, false);
    });
    return true;
  };
  /* ホームに立つ（暗転の最中に呼ぶ）。fromTrain：電車から降りた */
  Mt.arrive = (stId, fromTrain) => {
    const b = Tn().byId[stId], g = geomOf(b), s = MZ.state.player, pl = P();
    Mt.cur = stId; Mt.ride = null; Mt.pickOpen = false; MZ.ui.modal = false; hidePick();
    const w = Mt.toWorld(g, fromTrain ? 9 : 8, -2.0);
    s.x = w[0]; s.z = w[1]; s.yaw = Mt.platYaw(g); s.pitch = 0;
    pl.baseY = -T.subDepth; pl.moving = false; pl.mv = [0, 0]; pl.keys = {}; pl.hitHeld = false;
    Mt.graceT = 1.0;
    if (MZ.gfx.under) MZ.gfx.under.buildPlatform(b);
    setMode('platform');
    if (fromTrain) Mt.rode = true;
  };
  /* 階段を上がる：地上の入口の前に出る */
  Mt.exit = () => {
    if (Mt.mode !== 'platform' || Mt.fade) return false;
    Mt.fadeDo(() => { Mt.toSurface(); });
    return true;
  };
  Mt.toSurface = () => {
    const b = curStation() || (Mt.ride && Tn().byId[Mt.ride.from]), pl = P(), s = MZ.state.player;
    if (b) { const sp = Mt.exitSpot(b); s.x = sp.x; s.z = sp.z; s.yaw = sp.yaw; s.pitch = 0; }
    pl.baseY = 0; Mt.ride = null; Mt.pickOpen = false; MZ.ui.modal = false; hidePick();
    if (MZ.gfx.under) MZ.gfx.under.dropPlatform();
    setMode('surface'); Mt.cur = 0; Mt.graceT = 1.5;
  };
  /* 駅や線をこわすときなど：暗転なしで地上へ */
  Mt.forceSurface = () => { Mt.fade = null; const el = fadeEl(); if (el) el.style.opacity = '0'; Mt.toSurface(); };
  /* ホームで、電車に乗れるか（電車が止まって扉が開いている間。島式ホームは 7m の幅で、電車は 80m あるので、どこにいても扉は近い）。
     前は、線路がわの縁の近くだけ乗れて、扉が開いていても縁から離れているとボタンが「電車を待つ」のままだった（β0.6.3 区切り 4 で直した） */
  Mt.trainReady = () => { if (Mt.mode !== 'platform') return false; const ts = Mt.trainState(Mt.cur, Mt.clock); return ts.present && ts.open >= 0.5 && ts.state === 'stop'; };
  Mt.canBoard = () => {
    if (!Mt.trainReady()) return false;
    const g = curGeom(); if (!g) return false;
    const ts = Mt.trainState(Mt.cur, Mt.clock), s = MZ.state.player, q = Mt.toLocal(g, s.x, s.z);
    return Math.abs(q[0] - ts.u) < T.trainCars * T.trainCar / 2 - 1;
  };
  Mt.nearStairs = () => {
    if (Mt.mode !== 'platform') return false;
    const g = curGeom(); if (!g) return false;
    const s = MZ.state.player, q = Mt.toLocal(g, s.x, s.z);
    if (glbPlat()) { const S = Mt.STAIR_G; return q[0] >= S.u[0] && q[0] <= S.u[1] && Math.abs(q[1] - S.v0) <= S.hw; }
    return Math.hypot(q[0] - Mt.STAIR[0], q[1] - Mt.STAIR[1]) < 2.3;
  };
  /* 行き先の駅（同じ線の駅。いまの駅以外）：[{ id, name, dist, sec }] */
  Mt.destinations = from => {
    const li = Mt.lineOfStation(from); if (li < 0) return [];
    const path = Mt.linePath(li), l = Mt.lines()[li];
    return l.s.filter(id => id !== from && path.arc[id] !== undefined).map(id => {
      const dist = Math.abs(path.arc[id] - path.arc[from]);
      return { id, name: Mt.stName(id), dist, sec: Math.min(T.trainMax, Math.max(2, dist / T.trainSpeed)) };
    });
  };
  Mt.openPick = () => {
    if (Mt.mode !== 'platform' || Mt.pickOpen) return false;
    const ds = Mt.destinations(Mt.cur); if (!ds.length) { MZ.ui.notice('行き先の駅がない（線に駅をふやす）', 'warn'); return false; }
    Mt.pickOpen = true; MZ.ui.modal = true;
    const box = $('#subPick'), list = $('#subList'); if (!box) return true;
    list.innerHTML = ds.map(d => '<button class="act" data-to="' + d.id + '">' + d.name + '　' + Math.round(d.dist) + 'm・' + Math.ceil(d.sec) + ' 秒</button>').join('') + '<button class="act sub" data-to="0">やめる</button>';
    box.hidden = false;
    return true;
  };
  function hidePick() { const box = $('#subPick'); if (box) box.hidden = true; }
  Mt.closePick = () => { Mt.pickOpen = false; MZ.ui.modal = false; hidePick(); };
  /* 電車に乗る：行き先 to の駅へ。車内の一人称で dist ÷ 速さ秒（trainMax まで）走る */
  Mt.board = to => {
    if (Mt.mode !== 'platform' || Mt.fade) return false;
    const from = Mt.cur, ds = Mt.destinations(from), d = ds.find(x => x.id === to);
    if (!d) return false;
    Mt.closePick();
    Mt.fadeDo(() => {
      const s = MZ.state.player, pl = P();
      Mt.ride = { from, to, li: Mt.lineOfStation(from), dist: d.dist, dur: d.sec, t: 0, skip: false };
      s.x = Mt.INT.x; s.z = Mt.INT.z; s.yaw = 0; s.pitch = 0; pl.baseY = -T.subDepth; pl.moving = false; pl.mv = [0, 0];
      if (MZ.gfx.under) { MZ.gfx.under.dropPlatform(); MZ.gfx.under.buildInterior(); }
      setMode('train');
    });
    return true;
  };
  /* 着くまでとばす */
  Mt.skip = () => { if (Mt.mode === 'train' && Mt.ride) Mt.ride.t = Mt.ride.dur; };
  /* E キー・ボタン：いまの場所でできること */
  Mt.action = () => {
    if (Mt.fade || Mt.pickOpen) return false;
    if (Mt.mode === 'train') { Mt.skip(); return true; }
    if (Mt.mode !== 'platform') return false;
    if (Mt.canBoard()) return Mt.openPick();
    if (Mt.nearStairs()) return Mt.exit();
    const ts = Mt.trainState(Mt.cur, Mt.clock);
    MZ.ui.notice(ts.state === 'none' ? 'この駅は線につながっていない（電車は来ない）' : ts.present && ts.open >= 0.5 ? '扉のそば（線路がわの縁）へ寄ると乗れる' : '電車を待つ（' + T.trainEvery + ' 秒おきに着く）', 'warn');
    return false;
  };

  /* ---------- 毎フレーム ---------- */
  /* 地図になるか：地下の部品（車両基地・駅・線路）をえらんでいるとき */
  const wantMap = () => { const b = MZ.build; return b.mode === 'place' && !!b.key && !!BD(b.key) && !!BD(b.key).sub; };
  Mt.MAP_H = 150; Mt.mapX = () => MZ.state.player.x; Mt.mapZ = () => MZ.state.player.z;   // 地図のカメラの高さ・中心（主人公の足もと）
  Mt.step = dt => {
    if (!MZ.started) return;
    Mt.clock += dt;
    fadeStep(dt);
    if (Mt.graceT > 0) Mt.graceT -= dt;
    const wm = Mt.mode === 'surface' && wantMap();
    if (wm !== Mt.map) { Mt.map = wm; if (MZ.gfx.under) MZ.gfx.under.setMap(wm); }
    if (!wm && Mt.sel) { Mt.sel = null; Mt.ver++; }
    if (Mt.mode === 'surface') {
      /* 駅の入口の中に入ったら階段を下りる（建てている間は下りない） */
      if (!Mt.fade && !wm && MZ.build.mode === 'none' && !MZ.paused && !MZ.ui.modal && Mt.graceT <= 0 && !P().onHwy) {
        const s = MZ.state.player;
        for (const b of Tn().all) {
          if (b.t !== 'substation') continue;
          const g = geomOf(b);
          if (Math.abs(s.x - g.cx) < 1.8 && Math.abs(s.z - g.cz) < 1.8) { Mt.enter(b.id); break; }
        }
      }
    } else if (Mt.mode === 'platform') {
      const pl = P();
      if (!Mt.fade && !Mt.pickOpen && Mt.graceT <= 0 && Mt.nearStairs()) Mt.exit();
      const s = MZ.state.player, q = Mt.clampPlat(s.x, s.z); s.x = q[0]; s.z = q[1];
      if (pl) pl.baseY = -T.subDepth;
    } else if (Mt.mode === 'train' && Mt.ride && !Mt.fade) {
      Mt.ride.t += dt;
      if (Mt.ride.t >= Mt.ride.dur) { const to = Mt.ride.to; Mt.fadeDo(() => Mt.arrive(to, true)); }
    }
    if (MZ.gfx.under) MZ.gfx.under.update(dt);
    uiStep();
  };
  /* ボタン・文字（変わったときだけ書く） */
  let lastBtn = '';
  function uiStep() {
    const b = $('#bMetro'); if (!b) return;
    let txt = '', show = false;
    if (Mt.mode === 'platform') {
      if (Mt.canBoard()) { txt = '電車に乗る'; show = true; }
      else if (Mt.nearStairs()) { txt = '階段を上がる'; show = true; }
      else { txt = Mt.trainState(Mt.cur, Mt.clock).state === 'none' ? '電車は来ない' : '電車を待つ'; show = true; }
    } else if (Mt.mode === 'train') { txt = '着くまでとばす'; show = true; }
    show = show && !Mt.pickOpen;
    const sig = txt + show; if (sig === lastBtn) return; lastBtn = sig;
    b.hidden = !show; b.textContent = txt;
    const mt = $('#metroInfo'); if (mt) mt.hidden = true;
  }
  /* いまの状態の 1 行（画面の上。HUD） */
  Mt.infoText = () => {
    if (Mt.mode === 'platform') {
      const ts = Mt.trainState(Mt.cur, Mt.clock);
      return Mt.stName(Mt.cur) + '　' + (ts.state === 'none' ? '電車は来ない（線につながっていない）' : ts.present && ts.open >= 0.5 ? '電車が着いている（扉が開いている）' : ts.present ? (ts.state === 'arrive' ? '電車が入ってくる' : '電車が出ていく') : '電車を待っている（あと ' + Math.max(1, Math.ceil(T.trainEvery - ts.phase + (T.trainEvery - ((Mt.clock + (Mt.cur * 7) % T.trainEvery) % T.trainEvery) < 0 ? 0 : 0))) + ' 秒ほど）');
    }
    if (Mt.mode === 'train' && Mt.ride) return Mt.stName(Mt.ride.from) + ' → ' + Mt.stName(Mt.ride.to) + '　あと ' + Math.max(0, Math.ceil(Mt.ride.dur - Mt.ride.t)) + ' 秒';
    return '';
  };

  /* ---------- 起動・ボタン ---------- */
  Mt.init = () => {
    const bm = $('#bMetro');
    if (bm) { bm.addEventListener('pointerdown', e => { e.preventDefault(); if (MZ.started && !MZ.ui.open) Mt.action(); }); bm.addEventListener('contextmenu', e => e.preventDefault()); }
    const pk = $('#subList');
    if (pk) pk.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const to = +b.dataset.to; if (!to) Mt.closePick(); else Mt.board(to);
    });
    Mt.mode = 'surface'; Mt.cur = 0; Mt.map = false; Mt.fade = null; Mt.ride = null; Mt.sel = null; Mt.pickOpen = false; Mt.rode = false; document.body.classList.remove('under');
    Mt.ver++;
  };
})();

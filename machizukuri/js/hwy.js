/* 荒野開拓記（仮） — 高速道路の形（β0.6.1。β0.6.2 で分かれ道 hwyfork・インターチェンジ hwyic を足した。計算だけ。Babylon・ゲームの状態は使わない）
   高速道路の部品（建物の表 MZ.BUILDS の over: true の 5 種：hwy＝まっすぐ・hwycurve＝大きな曲がり・hwyramp＝出入口の坂・hwyfork＝分かれ道・hwyic＝インターチェンジ）の、
   マスの数・口（つながり）・道すじ（車と主人公の車が走る線）・柱を、部品の「そのままの向き（r=0）」で表にして持ち、回した向き r（0〜3）に直す。
   使うのは town.js（置く・つながり）、save.js（読み込みの調べ）、gfx/bus.js（高速の車）、player.js（主人公の車）、gfx/ground.js（柵の外）、models.js（形）。

   【座標】部品の箱は w×d マス（d が無ければ w）。そのままの向きで、箱の左上のマス (i, j)＝(0, 0)、i は +x、j は +z の向き。正面は −z（j = 0 の辺）。
   m（メートル）の座標は箱の中心が原点（x が右・z がうしろ）。回す r：1 回まわすと、マス (i, j) は (j, w−1−i)、箱の幅と奥行きは入れかわる（モデルの rotation.y = r·π/2 と同じ向き：(x, z) → (z, −x)）。
   向き dir：0＝+x、1＝+z、2＝−x、3＝−z（口がどちらへ向くか）。 */
(function () {
  const MZ = window.MZ, T = MZ.T, C = T.cell;
  const H = MZ.HWY = {};
  const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
  H.DX = DX; H.DZ = DZ;
  const Y = T.hwyY;

  /* 部品の寸法（回す前）。w・d はマスの数 */
  H.size = key => { const d = MZ.BUILDS[key]; return { w: d.w, d: d.d || d.w }; };
  /* 回したあとの寸法 */
  H.dims = (key, r) => { const s = H.size(key); return (r & 1) ? { fw: s.d, fd: s.w } : { fw: s.w, fd: s.d }; };
  /* マス (i, j)（箱 w×d）を r 回まわす */
  H.rotCell = (i, j, w, d, r) => {
    for (let k = 0; k < (r & 3); k++) { const ni = j, nj = w - 1 - i; i = ni; j = nj; const t = w; w = d; d = t; }
    return [i, j];
  };
  /* m の点 (x, z)（箱の中心が原点）を r 回まわす：(x, z) → (z, −x) */
  H.rotPt = (x, z, r) => {
    for (let k = 0; k < (r & 3); k++) { const nx = z, nz = -x; x = nx; z = nz; }
    return [x, z];
  };

  /* ---- 形の表（回す前） ----
     ports：口（6 マスの辺）。s は辺（F＝正面 −z・B＝うしろ +z・L＝−x・R＝+x）、a は辺の上の始まりのマス、lv は 1＝高架の高さ（部品どうしがつながる）・0＝地面（出入口の正面。つながらない）。
     path：道すじ（口 0 から口 1 へ。箱の中心が原点の m。y は上の面の高さ）。piers：柱の位置（m）・向きの角（ラジアン。柱の笠木が道をよこぎる向き）・高さの種類 */
  const R30 = 30, ARC = 6;   // 曲がり：中心線の半径 30m、道すじは 6 区間（15 度ずつ）
  const curveW = MZ.BUILDS.hwycurve.w * C / 2;   // 箱の半分（m）
  const curvePath = []; for (let k = 0; k <= ARC; k++) { const f = k / ARC * Math.PI / 2; curvePath.push({ x: -curveW + R30 * Math.cos(f), z: -curveW + R30 * Math.sin(f), y: Y }); }
  const ss = t => t * t * (3 - 2 * t);   // なめらかな 0→1
  /* 分かれ道（18×18）：幹（正面 F a=6。x=0）が、幹の口から 6m 進んだ所（z=−12）から S 字に分かれ、うしろ（B）の a=0（x=−12）と a=12（x=+12）の 2 本の枝になる。中心どうし 24m（間に 12m の空き）。
     道すじは 2 本（0＝幹→a=0 の枝、1＝幹→a=12 の枝）。GLB の S 字（x = ±12 × ss((z+18)/36)）にそろえてある：幹の 6m の所（分かれ始め）で 2 本は ±0.9m はなれている（左右の判断は 2 本の真ん中から。player.js） */
  const forkPath = sx => {   // β0.6.2 区切り 3：GLB（b_hwyfork）の枝の中心線にそろえた。箱の全長（z −18〜18）で x = ±12 × ss((z+18)/36)（z=0 で ±6・z=18 で ±12。分かれ始めの z=−12 では ±0.9）
    const pts = [];
    for (let z = -18; z <= 18; z += 3) pts.push({ x: sx * 12 * ss((z + 18) / 36), z, y: Y });
    return pts;
  };
  /* インターチェンジ（18×18）：本線（F a=6 → B a=6。x=0。高さ 6m）と、坂 2 本（坂の下は正面 F の a=0・a=12＝x=∓12、地面）。坂は x=±12 のまま z=0 まで上り、そこからうしろの端（z=18）で本線の中心へ
     なめらかに寄って高さ 6m で合流する（y は 36m で 0→6m の一定の勾配）。道すじは 3 本（0＝本線、1＝a=0 の坂、2＝a=12 の坂。坂の道すじの終わりは本線の道すじの終わりに合流する） */
  const icRamp = sx => {   // β0.6.2 区切り 3：GLB（b_hwyic）の坂の面（x −18〜−6・6〜18。中心 ±12。高さは 36m で 0→6m の一定の勾配）にそろえた。z=6 までは x=±12、そこから本線の外がわの車線（x=±4.25）へ寄り、z=18 で本線の道すじに合流する（GLB は z=16.5 から本線の横の壁の上が 6m で平ら）
    const pts = [];
    [[-18, 12], [-12, 12], [-6, 12], [0, 12], [3, 12], [6, 12], [9, 11], [12, 9.5], [15, 7], [16.5, 5.8], [18, 4.25]].forEach(q => pts.push({ x: sx * q[1], z: q[0], y: q[0] <= 15 ? (q[0] + 18) / 36 * Y : q[0] === 16.5 ? 5.9 : Y }));
    return pts;
  };
  const SHAPE = {
    straight: {
      ports: [{ s: 'F', a: 0, lv: 1 }, { s: 'B', a: 0, lv: 1 }],
      path: [{ x: 0, z: -6, y: Y }, { x: 0, z: 6, y: Y }],
      piers: [{ x: 0, z: 0, ang: 0, k: 'hwypier' }]
    },
    curve: {
      ports: [{ s: 'F', a: 12, lv: 1 }, { s: 'L', a: 12, lv: 1 }],
      path: curvePath,
      piers: [15, 45, 75].map(g => { const f = g * Math.PI / 180; return { x: -curveW + R30 * Math.cos(f), z: -curveW + R30 * Math.sin(f), ang: -f, k: 'hwypier' }; })
    },
    ramp: {
      ports: [{ s: 'F', a: 0, lv: 0 }, { s: 'B', a: 0, lv: 1 }],
      path: [{ x: 0, z: -18, y: 0 }, { x: 0, z: 18, y: Y }],
      piers: [{ x: 0, z: 6, ang: 0, k: 'hwypier2' }]   // 高い側の端（うしろ）から 6 マスの所。そこの面の高さは 4m
    },
    fork: {
      ports: [{ s: 'F', a: 6, lv: 1 }, { s: 'B', a: 0, lv: 1 }, { s: 'B', a: 12, lv: 1 }],
      paths: [{ from: 0, to: 1, pts: forkPath(-1), split: 6 }, { from: 0, to: 2, pts: forkPath(1), split: 6 }],
      piers: [{ x: 0, z: -6, ang: 0, k: 'hwypier' }, { x: -12, z: 12, ang: 0, k: 'hwypier' }, { x: 12, z: 12, ang: 0, k: 'hwypier' }]
    },
    ic: {
      ports: [{ s: 'F', a: 6, lv: 1 }, { s: 'B', a: 6, lv: 1 }, { s: 'F', a: 0, lv: 0 }, { s: 'F', a: 12, lv: 0 }],
      paths: [{ from: 0, to: 1, pts: [{ x: 0, z: -18, y: Y }, { x: 0, z: 18, y: Y }] }, { from: 2, to: -1, joins: 0, pts: icRamp(-1) }, { from: 3, to: -1, joins: 0, pts: icRamp(1) }],
      piers: [{ x: 0, z: 0, ang: 0, k: 'hwypier' }, { x: -12, z: 6, ang: 0, k: 'hwypier2' }, { x: 12, z: 6, ang: 0, k: 'hwypier2' }]   // 坂の柱は z=6（面の高さ 4m。坂の面の中心 x=±12）
    }
  };
  /* 道すじの表（paths）の無い形（まっすぐ・曲がり・坂）は、口 0 → 口 1 の 1 本 */
  Object.keys(SHAPE).forEach(k => { const sh = SHAPE[k]; if (!sh.paths) sh.paths = [{ from: 0, to: 1, pts: sh.path }]; else sh.path = sh.paths[0].pts; });
  /* 坂の下の列（口の列）：坂の低い所を空き地だけにする列の始まり（列の数は 6）。坂・インターチェンジだけ */
  const RAMPCOLS = { ramp: [0], ic: [0, 12] };
  H.shape = key => SHAPE[MZ.BUILDS[key].hwy];
  /* 道すじの長さ（m） */
  const pathLen = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return s; };
  H.pathLen = key => { const sh = H.shape(key); if (sh.len == null) sh.len = pathLen(sh.path); return sh.len; };

  /* ---- マス ---- */
  /* 部品が占めるマス（回した向き r の、左上のマスからの [i, j] の並び）。曲がりは、道（弧）にかかるマスだけ（弧の内がわは空く）。まっすぐ・坂は箱の全部 */
  /* 道すじ（折れ線）から点 (x, z) までの近さ（m） */
  const segDist = (pts, x, z) => {
    let best = 1e9;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), px = a.x + dx * u, pz = a.z + dz * u;
      best = Math.min(best, Math.hypot(x - px, z - pz));
    }
    return best;
  };
  const cellCache = {};
  H.cells = (key, r) => {
    r &= 3; const ck = key + r;
    if (cellCache[ck]) return cellCache[ck];
    const s = H.size(key), out = [], shape = MZ.BUILDS[key].hwy;
    for (let j = 0; j < s.d; j++) for (let i = 0; i < s.w; i++) {
      if (shape === 'curve') {
        const dd = C * Math.hypot(i + 0.5, j + 0.5);   // 曲がりの中心の角から、マスの中心まで
        if (dd - 1.42 >= 36 || dd + 1.42 <= 24) continue;
      } else if (shape === 'fork' || shape === 'ic') {   // 道すじのどれかから 7m（道の半分 6m ＋ マスの半分 1m）以内のマスだけ
        const x = (i + 0.5 - s.w / 2) * C, z = (j + 0.5 - s.d / 2) * C;
        if (!SHAPE[shape].paths.some(pa => segDist(pa.pts, x, z) < 7)) continue;
      }
      out.push(H.rotCell(i, j, s.w, s.d, r));
    }
    return (cellCache[ck] = out);
  };
  /* 出入口の坂の、地面の層で「solid」にするマス（高さ T.rampLow より低い所。正面から 8 マス分）と、車だけが入れる入口のマス（正面から 1 マス分）。坂以外は空 */
  H.lowCells = (key, r) => {
    r &= 3; const cols = RAMPCOLS[MZ.BUILDS[key].hwy]; if (!cols) return [];
    const s = H.size(key), n = Math.ceil(T.rampLow / Y * (s.d * C) / C - 1e-9), out = [];   // 高さが rampLow に着くまでの長さ（m）÷ マスの大きさ
    for (let j = 0; j < n && j < s.d; j++) cols.forEach(c0 => { for (let k = 0; k < 6; k++) out.push(H.rotCell(c0 + k, j, s.w, s.d, r)); });
    return out;
  };
  H.entryCells = (key, r) => {
    r &= 3; const cols = RAMPCOLS[MZ.BUILDS[key].hwy]; if (!cols) return [];
    const s = H.size(key), out = []; cols.forEach(c0 => { for (let k = 0; k < 6; k++) out.push(H.rotCell(c0 + k, 0, s.w, s.d, r)); });
    return out;
  };
  /* 坂の下の列ごとの入口のマス（部品の右・左は問わない。入口のマス [i, j] → 坂の道すじの番号）。主人公の車が、入口に入ったときに乗る道すじを知るため */
  H.entryPath = (key, r) => {
    r &= 3; const cols = RAMPCOLS[MZ.BUILDS[key].hwy]; if (!cols) return [];
    const s = H.size(key), out = [], paths = SHAPE[MZ.BUILDS[key].hwy].paths;
    cols.forEach(c0 => {
      const portIdx = SHAPE[MZ.BUILDS[key].hwy].ports.findIndex(p => p.lv === 0 && p.s === 'F' && p.a === c0), pi = paths.findIndex(pa => pa.from === portIdx);
      for (let k = 0; k < 6; k++) out.push({ cell: H.rotCell(c0 + k, 0, s.w, s.d, r), path: pi });
    });
    return out;
  };

  /* ---- 口 ----
     回した向き r の口の表：[{ idx, dir, line, a, lv }]。line は、口がある辺の線（箱の左上を 0 とした、マスの境目の番号）、a は辺の上の始まりのマス。
     口は 6 マスぶんの長さ。2 つの口がつながるのは、向きが逆（dir の差が 2）で、lv が 1 で、線と始まりが同じとき（左上のマスの (gx, gz) を足して比べる） */
  const portCache = {};
  H.ports = (key, r) => {
    r &= 3; const ck = key + r;
    if (portCache[ck]) return portCache[ck];
    const s = H.size(key), d = H.dims(key, r), SIDE = { F: 3, B: 1, L: 2, R: 0 }, out = [];
    H.shape(key).ports.forEach((p, idx) => {
      const cells = [];
      for (let k = 0; k < 6; k++) {
        const i = p.s === 'F' || p.s === 'B' ? p.a + k : (p.s === 'L' ? 0 : s.w - 1), j = p.s === 'L' || p.s === 'R' ? p.a + k : (p.s === 'F' ? 0 : s.d - 1);
        cells.push(H.rotCell(i, j, s.w, s.d, r));
      }
      const dir = (SIDE[p.s] - (r & 3) + 4) % 4;
      const alongZ = dir === 0 || dir === 2;   // +x・−x の口は z の向きにならぶ
      const a = Math.min.apply(null, cells.map(c => alongZ ? c[1] : c[0]));
      const line = dir === 0 ? d.fw : dir === 1 ? d.fd : 0;
      out.push({ idx, dir, line, a, lv: p.lv });
    });
    return (portCache[ck] = out);
  };
  /* 世界の全体のマスでの口：左上のマス (gx, gz) を足す。{ idx, dir, line, a, lv }（line・a は全体のマスの線・マスの番号） */
  H.worldPorts = (key, r, gx, gz) => H.ports(key, r).map(p => ({ idx: p.idx, dir: p.dir, lv: p.lv, line: p.line + ((p.dir & 1) ? gz : gx), a: p.a + ((p.dir & 1) ? gx : gz) }));
  /* 口の外の 6 マス（全体のマス [gx, gz] の並び。口の向きの外へ 1 マス） */
  H.outsideCells = (p) => {
    const out = [];
    for (let k = 0; k < 6; k++) {
      if (p.dir === 0) out.push([p.line, p.a + k]); else if (p.dir === 2) out.push([p.line - 1, p.a + k]);
      else if (p.dir === 1) out.push([p.a + k, p.line]); else out.push([p.a + k, p.line - 1]);
    }
    return out;
  };
  /* 2 つの口（H.worldPorts の物）がつながるか */
  H.match = (p, q) => p.lv === 1 && q.lv === 1 && ((p.dir + 2) & 3) === q.dir && p.line === q.line && p.a === q.a;

  /* ---- 柱 ----
     回した向き r の柱の表：[{ x, z, ry, k, cells: [[i, j] ×4 の 2×2 ブロックの左上 i0, j0 から] }]。x・z は箱の中心から m、ry は柱の向き（rotation.y に足す。r のぶんは入っている）。
     cells は 2×2 の 4 マス（回した向き r の、左上のマスからの [i, j]） */
  const pierCache = {};
  H.piers = (key, r) => {
    r &= 3; const ck = key + r;
    if (pierCache[ck]) return pierCache[ck];
    const s = H.size(key), out = [];
    H.shape(key).piers.forEach(p => {
      const i0 = Math.round(p.x / C + s.w / 2 - 1), j0 = Math.round(p.z / C + s.d / 2 - 1), cells = [];
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) cells.push(H.rotCell(i0 + di, j0 + dj, s.w, s.d, r));
      const q = H.rotPt(p.x, p.z, r);
      out.push({ x: q[0], z: q[1], ry: p.ang + r * Math.PI / 2, k: p.k, cells });
    });
    return (pierCache[ck] = out);
  };

  /* ---- 道すじ ----
     部品 b（{ t, r }）の道すじを、世界の座標（m）で返す。cx・cz は箱の中心（m）。[{ x, z, y }]（口 0 から口 1 へ）。毎回新しい配列 */
  H.worldPath = (key, r, cx, cz) => H.shape(key).path.map(p => { const q = H.rotPt(p.x, p.z, r); return { x: cx + q[0], z: cz + q[1], y: p.y }; });
  /* 道すじの全部（部品 1 つに 1〜3 本）：[{ from, to（口の番号。to が −1 なら別の道すじへ合流）, joins（合流する道すじの番号）, split（分かれ始める長さ m）, bottom（口 from が地面＝坂の下）, pts（世界の点）, cum, len }]。毎回新しい配列 */
  H.worldPaths = (key, r, cx, cz) => {
    const sh = H.shape(key);
    return sh.paths.map(pa => {
      const pts = pa.pts.map(p => { const q = H.rotPt(p.x, p.z, r); return { x: cx + q[0], z: cz + q[1], y: p.y }; }), cum = H.cum(pts);
      return { from: pa.from, to: pa.to, joins: pa.joins == null ? -1 : pa.joins, split: pa.split || 0, bottom: pa.from >= 0 && sh.ports[pa.from].lv === 0, pts, cum, len: cum[cum.length - 1] };
    });
  };

  /* ---- 道すじの上の点（車と主人公の車が使う） ----
     path：[{ x, z, y }]（H.worldPath）。cum：道すじの先頭からの長さの並び（H.cum）。s は先頭からの長さ（m）。端の外（s < 0・s > 全長）は、端の区間の向きにまっすぐのばす（y は端のまま）。
     H.sample の結果 out：x・z・y・tx・tz（進む向きの単位ベクトル。口 0 → 口 1）・dy（進む向きに 1m 行ったときの y の変わり） */
  H.cum = path => { const c = [0]; for (let i = 1; i < path.length; i++) c.push(c[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)); return c; };
  H.sample = (path, cum, s, out) => {
    out = out || {};
    const n = path.length; let i = 1;
    while (i < n - 1 && s > cum[i]) i++;
    const a = path[i - 1], b = path[i], L = cum[i] - cum[i - 1] || 1, tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
    const u = s - cum[i - 1];
    out.x = a.x + tx * u; out.z = a.z + tz * u; out.tx = tx; out.tz = tz; out.dy = (b.y - a.y) / L;
    out.y = s <= 0 ? path[0].y : s >= cum[n - 1] ? path[n - 1].y : a.y + (b.y - a.y) * u / L;
    return out;
  };
  /* 点 (x, z) を道すじへ落とす：{ s, lat（進む向きの右が +）, y }。端の外は、端の区間の直線の上へ落とす（s が負・全長より大きくなる） */
  H.project = (path, cum, x, z, out) => {
    out = out || {};
    const n = path.length; let best = 1e18;
    for (let i = 1; i < n; i++) {
      const a = path[i - 1], b = path[i], L = cum[i] - cum[i - 1] || 1, tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
      let u = (x - a.x) * tx + (z - a.z) * tz;
      const uu = i === 1 && u < 0 ? u : i === n - 1 && u > L ? u : Math.max(0, Math.min(L, u));
      const px = a.x + tx * uu, pz = a.z + tz * uu, d = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d < best) { best = d; out.s = cum[i - 1] + uu; out.lat = (x - px) * tz - (z - pz) * tx; out.tx = tx; out.tz = tz; out.y = uu < 0 ? a.y : uu > L ? b.y : a.y + (b.y - a.y) * uu / L; out.dy = (b.y - a.y) / L; out.px = px; out.pz = pz; }
    }
    return out;
  };
})();

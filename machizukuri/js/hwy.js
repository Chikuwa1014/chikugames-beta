/* 荒野開拓記（仮） — 高速道路の形（β0.6.1。計算だけ。Babylon・ゲームの状態は使わない）
   高速道路の部品（建物の表 MZ.BUILDS の over: true の 3 種：hwy＝まっすぐ・hwycurve＝大きな曲がり・hwyramp＝出入口の坂）の、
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
    }
  };
  H.shape = key => SHAPE[MZ.BUILDS[key].hwy];
  /* 道すじの長さ（m） */
  const pathLen = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return s; };
  H.pathLen = key => { const sh = H.shape(key); if (sh.len == null) sh.len = pathLen(sh.path); return sh.len; };

  /* ---- マス ---- */
  /* 部品が占めるマス（回した向き r の、左上のマスからの [i, j] の並び）。曲がりは、道（弧）にかかるマスだけ（弧の内がわは空く）。まっすぐ・坂は箱の全部 */
  const cellCache = {};
  H.cells = (key, r) => {
    r &= 3; const ck = key + r;
    if (cellCache[ck]) return cellCache[ck];
    const s = H.size(key), out = [], shape = MZ.BUILDS[key].hwy;
    for (let j = 0; j < s.d; j++) for (let i = 0; i < s.w; i++) {
      if (shape === 'curve') {
        const dd = C * Math.hypot(i + 0.5, j + 0.5);   // 曲がりの中心の角から、マスの中心まで
        if (dd - 1.42 >= 36 || dd + 1.42 <= 24) continue;
      }
      out.push(H.rotCell(i, j, s.w, s.d, r));
    }
    return (cellCache[ck] = out);
  };
  /* 出入口の坂の、地面の層で「solid」にするマス（高さ T.rampLow より低い所。正面から 8 マス分）と、車だけが入れる入口のマス（正面から 1 マス分）。坂以外は空 */
  H.lowCells = (key, r) => {
    r &= 3; if (MZ.BUILDS[key].hwy !== 'ramp') return [];
    const s = H.size(key), n = Math.ceil(T.rampLow / Y * (s.d * C) / C - 1e-9), out = [];   // 高さが rampLow に着くまでの長さ（m）÷ マスの大きさ
    for (let j = 0; j < n && j < s.d; j++) for (let i = 0; i < s.w; i++) out.push(H.rotCell(i, j, s.w, s.d, r));
    return out;
  };
  H.entryCells = (key, r) => {
    r &= 3; if (MZ.BUILDS[key].hwy !== 'ramp') return [];
    const s = H.size(key), out = []; for (let i = 0; i < s.w; i++) out.push(H.rotCell(i, 0, s.w, s.d, r));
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

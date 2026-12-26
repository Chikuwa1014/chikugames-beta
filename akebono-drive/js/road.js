/* 道の形。PV（アケボノハイウェイの3D版）の lib/common.py と同じ形で、本線→分岐→ランプで本線をまたぐ→日の出へ。
   DOM も Babylon も使わない。座標は x 右・y 上・z 前（日の出の方角）、m。向き h は +z から右回り。
   本線 main：中心線は中央分離帯。自分の側は lat<0（左側通行）。
   コース：遊ぶ車が通る道のり。u は PV と同じ数え方で、1700 までは本線、そこから先はランプの s=u-1700。
   コースの横位置 d は、自分の側の2車線のまん中から右へのずれ。 */
(function () {
  const AD = window.AD = window.AD || {};
  AD.VERSION = 'β0.2.1';
  const T = AD.T = {
    U0: -110,                    // 走り出し。ふつうに走ると PV と同じころに分岐・ランプへ着く
    RS: 1700,                    // ランプの始まり
    LANES: [-1.75, 1.75],
    MID: -5.1,                   // 本線の自分の側のまん中（lat）
    EDGE: 11.1, MEDIAN: 0.6,     // 壁の内がわ、中央分離帯の端
    RC: -16.35, RH: 5.25,        // ランプの中心（lat）と幅の半分。PV は1車線、ゲームでは追い越せるよう2車線
    T0: 1330, T1: 1450,          // 左へ道が広がる所
    M0: 1440, M1: 1670,          // コースが左へ移る所
    GROUND: -5, WALL: 1.0,
    CRUISE: 28, BOOST: 35, SLOW: 14,
    SONG: 120.03, END: 106.4, FADE: 115.2   // 曲の長さ、カメラが見送りに変わる時刻、結果を出す時刻（秒）
  };
  const smooth = (a, b, s) => { const t = Math.max(0, Math.min(1, (s - a) / (b - a))); return t * t * (3 - 2 * t); };
  AD.smooth = smooth;
  /* 曲率をならべて積分する（[長さ, 半径 右+ / 0=直線]） */
  function path(x, z, h, segs) {
    let k = []; for (const [L, R] of segs) for (let i = 0; i < L; i++) k.push(R ? 1 / R : 0);
    const n = 45, w = []; let sw = 0; for (let i = 0; i < n; i++) { const v = .5 - .5 * Math.cos(2 * Math.PI * (i + 1) / (n + 1)); w.push(v); sw += v; }
    const m = k.length, ks = new Float64Array(m);
    for (let i = 0; i < m; i++) { let a = 0; for (let j = 0; j < n; j++) a += w[j] * k[Math.max(0, Math.min(m - 1, i + j - 22))]; ks[i] = a / sw; }
    const X = new Float64Array(m + 1), Z = new Float64Array(m + 1), H = new Float64Array(m + 1); X[0] = x; Z[0] = z; H[0] = h;
    for (let i = 0; i < m; i++) { H[i + 1] = H[i] + ks[i]; const g = (H[i] + H[i + 1]) / 2; X[i + 1] = X[i] + Math.sin(g); Z[i + 1] = Z[i] + Math.cos(g); }
    return { X, Z, H, n: m };
  }
  const P = {}, S0 = { main: -1500, ramp: 0, rampB: 0 };
  P.main = path(-124.6, -1490.8, 0, [[200, 0], [250, 1500], [500, 0], [250, -1500], [300, 0], [2300, 0], [500, 2500], [500, -2500], [3000, 0]]);
  const raw = (n, s) => { const p = P[n], q = Math.max(0, Math.min(p.n - .001, s - S0[n])), i = Math.floor(q), f = q - i; return [p.X[i] + (p.X[i + 1] - p.X[i]) * f, p.Z[i] + (p.Z[i + 1] - p.Z[i]) * f, p.H[i] + (p.H[i + 1] - p.H[i]) * f]; };
  { const [x, z, h] = raw('main', T.RS); P.ramp = path(x + Math.cos(h) * T.RC, z - Math.sin(h) * T.RC, h, [[230, 0], [110, -560], [120, 0], [262, 235], [130, 0], [300, -380], [2600, 0]]); }
  P.rampB = path(212.6, 1514.4, -8 * Math.PI / 180, [[600, 0], [300, -330], [900, 0]]);
  AD.height = (n, s) => n === 'main' ? 0 : n === 'ramp' ? 8.6 * smooth(270, 620, s) : 15.5 - 1.5 * smooth(950, 1450, s);
  /* 道の上の点 */
  AD.at = function (n, s, lat, out) {
    const r = raw(n, s); out = out || {};
    out.h = r[2]; out.x = r[0] + Math.cos(r[2]) * lat; out.z = r[1] - Math.sin(r[2]) * lat; out.y = AD.height(n, s); return out;
  };
  /* 本線から見たランプの中心の lat（本線がまっすぐな区間だけで使う） */
  const m0 = raw('main', T.RS);
  AD.rampLat = u => u < T.RS ? T.RC : raw('ramp', u - T.RS)[0] - m0[0];
  let nose = 1700; while (AD.rampLat(nose) + T.RH > -T.EDGE - .9) nose++;
  T.NOSE = nose;
  AD.mainLeft = u => u < T.RS ? -T.EDGE + (T.RC - T.RH + T.EDGE) * smooth(T.T0, T.T1, u) : u < nose ? Math.min(-T.EDGE, AD.rampLat(u) + T.RH) : -T.EDGE;
  /* コースのまん中（本線では lat） */
  AD.mid = u => T.MID + (T.RC - T.MID) * smooth(T.M0, T.M1, u);
  const pq = {};
  AD.course = function (u, d, out) {
    out = out || {};
    if (u >= T.RS) {
      AD.at('ramp', u - T.RS, d, out);
      out.p = Math.atan((AD.height('ramp', u - T.RS + 2) - AD.height('ramp', u - T.RS - 2)) / 4);
    } else {
      AD.at('main', u, AD.mid(u) + d, out); out.h += Math.atan(AD.mid(u + .5) - AD.mid(u - .5)); out.p = 0;
    }
    return out;
  };
  /* 走れる横の幅（車の中心） */
  AD.limits = u => { const k = smooth(T.M0, T.M1, u); return [-4.95 + .85 * k, 3.45 + .65 * k]; };
  AD.main = (s, lat, out) => AD.at('main', s, lat, out || pq);
  AD.PATHS = P;
})();

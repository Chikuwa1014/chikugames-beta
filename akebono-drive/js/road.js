/* 道の形。PV（アケボノハイウェイの3D版）の lib/common.py と同じ形で、本線→分岐→ランプで本線をまたぐ→日の出へ。
   DOM も Babylon も使わない。座標は x 右・y 上・z 前（日の出の方角）、m。向き h は +z から右回り。
   本線 main：中心線は中央分離帯。自分の側は lat<0（左側通行）。
   道のり u は PV と同じ数え方で、1700 までは本線、そこから先は本線（s=u）かランプ（s=u-1700）。 */
(function () {
  const AD = window.AD = window.AD || {};
  AD.VERSION = 'β0.9.0';
  const T = AD.T = {
    U0: -110,                    // 走り出し。ふつうに走ると PV と同じころに分岐・ランプへ着く
    RS: 1700,                    // ランプの始まり
    LANES: [-1.75, 1.75],
    MID: -5.1,                   // 本線の自分の側のまん中（lat）
    EDGE: 11.1, MEDIAN: 0.6,     // 壁の内がわ、中央分離帯の端
    RC: -16.35, RH: 5.25,        // ランプの中心（lat）と幅の半分。PV は1車線、ゲームでは追い越せるよう2車線
    T0: 1330, T1: 1450,          // 左へ道が広がる所
    M0: 1440, M1: 1670,          // ランプへ行くほかの車が左へ移る所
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
  const P = {}, S0 = { main: -1500, ramp: 0, rampB: 0 }, PV = {};
  PV.main = path(-124.6, -1490.8, 0, [[200, 0], [250, 1500], [500, 0], [250, -1500], [300, 0], [2300, 0], [500, 2500], [500, -2500], [3000, 0]]);
  const raw = (n, s) => { const p = P[n] || PV[n], q = Math.max(0, Math.min(p.n - .001, s - S0[n])), i = Math.floor(q), f = q - i; return [p.X[i] + (p.X[i + 1] - p.X[i]) * f, p.Z[i] + (p.Z[i + 1] - p.Z[i]) * f, p.H[i] + (p.H[i + 1] - p.H[i]) * f]; };
  { const [x, z, h] = raw('main', T.RS); PV.ramp = path(x + Math.cos(h) * T.RC, z - Math.sin(h) * T.RC, h, [[230, 0], [110, -560], [120, 0], [262, 235], [130, 0], [300, -380], [2600, 0]]); }
  PV.rampB = path(212.6, 1514.4, -8 * Math.PI / 180, [[600, 0], [300, -330], [900, 0]]);
  AD.height = (n, s) => n === 'main' ? (AD.stage && AD.stage.hill ? AD.stage.hill(s) : 0) : n === 'ramp' ? 8.6 * smooth(270, 620, s) : 15.5 - 1.5 * smooth(950, 1450, s);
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
  /* 非常駐車帯：路肩を 3m 広げる。20m でひろがり、30m つづき、20m でもどる */
  T.BAY = 420; const bay = u => 3 * Math.max(0, Math.min(1, (u - T.BAY) / 20, (T.BAY + 70 - u) / 20));
  AD.mainLeft = u => u < T.T0 ? -T.EDGE - bay(u) : u < T.RS ? -T.EDGE + (T.RC - T.RH + T.EDGE) * smooth(T.T0, T.T1, u) : u < nose ? Math.min(-T.EDGE, AD.rampLat(u) + T.RH) : -T.EDGE;
  /* 横位置 d は、本線の自分の側のまん中（MID）から右へのずれ。ランプでも同じ数え方で続け、ランプのまん中は d=-K になる。
     1700〜分かれ目（NOSE）は本線とランプがとなりどうしの1枚の道なので、d を変えずにどちらへも移れる。道 r は 'main' か 'ramp' */
  const K = T.K = T.MID - T.RC, pq = {};
  T.LOCK = nose - 85;                    // ここから分かれ目までに、右か左かが決まる
  T.SPLIT = -T.EDGE - T.MID;             // 本線とランプの境目の d
  AD.course = function (u, d, out, r) {
    out = out || {};
    if (r === 'ramp' && u >= T.RS) {
      AD.at('ramp', u - T.RS, d + K, out);
      out.p = Math.atan((AD.height('ramp', u - T.RS + 2) - AD.height('ramp', u - T.RS - 2)) / 4);
    } else { AD.at('main', u, T.MID + d, out); out.p = Math.atan((AD.height('main', u + 2) - AD.height('main', u - 2)) / 4); }
    return out;
  };
  /* ランプへ行く車の、車線のまん中のずれ（ほかの車とカメラが使う。遊ぶ人の車は自分で寄る） */
  AD.mid = (u, r) => r === 'ramp' ? -K * smooth(T.M0, T.M1, u) : 0;
  /* 走れる横の幅（車の中心）。見えている壁・中央分離帯・分かれ目のポールと同じ所 */
  AD.limits = (u, r) => {
    const w = smooth(T.LOCK, T.LOCK + 30, u), ramp = r === 'ramp';
    const lo = !ramp && u >= T.LOCK + 30 ? -4.95 : u < T.RS ? AD.mainLeft(u) + 1.05 - T.MID : ramp || u < T.LOCK ? -4.1 - K : T.SPLIT + (-4.95 - T.SPLIT) * w;
    return [lo, ramp && u >= T.LOCK ? T.SPLIT + (4.1 - K - T.SPLIT) * w : 3.45];
  };
  AD.main = (s, lat, out) => AD.at('main', s, lat, out || pq);
  AD.PATHS = P;
  /* ---------- 面 ----------
     分岐でえらんだ道の先が、次の面になる（next：道 → 面の名前）。面ごとに道の形と数値を入れかえる。
     分岐のない面は、分岐の数値を道の先へどけておく（ランプへ行く計算が起きない）。景色は world.js と、その面のファイルで作る。 */
  const FAR = 1e5, FORK = ['RS', 'T0', 'T1', 'M0', 'M1', 'NOSE', 'LOCK'], fork = Object.fromEntries(FORK.map(k => [k, T[k]])), none = Object.fromEntries(FORK.map(k => [k, FAR]));
  AD.stages = {
    akebono: { id: 'akebono', title: ['AKEBONO HIGHWAY', 'アケボノハイウェイ'], next: { main: 'bay' }, paths: () => PV, fork, over: 350, gantry: [250, 350, 690, 1190, 1390], signs: 'assets/signs.jpg', snd: [[1, -160, 350], [-1, 640, 1050], [1, 1000, 1300]], glare: [645, 1050], speed: [60, 500, 900, 2650],
      music: { song: 'assets/akebono_highway.mp3', inst: 'assets/akebono_highway_inst.mp3' }, aac: { song: 'assets/akebono_highway.aac', inst: 'assets/akebono_highway_inst.aac' } },
    /* 湾岸：港にそって走り、大きな橋で海へ出て、海から昇る朝日へ向かう */
    bay: { id: 'bay', title: ['WANGAN SUNRISE', '湾岸サンライズ'], next: {}, fork: none, over: FAR, gantry: [250, 690], signs: 'assets/signs_bay.jpg', snd: [[-1, 300, 560]], glare: [305, 560], speed: [60, 600, 1010, 3150], sea: 1, open: 1490,
      music: { song: 'assets/wangan_sunrise.mp3', inst: 'assets/wangan_sunrise_inst.mp3' }, aac: { song: 'assets/wangan_sunrise.aac', inst: 'assets/wangan_sunrise_inst.aac' },
      paths: () => AD.stages.bay.P || (AD.stages.bay.P = { main: path(0, -1500, 0, [[900, 0], [350, 1400], [250, 0], [500, -1400], [200, 0], [300, 1500], [180, 0], [186, 6000], [1720, 0], [400, -1600], [400, 1600], [3000, 0]]) }),
      hill: s => 17 * smooth(1080, 1780, s) - 17 * smooth(2220, 3000, s) }
  };
  AD.useStage = function (id) {
    const S = AD.stage = AD.stages[id]; for (const k in P) delete P[k]; Object.assign(P, S.paths()); Object.assign(T, S.fork); return S;
  };
  AD.useStage('akebono');
})();

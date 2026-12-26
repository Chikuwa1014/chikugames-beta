/* 道の形（中心線）。DOM も Babylon も使わない。
   s＝道に沿った距離（m）、d＝中心線から右へのずれ（m）。座標は x 東・z 北・y 上、進む向きが +z。 */
(function () {
  const AD = window.AD = window.AD || {};
  AD.VERSION = 'β0.1.0';
  const T = AD.T = {
    LEN: 3300,          // 道の長さ（m）。約 108km/h で 110 秒
    STEP: 3,            // 中心線の点の間隔（m）
    LANE: 3.6,          // 車線の幅
    LANES: [-3.6, 0, 3.6],
    ROAD_HALF: 5.4,     // 走る面の半分
    SHOULDER: 7.2,      // 路肩の端
    BARRIER: 7.45,      // 壁の位置
    CRUISE: 30,         // 巡航（m/s）≒108km/h
    BOOST: 42,          // 加速（m/s）≒150km/h
    BRAKE_MIN: 12
  };
  const N = Math.ceil(T.LEN / T.STEP) + 80;
  const X = new Float32Array(N), Z = new Float32Array(N), H = new Float32Array(N);
  let th = 0, x = 0, z = 0;
  for (let i = 0; i < N; i++) {
    const s = i * T.STEP;
    X[i] = x; Z[i] = z; H[i] = th;
    const k = 0.00105 * Math.sin(s / 270) + 0.0007 * Math.sin(s / 101 + 1.3) * Math.min(1, s / 400);
    th += k * T.STEP;
    x += Math.sin(th) * T.STEP; z += Math.cos(th) * T.STEP;
  }
  /* s での中心線の位置と向き */
  AD.at = function (s, out) {
    out = out || {};
    const f = Math.max(0, s) / T.STEP, i = Math.min(N - 2, Math.floor(f)), u = f - i;
    out.x = X[i] + (X[i + 1] - X[i]) * u; out.z = Z[i] + (Z[i + 1] - Z[i]) * u; out.th = H[i] + (H[i + 1] - H[i]) * u;
    return out;
  };
  /* (s, d) の世界座標 */
  AD.world = function (s, d, out) {
    out = AD.at(s, out);
    out.x += Math.cos(out.th) * d; out.z -= Math.sin(out.th) * d;
    return out;
  };
  AD.N = N;
})();

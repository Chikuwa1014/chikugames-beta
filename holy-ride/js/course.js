/* コースの形：高さ H(x,z)、棒、木などの当たり。描く部分（world.js）と滑る部分（ride.js）が同じ式を使う */
(function (G) {
  const HR = G.HR, C = HR.course = {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  HR.clamp = clamp; HR.sm = sm; HR.lerp = (a, b, t) => a + (b - a) * t;
  // 決まった乱数と、なめらかなノイズ
  HR.rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const P = new Uint8Array(512), r0 = HR.rng(20261225); { const p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = Math.floor(r0() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
  const V = new Float32Array(256).map(() => r0() * 2 - 1);
  const noise = HR.noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (i, j) => V[P[(P[(X + i) & 255] + Y + j) & 255]]; const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

  // 区間ごとの値を、境目 70 m でなめらかにつなぐ
  const L = HR.L, S = HR.SECT, N = L + 700;
  const mix = (s, k) => { let v = S[0][k]; for (let i = 1; i < S.length; i++) v = HR.lerp(v, S[i][k], sm((s - S[i].s + 35) / 70)); return v; };
  C.sect = s => { let i = 0; while (i < S.length - 1 && s >= S[i + 1].s) i++; return i; };
  const B = new Float32Array(N + 2), W = new Float32Array(N + 2), CX = new Float32Array(N + 2), PI = new Float32Array(N + 2);
  const BIG = HR.FEAT.find(f => f.big), land0 = BIG.s;
  { let y = 0; for (let i = 0; i <= N; i++) {
      let g = mix(i, 'grade'); if (i < 40) g = HR.lerp(.12, g, sm(i / 40));
      if (i > land0) g = HR.lerp(g, .60, sm((i - land0) / 40));           // 大ジャンプの着地の坂
      if (i > land0 + 130) g = HR.lerp(.60, .015, sm((i - land0 - 130) / 130));
      B[i] = y; y -= g; W[i] = HR.lerp(mix(i, 'w'), 95, sm((i - L + 150) / 110));                 // ふもとは広く平ら（ドライブイン）
      PI[i] = sm((i - 1670) / 50) * (1 - sm((i - 2170) / 45));
      const k = sm(i / 200) * (1 - sm((i - 2700) / 200)); CX[i] = k * (26 * Math.sin(i / 172) + 13 * Math.sin(i / 71 + 1)) * (1 - .35 * PI[i]);
    } }
  const at = (A, s) => { s = clamp(s, 0, N); const i = Math.floor(s), f = s - i; return A[i] + (A[i + 1 > N ? N : i + 1] - A[i]) * f; };
  C.cx = s => at(CX, s); C.base = s => at(B, s); C.w = s => at(W, s); C.pipe = s => at(PI, s);

  // 仕掛け。棒の前の小さな台も足す
  const F = C.feat = HR.FEAT.slice();
  HR.RAILS_AT.forEach(r => F.push({ t: 'kick', s: r.s0 - .6, u: r.u0, w: 1.5, len: 5, h: r.h * .95, small: 1 }));
  F.sort((a, b) => a.s - b.s); F.forEach(f => { f.a = f.t === 'roll' ? f.s - f.len / 2 : f.s - f.len; f.b = f.t === 'roll' ? f.s + f.len / 2 : f.s; });
  const grid = []; F.forEach(f => { for (let k = Math.floor(f.a / 20); k <= Math.floor(f.b / 20); k++) (grid[k] = grid[k] || []).push(f); });
  const EDGE = .7;
  function feat(s, u) {
    const g = grid[Math.floor(s / 20)]; if (!g) return 0; let h = 0;
    for (const f of g) {
      if (s < f.a || s > f.b) continue; const d = Math.abs(u - f.u); if (d > f.w + EDGE) continue;
      const side = f.t === 'kick' ? sm((f.w + EDGE - d) / EDGE) : sm((f.w + EDGE - d) / 8), t = (s - f.a) / f.len;
      h = Math.max(h, side * f.h * (f.t === 'roll' ? .5 - .5 * Math.cos(t * 2 * Math.PI) : f.t === 'drop' ? t * t * (1.6 - .6 * t) : f.big ? Math.pow(t, 2.0) : Math.pow(t, 1.9)));
    }
    return h;
  }
  /** コースの座標（s, u）での高さ */
  C.hs = (s, u) => {
    let y = at(B, s) + feat(s, u); const w = at(W, s), a = Math.abs(u), p = at(PI, s);
    if (p > 0) {                        // 沢：底は平ら、両側は丸い壁（ふちは急）
      const q = clamp((a - 3.2) / 5.6, 0, 1), wall = 5.4 * (1 - Math.sqrt(Math.max(0, 1 - q * q * .955))) / (1 - Math.sqrt(1 - .955)); const deck = a > 8.8 ? Math.min(2.2, (a - 8.8) * .10) : 0;
      y += p * (wall + deck);
    }
    const o = a - w; if (o > 0) y += (1 - p) * (o < 7 ? o * o * .075 : o < 30 ? 3.675 + (o - 7) * .62 : 17.9 - (o - 30) * (o - 30) * .009);
    const m = 1 - p * .8; y += m * (.34 * noise(s / 13, u / 9) + .10 * noise(s / 4.1 + 40, u / 4.3)) * sm((s - 20) / 40) * (s > L - 180 ? 1 - sm((s - L + 180) / 60) : 1) + (o > 0 ? Math.min(1, o / 14) * 2.2 * noise(s / 27, u / 23 + 9) * (1 - p * .7) : 0);
    return y;
  };
  C.H = (x, z) => C.hs(-z, x - at(CX, clamp(-z, 0, N)));
  /** 面の向き */
  C.normal = (x, z, o) => { const e = .22, hx = (C.H(x + e, z) - C.H(x - e, z)) / (2 * e), hz = (C.H(x, z + e) - C.H(x, z - e)) / (2 * e), l = 1 / Math.sqrt(hx * hx + hz * hz + 1); o[0] = -hx * l; o[1] = l; o[2] = -hz * l; return o; };
  C.pos = (s, u) => [at(CX, s) + u, C.hs(s, u), -s];
  /** 次のジャンプ台のふちまでの道のり（無ければ大きい数） */
  C.lipAhead = (s, u) => { let d = 1e9; for (let k = Math.floor(s / 20); k <= Math.floor(s / 20) + 1; k++) for (const f of grid[k] || []) if (f.t !== 'roll' && f.s >= s && Math.abs(u - f.u) <= f.w) d = Math.min(d, f.s - s); return d; };

  // 棒：両はしを直線でつなぐ
  C.rails = HR.RAILS_AT.map(r => { const a = C.pos(r.s0, r.u0), b = C.pos(r.s1, r.u1); a[1] = C.hs(r.s0 + .3, r.u0) + r.h; b[1] = C.hs(r.s1, r.u1) + r.h; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return Object.assign({}, r, { a, b, len: l, d: d.map(v => v / l) }); });

  // 木・樹氷・雪だるま。hit＝当たりの半径（0 は飾り）
  const near = (s, u, pad) => F.some(f => s > f.a - 6 - pad && s < f.s + (f.big ? 400 : f.t === 'roll' ? 0 : 52) && Math.abs(u - f.u) < Math.min(f.w, 12) + 3.2) || HR.RAILS_AT.some(r => s > r.s0 - 14 && s < r.s1 + 12 && Math.abs(u - r.u0) < 4);
  C.trees = []; C.hits = [];
  { const R = HR.rng(7), add = (k, s, u, sc, hit) => { if (k !== 'man' && s < 24 && Math.abs(u) < 26) return; const p = C.pos(s, u), o = { k, s, u, x: p[0], y: p[1], z: p[2], sc, r: R() * 6.28, hit }; C.trees.push(o); if (hit) (C.hits[Math.floor(s / 10)] = C.hits[Math.floor(s / 10)] || []).push(o); };
    for (let s = -40; s < L + 60; s += 4.6) {                        // 両側の森
      const w = C.w(Math.max(0, s)) + (C.pipe(Math.max(0, s)) > .3 ? 6.5 : 4), open = s > L - 210 ? .25 : s > 2260 && s < 2880 ? .4 : 1;
      for (const q of [-1, 1]) for (let u = w; u < w + 52; u += 4.8) { if (R() > (.70 - (u - w) * .004) * open) continue; const ss = s + R() * 4, uu = q * (u + R() * 4.2); if (s < 26 && Math.abs(uu) < 26) continue; if (ss < 0 && Math.abs(uu) < 34) continue; add(s > 2200 && s < 3000 ? 'ice' : 'fir', ss, uu, .75 + R() * .7, Math.abs(uu) < w + 9 ? .55 : 0); }
    }
    for (let i = 0; i < 95; i++) { const s = 455 + R() * 530, u = (R() * 2 - 1) * 18; if (Math.abs(u) > 3.5 && !near(s, u, 3)) add('fir', s, u, .7 + R() * .5, .5); }
    for (let i = 0; i < 70; i++) { const s = 2270 + R() * 600, u = (R() * 2 - 1) * 30; if (Math.abs(u) > 4 && !near(s, u, 4)) add('ice', s, u, .6 + R() * .6, .8); }
    for (let i = 0; i < 230; i++) { const s = L + 6 + R() * 60, u = (R() * 2 - 1) * 74; add('fir', s, u, .8 + R() * .8, 0); } for (let i = 0; i < 70; i++) { const q = i % 2 ? 1 : -1; add('fir', L - 110 + R() * 100, q * (44 + R() * 30), .8 + R() * .7, 0); }   // 国道の向こうと、駐車場の両わきの林
    for (const [s, u] of [[330, 9], [334, 10.5], [700, 4], [985, -8], [1160, 0], [1250, -12], [1365, 11], [2905, 9]]) add('man', s, u, 1, .5);
  }
})(typeof window !== 'undefined' ? window : globalThis);

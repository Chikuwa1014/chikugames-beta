/* コースの形：高さ H(x,z)、棒、木などの当たり。描く部分（world.js）と滑る部分（ride.js）が同じ式を使う。
   C.load(id) で切りかえる。フリーライド（L＝無限）は C.extend(道のり) で先を作り足し、C.trim(道のり) で後ろを捨てる */
(function (G) {
  const HR = G.HR, C = HR.course = {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  HR.clamp = clamp; HR.sm = sm; HR.lerp = (a, b, t) => a + (b - a) * t;
  // 決まった乱数と、なめらかなノイズ
  HR.rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const P = new Uint8Array(512), r0 = HR.rng(20261225); { const p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = Math.floor(r0() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
  const V = new Float32Array(256).map(() => r0() * 2 - 1);
  const noise = HR.noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (i, j) => V[P[(P[(X + i) & 255] + Y + j) & 255]]; const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };


  // 道のりごとの表（1 m おき）。B＝高さ、W＝半幅、CX＝まん中の x、PI＝沢の強さ、BM＝両側の土手、SP＝雪ひだの高さ、RG＝尾根（外側が落ちる）、WL＝両側の岩壁、RK＝岩の出やすさ。足りなくなったら倍にのばす
  let cap = 0, N = 0, B, W, CX, PI, BM, SP, RG, WL, RK; const grow = n => { if (n <= cap) return; cap = Math.max(n, cap * 2, 4600); [B, W, CX, PI, BM, SP, RG, WL, RK] = [B, W, CX, PI, BM, SP, RG, WL, RK].map(a => { const q = new Float32Array(cap); if (a) q.set(a); return q; }); };
  const at = (A, s) => { s = clamp(s, 0, N); const i = Math.floor(s), f = s - i; return A[i] + (A[i + 1 > N ? N : i + 1] - A[i]) * f; };
  C.cx = s => at(CX, s); C.base = s => at(B, s); C.w = s => at(W, s); C.pipe = s => at(PI, s); C.rk = s => at(RK, s); C.ridge = s => at(RG, s);
  // 区間ごとの値を、境目 70 m でなめらかにつなぐ
  let S = [], y0 = 0, F = [], R0 = [], grid = [], pipes = [], land = [], def = null, seedR = null, treeS = -40, rt = null;
  C.sect = s => { let i = S.length - 1; while (i > 0 && s < S[i].s) i--; return i; };
  const mix = (s, k, d) => { const i = C.sect(s), v = q => S[q][k] === undefined ? d : S[q][k]; if (i > 0 && s < S[i].s + 35) return HR.lerp(v(i - 1), v(i), sm((s - S[i].s + 35) / 70)); if (i < S.length - 1 && s > S[i + 1].s - 35) return HR.lerp(v(i), v(i + 1), sm((s - S[i + 1].s + 35) / 70)); return v(i); };
  C.mar = s => S[C.sect(s)].mar || 5;
  /** 時間帯（0＝夜〜1.05＝朝）。フリーライドは夜と朝を行き来する */
  C.day = s => { if (def.day !== undefined) return def.day; if (C.L < 1e9) { const d0 = def.day0 || 0; return clamp(d0 + (1 - d0) * s / C.L, 0, 1.05); } const p = Math.max(0, s) / 5200 % 2, t = p > 1 ? 2 - p : p; return HR.lerp(t, sm(t), .6); };
  function table(n) {             // N+1 〜 n m の表を作る
    grow(n + 2); const big = C.big && C.big.s;
    for (let i = N ? N + 1 : 0; i <= n; i++) {
      let g = mix(i, 'grade'); if (i < 40) g = HR.lerp(.12, g, sm(i / 40));
      for (const f of land) if (i > f.s && i < f.s + f.run + 60) g = HR.lerp(g, f.gl, sm((i - f.s) / 14) * (1 - sm((i - f.s - f.run) / 60)));   // 崖の下の急な着地の坂
      if (big && i > big) g = HR.lerp(g, .60, sm((i - big) / 40));          // 大ジャンプの着地の坂
      if (big && i > big + 130) g = HR.lerp(.60, .015, sm((i - big - 130) / 130));
      B[i] = y0; y0 -= g; W[i] = mix(i, 'w'); if (C.L < 1e9 && !def.park) W[i] = HR.lerp(W[i], 95, sm((i - C.L + 150) / 110));                 // ふもとは広く平ら（ドライブイン）
      let p = 0; for (const [a, b] of pipes) if (i > a - 30 && i < b + 60) p = Math.max(p, sm((i - a) / 50) * (1 - sm((i - b) / 45))); PI[i] = p; BM[i] = mix(i, 'berm', 0); SP[i] = mix(i, 'spine', 0) * (1 - p); RG[i] = mix(i, 'ridge', 0); WL[i] = mix(i, 'wall', 0); RK[i] = mix(i, 'rock', 0);
      const k = sm(i / 200) * (C.L < 1e9 ? 1 - sm((i - C.L + 720) / 200) : 1); CX[i] = def.park ? 0 : k * ((26 * Math.sin(i / 172) + 13 * Math.sin(i / 71 + 1)) * (1 - .35 * p) + mix(i, 'bend', 0) * Math.sin(i / 33));
    }
    N = Math.max(N, n);
  }

  // 仕掛け
  function addF(list) {
    for (const f of list) { if (def.sea && f.w === 46) f.w = 90;   /* 尾根の下のほうまで段を通す（横に切れ目を見せない） */ f.a = f.t === 'roll' ? f.s - f.len / 2 : f.s - f.len; f.b = f.t === 'roll' ? f.s + f.len / 2 : f.s; for (let k = Math.floor(f.a / 20); k <= Math.floor(f.b / 20); k++) (grid[k] = grid[k] || []).push(f); if (f.gl) land.push(f); if (!f.small && f.t !== 'roll') C.news.push({ t: 'edge', s: f.s, f }); }
    F.push(...list); F.sort((a, b) => a.s - b.s);
  }
  const EDGE = .7;
  function feat(s, u) {
    const g = grid[Math.floor(s / 20)]; if (!g) return 0; let h = 0;
    for (const f of g) {
      if (s < f.a || s > f.b) continue; const d = Math.abs(u - f.u), e = f.nat ? f.pil ? 1.7 : 4 : f.t === 'kick' ? EDGE : 8; if (d > f.w + e) continue;
      const side = sm((f.w + e - d) / e), t = (s - f.a) / f.len;
      h = Math.max(h, side * f.h * (f.t === 'roll' ? .5 - .5 * Math.cos(t * 2 * Math.PI) : f.cliff ? t * t * (2.1 - 1.1 * t) : f.pil ? sm(t / .62) * (1 - .06 * t * t) : f.t === 'drop' ? t * t * (1.6 - .6 * t) : f.big ? Math.pow(t, 2.0) : Math.pow(t, 1.9)));
    }
    return h;
  }
  /** 雪ひだ：斜面を縦に走る、ふちのとがった細い尾根の列。まん中（u＝0）が 1 本目のてっぺん */
  const spine = (s, u) => { const q = u / (15 + 2.5 * noise(s / 90, 7)) + .5 + .30 * noise(s / 58, u / 60 + 3), i = Math.floor(q), d = Math.abs(2 * (q - i) - 1), e = Math.sqrt(d * d + .012) - .11; return Math.pow(Math.max(0, 1 - e), 1.45) * (.80 + .32 * noise(s / 37, i * 5.3 + 20)); };
  /** コースの座標（s, u）での高さ */
  C.hs = (s, u) => {
    let y = at(B, s) + feat(s, u); const w = at(W, s), a = Math.abs(u), p = at(PI, s);
    if (p > 0) {                        // 沢：底は平ら、両側は丸い壁（ふちは急）
      const q = clamp((a - 3.2) / 5.6, 0, 1), wall = 5.4 * (1 - Math.sqrt(Math.max(0, 1 - q * q * .955))) / (1 - Math.sqrt(1 - .955)); const deck = a > 8.8 ? Math.min(2.2, (a - 8.8) * .10) : 0;
      y += p * (wall + deck);
    }
    const sp = at(SP, s), rg = at(RG, s), wl = at(WL, s); if (sp > 0) y += sp * spine(s, u) * (1 - sm((a - w - 26) / 20));
    const o = a - w; if (rg > 0) { const c0 = sm(a / 5), q = a + 2.2 * noise(s / 31, u > 0 ? 3 : 8) * c0, e = q - w; y += rg * (-.30 * Math.min(q * q, 2 * w * q - w * w) / Math.max(4, w) + (u > 0 ? .75 * c0 * sm((e + 4.5) / 4) : 0) - (e > 0 ? u > 0 ? e < 5 ? e * e * .17 : 4.25 + (e - 5) * 1.7 : e < 9 ? e * e * .05 : 4.05 + (e - 9) * .95 : 0) + (u > 0 ? sm((e - 2) / 5) * (1.7 * noise(s / 8 + 5, u / 3.4) + .6 * noise(s / 2.8, u / 1.9)) : 0)); }   // 尾根：右は雪庇のふちから岩の急な面、左は雪の斜面
    if (wl > 0 && o > -1.5) { const q = o + 1.5; y += wl * (q < 3 ? q * q * .30 : q < 11 ? 2.7 + (q - 3) * 2.1 : 19.5 + (q - 11) * .55) + wl * sm((q - 3) / 4) * (1.9 * noise(s / 7 + 5, u / 3.1) + .8 * noise(s / 2.6, u / 1.7 + 9)); }
    if (o > 0) y += (1 - p) * (1 - rg) * (1 - wl) * ((o < 7 ? o * o * .075 : o < 30 ? 3.675 + (o - 7) * .62 : 17.9 - (o - 30) * (o - 30) * .009) + at(BM, s) * sm(o / 4.5));
    if (def.sea && o > 22) { const q = o - 22; y -= (1 - rg) * (1 - sm((s - C.L + 720) / 200)) * (q < 14 ? q * q * .07 : 13.7 + (q - 14) * 1.96); }   // 土手の向こうは落ちていく（尾根から見たとき、地面の切れ目を見せない）
    const m = 1 - p * .8; y += m * (.34 * noise(s / 13, u / 9) + .10 * noise(s / 4.1 + 40, u / 4.3)) * sm((s - 20) / 40) * (s > C.L - 180 ? 1 - sm((s - C.L + 180) / 60) : 1) + (o > 0 ? Math.min(1, o / 14) * 2.2 * noise(s / 27, u / 23 + 9) * (1 - p * .7) : 0);
    return y;
  };
  C.H = (x, z) => C.hs(-z, x - at(CX, clamp(-z, 0, N)));
  /** 面の向き。ふち（段）をまたぐと、段の側の傾きは使わない（β0.13.0 まで：ふちの 22cm 以内で段を坂とみなし、真横へ飛ばされていた） */
  const slope = (b, m, f, e) => { const p = (m - b) / e, q = (f - m) / e; return Math.abs(p - q) > 1.4 ? Math.abs(p) < Math.abs(q) ? p : q : (p + q) / 2; };
  C.normal = (x, z, o) => { const e = .22, m = C.H(x, z), hx = slope(C.H(x - e, z), m, C.H(x + e, z), e), hz = slope(C.H(x, z - e), m, C.H(x, z + e), e), l = 1 / Math.sqrt(hx * hx + hz * hz + 1); o[0] = -hx * l; o[1] = l; o[2] = -hz * l; return o; };
  C.pos = (s, u) => [at(CX, s) + u, C.hs(s, u), -s];
  C.onPil = (s, u) => { for (let k = Math.max(0, Math.floor(s / 20) - 1); k <= Math.floor(s / 20); k++) for (const f of grid[k] || []) if (f.pil && s > f.a - 1 && s < f.s + 1 && Math.abs(u - f.u) < f.w + 2.6) return true; return false; };
  /** 次のジャンプ台のふちまでの道のり（無ければ大きい数） */
  C.lipAhead = (s, u) => { let d = 1e9; for (let k = Math.floor(s / 20); k <= Math.floor(s / 20) + 1; k++) for (const f of grid[k] || []) if (f.t !== 'roll' && f.s >= s && Math.abs(u - f.u) <= f.w) d = Math.min(d, f.s - s); return d; };
  /** ジャンプ台の坂の上か、崖のふちにいるか（レール前の小さい台は数えない） */
  C.onLip = (s, u) => { for (let k = Math.max(0, Math.floor(s / 20) - 1); k <= Math.floor(s / 20) + 1; k++) for (const f of grid[k] || []) if (f.t !== 'roll' && !f.small && s > (f.t === 'kick' ? f.a : f.s - 4) && s < f.s + 3 && Math.abs(u - f.u) <= f.w + (f.nat ? 3.5 : 1.5)) return true; return false; };
  /** ゾーンの輪郭を出すふち（レール前の小さい台は数えない） */
  C.lipBig = (s, u) => { let d = 1e9; for (let k = Math.floor(s / 20); k <= Math.floor(s / 20) + 2; k++) for (const f of grid[k] || []) if (f.t !== 'roll' && !f.small && f.s >= s && Math.abs(u - f.u) <= f.w + 1.2) d = Math.min(d, f.s - s); return d; };
  /** 抜けたばかりの大きな崖 */
  C.cliffAt = s => { for (const f of land) if (s > f.s - 1.5 && s < f.s + 12) return f; return null; };

  // 棒：前に小さな台を足し、両はしを直線でつなぐ
  const addR = list => { for (const r of list) { const a = C.pos(r.s0, r.u0), b = C.pos(r.s1, r.u1); a[1] = C.hs(r.s0 + .3, r.u0) + r.h; b[1] = C.hs(r.s1, r.u1) + r.h; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), q = Object.assign({}, r, { a, b, len: l, d: d.map(v => v / l) }); C.rails.push(q); C.news.push({ t: 'rail', s: r.s0, r: q }); } };
  const lead = L => L.map(r => ({ t: 'kick', s: r.s0 - .6, u: r.u0, w: 1.5, len: 5, h: r.h * .95, small: 1 }));

  // 木・樹氷・雪だるま。hit＝当たりの半径（0 は飾り）
  const tall = { rock: 1.5, serac: 9 };
  const near = (s, u, pad) => F.some(f => s > f.a - 6 - pad && s < f.s + (f.big ? 400 : f.gl ? f.run + 30 : f.t === 'roll' ? 0 : 52) && Math.abs(u - f.u) < Math.min(f.w, 12) + 3.2) || R0.some(r => s > r.s0 - 14 && s < r.s1 + 12 && Math.abs(u - r.u0) < 4);
  const put = (A, k, o) => (A[k] = A[k] || []).push(o);
  const add = (k, s, u, sc, hit) => { if (k !== 'man' && s < 24 && Math.abs(u) < 26) return; const p = C.pos(s, u), o = { k, s, u, x: p[0], y: p[1], z: p[2], sc, r: rt() * 6.28, hit, h: tall[k] }; C.trees.push(o); if (k === 'man') C.news.push({ t: 'man', s, o }); else put(C.treeBy, Math.floor(s / 10), o); if (hit) put(C.hits, Math.floor(s / 10), o); };
  function forest(to) {            // 両側の森
    for (; treeS < to; treeS += 4.6) {
      const s = treeS, q0 = Math.max(0, s), S0 = S[C.sect(q0)], w = C.w(q0) + (C.pipe(q0) > .3 ? 6.5 : S0.gap || 4), open = s > C.L - 210 ? .25 : S0.open || 1, k = S0.tree || 'fir';
      for (const q of [-1, 1]) for (let u = w; u < w + 52; u += 4.8) { if (rt() > (.70 - (u - w) * .004) * open) continue; const ss = s + rt() * 4, uu = q * (u + rt() * 4.2); if (s < 26 && Math.abs(uu) < 26) continue; if (ss < 0 && Math.abs(uu) < 34) continue; add(k, ss, uu, .75 + rt() * .7, Math.abs(uu) < w + 9 ? .55 : 0); }
    }
  }
  const scat = c => { for (let i = 0; i < c.n; i++) { const s = c.s0 + rt() * (c.s1 - c.s0), u = (rt() * 2 - 1) * c.w; if (Math.abs(u) > c.in && !near(s, u, 3)) add(c.k, s, u, .65 + rt() * .55, c.k === 'ice' ? .8 : c.k === 'rock' ? 1.1 : c.k === 'serac' ? 2.3 : .5); } };
  /** 両側に立ちならぶ物（氷の塔・大きな岩）。gap＝コースのふちからのすき間 */
  const wall = c => { for (const q of [-1, 1]) for (let s = c.s0 + (q > 0 ? c.step / 2 : 0); s < c.s1; s += c.step * (.7 + rt() * .6)) for (let j = 0; j < (c.rows || 1); j++) { const u = C.w(s) + c.gap + j * c.step * .8 + rt() * c.step * .5; add(c.k, s + (rt() - .5) * 4, q * u, c.sc[0] + rt() * (c.sc[1] - c.sc[0]) + j * .25, j ? 0 : c.k === 'serac' ? 2.3 : 1.1); } };

  /** コースを切りかえる。seed はフリーライドの地形の種 */
  C.load = (id, seed = 1) => {
    def = C.def = HR.COURSES[id]; C.id = id; C.L = def.L || Infinity; C.seed = seed; N = 0; y0 = 0; S = C.sects = def.SECT.slice(); F = C.feat = []; grid = []; land = []; pipes = def.PIPE ? def.PIPE.slice() : []; C.rails = []; C.trees = []; C.hits = []; C.treeBy = []; C.news = []; treeS = -40; rt = HR.rng(7); R0 = []; C.big = null; C.ready = Infinity;
    if (C.L === Infinity) { seedR = HR.rng(seed * 7919 + 13); last = []; gi = 0; genS = S[S.length - 1].s; S.pop(); C.ready = 0; C.extend(1500); return; }
    R0 = def.RAILS.slice(); addF([...def.FEAT.map(f => Object.assign({}, f)), ...lead(R0)]); C.big = F.find(f => f.big); table(C.L + 700); addR(R0); if (def.park) for (const r of R0) C.news.push({ t: 'edge', s: r.s0, f: { t: 'kick', s: r.s0 - .6, u: r.u0, w: 1.3 } });   /* 棒の入口が遠くから分かるように、旗を立てる */ forest(C.L + 60); def.scat.forEach(scat); (def.walls || []).forEach(wall);
    if (!def.park) for (let i = 0; i < 230; i++) { const s = C.L + 6 + rt() * 60, u = (rt() * 2 - 1) * 74; add('fir', s, u, .8 + rt() * .8, 0); } if (!def.park) for (let i = 0; i < 70; i++) { const q = i % 2 ? 1 : -1; add('fir', C.L - 110 + rt() * 100, q * (44 + rt() * 30), .8 + rt() * .7, 0); }   // 国道の向こうと、駐車場の両わきの林
    for (const [s, u] of def.men) add('man', s, u, 1, .5); for (const q of def.signs) C.news.push({ t: 'sign', s: q[0], a: q }); if (def.lift) C.news.push({ t: 'lift', s: def.lift[0], a: def.lift });
  };

  // ---------- フリーライド：地形のかたまりを、くじ引きでつなぐ ----------
  let genS = 0, last = [], gi = 0; const pick = a => a[Math.floor(seedR() * a.length)], rnd = (a, b) => a + seedR() * (b - a);
  const kick = (s, u, w, h, o) => Object.assign({ t: 'kick', s, u, w, len: 7 + h * 1.6, h }, o), drop = (s, h) => ({ t: 'drop', s, u: 0, w: 46, len: 34 + h * 2, h }), roll = (s, h, w) => ({ t: 'roll', s, u: 0, w, len: 20 + h * 6, h });
  /** 崖：gl＝下の坂の急さ、run＝その長さ */
  const cliff = (s, h) => ({ t: 'drop', cliff: 1, s, u: 0, w: 46, len: 44 + h * 3, h, gl: .62, run: 70 + h * 3.6 });
  const KIT = {
    forest: (a, lv) => { const n = 520, f = [], r = []; for (let s = a + 90; s < a + n - 70; s += rnd(105, 135)) { const q = seedR(); if (q < .34) f.push(kick(s, rnd(-4, 4), 5, rnd(2.8, 3.8))); else if (q < .60) f.push(kick(s, -8, 4, rnd(2.6, 3.4)), kick(s + 12, 8, 4, rnd(2.6, 3.4))); else if (q < .82) f.push(drop(s, rnd(5, 7 + lv * 2))); else r.push({ s0: s - 12, s1: s + 12, u0: rnd(-4, 0), u1: rnd(0, 4), h: 1, k: 'log' }); } return { n, sect: { name: '樹氷の森', grade: .31, w: 18 }, f, r, scat: [{ k: 'fir', n: 70, w: 17, in: 3.5 }], sign: ['この先 樹氷の森'] }; },
    trail: (a, lv) => { const n = rnd(380, 520), f = [], r = []; for (let s = a + 80; s < a + n - 60; s += rnd(85, 120)) { const q = seedR(); if (q < .45) f.push(kick(s, rnd(-1, 1), 2.6, rnd(2.2, 3.0))); else if (q < .72) f.push(drop(s, rnd(5, 8 + lv * 3))); else if (q < .85) f.push(roll(s, 1.5, 8)); else r.push({ s0: s - 10, s1: s + 12, u0: rnd(-1.5, 1.5), u1: rnd(-1.5, 1.5), h: .9, k: 'log' }); } return { n, sect: { name: '獣道', grade: .33, w: 5, berm: 1.5, bend: 7, gap: 2.6, open: 1.35, mar: 1.6 }, f, r, sign: ['けもの道', '熊に注意'] }; },
    park: () => { const n = 600, f = [], r = []; for (let s = a0(80); s < 520; s += rnd(125, 150)) { const h = rnd(3.4, 5.2), t = s; f.push(...(seedR() < .5 ? [kick(t, 0, 8, h, { park: 1 })] : [kick(t, 7, 5.5, h, { park: 1 }), kick(t, -7, 5.5, h * .85, { park: 1 })])); r.push({ s0: t - 78, s1: t - 50, u0: 8, u1: 8, h: 1, k: pick(['rail', 'pipe']) }, { s0: t - 78, s1: t - 50, u0: -8, u1: -8, h: 1, k: pick(['rail', 'pipe', 'box']) }); } return { n, rel: 1, sect: { name: '廃スキー場', grade: .28, w: 21 }, f, r, lift: 1, sign: ['ネリ高原スキー場', '1998年 閉鎖'] }; },
    pipe: a => ({ n: 540, sect: { name: '凍った沢', grade: .29, w: 7.2 }, f: [kick(a + 505, 0, 6, 3.6)], r: [], pipe: [a + 10, a + 440], sign: ['沢 注意'] }),
    cliff: (a, lv) => { const h = rnd(13, 18) + lv * 12; return { n: 330 + h * 5, sect: { name: '断崖', grade: .36, w: 17 }, f: [kick(a + 62, rnd(-5, 5), 5, 3), cliff(a + 215, h)], r: [], sign: ['断崖 ' + Math.round(h) + 'm', '止まれ'] }; },
    ice: (a, lv) => { const f = []; for (let s = a + 90; s < a + 470; s += rnd(105, 130)) seedR() < .6 ? f.push(drop(s, rnd(6, 9 + lv * 2))) : f.push(kick(s, -10, 7, 4), kick(s, 10, 7, 4)); return { n: 540, sect: { name: '氷の大斜面', grade: .39, w: 28, tree: 'ice', open: .5 }, f, r: [], scat: [{ k: 'ice', n: 60, w: 28, in: 4 }] }; },
    open: () => ({ n: 460, rel: 1, sect: { name: '月の雪原', grade: .34, w: 30, open: .4 }, f: [roll(100, 2, 30), roll(150, 2.4, 30), kick(250, 0, 11, 5.8), roll(370, 2.6, 30)], r: [], men: 1 }),
    spine: (a, lv) => { const f = []; for (let s = a + 130; s < a + 470; s += rnd(95, 125)) f.push(seedR() < .6 ? HR.nat(s, rnd(-7, 7), 6, rnd(2.8, 3.8)) : drop(s, rnd(6, 9 + lv * 3))); return { n: 540, sect: HR.BC.spine('雪ひだ', .46, 21), f, r: [], scat: [{ k: 'rock', n: 14, w: 24, in: 8 }] }; },
    ridge: () => { const f = []; for (let s = a0(110); s < 420; s += rnd(95, 120)) f.push(seedR() < .6 ? HR.nat(s, 0, 4.5, rnd(2.4, 3.4)) : drop(s, rnd(5, 8))); return { n: 470, rel: 1, sect: HR.BC.ridge('ナイフの尾根', .36, 9), f, r: [] }; },
    ice2: (a, lv) => { const h = rnd(12, 16) + lv * 8; return { n: 560, sect: HR.BC.glacier('氷の塔', .40, 11), f: [HR.nat(a + 120, 0, 5, 3), Object.assign(cliff(a + 300, h), { nat: 1, ice: 1, w: 90 }), HR.nat(a + 470, 0, 6, 3.4)], r: [], walls: [{ k: 'serac', step: 13, gap: 3.5, sc: [.8, 1.5], rows: 2 }] }; }
  }; const a0 = x => x;
  C.extend = to => {
    while (C.ready < to) {
      const lv = clamp(genS / 9000, 0, 1), all = Object.keys(KIT).filter(k => !last.slice(-3).includes(k)), k = gi === 0 ? 'forest' : gi === 1 ? 'trail' : last.length > 3 && !last.slice(-4).includes('cliff') || gi === 2 ? 'cliff' : pick(all), a = genS, q = KIT[k](a, lv); gi++; last.push(k);
      if (q.rel) { q.f.forEach(f => f.s += a); q.r.forEach(r => { r.s0 += a; r.s1 += a; }); } S.push(Object.assign({ s: a, id: k }, q.sect)); if (q.pipe) pipes.push(q.pipe); genS = Math.round(a + q.n); R0.push(...q.r); addF([...q.f, ...lead(q.r)]); const e = genS - 40; table(e); addR(q.r); forest(e - 12);
      (q.scat || []).forEach(c => scat(Object.assign({ s0: a + 40, s1: e - 40 }, c))); (q.walls || []).forEach(c => wall(Object.assign({ s0: a + 50, s1: e - 50 }, c))); if (q.men) for (let i = 0; i < 3; i++) add('man', a + rnd(60, 380), rnd(-14, 14), 1, .5); if (q.sign) C.news.push({ t: 'sign', s: a - 12, a: [a - 12, pick([-1, 1]) * (C.w(a - 12) * .85 + 1), 2.8, 1.3, q.sign, k === 'cliff' ? { bg: '#e8c22a', fg: '#1a1a1a', bd: '#1a1a1a' } : k === 'park' ? { bg: '#1c4a7a', fg: '#f2f4f0', bd: '#f2f4f0' } : {}] }); if (q.lift) C.news.push({ t: 'lift', s: a, a: [a + 10, e - 20] }); C.ready = e - 30;
    }
  };
  C.trim = s => { const cut = A => { const k = A.findIndex(f => (f.b || f.s1 || f.s) > s); if (k > 0) A.splice(0, k); }; cut(F); cut(R0); cut(C.rails); C.trees = C.trees.filter(o => o.s > s); land = land.filter(f => f.s + f.run > s - 100); pipes = pipes.filter(p => p[1] > s - 200); const g = Math.floor(s / 10); for (const A of [C.hits, C.treeBy]) for (let k = g - 1; k >= 0 && A[k]; k--) delete A[k]; for (let k = Math.floor(s / 20) - 1; k >= 0 && k > s / 20 - 60; k--) delete grid[k]; };
  C.load('dawn');
})(typeof window !== 'undefined' ? window : globalThis);

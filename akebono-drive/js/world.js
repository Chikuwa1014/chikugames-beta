/* 世界を作る：モデルの読み込み、道（本線・ランプ・渡り線）、壁、街灯、標識、街。 */
(function () {
  const AD = window.AD, T = AD.T, B = BABYLON;
  const W = AD.w = { models: {}, sets: [] };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rr = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)];

  /* ---------- モデル（assets/models.dat。作り方は dev/blender/export_models.py） ---------- */
  AD.loadModels = async function (url) {
    const r = await fetch(url); if (!r.ok) throw new Error('models ' + r.status);
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    W.js = js; W.buf = buf; W.base = 4 + n;
  };
  const ATT = ['position', 'normal', 'acol', 'aaux', 'tint', 'world0', 'world1', 'world2', 'world3'];
  AD.objMat = function (name, lo, sz, k) {
    const m = AD.mat(name, 'adObj', ATT); m.setFloat('uM', k && k.x > .5 ? 1 : /^(sugi|broad)/.test(name) ? 2 : /^(house|mansion|office|danchi|tower|apart|shop)/.test(name) ? 3 : 0);
    m.setVector3('uLo', lo || B.Vector3.Zero()); m.setVector3('uSz', sz || B.Vector3.One()); m.setFloat('uPack', lo ? 1 : 0);
    m.setVector4('uK', k || new B.Vector4(0, 0, 0, 0)); m.setVector4('uFade', new B.Vector4(-2, -1, 1e6, 2e6)); for (const n of ['uMin', 'uLF', 'uLR']) m.setVector4(n, B.Vector4.Zero()); return m;
  };
  AD.model = function (name, k) {
    if (W.js[name].make) return W.js[name].make();   // 手で組んだ形（面のファイルが W.js に足す）
    const it = W.js[name], e = AD.engine, m = new B.Mesh(name, AD.scene), VB = B.VertexBuffer;
    const raw = new Uint8Array(W.buf, W.base + it.v, it.nv * 20), db = new B.Buffer(e, raw.slice(), false, 20, false, false, true);
    m.setVerticesBuffer(new VB(e, db, 'position', false, false, 20, false, 0, 3, VB.UNSIGNED_SHORT, true, true), false);
    m.setVerticesBuffer(new VB(e, db, 'normal', false, false, 20, false, 8, 3, VB.BYTE, true, true), false);
    m.setVerticesBuffer(new VB(e, db, 'acol', false, false, 20, false, 12, 4, VB.UNSIGNED_BYTE, true, true), false);
    m.setVerticesBuffer(new VB(e, db, 'aaux', false, false, 20, false, 16, 4, VB.UNSIGNED_BYTE, true, true), false);
    const ib = W.base + it.i, src = it.i32 ? new Uint32Array(W.buf.slice(ib, ib + it.ni * 4)) : new Uint16Array(W.buf.slice(ib, ib + it.ni * 2));
    m.setIndices(src, it.nv);
    m.material = AD.objMat(name + 'M', new B.Vector3(...it.lo), new B.Vector3(...it.sz), k);
    m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.doNotSyncBoundingInfo = true; return m;
  };
  /* 遠く用の軽い形。こまかさ cell(m) のますごとに頂点を1つへまとめる（輪かくが細らないよう、外がわの点を残す）。
     光る面（窓・ランプ）はそのまま。hard は角をつぶさない（建物・車） */
  AD.modelLow = function (name, cell, hard, k) {
    const it = W.js[name], D = new DataView(W.buf, W.base + it.v, it.nv * 20), ib = W.base + it.i, src = it.i32 ? new Uint32Array(W.buf.slice(ib, ib + it.ni * 4)) : new Uint16Array(W.buf.slice(ib, ib + it.ni * 2));
    const P = i => [0, 1, 2].map(j => it.lo[j] + D.getUint16(i * 20 + j * 2, true) / 65535 * it.sz[j]), nor = i => [8, 9, 10].map(j => D.getInt8(i * 20 + j) / 127), by = (i, j) => D.getUint8(i * 20 + j) / 255;
    const mid = it.lo.map((v, j) => v + it.sz[j] / 2), cl = new Map(), of = [];
    for (let i = 0; i < it.nv; i++) { const p = P(i), key = p.map(v => Math.round(v / cell)).join(), d = Math.hypot(...p.map((v, j) => (v - mid[j]) / it.sz[j])); let c = cl.get(key); if (!c) cl.set(key, c = { id: cl.size, d: -1, n: [0, 0, 0] }); if (d > c.d) { c.d = d; c.p = p; } const n = nor(i); for (let j = 0; j < 3; j++) c.n[j] += n[j]; of.push(c); }
    const b = new Builder(), seen = new Set(), vs = new Map();
    const vert = (i, full) => { const c = of[i], n = hard || full ? nor(i) : c.n, key = full ? 'f' + i : c.id + ':' + [12, 13, 14, 17].map(j => D.getUint8(i * 20 + j) >> (j === 17 ? 0 : 4)) + (hard ? n.map(v => Math.round(v * 2)) : ''); let o = vs.get(key);
      if (o === undefined) { o = b.p.length / 3; vs.set(key, o); const l = Math.hypot(...n) || 1; b.p.push(...(full ? P(i) : c.p)); b.n.push(...n.map(v => v / l)); b.c.push(by(i, 12), by(i, 13), by(i, 14), by(i, 15)); b.a.push(by(i, 16), by(i, 17), by(i, 18), by(i, 19)); } return o; };
    for (let t = 0; t < it.ni; t += 3) { const q = [src[t], src[t + 1], src[t + 2]], full = D.getUint8(q[0] * 20 + 17) > 0; if (!full) { const e = q.map(i => of[i].id); if (e[0] === e[1] || e[1] === e[2] || e[0] === e[2]) continue; const key = e.sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); } b.i.push(...q.map(i => vert(i, full))); }
    const m = b.mesh(name + 'Low'); if (k) { m.material.setVector4('uK', k); m.material.setFloat('uM', 1); } return m;
  };
  /* 遠く用の木。もとのモデルの高さごとの太さと色をはかって、杉は段のある円すい、広葉樹はでこぼこの丸い形に組む */
  AD.treeLow = function (name, cone) {
    const it = W.js[name], D = new DataView(W.buf, W.base + it.v, it.nv * 20), R = cone ? 6 : 5, S = cone ? 6 : 8, b = new Builder(), h0 = it.lo[1], H = it.sz[1], bin = [...Array(R)].map(() => ({ r: [], c: [0, 0, 0], x: 0, z: 0 }));
    const leaf = cone ? .14 : 0;   // 杉は、下のほうは幹だけ
    for (let i = 0; i < it.nv; i++) { const y = D.getUint16(i * 20 + 2, true) / 65535, k = Math.min(R - 1, Math.floor((y - leaf) / (1 - leaf) * R)); if (k < 0) continue; const q = bin[k], x = it.lo[0] + D.getUint16(i * 20, true) / 65535 * it.sz[0], z = it.lo[2] + D.getUint16(i * 20 + 4, true) / 65535 * it.sz[2]; q.r.push(Math.hypot(x, z)); for (let j = 0; j < 3; j++) q.c[j] += (D.getUint8(i * 20 + 12 + j) / 255) ** 2; }
    for (const q of bin) { q.c = q.c.map(v => v / Math.max(1, q.r.length)); q.r.sort((a, c) => a - c); q.R = q.r[Math.floor(q.r.length * .88)] || .3; }
    const Y = f => h0 + H * (leaf + (1 - leaf) * f), jit = (k, s) => (cone ? .82 : .70) + (cone ? .36 : .56) * ((Math.sin(k * 12.9 + (s % S) * 78.2) * 43758.5 % 1 + 1) % 1), pt = (r, y, k, s) => { const a = 6.2832 * (s + (k % 2) * .5) / S, w = r * jit(k, s); return [Math.cos(a) * w, y, Math.sin(a) * w]; };
    const tri = (p, q, r, c) => { const o = b.p.length / 3; for (const v of [p, q, r]) { const l = Math.hypot(v[0], v[2]) || 1; b.p.push(...v); const n = [v[0] / l * .8, cone ? .45 : (v[1] - Y(.5)) / H * 1.8, v[2] / l * .8], m = Math.hypot(...n); b.n.push(...n.map(x => x / m)); b.c.push(...c.map(Math.sqrt), 1); b.a.push(0, 0, 0, 0); } b.i.push(o, o + 1, o + 2); };
    if (cone) { bin.forEach((q, k) => { const top = [0, Y(Math.min(1, (k + 1.9) / R)), 0]; for (let s = 0; s < S; s++) tri(pt(q.R * 1.08, Y(k / R), k, s), pt(q.R * 1.08, Y(k / R) - .25, k, s + 1), top, q.c); }); }
    else { const ring = [[0, .02]].concat(bin.map((q, k) => [q.R * [.62, 1, .98, .80, .46][k], (k + .5) / R]), [[0, 1]]); for (let k = 0; k < ring.length - 1; k++) for (let s = 0; s < S; s++) { const c = bin[Math.min(R - 1, k)].c, f = (j, t) => { const a = 6.2832 * t / S, w = ring[j][0] * jit(j, t); return [Math.cos(a) * w, Y(ring[j][1]) + (jit(j + 9, t) - .98) * (ring[j][0] ? 1.6 : 0), Math.sin(a) * w]; }; if (k) tri(f(k, s), f(k, s + 1), f(k + 1, s), c); if (k < ring.length - 2) tri(f(k, s + 1), f(k + 1, s + 1), f(k + 1, s), c); } }
    const c = [.05, .038, .028], bot = cone ? h0 : h0 - 2.2, up = cone ? Y(.05) : Y(.25); for (let s = 0; s < 3; s++) { const p = (y, t) => [Math.cos(t * 2.0944) * .18, y, Math.sin(t * 2.0944) * .18]; tri(p(bot, s), p(bot, s + 1), p(up, s), c); tri(p(bot, s + 1), p(up, s + 1), p(up, s), c); }
    return b.mesh(name + 'Low');
  };
  /* 車の灯の場所と大きさをはかって、シェーダーへ渡す（遠くで1画素より小さくならないように） */
  AD.carLights = function (name, mesh) {
    const it = W.js[name], D = new DataView(W.buf, W.base + it.v, it.nv * 20);
    for (const [kind, u] of [[2, 'uLF'], [1, 'uLR']]) {
      const lo = [9, 9], hi = [-9, -9]; for (let i = 0; i < it.nv; i++) { if (D.getUint8(i * 20 + 17) !== kind) continue; const p = [0, 1].map(j => it.lo[j] + D.getUint16(i * 20 + j * 2, true) / 65535 * it.sz[j]); if (p[0] <= 0) continue; for (const j of [0, 1]) { lo[j] = Math.min(lo[j], p[j]); hi[j] = Math.max(hi[j], p[j]); } }
      if (hi[0] > 0) mesh.material.setVector4(u, new B.Vector4((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, Math.max(.02, (hi[0] - lo[0]) / 2), Math.max(.02, (hi[1] - lo[1]) / 2)));
    }
    return mesh;
  };
  /* 出しはじめと消えおわりの距離（m）。a0〜a1 でじわっと出て、b0〜b1 でじわっと消える */
  AD.fade = (m, a0, a1, b0, b1) => { m.material.setVector4('uFade', new B.Vector4(a0, a1, b0, b1)); return m; };
  /* 同じ形をたくさん置く入れ物。毎コマ書きかえるもの（車）と、道のりで窓を切って使うもの（街）で共通 */
  AD.pool = function (mesh, cap) {
    const p = { mesh, cap: 0, n: 0 };
    p.size = c => { const m = p.mx, t = p.tn; p.cap = c; p.mx = new Float32Array(c * 16); p.tn = new Float32Array(c * 4); if (m) { p.mx.set(m); p.tn.set(t); } mesh.thinInstanceSetBuffer('matrix', p.mx, 16, false); mesh.thinInstanceSetBuffer('tint', p.tn, 4, false); };
    p.size(cap);
    p.reset = () => { p.n = 0; };
    p.add = (x, y, z, h, pitch, r, g, b, a, sx, sy, sz, roll) => {
      if (p.n >= p.cap) p.size(p.cap * 2); const o = p.n * 16, M = p.mx, ch = Math.cos(h), sh = Math.sin(h), cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
      sx = sx || 1; sy = sy || sx; sz = sz || sx; const cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
      const X = [ch, 0, -sh], F = [sh * cp, sp, ch * cp], U = [-sh * sp, cp, -ch * sp];
      for (let i = 0; i < 3; i++) { M[o + i] = (X[i] * cr + U[i] * sr) * sx; M[o + 4 + i] = (U[i] * cr - X[i] * sr) * sy; M[o + 8 + i] = F[i] * sz; }
      M[o + 3] = M[o + 7] = M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
      const t = p.n * 4; p.tn[t] = r; p.tn[t + 1] = g; p.tn[t + 2] = b; p.tn[t + 3] = a; p.n++;
    };
    p.copy = i => { if (p.n >= p.cap) p.size(p.cap * 2); p.mx.set(i.m, p.n * 16); p.tn.set(i.t, p.n * 4); p.n++; };
    p.flush = () => { mesh.thinInstanceCount = p.n; mesh.setEnabled(p.n > 0); if (p.n) { mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('tint'); } };
    return p;
  };

  /* ---------- 手で組む形（壁・橋・標識の柱など） ---------- */
  function Builder() { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; }
  Builder.prototype.quad = function (q, col, gloss, kind) {
    const o = this.p.length / 3, [a, b, c] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
    for (const w of q) { this.p.push(...w); this.n.push(...n); this.c.push(Math.sqrt(col[0]), Math.sqrt(col[1]), Math.sqrt(col[2]), 0); this.a.push(gloss || 0, (kind || 0) / 255, 0, 0); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  Builder.prototype.box = function (x0, x1, y0, y1, z0, z1, col, gl, kind) {
    const f = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const q of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]]) this.quad(q.map(i => f[i]), col, gl, kind);
  };
  /* 断面（[lat, 高さ] の折れ線）を道に沿ってのばす。pts(s) が断面を返す */
  Builder.prototype.sweep = function (road, s0, s1, step, pts, col, gloss) {
    let prev = null, ps = null, q = {};
    for (let s = s0; s <= s1 + .01; s += step) {
      const sec = pts(s); const cur = sec && sec.map(([l, y]) => { AD.at(road, s, l, q); return [q.x, q.y + y, q.z]; });
      if (prev && cur) for (let k = 0; k < cur.length - 1; k++) this.quad([prev[k], prev[k + 1], cur[k + 1], cur[k]], typeof col === 'function' ? col(k, s) : col, gloss);
      prev = cur; ps = s;
    }
  };
  Builder.prototype.tube = function (pts, rad, col, gl, seg) {
    seg = seg || 6;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); const f = d.map(v => v / l);
      const r = Math.abs(f[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; const ul = Math.hypot(...u); u = u.map(v => v / ul);
      const v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
      const pt = (c, R, j) => { const t = 2 * Math.PI * j / seg; return [0, 1, 2].map(i => c[i] + (u[i] * Math.cos(t) + v[i] * Math.sin(t)) * R); };
      for (let j = 0; j < seg; j++) this.quad([pt(a, rad[k], j), pt(a, rad[k], j + 1), pt(b, rad[k + 1], j + 1), pt(b, rad[k + 1], j)], col, gl);
    }
  };
  Builder.prototype.mesh = function (name) {
    const m = new B.Mesh(name, AD.scene), e = AD.engine, F = a => new Float32Array(a), VB = B.VertexBuffer;
    m.setVerticesBuffer(new VB(e, F(this.p), 'position', false, false, 3)); m.setVerticesBuffer(new VB(e, F(this.n), 'normal', false, false, 3));
    m.setVerticesBuffer(new VB(e, F(this.c), 'acol', false, false, 4)); m.setVerticesBuffer(new VB(e, F(this.a), 'aaux', false, false, 4));
    m.setIndices(this.p.length / 3 > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), this.p.length / 3);
    m.material = AD.objMat(name + 'M'); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return m;
  };
  /* 1つだけ置く形も tint を使うシェーダーなので、1個のならびにする */
  const single = m => { const p = AD.pool(m, 1); p.add(0, 0, 0, 0, 0, 1, 1, 1, 0); p.flush(); return m; };

  const CONC = [.20, .19, .175], CONC2 = [.15, .145, .135], STEEL = [.30, .32, .33], GRASS = [.055, .062, .030];
  const UEND = 5600;

  function roads() {
    const ST = AD.stage, FORK = !!AD.PATHS.ramp, REND = Math.min(T.RS, UEND); T.OVER = ST.over;   // FORK：分岐とランプのある面か、OVER：跨道橋の道のり
    /* 舗装。頂点に道のりと横の位置を持たせ、白線も同じ材質で描く */
    const pos = [], aux = [], idx = [], q = {};
    const strip = (road, s0, s1, step, l0, l1, paint, lamp, up, cuts, ds) => {
      let prev = -1;
      for (let s = s0; s <= s1 + .01; s += step) {
        const a = l0(s), b = l1(s); if (b - a < .02) { prev = -1; continue; }
        const o = pos.length / 3, n = cuts || 1;
        for (let k = 0; k <= n; k++) { const l = a + (b - a) * k / n; AD.at(road, s, l, q); pos.push(q.x, q.y + (up || 0), q.z); aux.push(s + (ds || 0), l, paint, lamp); }
        if (prev >= 0) for (let k = 0; k < n; k++) idx.push(prev + k, prev + k + 1, o + k + 1, prev + k, o + k + 1, o + k);
        prev = o;
      }
    };
    const c = v => () => v;
    const ML = s => AD.mainLeft(Math.min(s, T.RS - .01));   // 1700 ちょうどまでは広い道（ランプの始まりとすき間なくつなぐ）
    strip('main', -900, REND, 5, ML, c(-T.MEDIAN), 0, 1, 0, 3); if (FORK) strip('main', T.RS, UEND, 5, AD.mainLeft, c(-T.MEDIAN), 0, 1, 0, 3); strip('main', -900, UEND, 5, c(T.MEDIAN), c(T.EDGE), 0, 1, 0, 2);
    if (FORK) strip('ramp', 0, 3900, 4, c(-T.RH), c(T.RH), 0, 2, 0, 2, 0); if (FORK) strip('rampB', -20, 1700, 8, c(-T.RH), c(T.RH), 0, 0, 0, 1);
    const line = (road, s0, s1, lat, w, lamp, on, pitch) => {
      if (on) { for (let s = s0; s < s1; s += pitch) strip(road, s, s + on, on / 2, x => lat(x) - w, x => lat(x) + w, 1, lamp, .012); }
      else strip(road, s0, s1, 5, x => lat(x) - w, x => lat(x) + w, 1, lamp, .012);
    };
    const EL = -8.6;
    line('main', -900, Math.min(T.T0, UEND), c(EL), .10, 1); if (FORK) { line('main', T.NOSE + 6, UEND, c(EL), .10, 1); line('main', T.T0, 1720, c(EL), .15, 1, 4, 8);  // 分岐の太い破線
    line('main', T.T0, T.RS, u => AD.mainLeft(u) + 1.5, .10, 1); }
    /* 分岐の先の導流帯（しま模様）。左はランプの白線、右は本線の白線 */
    const GL = u => { const k = AD.smooth(1722, 1800, u); return EL + (AD.rampLat(u) + 3.75 - EL) * k; }, G1 = T.NOSE - 8;
    if (FORK) { line('main', 1720, G1, c(EL), .15, 1); line('main', 1720, G1, GL, .15, 1); }
    const poly = (road, P, lamp) => { const o = pos.length / 3; for (const [s, l] of P) { AD.at(road, s, l, q); pos.push(q.x, q.y + .012, q.z); aux.push(s, l, 1, lamp); } for (let k = 2; k < P.length; k++) idx.push(o, o + k - 1, o + k); };
    if (FORK) for (let u = 1735; u < G1 - 2; u += 3) { const l0 = GL(u) + .15, l1 = EL - .15, d = l1 - l0; if (d > .3) poly('main', [[u, l1], [u + 1, l1], [Math.min(G1, u + 1 + d), l0], [Math.min(G1, u + d), l0]], 1); }
    /* 路面の矢印（長さ 5m） */
    const arrow = (road, s, l, turn, lamp) => { const m = turn ? -.55 : 0; poly(road, [[s, l - .09], [s, l + .09], [s + 3, l + .09 + m * .5], [s + 3, l - .09 + m * .5]], lamp); poly(road, [[s + 2.9, l - .09 + m * .5], [s + 2.9, l + .09 + m * .5], [s + 3.6, l + .09 + m], [s + 3.6, l - .09 + m]], lamp); poly(road, [[s + 3.3, l - .42 + m * 1.1], [s + 3.3, l + .42 + m * .9], [s + 5.2, l + m * 1.6]], lamp); };
    if (FORK) for (const s of [1500, 1600]) { for (const l of T.LANES) { arrow('main', s, T.MID + l, 0, 1); arrow('main', s, T.RC + l, 1, 1); } }
    line('main', -900, UEND, c(-5.1), .075, 1, 8, 20); line('main', -900, UEND, c(-1.6), .10, 1); line('main', -900, UEND, c(1.6), .10, 1); line('main', -900, UEND, c(5.1), .075, 1, 8, 20); line('main', -900, UEND, c(8.6), .10, 1);
    if (FORK) { line('main', 1452, T.RS, c(T.RC), .075, 1, 8, 20); line('ramp', 0, 3900, c(0), .075, 2, 8, 20);
    line('ramp', 0, 3900, c(-3.75), .10, 2); line('ramp', T.NOSE - T.RS - 8, 3900, c(3.75), .10, 2); }
    const m = new B.Mesh('road', AD.scene), e = AD.engine;
    m.setVerticesBuffer(new B.VertexBuffer(e, new Float32Array(pos), 'position', false, false, 3)); m.setVerticesBuffer(new B.VertexBuffer(e, new Float32Array(aux), 'aaux', false, false, 4));
    m.setIndices(new Uint32Array(idx), pos.length / 3); m.alwaysSelectAsActiveMesh = true; m.isPickable = false;
    m.material = AD.mat('roadM', 'adRoad', ['position', 'aaux'], ['uMir']); W.road = m;

    /* 壁・盛り土・橋 */
    const N = T.NOSE, H = T.WALL, b = new Builder();
    const wall = (base, sg, h) => [[base, 0], [base + sg * .10, .28], [base + sg * .14, h || H], [base + sg * .36, h || H], [base + sg * .40, -.1]], OH = s => ST.open ? H - .62 * AD.smooth(ST.open, ST.open + 25, s) : H;   // open：ここから先は壁を低くして、上は手すり（海が見えるように）
    const cw = (k, s) => { const v = (.82 + .18 * Math.sin(s * .37) + .08 * Math.sin(s * 1.9)) * (k === 1 ? .82 : 1); return CONC.map(x => x * v); };
    const Lw = s => s <= T.RS ? wall(ML(s), -1, OH(s)) : s > N ? wall(-T.EDGE, -1) : null;
    b.sweep('main', -900, UEND, 5, Lw, cw, .1); b.sweep('main', -900, UEND, 5, s => wall(T.EDGE, 1, OH(s)), cw, .1);
    b.sweep('main', -900, UEND, 5, () => [[-T.MEDIAN, 0], [-.3, .3], [-.16, .92], [.16, .92], [.3, .3], [T.MEDIAN, 0]], cw, .1);
    if (FORK) { b.sweep('ramp', 0, 3900, 4, () => wall(-T.RH, -1), cw, .1); b.sweep('ramp', N - T.RS, 3900, 4, () => wall(T.RH, 1), cw, .1);
    b.sweep('rampB', -20, 1700, 8, () => wall(-T.RH, -1), cw, .1); b.sweep('rampB', -20, 1700, 8, () => wall(T.RH, 1), cw, .1); }
    /* 壁の上の手すり（ランプ。PVの日の出の場面） */
    const rail = (road, s0, s1, lat) => { for (const y of [1.18, 1.38]) b.sweep(road, s0, s1, 4, () => [[lat - .035, y], [lat, y + .035], [lat + .035, y], [lat, y - .035]], STEEL, .6);
      for (let s = s0; s < s1; s += 2) { const q = AD.at(road, s, lat, {}); b.box(q.x - .03, q.x + .03, q.y + 1, q.y + 1.4, q.z - .03, q.z + .03, STEEL, .5); } };
    if (FORK) { rail('ramp', 300, 2000, -T.RH - .25); rail('ramp', 300, 2000, T.RH + .25); }
    /* 法面 */
    if (FORK) {
    b.sweep('main', -900, UEND, 10, s => { const l = s <= T.RS ? ML(s) : -T.EDGE; return s > T.RS && s < N + 200 ? null : [[l - .4, -.05], [l - 8, T.GROUND]]; }, GRASS); b.sweep('main', -900, UEND, 10, () => [[T.EDGE + .4, -.05], [T.EDGE + 8, T.GROUND]], GRASS);
    b.sweep('ramp', 0, 400, 5, s => { const y = AD.height('ramp', s); return [[-T.RH - .4, -.05], [-T.RH - 7.5, T.GROUND - y]]; }, GRASS);
    b.sweep('ramp', N - T.RS, 400, 5, s => { const y = AD.height('ramp', s); return [[T.RH + .4, -.05], [T.RH + 7.5, T.GROUND - y]]; }, GRASS);
    }
    /* 桁と橋脚 */
    const deck = (road, s0, s1, step) => b.sweep(road, s0, s1, step, () => [[-T.RH - .4, -.05], [-T.RH - .4, -.45], [-2.6, -.8], [-2.2, -2.1], [2.2, -2.1], [2.6, -.8], [T.RH + .4, -.45], [T.RH + .4, -.05]], CONC2);
    if (FORK) deck('ramp', 396, 3900, 6); if (FORK) deck('rampB', -20, 1700, 10);
    const pier = (road, s) => { const q = AD.at(road, s, 0, {}), y = q.y - 2.1, c = Math.cos(q.h), t = Math.sin(q.h);
      const P = (l, yy, d) => [q.x + c * l + t * d, yy, q.z - t * l + c * d];
      const col = (w0, w1, d, y0, y1) => { for (const [u, v] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) b.quad([P(u[0] * w0, y0, u[1] * d), P(v[0] * w0, y0, v[1] * d), P(v[0] * w1, y1, v[1] * d), P(u[0] * w1, y1, u[1] * d)], CONC2); };
      col(1.3, 1.3, 1.0, T.GROUND, y - 1.6); col(1.3, 3.0, 1.1, y - 1.6, y - .6); col(3.0, 3.0, 1.1, y - .6, y); };
    /* 橋脚が、下を通るほかの道に立たないか。重なるときは前後へずらし、だめなら立てない */
    const HALF = { main: 11.5, ramp: 5.7, rampB: 5.7 }, S0 = { main: -1500, ramp: 0, rampB: 0 };
    const clearOf = (road, s) => { const q = AD.at(road, s, 0, {}); for (const n in HALF) { if (n === road) continue; const p = AD.PATHS[n];
      for (let k = 0; k <= p.n; k += 2) if (Math.hypot(p.X[k] - q.x, p.Z[k] - q.z) < HALF[n] + 4 && AD.height(n, k + S0[n]) < q.y - 1) return false; } return true; };
    W.piers = []; const piers = (road, a, b, st) => { for (let s = a; s < b; s += st) { const o = [0, -6, 6, -12, 12, -17, 17].find(o => clearOf(road, s + o)); if (o !== undefined) { pier(road, s + o); W.piers.push([road, s + o]); } } };
    if (FORK) { piers('ramp', 430, 3900, 38); piers('rampB', 0, 1700, 40); }
    /* 分かれ目：オレンジのポールの列と、先端の黄色いドラム */
    if (FORK) { const cl = u => (-T.EDGE + AD.rampLat(u) + T.RH) / 2; for (let u = T.LOCK + 24; u < N - 5; u += 4) { const p = AD.at('main', u, cl(u), {}); for (const [y0, y1, c, w] of [[0, .06, [.03, .03, .03], .16], [.06, .42, [.75, .16, .03], .05], [.42, .54, [.85, .85, .8], .052], [.54, .80, [.75, .16, .03], .05]]) b.box(p.x - w, p.x + w, y0, y1, p.z - w, p.z + w, c, .3); }
      const p = AD.at('main', N - 2, cl(N - 2), {}); for (let i = 0; i < 4; i++) b.tube([[p.x, i * .28, p.z], [p.x, i * .28 + .28, p.z]], [.42, .42], i % 2 ? [.03, .03, .03] : [.75, .50, .03], .3, 12); }
    /* 跨道橋（本線の上を横切る橋）。両がわは橋脚の上をゆるく下りて地面へ */
    if (T.OVER < UEND) { const S = T.OVER, W2 = 4, yt = l => { const a = Math.abs(l); return a < 24 ? 6.95 : 6.95 + (T.GROUND + .2 - 6.95) * Math.min(1, (a - 24) / 150); }, th = l => Math.abs(l) < 24 ? 1.3 : .8;
      const P = (l, d, y) => { const p = AD.at('main', S, l, {}), t = Math.sin(p.h), c = Math.cos(p.h); return [p.x + t * d, y, p.z + c * d]; }, LL = []; for (let l = -174; l <= 174; l += l < -24 || l >= 24 ? 10 : 4) LL.push(l);
      for (let i = 0; i < LL.length - 1; i++) { const a = LL[i], e = LL[i + 1], sec = (l, k) => { const y = yt(l), u = y - th(l); return [[-W2, u], [-W2, y + .95], [-W2 + .25, y + .95], [-W2 + .25, y], [W2 - .25, y], [W2 - .25, y + .95], [W2, y + .95], [W2, u], [-W2, u]].map(([d, h]) => P(l, d, h)); }, A = sec(a), E = sec(e); for (let k = 0; k < 8; k++) b.quad([A[k], A[k + 1], E[k + 1], E[k]], k === 3 ? [.045, .045, .05] : k === 7 ? CONC2 : CONC.map(v => v * (.9 + .1 * Math.sin(i * 2.3))), .1); }
      /* 本線の上だけ、物が落ちないように高い柵 */
      for (const d of [-W2 + .12, W2 - .12]) { for (const y of [8.35, 8.75, 9.15, 9.5]) b.tube([P(-16, d, y), P(16, d, y)], [.025, .025], STEEL, .4, 4); for (let l = -16; l <= 16; l += 2) b.tube([P(l, d, 7.85), P(l, d, 9.52)], [.04, .04], STEEL, .4, 4); }
      for (const l of [-15.5, 15.5, -44, 44, -74, 74, -104, 104]) { const y = yt(l) - .8; for (const d of [-2.2, 2.2]) b.tube([P(l, d, T.GROUND), P(l, d, y)], [.5, .5], CONC2, .1, 10); const n = AD.at('main', S, l, {}); b.box(n.x - .6, n.x + .6, y - .9, y, n.z - 3.4, n.z + 3.4, CONC2, .1); } }
    /* 防眩板：対向車の灯をさえぎる、中央分離帯の細い板。遮音壁のある区間に付ける */
    for (let s = ST.glare[0]; s < ST.glare[1]; s++) { const p = AD.at('main', s, 0, {}), x = Math.cos(p.h) * .11, z = -Math.sin(p.h) * .11; b.quad([[p.x - x, .98, p.z - z], [p.x + x, .98, p.z + z], [p.x + x, 1.52, p.z + z], [p.x - x, 1.52, p.z - z]], [.07, .16, .11], .2); }
    b.sweep('main', ST.glare[0], ST.glare[1] - 1, 5, () => [[-.03, .92], [-.03, .99], [.03, .99], [.03, .92]], STEEL, .4);
    /* 遮音壁（PVの右側） */
    const snd = (sg, s0, s1) => { const l = sg * (T.EDGE + .25);
      b.sweep('main', s0, s1, 5, () => [[l, H], [l, 3.0]], (k, s) => [.11, .115, .115], .2); b.sweep('main', s0, s1, 5, () => [[l - .04 * sg, 2.0], [l - .04 * sg, 2.9]], [.05, .06, .062], .7);
      for (let s = s0; s <= s1; s += 5) { const q = AD.at('main', s, l - sg * .08, {}); b.box(q.x - .06, q.x + .06, .9, 3.05, q.z - .06, q.z + .06, STEEL, .3); } };
    const SND = ST.snd; for (const a of SND) snd(...a); W.snd = SND;
    W.mainMesh = single(b.mesh('conc'));

    /* 街灯（PVと同じ曲がった柱） */
    const LB = new Builder(), pts = [[0, -.6, 0], [0, 4.5, 0], [0, 8.6, 0]]; for (let k = 1; k <= 6; k++) { const a = k * 13 * Math.PI / 180; pts.push([1.45 * (1 - Math.cos(a)), 8.6 + 1.45 * Math.sin(a), 0]); } pts.push([2.05, 10.12, 0]);
    LB.tube(pts, [.13, .10, .08, .07, .07, .07, .07, .07, .065, .055], STEEL, .5, 6); LB.box(1.96, 2.80, 10.06, 10.20, -.16, .16, [.11, .12, .125], .4);
    const LH = new Builder(); LH.box(2.12, 2.74, 9.98, 10.06, -.13, .13, [.8, .8, .8], 0, 6);
    W.lamps = []; const add = (road, s, lat, turn, u) => { const q = AD.at(road, s, lat, {}); W.lamps.push([u, q.x, q.y, q.z, q.h + turn]); };
    for (let s = -880; s < UEND; s += 40) {
      if (s < T.RS || s > N + 60) add('main', s, (s < T.RS ? AD.mainLeft(s) : -T.EDGE) - .5, 0, s);
      const u = s + 20, q = AD.at('main', u, T.EDGE, {}); let ok = true; const rp = AD.PATHS.ramp; if (rp) for (let k = 300; k < 1100; k += 6) if (Math.hypot(rp.X[k] - q.x, rp.Z[k] - q.z) < 10) ok = false;
      if (ok) add('main', u, T.EDGE + .5, Math.PI, u);
    }
    if (FORK) for (let s = 20; s < 3900; s += 40) { const q = AD.at('ramp', s, -T.RH, {}), rb = AD.PATHS.rampB; let ok = true; for (let k = 300; k < rb.n; k += 6) if (Math.hypot(rb.X[k] - q.x, rb.Z[k] - q.z) < 10) ok = false; if (ok) add('ramp', s, -T.RH - .5, 0, T.RS + s); }
    W.lamps.sort((a, b) => a[0] - b[0]);
    W.lampBody = AD.pool(AD.fade(LB.mesh('lampBody'), -2, -1, 2150, 2350), 620); W.lampHead = AD.pool(AD.fade(LH.mesh('lampHead'), -2, -1, 2150, 2350), 620);
    W.lampHead.mesh.material.setVector4('uMin', new B.Vector4(2.43, 10.02, 0, 1)); W.lampBody.mesh.material.setVector4('uMin', new B.Vector4(0, 5, 0, 2));

    /* 標識：門型 2 か所と速度標識。街灯（40m おき）と同じ所に立てない。柱は壁の外がわ */
    const g = new Builder(), sg = new Builder(); const sp = [], su = [], si = [];
    const panel = (road, s, x0, x1, y0, y1, uv, dz) => { const o = sp.length / 3, u = uv.map((v, i) => i % 2 ? 1 - v / 2048 : v / 2048);
      for (const [x, y, a, c] of [[x0, y0, 0, 3], [x1, y0, 2, 3], [x1, y1, 2, 1], [x0, y1, 0, 1]]) { const q = AD.at(road, s - (dz || 0), x, {}); sp.push(q.x, q.y + y, q.z); su.push(u[a], u[c]); } si.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    const gantry = (s, x0, x1) => { for (const x of [x0, x1]) { const q = AD.at('main', s, x, {}); g.tube([[q.x, -.1, q.z], [q.x, 9.2, q.z]], [.24, .2], STEEL, .4, 8); }
      const a = AD.at('main', s, x0, {}), c = AD.at('main', s, x1, {}); for (const y of [6.4, 7.5]) for (const d of [-.33, .33]) g.tube([[a.x, y, a.z + d], [c.x, y, c.z + d]], [.085, .085], STEEL, .4, 6);
      const n = Math.round((x1 - x0) / 1.1); for (let i = 0; i < n; i++) { const p = k => AD.at('main', s, x0 + (x1 - x0) * k / n, {}), u = p(i), v = p(i + 1); g.tube([[u.x, i % 2 ? 7.5 : 6.4, u.z - .33], [v.x, i % 2 ? 6.4 : 7.5, v.z - .33]], [.04, .04], STEEL, .4, 4); } };
    /* 分岐の案内：1km 手前・500m 手前・分かれる所（ここまで門型）・分岐の先端 */
    gantry(690, -12.0, -.02); panel('main', 690, -10.1, -2.5, 5.55, 8.75, [0, 0, 1024, 431], .6);
    if (FORK) {
    gantry(1190, -12.0, -.02); panel('main', 1190, -10.1, -2.5, 5.55, 8.75, [1024, 0, 2048, 431], .6);
    gantry(1390, -17.1, -.02); panel('main', 1390, -14.6, -9.0, 5.55, 8.85, [0, 440, 768, 893], .6); panel('main', 1390, -7.8, -1.2, 5.55, 8.65, [776, 440, 1544, 801], .6);
    { const s = T.NOSE + 6, l = -T.EDGE - .7, q = AD.at('main', s, l, {}); g.tube([[q.x, -.1, q.z], [q.x, 8, q.z]], [.24, .2], STEEL, .4, 8); for (const y of [6.1, 7.3]) g.tube([[q.x - 4.6, y, q.z], [q.x + 4.6, y, q.z]], [.08, .08], STEEL, .4, 6);
      panel('main', s, l - 4.7, l - .3, 5.6, 7.8, [1552, 440, 2032, 680], .3); panel('main', s, l + .3, l + 4.7, 5.6, 7.8, [1552, 690, 2032, 930], .3); }
    }
    /* 電光の情報板 */
    gantry(250, -12.0, -.02); panel('main', 250, -9.6, -1.6, 5.6, 7.6, [0, 1230, 1024, 1486], .62);
    /* 分岐の先の、行き先までの距離（路肩の2本柱） */
    for (const [road, s, l, uv] of [['main', FORK ? 2250 : 1000, -T.EDGE - 2.6, [528, 900, 1008, 1220]], ['ramp', 550, -T.RH - 2.4, [1016, 900, 1496, 1220]]]) { if (road === 'ramp' && !FORK) continue; panel(road, s, l - 1.8, l + 1.8, 2.3, 4.7, uv, .1); for (const k of [-1.2, 1.2]) { const q = AD.at(road, s, l + k, {}); g.tube([[q.x, q.y - 4.5, q.z], [q.x, q.y + 4.6, q.z]], [.08, .08], STEEL, .5, 6); } if (road === 'ramp') for (const y of [-.3, -.1]) { const a = AD.at(road, s, -T.RH, {}), e = AD.at(road, s, l - 1.4, {}); g.tube([[a.x, a.y + y, a.z], [e.x, e.y + y, e.z]], [.12, .12], STEEL, .4, 6); } }
    /* 左の壁に付ける小さな標識。k は遮音壁の内がわへ出す分 */
    const inSnd = s => SND.some(([k, a, b]) => k < 0 && s >= a - 1 && s <= b + 1), edge = (road, s) => road === 'ramp' ? -T.RH - .27 : AD.mainLeft(s) - (inSnd(s) ? .02 : .27);
    const post = (road, s, w, h, y, uv) => { const l = edge(road, s); panel(road, s, l - w / 2, l + w / 2, y, y + h, uv, .1); const q = AD.at(road, s, l, {}); g.tube([[q.x, q.y + .5, q.z], [q.x, q.y + y + h * .9, q.z]], [.04, .04], STEEL, .5, 5); };
    /* 非常駐車帯と非常電話 */
    post('main', T.BAY - 10, 1.0, 1.0, 1.9, [1752, 940, 1992, 1180]);
    for (const [road, s] of [['main', T.BAY + 35], ['main', T.BAY + 1035], ['ramp', 755], ['main', T.BAY + 2035]]) { if (road === 'ramp' && !FORK) continue; post(road, s, .8, .8, 2.35, [1504, 940, 1744, 1180]); const q = AD.at(road, s, edge(road, s), {}); g.box(q.x - .22, q.x + .22, q.y + 1.05, q.y + 1.85, q.z - .2, q.z + .2, [.05, .30, .16], .4); }
    /* 車間確認 */
    [0, 1, 2].forEach(i => post('main', 530 + i * 50 + (i === 1 ? 2 : 0), .95, .95, 1.6, [1032 + i * 208, 1230, 1232 + i * 208, 1430]));
    /* キロポスト：100m ごと。1km ごとは緑地 */
    for (const [road, a, b] of [['main', -870, UEND - 100], ['ramp', 330, 3800]]) for (let s = road === 'ramp' && !FORK ? b : a; s < b; s += 100) {
      if (road === 'main' && s > T.RS && s < T.NOSE + 40) continue;
      const n = 430 + Math.round((s + (road === 'ramp' ? T.RS : 0) - 30) / 100), t = (n / 10).toFixed(1), v = n % 10 ? 1500 : 1604, big = n % 10 ? 1 : 1.35, w = .17 * big, l = edge(road, s) - .05;
      [...t].forEach((ch, i) => { const k = '0123456789.'.indexOf(ch); panel(road, s, l + (i - t.length / 2) * w, l + (i + 1 - t.length / 2) * w, 1.12, 1.12 + .255 * big, [k * 64 + 1, v + 1, k * 64 + 63, v + 95], .1); }); const q = AD.at(road, s, l, {}); g.tube([[q.x, q.y + .7, q.z], [q.x, q.y + 1.3, q.z]], [.03, .03], STEEL, .5, 4); }
    if (T.OVER < UEND) panel('main', T.OVER, -7.4, -3.4, 6.0, 6.7, [0, 1710, 512, 1800], 4.03);
    W.sign = null;
    /* 速度標識。遮音壁（高さ 3m）がある所は、壁に埋まらないよう壁の上に出す */
    W.speedSigns = ST.speed.map(s => { const l = -T.EDGE - .27, over = SND.some(([k, a, b]) => k < 0 && s >= a - 1 && s <= b + 1), y = over ? 3.25 : 2.4;
      panel('main', s, l - .55, l + .55, y, y + 1.1, [0, 900, 256, 1156], .1); const q = AD.at('main', s, l, {}); g.tube([[q.x, 0, q.z], [q.x, y + .9, q.z]], [.045, .045], STEEL, .5, 5); return { s, y, wall: over ? 3.05 : T.WALL }; });
    if (FORK) post('ramp', 160, 1.1, 1.1, 2.0, [264, 900, 520, 1156]);
    single(g.mesh('gantry')); W.gantry = AD.scene.getMeshByName('gantry');
    const vd = new B.VertexData(); vd.positions = sp; vd.uvs = su; vd.indices = si; const sm = new B.Mesh('signs', AD.scene); vd.applyToMesh(sm); sm.alwaysSelectAsActiveMesh = true;
    sm.material = AD.mat('signM', 'adSign', ['position', 'uv'], ['uSign']); sm.material.setTexture('uSign', AD.signTex); W.signs = sm;
    /* 視線誘導標：50m ごとの丸い反射板。左は白、中央分離帯がわは橙。前照灯が当たると光る */
    const dl = new Builder(), disc = (road, s, l, y, col) => { const p = AD.at(road, s, l, {}), c = Math.cos(p.h), t = Math.sin(p.h), P = (x, h) => [p.x + c * x - t * .06, p.y + y + h, p.z - t * x - c * .06], R = .06, O = k => P(R * Math.cos((k + .5) * Math.PI / 4), R * Math.sin((k + .5) * Math.PI / 4)); for (const k of [0, 2, 4]) dl.quad([O(0), O(k + 1), O(k + 2), O(k + 3)], col, .3, 9); dl.box(p.x - .02, p.x + .02, p.y + .9, p.y + y, p.z - .02, p.z + .02, STEEL, .3); };
    for (let s = -895; s < UEND - 50; s += 50) { if (s < T.RS || s > T.NOSE + 20) disc('main', s, AD.mainLeft(s) - .22, 1.13, [.9, .9, .85]); disc('main', s, -.02, 1.05, [.95, .42, .06]); }
    if (FORK) for (let s = 5; s < 3850; s += 50) { disc('ramp', s, -T.RH - .22, 1.13, [.9, .9, .85]); if (s > T.NOSE - T.RS + 20) disc('ramp', s, T.RH + .22, 1.13, [.95, .42, .06]); }
    single(dl.mesh('delin'));
    if (ST.build) ST.build();   // その面だけの物（海・橋など）
  }

  /* ---------- 街 ---------- */
  const HCOL = [[1, .98, .94], [.86, .80, .70], [.72, .72, .74], [.95, .90, .80], [.62, .58, .54], [.80, .84, .86], [.55, .60, .66]];
  function city() {
    const near = [], P = AD.PATHS;
    for (const [n, st, r] of [['main', 6, 25], ['ramp', 6, 17], ['rampB', 6, 15]]) if (P[n]) for (let i = 0; i <= P[n].n; i += st) near.push([P[n].X[i], P[n].Z[i], r]);
    const grid = new Map(), key = (x, z) => Math.floor(x / 40) + ',' + Math.floor(z / 40);
    for (const a of near) { const k = key(a[0], a[1]); (grid.get(k) || grid.set(k, []).get(k)).push(a); }
    const clear = (x, z, r) => { const i = Math.floor(x / 40), j = Math.floor(z / 40); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const q of grid.get((i + a) + ',' + (j + b)) || []) if (Math.hypot(q[0] - x, q[1] - z) < q[2] + r) return false; return true; };
    const items = {}, put = (n, u, x, z, h, s, c, y) => { const R = W.js[n] ? Math.max(W.js[n].sz[0], W.js[n].sz[2]) * .5 * (s || 1) : 1; if (!clear(x, z, R * .8)) return false; (items[n] = items[n] || []).push([u, x, y === undefined ? T.GROUND : y, z, h, s || 1, c || [1, 1, 1], rnd()]); return true; };
    const zone = (x, z) => .5 + .5 * Math.sin(x * .0061 + 1.3) * Math.cos(z * .0047 + .4) + .25 * Math.sin(z * .013 + x * .004);
    const q = {}; W.dots = []; const wires = new Builder();
    if (AD.stage.place) AD.stage.place({ put, clear, rnd, rr, pick, HCOL }); else {
    for (let u = -900; u < 5200; u += 24) {
      const ca = u < T.RS ? AD.at('main', u, 0, q) : AD.at('ramp', u - T.RS, 0, q); const cx = ca.x, cz = ca.z;
      for (let k = u > 2200 ? -27 : -17; k <= 17; k++) {   // 直進の本線は、先でランプの左 230m ほどを通る
        const x = Math.round((cx + k * 24) / 24) * 24 + rr(-4, 4), z = Math.round(cz / 24) * 24 + rr(-4, 4), d = Math.min(Math.abs(k), u > 2200 ? Math.abs(k + 10) : 99) * 24, v = zone(x, z), r = rnd(), h = Math.floor(rnd() * 4) * Math.PI / 2 + rr(-.05, .05);
        const late = AD.smooth(2100, 3000, u);    // 先へ行くほど、家より木と畑が増える
        if (d < 300 && r < .012 * (1 - late * .3)) put(pick(['mansion0', 'mansion1', 'danchi', 'office0', 'office1', 'mansion0']), u, x, z, h, 1, pick(HCOL));
        else if (d > 200 && r < .016 && rnd() < .25) put('tower', u, x, z, h, 1, pick(HCOL));
        else if (r < .05) put(pick(['apart0', 'apart1', 'shop', 'factory']), u, x, z, h, 1, pick(HCOL));
        else if (r < (.40 + .35 * v) * (1 - late * .6)) put('house' + Math.floor(rnd() * 4), u, x, z, h, 1, pick(HCOL));
        else if (v < .42 + late * .3 || r > .9) { const m = v < .3 + late * .3 ? 4 : 1; for (let j = 0; j < m; j++) put(rnd() < .55 ? pick(['sugi0', 'sugi1']) : 'broad', u, x + rr(-10, 10), z + rr(-10, 10), rr(0, 6), rr(.75, 1.35), [rr(.7, 1.3), rr(.8, 1.2), rr(.7, 1.1)]); }
        if (rnd() < .16 && clear(x, z, 4)) W.dots.push([u, x + 9, T.GROUND + rr(4.5, 6), z + 9, rnd()]);
      }
    }
    /* 電柱（本線に沿って） */
    for (const [lat, a, b] of [[-31, -880, 1500], [33, -880, 1700], [-52, 0, 3000], [44, 1900, 3400]]) { let pv = null; for (let s = a; s < b; s += 36) { const p = AD.at('main', s, lat, {}); if (!put('pole', s, p.x, p.z, p.h, 1)) { pv = null; continue; }
      if (pv) for (const [dx, y] of [[-.75, 10.4], [.0, 10.4], [.75, 10.4], [.2, 8.2], [.2, 7.4]]) { let l = null; for (let k = 0; k <= 6; k++) { const f = k / 6, w = [pv.x + (p.x - pv.x) * f + dx, T.GROUND + y - .9 * 4 * f * (1 - f), pv.z + (p.z - pv.z) * f]; if (l) wires.quad([l, w, [w[0], w[1] + .045, w[2]], [l[0], l[1] + .045, l[2]]], [.012, .012, .014], 0); l = w; } }
      pv = p; } }
    for (const [u, x, z] of [[500, 170, 700], [900, 230, 1000], [1300, 290, 1300], [2400, -130, 2300], [2900, -160, 2900], [3400, 260, 3300]]) { const p = AD.at('main', u, x > 0 ? 150 : -190, {}); put('pylon', u, p.x, p.z, p.h, 1, [1, 1, 1]); }
    W.wires = single(wires.mesh('wires'));
    }
    W.city = [];
    /* 遠くの物ほど軽い形にする。[軽い形のこまかさ（木は形の種類）, 角を残すか, 切りかえる距離, 見える距離] */
    const LOD = { house0: [2, 1, 330, 2300], house1: [2, 1, 330, 2300], house2: [2, 1, 330, 2300], house3: [2, 1, 330, 2300], sugi0: ['cone', 0, 170, 2200], sugi1: ['cone', 0, 170, 2200], broad: ['ball', 0, 170, 2200], pole: [0, 0, 0, 2000] };
    /* 1つ分の行列と色を先に作っておき、走っている間は写すだけにする */
    const one = AD.pool({ thinInstanceSetBuffer() { }, setEnabled() { } }, 1);
    /* 跨道橋の通る所は空ける（置いたあとで抜く。先によけると乱数がずれて、街がぜんぶ変わる） */
    if (T.OVER < UEND) { const o = AD.at('main', T.OVER, 0, {}), off = (x, z, r) => Math.abs(z - o.z) > 5 + r || Math.abs(x - o.x) > 180; for (const n in items) { const r = W.js[n] ? Math.max(W.js[n].sz[0], W.js[n].sz[2]) * .5 : 2; items[n] = items[n].filter(i => off(i[1], i[3], n === 'pylon' ? 3 : r * i[5])); } W.dots = W.dots.filter(d => off(d[1], d[3], 1)); }
    for (const n in items) {
      const L = items[n].sort((a, b) => a[0] - b[0]).map(i => { one.reset(); one.add(i[1], i[2], i[3], i[4], 0, i[6][0], i[6][1], i[6][2], i[7], i[5]); return Object.assign(i, { m: one.mx.slice(), t: one.tn.slice() }); });
      const [cell, hard, mid, far] = LOD[n] || [0, 0, 0, 2800], add = (m, r0, r1) => { const p = AD.pool(m, 256); W.city.push({ n, list: L, pool: p, r0, r1 }); };
      if (mid) { add(AD.fade(AD.model(n), -2, -1, mid, mid * 1.15), 0, mid * 1.15); add(AD.fade(cell > 0 ? AD.modelLow(n, cell, hard) : AD.treeLow(n, cell === 'cone'), mid, mid * 1.15, far * .87, far), mid, far); }
      else add(AD.fade(AD.model(n), -2, -1, far * .87, far), 0, far);
    }
    W.dots.sort((a, b) => a[0] - b[0]);
    const db = new Builder(); db.box(-.36, .36, -.25, .25, -.36, .36, [.8, .8, .8], 0, 6); W.dotPool = AD.pool(AD.fade(db.mesh('dots'), 90, 160, 2200, 2450), 2500); W.dotPool.mesh.material.setVector4('uMin', new B.Vector4(0, 0, 0, 1));
  }
  /* 重い端末用：街の見える距離を k 倍にちぢめる（消えぎわのなめらかさは同じ） */
  AD.shorten = k => { for (const c of W.city) { const mat = c.pool.mesh.material, near = c.r0 === 0 && c.r1 < 500; if (near) continue; c.r1 *= k; mat.setVector4('uFade', c.r0 ? new B.Vector4(c.r0, c.r0 * 1.15, c.r1 * .85, c.r1) : new B.Vector4(-2, -1, c.r1 * .85, c.r1)); } };
  /* 目のまわりだけを描く。目か車が 30m 動くたびに選びなおす。
     シェーダーが「見える距離」の手前でじわっと消しているので、選ぶはんい（+45m）の端では何も見えていない＝急に現れない */
  let last = -1e9, lx = 1e9, lz = 1e9;
  AD.stream = function (u, force, back) {
    const E = AD.eye; if (!force && Math.abs(u - last) < 30 && Math.hypot(E.x - lx, E.z - lz) < 30) return; last = u; lx = E.x; lz = E.z;
    const a = u - Math.max(back || 0, 160), M = 45;
    for (const c of W.city) {
      const p = c.pool, r0 = Math.max(0, c.r0 - M), r1 = c.r1 + M, end = u + c.r1 * 1.2 + 400; p.reset();
      for (const i of c.list) { if (i[0] < a) continue; if (i[0] > end) break; const x = i[1] - lx, z = i[3] - lz, d = x * x + z * z; if (d < r0 * r0 || d > r1 * r1) continue; p.copy(i); }
      p.flush();
    }
    W.dotPool.reset(); for (const d of W.dots) { if (d[0] < a) continue; if (d[0] > u + 3000) break; if (Math.hypot(d[1] - lx, d[3] - lz) < 2500) W.dotPool.add(d[1], d[2], d[3], 0, 0, d[4], 0, 0, d[4], 1); } W.dotPool.flush();
    W.lampBody.reset(); W.lampHead.reset(); for (const l of W.lamps) { if (l[0] < u - Math.max(60, back > 1000 ? back : Math.min(back || 0, 300))) continue; if (l[0] > u + 2900) break; if (Math.hypot(l[1] - lx, l[3] - lz) > 2400) continue; W.lampBody.add(l[1], l[2], l[3], l[4], 0, .25, 0, 0, 0); W.lampHead.add(l[1], l[2], l[3], l[4], 0, .25, 0, 0, 0); } W.lampBody.flush(); W.lampHead.flush();
  };
  AD.buildWorld = function () {
    const sc = AD.scene;
    const sky = B.MeshBuilder.CreateSphere('sky', { diameter: 2, segments: 24 }, sc); sky.material = AD.mat('skyM', 'adSky', ['position']); sky.material.disableDepthWrite = true; sky.alwaysSelectAsActiveMesh = true; sky.isPickable = false; W.sky = sky;
    const g = B.MeshBuilder.CreateGround('gnd', { width: 7000, height: 7000, subdivisions: 24 }, sc); g.material = AD.mat('gndM', 'adGnd', ['position']); g.alwaysSelectAsActiveMesh = true; g.isPickable = false; W.gnd = g;
    AD.buildStage();
  };
  /* 面の道と景色を作る。前の面のものは捨てる（空と地面は使い回す） */
  AD.buildStage = function () {
    for (const m of W.own || []) { const i = AD.mats.indexOf(m.material); if (i >= 0) AD.mats.splice(i, 1); if (m.material) m.material.dispose(false, false); m.dispose(); }
    const had = new Set(AD.scene.meshes); seed = 7; W.mirror = []; W.tick = null; W.wires = null; W.gnd.setEnabled(!AD.stage.sea);
    roads(); city(); W.own = AD.scene.meshes.filter(m => !had.has(m)); last = -1e9;
  };
  AD.Builder = Builder; AD.single = single;
})();

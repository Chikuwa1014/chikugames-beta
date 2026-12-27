/* 見える世界：雪の斜面・空・月と日の出・山・木・樹氷・ジャンプ台・棒・廃スキー場・施設・ふもとのドライブイン。形の式は course.js */
(function () {
  const HR = window.HR, B = BABYLON, C = HR.course, L = HR.L, { clamp, sm, lerp, noise } = HR, V3 = B.Vector3, C3 = B.Color3, mob = HR.mobile;
  const W = HR.world = {}; let sc;
  // ---------- 時間帯（道のりの割合 → 光） ----------
  const KEY = [ // p, 光の向き, 光の色, 強さ, 空の光, 地面の光, 霧, 霧の濃さ, 空（上・中・地平）, 朝焼け
    [0.00, [-.55, -.62, .35], [.72, .81, 1], .74, [.15, .185, .29], [.10, .12, .19], [.074, .100, .165], .0032, [.010, .018, .046], [.030, .050, .110], [.085, .120, .195], 0],
    [0.55, [-.60, -.55, .30], [.72, .81, 1], .72, [.21, .25, .37], [.19, .22, .33], [.088, .115, .185], .0030, [.012, .022, .054], [.040, .062, .130], [.105, .138, .215], .05],
    [0.70, [-.50, -.50, .60], [.74, .76, 1], .52, [.27, .30, .43], [.17, .19, .30], [.200, .215, .33], .0026, [.030, .055, .130], [.120, .145, .270], [.330, .285, .380], .45],
    [0.80, [-.25, -.30, .95], [1, .66, .47], .70, [.36, .39, .56], [.23, .22, .32], [.460, .370, .45], .0021, [.070, .130, .290], [.330, .320, .460], [.830, .520, .430], .85],
    [0.92, [-.30, -.27, .92], [1, .74, .50], 1.15, [.34, .40, .60], [.24, .23, .31], [.680, .530, .49], .0015, [.120, .250, .510], [.470, .480, .600], [.950, .680, .460], 1],
    [1.05, [-.45, -.42, .80], [1, .81, .60], 1.20, [.36, .43, .63], [.27, .26, .32], [.740, .620, .56], .0013, [.150, .320, .620], [.520, .590, .700], [.960, .760, .560], 1]
  ];
  const env = W.env = {}; const mixA = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
  W.envAt = p => { let i = 0; while (i < KEY.length - 2 && p > KEY[i + 1][0]) i++; const a = KEY[i], b = KEY[i + 1], t = sm((p - a[0]) / (b[0] - a[0])); return a.map((x, k) => k === 0 ? p : Array.isArray(x) ? mixA(x, b[k], t) : lerp(x, b[k], t)); };

  const HASH = 'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.1;a*=.5;}return s;}';
  // ---------- 雪の材質：標準の材質に、きらめき・細かな凹凸・日のすけ・圧雪のすじを足す ----------
  class Snow extends B.MaterialPluginBase {
    constructor(m) { super(m, 'HRSnow', 200, { HRSNOW: false }); this._enable(true); this.sun = [1, 1, 1]; this.dir = [0, -1, 0]; this.t = 0; }
    prepareDefines(d) { d.HRSNOW = true; } getClassName() { return 'HRSnow'; }
    getUniforms() { return { ubo: [{ name: 'hrSun', size: 3, type: 'vec3' }, { name: 'hrDir', size: 3, type: 'vec3' }], fragment: '#ifdef HRSNOW\nuniform vec3 hrSun;uniform vec3 hrDir;\n#endif' }; }
    bindForSubMesh(u) { u.updateFloat3('hrSun', this.sun[0], this.sun[1], this.sun[2]); u.updateFloat3('hrDir', this.dir[0], this.dir[1], this.dir[2]); }
    getCustomCode(t) {
      if (t !== 'fragment') return null; return {
        CUSTOM_FRAGMENT_DEFINITIONS: HASH,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{vec2 q0=vPositionW.xz,q=q0+vPositionW.y*vec2(.35,.75);float dd=length(vEyePosition.xyz-vPositionW);float k=1.-smoothstep(18.,70.,dd);
          float a=fbm(q*vec2(1.7,.8)),bx=fbm(q*vec2(1.7,.8)+vec2(.12,0.))-a,bz=fbm(q*vec2(1.7,.8)+vec2(0.,.12))-a;float g=0.;
          #ifdef VERTEXCOLOR
          g=vColor.a<.99?1.:0.;
          #endif
          vec3 nn=vec3(-bx,0.,-bz)*.85*(.25+.75*k)*(1.-.7*g);nn.x+=g*k*sin(q0.x*52.)*.20;float f=ns(q*17.)-.5;nn.xz+=vec2(f,ns(q*17.+9.)-.5)*.16*k;normalW=normalize(normalW+nn);}`,
        CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `{vec3 vd=normalize(vEyePosition.xyz-vPositionW);float dd=length(vEyePosition.xyz-vPositionW);vec2 c=floor(vPositionW.xz*30.);float h=h21(c),tw=fract(h*91.7+dot(vd,vec3(9.,5.,7.))*2.2);
          float sp=step(.982,h)*smoothstep(.80,1.,tw)*(1.-smoothstep(5.,26.,dd));color.rgb+=hrSun*sp*1.25;float back=pow(max(0.,dot(-vd,-hrDir)),3.);float rim=pow(1.-max(0.,dot(vd,normalW)),3.);color.rgb+=hrSun*rim*(.05+.30*back);}` };
    }
  }

  // ---------- 斜面 ----------
  const TL = 40; let tiles = [];
  const COLU = lod => { const a = []; const add = (f, t, d) => { for (let u = f; u < t - 1e-6; u += d) a.push(u); }; if (!lod) { add(-75, -30, 4.5); add(-30, -15, 1.5); add(-15, 15, .75); add(15, 30, 1.5); add(30, 75, 4.5); a.push(75); } else { add(-75, 75, 5); a.push(75); } return a; };
  function tileMesh(s0, lod, mat) {
    const step = lod ? 4 : 1, U = COLU(lod), rows = []; for (let s = s0; s <= s0 + TL + 1e-6; s += step) rows.push(s);
    const lips = lod ? [] : C.feat.filter(f => f.t !== 'roll' && f.s > s0 && f.s < s0 + TL); let S = rows.slice(), Uu = U.slice(); lips.forEach(f => { S.push(f.s - .42, f.s - .40, f.s - .001, f.s + .03); if (f.w < 25) Uu.push(f.u - f.w - .7, f.u - f.w, f.u + f.w, f.u + f.w + .7); });
    const uniq = (a, e) => a.sort((x, y) => x - y).filter((x, i) => !i || x - a[i - 1] > e); S = uniq(S, .012); Uu = uniq(Uu, .05); const nr = S.length, nc = Uu.length, P = new Float32Array(nr * nc * 3), N = new Float32Array(nr * nc * 3), K = new Float32Array(nr * nc * 4), I = [];
    const hh = (s, u) => C.hs(s, u) - (lod ? .12 : 0); const T = C.trees.length ? W.treeBy : null; const park = s0 + 20 > 1000 && s0 + 20 < 1680;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const s = S[i], u = Uu[j], k = i * nc + j, y = hh(s, u), x = C.cx(s) + u; P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = -s;
      const e = lod ? 2 : .35, lip = lips.some(f => Math.abs(f.s - s) < .5 && Math.abs(u - f.u) < f.w + .7), sA = lip && S[i] <= lips.reduce((m, f) => Math.abs(f.s - s) < .5 ? f.s : m, 0) ? s - e : lip ? s + .04 : s - e, sB = lip && sA < s ? s - .001 : s + e;
      const du = (C.hs(s, u + e) - C.hs(s, u - e)) / (2 * e), dsv = (C.hs(sB, u) - C.hs(sA, u)) / (sB - sA), cxp = C.cx(s + .5) - C.cx(s - .5), hx = du, hz = -(dsv - du * cxp), l = 1 / Math.hypot(hx, 1, hz); N[k * 3] = -hx * l; N[k * 3 + 1] = l; N[k * 3 + 2] = -hz * l;
      let ao = 1, r = 1, g = 1, b = 1; if (T) for (let q = Math.floor(s / 10) - 1; q <= Math.floor(s / 10) + 1; q++) for (const o of T[q] || []) { const dx = o.x - x, dz = o.z + s, d2 = dx * dx + dz * dz, R = 2.6 * o.sc; if (d2 < R * R * 4) ao *= 1 - .42 * Math.exp(-d2 / (R * R * .5)); }
      const hol = clamp(.5 + noise(s / 9, u / 7 + 3) * .5, 0, 1); ao *= .93 + .07 * hol; r = g = b = ao; r *= .97; b = Math.min(1, b * 1.03);
      const f = lips.find(f => s > f.s - .43 && s <= f.s + .0005 && Math.abs(u - f.u) < f.w + .1 && !f.small && f.t === 'kick'); if (f && s > f.s - .41 && s < f.s - .01) { r *= .40; g *= .62; b *= .96; }
      K[k * 4] = r; K[k * 4 + 1] = g; K[k * 4 + 2] = b; K[k * 4 + 3] = park && Math.abs(u) < 20 ? .98 : 1;
    }
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; I.push(a, d, b, a, c, d); }
    // 外側のすそ（下に落として、地面の切れ目を見せない）
    const m = new B.Mesh('snow', sc), vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.colors = K; vd.indices = I; vd.applyToMesh(m); m.material = mat; m.receiveShadows = !lod; m.hasVertexAlpha = false; m.freezeWorldMatrix(); m.isPickable = false; m.doNotSyncBoundingInfo = true; m.setEnabled(false); return m;
  }

  // ---------- 木 ----------
  function build(f) { const P = [], N = [], K = [], I = []; const api = { tri(a, b, c, ca, cb, cc, n) { const i = P.length / 3; const nn = n || (() => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q) || 1; return [q.map(x => x / l), 0, 0]; })(); const n0 = nn[0], n1 = nn[1] || n0, n2 = nn[2] || n0; P.push(...a, ...b, ...c); N.push(...n0, ...n1, ...n2); K.push(...ca, 1, ...(cb || ca), 1, ...(cc || ca), 1); I.push(i, i + 2, i + 1); }, quad(a, b, c, d, k1, k2) { api.tri(a, b, c, k1, k1, k2 || k1); api.tri(a, c, d, k1, k2 || k1, k2 || k1); } }; f(api); const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.colors = K; vd.indices = I; return vd; }
  W.build = build;
  const GR = [.045, .085, .070], GR2 = [.075, .125, .095], SN = [.86, .90, .97], SN2 = [.70, .77, .90], BK = [.10, .070, .055];
  function firHi(seed) {
    const R = HR.rng(seed), H = 7.2; return build(g => {
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283, r = .17; g.quad([Math.cos(b) * r, -.6, Math.sin(b) * r], [Math.cos(a) * r, -.6, Math.sin(a) * r], [Math.cos(a) * .04, H * .8, Math.sin(a) * .04], [Math.cos(b) * .04, H * .8, Math.sin(b) * .04], BK); }
      const lay = 11; for (let l = 0; l < lay; l++) {
        const t = l / (lay - 1), y = lerp(.95, H - .55, Math.pow(t, .92)), len = lerp(1.75, .28, Math.pow(t, .85)), nb = Math.round(lerp(9, 5, t)), off = R() * 6.28;
        for (let b = 0; b < nb; b++) {
          const a = off + b / nb * 6.283 + (R() - .5) * .3, ln = len * (.82 + R() * .36), dr = .34 + R() * .16, ca = Math.cos(a), sa = Math.sin(a), seg = 3, wd = ln * .36, pt = (k, side, up) => { const q = k / seg, r = .06 + ln * q, w = side * wd * Math.sin(Math.PI * (.14 + .80 * q)) * (1 + (R() - .5) * .25), yy = y - ln * dr * q * q - Math.abs(side) * .10 * ln + up; return [ca * r - sa * w, yy, sa * r + ca * w]; };
          let p0 = [pt(0, -1, 0), pt(0, 0, .02), pt(0, 1, 0)], s0 = [pt(0, -.8, .06), pt(0, 0, .10), pt(0, .8, .06)]; const heavy = .10 + R() * .09;
          for (let k = 1; k <= seg; k++) { const e = k === seg, p1 = e ? [pt(k, 0, -.03), pt(k, 0, 0), pt(k, 0, -.03)] : [pt(k, -1, -.05 * R()), pt(k, 0, .02), pt(k, 1, -.05 * R())]; const c1 = GR, c2 = e ? GR2 : GR; g.quad(p0[1], p0[0], p1[0], p1[1], c1, c2); g.quad(p0[2], p0[1], p1[1], p1[2], c1, c2);
            const s1 = e ? [pt(k - .10, 0, .015), pt(k - .10, 0, .02), pt(k - .10, 0, .015)] : [pt(k, -.72, heavy * .3), pt(k, 0, heavy), pt(k, .72, heavy * .3)]; g.quad(s0[1], s0[0], s1[0], s1[1], SN, e ? SN2 : SN); g.quad(s0[2], s0[1], s1[1], s1[2], SN, e ? SN2 : SN); p0 = p1; s0 = s1; }
        }
      }
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = (i + 1) / 5 * 6.283; g.tri([Math.cos(b) * .15, H - .8, Math.sin(b) * .15], [Math.cos(a) * .15, H - .8, Math.sin(a) * .15], [0, H + .1, 0], SN); }
    });
  }
  function firLo(seed) {
    const R = HR.rng(seed), H = 7.2; return build(g => { const lay = mob ? 5 : 6, n = mob ? 7 : 9; for (let l = 0; l < lay; l++) { const t = l / (lay - 1), y0 = lerp(.55, H - 1.35, t), y1 = y0 + lerp(1.95, 1.4, t), r = lerp(1.62, .46, t), rr = [...Array(n)].map((_, i) => r * (i % 2 ? .74 : 1.06) * (.9 + R() * .2)), dy = [...Array(n)].map((_, i) => i % 2 ? .16 : -.12), o = R() * 6; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = o + i / n * 6.283, b = o + (i + 1) / n * 6.283, A = [Math.cos(a) * rr[i], y0 + dy[i], Math.sin(a) * rr[i]], Bq = [Math.cos(b) * rr[j], y0 + dy[j], Math.sin(b) * rr[j]], ma = A.map((x, k) => lerp(x, [0, y1, 0][k], .34)), mb = Bq.map((x, k) => lerp(x, [0, y1, 0][k], .34)); const sn = R() < .72 ? SN : GR2; g.quad(Bq, A, ma, mb, GR2, sn === SN ? SN2 : GR); g.tri(mb, ma, [0, y1, 0], sn, sn, SN); } } });
  }
  function ice(seed, seg, ring) {        // 樹氷：雪と氷で太った木（こぶだらけの塊）
    const R = HR.rng(seed), H = 5.2, ph = R() * 9, pt = (i, j) => { const t = i / ring, a = j / seg * 6.283, base = 1.45 * Math.pow(1 - t, .62) + .10 * (1 - t), lump = .30 * Math.sin(a * 2 + ph + t * 5) * (1 - t) + .24 * noise(Math.cos(a) * 1.7 + ph, Math.sin(a) * 1.7 + t * 6.5) + .16 * noise(a * 2.2 + ph, t * 15), hang = .16 * Math.max(0, Math.sin(t * 20 + a * 2)); const r = Math.max(.02, base + lump * (1 - t * .6) + hang * (1 - t)); return [Math.cos(a) * r + .5 * t * t * Math.sin(ph), t * H - .5, Math.sin(a) * r + .4 * t * t * Math.cos(ph)]; };
    const vd = build(g => { for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) { const a = pt(i, j), b = pt(i, (j + 1) % seg), c = pt(i + 1, (j + 1) % seg), d = pt(i + 1, j), kk = (i, t) => SN.map((x, n) => x * clamp(.62 + .40 * i / ring + .18 * noise(i * .9, t), .5, 1) * (n === 2 ? 1.02 : 1)); g.quad(b, a, d, c, kk(i, 3), kk(i + 1, 3)); } });
    // なめらかな面にする
    const P = vd.positions, M = new Map(), N = vd.normals; for (let i = 0; i < P.length; i += 3) { const k = P[i].toFixed(3) + P[i + 1].toFixed(3) + P[i + 2].toFixed(3); const e = M.get(k) || [0, 0, 0]; e[0] += N[i]; e[1] += N[i + 1]; e[2] += N[i + 2]; M.set(k, e); } for (let i = 0; i < P.length; i += 3) { const e = M.get(P[i].toFixed(3) + P[i + 1].toFixed(3) + P[i + 2].toFixed(3)), l = Math.hypot(...e) || 1; N[i] = e[0] / l; N[i + 1] = e[1] / l; N[i + 2] = e[2] / l; } return vd;
  }
  // 葉は、面の向きを「外と上」へ寄せる（折り紙のような明暗の段をやわらげ、雪の厚みを見せる）
  const soft = vd => { const P = vd.positions, N = vd.normals; for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(P[i], P[i + 2]) || 1; let x = N[i], y = N[i + 1], z = N[i + 2]; if (y < 0) { x = -x; y = -y; z = -z; } x = x * .45 + P[i] / l * .55; y = y * .45 + .38; z = z * .45 + P[i + 2] / l * .55; const q = Math.hypot(x, y, z); N[i] = x / q; N[i + 1] = y / q; N[i + 2] = z / q; } return vd; };
  const mkMesh = (vd, mat, name) => { const m = new B.Mesh(name, sc); vd.applyToMesh(m); m.material = mat; m.setEnabled(false); m.isPickable = false; return m; };
  // 木は種類ごとに 1 つのメッシュ。見える分の行列だけを毎回つめ直して描く（形を共有した複製どうしは、同じ行列を使ってしまうため）
  const matOf = o => { const q = new B.Quaternion(), mt = new B.Matrix(); B.Quaternion.RotationYawPitchRollToRef(o.r, (o.r * 7 % 1 - .5) * .10, (o.r * 13 % 1 - .5) * .10, q); B.Matrix.ComposeToRef(new V3(o.sc, o.sc * (.9 + (o.r * 3 % 1) * .35), o.sc), q, new V3(o.x, o.y - .15, o.z), mt); return mt.asArray().slice(); };
  let flora = [];
  function plant(mesh, cap) { const M = new Float32Array(cap * 16); mesh.thinInstanceSetBuffer('matrix', M, 16, false); mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.freezeWorldMatrix(); mesh.setEnabled(true); return { mesh, M, cap, n: 0 }; }
  function replant(s, far, nearD) {
    for (const f of flora) f.n = 0; const put = (f, m) => { if (f.n < f.cap) f.M.set(m, f.n++ * 16); };
    for (const q of tiles) { if (!q.trees) continue; if (q.s - s < -40 || q.s - s > far) continue; for (const o of q.trees) { const d = o.s - s; if (d < -16 || d > far || (d > (mob ? 130 : 260) && o.odd && o.outer)) continue; put(!o.outer && d < nearD ? o.hi : o.lo, o.m); } }
    for (const f of flora) { f.mesh.setEnabled(f.n > 0); f.mesh.thinInstanceCount = f.n; f.mesh.thinInstanceBufferUpdated('matrix'); }
  }

  // ---------- 小物（箱や円柱を 1 つにまとめる） ----------
  const stdMat = (n, c, o = {}) => { const m = new B.StandardMaterial(n, sc); m.diffuseColor = new C3(...c); m.specularColor = new C3(...(o.spec || [.04, .04, .05])); m.specularPower = o.pow || 32; if (o.em) m.emissiveColor = new C3(...o.em); if (o.nofog) m.fogEnabled = false; return m; };
  const canvasTex = (w, h, f) => { const t = new B.DynamicTexture('t', { width: w, height: h }, sc, true), c = t.getContext(); f(c, w, h); t.update(true); t.anisotropicFilteringLevel = 8; return t; }; W.canvasTex = canvasTex;
  const FONT = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif', GOTH = '"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif';
  const box = (w, h, d, x, y, z, m, ry = 0, par) => { const b = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, sc); b.position.set(x, y, z); b.rotation.y = ry; b.material = m; if (par) b.parent = par; b.isPickable = false; return b; };
  const cyl = (a, b, r, m, tes = 8) => { const A = v(a), Bq = v(b), d = Bq.subtract(A), c = B.MeshBuilder.CreateCylinder('c', { height: d.length(), diameter: r * 2, tessellation: tes }, sc); c.position = A.add(Bq).scale(.5); c.rotationQuaternion = B.Quaternion.FromUnitVectorsToRef(V3.Up(), d.normalizeToNew(), new B.Quaternion()); c.material = m; c.isPickable = false; return c; }; const v = a => new V3(a[0], a[1], a[2]);
  const merge = (list, name) => { const by = new Map(); list.forEach(m => { const k = m.material; (by.get(k) || by.set(k, []).get(k)).push(m); }); return [...by].map(([k, a]) => { const m = a.length > 1 ? B.Mesh.MergeMeshes(a, true, true) : a[0]; m.name = name; m.material = k; m.isPickable = false; m.freezeWorldMatrix(); return m; }); };
  const props = []; const reg = (ms, s, far = 520) => ms.forEach(m => props.push({ m, s, far }));
  const glowT = () => canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  function glow(x, y, z, size, col, a = 1) { const p = B.MeshBuilder.CreatePlane('glow', { size }, sc); p.position.set(x, y, z); p.billboardMode = 7; const m = new B.StandardMaterial('glow', sc); m.disableLighting = true; m.emissiveColor = new C3(...col); m.opacityTexture = W.glowTex; m.alphaMode = B.Constants.ALPHA_ADD; m.alpha = a; m.backFaceCulling = false; m.disableDepthWrite = true; p.material = m; p.isPickable = false; return p; } W.glow = glow;

  function rails(M) { C.rails.forEach(r => { const a = r.a, b = r.b, ms = []; const dn = (p, d) => [p[0], p[1] - d, p[2]], mid = t => a.map((x, i) => lerp(x, b[i], t));
      if (r.k === 'log') { ms.push(cyl(dn(a, .24), dn(b, .24), .24, M.bark, 12)); ms.push(cyl(dn(a, .10), dn(b, .10), .17, M.snowy, 8)); for (const t of [.12, .5, .88]) { const p = mid(t); ms.push(cyl([p[0] - .5, p[1] - r.h - .5, p[2]], [p[0] + .1, p[1] - .3, p[2]], .10, M.bark)); ms.push(cyl([p[0] + .5, p[1] - r.h - .5, p[2]], [p[0] - .1, p[1] - .3, p[2]], .10, M.bark)); } }
      else if (r.k === 'box') { const n = 12; for (let i = 0; i < n; i++) { const p = mid((i + .5) / n), q = box(1.5, .5, r.len / n + .03, p[0], p[1] - .25, p[2], M.boxm); q.rotation.x = Math.asin(r.d[1]); ms.push(q); } for (const x of [-.75, .75]) ms.push(cyl([a[0] + x, a[1], a[2]], [b[0] + x, b[1], b[2]], .035, M.steel)); }
      else { const R = r.k === 'pipe' ? .21 : .055; ms.push(cyl(dn(a, R), dn(b, R), R, r.k === 'pipe' ? M.pipe : M.rail, 14)); if (r.k === 'pipe') for (const t of [0, .25, .5, .75, 1]) { const p = mid(t), e = .05; ms.push(cyl([p[0] - r.d[0] * e, p[1] - R - r.d[1] * e, p[2] - r.d[2] * e], [p[0] + r.d[0] * e, p[1] - R + r.d[1] * e, p[2] + r.d[2] * e], R * 1.22, M.steel, 14)); } for (const t of [.06, .35, .65, .94]) { const p = mid(t); ms.push(cyl([p[0], p[1] - r.h - .8, p[2]], [p[0], p[1] - R * 1.5, p[2]], .05, M.steel)); } }
      reg(merge(ms, 'rail'), r.s0, 420); }); }

  function lift(M) {         // 廃リフト：柱・ロープ・止まったままのいす
    const top = []; for (let s = 1015; s <= 1690; s += 75) { const u = -30, p = C.pos(s, u), y = p[1]; const ms = [cyl([p[0], y - 1, p[2]], [p[0], y + 10, p[2]], .22, M.steel, 10), box(4.6, .3, .3, p[0], y + 10, p[2], M.steel), box(.5, .35, 1.8, p[0] - 2.1, y + 9.7, p[2], M.dark), box(.5, .35, 1.8, p[0] + 2.1, y + 9.7, p[2], M.dark), box(4.4, .14, .36, p[0], y + 10.2, p[2], M.snowy)]; reg(merge(ms, 'lift'), s, 600); top.push([p[0], y + 9.9, p[2]]); }
    for (const x of [-2.1, 2.1]) for (let i = 0; i < top.length - 1; i++) { const a = top[i], b = top[i + 1], ps = []; for (let k = 0; k <= 10; k++) { const t = k / 10; ps.push(new V3(lerp(a[0], b[0], t) + x, lerp(a[1], b[1], t) - 3.2 * t * (1 - t), lerp(a[2], b[2], t))); } const c = B.MeshBuilder.CreateTube('rope', { path: ps, radius: .03, tessellation: 5 }, sc); c.material = M.dark; reg([c], 1015 + i * 75, 600);
      for (const t of [.25, .6, .9]) { const q = ps[Math.round(t * 10)], sw = Math.sin(i * 3 + t * 9) * .16; const ms = [cyl([q.x, q.y, q.z], [q.x + sw, q.y - 1.9, q.z], .025, M.steel, 6), box(1.0, .05, .42, q.x + sw, q.y - 1.95, q.z, M.chair), box(1.0, .5, .05, q.x + sw, q.y - 1.65, q.z + .22, M.chair), box(.96, .09, .40, q.x + sw, q.y - 1.88, q.z, M.snowy)]; reg(merge(ms, 'chair'), 1015 + i * 75, 260); } }
    // ナイター照明
    W.lamps = []; for (let s = 1040, i = 0; s < 1680; s += 80, i++) { const u = i % 2 ? 25 : -24.5, p = C.pos(s, u); const ms = [cyl([p[0], p[1] - 1, p[2]], [p[0], p[1] + 9.5, p[2]], .13, M.steel), box(1.7, .55, .3, p[0] - Math.sign(u) * .5, p[1] + 9.4, p[2], M.dark), box(1.5, .4, .1, p[0] - Math.sign(u) * .5, p[1] + 9.35, p[2] + .2, M.lampOn)]; reg(merge(ms, 'lamp'), s, 700); const g = glow(p[0] - Math.sign(u) * .5, p[1] + 9.35, p[2] + .5, 9, [1, .86, .62], .8); reg([g], s, 700); W.lamps.push({ g, s, p: [p[0] - Math.sign(u) * 6, p[1] + 7.5, p[2] - 4], bad: i === 3 || i === 5 }); }
  }
  function sign(s, u, w, h, txt, M, o = {}) { const p = C.pos(s, u), t = canvasTex(512, Math.round(512 * h / w), (c, W0, H0) => { c.fillStyle = o.bg || '#e9e4d2'; c.fillRect(0, 0, W0, H0); c.strokeStyle = o.bd || '#b3231d'; c.lineWidth = 16; c.strokeRect(12, 12, W0 - 24, H0 - 24); c.fillStyle = o.fg || '#a81f1a'; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = txt.length; txt.forEach((l, i) => { let f = H0 / (n + .8); c.font = `900 ${f}px ${GOTH}`; while (c.measureText(l).width > W0 - 70) c.font = `900 ${f -= 3}px ${GOTH}`; c.fillText(l, W0 / 2, H0 * (i + .5 + .4) / (n + .8)); }); for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(70,45,30,${Math.random() * .16})`; c.fillRect(Math.random() * W0, Math.random() * H0, Math.random() * 40, 3 + Math.random() * 16); } });
    const m = new B.StandardMaterial('sign', sc); m.diffuseTexture = t; m.specularColor = new C3(.03, .03, .03); m.emissiveColor = new C3(.05, .05, .06); const pl = B.MeshBuilder.CreatePlane('sign', { width: w, height: h, sideOrientation: 2 }, sc); pl.position.set(p[0], p[1] + 1.2 + h / 2, p[2]); pl.rotation.y = o.ry || 0; pl.rotation.z = (s % 7 - 3) * .012; pl.material = m; const ms = merge([cyl([p[0] - w * .38, p[1] - .5, p[2] - .06], [p[0] - w * .38, p[1] + 1.2 + h, p[2] - .06], .05, M.bark), cyl([p[0] + w * .38, p[1] - .5, p[2] - .06], [p[0] + w * .38, p[1] + 1.2 + h, p[2] - .06], .05, M.bark), box(w + .1, .09, .16, p[0], p[1] + 1.25 + h, p[2], M.snowy)], 'signp'); reg([pl, ...ms], s, 260); }

  function facility(M) {     // 非常口と研究施設のうら（スタートの後ろ）
    const p = C.pos(0, 0), y = p[1], z = 5.5, ms = []; ms.push(box(46, 9, 12, p[0], y + 3.5, z + 6, M.conc), box(46.6, .5, 12.6, p[0], y + 8.2, z + 6, M.conc2), box(46.6, .42, 12.6, p[0], y + 8.6, z + 6, M.snowy), box(2.5, .25, 1.6, p[0], y + 2.95, z - .7, M.conc2), box(2.5, .2, 1.6, p[0], y + 3.15, z - .7, M.snowy), box(2.1, 2.7, .16, p[0], y + 1.25, z - .02, M.dark), box(.98, 2.35, .08, p[0] - 1.4, y + 1.1, z - .55, M.doorm, 1.0));
    for (let i = 0; i < 9; i++) if (i !== 4) ms.push(box(2.2, 1.0, .1, p[0] - 20 + i * 5, y + 5.6, z - .01, i === 6 ? M.lampOn : M.glass)); for (let i = 0; i < 4; i++) ms.push(cyl([p[0] + 7 + i * .5, y - 1, z - .22], [p[0] + 7 + i * .5, y + 8, z - .22], .11, i % 2 ? M.pipe : M.steel)); reg(merge(ms, 'fac'), 0, 200);
    const t = canvasTex(512, 192, (c) => { c.fillStyle = '#0a7a3c'; c.fillRect(0, 0, 512, 192); c.fillStyle = '#e9fff0'; c.font = `900 112px ${GOTH}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('非常口', 256, 100); }), m = new B.StandardMaterial('ex', sc); m.emissiveTexture = t; m.disableLighting = true; const pl = B.MeshBuilder.CreatePlane('ex', { width: 1.5, height: .56, sideOrientation: 2 }, sc); pl.position.set(p[0], y + 3.65, z - .12); pl.rotation.y = Math.PI; pl.material = m; reg([pl, glow(p[0], y + 3.6, z - .4, 6, [.15, .9, .45], .5), glow(p[0], y + 1.3, z - .3, 4.5, [1, .75, .45], .45)], 0, 200);
    const nt = canvasTex(1024, 160, (c) => { c.clearRect(0, 0, 1024, 160); c.fillStyle = '#c9d2d8'; c.font = `900 120px ${GOTH}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ネリテック研究所', 512, 84); }), nm = new B.StandardMaterial('nt', sc); nm.diffuseTexture = nt; nt.hasAlpha = true; nm.useAlphaFromDiffuseTexture = true; const np = B.MeshBuilder.CreatePlane('nt', { width: 9, height: 1.4, sideOrientation: 2 }, sc); np.position.set(p[0] - 12, y + 7.1, z - .1); np.rotation.y = Math.PI; np.material = nm; reg([np], 0, 200);
  }

  // ふもとのドライブイン。形と光は Blender で作って絵に焼きこんである（dev/blender/drivein.py）。原点は駐車場の手前のふち
  const LOT = L - 60; W.fans = []; W.steam = []; const lotP = (x, y, h) => [x, C.base(LOT) + h - y * .015, -LOT - y];
  W.drivein = (c, fc) => {
    const root = new B.TransformNode('drivein', sc), p = lotP(0, 0, .03); root.position.set(...p); root.rotation.x = -.015; c.addAllToScene(); c.rootNodes.forEach(o => o.parent = root); const ms = root.getChildMeshes().filter(m => m.getTotalVertices());
    ms.forEach(m => { const k = m.material; k.unlit = true; const g = /sign/.test(m.name) ? 1.0 : 1.62; k.albedoColor = new C3(g, g, g); k.backFaceCulling = true; if (/sign/.test(m.name)) m.position.z += .10; m.isPickable = false; m.freezeWorldMatrix(); m.receiveShadows = false; }); reg(ms, LOT + 25, 1100); W.lotMs = ms;
    reg([glow(...lotP(-4.5, 25, 2.2), 26, [1, .55, .22], .30), glow(...lotP(21.5, 23, 9.5), 15, [1, .55, .35], .30), glow(...lotP(-4.5, 27, 6.6), 24, [1, .20, .12], .22)], LOT + 25, 1500);
    // 出むかえの客。姿勢は形の変化（モーフ）で動かす
    fc.addAllToScene(); const src = fc.meshes.filter(m => m.morphTargetManager); fc.rootNodes.forEach(o => o.setEnabled(true));
    [[0, -9.0, 19.0, .15], [1, -6.6, 18.2, -.05], [2, -1.6, 18.6, .10], [3, 1.0, 17.6, -.2]].forEach(([i, x, y, ry], q) => { const m = src[i]; if (!m) return; const n = new B.TransformNode('fan', sc), P = lotP(x, y, .02); n.position.set(...P); n.rotation.y = ry; m.parent = n; m.position.set(0, 0, 0); m.rotationQuaternion = null; m.rotation.set(0, 0, 0); m.scaling.set(1, 1, 1); const k = m.material; k.environmentIntensity = 0; k.directIntensity = 2; k.emissiveTexture = k.albedoTexture; k.emissiveColor.set(.30, .27, .26); m.isPickable = false; reg([m], LOT + 15, 420); W.fans.push({ n, y: P[1], m: m.morphTargetManager, ph: q * 1.7 }); });
    // 自分が流されてきた雪の山（ちくわ君がささっている）
    const heap = new B.Mesh('heap', sc), hv = B.VertexData.CreateSphere({ diameter: 2, segments: 14 }); for (let i = 0; i < hv.positions.length; i += 3) { const a = hv.positions, k = 1 + .28 * noise(a[i] * 1.8 + 5, a[i + 2] * 1.8 + a[i + 1]) + .10 * noise(a[i] * 5, a[i + 2] * 5); a[i] *= 2.1 * k; a[i + 1] *= 1.05 * k; a[i + 2] *= 1.7 * k; } B.VertexData.ComputeNormals(hv.positions, hv.indices, hv.normals); let up = 0; for (let i = 0; i < hv.positions.length; i += 3) up += hv.normals[i + 1] * hv.positions[i + 1]; if (up < 0) hv.normals = hv.normals.map(x => -x); hv.applyToMesh(heap); heap.material = W.heapM; W.heapP = lotP(-10.5, -9.0, 0); heap.position.set(...W.heapP); reg([heap], LOT, 420);
  };

  // ---------- 空と山 ----------
  function sky() {
    B.Effect.ShadersStore.hrskyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 d;void main(){d=position;gl_Position=worldViewProjection*vec4(position,1.);}';
    B.Effect.ShadersStore.hrskyFragmentShader = 'precision highp float;varying vec3 d;uniform vec3 top,mid,hor,sun;uniform float dawn,time;' + HASH + `void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(hor,mid,smoothstep(-.02,.20,y));c=mix(c,top,smoothstep(.12,.65,y));
      vec2 g=vec2(atan(n.x,-n.z)*90.,asin(clamp(y,-1.,1.))*90.);vec2 q=floor(g);vec2 f=fract(g)-.5;float h=h21(q);float st=step(.965,h)*smoothstep(.22,.0,length(f-(vec2(fract(h*77.),fract(h*191.))-.5)*.5))*(.6+.4*sin(time*2.+h*90.));c+=st*(1.-dawn)*smoothstep(.02,.25,y)*vec3(.9,.95,1.)*(.35+h*.0+fract(h*33.)*.9);
      vec3 md=normalize(vec3(.50,.50,-.62));float m=dot(n,md);float disc=smoothstep(.99925,.99945,m);float cr=fbm(n.xy*60.)*.35;c+=(1.-dawn)*(disc*vec3(.95,.97,1.)*(1.05-cr)+vec3(.35,.45,.7)*pow(max(m,0.),220.)*.55+vec3(.2,.28,.5)*pow(max(m,0.),18.)*.16);
      float s=max(dot(n,-sun),0.);c+=dawn*(vec3(1.,.62,.30)*pow(s,6.)*.42+vec3(1.,.80,.5)*pow(s,60.)*.7);
      float cl=fbm(vec2(atan(n.x,-n.z)*3.2+time*.004,y*13.))*smoothstep(.0,.10,y)*(1.-smoothstep(.22,.55,y));cl=smoothstep(.40,.72,cl);c=mix(c,mix(vec3(.05,.075,.14),vec3(1.,.55,.38)*(.55+.6*pow(s,2.)),dawn),cl*.55);{vec3 o=max(c-.58,0.);c=mix(c,min(c,.58)+.19*(1.-exp(-o/.40)),dawn);c+=dawn*vec3(1.,.95,.8)*smoothstep(.9988,.9993,s)*3.;}c+=(h21(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}`;
    const m = new B.ShaderMaterial('sky', sc, { vertex: 'hrsky', fragment: 'hrsky' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'top', 'mid', 'hor', 'sun', 'dawn', 'time'] }); m.backFaceCulling = false; m.disableDepthWrite = true; const s = B.MeshBuilder.CreateSphere('sky', { diameter: 5200, segments: 24 }, sc); s.material = m; s.infiniteDistance = true; s.isPickable = false; s.renderingGroupId = 0; s.alphaIndex = -1; W.sky = s; W.skyM = m; s.applyFog = false;
    // 遠くの山なみ（近い・遠いの 2 重）
    B.Effect.ShadersStore.hrmtVertexShader = 'precision highp float;attribute vec3 position;attribute vec3 normal;uniform mat4 world,viewProjection;varying vec3 n;varying vec3 l;void main(){n=normal;l=position;gl_Position=viewProjection*world*vec4(position,1.);}';
    B.Effect.ShadersStore.hrmtFragmentShader = 'precision highp float;varying vec3 n;varying vec3 l;uniform vec3 sun,sunc,amb,haze;uniform float hz;' + HASH + `void main(){vec3 N=normalize(n);float f=fbm(l.xz*.012+l.y*.01);N=normalize(N+vec3(fbm(l.xy*.02)-.5,0.,fbm(l.zy*.02+7.)-.5)*.9);float sn=smoothstep(.22,.55,N.y+(f-.5)*.7);vec3 a=mix(vec3(.10,.115,.15),vec3(.88,.92,1.),sn);float d=max(0.,dot(N,-sun));vec3 c=a*(sunc*d+amb);float k=clamp(hz+(1.-smoothstep(-60.,330.,l.y))*.75,0.,1.);gl_FragColor=vec4(mix(c,haze,k),1.);}`;
    W.mts = []; [[1500, 250, .30, 3], [2150, 470, .52, 11]].forEach(([R, H, hz, seed]) => { const n = 220, rr = 9, P = [], I = [], N = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); let e = 0, amp = 1, fr = 2.2; for (let o = 0; o < 5; o++) { e += amp * (1 - Math.abs(noise(ca * fr * 2 + seed * 7, sa * fr * 2 + o * 13))); amp *= .5; fr *= 2.1; } e = Math.pow(e / 1.94, 2.6) * 1.35; const front = sa < 0 ? Math.pow(-sa, 6) : 0; e *= 1 - front * .45; for (let j = 0; j <= rr; j++) { const t = j / rr, r = R + (1 - t) * -420, y = j ? -170 + (H * e + 170) * Math.pow(t, 1.25) + noise(i * .55, j * 1.7 + seed) * 46 * t * (1 - t) * 2 : -1300; P.push(ca * r, y, sa * r); } } for (let i = 0; i < n; i++) for (let j = 0; j < rr; j++) { const a = i * (rr + 1) + j, b = a + rr + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } B.VertexData.ComputeNormals(P, I, N); let up = 0; for (let i = 1; i < N.length; i += 3) up += N[i]; if (up < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.indices = I; const me = new B.Mesh('mt', sc); vd.applyToMesh(me); const mm = new B.ShaderMaterial('mt', sc, { vertex: 'hrmt', fragment: 'hrmt' }, { attributes: ['position', 'normal'], uniforms: ['world', 'viewProjection', 'sun', 'sunc', 'amb', 'haze', 'hz'] }); mm.setFloat('hz', hz); mm.backFaceCulling = false; me.material = mm; me.isPickable = false; me.alwaysSelectAsActiveMesh = true; W.mts.push(me); });
  }

  // ---------- 組み立て ----------
  W.init = async (scene, prog) => {
    sc = scene; W.glowTex = glowT(); W.glowTex.hasAlpha = true; W.treeBy = []; C.trees.forEach(o => { if (o.k !== 'man') (W.treeBy[Math.floor(o.s / 10)] = W.treeBy[Math.floor(o.s / 10)] || []).push(o); });
    sc.fogMode = B.Scene.FOGMODE_EXP2; const sun = W.sun = new B.DirectionalLight('sun', new V3(-.5, -.6, .3), sc), hemi = W.hemi = new B.HemisphericLight('hemi', new V3(0, 1, 0), sc); sun.autoUpdateExtends = false; hemi.specular = C3.Black(); W.pt = new B.PointLight('lamp', new V3(0, 0, 0), sc); W.pt.range = 42; W.pt.intensity = 0; W.pt.specular = C3.Black();
    const snow = W.snowM = new B.StandardMaterial('snow', sc); snow.specularColor = new C3(.10, .10, .12); snow.specularPower = 24; snow.maxSimultaneousLights = 3; W.plug = new Snow(snow);
    const M = W.M = { bark: stdMat('bark', [.17, .115, .085]), snowy: stdMat('snowy', [.86, .90, .97]), steel: stdMat('steel', [.32, .35, .38], { spec: [.4, .4, .42], pow: 40 }), rail: stdMat('rail', [.78, .30, .06], { spec: [.6, .5, .4], pow: 60 }), pipe: stdMat('pipe', [.10, .34, .44], { spec: [.5, .55, .6], pow: 60 }), dark: stdMat('dark', [.05, .055, .065]), boxm: stdMat('boxm', [.10, .30, .55], { spec: [.4, .4, .4], pow: 50 }), chair: stdMat('chair', [.45, .10, .08]), lampOn: stdMat('lampOn', [1, .9, .7], { em: [1, .85, .6] }), conc: stdMat('conc', [.46, .47, .48]), conc2: stdMat('conc2', [.26, .27, .29]), glass: stdMat('glass', [.03, .05, .07], { spec: [.6, .6, .7], pow: 90 }), doorm: stdMat('doorm', [.35, .40, .38]), wood: stdMat('wood', [.30, .17, .09]), wood2: stdMat('wood2', [.20, .11, .06]), roof: stdMat('roof', [.13, .13, .15]), red: stdMat('red', [.50, .07, .04]), skin: stdMat('skin', [.72, .50, .38]), coat: [[.12, .16, .28], [.38, .10, .08], [.20, .22, .20], [.45, .34, .12], [.10, .10, .12], [.30, .16, .28]].map((c, i) => stdMat('coat' + i, c, { em: [.10, .07, .05] })) };
    W.heapM = stdMat('heap', [.80, .82, .86], { em: [.30, .29, .32] }); W.heapM.backFaceCulling = false;
    const treeM = W.treeM = new B.StandardMaterial('tree', sc); treeM.specularColor = new C3(.02, .02, .03); treeM.backFaceCulling = false; treeM.twoSidedLighting = false; treeM.maxSimultaneousLights = 2;
    sky(); await prog(.1);
    const proto = { firH: [1, 2].map(i => mkMesh(soft(firHi(i)), treeM, 'firH')), firL: [1, 2].map(i => mkMesh(soft(firLo(i)), treeM, 'firL')), iceH: [mkMesh(ice(5, 16, 14), W.snowIce = (() => { const m = treeM.clone('ice'); m.specularColor = new C3(.12, .12, .15); m.backFaceCulling = true; return m; })(), 'iceH')] }; proto.iceL = [mkMesh(ice(5, 8, 7), W.snowIce, 'iceL')]; for (const k in proto) proto[k] = proto[k].map(m => { const f = plant(m, /H$/.test(k) ? 260 : 1400); flora.push(f); return f; });
    const n = Math.ceil((L + 160) / TL); let last = performance.now(); for (let i = -1; i < n; i++) {
      const s0 = i * TL, t = { s: s0 + TL / 2, hi: tileMesh(s0, 0, snow), lo: tileMesh(s0, 1, snow), trees: C.trees.filter(o => o.s >= s0 && o.s < s0 + TL && o.k !== 'man') };
      t.trees.forEach((o, z) => { o.m = matOf(o); o.outer = Math.abs(o.u) >= C.w(Math.max(0, o.s)) + 13; o.odd = z % 2; const v = z % proto[o.k + 'H'].length; o.hi = proto[o.k + 'H'][v]; o.lo = proto[o.k + 'L'][v % proto[o.k + 'L'].length]; });
      tiles.push(t); if (performance.now() - last > 60) { await prog(.1 + .6 * (i + 1) / n); last = performance.now(); }
    }
    rails(M); lift(M); facility(M); for (const q of [[-10, 36, 5.6], [5.2, 36, 6.6], [10, 31.5, 2.2]]) W.steam.push(lotP(...q)); await prog(.78);
    sign(58, 13, 2.6, 1.3, ['立入禁止', 'ネリテック'], M); sign(415, -13, 2.4, 1.2, ['この先 樹氷の森', 'スキー場 廃止'], M, { fg: '#1d3a5e', bd: '#1d3a5e' }); sign(1000, 17, 3.4, 1.5, ['ネリ高原スキー場', '1998年 閉鎖'], M, { bg: '#1c4a7a', fg: '#f2f4f0', bd: '#f2f4f0' }); sign(1680, -11, 2.4, 1.2, ['沢 注意'], M, { bg: '#e8c22a', fg: '#1a1a1a', bd: '#1a1a1a' }); sign(2212, 16, 2.8, 1.3, ['雪崩 危険', '大声を出すな'], M, { bg: '#e8c22a', fg: '#1a1a1a', bd: '#1a1a1a' }); sign(3050, -18, 3, 1.4, ['ドライブイン', 'この下 すぐ'], M, { bg: '#5b1410', fg: '#ffe9b8', bd: '#e6c27a' });
    // 雪だるま
    W.men = C.trees.filter(o => o.k === 'man').map(o => { const n = new B.TransformNode('sm', sc); n.position.set(o.x, o.y, o.z); const s = (d, y) => { const b = B.MeshBuilder.CreateSphere('sm', { diameter: d, segments: 10 }, sc); b.parent = n; b.position.y = y; b.material = M.snowy; return b; }; s(1.15, .45); s(.78, 1.22); for (const q of [-1, 1]) { const e = B.MeshBuilder.CreateSphere('e', { diameter: .09, segments: 6 }, sc); e.parent = n; e.position.set(q * .14, 1.32, .35); e.material = M.dark; } const h = B.MeshBuilder.CreateCylinder('h', { height: .34, diameterTop: .34, diameterBottom: .46, tessellation: 12 }, sc); h.parent = n; h.position.y = 1.68; h.material = M.chair; reg(n.getChildMeshes(), o.s, 200); return { o, n }; });
    // 大ジャンプの旗と、台のわきの目印
    C.feat.filter(f => f.t === 'kick' && !f.small).forEach(f => { for (const q of [-1, 1]) { const p = C.pos(f.s - .5, f.u + q * (f.w + 1.1)), ms = merge([cyl([p[0], p[1] - .4, p[2]], [p[0], p[1] + (f.big ? 4 : 1.7), p[2]], .035, M.dark), box(f.big ? 1.3 : .5, f.big ? .8 : .32, .03, p[0] + q * (f.big ? .7 : .28), p[1] + (f.big ? 3.5 : 1.5), p[2], M.chair)], 'flag'); reg(ms, f.s, 330); } });
    treeM.freeze && 0; W.set(0, new V3(0, 0, 0), 0); await prog(.85);
  };

  let cur = -99; const dayP = s => clamp(s / L, 0, 1.05);
  /** 道のり s と見る位置に合わせて、出す物・光・空を切りかえる */
  W.set = (s, cam, t) => {
    const e = W.envAt(dayP(s)), far = mob ? 480 : 620; W.e = e; W.sun.direction.set(...e[1]).normalize(); W.sun.diffuse.set(...e[2]); W.sun.intensity = e[3]; W.sun.specular.set(e[2][0] * .5, e[2][1] * .5, e[2][2] * .5); W.hemi.diffuse.set(...e[4]); W.hemi.groundColor.set(...e[5]); W.hemi.intensity = 1.35; sc.fogColor.set(...e[6]); sc.fogDensity = e[7]; sc.clearColor.set(e[6][0], e[6][1], e[6][2], 1);
    W.plug.sun = e[2].map(x => x * e[3] * .8); W.plug.dir = [W.sun.direction.x, W.sun.direction.y, W.sun.direction.z];
    W.treeM.emissiveColor.set(e[4][0] * .45, e[4][1] * .45, e[4][2] * .45); W.snowIce.emissiveColor.set(e[4][0] * .75, e[4][1] * .75, e[4][2] * .75); const c3 = (n, a) => W.skyM.setColor3(n, new C3(...a)); c3('top', e[8]); c3('mid', e[9]); c3('hor', e[10]); W.skyM.setVector3('sun', W.sun.direction); W.skyM.setFloat('dawn', e[11]); W.skyM.setFloat('time', t);
    W.mts.forEach(m => { m.position.set(cam.x, cam.y - lerp(70, 40, dayP(s)), cam.z); const q = m.material; q.setVector3('sun', W.sun.direction); q.setColor3('sunc', new C3(...e[2].map(x => x * e[3] * .75))); q.setColor3('amb', new C3(...e[4])); q.setColor3('haze', new C3(...e[10].map((x, i) => lerp(x, e[6][i], .7)))); });
    const k = Math.floor(s / 5); if (k !== cur) { cur = k; for (const q of tiles) { const d = q.s - s, vis = d > -70 && d < far, hi = d < (mob ? 130 : 200); q.hi.setEnabled(vis && hi); q.lo.setEnabled(vis && !hi); } if (k % 2 === 0 || !W.pl) { W.pl = 1; replant(s, far, mob ? 42 : 80); } for (const p of props) p.m.setEnabled(p.s - s > -90 && p.s - s < p.far && !p.gone); }
    // いちばん近いナイター照明だけ本物の光にする
    let L0 = null; for (const l of W.lamps) { const on = l.bad ? (Math.sin(t * 23 + l.s) + Math.sin(t * 7.3) > .3 ? 1 : .12) : 1; l.g.material.alpha = .8 * on; const d = l.s - s; if (d > -22 && d < 62 && (!L0 || Math.abs(d - 12) < Math.abs(L0.d - 12))) L0 = { l, d, on }; } if (L0) { W.pt.position.set(...L0.l.p); W.pt.diffuse.set(1, .82, .58); W.pt.range = 46; W.pt.intensity = .85 * L0.on * sm((62 - L0.d) / 20) * sm((L0.d + 22) / 14); } else if (s < 60) { const p = C.pos(0, 0); W.pt.position.set(p[0] + .4, p[1] + 3.4, 2.6); W.pt.diffuse.set(.95, .85, .55); W.pt.range = 15; W.pt.intensity = .9; } else W.pt.intensity = 0;
    if (s > L - 420) for (const f of W.fans) { const q = Math.sin(t * 6.5 + f.ph), h = .5 + .5 * Math.sin(t * 1.3 + f.ph * 2); f.m.getTarget(0).influence = Math.max(0, q) * (1 - h * .5); f.m.getTarget(1).influence = Math.max(0, -q) * .7; f.n.position.y = f.y + Math.max(0, Math.sin(t * 6.5 + f.ph + 1)) * .05 * h; }
  };
  W.smash = o => { const m = W.men.find(q => q.o === o); if (m) { m.n.getChildMeshes().forEach(x => { x.setEnabled(false); const p = props.find(q => q.m === x); if (p) p.gone = true; }); } };
  W.reset = () => { props.forEach(p => p.gone = false); cur = -99; };
})();

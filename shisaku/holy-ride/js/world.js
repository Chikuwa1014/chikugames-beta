/* 見える世界：雪の斜面・空・月と日の出・山・木・樹氷・ジャンプ台・棒・廃スキー場・施設・ふもとのドライブイン。形の式は course.js */
(function () {
  const HR = window.HR, B = BABYLON, C = HR.course, L = 3420, { clamp, sm, lerp, noise } = HR, V3 = B.Vector3, C3 = B.Color3, mob = HR.mobile;
  const W = HR.world = { tex: {} }; let sc;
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
    getSamplers(l) { l.push('hrT'); } getActiveTextures(l) { if (W.tex.snow) l.push(W.tex.snow); }
    bindForSubMesh(u) { u.updateFloat3('hrSun', this.sun[0], this.sun[1], this.sun[2]); u.updateFloat3('hrDir', this.dir[0], this.dir[1], this.dir[2]); u.setTexture('hrT', W.tex.snow); }
    getCustomCode(t) {
      if (t !== 'fragment') return null; return {
        CUSTOM_FRAGMENT_DEFINITIONS: 'uniform sampler2D hrT;' + HASH,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{vec2 q0=vPositionW.xz,q=q0+vPositionW.y*vec2(.35,.75);float dd=length(vEyePosition.xyz-vPositionW);float k=1.-smoothstep(14.,60.,dd);
          vec3 a=texture2D(hrT,q*.43).xyz,b=texture2D(hrT,q.yx*.091+.37).xyz,c=texture2D(hrT,q*.0157+.11).xyz;float g=0.;
          #ifdef VERTEXCOLOR
          g=vColor.a<.99?1.:0.;
          #endif
          float st=1.-.55*g;vec2 n2=((a.xy-.5)*(.10+.52*k)+(b.yx-.5)*.50+(c.xy-.5)*.75)*st;n2.x+=g*k*sin(q0.x*52.)*.17;normalW=normalize(normalW+vec3(-n2.x,0.,-n2.y));
          baseColor.rgb*=.90+.20*clamp((a.z-.5)*(.4+1.2*k)+(b.z-.5)*.8+.5,0.,1.);
          #ifdef VERTEXCOLOR
          float rk=smoothstep(.84,.60,vColor.b+(b.z-.5)*.5);if(rk>.001){vec3 p=vPositionW,an=abs(normalW);vec2 e=an.x>an.z?p.zy:p.xy;e.y+=e.x*.12;vec3 h=texture2D(hrT,e*vec2(.085,.06)).xyz,j=texture2D(hrT,e*vec2(.024,.019)+.4).xyz,l=texture2D(hrT,e*vec2(.012,.034)+.7).xyz;
          vec2 m=(h.xy-.5)*.75+(j.xy-.5)*1.9;normalW=normalize(normalW+rk*(an.x>an.z?vec3(0.,m.y,m.x):vec3(m.x,m.y,0.)));float ct=.62+1.5*clamp((h.z-.5)*.45+(j.z-.5)*1.5+.28,0.,1.);
          float sn=smoothstep(.58,.74,l.z*.55+j.z*.45+(h.z-.5)*.16+normalW.y*.10);vec3 rc=mix(vec3(.245,.255,.285)*ct,vec3(.84,.89,.97),sn*.9);baseColor.rgb=mix(baseColor.rgb/max(vec3(.25),mix(vec3(1.),vColor.rgb,rk)),rc,rk);}
          #endif
          }`,
        CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `{vec3 vd=normalize(vEyePosition.xyz-vPositionW);float dd=length(vEyePosition.xyz-vPositionW);vec2 c=floor(vPositionW.xz*34.);float h=h21(c),tw=fract(h*91.7+dot(vd,vec3(9.,5.,7.))*2.2);
          float sp=step(.978,h)*smoothstep(.80,1.,tw)*(1.-smoothstep(5.,30.,dd));color.rgb+=hrSun*sp*1.35;float back=pow(max(0.,dot(-vd,-hrDir)),3.);float rim=pow(1.-max(0.,dot(vd,normalW)),3.);color.rgb+=hrSun*rim*(.05+.30*back);}` };
    }
  }
  // ---------- ほかの物の質感：雪と同じ模様を 3 方向から当てて、むら・凹凸・上に積もった雪を足す ----------
  class Detail extends B.MaterialPluginBase {
    constructor(m, o) { super(m, 'HRDet', 201, { HRDET: false }); this._enable(true); this.o = [o.s, o.n, o.c, o.top || 0]; }
    prepareDefines(d) { d.HRDET = true; } getClassName() { return 'HRDet'; } getSamplers(l) { l.push('hrT'); } getActiveTextures(l) { if (W.tex.snow) l.push(W.tex.snow); }
    getUniforms() { return { ubo: [{ name: 'hrDet', size: 4, type: 'vec4' }], fragment: '#ifdef HRDET\nuniform vec4 hrDet;\n#endif' }; }
    bindForSubMesh(u) { u.updateFloat4('hrDet', ...this.o); u.setTexture('hrT', W.tex.snow); }
    getCustomCode(t) { return t !== 'fragment' ? null : { CUSTOM_FRAGMENT_DEFINITIONS: 'uniform sampler2D hrT;', CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{vec3 an=abs(normalW),p=vPositionW;float ty=normalW.y;vec2 q=an.y>max(an.x,an.z)?p.xz:an.x>an.z?p.zy:p.xy;vec3 a=texture2D(hrT,q*hrDet.x).xyz,b=texture2D(hrT,q*hrDet.x*.21+.3).xyz;vec2 e=(a.xy-.5)*hrDet.y+(b.xy-.5)*hrDet.y*.8;
      normalW=normalize(normalW+(an.y>max(an.x,an.z)?vec3(e.x,0.,e.y):an.x>an.z?vec3(0.,e.y,e.x):vec3(e.x,e.y,0.)));baseColor.rgb*=max(.2,1.+hrDet.z*((a.z-.5)*2.2+(b.x-.5)*1.5+(b.z-.5)*1.6));baseColor.rgb=mix(baseColor.rgb,vec3(.86,.90,.97),smoothstep(.55,.80,ty+(b.x-.5)*.5)*hrDet.w);}` }; }
  }
  W.Detail = Detail;

  // ---------- 斜面 ----------
  // 40 m ごとの区画。作る仕事は function* にして、少しずつ進める（滑っている間に先を作り足しても、画面が止まらないように）
  const TL = 40; let tiles = [];
  const COLU = lod => { const a = []; const add = (f, t, d) => { for (let u = f; u < t - 1e-6; u += d) a.push(u); }; if (!lod) { add(-75, -30, 4.5); add(-30, -15, 1.5); add(-15, 15, .75); add(15, 30, 1.5); add(30, 75, 4.5); a.push(75); } else { add(-75, 75, 5); a.push(75); } return a; };
  function* tileMesh(s0, lod, mat) {
    const step = lod ? 4 : 1, U = COLU(lod), rows = []; if (Math.max(C.w(s0), C.w(s0 + TL)) > 40) for (let u = 81; u < 172; u += 6) U.push(u, -u); for (let s = s0; s <= s0 + TL + 1e-6; s += step) rows.push(s);
    const lips = lod ? [] : C.feat.filter(f => f.t !== 'roll' && f.s > s0 && f.s < s0 + TL); let S = rows.slice(), Uu = U.slice(); // ふもとの広場は、土手の上まで雪の面をのばす（木が宙に浮いて見えないように）
    lips.forEach(f => { S.push(f.s - .42, f.s - .40, f.s - .001, f.s + .03); if (f.w < 25) Uu.push(f.u - f.w - .7, f.u - f.w, f.u + f.w, f.u + f.w + .7); });
    const uniq = (a, e) => a.sort((x, y) => x - y).filter((x, i) => !i || x - a[i - 1] > e); S = uniq(S, .012); Uu = uniq(Uu, .05); const nr = S.length, nc = Uu.length, P = new Float32Array(nr * nc * 3), N = new Float32Array(nr * nc * 3), K = new Float32Array(nr * nc * 4), I = [];
    const hh = (s, u) => C.hs(s, u) - (lod ? .12 : 0); const T = C.treeBy, park = /スキー場/.test(C.sects[C.sect(s0 + 20)].name);
    for (let i = 0; i < nr; i++) { yield; const rk = C.rk(S[i]); for (let j = 0; j < nc; j++) {
      const s = S[i], u = Uu[j], k = i * nc + j, y = hh(s, u), x = C.cx(s) + u; P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = -s;
      const e = lod ? 2 : .35, lip = lips.some(f => Math.abs(f.s - s) < .5 && Math.abs(u - f.u) < f.w + .7), sA = lip && S[i] <= lips.reduce((m, f) => Math.abs(f.s - s) < .5 ? f.s : m, 0) ? s - e : lip ? s + .04 : s - e, sB = lip && sA < s ? s - .001 : s + e;
      const du = (C.hs(s, u + e) - C.hs(s, u - e)) / (2 * e), dsv = (C.hs(sB, u) - C.hs(sA, u)) / (sB - sA), cxp = C.cx(s + .5) - C.cx(s - .5), hx = du, hz = -(dsv - du * cxp), l = 1 / Math.hypot(hx, 1, hz); N[k * 3] = -hx * l; N[k * 3 + 1] = l; N[k * 3 + 2] = -hz * l;
      let ao = 1, r = 1, g = 1, b = 1; if (T) for (let q = Math.floor(s / 10) - 1; q <= Math.floor(s / 10) + 1; q++) for (const o of T[q] || []) { const dx = o.x - x, dz = o.z + s, d2 = dx * dx + dz * dz, R = 2.6 * o.sc; if (d2 < R * R * 4) ao *= 1 - .42 * Math.exp(-d2 / (R * R * .5)); }
      const hol = clamp(.5 + noise(s / 9, u / 7 + 3) * .5, 0, 1); ao *= .93 + .07 * hol; r = g = b = ao; r *= .97; b = Math.min(1, b * 1.03);
      // 急な所は雪が付かず、岩が出る（バックカントリー。rk＝出やすさ）
      if (rk > .05) { const st = Math.abs(du) + .35 * Math.max(0, -dsv - .8), n1 = noise(s / 5.5 + 3, u / 3.1), n2 = noise(s / 1.9, u / 1.5 + 7), q = sm((st - 1.16 + n1 * .42 + n2 * .22) / .26) * Math.min(1, rk), d = .36 + .13 * n2 + .10 * noise(s / 9, y / 1.5) + .06 * noise(s / .9, u * 1.3); if (q > 0) { r = lerp(r, d * 1.02, q); g = lerp(g, d, q); b = lerp(b, d * 1.06, q); } }
      const f = lips.find(f => s > f.s - .43 && s <= f.s + .0005 && Math.abs(u - f.u) < f.w + .1 && !f.small && !f.nat && (f.t === 'kick' || f.cliff)); if (f && s > f.s - .41 && s < f.s - .01) { r *= .40; g *= .62; b *= .96; }
      K[k * 4] = r; K[k * 4 + 1] = g; K[k * 4 + 2] = b; K[k * 4 + 3] = park && Math.abs(u) < 20 ? .98 : 1;
    } }
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; I.push(a, d, b, a, c, d); }
    // 外側のすそ（下に落として、地面の切れ目を見せない）
    const m = new B.Mesh('snow', sc), vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.colors = K; vd.indices = I; vd.applyToMesh(m); m.material = mat; m.receiveShadows = !lod; m.hasVertexAlpha = false; m.freezeWorldMatrix(); m.isPickable = false; m.doNotSyncBoundingInfo = true; m.setEnabled(false); return m;
  }

  // ---------- 木 ----------
  function build(f) { const P = [], N = [], K = [], I = []; const api = { tri(a, b, c, ca, cb, cc, n) { const i = P.length / 3; const nn = n || (() => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q) || 1; return [q.map(x => x / l), 0, 0]; })(); const n0 = nn[0], n1 = nn[1] || n0, n2 = nn[2] || n0; P.push(...a, ...b, ...c); N.push(...n0, ...n1, ...n2); K.push(...ca, 1, ...(cb || ca), 1, ...(cc || ca), 1); I.push(i, i + 2, i + 1); }, quad(a, b, c, d, k1, k2) { api.tri(a, b, c, k1, k1, k2 || k1); api.tri(a, c, d, k1, k2 || k1, k2 || k1); } }; f(api); const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.colors = K; vd.indices = I; return vd; }
  W.build = build;
  const GR = [.045, .085, .070], GR2 = [.075, .125, .095], SN = [.86, .90, .97], SN2 = [.70, .77, .90], BK = [.10, .070, .055];
  /** 近い木：枝の札を fir.json の並びで組む（札の形は dev/blender/fir.py の枝と同じ曲がり方） */
  function firHi(n) {
    const J = W.fir, P = [], N = [], K = [], U = [], I = [], seg = mob ? 3 : 4; const vtx = (p, u, v, k) => { P.push(...p); U.push(u, v); K.push(k, k, k, 1); N.push(0, 1, 0); return P.length / 3 - 1; };
    const card = (y, a, ln, pi, kd, o = {}) => { const ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(pi), sp = Math.sin(pi), w = o.w || 1, up = o.up || 0, pt = (x, t) => { let X = x * w, Y = t, Z = -J.bend * t * t - J.side * Math.abs(x); if (up) { Z += x * .55; X = 0; } X *= ln; Y *= ln; Z *= ln; const Y2 = Y * cp - Z * sp, Z2 = Y * sp + Z * cp; return [X * ca - Y2 * sa, y + Z2, -(X * sa + Y2 * ca)]; };
      const rows = []; for (let i = 0; i <= seg; i++) { const t = -.04 + J.ch * i / seg, k = clamp(.60 + .42 * t + .10 * y / J.H, .5, 1.05); rows.push((up ? [-1, 1] : [-1, 0, 1]).map(q => vtx(pt(q * J.cw / 2, t), (kd + .5 + q * .5) / 2, i / seg, k))); } for (let i = 0; i < seg; i++) for (let j = 0; j < rows[0].length - 1; j++) { const A = rows[i][j], Bq = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1]; I.push(A, Bq, d, A, d, c); } };
    for (const [y, a, ln, pi, kd] of J.trees[n]) { card(y, a, ln, pi, kd); if (y < J.H * .72 && !mob) card(y - .05, a, ln * .92, pi - .06, 1 - kd, { up: 1 }); } for (const q of [.4, 2.5, 4.6]) card(J.H - .7, q, .78, 1.35, 1, { w: .54 });
    // 幹（枝の札のすみの、茶色い所を使う）
    const m = 6; for (let i = 0; i < m; i++) { const a = i / m * 6.283, b = (i + 1) / m * 6.283, A = vtx([Math.cos(a) * .15, -.6, Math.sin(a) * .15], .7502, .055, .75), Bq = vtx([Math.cos(b) * .15, -.6, Math.sin(b) * .15], .7502, .055, .75), c = vtx([0, J.H - .4, 0], .7502, .055, .6); I.push(A, Bq, c); }
    const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.colors = K; vd.uvs = U; vd.indices = I; for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(P[i], P[i + 2]) || 1, o = Math.min(1, l / 1.2); let x = P[i] / l * o * .75, y = .62, z = P[i + 2] / l * o * .75; const q = Math.hypot(x, y, z); N[i] = x / q; N[i + 1] = y / q; N[i + 2] = z / q; } return vd;
  }
  /** 遠い木：横から描いた札を十字に立てる */
  function firLo(n) {
    const P = [], N = [], K = [], U = [], I = [], w = 1.9; for (let v = 0; v < 2; v++) for (let c = 0; c < 2; c++) { const i = P.length / 3; for (const [x, y] of [[c - 1, 0], [c, 0], [c, 1], [c - 1, 1]]) { const X = x * w, Y = -.2 + y * 7.6; P.push(v ? 0 : X, Y, v ? -X : 0); U.push((n * 2 + v + (x + 1) / 2) / 4, y); K.push(1, 1, 1, 1); const nx = x * .7, q = Math.hypot(nx, .62); N.push(v ? 0 : nx / q, .62 / q, v ? -nx / q : 0); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.colors = K; vd.uvs = U; vd.indices = I; return vd;
  }
  function ice(seed, seg, ring) {        // 樹氷：雪と氷で太った木（こぶだらけの塊）
    const R = HR.rng(seed), H = 5.2, ph = R() * 9, pt = (i, j) => { const t = i / ring, a = j / seg * 6.283, base = 1.45 * Math.pow(1 - t, .62) + .10 * (1 - t), lump = .30 * Math.sin(a * 2 + ph + t * 5) * (1 - t) + .24 * noise(Math.cos(a) * 1.7 + ph, Math.sin(a) * 1.7 + t * 6.5) + .16 * noise(a * 2.2 + ph, t * 15), hang = .16 * Math.max(0, Math.sin(t * 20 + a * 2)); const r = Math.max(.02, base + lump * (1 - t * .6) + hang * (1 - t)); return [Math.cos(a) * r + .5 * t * t * Math.sin(ph), t * H - .5, Math.sin(a) * r + .4 * t * t * Math.cos(ph)]; };
    const vd = build(g => { for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) { const a = pt(i, j), b = pt(i, (j + 1) % seg), c = pt(i + 1, (j + 1) % seg), d = pt(i + 1, j), kk = (i, t) => SN.map((x, n) => x * clamp(.62 + .40 * i / ring + .18 * noise(i * .9, t), .5, 1) * (n === 2 ? 1.02 : 1)); g.quad(b, a, d, c, kk(i, 3), kk(i + 1, 3)); } });
    // なめらかな面にする
    const P = vd.positions, M = new Map(), N = vd.normals; for (let i = 0; i < P.length; i += 3) { const k = P[i].toFixed(3) + P[i + 1].toFixed(3) + P[i + 2].toFixed(3); const e = M.get(k) || [0, 0, 0]; e[0] += N[i]; e[1] += N[i + 1]; e[2] += N[i + 2]; M.set(k, e); } for (let i = 0; i < P.length; i += 3) { const e = M.get(P[i].toFixed(3) + P[i + 1].toFixed(3) + P[i + 2].toFixed(3)), l = Math.hypot(...e) || 1; N[i] = e[0] / l; N[i + 1] = e[1] / l; N[i + 2] = e[2] / l; } return vd;
  }
  /** 氷の塔（セラック）：氷河の割れた大きなかたまり。平らに割れた面・横の層・青い影・上に積もった雪 */
  function serac(seed, seg, ring) {
    const R = HR.rng(seed), H = 9, ph = R() * 9, lx = R() * 2.2 - 1.1, lz = R() * 1.6 - .8, cut = [...Array(7)].map((_, i) => { const a = (i + R() * .7) / 7 * 6.283; return [Math.cos(a), Math.sin(a), 2.0 + R() * 1.7, (R() - .25) * 1.5]; }), tp = R() * 6.28, sl = .5 + R() * .7;
    const pt = (i, j) => { const t = i / ring, a = j / seg * 6.283, c = Math.cos(a), s = Math.sin(a); let r = 9; for (const [x, z, d, k] of cut) { const q = c * x + s * z; if (q > .05) r = Math.min(r, (d * (1.12 - .34 * t) - k * t) / q); } r = Math.max(.5, r) * (1 + .05 * noise(a * 2.6 + ph, t * 12) + .035 * Math.sin(t * 46 + noise(a, ph) * 3)); const top = (H - 1.4) * (1 + .13 * noise(c * 1.3 + ph, s * 1.3)) + sl * r * Math.cos(a - tp) * .45, y = -3 + (top + 3) * t; return [c * r + lx * t * t, y, s * r + lz * t * t]; };
    return build(g => { const col = (i, j) => { const t = i / ring, l = .5 + .5 * Math.sin(t * 46 + j * .2), k = clamp(.48 + .46 * t + .10 * noise(t * 9, j * .7 + ph) + .05 * l, .3, 1); const cr = sm((.46 - t) / .5) * .5 + Math.max(0, .5 - Math.abs(t * 5 - 2 - noise(j / seg * 6, ph) * 2)) * .7, q = clamp(cr, 0, 1) * (1 - sm((t - .80) / .12)); return [lerp(.93, .38, q), lerp(.96, .64, q), lerp(1, .86, q)].map(x => x * clamp(.72 + .34 * t + .06 * l, .6, 1.04)); }; for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) { const q = (j + 1) % seg; g.quad(pt(i, q), pt(i, j), pt(i + 1, j), pt(i + 1, q), col(i, j), col(i + 1, j)); }
      const c = [0, 0, 0]; for (let j = 0; j < seg; j++) { const p = pt(ring, j); for (let k = 0; k < 3; k++) c[k] += p[k] / seg; } c[1] += .75; for (let j = 0; j < seg; j++) g.tri(pt(ring, (j + 1) % seg), pt(ring, j), c, SN2, SN2, SN); });
  }
  /** 雪から出た岩：割れた平らな面のかたまり。上に雪がのる（Detail の top） */
  function crag(seed, n) {
    const R = HR.rng(seed), cut = [...Array(11)].map(() => { const y = R() * 1.5 - .35, a = R() * 6.283, q = Math.hypot(1, y); return [Math.cos(a) / q, y / q, Math.sin(a) / q, .72 + R() * .5]; }), pt = (i, j) => { const e = i / n * Math.PI, a = j / (n * 2) * 6.283, d = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)]; let r = 1.5; for (const c of cut) { const q = d[0] * c[0] + d[1] * c[1] + d[2] * c[2]; if (q > .1) r = Math.min(r, c[3] / q); } r *= 1 + .05 * noise(d[0] * 5 + seed, d[2] * 5 + d[1] * 4); return [d[0] * r * 1.5, d[1] * r * 1.25 + .1, d[2] * r * 1.25]; };
    return build(g => { for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) { const k = (.30 + .10 * noise(i * .8 + seed, j * .6)) * (.8 + .35 * (1 - i / n)), c = [k, k * .97, k * .98]; g.quad(pt(i + 1, j + 1), pt(i + 1, j), pt(i, j), pt(i, j + 1), c, c); } });
  }
  // 葉は、面の向きを「外と上」へ寄せる（折り紙のような明暗の段をやわらげ、雪の厚みを見せる）
  const soft = vd => { const P = vd.positions, N = vd.normals; for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(P[i], P[i + 2]) || 1; let x = N[i], y = N[i + 1], z = N[i + 2]; if (y < 0) { x = -x; y = -y; z = -z; } x = x * .45 + P[i] / l * .55; y = y * .45 + .38; z = z * .45 + P[i + 2] / l * .55; const q = Math.hypot(x, y, z); N[i] = x / q; N[i + 1] = y / q; N[i + 2] = z / q; } return vd; };
  const mkMesh = (vd, mat, name) => { const m = new B.Mesh(name, sc); vd.applyToMesh(m); m.material = mat; m.setEnabled(false); m.isPickable = false; return m; };
  // 木は種類ごとに 1 つのメッシュ。見える分の行列だけを毎回つめ直して描く（形を共有した複製どうしは、同じ行列を使ってしまうため）
  const matOf = o => { const q = new B.Quaternion(), mt = new B.Matrix(); B.Quaternion.RotationYawPitchRollToRef(o.r, (o.r * 7 % 1 - .5) * .10, (o.r * 13 % 1 - .5) * .10, q); B.Matrix.ComposeToRef(new V3(o.sc, o.sc * (.9 + (o.r * 3 % 1) * .35), o.sc), q, new V3(o.x, o.y - .15, o.z), mt); return mt.asArray().slice(); };
  /** 木の影：木の形を、その時間の光の向きへ雪の上に寝かせた面。1 区画ぶんを 1 つにまとめる */
  function* treeShade(trees, mat) {
    const P = [], U = [], I = [], nr = mob ? 4 : 6; let cnt = 0; for (const o of trees) { if (o.outer || o.s < 30) continue; if (++cnt % 4 === 0) yield; const d = W.envAt(C.day(o.s))[1], h = Math.hypot(d[0], d[2]), px = -d[2] / h, pz = d[0] / h, y0 = C.H(o.x, o.z), i0 = P.length / 3, ice = o.k === 'ice', HH = (o.h || (ice ? 5 : 7.2)) * o.sc, wd = (o.k === 'serac' ? 3 : o.k === 'rock' ? 1.6 : ice ? 1.75 : 1.9) * o.sc, c = o.v * 2 % 4; let t = 0;
      for (let r = 0; r <= nr; r++) { const top = HH * r / nr; for (let q = 0; q < 14; q++) { const g = y0 + top + d[1] * t - C.H(o.x + d[0] * t, o.z + d[2] * t); if (g < .02) break; t += g / (Math.abs(d[1]) + .12) * .8; if (t * h > 26) { t = 26 / h; break; } } for (const e of [-1, 1]) { const x = o.x + d[0] * t + px * wd * e, z = o.z + d[2] * t + pz * wd * e; P.push(x, C.H(x, z) + .07, z); U.push((c + .5 + e * .5) / 4, r / nr); } }
      for (let r = 0; r < nr; r++) { const a = i0 + r * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
    if (!P.length) return null; const vd = new B.VertexData(), m = new B.Mesh('tsh', sc); vd.positions = P; vd.uvs = U; vd.indices = I; vd.normals = P.map((_, i) => i % 3 === 1 ? 1 : 0); vd.applyToMesh(m); m.material = mat; m.isPickable = false; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; m.setEnabled(false); return m;
  }
  let flora = [];
  function plant(mesh, cap) { const M = new Float32Array(cap * 16); mesh.thinInstanceSetBuffer('matrix', M, 16, false); mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.freezeWorldMatrix(); mesh.setEnabled(true); return { mesh, M, cap, n: 0 }; }
  let lastS = 0;
  function replant(s, far, nearD) {
    lastS = s; W.far = far;
    for (const f of flora) f.n = 0; const put = (f, m) => { if (f.n < f.cap) f.M.set(m, f.n++ * 16); };
    for (const q of tiles) { if (!q.trees) continue; if (q.s - s < -40 || q.s - s > far) continue; for (const o of q.trees) { const d = o.s - s; if (o.gone || d < -16 || d > far || (d > (mob ? 130 : 260) && o.odd && o.outer)) continue; put(!o.outer && d < nearD ? o.hi : o.lo, o.m); } }
    for (const f of flora) { f.mesh.setEnabled(f.n > 0); f.mesh.thinInstanceCount = f.n; f.mesh.thinInstanceBufferUpdated('matrix'); }
  }

  // ---------- 小物（箱や円柱を 1 つにまとめる） ----------
  const stdMat = (n, c, o = {}) => { const m = new B.StandardMaterial(n, sc); m.diffuseColor = new C3(...c); m.specularColor = new C3(...(o.spec || [.04, .04, .05])); m.specularPower = o.pow || 32; if (o.em) m.emissiveColor = new C3(...o.em); if (o.nofog) m.fogEnabled = false; return m; };
  const canvasTex = (w, h, f) => { const t = new B.DynamicTexture('t', { width: w, height: h }, sc, true), c = t.getContext(); f(c, w, h); t.update(true); t.anisotropicFilteringLevel = 8; return t; }; W.canvasTex = canvasTex;
  const GOTH = '"HR UI","Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif';
  const box = (w, h, d, x, y, z, m, ry = 0, par) => { const b = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, sc); b.position.set(x, y, z); b.rotation.y = ry; b.material = m; if (par) b.parent = par; b.isPickable = false; return b; };
  const cyl = (a, b, r, m, tes = 8) => { const A = v(a), Bq = v(b), d = Bq.subtract(A), c = B.MeshBuilder.CreateCylinder('c', { height: d.length(), diameter: r * 2, tessellation: tes }, sc); c.position = A.add(Bq).scale(.5); c.rotationQuaternion = B.Quaternion.FromUnitVectorsToRef(V3.Up(), d.normalizeToNew(), new B.Quaternion()); c.material = m; c.isPickable = false; return c; }; const v = a => new V3(a[0], a[1], a[2]);
  const merge = (list, name) => { const by = new Map(); list.forEach(m => { const k = m.material; (by.get(k) || by.set(k, []).get(k)).push(m); }); return [...by].map(([k, a]) => { const m = a.length > 1 ? B.Mesh.MergeMeshes(a, true, true) : a[0]; m.name = name; m.material = k; m.isPickable = false; m.freezeWorldMatrix(); return m; }); };
  let props = [], keep = true; const reg = (ms, s, far = 520) => ms.forEach(m => props.push({ m, s, far, keep }));   // keep＝コースを変えても残す物（施設とドライブイン）
  const glowT = () => canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  function glow(x, y, z, size, col, a = 1) { const p = B.MeshBuilder.CreatePlane('glow', { size }, sc); p.position.set(x, y, z); p.billboardMode = 7; const m = new B.StandardMaterial('glow', sc); m.disableLighting = true; m.emissiveColor = new C3(...col); m.opacityTexture = W.glowTex; m.alphaMode = B.Constants.ALPHA_ADD; m.alpha = a; m.backFaceCulling = false; m.disableDepthWrite = true; p.material = m; p.isPickable = false; return p; } W.glow = glow;

  function rail(M, r) {   // 板の底は a から b の線を通る。どの部品もこの線より上に出さない（出ると板がめりこむ）
    const a = r.a, b = r.b, ms = []; const dn = (p, d) => [p[0], p[1] - d, p[2]], mid = t => a.map((x, i) => lerp(x, b[i], t));
      if (r.k === 'log') { ms.push(cyl(dn(a, .26), dn(b, .26), .24, M.bark, 20)); ms.push(cyl(dn(a, .17), dn(b, .17), .17, M.snowy, 24)); for (const t of [.12, .5, .88]) { const p = mid(t); ms.push(cyl([p[0] - .5, p[1] - r.h - .5, p[2]], [p[0] + .1, p[1] - .3, p[2]], .10, M.bark)); ms.push(cyl([p[0] + .5, p[1] - r.h - .5, p[2]], [p[0] - .1, p[1] - .3, p[2]], .10, M.bark)); } }
      else if (r.k === 'box') { const n = 12; for (let i = 0; i < n; i++) { const p = mid((i + .5) / n), q = box(1.5, .5, r.len / n + .03, p[0], p[1] - .25, p[2], M.boxm); q.rotation.x = Math.asin(r.d[1]); ms.push(q); } for (const x of [-.75, .75]) ms.push(cyl([a[0] + x, a[1] - .035, a[2]], [b[0] + x, b[1] - .035, b[2]], .035, M.steel)); }
      else { const R = r.k === 'pipe' ? .21 : .055; ms.push(cyl(dn(a, R), dn(b, R), R, r.k === 'pipe' ? M.pipe : M.rail, 14)); if (r.k === 'pipe') for (const t of [0, .25, .5, .75, 1]) { const p = mid(t), e = .05; ms.push(cyl([p[0] - r.d[0] * e, p[1] - R * 1.22 - r.d[1] * e, p[2] - r.d[2] * e], [p[0] + r.d[0] * e, p[1] - R * 1.22 + r.d[1] * e, p[2] + r.d[2] * e], R * 1.22, M.steel, 14)); } for (const t of [.06, .35, .65, .94]) { const p = mid(t); ms.push(cyl([p[0], p[1] - r.h - .8, p[2]], [p[0], p[1] - R * 1.5, p[2]], .05, M.steel)); } }
      reg(merge(ms, 'rail'), r.s0, 420); }

  function* lift(M, sA, sB) {         // 廃リフト：柱・ロープ・止まったままのいす
    const top = []; for (let s = sA; s <= sB; s += 75) { yield; const u = -30, p = C.pos(s, u), y = p[1]; const ms = [cyl([p[0], y - 1, p[2]], [p[0], y + 10, p[2]], .22, M.steel, 10), box(4.6, .3, .3, p[0], y + 10, p[2], M.steel), box(.5, .35, 1.8, p[0] - 2.1, y + 9.7, p[2], M.dark), box(.5, .35, 1.8, p[0] + 2.1, y + 9.7, p[2], M.dark), box(4.4, .14, .36, p[0], y + 10.2, p[2], M.snowy)]; reg(merge(ms, 'lift'), s, 600); top.push([p[0], y + 9.9, p[2]]); }
    for (const x of [-2.1, 2.1]) for (let i = 0; i < top.length - 1; i++) { yield; const a = top[i], b = top[i + 1], ps = []; for (let k = 0; k <= 10; k++) { const t = k / 10; ps.push(new V3(lerp(a[0], b[0], t) + x, lerp(a[1], b[1], t) - 3.2 * t * (1 - t), lerp(a[2], b[2], t))); } const c = B.MeshBuilder.CreateTube('rope', { path: ps, radius: .03, tessellation: 5 }, sc); c.material = M.dark; reg([c], sA + i * 75, 600);
      for (const t of [.25, .6, .9]) { const q = ps[Math.round(t * 10)], sw = Math.sin(i * 3 + t * 9) * .16; const ms = [cyl([q.x, q.y, q.z], [q.x + sw, q.y - 1.9, q.z], .025, M.steel, 6), box(1.0, .05, .42, q.x + sw, q.y - 1.95, q.z, M.chair), box(1.0, .5, .05, q.x + sw, q.y - 1.65, q.z + .22, M.chair), box(.96, .09, .40, q.x + sw, q.y - 1.88, q.z, M.snowy)]; reg(merge(ms, 'chair'), sA + i * 75, 260); } }
    // ナイター照明
    for (let s = sA + 25, i = 0; s < sB - 10; s += 80, i++) { yield; const u = i % 2 ? 25 : -24.5, p = C.pos(s, u); const ms = [cyl([p[0], p[1] - 1, p[2]], [p[0], p[1] + 9.5, p[2]], .13, M.steel), box(1.7, .55, .3, p[0] - Math.sign(u) * .5, p[1] + 9.4, p[2], M.dark), box(1.5, .4, .1, p[0] - Math.sign(u) * .5, p[1] + 9.35, p[2] + .2, M.lampOn)]; reg(merge(ms, 'lamp'), s, 700); const g = glow(p[0] - Math.sign(u) * .5, p[1] + 9.35, p[2] + .5, 9, [1, .86, .62], .8); reg([g], s, 700); W.lamps.push({ g, s, p: [p[0] - Math.sign(u) * 6, p[1] + 7.5, p[2] - 4], bad: i === 3 || i === 5 }); }
  }
  function sign(s, u, w, h, txt, M, o = {}) { const p = C.pos(s, u), t = canvasTex(512, Math.round(512 * h / w), (c, W0, H0) => { c.fillStyle = o.bg || '#e9e4d2'; c.fillRect(0, 0, W0, H0); c.strokeStyle = o.bd || '#b3231d'; c.lineWidth = 16; c.strokeRect(12, 12, W0 - 24, H0 - 24); c.fillStyle = o.fg || '#a81f1a'; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = txt.length; txt.map(HR.t).forEach((l, i) => { let f = H0 / (n + .8); c.font = `900 ${f}px ${GOTH}`; while (c.measureText(l).width > W0 - 70) c.font = `900 ${f -= 3}px ${GOTH}`; c.fillText(l, W0 / 2, H0 * (i + .5 + .4) / (n + .8)); }); for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(70,45,30,${Math.random() * .16})`; c.fillRect(Math.random() * W0, Math.random() * H0, Math.random() * 40, 3 + Math.random() * 16); } });
    const m = new B.StandardMaterial('sign', sc); m.diffuseTexture = t; m.specularColor = new C3(.03, .03, .03); m.emissiveColor = new C3(.05, .05, .06); const pl = B.MeshBuilder.CreatePlane('sign', { width: w, height: h, sideOrientation: 2 }, sc); pl.position.set(p[0], p[1] + 1.2 + h / 2, p[2]); pl.rotation.y = o.ry || 0; pl.rotation.z = (s % 7 - 3) * .012; pl.material = m; const ms = merge([cyl([p[0] - w * .38, p[1] - .5, p[2] - .06], [p[0] - w * .38, p[1] + 1.2 + h, p[2] - .06], .05, M.bark), cyl([p[0] + w * .38, p[1] - .5, p[2] - .06], [p[0] + w * .38, p[1] + 1.2 + h, p[2] - .06], .05, M.bark), box(w + .1, .09, .16, p[0], p[1] + 1.25 + h, p[2], M.snowy)], 'signp'); reg([pl, ...ms], s, 260); }

  function facility() {     // 研究所の名前の看板（建物そのものは W.exit）
    const p = C.pos(0, 0), y = p[1], z = 5.5;
    let paint; const nt = canvasTex(1024, 160, paint = (c) => { c.clearRect(0, 0, 1024, 160); c.fillStyle = '#c9d2d8'; c.font = `900 120px ${GOTH}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(HR.t('ネリテック研究所'), 512, 84); }), nm = new B.StandardMaterial('nt', sc); nm.diffuseTexture = nt; nt.hasAlpha = true; nm.useAlphaFromDiffuseTexture = true; const np = B.MeshBuilder.CreatePlane('nt', { width: 9, height: 1.4, sideOrientation: 2 }, sc); np.position.set(p[0] - 12, y + 7.1, z - .1); np.rotation.y = Math.PI; np.material = nm; reg([np], 0, 200); W.relabel = () => { paint(nt.getContext()); nt.update(); };
  }

  /** スタートの非常口。形と光は Blender で作って絵に焼きこんである（dev/blender/exit.py）。pool＝扉と灯が雪に落とす光で、雪の形に合わせて足し算でのせる */
  W.exit = c => { keep = true; const p = C.pos(0, 0), root = new B.TransformNode('exit', sc); root.position.set(p[0], p[1], 5.5); c.addAllToScene(); c.rootNodes.forEach(o => o.parent = root); const ms = root.getChildMeshes().filter(m => m.getTotalVertices());
    ms.forEach(m => { const k = m.material; k.unlit = true; m.isPickable = false; m.computeWorldMatrix(true); if (!/pool/.test(m.name)) { m.freezeWorldMatrix(); return; }
      const v = m.getVerticesData('position'), w = m.getWorldMatrix(), iv = w.clone().invert(), a = new V3(), b = new V3(); for (let i = 0; i < v.length; i += 3) { V3.TransformCoordinatesFromFloatsToRef(v[i], v[i + 1], v[i + 2], w, a); a.y = C.H(a.x, a.z) + .02; V3.TransformCoordinatesToRef(a, iv, b); v[i] = b.x; v[i + 1] = b.y; v[i + 2] = b.z; } m.setVerticesData('position', v); m.freezeWorldMatrix(); k.albedoColor = new C3(.9, .9, .9); k.alphaMode = B.Constants.ALPHA_ADD; k.transparencyMode = 2; k.alpha = .999; k.disableDepthWrite = true; k.zOffset = -2; k.fogEnabled = false; k.backFaceCulling = false; });
    reg(ms, 0, 260); keep = false; };

  // ふもとのドライブイン。形と光は Blender で作って絵に焼きこんである（dev/blender/drivein.py）。原点は駐車場の手前のふち
  const LOT = L - 60; W.fans = []; W.steam = []; const lotP = (x, y, h) => [x, C.base(LOT) + h - y * .015, -LOT - y];
  W.drivein = (c, fc) => { keep = true;
    const root = new B.TransformNode('drivein', sc), p = lotP(0, 0, .03); root.position.set(...p); root.rotation.x = -.015; c.addAllToScene(); c.rootNodes.forEach(o => o.parent = root); const ms = root.getChildMeshes().filter(m => m.getTotalVertices());
    ms.forEach(m => { const k = m.material; k.unlit = true; const sg = /sign/.test(m.name), g = sg ? 1.25 : 1.62; k.albedoColor = new C3(g, g, g); k.backFaceCulling = !/cars/.test(m.name); if (sg) k.zOffset = -1; m.isPickable = false; m.freezeWorldMatrix(); m.receiveShadows = false; }); reg(ms, LOT + 25, 1100); W.lotMs = ms;   // 光のもや（板の絵）は置かない。壁や車を通り抜けて明るく見えるため
    // 出むかえの客。姿勢は形の変化（モーフ）で動かす
    fc.addAllToScene(); const src = fc.meshes.filter(m => m.morphTargetManager); fc.rootNodes.forEach(o => o.setEnabled(true));
    [[0, -9.0, 19.0, .15], [1, -6.6, 18.2, -.05], [2, -1.6, 18.6, .10], [3, 1.0, 17.6, -.2]].forEach(([i, x, y, ry], q) => { const m = src[i]; if (!m) return; const n = new B.TransformNode('fan', sc), P = lotP(x, y, .02); n.position.set(...P); n.rotation.y = ry; m.parent = n; m.position.set(0, 0, 0); m.rotationQuaternion = null; m.rotation.set(0, 0, 0); m.scaling.set(1, 1, 1); const k = m.material; k.environmentIntensity = 0; k.directIntensity = 2; k.emissiveTexture = k.albedoTexture; k.emissiveColor.set(.30, .27, .26); m.isPickable = false; reg([m], LOT + 15, 420); W.fans.push({ n, y: P[1], m: m.morphTargetManager, ph: q * 1.7 }); });
    // 自分が流されてきた雪の山（ちくわ君がささっている）
    const heap = new B.Mesh('heap', sc), hv = B.VertexData.CreateSphere({ diameter: 2, segments: 14 }); for (let i = 0; i < hv.positions.length; i += 3) { const a = hv.positions, k = 1 + .28 * noise(a[i] * 1.8 + 5, a[i + 2] * 1.8 + a[i + 1]) + .10 * noise(a[i] * 5, a[i + 2] * 5); a[i] *= 2.1 * k; a[i + 1] *= 1.05 * k; a[i + 2] *= 1.7 * k; } B.VertexData.ComputeNormals(hv.positions, hv.indices, hv.normals); let up = 0; for (let i = 0; i < hv.positions.length; i += 3) up += hv.normals[i + 1] * hv.positions[i + 1]; if (up < 0) hv.normals = hv.normals.map(x => -x); hv.applyToMesh(heap); heap.material = W.heapM; W.heapP = lotP(-10.5, -9.0, 0); heap.position.set(...W.heapP); reg([heap], LOT, 420);
    keep = false; for (const p of props) if (p.s >= LOT) p.lot = 1; lotY = C.base(LOT); lotIn = [root, ...props.filter(p => p.lot && !p.m.parent).map(p => p.m)]; W.lot(lotY);
  };
  // コースごとに標高差が違うので、ドライブインを丸ごと上げ下げする。y＝駐車場の高さ、null なら出さない
  let lotY = 0, lotIn = null, lotOn = true; W.lot = y => { lotOn = y !== null; cur = -99; if (!lotIn || !lotOn) return; const d = y - lotY; lotY = y; if (!d) return; lotIn.forEach(n => n.position.y += d); W.fans.forEach(f => { f.y += d; f.n.position.y += d; }); W.steam.forEach(p => p[1] += d); W.heapP[1] += d; for (const p of props) if (p.lot) { p.m.computeWorldMatrix(true); if (p.m.isWorldMatrixFrozen) p.m.freezeWorldMatrix(); } };


  // ---------- 空と山 ----------
  function sky() {
    B.Effect.ShadersStore.hrskyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 d;void main(){d=position;gl_Position=worldViewProjection*vec4(position,1.);}';
    B.Effect.ShadersStore.hrskyFragmentShader = 'precision highp float;varying vec3 d;uniform vec3 top,mid,hor,sun;uniform float dawn,time;' + HASH + `void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(hor,mid,smoothstep(-.02,.20,y));c=mix(c,top,smoothstep(.12,.65,y));
      vec2 g=vec2(atan(n.x,-n.z)*90.,asin(clamp(y,-1.,1.))*90.);vec2 q=floor(g);vec2 f=fract(g)-.5;float h=h21(q);float st=step(.965,h)*smoothstep(.22,.0,length(f-(vec2(fract(h*77.),fract(h*191.))-.5)*.5))*(.6+.4*sin(time*2.+h*90.));c+=st*(1.-dawn)*smoothstep(.02,.25,y)*vec3(.9,.95,1.)*(.35+h*.0+fract(h*33.)*.9);
      vec3 md=normalize(vec3(.50,.50,-.62));float m=dot(n,md);float disc=smoothstep(.99925,.99945,m);float cr=fbm(n.xy*60.)*.35;c+=(1.-dawn)*(disc*vec3(.95,.97,1.)*(1.05-cr)+vec3(.35,.45,.7)*pow(max(m,0.),220.)*.55+vec3(.2,.28,.5)*pow(max(m,0.),18.)*.16);
      float s=max(dot(n,-sun),0.);c+=dawn*(vec3(1.,.62,.30)*pow(s,6.)*.42+vec3(1.,.80,.5)*(pow(s,40.)*.22+pow(s,220.)*.22));
      float cl=fbm(vec2(atan(n.x,-n.z)*3.2+time*.004,y*13.))*smoothstep(.0,.10,y)*(1.-smoothstep(.22,.55,y));cl=smoothstep(.40,.72,cl);c=mix(c,mix(vec3(.05,.075,.14),vec3(1.,.55,.38)*(.55+.6*pow(s,2.)),dawn),cl*.55);c+=dawn*vec3(1.,.80,.52)*(pow(s,420.)*.45+pow(s,60.)*.12);{vec3 o=max(c-.58,0.);c=mix(c,min(c,.58)+vec3(.165,.14,.10)*(1.-exp(-o/.42)),dawn);c+=dawn*vec3(1.,.86,.62)*smoothstep(.99955,.99977,s)*.9;}c+=(h21(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}`;
    const m = new B.ShaderMaterial('sky', sc, { vertex: 'hrsky', fragment: 'hrsky' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'top', 'mid', 'hor', 'sun', 'dawn', 'time'] }); m.backFaceCulling = false; m.disableDepthWrite = true; const s = B.MeshBuilder.CreateSphere('sky', { diameter: 5200, segments: 24 }, sc); s.material = m; s.infiniteDistance = true; s.isPickable = false; s.renderingGroupId = 0; s.alphaIndex = -1; W.sky = s; W.skyM = m; s.applyFog = false;
    // 遠くの山なみ（近い・遠いの 2 重）
    B.Effect.ShadersStore.hrmtVertexShader = 'precision highp float;attribute vec3 position;attribute vec3 normal;uniform mat4 world,viewProjection;varying vec3 n;varying vec3 l;void main(){n=normal;l=position;gl_Position=viewProjection*world*vec4(position,1.);}';
    B.Effect.ShadersStore.hrmtFragmentShader = 'precision highp float;varying vec3 n;varying vec3 l;uniform vec3 sun,sunc,amb,haze;uniform float hz;' + HASH + `uniform float sea,time;uniform vec2 off;vec3 cloud(vec3 d,vec3 hz,vec3 lit){float y=max(.012,-d.y);vec2 q=d.xz/y*.55+off;float f=fbm(q+vec2(time*.006,0.)),g=fbm(q*2.3+f*1.6+4.);float h=smoothstep(.25,.78,f*.62+g*.45);vec3 c=mix(hz*.62,hz*1.02+lit,h);return mix(hz,c,smoothstep(.015,.10,-d.y));}float rg(vec2 p){float a=.55,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(2.*ns(p)-1.));p=p*2.07+11.3;a*=.48;}return s;}void main(){vec3 N=normalize(n);vec2 p=vec2(atan(l.x,-l.z)*34.,l.y*.021);p.x+=l.y*.006;float e=.10,r0=rg(p);vec2 gd=vec2(rg(p+vec2(e,0.))-r0,rg(p+vec2(0.,e))-r0)/e;vec3 tx=normalize(vec3(-l.z,0.,l.x));float f=fbm(p*2.3+3.);N=normalize(N-tx*gd.x*.62-vec3(0.,1.,0.)*gd.y*.42);float sn=smoothstep(.10,.34,N.y+(f-.5)*.55+(r0-.6)*.35);vec3 a=mix(vec3(.10,.115,.15),vec3(.88,.92,1.),sn);float d=max(0.,dot(N,-sun));vec3 c=a*(sunc*d+amb);float k=clamp(hz+(1.-smoothstep(-60.,330.,l.y))*.75,0.,1.);vec3 hc=sea>0.&&l.y<60.?mix(haze,cloud(normalize(l),haze,sunc*.16+amb*.16),sea*smoothstep(40.,-60.,l.y)):haze;gl_FragColor=vec4(mix(c,hc,k),1.);}`;
    W.mts = []; [[1500, 250, .30, 3], [2150, 470, .52, 11]].forEach(([R, H, hz, seed]) => { const n = mob ? 300 : 440, rr = 14, P = [], I = [], N = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); let e = 0, amp = 1, fr = 2.2; for (let o = 0; o < 5; o++) { e += amp * (1 - Math.abs(noise(ca * fr * 2 + seed * 7, sa * fr * 2 + o * 13))); amp *= .5; fr *= 2.1; } e = Math.pow(e / 1.94, 2.6) * 1.35; const front = sa < 0 ? Math.pow(-sa, 6) : 0; e *= 1 - front * .45; for (let j = 0; j <= rr; j++) { const t = j / rr, r = R + (1 - t) * -420, y = j ? -170 + (H * e + 170) * Math.pow(t, 1.25) + noise(i * .55, j * 1.7 + seed) * 46 * t * (1 - t) * 2 : -1300; P.push(ca * r, y, sa * r); } } for (let i = 0; i < n; i++) for (let j = 0; j < rr; j++) { const a = i * (rr + 1) + j, b = a + rr + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } const bot = P.length / 3; P.push(0, -1300, 0); for (let i = 0; i < n; i++) I.push(bot, i * (rr + 1), (i + 1) * (rr + 1));   /* 底をふさぐ（尾根から真下を見ても、丸い切れ目を見せない） */ B.VertexData.ComputeNormals(P, I, N); let up = 0; for (let i = 1; i < N.length; i += 3) up += N[i]; if (up < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.indices = I; const me = new B.Mesh('mt', sc); vd.applyToMesh(me); const mm = new B.ShaderMaterial('mt', sc, { vertex: 'hrmt', fragment: 'hrmt' }, { attributes: ['position', 'normal'], uniforms: ['world', 'viewProjection', 'sun', 'sunc', 'amb', 'haze', 'hz', 'sea', 'time', 'off'] }); mm.setFloat('hz', hz); mm.backFaceCulling = false; me.material = mm; me.isPickable = false; me.alwaysSelectAsActiveMesh = true; W.mts.push(me); });
  }

  // ---------- 組み立て ----------
  W.init = async (scene, prog) => {
    sc = scene; W.glowTex = glowT(); W.glowTex.hasAlpha = true; 
    sc.fogMode = B.Scene.FOGMODE_EXP2; const sun = W.sun = new B.DirectionalLight('sun', new V3(-.5, -.6, .3), sc), hemi = W.hemi = new B.HemisphericLight('hemi', new V3(0, 1, 0), sc); sun.autoUpdateExtends = false; hemi.specular = C3.Black(); W.pt = new B.PointLight('lamp', new V3(0, 0, 0), sc); W.pt.range = 42; W.pt.intensity = 0; W.pt.specular = C3.Black();
    { const T = (u, o = {}) => new Promise(ok => { const t = new B.Texture('assets/tex/' + u + '?v=' + encodeURIComponent(HR.VERSION), sc, false, true, B.Texture.TRILINEAR_SAMPLINGMODE, () => ok(t), () => ok(t)); t.anisotropicFilteringLevel = mob ? 4 : 8; Object.assign(t, o); }); const cl = { wrapU: 0, wrapV: 0 }; [W.tex.snow, W.tex.br, W.tex.tr, W.fir] = await Promise.all([T('snow.jpg'), T('fir_b.webp', cl), T('fir_t.webp', cl), fetch('assets/tex/fir.json?v=' + encodeURIComponent(HR.VERSION)).then(r => r.json())]); }
    const snow = W.snowM = new B.StandardMaterial('snow', sc); snow.specularColor = new C3(.10, .10, .12); snow.specularPower = 24; snow.maxSimultaneousLights = 3; W.plug = new Snow(snow);
    const M = W.M = { bark: stdMat('bark', [.17, .115, .085]), snowy: stdMat('snowy', [.86, .90, .97]), steel: stdMat('steel', [.32, .35, .38], { spec: [.4, .4, .42], pow: 40 }), rail: stdMat('rail', [.78, .30, .06], { spec: [.6, .5, .4], pow: 60 }), pipe: stdMat('pipe', [.10, .34, .44], { spec: [.5, .55, .6], pow: 60 }), dark: stdMat('dark', [.05, .055, .065]), boxm: stdMat('boxm', [.10, .30, .55], { spec: [.4, .4, .4], pow: 50 }), chair: stdMat('chair', [.45, .10, .08]), lampOn: stdMat('lampOn', [1, .9, .7], { em: [1, .85, .6] }), conc: stdMat('conc', [.46, .47, .48]), conc2: stdMat('conc2', [.26, .27, .29]), glass: stdMat('glass', [.03, .05, .07], { spec: [.6, .6, .7], pow: 90 }), rock: stdMat('rock', [.88, .89, .93], { em: [.014, .018, .030] }), icicle: stdMat('icicle', [.55, .70, .86], { spec: [.8, .85, .9], pow: 90, em: [.05, .08, .12] }), doorm: stdMat('doorm', [.35, .40, .38]), wood: stdMat('wood', [.30, .17, .09]), wood2: stdMat('wood2', [.20, .11, .06]), roof: stdMat('roof', [.13, .13, .15]), red: stdMat('red', [.50, .07, .04]), skin: stdMat('skin', [.72, .50, .38]), coat: [[.12, .16, .28], [.38, .10, .08], [.20, .22, .20], [.45, .34, .12], [.10, .10, .12], [.30, .16, .28]].map((c, i) => stdMat('coat' + i, c, { em: [.10, .07, .05] })) };
    for (const k in M) { if (/lampOn|skin|coat/.test(k)) continue; const o = { conc: [.35, .55, .45, .9], conc2: [.30, .55, .55, .9], roof: [.4, .5, .4, 1], snowy: [.8, 1, .25], wood: [1.1, .8, .9, .7], wood2: [1.1, .8, .9, .7], bark: [1.4, 1, 1, .5], glass: [.3, .08, .2], rock: [.30, .55, .45, .6], icicle: [.8, .3, .2] }[k] || [1.1, .35, .55, .6]; new Detail(M[k], { s: o[0], n: o[1], c: o[2], top: o[3] }); }
    W.heapM = stdMat('heap', [.80, .82, .86], { em: [.30, .29, .32] }); W.heapM.backFaceCulling = false; M.rock.backFaceCulling = false;
    const treeM = W.treeM = new B.StandardMaterial('tree', sc); treeM.diffuseTexture = W.tex.br; treeM.diffuseTexture.hasAlpha = true; treeM.useAlphaFromDiffuseTexture = true; treeM.transparencyMode = 1; treeM.alphaCutOff = .36; treeM.specularColor = new C3(.02, .02, .03); treeM.backFaceCulling = false; treeM.twoSidedLighting = false; treeM.maxSimultaneousLights = 2; const farM = W.farM = treeM.clone('treeFar'); farM.diffuseTexture = W.tex.tr; W.tex.tr.hasAlpha = true; farM.alphaCutOff = .40; farM.transparencyMode = 1; farM.backFaceCulling = false; const shM = W.shM = new B.StandardMaterial('tsh', sc); shM.disableLighting = true; shM.diffuseColor = C3.Black(); shM.specularColor = C3.Black(); shM.emissiveColor = new C3(.035, .055, .13); shM.opacityTexture = W.tex.tr; shM.alpha = .50; shM.backFaceCulling = false; shM.disableDepthWrite = true; shM.zOffset = -2;
    sky(); await prog(.1);
    const proto = { firH: [0, 1].map(i => mkMesh(firHi(i), treeM, 'firH')), firL: [0, 1].map(i => mkMesh(firLo(i), farM, 'firL')), iceH: [mkMesh(ice(5, 26, 30), W.snowIce = (() => { const m = new B.StandardMaterial('ice', sc); m.maxSimultaneousLights = 2; m.specularColor = new C3(.12, .12, .15); new Detail(m, { s: .9, n: 1.5, c: .5 }); return m; })(), 'iceH')] }; proto.iceL = [mkMesh(ice(5, 14, 15), W.snowIce, 'iceL')];
    { const sm0 = stdMat('serac', [.96, .98, 1], { spec: [.45, .5, .55], pow: 70, em: [.03, .055, .085] }), cm = stdMat('crag', [.92, .92, .95], { em: [.012, .015, .024] }); new Detail(sm0, { s: .22, n: .45, c: .16, top: 1 }); new Detail(cm, { s: .7, n: .8, c: .5, top: .95 }); W.seracM = sm0; for (const [k, n, r] of [['H', 26, 16], ['L', 13, 5]]) proto['serac' + k] = [3, 8, 14].map(q => mkMesh(serac(q, n, r), sm0, 'serac' + k)); for (const [k, n] of [['H', 9], ['L', 5]]) proto['rock' + k] = [2, 6, 12].map(q => mkMesh(crag(q, n), cm, 'rock' + k)); } for (const k in proto) proto[k] = proto[k].map(m => { const f = plant(m, /H$/.test(k) ? 260 : 1400); flora.push(f); return f; });
    W.proto = proto; facility(); for (const q of [[-10, 36, 4.8], [5.2, 35, 5.4], [10, 31.5, 2.0]]) W.steam.push(lotP(...q)); keep = false;
    await prog(.15);
  };

  // ---------- コースごとに作りなおす物 ----------
  function man(M, o) { const n = new B.TransformNode('sm', sc); n.position.set(o.x, o.y, o.z); const s = (d, y) => { const b = B.MeshBuilder.CreateSphere('sm', { diameter: d, segments: 10 }, sc); b.parent = n; b.position.y = y; b.material = M.snowy; return b; }; s(1.15, .45); s(.78, 1.22); for (const q of [-1, 1]) { const e = B.MeshBuilder.CreateSphere('e', { diameter: .09, segments: 6 }, sc); e.parent = n; e.position.set(q * .14, 1.32, .35); e.material = M.dark; } const h = B.MeshBuilder.CreateCylinder('h', { height: .34, diameterTop: .34, diameterBottom: .46, tessellation: 12 }, sc); h.parent = n; h.position.y = 1.68; h.material = M.chair; reg(n.getChildMeshes(), o.s, 200); W.men.push({ o, n }); }
  /** ふちの目印：ジャンプ台の旗と、崖の赤い旗 */
  function edge(M, f) { const us = f.nat ? [] : f.cliff ? [-1, 1].map(q => q * (C.w(f.s) + .4)) : f.t === 'kick' ? [-1, 1].map(q => f.u + q * (f.w + 1.1)) : []; for (const u of us) { const q = Math.sign(u - f.u), p = C.pos(f.s - .5, u), h = f.big ? 4 : f.cliff ? 3 : 1.7, w = f.big ? 1.3 : f.cliff ? 1 : .5; reg(merge([cyl([p[0], p[1] - .4, p[2]], [p[0], p[1] + h, p[2]], .035, M.dark), box(w, w * .62, .03, p[0] + q * w * .55, p[1] + h - w * .38, p[2], M.chair)], 'flag'), f.s, f.cliff ? 480 : 330); } }
  /** 崖の岩はだ：雪の段の前に、地層のある岩の面とつららを立てる */
  function* rock(M, f) {
    const wd = C.w(f.s) + (f.nat ? 62 : 34), nu = mob ? 60 : 120, nv = Math.round(clamp(f.h * (mob ? .9 : 1.5), 12, 48)), P = [], K = [], I = [], x0 = C.cx(f.s), fr = v => v - Math.floor(v);
    // 地層の段（棚に雪がのる）・縦の割れ目・こまかなでこぼこ
    const off = (u, y, t, hh) => { const q = (y * .21 + noise(u / 24 + f.s, 2) * 1.7 + noise(u / 7, y / 9 + 4) * .75 + noise(u / 2.2, y / 3) * .16), st = Math.floor(q) + sm((fr(q) - .72) / .28), top = (t < 1 ? 1 : 0), cr = 1 - Math.abs(noise(u / 3.4 + f.s * .7, y / 16)) * 2.4, n1 = noise(u / 6.5 + f.s, y / 7); return { o: top * (.10 + ((noise(u / 9, f.s) * .5 + .5) * 1.6 + n1 * 1.1 + noise(u / 1.6, y / 1.3) * .28 + 1.1) * Math.min(1, (1 - t) * 6) - Math.max(0, cr) * .7 * Math.min(1, (1 - t) * 6)) - st * .62, cr: Math.max(0, cr), sh: sm((fr(q) - .80) / .10), st }; };
    for (let j = 0; j <= nv; j++) { yield; for (let i = 0; i <= nu; i++) { const u = (i / nu * 2 - 1) * wd, t = j / nv, top = C.hs(f.s - .03, u), bot = C.hs(f.s + .3, u) - 1.2, y = lerp(bot, top - .05, t), hh = Math.max(.1, top - bot), a = off(u, y, t, hh), b = off(u, top - .05, 1, hh), o = Math.max(.05, (a.o - b.o) * clamp(hh / 5, 0, 1)); P.push(x0 + u, y, -(f.s + .02 + o)); const k = (.46 + .16 * noise(u / 13, y / 5 + f.s) + .08 * noise(u / 2, y)) * (1 - a.cr * .55), sn = a.sh * clamp(.30 + noise(u / 6, y / 4 + 9) * 2.2, 0, 1) * .85 + sm((t - .93) / .07); { const q = Math.min(1, sn), c = f.ice ? [.34 + k * .55, .58 + k * .55, .78 + k * .5] : [k * .96, k, k * 1.12]; K.push(lerp(c[0], .95, q), lerp(c[1], .98, q), lerp(c[2], 1, q), 1); } } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } const N = []; B.VertexData.ComputeNormals(P, I, N); let z = 0; for (let i = 2; i < N.length; i += 3) z += N[i]; if (z > 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; const vd = new B.VertexData(), m = new B.Mesh('rock', sc); vd.positions = P; vd.normals = N; vd.colors = K; vd.indices = I; vd.applyToMesh(m); m.material = M.rock; m.isPickable = false; m.freezeWorldMatrix(); reg([m], f.s, 480); yield;
    const R = HR.rng(f.s | 0), ms = []; for (let i = 0; i < (mob ? 20 : 44); i++) { const u = (R() * 2 - 1) * (C.w(f.s) + 12), h = .7 + R() * R() * 3.6, c = B.MeshBuilder.CreateCylinder('ic', { height: h, diameterTop: .10 + h * .07, diameterBottom: .01, tessellation: 6 }, sc); c.position.set(x0 + u, C.hs(f.s - .03, u) - h / 2 - .02, -(f.s + .16 + R() * .15)); c.material = M.icicle; ms.push(c); } reg(merge(ms, 'icicle'), f.s, 260);
  }
  let jobs = [], job = null; const seen = new Set();
  const enqueue = (s, f) => { let i = jobs.length; while (i > 0 && jobs[i - 1].s > s) i--; jobs.splice(i, 0, { s, f }); };
  let nextT = 0; const lastT = () => C.L < 1e9 ? Math.ceil((C.def.park ? 2560 : C.L + 160) / TL) : Math.floor(C.ready / TL);
  function* tile(i) {
    const s0 = i * TL, P = W.proto, t = { i, s: s0 + TL / 2, trees: [] }; for (let k = Math.floor(s0 / 10); k < (s0 + TL) / 10; k++) for (const o of C.treeBy[k] || []) t.trees.push(o); t.hi = yield* tileMesh(s0, 0, W.snowM); t.lo = yield* tileMesh(s0, 1, W.snowM);
    t.trees.forEach((o, z) => { o.m = matOf(o); o.outer = Math.abs(o.u) >= C.w(Math.max(0, o.s)) + 13; o.odd = z % 2; const v = z % P[o.k + 'H'].length; o.v = v; o.hi = P[o.k + 'H'][v]; o.lo = P[o.k + 'L'][v % P[o.k + 'L'].length]; }); yield; t.sh = yield* treeShade(t.trees, W.shM); tiles.push(t); cur = -99;
  }
  /** course.js が足した物を、作る仕事の列へ入れる */
  function sync() {
    const M = W.M; for (; nextT < lastT(); nextT++) { const i = nextT; enqueue(i * TL, () => tile(i)); }
    for (const q of C.news.splice(0)) enqueue(q.s, { rail: function* () { rail(M, q.r); }, man: function* () { man(M, q.o); }, sign: function* () { sign(...q.a.slice(0, 5), M, q.a[5]); }, edge: function* () { edge(M, q.f); if (q.f.cliff) { yield; yield* rock(M, q.f); } }, lift: () => lift(M, ...q.a) }[q.t]);
  }
  const drop = p => { if (p.m.name === 'sign') p.m.material.dispose(false, true); else if (p.m.name === 'glow') p.m.material.dispose(); p.m.dispose(); };
  /** コースが変わったとき：前のコースの物を捨てて、作る列を入れなおす */
  W.load = () => { if (job) for (const _ of job.g); job = null; jobs = []; for (const t of tiles) for (const m of [t.hi, t.lo, t.sh]) if (m) m.dispose(); tiles = []; props.filter(p => !p.keep).forEach(drop); props = props.filter(p => p.keep); for (const m of W.men || []) m.n.dispose(); W.men = []; W.lamps = []; nextT = -1; cur = -99; W.lot(C.L < 1e9 && !C.def.park ? C.base(LOT) : null); sync(); };
  /** 作り終わっている道のり */
  W.ready = () => job ? job.s : jobs.length ? jobs[0].s : nextT * TL;
  /** ms ミリ秒だけ作る。until があれば、そこまでは時間を気にせず作る */
  W.pump = (ms, until = -1e9) => { const t0 = performance.now(); sync(); while (jobs.length || job) { if (!job) { job = jobs.shift(); job.g = job.f(); } if (job.s >= until && performance.now() - t0 > ms) return; if (job.g.next().done) job = null; } };
  /** フリーライド：通りすぎた物を捨てる */
  W.trim = s => { tiles = tiles.filter(t => { if (t.s > s) return true; for (const m of [t.hi, t.lo, t.sh]) if (m) m.dispose(); return false; }); props = props.filter(p => { if (p.keep || p.s > s) return true; drop(p); return false; }); W.men = W.men.filter(m => m.o.s > s || (m.n.dispose(), false)); W.lamps = W.lamps.filter(l => l.s > s); };

  let cur = -99; const dayP = s => C.day(s);
  /** 道のり s と見る位置に合わせて、出す物・光・空を切りかえる */
  W.set = (s, cam, t) => {
    const e = W.envAt(dayP(s)), far = mob ? 480 : 620; W.e = e; W.sun.direction.set(...e[1]).normalize(); W.sun.diffuse.set(...e[2]); W.sun.intensity = e[3]; W.sun.specular.set(e[2][0] * .5, e[2][1] * .5, e[2][2] * .5); W.hemi.diffuse.set(...e[4]); W.hemi.groundColor.set(...e[5]); W.hemi.intensity = 1.35; sc.fogColor.set(...e[6]); sc.fogDensity = e[7]; sc.clearColor.set(e[6][0], e[6][1], e[6][2], 1);
    W.plug.sun = e[2].map(x => x * e[3] * .8); W.plug.dir = [W.sun.direction.x, W.sun.direction.y, W.sun.direction.z];
    W.treeM.emissiveColor.set(e[4][0] * .55, e[4][1] * .55, e[4][2] * .55); W.farM.emissiveColor.copyFrom(W.treeM.emissiveColor); W.seracM.emissiveColor.set(e[4][0] * .95, e[4][1] * .98, e[4][2] * .92); W.snowIce.emissiveColor.set(e[4][0] * .82, e[4][1] * .74, e[4][2] * .58); const c3 = (n, a) => W.skyM.setColor3(n, new C3(...a)); c3('top', e[8]); c3('mid', e[9]); c3('hor', e[10]); W.skyM.setVector3('sun', W.sun.direction); W.skyM.setFloat('dawn', e[11]); W.skyM.setFloat('time', t);
    W.mts.forEach(m => { m.position.set(cam.x, cam.y - lerp(70, 40, dayP(s)), cam.z); const q = m.material; q.setFloat('sea', C.def.sea || 0); q.setFloat('time', t); q.setVector2('off', new B.Vector2(cam.x / 420, cam.z / 420)); q.setVector3('sun', W.sun.direction); q.setColor3('sunc', new C3(...e[2].map(x => x * e[3] * .75))); q.setColor3('amb', new C3(...e[4])); q.setColor3('haze', new C3(...e[10].map((x, i) => lerp(x, e[6][i], .7)))); });
    const k = Math.floor(s / 5); if (k !== cur) { cur = k; for (const q of tiles) { const d = q.s - s, vis = d > -70 && d < far, hi = d < (mob ? 130 : 200); q.hi.setEnabled(vis && hi); q.lo.setEnabled(vis && !hi); if (q.sh) q.sh.setEnabled(vis && hi); } if (k % 2 === 0 || !W.pl) { W.pl = 1; replant(s, far, mob ? 48 : 85); } for (const p of props) p.m.setEnabled(p.s - s > -90 && p.s - s < p.far && !p.gone && !(p.lot && !lotOn)); }
    // いちばん近いナイター照明だけ本物の光にする
    let L0 = null; for (const l of W.lamps) { const on = l.bad ? (Math.sin(t * 23 + l.s) + Math.sin(t * 7.3) > .3 ? 1 : .12) : 1; l.g.material.alpha = .8 * on; const d = l.s - s; if (d > -22 && d < 62 && (!L0 || Math.abs(d - 12) < Math.abs(L0.d - 12))) L0 = { l, d, on }; } if (L0) { W.pt.position.set(...L0.l.p); W.pt.diffuse.set(1, .82, .58); W.pt.range = 46; W.pt.intensity = .85 * L0.on * sm((62 - L0.d) / 20) * sm((L0.d + 22) / 14); } else W.pt.intensity = 0;
    if (lotOn && s > L - 420) for (const f of W.fans) { const q = Math.sin(t * 6.5 + f.ph), h = .5 + .5 * Math.sin(t * 1.3 + f.ph * 2); f.m.getTarget(0).influence = Math.max(0, q) * (1 - h * .5); f.m.getTarget(1).influence = Math.max(0, -q) * .7; f.n.position.y = f.y + Math.max(0, Math.sin(t * 6.5 + f.ph + 1)) * .05 * h; }
  };
  // 折れて飛ぶ木：近くの木の形を写した物を使い回す（1 種類に 2 本まで）。切りかぶも使い回す
  const logs = new Map(), stumps = []; let stI = 0, flying = [];
  function fell(o, v, sd) {
    o.gone = true; replant(lastS, W.far || 520, mob ? 48 : 85); if (!o.hi) return; let L = logs.get(o.hi); if (!L) logs.set(o.hi, L = []); let f = L.find(f => f.t > 9); if (!f && L.length < 2) { const m = o.hi.mesh.clone('fell', null, true); m.makeGeometryUnique(); m.thinInstanceSetBuffer('matrix', null); m.unfreezeWorldMatrix(); m.doNotSyncBoundingInfo = false; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; f = { m, t: 99 }; m.rotationQuaternion = new B.Quaternion(); L.push(f); } if (!f) f = L.reduce((a, b) => a.t > b.t ? a : b);
    // 行く手をふさがないように、横へはね飛ばす
    f.t = 0; f.o = o; f.m.setEnabled(true); f.m.scaling.setAll(o.sc); f.m.position.set(o.x, o.y + .5, o.z); f.v = new V3(v.x * .4 + sd * (8 + Math.random() * 5), 5.5 + Math.random() * 3, v.z * .42); const ax = new V3(f.v.z, 0, -f.v.x).normalize(); f.ax = ax; f.w = 2.2 + Math.random() * 1.6; f.yaw = B.Quaternion.RotationAxis(V3.Up(), o.r); f.a = 0; if (!flying.includes(f)) flying.push(f);
    if (o.h) return; if (!stMat) stMat = [stdMat('stA', [.20, .13, .09]), stdMat('stB', [.82, .62, .40])]; let st = stumps[stI % 10]; if (!st) { st = new B.TransformNode('stump', sc); const a = B.MeshBuilder.CreateCylinder('st', { height: .8, diameterTop: .30, diameterBottom: .46, tessellation: 9 }, sc), b = B.MeshBuilder.CreateCylinder('st', { height: .02, diameter: .28, tessellation: 9 }, sc); a.material = stMat[0]; b.material = stMat[1]; b.position.y = .41; a.parent = b.parent = st; stumps.push(st); } stI++; st.position.set(o.x, o.y + .25, o.z); st.scaling.setAll(o.sc); st.rotation.set(.14, o.r, .12);
  }
  let stMat = null;
  /** 炎で森へつっこんだとき：カメラと人のあいだの木も吹き飛ばす（画面が葉でふさがらないように） */
  W.clear = (a, b, on) => { let n = 0; const s0 = -Math.max(a.z, b.z) - 3, s1 = -Math.min(a.z, b.z) + 2, dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1; for (let k = Math.floor(s0 / 10); k <= Math.floor(s1 / 10); k++) for (const o of C.treeBy[k] || []) { if (o.gone) continue; const t = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / l, 0, 1); if (Math.hypot(o.x - a.x - dx * t, o.z - a.z - dz * t) < (t < .6 ? 1.6 + 2.7 * o.sc : 1.2 + 1.9 * o.sc) && Math.min(a.y, b.y) < o.y + 7.5 * o.sc) { o.gone = true; n++; on(o); } } if (n) replant(lastS, W.far, mob ? 48 : 85); };
  /** 飛んでいる木を進める。落ちたら on(場所) を呼び、雪にしずむ */
  W.fellStep = (dt, on) => { if (!flying.length) return; for (const f of flying) { f.t += dt; const p = f.m.position; if (f.t < 4) { f.v.y -= 11 * dt; p.addInPlaceFromFloats(f.v.x * dt, f.v.y * dt, f.v.z * dt); f.a += f.w * dt; const g = C.H(p.x, p.z) + .3; if (p.y < g && f.v.y < 0) { p.y = g; if (!f.hit) { f.hit = 1; on(p); } f.v.scaleInPlace(Math.exp(-dt * 5)); f.v.y = 0; f.w += (1.4 - f.a > 0 ? .5 : -f.w) * Math.min(1, dt * 6); } B.Quaternion.RotationAxisToRef(f.ax, f.a, f.m.rotationQuaternion); f.m.rotationQuaternion.multiplyInPlace(f.yaw); } else { p.y -= dt * 3; if (f.t > 6) { f.t = 99; f.hit = 0; f.m.setEnabled(false); } } } flying = flying.filter(f => f.t < 9); };
  W.smash = (o, v, sd) => { if (o.k !== 'man') return v && fell(o, v, sd); const m = W.men.find(q => q.o === o); if (m) { m.n.getChildMeshes().forEach(x => { x.setEnabled(false); const p = props.find(q => q.m === x); if (p) p.gone = true; }); } };
  W.reset = () => { flying.forEach(f => { f.t = 99; f.hit = 0; f.m.setEnabled(false); }); flying = []; stumps.forEach(s => s.position.y = -9999); for (const o of C.trees) o.gone = false; props.forEach(p => p.gone = false); cur = -99; W.pl = 0; };
})();

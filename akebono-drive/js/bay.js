/* 「湾岸」の面だけの景色：海、岸壁、斜張橋、海の上の高架、港のクレーン・コンテナ・工場・観覧車・船・風車。
   道・壁・街灯・標識・ほかの車・空の色は、1つ目の面と同じ部品（road.js・world.js・look.js）を使う。
   道のり u の区切り：〜1250 港と海ぞい、1250〜 水の上、BR0〜BR1 斜張橋、その先は海の上の高架で朝日へ向かう。 */
(function () {
  const AD = window.AD, T = AD.T, W = AD.w, B = BABYLON, ST = AD.stages.bay, S = B.Effect.ShadersStore;
  const SEA = -8, END = 5600, WATER = 1250, BR0 = 1480, BR1 = 2520, TOW = [1750, 2250], TOP = 92, CAB = 12.95, ISL = [700, 960, 1350, 2560];   // ISL：沖の島（街）の x と z のはんい
  const CONC = [.20, .19, .175], CONC2 = [.15, .145, .135], STEEL = [.30, .32, .33], WHITE = [.42, .43, .43], sm = AD.smooth;
  const P = (u, l, y) => { const q = AD.at('main', u, l, {}); return [q.x, q.y + (y || 0), q.z]; }, G = (u, l, y) => { const q = AD.at('main', u, l, {}); return [q.x, y, q.z]; };

  /* 空の色は1つ目の面と同じ。海の上は見通しがよいので、もやだけ薄くし、日の出を曲の最後のサビ（80秒）に合わせる */
  ST.sun = [72, 94];
  ST.look = AD.LOOK.map(k => ({ ...k, t: k.t > 60 ? k.t - 4.5 : k.t, cloud: k.cloud * (k.t > 70 ? .35 : 1), fd: k.fd * (k.t > 70 ? .5 : .62), mist: k.mist * (k.t > 70 ? .12 : .35) }));

  /* 空がにじみの始まる明るさをこえる間（74〜80 秒）は、にじみを弱める。境目が雲の形にくっきり出るのを防ぐ */
  ST.glow = t => 1 - .9 * sm(70, 73.5, t) * (1 - sm(79.4, 82.5, t));

  /* ---------- 海と港の地面 ---------- */
  S.adSeaVertexShader = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 uEye; varying vec3 vP;
void main(){ vP=vec3(position.x+uEye.x,${SEA.toFixed(1)},position.z+uEye.z); gl_Position=viewProjection*vec4(vP,1.); }`;
  const head = S.adGndFragmentShader.split('varying vec3 vP;')[0];
  S.adSeaFragmentShader = head + `varying vec3 vP;
vec2 wv(vec2 p,float t){ return vec2(vn(p+vec2(t*.7,t*.35))-vn(p.yx*1.13+vec2(7.3-t*.5,t*.6)),vn(p*1.07+vec2(13.1-t*.4,-t*.7))-vn(p.yx*.93+vec2(t*.55,31.7+t*.3))); }
void main(){ vec3 V=uEye-vP; float D=length(V); V/=D; float t=uC.z;
  vec2 n=wv(vP.xz*.045,t*.35)*.55+wv(vP.xz*.21,t*.8)*.6*exp(-D/420.)+wv(vP.xz*.9,t*1.6)*.55*exp(-D/90.);
  vec3 N=normalize(vec3(n.x*.16,1.,n.y*.16)); float cs=max(dot(N,V),0.), F=.03+.97*pow(1.-cs,5.); F=mix(F,.62,smoothstep(300.,2200.,D)*.6);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.02; R=normalize(R);
  vec3 deep=uAmb*vec3(.10,.16,.20)*1.2;
  vec3 c=mix(deep,sky(normalize(vec3(R.x,R.y+.03,R.z)),0.)*.30+skyBase(R)*.45,F)*mix(vec3(1.),vec3(.56,.62,.70),uA.w);
  // 朝日の道：波で細かくちぎれて、太陽の真下へのびる
  vec3 sd=sunDir(); vec2 f=normalize(-V.xz), s=normalize(sd.xz); float side=f.x*s.y-f.y*s.x, w=.030+.10*exp(-D/160.);
  float gl=exp(-side*side/(w*w))*step(0.,dot(f,s)), sp=mix(.55,smoothstep(.40,.72,vn(vP.xz*vec2(.42,.20)+vec2(t*.9,-t*.6))*.55+vn(vP.xz*vec2(1.7,.9)+vec2(-t*1.3,t))*.45),exp(-D/900.));
  c+=vec3(2.5,1.36,.52)*uA.w*smoothstep(-.004,.03,uB.w)*gl*sp*(.30+.75*smoothstep(60.,900.,D));
  // 沖の島の街の灯が、水面に縦にのびる
  for(int i=0;i<2;i++){ float g=i==0?f.x:f.y, k=((i==0?${ISL[0].toFixed(1)}:${ISL[2].toFixed(1)})-(i==0?vP.x:vP.z))/max(g,.02); if(g>.02&&k>0.){ float z=i==0?vP.z+f.y*k:vP.x+f.x*k, q=z/17., a=h11(floor(q)+float(i)*50.), l=smoothstep(.5,.12,abs(fract(q)-.5+n.x*.35))*step(.35,a)*(i==0?step(${ISL[2].toFixed(1)},z)*step(z,${ISL[3].toFixed(1)}):step(${ISL[0].toFixed(1)},z)*step(z,${ISL[1].toFixed(1)}));
    c+=mix(vec3(1.,.62,.28),vec3(.8,.9,1.),step(.8,a))*l*uB.x*(.02+.45*exp(-k/420.))*smoothstep(.16,.04,V.y)*(.6+.8*vn(vP.xz*vec2(.12,.5)))*.55; } }
  gl_FragColor=vec4(fogIt(c,vP),distance(vP,uEye)); }`;
  S.adPortVertexShader = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; varying vec3 vP; void main(){ vP=position; gl_Position=viewProjection*vec4(position,1.); }`;
  S.adPortFragmentShader = head + `varying vec3 vP;
void main(){ vec2 g=floor(vP.xz/vec2(60.,84.)); float k=h21(g); vec3 a=mix(vec3(.085,.084,.080),vec3(.050,.051,.054),step(.45,k)); a=mix(a,vec3(.045,.055,.028),step(.86,k)); a*=.72+.5*vn(vP.xz*.30)+.25*vn(vP.xz*.035);
  vec2 e=abs(fract(vP.xz/vec2(60.,84.))-.5)*vec2(60.,84.); float rd=min(30.-e.x,42.-e.y); a=mix(vec3(.042,.042,.045),a,smoothstep(3.6,4.,rd));
  // 構内の照明だまり
  float pl=exp(-pow(length((fract(vP.xz/48.)-.5)*48.),2.)/90.)*step(.35,h21(floor(vP.xz/48.)+3.));
  gl_FragColor=vec4(fogIt(a*(uAmb*1.7+vec3(1.,.74,.44)*uB.x*pl*.9),vP),distance(vP,uEye)); }`;
  /* 岸の線。道の右をしばらく平行に行き、1330 あたりで道の下をくぐって左へ去る */
  const right = u => u < 560 ? 112 : u < 720 ? 112 - 74 * sm(560, 720, u) : 38, coast = () => { const L = []; for (let u = -1480; u <= 1290; u += 20) L.push(G(u, right(u), -5)); for (const [u, l] of [[1318, 24], [1336, -20], [1352, -120], [1420, -360], [1500, -800], [1640, -1500], [1900, -2600], [2200, -4200]]) L.push(G(u, l, -5)); return L; };

  ST.build = function () {
    const sc = AD.scene, sea = B.MeshBuilder.CreateGround('sea', { width: 9600, height: 9600, subdivisions: 32 }, sc); sea.material = AD.mat('seaM', 'adSea', ['position']); sea.alwaysSelectAsActiveMesh = true; sea.isPickable = false;
    const C = coast(), pos = [], idx = []; C.forEach((c, i) => { const o = pos.length / 3; pos.push(...c, -4600, -5, c[2]); if (i) idx.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); });
    /* 沖の島 */
    const [X0, X1, Z0, Z1] = ISL; { const o = pos.length / 3; pos.push(X0, -5, Z0, X1, -5, Z0, X1, -5, Z1, X0, -5, Z1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const land = new B.Mesh('port', sc), vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.applyToMesh(land); land.material = AD.mat('portM', 'adPort', ['position']); land.alwaysSelectAsActiveMesh = true; land.isPickable = false;

    const b = new AD.Builder();
    /* 岸壁 */
    for (let i = 1; i < C.length; i++) { const p = C[i - 1], q = C[i]; b.quad([[p[0], -4.7, p[2]], [q[0], -4.7, q[2]], [q[0], SEA - 1, q[2]], [p[0], SEA - 1, p[2]]], CONC2, .1); b.quad([[p[0], -4.7, p[2]], [q[0], -4.7, q[2]], [q[0] - .8, -4.7, q[2]], [p[0] - .8, -4.7, p[2]]], [.34, .27, .08], .1); }
    for (const [a, z, c, d] of [[X0, Z0, X0, Z1], [X0, Z0, X1, Z0], [X0, Z1, X1, Z1]]) b.quad([[a, -4.7, z], [c, -4.7, d], [c, SEA - 1, d], [a, SEA - 1, z]], CONC2);
    /* 陸の上は盛り土、岸の手前からは高架 */
    for (const g of [-1, 1]) b.sweep('main', -900, 1080, 10, () => [[g * (T.EDGE + .4), -.05], [g * (T.EDGE + 8), T.GROUND]], [.055, .062, .030]);
    const HW = 13.5; b.sweep('main', 1080, BR0, 8, () => [[-11.5, -.05], [-11.5, -.5], [-7.2, -.8], [-6.4, -2.4], [6.4, -2.4], [7.2, -.8], [11.5, -.5], [11.5, -.05]], CONC2);
    b.sweep('main', BR1, END, 8, () => [[-11.5, -.05], [-11.5, -.5], [-7.2, -.8], [-6.4, -2.4], [6.4, -2.4], [7.2, -.8], [11.5, -.5], [11.5, -.05]], CONC2);
    b.sweep('main', BR0, BR1, 10, () => [[-11.5, .02], [-HW, .02], [-HW, -.7], [-9, -3], [9, -3], [HW, -.7], [HW, .02], [11.5, .02]], WHITE, .3);
    const pier = (u, deep) => { const q = AD.at('main', u, 0, {}), y = q.y - 2.4, c = Math.cos(q.h), t = Math.sin(q.h), p = (l, yy, d) => [q.x + c * l + t * d, yy, q.z - t * l + c * d], lo = deep ? SEA - 1 : T.GROUND;
      const col = (w0, w1, d, y0, y1, k) => { for (const [m, n] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) b.quad([p(m[0] * w0, y0, m[1] * d), p(n[0] * w0, y0, n[1] * d), p(n[0] * w1, y1, n[1] * d), p(m[0] * w1, y1, m[1] * d)], k || CONC2); };
      if (deep) { col(6.2, 6.2, 2.6, lo, SEA + 1.6, CONC); b.quad([p(-6.2, SEA + 1.6, -2.6), p(6.2, SEA + 1.6, -2.6), p(6.2, SEA + 1.6, 2.6), p(-6.2, SEA + 1.6, 2.6)], CONC); }
      col(3.2, 3.2, 1.2, lo, y - 1.8); col(3.2, 6.4, 1.2, y - 1.8, y - .4); col(6.4, 6.4, 1.2, y - .4, y); };
    for (let u = 1100; u < BR0; u += 45) pier(u, u > 1310); for (let u = BR1; u < END; u += 50) pier(u, true);
    /* 海の上の手すり（低い壁の上に、横棒3本と柱） */
    for (const g of [-1, 1]) { for (const y of [.62, .86, 1.12]) b.sweep('main', ST.open + 20, END, 10, () => [[g * 11.34 - .04, y], [g * 11.34, y + .04], [g * 11.34 + .04, y], [g * 11.34, y - .04]], STEEL, .6); for (let u = ST.open + 20; u < END; u += 4) { const q = P(u, g * 11.34); b.box(q[0] - .045, q[0] + .045, q[1] + .36, q[1] + 1.14, q[2] - .045, q[2] + .045, STEEL, .5); } }
    W.sea = sea; AD.single(b.mesh('bayConc'));

    /* ---------- 斜張橋 ---------- */
    const t = new AD.Builder(), g = AD.at('main', 2000, 0, {}).h, dots = W.bayDots = [], red = [];   // 橋の区間はまっすぐ
    for (const u of TOW) {
      const y0 = AD.height('main', u), c = Math.cos(g), s = Math.sin(g), o = AD.at('main', u, 0, {}), p = (l, y, d) => [o.x + c * l + s * d, y, o.z - s * l + c * d];
      const block = (a, z, y1, y2, w, d, col, kind) => { const f = (k, m) => [k[0], k[1], m]; for (const [m, n] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) t.quad([p(a + m[0] * w, y1, m[1] * d), p(a + n[0] * w, y1, n[1] * d), p(z + n[0] * w, y2, n[1] * d), p(z + m[0] * w, y2, m[1] * d)], col, .3, kind); };
      /* 足もとの基礎と、上でせばまる2本の柱。夜は下から照らす（色の光る面。朝は消えて白い塔になる） */
      for (const k of [-1, 1]) {
        block(k * 15.4, k * 15.4, SEA - 1, SEA + 3.5, 5.4, 7, CONC); t.quad([p(k * 15.4 - 5.4, SEA + 3.5, -7), p(k * 15.4 + 5.4, SEA + 3.5, -7), p(k * 15.4 + 5.4, SEA + 3.5, 7), p(k * 15.4 - 5.4, SEA + 3.5, 7)], CONC);
        const at = y => k * (y < y0 ? 15.4 : 15.4 - 2.2 * (y - y0) / (TOP)); let y = SEA + 3.5; while (y < y0 + TOP) { const n = Math.min(y0 + TOP, y + 6), f = Math.exp(-Math.max(0, y - y0) / 60); block(at(y), at(n), y, n, 1.5, 2.3, WHITE.map((v, i) => v * [.94, 1, 1.04][i] * (.42 + .5 * f)), 8); y = n; }
        const e = p(at(y0 + TOP), y0 + TOP + .8, 0); red.push(e); red.push(p(at(y0 + 46) + k * 1.7, y0 + 46, 0));
      }
      for (const [y, h] of [[-5.4, 2.4], [34, 3], [66, 3], [TOP - 4, 4]]) { const w = 15.4 - 2.2 * Math.max(0, y) / TOP; for (const [a, d] of [[-1, 0], [1, 0]]) t.quad([p(-w, y0 + y, a * 1.7), p(w, y0 + y, a * 1.7), p(w, y0 + y + h, a * 1.7), p(-w, y0 + y + h, a * 1.7)], WHITE.map(v => v * .62), .3, 8); for (const yy of [y, y + h]) t.quad([p(-w, y0 + yy, -1.7), p(w, y0 + yy, -1.7), p(w, y0 + yy, 1.7), p(-w, y0 + yy, 1.7)], WHITE.map(v => v * .5), .3, 8); }
    }
    W.tower = AD.single(t.mesh('bayTower')); W.mirror.push(W.tower);
    /* ケーブル：1本ずつ置き、遠くで1画素より細くならないようにする（uMin の種類 2） */
    const cb = new AD.Builder(); cb.tube([[0, 0, 0], [0, 0, 1]], [.11, .11], [.40, .41, .41], .4, 6); const cm = cb.mesh('bayCable'); cm.material.setVector4('uMin', new B.Vector4(0, 0, .5, 2)); W.cable = AD.pool(cm, 128);
    for (const u of TOW) for (const k of [-1, 1]) for (const d of [-1, 1]) for (let i = 1; i <= 15; i++) {
      const y0 = AD.height('main', u), hh = 40 + i * 3.2, l = 15.4 - 2.2 * hh / TOP, A = P(u + d * (10 + i * 15.6), k * CAB, .1), Z = P(u, k * l, 0); Z[1] = y0 + hh; const v = Z.map((q, j) => q - A[j]), L = Math.hypot(...v); W.cable.add(...A, Math.atan2(v[0], v[2]), Math.asin(v[1] / L), 1, 1, 1, 0, 1, 1, L);
    }
    W.cable.flush(); W.mirror.push(cm);
    /* 橋げたにそった灯と、赤い航空障害灯 */
    for (let u = BR0; u <= BR1; u += 26) for (const k of [-1, 1]) dots.push([u, ...P(u, k * (HW + .1), -1), .95]);
    const lamp = (name, list, kind, r) => { const m = new AD.Builder(); m.box(-r, r, -r, r, -r, r, [.8, .8, .8], 0, kind); const q = AD.pool(m.mesh(name), list.length); q.mesh.material.setVector4('uMin', new B.Vector4(0, 0, 0, 1)); for (const e of list) q.add(e[0], e[1], e[2], 0, 0, 1, 1, 1, 0); q.flush(); return q; };
    W.bayRed = red; W.lampDots = lamp;

    /* 風車。羽根は毎コマ回す */
    const m = new AD.Builder(); m.tube([[0, SEA - 2, 0], [0, 40, 0], [0, 82, 0]], [2.5, 1.9, 1.3], WHITE, .3, 10); m.box(-1.5, 1.5, 81, 84.4, -5, 4, WHITE, .3); m.tube([[0, SEA - 2, 0], [0, SEA + 4, 0]], [5, 5], [.55, .38, .04], .2, 12);
    const bl = new AD.Builder(); for (let i = 0; i < 3; i++) { const a = i * 2.0944, q = (r, w) => [Math.sin(a) * r + Math.cos(a) * w, Math.cos(a) * r - Math.sin(a) * w, 0]; for (const [r0, r1, w0, w1] of [[1, 9, .8, 2], [9, 44, 2, .35]]) { bl.quad([q(r0, -.5), q(r0, w0), q(r1, w1), q(r1, -.5)], WHITE, .3); bl.quad([q(r0, -.5).map((v, j) => j === 2 ? .5 : v), q(r0, w0), q(r1, w1), q(r1, -.5).map((v, j) => j === 2 ? .4 : v)], WHITE, .3); } } bl.tube([[0, 0, -1.6], [0, 0, 1]], [.5, 1.6], WHITE, .3, 10);
    const pole = AD.pool(m.mesh('bayWind'), 8), blade = AD.pool(bl.mesh('bayBlade'), 8), at = [[2850, -330], [3190, -400], [3530, -370], [3870, -430], [4210, -390], [4550, -440]].map(([u, l], i) => { const q = AD.at('main', u, l, {}); pole.add(q.x, 0, q.z, .25, 0, 1, 1, 1, 0); red.push([q.x, 85.2, q.z]); return [q.x, q.z, i * 1.3, .85 + .1 * (i % 3)]; }); pole.flush();
    W.tick = time => { blade.reset(); for (const [x, z, a, v] of at) blade.add(x - Math.sin(.25) * 6.2, 82.6, z - Math.cos(.25) * 6.2, .25, 0, 1, 1, 1, 0, 1, 1, 1, a + time * v); blade.flush(); };
    W.tick(0);
  };

  /* ---------- 港の物（形は1回だけ作り、街と同じ仕組みで近くだけ描く） ---------- */
  const reg = (n, sz, make) => { const it = { sz, lo: [-sz[0] / 2, 0, -sz[2] / 2] }; it.make = () => { const b = new AD.Builder(); make(b); return b.mesh(n); }; W.js[n] = it; };
  const BOX = [[.30, .06, .04], [.05, .11, .24], [.05, .19, .14], [.36, .20, .05], [.30, .30, .29], [.20, .05, .07], [.09, .17, .22]];
  function models() {
    let k = 5; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
    /* コンテナの山：12.2m の箱を 5 列 × 2、1〜4 段。すじの陰影を側面に入れる */
    for (const n of [0, 1, 2]) reg('boxes' + n, [15, 10.6, 26], b => { for (let i = 0; i < 5; i++) for (const z of [-12.8, .4]) { const h = 1 + Math.floor(rnd() * 4); for (let y = 0; y < h; y++) { const x = -7.2 + i * 2.95, c = BOX[Math.floor(rnd() * 7)], y0 = y * 2.62; b.box(x, x + 2.44, y0, y0 + 2.58, z, z + 12.2, c, .25); const d = c.map(v => v * .62); for (let j = 1; j < 12; j += 1.0) for (const s of [x - .015, x + 2.455]) b.quad([[s, y0 + .25, z + j], [s, y0 + .25, z + j + .45], [s, y0 + 2.35, z + j + .45], [s, y0 + 2.35, z + j]], d, .2); } } });
    /* ガントリークレーン（海は +x がわ） */
    const RED = [.40, .065, .035], CR = [.40, .40, .39];
    reg('crane', [40, 74, 26], b => {
      const beam = (p, q, r, c) => b.tube([p, q], [r, r], c || RED, .3, 4);
      for (const x of [-13, 13]) { for (const z of [-9, 9]) { beam([x, 0, z], [x, 44, z], 1.0); b.box(x - 1.6, x + 1.6, 0, 1.8, z - 3.4, z + 3.4, [.05, .05, .05], .2); } beam([x, 13, -9], [x, 13, 9], .9); beam([x, 43, -9], [x, 43, 9], .9); beam([x, 14, -9], [x, 42, 9], .32); beam([x, 14, 9], [x, 42, -9], .32); }
      for (const z of [-9, 9]) { beam([-13, 14, z], [13, 14, z], .8); beam([-13, 42, z], [13, 42, z], .8); beam([-13, 15, z], [13, 41, z], .42); }
      for (const z of [-3, 3]) { let x = -30; for (let i = 0; i < 17; i++) { beam([x, 45.2, z], [x + 5.5, 45.2, z], .75, i > 13 && i % 2 ? CR : i > 13 ? RED : CR); beam([x, 48, z], [x + 5.5, 48, z], .3, CR); beam([x, i % 2 ? 48 : 45.2, z], [x + 5.5, i % 2 ? 45.2 : 48, z], .2, CR); x += 5.5; } beam([13, 44, z * 2.6], [10, 72, z * .4], .7); beam([-13, 44, z * 2.6], [10, 72, z * .4], .45); beam([10, 72, z * .4], [60, 48, z], .22, CR); beam([10, 72, z * .4], [34, 48, z], .22, CR); beam([10, 72, z * .4], [-29, 48, z], .22, CR); }
      b.box(-24, -13, 48.4, 53.6, -4, 4, CR, .3); b.box(16, 19.5, 40.6, 43.6, -1.6, 1.6, [.2, .22, .22], .4, 4);
    });
    /* 石油のタンク（丸い胴と、ふち・階段） */
    reg('tank', [30, 15, 30], b => { const N = 28; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, c = (i + 1) / N * 6.2832, p = (r, t, y) => [Math.cos(t) * r, y, Math.sin(t) * r], o = b.p.length / 3; b.quad([p(14, a, 0), p(14, c, 0), p(14, c, 13.4), p(14, a, 13.4)], [.36, .36, .35], .3); [a, c, c, a].forEach((t, j) => { b.n[(o + j) * 3] = Math.cos(t); b.n[(o + j) * 3 + 1] = 0; b.n[(o + j) * 3 + 2] = Math.sin(t); }); b.quad([p(14.3, a, 12.7), p(14.3, c, 12.7), p(14.3, c, 13.6), p(14.3, a, 13.6)], [.2, .21, .21], .3); b.quad([p(14, a, 13.4), p(14, c, 13.4), [0, 15, 0], [0, 15, 0]], [.30, .30, .29], .2); if (i < 12) b.quad([p(15.2, a, i * 1.12), p(15.2, c, i * 1.12 + 1.12), p(14, c, i * 1.12 + 1.12), p(14, a, i * 1.12)], STEEL, .3); } });
    /* 工場：塔・配管のやぐら・えんとつ */
    reg('plant', [70, 78, 46], b => {
      for (const [x, z, r, h] of [[-26, -8, 2.4, 44], [-18, 6, 1.7, 34], [-9, -10, 3, 27], [2, 8, 2.1, 52], [11, -6, 1.5, 38], [27, 4, 4.2, 20]]) { b.tube([[x, 0, z], [x, h, z], [x, h + r * .6, z]], [r, r, r * .3], [.33, .34, .34], .5, 14); for (let y = 7; y < h; y += 8) { b.tube([[x, y, z], [x, y + .35, z]], [r + 1.2, r + 1.2], STEEL, .3, 12); } }
      for (const [x, z, h] of [[-32, 14, 74], [30, -14, 62]]) for (let y = 0; y < h; y += h / 7) b.tube([[x, y, z], [x, y + h / 7, z]], [2.6 - y / h * .9, 2.6 - (y + h / 7) / h * .9], y > h * .55 && Math.round(y / h * 7) % 2 ? [.42, .07, .04] : [.40, .40, .39], .2, 14);
      for (let y = 5; y <= 23; y += 6) { b.box(-6, 8, y, y + .4, -18, 18, STEEL, .3); for (let j = 0; j < 5; j++) b.tube([[-34, y + .9, -16 + j * 1.3], [32, y + .9, -16 + j * 1.3]], [.38, .38], [.30, .31, .31], .5, 6); }
      for (const x of [-34, -20, -6, 8, 20, 32]) for (const z of [-17.4, -9.6]) b.tube([[x, 0, z], [x, 24, z]], [.28, .28], STEEL, .3, 4);
      b.box(12, 26, 0, 11, 10, 21, [.22, .23, .23], .2); for (let i = 0; i < 5; i++) b.quad([[12.8 + i * 2.6, 6, 9.95], [14.4 + i * 2.6, 6, 9.95], [14.4 + i * 2.6, 8, 9.95], [12.8 + i * 2.6, 8, 9.95]], [.3, .3, .3], .5, 4);
    });
    /* 観覧車（面は道のほうへ向く） */
    reg('wheel0', [30, 112, 104], b => {
      const R = 48, Y = 60, N = 48, p = (r, i, x) => [x, Y + Math.cos(i / N * 6.2832) * r, Math.sin(i / N * 6.2832) * r];
      for (const x of [-2.4, 2.4]) for (let i = 0; i < N; i++) { b.tube([p(R, i, x), p(R, i + 1, x)], [.36, .36], WHITE, .3, 4); b.tube([p(R - 5, i, x), p(R - 5, i + 1, x)], [.22, .22], WHITE, .3, 4); }
      for (let i = 0; i < N; i += 2) { const c = [[.10, .42, .85], [.55, .16, .80], [.95, .30, .42], [.95, .72, .30]][Math.floor(i / 12)]; b.tube([p(2, i, 0), p(R - 5, i, 0)], [.24, .24], c, 0, 4); for (const j of [b.a]) for (let q = j.length - 64; q < j.length; q += 4) j[q + 1] = 8 / 255; const g = p(R + 2, i, 0); b.box(-1.3, 1.3, g[1] - 2.6, g[1], g[2] - 1.3, g[2] + 1.3, i % 4 ? [.75, .72, .66] : [.30, .55, .70], .4, 8); }
      for (const s of [-1, 1]) for (const z of [-22, 22]) b.tube([[s * 11, 0, z], [s * 3.2, Y, 0]], [1.3, .8], WHITE, .3, 6); b.tube([[-4, Y, 0], [4, Y, 0]], [2.2, 2.2], WHITE, .3, 12); b.box(-13, 13, 0, 5, -20, 20, [.3, .29, .27], .2);
    });
    /* 貨物船（へさきは +z。水面は y=0） */
    reg('ship', [26, 40, 172], b => {
      const H = [.045, .055, .085], ZZ = [-86, -80, -40, 40, 66, 80, 87], w = [10, 12.5, 13, 13, 10.5, 5, .3], sec = i => [[-w[i], 9 + (i > 4 ? 2 : 0), ZZ[i]], [-w[i] * .96, 1.4, ZZ[i]], [-w[i] * .8, -2, ZZ[i] - (i > 4 ? 4 : 0)]], mir = q => q.map(([x, y, z]) => [-x, y, z]);
      for (let i = 0; i < 6; i++) { for (const f of [q => q, mir]) { const a = f(sec(i)), c = f(sec(i + 1)); b.quad([a[0], c[0], c[1], a[1]], H, .3); b.quad([a[1], c[1], c[2], a[2]], [.24, .045, .03], .2); } const a = sec(i)[0], c = sec(i + 1)[0]; b.quad([a, c, [-c[0], c[1], c[2]], [-a[0], a[1], a[2]]], [.16, .07, .05], .2); }
      b.quad([sec(0)[0], mir(sec(0))[0], mir(sec(0))[2], sec(0)[2]], H, .3);
      for (let z = -52; z < 62; z += 13.4) for (let i = 0; i < 9; i++) { const n = 2 + Math.floor(rnd() * 4); if (z > 50 && (i < 2 || i > 6)) continue; for (let y = 0; y < n; y++) b.box(-11.6 + i * 2.6, -9.2 + i * 2.6, 9.4 + y * 2.62, 11.95 + y * 2.62, z, z + 12.2, BOX[Math.floor(rnd() * 7)], .2); }
      b.box(-11, 11, 9, 30, -74, -62, [.5, .5, .48], .2); b.box(-13, 13, 30, 33.4, -73, -63, [.5, .5, .48], .2); b.box(-3, 3, 30, 39, -80, -75, [.10, .13, .20], .2);
      for (let y = 12; y < 30; y += 3.4) for (let i = 0; i < 7; i++) for (const z of [-61.95, -74.05]) b.quad([[-9.6 + i * 2.9, y, z], [-8.4 + i * 2.9, y, z], [-8.4 + i * 2.9, y + 1.3, z], [-9.6 + i * 2.9, y + 1.3, z]], [.3, .3, .3], .5, 3); b.quad([[-12, 31.2, -62.9], [12, 31.2, -62.9], [12, 32.6, -62.9], [-12, 32.6, -62.9]], [.2, .24, .24], .6, 4);
    });
  }

  /* PVのカット割り。「湾岸サンライズ」の小節（1小節 20/9 秒）で切り、歌詞の景色を写す。レンズは 35mm 換算の mm */
  ST.shots = k => {
    const { lerp, from, course, road, main, mix, heroU, heroD, incar } = k, bar = n => n * 20 / 9, at = (u, l, y) => main(u, l, y);
    /* 低く寄るカット：横にほかの車がいたら反対がわ、それもだめなら後ろから */
    const low = { lens: [28, 28], init(s) { s.v = [[8.8, 6.8, 3.2], [8.8, 6.8, -3.2], [7.6, 6.6, .7]].find(([a, b, x]) => [0, .2, .4, .6, .8, 1].every(f => { const t = lerp(s.a, s.b, f), u = heroU(t) - lerp(a, b, f), d = heroD(t) + x; return Math.abs(d) < 5.2 && !k.near(t, u, d); })) || [7.6, 6.6, .7]; },
      cam(s, e, t) { const u = heroU(t), d = heroD(t), b = lerp(s.v[0], s.v[1], e); return [road(u - b, d + s.v[2], .85), road(u + 8, d, .8), .012]; } };
    const L = [
      /* 前奏：港の俯瞰と題字 → クレーンの下 → 横から並んで走る */
      [0, 4, { back: 3400, lens: [31, 37], haze: .8, init(s) { s.h = heroU(0); }, cam(s, e) { return [mix(at(s.h - 150, 66, 96), at(s.h - 90, 60, 74), e), mix(at(s.h + 330, -14, 0), at(s.h + 470, -10, 4), e), 0]; } }],
      [4, 6, { lens: [58, 64], init(s) { s.h = heroU(s.a); }, cam(s, e) { return [at(s.h - 26, -4.6, lerp(7.2, 6.6, e)), at(s.h + 130, 0, lerp(7, 8, e)), 0]; } }],
      [6, 8, { lens: [24, 25], cam(s, e, t) { const u = heroU(t), d = heroD(t); return [road(u + lerp(-6.2, -2.4, e), -5.2, 1.25), road(u + lerp(3, 2.2, e), d + 1, 1.1), .012]; } }],
      /* Aメロ「みぎてに ひかる よるの うみ／しおの かおりが ながれこむ」 */
      [8, 10, { lens: [34, 36], haze: .8, cam(s, e, t) { const u = heroU(t); return [at(u - lerp(74, 60, e), -34, lerp(36, 29, e)), at(u + 120, 62, 2), .05]; } }],
      [10, 12, incar(30)],
      /* 「はしの あかりを かぞえながら」：望遠で橋を引きよせる ／「ねむる まちを あとに する」：前からふり返る */
      [12, 14, { lens: [92, 100], cam(s, e, t) { const u = heroU(t); return [at(u - 34, -9.6, 2.7), at(u + 260, lerp(-3, -1, e), lerp(7.5, 9, e)), .02]; } }],
      [14, 16, { back: 3400, lens: [34, 38], cam(s, e, t) { const u = heroU(t); return [road(u + lerp(9.5, 12.5, e), lerp(3.0, 2.4, e), 1.25), road(u - 6, heroD(t) - lerp(1.6, 1.1, e), 1.9), .014]; } }],
      /* サビ1：海の上へ。空から橋へ向かう → 低く寄る → 車内 */
      [16, 20, { lens: [33, 38], haze: .7, cam(s, e, t) { const u = heroU(t); return [at(u - lerp(96, 60, e), lerp(64, 38, e), lerp(50, 24, e)), at(u + lerp(150, 210, e), lerp(-10, 0, e), lerp(4, 16, e)), .06]; } }],
      [20, 22, low],
      [22, 24, incar(33)],
      /* 間奏：ケーブルの外を並んで飛ぶ → 塔をくぐって見上げる → 海から橋の全景 */
      [24, 28, { lens: [34, 37], haze: .8, cam(s, e, t) { const u = heroU(t); return [at(u - lerp(46, 18, e), lerp(-44, -34, e), lerp(16, 7, e)), at(u + lerp(24, 10, e), 0, lerp(4, 3, e)), .05]; } }],
      [28, 32, { lens: [24, 24], cam(s, e, t) { const u = heroU(t); return [road(u - 10.5, heroD(t) * .5 + .5, 1.1), road(u + 34, 0, lerp(9.5, 6.5, e)), .012]; } }],
      [32, 36, { back: 3400, lens: [40, 47], haze: .5, cam(s, e) { return [[at(1330, -330, 0)[0], lerp(9, 17, e), at(1330, -330, 0)[2]], mix(at(2080, -40, 22), at(2160, -30, 22), e), .05]; } }],
      /* 最後のサビ「うみの むこうに ひが のぼる」：太陽と車を1つの画面に → 「きんいろの みちが のびて ゆくよ」：光の道 */
      [36, 38, { lens: [62, 84], cam(s, e, t) { const u = heroU(t); return [road(u - lerp(27, 34, e), 3.0, lerp(2.2, 2.8, e)), road(u + 200, lerp(-9, -17, e), lerp(3, 4.5, e)), .012]; } }],
      [38, 41, { lens: [34, 38], haze: .5, cam(s, e, t) { const u = heroU(t); return [at(u - lerp(82, 110, e), lerp(26, 52, e), lerp(20, 40, e)), at(u + lerp(150, 125, e), lerp(-50, -22, e), 0), .05]; } }],
      [41, 42.5, incar(34)],
      [42.5, 44, { back: 3400, lens: [36, 40], cam(s, e, t) { const u = heroU(t); return [road(u + lerp(8, 11, e), -4.4, .95), road(u - 2, heroD(t) + .5, 1.15), .014]; } }],
      /* 後奏：海の上から横顔 → 見送り */
      [44, 48, { lens: [58, 64], haze: .8, cam(s, e, t) { const u = heroU(t); return [at(u - lerp(34, 20, e), -58, lerp(7.5, 6, e)), at(u + lerp(2, 6, e), -4, 1.6), .03]; } }],
      [48, 54, { back: 3400, lens: [96, 100], init(s) { s.h = heroU(s.a); s.d = heroD(s.a); }, cam(s, e, t) { return [road(s.h - 40, s.d + 1.2, 2.3), road(heroU(t) + 160, lerp(0, -12, e), lerp(2.2, 5, e)), 0]; } }]
    ];
    return L.map(([a, b, c]) => [bar(a), bar(b), c]);
  };

  ST.place = function ({ put, rnd, rr, pick, HCOL }) {
    if (!W.js.crane) models(); const D = W.dots, light = (u, x, y, z, t) => D.push([u, x, y, z, t]), red = W.bayRed, W1 = [1, 1, 1], GY = T.GROUND;
    const on = (n, u, l, turn, s, c, y) => { const q = AD.at('main', u, l, {}); return put(n, u, q.x, q.z, q.h + (turn || 0), s || 1, c || W1, y) ? { x: q.x, z: q.z, h: q.h + (turn || 0) } : null; };
    const loc = (o, x, z) => [o.x + Math.cos(o.h) * x + Math.sin(o.h) * z, o.z - Math.sin(o.h) * x + Math.cos(o.h) * z];
    for (const d of W.bayDots) light(...d);
    /* 右の埠頭：コンテナの山とクレーン */
    for (let u = -780; u < 540; u += 32) for (const l of [36, 55, 74]) if (rnd() < .80) on('boxes' + Math.floor(rnd() * 3), u + rr(-1, 1), l, 0);
    for (const u of [-560, -350, -140, 60, 230, 420]) { const o = on('crane', u, 97, 0); if (!o) continue; for (const [x, y, z] of [[60, 44, 0], [36, 44, 0], [13, 42, -9], [13, 42, 9], [-13, 42, 9], [-13, 42, -9], [0, 13, 9], [-28, 47, 0]]) { const [a, b] = loc(o, x, z); light(u, a, GY + y - .8, b, .75); } for (const [x, y] of [[10, 73], [63, 47]]) { const [a, b] = loc(o, x, 0); red.push([a, GY + y, b]); } }
    for (let u = -800; u < 560; u += 64) for (const l of [28, 84]) { const q = AD.at('main', u, l, {}); light(u, q.x, 13, q.z, .55); }
    /* 海ぞいの道の灯 */
    for (let u = 600; u < 1290; u += 26) { const q = AD.at('main', u, right(u) - 3, {}); light(u, q.x, GY + 4.2, q.z, .2); }
    /* 左：倉庫・工場・タンク。奥に街 */
    const plants = [[-430, -120], [-150, -205], [330, -150], [640, -110], [720, -300], [1130, -165]], wheel = [905, -190];
    for (const [u, l] of plants) { const o = on('plant', u, l, rr(-.2, .2)); if (!o) continue;
      for (const [x, z, r, h] of [[-26, -8, 3.6, 44], [-18, 6, 2.9, 34], [-9, -10, 4.2, 27], [2, 8, 3.3, 52], [11, -6, 2.7, 38], [27, 4, 5.4, 20]]) for (let y = 7.8; y < h + 1; y += 8) for (const a of [.6, 2.7, 4.8]) { const [p, q] = loc(o, x + Math.cos(a + y) * r, z + Math.sin(a + y) * r); light(u, p, GY + y, q, rnd() < .6 ? .3 : .95); }
      for (let x = -32; x <= 32; x += 9) for (const y of [6.5, 18.5]) { const [p, q] = loc(o, x, -18.4); light(u, p, GY + y, q, .5); } for (const [x, z, h] of [[-32, 14, 74], [30, -14, 62]]) { const [p, q] = loc(o, x, z); red.push([p, GY + h + .6, q]); } }
    for (const [u, l] of [[-330, -90], [-295, -92], [-330, -126], [60, -80], [95, -82], [130, -84], [60, -116], [95, -118], [470, -92], [505, -94], [505, -130], [960, -88], [995, -90], [1030, -92], [960, -124], [995, -126]]) { const o = on('tank', u, l); if (o) for (const a of [0, 2.1, 4.2]) light(u, o.x + Math.cos(a) * 14.6, GY + 14.4, o.z + Math.sin(a) * 14.6, .4); }
    { const [u, l] = wheel, o = on('wheel0', u, l, 0); if (o) for (let i = 0; i < 48; i += 2) { const [p, q] = loc(o, 3.2, Math.sin(i / 48 * 6.2832) * 50); light(u, p, GY + 60 + Math.cos(i / 48 * 6.2832) * 50, q, 1); } }
    const far = (u, l) => plants.some(p => Math.abs(p[0] - u) < 62 && Math.abs(p[1] - l) < 46) || Math.hypot(wheel[0] - u, wheel[1] - l) < 74 || (u > 1230 + l * -.15);
    for (let u = -900; u < 1420; u += 30) for (let l = -46; l > -900; l -= 30) { if (far(u, l) || (l > -140 && ((u > -350 && u < -275) || (u > 40 && u < 150) || (u > 450 && u < 525) || (u > 940 && u < 1050)))) continue; const r = rnd(), t = Math.floor(rnd() * 4) * Math.PI / 2;
      const n = l > -250 ? (r < .26 ? pick(['factory', 'factory', 'shop', 'apart1']) : r < .32 ? 'boxes1' : 0) : r < .075 ? pick(['mansion0', 'mansion1', 'office0', 'office1', 'danchi']) : r < .085 ? 'tower' : r < .24 ? pick(['apart0', 'apart1', 'shop']) : r < .36 ? 'house' + Math.floor(rnd() * 4) : 0;
      if (n) on(n, u + rr(-5, 5), l + rr(-5, 5), t, 1, /boxes/.test(n) ? W1 : pick(HCOL)); if (rnd() < .22) { const q = AD.at('main', u, l + 14, {}); light(u, q.x, GY + rr(5, 9), q.z, rnd()); } }
    /* 道のすぐ左の並木 */
    for (let u = -880; u < 1080; u += 13) if (rnd() < .7) { const q = AD.at('main', u, -29 + rr(-2, 2), {}); put('broad', u, q.x, q.z, rr(0, 6), rr(.55, .85), [rr(.7, 1.2), rr(.8, 1.2), rr(.7, 1)]); }
    /* 沖の島の街 */
    for (let z = ISL[2] + 24; z < ISL[3] - 20; z += 36) for (let x = ISL[0] + 26; x < ISL[1] - 20; x += 42) { const r = rnd(), e = x < ISL[0] + 40 || z < ISL[2] + 40, X = x + rr(-8, 8), Z = z + rr(-8, 8), u = z + 60; if (r < .72) put(r < .10 ? 'tower' : r < .46 ? pick(['mansion0', 'mansion1', 'office0', 'office1']) : pick(['danchi', 'apart0', 'office1']), u, X, Z, Math.floor(rnd() * 4) * Math.PI / 2, 1, pick(HCOL)); if (e || rnd() < .25) for (let j = 0; j < 2; j++) light(u, (x < ISL[0] + 40 ? ISL[0] + 4 : X + 17), GY + rr(4, 9), (z < ISL[2] + 40 ? ISL[2] + 4 : Z + 17) + j * 15, rnd()); }
    /* 船 */
    for (const [u, l, h] of [[330, 270, .1], [1120, 420, 2.9], [1960, -420, 1.2], [2750, 520, -1.0], [3500, 300, 2.5]]) { const o = on('ship', u, l, h, 1, W1, SEA); if (o) { for (const [x, y, z] of [[0, 41, -77], [0, 19, 78], [-11, 30, -62], [11, 30, -62], [-12, 11, -30], [12, 11, -30], [-12, 11, 20], [12, 11, 20]]) { const [p, q] = loc(o, x, z); light(u, p, SEA + y, q, y > 35 ? 1 : .6); } } }
    D.sort((a, b) => a[0] - b[0]); W.lampDots('bayRed', red, 5, .55);
  };
})();

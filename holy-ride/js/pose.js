/* 滑る姿勢を毎フレーム作る：骨の付いた人（GLB）と板を受け取り、腰・背中・足・手の位置から骨の向きを解く。
   座標は「人の箱」の中（板の上面のまん中が原点・+X＝左足のほう・+Z＝つま先のほう・Y＝上）。数値はどれも m と rad */
(function () {
  const HR = window.HR, B = BABYLON, V3 = B.Vector3, Q = B.Quaternion;
  const v3 = (a) => new V3(a[0], a[1], a[2]);
  /** 骨の元の向き（dir・pole）を、新しい向きに回すクォータニオン */
  const frame = (d, p) => { const x = d.normalizeToNew(); let z = p.subtract(x.scale(V3.Dot(p, x))); if (z.lengthSquared() < 1e-6) z = V3.Cross(x, new V3(.3, .9, .2)); z.normalize(); const y = V3.Cross(z, x); return Q.RotationQuaternionFromAxis(x, y, z); };
  const turn = (d0, p0, d1, p1) => frame(d1, p1).multiply(Q.Inverse(frame(d0, p0)));
  const rot = (q, v) => { const r = new V3(); v.rotateByQuaternionToRef(q, r); return r; };
  const ax = (x, y, z, a) => Q.RotationAxis(new V3(x, y, z), a);

  // 姿勢の数値。前の足が左（+X）のときの形で書く。f＝前の手、b＝うしろの手。
  //  pel 腰の位置, tilt [前かがみ（つま先側へ）, 進む側へのかたむき, ひねり（+ で進む側を向く）], look [進む側を見る量, うつむき], f/b 手の位置（gf/gb があれば板の上の点）, bd 板の位置, br 板の向き [前上がり, つま先上がり, 横]
  const P = {
    ride: { pel: [-.02, .74, -.06], tilt: [.34, .05, .42], look: [1.25, .05], f: [.62, .98, .20], b: [-.50, .98, .05] },
    tuck: { pel: [-.02, .50, -.13], tilt: [.80, .10, .35], look: [1.3, -.25], f: [.50, .52, .34], b: [-.42, .62, -.06] },
    carveT: { pel: [0, .60, .02], tilt: [.10, .05, .45], look: [1.2, 0], f: [.62, .88, .26], b: [-.46, .72, .30] },
    carveH: { pel: [0, .56, -.24], tilt: [.62, .05, .50], look: [1.25, 0], f: [.62, .82, .20], b: [-.56, 1.02, -.12] },
    // リバースターン：返した後は後ろ（山側）を向いて、雪に手が届くほど倒しこむ
    revT: { pel: [0, .50, .06], tilt: [.16, -.10, -.55], look: [-.5, -.1], f: [.52, .62, .42], b: [-.60, .30, .52] },
    revH: { pel: [0, .44, -.34], tilt: [.50, -.10, -.35], look: [-.4, .1], f: [.62, .92, .16], b: [-.58, .34, -.46] },
    air: { pel: [0, .60, -.06], tilt: [.42, 0, .25], look: [1.0, .15], f: [.66, 1.02, .12], b: [-.66, 1.0, .02] },
    land: { pel: [-.02, .42, -.14], tilt: [.72, 0, .30], look: [1.2, -.1], f: [.66, .62, .30], b: [-.66, .70, .05] },
    pop: { pel: [-.05, .90, -.02], tilt: [.10, -.12, .25], look: [1.1, 0], f: [.62, 1.42, .16], b: [-.52, 1.30, .02] },
    rail: { pel: [0, .62, -.08], tilt: [.36, 0, .20], look: [1.2, .2], f: [.76, 1.02, .08], b: [-.76, 1.02, .02] },
    board: { pel: [0, .54, -.10], tilt: [.45, 0, .0], look: [1.45, .2], f: [.76, .96, .06], b: [-.74, 1.06, .0] },
    nosep: { pel: [.20, .56, -.06], tilt: [.36, .22, .2], look: [1.2, .2], f: [.86, .80, .06], b: [-.52, 1.22, .02], br: [-.24, 0, 0] },
    tailp: { pel: [-.20, .56, -.06], tilt: [.36, -.22, .2], look: [1.2, .2], f: [.56, 1.24, .06], b: [-.84, .82, .02], br: [.24, 0, 0] },
    down: { pel: [0, .50, -.16], tilt: [.5, .1, .1], look: [.2, .4], f: [.55, 1.1, .4], b: [-.6, 1.2, -.2] },
    win: { pel: [0, .86, -.03], tilt: [-.05, 0, .55], look: [.55, .1], f: [.42, 1.95, .12], b: [-.42, 1.95, .12] },
    spent: { pel: [0, .40, -.20], tilt: [.86, 0, .18], look: [1.5, 0], f: [.42, .16, .34], b: [-.40, .16, .30] },
    stand: { pel: [0, .86, -.03], tilt: [.10, 0, .35], look: [.7, 0], f: [.36, .82, .16], b: [-.36, .82, .10] },
    // つかむ
    // 前の手＝nose・mute・melon・method・japan、うしろの手＝indy・stale・tail。つかむ所は足のあいだ、その手の側の足のすぐ内（資料は CLAUDE.md 7 章）
    indy: { pel: [-.04, .40, -.17], tilt: [.86, -.10, .25], look: [1.1, .1], f: [.74, .98, -.10], gb: [-.11, .0, .15], br: [.05, 0, 0] },
    mute: { pel: [.05, .40, -.17], tilt: [.88, .12, -.06], look: [1.0, .1], b: [-.78, 1.04, -.14], gf: [.11, .0, .15], br: [.10, 0, 0] },
    melon: { pel: [.02, .40, .02], tilt: [.40, .28, .34], look: [1.1, .1], b: [-.70, 1.04, .22], gf: [.10, .0, -.155], br: [.05, 0, 0] },
    stale: { pel: [-.02, .40, .03], tilt: [.36, -.30, -.10], look: [1.2, .1], f: [.72, 1.08, .18], gb: [-.11, .0, -.155], br: [-.05, 0, 0] },
    // ノーズ・テールは、つかむほうの足を引き上げて板の端を手に近づけ、反対の足をのばす
    tail: { pel: [.02, .53, -.10], tilt: [.52, -.62, .0], look: [1.3, .15], f: [.70, 1.16, .14], gb: [-.73, .05, .02], br: [-.44, 0, 0], bd: [0, 0, 0] },
    nose: { pel: [-.02, .53, -.10], tilt: [.52, .62, .2], look: [1.1, 0], b: [-.74, 1.14, .06], gf: [.73, .05, .02], br: [.44, 0, 0] },
    method: { pel: [.04, .50, .16], tilt: [-.12, .26, .55], look: [1.3, .2], b: [-.62, 1.34, .24], gf: [.10, .0, -.155], br: [.12, -.95, .28], bd: [0, .10, -.24] },
    japan: { pel: [.04, .52, .06], tilt: [.42, .34, .05], look: [.9, .1], b: [-.66, 1.30, .20], gf: [.37, .0, .14], br: [-.10, -.80, -.20], bd: [.02, .08, -.28] },
    rocket: { pel: [.10, .46, -.14], tilt: [.62, .55, .55], look: [.9, 0], gf: [.74, .05, .07], gb: [.70, .05, -.07], br: [.52, 0, 0] }
  };
  P.chinkoSig = { pel: [0, .52, -.05], tilt: [.12, 0, .1], look: [.5, .2], f: [.98, 1.18, .12], b: [-.98, 1.18, .12] };   // 四股グラブ：両腕を大きく広げる
  P.gatasuSig = P.method;
  HR.POSES = P;
  /** 進む向き d・上 n から、人の箱の向き */
  HR.basis = (d, n) => { const z = V3.Cross(d, n).normalize(), x = V3.Cross(n, z).normalize(); return Q.RotationQuaternionFromAxis(x, n, z); };
  /** どちらの足が前か（+1＝左足）。空中では、飛び立ったときの前足をおぼえておく。
      回るたびに入れかえると、つかんでいる手まで途中で持ちかえてしまう。着地の直前に、つかんでいなければ新しい前足に合わせる */
  HR.frontFoot = (o, yaw, goofy, ttl) => { const now = Math.cos(yaw) > 0 !== goofy ? 1 : -1, a = o.mode === 'air' && o.air; if (!a) return now; if (!a.fw) a.fw = Math.cos(a.y0) > 0 !== goofy ? 1 : -1; if (!a.cur && a.t > .3 && ttl < .4) a.fw = now; return a.fw; };
  /** 空中の姿勢の重み */
  HR.airPose = (o, ttl, fw) => { const w = {}, c = o.air.cur; let add = null; if (c) w[o.zoneT > 0 && c.id === 'indy' ? o.id + 'Sig' : c.id] = 1; else { w.air = 1; if (o.air.t < .22) w.pop = 1.2; if (ttl < .35) w.land = 1.2 * (1 - ttl / .35); if (Math.abs(o.wf) > 1.5) w.tuck = .9; add = { tilt: [0, 0, HR.clamp(o.wy * .07, -.4, .4) * fw] }; } return { w, add }; };
  /** 宙返りの向き。横回転といっしょだと、軸がななめ（コーク）になる */
  HR.flipQ = (q, d, rt, flip, wy) => { if (Math.abs(flip) < 1e-3) return q; const k = HR.clamp(wy * .09, -.5, .5); return Q.RotationAxis(rt.scale(Math.cos(k)).add(d.scale(Math.sin(k))).normalize(), flip).multiply(q); };
  const KEYS = ['pel', 'tilt', 'look', 'f', 'b', 'bd', 'br'];
  const EDGE = .10;                                          // 足首の高さ（板の上面から）

  /** GLB の入れ物（AssetContainer の instantiate 結果）から人を作る */
  HR.Rig = class {
    constructor(root, board) {
      this.root = root; this.board = board; this.n = {}; root.getDescendants(false).concat(root).forEach(o => this.n[o.name.replace(/^Clone of /, '')] = o); root.computeWorldMatrix(true);
      const N = ['pelvis', 'spine', 'chest', 'neck', 'head']; for (const k of 'LR') N.push('clav' + k, 'uarm' + k, 'farm' + k, 'hand' + k, 'thigh' + k, 'shin' + k, 'foot' + k); this.names = N; this.q0 = {}; this.p0 = {}; this.par = {}; this.abs = {};
      const inv = B.Matrix.Invert(root.getWorldMatrix());
      for (const k of N) { const n = this.n[k]; n.computeWorldMatrix(true); const m = n.getWorldMatrix().multiply(inv), q = new Q(), p = new V3(); m.decompose(undefined, q, p); this.q0[k] = q; this.p0[k] = p; this.par[k] = n.parent && N.includes(n.parent.name) ? n.parent.name : null; n.rotationQuaternion = n.rotationQuaternion || Q.Identity(); }
      const par = this.n.pelvis.parent; par.computeWorldMatrix(true); const m = par.getWorldMatrix().multiply(inv), q = new Q(); m.decompose(undefined, q); this.parQ = q; this.parI = B.Matrix.Invert(m);
      this.len = (a, b) => V3.Distance(this.p0[a], this.p0[b]); this.cur = null; this.vel = {}; this.front = 1; this.blend = {}; this.t = 0; this.tip = {}; for (const k of 'LR') this.tip[k] = this.p0['hand' + k].subtract(this.p0['farm' + k]).normalize();
      this.scale = this.p0.pelvis.y / .88;
    }
    /** 目標の数値へばねのように近づける。w＝{姿勢の名前: 重み}、front＝+1 なら左足（+X）が前 */
    set(w, front, dt, add, k = 14) {
      const out = {}, tot = Object.values(w).reduce((a, b) => a + b, 0) || 1; let gf = 0, gb = 0; const g = { gf: [0, 0, 0], gb: [0, 0, 0] };
      for (const key of KEYS) out[key] = key === 'look' ? [0, 0] : [0, 0, 0];
      for (const n in w) { const p = P[n], a = w[n] / tot; for (const key of KEYS) { const s = p[key]; if (!s) { if (key === 'f' || key === 'b') { const d = key === 'f' ? [.5, .8, .1] : [-.5, .8, .1]; d.forEach((x, i) => out[key][i] += x * a); } continue; } s.forEach((x, i) => out[key][i] += x * a); } if (p.gf) { gf += a; p.gf.forEach((x, i) => g.gf[i] += x * a); } if (p.gb) { gb += a; p.gb.forEach((x, i) => g.gb[i] += x * a); } }
      if (add) for (const key in add) add[key].forEach((x, i) => out[key][i] += x);
      if (gf) g.gf = g.gf.map(x => x / gf); if (gb) g.gb = g.gb.map(x => x / gb);
      // 前の足が右のときは左右を入れかえる
      const m = front, T = { pel: [out.pel[0] * m, out.pel[1], out.pel[2]], tilt: [out.tilt[0], out.tilt[1] * m, out.tilt[2] * m], look: [out.look[0] * m, out.look[1]], bd: [out.bd[0] * m, out.bd[1], out.bd[2]], br: [out.br[0] * m, out.br[1], out.br[2] * m] };
      const F = [out.f[0] * m, out.f[1], out.f[2]], K = [out.b[0] * m, out.b[1], out.b[2]], GF = [g.gf[0] * m, g.gf[1], g.gf[2], gf], GB = [g.gb[0] * m, g.gb[1], g.gb[2], gb]; T.hL = m > 0 ? F : K; T.hR = m > 0 ? K : F; T.gL = m > 0 ? GF : GB; T.gR = m > 0 ? GB : GF;
      if (!this.cur) this.cur = T; else { const a = 1 - Math.exp(-dt * k); for (const key in T) T[key].forEach((x, i) => { const c = this.cur[key]; if ((key === 'gL' || key === 'gR') && i < 3 && c[3] < .05) c[i] = x; else c[i] += (x - c[i]) * a; }); }
      this.solve();
    }
    put(name, delta, pos) { this.abs[name] = delta.multiply(this.q0[name]); (this.D = this.D || {})[name] = delta; (this.W = this.W || {})[name] = pos; const n = this.n[name], pr = this.par[name]; n.rotationQuaternion.copyFrom(Q.Inverse(pr ? this.abs[pr] : this.parQ).multiply(this.abs[name])); if (!pr) V3.TransformCoordinatesToRef(pos, this.parI, n.position); }
    child(name, delta) { const p = this.par[name]; this.put(name, delta, this.W[p].add(rot(this.D[p], this.p0[name].subtract(this.p0[p])))); }
    limb(a, b, c, end, target, pole, pole0) {     // a→b→c の 2 本で target へ。返り値＝実際に届いた先
      const A = this.W[a], l1 = this.len(a, b), l2 = this.len(b, c); let d = target.subtract(A), L = d.length(); const mx = (l1 + l2) * .995; if (L > mx) { d.scaleInPlace(mx / L); L = mx; } if (L < Math.abs(l1 - l2) + .02) { d.scaleInPlace((Math.abs(l1 - l2) + .02) / L); L = d.length(); }
      const u = d.scale(1 / L), cs = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), sn = Math.sqrt(Math.max(0, 1 - cs * cs)); let p = pole.subtract(u.scale(V3.Dot(pole, u))); if (p.lengthSquared() < 1e-6) p = new V3(0, 0, 1); p.normalize(); const mid = A.add(u.scale(l1 * cs)).add(p.scale(l1 * sn)), endP = A.add(d);
      const d0 = this.p0[b].subtract(this.p0[a]), e0 = this.p0[c].subtract(this.p0[b]); this.put(a, turn(d0, pole0, mid.subtract(A), p), A); this.W[b] = mid; this.put(b, turn(e0, pole0, endP.subtract(mid), p), mid); this.W[c] = endP; return endP;
    }
    solve() {
      const c = this.cur, sc = this.scale, bq = ax(0, 1, 0, c.br[2]).multiply(ax(0, 0, 1, c.br[0])).multiply(ax(1, 0, 0, -c.br[1])), bp = v3(c.bd); this.board.position.copyFrom(bp); this.board.rotationQuaternion = bq;
      const onB = p => bp.add(rot(bq, v3(p)));
      // 胴：かたむきを腰・背骨・胸・首へ配る
      const T = (k, tw) => ax(0, 1, 0, c.tilt[2] * tw).multiply(ax(0, 0, 1, -c.tilt[1] * k)).multiply(ax(1, 0, 0, c.tilt[0] * k));
      this.put('pelvis', T(.42, .15), new V3(c.pel[0], c.pel[1] * (sc * .5 + .5), c.pel[2])); this.child('spine', T(.75, .45)); this.child('chest', T(1.12, .9)); this.child('neck', T(.8, 1).multiply(ax(1, 0, 0, -.1)));
      // 頭：進む側を見る（首のひねりには限りがある）
      const ty = HR.clamp(c.look[0], -1.35, 1.35), hq = ax(0, 1, 0, ty * .93).multiply(ax(1, 0, 0, c.tilt[0] * .10 + c.look[1])).multiply(ax(0, 0, 1, -c.tilt[1] * .3)); this.child('neck', Q.Slerp(this.D.neck, hq, .42)); this.child('head', Q.Slerp(this.D.neck, hq, .88));
      // 脚：足は板に付いたまま。ひざは足先の向き＋少し外
      for (const [k, s] of [['L', 1], ['R', -1]]) {
        const yaw = s * (s === 1 ? .26 : .16), fq = bq.multiply(ax(0, 1, 0, yaw)); this.W['thigh' + k] = this.W.pelvis.add(rot(this.D.pelvis, this.p0['thigh' + k].subtract(this.p0.pelvis)));
        const pole = rot(bq, new V3(s * .42, .12, 1)), an = onB([s * .26, EDGE * sc + .012, -.045]); const got = this.limb('thigh' + k, 'shin' + k, 'foot' + k, null, an, pole, new V3(0, 0, 1)); this.put('foot' + k, fq, got);
      }
      // 腕：手の先を目標（または板の点）へ。ひじは外・下・うしろ
      for (const [k, s] of [['L', 1], ['R', -1]]) {
        this.child('clav' + k, this.D.chest); const h = c['h' + k], g = c['g' + k]; this.W['uarm' + k] = this.W['clav' + k].add(rot(this.D['clav' + k], this.p0['uarm' + k].subtract(this.p0['clav' + k])));
        const free = v3(h), gw = HR.clamp(g[3], 0, 1); let tgt = free, hd = null; const S = this.W['uarm' + k];
        const hl = .055 * sc, gp = onB(g), dir = gp.subtract(S).normalize(); if (gw > .01) { tgt = V3.Lerp(free, gp.subtract(dir.scale(hl)), gw); hd = dir; }
        const pole = new V3(s * .55, -.55, -.55), p0 = new V3(0, 0, -1), got = this.limb('uarm' + k, 'farm' + k, 'hand' + k, null, tgt, pole, p0); let fd = got.subtract(this.W['farm' + k]).normalize(); if (hd) fd = V3.Lerp(fd, hd, gw * .7); this.put('hand' + k, turn(this.tip[k], p0, fd, V3.Lerp(pole, new V3(0, -.4, -1), .5)), got);
      }
    }
    bonePos(name, off) { const r = new V3(); V3.TransformCoordinatesToRef(this.W[name].add(rot(this.D[name], v3(off))), this.root.getWorldMatrix(), r); return r; }
  };

  /** 風になびく布（がたすのマフラー・ちんこうのふんどしの垂れ）。点のつながりを毎フレーム動かす */
  HR.Cloth = class {
    constructor(scene, rig, bone, off, o) {
      this.o = Object.assign({ n: 9, len: 1.0, w: .16, col: [.7, .05, .04], kn: 1 }, o); this.rig = rig; this.bone = bone; this.off = off; const n = this.o.n; this.p = [...Array(n)].map(() => new V3()); this.q = this.p.map(() => new V3()); this.init = false;
      const m = this.mesh = new B.Mesh('cloth', scene), vd = new B.VertexData(), idx = []; this.pos = new Float32Array(n * 2 * 3); this.nor = new Float32Array(n * 6); for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } vd.positions = this.pos; vd.normals = this.nor; vd.indices = idx; vd.applyToMesh(m, true); m.alwaysSelectAsActiveMesh = true;
      const mt = new B.StandardMaterial('cloth', scene); mt.diffuseColor = new B.Color3(...this.o.col); mt.specularColor = new B.Color3(.03, .03, .03); mt.backFaceCulling = false; mt.emissiveColor = new B.Color3(...this.o.col.map(x => x * .16)); m.material = mt; this.t = 0;
    }
    step(dt, vel, side) {
      const a = this.rig.bonePos(this.bone, this.off), p = this.p, q = this.q, o = this.o, seg = o.len / (o.n - 1); this.t += dt; if (!this.init || V3.DistanceSquared(a, p[0]) > 9) { p.forEach((x, i) => { x.copyFrom(a); x.y -= seg * i; q[i].copyFrom(x); }); this.init = true; }
      const sp = vel.length(), h = Math.min(dt, .033), wind = vel.scale(-1); p[0].copyFrom(a);
      for (let i = 1; i < o.n; i++) { const c = p[i].clone(), k = i / o.n, f = Math.sin(this.t * 17 - i * 1.1) * sp * .55 * k, g = Math.cos(this.t * 13 - i * .8) * sp * .40 * k; p[i].addInPlace(p[i].subtract(q[i]).scale(.86)); p[i].x += (wind.x * 2.4 + side.x * f * 2.2) * h * h * 8; p[i].y += (-9 + wind.y * 2.4 + g * 2) * h * h * 8 * .5; p[i].z += (wind.z * 2.4 + side.z * f * 2.2) * h * h * 8; q[i].copyFrom(c); q[i].addInPlace(vel.scale(h * .0)); }
      for (let it = 0; it < 5; it++) for (let i = 1; i < o.n; i++) { const d = p[i].subtract(p[i - 1]), l = d.length() || 1e-4; if (i === 1) p[i].subtractInPlace(d.scale((l - seg) / l)); else { const c = d.scale((l - seg) / l * .5); p[i].subtractInPlace(c); if (i > 1) p[i - 1].addInPlace(c); } p[0].copyFrom(a); }
      for (let i = 0; i < o.n; i++) { const w = o.w * (.75 + .35 * i / o.n) / 2, sx = side.x * w, sy = side.y * w + Math.sin(this.t * 11 + i) * w * .25, sz = side.z * w, k = i * 6; this.pos[k] = p[i].x - sx; this.pos[k + 1] = p[i].y - sy; this.pos[k + 2] = p[i].z - sz; this.pos[k + 3] = p[i].x + sx; this.pos[k + 4] = p[i].y + sy; this.pos[k + 5] = p[i].z + sz; }
      B.VertexData.ComputeNormals(this.pos, this.mesh.getIndices(), this.nor); for (let i = 1; i < this.nor.length; i += 3) if (this.nor[i] < 0) { this.nor[i] *= -1; this.nor[i - 1] *= -1; this.nor[i + 1] *= -1; } this.mesh.updateVerticesData('position', this.pos); this.mesh.updateVerticesData('normal', this.nor);
    }
  };
})();

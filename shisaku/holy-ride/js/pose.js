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
  //  pel 腰の位置, tilt [前かがみ（つま先側へ）, 進む側へのかたむき, ひねり（+ で進む側を向く）], look [進む側を見る量, うつむき], f/b 手の位置（gf/gb があれば板の上の点）, bd 板の位置, br 板の向き [前上がり, つま先上がり, 横], bn 板のしなり [＋で先が浮く（テールに乗る）・－で後ろが浮く, 両はしが反る]
  const P = {
    ride: { pel: [-.02, .74, -.06], tilt: [.34, .05, .42], look: [1.25, .05], f: [.62, .98, .20], b: [-.50, .98, .05] },
    tuck: { pel: [-.02, .50, -.13], tilt: [.80, .10, .35], look: [1.3, -.25], f: [.50, .52, .34], b: [-.42, .62, -.06] },
    carveT: { pel: [0, .60, .02], tilt: [.10, .05, .45], look: [1.2, 0], f: [.62, .88, .26], b: [-.46, .72, .30] },
    carveH: { pel: [0, .56, -.24], tilt: [.62, .05, .50], look: [1.25, 0], f: [.62, .82, .20], b: [-.56, 1.02, -.12] },
    // アルペン（資料は CLAUDE.md 7 章）：両足とも先のほうを向くので、胸も進むほうを向く。深く倒し、腰は雪のすぐ上、内側の手が雪をなでる。外側の手は前へ上げてつり合いを取る
    //  cf・cb（前の手・うしろの手）は、肩から見た手の場所 [外, 上, 前]（胸の向きが基準、腕の長さ＝1）。胸が板の先を向くので、板の向きで書くと肩とひじがねじれる
    alpR: { pel: [-.02, .68, -.02], tilt: [.30, .12, 1.0], look: [1.35, .02], cf: [.48, -.38, .56], cb: [.46, -.42, .54] },
    alpT: { pel: [.02, .50, .07], tilt: [.14, .16, 1.0], look: [1.35, .05], cf: [.34, -.30, .68], cb: [.58, -.52, .38] },
    alpH: { pel: [.02, .47, -.19], tilt: [.46, .14, 1.05], look: [1.35, .05], cf: [.62, -.52, .30], cb: [.16, -.36, .74] },
    // アルペンのときに入れかわる姿勢（名前＋A）：加速・空中・着地・踏み切り
    tuckA: { pel: [-.02, .50, -.11], tilt: [.80, .10, .95], look: [1.35, -.25], cf: [.06, -.46, .62], cb: [.06, -.46, .62] },
    airA: { pel: [0, .58, -.05], tilt: [.42, .04, .85], look: [1.25, .10], cf: [.60, -.34, .48], cb: [.60, -.36, .44] },
    landA: { pel: [-.02, .42, -.12], tilt: [.64, .05, .90], look: [1.3, -.1], cf: [.54, -.42, .54], cb: [.54, -.44, .50], bn: [0, .20] },
    popA: { pel: [-.05, .86, -.02], tilt: [.14, -.08, .85], look: [1.2, 0], cf: [.44, -.02, .76], cb: [.48, -.08, .70], bn: [.45, 0] },
    // リバースターン：返した後は後ろ（山側）を向いて、雪に手が届くほど倒しこむ
    revT: { pel: [0, .50, .06], tilt: [.16, -.10, -.55], look: [-.5, -.1], f: [.52, .62, .42], b: [-.60, .30, .52] },
    revH: { pel: [0, .44, -.34], tilt: [.50, -.10, -.35], look: [-.4, .1], f: [.62, .92, .16], b: [-.58, .34, -.46] },
    air: { pel: [0, .60, -.06], tilt: [.42, 0, .30], look: [1.0, .15], f: [.52, .84, .24], b: [-.50, .90, .06] },
    land: { pel: [-.02, .42, -.14], tilt: [.72, 0, .30], look: [1.2, -.1], f: [.66, .62, .30], b: [-.66, .70, .05], bn: [0, .20] },
    pop: { pel: [-.05, .90, -.02], tilt: [.10, -.12, .25], look: [1.1, 0], f: [.62, 1.42, .16], b: [-.52, 1.30, .02], bn: [.45, 0] },
    // まっすぐ乗る（50-50）：ひざをゆるく曲げ、背中は立てる。ひじを曲げ、前の手は出口側、うしろの手はテールの上で、腰の高さ
    rail: { pel: [0, .66, -.09], tilt: [.34, 0, .42], look: [1.3, .06], f: [.44, .76, .30], b: [-.42, .76, .06] },
    // 横向きに滑る（資料は CLAUDE.md 7 章）。slideB＝胸が進むほう：出口を正面に見て、前の手を出口へのばす。
    // slideF＝背中が進むほう：上半身だけを逆へひねり、前の肩ごしに出口を見る。前の手は出口側へ低く、うしろの手は胸の前。slideS＝回すとき。どれも、ひじを曲げて手を腰の高さに置く（真横に広げると、うしろから見て かかしに見える）
    slideB: { pel: [-.02, .58, -.14], tilt: [.58, .04, -.30], look: [-.05, -.12], f: [.30, .70, .50], b: [-.46, .76, .14] },
    slideF: { pel: [.03, .57, -.15], tilt: [.60, .08, 1.05], look: [2.2, .05], f: [.40, .60, -.36], b: [-.16, .82, .48] },
    slideS: { pel: [0, .59, -.11], tilt: [.44, 0, 0], look: [0, .02], f: [.36, .74, .30], b: [-.36, .74, .30] },
    // プレス：腰を踏む足の外まで運び、背中は立てたまま、浮かせる足をのばす。板は足のあいだで曲がり、踏んでいる側は面に平らに付く
    nosep: { pel: [.33, .60, -.09], tilt: [.32, .04, .2], look: [1.2, .2], f: [.92, .92, .06], b: [-.40, 1.24, .02], bn: [-1, 0] },
    tailp: { pel: [-.33, .60, -.09], tilt: [.32, -.04, .2], look: [1.2, .2], f: [.42, 1.26, .06], b: [-.92, .92, .02], bn: [1, 0] },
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
  /** 踏み切る前の予備動作（上半身だけ）。x＝左右の入力（-1〜1）, tl＝ふちまでの秒, at＝飛んでからの秒（まだなら負）。
      はじめに入力の逆へ巻き、ふちの手前でほどいて、入力のほう（回るほう）へ先に振り出す。返り値 [胴と腕のひねり（回るほうが yaw と同じ符号）, 沈みこみ 0〜1, 顔を向ける量] */
  const sst = (a, b, x) => { const k = HR.clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  HR.windup = (x, tl, at) => { const s = -Math.sign(x) * sst(.22, .65, Math.abs(x)), a = sst(1.15, .75, tl), b = at >= 0 ? 1 - sst(.06, .34, at) : sst(.56, .22, tl); return at >= 0 ? [s * 1.0 * b, 0, s * .4 * b] : [s * (-.95 * a * (1 - b) + 1.0 * b), a * (1 - b) * Math.abs(s), s * .4 * b]; };
  /** windup を、姿勢に足す値（add）へ入れる。fw＝前の足 */
  HR.addWind = (add, w, fw) => { add = add || {}; const t = add.tilt || [0, 0, 0], p = add.pel || [0, 0, 0]; add.tilt = [t[0] + w[1] * .06, t[1], t[2] + w[0] * fw]; add.pel = [p[0], p[1] - w[1] * .05, p[2]]; add.look = [((add.look || [0])[0]) + w[2] * fw, 0]; add.sw = w[0] * .9; return add; };
  /** レールの上の姿勢。q＝人の箱の向き、d＝進む向き。前の足は、乗ったときの向き（rail.base）で決める（真横では、どちらが前か決まらないため） */
  HR.railFront = (o, goofy) => Math.cos(o.rail.base) > 0 !== goofy ? 1 : -1;
  HR.railPose = (o, fw, q, d, t) => {
    const k = o.rail.cur, w = {}, l = new V3(), sw = .6 + .4 * Math.sin(t * 1.7), add = { tilt: [Math.sin(t * 6) * .035, Math.sin(t * 4.3) * .05 * sw, 0], f: [0, Math.sin(t * 4.3 + .6) * .05 * sw, 0], b: [0, -Math.sin(t * 4.3 + .6) * .05 * sw, 0] }; d.rotateByQuaternionToRef(Q.Inverse(q), l);
    if (k === 'nose' || k === 'tail') w[k + 'p'] = 1;
    else if (k === 'spin') { const a = Math.atan2(l.x, l.z), s = Math.sign(o.wy) || 1; w.slideS = 1; const c = HR.clamp(o.wy * .14, -1, 1); add.tilt[2] = c * .5 * fw; for (const [h, e] of [['f', fw], ['b', -fw]]) add[h] = [-e * fw * .06 * c * e, .06 * c * e, -.24 * c * e]; add.look = [(Math.abs(a) < 1.5 ? a : s * 1.4) * fw, 0]; }   // 回すとき：胸が先に回り、目は出口を追う。見えなくなったら、回る先から先に見つけにいく
    else { const s = Math.min(1, Math.abs(l.z) * 1.05); w.rail = 1 - s + .001; w[l.z > 0 ? 'slideB' : 'slideF'] = s; }
    return { w, add };
  };
  /** 宙返りの向き。横回転といっしょだと、軸がななめ（コーク）になる */
  HR.flipQ = (q, d, rt, flip, wy) => { if (Math.abs(flip) < 1e-3) return q; const k = HR.clamp(wy * .09, -.5, .5); return Q.RotationAxis(rt.scale(Math.cos(k)).add(d.scale(Math.sin(k))).normalize(), flip).multiply(q); };
  /** フロントサイドのコークスクリュー：体が一周せず、ななめに倒れて頭が下になり、横へ回りこんで起きてくる（深さ CK、倒れる向きの回りこみ CW）。
      後ろ宙返りの 2 回目まで。倒れる向きは 2 回目へつづけて回りこみ、勢いのあるあいだはつなぎ目で起ききらない（CS）。2 回目は坂の向きのぶん深く見えるので、少し浅くする。
      ck：{m：0〜1 の効き, s：回る向き, k：つなぎ目の勢い 0〜1}。flip が 0 と、着地で止まる 1 周・2 周のところで、ふつうの宙返りとぴったり同じ向きになる */
  const CK = 2.15, CW = 1.75, CS = .38, TAU = 2 * Math.PI;
  HR.corkQ = (q, d, rt, flip, wy, ck) => { const a = HR.flipQ(q, d, rt, flip, wy); if (ck.m < .01 || flip <= 0 || flip >= 2 * TAU) return a; const u = flip / TAU, e = Math.pow(Math.abs(Math.sin(Math.PI * u)), 1.25), j = CS * (ck.k || 0) * Math.exp(-(((u - 1) / .17) ** 2)), t = CK * (1 - .09 * HR.clamp((u - 1) * 2, 0, 1)) * (e + j * (1 - e)), h = rt.clone(); h.rotateByQuaternionToRef(Q.RotationAxis(V3.Up(), ck.s * CW * u), h); return Q.Slerp(a, Q.RotationAxis(h, t).multiply(q), ck.m); };
  HR.corkStep = (ck, o, goofy, flip, dt) => { const a = o.mode === 'air' && o.air, on = a && (!a.bm || a.bm.nf === 2 && a.bm.tf > 0) && !a.pipe && flip < 2 * TAU && Math.abs(o.wy) > 1.2 && (o.wy > 0) === ((Math.cos(a.y0) > 0) !== goofy) ? 1 : 0; if (on) ck.s = Math.sign(o.wy); ck.k = (ck.k || 0) + (HR.clamp(((o.wf || 0) - 3.4) / 1.2, 0, 1) - (ck.k || 0)) * (1 - Math.exp(-dt * 14)); ck.m = Math.abs(flip) < .2 ? on : ck.m + ((a && Math.abs(o.wy) <= 1.2 ? ck.m : on) - ck.m) * (1 - Math.exp(-dt * 7)); return ck; };
  const KEYS = ['pel', 'tilt', 'look', 'f', 'b', 'bd', 'br', 'bn'];
  const BEND = .40, FT = .26;                                // いちばんしならせたときの板の角度（浮いた側）、足の場所
  const ss = x => { x = HR.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const EDGE = .10;                                          // 足首の高さ（板の上面から）

  /** GLB の入れ物（AssetContainer の instantiate 結果）から人を作る */
  HR.Rig = class {
    constructor(root, board) {
      this.root = root; this.board = board; this.n = {}; root.getDescendants(false).concat(root).forEach(o => this.n[o.name.replace(/^Clone of /, '')] = o); root.computeWorldMatrix(true);
      const N = ['pelvis', 'spine', 'chest', 'neck', 'head']; for (const k of 'LR') N.push('clav' + k, 'uarm' + k, 'farm' + k, 'hand' + k, 'thigh' + k, 'shin' + k, 'foot' + k); this.names = N; this.q0 = {}; this.p0 = {}; this.par = {}; this.abs = {};
      const inv = B.Matrix.Invert(root.getWorldMatrix());
      for (const k of N) { const n = this.n[k]; n.computeWorldMatrix(true); const m = n.getWorldMatrix().multiply(inv), q = new Q(), p = new V3(); m.decompose(undefined, q, p); this.q0[k] = q; this.p0[k] = p; this.par[k] = n.parent && N.includes(n.parent.name) ? n.parent.name : null; n.rotationQuaternion = n.rotationQuaternion || Q.Identity(); }
      const par = this.n.pelvis.parent; par.computeWorldMatrix(true); const m = par.getWorldMatrix().multiply(inv), q = new Q(); m.decompose(undefined, q); this.parQ = q; this.parI = B.Matrix.Invert(m);
      this.len = (a, b) => V3.Distance(this.p0[a], this.p0[b]); this.cur = null; this.soft = 1; this.vel = {}; this.front = 1; this.blend = {}; this.t = 0; this.tip = {}; for (const k of 'LR') this.tip[k] = this.p0['hand' + k].subtract(this.p0['farm' + k]).normalize();
      this.scale = this.p0.pelvis.y / .88; this.boots();
    }
    /** ブーツの筒を、すねといっしょに動かす。GLB では足の骨だけに付いているので、足首より上を少しずつすねの骨へ移す（足首で曲がる） */
    boots() {
      for (const m of this.root.getChildMeshes()) {
        if (!/boots/.test(m.name) || !m.skeleton || !m.getTotalVertices()) continue; const J = m.getVerticesData('matricesIndices'), W = m.getVerticesData('matricesWeights'), P = m.getVerticesData('position'), nm = m.skeleton.bones.map(b => b.name.replace(/^Clone of /, '')); if (!J || !W) continue; const j2 = Float32Array.from(J), w2 = Float32Array.from(W);
        for (let v = 0; v < P.length / 3; v++) { let a = 0; for (let i = 1; i < 4; i++) if (W[v * 4 + i] > W[v * 4 + a]) a = i; const n = nm[J[v * 4 + a]] || '', s = nm.indexOf('shin' + n.slice(-1)); if (n.slice(0, 4) !== 'foot' || s < 0) continue; const y0 = this.p0[n].y, k = ss((P[v * 3 + 1] - y0 + .015) / .10); j2.set([J[v * 4 + a], s, 0, 0], v * 4); w2.set([1 - k, k, 0, 0], v * 4); }
        m.setVerticesData('matricesIndices', j2); m.setVerticesData('matricesWeights', w2);
      }
    }
    /** 目標の数値へばねのように近づける。w＝{姿勢の名前: 重み}、front＝+1 なら左足（+X）が前 */
    set(w, front, dt, add, k = 14) {
      const out = {}, tot = Object.values(w).reduce((a, b) => a + b, 0) || 1; let gf = 0, gb = 0; const g = { gf: [0, 0, 0], gb: [0, 0, 0] }, ch = { cf: [0, 0, 0, 0], cb: [0, 0, 0, 0] };
      for (const key of KEYS) out[key] = key === 'look' || key === 'bn' ? [0, 0] : [0, 0, 0];
      for (const n in w) { const p = this.alp && P[n + 'A'] || P[n], a = w[n] / tot; for (const h in ch) if (p[h]) { p[h].forEach((x, i) => ch[h][i] += x * a); ch[h][3] += a; } for (const key of KEYS) { const s = p[key]; if (!s) { if (key === 'f' || key === 'b') { const d = key === 'f' ? [.5, .8, .1] : [-.5, .8, .1]; d.forEach((x, i) => out[key][i] += x * a); } continue; } s.forEach((x, i) => out[key][i] += x * a); } if (p.gf) { gf += a; p.gf.forEach((x, i) => g.gf[i] += x * a); } if (p.gb) { gb += a; p.gb.forEach((x, i) => g.gb[i] += x * a); } }
      if (add) for (const key in add) if (out[key]) add[key].forEach((x, i) => out[key][i] += x);
      if (gf) g.gf = g.gf.map(x => x / gf); if (gb) g.gb = g.gb.map(x => x / gb);
      // 前の足が右のときは左右を入れかえる
      const m = front, T = { pel: [out.pel[0] * m, out.pel[1], out.pel[2]], tilt: [out.tilt[0], out.tilt[1] * m, out.tilt[2] * m], look: [out.look[0] * m, out.look[1]], bd: [out.bd[0] * m, out.bd[1], out.bd[2]], br: [out.br[0] * m, out.br[1], out.br[2] * m] }, BN = [out.bn[0] * m * this.soft, out.bn[1] * this.soft];
      const F = [out.f[0] * m, out.f[1], out.f[2]], K = [out.b[0] * m, out.b[1], out.b[2]], GF = [g.gf[0] * m, g.gf[1], g.gf[2], gf], GB = [g.gb[0] * m, g.gb[1], g.gb[2], gb]; if (add && add.sw) { const c = Math.cos(add.sw), s = Math.sin(add.sw), px = T.pel[0], pz = T.pel[2]; const e = Math.abs(add.sw), R = 1 + .32 * e; for (const h of [F, K]) { const x = (h[0] - px) * R, z = (h[2] - pz) * R; h[1] += .17 * e; h[0] = px + x * c + z * s; h[2] = pz - x * s + z * c; } } T.hL = m > 0 ? F : K; T.hR = m > 0 ? K : F; for (const h in ch) if (ch[h][3]) for (let i = 0; i < 3; i++) ch[h][i] /= ch[h][3]; T.cL = m > 0 ? ch.cf : ch.cb; T.cR = m > 0 ? ch.cb : ch.cf; T.gL = m > 0 ? GF : GB; T.gR = m > 0 ? GB : GF;
      if (!this.cur) this.cur = T; else { const a = 1 - Math.exp(-dt * k); for (const key in T) T[key].forEach((x, i) => { const c = this.cur[key]; if (/^[gc][LR]$/.test(key) && i < 3 && (c[3] < .05 || key[0] === 'c' && !T[key][3])) { if (T[key][3]) c[i] = x; } else c[i] += (x - c[i]) * a; }); }
      // しなりは、はずむばね。戻るときに少しふるえる
      { const e = this.bn = this.bn || BN.slice(), u = this.bv = this.bv || [0, 0], n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let j = 0; j < n; j++) for (let i = 0; i < 2; i++) { u[i] += ((BN[i] - e[i]) * 620 - u[i] * 24) * h; e[i] += u[i] * h; } }
      this.solve();
    }
    /** 板のしなり：まん中の線を曲げる。x→[曲げたあとの x, 高さ, 角度]。いちばん低い所が、雪や棒の面にのる */
    curve() {
      const [p, s] = this.bn || [0, 0], N = 64, l = this.lut = this.lut || [...Array(N + 1)].map(() => [0, 0, 0]), dx = 1.6 / N, th = x => BEND * p * (p > 0 ? ss((x + .52) / .74) : ss((.52 - x) / .74)) + s * x / .78, c = N / 2; l[c][0] = l[c][1] = 0; l[c][2] = th(0);
      for (const g of [1, -1]) for (let i = 1; i <= c; i++) { const a = l[c + g * (i - 1)], b = l[c + g * i], x = g * i * dx, t = th(x - g * dx / 2); b[0] = a[0] + g * dx * Math.cos(t); b[1] = a[1] + g * dx * Math.sin(t); b[2] = th(x); }
      let mn = 9; for (let i = 0; i <= N; i++) if (Math.abs(i - c) * dx < .56) mn = Math.min(mn, l[i][1]); for (const q of l) q[1] -= mn; this.bent = Math.abs(p) > .004 || Math.abs(s) > .004;
    }
    /** 板の上の点（まっすぐなときの場所）を、しなった板の上へ */
    onBend(x, y, o) { const N = 64, u = (x + .8) * N / 1.6, i = Math.floor(HR.clamp(u, 0, N - .001)), f = u - i, a = this.lut[i], b = this.lut[i + 1], t = a[2] + (b[2] - a[2]) * f; o[0] = a[0] + (b[0] - a[0]) * f - Math.sin(t) * y; o[1] = a[1] + (b[1] - a[1]) * f + Math.cos(t) * y; o[2] = t; return o; }
    /** 板の形を曲げる。金具は硬いので、足の場所でまるごと傾ける。名前が gh… の写し（ゾーンの輪郭線）は、元の板と形を共有しているので飛ばす */
    flex() {
      const key = this.bent ? this.bn[0].toFixed(3) + this.bn[1].toFixed(3) : '', o = [0, 0, 0]; for (const m of this.board.getChildMeshes()) {
        if (/^gh[ofl]/.test(m.name) || (m._bk || '') === key || !m.getTotalVertices()) continue; m._bk = key; if (!m._bp) { m._bp = Float32Array.from(m.getVerticesData('position')); m._bn = Float32Array.from(m.getVerticesData('normal')); m._bq = m._bp.slice(); m._br = m._bn.slice(); m.setVerticesData('position', m._bq, true); m.setVerticesData('normal', m._br, true); }
        const P = m._bp, M = m._bn, A = m._bq, R = m._br, rigid = m.material && /bind/.test(m.material.name); if (!key) { A.set(P); R.set(M); } else for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1]; let t; if (rigid) { const f = x > 0 ? FT : -FT; this.onBend(f, 0, o); t = o[2]; const c = Math.cos(t), s = Math.sin(t); A[i] = o[0] + (x - f) * c - y * s; A[i + 1] = o[1] + (x - f) * s + y * c; } else { this.onBend(x, y, o); t = o[2]; A[i] = o[0]; A[i + 1] = o[1]; } const c = Math.cos(t), s = Math.sin(t); R[i] = M[i] * c - M[i + 1] * s; R[i + 1] = M[i] * s + M[i + 1] * c; }
        m.updateVerticesData('position', A); m.updateVerticesData('normal', R);
      }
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
      this.curve(); this.flex(); const ob = [0, 0, 0], onB = p => { this.onBend(p[0], p[1], ob); return bp.add(rot(bq, new V3(ob[0], ob[1], p[2]))); };
      // 胴：かたむきを腰・背骨・胸・首へ配る
      const T = (k, tw) => ax(0, 1, 0, c.tilt[2] * tw).multiply(ax(0, 0, 1, -c.tilt[1] * k)).multiply(ax(1, 0, 0, c.tilt[0] * k));
      this.put('pelvis', T(.42, .15), new V3(c.pel[0], c.pel[1] * (sc * .5 + .5), c.pel[2])); this.child('spine', T(.75, .45)); this.child('chest', T(1.12, .9)); this.child('neck', T(.8, 1).multiply(ax(1, 0, 0, -.1)));
      // 頭：進む側を見る（首のひねりには限りがある）
      const lm = Math.max(1.35, 1.35 + Math.sign(c.look[0]) * c.tilt[2] * .9), ty = HR.clamp(c.look[0], -lm, lm), hq = ax(0, 1, 0, ty * .93).multiply(ax(1, 0, 0, c.tilt[0] * .10 + c.look[1])).multiply(ax(0, 0, 1, -c.tilt[1] * .3)); this.child('neck', Q.Slerp(this.D.neck, hq, .42)); this.child('head', Q.Slerp(this.D.neck, hq, .88));
      // 脚：足は板に付いたまま。ひざは足先の向き＋少し外
      for (const [k, s] of [['L', 1], ['R', -1]]) {
        const yaw = this.alp ? this.alp * (s === this.alp ? .98 : .88) : s * (s === 1 ? .26 : .16), fb = bq.multiply(ax(0, 0, 1, this.onBend(s * FT, 0, ob)[2])), fq = fb.multiply(ax(0, 1, 0, yaw)); this.W['thigh' + k] = this.W.pelvis.add(rot(this.D.pelvis, this.p0['thigh' + k].subtract(this.p0.pelvis)));
        const pole = rot(bq, this.alp ? new V3(this.alp * 1.1 + s * .12, .12, .75) : new V3(s * .42, .12, 1)), an = onB([s * FT, EDGE * sc + .012, -.045]); const got = this.limb('thigh' + k, 'shin' + k, 'foot' + k, null, an, pole, new V3(0, 0, 1)); this.put('foot' + k, fq, got);
      }
      // 腕：手の先を目標（または板の点）へ。ひじは外・下・うしろ
      for (const [k, s] of [['L', 1], ['R', -1]]) {
        this.child('clav' + k, this.D.chest); const h = c['h' + k], g = c['g' + k]; this.W['uarm' + k] = this.W['clav' + k].add(rot(this.D['clav' + k], this.p0['uarm' + k].subtract(this.p0['clav' + k])));
        let free = v3(h), S = this.W['uarm' + k]; const gw = HR.clamp(g[3], 0, 1), cv = c['c' + k], cw = HR.clamp(cv[3], 0, 1) * (1 - gw), dq = this.D.chest; let tgt, hd = null;
        if (cw > .001) {   // 胸を基準にした腕：鎖骨を手のほうへ少し送ってから、肩・ひじを解く
          const al = this.len('uarm' + k, 'farm' + k) + this.len('farm' + k, 'hand' + k), o = rot(dq, new V3(s * cv[0], cv[1], cv[2]).scale(al)), a0 = new V3(s * .35, -.94, 0), a1 = new V3(s * cv[0], cv[1], cv[2]).normalize(), cq = new Q(); Q.FromUnitVectorsToRef(a0.normalize(), a1, cq);
          this.child('clav' + k, dq.multiply(Q.Slerp(Q.Identity(), cq, .16 * cw))); S = this.W['uarm' + k] = this.W['clav' + k].add(rot(this.D['clav' + k], this.p0['uarm' + k].subtract(this.p0['clav' + k]))); free = V3.Lerp(free, S.add(o), cw);
        } tgt = free;
        const hl = .055 * sc, gp = onB(g), dir = gp.subtract(S).normalize(); if (gw > .01) { tgt = V3.Lerp(free, gp.subtract(dir.scale(hl)), gw); hd = dir; }
        const pole = V3.Lerp(new V3(s * .55, -.55, -.55), rot(dq, new V3(s * .50, -.62, -.60)), cw), p0 = new V3(0, 0, -1), got = this.limb('uarm' + k, 'farm' + k, 'hand' + k, null, tgt, pole, p0); let fd = got.subtract(this.W['farm' + k]).normalize(); if (hd) fd = V3.Lerp(fd, hd, gw * .7); this.put('hand' + k, turn(this.tip[k], p0, fd, V3.Lerp(pole, V3.Lerp(new V3(0, -.4, -1), rot(dq, new V3(s * .9, .1, -.5)), cw), .5)), got);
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
      // とても速いときは、速い分だけ点をいっしょに運ぶ（布がゴムのように伸びないように）
      { const sp0 = vel.length(), c = 1 - Math.min(1, 24 / Math.max(1, sp0)); if (c > 0) { const m = a.subtract(p[0]).scale(c); for (let i = 1; i < o.n; i++) { p[i].addInPlace(m); q[i].addInPlace(m); } vel = vel.scale(1 - c); } }
      const sp = vel.length(), h = Math.min(dt, .033), wind = vel.scale(-1); p[0].copyFrom(a);
      for (let i = 1; i < o.n; i++) { const c = p[i].clone(), k = i / o.n, f = Math.sin(this.t * 17 - i * 1.1) * sp * .55 * k, g = Math.cos(this.t * 13 - i * .8) * sp * .40 * k; p[i].addInPlace(p[i].subtract(q[i]).scale(.86)); p[i].x += (wind.x * 2.4 + side.x * f * 2.2) * h * h * 8; p[i].y += (-9 + wind.y * 2.4 + g * 2) * h * h * 8 * .5; p[i].z += (wind.z * 2.4 + side.z * f * 2.2) * h * h * 8; q[i].copyFrom(c); q[i].addInPlace(vel.scale(h * .0)); }
      for (let it = 0; it < 5; it++) for (let i = 1; i < o.n; i++) { const d = p[i].subtract(p[i - 1]), l = d.length() || 1e-4; if (i === 1) p[i].subtractInPlace(d.scale((l - seg) / l)); else { const c = d.scale((l - seg) / l * .5); p[i].subtractInPlace(c); if (i > 1) p[i - 1].addInPlace(c); } p[0].copyFrom(a); }
      for (let i = 0; i < o.n; i++) { const w = o.w * (.75 + .35 * i / o.n) / 2, sx = side.x * w, sy = side.y * w + Math.sin(this.t * 11 + i) * w * .25, sz = side.z * w, k = i * 6; this.pos[k] = p[i].x - sx; this.pos[k + 1] = p[i].y - sy; this.pos[k + 2] = p[i].z - sz; this.pos[k + 3] = p[i].x + sx; this.pos[k + 4] = p[i].y + sy; this.pos[k + 5] = p[i].z + sz; }
      B.VertexData.ComputeNormals(this.pos, this.mesh.getIndices(), this.nor); for (let i = 1; i < this.nor.length; i += 3) if (this.nor[i] < 0) { this.nor[i] *= -1; this.nor[i - 1] *= -1; this.nor[i + 1] *= -1; } this.mesh.updateVerticesData('position', this.pos); this.mesh.updateVerticesData('normal', this.nor);
    }
  };
})();

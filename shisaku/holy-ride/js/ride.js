/* 滑る・跳ぶ・回る・つかむ・こする・着地・得点。画面を使わない（node のテストで自動運転できる）
   ride.step(dt, in) … in：x（左右 -1〜1）, y（上 -1・下 1）, jump（押している）, grab（つかむ向き [x,y] か null）, gid（つかみ方を直に決める）, zone・big（押した瞬間。big は大技）, gt（雪の上で技をする向き [x,y] か null）, tj（その向きが、ためるのと同じ指から来ている）
   出来ごとは ride.ev に積む（{t:'pop'|'air'|'land'|'crash'|'grab'|'rail'|'railoff'|'near'|'zone'|'score'|'finish'…}） */
(function (G) {
  const HR = G.HR, C = HR.course, T = HR.T, { clamp, sm } = HR, D = 180 / Math.PI, PI = Math.PI;
  HR.Ride = class {
    constructor(char, board) {   // board＝板（gear.js の番号）。無ければ基準の板
      this.ch = board && HR.boardCh ? HR.boardCh(HR.CHARS[char], board) : HR.CHARS[char]; this.slip = this.ch.slip || 1; this.press = this.ch.press || 1; this.float = this.ch.float ?? .3; this.alp = !!this.ch.alp; this.cv = null; this.id = char; const s = 6; this.p = C.pos(s, 0); this.v = [0, 0, -7]; this.n = [0, 1, 0]; C.normal(this.p[0], this.p[2], this.n);
      this.mode = 'ground'; this.head = 0; this.yaw = 0; this.flip = 0; this.wy = 0; this.wf = 0; this.t = 0; this.charge = 0; this.held = false; this.ev = []; this.lean = 0; this.tuck = 0;
      this.score = 0; this.combo = 0; this.mult = 1; this.comboT = 0; this.gauge = 0; this.zoneT = 0; this.used = {}; this.best = null; this.maxAir = 0; this.maxV = 0; this.crashes = 0; this.perfects = 0; this.tricks = []; this.trail = []; this.maxCombo = 0; this.dist = 0;
      this.boost = 1; this.boosting = false; this.sum = { spin: 0, height: 0, perf: 0, grab: 0, rail: 0 }; this.air = null; this.rail = null; this.railCd = 0; this.gt = null; this.rt = null; this.cue = null; this.safeT = 0; this.bigs = 0; this.edge = 0; this.gtLock = false; this.heldTj = false; this.chain = new Set(); this.sum.ground = 0; this.done = false; this.seen = new Set();
      this.easy = false;   // 初心者モード（easy.js）
      this.nobig = false; this.kiN = 0;   // 大技なし（JUST のあとのスローと合図を出さない）。kiN：前に炎へ入ったときのコンボ
      this.ki = C.L === Infinity ? 1 : null; this.fire = 0; this.fires = 0; this.out = false; this.vio = false;   // 闘気（フリーライドだけ）。ki＝暖ののこり、fire＝炎ののこり秒
    }
    get s() { return -this.p[2]; } get u() { return this.p[0] - C.cx(this.s); } get speed() { return Math.hypot(...this.v); }
    get isSwitch() { return Math.cos(this.yaw) < 0; }
    emit(t, o) { this.ev.push(Object.assign({ t }, o)); }
    step(dt, I) {
      if (this.done) { this.glide(dt); return; }
      if (this.easy) I = HR.easy.input(this, I);
      this.t += dt; if (this.railCd > 0) this.railCd -= dt; if (this.safeT > 0) this.safeT -= dt;
      if (I.zone && this.gauge >= 1 && this.zoneT <= 0) { this.zoneT = T.zone; this.gauge = 0; this.emit('zone'); }
      const hold = this.cue || this.air && (this.air.ch || this.air.bm); if (this.zoneT > 0 && !(hold && this.zoneT < .1)) { this.zoneT -= dt; if (this.zoneT <= 0) this.emit('zoneoff'); }
      this.boosting = this.mode === 'ground' && (I.y < -.4 || I.boost) && this.boost > (this.boosting ? 0 : .12); this.boost = clamp(this.boost + (this.boosting ? -dt / T.boostT : dt / (this.alp ? T.alpRe : T.boostRe)), 0, 1); this.cvb = false;
      if (this.mode === 'ground') this.ground(dt, I); else if (this.mode === 'air') this.fly(dt, I); else if (this.mode === 'rail') this.slide(dt, I); else if (this.off) this.fall(dt); else this.tumble(dt);
      this.edgeOff();
      if (this.ki !== null) { this.spirit(dt); this.comboFire(); } if (this.done) return;
      if (this.ki === null) { if (!this.combo) { if (this.vio) { this.vio = false; this.emit('viooff'); } } else if (!this.vio && this.combo >= T.vio) { this.vio = true; this.emit('vio'); } }
      if (this.alp && this.mode !== 'air') { const k = T.alpV / Math.max(T.alpV, this.speed); if (k < 1) this.v = this.v.map(x => x * k); } this.held = I.jump; this.heldTj = !!I.tj; this.near(); this.maxV = Math.max(this.maxV, this.speed);
      if (this.mode === 'ground' && this.combo) { if (!this.rt && (!this.gt || this.gt.t > 3)) this.comboT -= dt; if (this.comboT <= 0) { this.emit('comboend', { n: this.combo }); this.combo = 0; this.mult = 1; this.chain.clear(); } }
      if (this.s > C.L - 95 && this.mode === 'ground') { this.endGround(true); this.yaw = this.nearest(this.yaw, PI); this.done = true; this.emit('finish'); }
    }
    /** 紫のオーラ：フリーライドは炎のあいだ。ふつうのコースは、コンボが T.vio までつづくか大技を決めると入り、コンボが切れるまで（見た目と演出だけで、速さや点は変わらない） */
    get purple() { return this.fire > 0 || this.vio; }
    /** 闘気：滑ると減る。ゾーン中と炎のあいだは減らない。炎は空中では消えない。0 になっても、空中の技が決まれば持ち直す */
    spirit(dt) {
      if (this.fire > 0) { if (this.zoneT <= 0) this.fire = Math.max(this.mode === 'air' ? .01 : 0, this.fire - dt); if (this.fire <= 0) this.emit('fireoff'); return; }
      if (this.zoneT <= 0 && this.t > 2) { const b = this.ki; this.ki = Math.max(0, b - dt / T.kiT0 * (1 + this.s / T.kiFar + (this.s / T.kiFar) ** 2)); if (b >= T.kiLow && this.ki < T.kiLow) this.emit('kilow'); }
      if (this.ki <= 0 && this.mode === 'ground') { this.endGround(); if (this.ki > 0) return; this.yaw = this.nearest(this.yaw, PI); this.charge = 0; this.boosting = false; this.cue = null; this.zoneT = 0; this.out = this.done = true; this.emit('kiout'); }
    }
    /** 大技なしのフリーライドは、コンボが T.vio つづくごとに炎に入る（のびる） */
    comboFire() { if (this.combo < this.kiN) this.kiN = 0; if (this.nobig && this.combo >= this.kiN + T.vio) { this.kiN = this.combo; this.ignite(); } }
    /** 滑っている途中で切りかえる（一時停止から）。出ている合図は消す */
    setNobig(on) { this.nobig = on; this.kiN = on ? this.combo : 0; if (on && this.air && this.air.ch) { this.air.ch = null; this.cue = null; } }
    ignite() { const re = this.fire > 0; this.ki = 1; this.fire = T.fire; if (!re) this.fires++; this.emit('fire', { re }); }
    glide(dt) { const k = Math.exp(-dt * 1.5); this.v[0] *= k; this.v[2] *= k; this.p[0] += this.v[0] * dt; this.p[2] += this.v[2] * dt; this.p[1] = C.H(this.p[0], this.p[2]); C.normal(this.p[0], this.p[2], this.n); this.tuck *= k; this.lean *= k; }
    ground(dt, I) {
      const v = this.v, n = this.n, p = this.p, ch = this.ch, zone = this.zoneT > 0; let sp = Math.hypot(...v);
      // ため
      if (I.jump) { if (!I.tj) this.charge = Math.min(1, this.charge + dt / T.charge); } else if (this.held && this.charge > 0) { if (this.heldTj && this.charge < .5) this.charge = 0; else return this.pop(false); }
      else this.charge = 0;
      this.tuck += ((I.jump || I.y < -.4 || I.boost ? 1 : 0) - this.tuck) * Math.min(1, dt * 10);
      this.reverse(dt, I, sp); this.butter(dt, I, sp);
      // 重力を面にそわせる
      const gn = -T.g * n[1]; v[0] += -gn * n[0] * dt; v[1] += (-T.g - gn * n[1]) * dt; v[2] += -gn * n[2] * dt;
      const sx = clamp(I.x, -1, 1), turn = sx * T.turn * ch.turn / (1 + sp / (this.alp ? T.alpTV : T.turnV)) * (I.jump ? .8 : 1) * (this.gt ? .6 : this.rt ? .45 : 1) * dt, c = Math.cos(turn), q = Math.sin(turn), vx = v[0]; v[0] = vx * c - v[2] * q; v[2] = vx * q + v[2] * c;
      this.lean += (sx - this.lean) * Math.min(1, dt * 8); this.edge += ((this.gt ? 0 : sx) - this.edge) * Math.min(1, dt / T.edgeT);
      // 壁ぎわの押し返し（森へ入りすぎない）・まん中へ戻す助け
      const u = this.u, w = C.w(this.s), over = Math.abs(u) - w - (C.pipe(this.s) > .3 ? 2 : C.mar(this.s) + (this.fire > 0 ? T.fireMar : 0)); if (over > 0) v[0] -= Math.sign(u) * Math.min(14, over * 3.2 + 3) * dt;
      // 抵抗
      const drag = (HR.lerp(T.drag, T.dragTuck, this.tuck) / (ch.speed * ch.speed)) * (zone && this.id === 'chinko' ? .78 : 1) * (this.fire > 0 ? T.fireDrag : 1); sp = Math.hypot(...v);
      let dec = drag * sp * sp + T.mu * T.g + Math.abs(sx) * (T.edge * this.slip + Math.max(0, this.slip - 1) * 1.5) + (Math.abs(u) > w * .85 && C.pipe(this.s) < .3 ? (.3 - this.float) * T.deep : 0) + (I.y > .5 ? T.brake : 0) + (this.gt ? T.gdrag : 0); if (zone && this.id === 'chinko') dec -= 1.5; if (this.boosting) dec -= T.boost * (zone ? T.zoneBoost : 1) * (I.boost ? 1 : -clamp(I.y, -1, 0));
      if (this.alp) dec = this.alpine(sp, sx, I, zone) + (Math.abs(u) > w * .85 && C.pipe(this.s) < .3 ? (.3 - this.float) * T.deep : 0) + (this.gt ? T.gdrag : 0);
      if (this.rt && this.rt.t < T.rtT) dec += (1 - this.rt.deep) * 14 * this.slip;   // 浅いまま返すと、板が横を向いてブレーキになる
      let ns = Math.max(sp - dec * dt, 0); if (ns < T.minV) ns = Math.min(T.minV, sp + 4 * dt); if (sp > 1e-3) { if (this.alp) ns = Math.min(ns, T.alpV); const k = ns / sp; v[0] *= k; v[1] *= k; v[2] *= k; }
      if (v[2] > -2) v[2] -= 9 * dt;
      // 進む → 地面から離れたか
      const y0 = p[1]; p[0] += v[0] * dt; p[2] += v[2] * dt; const by = y0 + v[1] * dt - .5 * T.g * dt * dt, hy = C.H(p[0], p[2]);
      const drop = by - hy, lim = .5 * T.stick * dt * dt + .012;
      if (drop > lim + sp * dt * (this.alp ? .24 : .16)) { p[1] = Math.max(by, hy); return this.takeoff(I, I.jump ? .82 : 0); }
      p[1] = hy; C.normal(p[0], p[2], n); const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; const s0 = Math.hypot(...v); v[0] -= n[0] * vn; v[1] -= n[1] * vn; v[2] -= n[2] * vn; const s1 = Math.hypot(...v); if (s1 > .1) { const k = HR.lerp(1, s0 / s1, .6); v[0] *= k; v[1] *= k; v[2] *= k; }
      if (this.alp) this.carve(dt, sx, sp); this.head = Math.atan2(v[0], -v[2]); this.tryRail(I); this.dist += sp * dt;
      this.hitTest(); if (this.mode !== 'ground') return;
      { const d = zone ? C.lipBig(this.s, this.u) : 1e9, t = d / Math.max(5, -v[2]); this.cue = t < T.cueT ? { k: 'lip', t, T: T.cueT, on: I.jump } : null; }
      // 沢のふちから飛び出す
      const pipe = C.pipe(this.s); if (pipe > .6 && this.mode === 'ground') { const vu = v[0]; if (Math.abs(this.u) > 7.9 && Math.sign(vu) === Math.sign(this.u) && v[1] + Math.abs(vu) * .5 > 1.5) { const up = Math.hypot(Math.max(0, v[1]), vu * .72); v[1] = Math.max(3.4, up) + (this.charge * 2.2); v[0] = -Math.sign(this.u) * .9; this.takeoff(I, 0, true); } }
    }
    /** アルペンボード：空気や曲がりで遅くならず、坂があるかぎり T.alpV へ近づく（曲がっているときのほうが速くなる）。返り値＝減らす速さ（重力の分は先に足してあるので、ここで引く） */
    alpine(sp, sx, I, zone) {
      const gr = sp > .1 ? -T.g * this.v[1] / sp : 0, f = gr > 0 ? clamp(gr / 3, .35, 1.5) : gr / 4, room = Math.max(0, 1 - (sp / T.alpV) ** 4), up = T.alpA * (f > 0 ? f * (1 + T.alpC * Math.abs(sx)) * room : f) + (this.boosting ? T.boost * (zone ? T.zoneBoost : 1) * (I.boost ? 1 : -clamp(I.y, -1, 0)) * room : 0);
      return gr - up + (I.y > .5 ? T.brake * (1 + sp / 30) : 0);
    }
    /** カービング：深く倒して曲がり続けると、切りかえたときに技として数える（アルペンだけ） */
    carve(dt, sx, sp) {
      const d = Math.abs(sx) > T.cvOn && !this.gt && !this.rt && sp > 14 ? Math.sign(sx) : 0, c = this.cv; if (c && c.d === d) { c.t += dt; if (d && c.t > T.cvLag && !this.boosting && this.boost < 1) { this.boost = Math.min(1, this.boost + dt / T.cvRe); this.cvb = true; } c.v = Math.max(c.v, sp); return; }
      this.cv = d ? { d, t: 0, v: sp, toe: (d > 0) === ((Math.cos(this.yaw) > 0) !== this.ch.goofy) } : null; if (c && c.t >= T.cvT) { const pt = (60 + 7 * c.v) * Math.min(2, c.t); this.sum.ground += pt; this.award((c.toe ? 'トゥサイド' : 'ヒールサイド') + 'カービング', pt, 'ok', { ground: true }); }
    }
    pop(auto) {
      const q = this.cue, just = q && q.t <= T.justW; if (q && !just && q.t < .4) this.emit('miss', { k: 'early' });
      const lip = C.lipAhead(this.s, this.u) < this.speed * .13, k = (T.pop + T.popMax * this.charge) * this.ch.pop * (lip ? T.popNice : 1); this.v[1] += k * .92 + (this.v[1] < 0 ? -this.v[1] * .12 : 0); this.v[0] += this.n[0] * k * .3;
      if (lip) this.emit('nice'); this.p[1] += .03; this.emit('pop', { k: this.charge }); this.charge = 0; this.takeoff({}, 0); this.cue = null; if (just) this.just();
    }
    /** ジャストで踏み切った：高く上がり、大技のチャンスが来る */
    just() { const a = this.air; a.just = true; this.cue = null; this.v[1] += T.justUp; for (let i = 0; i < 12 && this.ttl() < T.justAir; i++) this.v[1] += .4; if (!this.nobig) a.ch = { t: T.bigT }; this.emit('just'); }
    /** 大技：残りの滞空に入る分だけ、自分で回って着地の向きにそろう */
    bigTrick() {
      const a = this.air; this.v[1] += T.bigUp; const t = this.ttlF(), nf = t < 1.3 ? 1 : t < 1.9 ? 2 : t < 2.6 ? 3 : 4, half = t > 3 ? 12 : [0, 4, 6, 8, 10][nf], dy = this.yaw - a.y0, d = Math.abs(dy) > .4 ? Math.sign(dy) : Math.abs(this.wy) > .5 ? Math.sign(this.wy) : a.edge ? -Math.sign(a.edge) : 1, fd = Math.abs(this.flip) > .4 ? Math.sign(this.flip) : 1;
      a.ch = null; this.cue = null; a.real = true; this.safeT = t + .8; a.bm = { u: 0, fy: this.yaw, ty: a.y0 + d * half * PI, ff: this.flip, tf: fd * nf * 2 * PI, nf, half }; this.bigs++; this.emit('big', { nf });
    }
    takeoff(I, auto, pipe) {
      this.cv = null; if (this.alp && !pipe && !(this.cue && this.cue.k === 'lip')) { const s = this.s, u = this.u, dn = (C.hs(s, u) - C.hs(s + 90, u)) / 90; this.v[1] = Math.min(this.v[1], T.alpUp + this.charge * 2 - dn * Math.abs(this.v[2])); }   // 速いまま台を越えても、飛びすぎない
      if (auto && this.charge > .12) { this.v[1] += (T.pop + T.popMax * this.charge) * this.ch.pop * auto; this.emit('pop', { k: this.charge }); }
      this.charge = 0; const gl = this.gt && this.gt.press, gw = this.gt ? this.wy : 0; this.endGround(true); this.mode = 'air'; const ed = Math.abs(this.edge) > T.edgeOn && !gl && !pipe && !this.easy ? this.edge : 0; this.edge = 0; this.wy = gw - ed * T.edgePre; this.wf = 0; this.flip = 0; this.rail = null; const q = this.cue; this.cue = null;
      this.air = { late: !!(q && I.jump && q.t < .2), t: 0, v0: this.speed, y0: this.nearest(this.yaw, PI), lead: gl, edge: ed, toe: ed ? (ed > 0) === ((Math.cos(this.yaw) > 0) !== this.ch.goofy) : null, sw: this.isSwitch, h0: this.p[1], top: 0, grabs: {}, order: [], cur: null, gt: 0, pipe: !!pipe, wait: I.jump ? .16 : 0, real: false, big: false, cliff: null, nearMiss: 0, g: T.g * (this.fire > 0 ? T.fireG : 1) };
      this.air.lip = !pipe && !this.easy && C.onLip(this.s, this.u); this.air.dir = this.head; this.emit('air', { pipe });
    }
    /** ジャンプ台・崖：深く曲がりながら踏み切っても、道の先へ飛ぶ。速さは変えず、飛び出しのあいだに向きだけをそろえる（回転のかかり方は変えない） */
    straight(dt) {
      const p = this.p, v = this.v, t = Math.max(.25, this.ttlF()), h = Math.hypot(v[0], v[2]), sL = this.s - v[2] * t, w = C.w(sL) * T.lipW * (1 - .4 * C.ridge(sL)), way = Math.atan2(C.cx(sL) - C.cx(this.s), Math.max(1, sL - this.s)), a = Math.atan2(v[0], -v[2]);
      const k = way + clamp(a - way, -T.lipDir, T.lipDir), uL = this.u + (Math.tan(k) - Math.tan(way)) * (sL - this.s), to = Math.atan2(C.cx(sL) + clamp(uL, -w, w) - p[0], Math.max(1, sL - this.s)), b = a + (to - a) * Math.min(1, dt * 14); v[0] = Math.sin(b) * h; v[2] = -Math.cos(b) * h;
    }
    /** 着地までの秒（だいたい） */
    ttl() { const [x, y, z] = this.p, v = this.v, g = this.air ? this.air.g : T.g; for (let t = .06; t < 3; t += .06) if (y + v[1] * t - .5 * g * t * t <= C.H(x + v[0] * t, z + v[2] * t)) return t; return 3; }
    /** 着地までの秒（こまかく） */
    ttlF() { const [x, y, z] = this.p, v = this.v, g = this.air ? this.air.g : T.g, f = t => y + v[1] * t - .5 * g * t * t - C.H(x + v[0] * t, z + v[2] * t); let a = f(0); for (let t = .04; t < 7; t += .04) { const b = f(t); if (b <= 0) return t - .04 * (a > b ? -b / (a - b) : 0); a = b; } return 7; }
    fly(dt, I) {
      const a = this.air, p = this.p, v = this.v, ch = this.ch, zone = this.zoneT > 0 ? T.zoneSpin : 1; a.t += dt;
      v[1] -= a.g * dt; { const h = Math.hypot(v[0], v[2]), k = Math.max(0, 1 - T.dragAir * h * dt); v[0] *= k; v[2] *= k; } p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; const gy = C.H(p[0], p[2]); a.top = Math.max(a.top, p[1] - gy);
      if (!a.big && !a.cliff) { const f = C.cliffAt(this.s); if (f && this.s >= f.s) { a.cliff = f; this.emit('cliff', { h: f.h }); } else if (C.big && this.s >= C.big.s && this.s < C.big.s + 12) { a.big = true; this.emit('bigair'); } }   // 飛び立った所ではなく、ふちを越えた所で決める
      if (!a.real && a.t > .28 && a.top > .7) { a.real = true; this.emit('realair', { big: a.big, edge: a.edge, toe: a.toe }); }
      if (a.lip && a.t < T.lipT) this.straight(dt);
      if (a.keep && Math.sign(I.x) !== a.keep) a.keep = 0;
      const ttl = this.ttl(), acc = (w, t, m) => w + clamp(t - w, -m * dt, m * dt);
      // ジャスト（ふちを越えたすぐ後に、はなしたとき）・大技の合図
      if (a.late) { if (a.t > T.justW + .01) { a.late = false; this.emit('miss', { k: 'late' }); } else if (!I.jump) { a.late = false; this.just(); } }
      if (a.ch) { a.ch.t -= dt; const e = a.ch.t; if (I.big && Math.abs(e) <= T.bigW) this.bigTrick(); else if (I.big && e > 0 && e < .28) { a.ch = null; this.emit('miss', { k: 'early' }); } else if (e < -T.bigW) { a.ch = null; this.emit('miss', { k: 'late' }); } } this.cue = a.ch ? { k: 'big', t: a.ch.t, T: T.bigT } : null;
      if (a.bm) { const b = a.bm, u0 = b.u; b.u = Math.min(1, b.u + (1 - b.u) * dt / Math.max(dt, this.ttlF() - .22)); const e = u => HR.lerp(u, u * u * (3 - 2 * u), .5), k = e(b.u); this.yaw = HR.lerp(b.fy, b.ty, k); this.flip = HR.lerp(b.ff, b.tf, k); const w = (k - e(u0)) / dt; this.wy = (b.ty - b.fy) * w; this.wf = (b.tf - b.ff) * w; const G = HR.GRABS[0]; if (b.u > .06 && b.u < .88) { if (!(G.id in a.grabs)) { a.grabs[G.id] = 0; a.order.push(G); this.emit('grab', { g: G }); } a.grabs[G.id] += dt; a.cur = G; } else a.cur = null; if (b.u >= 1) this.wy = this.wf = 0; this.hitTest(); if (this.mode === 'air' && p[1] <= C.H(p[0], p[2])) { p[1] = C.H(p[0], p[2]); this.touch(); } return; }
      // つかむ
      let g = null; if (a.wait > 0) a.wait -= dt; else if (I.gid) g = HR.GRABS.find(q => q.id === I.gid); else if (I.grab || I.jump) { const d = I.grab || [0, 0], X = Math.abs(d[0]) < .38 ? 0 : Math.sign(d[0]), Y = Math.abs(d[1]) < .38 ? 0 : Math.sign(d[1]); g = HR.GRABS.find(q => q.dir[0] === X && q.dir[1] === Y); }
      if (I.soft && g === HR.GRABS[0] && !a.cur) { a.soft = (a.soft || 0) + dt; if (a.soft < .14) g = null; } else a.soft = 0;   // 押しただけのときは少し待つ（指を横へずらす途中で、先にインディをつかんで持ちかえないように）
      if (g && a.t > .1) { if (a.cur !== g) { a.cur = g; if (!(g.id in a.grabs)) { a.grabs[g.id] = 0; a.order.push(g); this.emit('grab', { g }); } } a.grabs[g.id] += dt; a.gt = 0; } else { if (a.cur) a.rel = a.t; a.cur = null; }
      if (a.keep && ttl < T.railEnd) I = Object.assign({}, I, { x: 0 });   // レールの上から入れっぱなしのときは、着地の前に板をそろえる
      // 回る。入力をはなすと、いちばん近い「まっすぐ」へ自分でそろう
      const way = a.edge && Math.abs(I.x) > .3 ? (Math.sign(I.x) === Math.sign(a.edge) ? 1 + T.edgeEasy * Math.abs(a.edge) : 1 - T.edgeHard * Math.abs(a.edge)) : 1, sp = T.spin * ch.spin * zone * (a.cur ? 1.08 : 1) * way, fl = T.flip * ch.flip * zone * (a.cur ? 1.08 : 1);
      if (Math.abs(I.x) > .3) this.wy = acc(this.wy, -I.x * sp, T.spinAcc * way); else { const e = this.nearest(this.yaw + this.wy * .16, PI) - this.yaw, k = ttl < .5 ? 13 : 9; this.wy = acc(this.wy, clamp(e * k, -sp, sp), 60); }
      if (Math.abs(I.y) > .45) this.wf = acc(this.wf, -I.y * fl, T.flipAcc); else { const e = this.nearest(this.flip + this.wf * .24, 2 * PI) - this.flip, k = ttl < .5 ? 11 : 6; this.wf = acc(this.wf, clamp(e * k, -fl * 1.1, fl * 1.1), 40); }
      this.yaw += this.wy * dt; this.flip += this.wf * dt;
      if (a.pipe) { const u = this.u; if (Math.abs(u) > 8.3) v[0] -= Math.sign(u) * 6 * dt; }
      else { const u = this.u, w = C.w(this.s), o = Math.abs(u) - w - 3 - (this.fire > 0 ? T.fireMar : 0); if (o > 0) v[0] -= Math.sign(u) * (4 + o * 1.5) * dt; if (w < 12 && ttl > .15) { const sL = this.s - v[2] * ttl, wL = C.w(sL) - 1.5, x = p[0] + v[0] * ttl - C.cx(sL); if (Math.abs(x) > wL) v[0] += clamp((Math.sign(x) * wL - x) / ttl * 2.5, -16, 16) * dt; } }   // 獣道：曲がった先の道へ下りるように、そっと寄せる
      this.tryRail(I); if (this.mode !== 'air') return; this.hitTest(); if (this.mode !== 'air') return;
      if (p[1] <= C.H(p[0], p[2])) { p[1] = C.H(p[0], p[2]); this.touch(); }
    }
    nearest(a, m) { return Math.round(a / m) * m; }
    touch() {
      const a = this.air, ch = this.ch, ey = Math.abs(this.yaw - this.nearest(this.yaw, PI)) * D, ef = Math.abs(this.flip - this.nearest(this.flip, 2 * PI)) * D, k = ch.tol * (this.zoneT > 0 ? 1.5 : 1) * (this.easy ? T.ezTol : 1);
      const n = this.n, v = this.v; C.normal(this.p[0], this.p[2], n); const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
      if (a.real && (ey > (T.tolYaw + 24) * k || ef > T.tolFlip * k)) return this.crash('着地失敗');
      const holding = a.cur && a.t > .4, sketchy = a.real && (ey > T.tolYaw * k || ef > T.tolFlip * .7 * k || holding);
      const perfect = a.real && !sketchy && ey < T.perfYaw * k && ef < T.perfFlip * k && a.t > .6;
      this.gtLock = true; this.settle(a, perfect ? 'perfect' : sketchy ? 'sketchy' : 'ok', vn); if (a.real && !sketchy) this.boost = Math.min(1, this.boost + (perfect ? T.boostPerf : T.boostLand));
      const s0 = Math.hypot(...v); v[0] -= n[0] * vn; v[1] -= n[1] * vn; v[2] -= n[2] * vn; const s1 = Math.hypot(...v), keep = perfect ? 1.0 : sketchy ? .6 : .93; if (s1 > .1) { const f = Math.min(HR.lerp(s1, s0, .12), Math.max(T.landCap + (this.fire > 0 ? T.fireCap : 0), a.v0 * 1.06)) / s1 * (perfect ? 1.03 : sketchy ? .72 : .97); v[0] *= f; v[1] *= f; v[2] *= f; }
      this.yaw = this.nearest(this.yaw, PI); this.flip = 0; this.mode = 'ground'; this.head = Math.atan2(v[0], -v[2]); this.air = null;
    }
    /** 技の名前と点 */
    judge(a) {
      const dy = this.yaw - a.y0, half = Math.round(Math.abs(dy) / PI), fl = Math.round(this.flip / (2 * PI)), nf = Math.abs(fl), chestRight = (Math.cos(a.y0) > 0) !== this.ch.goofy, fs = (dy > 0) === chestRight, deg = half * 180, w = []; let pt = 0;
      const cork = ['', 'コーク', 'ダブルコーク', 'トリプルコーク', 'クワッドコーク'];
      if (half || nf) {
        if (nf && deg < 180) w.push((a.sw ? 'スイッチ' : '') + ['', '', 'ダブル', 'トリプル', 'クワッド'][Math.min(4, nf)] + (fl < 0 ? 'フロントフリップ' : 'バックフリップ'));
        else if (nf === 1 && deg === 540 && a.pipe) w.push('マックツイスト');
        else if (nf === 1 && deg === 540 && fl > 0) w.push(fs ? (a.sw ? 'キャブ' : 'FS') + 'コークスクリュー540' : (a.sw ? 'スイッチ' : '') + 'BSロデオ540');
        else { const pre = a.sw ? (fs ? 'キャブ' : 'スイッチBS') : fs ? 'FS' : 'BS'; w.push(pre + (nf === 2 && fs && fl > 0 && !a.pipe ? 'ダブルコークスクリュー' : nf ? cork[Math.min(4, nf)] : '') + deg); }
        pt += HR.SPIN[Math.min(half, HR.SPIN.length - 1)] + HR.FLIP[Math.min(nf, 4)]; if (nf && half) pt *= 1.15; if (a.sw) pt *= 1.2; if (a.edge && half) { a.hard = Math.sign(-dy) !== Math.sign(a.edge); if (a.hard) pt *= T.edgePt; }
      }
      if (a.lead && (half || nf)) { w[0] = (a.lead === 'nose' ? 'ノーリー' : 'オーリー') + w[0]; pt *= a.lead === 'nose' ? 1.25 : 1.1; }
      let gp = 0; a.order.forEach((g, i) => { const h = a.grabs[g.id]; if (h < .12) return; const sig = this.zoneT > 0 && g.id === 'indy'; gp += (g.pt + g.sec * Math.min(h, 2.5)) * (h > .8 ? 1.25 : 1) * this.ch.grab * (sig ? 2.5 : 1); w.push(sig ? this.ch.sig : g.name); });
      if (!w.length && a.t > .75) w.push(a.cliff ? 'クリフドロップ' : a.pipe ? 'エアー' : 'ストレートエアー'); const height = Math.round(a.top * 32 + a.t * 60 + (a.cliff ? a.cliff.h * 30 : 0)); this.sum.spin += pt; this.sum.grab += gp; this.sum.height += height;
      return { name: w.join(' '), pt: pt + gp + height, deg, nf, w: w.length };
    }
    settle(a, q, vn) {
      this.maxAir = Math.max(this.maxAir, a.real ? a.t : 0); const j = a.real ? this.judge(a) : null; const e = { q, vn: Math.abs(vn), at: a.t, big: a.big, real: a.real, special: !!a.bm };
      if (j && j.name) this.award(j.name, j.pt, q, e); this.emit('land', e); if (a.bm && q !== 'sketchy') { if (this.ki !== null) this.ignite(); else if (!this.vio) { this.vio = true; this.emit('vio'); } }
    }
    award(name, pt, q, e) {
      const n = this.used[name] = (this.used[name] || 0) + 1, rep = [1, 1, .6, .4, .25][Math.min(n, 4)], qm = q === 'perfect' ? 1.35 : q === 'sketchy' ? .5 : 1; if (!(e && e.ground && this.chain.has(name))) this.combo++; this.chain.add(name); this.mult = Math.min(T.multMax, 1 + (this.combo - 1) * T.multStep); this.comboT = T.combo; this.maxCombo = Math.max(this.maxCombo, this.combo);
      const g = Math.round(pt * rep * qm * this.mult * (this.zoneT > 0 ? T.zoneMul : 1) / 10) * 10; this.score += g; if (q === 'perfect') { this.perfects++; this.sum.perf += pt * rep * .35; } if (this.zoneT <= 0) { const b = this.gauge; this.gauge = Math.min(1, this.gauge + (.04 + pt * rep * qm / 7500) * (this.fire > 0 ? T.fireGa : 1)); if (b < 1 && this.gauge >= 1) this.emit('gauge'); }
      let ki = 0; if (this.ki !== null && this.fire <= 0) { const b = this.ki; this.ki = Math.min(1, b + Math.min(T.kiMax, T.kiAdd + pt * rep * qm / T.kiPt)); ki = this.ki - b; }
      const o = { ki, name, s: this.s, pt: g, q, mult: this.mult, combo: this.combo, first: n === 1, ground: !!(e && e.ground), special: !!(e && e.special) }; this.tricks.push(o); if (!this.best || g > this.best.pt) this.best = o; if (e) e.trick = o; this.emit('score', o); return o;
    }
    // ---------- リバースターン（深く曲がっている途中で板を 180 度返し、同じ弧のまま、反対のエッジとスイッチで乗り続ける） ----------
    reverse(dt, I, sp) {
      let r = this.rt; const G = I.gt; if (!r) { if (!G || this.gt || this.gtLock || Math.abs(G[0]) <= .38 || Math.abs(this.edge) < T.rtOn || Math.abs(I.x) < .5 || sp < 8 || C.pipe(this.s) > .6) return; const d = Math.sign(I.x); this.gtLock = true; r = this.rt = { t: 0, d, y0: this.nearest(this.yaw, PI), deep: Math.min(1, Math.abs(this.edge) * 1.05), v: sp, hold: 0, sw: this.isSwitch, toe: (d > 0) === ((Math.cos(this.yaw) > 0) !== this.ch.goofy) }; this.emit('rt'); }
      r.t += dt; const on = Math.sign(I.x) === r.d && Math.abs(I.x) > .4; this.yaw = r.y0 - r.d * PI * sm(r.t / T.rtT); if (r.t < T.rtT) return; if (!r.set) { r.set = true; this.emit('rtset'); } if (on) r.hold += dt; if (!on || r.hold > T.rtHold) this.endReverse();
    }
    revName(r) { return (r.sw ? 'スイッチ' : '') + (r.toe ? 'リバースターン' : 'ヒールリバース'); }
    endReverse() { const r = this.rt; if (!r) return; this.rt = null; this.yaw = this.nearest(this.yaw, PI); if (!r.set) return; const pt = (260 + 220 * r.deep + 260 * Math.min(T.rtHold, r.hold)) * (r.sw ? 1.2 : 1) * this.press; this.sum.ground += pt; this.award(this.revName(r), pt, r.deep > .93 && r.v > 13 && r.hold > .6 ? 'perfect' : 'ok', { ground: true }); }
    // ---------- グランドトリック（雪の上で、板を立てる・回す） ----------
    butter(dt, I, sp) {
      const G = I.gt; if (!G) this.gtLock = false; if (this.rt) return; let g = this.gt; if (G && !g && !this.gtLock && sp > 6 && C.pipe(this.s) < .6) { g = this.gt = { t: 0, y0: this.yaw, sw: this.isSwitch, press: null, nose: 0, tail: 0, end: 0, half: 0 }; this.wy = 0; this.emit('gt'); } if (!g) return;
      const acc = (w, t, m) => w + clamp(t - w, -m * dt, m * dt), w = T.gspin * this.ch.spin * this.press * (this.zoneT > 0 ? T.zoneSpin : 1), X = G && Math.abs(G[0]) > .38 ? Math.sign(G[0]) : 0, Y = G && Math.abs(G[1]) > .38 ? Math.sign(G[1]) : 0; g.t += dt; g.press = Y < 0 ? 'nose' : Y > 0 ? 'tail' : null; if (g.press) g[g.press] += dt;
      if (X) this.wy = acc(this.wy, -X * w, 26); else { const e = this.nearest(this.yaw + this.wy * .16, PI) - this.yaw; this.wy = acc(this.wy, clamp(e * 11, -w, w), 60); } this.yaw += this.wy * dt;
      const h = Math.floor((Math.abs(this.yaw - g.y0) + .35) / PI); if (h > g.half) { g.half = h; this.emit('gtspin', { h }); }
      if (G) g.end = 0; else { g.end += dt; if (Math.abs(this.yaw - this.nearest(this.yaw, PI)) < .10 && Math.abs(this.wy) < 2 || g.end > .5) { this.yaw = this.nearest(this.yaw, PI); this.wy = 0; this.endGround(); } }
    }
    /** 雪の上の技の名前（いま、どこまで来たか） */
    groundName(g) { const dy = this.yaw - g.y0, half = Math.min(8, Math.round(Math.abs(dy) / PI)), p = g.nose >= .3 && g.nose >= g.tail ? 'ノーズ' : g.tail >= .3 ? 'テール' : '', fs = (dy > 0) === ((Math.cos(g.y0) > 0) !== this.ch.goofy); return { half, p, name: half ? (g.sw ? (fs ? 'キャブ' : 'スイッチBS') : fs ? 'FS' : 'BS') + (p ? p + 'バター' : 'フラットスピン') + half * 180 : p ? p + 'プレス' : '' }; }
    endGround() {
      this.endReverse();
      const g = this.gt; if (!g) return; this.gt = null; const { half, p, name } = this.groundName(g); if (!name || !half && g.nose + g.tail < .5) return;
      const pt = (HR.GSPIN[half] + HR.PRESS_PT * Math.min(3, g.nose + g.tail)) * (half && p ? 1.25 : 1) * (g.sw ? 1.2 : 1) * this.press; this.sum.ground += pt; this.award(name, pt, 'ok', { ground: true });
    }
    // ---------- 棒 ----------
    tryRail(I) {
      if (this.railCd > 0) return; const p = this.p, s = this.s;
      for (const r of C.rails) { if (s < r.s0 - .8 || s > r.s1 - 2) continue; const t = clamp((s - r.s0) / (r.s1 - r.s0), 0, 1), x = HR.lerp(r.a[0], r.b[0], t), y = HR.lerp(r.a[1], r.b[1], t); if (Math.abs(p[0] - x) > (r.k === 'box' ? 1.3 : 1.05) || p[1] < y - .45 || p[1] > y + .4 || (this.mode === 'air' && this.v[1] > 3)) continue;
        this.endGround(); const a = this.air; if (a && a.real) { if (Math.abs(this.flip - this.nearest(this.flip, 2 * PI)) * D > 60) return this.crash('棒に当たった'); this.settle(a, 'ok', 0); }
        const sp = Math.max(9, this.speed * .99); this.rail = { r, d: t * r.len, sp, kinds: [], cur: null, len: 0, base: this.nearest(this.yaw, PI), side: 0, x: 0, xt: 0, tw: null }; this.mode = 'rail'; this.air = null; this.flip = 0; this.wf = 0; this.charge = 0; this.emit('rail', { k: r.k }); const off = Math.abs(this.yaw - this.nearest(this.yaw, PI)); if (off > .75) this.rail.side = Math.sign(this.yaw - this.rail.base) || 1; return; }
    }
    slide(dt, I) {
      const q = this.rail, r = q.r; q.sp += (-r.d[1] * T.g - .5) * dt; q.d += q.sp * dt; q.len += q.sp * dt; if (I.jump) this.charge = Math.min(1, this.charge + dt / T.charge);
      const X = Math.abs(I.x) > .4 ? Math.sign(I.x) : 0; q.xt = X && X === q.x ? q.xt + dt : 0; q.x = X; if (!X) q.fresh = false; if (!q.tw) { if (X) q.side = -X; else if (Math.abs(I.y) > .5) q.side = 0; }
      if (q.tw && q.tw.d !== -X) this.endRailSpin(); else if (!q.tw && q.xt > T.railHold) this.railSpin(-X);
      const k = q.tw ? 'spin' : q.side ? ((q.side > 0) === !this.ch.goofy ? 'board' : 'lip') : I.y < -.5 ? 'nose' : I.y > .5 ? 'tail' : '5050'; q.hold = q.cand === k ? (q.hold || 0) + dt : 0; q.cand = k; if ((q.hold > .1 || !q.cur) && q.cur !== k) { q.cur = k; if (k !== 'spin' && !q.kinds.includes(k)) { q.kinds.push(k); q.fresh = !!X && !!q.side; this.emit('railkind', { k }); } }
      if (q.tw) { const w = T.railSpin * this.ch.spin * this.press * (this.zoneT > 0 ? T.zoneSpin : 1), g = q.tw; g.w = Math.min(w, g.w + 30 * dt); this.wy = g.d * g.w; this.yaw += this.wy * dt; const h = this.railHalf(); if (h > g.h) { g.h = h; this.emit('railspin', { h }); } }
      else { const ty = q.base + q.side * PI / 2; this.wy = 0; this.yaw += (ty - this.yaw) * Math.min(1, dt * 14); } this.lean = 0; this.tuck += (.45 - this.tuck) * Math.min(1, dt * 8);
      for (let i = 0; i < 3; i++) { this.p[i] = r.a[i] + r.d[i] * q.d; this.v[i] = r.d[i] * q.sp; } this.n = [0, 1, 0]; this.head = Math.atan2(r.d[0], -r.d[2]);
      const popped = this.held && !I.jump && this.charge > 0; if (q.d >= r.len || popped) {
        const wy = q.tw ? this.wy : 0; if (q.tw) this.endRailSpin(true); if (!q.kinds.length) q.kinds.push(q.side ? 'board' : '5050');
        const names = q.kinds.filter(x => x !== '5050' || q.kinds.length === 1), m = Math.max(...q.kinds.map(x => HR.railTrick(x)[1])) + (q.kinds.length - 1) * .35; const pt = q.len * HR.RAIL_PT * m; this.sum.rail += pt; if (q.len > 3) this.award(names.map(x => HR.railTrick(x)[0]).join('→'), pt, 'ok'); this.emit('railoff');
        const c = this.charge; this.railCd = .5; if (popped) { this.v[1] += (T.pop + T.popMax * c) * this.ch.pop; this.emit('pop', { k: c }); } else { this.v[1] += 1.6 + (I.jump ? c * 2.4 : 0); } this.charge = 0; const y0 = q.base; this.takeoff(I, 0); this.air.y0 = y0; this.air.sw = Math.cos(y0) < 0; this.wy = wy; if (!popped) this.air.keep = X;   // 回したまま降りると、空中でもそのまま回る
      }
    }
    /** レールの上で回す：左右を入れ続けると、ボードスライドからそのまま回りはじめる。はなすと、近い向き（まっすぐか横）で止まる */
    railSpin(d) {
      const q = this.rail; q.tw = { d, h: 0, w: 2 }; q.cur = q.cand = 'spin'; q.side = 0; if (q.fresh && /^(board|lip)$/.test(q.kinds[q.kinds.length - 1])) q.kinds.pop();   // 回すために通っただけの横向きは、技に数えない
      this.emit('railkind', { k: 'spin' });
    }
    /** いま何回 180 度をこえたか（あと 20 度までは、こえたとみなす） */
    railHalf() { return Math.max(0, Math.floor((Math.abs(this.yaw - this.rail.base) + .35) / PI)); }
    endRailSpin(out) {
      const q = this.rail, g = q.tw, to = this.nearest(this.yaw + (out ? 0 : this.wy * .1), PI / 2), n = out ? this.railHalf() : Math.floor((Math.abs(to - q.base) + .01) / PI); q.tw = null; q.xt = 0;
      if (n) { const id = `spin:${n}:${q.r.k}`; if (!q.kinds.includes(id)) q.kinds.push(id); } q.base += g.d * n * PI; q.side = !out && Math.abs(to - q.base) > .1 ? g.d : 0; q.cur = null; q.cand = null; q.hold = 0; q.fresh = false;
    }
    // ---------- ぶつかる ----------
    hitTest() {
      const p = this.p, s = this.s, k = Math.floor(s / 10); for (let i = k - 1; i <= k + 1; i++) for (const o of C.hits[i] || []) { const d = Math.hypot(o.x - p[0], o.z - p[2]); if (d < o.hit * o.sc + (this.fire > 0 && o.k !== 'man' ? 1.5 : .35) && p[1] - o.y < (o.h || 5) * o.sc) { if (this.seen.has(o)) continue; this.seen.add(o); if (o.k === 'man' || (this.zoneT > 0 && this.id === 'chinko') || this.fire > 0 || this.safeT > 0 || this.air && this.air.bm) { this.emit('smash', { o, fire: this.fire > 0 }); this.score += 200; if (this.fire <= 0) this.v = this.v.map(x => x * .96); this.comboT = Math.max(this.comboT, 3); continue; } return this.crash('ぶつかった', o); } }
    }
    near() {
      if (this.mode === 'down' || this.speed < 11) return; const p = this.p, k = Math.floor(this.s / 10); for (const o of C.hits[k] || []) { if (o.k === 'man' || this.seen.has(o) || o.s > this.s) continue; const d = Math.hypot(o.x - p[0], o.z - p[2]); if (d < 2.5 && p[1] - o.y < 4) { this.seen.add(o); this.score += 100; if (this.combo) this.comboT = Math.min(T.combo, this.comboT + 2); if (this.zoneT <= 0) this.gauge = Math.min(1, this.gauge + .03); this.emit('near', { o }); } }
    }
    crash(why, o) {
      this.mode = 'down'; this.downT = T.crash * (this.id === 'chinko' ? .85 : 1); this.crashes++; this.combo = 0; this.mult = 1; this.chain.clear(); this.gt = this.rt = this.cue = null; this.charge = 0; this.air = null; this.rail = null; if (this.fire > 0) { this.fire = 0; this.emit('fireoff'); } const v = this.v; if (o) { v[0] = Math.sign(this.p[0] - o.x || 1) * 3; v[2] *= .3; } v[1] = Math.max(v[1], 1.5); this.emit('crash', { why });
    }
    /** 尾根の外へ落ちたか。落ちていく斜面には下りる所が無いので、ふちより T.offY 下か、ふちから T.offX 外へ出たら失敗にする */
    edgeOff() {
      if (this.mode === 'down') return; const s = this.s, w = C.w(s), a = Math.abs(this.u), rg = C.ridge(s); if (a <= w) { this.okS = s; return; }
      if (a < w + 4 || !(this.p[1] < C.base(s) - .3 * w * rg - T.offY || rg > .5 && a > w + T.offX)) return;
      const v = this.v.slice(); this.crash('滑落'); this.v = v; this.off = { t: 0, s: this.okS === undefined ? s : this.okS };
    }
    /** 落ちていく（T.offT 秒）。そのあと、外れた所の少し手前の、尾根のまん中から滑り直す */
    fall(dt) {
      const o = this.off, p = this.p, v = this.v, b = o.t; o.t += dt; const k = Math.exp(-dt * .7); v[0] *= k; v[2] *= k; v[1] = Math.max(-46, v[1] - T.g * dt); for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
      const h = C.H(p[0], p[2]); if (p[1] < h) { p[1] = h; C.normal(p[0], p[2], this.n); const d = v[0] * this.n[0] + v[1] * this.n[1] + v[2] * this.n[2]; if (d < 0) for (let i = 0; i < 3; i++) v[i] -= this.n[i] * d * 1.25; } this.flip += dt * 7;
      if (b < T.offT - T.offW && o.t >= T.offT - T.offW) this.emit('offwipe'); if (o.t < T.offT) return;
      const s = this.safeS(o.s); this.off = null; this.p = C.pos(s, 0); C.normal(this.p[0], this.p[2], this.n); const c = (C.cx(s + 4) - C.cx(s)) / 4, sp = T.offV, m = Math.hypot(1, c); this.v = [sp * c / m, (C.hs(s + 1, 0) - C.hs(s, 0)) * sp / m, -sp / m]; this.head = Math.atan2(c, 1); this.mode = 'ground'; this.yaw = this.nearest(this.yaw, PI); this.flip = this.wf = this.wy = this.lean = this.edge = this.tuck = 0; this.okS = s; this.safeT = 1.5; this.emit('back');
    }
    /** もどる所：s より 10m 以上手前で、段の上でなく、前に岩や木が無い所 */
    safeS(s) { const from = Math.max(6, s - 10); for (let q = from; q > Math.max(5, from - 90); q -= 5) { if (C.onLip(q, 0) || C.lipAhead(q, 0) < 14) continue; let ok = true; for (let i = Math.floor(q / 10) - 1; i <= Math.floor(q / 10) + 3; i++) for (const o of C.hits[i] || []) if (o.s > q - 3 && o.s < q + 25 && Math.abs(o.u) < 3.5) ok = false; if (ok) return q; } return from; }
    tumble(dt) {
      this.downT -= dt; const p = this.p, v = this.v; const k = Math.exp(-dt * 1.1); v[0] *= k; v[2] = Math.min(v[2] * k, -4.5); v[1] -= T.g * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; const h = C.H(p[0], p[2]); if (p[1] < h) { p[1] = h; C.normal(p[0], p[2], this.n); v[1] = Math.max(v[1] * -.25, -2); }
      this.flip += dt * 9 * clamp(this.downT, 0, 1); if (this.downT <= 0 && p[1] <= h + .3) { this.mode = 'ground'; this.yaw = this.nearest(this.yaw, PI); this.flip = 0; p[1] = h; const sp = 9; this.head = 0; v[0] = 0; v[1] = 0; v[2] = -sp; this.emit('up'); }
    }
    result() { const uniq = Object.keys(this.used).length, vb = uniq * 250, cb = this.crashes === 0 && C.L < 1e9 ? 3000 : 0, total = this.score + vb + cb; let r = HR.RANKS[0]; HR.RANKS.forEach(x => { if (total >= x[0]) r = x; }); return { total, base: this.score, uniq, vb, cb, rank: r[1], rname: r[2], ruby: r[3], time: this.t }; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

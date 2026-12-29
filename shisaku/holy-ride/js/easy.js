/* 初心者モード。Ride の操作を、滑る前に手助けする（r.easy のときだけ。画面を使わない）
   雪の上：手をはなすと道とジャンプ台の方へ自分で向く／ふちの前で自分でため、ふちで自分で跳ぶ
   空中　：道の先へまっすぐ飛ぶ。始めた宙返りは回り切る。着地の前に手をはなして板をそろえる */
(function (G) {
  const HR = G.HR, C = HR.course, T = HR.T, PI = Math.PI, { clamp } = HR, E = HR.easy = {};
  /** 今の操作 I を、助けを足した操作にして返す */
  E.input = (r, I) => {
    const J = Object.assign({}, I); if (r.mode === 'ground') ground(r, J); else if (r.mode === 'air') air(r, J); return J;
  };
  function ground(r, J) {
    const s = r.s, u = r.u, sp = r.speed; if (C.pipe(s) > .3) return;   // 沢は、壁をのぼれば自分で飛び出す
    const lip = C.lipBig(s, u), near = lip < sp * T.ezLoad;
    if (Math.abs(J.x) < .25 && !r.gt && !r.rt) {
      const f = C.feat.find(q => q.s > s + 1 && q.s < s + 80 && q.t !== 'roll'), room = f ? Math.max(0, f.w - 1.4) : 0, tu = f ? clamp(u, f.u - room, f.u + room) : u;
      const w = C.w(s) - 2, way = (C.cx(s + 12) - C.cx(s)) / 12, base = clamp((clamp(tu, -w, w) - u) * .07, -.5, .5); let off = base, top = -1e9;
      // いくつかの向きを見くらべ、木まで遠くて、行きたい向きに近いものを選ぶ（前に選んだ向きをなるべく続ける）
      for (let i = -5; i <= 5; i++) { const k = base + i * .11, e = clear(s, u, k, w) - Math.abs(i) * 1.1 - (r.ezK === undefined ? 0 : Math.abs(k - r.ezK) * 6); if (e > top) { top = e; off = k; } } r.ezK = off;
      const want = off + way;
      J.x = clamp((want - r.head) * 2.6, -.8, .8);
    }
    if (near) { J.gt = null; J.jump = lip > sp * T.ezPop; J.tj = false; r.heldTj = false; r.charge = Math.max(r.charge, J.jump ? 0 : T.ezCharge); if (!J.jump) r.held = true; }
  }
  /** 道に対して k の傾きで進んだとき、木に当たるか道から出るまでの長さ（見るのは 34m 先まで） */
  function clear(s, u, k, w) {
    let d = 34; for (let i = Math.floor(s / 10); i <= Math.floor(s / 10) + 4; i++) for (const o of C.hits[i] || []) if (o.k !== 'man' && o.s > s - .5 && o.s - s < d && Math.abs(o.u - u - k * (o.s - s)) < o.hit * o.sc + 1.1) d = o.s - s;
    if (Math.abs(u) < w && Math.abs(k) > .01) d = Math.min(d, Math.max(4, (w + 1 - Math.sign(k) * u) / Math.abs(k))); return d;
  }
  function air(r, J) {
    const a = r.air, t = r.ttlF(); if (!a.aim && !a.pipe && a.t > .02) { a.aim = true; aim(r, t); }
    if (a.bm) return;
    // 曲がるために倒していた向きのまま、勝手に回り出さないようにする
    if (!a.free) { if (Math.abs(J.x) < .3 && Math.abs(J.y) < .45 || a.t > T.ezFree) a.free = true; else J.x = J.y = 0; }
    if (t < T.ezEnd) J.x = 0;
    const R = 2 * PI, w = T.flip * r.ch.flip, m = Math.abs(r.flip) % R, mid = m > .35 && m < R - .35; if (mid) J.y = -(Math.sign(r.wf) || Math.sign(r.flip)); else if (t < R / w + T.ezEnd) J.y = 0;
    if (t < T.ezOff) { J.jump = false; J.grab = J.gid = null; }
  }
  /** 下りる所が道の中になるように、横の向きだけを決める */
  function aim(r, t) { const sL = r.s - r.v[2] * t, w = C.w(sL) * .55, u0 = clamp(r.u, -w, w); let u = u0, top = -1; for (let i = -4; i <= 4; i++) { const q = clamp(u0 + i * 1.2, -w, w), e = clear(sL - 2, q, 0, C.w(sL)) - Math.abs(i) * 1.2; if (e > top) { top = e; u = q; } }
    const x = C.cx(sL) + u, m = Math.abs(r.v[2]) * .5; r.v[0] = clamp((x - r.p[0]) / Math.max(.2, t), -m, m); }
})(typeof window !== 'undefined' ? window : globalThis);

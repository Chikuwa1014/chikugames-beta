/* 自動で滑る（相棒と、テストの自動運転）。skill：0＝のんびり、1＝うまい、2＝とても上手 */
(function (G) {
  const HR = G.HR, C = HR.course;
  HR.Pilot = class {
    constructor(skill, seed, side = 0) { this.k = skill; this.R = HR.rng(seed); this.plan = null; this.side = side; }
    input(r) {
      const I = { x: 0, y: 0, jump: false, grab: null, zone: this.k > 0 && r.gauge >= 1 }, R = this.R, k = this.k;
      if (r.mode === 'ground') {
        this.plan = null; const s = r.s, f = C.feat.find(q => q.s > s + 2 && q.s < s + 75 && q.t !== 'roll'); let tu = f && f.w < 20 ? f.u + this.side * Math.min(f.w - 1.2, 2.2) : this.side * 3; if (C.pipe(s) > .5 && k > 0) tu = Math.sin(s / 26 + this.side) * 12;
        let o = null; for (let i = Math.floor(s / 10); i <= Math.floor(s / 10) + 2 && !o; i++) o = (C.hits[i] || []).find(q => q.s > s + 1 && q.s < s + 22 && Math.abs(q.u - r.u - Math.sin(r.head) * (q.s - s)) < 2.2); let want = HR.clamp((tu - r.u) * .06, -.7, .7) + (C.cx(s + 12) - C.cx(s)) / 12; if (o) want += r.u > o.u ? .5 : -.5; I.x = HR.clamp((want - r.head) * 3, -1, 1);
        const lip = C.lipAhead(s, r.u); if (k >= 1 && lip < r.speed * .75) { this.pre = this.pre || (R() < .7 ? (R() < .5 ? -1 : 1) : .01); if (lip < r.speed * .42) I.x = HR.clamp(I.x * .4 + this.pre * .62, -1, 1); else if (Math.abs(this.pre) > .1) I.x = HR.clamp(I.x - this.pre * .35, -1, 1); } else if (lip > 60) this.pre = 0;
        I.jump = k >= 1 ? lip < r.speed * .6 && lip > r.speed * .08 : lip < 14; I.y = k >= 1 ? -1 : 0; if (C.pipe(s) > .5 && k > 0) I.jump = Math.abs(r.u) > 4;
        if (k > 0) { const far = !(f && f.s < s + 34) && !o && C.pipe(s) < .3; if (!far || I.jump) this.g = null; else if (!this.g && R() < .012) this.g = { t: .5 + R() * .7, d: [R() < .5 ? -1 : 1, R() < .4 ? -1 : R() < .6 ? 1 : 0] }; else if (this.g && (this.g.t -= 1 / 60) < 0) this.g = null; if (this.g) I.gt = this.g.d; }
      } else if (r.mode === 'air') {
        const t = r.ttl(), p = this.plan = this.plan || { x: r.air.edge && R() < .85 ? Math.sign(r.air.edge) : R() < .5 ? -1 : 1, y: k > 1 && t > 1.7 ? (R() < .6 ? 1 : -1) : 0, g: HR.GRABS[Math.floor(R() * 9)].id, stop: k > 1 ? .28 : .5 };
        if (!k) { I.x = r.air.t < .5 ? 1 : 0; I.jump = t > .4; } else { if (t > p.stop) I.x = p.x; if (t > .9) I.y = p.y; if (t > .35) I.gid = p.g; } if (k > 1 && r.air.ch && Math.abs(r.air.ch.t) < .02) I.big = (p.big = p.big ?? R()) < .8;
      } else if (r.mode === 'rail') { const q = r.rail; if (this.rl !== q) { this.rl = q; this.rs = R() < .6; } I.x = k > 0 && q.len > 5 && (this.rs ? q.d < q.r.len - 5 : q.len < 8) ? 1 : 0; I.y = k > 1 && r.rail.len < 6 ? -1 : 0; }
      return I;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

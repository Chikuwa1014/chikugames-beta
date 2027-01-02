/* タイムアタック：操作の記録・区間タイム・ベスト・ベストの走りの再現（画面を使わない）
   滑りの計算は 1/60 秒きざみで、同じコース（同じ種）・同じ操作なら必ず同じ結果になる。だから「ベストの走り」は位置ではなく操作だけを残し、
   次に滑るとき、もう一人がその操作どおりに滑る。ゲームの版が変わると滑りも変わりうるので、操作は同じ版のときだけ使う（タイムは残る） */
(function (G) {
  const HR = G.HR, TA = HR.ta = { SEED: 7, KEEP: 12 };
  /** 記録の名前。コース・人・アルペンボードか・初心者モードかで分ける */
  TA.key = (course, who, alp, easy) => course + '_' + who + (alp ? '_a' : '') + (easy ? '_e' : '');
  TA.fmt = t => { const c = Math.round(t * 100), m = Math.floor(c / 6000); return m + ':' + String(Math.floor(c / 100) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0'); };
  TA.diff = d => { const c = Math.round(Math.abs(d) * 100); return (c === 0 ? '±' : d < 0 ? '−' : '+') + Math.floor(c / 100) + '.' + String(c % 100).padStart(2, '0'); };
  // ---------- 操作 1 コマ ⇔ 短い文字 ----------
  const q20 = v => Math.round(v * 20), gi = id => HR.GRABS.findIndex(g => g.id === id) + 1;
  /** gt は、グラブのキーの向きか、grab と同じもの。どちらも数で残す */
  TA.enc = I => { const f = (I.jump ? 1 : 0) | (I.boost ? 2 : 0) | (I.soft ? 4 : 0) | (I.tj ? 8 : 0) | (I.zone ? 16 : 0), a = [q20(I.x || 0), q20(I.y || 0), f, I.gid ? gi(I.gid) : 0]; if (I.grab || I.gt) { a.push(I.grab ? q20(I.grab[0]) + '/' + q20(I.grab[1]) : ''); if (I.gt) a.push(q20(I.gt[0]) + '/' + q20(I.gt[1])); } return a.join(','); };
  const v2 = s => s ? s.split('/').map(v => v / 20) : null;
  TA.dec = s => { const a = s.split(','), f = +a[2]; return { x: a[0] / 20, y: a[1] / 20, jump: !!(f & 1), boost: !!(f & 2), soft: !!(f & 4), tj: !!(f & 8), zone: !!(f & 16), big: false, gid: +a[3] ? HR.GRABS[a[3] - 1].id : null, grab: v2(a[4]), gt: v2(a[5]) }; };
  /** 1 回の走り。read() を通した操作だけを滑りに渡す（残した操作と、滑った操作が同じになる） */
  TA.Run = class { constructor() { this.o = []; this.k = null; this.n = 0; this.sp = []; } push(k) { if (this.k !== null) this.o.push((this.n > 1 ? this.n.toString(36) : '') + ':' + this.k); } read(I) { const k = TA.enc(I); if (k === this.k) this.n++; else { this.push(k); this.k = k; this.n = 1; } return TA.dec(k); } end() { this.push(); this.k = null; return this.o.join(';'); } };
  TA.Ghost = class { constructor(s) { this.a = s.split(';'); this.i = 0; this.n = 0; this.I = null; } next() { while (this.n <= 0) { if (this.i >= this.a.length) return null; const e = this.a[this.i++], c = e.indexOf(':'); this.n = c > 0 ? parseInt(e.slice(0, c), 36) : 1; this.I = TA.dec(e.slice(c + 1)); } this.n--; return Object.assign({}, this.I); } };
  // ---------- ベストの走りの置き場（タイムとは別。古いものから捨てる） ----------
  TA.put = (all, key, g) => { delete all[key]; all[key] = g; const k = Object.keys(all); while (k.length > TA.KEEP) delete all[k.shift()]; return all; };
  TA.get = (all, key, t) => { const g = all[key]; return g && g.v === HR.VERSION && Math.abs(g.t - t) < .001 ? g : null; };
})(typeof window !== 'undefined' ? window : globalThis);

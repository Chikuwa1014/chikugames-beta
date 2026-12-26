/* スピードメーター。大きい半円（速さ）の左右に小さい半円（左＝夜明けまでと距離、右＝ギリギリの回数）を組み合わせた、背の低い計器。
   画面の下のまん中、車の下に置く。AD.meter.set(G) を毎コマ呼ぶ。 */
(function () {
  const AD = window.AD, MAX = 180, Y = 82;
  const pt = (cx, deg, r) => { const a = (deg - 90) * Math.PI / 180; return [(cx + Math.cos(a) * r).toFixed(2), (Y + Math.sin(a) * r).toFixed(2)]; };
  const half = (cx, r) => `M${cx - r} ${Y}A${r} ${r} 0 0 1 ${cx + r} ${Y}Z`, arc = (cx, r, a, b) => `M${pt(cx, a, r)}A${r} ${r} 0 0 1 ${pt(cx, b, r)}`;
  AD.meter = {
    /* 速さ v の針の角度。1km/h が 1 度 */
    ang: v => Math.max(0, Math.min(MAX, v)) - 90,
    build(el) {
      let s = '';
      for (let v = 0; v <= MAX; v += 10) { if (v % MAX === 0) continue; const b = v % 20 === 0; s += `<path d="M${pt(150, v - 90, 74)}L${pt(150, v - 90, b ? 66 : 70)}" class="tk${b ? ' b' : ''}${v > 100 ? ' r' : ''}"/>`; }
      for (const v of [20, 60, 100, 140]) { const [x, y] = pt(150, v - 90, 55); s += `<text x="${x}" y="${y}" class="nu">${v}</text>`; }
      el.innerHTML = `<svg viewBox="0 0 300 84" aria-hidden="true"><defs><linearGradient id="mS" x1="0" x2="1"><stop offset="0" stop-color="#5a74c4"/><stop offset=".55" stop-color="#c58bb4"/><stop offset="1" stop-color="#ffb25a"/></linearGradient></defs>
<path d="${half(41, 40)}" class="bg"/><path d="${arc(41, 34, -84, 84)}" stroke="url(#mS)" class="sky"/><g data-s><path d="M41 ${Y - 39}L41 ${Y - 27}" class="nd2"/></g><text x="39" y="63" class="km" data-k>0.0</text><text x="39" y="77.5" class="un">km</text>
<path d="${half(259, 40)}" class="bg" data-near/><text x="261" y="62" class="km" data-g>0</text><text x="261" y="76" class="un" data-t="near"></text>
<path d="${half(150, 80)}" class="bg big" data-hit/><path d="${arc(150, 77, 10, 88)}" class="red"/>${s}
<g data-n><path d="M148.7 ${Y - 40}L149.3 ${Y - 73}L150.7 ${Y - 73}L151.3 ${Y - 40}Z" class="nd"/></g><text x="150" y="60" class="sp" data-v>0</text><text x="150" y="77.5" class="un">km/h</text></svg>`;
      const q = x => el.querySelector(x); this.e = { n: q('[data-n]'), s: q('[data-s]'), v: q('[data-v]'), k: q('[data-k]'), g: q('[data-g]'), near: q('[data-near]'), hit: q('[data-hit]') }; this.o = {}; this.m = null; this.glow = -1;
    },
    set(G) {
      const e = this.e, o = this.o, put = (k, v, f) => { if (o[k] !== v) { o[k] = v; f(v); } }, v = G.v * 3.6;
      put('n', Math.round(this.ang(v) * 5) / 5, a => e.n.setAttribute('transform', `rotate(${a} 150 ${Y})`));
      put('s', Math.round(-84 + 168 * Math.min(1, G.t / AD.T.END)), a => e.s.setAttribute('transform', `rotate(${a} 41 ${Y})`));
      put('v', Math.round(v), x => { e.v.textContent = x; }); put('k', ((G.u - AD.T.U0) / 1000).toFixed(1), x => { e.k.textContent = x; }); put('g', G.near, x => { e.g.textContent = x; });
      if (G.near !== this.m) { this.glow = this.m !== null && G.near > this.m ? G.t + .9 : -1; this.m = G.near; }
      put('near', G.t < this.glow, x => e.near.classList.toggle('on', x)); put('hit', G.inv > 0, x => e.hit.classList.toggle('bad', x));
    }
  };
})();

/* スピードメーター（1980年代の国産車ふうの丸い針の計器）。AD.meter.set(G) を毎コマ呼ぶ。 */
(function () {
  const AD = window.AD, MAX = 180, A0 = -130, A1 = 130, C = 100;
  const ang = v => A0 + (A1 - A0) * Math.max(0, Math.min(1, v / MAX));
  const pt = (v, r) => { const a = (ang(v) - 90) * Math.PI / 180; return [(C + Math.cos(a) * r).toFixed(2), (C + Math.sin(a) * r).toFixed(2)]; };
  AD.meter = {
    build(el) {
      let s = '';
      for (let v = 0; v <= MAX; v += 5) { const big = v % 20 === 0, mid = v % 10 === 0, [x0, y0] = pt(v, 88), [x1, y1] = pt(v, big ? 75 : mid ? 79 : 83); s += `<path d="M${x0} ${y0}L${x1} ${y1}" class="tk${big ? ' b' : ''}${v > 100 ? ' r' : ''}"/>`; }
      for (let v = 0; v <= MAX; v += 20) { const [x, y] = pt(v, 62); s += `<text x="${x}" y="${y}" class="nu">${v}</text>`; }
      const [ax, ay] = pt(100, 92), [bx, by] = pt(MAX, 92);
      let od = ''; for (let i = 0; i < 5; i++) od += `<g transform="translate(${70 + i * 12} 128)"><rect width="11.4" height="16" class="${i === 4 ? 'dw' : 'db'}"/><text x="5.7" y="8.4" class="${i === 4 ? 'dwt' : 'dbt'}" data-d="${i}">0</text></g>`;
      el.innerHTML = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>
<radialGradient id="mF" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#1b2024"/><stop offset=".75" stop-color="#0c0f12"/><stop offset="1" stop-color="#050607"/></radialGradient>
<linearGradient id="mR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa0a4"/><stop offset=".45" stop-color="#2b2f33"/><stop offset="1" stop-color="#6d7276"/></linearGradient>
<linearGradient id="mD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".5" stop-color="#26292c"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
<circle cx="100" cy="100" r="98.5" fill="url(#mR)"/><circle cx="100" cy="100" r="95.5" fill="url(#mF)"/>
<path d="M${ax} ${ay}A92 92 0 0 1 ${bx} ${by}" class="red"/>${s}
<text x="100" y="68" class="un">km/h</text>${od}
<g class="lp" data-l="near"><circle cx="72" cy="163" r="4.2"/></g><g class="lp hit" data-l="hit"><circle cx="100" cy="172" r="4.2"/></g><g class="lp hit" data-l="brake"><circle cx="128" cy="163" r="4.2"/></g>
<g data-n><path d="M98.6 116L98.9 20L100 15L101.1 20L101.4 116Z" class="nd"/></g><circle cx="100" cy="100" r="9.5" class="hub"/><circle cx="100" cy="100" r="8" fill="#15181b"/></svg><span class="mn"><span data-t="near"></span> <b>0</b></span>`;
      const q = x => el.querySelector(x); this.n = q('[data-n]'); this.d = [...el.querySelectorAll('[data-d]')]; this.b = q('b'); this.l = {}; el.querySelectorAll('[data-l]').forEach(e => { this.l[e.dataset.l] = e; }); this.a = this.k = this.m = null; this.glow = 0;
    },
    set(G) {
      const a = Math.round(ang(G.v * 3.6) * 5) / 5; if (a !== this.a) { this.a = a; this.n.setAttribute('transform', `rotate(${a} 100 100)`); }
      const k = String(Math.max(0, Math.floor((G.u - AD.T.U0) / 100))).padStart(5, '0'); if (k !== this.k) { this.k = k; this.d.forEach((e, i) => { e.textContent = k[i]; }); }
      if (G.near !== this.m) { if (this.m !== null && G.near > this.m) this.glow = G.t + .9; else this.glow = 0; this.m = G.near; this.b.textContent = G.near; }
      const on = { near: G.t < this.glow, hit: G.inv > 0, brake: G.brake > .4 }; for (const n in on) if (this.l[n].on !== on[n]) { this.l[n].on = on[n]; this.l[n].classList.toggle('on', on[n]); }
    }
  };
})();

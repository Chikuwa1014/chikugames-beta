/* 画面の絵：題名のコース地図（等高線と道のり）と、結果の「滑った跡」。どちらも SVG。
   MAP＝実際のコースの、まん中の線の x（30 m おき）・標高差・ジャンプ台の数・崖 [道のり, 高さ]。コースを変えたら dev/ui.cjs が ずれを知らせる */
(function () {
  const HR = window.HR, N = 'var(--ink)', V = 'var(--rl)', P = 'var(--snow)', $ = id => document.getElementById(id), LOOK = HR.look = {}, LEN = 3420, STEP = 30, BASE = 3;
  const MAP = LOOK.MAP = {
    dawn: { drop: 1086, kick: 14, cliff: [], x: [0,1,5,10,14,17,17,15,13,13,14,17,20,23,24,24,22,17,10,1,-9,-19,-27,-32,-35,-35,-33,-28,-22,-16,-11,-7,-5,-4,-5,-6,-6,-6,-4,0,6,13,21,28,34,38,39,36,31,24,15,6,-2,-8,-12,-14,-14,-9,-8,-7,-7,-7,-9,-12,-15,-18,-20,-20,-19,-17,-12,-6,0,8,18,25,29,31,30,27,22,18,14,12,10,11,12,14,15,15,13,8,2,-3,-5,-4,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    kemono: { drop: 1219, kick: 13, cliff: [[1870,15],[2650,17]], x: [0,1,5,10,14,17,17,15,13,13,14,15,13,18,26,30,28,19,5,-6,-14,-17,-20,-26,-34,-40,-40,-31,-22,-16,-11,-7,-5,-4,-5,-6,-6,-6,-4,0,6,13,22,36,41,37,31,28,28,28,24,12,-3,-16,-21,-17,-9,-5,-9,-11,-10,-11,-14,-18,-23,-27,-30,-31,-30,-26,-19,-8,3,7,12,20,29,36,37,30,19,11,9,12,11,11,12,14,15,15,13,8,2,-3,-5,-4,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    kaze: { drop: 1280, kick: 16, cliff: [[1960,13]], x: [0,1,5,10,14,17,17,15,13,13,14,17,20,23,24,24,22,17,10,1,-9,-19,-27,-32,-35,-35,-33,-28,-22,-16,-11,-7,-5,-4,-5,-6,-6,-6,-4,0,6,13,21,28,34,38,39,36,31,24,15,6,-2,-8,-12,-14,-15,-13,-12,-11,-10,-11,-14,-18,-23,-27,-30,-31,-30,-26,-19,-10,0,10,18,25,29,31,30,27,22,18,14,12,10,11,12,14,15,15,13,8,2,-3,-5,-4,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    gake: { drop: 1476, kick: 13, cliff: [[515,11],[910,23],[1735,32],[2620,26]], x: [0,1,5,10,14,17,17,15,13,13,15,15,17,21,25,27,25,18,8,-2,-11,-18,-24,-30,-35,-37,-36,-30,-21,-13,-8,-7,-7,-7,-6,-4,-3,-4,-4,-2,3,12,23,31,37,38,36,33,30,25,18,8,-2,-11,-15,-15,-13,-10,-10,-11,-13,-14,-15,-16,-20,-25,-31,-34,-32,-26,-17,-7,1,9,16,23,29,33,33,28,21,15,12,12,13,14,13,12,12,13,13,10,4,-3,-6,-4,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    hida: { drop: 1514, kick: 11, cliff: [[1000,16],[1700,22],[2630,24]], x: [0,1,5,10,14,17,17,15,13,13,15,15,17,21,25,27,25,18,8,-2,-11,-18,-24,-30,-35,-37,-36,-30,-21,-13,-8,-7,-7,-7,-6,-4,-3,-4,-4,-2,3,12,23,31,37,38,36,33,30,25,18,8,-2,-11,-15,-15,-13,-10,-10,-11,-13,-14,-15,-16,-20,-25,-31,-34,-32,-26,-17,-7,1,9,16,23,29,33,33,28,21,15,12,12,13,14,13,12,12,13,13,10,4,-3,-6,-4,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    hyoga: { drop: 1553, kick: 11, cliff: [[970,18],[1440,24],[2250,38],[2640,28]], x: [0,1,5,10,14,17,17,15,13,13,15,15,17,21,25,27,25,18,8,-2,-11,-18,-24,-30,-35,-37,-36,-30,-21,-13,-8,-7,-7,-7,-6,-4,-3,-4,-4,-2,3,12,23,31,37,38,36,33,30,25,18,8,-2,-11,-15,-15,-13,-10,-10,-11,-13,-14,-15,-16,-20,-25,-31,-34,-32,-26,-17,-7,1,9,16,23,29,33,33,28,21,15,12,12,13,14,13,12,12,13,13,10,4,-3,-6,-4,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] }
  };
  const f1 = v => v.toFixed(1), port = () => innerHeight > innerWidth;
  /** 等高線。fs＝コースの線（道のり → [x, y]）。線の通る所は谷にする */
  function contours(fs, W, H, y0, y1, k) {
    const g = 6, nx = Math.ceil(W / g) + 1, ny = Math.ceil(H / g) + 1, Z = new Float32Array(nx * ny); let d = '';
    for (let j = 0; j < ny; j++) { const y = j * g, s = HR.clamp((y - y0) / (y1 - y0), 0, 1) * LEN, xs = fs.map(f => f(s)[0]); for (let i = 0; i < nx; i++) { const x = i * g; let z = y + 13 * Math.sin(x * .021 + y * .012) + 8 * Math.sin(x * .047 - y * .03 + 2) + Math.abs(x - W * .52) * .34; for (const c of xs) { const q = (x - c) / (17 * k); z += 11 * Math.exp(-q * q); } Z[j * nx + i] = z; } }
    for (let l = -20; l < H + W * .3 + 40; l += 11) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], p = []; for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4], u = Z[a[1] * nx + a[0]] - l, v = Z[b[1] * nx + b[0]] - l; if ((u < 0) !== (v < 0)) { const t = u / (u - v); p.push(f1((a[0] + (b[0] - a[0]) * t) * g) + ' ' + f1((a[1] + (b[1] - a[1]) * t) * g)); } } if (p.length > 1) d += 'M' + p[0] + 'L' + p[1]; }
    return d;
  }
  const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join(''), route = f => { const a = []; for (let s = 0; s <= LEN; s += STEP) a.push(f(s)); return path(a); };
  const tag = (d, c, w, x = '') => `<path d="${d}" fill="none" style="stroke:${c}" stroke-width="${w}" ${x}/>`;

  // ---------- 題名の地図 ----------
  let pkY = 0, pkL = [0, 0], ck = '', cd = '', last = null;
  /** o＝{ cur, open(id) }。名前のボタン（.cs）の置き場所も、線に合わせてここで決める */
  LOOK.map = o => {
    if (o) last = o; else o = last; const box = $('mp'), W = box.clientWidth, H = box.clientHeight; if (!o || !W || !H) return;
    const pt = port(), dr = pt ? W * .1495 : 44, cx = W * (pt ? .528 : .6), sp = Math.min(W * (pt ? .287 : .26), 190), k = sp / 112, y0 = pt ? dr * .47 + 33 : 52, y1 = H - dr * .53 - 16, LV = Object.keys(MAP).filter((id, i) => i < BASE || o.open(id)), F = {};   // はじめは 3 本。4 本目からは、開いたら 1 本ずつ足す
    for (const id of LV) { const b = (LV.indexOf(id) * 2 / (LV.length - 1) - 1) * sp, a = .34, X = MAP[id].x; F[id] = s => { const t = s / LEN, i = Math.min(X.length - 1, s / STEP), j = Math.floor(i), x = X[j] + ((X[j + 1] ?? X[j]) - X[j]) * (i - j); return [cx + b * Math.pow(Math.sin(Math.PI * Math.min(1, t)), .75) + x * a * k * Math.min(1, t * 5, (1 - t) * 6), y0 + (y1 - y0) * t]; }; }
    const free = []; for (let x = cx; x <= W + (pt ? 12 : H * .5); x += 6) { const q = (x - cx) / k; free.push([x, y0 - 3 + 5 * Math.sin(q * .075) * Math.min(1, q / 30) - q * .03]); }
    const D = {}; for (const id in F) D[id] = route(F[id]); D.free = path(free); { const p = F.dawn(LEN * (pt ? .76 : .5)), x1 = pt ? W * .045 : cx - sp * 1.9, yy = pt ? y1 + 5 : p[1] + 12; pkL = [x1, yy]; D.park = path([0, .2, .4, .6, .8, 1].map(t => [p[0] + (x1 - p[0]) * t, p[1] + (yy - p[1]) * Math.pow(t, .8) + 5 * Math.sin(t * 9)])); pkY = p[1]; }
    const key = [W, H, LV].join(); if (key !== ck) { ck = key; cd = contours(Object.values(F), pt ? W : W + H * .5, H, y0, y1, k); }
    let h = tag(cd, 'var(--con)', .9) + `<path d="M0 ${H}L${W * 2} ${f1(H - dr * 2)}V${H + 24}H0Z" style="fill:${P}"/>`; const c = o.cur, m = MAP[c];
    for (const id in D) if (id !== c) h += tag(D[id], P, 9) + tag(D[id], o.open(id) ? N : 'var(--dim)', o.open(id) ? 2.6 : 1.8, id === 'free' ? 'stroke-dasharray="9 5"' : '');
    h += tag(D[c], P, 13) + tag(D[c], V, 7, c === 'free' ? 'class="fl" stroke-dasharray="16 6"' : 'class="dr" pathLength="1"');
    if (m) { let ly = -99; m.cliff.forEach(q => { const p = F[c](q[0]); h += `<path d="M${f1(p[0] - 13)} ${f1(p[1] + 4)}L${f1(p[0] + 13)} ${f1(p[1] - 4)}" style="stroke:${N}" stroke-width="5"/>`; if (p[1] - ly < 15) return; ly = p[1]; h += `<text x="${f1(p[0] - 18)}" y="${f1(p[1] + 7)}" text-anchor="end" font-size="13" style="fill:${N};stroke:${P}" stroke-width="5" paint-order="stroke">${q[1]}m</text>`; }); }
    for (const id in D) if (o.open(id)) h += tag(D[id], '#0000', 40, `data-k="${id}"`);
    $('mpS').setAttribute('viewBox', `0 0 ${W} ${H}`); $('mpS').innerHTML = h;
    const at = { free: { right: 14, y: y0 - 22 }, park: { left: pt ? 14 : pkL[0], y: pkL[1] - (pt ? 27 : 22) } };
    // 難易度の札は、線の上に高さを互いちがいにして置く（となりと押しまちがえないように）
    LV.forEach((id, i) => { const p = F[id](LEN * (i % 2 ? .66 : .32)); at[id] = { left: p[0] - 14, y: p[1] }; });
    document.querySelectorAll('.cs').forEach(e => { const q = at[e.dataset.k]; e.hidden = !q; if (!q) return; e.style.left = q.left === undefined ? 'auto' : q.left - 8 + 'px'; e.style.right = q.right === undefined ? 'auto' : q.right - 8 + 'px'; e.style.top = q.y - 22 + 'px'; });
  };
  LOOK.info = id => MAP[id];

  // ---------- 結果：滑った跡に、決めた技をならべる ----------
  LOOK.trace = r => {
    const box = $('trace'), W = box.clientWidth, T = r.trail || [], L = Math.max(200, r.s), A = r.tricks.filter(q => q.s !== undefined).map(q => q).sort((a, b) => b.pt - a.pt).slice(0, 5).sort((a, b) => a.s - b.s); box.hidden = !A.length || T.length < 3; if (box.hidden || !W) return;
    const n = A.length, H = Math.max(120, n * 50 + 8), cx = 58, st = Math.max(1, Math.floor(T.length / 130)), Q = T.filter((q, i) => i % st === 0 || i === T.length - 1), mid = Q.reduce((a, q) => a + q[1], 0) / Q.length, dev = Math.max(12, ...Q.map(q => Math.abs(q[1] - mid))), X = x => cx + (x - mid) / dev * 42, Y = s => HR.clamp(s / L, 0, 1) * H;
    const px = s => { let i = 0; while (i < T.length - 1 && T[i + 1][0] < s) i++; return X(T[i][1]); }, line = path(Q.map(q => [X(q[1]), Y(q[0])])), f = s => { const i = Math.min(Q.length - 1, Math.round(s / LEN * (Q.length - 1))); return [X(Q[i][1]), 0]; };
    const y = A.map(q => HR.clamp(Y(q.s), 16, H - 34)); for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] + 46); for (let i = n - 1, m = H - 26; i >= 0; i--) { y[i] = Math.min(y[i], m); m = y[i] - 46; }
    let h = tag(contours([f], W, H, 0, H, 1), 'var(--con2)', .9) + tag(line, P, 13) + tag(line, N, 5, 'class="dr" pathLength="1"'); const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    A.forEach((q, i) => { const b = r.best && q.pt === r.best.pt && q.name === r.best.name, c = b ? V : N, x = px(q.s), u = HR.ui.split(q.name), a = u.num ? [u.lead, u.dir].filter(Boolean).join(' ') + (u.dir && HR.lang === 'ja' ? '' : ' ') + u.num : u.main, w = W - 224, cw = t => [...t].reduce((k, ch) => k + (ch > '\u2e80' ? 1 : .6), 0), fs = Math.min(b ? 28 : 19, w / cw(a)), sub = u.kind; h += `<g class="in" style="animation-delay:${(.25 + i * .13).toFixed(2)}s">` + tag(`M${f1(x)} ${f1(Y(q.s))}L112 ${f1(y[i])}H122`, c, 2) + tag(`M${f1(x - 9)} ${f1(Y(q.s) + 3)}L${f1(x + 9)} ${f1(Y(q.s) - 3)}`, c, 9) + `<g style="fill:${c};stroke:${P}" stroke-width="6" paint-order="stroke"><text x="128" y="${f1(y[i] + fs * .34)}" font-size="${f1(fs)}">${esc(a)}</text><text x="${W - 4}" y="${f1(y[i] + (b ? 8 : 6))}" text-anchor="end" font-size="${b ? 23 : 18}">${q.pt.toLocaleString()}</text><text x="128" y="${f1(y[i] + (b ? 28 : 22))}" font-size="${f1(Math.min(13, (W - 136) / Math.max(1, cw(sub))))}" style="font-weight:500">${esc(sub)}</text></g></g>`; });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${h}</svg>`;
  };
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!$('title').hidden) LOOK.map(); if (!$('result').hidden && LOOK.res) LOOK.trace(LOOK.res); }, 120); });
})();

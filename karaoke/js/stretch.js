/* 音の長さだけを変える（高さはそのまま）。WSOLA：短く切った音を、波の形がいちばん合う位置で重ね直す。
   できた音を rate 倍で鳴らすと、曲の速さを変えずに高さ（キー）だけが変わる。受け取り：{id, chs:[Float32Array], k} → 返し：{id, chs}（k＝長さの倍率） */
onmessage = e => {
  const { id, chs, k } = e.data, N = chs[0].length, W = 2048, H = W / 2, S = 420, M = Math.floor(N * k), out = chs.map(() => new Float32Array(M + W)), win = new Float32Array(W); for (let i = 0; i < W; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / W);
  const D = 4, L = Math.floor(N / D), m = new Float32Array(L + 1); for (const c of chs) for (let i = 0; i < L; i++) m[i] += c[i * D] + c[i * D + 1] + c[i * D + 2] + c[i * D + 3];
  let p = 0;
  for (let n = 0; n * H < M; n++) {
    const want = Math.round(n * H / k); let q = want;
    if (n) { const t = Math.round((p + H) / D), w = H / D, R = S / D, c0 = Math.round(want / D); let best = -1e9; for (let d = -R; d <= R; d++) { const a = c0 + d; if (a < 0 || a + w >= L || t + w >= L) continue; let s = 0, g = 1e-6; for (let i = 0; i < w; i += 2) { s += m[t + i] * m[a + i]; g += m[a + i] * m[a + i]; } s /= Math.sqrt(g); if (s > best) { best = s; q = a * D; } } }
    for (let c = 0; c < chs.length; c++) { const x = chs[c], o = out[c], b = n * H; for (let i = 0; i < W; i++) { const v = x[q + i]; if (v === undefined) break; o[b + i] += v * (n || i >= H ? win[i] : 1); } } p = q;
  }
  const r = out.map(o => o.slice(0, M)); postMessage({ id, chs: r }, r.map(o => o.buffer));
};

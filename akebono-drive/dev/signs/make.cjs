/* 標識の絵（assets/signs.jpg、2048×2048）を作る。
   使い方：node akebono-drive/dev/signs/make.cjs … 2枚とも作る（signs.jpg＝1つ目の面、signs_bay.jpg＝湾岸。枠の置き場所は同じ）   … playwright と IPA Pゴシックが要る
   置き場所を変えたら、js/world.js の UV（標識の枠）と js/look.js の丸い標識・電光板の枠もそろえる。 */
const { chromium } = require('playwright'), path = require('path');
const draw = bay => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d'), G = '#0a6a3f', W = '#f2f4ef';
  c.fillStyle = '#0a3c28'; c.fillRect(0, 0, 2048, 2048); c.lineJoin = 'round'; c.textBaseline = 'middle';
  const JP = 'IPAPGothic', EN = 'Inter, Arial';
  /* 和文は細いので、縁を足して標識の太さにする */
  const jp = (s, x, y, h, col, al, max) => { c.font = `${h}px ${JP}`; c.textAlign = al || 'center'; c.fillStyle = c.strokeStyle = col || W; c.lineWidth = h * .036; c.strokeText(s, x, y, max); c.fillText(s, x, y, max); };
  const en = (s, x, y, h, col, al, w) => { c.font = `${w || 500} ${h}px ${EN}`; c.textAlign = al || 'center'; c.fillStyle = col || W; c.fillText(s, x, y); };
  const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const board = (x, y, w, h, bg) => { c.fillStyle = bg || G; c.fillRect(x, y, w, h); c.strokeStyle = W; c.lineWidth = 7; rr(x + 10, y + 10, w - 20, h - 20, 22); c.stroke(); };
  const num = (s, x, y, k) => { c.strokeStyle = W; c.lineWidth = 5 * k; rr(x, y, 112 * k, 66 * k, 12 * k); c.stroke(); en(s, x + 56 * k, y + 35 * k, 44 * k, W, 'center', 600); };
  const poly = (p, col) => { c.fillStyle = col || W; c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fill(); };
  const arrow = (x, y, L, w, a) => { c.save(); c.translate(x, y); c.rotate(a); poly([[-w / 2, L / 2], [-w / 2, -L * .1], [-w * 1.45, -L * .1], [0, -L / 2], [w * 1.45, -L * .1], [w / 2, -L * .1], [w / 2, L / 2]]); c.restore(); };
  /* 分岐の予告：本線の太い矢印から、左へ枝が出る図 */
  const ahead = (x, d) => {
    board(x, 0, 1024, 431); jp('曙', x + 330, 78, 92); en('JCT', x + 465, 82, 82, W, 'center', 600); en(d, x + 960, 80, 92, W, 'right', 600); en('Akebono JCT', x + 60, 82, 27, W, 'left');
    const m = x + 560; poly([[m - 15, 410], [m - 15, 214], [m - 40, 214], [m, 146], [m + 40, 214], [m + 15, 214], [m + 15, 410]]);
    poly([[m - 15, 392], [m - 15, 340], [m - 92, 268], [m - 74, 249], [m - 146, 232], [m - 128, 304], [m - 110, 286]]);
    num('E98', x + 60, 138, .86); jp('朝霧', x + 262, 268, 116); en('Asagiri', x + 262, 356, 40);
    num('E99', x + 868, 134, .86); jp('日の出', x + 800, 268, 116, W, 'center', 330); en('Hinode', x + 800, 356, 40);
  };
  if (!bay) { ahead(0, '1km'); ahead(1024, '500m'); }
  else { board(0, 0, 1024, 431); num('E99', 60, 60, 1.1); jp('湾岸大橋', 560, 152, 128); en('Wangan Bridge', 560, 248, 46); jp('日の出', 330, 338, 92, W, 'center', 300); en('Hinode', 620, 344, 56); arrow(900, 300, 170, 50, 0); }
  board(0, 440, 768, 453); num('E98', 46, 480, 1.05); jp('曙', 330, 520, 84); en('JCT', 450, 523, 74, W, 'center', 600); jp('朝霧・東雲', 350, 670, 122); en('Asagiri', 190, 800, 44); en('Shinonome', 440, 800, 44); arrow(672, 800, 150, 44, -.72);
  board(776, 440, 768, 361); num('E99', 816, 474, 1); jp('日の出・湾岸', 1160, 610, 112, W, 'center', 640); en('Hinode', 1040, 716, 40); en('Wangan', 1290, 716, 40); arrow(860, 722, 96, 36, Math.PI); arrow(1462, 722, 96, 36, Math.PI);
  board(1552, 440, 480, 240); jp('朝霧・東雲', 1836, 530, 72); en('Asagiri', 1740, 615, 30); en('Shinonome', 1890, 615, 30); arrow(1628, 572, 104, 32, -.72);
  board(1552, 690, 480, 240); jp('日の出・湾岸', 1756, 780, 66, W, 'center', 340); en('Hinode', 1700, 865, 30); en('Wangan', 1850, 865, 30); arrow(1968, 812, 120, 32, 0);
  const speed = (x, n) => { c.fillStyle = '#222'; c.fillRect(x, 900, 256, 256); const o = (r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x + 128, 1028, r, 0, 7); c.fill(); }; o(128, W); o(120, '#c8141c'); o(90, W); en(n, x + 128, 1036, 124, '#12308c', 'center', 700); };
  speed(0, '80'); speed(264, '60');
  const dist = (x, l) => { board(x, 900, 480, 320); l.forEach(([a, b, k], i) => { const y = 958 + i * 90; jp(a, x + 40, y - 6, 62, W, 'left', 230); en(b, x + 42, y + 36, 22, W, 'left'); en(k, x + 370, y + 4, 66, W, 'right', 600); en('km', x + 380, y + 12, 38, W, 'left'); }); };
  dist(528, bay ? [['湾岸大橋', 'Wangan Br.', '1'], ['日の出', 'Hinode', '4'], ['汐見', 'Shiomi', '18']] : [['日の出', 'Hinode', '6'], ['湾岸', 'Wangan', '14'], ['汐見', 'Shiomi', '32']]); dist(1016, [['朝霧', 'Asagiri', '4'], ['東雲', 'Shinonome', '11'], ['明野', 'Akeno', '27']]);
  /* 非常電話・非常駐車帯 */
  c.fillStyle = G; c.fillRect(1504, 940, 240, 240); c.fillStyle = W; rr(1564, 956, 120, 120, 10); c.fill(); c.save(); c.translate(1624, 1016); c.rotate(-.7); c.strokeStyle = G; c.lineWidth = 20; c.lineCap = 'round'; c.beginPath(); c.arc(0, 26, 44, Math.PI * 1.22, Math.PI * 1.78); c.stroke(); c.fillStyle = G; rr(-50, -14, 26, 34, 6); c.fill(); rr(24, -14, 26, 34, 6); c.fill(); c.restore(); jp('非常電話', 1624, 1112, 50); en('SOS', 1624, 1156, 30, W, 'center', 700);
  c.fillStyle = G; c.fillRect(1752, 940, 240, 240); en('P', 1872, 1020, 130, W, 'center', 700); jp('非常駐車帯', 1872, 1122, 42); en('Emergency', 1872, 1160, 24);
  /* 電光の情報板：ます目の点で光る文字 */
  c.fillStyle = '#050606'; c.fillRect(0, 1230, 1024, 256);
  { const w = 256, h = 64, t = document.createElement('canvas'); t.width = w; t.height = h; const k = t.getContext('2d', { willReadFrequently: true }); k.fillStyle = '#fff'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.strokeStyle = '#fff'; k.lineWidth = .8;
    k.font = `28px ${JP}`; const [A, Z] = bay ? ['湾岸大橋  横風', '走行注意'] : ['この先  路面ぬれ', 'スリップ注意']; k.fillText(A, 128, 17, 244); k.strokeText(A, 128, 17, 244); k.fillText(Z, 128, 48); k.strokeText(Z, 128, 48); const d = k.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 110) { c.fillStyle = y < 32 ? '#ff9a1c' : '#ffb63a'; c.beginPath(); c.arc(x * 4 + 2, 1230 + y * 4 + 2, 1.9, 0, 7); c.fill(); } }
  /* 車間確認 */
  ['0m', '50m', '100m'].forEach((s, i) => { const x = 1032 + i * 208; c.fillStyle = G; c.fillRect(x, 1230, 200, 200); c.strokeStyle = W; c.lineWidth = 5; rr(x + 7, 1237, 186, 186, 12); c.stroke(); jp('車間確認', x + 100, 1284, 42); en(s, x + 100, 1362, s.length > 3 ? 62 : 72, W, 'center', 700); });
  /* キロポストの数字：白地に緑（100m ごと）と、緑地に白（1km ごと） */
  [...'0123456789.'].forEach((s, i) => { for (const [y, a, b] of [[1500, W, G], [1604, G, W]]) { c.fillStyle = a; c.fillRect(i * 64, y, 64, 96); en(s, i * 64 + 32, y + 51, 82, b, 'center', 700); } });
  c.fillStyle = W; c.fillRect(0, 1710, 512, 90); jp('曙 跨 道 橋', 256, 1756, 60, '#1b1d1c'); 
  return cv.toDataURL('image/jpeg', .9);
};
(async () => { const b = await chromium.launch(), p = await b.newPage(); const put = async (bay, f) => { const u = await p.evaluate(draw, bay); require('fs').writeFileSync(path.join(__dirname, '../../assets', f), Buffer.from(u.split(',')[1], 'base64')); }; if (process.argv[2] !== 'bay') await put(false, 'signs.jpg'); await put(true, 'signs_bay.jpg'); await b.close(); })();

/* 画質ごとの読み込み量（MANIFEST を展開して、ファイルの大きさを足す）。使い方：node machizukuri/dev/loadsize.cjs
   「村まで」＝ town: true の組（町の建物・舗装道路の写真・コンクリートの写真）をのぞく量。「全部」＝町の組まで全部読んだ量（β0.4.0 から）。
   目標（β0.4.0）：中で 村まで 35.5 MiB 以下・全部 40 MiB 以下（β0.3.2 の実測：高 37.46・中 33.45・低 2.20 MiB） */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
global.window = { MZ: { gfx: {} } }; global.BABYLON = {};
eval(fs.readFileSync(path.join(root, 'js/gfx/assets.js'), 'utf8'));
const G = window.MZ.gfx;
const size = (t, withTown) => {
  const seen = new Set(); let sum = 0, miss = 0;
  G.MANIFEST.filter(g => g.tiers.includes(t) && (withTown || !g.town)).forEach(g => {
    let f = typeof g.files === 'function' ? g.files(t) : (g.files || []); f = f.slice();
    (g.models || []).forEach(m => f.push('assets/models/' + m + '.glb'));
    f.forEach(p => { if (seen.has(p)) return; seen.add(p); try { sum += fs.statSync(path.join(root, p)).size; } catch (e) { miss++; console.log('  ファイルが無い', p); } });
  });
  return { mib: sum / 1048576, n: seen.size, miss };
};
for (const t of ['high', 'mid', 'low']) {
  const a = size(t, false), b = size(t, true);
  console.log(t.padEnd(5), '村まで', a.mib.toFixed(2) + ' MiB', a.n + ' 本', '／ 全部', b.mib.toFixed(2) + ' MiB', b.n + ' 本', '／ 町の組だけ', (b.mib - a.mib).toFixed(2) + ' MiB', (b.n - a.n) + ' 本', (a.miss + b.miss) ? '無い ' + (a.miss + b.miss) : '');
}

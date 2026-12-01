/* 画質ごとの読み込み量（MANIFEST を展開して、ファイルの大きさを足す）。使い方：node machizukuri/dev/loadsize.cjs
   「村まで」＝ town: true・city: true の組（町の建物・舗装道路の写真・コンクリートの写真・都市の建物・バス・自転車）をのぞく量。「町まで」＝ city: true の組（β0.5.0。都市の建物・バス・自転車・公園の葉の写真）だけをのぞく量
   （段階が町までの街が読む量）。「全部」＝都市の組まで全部読んだ量。
   目標（β0.5.0）：中で 町まで β0.4.0 のまま（36.66 MiB 前後）・全部 45 MiB 以下（β0.4.0 の実測：高 40.94・中 36.66・低 2.26 MiB の全部。村まで 高 37.68・中 33.67・低 2.08） */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
global.window = { MZ: { gfx: {} } }; global.BABYLON = {};
eval(fs.readFileSync(path.join(root, 'js/gfx/assets.js'), 'utf8'));
const G = window.MZ.gfx;
const size = (t, withTown, withCity) => {
  const seen = new Set(); let sum = 0, miss = 0;
  G.MANIFEST.filter(g => g.tiers.includes(t) && (withTown || !g.town) && (withCity || !g.city)).forEach(g => {
    let f = typeof g.files === 'function' ? g.files(t) : (g.files || []); f = f.slice();
    (g.models || []).forEach(m => f.push('assets/models/' + m + '.glb'));
    f.forEach(p => { if (seen.has(p)) return; seen.add(p); try { sum += fs.statSync(path.join(root, p)).size; } catch (e) { miss++; console.log('  ファイルが無い', p); } });
  });
  return { mib: sum / 1048576, n: seen.size, miss };
};
for (const t of ['high', 'mid', 'low']) {
  const a = size(t, false, false), m = size(t, true, false), b = size(t, true, true);
  console.log(t.padEnd(5), '村まで', a.mib.toFixed(2) + ' MiB', a.n + ' 本', '／ 町まで', m.mib.toFixed(2) + ' MiB', m.n + ' 本', '／ 全部', b.mib.toFixed(2) + ' MiB', b.n + ' 本', '／ 町の組だけ', (m.mib - a.mib).toFixed(2) + ' MiB', (m.n - a.n) + ' 本', '／ 都市の組だけ', (b.mib - m.mib).toFixed(2) + ' MiB', (b.n - m.n) + ' 本', (a.miss + b.miss) ? '無い ' + (a.miss + b.miss) : '');
}

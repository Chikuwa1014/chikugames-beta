/* js/data.js の配置を JSON にして出す（Blender 側が読む）。node level.cjs > level.json */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/data.js'), 'utf8'), ctx);
const L = ctx.NP.level;
process.stdout.write(JSON.stringify({ cols: L.cols, hills: L.hills, paths: L.paths, props: L.props, trees: L.trees, deco: L.deco.filter(d => /bush|berry/.test(d.t)), cats: L.cats }));

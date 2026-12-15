// ローポリ猫パラダイス β0.1.0 — 小さな島1つの配置（当たり判定のデータ）
// 単位 m。+Z が北。見た目は render.js がこのデータと飾りから作る。
// climb:true の箱が「登れる面」。見た目には爪あとの印が付く。
(function (root) {
  var NP = root.NP = root.NP || {};

  NP.buildLevel = function () {
    var cs = [];
    function box(x0, y0, z0, x1, y1, z1, style, opt) {
      var c = { k: 'box', x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, style: style || 'wood' };
      if (opt) for (var key in opt) c[key] = opt[key];
      cs.push(c); return c;
    }
    function ramp(x0, y0, z0, x1, y1, z1, axis, dir, style) {
      var c = { k: 'ramp', x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, axis: axis, dir: dir, style: style };
      cs.push(c); return c;
    }
    // 木：幹は登れる。葉の上は歩ける
    function tree(cx, cz, base, trunkTop, crownBottom, half) {
      box(cx - 0.25, base, cz - 0.25, cx + 0.25, trunkTop, cz + 0.25, 'trunk', { climb: true, noCam: true, visTop: crownBottom + 0.45 });
      box(cx - half, crownBottom, cz - half, cx + half, trunkTop, cz + half, 'leaves', { noCam: true, crown: { cx: cx, cz: cz, top: trunkTop, bottom: crownBottom, r: half * 1.42 } });
    }

    // 島の土台
    cs.push({ k: 'disk', cx: 0, cz: 0, r: 23, y0: -3, y1: 0, style: 'island' });

    // ひだまり広場の箱
    box(1.6, 0, -1.4, 2.4, 0.8, -0.6, 'crate');
    box(1.75, 0.8, -1.25, 2.35, 1.4, -0.65, 'crate');
    box(2.6, 0, -1.2, 3.2, 0.6, -0.6, 'crate');
    // 低い台（クッション代わり）
    box(-2.2, 0, 1.2, -1.0, 0.35, 2.4, 'cushion');

    // 南の塀（歩ける）→ 一段高い石塀 → 棚の壁 → 見晴らし台
    box(-12, 0, -12.1, 6, 1.0, -11.9, 'fence');
    box(6, 0, -12.15, 14, 1.7, -11.85, 'stone');
    box(14, 0, -12.15, 14.3, 4.0, -2, 'stone');
    box(13.4, 0.8, -9.8, 14, 0.95, -9.0, 'shelf');
    box(13.4, 1.65, -8.2, 14, 1.8, -7.4, 'shelf');
    box(13.4, 2.5, -6.6, 14, 2.65, -5.8, 'shelf');
    box(13.4, 3.35, -5.0, 14, 3.5, -4.2, 'shelf');
    box(14.3, 3.85, -3.4, 16.3, 4.0, -1.4, 'deck');

    // 西の丘（坂で上がる）
    box(-15, 0, 3, -7, 2.2, 12, 'hill');
    ramp(-7, 0, 5, -2, 2.2, 8, 'x', -1, 'hillramp');
    box(-9.5, 2.2, 3.9, -8.0, 2.65, 4.5, 'bench');
    tree(-12, 9, 2.2, 5.7, 4.6, 1.05);

    // 家（屋根は斜面、ツタの格子は登れる）
    box(5, 0, 3, 11, 2.8, 9, 'house');
    ramp(4.5, 2.8, 3, 8, 4.2, 9, 'x', 1, 'roof');
    ramp(8, 2.8, 3, 11.5, 4.2, 9, 'x', -1, 'roof');
    box(9.2, 3.4, 6.5, 9.8, 4.8, 7.1, 'brick');
    box(6.2, 0, 2.7, 7.4, 2.8, 3.0, 'trellis', { climb: true });
    box(3.7, 0, 5.2, 4.5, 1.15, 6.0, 'barrel');
    box(4.3, 1.85, 6.3, 5.0, 2.0, 7.3, 'shelf');

    // 木
    tree(-4, -3, 0, 3.2, 2.3, 1.05);
    tree(2.5, 11, 0, 3.6, 2.7, 1.1);
    tree(-3, 15.5, 0, 3.0, 2.2, 1.0);
    tree(10, -6, 0, 3.4, 2.5, 1.05);

    // 桟橋と海の岩
    box(-1, -0.25, 22, 1, 0.05, 29, 'pier');
    box(3, -1.5, 25, 4.5, 0.3, 26.5, 'rock');
    box(5.6, -1.5, 27, 6.8, 0.65, 28.2, 'rock');

    // 岩
    box(-17, 0, -6, -15.5, 0.7, -4.5, 'rock');
    box(-16.3, 0.7, -5.6, -15.6, 1.3, -4.9, 'rock');
    box(16, 0, 8, 17.6, 0.9, 9.6, 'rock');

    return {
      colliders: cs,
      spawn: { x: 0, y: 0, z: -5, yaw: 0 }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);

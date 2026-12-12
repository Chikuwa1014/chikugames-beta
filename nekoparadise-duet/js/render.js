// ローポリ猫パラダイス β0.1.0 — 島の見た目（当たり判定データから作る＋飾り）
// 動かない物は頂点カラーにして 1 つのメッシュにまとめ、描画を軽くする。
(function (root) {
  var NP = root.NP = root.NP || {};
  var B = root.BABYLON;

  function hex(h) { return B.Color3.FromHexString(h); }
  var PAL = {
    grass: '#8CCB68', grassDark: '#78B95A', sand: '#EAD8A6', dirt: '#B98D5B',
    crate: '#D9A066', crateEdge: '#B27C45', fence: '#EBD5B0', stone: '#B9B8B0', stoneDark: '#A3A29A',
    shelf: '#A67C52', deck: '#B08457', hillTop: '#86C564', hillSide: '#BE976A', bench: '#9C6B45',
    trunk: '#8A5A3B', leaves: '#5FAF4C', leaves2: '#6DBB55', leaves3: '#549E43',
    house: '#F4E7D0', houseTrim: '#D8C3A0', roof: '#D9694F', roofSide: '#B9563F', brick: '#B5533C',
    trellis: '#77A24E', barrel: '#7A5634', pier: '#A8845D', rock: '#9DA3A8', rockDark: '#8A9095',
    cushion: '#EBA2AA', mark: '#FFF4DC', window: '#5E7F9C', door: '#8B5E3C', flower1: '#FF8FA3',
    flower2: '#FFE066', flower3: '#FFFFFF', path: '#D8CBB0', islet: '#7FB66A'
  };
  var STYLE = {
    crate: ['crate', 'crateEdge'], cushion: ['cushion', 'cushion'], fence: ['fence', 'fence'],
    stone: ['stone', 'stoneDark'], shelf: ['shelf', 'shelf'], deck: ['deck', 'deck'],
    hill: ['hillTop', 'hillSide'], hillramp: ['hillTop', 'hillSide'], bench: ['bench', 'bench'],
    trunk: ['trunk', 'trunk'], house: ['houseTrim', 'house'], roof: ['roof', 'roofSide'], brick: ['brick', 'brick'],
    trellis: ['trellis', 'trellis'], barrel: ['barrel', 'barrel'], pier: ['pier', 'pier'], rock: ['rock', 'rockDark']
  };

  // 乱数（毎回同じ島になるように固定）
  var seed = 1014;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  // 法線で色を分ける（上面・側面）。jitter で面ごとに少し色をずらす
  function paint(mesh, top, side, jitter) {
    var pos = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    var nor = mesh.getVerticesData(B.VertexBuffer.NormalKind);
    var idx = mesh.getIndices();
    var n = pos.length / 3, col = new Float32Array(n * 4);
    var ct = hex(top), cs = hex(side);
    // 面ごとに同じ色にするため、三角形単位で塗る
    for (var t = 0; t < idx.length; t += 3) {
      var j = jitter ? (rnd() - 0.5) * jitter : 0;
      for (var k = 0; k < 3; k++) {
        var v = idx[t + k], ny = nor[v * 3 + 1], c = ny > 0.6 ? ct : cs;
        col[v * 4] = clamp01(c.r + j); col[v * 4 + 1] = clamp01(c.g + j); col[v * 4 + 2] = clamp01(c.b + j); col[v * 4 + 3] = 1;
      }
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind, col);
    return mesh;
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function block(scene, x0, y0, z0, x1, y1, z1, top, side, jitter) {
    var m = B.MeshBuilder.CreateBox('b', { width: x1 - x0, height: y1 - y0, depth: z1 - z0, updatable: true }, scene);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.bakeCurrentTransformIntoVertices();
    return paint(m, PAL[top] || top, PAL[side] || side, jitter);
  }

  // 斜面：箱の低い側の上の頂点を下へつぶしてくさびにする
  function wedge(scene, c, top, side) {
    var m = B.MeshBuilder.CreateBox('w', { size: 1, updatable: true }, scene);
    var pos = m.getVerticesData(B.VertexBuffer.PositionKind);
    for (var i = 0; i < pos.length; i += 3) {
      var a = c.axis === 'x' ? pos[i] : pos[i + 2];
      var low = c.dir > 0 ? a < 0 : a > 0;
      if (pos[i + 1] > 0 && low) pos[i + 1] = -0.5;
    }
    m.updateVerticesData(B.VertexBuffer.PositionKind, pos);
    var nor = [];
    B.VertexData.ComputeNormals(pos, m.getIndices(), nor);
    m.updateVerticesData(B.VertexBuffer.NormalKind, nor);
    m.scaling.set(c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0);
    m.position.set((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2);
    m.bakeCurrentTransformIntoVertices();
    return paint(m, PAL[top], PAL[side], 0);
  }

  function ico(scene, cx, cy, cz, rx, ry, rz, color, jitter) {
    var m = B.MeshBuilder.CreateIcoSphere('i', { radius: 1, subdivisions: 1, flat: true, updatable: true }, scene);
    m.scaling.set(rx, ry, rz);
    m.rotation.y = rnd() * Math.PI;
    m.position.set(cx, cy, cz);
    m.bakeCurrentTransformIntoVertices();
    return paint(m, PAL[color] || color, PAL[color] || color, jitter);
  }

  function cone(scene, x, y, z, d, h, color, tess) {
    var m = B.MeshBuilder.CreateCylinder('c', { diameterTop: 0, diameterBottom: d, height: h, tessellation: tess || 4, updatable: true }, scene);
    m.convertToFlatShadedMesh();
    m.rotation.y = rnd() * Math.PI;
    m.position.set(x, y + h / 2, z);
    m.bakeCurrentTransformIntoVertices();
    return paint(m, PAL[color] || color, PAL[color] || color, 0.06);
  }

  // 登れる面の印：爪あと（3本線）を各側面に付ける
  function claw(scene, list, c) {
    var ys = [];
    for (var y = c.y0 + 0.35; y < c.y1 - 0.2; y += 1.1) ys.push(y);
    var faces = [
      { x: (c.x0 + c.x1) / 2, z: c.z0 - 0.006, ax: 'x', w: c.x1 - c.x0 },
      { x: (c.x0 + c.x1) / 2, z: c.z1 + 0.006, ax: 'x', w: c.x1 - c.x0 },
      { x: c.x0 - 0.006, z: (c.z0 + c.z1) / 2, ax: 'z', w: c.z1 - c.z0 },
      { x: c.x1 + 0.006, z: (c.z0 + c.z1) / 2, ax: 'z', w: c.z1 - c.z0 }
    ];
    faces.forEach(function (f) {
      ys.forEach(function (y) {
        for (var s = -1; s <= 1; s++) {
          var off = s * Math.min(0.09, f.w * 0.18);
          var m = B.MeshBuilder.CreateBox('m', { width: f.ax === 'x' ? 0.03 : 0.012, height: 0.28, depth: f.ax === 'z' ? 0.03 : 0.012, updatable: true }, scene);
          m.rotation[f.ax === 'x' ? 'z' : 'x'] = 0.18;
          m.position.set(f.x + (f.ax === 'x' ? off : 0), y + s * 0.03, f.z + (f.ax === 'z' ? off : 0));
          m.bakeCurrentTransformIntoVertices();
          list.push(paint(m, PAL.mark, PAL.mark, 0));
        }
      });
    });
  }

  NP.buildScene = function (engine, level) {
    var scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0.75, 0.9, 0.96, 1);
    scene.ambientColor = new B.Color3(0.25, 0.25, 0.25);
    scene.fogMode = B.Scene.FOGMODE_LINEAR;
    scene.fogColor = new B.Color3(0.75, 0.9, 0.96);
    scene.fogStart = 45; scene.fogEnd = 140;
    scene.skipPointerMovePicking = true;
    scene.autoClear = true;

    var hemi = new B.HemisphericLight('hemi', new B.Vector3(0.2, 1, 0.3), scene);
    hemi.intensity = 0.8; hemi.groundColor = new B.Color3(0.5, 0.55, 0.65); hemi.specular = B.Color3.Black();
    var sun = new B.DirectionalLight('sun', new B.Vector3(-0.4, -1, 0.45), scene);
    sun.intensity = 0.7; sun.specular = B.Color3.Black();

    var parts = [];
    level.colliders.forEach(function (c) {
      if (c.k === 'disk') return;
      if (c.k === 'ramp') { var st = STYLE[c.style]; parts.push(wedge(scene, c, st[0], st[1])); return; }
      if (c.style === 'leaves') {
        var cr = c.crown, ry = 0.75;
        parts.push(ico(scene, cr.cx, cr.top + 0.08 - ry, cr.cz, cr.r, ry, cr.r, 'leaves', 0.08));
        parts.push(ico(scene, cr.cx + 0.4, cr.top - 0.7, cr.cz - 0.3, cr.r * 0.7, 0.55, cr.r * 0.7, 'leaves3', 0.08));
        return;
      }
      var s = STYLE[c.style] || ['crate', 'crate'];
      parts.push(block(scene, c.x0, c.y0, c.z0, c.x1, c.visTop || c.y1, c.z1, s[0], s[1], c.style === 'rock' || c.style === 'hill' ? 0.05 : 0.02));
      if (c.climb) claw(scene, parts, c.visTop ? { x0: c.x0, y0: c.y0, z0: c.z0, x1: c.x1, y1: c.visTop, z1: c.z1 } : c);
      if (c.style === 'crate') {
        // 箱のふち
        var e = 0.03;
        parts.push(block(scene, c.x0 - 0.005, c.y1 - e, c.z0 - 0.005, c.x1 + 0.005, c.y1 + 0.005, c.z1 + 0.005, 'crateEdge', 'crateEdge'));
        parts.push(block(scene, c.x0 - 0.005, c.y0, c.z0 - 0.005, c.x1 + 0.005, c.y0 + e, c.z1 + 0.005, 'crateEdge', 'crateEdge'));
      }
      if (c.style === 'trellis') {
        for (var q = 0; q < 9; q++) parts.push(ico(scene, c.x0 + rnd() * (c.x1 - c.x0), c.y0 + 0.3 + rnd() * (c.y1 - c.y0 - 0.5), c.z0 - 0.02, 0.14, 0.14, 0.06, 'leaves2', 0.06));
      }
    });

    // 島：草の円盤と砂浜
    var sand = B.MeshBuilder.CreateCylinder('sand', { diameterTop: 46, diameterBottom: 50, height: 2.4, tessellation: 30, updatable: true }, scene);
    sand.convertToFlatShadedMesh(); sand.position.y = -1.21; sand.bakeCurrentTransformIntoVertices();
    parts.push(paint(sand, PAL.sand, PAL.sand, 0.03));
    var grass = B.MeshBuilder.CreateCylinder('grass', { diameter: 41, height: 0.2, tessellation: 28, updatable: true }, scene);
    grass.convertToFlatShadedMesh(); grass.position.y = -0.1 + 0.002; grass.bakeCurrentTransformIntoVertices();
    parts.push(paint(grass, PAL.grass, PAL.grassDark, 0.012));

    // 家の窓と戸
    parts.push(block(scene, 7.2, 0, 8.99, 8.2, 1.6, 9.06, 'door', 'door'));
    parts.push(block(scene, 5.6, 1.2, 2.94, 6.0, 1.9, 3.0, 'window', 'window'));
    parts.push(block(scene, 8.6, 1.2, 2.94, 9.6, 1.9, 3.0, 'window', 'window'));
    parts.push(block(scene, 10.99, 1.1, 4.6, 11.06, 1.9, 5.8, 'window', 'window'));
    parts.push(block(scene, 4.94, 1.1, 3.6, 5.0, 1.7, 4.4, 'window', 'window'));

    // 塀の柱、桟橋の脚、見晴らし台の柱
    for (var fx = -12; fx <= 6; fx += 2) parts.push(block(scene, fx - 0.07, 0, -12.17, fx + 0.07, 1.08, -11.83, 'shelf', 'shelf'));
    [[-0.9, 22.6], [0.8, 22.6], [-0.9, 25.6], [0.8, 25.6], [-0.9, 28.7], [0.8, 28.7]].forEach(function (p) {
      parts.push(block(scene, p[0], -1.5, p[1], p[0] + 0.14, -0.25, p[1] + 0.14, 'barrel', 'barrel'));
    });
    parts.push(block(scene, 16.0, 0, -1.7, 16.2, 3.85, -1.5, 'shelf', 'shelf'));
    parts.push(block(scene, 16.0, 0, -3.3, 16.2, 3.85, -3.1, 'shelf', 'shelf'));

    // 広場の石畳から家への道
    for (var pi = 0; pi < 14; pi++) {
      var a = pi / 14 * Math.PI * 2, rr = 2.2;
      parts.push(block(scene, Math.cos(a) * rr - 0.3, -0.005, Math.sin(a) * rr - 0.3, Math.cos(a) * rr + 0.3, 0.012, Math.sin(a) * rr + 0.3, 'path', 'path'));
    }
    for (var si = 0; si < 7; si++) {
      var t = si / 6, px = 2.2 + t * 5.4, pz = 1.2 + t * 7.6;
      parts.push(block(scene, px - 0.32, -0.005, pz - 0.28, px + 0.32, 0.012, pz + 0.28, 'path', 'path'));
    }

    // 草むらと花（見た目だけ。足元の判定はない）
    var cs = level.colliders;
    function free(x, z) {
      if (x * x + z * z > 20 * 20) return false;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i]; if (c.k === 'disk') continue;
        if (x > c.x0 - 0.4 && x < c.x1 + 0.4 && z > c.z0 - 0.4 && z < c.z1 + 0.4 && c.y0 < 0.5) return false;
      }
      return Math.hypot(x, z + 5) > 1.2;
    }
    for (var g = 0; g < 70; g++) {
      var gx = (rnd() - 0.5) * 40, gz = (rnd() - 0.5) * 40;
      if (!free(gx, gz)) continue;
      parts.push(cone(scene, gx, 0, gz, 0.22, 0.18 + rnd() * 0.12, rnd() < 0.5 ? 'grassDark' : 'leaves2', 3));
    }
    for (var f = 0; f < 45; f++) {
      var x = (rnd() - 0.5) * 40, z = (rnd() - 0.5) * 40;
      if (!free(x, z)) continue;
      var col = ['flower1', 'flower2', 'flower3'][Math.floor(rnd() * 3)];
      parts.push(block(scene, x - 0.008, 0, z - 0.008, x + 0.008, 0.14, z + 0.008, 'grassDark', 'grassDark'));
      parts.push(block(scene, x - 0.045, 0.14, z - 0.045, x + 0.045, 0.18, z + 0.045, col, col));
    }

    // 遠くの島（景色）
    [[-70, 60, 9, 6], [80, 40, 12, 8], [30, -95, 14, 10], [-90, -50, 8, 5]].forEach(function (p) {
      parts.push(cone(scene, p[0], -0.6, p[1], p[2] * 2, p[3], 'islet', 7));
    });

    var world = B.Mesh.MergeMeshes(parts, true, true, undefined, false, false);
    world.name = 'island';
    var mat = new B.StandardMaterial('worldMat', scene);
    mat.diffuseColor = B.Color3.White(); mat.specularColor = B.Color3.Black();
    mat.ambientColor = new B.Color3(0.35, 0.35, 0.35);
    world.material = mat;
    world.freezeWorldMatrix(); world.doNotSyncBoundingInfo = true; world.isPickable = false;
    mat.freeze();

    // 海
    var water = B.MeshBuilder.CreateGround('sea', { width: 400, height: 400, subdivisions: 1 }, scene);
    water.position.y = -0.42;
    var wm = new B.StandardMaterial('seaMat', scene);
    wm.diffuseColor = hex('#1C6896'); wm.specularColor = new B.Color3(0.12, 0.12, 0.12); wm.specularPower = 48;
    wm.emissiveColor = new B.Color3(0, 0.02, 0.04);
    water.material = wm; water.isPickable = false; water.freezeWorldMatrix();
    var foam = B.MeshBuilder.CreateDisc('foam', { radius: 24.4, tessellation: 30 }, scene);
    foam.rotation.x = Math.PI / 2; foam.position.y = -0.41;
    var fm = new B.StandardMaterial('foamMat', scene);
    fm.diffuseColor = hex('#5FA9C4'); fm.specularColor = B.Color3.Black(); fm.emissiveColor = new B.Color3(0.02, 0.04, 0.05);
    foam.material = fm; foam.isPickable = false; foam.freezeWorldMatrix();

    return { scene: scene, world: world, water: water };
  };

  // 当たり判定の表示（開発用）。登れる面は緑
  NP.buildColliderDebug = function (scene, level) {
    var meshes = [];
    var m1 = new B.StandardMaterial('dbg1', scene); m1.wireframe = true; m1.emissiveColor = new B.Color3(1, 0.3, 0.3); m1.disableLighting = true;
    var m2 = new B.StandardMaterial('dbg2', scene); m2.wireframe = true; m2.emissiveColor = new B.Color3(0.2, 1, 0.3); m2.disableLighting = true;
    var m3 = new B.StandardMaterial('dbg3', scene); m3.wireframe = true; m3.emissiveColor = new B.Color3(0.3, 0.6, 1); m3.disableLighting = true;
    level.colliders.forEach(function (c) {
      var m;
      if (c.k === 'disk') {
        m = B.MeshBuilder.CreateCylinder('d', { diameter: c.r * 2, height: c.y1 - c.y0, tessellation: 32 }, scene);
        m.position.set(c.cx, (c.y0 + c.y1) / 2, c.cz); m.material = m3;
      } else if (c.k === 'ramp') {
        m = wedge(scene, c, 'mark', 'mark'); m.material = m3;
      } else {
        m = B.MeshBuilder.CreateBox('d', { width: c.x1 - c.x0, height: c.y1 - c.y0, depth: c.z1 - c.z0 }, scene);
        m.position.set((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2);
        m.material = c.climb ? m2 : m1;
      }
      m.isPickable = false; m.setEnabled(false); meshes.push(m);
    });
    return {
      on: false,
      toggle: function (v) { this.on = v === undefined ? !this.on : v; var on = this.on; meshes.forEach(function (m) { m.setEnabled(on); }); return on; }
    };
  };

  NP.PAL = PAL;
})(typeof window !== 'undefined' ? window : globalThis);

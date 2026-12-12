// ローポリ猫パラダイス β0.1.2 — 自分の猫（コードで作るローポリの茶トラ）と動き
// 企画書の体形：頭は大きめ、胴は短め、脚は短く太め、しっぽは長め、丸い大きな目。面が見える平らな陰影。
// 部品は節（胴・頭・脚・しっぽ）ごとに 1 つのメッシュへまとめ、色は頂点色で塗る。
(function (root) {
  var NP = root.NP = root.NP || {};
  var B = root.BABYLON;

  // 色（茶トラ）
  var COL = {
    base: '#F2A14E', stripe: '#C8682A', cream: '#FFF1DC', pink: '#F08C9C', nose: '#E6707F',
    dark: '#2A2630', iris: '#E9C443', white: '#FFFFFF', tip: '#B65A22'
  };
  function hex(h) { var c = B.Color3.FromHexString(h); return [c.r, c.g, c.b]; }

  // 1 つの部品（形を作って位置を焼き込み、面ごとに色を塗る）
  // paint(cx, cy, cz, nx, ny, nz) は面の中心と向きから色の名前を返す
  function finish(mesh, paint) {
    mesh.convertToFlatShadedMesh();
    var pos = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    var nor = mesh.getVerticesData(B.VertexBuffer.NormalKind);
    var idx = mesh.getIndices();
    var cols = new Float32Array(pos.length / 3 * 4);
    for (var i = 0; i < idx.length; i += 3) {
      var a = idx[i], b = idx[i + 1], c = idx[i + 2];
      var cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3;
      var cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
      var cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
      var ny = nor[a * 3 + 1];
      var col = hex(COL[paint(cx, cy, cz, nor[a * 3], ny, nor[a * 3 + 2])] || COL.base);
      if (ny < 0.3) { var k = 1 + 0.35 * (0.3 - ny); col = [Math.min(1, col[0] * k), Math.min(1, col[1] * k), Math.min(1, col[2] * k)]; }
      [a, b, c].forEach(function (v) { cols[v * 4] = col[0]; cols[v * 4 + 1] = col[1]; cols[v * 4 + 2] = col[2]; cols[v * 4 + 3] = 1; });
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind, cols);
    return mesh;
  }

  var STRIPE_ARC = 0.42, STRIPE_ROLL = Math.PI / 2 - STRIPE_ARC * Math.PI;   // 縞の帯は背中の上から脇腹の途中まで
  NP.CatView = function (scene) {
    var self = this;
    var mat = new B.StandardMaterial('catMat', scene);
    mat.diffuseColor = B.Color3.White(); mat.specularColor = B.Color3.Black();
    mat.emissiveColor = new B.Color3(0.2, 0.18, 0.16);
    var parts = [];   // 部品を作る → 節（TransformNode）ごとに 1 つへまとめる

    function egg(name, rx, ry, rz, x, y, z, seg, paint, rot) {
      var m = B.MeshBuilder.CreateSphere(name, { diameterX: rx * 2, diameterY: ry * 2, diameterZ: rz * 2, segments: seg || 3 }, scene);
      m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      m.bakeCurrentTransformIntoVertices();
      parts.push(finish(m, paint || function () { return 'base'; })); return m;
    }
    function cone(name, rb, rt, h, tess, x, y, z, rot, paint) {
      var m = B.MeshBuilder.CreateCylinder(name, { diameterBottom: rb * 2, diameterTop: rt * 2, height: h, tessellation: tess }, scene);
      m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      m.bakeCurrentTransformIntoVertices();
      parts.push(finish(m, paint || function () { return 'base'; })); return m;
    }
    function disc(name, r, tess, x, y, z, yaw, pitch, color, sy) {
      var m = B.MeshBuilder.CreateDisc(name, { radius: r, tessellation: tess, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      m.scaling.y = sy || 1; m.rotation.set(pitch || 0, Math.PI + (yaw || 0), 0); m.position.set(x, y, z);
      m.bakeCurrentTransformIntoVertices();
      parts.push(finish(m, function () { return color; })); return m;
    }
    function group(name, parent) {   // ここまでの部品を 1 メッシュにまとめて parent に付ける
      var m = B.Mesh.MergeMeshes(parts, true, true);
      parts = [];
      m.name = name; m.parent = parent; m.material = mat; m.isPickable = false;
      return m;
    }

    this.root = new B.TransformNode('catRoot', scene);     // 足元（当たり判定の位置）
    this.yawNode = new B.TransformNode('catYaw', scene); this.yawNode.parent = this.root;
    this.pose = new B.TransformNode('catPose', scene); this.pose.parent = this.yawNode; // 登るときに傾ける
    this.bodyNode = new B.TransformNode('catBody', scene); this.bodyNode.parent = this.pose;

    // 胴（短め・ずんぐり）。背中に縞、おなかと胸はクリーム色
        egg('torso', 0.1, 0.088, 0.155, 0, 0.19, -0.01, 3, function (x, y, z, nx, ny) {
      if (ny < -0.3 || (z > 0.08 && y < 0.2 && ny < 0.4)) return 'cream';
      return 'base';
    });
    egg('chest', 0.075, 0.07, 0.06, 0, 0.17, 0.11, 2, function (x, y) { return y < 0.2 ? 'cream' : 'base'; });
    egg('haunch', 0.104, 0.08, 0.09, 0, 0.18, -0.09, 2, function (x, y, z, nx, ny) { return ny < -0.3 ? 'cream' : 'base'; });
    // 背中の縞：胴の断面に沿った半円の帯を、体の上にかぶせる（面ごとに塗るとまだらになるため）
    [[0.065, 0.016], [0.005, 0.02], [-0.055, 0.02], [-0.11, 0.018]].forEach(function (b) {
      var zc = b[0];
      var e1 = Math.max(0, 1 - Math.pow((zc + 0.01) / 0.155, 2)), e2 = Math.max(0, 1 - Math.pow((zc + 0.09) / 0.09, 2));
      var rx = Math.max(0.1 * Math.sqrt(e1), 0.104 * Math.sqrt(e2)) * 1.05, ry = Math.max(0.088 * Math.sqrt(e1), 0.08 * Math.sqrt(e2)) * 1.05;
      var yc = 0.19 - (e2 > e1 ? 0.01 : 0);
      var m = B.MeshBuilder.CreateCylinder('stripe', { diameter: 2, height: b[1], tessellation: 6, arc: STRIPE_ARC, cap: B.Mesh.NO_CAP }, scene);
      m.rotation.x = Math.PI / 2; m.bakeCurrentTransformIntoVertices();   // 軸を前後（z）に
      m.rotation.set(0, 0, STRIPE_ROLL); m.bakeCurrentTransformIntoVertices();   // 帯の真ん中を背中の上へ
      m.scaling.set(rx, ry, 1); m.position.set(0, yc, zc);
      m.bakeCurrentTransformIntoVertices();
      parts.push(finish(m, function () { return 'stripe'; }));
    });
    this.torso = group('catTorso', this.bodyNode);
    this.torso.position.y = 0;

    // 頭（大きめ）。ほっぺがふくらみ、目は大きくて丸い
    this.head = new B.TransformNode('head', scene); this.head.parent = this.bodyNode; this.head.position.set(0, 0.3, 0.165);
    egg('skull', 0.112, 0.096, 0.098, 0, 0.012, 0, 3, function (x, y, z) {
      if (y > 0.055 && z > 0.0 && (Math.abs(x) < 0.01 || Math.abs(Math.abs(x) - 0.036) < 0.01)) return 'stripe';
      return 'base';
    });
    egg('cheeks', 0.122, 0.062, 0.085, 0, -0.03, 0.012, 2, function (x, y, z) { return (y < -0.05 || (z > 0.05 && Math.abs(x) < 0.06)) ? 'cream' : 'base'; });
    egg('muzzle', 0.048, 0.032, 0.03, 0, -0.035, 0.083, 2, function () { return 'cream'; });
    var nose = B.MeshBuilder.CreateDisc('nose', { radius: 0.014, tessellation: 3, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
    nose.scaling.set(1.2, 0.85, 1); nose.rotation.set(-0.35, Math.PI, -Math.PI / 2); nose.position.set(0, -0.012, 0.1135);
    nose.bakeCurrentTransformIntoVertices();
    parts.push(finish(nose, function () { return 'nose'; }));
    [-1, 1].forEach(function (sd) {   // 口（ω）
      var path = [];
      for (var q = 0; q <= 4; q++) { var an = Math.PI * q / 4; path.push(new B.Vector3(sd * 0.0105 - Math.cos(an) * 0.0105, -0.034 - Math.sin(an) * 0.007, 0.109 - Math.sin(an) * 0.002)); }
      var m = B.MeshBuilder.CreateTube('mouth', { path: path, radius: 0.0028, tessellation: 4, cap: B.Mesh.NO_CAP }, scene);
      parts.push(finish(m, function () { return 'dark'; }));
    });
    cone('chin', 0.022, 0.016, 0.012, 5, 0, -0.068, 0.07, [Math.PI / 2, 0, 0], function () { return 'cream'; });
    // 目：外側から順に 黒い縁・虹彩・瞳・光
    [-1, 1].forEach(function (sd) {
      var ex = sd * 0.046, ey = 0.01, ez = 0.086, yaw = sd * 0.44, pt = -0.08;
      var fx = Math.sin(yaw), fz = Math.cos(yaw);
      disc('eyeRim', 0.034, 10, ex, ey, ez, yaw, pt, 'dark');
      disc('iris', 0.029, 10, ex + fx * 0.0015, ey, ez + fz * 0.0015, yaw, pt, 'iris');
      disc('pupil', 0.017, 8, ex + fx * 0.003, ey, ez + fz * 0.003, yaw, pt, 'dark', 1.35);
      disc('glint', 0.0085, 6, ex + fx * 0.0045 - sd * 0.007, ey + 0.011, ez + fz * 0.0045, yaw, pt, 'white');
      // 耳（三角すい）と、内側のピンク
      cone('ear', 0.05, 0, 0.085, 3, sd * 0.064, 0.105, -0.008, [0.08, -sd * 0.35 + Math.PI / 6, -sd * 0.32], function (x, y, z, nx, ny, nz) { return 'base'; });
      cone('earIn', 0.028, 0, 0.055, 3, sd * 0.062, 0.097, 0.008, [0.08, -sd * 0.35 + Math.PI / 6, -sd * 0.32], function () { return 'pink'; });
      // ひげ（3 本）
      for (var w = 0; w < 3; w++) {
        var bw = B.MeshBuilder.CreateBox('whisker', { width: 0.085, height: 0.0028, depth: 0.0028 }, scene);
        bw.rotation.set(0, sd * 0.25, sd * (0.18 - w * 0.17));
        bw.position.set(sd * 0.085, -0.03 + w * 0.006 - 0.004, 0.075);
        bw.bakeCurrentTransformIntoVertices();
        parts.push(finish(bw, function () { return 'white'; }));
      }
    });
    group('catHead', this.head);

    // 脚（短く太め）。付け根を回す
    this.legs = [];
    [[-0.058, 0.095, 0], [0.058, 0.095, 1], [-0.064, -0.1, 2], [0.064, -0.1, 3]].forEach(function (p) {
      var hip = new B.TransformNode('hip', scene); hip.parent = self.bodyNode; hip.position.set(p[0], 0.14, p[1]);
      var back = p[2] >= 2;
      if (back) egg('thigh', 0.04, 0.055, 0.05, 0, -0.01, -0.005, 2);
      cone('leg', back ? 0.032 : 0.033, back ? 0.038 : 0.037, 0.12, 6, 0, -0.065, 0);
      egg('paw', 0.036, 0.022, 0.042, 0, -0.122, 0.01, 2, function () { return 'cream'; });
      group('catLeg', hip);
      self.legs.push(hip);
    });

    // しっぽ（長め。5 つの節。先は濃い色）
    this.tail = [];
    var parent = this.bodyNode, len = 0.068;
    for (var t = 0; t < 5; t++) {
      var seg = new B.TransformNode('tail' + t, scene); seg.parent = parent;
      seg.position.set(0, t === 0 ? 0.23 : 0, t === 0 ? -0.15 : -len);
      var r0 = 0.024 - t * 0.0025, r1 = 0.024 - (t + 1) * 0.0025;
      cone('tailSeg', r1, r0, len + 0.008, 6, 0, 0, -len / 2, [Math.PI / 2, 0, 0], (function (tt) {
        return function () { return tt === 4 ? 'tip' : (tt % 2 ? 'stripe' : 'base'); };
      })(t));
      group('catTail', seg);
      this.tail.push(seg); parent = seg;
    }

    var tris = 0;
    scene.meshes.forEach(function (m) { if (/^cat(Torso|Head|Leg|Tail)$/.test(m.name)) tris += m.getTotalIndices() / 3; });
    this.triangles = tris;

    // 丸い影
    this.shadow = B.MeshBuilder.CreateDisc('catShadow', { radius: 0.22, tessellation: 12 }, scene);
    this.shadow.rotation.x = Math.PI / 2;
    var sm = new B.StandardMaterial('shadowMat', scene);
    sm.diffuseColor = B.Color3.Black(); sm.specularColor = B.Color3.Black(); sm.alpha = 0.28; sm.disableLighting = true;
    this.shadow.material = sm; this.shadow.isPickable = false;

    this.phase = 0; this.time = 0; this.squash = 0; this.climbBlend = 0;
  };

  NP.CatView.prototype.update = function (dt, cat, world) {
    this.time += dt;
    var t = this.time;
    this.root.position.set(cat.x, cat.feet, cat.z);
    this.yawNode.rotation.y = cat.yaw;

    var speed = Math.sqrt(cat.vx * cat.vx + cat.vz * cat.vz);
    var climbing = cat.mode === 'climb';
    var air = !cat.grounded && !climbing;

    // 登る姿勢へなめらかに移る
    this.climbBlend += ((climbing ? 1 : 0) - this.climbBlend) * Math.min(1, dt * 12);
    var cb = this.climbBlend;
    this.pose.rotation.x = -1.4 * cb;
    this.pose.position.set(0, 0.17 * cb, 0.29 * cb);

    // 足の動き
    var gait = climbing ? Math.abs(cat.vy) * 14 : speed * (speed > 3.2 ? 5.2 : 8.5);
    this.phase += dt * gait;
    var amp = climbing ? (Math.abs(cat.vy) > 0.1 ? 0.8 : 0.15) : Math.min(0.85, speed * 0.32);
    var run = speed > 3.2;
    for (var i = 0; i < 4; i++) {
      var leg = this.legs[i], front = i < 2, a;
      if (air) {
        a = front ? -0.9 : 0.8;
        if (cat.vy < 0) a *= 0.5;
      } else if (run) {
        a = Math.sin(this.phase + (front ? 0 : Math.PI) + (i % 2) * 0.35) * amp;
      } else {
        // 歩き：対角の脚が同じ動き
        a = Math.sin(this.phase + ((i === 0 || i === 3) ? 0 : Math.PI)) * amp;
      }
      leg.rotation.x += (a - leg.rotation.x) * Math.min(1, dt * (air ? 10 : 25));
    }

    // 体の上下・前後の傾き
    var bob = (!air && speed > 0.2) ? Math.abs(Math.sin(this.phase)) * (run ? 0.03 : 0.012) : 0;
    var breathe = (!air && speed < 0.2 && !climbing) ? Math.sin(t * 2.2) * 0.006 : 0;
    this.bodyNode.position.y = bob;
    var pitch = air ? Math.max(-0.45, Math.min(0.45, -cat.vy * 0.06)) : (run ? Math.sin(this.phase * 1) * 0.06 : 0);
    this.bodyNode.rotation.x += (pitch - this.bodyNode.rotation.x) * Math.min(1, dt * 10);
    this.torso.scaling.y = 1 + breathe * 3;

    // 着地でつぶれる
    this.squash = Math.max(0, this.squash - dt * 5);
    this.bodyNode.scaling.y = 1 - this.squash * 0.22;
    this.bodyNode.scaling.x = this.bodyNode.scaling.z = 1 + this.squash * 0.1;

    // 頭：止まっているとき少し見回す
    this.head.rotation.y = (speed < 0.2 && !climbing) ? Math.sin(t * 0.7) * 0.25 : 0;
    this.head.rotation.x = climbing ? 0.6 : (air ? -0.15 : 0);

    // しっぽ
    var up = climbing ? -1.1 : (run ? 0.15 : (air ? 0.3 : 0.55));   // + で上がる。登るときは下へたらす
    this.tail[0].rotation.x += (up - this.tail[0].rotation.x) * Math.min(1, dt * 6);
    for (var k = 0; k < this.tail.length; k++) {
      this.tail[k].rotation.y = Math.sin(t * (speed > 0.2 ? 5 : 2.2) - k * 0.7) * (0.16 + k * 0.06);
      if (k > 0) this.tail[k].rotation.x = climbing ? -0.08 : (run ? 0.04 : (k < 2 ? 0.08 : 0.28));
    }

    // 影：足元の一番近い面に置く
    var g = world.groundAt(cat.x, cat.z, cat.feet, 0.01);
    var gy = isFinite(g) ? g : -0.42;
    var h = Math.max(0, cat.feet - gy);
    this.shadow.position.set(cat.x, gy + 0.012, cat.z);
    var s = Math.max(0.35, 1 - h * 0.25);
    this.shadow.scaling.set(s, s, s);
    this.shadow.isVisible = !climbing || h < 0.5;
  };

  NP.CatView.prototype.onEvent = function (e) {
    if (e.t === 'land') this.squash = Math.min(1, 0.3 + Math.max(0, e.drop) * 0.25);
  };
})(typeof window !== 'undefined' ? window : globalThis);

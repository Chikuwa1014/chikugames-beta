// ローポリ猫パラダイス β0.1.0 — 仮の猫（箱に近い形）と簡単な動き
// 本番の猫モデル（glTF）は β0.2.0 で差し替える。ここでは操作を確かめるための仮モデル。
(function (root) {
  var NP = root.NP = root.NP || {};
  var B = root.BABYLON;

  NP.CatView = function (scene) {
    var self = this;
    var mats = {};
    function mat(name, hex) {
      if (mats[name]) return mats[name];
      var m = new B.StandardMaterial('cat_' + name, scene);
      m.diffuseColor = B.Color3.FromHexString(hex); m.specularColor = B.Color3.Black();
      m.emissiveColor = m.diffuseColor.scale(0.12);
      return (mats[name] = m);
    }
    var orange = mat('orange', '#F0A04B'), cream = mat('cream', '#FBE7C6'), stripe = mat('stripe', '#C9702E');
    var dark = mat('dark', '#2B2B33'), pink = mat('pink', '#F28B9A'), eye = mat('eye', '#E8C547');

    function bx(name, w, h, d, x, y, z, m, parent) {
      var b = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.position.set(x, y, z); b.material = m; b.parent = parent; b.isPickable = false;
      return b;
    }

    this.root = new B.TransformNode('catRoot', scene);     // 足元（当たり判定の位置）
    this.yawNode = new B.TransformNode('catYaw', scene); this.yawNode.parent = this.root;
    this.pose = new B.TransformNode('catPose', scene); this.pose.parent = this.yawNode; // 登るときに傾ける
    this.bodyNode = new B.TransformNode('catBody', scene); this.bodyNode.parent = this.pose;

    var body = this.bodyNode;
    this.torso = bx('torso', 0.2, 0.16, 0.3, 0, 0.2, -0.02, orange, body);
    bx('chest', 0.12, 0.1, 0.012, 0, 0.19, 0.13, cream, body);
    bx('belly', 0.13, 0.012, 0.2, 0, 0.118, 0, cream, body);
    for (var s = 0; s < 3; s++) bx('stripe' + s, 0.205, 0.012, 0.035, 0, 0.281, -0.12 + s * 0.08, stripe, body);

    // 頭
    this.head = new B.TransformNode('head', scene); this.head.parent = body; this.head.position.set(0, 0.29, 0.15);
    bx('skull', 0.19, 0.155, 0.16, 0, 0.02, 0.04, orange, this.head);
    bx('muzzle', 0.09, 0.05, 0.04, 0, -0.025, 0.13, cream, this.head);
    bx('nose', 0.025, 0.018, 0.012, 0, -0.004, 0.152, pink, this.head);
    bx('eyeL', 0.034, 0.042, 0.01, -0.048, 0.025, 0.121, eye, this.head);
    bx('eyeR', 0.034, 0.042, 0.01, 0.048, 0.025, 0.121, eye, this.head);
    bx('pupilL', 0.012, 0.036, 0.012, -0.048, 0.025, 0.124, dark, this.head);
    bx('pupilR', 0.012, 0.036, 0.012, 0.048, 0.025, 0.124, dark, this.head);
    bx('forehead', 0.06, 0.012, 0.03, 0, 0.098, 0.06, stripe, this.head);
    [-1, 1].forEach(function (sd) {
      var ear = B.MeshBuilder.CreateCylinder('ear', { diameterTop: 0, diameterBottom: 0.075, height: 0.075, tessellation: 4 }, scene);
      ear.convertToFlatShadedMesh();
      ear.parent = self.head; ear.position.set(sd * 0.058, 0.13, 0.03); ear.rotation.z = -sd * 0.25; ear.rotation.y = Math.PI / 4;
      ear.material = orange; ear.isPickable = false;
      var inner = B.MeshBuilder.CreateCylinder('earIn', { diameterTop: 0, diameterBottom: 0.04, height: 0.045, tessellation: 4 }, scene);
      inner.convertToFlatShadedMesh();
      inner.parent = ear; inner.position.set(0, -0.012, 0.018); inner.rotation.y = 0; inner.material = pink; inner.isPickable = false;
    });

    // 脚（付け根を回す）
    this.legs = [];
    [[-0.065, 0.1, 0], [0.065, 0.1, 1], [-0.065, -0.11, 2], [0.065, -0.11, 3]].forEach(function (p) {
      var hip = new B.TransformNode('hip', scene); hip.parent = body; hip.position.set(p[0], 0.135, p[1]);
      bx('leg', 0.055, 0.14, 0.06, 0, -0.065, 0, orange, hip);
      bx('paw', 0.06, 0.025, 0.07, 0, -0.125, 0.008, cream, hip);
      self.legs.push(hip);
    });

    // しっぽ（3つの節）
    this.tail = [];
    var parent = body, len = 0.1;
    for (var t = 0; t < 3; t++) {
      var seg = new B.TransformNode('tail' + t, scene); seg.parent = parent;
      seg.position.set(0, t === 0 ? 0.24 : 0, t === 0 ? -0.165 : -len);
      bx('tailSeg', 0.042 - t * 0.004, 0.042 - t * 0.004, len, 0, 0, -len / 2, t === 2 ? stripe : orange, seg);
      this.tail.push(seg); parent = seg;
    }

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
    var up = run ? -0.25 : (air ? 0.1 : -0.85);
    this.tail[0].rotation.x += (up - this.tail[0].rotation.x) * Math.min(1, dt * 6);
    for (var k = 0; k < 3; k++) {
      this.tail[k].rotation.y = Math.sin(t * (speed > 0.2 ? 5 : 2.2) - k * 0.8) * (0.25 + k * 0.1);
      if (k > 0) this.tail[k].rotation.x = run ? 0.1 : -0.35;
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

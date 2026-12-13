/* ローポリ猫パラダイス — 世界の描画（エンジン・空・海・島の見た目・にぼし・丸い影）
   島の見た目は NP.level.vis（箱・円柱・丸）を頂点の色つきで 1 枚のメッシュにまとめる（描く呼び出しを減らす）。 */
(function () {
  const NP = window.NP, B = BABYLON, T = NP.T;
  const W = NP.world = { nibo: [], time: 0 };

  W.init = function (canvas) {
    const engine = W.engine = new B.Engine(canvas, true, { antialias: true, preserveDrawingBuffer: true, stencil: false }, false);
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));   // 高精細の画面でも 2 倍まで
    const scene = W.scene = new B.Scene(engine);
    scene.clearColor = B.Color4.FromHexString('#CFEAF5FF');
    scene.ambientColor = new B.Color3(1, 1, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = B.Color3.FromHexString('#D8EEF4'); scene.fogStart = 55; scene.fogEnd = 190;
    scene.skipPointerMovePicking = true; scene.autoClear = true;

    const hemi = new B.HemisphericLight('hemi', new B.Vector3(0.2, 1, 0.1), scene);
    hemi.intensity = 0.62; hemi.diffuse = B.Color3.FromHexString('#FFFFFF'); hemi.groundColor = B.Color3.FromHexString('#B8C4D8'); hemi.specular = B.Color3.Black();
    const sun = new B.DirectionalLight('sun', new B.Vector3(-0.45, -1, -0.35), scene);
    sun.intensity = 0.7; sun.diffuse = B.Color3.FromHexString('#FFF3D6'); sun.specular = B.Color3.Black();

    const cam = W.camera = new B.FreeCamera('cam', new B.Vector3(0, 3, -10), scene);
    cam.minZ = 0.08; cam.maxZ = 600; cam.fov = 0.95; cam.inputs.clear();

    W.buildSky(); W.buildIsland(); W.buildSea(); W.buildClouds(); W.buildNibo();
    const sh = W.blob = B.MeshBuilder.CreateDisc('blob', { radius: 0.3, tessellation: 12 }, scene);
    const sm = new B.StandardMaterial('blobm', scene); sm.diffuseColor = B.Color3.Black(); sm.emissiveColor = B.Color3.Black(); sm.specularColor = B.Color3.Black(); sm.alpha = 0.3; sm.disableLighting = true; sm.fogEnabled = false; sm.backFaceCulling = false;
    sh.material = sm; sh.rotation.x = Math.PI / 2; sh.isPickable = false; sh.setEnabled(false);
    W.cat = NP.cat.create(scene);
    return scene;
  };

  const hex = h => B.Color4.FromHexString(h.length === 7 ? h + 'FF' : h);
  function paint(m, h) {
    const n = m.getTotalVertices(), c = hex(h), a = new Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; }
    m.setVerticesData(B.VertexBuffer.ColorKind, a);
  }

  W.buildIsland = function () {
    const scene = W.scene, parts = [];
    NP.level.vis.forEach(v => {
      let m;
      if (v.t === 'box') {
        m = B.MeshBuilder.CreateBox('v', { width: v.w, height: v.y1 - v.y0, depth: v.d }, scene);
        m.position.set(v.x, (v.y0 + v.y1) / 2, v.z); m.rotation.y = v.ry || 0;
      } else if (v.t === 'cyl') {
        m = B.MeshBuilder.CreateCylinder('v', { height: v.y1 - v.y0, diameterBottom: v.r * 2, diameterTop: v.rt * 2, tessellation: v.s }, scene);
        m.convertToFlatShadedMesh(); m.position.set(v.x, (v.y0 + v.y1) / 2, v.z);
      } else {
        m = B.MeshBuilder.CreateIcoSphere('v', { radius: v.r, subdivisions: 1, flat: true }, scene);
        m.scaling.y = v.sy; m.position.set(v.x, v.y, v.z);
      }
      paint(m, v.c); parts.push(m);
    });
    const mat = new B.StandardMaterial('island', scene);
    mat.diffuseColor = B.Color3.White(); mat.specularColor = B.Color3.Black(); mat.emissiveColor = new B.Color3(0.05, 0.05, 0.05);
    const merged = B.Mesh.MergeMeshes(parts, true, true);
    merged.material = mat; merged.freezeWorldMatrix(); merged.isPickable = false; merged.name = 'island';
    W.islandMesh = merged;
  };

  W.buildSea = function () {
    const scene = W.scene;
    const sea = B.MeshBuilder.CreateDisc('sea', { radius: 400, tessellation: 24 }, scene);
    sea.rotation.x = Math.PI / 2; sea.position.y = T.SEA_Y;
    const m = new B.StandardMaterial('seam', scene); m.diffuseColor = B.Color3.FromHexString('#4DA6BE'); m.emissiveColor = B.Color3.FromHexString('#2F7F96').scale(0.3); m.specularColor = B.Color3.Black();
    sea.material = m; sea.isPickable = false;
    /* 島のまわりの白い波（ふくらんだりちぢんだりする輪） */
    const fm = new B.StandardMaterial('foam', scene); fm.diffuseColor = B.Color3.White(); fm.emissiveColor = B.Color3.White(); fm.specularColor = B.Color3.Black(); fm.alpha = 0.4; fm.disableLighting = true;
    W.foam = [0, 1, 2].map(i => {
      const t = B.MeshBuilder.CreateTorus('foam' + i, { diameter: 50, thickness: 0.5, tessellation: 22 }, scene);
      t.scaling.y = 0.05; t.position.y = T.SEA_Y + 0.03; t.material = fm; t.isPickable = false; t.ph = i / 3; return t;
    });
    W.seaBits = [];
    const bm = new B.StandardMaterial('bit', scene); bm.diffuseColor = B.Color3.White(); bm.emissiveColor = B.Color3.FromHexString('#EFFFFF'); bm.specularColor = B.Color3.Black(); bm.alpha = 0.6; bm.disableLighting = true;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 30 + (i * 37) % 70;
      const b = B.MeshBuilder.CreateBox('bit', { width: 2.2 + (i % 3), height: 0.04, depth: 0.5 }, scene);
      b.position.set(Math.cos(a) * r, T.SEA_Y + 0.04, Math.sin(a) * r); b.rotation.y = a * 3; b.material = bm; b.isPickable = false; b.ph = i * 0.37; W.seaBits.push(b);
    }
  };

  W.buildSky = function () {
    const scene = W.scene;
    const sky = B.MeshBuilder.CreateSphere('sky', { diameter: 900, segments: 16, sideOrientation: B.Mesh.BACKSIDE }, scene);
    const pos = sky.getVerticesData(B.VertexBuffer.PositionKind), n = pos.length / 3, col = new Array(n * 4);
    const top = B.Color3.FromHexString('#8CC8F0'), mid = B.Color3.FromHexString('#CDEAF7'), low = B.Color3.FromHexString('#FBEBD6');
    for (let i = 0; i < n; i++) {
      const h = pos[i * 3 + 1] / 450;
      const c = h > 0 ? B.Color3.Lerp(mid, top, Math.min(1, h * 1.6)) : B.Color3.Lerp(mid, low, Math.min(1, -h * 3));
      col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = 1;
    }
    sky.setVerticesData(B.VertexBuffer.ColorKind, col);
    const m = new B.StandardMaterial('skym', scene); m.disableLighting = true; m.emissiveColor = B.Color3.White(); m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); m.fogEnabled = false; m.backFaceCulling = false;
    sky.material = m; sky.infiniteDistance = true; sky.isPickable = false; sky.renderingGroupId = 0; sky.applyFog = false;
  };

  W.buildClouds = function () {
    const scene = W.scene, parts = [];
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.3, r = 70 + (i * 29) % 60, y = 38 + (i * 13) % 22;
      for (let k = 0; k < 3; k++) {
        const b = B.MeshBuilder.CreateIcoSphere('cl', { radius: 5 + (k === 1 ? 2 : 0) + (i % 3), subdivisions: 1, flat: true }, scene);
        b.scaling.y = 0.55; b.position.set(Math.cos(a) * r + (k - 1) * 8, y + (k === 1 ? 1.5 : 0), Math.sin(a) * r); parts.push(b);
      }
    }
    const m = B.Mesh.MergeMeshes(parts, true, true);
    const mat = new B.StandardMaterial('cloud', scene); mat.diffuseColor = B.Color3.White(); mat.emissiveColor = new B.Color3(0.75, 0.75, 0.78); mat.specularColor = B.Color3.Black();
    m.material = mat; m.isPickable = false; W.clouds = m;
  };

  /* にぼし：光る小さな魚（回って浮かぶ）と、遠くからも見える細い光の柱 */
  W.buildNibo = function () {
    const scene = W.scene;
    const fm = new B.StandardMaterial('fish', scene); fm.diffuseColor = B.Color3.FromHexString('#FFE9A8'); fm.emissiveColor = B.Color3.FromHexString('#FFD66B'); fm.specularColor = B.Color3.Black();
    const bm = new B.StandardMaterial('beam', scene); bm.diffuseColor = B.Color3.FromHexString('#FFF3B0'); bm.emissiveColor = B.Color3.FromHexString('#FFF3B0'); bm.alpha = 0.22; bm.disableLighting = true; bm.backFaceCulling = false; bm.fogEnabled = false;
    NP.level.nibo.forEach((d, i) => {
      const root = new B.TransformNode('nibo' + i, scene); root.position.set(d.x, d.y + 0.4, d.z);
      const body = B.MeshBuilder.CreateCylinder('nb', { height: 0.34, diameterTop: 0.04, diameterBottom: 0.15, tessellation: 5 }, scene);
      body.rotation.z = Math.PI / 2; body.convertToFlatShadedMesh(); body.bakeCurrentTransformIntoVertices(); body.parent = root; body.material = fm;
      const tail = B.MeshBuilder.CreateCylinder('nt', { height: 0.12, diameterTop: 0.0, diameterBottom: 0.18, tessellation: 3 }, scene);
      tail.rotation.z = -Math.PI / 2; tail.convertToFlatShadedMesh(); tail.bakeCurrentTransformIntoVertices(); tail.position.x = -0.22; tail.parent = root; tail.material = fm;
      const beam = B.MeshBuilder.CreateCylinder('bm', { height: 5, diameter: 0.28, tessellation: 6 }, scene);
      beam.position.y = 2.4; beam.parent = root; beam.material = bm; beam.isPickable = false;
      body.isPickable = tail.isPickable = false;
      W.nibo[i] = { root, d, got: false, t: 0, ph: i * 0.8, beam };
    });
  };
  W.setNiboCollected = function (i, on, anim) {
    const n = W.nibo[i]; if (!n) return;
    n.got = on;
    if (!on) { n.root.setEnabled(true); n.root.scaling.setAll(1); n.t = 0; n.pop = false; }
    else if (anim) { n.pop = true; n.t = 0; n.beam.setEnabled(false); } else n.root.setEnabled(false);
  };

  W.update = function (dt) {
    W.time += dt; const t = W.time;
    W.nibo.forEach(n => {
      if (n.pop) { n.t += dt; const k = n.t / 0.45; n.root.scaling.setAll(1 + k * 1.4); n.root.position.y += dt * 2.2; if (k >= 1) { n.pop = false; n.root.setEnabled(false); } return; }
      if (n.got) return;
      n.root.rotation.y = t * 2 + n.ph; n.root.position.y = n.d.y + 0.42 + Math.sin(t * 2.2 + n.ph) * 0.07;
    });
    W.foam.forEach(f => { const k = (t * 0.18 + f.ph) % 1; f.scaling.x = f.scaling.z = 0.95 + k * 0.28; f.visibility = 1 - k; });
    W.seaBits.forEach(b => { b.position.y = T.SEA_Y + 0.04 + Math.sin(t * 0.8 + b.ph) * 0.03; b.visibility = 0.5 + Math.sin(t * 0.6 + b.ph) * 0.4; });
  };
})();

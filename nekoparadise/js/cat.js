/* ローポリ猫パラダイス — 猫の見た目（この 1 ファイルだけ）
   形・骨・動きは assets/models/cat.glb、毛の模様と目は assets/models/cat_<名前>.jpg / eye_<名前>.png（どれも Blender の dev/blender/cat/ で作る）。
   外から使うのは NP.cat.load(scene, dir, v) → NP.cat.create(名前) と、返ってきた cat.root・cat.update(dt, st)・cat.play(動き)。
   st = { speed, run, grounded, vy, sit, landT(1→0), t(秒) } */
(function () {
  const NP = window.NP, B = BABYLON;
  /* 目の種類（模様ごと）と、その場の動きの速さに合わせるための、クリップ本来の速さ（m/s） */
  const EYES = { orange: 'gold', kijitora: 'gold', calico: 'green', hachiware: 'gold', white: 'blue', gray: 'gold', sabashiro: 'green', black: 'gold', chashiro: 'gold', kijishiro: 'green', cream: 'gold', sabi: 'gold', redpoint: 'blue', siam: 'blue', ushi: 'gold', bengal: 'green', silver: 'green', abi: 'gold', usumike: 'blue', choco: 'gold' };
  const WALK_V = 0.5, RUN_V = 1.4;
  let box = null, scene = null, dir = '', ver = ''; const mats = {};

  const mat = (key, file, alpha) => mats[key] || (mats[key] = (() => {
    const m = new B.StandardMaterial(key, scene), t = new B.Texture(dir + file + '?v=' + ver, scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE); t.anisotropicFilteringLevel = 4;
    m.diffuseTexture = t; m.specularColor = B.Color3.Black(); m.emissiveColor = new B.Color3(0.06, 0.06, 0.07); m.backFaceCulling = false;
    if (alpha) { m.emissiveColor = new B.Color3(0.28, 0.28, 0.28); }
    return m;
  })());

  NP.cat = {
    EYES,
    /* 寝床の灯りに照らされた色（birth.js）。0 で、ふだんの色 */
    warm(k) { Object.keys(mats).forEach(n => { if (n.indexOf('cat_') === 0) mats[n].emissiveColor.set(0.06 + k, 0.06 + k * 0.72, 0.07 + k * 0.38); }); },
    async load(sc, d, v) { scene = sc; dir = d; ver = v; box = await B.SceneLoader.LoadAssetContainerAsync(d, 'cat.glb?v=' + v, sc, null, '.glb'); },
    create(skin, eyes, always) {
      const inst = box.instantiateModelsToScene(n => skin + '_' + n, false, { doNotInstantiate: true });
      const root = new B.TransformNode('cat_' + skin, scene), cat = { root, glb: true };
      inst.rootNodes.forEach(r => { r.parent = root; });
      root.getChildMeshes().forEach(m => {
        if (!m.getTotalVertices()) return;
        const eye = /eye/i.test(m.material ? m.material.name : '');
        m.material = eye ? mat('eye_' + (eyes || EYES[skin]), 'eye_' + (eyes || EYES[skin]) + '.png', true) : mat('cat_' + skin, 'cat_' + skin + '.jpg');
        m.isPickable = false; m.alwaysSelectAsActiveMesh = !!always;
        if (m.isVerticesDataPresent(B.VertexBuffer.NormalKind)) m.removeVerticesData(B.VertexBuffer.NormalKind);   // 面ごとの陰影は画面側で出す
      });
      const G = {}; inst.animationGroups.forEach(g => { g.stop(); g.enableBlending = true; g.blendingSpeed = 0.09; G[g.name.replace(skin + '_', '')] = g; });
      cat.anims = G; let cur = '';
      cat.play = (n, sp, from, once) => {
        const g = G[n] || G.Idle; if (!g) return;
        if (cur !== n) { if (cur && G[cur]) G[cur].stop(); g.start(!once, sp || 1); if (from) g.goToFrame(g.from + (from * 60) % (g.to - g.from)); cur = n; cat.cur = n; }
        else g.speedRatio = sp || 1;
      };
      const hd = root.getDescendants(false).find(n => n.name === skin + '_head');
      cat.head = k => { if (hd) hd.scaling.setAll(k); };                                 // 頭の大きさ（子猫用。動きは頭の大きさを変えない）
      let on = true; cat.show = v => { if (v === on) return; on = v; root.setEnabled(v); const g = G[cur]; if (g) { if (v) g.play(true); else g.pause(); } };
      cat.dispose = () => { inst.animationGroups.forEach(g => g.dispose()); inst.skeletons.forEach(s => s.dispose()); root.dispose(false, false); };
      let still = 0;
      cat.update = function (dt, st) {
        const s = st.speed;
        if (st.act) { still = 0; return cat.play(st.act, 1); }                            // すりすり・はなキス（family.js）
        if (st.sit) { still += dt; const k = still % 24; return cat.play(k < 9 ? 'Sit' : k < 15 ? 'Groom' : k < 19 ? 'Sit' : 'Loaf', 1); }
        if (!st.grounded) { still = 0; return st.vy > 0.5 ? cat.play('JumpUp', 1.7, 0, true) : cat.play('Fall', 1); }
        if (s > 2.2) { still = 0; return cat.play('Run', Math.min(2.4, s / RUN_V)); }
        if (s > 0.15) { still = 0; return cat.play('Walk', Math.min(2.4, s / WALK_V)); }
        if (st.landT > 0) { still = 0; return cat.play('Land', 1.4, 0, true); }
        still += dt; const k = still % 21;                                           // じっとしていると、のびをしたり鳴いたりする
        cat.play(k > 9 && k < 10.9 ? 'Stretch' : k > 16 && k < 16.95 ? 'Meow' : 'Idle', 1);
      };
      cat.play('Idle');
      return cat;
    }
  };
})();

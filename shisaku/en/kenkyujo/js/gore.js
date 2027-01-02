/* サイレント夜：廊下や部屋の隅の赤黒い塊（Blender 製 GLB）と、たかるハエ・うごめくウジ。
   game.js とは別ファイル（SY.scene・SY.cellPos・SY.audio だけを使う）。塊の GLB を読めなくても、ハエとウジは出る。 */
(function () {
  const SY = window.SY, B = window.BABYLON;
  if (!SY || !SY.scene || !B) return;
  const scene = SY.scene, V3 = B.Vector3;

  // 置く場所：[col, row, dx, dz]（マスの中のずれはマス単位）。壁ぎわの隅・廊下のはし。ここを足すと塊が増える。
  const SPOTS = [
    [1, 5, -.3, -.3], [13, 6, .3, .3], [9, 5, 0, -.4], [3, 6, 0, .4], [7, 9, .3, .2], [13, 10, .3, .3], [9, 8, -.3, -.3],
    [1, 18, -.3, -.3], [7, 19, 0, .4], [13, 18, .3, -.3], [1, 23, -.3, .3], [8, 22, .3, .3], [11, 23, .3, .3], [13, 16, .3, .3], [5, 15, -.3, .3]
  ];
  const FILES = ['blob_a.glb', 'blob_b.glb', 'blob_c.glb'];

  // 虫の見本（instance で増やす）
  const mMat = new B.StandardMaterial('maggotM', scene);
  mMat.diffuseColor = new B.Color3(.85, .8, .6); mMat.emissiveColor = new B.Color3(.2, .18, .1); mMat.specularColor = new B.Color3(.5, .5, .4); mMat.maxSimultaneousLights = 10;
  const maggot = B.MeshBuilder.CreateCapsule('maggot0', { radius: .011, height: .07, orientation: new V3(1, 0, 0), tessellation: 6, capSubdivisions: 2 }, scene);
  maggot.material = mMat; maggot.isPickable = false; maggot.setEnabled(false);
  const fMat = new B.StandardMaterial('flyM', scene);
  fMat.diffuseColor = new B.Color3(.04, .04, .05); fMat.specularColor = new B.Color3(.6, .6, .6); fMat.maxSimultaneousLights = 10;
  const fly = B.MeshBuilder.CreateSphere('fly0', { diameter: .02, segments: 3 }, scene);
  fly.material = fMat; fly.isPickable = false; fly.setEnabled(false);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const groups = [];
  SPOTS.forEach(([col, row, dx, dz], gi) => {
    const q = SY.cellPos(col, row, dx, dz);
    const root = new B.TransformNode('gore' + gi, scene);
    root.position.set(q.x, 0, q.z); root.rotation.y = rnd(0, 6.28);
    const sc = rnd(.85, 1.25); root.scaling.setAll(sc);
    if (B.SceneLoader && B.SceneLoader.ImportMeshAsync) {
      B.SceneLoader.ImportMeshAsync('', 'assets/models/', FILES[gi % FILES.length], scene).then(r => {
        r.meshes[0].parent = root;
        r.meshes.forEach(m => { m.isPickable = false; m.receiveShadows = true; if (m.material) m.material.maxSimultaneousLights = 10; if (m.material && m.material.subMaterials) m.material.subMaterials.forEach(s => { s.maxSimultaneousLights = 10; }); });
      }).catch(e => console.warn('塊の GLB を読めませんでした', e));
    }
    const ms = [], fs = [];
    for (let i = 0; i < 14; i++) {
      const m = maggot.createInstance('mg'); m.parent = root; m.isPickable = false;
      ms.push({ m, a: rnd(0, 6.28), r: rnd(.1, .5), da: rnd(-.25, .25), dr: rnd(.05, .2), ph: rnd(0, 20), sp: rnd(6, 12) });
    }
    for (let i = 0; i < 7; i++) {
      const f = fly.createInstance('fl'); f.parent = root; f.isPickable = false;
      fs.push({ f, ra: rnd(.12, .45), rb: rnd(.12, .45), h: rnd(.15, .55), ha: rnd(.05, .18), w1: rnd(5, 11), w2: rnd(7, 15), w3: rnd(5, 12), p: [rnd(0, 7), rnd(0, 7), rnd(0, 7)] });
    }
    groups.push({ root, ms, fs, x: q.x, z: q.z });
  });

  // ハエの羽音（近づくと聞こえる）：ElevenLabs で作った assets/se/flies.mp3 をくり返す（β0.12.2。前の合成の音は、遠くでも鳴り続ける不具合があったのでやめた）
  let buzz = null;
  function startBuzz() {
    const au = SY.audio; if (buzz || !au || !au.ac || !au.se) return;
    const b = au.se('flies', 1, 0, 1, true); if (!b) return;   // 読みこめるまでは鳴らさない
    b.g.gain.value = 0; buzz = b;
  }

  let t = 0;
  scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera; if (!cam) return;
    const dt = Math.min(.05, scene.getEngine().getDeltaTime() / 1000); t += dt;
    let near = 99;
    for (const g of groups) {
      const d = Math.hypot(g.x - cam.position.x, g.z - cam.position.z);
      near = Math.min(near, d);
      const on = d < 14; if (g.root.isEnabled() !== on) g.root.setEnabled(on);
      if (!on) continue;
      for (const w of g.ms) {          // ウジ：はいまわり、体をくねらせる
        w.a += w.da * dt; w.r += w.dr * dt;
        if (w.r > .55 || w.r < .08) w.dr = -w.dr;
        if (Math.random() < .004) w.da = rnd(-.4, .4);
        const x = Math.cos(w.a) * w.r, z = Math.sin(w.a) * w.r, s = Math.sin(t * w.sp + w.ph);
        w.m.position.set(x, .009, z);
        w.m.rotation.y = -w.a + (w.da >= 0 ? 1.57 : -1.57) + .7 * s;
        w.m.scaling.set(1 + .28 * Math.sin(t * w.sp * 1.3 + w.ph), 1, 1 - .15 * Math.sin(t * w.sp * 1.3 + w.ph));
      }
      for (const f of g.fs) {          // ハエ：まわりをふらふら、ときどきぶれる
        f.f.position.set(Math.sin(t * f.w1 + f.p[0]) * f.ra + rnd(-.01, .01), f.h + Math.sin(t * f.w2 + f.p[1]) * f.ha, Math.cos(t * f.w3 + f.p[2]) * f.rb + rnd(-.01, .01));
      }
    }
    const au = SY.audio;
    if (au && au.ac) {
      if (!buzz) startBuzz();
      if (buzz) buzz.g.gain.setTargetAtTime(near > 7 ? 0 : .45 * Math.pow(1 - near / 7, 1.5), au.ac.currentTime, .15);
    }
  });
  SY.gore = { groups, SPOTS };
})();

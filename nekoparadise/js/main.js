/* ローポリ猫パラダイス — 起動・メインループ・はじめる */
(function () {
  const NP = window.NP;
  NP.started = false; NP.paused = false;

  /* 世界はタイトルの裏で作っておく（「はじめる」ですぐ遊べる）。タイトルの間は灯台のまわりをゆっくり回って見せる */
  NP.boot = function (canvas) {
    const W = NP.world;
    W.init(canvas);
    NP.input.init();
    NP.game.init();
    const G = NP.game;
    G.onNibo = (i, n) => { NP.ui.count(); NP.ui.bump(); NP.ui.notice('にぼしを ひろった！ ' + n + '/' + NP.T.NIBO_N); NP.ui.save(); };
    G.onAll = () => { NP.ui.celebrate(); };
    G.onRespawn = () => NP.ui.notice('すこし前の場所へもどったよ');
    addEventListener('resize', () => W.engine.resize());
    addEventListener('orientationchange', () => setTimeout(() => W.engine.resize(), 200));
    let last = performance.now(), t = 0;
    W.engine.runRenderLoop(() => {
      const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now; t += dt;
      if (NP.started && !NP.paused) { G.update(dt); NP.ui.sitLabel(); }
      else if (!NP.started) {   // タイトルの背景：島をゆっくり回る
        const L = NP.level.lighthouse, a = t * 0.12 + 0.6, cam = W.camera;
        cam.position.set(L.x + Math.sin(a) * 30, 9, L.z - Math.cos(a) * 30); cam.setTarget(new BABYLON.Vector3(L.x, 4, L.z));
        const c = NP.world.cat; c.root.position.set(NP.game.p.x, NP.game.p.y, NP.game.p.z); c.update(dt, { speed: 0, grounded: true, vy: 0, sit: true, landT: 0, t });
      }
      W.update(dt);
      W.scene.render();
    });
  };

  NP.begin = function (savedNibo) {
    NP.game.setGot(savedNibo || []);
    NP.ui.count();
    NP.started = true;
    NP.game.snapCamera();
  };
})();

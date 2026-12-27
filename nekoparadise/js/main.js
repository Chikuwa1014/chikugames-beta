/* ローポリ猫パラダイス — 起動・メインループ・はじめる */
(function () {
  const NP = window.NP;
  NP.started = false; NP.paused = false; NP.menu = false;   // menu = 家族の一覧などを開いている間
  NP.isTouch = () => matchMedia('(pointer:coarse)').matches;

  /* 世界はタイトルの裏で作っておく（読み終わると「はじめる」が出る）。返すのは読み込みの Promise。タイトルの間は灯台のまわりをゆっくり回って見せる */
  NP.boot = function (canvas, onStep) {
    const W = NP.world;
    W.init(canvas);
    NP.input.init();
    NP.game.init();
    const G = NP.game;
    G.onNibo = (i, n) => { NP.ui.count(); NP.ui.bump(); NP.ui.notice('にぼしを ひろった！ ' + n + '/' + NP.T.NIBO_N); NP.ui.save(); };
    G.onAll = () => { NP.ui.celebrate(); };
    G.onRespawn = () => NP.ui.notice('すこし前の場所へもどったよ');
    NP.family.onEvent = NP.ui.family;
    addEventListener('pagehide', () => { if (NP.started) NP.ui.save(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && NP.started) NP.ui.save(); });
    addEventListener('resize', () => W.engine.resize());
    addEventListener('orientationchange', () => setTimeout(() => W.engine.resize(), 200));
    let last = performance.now(), prev = last, t = 0;
    W.engine.runRenderLoop(() => {
      const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now; t += dt;
      if (NP.started && !NP.paused && !NP.menu) { G.update(dt); NP.ui.sitLabel(); NP.ui.tick(dt); }
      else if (NP.birth.on) { if (!NP.paused) NP.birth.update(dt); }   // 子猫が生まれる場面
      else if (!NP.started) {   // タイトルの背景：島をゆっくり回る
        const L = NP.level.lighthouse, a = t * 0.07 + 2.75, cam = W.camera;
        cam.position.set(L.x + Math.sin(a) * 25, 8.5, L.z - Math.cos(a) * 25); cam.setTarget(new BABYLON.Vector3(L.x, 3.2, L.z));
        const c = W.cat; if (c) { c.root.position.set(NP.game.p.x, NP.game.p.y, NP.game.p.z); c.update(dt, { speed: 0, grounded: true, vy: 0, sit: true, landT: 0, t }); }
      }
      if (NP.started) W.adapt((now - prev) / 1000); prev = now;
      W.update(dt);
      W.scene.render();
    });
    return W.load(onStep);
  };

  NP.begin = function (saved) {
    NP.game.setGot((saved && saved.nibo) || []);
    NP.family.restore(saved && saved.fam); NP.ui.famCount();
    NP.ui.count();
    NP.started = true;
    NP.game.snapCamera();
  };
})();

// ローポリ猫パラダイス β0.1.1 — 起動・カメラ・画面表示
(function (root) {
  var NP = root.NP;
  var B = root.BABYLON;
  NP.VERSION = 'β0.1.1';

  var params = new URLSearchParams(location.search);
  var $ = function (id) { return document.getElementById(id); };

  // 画面の拡大・縮小を止める（iPhone の Safari 用。号口 CLAUDE.md 19 章）
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('touchstart', function (e) { if (e.touches.length > 1 && e.target.closest && e.target.closest('.modal')) e.preventDefault(); }, { passive: false });
  var ui = {
    stick: $('stick'), stickKnob: $('stickKnob'), jump: $('btnJump'), action: $('btnAction'),
    photo: $('btnPhoto'), book: $('btnBook'), menu: $('btnMenu'), toast: $('toast'), fps: $('fps'),
    panel: $('menuPanel'), rotate: $('rotate'), fade: $('fade'), help: $('help')
  };

  // スマホかどうか（タッチ操作の表示）。?touch=1 / ?touch=0 で切り替えられる
  var touch = params.has('touch') ? params.get('touch') === '1'
    : (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  document.body.classList.toggle('touch', touch);

  var canvas = $('game');
  var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: params.has('shot'), stencil: false, powerPreference: 'high-performance' }, false);
  // 高解像度の端末は描く細かさを抑える（スマホで30fps以上を目安に）
  var dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
  engine.setHardwareScalingLevel(1 / dpr);

  var level = NP.buildLevel();
  var world = new NP.World(level.colliders);
  var built = NP.buildScene(engine, level);
  var scene = built.scene;
  var dbg = NP.buildColliderDebug(scene, level);
  var view = new NP.CatView(scene);
  var cat = new NP.Cat(world, level.spawn);

  // 三人称カメラ（猫の後ろから追う。ドラッグで回す）
  var cam = new B.ArcRotateCamera('cam', -Math.PI / 2, 1.18, 3.4, new B.Vector3(level.spawn.x, 0.3, level.spawn.z), scene);
  cam.minZ = 0.05; cam.maxZ = 300; cam.fov = 0.85;
  var camState = { alpha: -Math.PI / 2, beta: 1.18, want: 3.4, radius: 3.4, target: new B.Vector3(level.spawn.x, 0.3, level.spawn.z) };
  if (params.has('cam')) {
    var cp = params.get('cam').split(',').map(Number);
    camState.alpha = cp[0]; camState.beta = cp[1]; camState.want = camState.radius = cp[2];
  }
  if (params.has('spawn')) {
    var sp = params.get('spawn').split(',').map(Number);
    cat.reset({ x: sp[0], y: sp[1], z: sp[2], yaw: sp[3] || 0 });
    camState.target.set(sp[0], sp[1] + 0.3, sp[2]);
  }

  var input = new NP.Input(canvas, ui);

  // ---- 画面の表示 ----
  var toastT = null;
  function toast(msg, ms) {
    ui.toast.textContent = msg; ui.toast.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { ui.toast.classList.remove('show'); }, ms || 2200);
  }
  input.onAction = function () { toast('猫の行動（すり寄る・落とす・入る）は β0.2.0 から'); };
  input.onPhoto = function () { toast('写真モードは β0.3.0 から'); };
  ui.photo.addEventListener('click', input.onPhoto);
  ui.book.addEventListener('click', function () { toast('猫図鑑は β0.3.0 から'); });
  function openMenu(v) { ui.panel.classList.toggle('open', v === undefined ? !ui.panel.classList.contains('open') : v); }
  input.onMenu = function () { openMenu(); };
  ui.menu.addEventListener('click', function () { openMenu(); });
  $('menuClose').addEventListener('click', function () { openMenu(false); });
  $('optDebug').addEventListener('change', function (e) { dbg.toggle(e.target.checked); });
  $('optFps').addEventListener('change', function (e) { ui.fps.style.display = e.target.checked ? 'block' : 'none'; });
  $('optReset').addEventListener('click', function () { cat.reset(level.spawn); openMenu(false); toast('広場に戻ったよ'); });
  $('optFull').addEventListener('click', function () {
    var el = document.documentElement;
    var p = el.requestFullscreen ? el.requestFullscreen() : (el.webkitRequestFullscreen ? el.webkitRequestFullscreen() : null);
    if (p && p.then) p.then(function () { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () {}); }).catch(function () {});
  });
  input.onDebug = function () { var on = dbg.toggle(); $('optDebug').checked = on; ui.fps.style.display = on ? 'block' : 'none'; $('optFps').checked = on; };
  $('verTag').textContent = NP.VERSION;
  if (params.has('debug')) input.onDebug();

  function checkRotate() {
    var portrait = touch && window.innerHeight > window.innerWidth;
    ui.rotate.classList.toggle('show', portrait);
  }
  window.addEventListener('resize', function () { engine.resize(); checkRotate(); });
  checkRotate();
  setTimeout(function () { ui.help.classList.add('fade'); }, 9000);

  // ---- 毎フレーム ----
  var acc = 0, STEP = NP.CFG.STEP_DT, lastSafeMsg = 0, fpsT = 0;
  var tmpDir = new B.Vector3();
  NP.state = { cat: cat, view: view, cam: camState, world: world, frames: 0, input: input, scene: scene, engine: engine };

  scene.onBeforeRenderObservable.add(function () {
    var dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    NP.state.frames++;

    // カメラ回転
    var c = input.takeCamera();
    var rot = touch ? 0.0075 : 0.006;
    camState.alpha -= c.dx * rot;
    camState.beta = Math.max(0.35, Math.min(1.52, camState.beta - c.dy * rot * 0.85));
    if (c.zoom) camState.want = Math.max(1.6, Math.min(7, camState.want * Math.pow(1.0015, c.zoom)));

    var fx = -Math.cos(camState.alpha), fz = -Math.sin(camState.alpha);
    var inp = input.read(fx, fz);

    // 固定ステップで動かす（端末が重くても動きが変わらないように）
    acc += dt;
    var first = true;
    while (acc >= STEP) {
      var i2 = first ? inp : { mx: inp.mx, mz: inp.mz, run: inp.run, jumpPressed: false, jumpHeld: inp.jumpHeld };
      cat.step(STEP, i2); first = false; acc -= STEP;
    }
    if (first && inp.jumpPressed) input.jumpQueued = true; // このフレームで進めなかったら次へ持ち越す

    // 出来事
    while (cat.events.length) {
      var e = cat.events.shift();
      view.onEvent(e);
      if (e.t === 'respawn') {
        ui.fade.classList.add('on'); setTimeout(function () { ui.fade.classList.remove('on'); }, 250);
        camState.target.set(cat.x, cat.feet + 0.3, cat.z);
        if (performance.now() - lastSafeMsg > 4000) { toast('ざぶん！ 少し前の場所に戻ったよ'); lastSafeMsg = performance.now(); }
      }
    }

    view.update(dt, cat, world);

    // カメラが猫を追う（上下はゆっくり）
    var ty = cat.feet + 0.3;
    var kx = 1 - Math.exp(-dt * 12), ky = 1 - Math.exp(-dt * (cat.grounded || cat.mode === 'climb' ? 8 : 3));
    camState.target.x += (cat.x - camState.target.x) * kx;
    camState.target.z += (cat.z - camState.target.z) * kx;
    camState.target.y += (ty - camState.target.y) * ky;

    // 壁や木の向こうに回り込んだら近づける
    var sb = Math.sin(camState.beta);
    tmpDir.set(Math.cos(camState.alpha) * sb, Math.cos(camState.beta), Math.sin(camState.alpha) * sb);
    var hit = world.raycast(camState.target, tmpDir, camState.want);
    var wantR = Math.max(0.7, Math.min(camState.want, hit - 0.15));
    camState.radius = wantR < camState.radius ? wantR : camState.radius + (wantR - camState.radius) * (1 - Math.exp(-dt * 4));
    cam.alpha = camState.alpha; cam.beta = camState.beta; cam.radius = camState.radius;
    cam.target.copyFrom(camState.target);

    fpsT -= dt;
    if (fpsT <= 0 && ui.fps.style.display === 'block') {
      fpsT = 0.5;
      ui.fps.textContent = engine.getFps().toFixed(0) + ' fps  ' + cat.x.toFixed(1) + ',' + cat.feet.toFixed(2) + ',' + cat.z.toFixed(1) + ' ' + cat.mode;
    }
  });

  engine.runRenderLoop(function () { scene.render(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) input.keys = {}; });
})(window);

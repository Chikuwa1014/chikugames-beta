// ローポリ猫パラダイス β0.1.0 — 入力（キーボード・マウス・スマホのスティックとボタン）
(function (root) {
  var NP = root.NP = root.NP || {};

  NP.Input = function (canvas, ui) {
    var self = this;
    this.keys = {};
    this.jumpQueued = false;
    this.jumpHeldTouch = false;
    this.camDX = 0; this.camDY = 0; this.zoom = 0;
    this.stick = { active: false, id: null, bx: 0, by: 0, x: 0, y: 0, mag: 0 };
    this.camPointer = null;
    this.onAction = null; this.onPhoto = null; this.onMenu = null; this.onDebug = null;

    var GAME_KEYS = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1, ShiftLeft: 1, ShiftRight: 1 };
    window.addEventListener('keydown', function (e) {
      if (GAME_KEYS[e.code]) e.preventDefault();
      if (e.repeat) return;
      self.keys[e.code] = true;
      if (e.code === 'Space') self.jumpQueued = true;
      if (e.code === 'KeyE' && self.onAction) self.onAction();
      if (e.code === 'KeyF' && self.onPhoto) self.onPhoto();
      if (e.code === 'Escape' && self.onMenu) self.onMenu();
      if (e.code === 'KeyB' && self.onDebug) self.onDebug();
    });
    window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    window.addEventListener('blur', function () { self.keys = {}; self.jumpHeldTouch = false; self.stick.active = false; ui.stickKnob.style.transform = ''; });

    // キャンバス：左半分はスティック、右半分（とマウス）はカメラ
    var STICK_R = 56;
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' && e.clientX < window.innerWidth * 0.45 && !self.stick.active) {
        var s = self.stick; s.active = true; s.id = e.pointerId;
        var home = ui.stick.getBoundingClientRect();
        var hx = home.left + home.width / 2, hy = home.top + home.height / 2;
        // スティックの近くならその位置、遠ければ触れた所にスティックを出す
        if (Math.hypot(e.clientX - hx, e.clientY - hy) < 110) { s.bx = hx; s.by = hy; }
        else { s.bx = e.clientX; s.by = e.clientY; ui.stick.style.left = (e.clientX - home.width / 2) + 'px'; ui.stick.style.top = (e.clientY - home.height / 2) + 'px'; ui.stick.style.bottom = 'auto'; }
        moveStick(e.clientX, e.clientY);
        ui.stick.classList.add('on');
      } else if (self.camPointer === null) {
        self.camPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 古いブラウザ */ }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (self.stick.active && e.pointerId === self.stick.id) { moveStick(e.clientX, e.clientY); return; }
      var c = self.camPointer;
      if (c && e.pointerId === c.id) {
        self.camDX += e.clientX - c.x; self.camDY += e.clientY - c.y;
        c.x = e.clientX; c.y = e.clientY;
      }
    });
    function up(e) {
      if (self.stick.active && e.pointerId === self.stick.id) {
        var s = self.stick; s.active = false; s.id = null; s.x = s.y = s.mag = 0;
        ui.stickKnob.style.transform = ''; ui.stick.classList.remove('on');
        ui.stick.style.left = ''; ui.stick.style.top = ''; ui.stick.style.bottom = '';
      }
      if (self.camPointer && e.pointerId === self.camPointer.id) self.camPointer = null;
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', function (e) { self.zoom += e.deltaY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function moveStick(px, py) {
      var s = self.stick, dx = px - s.bx, dy = py - s.by, d = Math.hypot(dx, dy);
      var k = d > STICK_R ? STICK_R / d : 1;
      dx *= k; dy *= k;
      s.x = dx / STICK_R; s.y = -dy / STICK_R; s.mag = Math.min(1, d / STICK_R);
      ui.stickKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      ui.stick.classList.toggle('run', s.mag > 0.85);
    }

    // ボタン
    function hold(el, down, upFn) {
      el.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); down(); try { el.setPointerCapture(e.pointerId); } catch (err) { /* */ } });
      var u = function (e) { el.classList.remove('down'); if (upFn) upFn(); };
      el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
    }
    hold(ui.jump, function () { self.jumpQueued = true; self.jumpHeldTouch = true; }, function () { self.jumpHeldTouch = false; });
    hold(ui.action, function () { if (self.onAction) self.onAction(); });
  };

  // カメラの向きに合わせた移動入力を作る
  NP.Input.prototype.read = function (camForwardX, camForwardZ) {
    var k = this.keys, ix = 0, iy = 0, run = false;
    if (k.KeyW || k.ArrowUp) iy += 1;
    if (k.KeyS || k.ArrowDown) iy -= 1;
    if (k.KeyD || k.ArrowRight) ix += 1;
    if (k.KeyA || k.ArrowLeft) ix -= 1;
    var l = Math.hypot(ix, iy);
    if (l > 0) { ix /= l; iy /= l; run = !!(k.ShiftLeft || k.ShiftRight); }
    else if (this.stick.active && this.stick.mag > 0.12) {
      var s = this.stick, m = s.mag, sl = Math.hypot(s.x, s.y) || 1;
      ix = s.x / sl * m; iy = s.y / sl * m; run = m > 0.85;
    }
    // 右 = (fz, -fx)
    var mx = camForwardX * iy + camForwardZ * ix;
    var mz = camForwardZ * iy - camForwardX * ix;
    var out = { mx: mx, mz: mz, run: run, jumpPressed: this.jumpQueued, jumpHeld: !!k.Space || this.jumpHeldTouch };
    this.jumpQueued = false;
    return out;
  };

  NP.Input.prototype.takeCamera = function () {
    var d = { dx: this.camDX, dy: this.camDY, zoom: this.zoom };
    this.camDX = this.camDY = this.zoom = 0;
    return d;
  };
})(typeof window !== 'undefined' ? window : globalThis);

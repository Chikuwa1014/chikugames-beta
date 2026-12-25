/* サイレント夜 — コントローラーの操作（β0.10.0）。common/v1/pad.js（CG.pad）を使う。game.js の後に読む。
   歩く：左スティック／見回す：右スティック／調べる：A／アクション（乗る・降りる、押したまま歩くと走る）：B
   懐中電灯：X／持ち物：Y か ＋／走る：R1・R2・L1・L2 を押しながら歩く
   画面のボタン（持ち物・分かれ道・金庫・終わりの画面・タイトル）は、十字キーか左スティックでえらび、A で押す。B でとじる。
   ボタンの番号は刻印の順（common/v1/pad.js の説明）。Switch は A が右、Xbox は A が下。 */
(function () {
  const SY = window.SY, G = SY.G, I = SY.input, $ = s => document.querySelector(s);
  if (!CG.pad || !I) return;

  const LOOK = 2.6;           // 見回す速さ（ラジアン/秒。スティックを倒しきったとき）
  let moving = false, toastEl = null, toastT = 0;

  function toast(t) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:fixed;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);z-index:60;padding:8px 14px;border-radius:10px;background:rgba(0,0,0,.75);color:#fff;font-size:14px;pointer-events:none;transition:opacity .4s';
      document.body.append(toastEl);
    }
    toastEl.textContent = t; toastEl.style.opacity = 1;
    clearTimeout(toastT); toastT = setTimeout(() => { toastEl.style.opacity = 0; }, 2600);
  }
  CG.pad.onChange((on, s) => toast(on ? '🎮 コントローラーがつながりました' : '🎮 コントローラーが切れました'));

  /* 画面のボタンをえらべる場面（上にあるものから）。戻るときに押す要素も返す */
  function overlay() {
    for (const [id, back] of [['end', null], ['tutEnd', null], ['snd', '#sndClose'], ['keypad', '#kpClose'], ['choice', null], ['memo', '[data-close]'], ['bag', '[data-close]'], ['title', null]]) {
      const el = $('#' + id);
      if (el && !el.hidden) return { el, back, id };
    }
    return null;
  }

  function stopMove() { if (moving) { G.mv = [0, 0]; moving = false; } G.padRun = false; }

  SY.padFrame = function (dt) {
    const p = CG.pad.update();
    if (!p.connected) { stopMove(); CG.pad.clearFocus(); return; }

    const pr = $('#prologue');
    if (pr && !pr.hidden) { stopMove(); if (p.pressed.a || p.pressed.b) pr.click(); return; }

    const ov = overlay();
    if (ov) {
      stopMove();
      if ((ov.id === 'bag' || ov.id === 'memo') && (p.pressed.start || p.pressed.y)) { I.closeAll(); CG.pad.clearFocus(); return; }
      CG.pad.nav(ov.el, p, dt, { back: ov.back, first: ov.id === 'title' ? '#bStart' : null });
      return;
    }
    CG.pad.nav(null, p);

    if (!G.running || G.paused || G.ended) { stopMove(); return; }

    // 歩く（画面のスティックを使っているときは触らない）
    if (p.lx || p.ly) { G.mv = [p.lx, p.ly]; moving = true; }
    else if (moving) { G.mv = [0, 0]; moving = false; }
    G.padRun = !!(p.down.r1 || p.down.r2 || p.down.l1 || p.down.l2);

    // 見回す（倒した量が小さいときはゆっくり）
    const m = Math.hypot(p.rx, p.ry);
    if (m > 0) { const f = Math.pow(m, 1.6) / m * LOOK * dt; I.turn(p.rx * f, p.ry * f, 1); }

    if (p.pressed.a) I.interact();
    if (SY.tut && G.tut) SY.tut.padB(!!p.down.b, dt);   // チュートリアル：B の長押しでとばす
    if (p.pressed.b) I.actionDown();
    if (p.released.b) I.actionUp();
    if (p.pressed.x) I.toggleLight();
    if ((p.pressed.l3 || p.pressed.r3 || p.pressed.select) && I.toggleSit) I.toggleSit();   // スティック押しこみ・セレクトで座る／立つ
    if (p.pressed.y || p.pressed.start) I.openBag();
  };
})();

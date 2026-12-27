/* ローポリ猫パラダイス — 入力（PC のキーとマウス、スマホのスティック・ボタン・ドラッグ）
   NP.input.move() → { x, z, run }（画面の向き：x 右・z 前。0..1）。ジャンプ・座るは NP.input.onJump / onAct で知らせる。 */
(function () {
  const NP = window.NP, I = NP.input = { keys: {}, stick: { x: 0, y: 0, id: null }, look: { id: null, x: 0, y: 0 }, onJump: null, onAct: null, onLook: null, touch: false, lastMoveT: 0 };
  const $ = s => document.querySelector(s);
  const KEYMAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };

  I.move = function () {
    const k = I.keys; let x = (k.r ? 1 : 0) - (k.l ? 1 : 0), z = (k.f ? 1 : 0) - (k.b ? 1 : 0), run = !!k.run;
    const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; }
    const s = I.stick, sm = Math.hypot(s.x, s.y);
    if (sm > 0.12) {   // スティックは小さくなぞると歩き、大きく倒すと走る
      const dz = 0.12, f = Math.min(1, (sm - dz) / (1 - dz));
      x += s.x / sm * f; z += s.y / sm * f; if (sm >= NP.T.RUN_STICK) run = true;
    }
    const mm = Math.hypot(x, z); if (mm > 1) { x /= mm; z /= mm; }
    return { x, z, run };
  };

  I.init = function () {
    addEventListener('keydown', e => {
      if (e.repeat && e.code === 'Space') { e.preventDefault(); return; }
      if (e.code === 'Space') { e.preventDefault(); I.onJump && I.onJump(); return; }
      if (e.code === 'KeyE') { if (!e.repeat && I.onAct) I.onAct(); return; }
      const k = KEYMAP[e.code]; if (k) { I.keys[k] = true; if (e.code.indexOf('Arrow') === 0) e.preventDefault(); }
    });
    addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) I.keys[k] = false; });
    addEventListener('blur', () => { I.keys = {}; I.stick.x = I.stick.y = 0; I.stick.id = null; I.look.id = null; });

    const cv = $('#cv'), ring = $('#stick'), knob = $('#stick i');
    const ringC = () => { const r = ring.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
    const setKnob = (dx, dy) => { knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; };
    const stickTo = (px, py) => {
      const c = ringC(); let dx = px - c.x, dy = py - c.y; const d = Math.hypot(dx, dy), lim = c.r;
      if (d > lim) { dx *= lim / d; dy *= lim / d; }
      I.stick.x = dx / lim; I.stick.y = -dy / lim; setKnob(dx, dy);
    };
    const cap = id => { try { cv.setPointerCapture(id); } catch (err) { /* 合成イベントなど */ } };
    cv.addEventListener('pointerdown', e => {
      if (!NP.started) return;
      const W = innerWidth, H = innerHeight;
      if (e.pointerType === 'touch') {
        if (e.clientX < W * 0.42 && e.clientY > H * 0.3 && I.stick.id === null) { I.stick.id = e.pointerId; stickTo(e.clientX, e.clientY); cap(e.pointerId); return; }
        if (e.clientX >= W * 0.42 && I.look.id === null) { I.look.id = e.pointerId; I.look.x = e.clientX; I.look.y = e.clientY; cap(e.pointerId); }
      } else {
        I.look.id = e.pointerId; I.look.x = e.clientX; I.look.y = e.clientY; cap(e.pointerId);
      }
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerId === I.stick.id) stickTo(e.clientX, e.clientY);
      else if (e.pointerId === I.look.id) {
        const dx = e.clientX - I.look.x, dy = e.clientY - I.look.y; I.look.x = e.clientX; I.look.y = e.clientY;
        I.onLook && I.onLook(dx, dy);
      }
    });
    const up = e => {
      if (e.pointerId === I.stick.id) { I.stick.id = null; I.stick.x = I.stick.y = 0; setKnob(0, 0); }
      if (e.pointerId === I.look.id) I.look.id = null;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    const btn = (sel, fn) => { const b = $(sel); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); }); b.addEventListener('contextmenu', e => e.preventDefault()); return b; };
    btn('#bJump', () => I.onJump && I.onJump());
    btn('#bAct', () => I.onAct && I.onAct());
  };
})();

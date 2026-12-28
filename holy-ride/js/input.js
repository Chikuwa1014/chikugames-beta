/* 操作：キーボード・指（左＝向き、右＝ためる／つかむ）・コントローラー → ride.step に渡す形へまとめる */
(function () {
  const HR = window.HR, I = HR.input = { state: { x: 0, y: 0, jump: false, grab: null, gid: null, gt: null, tj: false, zone: false, big: false, boost: false } }, K = {}, T = { l: null, r: null }; let zoneQ = false, bigQ = false, aHold = false; I.device = 'key';
  const act = () => HR.game && HR.game.playing;
  addEventListener('keydown', e => { if (/^TEXTAREA$/.test(e.target.tagName)) return; if (e.repeat) { if (act() && /^(Arrow|Space)/.test(e.code)) e.preventDefault(); return; } I.device = 'key'; if (e.code === 'Escape' || e.code === 'KeyP' && !act()) { if (HR.game) HR.game.togglePause(); return; } if (!act()) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); K[e.code] = true; if (/^Shift|^KeyZ$/.test(e.code)) zoneQ = true; if (e.code === 'KeyX') bigQ = true; if (e.code === 'KeyR') HR.game.restart(); HR.game.skip && HR.game.skip(); });
  addEventListener('keyup', e => { K[e.code] = false; }); addEventListener('blur', () => { for (const k in K) K[k] = false; T.l = T.r = null; draw(); });
  const $ = id => document.getElementById(id), R = 62;
  function draw() { const s = $('stick'), b = $('btn'); if (!s) return; s.classList.toggle('on', !!T.l); if (T.l) { s.style.left = T.l.x0 + 'px'; s.style.top = T.l.y0 + 'px'; s.firstElementChild.style.transform = `translate(${T.l.dx * R}px,${T.l.dy * R}px)`; } b.classList.toggle('on', !!T.r); b.firstElementChild.style.transform = T.r ? `translate(${T.r.dx * 34}px,${T.r.dy * 34}px)` : ''; }
  I.bind = el => {
    const f = t => { const o = t === T.l ? R : 46, dx = (t.x - t.x0) / o, dy = (t.y - t.y0) / o, l = Math.hypot(dx, dy); t.dx = l > 1 ? dx / l : dx; t.dy = l > 1 ? dy / l : dy; if (t === T.l && l > 1.35) { t.x0 = t.x - t.dx * R * 1.35; t.y0 = t.y - t.dy * R * 1.35; } };
    el.addEventListener('pointerdown', e => { if (!act()) return; e.preventDefault(); if (!HR.mobile && e.pointerType !== 'touch' || e.clientX >= innerWidth * .5) { const a = HR.game.r.air; if (a && a.ch) bigQ = true; } if (e.pointerType === 'touch' || HR.mobile) { I.device = 'touch'; const k = e.clientX < innerWidth * .5 ? 'l' : 'r'; if (T[k]) return; T[k] = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; } else { T.r = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; } try { el.setPointerCapture(e.pointerId); } catch (x) { } draw(); HR.game.skip && HR.game.skip(); }, { passive: false });
    el.addEventListener('pointermove', e => { for (const k of 'lr') if (T[k] && T[k].id === e.pointerId) { T[k].x = e.clientX; T[k].y = e.clientY; f(T[k]); draw(); } });
    const up = e => { for (const k of 'lr') if (T[k] && T[k].id === e.pointerId) { T[k] = null; draw(); } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    $('zoneB').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); zoneQ = true; });
  };
  I.zone = () => { zoneQ = true; }; I.big = () => { bigQ = true; }; I.clear = () => { zoneQ = bigQ = false; aHold = true; T.l = T.r = null; for (const k in K) K[k] = false; draw(); };
  I.read = air => {
    const s = I.state; let x = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0), y = (K.ArrowDown || K.KeyS ? 1 : 0) - (K.ArrowUp || K.KeyW ? 1 : 0), jump = !!K.Space, grab = null, gid = null, boost = false;
    for (const g of HR.GRABS) if (K[g.key]) gid = g.id;
    if (T.l) { const c = v => Math.abs(v) < .16 ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - .16) / .7); x = c(T.l.dx); y = c(T.l.dy); if (Math.abs(x) > Math.abs(y) * 2.2) y = 0; if (Math.abs(y) > Math.abs(x) * 2.2) x = 0; }
    if (T.r) { jump = true; grab = [T.r.dx, T.r.dy]; }
    const p = HR.pad; if (p && p.connected) { if (Math.abs(p.lx) + Math.abs(p.ly) > .1 || p.any) I.device = 'pad'; if (Math.abs(p.lx) > .1) x = p.lx; let py = Math.abs(p.ly) > .1 ? p.ly : 0; if (p.down.left) x = -1; if (p.down.right) x = 1; if (p.down.up) py = -1; if (p.down.down) py = 1; if (py < 0 && HR.game.r.mode === 'ground') py = 0; if (py) y = py; if (!p.down.a) aHold = false; else if (!aHold) jump = true; if (p.down.r2) boost = true; if (p.down.l2 && !air) y = 1; if (Math.hypot(p.rx, p.ry) > .5) grab = [p.rx, p.ry]; else if (p.down.r1 && air) grab = [0, 0]; }
    s.x = x; s.y = y; s.jump = jump; s.grab = grab; s.soft = !gid && (!!T.r || !grab); s.gid = air ? gid : null; s.gt = null; s.tj = false; if (!air) { const q = gid ? HR.GRABS.find(g => g.id === gid).dir : grab; if (q && Math.hypot(q[0], q[1]) > .55) { s.gt = q; s.tj = !!T.r; } } s.boost = boost; s.zone = zoneQ; s.big = bigQ; zoneQ = bigQ = false; return s;
  };
})();

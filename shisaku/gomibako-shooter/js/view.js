/* 見た目のまとめ役：カメラ・画質の自動調整・ゲームの状態（G）を立体に写す */
import * as THREE from 'three';
import { W, H, PX, PY, WALL, SZ, wx, wz, E, BEND, BEND_FROM, Q, QLV, TIME, makeGL } from './gl.js';
import { M, loadCore, loadCity } from './assets.js';
import { THEMES } from './themes.js';
import { makeWorld } from './world.js';
import { makeHero } from './hero.js';
import { makeFx, TRASH_N } from './fx.js';
import { makeThings, canR, canTop } from './things.js';

const lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a), hs = new THREE.Color(), rc = new THREE.Color(), neon = new THREE.Color(), _v = new THREE.Vector3();

export async function createView(canvas, tick) {
  const gl = makeGL(canvas), { camera, root, F } = gl;
  await loadCore(tick);
  const world = makeWorld(gl), fx = makeFx(root), hero = makeHero(root), things = makeThings(root, fx, world);
  const S = { w: W, h: H, sc: 1, theme: -1, mode: 'title', cam: { p: new THREE.Vector3(1, 1.6, -4.4), l: new THREE.Vector3(0, 1, 0), f: 40 }, swoop: 0, yaw: 0, ox: 0, wob: 0, px: PX, fast: 0, gate: 0, scroll: 0 };

  /* ---- 大きさ。360×640 がかならず収まり、余った横・縦はそのまま広く見せる ---- */
  function fit(cw, ch) { S.cw = cw; S.ch = ch; S.sc = Math.min(cw / W, ch / H); S.w = cw / S.sc; S.h = ch / S.sc; gl.setSize(Math.max(2, Math.round(cw)), Math.max(2, Math.round(ch))); camera.aspect = cw / ch; }
  async function setQuality(lv) { if (Q.lv === lv && S.q) return; S.q = 1; Q.lv = lv; if (S.cw) fit(S.cw, S.ch); await world.requality(S.theme); }

  /* ---- 平面の点 → 画面（360×640 の文字の座標）。道の曲がりも合わせる ---- */
  function scr(x, y, h = 0) { _v.set(wx(x), h, wz(y)).applyMatrix4(camera.matrixWorldInverse); const d = Math.max(0, -_v.z - BEND_FROM); _v.x += BEND.value.x * d * d; _v.y += BEND.value.y * d * d; _v.applyMatrix4(camera.projectionMatrix); return { x: _v.x * S.w / 2 + W / 2, y: (1 - _v.y) / 2 * S.h }; }

  /* ---- 演出（平面の座標で呼ぶ） ---- */
  const spark = fx.spark;
  function burst(x, y, h, col, n = 24, sp = 8) { const X = wx(x), Z = wz(y); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.2, v = sp * (0.35 + Math.random()); spark(X, h, Z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v + 2, Math.sin(a) * Math.cos(e) * v, rnd(0.4, 0.9), Math.random() < 0.3 ? '#ffffff' : col, -14, rnd(0.1, 0.26)); } }
  const ring = (x, y, h, col, r0, grow, life, up) => fx.ring(wx(x), h, wz(y), col, r0, grow, life, up);
  const smoke = (x, y, h, n, o = {}) => { for (let i = 0; i < n; i++) fx.puff(wx(x) + rnd(-0.6, 0.6) * (o.w || 1), h, wz(y) + rnd(-0.3, 0.3), o); };

  function makeBallMesh(b) { b.vk = Math.floor(Math.random() * TRASH_N); b.vis = { x: wx(b.x), y: 1.5, z: wz(b.y), s: 1 }; b.tr = []; b.h0 = hero.A.hand[1 - hero.A.arm].clone(); b.sx = wx(b.x); }

  /* ---- 街 ---- */
  async function setTheme(i) { const ok = await world.setTheme(i); if (ok) { S.theme = i; hero.snap(); } return ok; }

  /** 見せかた：title（前から）・skin（前から・回る）・play */
  function setMode(m) { if (m === S.mode) return; const was = S.mode; S.mode = m; const fr = m !== 'play'; world.setFront(fr); hero.snap(); if (m === 'play' && was !== 'play') S.swoop = 1; S.cut = true; }

  let slowT = 0, slowN = 0;
  /** 重いと画質を 1 段下げる（自動のときだけ） */
  function autoQ(rdt, on) { if (!on || Q.lv === 0 || document.hidden) return; slowT += rdt; slowN++; if (slowT > 2.5) { const f = slowT / slowN; slowT = slowN = 0; if (f > 0.0235) { S.bad = (S.bad || 0) + 1; if (S.bad > 1) { S.bad = 0; setQuality(Q.lv - 1); return true; } } else S.bad = 0; } }

  const LOOK = { title: [1.15, 1.35, -5.9, 0.05, 0.86, 0, 40], skin: [0.5, 1.7, -5.9, 0, 0.3, 0, 40] };
  /** 1 コマ分の見た目を進める。dz：道の流れ（立体の長さ） */
  function step(G, dt, rdt, dz, R, bon) {
    fx.setGuide(bon.guide);
    TIME.value += rdt; S.scroll += dz; const playing = S.mode === 'play', fever = G.rank >= 6 || G.bonus > 0, hue = (G.rt * (G.bonus > 0 ? 1.2 : 0.33)) % 1;
    rc.set(R.c); if (fever) hs.setHSL(hue, 1, 0.55); const col = fever ? hs : rc; neon.set(THEMES[Math.max(0, S.theme)].neon); if (fever) neon.setHSL((hue + 0.5) % 1, 1, 0.6);
    const sp = dt > 0 ? dz / dt : 0; S.fast += (Math.min(1, Math.max(0, (sp - 7) / 15)) - S.fast) * Math.min(1, rdt * 4);
    BEND.value.set(Math.sin(S.scroll / 95) * 0.0011, -0.00105 + Math.sin(S.scroll / 140) * 0.00025);
    world.update(rdt, dz, { col, neon, glow: 0.9 + G.rank * 0.22, pulse: Math.min(1.5, G.punch + G.flash * 0.5), fast: playing ? S.fast + (G.bonus > 0 ? 0.4 : 0) : 0, px: S.h * S.sc * (gl.renderer.domElement.height / S.ch) / (2 * Math.tan(camera.fov * Math.PI / 360)) });
    fx.update(dt, rdt, dz);
    /* ちくわくん */
    const x = playing ? wx(G.px) : 0;
    if (G.air) S.flip = -G.spinA * (G.air.tricks % 2 ? 1 : -1); else S.flip = 0;
    const flip = G.air && G.air.tricks ? G.spinA : 0;
    hero.update({ dt: rdt, t: G.rt, x, ph: playing ? G.ph : 0, ramp: playing && !G.air && !G.grind && G.ph > 0.02 ? 1 : 0, spin: playing ? G.spinA : 0, flip, grind: playing && G.grind ? (G.grind.o.type === 'rail' ? 1 : 2) : 0, grindRot: playing ? G.grindRot : 0, lean: playing ? Math.max(-1, Math.min(1, G.lean)) : 0, air: playing && !!G.air, airK: G.air ? G.air.t / G.air.dur : 0, tricks: G.air ? G.air.tricks : 0, spd: Math.max(2, sp), fast: S.fast, iv: G.mode === 'play' ? Math.max(0.2, G.fireT + hero.A.thr) : 9, col, pulse: Math.min(1.2, G.punch), pose: S.mode !== 'play' ? 'show' : G.mode === 'over' || G.mode === 'end' ? (G.good ? 'win' : 'ride') : 'ride' });
    if (S.mode === 'skin') hero.turn.rotation.y = S.yaw += rdt * 0.8; else if (S.mode === 'title') hero.turn.rotation.y = -0.12 + Math.sin(G.rt * 0.5) * 0.2;
    /* 走る土けむり・グラインドの火花 */
    if (playing && G.ph <= 0.02 && Math.random() < rdt * (6 + S.fast * 26)) fx.puff(x + rnd(-0.25, 0.25), 0.08, 0.8, { s: 0.22, gr: 1.6, a: 0.16 + Math.abs(G.lean) * 0.25, c: dust(), life: 0.45, vz: 2 });
    if (playing && G.ph <= 0.02 && Math.abs(G.lean) > 0.45 && Math.random() < rdt * 40) spark(x - Math.sign(G.lean) * 0.25, 0.08, rnd(-0.6, 0.6), -Math.sign(G.lean) * rnd(1, 4), rnd(1, 3), rnd(3, 7), 0.3, '#ffd27a', -12, 0.09);
    /* ゴミ箱・アイテム・ギミック */
    things.syncCans(G.cans, rdt, G.t); things.syncItems(G.items, rdt, G.rt); things.syncObjs(G.objs, rdt, G.rt);
    for (const b of G.balls) if (b.vis) { const k = Math.min(1, b.t / 0.14), q = b.h0; b.vis.x = lerp(b.sx + q.x, wx(b.x), k); b.vis.y = lerp(q.y, bon.ballH(b), k); b.vis.z = lerp(q.z, wz(b.y), k); b.vis.s = 1.25 * b.r / 7; b.tr.unshift([b.vis.x, b.vis.y, b.vis.z]); if (b.tr.length > 9) b.tr.pop(); }
    fx.sync(G.balls, G.bonus > 0 ? hs.clone().lerp(rc.set('#fff'), 0.4) : rc);
    /* カメラ：速いほど視野が広がり、決めると一瞬よる。始めは上から降りてくる */
    const c = S.cam, up = S.h / H; let f;
    if (playing) {
      S.swoop = Math.max(0, S.swoop - rdt * 0.95); const w = S.swoop * S.swoop * (3 - 2 * S.swoop), cx = x * 0.83, sh = G.shake * 0.02;
      c.p.set(cx + Math.sin(G.rt * 0.7) * 0.15 + w * 4.5, 5.7 + G.ph * 0.4 + w * 5, 7.1 - G.punch * 0.7 - S.fast * 0.5 - w * 9); c.l.set(cx * 0.8 + w * 0.6, 0.3 + G.ph * 0.25, -13 + w * 12.5); f = 56 + S.fast * 15 + G.punch * 5;
      camera.position.set(c.p.x + (Math.random() - 0.5) * sh, c.p.y + (Math.random() - 0.5) * sh, c.p.z); camera.lookAt(c.l); camera.rotateZ(-(G.lean || 0) * 0.035 + Math.sin(G.rt * 0.5) * 0.008 - BEND.value.x * 22 + w * 0.25);
    } else {
      const L = LOOK[S.mode] || LOOK.title, k = S.cut ? 1 : Math.min(1, rdt * 5), wide = Math.min(1, Math.max(0, S.w / W - 1)), t = G.rt * 0.35;
      c.p.lerp(_v.set(L[0] + Math.sin(t) * 0.35, L[1] + Math.sin(t * 1.3) * 0.08, L[2]), k); c.l.lerp(_v.set(L[3] + wide * (S.mode === 'title' ? 0.0 : 0), L[4], L[5]), k); f = L[6]; camera.position.copy(c.p); camera.lookAt(c.l); camera.rotateZ(S.mode === 'title' ? 0.05 : 0);
    }
    S.cut = false; f = 2 * Math.atan(Math.tan(f * Math.PI / 360) * up) * 180 / Math.PI; camera.fov = f; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    F.bloom.value = 0.42 + G.rank * 0.035 + G.flash * 0.5 + G.punch * 0.12; F.blur.value = playing ? S.fast * 0.045 + G.punch * 0.07 + (G.bonus > 0 ? 0.03 : 0) : 0; if (S.w > W * 1.3) F.blur.value *= 0.5; F.ca.value = playing ? 0.006 + G.punch * 0.014 + G.redEdge * 0.04 : 0.004; if (S.w > W * 1.3) F.ca.value *= 0.4; F.vig.value = 0.34 + S.fast * 0.16; F.sat.value = G.mode === 'over' && !G.good ? 0.7 : 1.1 + G.punch * 0.1;
  }
  /** 出てくる物を 1 回だけ全部描いておく（遊びの途中で、はじめて出た物のせいで止まらないように） */
  function warm() {
    const C = ['n', 'big', 'gold', 'boss'].map((kind, i) => ({ kind, x: 100 + i * 50, y: 200, r: 16, hit: i ? 0 : 0.15, vxNow: 0 })), I = ['rate', 'bonus'].map(kind => ({ kind, x: 180, y: 300 })), O = ['kicker', 'rail', 'box', 'puddle', 'bike', 'cone'].map((type, i) => ({ type, x: 180, y: 300, w: 50, len: 60, vx: 0 }));
    C.forEach(things.makeCanMesh); I.forEach(i => things.makeItemMesh(i, '#ffffff')); O.forEach(things.makeObjMesh); burst(180, 300, 1, '#fff', 4, 4); fx.puff(0, 1, -5); fx.ring(0, 1, -5, '#fff'); fx.scatter(0, 1, -5, 12); things.syncCans(C, 0.016, 0); fx.sync([], rc); fx.setGuide([{ p: [[0, 1, 0], [0, 1, -9]], hit: 0 }]); setMode('play'); camera.position.set(0, 6, 8); camera.lookAt(0, 1, -12); camera.updateMatrixWorld(); render();
    C.forEach(c => things.dropCanMesh(c)); I.forEach(things.dropItemMesh); O.forEach(things.dropObjMesh); fx.clear(); S.swoop = 0;
  }
  const dust = () => ({ snow: '#ffffff', sand: '#e0a870', rain: '#a8c0e8' })[THEMES[Math.max(0, S.theme)].wx] || '#b8b0cc';
  const render = () => gl.render([...world.hide, ...things.puds, ...world.noRefl, fx.guide], world.sun, world.wet);
  return { gl, S, Q, QLV, M, world, fx, hero, things, camera, fit, scr, spark, burst, ring, smoke, dust, makeBallMesh, setTheme, setMode, setQuality, warm, autoQ, step, render, canR, canTop, loadCity, clear: () => fx.clear(), ...things };
}

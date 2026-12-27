/* アケボノドライブ：走る・よける・カメラ・曲。時間はすべて曲の秒（G.t）で進む。 */
(function () {
  const AD = window.AD, T = AD.T, R = AD.replay, B = BABYLON, V3 = B.Vector3;
  const KIND = { sedan: [4.86, 1.9], hatch: [4.12, 1.88], van: [4.69, 1.97], truck: [8.59, 2.5], trailer: [15.59, 2.6] };
  const PAINT = [[.48, .49, .50], [.62, .62, .60], [.030, .032, .036], [.16, .17, .18], [.10, .018, .016], [.035, .055, .10], [.30, .29, .26]];
  const G = AD.game = { u: T.U0, d: 1.75, v: 0, lat: 0, yaw: 0, t: 0, hits: 0, near: 0, npc: [], opp: [], r: 'main', state: 'title', inv: 0, shake: 0, view: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  let scene, engine, cam, pipe, blur, mir, hero, wheels, incar, heroM, incarM, pools = {}, lows = {}, audio;
  const eye = AD.eye = new V3(), hp = new V3(), hd = new V3(), look = new V3();

  /* ---------- 曲 ---------- */
  const A = AD.audio = {
    mode: 'song', cur: 'song', muted: false, url: {}, urls: {}, stage: null,   // mode：song 歌あり／inst 歌なし／off
    async fetch(k) {
      const S = AD.stage, U = A.urls[S.id] = A.urls[S.id] || {}, url = S.music[k]; if (S === A.stage) A.url = U; if (U[k]) return U[k];
      try { const r = await fetch(url); if (!r.ok) throw 0; return U[k] = URL.createObjectURL(await r.blob()); } catch (_) { return U[k] = url; }
    },
    async load() { audio = A.el = new Audio(); audio.preload = 'auto'; audio.playsInline = true; A.stage = AD.stage; const k = A.cur, url = await A.fetch(k); if (A.cur === k) audio.src = url; },
    /* 面をかえたとき、その面の曲に入れかえる */
    async swapStage() { A.stop(); A.stage = AD.stage; const k = A.cur, url = await A.fetch(k); if (audio && A.cur === k) audio.src = url; },
    /* 歌ありと歌なしは頭も長さも同じなので、同じ秒から鳴らし直す。入れかえの間は G.t が自分で進む */
    async set(mode) {
      A.mode = mode; A.mute(mode === 'off'); if (mode === 'off' || mode === A.cur) return;
      A.cur = mode; if (!audio) return; const url = await A.fetch(mode); if (A.cur !== mode) return;
      const on = !audio.paused; A.swap = true; audio.src = url;
      audio.onloadedmetadata = () => { audio.onloadedmetadata = null; const go = G.state === 'drive' || G.state === 'film' || G.state === 'leave'; if (go) audio.currentTime = G.t; A.swap = false; if (on && go) { const p = audio.play(); if (p) p.catch(() => { }); } };
    },
    start() { try { audio.currentTime = 0; audio.muted = A.muted; audio.volume = 1; const p = audio.play(); if (p) p.catch(e => console.log('曲を鳴らせませんでした', e && e.name)); } catch (_) { } },
    pause() { if (audio && !audio.paused) { audio.pause(); A.held = true; } },
    resume() { if (audio && A.held) { A.held = false; const p = audio.play(); if (p) p.catch(() => { }); } },
    stop() { if (audio) { audio.pause(); A.held = false; } },
    mute(m) { A.muted = m; if (audio) audio.muted = m; }
  };

  /* ---------- 操作 ---------- */
  const keys = {}, touch = { L: 0, R: 0, B: 0, A: 0 };
  function bind() {
    addEventListener('keydown', e => { keys[e.code] = 1; if (/Arrow|Space/.test(e.code) && G.state === 'drive') e.preventDefault(); if ((e.code === 'KeyC' || e.code === 'KeyV') && !e.repeat) AD.toggleView(); });
    addEventListener('keyup', e => { keys[e.code] = 0; });
    const clear = () => { for (const k in keys) keys[k] = 0; for (const k in touch) touch[k] = 0; document.querySelectorAll('.rb.on').forEach(e => e.classList.remove('on')); };
    addEventListener('blur', clear);
    [['bL', 'L'], ['bR', 'R'], ['bB', 'B'], ['bA', 'A']].forEach(([id, k]) => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', e => { touch[k] = 1; el.classList.add('on'); e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { } });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => { touch[k] = 0; el.classList.remove('on'); });
    });
  }
  AD.toggleView = () => { if (G.state === 'drive') G.view = 1 - G.view; };

  /* ---------- ほかの車 ---------- */
  const kind = () => { const r = Math.random(); return r < .40 ? 'sedan' : r < .62 ? 'hatch' : r < .82 ? 'van' : r < .94 ? 'truck' : 'trailer'; };
  const mk = (u, lat, v, k, r) => ({ k: k || kind(), r: r || 'main', u, l: lat, d: lat, v, v0: v, c: PAINT[Math.floor(Math.random() * PAINT.length)] });
  function spawn(ahead) {
    const lane = Math.random() < .52 ? 0 : 1, u = G.u + ahead, k0 = AD.mid(u, 'ramp');
    /* 行き先。分かれ目より手前では、左の車線の車だけがランプへ向かう。自分の道が決まったあとは、その道に多く出す */
    const p = G.u > T.LOCK ? (G.r === 'ramp' ? .75 : .25) : .5, r = (u > T.RS || !lane) && Math.random() < p ? 'ramp' : 'main', d = T.LANES[lane] + (r === 'ramp' ? k0 : 0), k = lane ? ['sedan', 'hatch', 'van', 'sedan'][Math.floor(Math.random() * 4)] : kind();
    for (const o of G.npc) { if (o.r !== r && u > T.M0) continue; const g = Math.abs(o.u - u); if (g < (Math.abs(o.d - d) < 1 ? 48 : 30)) return false; }
    const o = mk(u, T.LANES[lane], lane ? rnd(20.5, 22.5) : rnd(17, 19), k, r); o.d = d; G.npc.push(o); return true;
  }
  /* 同じ路面にいるか（分かれ目の手前は1枚の道） */
  const same = (a, b) => a.r === b.r || (a.u < T.NOSE && b.u < T.NOSE);
  /* 曲の盛り上がりに合わせて車を増やす（PVの小節の変わり目：17.9 / 35.6 / 53.4 / 80 / 97.8 秒） */
  const gap = t => t < 10 ? 3.2 : t < 35.6 ? 2.3 : t < 53.4 ? 1.8 : t < 80 ? 1.55 : 1.9;
  /* ほかの車は 1.5km 先で出す（遠くてまだ見えない）。前は 375m 先で出していたので、出会う時刻が同じになるよう先の秒の間隔を使う。
     追いぬいた車も 700m 後ろまで残す。見返しの動かないカメラや空撮には、自分の車よりずっと後ろの車も映るため */
  const BEHIND = 1500, OPP = { n: 34, gap: 70 }, AHEAD = 1500, LEAD = (AHEAD - 375) / 9;

  function reset() {
    Object.assign(G, { r: 'main', told: false, u: T.U0, d: T.LANES[0], v: 24, lat: 0, yaw: 0, t: 0, hits: 0, near: 0, inv: 0, shake: 0, sp: 1.5, npc: [], brake: 0, hold: null, done: false, recOn: true });
    G.opp = []; for (let i = 0; i < OPP.n; i++) G.opp.push(mk(G.u - BEHIND + i * OPP.gap + rnd(0, 40), i % 2 ? 3.35 : 6.85, i % 2 ? 26 : 22));
    [-620, -540, -450, -370, -290, -210, -130, 130, 190, 265, 330].forEach(a => spawn(a)); for (let x = 375; x < AHEAD; x += 9 * gap((x - 375) / 9) * rnd(.75, 1.25)) spawn(x);
  }
  AD.begin = function () { reset(); R.clear(); G.state = 'drive'; A.start(); AD.stream(G.u, true); };
  /* 走りの見返し。終わるか、とじると結果の画面へもどる */
  AD.playFilm = function (silent) { if (!R.ready()) return false; G.recOn = false; R.shot = null; Object.assign(G, { state: 'film', t: 0, inv: 0, shake: 0, yaw: 0 }); if (!silent) A.start(); return true; };
  AD.endFilm = function () {
    if (G.state !== 'film') return; const e = R.snaps[R.snaps.length - 1]; G.t = e.t; R.apply(G); Object.assign(G, { state: 'leave', npc: [], inv: 0, brake: 0, done: true, lt: G.t - 7 });
    A.stop(); AD.stream(G.hold.u, true); AD.onFilmEnd && AD.onFilmEnd();
  };
  AD.toTitle = function () { reset(); G.state = 'title'; G.t = 0; AD.stream(-560, true); };

  const q = {}, q2 = {};
  const lampAt = (u, d, r) => { d -= AD.mid(u, r); const f = (u / 40 - Math.floor(u / 40)) * 40, a = Math.min(f, 40 - f), b = Math.abs(f - 20); return Math.exp(-a * a / 60) * (d < 1 ? 1 : .6) + (u < T.RS ? Math.exp(-b * b / 60) * .35 : 0); };

  /* ---------- 1コマ ---------- */
  G.step = function (dt) {
    if (G.state === 'drive' || G.state === 'film') {
      G.t += dt;
      if (audio && !A.swap && !audio.paused && !audio.seeking && audio.readyState > 2) { const e = audio.currentTime - G.t; G.t += Math.abs(e) > .2 ? e : e * .06; }
      if (G.state === 'film') { if (G.t >= R.END) AD.endFilm(); else R.apply(G); return; }
      drive(dt);
    } else if (G.state === 'title') { G.idle = (G.idle || 0) + dt; }
    else if (G.state === 'leave') { G.t += dt; leave(dt); }
    traffic(dt); if (G.state !== 'title' && !(G.state === 'leave' && !G.recOn)) R.rec(G);
  };
  function drive(dt) {
    const auto = G.t > T.END;
    let st = (keys.ArrowRight || keys.KeyD || touch.R ? 1 : 0) - (keys.ArrowLeft || keys.KeyA || touch.L ? 1 : 0), gas = keys.ArrowUp || keys.KeyW || touch.A, br = keys.ArrowDown || keys.KeyS || touch.B;
    if (auto && !G.hold) return startLeave();
    const tgt = br ? T.SLOW : gas ? T.BOOST : T.CRUISE;
    G.brake += ((br ? 1 : 0) - G.brake) * Math.min(1, dt * 12);
    G.v += clamp(tgt - G.v, -(br ? 13 : 3) * dt, (G.v < T.CRUISE ? 6 : 3.2) * dt);
    G.lat += (st * Math.min(1, G.v / 14) * 5.6 - G.lat) * Math.min(1, dt * 5.5);
    G.d += G.lat * dt;
    if (!G.told && AD.stage.next.main && G.u > 1090) { G.told = true; AD.note('fork', 0, true); }
    if (G.u < T.LOCK) G.r = G.u >= T.RS && G.d < T.SPLIT ? 'ramp' : 'main';
    const [lo, hi] = AD.limits(G.u, G.r);
    if (G.u > T.LOCK && G.u < T.LOCK + 32 && (G.r === 'ramp' ? G.d > hi : G.d < lo)) { G.d = clamp(G.d, lo, hi); G.lat = 0; }   // 分かれ目へ向かって、そっと寄せる
    else if (G.d < lo || G.d > hi) { const s = G.d < lo ? -1 : 1; G.d = clamp(G.d, lo, hi); G.lat = -s * 1.6; if (G.inv <= 0) { G.inv = 1.2; G.shake = .45; G.hits++; G.v = Math.max(T.SLOW, G.v * .78); AD.note('wall', 1); } }
    G.u += G.v * dt; G.inv = Math.max(0, G.inv - dt); G.shake = Math.max(0, G.shake - dt);
    if ((G.sp -= dt) <= 0) { G.sp = gap(G.t + LEAD) * rnd(.75, 1.25) * (G.u + AHEAD > T.RS && G.u < T.LOCK ? .6 : 1); if (G.t < 97.8) spawn(rnd(AHEAD - 40, AHEAD + 40)); }
  }
  /* いまいる道（本線かランプ）のまん中の d。間はなめらかにつなぐ */
  const base = () => -T.K * AD.smooth(-4.6, -7.6, G.d);
  function startLeave() {   // PVの最後：カメラが止まり、車が朝もやの中へ走り去る
    G.state = 'leave'; G.view = 0; const b = base(), c = AD.course(G.u - 7, b + (G.d - b) * .3 - .8, {}, G.r); G.hold = { x: c.x, y: c.y + 1.75, z: c.z, u: G.u };
    // 後ろの車は、止まったカメラを通りぬけてしまうので映さない
    for (const o of G.npc) o.gone = o.u < G.u; AD.onLeave && AD.onLeave();
  }
  function leave(dt) {
    G.v += (24 - G.v) * Math.min(1, dt * .6); G.lat = (base() + T.LANES[0] - G.d) * .8; G.d += G.lat * dt; G.u += G.v * dt; G.brake = 0; G.inv = 0; G.shake = 0;
    if (!G.done && G.t >= T.FADE) { G.done = true; AD.onFinish && AD.onFinish({ dist: G.hold.u - T.U0, near: G.near, hits: G.hits, next: AD.stage.next[G.r] || null }); }
  }
  function traffic(dt) {
    const run = G.state === 'drive';
    for (let i = G.npc.length - 1; i >= 0; i--) {
      const o = G.npc[i]; let v = o.v0; o.d = o.l + AD.mid(o.u, o.r);
      for (const p of G.npc) if (p !== o && same(p, o) && Math.abs(p.d - o.d) < 1.4 && p.u > o.u && p.u - o.u < 24 + (KIND[p.k][0] + KIND[o.k][0]) / 2) { if (o.v0 >= 27) p.v0 = Math.max(p.v0, 27); v = Math.min(v, p.v); }   // 押された車は、前の車もせかす
      if (G.state === 'leave') v = o.gone ? o.v0 : 33;
      else if (run && o.u < G.u && same(o, G) && Math.abs(o.d - G.d) < 1.4 && G.u - o.u < 30) v = Math.min(v, G.v);   // 後ろの車は、自分の車に追突しない
      else if (run && o.l > 0) {   // 2車線とも並んでふさがれたら、追い越し車線の車が先へ抜けて道をあける
        const a = o.u - G.u; if (a > 0 && a < 60 && G.npc.some(p => p.l < 0 && p.r === o.r && Math.abs(p.u - o.u) < 26)) v = Math.max(v, 27.5);
      }
      o.v += (v - o.v) * Math.min(1, dt * 1.5); o.u += o.v * dt;
      if (!run) continue;
      const du = o.u - G.u, dd = o.d - G.d, L = (KIND[o.k][0] + 4.7) / 2, w = (KIND[o.k][1] + 1.75) / 2 - .06;
      if (du < -BEHIND || du > AHEAD + 250) { G.npc.splice(i, 1); continue; }
      if (!same(o, G)) continue;
      if (G.inv <= 0 && Math.abs(du) < L && Math.abs(dd) < w) {
        G.hits++; G.inv = 1.7; G.shake = .6; AD.note('hit', 1); o.hit = 1;
        if (Math.abs(du) > L - 1.6 && du > 0) { G.v = Math.max(T.SLOW, o.v * .72); G.u = o.u - L - .1; o.v0 = Math.max(o.v0, 27); } else { G.v *= .8; G.lat = -Math.sign(dd || 1) * 4; }
      }
      if (!o.past && du < -L) { o.past = 1; if (!o.hit && Math.abs(dd) < w + 1.1) { G.near++; AD.note('nearNote', 0); } }
    }
    const base = G.state === 'title' ? -900 : G.u - BEHIND, loop = OPP.n * OPP.gap;
    for (const o of G.opp) { o.u -= o.v * dt; if (o.u < base) { o.u += loop; o.k = kind(); } }
  }

  const near = [], shA = new Array(40).fill(0), shB = new Array(40).fill(0); shA.set = shB.set = function (v, o) { for (let i = 0; i < 4; i++) this[o + i] = v[i]; };
  const CAR = [110, 130];   // 車を軽い形へ切りかえる距離
  /* ---------- 描く位置をそろえる ---------- */
  /* 見返しのカメラが、ほかの車の中に入るか */
  const inCar = (o, e) => { const x = e[0] - q.x, z = e[2] - q.z, s = Math.sin(q.h), c = Math.cos(q.h); return e[1] - q.y < 4 && Math.abs(c * x - s * z) < KIND[o.k][1] / 2 + .4 && Math.abs(s * x + c * z) < KIND[o.k][0] / 2 + 1.6; };
  function place(dt) {
    const title = G.state === 'title', film = G.state === 'film';
    if (film) R.camera(G);
    for (const k in pools) { pools[k].reset(); lows[k].reset(); }
    const put = (o, x, y, z, h, p, u, d) => { const D = Math.hypot(x - eye.x, z - eye.z), l = lampAt(u, d, o.r); if (D < 130) near.push([D, x, z, Math.sin(h), Math.cos(h), KIND[o.k][1] / 2, KIND[o.k][0] / 2, y]); if (D < CAR[1] + 40) pools[o.k].add(x, y, z, h, p, o.c[0], o.c[1], o.c[2], l); if (D > CAR[0] - 40) lows[o.k].add(x, y, z, h, p, o.c[0], o.c[1], o.c[2], l); };
    for (const o of G.npc) { if (!film && (o.gone || o.u < G.u - 700)) continue; AD.course(o.u, o.d, q, o.r); if (film && !R.view.incar && inCar(o, R.view.eye)) continue; put(o, q.x, q.y, q.z, q.h + Math.atan(AD.mid(o.u + .5, o.r) - AD.mid(o.u - .5, o.r)), q.p, o.u, o.d); }
    for (const o of G.opp) { AD.at('main', o.u, o.d, q); put(o, q.x, q.y, q.z, q.h + Math.PI, -Math.atan((AD.height('main', o.u + 2) - AD.height('main', o.u - 2)) / 4), o.u, 0); }
    for (const k in pools) { pools[k].flush(); lows[k].flush(); }
    /* 主役の車 */
    const c = AD.course(G.u, G.d, q, G.r); G.yaw += (Math.atan2(G.lat, Math.max(G.v, 8)) - G.yaw) * (film ? 1 : Math.min(1, dt * 9));
    const h = c.h + G.yaw, roll = -G.lat * .006, bob = Math.sin(G.u * .9) * .004 + Math.sin(G.u * .37) * .005, lv = lampAt(G.u, G.d - base());
    const inside = film ? !!R.view.incar : G.view === 1 && G.state === 'drive', blink = G.inv > 0 && Math.floor(G.inv * 14) % 2;
    hero.reset(); incar.reset(); wheels.reset();
    if (inside) incar.add(c.x, c.y + bob, c.z, h, c.p, 1, 1, 1, lv, 1, 1, 1, roll);
    else if (!blink && !title) {
      hero.add(c.x, c.y + bob, c.z, h, c.p, 1, 1, 1, lv, 1, 1, 1, roll); G.spin = film ? G.u / .3175 % 6.2832 : ((G.spin || 0) + G.v * dt / .3175) % 6.2832;   // 見返しは場所だけで決める（どのコマから描いても同じ絵になる）
      const ch = Math.cos(h), sh = Math.sin(h); AD.w.js.wheel.at.forEach((w, i) => { const st = i > 1 ? 0 : 0, f = w[0] < 0 ? Math.PI : 0; wheels.add(c.x + ch * w[0] + sh * w[2], c.y + w[1] + Math.sin(c.p) * w[2], c.z - sh * w[0] + ch * w[2], h + f + (w[2] > 0 ? G.yaw * 1.5 : 0), f ? G.spin : -G.spin, 1, 1, 1, lv); });
    }
    hero.flush(); incar.flush(); wheels.flush();
    heroM.y = lerp(2.6, 7, G.brake);
    hp.set(c.x + Math.sin(h) * 2.2, c.y + .66, c.z + Math.cos(h) * 2.2); hd.set(Math.sin(h) * Math.cos(c.p - .03), Math.sin(c.p - .03), Math.cos(h) * Math.cos(c.p - .03)); hd.normalize();
    const tw = inside || title || blink ? 0 : lerp(1.15, 2.6, G.brake) * (1 - AD.smooth(18, 60, Math.hypot(c.x - eye.x, c.z - eye.z))) * (Math.sin(h) * (eye.x - c.x) + Math.cos(h) * (eye.z - c.z) < -1.5 ? 1 : 0), sx = Math.cos(h), sz = Math.sin(h), bx = c.x - sz * 2.3, bz = c.z - sx * 2.3;
    AD.t0.set(bx - sx * .66, c.y + .74, bz + sz * .66, tw); AD.t1.set(bx + sx * .66, c.y + .74, bz - sz * .66, tw);
    /* 路面に落ちる、近い車10台の影 */
    near.sort((a, b) => a[0] - b[0]); if (!inside && !title && !blink) near.unshift([0, c.x, c.z, Math.sin(h), Math.cos(h), .84, 2.3, c.y]);
    for (let i = 0; i < 10; i++) { const s = near[i]; shA.set(s ? [s[1], s[2], s[3], s[4]] : [0, 0, 0, 0], i * 4); shB.set(s ? [s[5], s[6], s[7], 1] : [0, 0, 0, 0], i * 4); }
    AD.w.road.material.setArray4('uCarA', shA); AD.w.road.material.setArray4('uCarB', shB); near.length = 0;
    G.hx = c.x; G.hy = c.y; G.hz = c.z; G.hh = h; G.hp = c.p; G.bob = bob;
  }
  /* PVのレンズは横の画角で合わせる（38〜40mm ≒ 50度前後） */
  const fov = deg => { cam.fov = deg * Math.PI / 180; };
  function camera(dt) {
    const s = G.shake > 0 ? G.shake * .10 : 0, jx = (Math.random() - .5) * s, jy = (Math.random() - .5) * s;
    let ex, ey, ez, lx, ly, lz, f; const bs = base();
    const ch = G.hh, S = Math.sin(ch), C = Math.cos(ch), loc = (x, y, z) => [G.hx + C * x + S * Math.cos(G.hp) * z, G.hy + y + Math.sin(G.hp) * z, G.hz - S * x + C * Math.cos(G.hp) * z];
    if (G.state === 'leave') { ex = G.hold.x; ey = G.hold.y; ez = G.hold.z; const k = AD.smooth(0, 7, G.t - (G.lt || (G.lt = G.t))); const p = AD.course(G.u + 30, base(), q2, G.r), a = [G.hx, G.hy + 1.1, G.hz]; const m = [lerp(p.x, a[0], .5), lerp(p.y + 1.2, a[1], .5) + k * 1.6, lerp(p.z, a[2], .5)]; look.set(...m); lx = look.x; ly = look.y; lz = look.z; f = lerp(55, 24, k); }
    else if (G.state === 'film') {
      const w = R.view; f = w.fov;
      if (w.incar) { const k = w.shake; [ex, ey, ez] = w.side ? loc(.20, 1.12, .04) : loc(.30, 1.16 + G.bob * .4, -.12); [lx, ly, lz] = w.side ? loc(6 * w.side, 1.40, 1) : loc(.16, 1.0, 20); ex += k[0]; ey += k[1]; lx += k[0] * 2; ly += k[1] * 2; }
      else { [ex, ey, ez] = w.eye; [lx, ly, lz] = w.look; }
    }
    else if (G.view === 1 && G.state === 'drive') { [ex, ey, ez] = loc(.30, 1.16 + G.bob * .4, -.12); [lx, ly, lz] = loc(.16, 1.0, 20); const p = AD.course(G.u + 26, bs + (G.d - bs) * .6, q2, G.r); lx = lerp(lx, p.x, .35); lz = lerp(lz, p.z, .35); f = 62; }
    else {
      G.lt = 0; const back = 12.2 + (G.v - T.CRUISE) * .10, p = AD.course(G.u - back, bs + (G.d - bs) * .82 + .25, q2, G.r); ex = p.x; ey = p.y + 1.66 + (AD.stage.open ? .75 * AD.smooth(AD.stage.open - 60, AD.stage.open + 160, G.u) : 0); ez = p.z;   // 海の上では、海が見えるように少し高くする
      const p2 = AD.course(G.u + 24, bs + (G.d - bs) * .72, q2, G.r); lx = p2.x; ly = p2.y + .62; lz = p2.z; f = 54 + (G.v - T.CRUISE) * .55;
      if (G.state === 'title' || G.t < 4.5) {   // PVの冒頭の俯瞰から、車の後ろへ下りる
        const k = G.state === 'title' ? 0 : AD.smooth(0, 4.5, G.t), i = Math.min(1, (G.idle || 0) / 60), a = AD.at('main', -540 + i * 16, 62, {}), l = AD.at('main', -130 + i * 30, -8, {});
        ex = lerp(a.x, ex, k); ey = lerp(76, ey, k * (2 - k)); ez = lerp(a.z, ez, k); lx = lerp(l.x, lx, k); ly = lerp(0, ly, k); lz = lerp(l.z, lz, k); f = lerp(58, f, k);
      }
    }
    cam.position.set(ex + jx, ey + jy, ez); look.set(lx + jx, ly + jy, lz); cam.setTarget(look); fov(f); eye.copyFrom(cam.position);
    cam.minZ = (G.state === 'film' ? R.view.incar : G.view === 1 && G.state === 'drive') ? .12 : .6;   // 外のカメラでは手前を切りつめ、面のちらつき（ナンバープレートなど）を防ぐ
  }
  const mb = { inv: new B.Matrix(), prev: new B.Matrix(), last: new B.Matrix(), eye: new V3(), vel: new V3(), k: 0 };
  AD.frame = function (dt) {
    G.step(dt); place(dt); camera(dt);
    AD.w.tick && AD.w.tick(AD.save.busy ? G.t : performance.now() / 1000);
    AD.stream(G.state === 'title' ? -520 : G.state === 'leave' ? G.hold.u : G.u, G.state === 'film' && R.cut, G.state === 'title' ? 380 : G.state === 'film' ? R.view.back || 420 : 90);
    const pw = 2 * Math.tan(cam.fov / 2); AD.px.set(pw / engine.getRenderWidth(), pw / 768);
    const lt = G.state === 'title' ? 5 : G.t; AD.setLook(lt); if (G.state === 'film') { AD.look.fd *= R.view.haze; AD.look.mist *= R.view.haze; } AD.applyLook(eye, hp, hd, G.state === 'title' ? 0 : AD.look.lamp * .9 + .1, AD.save.busy ? G.t : performance.now() / 1000);
    /* 映り込みの面は、車のいる所の路面に合わせる（坂では傾ける） */
    const r = G.state === 'title' ? { x: 0, y: 0, z: 0, p: 0, h: 0 } : AD.course(G.state === 'leave' ? G.hold.u + 8 : G.u + 9, base(), q2, G.r), n = new V3(-Math.sin(r.h) * Math.sin(r.p), Math.cos(r.p), -Math.cos(r.h) * Math.sin(r.p));
    mir.mirrorPlane = new B.Plane(-n.x, -n.y, -n.z, n.x * r.x + n.y * r.y + n.z * r.z); G.my = r.y;
    pipe.bloomWeight = lerp(.42, .30, AD.smooth(50, 90, lt)) * (AD.stage.glow ? AD.stage.glow(lt) : 1);
    pipe.imageProcessing.exposure = G.state === 'title' ? 1.55 : lerp(1.55, 1.04, AD.smooth(0, 4, G.t));
    /* 動きのぶれ：1コマ前のカメラと車の位置から、シャッター（映像は 1/48 秒、運転中は短め）の分だけ流す。場面の切りかわりでは流さない */
    { const cur = cam.getViewMatrix(true).multiply(cam.getProjectionMatrix(true)), cut = !mb.t || dt < .001 || V3.Distance(eye, mb.eye) > 8 || G.state !== mb.st || (G.state === 'film' && R.cut);
      cur.invertToRef(mb.inv); mb.prev.copyFrom(cut ? cur : mb.last); mb.vel.set(cut ? 0 : G.hx - mb.x, cut ? 0 : G.hy - mb.y, cut ? 0 : G.hz - mb.z); mb.k = cut ? 0 : Math.min(1.5, (G.state === 'film' ? 1 / 48 : 1 / 90) / dt);
      mb.last.copyFrom(cur); mb.eye.copyFrom(eye); mb.x = G.hx; mb.y = G.hy; mb.z = G.hz; mb.st = G.state; mb.t = 1; }
    scene.render(); AD.hud && AD.hud(G);
  };

  /* ---------- 起動 ---------- */
  AD.boot = async function (canvas) {
    engine = AD.engine = new B.Engine(canvas, false, { antialias: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (engine.webGLVersion < 2) throw new Error('WebGL2 がありません');
    scene = AD.scene = new B.Scene(engine); scene.clearColor = new B.Color4(0, 0, 0, 1); scene.autoClear = true; scene.skipPointerMovePicking = true;
    cam = AD.cam = new B.FreeCamera('cam', new V3(0, 3, 0), scene); cam.inputs.clear(); cam.minZ = .12; cam.maxZ = 5000; cam.fovMode = B.Camera.FOVMODE_HORIZONTAL_FIXED;
    const tex = (u, w) => { const t = new B.Texture(u, scene, false, true); t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t; };
    AD.cloudTex = tex('assets/cloud.jpg'); const signs = {}, sign = () => { const u = AD.stage.signs; AD.signTex = signs[u] = signs[u] || tex(u + '?v=b090'); }; sign();
    await Promise.all([AD.loadModels('assets/models.dat'), A.load()]);
    AD.buildWorld();
    const K = (y, z, w) => new B.Vector4(1, y, z, w || 0);
    for (const k in KIND) { pools[k] = AD.pool(AD.fade(AD.carLights(k, AD.model(k, K(2.6, 6))), -2, -1, CAR[0], CAR[1]), 24); lows[k] = AD.pool(AD.fade(AD.carLights(k, AD.modelLow(k, .3, true, K(2.6, 6))), CAR[0], CAR[1], 1250, 1400), 60); }
    AD.cars = { near: Object.values(pools), low: Object.values(lows) };
    heroM = K(1.7, 5); const hm = AD.model('hero', heroM); AD.carLights('hero', hm); hero = AD.pool(hm, 1); wheels = AD.pool(AD.model('wheel', K(0, 0)), 4); incarM = K(0, 0, 1); incar = AD.pool(AD.model('incar', incarM), 1);
    /* 路面への映り込み */
    const caps = engine.getCaps(), hf = caps.textureHalfFloatRender && caps.textureHalfFloatLinearFiltering;
    mir = AD.mir = new B.MirrorTexture('mir', { width: 768, height: 384 }, scene, false, hf ? B.Engine.TEXTURETYPE_HALF_FLOAT : B.Engine.TEXTURETYPE_UNSIGNED_BYTE, B.Texture.BILINEAR_SAMPLINGMODE, true);
    mir.blurKernelX = 10; mir.blurKernelY = 44; mir.clearColor = new B.Color4(0, 0, 0, 0); mir.wrapU = mir.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    const W = AD.w, cars = [hm, wheels.mesh].concat([...Object.values(pools), ...Object.values(lows)].map(p => p.mesh));
    AD.t0 = new B.Vector4(); AD.t1 = new B.Vector4();
    mir.onBeforeRenderObservable.add(() => AD.mirrorPass(true, G.my + .03)); mir.onAfterRenderObservable.add(() => AD.mirrorPass(false, 0));
    /* 面を作るたびに、映り込みに描く物と路面の材質をつなぎ直す */
    const wire = () => { mir.renderList = [W.mainMesh, W.gantry, W.signs, W.lampBody.mesh, W.lampHead.mesh].concat(cars, W.mirror, W.city.filter(c => /mansion|office|danchi|tower|apart|shop|crane|boxes/.test(c.n)).map(c => c.pool.mesh));
      W.road.material.setVector4('uT0', AD.t0); W.road.material.setVector4('uT1', AD.t1);
      W.road.material.setTexture('uMir', mir); W.road.material.setFloat('uTaps', 7); }; wire();
    scene.customRenderTargets.push(mir);
    /* 仕上げ：にじみ・周辺の暗さ・粒子（PVの後処理に合わせる） */
    blur = AD.blur = new B.PostProcess('adBlur', 'adBlur', ['uInv', 'uPrev', 'uE', 'uVel', 'uS'], null, 1, cam, B.Texture.BILINEAR_SAMPLINGMODE, engine, false, null, hf ? B.Engine.TEXTURETYPE_HALF_FLOAT : B.Engine.TEXTURETYPE_UNSIGNED_BYTE);
    blur.samples = 4; blur.taps = hf ? 10 : 0;
    blur.onApply = e => { e.setMatrix('uInv', mb.inv); e.setMatrix('uPrev', mb.prev); e.setVector3('uE', eye); e.setVector3('uVel', mb.vel); e.setFloat4('uS', mb.k, blur.taps, engine.getRenderWidth() / engine.getRenderHeight(), .045); };
    pipe = AD.pipe = new B.DefaultRenderingPipeline('p', true, scene, [cam]);
    pipe.samples = 4;
    /* FXAA は小さな灯をまだらに消して、かえってちらつかせるので、samples が効かない端末だけで使う */
    { const gl = engine._gl, s = gl.getInternalformatParameter(gl.RENDERBUFFER, hf ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES); if (!s || !s.length || s[0] < 4) pipe.fxaaEnabled = true; }
    pipe.bloomEnabled = true; pipe.bloomThreshold = .55; pipe.bloomScale = .5; pipe.bloomKernel = 72; pipe.bloomWeight = .4;
    pipe.imageProcessing.contrast = 1.16; const cc = new B.ColorCurves(); cc.globalSaturation = 6; pipe.imageProcessing.colorCurves = cc; pipe.imageProcessing.colorCurvesEnabled = true; pipe.imageProcessing.exposure = 1; pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = .9; pipe.imageProcessing.vignetteStretch = .3; pipe.imageProcessing.vignetteColor = new B.Color4(0, 0, 0, 0);
    pipe.grainEnabled = true; pipe.grain.intensity = 5; pipe.grain.animated = true;
    /* こまかさ。スマホの画面は1点が3画素あるので、2.25 倍までこまかく描く（前は 1.75 倍で、ギザギザが見えた） */
    const base = () => Math.max(1.25, Math.min(window.devicePixelRatio || 1, 2.25)); let lv = 0;
    /* 重い端末で下げる順。輪郭のなめらかさ（samples）は、下げるとギザギザと灯の点滅が目立つので、最後まで残す */
    const LEVEL = [{ scale: 1, taps: 7 }, { scale: 1, taps: 4 }, { scale: .85, taps: 4 }, { scale: .85, taps: 4, far: 1 }, { scale: .7, taps: 4, far: 1 }, { scale: .58, taps: 4, far: 1, plain: 1 }, { scale: .45, taps: 4, far: 1, plain: 1 }];
    const setScale = () => engine.setHardwareScalingLevel(1 / (base() * LEVEL[lv].scale)), quality = l => { W.road.material.setFloat('uTaps', l.taps); mir.refreshRate = l.far ? 2 : 1; pipe.grainEnabled = !l.plain; blur.taps = !hf || l.plain ? 0 : l.taps < 7 ? 6 : 10; }; setScale();
    bind(); AD.toTitle();
    addEventListener('resize', () => { if (AD.save.busy) return; setScale(); engine.resize(); });
    /* 動画の書き出し中だけ、決まった大きさ・いちばんよい画質にする。0 でもとへもどす */
    /* 面をかえる：道・景色・曲・標識を入れかえて、題の画面の状態にもどす */
    AD.setStage = async id => {
      if (AD.stage.id !== id) { AD.useStage(id); sign(); AD.buildStage(); wire(); if (lv >= 3) AD.shorten(.65); quality(LEVEL[lv]); R.clear(); R.shot = null; }
      AD.toTitle(); if (A.stage !== AD.stage) await A.swapStage();
    };
    AD.exportSize = (w, h) => {
      const full = w > 0; quality(LEVEL[full ? 0 : lv]);
      if (full) { engine.setHardwareScalingLevel(1); engine.setSize(w, h); } else { setScale(); engine.resize(true); }
    };
    document.addEventListener('visibilitychange', () => { AD.hidden = document.hidden; });
    /* 重い端末では、上の LEVEL の順に下げる。読み込みなどの一時のつまりでは下げない（2回つづけて遅いときだけ。とても遅いときはすぐ） */
    let last = performance.now(), acc = 0, cnt = 0, slow = 0;
    engine.runRenderLoop(() => {
      if (AD.stopLoop) return;
      if (AD.save.busy) { last = performance.now(); acc = cnt = 0; return; }
      const n = performance.now(), raw = (n - last) / 1000; last = n;
      const off = AD.paused || AD.hidden; if (off) { A.pause(); return; } A.resume();
      AD.frame(Math.min(raw, .1));
      if (raw < .3) { acc += raw; cnt++; }
      if (acc > 2.5) { const fps = cnt / acc; acc = cnt = 0; AD.fps = fps; slow = fps < 42 ? slow + 1 : 0; if ((slow > 1 || fps < 26) && lv < (fps < 32 ? 6 : 5)) { slow = 0; lv++; if (lv === 3) { AD.shorten(.65); AD.stream(G.u, true); } quality(LEVEL[lv]); setScale(); } }
    });
  };
})();

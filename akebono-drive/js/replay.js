/* 走りの記録と、PV風の見返し。
   記録：1/15 秒ごとに、自分の車とほかの車の位置を残す（最後に走った1回分だけ。保存はしない）。
   見返し：PVの16カット（/3d/shots.json）と同じ秒・同じレンズで撮る。ただしカメラの場所は、そのカットの始めに自分の車がいた所から決める。 */
(function () {
  const AD = window.AD, T = AD.T, STEP = 1 / 15, F = 24;
  const R = AD.replay = { snaps: [], on: false, shot: null, i: -1 };
  const lerp = (a, b, k) => a + (b - a) * k, sm = AD.smooth, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 記録 ---------- */
  R.clear = () => { R.snaps = []; R.next = 0; };
  R.rec = function (G) {
    if (G.t < R.next || G.t > 119.5) return; R.next = G.t + STEP;
    R.snaps.push({ t: G.t, u: G.u, d: G.d, lat: G.lat, v: G.v, brake: G.brake, npc: new Map(G.npc.map(o => [o, [o.u, o.d]])), opp: G.opp.map(o => [o.u, o.k]), r: G.r });
  };
  const at = t => { const S = R.snaps; let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m].t <= t) a = m; else b = m; } return a; };
  /* 秒 t の自分の車の道のり。記録の先は同じ速さで延ばす */
  const heroU = t => { const S = R.snaps, i = at(t), a = S[i], b = S[i + 1]; return lerp(a.u, b.u, Math.max(0, (t - a.t) / (b.t - a.t))); };
  /* カメラ用の横位置：前後1秒をならす（車線変更で画面ごと揺れないように） */
  const heroD = t => { const S = R.snaps; let s = 0, n = 0; for (let i = Math.max(0, at(t) - 15), e = Math.min(S.length, i + 31); i < e; i++) { s += S[i].d; n++; } return s / n; };
  /* その回にえらんだ道と、その道のまん中 */
  const route = () => R.snaps[R.snaps.length - 1].r, mid = u => AD.mid(u, route());
  const course = (u, d) => AD.course(u, d, {}, route());
  R.ready = () => R.snaps.length > 200 && R.snaps[R.snaps.length - 1].t > T.END;

  /* ---------- 再生：記録を G に書きもどす ---------- */
  R.apply = function (G) {
    const S = R.snaps, i = at(G.t), a = S[i], b = S[i + 1], f = Math.max(0, (G.t - a.t) / (b.t - a.t));
    for (const k of ['u', 'd', 'lat', 'v', 'brake']) G[k] = lerp(a[k], b[k], k === 'u' ? f : Math.min(f, 1));
    const list = []; for (const [o, p] of a.npc) { const n = b.npc.get(o); if (!n) continue; o.u = lerp(p[0], n[0], f); o.d = lerp(p[1], n[1], Math.min(f, 1)); list.push(o); } G.npc = list;
    G.opp.forEach((o, j) => { const p = a.opp[j], n = b.opp[j], w = Math.abs(n[0] - p[0]) > 200; o.k = (w ? n : p)[1]; o.u = w ? n[0] : lerp(p[0], n[0], f); });
    G.r = a.r;
  };

  /* ---------- カメラ ---------- */
  /* 道の上の点から、道の向きで右 x・上 y・前 z へずらす */
  const from = (c, x, y, z) => { const S = Math.sin(c.h), C = Math.cos(c.h); return [c.x + C * x + S * (z || 0), c.y + y, c.z - S * x + C * (z || 0)]; };
  const road = (u, d, y) => from(course(u, d), 0, y);
  const main = (u, lat, y) => { const c = AD.at('main', u, lat, {}); return [c.x, c.y + y, c.z]; };
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  const shake = (t, a) => { const r = s => [[.43, 1], [1.1, .5], [2.7, .28], [6.1, .12]].reduce((q, [w, k], i) => q + Math.sin(t * w * 6.283 + s * (i + 1) * 1.7 + i + 1) * k, 0); return [r(1) * a, r(3) * a, r(2) * a * .3]; };
  const inRoad = (u, d) => { const [lo, hi] = AD.limits(u, u < T.RS ? 'main' : route()); return clamp(d, lo - .3, hi + .3); };
  /* カメラと車の間に建物がないか */
  function blocked(p, q) {
    for (const c of AD.w.city) { const z = AD.w.js[c.n].sz, r0 = c.n === 'pole' || c.n === 'pylon' ? 0 : Math.max(z[0], z[2]) * .5; if (!r0) continue;
      for (const i of c.list) { const r = r0 * i[5] + 1, X = q[0] - p[0], Z = q[2] - p[2], f = clamp(((i[1] - p[0]) * X + (i[3] - p[2]) * Z) / (X * X + Z * Z), 0, 1);
        if (Math.hypot(p[0] + X * f - i[1], p[2] + Z * f - i[3]) < r && lerp(p[1], q[1], f) < i[2] + z[1] * i[5] + 1) return true; } }
    return false;
  }
  /* 候補の中から、カットの間ずっと車が見える場所をえらぶ */
  const pick = (s, list, pos) => list.find(x => [0, .33, .66, 1].every(k => { const t = lerp(s.a, s.b, k); return !blocked(pos(x, t), road(heroU(t), heroD(t), 1)); })) || list[0];
  const chase = (back, side, up, lens, ahead) => ({ lens, cam(s, e, t) {
    const u = heroU(t), d = heroD(t), b = lerp(...back, e) * s.kb, sd = lerp(...side, e) * s.sg + s.kd; const p = road(u - b, inRoad(u - b, d + sd), up);
    return [p, ahead ? road(u + ahead * .5, d, .8) : road(u + 3, d, .95), .012];
  }, init(s) { s.sg = side[0] > 2 && heroD((s.a + s.b) / 2) - mid(heroU((s.a + s.b) / 2)) > .6 ? -1 : 1;
    /* カメラがほかの車の中に入ると、その車を消すしかない。入らない引きと横の位置をえらぶ */
    const hit = (kb, kd) => { for (let k = 0; k <= 12; k++) { const t = lerp(s.a, s.b, k / 12), e = k / 12, u = heroU(t) - lerp(...back, e) * kb, d = inRoad(u, heroD(t) + lerp(...side, e) * s.sg + kd); for (const [o, p] of R.snaps[at(t)].npc) if (Math.abs(p[0] - u) < (o.k === 'trailer' ? 10 : o.k === 'truck' ? 6.5 : 4.6) && Math.abs(p[1] - d) < 1.9) return true; } return false; };
    [s.kb, s.kd] = [[1, 0], [.82, 0], [1.2, 0], [1, 1.6], [1, -1.6], [.66, 0], [.82, 1.6], [.82, -1.6], [1.5, 0], [.66, 1.8], [.66, -1.8]].find(q => !hit(...q)) || [1, 0]; } });
  const incar = (lens, side) => ({ lens: [lens, lens], incar: true, init(s) { s.side = side ? open(s) : 0; } });
  /* 横の窓：左が遮音壁でふさがる所なら右、両方だめなら前を見る */
  const open = s => { const a = heroU(s.a), b = heroU(s.b); return [-1, 1].find(k => !AD.w.snd.some(([g, x, y]) => g === k && b > x && a < y)) || 0; };
  /* 道の上に固定したカメラ。門型の標識が前をふさぐときは、標識をくぐった先に置く */
  const above = (back, lat, up, l0, l1, lens) => ({ lens, init(s) { const h = heroU(s.a); let u = h - back; for (const g of AD.stage.gantry) if (u > g - 150 && u < g + 5 && g + 6 - h < 70) u = g + 6; s.u = u; s.h = h; s.m = h < T.RS - 60; },
    cam(s, e) { const f = s.m ? main : (u, l, y) => road(u, mid(u) + l - T.MID, y); return [f(s.u, lat, up), mix(f(s.h + l0[0], l0[1], l0[2]), f(s.h + l1[0], l1[1], l1[2]), e), 0]; } });

  const SHOTS = [
    [0, 215, { lens: [32, 37], haze: .75, init(s) { s.h = heroU(0); }, cam(s, e) { return [main(s.h - 110, 70, 88), mix(main(s.h + 340, -10, 0), main(s.h + 470, -10, 0), e), 0]; } }],
    [215, 429, above(38, -4.5, 7.8, [132, -4.5, 2.2], [152, -4.5, 2.6], [70, 70])],
    [429, 642, incar(30)],
    [642, 748, chase([9.5, 12.5], [1.6, .6], 1.25, [40, 40])],
    [748, 855, incar(31, true)],
    [855, 1068, { lens: [35, 35], haze: .7, init(s) { s.x = pick(s, [-1, 1, -.7, .7], (x, t) => this.pos(x, t, (t - s.a) / (s.b - s.a))); }, pos(x, t, e) { return from(course(heroU(t) - lerp(52, 44, e), mid(heroU(t))), lerp(34, 22, e) * x, lerp(32, 26, e)); }, cam(s, e, t) { return [this.pos(s.x, t, e), road(heroU(t) + 22, mid(heroU(t)), .8), .06]; } }],
    [1068, 1175, incar(35)],
    [1175, 1281, chase([9, 6.8], [3.3, 3.5], .85, [28, 28], 16)],
    [1281, 1495, above(38, -3, 9.5, [509, -6, 8.5], [509, 0, 9.5], [62, 68])],
    [1495, 1708, incar(30)],
    [1708, 1921, { lens: [42, 46], haze: .34, init(s) { const u = heroU((s.a + s.b) / 2), m = road(u, mid(u), 0); s.p = x => [m[0] + x, 92, m[2] - 350]; s.x = pick(s, [-150, 150, -80, 80], x => s.p(x)); s.m = m; }, cam(s, e) { return [s.p(s.x), [s.m[0] + lerp(-6, 6, e), 5, s.m[2] + lerp(240, 290, e)], 0]; } }],
    [1921, 2134, chase([13, 15], [.9, -.7], 1.9, [38, 38])],
    [2134, 2241, incar(35)],
    [2241, 2347, { lens: [70, 76], init(s) { s.h = heroU(s.a); s.x = pick(s, [-64, -50, -38, -28, 64, 50, 38, 28], x => this.pos(s, x)); }, pos(s, x) { return from(course(s.h + 20, mid(s.h)), x, 3.8 + Math.abs(x) * .02); }, cam(s, e, t) { return [this.pos(s, s.x), road(s.h + 8 + (heroU(t) - s.h) * .92, mid(s.h), 1), 0]; } }],
    [2347, 2561, { lens: [38, 41], haze: .32, init(s) { s.h = heroU(s.a); s.x = pick(s, [-95, 95, -70, 70], x => this.pos(s, x)); }, pos(s, x) { return from(course(s.h - 130, mid(s.h)), x, 62); }, cam(s, e) { return [this.pos(s, s.x), mix(road(s.h + 340, mid(s.h), 0), road(s.h + 400, mid(s.h), 0), e), 0]; } }],
    [2561, 2850, { lens: [100, 100], init(s) { s.h = heroU(s.a); }, cam(s, e, t) { return [road(s.h - 44, mid(s.h) - 1.9, 2.3), road(heroU(t) + 160, mid(s.h), lerp(2.0, 2.4, e)), 0]; } }]
  ].map(([a, b, c], i) => ({ i, a: a / F, b: b / F, c }));
  /* 面ごとのカット割り。AD.stages の shots（部品を受けとって [始まりの秒, 終わりの秒, カット] のならびを返す）があれば使う */
  const own = {}, kit = { lerp, sm, clamp, from, course, road, main, mid, mix, heroU, heroD, inRoad, chase, incar, above,
    /* 秒 t に、道のり u・横 d のまわりにほかの車がいるか（カメラが車の中に入らないように） */
    near: (t, u, d) => [...R.snaps[at(t)].npc.values()].some(p => Math.abs(p[0] - u) < 9 && Math.abs(p[1] - d) < 2.4) };
  const shots = () => { const S = AD.stage; return !S.shots ? SHOTS : own[S.id] || (own[S.id] = S.shots(kit).map(([a, b, c], i) => ({ i, a, b, c }))); };
  Object.defineProperty(R, 'SHOTS', { get: shots }); R.END = 118.6;

  /* いまのカットの目・見る先・レンズ。車内は G の車の座標から作るので、向きだけ返す */
  R.camera = function (G) {
    const L = shots(), s = L.find(x => G.t < x.b) || L[L.length - 1];
    R.cut = s !== R.shot; if (R.cut) { R.shot = s; s.c.init && s.c.init(s); }
    let e = clamp((G.t - s.a) / (s.b - s.a), 0, 1); e = e * e * (3 - 2 * e) * .6 + e * .4;
    const o = { back: s.c.back, incar: s.c.incar, side: s.side, haze: s.c.haze || 1, fov: 2 * Math.atan(18 / lerp(...s.c.lens, e)) * 180 / Math.PI };
    if (!o.incar) { const [p, l, a] = s.c.cam(s, e, G.t), j = shake(G.t, a); o.eye = p.map((v, i) => v + j[i]); o.look = l.map((v, i) => v + j[i] * .5); }
    else o.shake = shake(G.t, .0022);
    return R.view = o;
  };
  /* 題字と暗転の濃さ（PVの後処理と同じ秒） */
  R.fade = t => ({ open: sm(3, 4.2, t) * (1 - sm(6.3, 7.5, t)), close: sm(113, 114.5, t) * (1 - sm(116.9, 117.9, t)), black: sm(114.6, 118, t) });
})();

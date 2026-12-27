/* ローポリ猫パラダイス — 子猫が生まれる場面（β0.4.0）
   桜の下の寝床（NP.level.nest）で、夕暮れ → 星空 → 星が 1 つずつ降りてきて子猫が生まれる → 朝。
   子猫そのもの（名前・模様・保存）は family.js が先に作ってある。ここは見せるだけなので、途中でとばしても何も失わない。
   場面の間は、主人公・相手・子猫の「見た目」だけを寝床へ動かし、終わったら元の場所へもどす。 */
(function () {
  const NP = window.NP, B = BABYLON, L = NP.level, N = L.nest;
  const X = NP.birth = { on: false, t: 0 };
  const T0 = 7.4, EACH = 3.4, END = 5.0;   // 星が降りはじめる時刻・1 匹ぶんの長さ・朝の長さ（秒）
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (v, a, b) => { const k = cl((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
  const pop = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);   // 少し大きくなってからおさまる
  const cs = Math.cos(N.yaw), sn = Math.sin(N.yaw);
  const at = (x, y, z) => new B.Vector3(N.x + x * cs + z * sn, N.y + y, N.z - x * sn + z * cs);   // 寝床から見た場所 → 島の場所（z が正面）
  const slots = { 1: [0.02], 2: [-0.17, 0.19], 3: [-0.30, 0.01, 0.32] };
  let S = null, pools = null, nest = null, lump = null, blooms = [], glows = [], lampGlow = null;

  /* 寝床は、ふだんから島に置いてある */
  X.build = function (P) {
    const W = NP.world;
    nest = NP.glb.mesh('nest', P.nest, W.scene, W.matStill); nest.position.set(N.x, N.y, N.z); nest.rotation.y = N.yaw; nest.receiveShadows = true;
    const b = W.makeBlob(0.8); b.position.set(N.x, N.y + 0.012, N.z); b.rotation.y = N.yaw; b.scaling.y = 0.8;
    lump = NP.glb.mesh('lump', P.lump, W.scene, W.matStill); lump.setEnabled(false);
    /* 朝に、寝床のまわりで咲く花 */
    [['tulip', 0], ['daisy', 2], ['poppy', 2], ['bell', 1], ['daisy', 0], ['tulip', 1], ['bell', 0], ['poppy', 1], ['daisy', 1], ['tulip', 2]].forEach(([k, c], i) => {
      const a = -0.5 + i / 9 * 4.2, r = 0.86 + (i * 37 % 10) * 0.028, root = new B.TransformNode('bloom', W.scene), col = B.Color3.FromHexString(['#FFD2DC', '#FFE9A6', '#FFFFFF'][c]);
      root.position = at(Math.cos(a) * r * 1.1, 0, Math.sin(a) * r * 0.95); root.rotation.y = i * 1.3;
      [k, k + '_p'].forEach(n => { const d = P[n]; let q = d; if (/_p$/.test(n)) { q = { pos: d.pos, idx: d.idx, col: new Uint8Array(d.col) }; for (let j = 0; j < q.col.length; j += 4) { q.col[j] *= col.r; q.col[j + 1] *= col.g; q.col[j + 2] *= col.b; } } const m = NP.glb.mesh('bloom_' + n, q, W.scene, W.matGrass); m.parent = root; });
      root.setEnabled(false); blooms.push(root);
    });
  };

  /* 光の粒・花びら：同じ板をくり返し置く（描く回数が増えない） */
  function makePools() {
    const sc = NP.world.scene, tex = (n, fn) => { const t = new B.DynamicTexture(n, 64, sc, true), g = t.getContext(); g.clearRect(0, 0, 64, 64); fn(g); t.update(); t.hasAlpha = true; return t; };
    const glow = c => tex('glowt', g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(' + c + ',.85)'); r.addColorStop(0.5, 'rgba(' + c + ',.22)'); r.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const mat = (n, t, add) => { const m = new B.StandardMaterial(n, sc); m.emissiveTexture = t; m.opacityTexture = t; m.diffuseColor = m.specularColor = B.Color3.Black(); m.disableLighting = true; m.fogEnabled = false; m.backFaceCulling = false; m.disableDepthWrite = true; if (add) m.alphaMode = B.Constants.ALPHA_ADD; return m; };
    const pool = (n, m, size, count, flat) => {
      const base = B.MeshBuilder.CreatePlane(n, { size }, sc); base.material = m; base.isPickable = false; base.setEnabled(false);
      const list = []; for (let i = 0; i < count; i++) { const q = base.createInstance(n + i); q.isPickable = false; q.alwaysSelectAsActiveMesh = true; if (!flat) q.billboardMode = 7; q.setEnabled(false); list.push(q); }
      return list;
    };
    const petal = tex('petalt', g => { g.fillStyle = '#FFC9DA'; g.beginPath(); g.moveTo(32, 60); g.bezierCurveTo(2, 40, 8, 8, 28, 6); g.lineTo(32, 14); g.lineTo(36, 6); g.bezierCurveTo(56, 8, 62, 40, 32, 60); g.fill(); });
    const gm = mat('goldm', glow('255,214,120'), true);
    const wm = mat('warmm', glow('255,190,96'), true); wm.depthFunction = B.Constants.ALWAYS; wm.alpha = 0.5;   // 広い光は、地面で切れないように重ねる
    pools = { gold: pool('gold', gm, 0.1, 74), petal: pool('petal', mat('petalm', petal), 0.09, 30, true) };
    for (let i = 0; i < 2; i++) { const m = B.MeshBuilder.CreatePlane('warm', { size: 1 }, sc); m.material = wm; m.billboardMode = 7; m.isPickable = false; m.setEnabled(false); glows.push(m); }
    lampGlow = B.MeshBuilder.CreatePlane('lampg', { size: 0.9 }, sc); lampGlow.material = wm; lampGlow.billboardMode = 7; lampGlow.isPickable = false; lampGlow.setEnabled(false);
  }
  const put = (m, v, s) => { if (s <= 0.001) { if (m.isEnabled()) m.setEnabled(false); return; } if (!m.isEnabled()) m.setEnabled(true); m.position.copyFrom(v); m.scaling.setAll(s); };

  /* d = { c 相手, res 相手の番号, kids 生まれた子（family の kids の要素） } */
  X.start = function (d) {
    if (!pools) makePools();
    const W = NP.world;
    S = { d, n: d.kids.length, mate: W.cats[d.res], look: NP.family.kids.filter(k => d.kids.indexOf(k) < 0 && NP.family.isKid(k)).slice(0, 3), cap: '', seen: -1 };
    S.others = W.cats.filter((c, i) => i !== d.res && Math.hypot(L.cats[i].x - N.x, L.cats[i].z - N.z) < 2);
    S.finale = T0 + EACH * S.n; X.t = 0; X.on = true; X.done = false; NP.menu = true;
    d.kids.forEach(k => { k.cat.show(true); k.cat.root.scaling.setAll(0.001); k.blob.setEnabled(false); });
    S.mate.show(true); S.mate.blob.setEnabled(false);
    NP.family.kids.forEach(k => { if (S.look.indexOf(k) < 0 && d.kids.indexOf(k) < 0 && Math.hypot(k.b.x - N.x, k.b.z - N.z) < 3) k.cat.show(false); });
    document.body.classList.add('cine'); X.update(0);
  };
  X.skip = function () { if (X.on && !X.done) { X.t = Math.max(X.t, S.finale + END); X.update(0); } };

  const caption = (a, b) => { if (S.cap === a + b) return; S.cap = a + b; NP.ui.caption(a, b); };
  const pose = (cat, v, yaw, s) => { cat.root.position.copyFrom(v); cat.root.rotation.y = N.yaw + yaw; if (s !== undefined) cat.root.scaling.setAll(s); };

  X.update = function (dt) {
    if (!X.on) return; NP.family.heartStep(dt);
    const W = NP.world, t = X.t += dt, n = S.n, cat = W.cat, F = S.finale, day = sm(t, F, F + 3.2);
    /* 空：夕暮れ → 夜 → 朝 */
    const night = sm(t, 1.6, 5.2) * (1 - day), dusk = t < F ? 1 - sm(t, 2.6, 5.4) : sm(t, F, F + 1.4) * (1 - sm(t, F + 2.0, F + 4.4)) * 0.8;
    W.mood(night, dusk);
    /* 主人公：歩いてきて、寝床の横にすわる */
    const wk = sm(t, 0.2, 2.6), a = at(mix(1.75, 0.80, wk), 0, mix(1.15, 0.34, wk)); pose(cat, a, mix(-2.2, -1.95, wk), 1);
    const now = t < T0 ? -1 : Math.min(n - 1, Math.floor((t - T0) / EACH)), u = now < 0 ? 0 : t - T0 - now * EACH;   // now 匹目の、はじまってからの時間
    if (t < 2.5) cat.play('Walk', 1.1); else if (t > F + 1 && t < F + 2.6) cat.play('Meow', 1); else cat.play('Sit', 1);
    W.blob.setEnabled(true); W.blob.position.set(a.x, N.y + 0.014, a.z); W.blob.scaling.set(1, 1.35, 1); W.blob.rotation.y = cat.root.rotation.y;
    /* 相手：寝床の奥でまるくなり、生まれた子に顔をよせる */
    pose(S.mate, at(-0.02, 0.165, -0.12), t > T0 + 1.8 || t >= F ? 0.35 : 1.15, 1);
    S.mate.play(t < T0 ? (t < 4 ? 'Loaf' : 'Sleep') : t < F ? (u > 1.9 && u < 2.9 ? 'Groom' : 'Loaf') : 'Loaf', 1);
    /* 先に生まれた兄弟は、反対がわで見ている */
    S.look.forEach((k, i) => { const v = at(-0.92 - i * 0.06, 0, 0.62 - i * 0.42); k.cat.show(true); pose(k.cat, v, 1.9 + i * 0.1, k.s); k.cat.play(t > F ? 'PosePlayful' : 'Sit', 1); k.blob.setEnabled(true); k.blob.position.set(v.x, N.y + 0.014, v.z); });

    /* 1 匹ずつ：星が降りる(0〜1.1) → 毛布がふくらんで、もぞもぞ(1.0〜1.9) → 顔を出す(1.9〜) → 鳴く */
    const xs = slots[n]; let g = 0; const gold = pools.gold, used = 44; let star = null, burst = 0;
    S.d.kids.forEach((k, i) => {
      const v = t - T0 - i * EACH, s = 0.46 * pop((v - 1.9) / 0.55), base = at(xs[i], 0.145, 0.17);
      if (v >= 0 && v < 1.15 && t < F) star = [null, v / 1.1, i];
      if (v >= 1.05 && v < 2.1 && t < F) { burst = v - 1.05; S.burst = base; }
      if (v > 1.0 && v < 2.3 && t < F) {
        const q = sm(v, 1.0, 1.25) * (1 - sm(v, 1.9, 2.25)); lump.setEnabled(q > 0.01); lump.position.copyFrom(base); lump.position.x += Math.sin(v * 21) * 0.012 * q; lump.rotation.set(Math.sin(v * 17) * 0.10, N.yaw + Math.sin(v * 13) * 0.25, Math.cos(v * 19) * 0.12); lump.scaling.set(q * (1 + Math.sin(v * 15) * 0.07), q * (1 + Math.cos(v * 18) * 0.12), q);
      }
      pose(k.cat, base, xs[i] * -0.9 + Math.sin(i * 2.1) * 0.25, Math.max(0.001, t >= F ? 0.46 : s)); k.cat.head(1.48);
      k.cat.play(v < 2.25 ? 'Loaf' : v < 3.25 ? 'Meow' : i % 2 ? 'Loaf' : 'Sit', 1);
      if (v > 2.05 && i > S.seen) { S.seen = i; NP.family.hearts(base.x, base.y + 0.28, base.z); NP.family.hearts(base.x, base.y + 0.34, base.z); }
    });
    if (now < 0 || u < 0.9 || u > 2.35 || t >= F) lump.setEnabled(false);

    /* 光：ほたる・寝床に集まる粒・流れる星と尾・はじける光 */
    const v = B.TmpVectors.Vector3[8];
    for (let i = 0; i < 18; i++) { const q = i * 2.399, r = 1.2 + (i % 6) * 0.42; v.copyFrom(at(Math.cos(q + t * 0.09) * r, 0.35 + (i % 5) * 0.24 + Math.sin(t * 0.8 + i) * 0.14, Math.sin(q + t * 0.07) * r * 0.8 - 0.5)); put(gold[g++], v, night * Math.max(0, 0.35 + 0.75 * Math.sin(t * 1.7 + i * 1.9))); }
    for (let i = 0; i < 26; i++) {   // 夜になると、まわりから寝床へ、うずを巻いて集まる
      const q = ((t * 0.42 + i / 26) % 1), on = sm(t, 4.6, 5.6) * (1 - sm(t, T0 + 0.1, T0 + 0.9)), r = 1.9 * (1 - q), ang = i * 2.4 + q * 5; v.copyFrom(at(Math.cos(ang) * r, 0.18 + (1 - q) * 1.0, Math.sin(ang) * r * 0.8)); put(gold[g++], v, on * Math.sin(q * 3.1416) * 0.9);
    }
    for (let i = 0; i < 14; i++) {   // 星の頭と尾
      if (!star) { put(gold[used + i], v, 0); continue; }
      const q = cl(star[1] - i * 0.026, 0, 1), e = Math.pow(q, 1.5), k = star[2]; v.copyFrom(at(mix([-1.1, 1.7, 0.3][k], xs[k], e), mix(2.15, 0.2, e), mix(-3.0, 0.17, e))); put(gold[used + i], v, (i ? 1.5 * (1 - i / 14) : 4.6) * sm(star[1], 0, 0.12));
    }
    for (let i = 0; i < 16; i++) { const m = gold[used + 14 + i]; if (!burst) { put(m, v, 0); continue; } const q = burst / 1.05, ang = i / 16 * 6.283, r = 0.1 + 0.75 * (1 - Math.pow(1 - q, 3)); v.set(S.burst.x + Math.cos(ang) * r, S.burst.y + 0.1 + (i % 4) * 0.09 * q + q * 0.45 - q * q * 0.35, S.burst.z + Math.sin(ang) * r); put(m, v, 1.7 * (1 - q)); }
    /* 寝床のあたたかい光：とくん、とくん、と脈をうつ */
    const beat = Math.pow(Math.max(0, Math.sin(t * 3.6)), 6) * 0.35 + Math.pow(Math.max(0, Math.sin(t * 3.6 - 0.75)), 6) * 0.22, warm = night * (0.55 + sm(t, 4.6, 6) * (0.35 + beat));
    put(glows[0], at(0, 0.24, 0.05), warm * 1.9); put(glows[1], S.burst || at(0, 0.2, 0.1), burst ? 2.3 * Math.sin(Math.min(1, burst / 0.5) * 3.1416) : 0);
    put(lampGlow, at(-0.80, 0.12, 0.10), night * (0.9 + 0.06 * Math.sin(t * 9))); NP.cat.warm(night * 0.17 + (burst ? 0.12 * Math.max(0, 1 - burst) : 0));

    /* 朝：花がひらき、桜の花びらが舞う */
    blooms.forEach((b, i) => { const q = pop((t - F - 0.9 - i * 0.16) / 0.7); b.setEnabled(q > 0.01); b.scaling.setAll(Math.max(0.01, q * 1.15)); });
    pools.petal.forEach((m, i) => { const on = sm(t, F + 0.4, F + 1.6) * 0.75 + 0.25, q = (t * (0.13 + (i % 5) * 0.012) + i * 0.377) % 1; v.copyFrom(at(-2.4 + (i * 0.618 % 1) * 4.6 + Math.sin(t * 0.9 + i) * 0.22 + q * 0.8, 2.5 * (1 - q) + 0.02, -1.3 + (i * 0.367 % 1) * 2.6)); m.rotation.set(t * 1.6 + i, t * 1.1 + i * 2, i); put(m, v, (i % 4 === 0 || t > F ? 1 : 0) * on * Math.min(1, q * 8, (1 - q) * 8)); });

    /* カメラ：桜と海が見える高い所 → 寝床のそば → 1 匹ずつ → ひいて家族ぜんぶ */
    const c = W.camera, k1 = sm(t, 0.4, 5.4), k2 = sm(t, T0 - 1.0, T0 + 1.1), k3 = sm(t, F + 0.2, F + 4.2), fx = now < 0 ? 0 : mix(now ? xs[now - 1] : 0, xs[now], sm(u, 0, 0.9));
    const px = mix(mix(mix(2.6, 0.75, k1), 0.22 + fx * 0.6, k2), 0.95, k3) + Math.sin(t * 0.25) * 0.05, py = mix(mix(mix(2.5, 0.95, k1), 0.62, k2), 1.02, k3), pz = mix(mix(mix(5.0, 2.5, k1), 1.34, k2), 2.75, k3);
    const tall = c.getEngine().getAspectRatio(c) < 1.5 ? 1.25 : 1;
    c.fov = 0.8; c.position.copyFrom(at(px * tall, py, pz * tall)); const up = now < 0 || t >= F ? 0 : 0.62 * sm(u, 0, 0.3) * (1 - sm(u, 0.45, 1.15)), side = 0.85 * sm(t, F + 2.6, F + END);   // 星が降るときは空を見上げ、朝は家族を左によせて右にカードを出す
    const low = 0.13 * (1 - k3) + 0.10 * k3; c.setTarget(at(mix(mix(mix(-0.5, 0, k1), fx * 0.75, k2), 0, k3) - side, mix(mix(mix(1.15, 0.66, k1), 0.24 + up, k2), 0.36, k3) - low, 0));

    /* ことば */
    if (t < 3.8) caption(S.d.c.n + 'と いっしょに', '桜の木の下の、ちいさな寝床'); else if (t < T0) caption('しずかな夜', 'とくん、とくん…');
    else if (t < F) { const d = S.d.kids[now].d; if (u < 1.9) caption('星が ひとつ', 'おりてきた'); else caption(d.n, (n > 1 ? (now + 1) + 'ひきめ・' : '') + NP.COATS[d.skin][0] + '　「みゃあ」'); }
    else if (t < F + END) caption('おはよう', 'あたらしい家族が ' + n + 'ひき ふえたよ');
    if (t >= F + END && !X.done) { X.done = true; caption('', ''); NP.ui.birthCard(S.d); }
  };

  /* 「よろしくね」を押したあと：元の場所へもどす（画面が暗い間に呼ぶ） */
  X.end = function () {
    if (!X.on) return; const W = NP.world, c = L.cats[S.d.res], w = S.mate;
    X.on = false; W.mood(0, 0); NP.cat.warm(0); W.camera.fov = 0.95;
    w.root.position.set(c.x, c.y, c.z); w.awake = 4; w.blob.setEnabled(true); W.cat.root.scaling.setAll(1);
    pools.gold.concat(pools.petal, glows, [lampGlow, lump], blooms).forEach(m => m.setEnabled(false));
    NP.family.kids.forEach(k => k.cat.show(true)); NP.family.settle();
    document.body.classList.remove('cine'); NP.ui.caption('', ''); S = null; NP.menu = false; NP.game.snapCamera();
  };
})();

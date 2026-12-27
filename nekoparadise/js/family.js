/* ローポリ猫パラダイス — なかよし・子猫・家族（β0.3.0）
   島に住む猫（NP.level.cats）に 3 回すりすりすると仲よしになり、家族になると子猫が生まれる。
   子猫は主人公についてきて、GROW 秒でおとなになり、島で暮らす。ルール（計算）は DOM を使わない。画面の表示は ui.js。 */
(function () {
  const NP = window.NP, B = BABYLON, T = NP.T, L = NP.level, C = NP.COATS;
  const F = NP.family = { love: {}, rest: {}, kids: [], act: null, near: null, nextId: 1, MAX: 20, GROW: 300, REST: 180, onEvent: null };
  const LOVE = 3, REACH = 1.0, KID = 0.42;
  const rnd = a => a[(Math.random() * a.length) | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const turnTo = (yaw, to, k) => { const d = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)); return yaw + clamp(d, -k, k); };
  const say = (t, d) => F.onEvent && F.onEvent(t, d);

  /* ---------- 模様の受けつぎ：主人公（茶トラ）ゆずり・相手ゆずり・まざった模様 ---------- */
  const MIX = {
    calico: ['chashiro', 'sabi'], kijitora: ['kijishiro', 'sabi'], hachiware: ['chashiro', 'sabi'], white: ['cream', 'chashiro'],
    gray: ['cream', 'sabashiro'], sabashiro: ['chashiro', 'kijishiro'], black: ['sabi', 'kijitora'],
    siam: ['redpoint', 'cream'], ushi: ['chashiro', 'calico'], bengal: ['kijitora', 'sabi'], silver: ['sabashiro', 'cream'], abi: ['kijitora', 'chashiro'], usumike: ['cream', 'calico'], choco: ['sabi', 'redpoint']
  };
  F.coatOf = function (mate, r) { return r < 0.3 ? 'orange' : r < 0.6 ? mate : MIX[mate][r < 0.82 ? 0 : 1]; };
  const NAMES = 'こむぎ きなこ あずき もち だいず ごま ゆず くるみ まめ おはぎ しらたま みかん くり そら はな ちゃちゃ むぎ ぽんず わらび あんず すだち よもぎ ひなた つむぎ'.split(' ');
  const newName = () => { const used = F.kids.map(k => k.d.n), a = NAMES.filter(n => used.indexOf(n) < 0); return rnd(a.length ? a : NAMES); };

  F.isKid = k => k.d.age < F.GROW;
  F.size = age => { const k = clamp(age / F.GROW, 0, 1); return KID + (1 - KID) * k; };
  F.count = () => F.kids.length;
  F.mateState = s => (F.love[s] || 0) < LOVE ? 'love' : F.rest[s] > 0 ? 'rest' : 'ready';

  /* ---------- 子猫 1 匹：d は保存するもの、b は体（主人公と同じ物理）、cat は見た目 ---------- */
  function add(d, x, y, z) {
    const b = NP.newPlayer(); b.x = x; b.y = y; b.z = z; b.yaw = d.yaw || 0; b.safe = { x, y, z };
    const cat = NP.cat.create(d.skin, d.eye), k = { d, b, cat, blob: NP.world.makeBlob(0.33), stuck: 0, wait: Math.random() * 4, goal: null, slot: d.id * 2.4, still: Math.random() * 20, far: false };
    F.kids.push(k); place(k); return k;
  }
  function place(k) {
    const s = F.size(k.d.age), b = k.b; k.s = s;
    k.cat.root.position.set(b.x, b.y, b.z); k.cat.root.rotation.y = b.yaw; k.cat.root.scaling.setAll(s); k.cat.head(1 + 0.52 * (1 - s) / (1 - KID));   // 子猫は頭が大きい
    k.blob.position.set(b.x, b.y + 0.006 + 0.008 * s, b.z); k.blob.rotation.y = b.yaw; k.blob.scaling.set(s, s * 1.3, s); k.blob.setEnabled(b.grounded && !k.far);
  }
  function remove(k) { k.cat.dispose(); k.blob.dispose(); F.kids.splice(F.kids.indexOf(k), 1); }

  /* 地面のあいている所（小屋や岩の中・道ばたの海ではない所）を、(x, z) の近くでさがす */
  F.spot = function (x, z, r) {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 6.283, q = r * (0.35 + 0.65 * Math.random()) + i * 0.1, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
      if (NP.H(px, pz) > -0.12 && Math.hypot(px, pz) < 19 && !L.cols.some(c => px > c.x0 - 0.4 && px < c.x1 + 0.4 && pz > c.z0 - 0.4 && pz < c.z1 + 0.4)) return { x: px, z: pz };
    }
    return { x: L.spawn.x, z: L.spawn.z };
  };

  /* ---------- 保存 ---------- */
  F.dump = () => ({
    love: Object.assign({}, F.love), rest: Object.keys(F.rest).reduce((o, k) => { if (F.rest[k] > 0) o[k] = Math.round(F.rest[k]); return o; }, {}),
    kids: F.kids.map(k => ({ id: k.d.id, n: k.d.n, skin: k.d.skin, eye: k.d.eye, pa: k.d.pa, age: Math.round(Math.min(k.d.age, F.GROW)), x: +k.d.x.toFixed(1), z: +k.d.z.toFixed(1) })), next: F.nextId
  });
  /* 読めない値は捨てて、読める分だけ使う */
  F.clean = function (o) {
    const r = { love: {}, rest: {}, kids: [], next: 1 }; if (!o || typeof o !== 'object') return r;
    L.cats.forEach(c => { const a = o.love && o.love[c.skin], b = o.rest && o.rest[c.skin]; if (a > 0) r.love[c.skin] = Math.min(LOVE, a | 0); if (b > 0) r.rest[c.skin] = Math.min(F.REST, +b); });
    (Array.isArray(o.kids) ? o.kids : []).forEach(k => {
      if (!k || r.kids.length >= F.MAX || !C[k.skin] || !Number.isFinite(k.age) || !Number.isFinite(k.x) || !Number.isFinite(k.z)) return;
      r.kids.push({ id: r.kids.length + 1, n: String(k.n || 'ねこ').slice(0, 8), skin: k.skin, eye: /^(gold|green|blue)$/.test(k.eye) ? k.eye : 'gold', pa: C[k.pa] ? k.pa : 'calico', age: clamp(k.age, 0, F.GROW), x: k.x, z: k.z });
    });
    r.next = r.kids.length + 1; return r;
  };
  F.restore = function (o) {
    const r = F.clean(o); while (F.kids.length) remove(F.kids[0]);
    F.love = r.love; F.rest = r.rest; F.nextId = r.next; F.act = F.near = null;
    const s = L.spawn;
    r.kids.forEach(d => { const kid = d.age < F.GROW, q = kid ? F.spot(s.x, s.z, 1.6) : F.spot(d.x, d.z, 0.6); if (!kid) { d.x = q.x; d.z = q.z; } add(d, q.x, NP.H(q.x, q.z), q.z); });
  };

  /* ---------- ふれあい ---------- */
  /* いま、すりすりできる相手。住んでいる猫を先に見る。子猫は、向いている方にいるときだけ（ついてくる子で「座る」が押せなくならないように） */
  function findNear() {
    const p = NP.game.p; if (!p.grounded || p.sit || F.act) return null;
    let best = null, bd = REACH;
    L.cats.forEach((c, i) => { const d = Math.hypot(c.x - p.x, c.z - p.z); if (Math.abs(c.y - p.y) < 0.25 && d < bd) { bd = d; best = { res: i, c, x: c.x, y: c.y, z: c.z }; } });
    if (best) return best;
    bd = 0.75;
    F.kids.forEach(k => {
      const dx = k.b.x - p.x, dz = k.b.z - p.z, d = Math.hypot(dx, dz);
      if (Math.abs(k.b.y - p.y) < 0.25 && d < bd && (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / (d || 1) > 0.75) { bd = d; best = { k, x: k.b.x, y: k.b.y, z: k.b.z }; }
    });
    return best;
  }
  F.label = function () {
    const n = F.near; if (!n) return null;
    return n.k ? 'なでる' : F.mateState(n.c.skin) === 'ready' ? '家族に' : 'すりすり';
  };
  F.doAct = function () {
    if (F.act) return true;
    const n = F.near = findNear(); if (!n) return false;
    const p = NP.game.p, st = n.k ? 'kid' : F.mateState(n.c.skin); p.vx = p.vz = 0; p.jumpBuf = 0;
    if (st === 'ready' && F.kids.length >= F.MAX) { say('full'); return true; }
    F.act = { n, kind: st === 'ready' ? 'family' : 'rub', t: 0, len: st === 'ready' ? 3.4 : 1.7, heart: 0.35, done: false };
    return true;
  };
  function finish(a) {
    const p = NP.game.p;
    if (a.n.k) { const k = a.n.k; if (F.isKid(k)) k.d.age = Math.min(F.GROW, k.d.age + 8); k.wait = 2; return; }
    const s = a.n.c.skin;
    if (a.kind === 'rub') {
      const v = F.love[s] || 0;
      if (v < LOVE) { F.love[s] = v + 1; say(v + 1 === LOVE ? 'friend' : 'love', { c: a.n.c, v: v + 1 }); }
      return;
    }
    const r = Math.random(), n = Math.min(F.MAX - F.kids.length, r < 0.35 ? 1 : r < 0.8 ? 2 : 3), born = [];
    F.rest[s] = F.REST;
    for (let i = 0; i < n; i++) {
      const g = i / n * 6.283 + p.yaw + 0.8, d = { id: F.nextId++, n: newName(), skin: F.coatOf(s, Math.random()), eye: rnd([NP.cat.EYES.orange, NP.cat.EYES[s]]), pa: s, age: 0, x: p.x, z: p.z, yaw: g + 3.14 };
      const mx = (p.x + a.n.x) / 2, mz = (p.z + a.n.z) / 2; born.push(add(d, mx + Math.sin(g) * 0.3, p.y + 0.05, mz + Math.cos(g) * 0.3)); born[i].wait = 2.5;
    }
    say('birth', { c: a.n.c, res: a.n.res, kids: born });
  }
  F.sendOff = function (id) { const k = F.kids.find(q => q.d.id === id); if (!k || F.isKid(k)) return false; const n = k.d.n; remove(k); say('off', { n }); return true; };

  /* ---------- ハート（使いまわす板） ---------- */
  let pool = null;
  function hearts(x, y, z) {
    if (!pool) {
      const t = new B.DynamicTexture('heartt', 64, NP.world.scene, true), g = t.getContext(); g.clearRect(0, 0, 64, 64); g.fillStyle = '#F26D85'; g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(-8, 28, 10, 2, 32, 20); g.bezierCurveTo(54, 2, 72, 28, 32, 56); g.stroke(); g.fill(); t.update(); t.hasAlpha = true;
      const m = new B.StandardMaterial('heartm', NP.world.scene); m.diffuseTexture = t; m.emissiveColor = B.Color3.White(); m.disableLighting = true; m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = false; m.fogEnabled = false; m.specularColor = B.Color3.Black();
      pool = []; for (let i = 0; i < 14; i++) { const h = B.MeshBuilder.CreatePlane('heart', { size: 0.13 }, NP.world.scene); h.material = m; h.billboardMode = 7; h.isPickable = false; h.setEnabled(false); pool.push({ m: h, t: 9 }); }
    }
    const h = pool.reduce((a, b) => b.t > a.t ? b : a); h.t = 0; h.x = x + (Math.random() - 0.5) * 0.3; h.y = y; h.z = z + (Math.random() - 0.5) * 0.3; h.m.setEnabled(true);
  }
  F.hearts = hearts;
  function heartStep(dt) { if (pool) pool.forEach(h => { if (h.t > 1.3) return; h.t += dt; if (h.t > 1.3) { h.m.setEnabled(false); return; } const k = h.t / 1.3; h.m.position.set(h.x + Math.sin(h.t * 5 + h.x * 9) * 0.04, h.y + k * 0.55, h.z); h.m.scaling.setAll(Math.min(1, k * 6) * (1 - Math.max(0, k - 0.6) * 2.2)); }); }
  F.heartStep = heartStep;
  F.settle = () => F.kids.forEach(place);   // 見た目を、体のある所へもどす

  /* ---------- 毎フレーム ---------- */
  /* 主人公の動きを止めて、すりすりの動きにする（player.js が使う）。返すのは動きの名前 */
  F.playerAnim = () => F.act ? (F.act.kind === 'family' ? 'Nose' : 'Rub') : null;

  function resident(i, dt) {   // 住んでいる猫：ふれあっている間と、そのあと少しだけ、こちらを向く
    const c = L.cats[i], w = NP.world.cats[i]; if (!w) return;
    const cam = NP.world.camera.position; w.show(Math.hypot(c.x - cam.x, c.z - cam.z) < 34);   // 遠くの猫は描かない
    const a = F.act && F.act.n.res === i ? F.act : null, p = NP.game.p; w.awake = a ? 5 : Math.max(0, (w.awake || 0) - dt);
    const yaw = w.awake > 0 ? Math.atan2(p.x - c.x, p.z - c.z) : c.yaw;
    if (w.awake > 0 || w.moved) { w.root.rotation.y = turnTo(w.root.rotation.y, yaw, dt * 4); w.moved = w.awake > 0 || Math.abs(Math.sin((w.root.rotation.y - yaw) / 2)) > 0.01; }
    if (a) w.play(a.kind === 'family' ? 'Nose' : a.t < 0.9 ? 'Sit' : 'Nose', 1); else if (w.awake > 0) w.play('Sit', 1); else if (w.cur !== c.anim) w.play(c.anim, 0.9);
  }

  function stepKid(k, dt) {
    const p = NP.game.p, b = k.b, d = k.d, kid = F.isKid(k), dist = Math.hypot(p.x - b.x, p.z - b.z);
    if (kid) {
      d.age += dt;
      if (d.age >= F.GROW) { d.age = F.GROW; const q = F.spot(b.x, b.z, 2); d.x = q.x; d.z = q.z; hearts(b.x, b.y + 0.4, b.z); say('grown', { n: d.n }); }
    }
    k.far = Math.hypot(b.x - NP.world.camera.position.x, b.z - NP.world.camera.position.z) > 34; k.cat.show(!k.far);
    if (k.far && !kid) return;
    let tx, tz, run = false, stop = 0.25;
    if (F.act && F.act.n.k === k) { b.yaw = turnTo(b.yaw, Math.atan2(p.x - b.x, p.z - b.z), dt * 5); tx = b.x; tz = b.z; }
    else if (kid) {   // 主人公の後ろに、横にならばず少しずつずれてついてくる。近ければ、その場でのんびりする
      const a = p.yaw + 3.1416 + Math.sin(k.slot * 3.1) * 0.9, r = 0.75 + (k.slot % 1) * 0.5; tx = p.x + Math.sin(a) * r; tz = p.z + Math.cos(a) * r;
      if (dist < 1.5 && p.speed < 0.3) { tx = b.x; tz = b.z; }
      run = dist > 2.4; stop = 0.3;
      if (p.y > b.y + 1.2 && dist < 3) { tx = b.x; tz = b.z; }   // 高い所へ登ったら、下で待つ
      k.stuck = dist > 3.5 && b.speed < 0.4 ? k.stuck + dt : 0;
      if ((dist > 13 || k.stuck > 2.5) && p.grounded && p.support === 'ground' && p.groundT > 0.3) {   // はぐれた子は、カメラの後ろから追いつく
        const y = NP.game.cam.yaw; let q = null; for (let i = 0; i < 12 && !q; i++) { const e = y + 3.1416 + (Math.random() - 0.5) * 1.2, g = 3.8 + Math.random() * 1.5, x = p.x + Math.sin(e) * g, z = p.z + Math.cos(e) * g; if (NP.H(x, z) > -0.3 && !L.cols.some(c => x > c.x0 - 0.3 && x < c.x1 + 0.3 && z > c.z0 - 0.3 && z < c.z1 + 0.3)) q = { x, z }; }
        if (q) { b.x = q.x; b.z = q.z; b.y = NP.H(q.x, q.z); b.vx = b.vy = b.vz = 0; b.safe = { x: b.x, y: b.y, z: b.z }; k.stuck = 0; }
      }
    } else {   // おとな：住みかのまわりを、ときどき歩く
      k.wait -= dt;
      if (k.wait <= 0) { if (k.goal) { k.goal = null; k.wait = 6 + Math.random() * 14; } else { k.goal = F.spot(d.x, d.z, 2.2); k.wait = 7; } }
      tx = k.goal ? k.goal.x : b.x; tz = k.goal ? k.goal.z : b.z;
      if (k.goal && Math.hypot(tx - b.x, tz - b.z) < 0.3) { k.goal = null; k.wait = 6 + Math.random() * 14; }
    }
    let dx = tx - b.x, dz = tz - b.z; const m = Math.hypot(dx, dz), go = m > stop && !(kid && k.wait > 0 && (k.wait -= dt) > 0);
    NP.step(b, go ? { x: dx / m, z: dz / m, run } : { x: 0, z: 0, run: false }, dt);
    F.kids.forEach(o => { if (o === k || Math.abs(o.b.y - b.y) > 0.3) return; const ex = b.x - o.b.x, ez = b.z - o.b.z, e = Math.hypot(ex, ez), w = 0.3 * (k.s + o.s) / 1.2; if (e < w && e > 1e-4) { b.x += ex / e * (w - e) * 0.3; b.z += ez / e * (w - e) * 0.3; } });
    /* 見た目：動いていないときは、すわる・じゃれる・まるくなる */
    if (F.act && F.act.n.k === k) k.cat.play('Nose', 1);
    else if (go || b.speed > 0.15 || !b.grounded) { k.still = k.d.id * 3 % 17; k.cat.update(dt, { speed: b.speed / Math.max(0.6, k.s), grounded: b.grounded, vy: b.vy, sit: false, landT: b.landT }); }
    else { k.still += dt; const s = k.still % 26; k.cat.play(kid ? (s < 6 ? 'Sit' : s < 11 ? 'PosePlayful' : s < 13 ? 'Paw' : s < 19 ? 'Sit' : 'Groom') : (s < 9 ? 'Sit' : s < 14 ? 'Groom' : s < 22 ? 'Loaf' : 'Idle'), 1); }
  }

  F.update = function (dt) {
    const p = NP.game.p, a = F.act;
    Object.keys(F.rest).forEach(s => { if (F.rest[s] > 0) { F.rest[s] -= dt; if (F.rest[s] <= 0) { F.rest[s] = 0; say('rested', { c: L.cats.find(c => c.skin === s) }); } } });
    if (a) {
      a.t += dt; const tx = a.n.k ? a.n.k.b.x : a.n.x, tz = a.n.k ? a.n.k.b.z : a.n.z;
      p.yaw = turnTo(p.yaw, Math.atan2(tx - p.x, tz - p.z), dt * 7);
      a.heart -= dt; if (a.heart <= 0) { a.heart = a.kind === 'family' ? 0.16 : 0.42; hearts((p.x + tx) / 2, p.y + 0.42, (p.z + tz) / 2); }
      if (a.kind === 'family' && !a.fade && a.t > 2.6) { a.fade = true; say('fade'); }
      if (a.t >= a.len) { F.act = null; finish(a); }
    }
    L.cats.forEach((c, i) => resident(i, dt));
    F.kids.slice().forEach(k => { stepKid(k, dt); place(k); });
    heartStep(dt);
    F.near = findNear();
  };
})();

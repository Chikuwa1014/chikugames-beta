/* アケボノドライブ：夜の高速道路を走って夜明けを目指す。
   描画は Babylon.js。道・空・街は毎回その場で作り、車だけ assets/*.glb（アケボノハイウェイの車を軽くしたもの）を読む。 */
(function () {
  const AD = window.AD, T = AD.T, B = BABYLON;
  const { Color3, Color4, Vector3 } = B;
  const G = AD.game = { s: 0, d: 0, v: 0, lat: 0, yaw: 0, hits: 0, near: 0, npcs: [], playing: false, done: false, inv: 0, t: 0, shake: 0 };
  const KINDS = {   // 長さ・幅（m）
    sedan: { len: 4.86, wid: 1.9 }, hatch: { len: 4.12, wid: 1.88 }, van: { len: 4.69, wid: 1.97 },
    truck: { len: 8.59, wid: 2.85 }, trailer: { len: 15.59, wid: 3.0 }
  };
  const FRONT_FLIP = true;      // GLB の前が +z でなければ true
  let engine, scene, cam, glow, hero, heroWheels = [], envMats = [], lampMats = [], sky, skyTex, sun, sunMat, hemi, spot, noteBox;
  let containers = {}, skyP = -1;
  const keys = {}, touch = { L: 0, R: 0, B: 0, A: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, u) => a + (b - a) * u;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 時間帯（進み具合 p=0〜1。夜 → 明け方 → 朝） ---------- */
  const C = (r, g, b) => new Color3(r, g, b);
  const KF = [
    { p: 0.00, top: C(.008, .012, .04), hor: C(.03, .045, .11), env: C(.07, .09, .17), lamp: 1, sun: 0 },
    { p: 0.45, top: C(.02, .03, .1), hor: C(.07, .08, .2), env: C(.09, .11, .22), lamp: 1, sun: 0 },
    { p: 0.70, top: C(.12, .18, .4), hor: C(.75, .38, .35), env: C(.35, .3, .4), lamp: .6, sun: .3 },
    { p: 0.88, top: C(.3, .45, .75), hor: C(1, .62, .38), env: C(.75, .62, .55), lamp: .15, sun: .8 },
    { p: 1.00, top: C(.5, .68, .9), hor: C(1, .84, .62), env: C(1, .92, .8), lamp: 0, sun: 1 }
  ];
  function look(p) {
    p = clamp(p, 0, 1);
    let i = 0; while (i < KF.length - 2 && p > KF[i + 1].p) i++;
    const a = KF[i], b = KF[i + 1], u = clamp((p - a.p) / (b.p - a.p), 0, 1);
    const m = (k) => Color3.Lerp(a[k], b[k], u);
    return { top: m('top'), hor: m('hor'), env: m('env'), lamp: lerp(a.lamp, b.lamp, u), sun: lerp(a.sun, b.sun, u) };
  }

  function envMat(name, base, o) {
    const m = new B.StandardMaterial(name, scene);
    m.disableLighting = true; m.specularColor = Color3.Black(); m.backFaceCulling = false;
    if (o && o.vc) { m.useVertexColors = true; base = Color3.White(); }
    m._base = base; m.emissiveColor = base.clone();
    if (o && o.add) { m.alphaMode = B.Engine.ALPHA_ADD; m.disableDepthWrite = true; m.needDepthPrePass = false; m._lamp = true; lampMats.push(m); }
    else envMats.push(m);
    return m;
  }
  function noGlow(m) { glow.addExcludedMesh(m); return m; }
  function paintMat(m, k) { m.emissiveColor.set(m._base.r * k.r, m._base.g * k.g, m._base.b * k.b); }

  /* ---------- 帯（道・地面・壁）を作る ---------- */
  function ribbon(name, d0, d1, y, colorFn, step, y1) {
    const pos = [], col = [], idx = [], n = Math.floor((T.LEN + 160) / T.STEP / step);
    const tmp = {};
    for (let i = 0; i <= n; i++) {
      const s = i * step * T.STEP - 20;
      for (let k = 0; k < 2; k++) {
        const d = k ? d1 : d0, w = AD.world(s, d, tmp);
        pos.push(w.x, (y1 !== undefined && k) ? y1 : y, w.z);
        const c = colorFn(s, d, k); col.push(c[0], c[1], c[2], c[3] === undefined ? 1 : c[3]);
      }
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const mesh = new B.Mesh(name, scene), vd = new B.VertexData();
    vd.positions = pos; vd.indices = idx; vd.colors = col; vd.applyToMesh(mesh);
    noGlow(mesh); return mesh;
  }
  const LAMP_S = [];
  for (let s = 30; s < T.LEN + 100; s += 40) LAMP_S.push(s);
  const lampD = i => (i % 2 ? 5.2 : -5.2);   // 頭の位置（d）。左右ちがいに立つ
  function pool(s, d) {
    let v = 0;
    const j = Math.round((s - 30) / 40);
    for (let q = j - 1; q <= j + 1; q++) {
      if (q < 0 || q >= LAMP_S.length) continue;
      const ds = (s - LAMP_S[q]) / 9, dd = (d - lampD(q)) / 5.5;
      v += Math.exp(-(ds * ds) - dd * dd);
    }
    return Math.min(v, 1.4);
  }

  function buildWorld() {
    /* 道 */
    const road = ribbon('road', -T.SHOULDER, T.SHOULDER, 0, (s, d) => { const n = 0.85 + 0.15 * Math.sin(s * 1.7 + d * 3.1); return [.27 * n, .28 * n, .32 * n]; }, 1);
    road.material = envMat('roadM', Color3.White(), { vc: true });
    const wet = ribbon('wet', -T.SHOULDER, T.SHOULDER, 0.02, (s, d) => { const p = pool(s, d); return [.8 * p, .5 * p, .24 * p]; }, 1);
    wet.material = envMat('poolM', Color3.White(), { vc: true, add: true }); wet.material.disableDepthWrite = true;
    /* 地面（道の外）。遠くほど暗い色ではなく、霧にまかせる */
    for (const sd of [-1, 1]) {
      const g = ribbon('gnd' + sd, sd < 0 ? -420 : T.SHOULDER, sd < 0 ? -T.SHOULDER : 420, -0.15, () => [.13, .14, .16], 3);
      g.material = envMat('gndM' + sd, Color3.White(), { vc: true });
      const w = ribbon('wall' + sd, sd * T.BARRIER, sd * T.BARRIER, 0, () => [.32, .33, .36], 1, 0.9);
      w.material = envMat('wallM' + sd, Color3.White(), { vc: true });
    }
    /* 車線の線（白） */
    const pos = [], idx = [], tmp = {}; let vi = 0;
    const quad = (s0, s1, d0, d1) => {
      for (const [s, d] of [[s0, d0], [s0, d1], [s1, d0], [s1, d1]]) { const w = AD.world(s, d, tmp); pos.push(w.x, 0.012, w.z); }
      idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2); vi += 4;
    };
    for (let s = -20; s < T.LEN + 120; s += 12) for (const d of [-1.8, 1.8]) quad(s, s + 4.5, d - 0.08, d + 0.08);
    for (let s = -20; s < T.LEN + 120; s += 6) for (const d of [-T.ROAD_HALF, T.ROAD_HALF]) quad(s, s + 6.02, d - 0.09, d + 0.09);
    const lines = new B.Mesh('lines', scene), vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.applyToMesh(lines);
    lines.material = envMat('lineM', C(.85, .85, .8)); noGlow(lines);

    /* 街灯（柱とうで）と灯り */
    const pole = B.MeshBuilder.CreateBox('pole', { width: .22, height: 9.4, depth: .22 }, scene); pole.position.y = 4.7;
    const arm = B.MeshBuilder.CreateBox('arm', { width: 3.0, height: .16, depth: .16 }, scene); arm.position.set(1.5, 9.3, 0);
    const lampBody = B.Mesh.MergeMeshes([pole, arm], true);
    lampBody.material = envMat('poleM', C(.2, .21, .24)); noGlow(lampBody);
    const head = B.MeshBuilder.CreateBox('head', { width: .9, height: .12, depth: .35 }, scene); head.position.set(2.9, 9.2, 0);
    head.bakeCurrentTransformIntoVertices();
    const headM = new B.StandardMaterial('headM', scene); headM.disableLighting = true; headM.emissiveColor = C(1, .75, .42); headM._base = C(1, .75, .42);
    head.material = headM; lampMats.push(headM);
    const lm = new Float32Array(LAMP_S.length * 16), tm = {};
    LAMP_S.forEach((s, i) => {
      const side = i % 2 ? 1 : -1, w = AD.world(s, side * 8.0, tm);
      B.Matrix.RotationY(w.th + (side > 0 ? Math.PI : 0)).setTranslation(new Vector3(w.x, 0, w.z)).copyToArray(lm, i * 16);
    });
    for (const m of [lampBody, head]) { m.thinInstanceSetBuffer('matrix', lm, 16, true); m.alwaysSelectAsActiveMesh = true; }

    /* 遠くの街：暗い箱と、ならぶ窓の灯り */
    const bx = B.MeshBuilder.CreateBox('bld', { size: 1 }, scene); bx.position.y = .5; bx.bakeCurrentTransformIntoVertices();
    bx.material = envMat('bldM', C(.28, .3, .38)); noGlow(bx);
    const wn = B.MeshBuilder.CreateBox('win', { width: 1.6, height: 1.0, depth: .3 }, scene);
    const wm = new B.StandardMaterial('winM', scene); wm.disableLighting = true; wm._base = C(1, .8, .5); wm.emissiveColor = wm._base.clone(); wn.material = wm; lampMats.push(wm); wm._win = true;
    const NB = 170, bm = new Float32Array(NB * 16), NW = NB * 4, wmx = new Float32Array(NW * 16), q = B.Quaternion.Identity();
    let wi = 0;
    for (let i = 0; i < NB; i++) {
      const s = rnd(0, T.LEN + 200), side = Math.random() < .5 ? -1 : 1, d = side * rnd(30, 340);
      const w = AD.world(s, d, tm), h = rnd(8, 70) * (Math.abs(d) < 90 ? .6 : 1), wd = rnd(14, 40), dp = rnd(14, 36);
      B.Matrix.Compose(new Vector3(wd, h, dp), B.Quaternion.RotationAxis(Vector3.Up(), w.th), new Vector3(w.x, -0.15, w.z)).copyToArray(bm, i * 16);
      for (let k = 0; k < 4; k++, wi++) {   // 道に向いた面に窓
        const off = -side * (wd / 2 + .2), yy = rnd(3, h - 1), along = rnd(-dp / 2, dp / 2);
        const p = AD.world(s + along, d + off, tm);
        B.Matrix.Compose(new Vector3(1, 1, 1), B.Quaternion.RotationAxis(Vector3.Up(), p.th + Math.PI / 2), new Vector3(p.x, yy, p.z)).copyToArray(wmx, wi * 16);
      }
    }
    bx.thinInstanceSetBuffer('matrix', bm, 16, true); bx.alwaysSelectAsActiveMesh = true;
    wn.thinInstanceSetBuffer('matrix', wmx, 16, true); wn.alwaysSelectAsActiveMesh = true;

    /* 空と朝日 */
    skyTex = new B.DynamicTexture('skyT', { width: 4, height: 256 }, scene, false);
    sky = B.MeshBuilder.CreateSphere('sky', { diameter: 1800, segments: 12, sideOrientation: B.Mesh.BACKSIDE }, scene);
    const sm = new B.StandardMaterial('skyM', scene); sm.disableLighting = true; sm.emissiveTexture = skyTex; sm.fogEnabled = false; sm.backFaceCulling = false; sm.disableDepthWrite = true;
    sky.material = sm; sky.infiniteDistance = true; sky.renderingGroupId = 0; sky.isPickable = false; noGlow(sky);
    const sc = new B.DynamicTexture('sunT', { width: 128, height: 128 }, scene, false), cx = sc.getContext();
    const gr = cx.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,248,220,1)'); gr.addColorStop(.18, 'rgba(255,214,150,.9)'); gr.addColorStop(.5, 'rgba(255,150,80,.28)'); gr.addColorStop(1, 'rgba(255,120,60,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128); sc.update(); sc.hasAlpha = true;
    sun = B.MeshBuilder.CreatePlane('sun', { size: 1 }, scene);
    sunMat = new B.StandardMaterial('sunM', scene); sunMat.disableLighting = true; sunMat.emissiveTexture = sc; sunMat.opacityTexture = sc; sunMat.fogEnabled = false; sunMat.disableDepthWrite = true; sunMat.alphaMode = B.Engine.ALPHA_ADD;
    sun.material = sunMat; sun.billboardMode = B.Mesh.BILLBOARDMODE_ALL; sun.isPickable = false; noGlow(sun);
    sky.alphaIndex = 0; sun.alphaIndex = 1;
  }

  function paintSky(L, p) {
    const key = Math.round(p * 300); if (key === skyP) return; skyP = key;
    const c = skyTex.getContext(), g = c.createLinearGradient(0, 0, 0, 256);
    const t = L.top, h = L.hor, f = x => 'rgb(' + Math.round(clamp(x.r, 0, 1) * 255) + ',' + Math.round(clamp(x.g, 0, 1) * 255) + ',' + Math.round(clamp(x.b, 0, 1) * 255) + ')';
    g.addColorStop(0, f(t)); g.addColorStop(.46, f(Color3.Lerp(t, h, .55))); g.addColorStop(.5, f(h)); g.addColorStop(.56, f(Color3.Lerp(h, Color3.Black(), .5)));g.addColorStop(1, f(Color3.Lerp(h, Color3.Black(), .7)));
    c.fillStyle = g; c.fillRect(0, 0, 4, 256); skyTex.update();
  }

  /* 時間帯を反映（p＝進み具合） */
  function applyLook(p) {
    const L = look(p);
    paintSky(L, p);
    scene.fogColor = L.hor.clone(); scene.clearColor = new Color4(L.hor.r, L.hor.g, L.hor.b, 1);
    for (const m of envMats) paintMat(m, L.env);
    for (const m of lampMats) { const k = m._win ? clamp(L.lamp + .25, 0, 1) : L.lamp; m.emissiveColor.set(m._base.r * k, m._base.g * k, m._base.b * k); }
    hemi.intensity = lerp(.42, 1.0, clamp(p * 1.15, 0, 1)); hemi.diffuse = Color3.Lerp(C(.5, .6, 1), C(1, .95, .85), p); hemi.groundColor = Color3.Lerp(C(.04, .05, .1), C(.4, .35, .3), p);
    spot.intensity = lerp(2.6, .5, clamp((p - .6) / .35, 0, 1));
    glow.intensity = lerp(.9, .35, clamp((p - .5) / .5, 0, 1));
    sunMat.alpha = clamp(L.sun * 1.4, 0, 1); sun.setEnabled(L.sun > .01); G.sunK = L.sun;
  }

  /* ---------- 車 ---------- */
  const glowTex = (() => null);
  async function loadCars() {
    const names = ['hero', 't_sedan', 't_hatch', 't_van', 't_truck', 't_trailer'];
    await Promise.all(names.map(async n => { containers[n] = await B.SceneLoader.LoadAssetContainerAsync('assets/', n + '.glb', scene); }));
  }
  function tune(nodes) {
    for (const n of nodes) {
      for (const m of n.getChildMeshes ? n.getChildMeshes() : []) {
        const mt = m.material; if (!mt) continue;
        if (mt.name === 'paint') { mt.metallic = .25; mt.roughness = .4; mt.albedoColor = mt.albedoColor.scale(1.5); }
        if (mt.name && mt.name.indexOf('lamp_') === 0) { mt.emissiveColor = mt.emissiveColor.scale(1.6); }
        mt.environmentIntensity = .25;
      }
    }
  }
  function spawnCar(kind) {
    const c = containers[kind], inst = c.instantiateModelsToScene(nm => nm + '_' + Math.random().toString(36).slice(2, 6), false, { doNotInstantiate: false });
    const node = new B.TransformNode('car'), fl = new B.TransformNode('flip'); fl.parent = node; fl.rotation.y = FRONT_FLIP ? Math.PI : 0; inst.rootNodes[0].parent = fl;
    return { node, inst };
  }
  const streakTex = () => {
    const t = new B.DynamicTexture('stk', { width: 32, height: 128 }, scene, false), c = t.getContext();
    const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,40,30,.6)'); g.addColorStop(.35, 'rgba(255,40,30,.22)'); g.addColorStop(1, 'rgba(255,40,30,0)');
    c.fillStyle = g; c.fillRect(8, 0, 16, 128); t.update(); t.hasAlpha = true; return t;
  };
  let strkT, strkM;
  function addStreaks(node, kind) {
    const K = KINDS[kind];
    for (const sx of [-1, 1]) {
      const p = B.MeshBuilder.CreatePlane('stk', { width: .7, height: 13 }, scene);
      p.material = strkM; p.parent = node; p.rotation.x = Math.PI / 2; p.position.set(sx * K.wid * .36, .04, -K.len / 2 - 6.4); p.isPickable = false; noGlow(p);
    }
  }

  async function setupCars() {
    await loadCars();
    strkM = new B.StandardMaterial('strkM', scene); strkM.disableLighting = true; strkM.emissiveTexture = streakTex(); strkM.opacityTexture = strkM.emissiveTexture; strkM.alphaMode = B.Engine.ALPHA_ADD; strkM.disableDepthWrite = true; strkM.fogEnabled = false; strkM.backFaceCulling = false;
    /* 主役の車 */
    const h = spawnCar('hero'); hero = h.node; tune(h.inst.rootNodes);
    heroWheels = []; for (const n of hero.getChildren(null, false)) { n.getChildTransformNodes ? 0 : 0; }
    hero.getDescendants(false).forEach(n => { if (/^wheel\d/.test(n.name)) { heroWheels.push(n); if (n.rotationQuaternion) { n.rotation = n.rotationQuaternion.toEulerAngles(); n.rotationQuaternion = null; } } });
    /* ヘッドライトの光（路面にも当たる） */
    spot = new B.SpotLight('hl', new Vector3(0, .8, 2.3), new Vector3(0, -.12, 1), 1.0, 6, scene);
    spot.parent = hero; spot.diffuse = C(1, .95, .8); spot.range = 90; spot.intensity = 2.6;
    const hp = B.MeshBuilder.CreatePlane('hpool', { width: 9, height: 26 }, scene);
    const ht = new B.DynamicTexture('hpT', { width: 64, height: 128 }, scene, false), c = ht.getContext(), g = c.createRadialGradient(32, 40, 2, 32, 40, 62);
    g.addColorStop(0, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 128); ht.update(); ht.hasAlpha = true;
    const hm = new B.StandardMaterial('hpM', scene); hm.disableLighting = true; hm.emissiveTexture = ht; hm.opacityTexture = ht; hm.alphaMode = B.Engine.ALPHA_ADD; hm.disableDepthWrite = true; hm.fogEnabled = false; hm.backFaceCulling = false;
    hp.material = hm; hp.parent = hero; hp.rotation.x = Math.PI / 2; hp.position.set(0, .05, 15.5); hp.isPickable = false; noGlow(hp);
  }

  /* ---------- 前の車 ---------- */
  function spawnNpc(sAhead) {
    const roll = Math.random(), kind = roll < .38 ? 'sedan' : roll < .62 ? 'hatch' : roll < .8 ? 'van' : roll < .94 ? 'truck' : 'trailer';
    const lane = T.LANES[Math.floor(Math.random() * 3)], K = KINDS[kind];
    const s = G.s + sAhead;
    for (const o of G.npcs) if (Math.abs(o.d - lane) < 1 && Math.abs(o.s - s) < 45) return;
    const v = (kind === 'truck' || kind === 'trailer') ? rnd(15, 20) : rnd(17, 27);
    const { node, inst } = spawnCar('t_' + kind); tune(inst.rootNodes); addStreaks(node, kind);
    G.npcs.push({ node, inst, kind, K, s, d: lane, v, passed: false });
  }
  function killNpc(o) { o.inst.rootNodes.forEach(r => r.dispose(false, false)); o.node.dispose(); }

  /* ---------- 入力 ---------- */
  function bindInput() {
    addEventListener('keydown', e => { keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => { keys[e.code] = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    [['bL', 'L'], ['bR', 'R'], ['bB', 'B'], ['bA', 'A']].forEach(([id, k]) => {
      const el = document.getElementById(id);
      const on = e => { touch[k] = 1; el.classList.add('on'); e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { } };
      const off = e => { touch[k] = 0; el.classList.remove('on'); e.preventDefault(); };
      el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
    });
  }
  const input = () => ({
    steer: ((keys.ArrowRight || keys.KeyD || touch.R) ? 1 : 0) - ((keys.ArrowLeft || keys.KeyA || touch.L) ? 1 : 0),
    gas: !!(keys.ArrowUp || keys.KeyW || touch.A), brake: !!(keys.ArrowDown || keys.KeyS || touch.B)
  });

  function note(txt, bad) {
    const el = document.createElement('div'); el.className = 'note' + (bad ? ' bad' : ''); el.textContent = txt; noteBox.appendChild(el);
    setTimeout(() => el.remove(), 1700); while (noteBox.children.length > 3) noteBox.firstChild.remove();
  }

  /* ---------- 1 コマ進める ---------- */
  const tmp1 = {}, tmp2 = {};
  G.update = function (dt) {
    G.t += dt;
    const inp = G.playing ? input() : { steer: 0, gas: false, brake: false };
    if (G.playing) {
      /* 速さ：何もしなければ巡航へ。加速で上げ、ブレーキで下げる */
      const tgt = inp.brake ? T.BRAKE_MIN : inp.gas ? T.BOOST : T.CRUISE;
      const acc = inp.brake ? 20 : (tgt > G.v ? 7 : 4);
      G.v += clamp(tgt - G.v, -acc * dt, acc * dt);
      /* 横：ふつうに進むと少し遅れて曲がる */
      const gain = Math.min(1, G.v / 9) * 8.5;
      G.lat += (inp.steer * gain - G.lat) * Math.min(1, dt * 7);
      G.d += G.lat * dt;
      if (Math.abs(G.d) > T.ROAD_HALF + .9) {   // 壁に当たる：はねかえって減速
        const sg = Math.sign(G.d); G.d = sg * (T.ROAD_HALF + .9); G.lat = -sg * 3;
        if (G.inv <= 0) { G.inv = 1; G.shake = .5; G.hits++; G.v = Math.max(T.BRAKE_MIN, G.v * .7); note('壁にこすった！', true); }
      }
      G.s += G.v * dt;
      G.inv = Math.max(0, G.inv - dt);
    }
    G.shake = Math.max(0, G.shake - dt);
    G.yaw += (Math.atan2(G.lat, Math.max(G.v, 6)) - G.yaw) * Math.min(1, dt * 8);
    /* 前の車 */
    if (G.playing) {
      G.spawnT = (G.spawnT || 0) - dt;
      if (G.spawnT <= 0) { G.spawnT = rnd(.7, 1.5); if (G.s < T.LEN - 120) spawnNpc(rnd(260, 380)); }
      for (let i = G.npcs.length - 1; i >= 0; i--) {
        const o = G.npcs[i]; o.s += o.v * dt;
        const ds = o.s - G.s, dd = o.d - G.d;
        if (ds < -30 || (G.s > T.LEN + 60)) { killNpc(o); G.npcs.splice(i, 1); continue; }
        const hl = (o.K.len + 4.9) / 2, hw = (o.K.wid + 1.9) / 2 - .08;
        if (G.inv <= 0 && Math.abs(ds) < hl && Math.abs(dd) < hw) {    // 接触
          G.hits++; G.inv = 1.6; G.shake = .6; G.v = Math.max(T.BRAKE_MIN, G.v * .45);
          G.lat = -Math.sign(dd || 1) * 5; o.v = Math.max(o.v * .8, 10);
          note(G.hits === 1 ? 'ぶつかった！' : 'ごつん！', true); G.passedFlash = 1;
        }
        if (!o.passed && ds < -hl) {   // 追い越し終わり
          o.passed = true;
          if (Math.abs(dd) < 3.0 && G.inv <= 0) { G.near++; note(Math.abs(dd) < 2.4 ? 'ヒヤリ！' : 'ナイス！'); }
        }
        const w = AD.world(o.s, o.d, tmp2); o.node.position.set(w.x, 0, w.z); o.node.rotation.y = w.th;
      }
    }
    /* 主役の車 */
    const w = AD.world(G.s, G.d, tmp1);
    hero.position.set(w.x, 0, w.z); hero.rotation.y = w.th + G.yaw; hero.rotation.z = -G.lat * .006;
    hero.setEnabled(!(G.inv > 0 && Math.floor(G.t * 16) % 2));
    for (const wh of heroWheels) wh.rotation.x -= G.v * dt / .375;
    /* カメラ：道に沿って後ろ上から */
    const cd = G.d * .7, back = 6.4 + G.v * .02, cw = AD.world(G.s - back, cd, tmp1), tw = AD.world(G.s + 20, G.d * .9, tmp2);
    const sh = G.shake > 0 ? G.shake * .12 : 0;
    cam.position.set(cw.x + (Math.random() - .5) * sh, 2.35 + (Math.random() - .5) * sh, cw.z);
    cam.setTarget(new Vector3(tw.x, 1.1, tw.z));
    cam.fov = lerp(.82, 1.0, clamp((G.v - T.CRUISE) / 14 + .2, 0, 1));
    /* 時間帯と朝日 */
    const p = clamp(G.s / T.LEN, 0, 1);
    applyLook(p);
    if (G.sunK > .01) {
      const ahead = AD.world(G.s + 600, 0, tmp2), up = lerp(-10, 55, clamp((p - .6) / .4, 0, 1));
      sun.position.set(ahead.x, up, ahead.z); const sc = 260 + 900 * clamp((p - .6) / .4, 0, 1); sun.scaling.set(sc, sc, sc);
    }
    /* HUD */
    G.kmh = Math.round(G.v * 3.6);
    if (G.hud) { G.hud.spd.textContent = G.kmh; G.hud.bar.style.width = (p * 100).toFixed(1) + '%'; G.hud.nm.textContent = G.near; G.hud.hit.textContent = G.hits; }
    if (G.playing && G.s >= T.LEN) {
      G.playing = false; G.done = true;
      G.v0 = G.v;
      setTimeout(() => AD.onFinish && AD.onFinish({ dist: G.s, near: G.near, hits: G.hits }), 1800);
    }
    if (G.done) { G.v += clamp(14 - G.v, -6 * dt, 6 * dt); G.s += G.v * dt; }   // ゴール後はゆっくり流す
  };

  /* ---------- 起動・開始 ---------- */
  AD.boot = async function (canvas) {
    engine = new B.Engine(canvas, true, { antialias: true, preserveDrawingBuffer: false, stencil: false });
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));
    scene = new B.Scene(engine); AD.scene = scene;
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogStart = 60; scene.fogEnd = 650;
    hemi = new B.HemisphericLight('hemi', new Vector3(0, 1, .2), scene);
    cam = new B.FreeCamera('cam', new Vector3(0, 3, -8), scene); cam.minZ = .3; cam.maxZ = 1400; cam.fov = .85; cam.inputs.clear();
    glow = new B.GlowLayer('glow', scene, { mainTextureFixedSize: 256, blurKernelSize: 24 }); glow.intensity = .9;
    noteBox = document.getElementById('notes');
    G.hud = { spd: document.getElementById('spdN'), bar: document.getElementById('barI'), nm: document.getElementById('nm'), hit: document.getElementById('hit') };
    buildWorld();
    await setupCars();
    bindInput();
    G.d = 0; G.s = 0; G.v = 0; AD.reset(true);
    addEventListener('resize', () => engine.resize());
    G.last = performance.now();
    engine.runRenderLoop(() => {
      if (AD.stopLoop) return;
      const n = performance.now(), dt = Math.min(.05, (n - G.last) / 1000); G.last = n;
      if (!AD.paused) G.update(dt);
      scene.render();
    });
  };
  AD.reset = function (idle) {
    for (const o of G.npcs) killNpc(o); G.npcs.length = 0;
    Object.assign(G, { s: 0, d: 0, v: idle ? 0 : T.CRUISE * .6, lat: 0, yaw: 0, hits: 0, near: 0, inv: 0, shake: 0, done: false, spawnT: 0, playing: false });
    if (!idle) G.playing = true;
  };
  AD.begin = function () {
    AD.reset(false);
    for (let i = 0; i < 5; i++) spawnNpc(rnd(90, 330));
  };
  AD.frame = function (dt) { G.update(dt); scene.render(); };   // 確かめ用：ループを止めて 1 コマずつ進める
})();

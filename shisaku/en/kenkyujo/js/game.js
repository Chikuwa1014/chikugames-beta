/* サイレント夜 — 3D の場面づくり・操作・音・メインループ（Babylon.js）
   ステップ1：監禁部屋から廊下と部屋を一人称で歩ける。懐中電灯・霧・当たり判定・画面の効果・調べる */
(function () {
  const SY = window.SY, T = SY.T, B = BABYLON, V3 = B.Vector3, C3 = B.Color3;
  const $ = s => document.querySelector(s);
  const hex = h => C3.FromHexString(h);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const KEY_MUTE = 'kenkyujo-mute', KEY_CHAR = 'kenkyujo-char', KEY_VOL = 'kenkyujo-vol';

  const G = SY.G = {
    running: false, char: CG.ls.get(KEY_CHAR, 'gatasu'),
    equip: { shoes: 'normal', clothes: 'normal', acc: 'none', charm: 'none' },
    yaw: Math.PI, pitch: .05, keys: {}, mv: [0, 0], bob: 0, step: 0, room: '監禁部屋',
    inv: [], flags: {}, paused: false, t: 0, ended: false, hintN: {}, floor: 1, picked: [],
    hidden: false, danger: 0, shake: 0, flick: 0, black: 0, amb: 18, seenRoom: {},
    on: null, footY: 0, footVis: 0, actHeld: false, moving: false, run: false,
    owned: [], bat: 100, light: true, batWarn: 0
  };
  if (!SY.CHARS.find(c => c.key === G.char)) G.char = 'gatasu';
  const calcStats = () => { const st = SY.stats(G.equip, G.char); if (G.flags.bonusBat) st.batMul *= .8; return st; };
  G.stats = calcStats();

  /* ---------- 描画の準備 ---------- */
  const canvas = $('#cv');
  const engine = new B.Engine(canvas, true, { stencil: true });
  /* スマホのメモリーの手当て（1.1.1）。iPhone などはメモリーを使いすぎるとブラウザがページを落として読み直し、「つづきから」のあとタイトルに戻ってしまう。
     スマホでは絵を T.mobile.tex までに縮めて読み、同時に読む GLB も減らす。遊んでいる間だけ KEY_PLAY に印を置き、印が残ったまま開いたら「途中で落ちた」とみなして軽い設定にする。 */
  const KEY_PLAY = 'kenkyujo-playing', PHONE = matchMedia('(pointer:coarse)').matches;
  const CRASHED = SY.crashed = CG.ls.get(KEY_PLAY, '') === '1'; CG.ls.del(KEY_PLAY);
  let LITE = false;
  try { if (CRASHED && PHONE) sessionStorage.setItem('kenkyujo-lite', '1'); LITE = PHONE && sessionStorage.getItem('kenkyujo-lite') === '1'; } catch (_) { LITE = CRASHED && PHONE; }
  const markPlay = () => { if (G.running && !G.ended && document.visibilityState === 'visible') CG.ls.set(KEY_PLAY, '1'); else CG.ls.del(KEY_PLAY); };
  addEventListener('pagehide', () => CG.ls.del(KEY_PLAY)); addEventListener('pageshow', markPlay); document.addEventListener('visibilitychange', markPlay);
  const TEX_MAX = engine.getCaps().maxTextureSize;
  const texCap = n => { if (PHONE) engine.getCaps().maxTextureSize = Math.min(TEX_MAX, n); };   // これから読む絵の大きさの上限
  texCap(LITE ? T.mobile.texLite : T.mobile.tex);
  engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio || 1, LITE ? 1 : 1.5));
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(.01, .01, .014, 1);
  scene.ambientColor = new C3(1, 1, 1);
  scene.collisionsEnabled = true;
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogDensity = T.fog;
  scene.fogColor = new C3(.01, .01, .014);

  const camera = new B.FreeCamera('cam', new V3(0, T.eye, 0), scene);
  camera.minZ = .05; camera.maxZ = 80; camera.inputs.clear();
  const setFov = () => { camera.fov = innerWidth < innerHeight ? 1.08 : 1.0; };   // 縦の視野。広すぎると、ななめに見回したとき画面が回って見える
  setFov();
  addEventListener('resize', () => { engine.resize(); setFov(); });

  /* ---------- 模様（画像ファイルを使わず canvas で描く） ---------- */
  function tex(name, draw, u, v) {
    const t = new B.DynamicTexture(name, 256, scene, true);
    draw(t.getContext()); t.update();
    t.uScale = u; t.vScale = v;
    t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;   // DynamicTexture ははじめ「くり返さない」なので、模様が 1 枚ぶんで切れてしまう
    t.anisotropicFilteringLevel = 4;
    return t;
  }
  const floorTex = tex('floor', x => {
    x.fillStyle = '#45433d'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = `hsl(80,5%,${rnd(20, 28)}%)`; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${rnd(0, .25)})`; x.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 6), rnd(1, 6)); }
    for (let i = 0; i < 7; i++) { const gx = rnd(0, 256), gy = rnd(0, 256), g = x.createRadialGradient(gx, gy, 0, gx, gy, rnd(8, 26)); g.addColorStop(0, 'rgba(70,6,6,.7)'); g.addColorStop(1, 'rgba(70,6,6,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }   // 乾いた血
  }, 1, 1);
  const wallTex = tex('wall', x => {
    x.fillStyle = '#6a6a60'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      const gx = rnd(0, 256), gy = rnd(0, 256), g = x.createRadialGradient(gx, gy, 0, gx, gy, rnd(20, 70));
      g.addColorStop(0, 'rgba(30,26,12,.35)'); g.addColorStop(1, 'rgba(30,26,12,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    }
    x.fillStyle = 'rgba(30,50,40,.45)'; x.fillRect(0, 190, 256, 66);   // 腰から下の緑のペンキ
    x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, 188, 256, 3);
    for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(20,10,5,.35)'; x.fillRect(rnd(0, 256), rnd(0, 190), 2, rnd(30, 120)); }
    for (let i = 0; i < 9; i++) { const bx = rnd(0, 256), by = rnd(0, 120), bl = rnd(30, 150); x.fillStyle = 'rgba(95,8,8,.55)'; x.fillRect(bx, by, rnd(2, 4), bl); x.beginPath(); x.arc(bx + 1, by + bl, rnd(2, 4), 0, 7); x.fill(); }   // 血の垂れた跡
  }, 1, 1);

  const mats = [];
  function mat(name, o) {
    const m = new B.StandardMaterial(name, scene);
    m.diffuseColor = o.color || new C3(1, 1, 1);
    if (o.tex) m.diffuseTexture = o.tex;
    m.specularColor = o.spec || new C3(.04, .04, .04);
    if (o.emissive) m.emissiveColor = o.emissive;
    m.ambientColor = new C3(.02, .02, .025);
    if (o.alpha !== undefined) m.alpha = o.alpha;
    m.maxSimultaneousLights = 12;
    mats.push(m);
    return m;
  }
  const wood = mat('wood', { color: hex('#4a3626') }), metal = mat('metal', { color: hex('#5a6562'), spec: new C3(.25, .25, .25) });
  const cloth = mat('cloth', { color: hex('#6b6656') }), paper = mat('paper', { color: hex('#d8cfb8') });

  /* ---------- 床・天井・壁（マップの文字から作る） ---------- */
  const casters = [], targets = [];
  const C = T.cell, ROWS = SY.MAP.length, COLS = SY.MAP[0].length;
  // 床・天井の穴（階段室）：長方形（xa＜xb・za＜zb。za が南）。地上1階の階段室は床に穴（下りの階段）、地下1階の階段室は天井が吹き抜け
  const HOLE_F1 = [{ xa: 2, xb: 4.85, za: -82, zb: -78 }];
  const HOLE_B1 = [{ xa: 26, xb: 30, za: -74, zb: -72 }, { xa: 26, xb: 28, za: -72, zb: -70 }];   // 地下1階：階段 1 の上の天井は残す（蛍光灯）
  function cutRect(rs, hs) {   // 長方形の列 rs から、穴 hs をくりぬく
    let out = rs;
    for (const h of hs || []) {
      const nx = [];
      for (const r of out) {
        if (h.xb <= r.xa || h.xa >= r.xb || h.zb <= r.za || h.za >= r.zb) { nx.push(r); continue; }
        const x0 = Math.max(h.xa, r.xa), x1 = Math.min(h.xb, r.xb), z0 = Math.max(h.za, r.za), z1 = Math.min(h.zb, r.zb);
        if (z1 < r.zb) nx.push({ xa: r.xa, xb: r.xb, za: z1, zb: r.zb });
        if (z0 > r.za) nx.push({ xa: r.xa, xb: r.xb, za: r.za, zb: z0 });
        if (x0 > r.xa) nx.push({ xa: r.xa, xb: x0, za: z0, zb: z1 });
        if (x1 < r.xb) nx.push({ xa: x1, xb: r.xb, za: z0, zb: z1 });
      }
      out = nx;
    }
    return out;
  }
  function ceilPieces(name, y, m, za, zb, holes) {
    for (const r of cutRect([{ xa: 0, xb: COLS * C, za, zb }], holes)) {
      const c = B.MeshBuilder.CreatePlane(name, { width: r.xb - r.xa, height: r.zb - r.za }, scene);
      c.position.set((r.xa + r.xb) / 2, y, (r.za + r.zb) / 2); c.rotation.x = -Math.PI / 2; c.material = m;
    }
  }
  const F1Z = -SY.F1_ROW * C;   // 地上1階の北のはし（これより南が地上1階）
  const ground = B.MeshBuilder.CreateGround('ground', { width: COLS * C, height: -F1Z }, scene);   // 地上1階の下は床を張らない（階段室の穴）
  ground.position.set(COLS * C / 2, 0, F1Z / 2);
  floorTex.uScale = COLS; floorTex.vScale = SY.F1_ROW;
  ground.material = mat('floorM', { tex: floorTex }); ground.receiveShadows = true;
  ceilPieces('ceil', T.wallH, mat('ceilM', { color: hex('#262624') }), -ROWS * C, 0, HOLE_B1);
  // 地下2階：白い樹脂パネルの壁・継ぎ目のある床・明るい天井（SF ではなく、古い研究施設の無機質さ）
  const wallTex2 = tex('wall2', x => {
    x.fillStyle = '#a7adb0'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 30; i++) { const gx = rnd(0, 256), gy = rnd(0, 256), g = x.createRadialGradient(gx, gy, 0, gx, gy, rnd(15, 60)); g.addColorStop(0, 'rgba(60,55,40,.22)'); g.addColorStop(1, 'rgba(60,55,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, 256, 2); x.fillRect(127, 0, 2, 180); x.fillRect(0, 90, 256, 2);   // パネルの継ぎ目
    x.fillStyle = '#4b5256'; x.fillRect(0, 180, 256, 76);                                                             // 腰から下の鋼板
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#1a1a14' : '#b8952a'; x.beginPath(); x.moveTo(i * 20, 176); x.lineTo(i * 20 + 20, 176); x.lineTo(i * 20 + 10, 184); x.lineTo(i * 20 - 10, 184); x.fill(); }   // 注意の縞
    for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(90,12,10,.45)'; x.fillRect(rnd(0, 256), rnd(0, 150), rnd(2, 3), rnd(20, 90)); }
  }, 1, 1);
  const floorTex2 = tex('floor2', x => {
    x.fillStyle = '#3c4043'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, 256, 3); x.fillRect(0, 0, 3, 256);
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(255,255,255,${rnd(0, .05)})`; x.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 4), 1); }
    for (let i = 0; i < 4; i++) { const gx = rnd(0, 256), gy = rnd(0, 256), g = x.createRadialGradient(gx, gy, 0, gx, gy, rnd(10, 30)); g.addColorStop(0, 'rgba(60,8,8,.5)'); g.addColorStop(1, 'rgba(60,8,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
  }, 1, 1);
  // 地下1階（β0.9.0）：白い光沢の床・白い壁に青い線（見学者向けの先進的な研究フロア）
  const wallTex3 = tex('wall3', x => {
    x.fillStyle = '#e9edf0'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, 0, 256, 1); x.fillRect(127, 0, 1, 256);
    x.fillStyle = '#2a7bd6'; x.fillRect(0, 150, 256, 6); x.fillStyle = '#8fc4ff'; x.fillRect(0, 158, 256, 2);
    x.fillStyle = '#d4dade'; x.fillRect(0, 226, 256, 30);
  }, 1, 1);
  const floorTex3 = tex('floor3', x => {
    x.fillStyle = '#d9dde0'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, 256, 2); x.fillRect(0, 0, 2, 256); x.fillRect(127, 0, 1, 256); x.fillRect(0, 127, 256, 1);
    for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(255,255,255,${rnd(0, .25)})`; x.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 3), 1); }
  }, 1, 1);
  // 地上1階：木目の腰板とクリーム色の壁・明るい床（企業の清潔な来客フロア）
  const wallTex4 = tex('wall4', x => {
    x.fillStyle = '#efe8da'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#8a5f3a'; x.fillRect(0, 170, 256, 86);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(60,35,15,${rnd(.05, .2)})`; x.fillRect(0, 170 + rnd(0, 86), 256, 1); }
    x.fillStyle = '#6b4526'; x.fillRect(0, 166, 256, 5);
    x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(127, 0, 1, 166);
  }, 1, 1);
  const floorTex4 = tex('floor4', x => {
    x.fillStyle = '#b89a76'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) { x.fillStyle = `hsl(30,30%,${rnd(48, 58)}%)`; x.fillRect(0, i * 32 + 1, 256, 30); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, i * 32, 256, 1); x.fillRect(rnd(0, 256), i * 32, 1, 32); }
    for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(80,50,20,${rnd(0, .12)})`; x.fillRect(rnd(0, 256), rnd(0, 256), rnd(4, 30), 1); }
  }, 1, 1);
  const B2R = SY.B2_ROW, B1R = SY.B1_ROW, F1R = SY.F1_ROW, b2h = (B1R - B2R) * C;
  function floorPlane(r0, r1, tx, ceilC, spec, holeF, holeC) {   // その階の床と天井（下の階の床に重ねる）。holeF・holeC：床・天井の穴
    const fm = mat('floorFM', { tex: tx, spec: new C3(spec, spec, spec) }), za = -r1 * C, zb = -r0 * C;
    tx.uScale = 1; tx.vScale = 1;   // 模様はマス 1 つぶんずつ。穴で床を分けても合うように、UV を長さに合わせて伸ばす
    for (const r of cutRect([{ xa: 0, xb: COLS * C, za, zb }], holeF)) {
      const w = r.xb - r.xa, h = r.zb - r.za, g = B.MeshBuilder.CreateGround('groundF', { width: w, height: h }, scene);
      g.position.set((r.xa + r.xb) / 2, .003, (r.za + r.zb) / 2);
      const uv = Array.from(g.getVerticesData(B.VertexBuffer.UVKind)); for (let i = 0; i < uv.length; i += 2) { uv[i] = (uv[i] * w + r.xa) / C; uv[i + 1] = (uv[i + 1] * h + r.za) / C; }
      g.setVerticesData(B.VertexBuffer.UVKind, uv);
      g.material = fm; g.receiveShadows = true;
    }
    ceilPieces('ceilF', T.wallH - .003, mat('ceilFM', { color: hex(ceilC) }), za, zb, holeC);
  }
  floorPlane(B1R, F1R, floorTex3, '#cfd5d9', .35, null, HOLE_B1);
  floorPlane(F1R, ROWS, floorTex4, '#e6e0d4', .12, HOLE_F1, null);
  const ground2 = B.MeshBuilder.CreateGround('ground2', { width: COLS * C, height: b2h }, scene);
  ground2.position.set(COLS * C / 2, .002, -(B2R * C + b2h / 2)); floorTex2.uScale = COLS; floorTex2.vScale = B1R - B2R;
  ground2.material = mat('floor2M', { tex: floorTex2, spec: new C3(.15, .15, .15) }); ground2.receiveShadows = true;
  const ceil2 = B.MeshBuilder.CreatePlane('ceil2', { width: COLS * C, height: b2h }, scene);
  ceil2.position.set(COLS * C / 2, T.wallH - .002, -(B2R * C + b2h / 2)); ceil2.rotation.x = -Math.PI / 2;
  ceil2.material = mat('ceil2M', { color: hex('#55595b') });
  const wallM2 = mat('wallM2', { tex: wallTex2 }), walls2 = [];
  const wallM = mat('wallM', { tex: wallTex }), walls = [];
  const wallM3 = mat('wallM3', { tex: wallTex3, spec: new C3(.1, .1, .1) }), walls3 = [];
  const wallM4 = mat('wallM4', { tex: wallTex4 }), walls4 = [];
  const glassW = mat('glassW', { color: hex('#cfe8ff'), emissive: hex('#14283a'), alpha: .25, spec: new C3(.9, .9, .9) });
  // 地下1階の「地上への階段」：階段室の中は壁をくりぬく（HOLLOW）。まわりの壁は、見えるように必ず作る（FORCE_WALL）
  const HOLLOW = new Set(['13,35', '13,36', '14,36']), FORCE_WALL = new Set(['13,37', '14,37', '15,36']);
  SY.MAP.forEach((line, row) => [...line].forEach((ch, col) => {
    if (ch !== '#') return;
    if (HOLLOW.has(col + ',' + row)) return;
    // まわりがすべて壁のマスは作らない（見えないので）
    const open = FORCE_WALL.has(col + ',' + row) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const l = SY.MAP[row + b]; return l && l[col + a] && l[col + a] !== '#'; });
    if (!open) return;
    const w = B.MeshBuilder.CreateBox('w', { size: C, height: T.wallH }, scene);
    const p = SY.cellPos(col, row); w.position.set(p.x, T.wallH / 2, p.z);
    const ofFloor = [walls, walls2, walls3, walls4], fl = SY.floorOf(row);
    ofFloor[fl - 1].push(w);
    if (row && SY.floorOf(row - 1) !== fl) {   // 階の境の壁：北がわの面は、となりの階（番号が 1 つ小さい階）の模様にする
      const skin = B.MeshBuilder.CreateBox('w', { width: C, height: T.wallH, depth: .006 }, scene);
      skin.position.set(p.x, T.wallH / 2, p.z + C / 2); ofFloor[fl - 2].push(skin);
    }
  }));
  const glassFrM = mat('glassFrM', { color: hex('#e4e9ec'), spec: new C3(.2, .2, .2) });
  // ガラスの壁（g）：向こうが見える。ちくわ君からも見える
  SY.MAP.forEach((line, row) => [...line].forEach((ch, col) => {
    if (ch !== 'g') return;
    const p = SY.cellPos(col, row), w = B.MeshBuilder.CreateBox('glassWall', { width: C, height: T.wallH, depth: .06 }, scene);
    w.position.set(p.x, T.wallH / 2, p.z); w.material = glassW; w.checkCollisions = true; w.isPickable = false;
    const fr = B.MeshBuilder.CreateBox('glassFrame', { width: C, height: .08, depth: .1 }, scene); fr.position.set(p.x, T.wallH - .04, p.z); fr.material = glassFrM;
    const fr2 = fr.clone('glassFrame2'); fr2.position.y = .04;
  }));
  /* 壁の模様の向きをそろえる：箱の UV は面ごとに向きがちがう（北の面は上下逆、東西の面は横倒し）ので、面の向きと高さから作り直す。
     横は 2m で 1 枚、縦は壁の高さで 1 枚。V は 1＝天井・0＝床。wallM・wallM2 は surfaces.js の画像（上下を返さずに読む）なので逆にする。 */
  function wallUV(me, photo) {
    const P = me.getVerticesData(B.VertexBuffer.PositionKind), N = me.getVerticesData(B.VertexBuffer.NormalKind), U = Array.from(me.getVerticesData(B.VertexBuffer.UVKind));
    for (let i = 0; i < N.length / 3; i++) {
      if (Math.abs(N[i * 3 + 1]) > .5) continue;
      const v = (P[i * 3 + 1] + me.position.y) / T.wallH;
      U[i * 2] = (Math.abs(N[i * 3]) > .5 ? P[i * 3 + 2] + me.position.z : P[i * 3] + me.position.x) / C; U[i * 2 + 1] = photo ? 1 - v : v;
    }
    me.setVerticesData(B.VertexBuffer.UVKind, U);
  }
  for (const [ws, wm] of [[walls, wallM], [walls2, wallM2], [walls3, wallM3], [walls4, wallM4]]) {
    const wallMesh = B.Mesh.MergeMeshes(ws, true, true);
    wallUV(wallMesh, wm === wallM || wm === wallM2);
    wallMesh.material = wm; wallMesh.checkCollisions = true; wallMesh.receiveShadows = true;
  }

  /* ---------- 置いてある物 ---------- */
  function box(w, h, d, m, x, y, z, o = {}) {
    const me = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene);
    me.material = m; me.position.set(x, y, z); me.receiveShadows = true;
    if (o.parent) me.parent = o.parent;
    if (o.solid) me.checkCollisions = true;
    if (o.kind) { me.metadata = { kind: o.kind }; targets.push(me); }
    if (o.cast !== false) casters.push(me);
    return me;
  }
  function solid(w, h, d, x, z) {            // 見えない当たり判定の箱
    const me = B.MeshBuilder.CreateBox('col', { width: w, height: h, depth: d }, scene);
    me.position.set(x, h / 2, z); me.isVisible = false; me.isPickable = false; me.checkCollisions = true;
    return me;
  }
  // 乗れる物：横の広がり（x0〜x1・z0〜z1）と上面の高さ top、乗っているあいだ当たりを切る mesh
  const plats = [];
  function platform(key, x, z, w, d, top, meshes) { plats.push({ key, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top, meshes }); }
  const at = (col, row, dx, dz) => SY.cellPos(col, row, dx, dz);
  function hitbox(w, h, d, x, y, z, meta) {   // 見えない「調べる」の当たり（小さい物を調べやすくする）
    const me = B.MeshBuilder.CreateBox('hit', { width: w, height: h, depth: d }, scene);
    me.position.set(x, y, z); me.visibility = 0; me.metadata = meta; return me;
  }

  /* GLB の置き物（Blender 製。assets/models/。読めないときは箱のまま）。正面は GLB の +Z → ここでは ry で向きを決める。
     hide の箱は見えなくする（当たり・調べる用には残す）。 */
  const DOOR_RY = Math.PI;   // 扉の GLB の向き（Blender の +X が hinge の +X になるように。試験で確かめる）
  const TANK_RY = 2 * Math.PI / 3;   // 割れた培養槽の向き（割れた穴が入り口の方を向くように）
  const GLB_RY = { locker: Math.PI / 2, safe: -Math.PI / 2 };   // 試験で向きを確かめる
  const glbBox = {};
  let glbNow = 0; const glbWait = [];
  const glbTurn = () => new Promise(ok => { if (!PHONE || glbNow < T.mobile.load) { glbNow++; ok(); } else glbWait.push(ok); });   // スマホは少しずつ読む
  const glbDone = () => { const n = glbWait.shift(); if (n) n(); else glbNow--; };
  function glbLoad(file) {
    if (!glbBox[file]) glbBox[file] = glbTurn().then(() => B.SceneLoader.LoadAssetContainerAsync('assets/models/', file, scene)).finally(glbDone).then(c => {
      c.meshes.forEach(me => { if (me.material) { me.material.maxSimultaneousLights = 10; if (me.material.subMaterials) me.material.subMaterials.forEach(sm => { sm.maxSimultaneousLights = 10; }); } });
      return c;
    });
    return glbBox[file];
  }
  function placeGLB(file, x, y, z, ry, hide = [], o = {}) {
    if (!B.SceneLoader || !B.SceneLoader.LoadAssetContainerAsync) return null;
    const holder = new B.TransformNode('glb_' + file, scene);
    holder.position.set(x, y, z); holder.rotation.y = ry; if (o.scale) holder.scaling.setAll(o.scale);
    glbLoad(file).then(c => {   // 同じ GLB は 1 回だけ読み、形・絵・材質を共有して複製する（1.1.1。前は置くたびに絵まで読みこんで、スマホのメモリーを使いすぎていた）
      if (holder.isDisposed()) return;   // 読み込み中に親ごと消えた（別のキャラのモードで消した倒れたロッカーなど）
      const inst = c.instantiateModelsToScene(n => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0], r = { meshes: [root, ...root.getChildMeshes()] }; root.parent = holder;
      r.meshes.forEach(me => {
        me.isPickable = false; me.receiveShadows = true;
        if (typeof sg !== 'undefined' && sg) sg.addShadowCaster(me);
      });
      hide.forEach(h => { h.visibility = 0; const ci = casters.indexOf(h); if (ci >= 0) casters.splice(ci, 1); if (typeof sg !== 'undefined' && sg) sg.removeShadowCaster(h); });
      if (o.shadow !== false) footShadow(holder, r.meshes);
      if (o.onLoad) o.onLoad(r);
    }).catch(e => console.warn('GLB を読めませんでした', file, e));
    return holder;
  }

  /* 同じ GLB をたくさん置く（扉・扉の枠）。1 回だけ読んで、instantiateModelsToScene で複製する。parent を付けると、その子（扉の hinge など）になる。 */
  function instGLB(file, x, y, z, ry, hide = [], o = {}) {
    if (!B.SceneLoader || !B.SceneLoader.LoadAssetContainerAsync) return null;
    const holder = new B.TransformNode('glbi_' + file, scene);
    if (o.parent) holder.parent = o.parent;
    holder.position.set(x, y, z); holder.rotation.y = ry;
    glbLoad(file).then(c => {
      const inst = c.instantiateModelsToScene(n => n, false);
      inst.rootNodes.forEach(rn => { rn.parent = holder; rn.getChildMeshes().forEach(me => {
        me.isPickable = false; me.receiveShadows = true;
        if (o.shadow !== false && typeof sg !== 'undefined' && sg) sg.addShadowCaster(me);   // 枠などは影を落とさない（重さの手当て）
      }); });
      hide.forEach(h => { h.visibility = 0; const ci = casters.indexOf(h); if (ci >= 0) casters.splice(ci, 1); if (typeof sg !== 'undefined' && sg) sg.removeShadowCaster(h); });
      if (o.shadow !== false) footShadow(holder, inst.rootNodes.flatMap(rn => rn.getChildMeshes()));
      if (o.onLoad) o.onLoad(inst);
    }).catch(e => console.warn('GLB を読めませんでした', file, e));
    return holder;
  }

  /* 床に置いた物の足もとの影（やわらかい黒いにじみ）。1 枚の板を複製するので、描く手間はほとんど増えない。
     床から浮いた物・平らな物・大きい部屋の部品（4m 以上）・扉などの子・チュートリアルの部屋（x が大きい）には付けない。 */
  const footSrc = B.MeshBuilder.CreateGround('foot', { width: 1, height: 1 }, scene);
  { const t = new B.DynamicTexture('footT', { width: 128, height: 128 }, scene, true), c = t.getContext(), im = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const f = v => { const q = Math.min(1, (1 - Math.abs(v / 63.5 - 1)) / .34); return q * q * (3 - 2 * q); }; im.data[(y * 128 + x) * 4 + 3] = 255 * f(x) * f(y); }
    c.putImageData(im, 0, 0); t.hasAlpha = true; t.update();
    const m = mat('footM', { color: C3.Black() }); m.opacityTexture = t; m.alpha = .62; m.disableLighting = true; footSrc.material = m; footSrc.isVisible = false; footSrc.isPickable = false; }
  function footShadow(holder, meshes) {
    if (holder.parent || holder.isDisposed() || holder.position.x > 300 || Math.abs(holder.position.y) > .9) return;
    const inv = B.Matrix.Invert(holder.computeWorldMatrix(true)), mn = new V3(9, 9, 9), mx = new V3(-9, -9, -9), v = new V3();
    meshes.forEach(me => {
      if (!me.getTotalVertices || !me.getTotalVertices()) return;
      const w = me.computeWorldMatrix(true).multiply(inv), bb = me.getBoundingInfo().boundingBox, a = new V3(9, 9, 9), z = new V3(-9, -9, -9);
      bb.vectors.forEach(p => { V3.TransformCoordinatesToRef(p, w, v); a.minimizeInPlace(v); z.maximizeInPlace(v); });
      if (z.y - a.y < .02) return;   // 水たまりなどの平らな物は数えない
      mn.minimizeInPlace(a); mx.maximizeInPlace(z);
    });
    const s = holder.scaling.y, w = mx.x - mn.x, d = mx.z - mn.z, y0 = holder.position.y + mn.y * s;
    if (y0 > .1 || y0 < -.3 || (mx.y - mn.y) * s < .05 || w <= 0 || Math.max(w, d) * s > 4) return;
    const f = footSrc.createInstance('foot'), pad = Math.min(.36, .08 + Math.min(w, d) * .3);
    f.parent = holder; f.position.set((mn.x + mx.x) / 2, (.008 - holder.position.y) / s, (mn.z + mx.z) / 2); f.scaling.set(w + pad, 1, d + pad); f.isPickable = false;
  }

  // 監禁部屋：ベッド・鎖・バケツ・カレンダー
  let p = at(1, 1, -.22, .5);
  const bedBase = box(1, .35, 2, metal, p.x, .2, p.z, { solid: true });
  const bedTop = box(.9, .12, 1.9, cloth, p.x, .43, p.z, { kind: 'bed' });
  platform('bed', p.x, p.z, 1, 2, .49, [bedBase]);
  placeGLB('bed.glb', p.x, 0, p.z, 0, [bedBase, bedTop]);
  p = at(1, 3, -.45, 0);
  const chainParts = [box(.06, .3, .3, metal, p.x, .6, p.z, { kind: 'chain' })];
  for (let i = 0; i < 5; i++) {
    const r = B.MeshBuilder.CreateTorus('chain', { diameter: .1, thickness: .025, tessellation: 10 }, scene);
    r.material = metal; r.position.set(p.x + .1 + i * .09, .45 - i * .09, p.z); r.rotation.z = Math.PI / 2 * (i % 2); r.rotation.x = Math.PI / 2;
    r.metadata = { kind: 'chain' }; targets.push(r); chainParts.push(r);
  }
  placeGLB('chain.glb', p.x - .1, 0, p.z, Math.PI, chainParts);
  hitbox(1.0, .8, .5, p.x + .35, .4, p.z, { kind: 'chain' });
  p = at(3, 3, .2, .2);
  const bucket = B.MeshBuilder.CreateCylinder('bucket', { height: .35, diameterTop: .36, diameterBottom: .28 }, scene);
  bucket.material = metal; bucket.position.set(p.x, .175, p.z); bucket.metadata = { kind: 'bucket' }; targets.push(bucket); casters.push(bucket);
  placeGLB('bucket.glb', p.x, 0, p.z, 2.2, [bucket]);
  hitbox(.8, .7, .8, p.x, .35, p.z, { kind: 'bucket' });
  p = at(2, 1, 0, -.49);
  const cal = B.MeshBuilder.CreatePlane('cal', { width: .4, height: .55, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
  cal.material = paper; cal.position.set(p.x, 1.7, p.z); cal.metadata = { kind: 'calendar' }; targets.push(cal);

  // 第2監禁室（β0.8.0）：ベッド・鎖（がたすの監禁部屋と同じ bed.glb・chain.glb）。倉庫の倒れた棚（珍光のときだけ。SY.begin で決める）
  p = at(17, 8, .225, .05);   // 東の壁（x=36）ぎわ・南北向き。北の壁（z=-16）から 5cm あける
  const bedBase2 = box(1, .35, 2, metal, p.x, .2, p.z, { solid: true });
  const bedTop2 = box(.9, .12, 1.9, cloth, p.x, .43, p.z, { kind: 'bed' });
  platform('bed', p.x, p.z, 1, 2, .49, [bedBase2]);
  placeGLB('bed.glb', p.x, 0, p.z, Math.PI, [bedBase2, bedTop2]);   // 頭は北（+z）
  p = at(17, 9, .45, .15);    // 東の壁、ベッドの足もとの南（z≈-19.3）
  const chainParts2 = [box(.06, .3, .3, metal, p.x, .6, p.z, { kind: 'chain' })];
  for (let i = 0; i < 4; i++) {
    const r = B.MeshBuilder.CreateTorus('chain', { diameter: .1, thickness: .025, tessellation: 10 }, scene);
    r.material = metal; r.position.set(p.x - .1 - i * .09, .45 - i * .09, p.z); r.rotation.z = Math.PI / 2 * (i % 2); r.rotation.x = Math.PI / 2;
    r.metadata = { kind: 'chain' }; targets.push(r); chainParts2.push(r);
  }
  placeGLB('chain.glb', p.x + .1, 0, p.z, 0, chainParts2);
  hitbox(1.0, .8, .5, p.x - .35, .4, p.z, { kind: 'chain' });
  p = at(2, 10, .1, .05);
  // 倒れたロッカー（locker.glb を横に倒して heavy の子にする。heavy は見えない。押すと moveShelf で heavy ごと動く）
  const heavy = box(1.7, .35, .6, metal, p.x, .2, p.z, { kind: 'heavy' });
  const heavyHb = hitbox(1.8, .8, .9, p.x, .4, p.z, { kind: 'heavy' });
  const heavyLocker = placeGLB('locker.glb', 0, 0, 0, 0, [heavy]);
  heavyLocker.parent = heavy; heavyLocker.rotation.z = Math.PI / 2;   // 頭は −x、扉は +z（北＝入口側）
  function heavyPose(tilt) {   // heavy をかたむけたとき、ロッカーの体（太さ .6）が床にのるように高さを合わせる
    heavy.rotation.z = tilt; heavyLocker.position.set(1, .3 + (Math.sin(tilt) - .2) / Math.cos(tilt), 0);
  }
  heavyPose(.12);

  // 研究室：机・びん
  const glassG = mat('glassG', { color: hex('#2f6b3a'), emissive: hex('#1d5a28'), alpha: .85 });
  for (const [col, row] of [[7, 2], [10, 2], [12, 1]]) {
    p = at(col, row);
    const deskParts = [box(1.6, .06, .8, metal, p.x, .78, p.z, { kind: 'desk' })];
    for (const [x, z] of [[-.75, -.35], [.75, -.35], [-.75, .35], [.75, .35]]) deskParts.push(box(.05, .78, .05, metal, p.x + x, .39, p.z + z));
    placeGLB('desk_office.glb', p.x, 0, p.z, col % 2 ? Math.PI : 0, deskParts);
    platform('desk', p.x, p.z, 1.6, .8, .81, [solid(1.6, .85, .8, p.x, p.z)]);
    for (let i = 0; i < 3; i++) {
      const b = B.MeshBuilder.CreateCylinder('bottle', { height: rnd(.16, .26), diameter: .08 }, scene);
      b.material = glassG; b.position.set(p.x + rnd(-.6, .6), .9, p.z + rnd(-.25, .25)); b.metadata = { kind: 'bottle' }; targets.push(b);
    }
    box(.21, .01, .3, paper, p.x - .3, .815, p.z + .1, { kind: 'desk', cast: false });
  }

  // 倉庫：ロッカー・棚
  const lockers = [];
  for (let i = 0; i < 5; i++) { p = at(1, 8, -.35, i * .32); lockers.push({ x: p.x, z: p.z }); const lb = box(.6, 2, .6, metal, p.x, 1, p.z, { solid: true, kind: i === 4 ? 'lockerBack' : 'locker' }); placeGLB('locker.glb', p.x, 0, p.z, GLB_RY.locker, [lb]); }
  for (const [col, row] of [[4, 8], [6, 10], [4, 10]]) {
    p = at(col, row);
    // 段ボール箱の積み山（Blender 製 cardboard.py）：1 個 幅.78×奥行.48×高さ.58、横 2 個 × 3 段 = 6 個で 幅1.6×高さ1.74。3 山で 18 個。
    // 当たり判定（solid）と調べる対象（kind 'shelf'）は元の板の箱のまま。見た目だけ隠す。ずれは座標から決める（毎回同じ）。
    const pileHide = [box(1.6, 1.8, .5, wood, p.x, .9, p.z, { solid: true, kind: 'shelf' })];
    for (let i = 0; i < 3; i++) pileHide.push(box(rnd(.3, .5), .3, .35, mat('cb', { color: hex('#7a5a34') }), p.x + rnd(-.5, .5), .2 + i * .6, p.z + .02, { kind: 'shelf' }));
    const hs = (a, b) => { const v = Math.sin((p.x * 12.9898 + p.z * 78.233 + a * 37.719 + b * 4.581)) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };   // -1〜1（座標と箱の番号から決まる）
    for (let layer = 0; layer < 3; layer++) for (let side = 0; side < 2; side++) {
      const k = 1 + layer * .6;   // 上の段ほどずれが大きい
      let bx = p.x + (side ? .41 : -.41) + hs(layer, side) * .03 * k, bz = p.z + hs(layer + 5, side) * .02 * k, ry = hs(layer + 9, side) * (4 * Math.PI / 180) * k, tilt = 0, by = layer * .58;
      if (layer === 2 && side === 1) { bx += .09; bz += .03; ry = .3; tilt = -.1; by += .015; }   // いちばん上の 1 個が斜めにずれて落ちかけている
      const h = instGLB((layer + side + (p.x > 0 ? 1 : 0) + Math.round(p.z)) % 2 ? 'cardboard_a.glb' : 'cardboard_b.glb', bx, by, bz, ry, layer === 0 && side === 0 ? pileHide : []);
      if (h) h.rotation.z = tilt;
    }
  }

  /* 半透明の GLB（ガラス・液体・泡）の描く順番と影。うしろの液 → 泡 → 前の液・液面 → 内がわの膜 → ガラスの順（alphaIndex が小さいほど先）。
     半透明の物は影を落とさない。glow に「緑に光る材質」を集める（培養槽の脈打ち用）。 */
  function glassOrder(meshes, glow) {
    meshes.forEach(me => {
      const src = me.sourceMesh || me, mn = me.material ? me.material.name : '';
      let k = -1;
      if (me.name.indexOf('liq_back') >= 0) k = 0;
      else if (mn === 'mat_spill') k = 0;
      else if (mn === 'mat_bubbles') k = 1;
      else if (mn === 'mat_liquid' || mn === 'mat_liq_body' || mn === 'mat_liq_surface' || mn === 'mat_liq_line') k = 2;
      else if (mn === 'mat_film') k = 3;
      else if (mn === 'mat_glass' || mn === 'mat_glass_shard') k = 4;
      if (k < 0) return;
      src.alphaIndex = k; me.alphaIndex = k;
      const gm = me.material;
      if (gm && gm.albedoColor && !gm._glassFix) {   // 白飛びを防ぐ：ガラスと液は、当たった光をそのまま明るい面にしない（色を暗くし、ふちほど濃く見せる）
        gm._glassFix = true; gm.useRadianceOverAlpha = gm.useSpecularOverAlpha = false;
        if (k === 4) {
          gm.albedoColor = new C3(.05, .09, .07); gm.alpha = mn === 'mat_glass_shard' ? .5 : .3; gm.emissiveColor = new C3(.03, .06, .045); gm.roughness = .12;
          gm.useAlphaFresnel = true;
        } else if (mn !== 'mat_bubbles') gm.albedoColor = gm.albedoColor.scale(.4);
      }
      if (typeof sg !== 'undefined' && sg) sg.removeShadowCaster(me);
      if (glow && me.material && (mn === 'mat_liquid' || mn === 'mat_spill') && !glow.some(g => g.m === me.material)) glow.push({ m: me.material, base: me.material.emissiveColor.clone() });
    });
  }

  // 培養室：割れた培養槽と緑の光
  p = at(11, 9);
  const tankM = mat('tank', { color: hex('#7fd08a'), emissive: hex('#1f6b2c'), alpha: .22, spec: new C3(.6, .6, .6) });
  const tankGlow = [], tankSpills = [];   // GLB の緑に光る材質（脈打つ）・古い緑の水たまり
  const tank = B.MeshBuilder.CreateCylinder('tank', { height: 2.2, diameter: 1.4, tessellation: 24 }, scene);
  tank.material = tankM; tank.position.set(p.x, 1.4, p.z); tank.metadata = { kind: 'tank' }; targets.push(tank);
  const tankBase = box(1.7, .3, 1.7, metal, p.x, .15, p.z, { solid: true, kind: 'tank' });
  const tankTop = box(1.7, .25, 1.7, metal, p.x, 2.62, p.z, { kind: 'tank' });
  solid(1.6, 2.5, 1.6, p.x, p.z);
  for (let i = 0; i < 9; i++) {
    const s = box(rnd(.05, .18), .01, rnd(.05, .2), tankM, p.x + rnd(-1.5, 1.5), .01, p.z + rnd(-1.5, -.8), { cast: false });
    s.rotation.y = rnd(0, 3); tankSpills.push(s);
  }
  // Blender 製の割れた培養槽（dev/blender/tanks.py）。古い円柱・台・水たまりは見えなくして、調べる当たりとして残す
  placeGLB('culture_tank_broken.glb', p.x, 0, p.z, TANK_RY, [tank, tankBase, tankTop, ...tankSpills], { onLoad: r => glassOrder(r.meshes, tankGlow) });
  const tankLight = new B.PointLight('tankL', new V3(p.x, 1.2, p.z), scene);
  tankLight.diffuse = hex('#5dff7a'); tankLight.range = 7; tankLight.intensity = .7;

  // 研究室：金庫
  p = at(13, 3, .08, 0);
  const safeM = mat('safeM', { color: hex('#3b4340'), spec: new C3(.3, .3, .3) });
  const safeBox = box(.7, .9, .6, safeM, p.x, .45, p.z, { solid: true, kind: 'safe' });
  const safeFront = box(.02, .5, .5, mat('safeF', { color: hex('#222826') }), p.x - .36, .55, p.z, { kind: 'safe', cast: false });
  let safeGlbLamp = null;
  placeGLB('safe.glb', p.x, 0, p.z, GLB_RY.safe, [safeBox, safeFront], { onLoad: r => { safeGlbLamp = r.meshes.map(me => me.material).flatMap(mm => mm && mm.subMaterials ? mm.subMaterials : [mm]).find(mm => mm && mm.name === 'mat_lamp_red') || null; safeLamp.visibility = 0; } });
  const safeLamp = B.MeshBuilder.CreateSphere('safeLamp', { diameter: .05 }, scene);
  safeLamp.position.set(p.x - .38, .72, p.z - .15); safeLamp.metadata = { kind: 'safe' }; targets.push(safeLamp);
  const lampRedM = mat('lampR', { color: C3.Black(), emissive: hex('#d23a2a') }), lampGreenM = mat('lampG', { color: C3.Black(), emissive: hex('#4dff7a') });
  lampRedM.disableLighting = lampGreenM.disableLighting = true;
  safeLamp.material = lampRedM;
  const setSafeLamp = g => { safeLamp.material = g ? lampGreenM : lampRedM; if (safeGlbLamp) safeGlbLamp.emissiveColor = g ? hex('#4dff7a') : hex('#d23a2a'); };
  hitbox(1.1, 1.2, 1.2, p.x - .2, .6, p.z, { kind: 'safe' });

  // 廊下：配電盤（南の壁）
  p = at(9, 6, 0, .455);
  const panelBox = box(.8, .9, .1, safeM, p.x, 1.4, p.z, { kind: 'panel', cast: false });
  const panelFace = box(.62, .72, .02, mat('panelF', { color: hex('#262b28') }), p.x, 1.4, p.z + .0 - .06, { kind: 'panel', cast: false });
  placeGLB('panel.glb', p.x, .95, p.z - .05, 0, [panelBox, panelFace]);
  const panelLamp = B.MeshBuilder.CreateSphere('panelLamp', { diameter: .07 }, scene);
  panelLamp.position.set(p.x - .22, 1.7, p.z + .075); panelLamp.material = lampRedM; panelLamp.metadata = { kind: 'panel' }; targets.push(panelLamp);
  hitbox(1.1, 1.3, .9, p.x, 1.4, p.z + .05, { kind: 'panel' });

  // 非常階段：床の奥が暗い下り口になっている
  p = at(12, 12, 0, .25);
  const holeM = mat('holeM', { color: C3.Black() }); holeM.disableLighting = true;
  const stairHole = B.MeshBuilder.CreatePlane('stairHole', { width: 1.7, height: 1.1 }, scene);
  stairHole.material = holeM; stairHole.position.set(p.x, .006, p.z); stairHole.rotation.x = Math.PI / 2; stairHole.isPickable = false;
  const stairRails = [];
  for (const sx of [-1, 1]) { const r = B.MeshBuilder.CreateCylinder('rail', { height: 1.2, diameter: .04 }, scene); r.material = metal; r.rotation.x = Math.PI / 2; r.position.set(p.x + sx * .85, .95, p.z); stairRails.push(r); }
  placeGLB('stairs_b3.glb', p.x, 0, p.z, 0, [stairHole, ...stairRails]);   // 非常階段の下り口（Blender 製。doors.py。下りは南。手すりが斜めに沈む）
  const exitLamp = B.MeshBuilder.CreateSphere('exitLamp', { diameter: .1 }, scene);
  { const q = at(12, 11, 0, -.46); exitLamp.position.set(q.x + .9, 2.5, q.z); }
  exitLamp.material = lampRedM;

  /* ---------- 扉（マップの A〜Z。開くと蝶番を軸に回る） ---------- */
  const doorM = mat('doorM', { color: hex('#3d3a33'), spec: new C3(.2, .2, .2) });
  const knobM = mat('knobM', { color: hex('#9a8a6a'), spec: new C3(.6, .5, .3) });
  const doorM2 = mat('doorM2', { color: hex('#8c9499'), spec: new C3(.4, .4, .4) });
  const stripeTex = tex('stripe', x => { for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#1a1a14' : '#c9a12a'; x.beginPath(); x.moveTo(i * 32 - 64, 256); x.lineTo(i * 32, 256); x.lineTo(i * 32 + 64, 0); x.lineTo(i * 32, 0); x.fill(); } }, 2, 1);
  const stripeM = mat('stripeM', { tex: stripeTex });
  const doorM3 = mat('doorM3', { color: hex('#f4f6f8'), spec: new C3(.3, .3, .3) }), doorM4 = mat('doorM4', { color: hex('#7a5232'), spec: new C3(.12, .12, .12) });
  const doors = {};
  SY.MAP.forEach((line, row) => [...line].forEach((ch, col) => {
    const d = SY.DOORS[ch]; if (!d) return;
    const q = SY.cellPos(col, row), fl = SY.floorOf(row), f2 = fl >= 2, wM = [wallM, wallM2, wallM3, wallM4][fl - 1];
    const vert = (line[col - 1] || '#') !== '#' && (line[col + 1] || '#') !== '#';   // 左右が部屋＝縦の壁の扉（β0.8.0 の H）
    // 扉の両わきと上の壁（通り道は幅 1.2m・高さ 2.2m）
    for (const sx of [-1, 1]) {
      const jamb = vert ? box(C, T.wallH, (C - 1.2) / 2, wM, q.x, T.wallH / 2, q.z + sx * (C + 1.2) / 4, { solid: true, cast: false })
        : box((C - 1.2) / 2, T.wallH, C, wM, q.x + sx * (C + 1.2) / 4, T.wallH / 2, q.z, { solid: true, cast: false });
      wallUV(jamb, fl <= 2);
    }
    const lintel = vert ? box(C, T.wallH - 2.2, 1.2, wM, q.x, 2.2 + (T.wallH - 2.2) / 2, q.z, { cast: false })
      : box(1.2, T.wallH - 2.2, C, fl === 2 ? stripeM : wM, q.x, 2.2 + (T.wallH - 2.2) / 2, q.z, { cast: false });
    if (vert || fl !== 2) wallUV(lintel, fl <= 2);
    const hinge = new B.TransformNode('hinge', scene), base = vert ? Math.PI / 2 : 0;
    if (vert) hinge.position.set(q.x, 0, q.z + .6); else hinge.position.set(q.x - .6, 0, q.z);
    hinge.rotation.y = base;
    const panel = box(1.2, 2.2, .08, [doorM, doorM2, doorM3, doorM4][fl - 1], .6, 1.1, 0, { parent: hinge, solid: true });
    // 地下2階の扉：カードリーダーのランプ（赤 → 開くと緑）を両側に
    let led = null;
    if (f2 && !d.open) {
      led = [];
      for (const sz of [-1, 1]) {
        const rb = box(.14, .22, .04, metal, q.x + .82, 1.3, q.z + sz * (C / 2 + .02), { cast: false });
        placeGLB('card_reader.glb', q.x + .82, 1.3, q.z + sz * C / 2, sz > 0 ? 0 : Math.PI, [rb]);
        const l = B.MeshBuilder.CreateSphere('led', { diameter: .03 }, scene); l.material = lampRedM; l.position.set(q.x + .82, 1.4, q.z + sz * (C / 2 + .052)); led.push(l);
      }
    }
    const knob = B.MeshBuilder.CreateSphere('knob', { diameter: .09 }, scene); knob.parent = hinge; knob.position.set(1.05, 1.0, -.07); knob.material = knobM;
    const knob2 = knob.clone('knob2'); knob2.position.z = .07;
    // 札（扉の名前）
    const plate = box(.36, .12, .01, mat('plate', { color: hex('#b9b29a') }), .6, 1.75, -.05, { parent: hinge, cast: false });
    [panel, knob, knob2, plate].forEach(m => { m.metadata = { kind: 'door', door: ch }; });
    if (ch === 'I') panel.material = glassW;
    doors[ch] = { hinge, panel, open: false, t: 0, led, base, col, row };
    // Blender 製の扉（階ごとに 1 つ。dev/blender/doors.py）。ちょうつがい側の端が原点なので hinge の子にして、開閉・体当たり・復元で一緒に回る。
    // 当たり判定と「調べる」の対象は元の panel などのまま。見た目だけ隠す（読めなかったら箱のまま）。扉 I（ガラス）は panel を残す。
    const dglb = ch === 'G' ? 'door_b2_cargo.glb' : ch === 'I' ? 'door_b1_glass.glb' : ch === 'Q' ? 'door_f1_exit.glb' : ['door_b3.glb', 'door_b2.glb', 'door_b1.glb', 'door_f1.glb'][fl - 1];
    instGLB(dglb, 0, 0, 0, DOOR_RY, ch === 'I' ? [knob, knob2, plate] : [panel, knob, knob2, plate], { parent: hinge });
    instGLB(['frame_b3.glb', 'frame_b2.glb', 'frame_b1.glb', 'frame_f1.glb'][fl - 1], q.x, 0, q.z, vert ? Math.PI / 2 : 0, [], { shadow: false });
  }));
  for (const ch in SY.DOORS) if (SY.DOORS[ch].open) openDoor(ch, true);   // はじめから開いている扉（会議室・応接室・事務室）

  /* ---------- 拾える物（メモ） ---------- */
  const pickups = {};
  SY.PICKUPS.forEach(pk => {
    const q = SY.cellPos(pk.col, pk.row, pk.dx, pk.dz);
    let m;
    if (SY.ITEMS[pk.item].kind === 'key') {
      m = B.MeshBuilder.CreateBox('keyP', { width: .1, height: .02, depth: .035 }, scene);
      m.material = mat('keyM', { color: hex('#d8b24a'), emissive: hex('#5a4210'), spec: new C3(.8, .7, .4) });
      m.position.set(q.x, pk.y + .01, q.z); m.rotation.y = Math.random() * 3;
    } else if (pk.item === 'radio') {
      m = B.MeshBuilder.CreateBox('radio', { width: .07, height: .03, depth: .16 }, scene);
      m.material = mat('radioM', { color: hex('#2b2e2a'), emissive: hex('#0a0c0a'), spec: new C3(.4, .4, .4) });
      m.position.set(q.x, pk.y + .015, q.z); m.rotation.y = .6;
      const ant = B.MeshBuilder.CreateCylinder('ant', { height: .1, diameter: .012 }, scene); ant.material = m.material; ant.parent = m; ant.position.set(.02, .0, -.1); ant.rotation.x = Math.PI / 2;
      const led = B.MeshBuilder.CreateSphere('rled', { diameter: .015 }, scene); led.material = lampRedM; led.parent = m; led.position.set(-.02, .016, .05);
    } else if (SY.ITEMS[pk.item].kind === 'tool') {
      m = B.MeshBuilder.CreateCylinder('tool', { height: .12, diameter: .035 }, scene);
      m.material = mat('toolM', { color: hex('#c9a24a'), emissive: hex('#4a3a10'), spec: new C3(.6, .6, .5) });
      m.position.set(q.x, pk.y, q.z); m.rotation.set(Math.PI / 2, 0, Math.random() * 3);
    } else {
      m = B.MeshBuilder.CreatePlane('memo', { width: .21, height: .28, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      m.material = mat('memoM', { color: hex('#e8e0c8'), emissive: hex('#2a2618') });
      m.position.set(q.x, pk.y + .002, q.z); m.rotation.set(Math.PI / 2, 0, Math.random() * 3);
    }
    const gf = SY.ITEMS[pk.item].kind === 'key' ? 'key_tank.glb' : SY.ITEMS[pk.item].kind === 'tool' ? 'fuse.glb' : null;
    if (gf) { m.visibility = 0; const gh = placeGLB(gf, q.x, SY.ITEMS[pk.item].kind === 'tool' ? 0 : pk.y, q.z, Math.random() * 6.28, [], { scale: 1.5 }); m.onDisposeObservable.add(() => gh && gh.dispose()); }
    const pid = pk.char ? pk.item + '-' + pk.char : pk.item;   // char があるものは、そのモードだけ（SY.begin で、ほかのモードの物は消す）
    m.metadata = { kind: 'pickup', item: pk.item, pid }; m.char = pk.char;
    const hb = hitbox(.5, .3, .5, q.x, pk.y + .15, q.z, m.metadata);
    m.onDisposeObservable.add(() => hb.dispose()); m.hb = hb;
    pickups[pid] = m;
  });

  /* ---------- 拾える物（装備・電池。β0.7.0） ---------- */
  const gears = {};
  SY.GEAR_AT.forEach(g => {
    const q = SY.cellPos(g.col, g.row, g.dx, g.dz), y = g.y, id = g.gear ? 'g:' + g.gear : 'b:' + g.bat, parts = [];
    const pm = (n, o) => mat(n, o);
    const bx = (w, h, d, m, x, yy, z) => { const b = B.MeshBuilder.CreateBox('gear', { width: w, height: h, depth: d }, scene); b.material = m; b.position.set(q.x + x, y + yy, q.z + z); parts.push(b); return b; };
    if (g.bat) {
      const c = B.MeshBuilder.CreateCylinder('bat', { height: .11, diameter: .04 }, scene);
      c.material = pm('batM', { color: hex('#3a8a4a'), emissive: hex('#103a18'), spec: new C3(.6, .6, .6) });
      c.position.set(q.x, y + .02, q.z); c.rotation.set(Math.PI / 2, 0, Math.random() * 3); parts.push(c);
      const c2 = c.clone('bat2'); c2.position.x += .05; parts.push(c2);
    } else if (g.gear === 'run' || g.gear === 'boots') {
      const m = g.gear === 'run' ? pm('runM', { color: hex('#2a4f88'), emissive: hex('#050a14') }) : pm('bootM', { color: hex('#1f2a22'), emissive: hex('#060a07') });
      const h = g.gear === 'boots' ? .3 : .09;
      [-.07, .07].forEach(x => { bx(.1, h, .27, m, x, h / 2, 0); });
    } else if (g.gear === 'coat') {
      bx(.45, .06, .35, pm('coatM', { color: hex('#e4e6e2'), emissive: hex('#2a2c2a') }), 0, .03, 0);
      bx(.12, .015, .08, pm('tagM', { color: hex('#3a6a9a') }), .12, .065, -.08);
    } else if (g.gear === 'lamp') {
      const t = B.MeshBuilder.CreateTorus('lampBand', { diameter: .2, thickness: .025, tessellation: 16 }, scene);
      t.material = pm('bandM', { color: hex('#222') }); t.position.set(q.x, y + .015, q.z); parts.push(t);
      const l = B.MeshBuilder.CreateCylinder('lampHead', { height: .05, diameter: .06 }, scene);
      l.material = pm('lampHM', { color: hex('#ddd'), emissive: hex('#556') }); l.position.set(q.x + .1, y + .03, q.z); l.rotation.z = Math.PI / 2; parts.push(l);
    } else if (g.gear === 'omamori') {
      bx(.06, .09, .015, pm('omaM', { color: hex('#b8222a'), emissive: hex('#4a0a0e') }), 0, .045, 0).rotation.x = -1.2;
    }
    parts.forEach(m => { m.isPickable = false; casters.push(m); });
    // Blender 製（dev/blender/gear.py）。読めたら上の仮の形を隠す。暗い所でも形が分かるように、ほんの少しだけ光らせる
    const gh = placeGLB(g.bat ? 'gear_bat.glb' : `gear_${g.gear}.glb`, q.x, y, q.z, Math.random() * 6.28, parts, { onLoad: r => r.meshes.forEach(me => { const mm = me.material; if (mm && mm.albedoColor && mm.emissiveColor && !mm.emissiveTexture && mm.emissiveColor.r + mm.emissiveColor.g + mm.emissiveColor.b < .01) { mm.emissiveTexture = mm.albedoTexture; mm.emissiveColor = mm.albedoTexture ? new C3(.05, .05, .05) : mm.albedoColor.scale(.05); } }) });
    const meta = g.bat ? { kind: 'battery', id } : { kind: 'gear', id, gear: g.gear };
    const hb = hitbox(.5, .35, .5, q.x, y + .17, q.z, meta);
    gears[id] = { parts, hb, gh };
  });
  function dropGear(id) { const g = gears[id]; if (!g) return; g.parts.forEach(m => m.dispose()); if (g.gh) g.gh.dispose(); g.hb.dispose(); delete gears[id]; }


  /* ---------- 地下2階の置き物 ---------- */
  const steel = mat('steel', { color: hex('#9aa3a8'), spec: new C3(.45, .45, .45) });
  const darkSteel = mat('darkSteel', { color: hex('#2c3135'), spec: new C3(.3, .3, .3) });
  const glassB = mat('glassB', { color: hex('#a8d8ff'), emissive: hex('#0c2a40'), alpha: .22, spec: new C3(.9, .9, .9) });
  const frostM = mat('frostM', { color: hex('#e4f4ff'), emissive: hex('#1c3446'), alpha: .5 });
  const corpseM = mat('corpseM', { color: hex('#3a444c'), emissive: hex('#06090c'), spec: new C3(.5, .55, .6) });
  const screenM = mat('screenM', { color: hex('#121518'), spec: new C3(.2, .2, .2) });   // 画面のふち・裏（絵は screenOn）
  const hides = lockers.map(l => ({ x: l.x, z: l.z, ex: l.x + 1, ez: l.z, yaw: Math.PI / 2, what: 'ロッカー' }));
  // 絵の中の文字：書体の読みこみが場面づくりに間に合わないので、読めたときに同じ絵をもう一度描く
  let inks = [];
  const ink = (t, draw) => { draw(); t.update(); if (inks) inks.push(() => { draw(); t.update(); }); };
  if (document.fonts && document.fonts.load) Promise.all(['700 20px "SY UI"', '700 20px "SY Title"'].map(f => document.fonts.load(f, '非常口'))).catch(() => { }).then(() => { const q = inks; inks = null; q.forEach(f => f()); }); else inks = null;
  function fitFont(c, text, size, max) {   // 幅 max におさまる大きさの文字にする（端末で書体の幅がちがっても切れない）
    const font = px => { c.font = `bold ${px}px "SY UI","Hiragino Sans","Noto Sans JP",sans-serif`; };
    font(size); const w = c.measureText(text).width; if (w > max) font(Math.floor(size * max / w));
  }
  function sign(text, x, y, z, ry, w = 1.6, h = .4, fg = '#e8ecef', bg = '#283036') {   // 研究施設の表示板
    const W = Math.round(128 * w / h), t = new B.DynamicTexture('sign', { width: W, height: 128 }, scene, true), c = t.getContext();   // 板と同じ縦横の比（文字がのびない）
    ink(t, () => { c.fillStyle = bg; c.fillRect(0, 0, W, 128); c.fillStyle = fg; fitFont(c, text, 56, W - 40);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, 66); });
    const m = mat('signM', { tex: t, emissive: new C3(.25, .25, .25) });
    const pl = B.MeshBuilder.CreatePlane('sign', { width: w, height: h }, scene); pl.material = m; pl.position.set(x, y, z); pl.rotation.y = ry; pl.isPickable = false;
    signs.push(pl);
  }
  const signs = [];
  // 非常階段の表示（緑）
  p = at(12, 12, 0, .49); sign('非常階段 B2 ↓', p.x, 2.2, p.z, Math.PI, 1.4, .35, '#d8ffe0', '#0f5a2a');

  // 除染室：天井のノズル・床の格子・除染ボタン・霧
  for (const [dx, dz] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) { const q = at(2, 15, dx, dz); const n = B.MeshBuilder.CreateCylinder('nozzle', { height: .2, diameterTop: .06, diameterBottom: .14 }, scene); n.material = steel; n.position.set(q.x, T.wallH - .1, q.z); n.metadata = { kind: 'nozzle' }; targets.push(n); n.visibility = 0; placeGLB('nozzle.glb', q.x, 0, q.z, 0, []); }
  const grateT = tex('grate', x => { x.fillStyle = '#26292b'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#5a6064'; for (let i = 0; i < 16; i++) { x.fillRect(i * 16, 0, 4, 256); x.fillRect(0, i * 16, 256, 4); } }, 6, 6);
  p = at(2, 15); const grate = B.MeshBuilder.CreateGround('grate', { width: 5.6, height: 5.6 }, scene); grate.position.set(p.x, .004, p.z); grate.material = mat('grateM', { tex: grateT }); grate.receiveShadows = true;
  placeGLB('decon_floor.glb', p.x, 0, p.z, 0, [grate]);   // 排水グレーチング・中央の排水口・外周の溝（Blender 製。読めたら平らな板 grate は隠れる）
  p = at(3, 16, 0, .47);
  const deconBody = box(.55, .7, .08, mat('deconM', { color: hex('#c9cfd2') }), p.x, 1.35, p.z, { kind: 'decon', cast: false });
  const deconBand = box(.6, .06, .09, stripeM, p.x, 1.74, p.z, { kind: 'decon', cast: false });
  const deconBtn = B.MeshBuilder.CreateCylinder('deconBtn', { height: .06, diameter: .16 }, scene);
  deconBtn.material = mat('deconBtnM', { color: hex('#8a1a14'), emissive: hex('#5a0a06') }); deconBtn.rotation.x = Math.PI / 2; deconBtn.position.set(p.x, 1.3, p.z + .07); deconBtn.metadata = { kind: 'decon' }; targets.push(deconBtn);
  deconBtn.visibility = 0; deconBody.visibility = 0; deconBand.visibility = 0;   // 見た目は Blender 製のパネル。当たり判定だけ残す
  placeGLB('decon_panel.glb', p.x, 1.35, p.z - .04, 0, []);
  hitbox(1.0, 1.1, .8, p.x, 1.35, p.z + .2, { kind: 'decon' });
  p = at(2, 15); const mistM = mat('mistM', { color: hex('#e8f2f4'), emissive: hex('#556066'), alpha: 0 });
  const mist = B.MeshBuilder.CreateBox('mist', { width: 5.8, height: 2.9, depth: 5.8 }, scene); mist.material = mistM; mist.position.set(p.x, 1.45, p.z); mist.isPickable = false; mist.isVisible = false; mistM.backFaceCulling = false;

  // 低温保管室：冷凍ポッド 4 つ（3 つ目に凍った研究員）・冷凍コンテナ
  for (let i = 0; i < 4; i++) {
    const q = at(5 + i, 14, 0, -.15), body = i === 2;
    const podHide = [];
    podHide.push(box(1.0, .2, 1.0, darkSteel, q.x, .1, q.z, { cast: false }));
    const g = B.MeshBuilder.CreateCylinder('pod', { height: 2.0, diameter: .9, tessellation: 20 }, scene);
    g.material = body ? frostM : glassB; g.position.set(q.x, 1.2, q.z); g.metadata = { kind: body ? 'pod' : 'podEmpty' }; targets.push(g); podHide.push(g);
    podHide.push(box(1.0, .25, 1.0, darkSteel, q.x, 2.32, q.z, { kind: body ? 'pod' : 'podEmpty' }));
    const ring = B.MeshBuilder.CreateTorus('podRing', { diameter: .92, thickness: .03, tessellation: 24 }, scene);
    ring.material = mat('podRingM', { color: C3.Black(), emissive: hex(body ? '#5a9cff' : '#2a6aa8') }); ring.position.set(q.x, .24, q.z);
    placeGLB(body ? 'pod_frozen.glb' : 'pod_empty.glb', q.x, 0, q.z, Math.PI, podHide);   // 前（ガラスの戸）は南（−Z）向き
    solid(.9, 2.4, .9, q.x, q.z);
    if (body) {   // 立ったまま凍った研究員
      const cy = (h, d, y, x = 0, rz = 0) => { const c = B.MeshBuilder.CreateCylinder('corpse', { height: h, diameter: d, tessellation: 10 }, scene); c.material = corpseM; c.position.set(q.x + x, y, q.z); c.rotation.z = rz; c.isPickable = false; casters.push(c); return c; };
      // 凍った研究員は pod_frozen.glb（開発者の Meshy 製モデルをポッドに入れたもの。β0.17.1）。IDカードの板だけ胸に残す
      box(.09, .06, .01, mat('cardM', { color: hex('#e8e8e0'), emissive: hex('#222') }), q.x + .08, 1.36, q.z - .15, { cast: false });
    } else hides.push({ x: q.x, z: q.z, ex: q.x, ez: q.z - 1.15, yaw: Math.PI, what: 'ポッド' });
  }
  p = at(5, 16, -.15, .2);
  { const cb1 = box(.9, .7, .7, steel, p.x, .35, p.z, { solid: true, kind: 'crate' }), cb2 = box(.8, .6, .6, steel, p.x + .05, 1.0, p.z, { kind: 'crate' });
    placeGLB('crate_metal.glb', p.x, 0, p.z, 0, [cb1]); placeGLB('crate_wood.glb', p.x + .05, .7, p.z, .12, [cb2]); }

  // 制御室：壁ぞいの操作卓とモニター・立った端末
  p = at(11.5, 14, 0, -.25);
  const conTop = box(7.2, .08, .8, darkSteel, p.x, .8, p.z, { kind: 'console' }), conBody = box(7.2, .76, .7, steel, p.x, .38, p.z - .02, { solid: true, kind: 'console' });
  // 原子炉の中央制御室のテイスト：操作卓 3 台（Blender 製）と、壁の上の警報表示窓
  [['console_a.glb', -2.4], ['console_b.glb', 0], ['console_a.glb', 2.4]].forEach(([f, dx], i) => placeGLB(f, p.x + dx, 0, p.z, Math.PI, i === 0 ? [conTop, conBody] : []));
  [-2.4, 0, 2.4].forEach(dx => placeGLB('annunciator.glb', p.x + dx, 2.0, p.z + .5, Math.PI, []));
  function screenTex(draw) { const t = new B.DynamicTexture('scr', { width: 256, height: 160 }, scene, true); draw(t.getContext()); t.update(); return t; }
  const monLines = (title, lines, col) => x => { x.fillStyle = '#04100a'; x.fillRect(0, 0, 256, 160); x.fillStyle = col; x.font = 'bold 18px monospace,sans-serif'; x.fillText(title, 10, 26); x.font = '15px monospace,sans-serif'; lines.forEach((l, i) => x.fillText(l, 10, 54 + i * 22)); };
  const mons = [
    screenTex(monLines('S-CHIMERA 観察ログ', ['S-07  隔離槽：損傷', '体温  -- 計測不能', '位置  不明', '>> 職員は退避せよ'], '#7dff9a')),
    screenTex(monLines('B2 区画図', ['除染室   ■ 正常', '低温保管 ■ 正常', '隔離区画 ■ ロック', 'エレベーター ■ 停止'], '#9ad8ff')),
    screenTex(x => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 160); })
  ];
  mons.forEach((t, i) => {
    const q = at(10.5 + i * 1.25, 14, 0, -.46);
    const m = mat('monM', { color: C3.Black(), emissive: new C3(1, 1, 1), tex: t }); m.emissiveTexture = t; m.disableLighting = true;
    const pl = B.MeshBuilder.CreatePlane('mon', { width: .9, height: .56 }, scene); pl.material = m; pl.position.set(q.x, 1.45, q.z); pl.metadata = { kind: 'monitor' }; targets.push(pl);
    box(1.0, .66, .06, darkSteel, q.x, 1.45, q.z + .04, { cast: false });
    // 画面に飛んだ血しぶき（透明な板）
    let sd = 41 + i * 17; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const bt = new B.DynamicTexture('monBloodT', { width: 512, height: 320 }, scene, true), bx = bt.getContext();
    bx.clearRect(0, 0, 512, 320);
    const splat = (cx, cy, R) => {
      bx.fillStyle = 'rgba(70,4,8,.9)'; bx.beginPath();
      for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, r = R * (.6 + rr() * .7); bx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      bx.fill();
      for (let k = 0; k < 9; k++) { const a = rr() * 6.283, d = R * (1.2 + rr() * 2.2), r = 1.5 + rr() * R * .18; bx.beginPath(); bx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, 6.283); bx.fill(); }
      if (rr() < .8) { const L = 30 + rr() * 90, w = 3 + rr() * 3; bx.fillStyle = 'rgba(60,3,6,.85)'; bx.fillRect(cx - w / 2, cy, w, L); bx.beginPath(); bx.arc(cx, cy + L, w * .8, 0, 6.283); bx.fill(); }
      bx.fillStyle = 'rgba(160,30,30,.35)'; bx.beginPath(); bx.arc(cx - R * .25, cy - R * .25, R * .22, 0, 6.283); bx.fill();
    };
    const ns = 4 + Math.floor(rr() * 3);
    for (let k = 0; k < ns; k++) splat(60 + rr() * 390, 40 + rr() * 150, 24 + rr() * 34);
    bt.hasAlpha = true; bt.update();
    const bm = new B.StandardMaterial('monBloodM', scene); bm.diffuseTexture = bt; bm.useAlphaFromDiffuseTexture = true; bm.diffuseTexture.hasAlpha = true;
    bm.specularColor = new C3(.15, .1, .1); bm.specularPower = 30; bm.emissiveColor = new C3(.1, 0, 0);
    const bp = B.MeshBuilder.CreatePlane('monBlood', { width: .9, height: .56 }, scene); bp.material = bm;
    bp.position.set(q.x, 1.45, q.z - .004); bp.isPickable = false;
  });
  const noiseTex = mons[2];
  // 画面の箱の前に、絵の出る面をはる（箱は暗いふち。調べる当たりは箱のまま）。side：-1＝箱の -z 側、1＝+z 側
  function screenOn(b, w, h, d, side, draw) {
    const W = 512, H = Math.round(512 * h / w), t = new B.DynamicTexture('scr', { width: W, height: H }, scene, true); ink(t, () => { const c = t.getContext(); c.textAlign = 'start'; c.textBaseline = 'alphabetic'; draw(c, W, H); });
    const m = mat('scrM', { color: C3.Black(), emissive: new C3(.82, .82, .82), tex: t }); m.disableLighting = true;
    const pl = B.MeshBuilder.CreatePlane('scr', { width: w - .03, height: h - .03 }, scene); pl.material = m; pl.parent = b; pl.position.z = side * (d / 2 + .003); if (side > 0) pl.rotation.y = Math.PI; pl.isPickable = false;
    signs.push(pl);   // にじませない（文字が読めるように）
  }
  p = at(13, 16, .05, .05);
  const termBody = box(.7, 1.1, .5, steel, p.x, .55, p.z, { solid: true, kind: 'terminal' });
  placeGLB('terminal.glb', p.x, 0, p.z, 0, [termBody]);   // 画面の板（下の termScr）はゲーム側
  const termScr = box(.5, .32, .02, screenM, p.x, 1.0, p.z + .26, { kind: 'terminal', cast: false }); termScr.rotation.x = -.5;
  screenOn(termScr, .5, .32, .02, 1, (c, W, H) => {   // 隔離区画のロックの画面（文は SY.TEXTS と同じ内容）
    c.fillStyle = '#03120a'; c.fillRect(0, 0, W, H); c.fillStyle = '#4dff8a'; c.fillRect(14, 14, W - 28, 52); c.fillStyle = '#03120a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitFont(c, '隔離区画　ロック中', 34, W - 60); c.fillText('隔離区画　ロック中', W / 2, 41); c.fillStyle = '#4dff8a';
    fitFont(c, '非常用暗証番号（4桁）を入力してください', 30, W - 40); c.fillText('非常用暗証番号（4桁）を入力してください', W / 2, 108);
    c.strokeStyle = '#4dff8a'; c.lineWidth = 4; for (let i = 0; i < 4; i++) { c.strokeRect(W / 2 - 172 + i * 92, 150, 68, 88); c.fillRect(W / 2 - 156 + i * 92, 220, 36, 5); }
    c.font = '20px monospace,sans-serif'; c.fillText('B2-ISO / NERITECH SECURITY', W / 2, H - 36);
  });
  hitbox(1.1, 1.4, 1.1, p.x, .7, p.z + .2, { kind: 'terminal' });

  // 中央通路：天井の配管・表示板
  for (const dz of [-.35, -.42]) { p = at(7, 18, 0, dz); const pipe = B.MeshBuilder.CreateCylinder('pipe', { height: 26, diameter: .14 }, scene); pipe.material = darkSteel; pipe.rotation.z = Math.PI / 2; pipe.position.set(p.x, 2.75 + dz, p.z); pipe.visibility = 0; pipe.isPickable = false; }
  p = at(7, 18, 0, -.35); for (let k = 0; k < 8; k++) placeGLB('pipe_seg.glb', p.x - 13 + 1.625 + k * 3.25, 0, p.z, 0, []);   // 2 本の配管 1 区間（Blender 製）を 8 つ並べる
  p = at(7, 18, 0, -.49); sign('低温保管室', p.x, 2.45, p.z, 0);
  p = at(11, 18, 0, -.49); sign('制御室', p.x, 2.45, p.z, 0);
  p = at(2, 18, 0, -.49); sign('除染室', p.x, 2.45, p.z, 0);
  p = at(3, 19, 0, .49); sign('サーバー室', p.x, 2.45, p.z, Math.PI);
  p = at(8, 19, 0, .49); sign('隔離区画 関係者以外立入禁止', p.x, 2.45, p.z, Math.PI, 2.2, .4, '#fff2e0', '#6a1410');
  p = at(12, 19, 0, .49); sign('搬出口', p.x, 2.45, p.z, Math.PI);

  // サーバー室：ラック 4 つ（番号つき。点滅しない赤いランプが SY.RACK_RED の数）・ロッカー
  const ledMs = { r: mat('ledR', { color: C3.Black(), emissive: hex('#ff2a1a') }), b1: mat('ledB1', { color: C3.Black(), emissive: hex('#3a8cff') }), b2: mat('ledB2', { color: C3.Black(), emissive: hex('#3a8cff') }), g1: mat('ledG1', { color: C3.Black(), emissive: hex('#3aff6a') }), g2: mat('ledG2', { color: C3.Black(), emissive: hex('#3aff6a') }) };
  Object.values(ledMs).forEach(m => { m.disableLighting = true; });
  const ledParts = { r: [], b1: [], b2: [], g1: [], g2: [] };
  [[5, 1], [4, 2], [2, 3], [1, 4]].forEach(([col, n]) => {   // 入って左から 1・2・3・4（南の壁ぞい）
    const q = at(col, 23, 0, .15), red = SY.RACK_RED[n - 1];
    const rackBody = box(.8, 2.0, .7, darkSteel, q.x, 1.0, q.z, { solid: true });
    const front = box(.8, 2.0, .02, mat('rackF', { color: hex('#15181a') }), q.x, 1.0, q.z + .36, { kind: 'rack', cast: false }); front.metadata.n = n;
    placeGLB('rack.glb', q.x, 0, q.z, 0, [rackBody, front]);
    hitbox(1.0, 2.0, .6, q.x, 1.0, q.z + .55, { kind: 'rack', n });
    sign('ラック ' + n, q.x, 1.85, q.z + .375, Math.PI, .6, .15, '#f0f0f0', '#30363a');
    const slots = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) slots.push([c, r]);
    slots.sort(() => Math.random() - .5);
    slots.forEach(([c, r], i) => {
      const kind = i < red ? 'r' : ['b1', 'b2', 'g1', 'g2'][Math.floor(Math.random() * 4)];
      const l = B.MeshBuilder.CreateBox('led', { width: .045, height: .03, depth: .01 }, scene);
      l.position.set(q.x + .24 - c * .16, .7 + r * .16, q.z + .375); ledParts[kind].push(l);
    });
  });
  const ledMesh = {};
  for (const k in ledParts) { const m = B.Mesh.MergeMeshes(ledParts[k], true, true); m.material = ledMs[k]; m.isPickable = false; ledMesh[k] = m; }
  p = at(1, 21, -.35, 0); { const lb = box(.6, 2, .6, metal, p.x, 1, p.z, { solid: true, kind: 'locker' }); placeGLB('locker.glb', p.x, 0, p.z, GLB_RY.locker, [lb]); } hides.push({ x: p.x, z: p.z, ex: p.x + 1, ez: p.z, yaw: Math.PI / 2, what: 'ロッカー' });

  // 隔離区画：標本槽・拘束台・起動キーの机
  const jarM = mat('jarM', { color: hex('#7fd08a'), emissive: hex('#1f6b2c'), alpha: .3, spec: new C3(.7, .7, .7) });
  const specM = mat('specM', { color: hex('#a0703e'), emissive: hex('#2a1404') });
  const specimens = [];
  for (const [col, row, dx, dz] of [[7, 21, -.2, -.1], [7, 23, -.2, .1], [9, 21, .2, -.1]]) {
    const q = at(col, row, dx, dz);
    placeGLB('tank_frame.glb', q.x, 0, q.z, 0, [box(.9, .25, .9, darkSteel, q.x, .12, q.z, { cast: false }), box(.9, .2, .9, darkSteel, q.x, 2.15, q.z, { cast: false })]);
    const jarI = specimens.length;
    const j = B.MeshBuilder.CreateCylinder('jar', { height: 1.8, diameter: .8, tessellation: 20 }, scene); j.material = jarM; j.position.set(q.x, 1.15, q.z); j.metadata = { kind: 'jar' }; targets.push(j);
    const sp = B.MeshBuilder.CreateCylinder('spec', { height: .6, diameter: .26, tessellation: 12 }, scene); sp.material = specM; sp.position.set(q.x, 1.1, q.z); sp.rotation.z = rnd(-.6, .6); sp.isPickable = false;
    const hl = B.MeshBuilder.CreateDisc('specH', { radius: .08 }, scene); hl.material = mat('specHM', { color: hex('#1a0a04') }); hl.parent = sp; hl.position.y = .301; hl.rotation.x = Math.PI / 2; hl.isPickable = false;
    specimens.push({ sp, y: 1.1, ph: rnd(0, 6) });
    // Blender 製のガラス・緑の液・泡・標本（dev/blender/tanks.py）。古い円柱は見えなくして、調べる当たりとして残す
    instGLB('specimen_jar.glb', q.x, 0, q.z, jarI * 2.1, [j, sp, hl], { onLoad: inst => inst.rootNodes.forEach(rn => glassOrder(rn.getChildMeshes(), null)) });
    solid(.9, 2.3, .9, q.x, q.z);
  }
  p = at(8, 22);
  const tblHide = [box(.8, .7, 1.9, darkSteel, p.x, .35, p.z, { solid: true, kind: 'table' }), box(.85, .1, 2.0, mat('padM', { color: hex('#3a4a44') }), p.x, .75, p.z, { kind: 'table' })];
  for (const dz of [-.5, .1, .6]) { const st = box(.9, .02, .08, mat('strapM', { color: hex('#1a1612') }), p.x, .81, p.z + dz, { kind: 'table', cast: false }); st.rotation.z = rnd(-.15, .15); tblHide.push(st); }
  placeGLB('restraint_table.glb', p.x, 0, p.z, 0, tblHide);
  p = at(9, 23, .1, .15);
  const labTop = box(1.0, .06, .6, steel, p.x, .8, p.z, { kind: 'desk' }), labBody = box(.9, .77, .5, darkSteel, p.x, .385, p.z, { solid: true });
  placeGLB('desk_lab.glb', p.x, 0, p.z, 0, [labTop, labBody]);

  // 搬出口：冷凍コンテナ・ロッカー・エレベーターの中の明かり
  for (const [col, row, dx, dz] of [[11, 23, -.15, .15], [13, 21, .15, -.15]]) { const q = at(col, row, dx, dz); const c1 = box(1.2, 1.0, 1.0, steel, q.x, .5, q.z, { solid: true, kind: 'crate' }), c2 = box(1.2, .06, 1.0, stripeM, q.x, 1.03, q.z, { kind: 'crate', cast: false }); placeGLB('freezer_container.glb', q.x, 0, q.z, col === 13 ? -Math.PI / 2 : 0, [c1, c2]); }
  p = at(13, 22, .35, 0); { const lb = box(.6, 2, .6, metal, p.x, 1, p.z, { solid: true, kind: 'locker' }); placeGLB('locker.glb', p.x, 0, p.z, -GLB_RY.locker, [lb]); } hides.push({ x: p.x, z: p.z, ex: p.x - 1, ez: p.z, yaw: -Math.PI / 2, what: 'ロッカー' });
  p = at(12, 23); sign('搬出用エレベーター', p.x, 2.6, -(24 * C) + .02, Math.PI, 1.2, .3, '#1a1a14', '#c9a12a');
  { const q = at(12, 25, 0, .48); const em = mat('elevL', { color: C3.Black(), emissive: hex('#fff1d0') }); em.disableLighting = true;
    const pl = B.MeshBuilder.CreatePlane('elevLight', { width: 1.6, height: 2.6 }, scene); pl.material = em; pl.position.set(q.x, 1.4, q.z); pl.rotation.y = Math.PI; pl.isPickable = false; }
  { const q = at(12, 25); placeGLB('elev_b2.glb', q.x, 0, q.z, 0, []); }   // エレベーターの中（壁・床・天井・手すり・操作盤。奥の光る板は上のまま。Blender 製。doors.py）

  /* ---------- 地下1階・地上1階の置き物（β0.9.0） ---------- */
  const EXTRA_BLOCK = [];   // 敵がよけるマス（敵の節の BLOCK に足す）
  const whiteM = mat('whiteM', { color: hex('#f2f4f6'), spec: new C3(.3, .3, .3) }), blueM = mat('blueM', { color: hex('#2a7bd6'), emissive: hex('#0a2a55') });
  const woodL = mat('woodL', { color: hex('#9a6a40') }), leatherM = mat('leatherM', { color: hex('#3a2a22'), spec: new C3(.15, .15, .15) });
  const leafM = mat('leafM', { color: hex('#2f6a32') });
  function poster(lines, x, y, z, ry, w, h, meta, o = {}) {   // 文字の板（展示パネル・ホワイトボード・ロゴ）
    const t = new B.DynamicTexture('poster', { width: 512, height: Math.round(512 * h / w) }, scene, true), c = t.getContext(), H = Math.round(512 * h / w);
    const paint = () => { c.fillStyle = o.bg || '#f6f8fa'; c.fillRect(0, 0, 512, H);
    if (o.draw) o.draw(c, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => { c.fillStyle = l[2] || o.fg || '#1d2a36'; fitFont(c, l[0], l[1], 512 - (o.pad ?? 28)); c.fillText(l[0], 256, H * (i + 1) / (lines.length + 1)); }); };
    if (lines.length) ink(t, paint); else { paint(); t.update(); }   // 文字の無い板（肖像画）は、あとから読む絵を消さないよう 1 回だけ
    const m = mat('posterM', { tex: t, emissive: new C3(o.glow || .3, o.glow || .3, o.glow || .3) });
    const pl = B.MeshBuilder.CreatePlane('poster', { width: w, height: h }, scene); pl.material = m; pl.position.set(x, y, z); pl.rotation.y = ry; pl.isPickable = false; signs.push(pl);
    if (meta) { const dz = Math.abs(Math.sin(ry)) > .5; hitbox(dz ? .3 : w, h, dz ? w : .3, x, y, z, meta); }
    return pl;
  }
  function lockerAt(col, row, side, what, glb = 'locker_white.glb') {   // side：-1＝西の壁ぎわ（東を向く）・1＝東の壁ぎわ
    const q = at(col, row, side * .32, 0);
    const lbx = box(.6, 2, .6, o_lockM, q.x, 1, q.z, { solid: true, kind: 'locker' });
    placeGLB(glb, q.x, 0, q.z, side > 0 ? -GLB_RY.locker : GLB_RY.locker, [lbx]);
    hides.push({ x: q.x, z: q.z, ex: q.x - side, ez: q.z, yaw: -side * Math.PI / 2, what });
    EXTRA_BLOCK.push(col + ',' + row);
  }
  const o_lockM = mat('lock3M', { color: hex('#c9ced2'), spec: new C3(.3, .3, .3) });
  const blk = (c, r) => EXTRA_BLOCK.push(c + ',' + r);

  // --- 地下1階：エレベーターホール ---
  p = at(3, 27, 0, -.49);
  { const dh = [-1, 1].map(sx => box(.6, 2.2, .04, steel, p.x + sx * .31, 1.1, p.z - .02, { cast: false })); placeGLB('elev_door.glb', p.x, 0, p.z, Math.PI, dh); }   // 扉・枠・呼び出しボタン（Blender 製。b1.py）
  sign('B1　先進科学研究フロア', p.x, 2.5, p.z - .03, 0, 1.8, .36, '#1d2a36', '#e8f0f8');
  // 展示ロビー：会社のロゴ（南の壁）・展示パネル 4 枚（北の壁）・模型
  poster([['NERITECH', 64, '#2a7bd6'], ['未来を、練り上げる。', 34]], 13, 1.7, -67.95, Math.PI, 2.8, 1.1, { kind: 'logo' }, { glow: .45 });
  [[12, '1987', '創業。練り物の、新しい未来へ。'], [13, '2003', '練り物細胞を発見。'], [16, '2019', '第一号「S-01」誕生。'], [17, '2024', 'S計画、始動。']].forEach(([col, y, t], i) => {
    poster([[`パネル${'①②③④'[i]}`, 26, '#5a6a78'], [y, 88, '#2a7bd6'], [t, 26]], (col + .5) * C, 1.6, -62.05, 0, 1.7, 1.15, { kind: 'exhibit', n: i + 1 }, {
      draw: i === 2 ? (c, H) => { c.fillStyle = '#9aa4ad'; c.fillRect(172, H * .83, 168, H * .155); c.fillStyle = '#111'; c.fillRect(176, H * .84, 160, H * .135); } : null
    });
  });
  p = at(9, 32);
  const modelBox = box(.8, .9, .8, whiteM, p.x, .45, p.z, { solid: true, kind: 'model' });
  const chik = B.MeshBuilder.CreateCylinder('chikModel', { height: .6, diameter: .22, tessellation: 18 }, scene);
  chik.material = mat('chikM', { color: hex('#d8a060'), emissive: hex('#2a1808') }); chik.rotation.z = Math.PI / 2; chik.position.set(p.x, 1.05, p.z); chik.metadata = { kind: 'model' }; targets.push(chik);
  placeGLB('chikuwa_model.glb', p.x, 0, p.z, 0, [modelBox, chik]);   // 台座とちくわの模型（ガラスのふた cover はゲーム側）
  const cover = B.MeshBuilder.CreateBox('cover', { width: .7, height: .5, depth: .7 }, scene); cover.material = glassB; cover.position.set(p.x, 1.15, p.z); cover.isPickable = false;
  blk(9, 32);
  // 会議室：長い机・椅子・ホワイトボード
  p = at(9, 28);
  const ctTop = box(3.4, .06, 1.0, whiteM, p.x, .74, p.z, { kind: 'ctable' }); solid(3.4, .76, 1.0, p.x, p.z);
  placeGLB('ctable.glb', p.x, 0, p.z, 0, [ctTop]);
  for (const x of [-1.2, 0, 1.2]) for (const sz of [-1, 1]) {
    const ch = box(.45, .45, .45, blueM, p.x + x, .23, p.z + sz * .8); const tip = x === 1.2 && sz === 1;
    if (tip) { ch.rotation.z = 1.4; ch.position.y = .2; }
    const ho = placeGLB('chair.glb', p.x + x, 0, p.z + sz * .8, sz > 0 ? Math.PI : 0, [ch]);
    if (tip && ho) { ho.rotation.z = 1.4; ho.position.x += .25; ho.position.y = .03; }   // 倒れたいす
  }
  blk(8, 28); blk(9, 28); blk(10, 28);
  placeGLB('whiteboard.glb', p.x, 0, at(9, 27, 0, -.49).z - .03, Math.PI, []);   // 枠・キャスター付きの台（文字の板は下のポスター）
  poster([['クリーンルーム 暗証番号 変更しました', 30, '#c22'], ['→ あの子が生まれた年', 40, '#1d2a36'], ['（ロビーのパネル参照）', 26, '#555']], p.x, 1.6, at(9, 27, 0, -.49).z - .03, 0, 2.6, 1.2, { kind: 'whiteboard' },
    { bg: '#fbfcfd', draw: (c, H) => { c.strokeStyle = '#2a7bd6'; c.lineWidth = 4; c.beginPath(); c.ellipse(256, H * .75, 172, 30, 0, 0, 7); c.stroke(); } });
  // クリーンルーム：作業台（アームの起動キー）・クリーンスーツのロッカー
  p = at(16, 27, 0, -.1);
  const cdh = [box(1.6, .06, .6, steel, p.x, .87, p.z, { kind: 'desk' })]; solid(1.6, .9, .6, p.x, p.z);
  for (const x of [-.7, .7]) cdh.push(box(.05, .87, .5, steel, p.x + x, .43, p.z));
  placeGLB('desk_clean.glb', p.x, 0, p.z, 0, cdh);
  blk(16, 27);
  lockerAt(17, 29, 1, 'クリーンスーツのロッカー');
  // 工房：ロボットアーム・展示ケース・操作盤・ロッカー
  p = at(2, 36, 0, -.1);
  const armBase = B.MeshBuilder.CreateCylinder('armBase', { height: .5, diameter: .7 }, scene); armBase.material = mat('armM', { color: hex('#f0a020'), spec: new C3(.4, .4, .4) }); armBase.position.set(p.x, .25, p.z);
  armBase.metadata = { kind: 'arm' }; targets.push(armBase); casters.push(armBase);
  const armJ = new B.TransformNode('armJ', scene); armJ.position.set(p.x, .5, p.z);
  const a1 = box(.22, 1.3, .22, armBase.material, 0, .65, 0, { parent: armJ, kind: 'arm' });
  placeGLB('arm_base.glb', p.x, 0, p.z, 0, [armBase]);
  { const h = placeGLB('arm_j.glb', 0, 0, 0, 0, [a1]); if (h) h.parent = armJ; }   // 関節 1（armJ の回転がそのまま効く）
  const armJ2 = new B.TransformNode('armJ2', scene); armJ2.parent = armJ; armJ2.position.set(0, 1.3, 0); armJ2.rotation.x = 1.9;
  const a2 = box(.18, 1.0, .18, armBase.material, 0, .5, 0, { parent: armJ2, kind: 'arm' });
  { const h = placeGLB('arm_j2.glb', 0, 0, 0, 0, [a2]); if (h) h.parent = armJ2; }   // 関節 2（先にハンマーの頭）
  solid(.8, 1.5, .8, p.x, p.z);
  p = at(2, 37);
  const acBox = box(.9, .85, .6, whiteM, p.x, .42, p.z, { solid: true, kind: 'acase' });
  placeGLB('acase.glb', p.x, 0, p.z, 0, [acBox]);   // 台とガラスの枠の柱（ガラス caseG はゲーム側）
  const caseG = B.MeshBuilder.CreateBox('caseGlass', { width: .8, height: .5, depth: .5 }, scene); caseG.material = glassB; caseG.position.set(p.x, 1.1, p.z); caseG.metadata = { kind: 'acase' }; targets.push(caseG);
  blk(2, 36); blk(2, 37);
  p = at(4, 35, 0, -.35);
  const ctlBox = box(.6, 1.1, .4, darkSteel, p.x, .55, p.z, { solid: true, kind: 'armCtl' });
  placeGLB('arm_ctl.glb', p.x, 0, p.z, Math.PI, [ctlBox]);
  const armLamp = B.MeshBuilder.CreateSphere('armLamp', { diameter: .07 }, scene); armLamp.material = lampRedM; armLamp.position.set(p.x, 1.14, p.z);
  blk(4, 35);
  lockerAt(5, 37, 1, 'ロッカー');
  // データ室：データ棚・机とパソコン・掃除用具入れ
  for (const r of [35, 36, 37]) { p = at(7, r, -.3, 0); const cbx = box(.5, 2, 1.8, darkSteel, p.x, 1, p.z, { solid: true, kind: 'cabinet' }); placeGLB('cabinet.glb', p.x, 0, p.z, Math.PI / 2, [cbx]); blk(7, r); }
  p = at(10, 36);
  const dpTop = box(1.4, .05, .7, whiteM, p.x, .76, p.z, { kind: 'desk' }); solid(1.4, .78, .7, p.x, p.z);
  placeGLB('desk_pc.glb', p.x, 0, p.z, Math.PI, [dpTop]);   // 机・キーボード・画面のふち（画面の板 mon はゲーム側）
  const mon = box(.6, .38, .04, screenM, p.x, 1.0, p.z + .25, { kind: 'pc' });
  screenOn(mon, .6, .38, .04, -1, (c, W, H) => {   // 来客の記録（文は SY.TEXTS.pc と同じ内容）
    c.fillStyle = '#dfe8f0'; c.fillRect(0, 0, W, H); c.fillStyle = '#2a6db8'; c.fillRect(0, 0, W, 44); c.fillStyle = '#fff'; c.textBaseline = 'middle'; fitFont(c, '来客管理　NERITECH', 24, W - 100); c.fillText('来客管理　NERITECH', 16, 23);
    for (let i = 0; i < 3; i++) { c.fillStyle = ['#e8c24a', '#7ac27a', '#d8574a'][i]; c.fillRect(W - 90 + i * 28, 14, 18, 18); }
    c.fillStyle = '#fff'; c.fillRect(24, 66, W - 48, H - 120); c.fillStyle = '#1d2a36'; c.textAlign = 'center'; fitFont(c, '本日の来客：0名', 52, W - 90); c.fillText('本日の来客：0名', W / 2, 66 + (H - 120) / 2 - 12);
    c.fillStyle = '#7a8894'; c.font = '20px monospace,sans-serif'; c.fillText('1224・1225', W / 2, H - 78); c.fillStyle = '#b4c2ce'; c.fillRect(0, H - 34, W, 34); c.fillStyle = '#2a6db8'; c.fillRect(8, H - 28, 60, 22);
  });
  blk(10, 36);
  lockerAt(11, 37, 1, '掃除用具入れ');
  // セキュリティゲートの表示と、地上への階段
  p = at(14, 33, 0, .49); sign('地上 1F ↑　GATE', p.x, 2.55, p.z + .03, Math.PI, 1.4, .3, '#e8f0f8', '#2a7bd6');
  // 地下1階の「地上への階段」：折り返し階段の階段室（β0.15：Blender 製。dev/blender/stairwell.py）。ゲートの奥に、東の階段（上り）・踊り場（y 1.5）・西の階段（さらに上へ）。上は吹き抜けで暗い
  { const X0 = 28, Z0 = -72;
    const dk = mat('stairPH', { color: hex('#7c7e80') }), phs = [];
    phs.push(box(2, 1.5, 4, dk, X0 + 1, .75, Z0 - 1, { cast: false }));   // 読み込めないときの仮の形（階段 1 の台と踊り場）
    phs.push(box(2, 1.5, 2, dk, X0 - 1, .75, Z0 - 1, { cast: false }));
    placeGLB('stairwell_b1.glb', X0, 0, Z0, 0, phs);
    solid(2, 3, 4, X0 - 1, Z0); solid(2, 3, 2, X0 + 1, Z0 - 1);   // 階段 2 のがわと踊り場には入れない（階段 1 の上りは、入ると地上1階へ）
    poster([['B1', 190, '#ffffff']], X0, 2.45, Z0 - 1.93, Math.PI, .75, .75, null, { bg: '#1f4f8f', glow: .3 });
    placeGLB('exit_light.glb', X0 + 1.96, 2.45, Z0 + .6, -Math.PI / 2, []);   // 誘導灯（東の壁。走る人の絵）
  }

  // --- 地上1階：受付ロビー ---
  poster([['NERITECH', 70, '#6b4526'], ['株式会社ネリテック', 30, '#3a2a1a']], 19, 1.9, -86.06, 0, 3, 1.1, { kind: 'logo' }, { bg: '#f3ece0', glow: .35 });
  p = at(9, 44);
  const recBox = box(5.2, 1.05, .7, woodL, p.x, .52, p.z, { solid: true, kind: 'reception' });
  const recTop = box(5.3, .05, .8, whiteM, p.x, 1.07, p.z);
  placeGLB('reception.glb', p.x, 0, p.z, 0, [recBox, recTop]);   // 受付カウンター（Blender 製。f1.py）
  blk(8, 44); blk(9, 44); blk(10, 44);
  let plantN = 0;
  for (const [c, r] of [[1, 43], [17, 43], [1, 45], [17, 45]]) {
    p = at(c, r, c < 9 ? -.2 : .2, 0);
    const potB = box(.45, .5, .45, mat('potM', { color: hex('#e8e2d6') }), p.x, .25, p.z, { solid: true, kind: 'plant' });
    const plantHide = [potB];
    for (let i = 0; i < 5; i++) { const lf = B.MeshBuilder.CreateSphere('leaf', { diameter: .45 }, scene); lf.material = leafM; lf.position.set(p.x + rnd(-.2, .2), .8 + i * .18, p.z + rnd(-.2, .2)); lf.scaling.y = 1.4; lf.metadata = { kind: 'plant' }; targets.push(lf); plantHide.push(lf); }
    placeGLB(plantN % 2 ? 'plant_b.glb' : 'plant_a.glb', p.x, 0, p.z, plantN * 1.7, plantHide); plantN++;   // 鉢と葉（板の葉。Blender 製）
    blk(c, r);
  }
  for (const c of [4, 14]) {
    p = at(c, 45, 0, .25);
    const sfA = box(1.8, .42, .8, leatherM, p.x, .21, p.z, { solid: true, kind: 'sofa' }), sfB = box(1.8, .5, .2, leatherM, p.x, .62, p.z - .35, { kind: 'sofa' });
    placeGLB('sofa.glb', p.x, 0, p.z, 0, [sfA, sfB]);   // 黒い革のソファ（背は南の壁）
    blk(c, 45);
  }
  // 階段室（β0.15）：折り返し階段。Blender 製 stairwell_1f.glb（dev/blender/stairwell.py。原点＝部屋の中心 x=5, z=-81）。
  // 西＝下り（床の穴・踊り場・戻りの段）、東＝上り（2階側の踊り場にバリケード）。入り口は南の防火扉（開いて壁にそっている）。
  { const X0 = 5, Z0 = -81, T3 = T.wallH;
    const dk = mat('stairPH', { color: hex('#7c7e80') }), phs = [];
    phs.push(box(2.85, .1, 4, mat('pitPH', { color: hex('#0a0a0b') }), X0 - 1.575, -3.6, Z0 + 1, { cast: false }));   // 読み込めないときの仮の形（穴の底・踊り場・上りの台）
    phs.push(box(2.85, .1, 2.04, dk, X0 - 1.575, -1.6, Z0 + 1.98, { cast: false }));
    phs.push(box(1.4, 1.5, 3.9, dk, X0 + .55, .75, Z0 + 1.0, { cast: false }));
    placeGLB('stairwell_1f.glb', X0, 0, Z0, 0, phs);
    // 当たり：穴・下りの階段・上りの階段をまとめて（穴に落ちない・上りは歩けない）。入り口の枠のわき
    solid(4.3, T3, 3.95, X0 - .85, Z0 + 1.025);
    solid(.35, T3, .3, X0 - .825, Z0 - 3.15); solid(.35, T3, .3, X0 + .825, Z0 - 3.15);
    // 下りの階段の上の段（調べると文が出る。いまは下りない）
    hitbox(1.3, .6, .5, X0 - 2.35, .3, Z0 - .8, { kind: 'stairsDown' });
    // 2 階への階段：テープと、踊り場の机・いすの山
    const tapeM = mat('tapeM', { color: hex('#8a7014'), emissive: hex('#0c0a00') });
    for (const y of [.55, .95, 1.35]) { const tp = B.MeshBuilder.CreatePlane('tape', { width: 1.5, height: .08 }, scene); tp.material = tapeM; tp.position.set(X0 + .55, y, Z0 - .97); tp.rotation.z = rnd(-.12, .12); tp.metadata = { kind: 'barricade' }; targets.push(tp); }
    hitbox(1.7, 2.4, .5, X0 + .55, 1.2, Z0 - .85, { kind: 'barricade' });
    placeGLB('barricade.glb', X0 + .55, 1.5, Z0 + 1.3, Math.PI, []);   // 机・いすの山（踊り場に積む。テープはゲーム側）
    // 表示：階数（北の壁）・行き先・消火器・誘導灯・非常灯
    poster([['1F', 200, '#ffffff']], X0 + 2, 1.9, Z0 + 2.93, 0, .9, .9, null, { bg: '#1f4f8f', glow: .3 });
    poster([['↑ 2F　立入禁止', 50, '#f3ece0'], ['↓ B1', 56, '#f3ece0']], X0 + 2, 1.1, Z0 + 2.93, 0, 1.3, .55, null, { bg: '#3a2a1a', glow: .3 });
    poster([['消火器', 74, '#ffffff']], X0 + 2.93, 1.5, Z0 + 1.2, Math.PI / 2, .6, .3, null, { bg: '#b4221d', glow: .3 });
    placeGLB('extinguisher.glb', X0 + 2.72, 0, Z0 + 1.2, -Math.PI / 2, []); solid(.25, .6, .25, X0 + 2.72, Z0 + 1.2);
    placeGLB('exit_light.glb', X0, 2.4, Z0 - 2.96, 0, []);   // 誘導灯（入り口の上。部屋の中を向く）
    // 敵がよけるマス（穴と階段）
    blk(1, 39); blk(1, 40); blk(2, 39); blk(2, 40);
  }
  // 応接室：ソファ・低い机・肖像画・物入れ
  p = at(7, 40);
  const ctB = box(1.2, .05, .6, woodL, p.x, .43, p.z, { kind: 'desk' }); solid(1.2, .45, .6, p.x, p.z);
  placeGLB('coffee_table.glb', p.x, 0, p.z, 0, [ctB]);
  for (const sz of [-1, 1]) { const sb = box(1.6, .42, .7, leatherM, p.x, .21, p.z + sz * .9, { solid: true, kind: 'sofa' }); placeGLB('sofa.glb', p.x, 0, p.z + sz * .9, sz < 0 ? 0 : Math.PI, [sb], { scale: .89 }); }
  blk(6, 40); blk(7, 40); blk(8, 40);
  { const pic = poster([], p.x, 1.7, at(7, 39, 0, -.49).z - .03, 0, .9, 1.1, { kind: 'painting' }, { bg: '#2a1e14', glow: .2 });   // 所長の肖像画（絵は dev/portrait.cjs で描いた。読めるまでは暗い板）
    const im = new Image(); im.onload = () => { const t = pic.material.diffuseTexture, c = t.getContext(); c.drawImage(im, 0, 0, 512, t.getSize().height); t.update(); }; im.src = 'assets/tex/portrait.jpg'; }
  placeGLB('frame_portrait.glb', at(7, 40).x, 0, at(7, 39, 0, -.49).z - .03, Math.PI, []);   // 肖像画の額縁（絵はゲーム側のポスター）
  lockerAt(9, 39, 1, '物入れ', 'locker_cream.glb');
  // 事務室：机とパソコン・総務の机・ロッカー
  for (const c of [13, 15]) { p = at(c, 40); const odB = box(1.6, .05, .8, whiteM, p.x, .74, p.z, { kind: 'odesk' }); solid(1.6, .76, .8, p.x, p.z); placeGLB('desk_office.glb', p.x, 0, p.z, 0, [odB]); const ob = box(.5, .32, .04, screenM, p.x, .92, p.z - .2, { kind: 'odesk' }); blk(c, 40);
    screenOn(ob, .5, .32, .04, 1, (x, W, H) => {   // 事務のパソコン：左は表計算、右はロック画面
      if (c === 13) { x.fillStyle = '#f4f6f4'; x.fillRect(0, 0, W, H); x.fillStyle = '#2f7a4a'; x.fillRect(0, 0, W, 40); x.fillStyle = '#d4e0d6'; x.fillRect(0, 40, W, 30); x.fillRect(0, 40, 44, H);
        x.fillStyle = '#b8c4ba'; for (let i = 1; i < 11; i++) x.fillRect(0, 40 + i * 28, W, 1); for (let i = 0; i < 7; i++) x.fillRect(44 + i * 78, 40, 1, H);
        for (let r = 0; r < 9; r++) for (let k = 0; k < 6; k++) if ((r * 7 + k * 5) % 4) { x.fillStyle = k ? '#5a666e' : '#2a3a44'; x.fillRect(52 + k * 78, 78 + r * 28, 22 + (r * 13 + k * 17) % 40, 10); } }
      else { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#16324e'); g.addColorStop(1, '#0a1826'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#cfe0ee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 40px "SY UI",sans-serif'; x.fillText('NERITECH', W / 2, H * .34);
        x.strokeStyle = '#cfe0ee'; x.lineWidth = 2; x.strokeRect(W / 2 - 120, H * .55, 240, 38); x.font = '20px "SY UI",sans-serif'; x.fillText('ロックされています', W / 2, H * .55 + 72); }
    }); }
  p = at(16, 41, 0, .1);
  const gdA = box(1.6, .05, .8, woodL, p.x, .74, p.z, { kind: 'gdesk' }); solid(1.6, .76, .8, p.x, p.z);
  const gdB = box(.45, .55, .7, woodL, p.x + .55, .3, p.z, { kind: 'gdesk' });
  placeGLB('desk_exec.glb', p.x, 0, p.z, 0, [gdA, gdB]);
  blk(16, 41);
  lockerAt(17, 39, 1, 'ロッカー', 'locker_cream.glb');
  // 非常口の表示（緑）
  p = at(8, 49, 0, .49); sign('非常口　EXIT', p.x, 2.5, p.z + .03, Math.PI, 1.3, .32, '#ffffff', '#0d8a3a');
  placeGLB('exit_frame.glb', p.x, 0, p.z + .03, 0, []);   // 表示板の枠
  // 警備室：監視モニター・制御盤・机・ロッカー
  p = at(14, 49, 0, .3);
  for (let i = 0; i < 4; i++) { const sx = (i % 2 - .5) * .9, sy = 1.3 + Math.floor(i / 2) * .55; const mb = box(.8, .48, .06, screenM, p.x + sx, sy, p.z + .15, { kind: 'secmon' });
    screenOn(mb, .8, .48, .06, 1, (c, W, H) => {   // 地下のカメラは、どれも砂嵐
      const im = c.createImageData(W, H), d = im.data;
      for (let y = 0; y < H; y++) { const band = 22 * Math.sin(y * .045 + i * 2) + (y % 3 ? 0 : -16) + ((y + i * 71) % 190 < 9 ? 60 : 0); for (let x = 0; x < W; x += 2) { const v = 34 + Math.random() * 92 + band; for (let k = 0; k < 2; k++) { const o = (y * W + x + k) * 4; d[o] = v * .86; d[o + 1] = v * .97; d[o + 2] = v; d[o + 3] = 255; } } }
      c.putImageData(im, 0, 0); c.textBaseline = 'middle'; c.font = 'bold 30px monospace,sans-serif';
      const n = ['CAM-03　B1 研究', 'CAM-02　B1 階段', 'CAM-05　B3 監禁', 'CAM-04　B2 隔離'][i]; c.fillStyle = 'rgba(0,0,0,.75)'; c.fillRect(12, 12, 300, 42); c.fillRect(W / 2 - 110, H / 2 - 28, 220, 56); c.fillStyle = '#e4ecf0'; c.fillText(n, 22, 34);
      c.textAlign = 'center'; c.fillStyle = '#ff6a5a'; c.fillText('NO SIGNAL', W / 2, H / 2 + 1);
    }); }
  const smB = box(2, .8, .5, darkSteel, p.x, .4, p.z, { solid: true, kind: 'secmon' });
  placeGLB('secmon.glb', p.x, 0, p.z, 0, [smB]);   // 監視台とモニターの枠（画面の箱はゲーム側）
  p = at(12, 49, 0, .1);
  const spB = box(.7, 1.1, .5, darkSteel, p.x, .55, p.z, { solid: true, kind: 'secpanel' });
  placeGLB('secpanel.glb', p.x, 0, p.z, 0, [spB]);
  const secLamp = B.MeshBuilder.CreateSphere('secLamp', { diameter: .08 }, scene); secLamp.material = lampRedM; secLamp.position.set(p.x, 1.15, p.z);
  p = at(15, 49, 0, -.1);
  const sdkB = box(1.2, .05, .6, whiteM, p.x, .78, p.z, { kind: 'desk' }); solid(1.2, .8, .6, p.x, p.z);
  placeGLB('desk_sec.glb', p.x, 0, p.z, 0, [sdkB]);
  blk(12, 49); blk(13, 49); blk(14, 49); blk(15, 49);
  lockerAt(16, 47, 1, 'ロッカー', 'locker_cream.glb');
  // 外（非常口の先）：雪の地面と、夜明け前の青い光
  p = at(8, 51);
  const snowG = B.MeshBuilder.CreateGround('snow', { width: C, height: C }, scene); snowG.position.set(p.x, .01, p.z); snowG.material = mat('snowM', { color: hex('#eef4ff'), emissive: hex('#3a4a66') });
  const outL = new B.PointLight('outL', new V3(p.x, 2.4, p.z - .5), scene); outL.diffuse = hex('#9fc0ff'); outL.intensity = .9; outL.range = 6;

  /* ---------- 血のあと・壁の文字（床と壁にはる絵） ---------- */
  function decal(w, h, draw, px, py, pz, rotY, rotX, pw, ph) {
    const t = new B.DynamicTexture('dec', { width: w, height: h }, scene, true); t.hasAlpha = true;
    ink(t, () => { const c = t.getContext(); c.clearRect(0, 0, w, h); draw(c); });
    const m = mat('decM', { tex: t, emissive: new C3(.06, 0, 0) }); m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = false;
    const pl = B.MeshBuilder.CreatePlane('decal', { width: pw, height: ph }, scene);
    pl.material = m; pl.position.set(px, py, pz); pl.rotation.set(rotX, rotY, 0); pl.isPickable = false;
  }
  const drag = x => {   // 引きずった跡
    x.strokeStyle = 'rgba(80,6,6,.75)'; x.lineCap = 'round';
    for (let k = 0; k < 3; k++) { x.lineWidth = rnd(8, 16); x.beginPath(); x.moveTo(rnd(20, 100), 4); x.bezierCurveTo(rnd(0, 200), 80, rnd(0, 200), 150, rnd(20, 100), 252); x.stroke(); }
    for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(80,6,6,.7)'; x.beginPath(); x.arc(rnd(10, 110), rnd(10, 245), rnd(2, 7), 0, 7); x.fill(); }
  };
  for (const [c, r, dx, dz, ry] of [[2, 8.2, .2, 0, 0], [3, 9, 0, 0, 1.4], [5, 8, 0, 0, 0.3], [6, 6, 0, .1, 1.57], [9, 8, 0, 0, .1], [12, 9, 0, 0, 1.2]]) {
    const q = SY.cellPos(c, r, dx, dz); decal(128, 256, drag, q.x, .014, q.z, ry, Math.PI / 2, 1.1, 2.2);
  }
  const wrote = (t, size) => x => { x.fillStyle = '#7a0b0b'; x.font = `bold ${size}px "SY Title","Hiragino Mincho ProN","Yu Mincho",serif`; x.textAlign = 'center'; x.fillText(t, 256, 120);
    for (let i = 0; i < 16; i++) { const dx = 256 + (rnd(-1, 1)) * t.length * size * .45; x.fillRect(dx, 124, rnd(2, 4), rnd(20, 90)); } };
  { let q = SY.cellPos(5, 10, 0, .48); decal(512, 256, wrote('たすけて', 90), q.x, 1.5, q.z, Math.PI, 0, 1.8, .9);
    q = SY.cellPos(3, 6, 0, .48); decal(512, 256, wrote('うしろ', 100), q.x, 1.6, q.z, Math.PI, 0, 1.8, .9);
    q = SY.cellPos(8, 1, 0, -.49); decal(512, 256, wrote('みている', 90), q.x, 1.7, q.z, 0, 0, 1.8, .9);
    q = SY.cellPos(11, 10, 0, .48); decal(512, 256, wrote('にげろ', 100), q.x, 1.6, q.z, Math.PI, 0, 1.8, .9);
    q = SY.cellPos(5, 19, 0, .48); decal(512, 256, wrote('S-07 は 声をまねる', 62), q.x, 1.5, q.z, Math.PI, 0, 2.2, 1.1);
    q = SY.cellPos(12, 21, 0, -.49); decal(512, 256, wrote('もどるな', 100), q.x + 1.4, 1.6, q.z, 0, 0, 1.8, .9); }
  for (const [c, r, dx, dz, ry] of [[9, 18, 0, .2, 1.57], [8, 21, 0, 0, 0], [12, 22, 0, 0, .3], [6, 15, 0, .3, 1.2]]) {
    const q = SY.cellPos(c, r, dx, dz); decal(128, 256, drag, q.x, .014, q.z, ry, Math.PI / 2, 1.1, 2.2);
  }

  /* ---------- 光 ---------- */
  const amb = new B.HemisphericLight('amb', new V3(0, 1, 0), scene);
  amb.diffuse = hex('#2c3446'); amb.groundColor = hex('#08080c'); amb.specular = C3.Black(); amb.intensity = .1;
  const bulbs = [];
  SY.ROOMS.forEach(r => {
    if (!r.bulb) return;
    const q = SY.cellPos(r.col, r.row);
    const l = new B.PointLight('bulb', new V3(q.x, T.wallH - .3, q.z), scene);
    l.diffuse = hex(r.bulb); l.range = 7; l.intensity = .8;
    const m = mat('bulbM', { color: C3.Black(), emissive: hex(r.bulb) }); m.disableLighting = true;
    const s = r.tube ? B.MeshBuilder.CreateBox('tube', { width: 1.3, height: .05, depth: .12 }, scene) : B.MeshBuilder.CreateSphere('bulbS', { diameter: .14 }, scene);
    s.position.set(q.x, T.wallH - (r.tube ? .05 : .25), q.z); s.material = m; s.isPickable = false;
    if (r.name === '除染室') {   // 金網つきの蛍光灯（Blender 製）。光る部分は同じ材質にして、ちらつきを効かせる
      s.visibility = 0;
      placeGLB('lamp_tube.glb', q.x, T.wallH, q.z, 0, [], { onLoad: res => res.meshes.forEach(me => { if (me.material && me.material.name === 'mat_tube_glow') me.material = m; }) });
    }
    if (r.name === '階段室') {   // 蛍光灯（Blender 製）。部屋の中心の天井に、南北に向けてつける
      s.visibility = 0;
      placeGLB('lamp_stair.glb', q.x, T.wallH, q.z, Math.PI / 2, [], { onLoad: res => res.meshes.forEach(me => { if (me.material && me.material.name === 'mat_tube_glow') me.material = m; }) });
    }
    if (r.floor === 2) l.range = 8;
    if (r.pw) l.range = 9;
    bulbs.push({ l, m, base: hex(r.bulb), flicker: r.flicker, off: 0, floor: r.floor || 1, pw: r.pw || 1 });
  });
  // 上の階（地下1階・地上1階）だけの、部屋全体の明るさ（停電で消える）
  const hemi = new B.HemisphericLight('hemi', new V3(0, 1, 0), scene); hemi.diffuse = hex('#f4f6ff'); hemi.groundColor = hex('#4a4a50'); hemi.intensity = 0;
  const flash = new B.SpotLight('flash', new V3(.25, -.2, 0), new V3(0, -.1, 1), T.flash.angle, 2, scene);
  flash.parent = camera; flash.diffuse = hex('#fff2d6'); flash.intensity = T.flash.intensity; flash.range = T.flash.range;
  const sg = new B.ShadowGenerator(LITE ? 512 : 1024, flash);
  sg.usePercentageCloserFiltering = true; sg.bias = .0008;
  casters.forEach(m => sg.addShadowCaster(m));

  /* ---------- 画面の効果（ざらつき・周辺の暗さ・色のにじみ・光るもの） ---------- */
  const glow = new B.GlowLayer('glow', scene); glow.intensity = .7;
  glow.addExcludedMesh(ledMesh.r); signs.forEach(m => glow.addExcludedMesh(m));
  for (const id in gears) gears[id].parts.forEach(m => glow.addExcludedMesh(m));   // 装備・電池は光らせない   // 点滅しない赤いランプは、にじませない（数えられるように）
  const fx = new B.DefaultRenderingPipeline('fx', true, scene, [camera]);
  fx.grainEnabled = true; fx.grain.intensity = 16; fx.grain.animated = true;
  fx.imageProcessingEnabled = true;
  fx.imageProcessing.vignetteEnabled = true; fx.imageProcessing.vignetteWeight = 4;
  fx.imageProcessing.vignetteColor = new B.Color4(0, 0, 0, 0);
  fx.imageProcessing.contrast = 1.3;
  fx.chromaticAberrationEnabled = true; fx.chromaticAberration.aberrationAmount = 10;

  /* ---------- 自分（見えない当たり判定を、壁にぶつけながら動かす） ---------- */
  const player = B.MeshBuilder.CreateBox('player', { size: .1 }, scene);
  player.isVisible = false; player.isPickable = false;
  player.ellipsoid = new V3(T.radius, .8, T.radius);
  const start = (() => { let s = null; SY.MAP.forEach((l, r) => { const c = l.indexOf('S'); if (c >= 0) s = SY.cellPos(c, r); }); return s; })();
  player.position.set(start.x, .86, start.z);


  /* ---------- 音（効果音のファイル＋Web Audio の合成。BGM・無線の声はファイル） ---------- */
  const SE_NAMES = ['step1', 'step2', 'step3', 'estep', 'door', 'locked', 'pickup', 'bang', 'scrape', 'whisper', 'growl', 'sting', 'heart', 'siren', 'mist',
    'power', 'blackout', 'flicker', 'click', 'locker', 'bash', 'burst', 'glass', 'elevator', 'stairs', 'caught', 'shatter', 'shelf', 'safe', 'bucket', 'creak', 'ice', 'drawer', 'flies',
    'tap', 'keybeep', 'keyok', 'keyng', 'button', 'equip', 'radio', 'choice', 'batwarn', 'clear', 'fail', 'waitend'];
  // それぞれの基本の大きさ（ファイルは同じ大きさにそろえてあるので、ここで場面に合わせる）
  const SE_VOL = { step1: .28, step2: .28, step3: .28, estep: .7, door: .55, locked: .5, pickup: .45, bang: .7, scrape: .55, whisper: .5, growl: .75, sting: .6,
    heart: .7, siren: .22, mist: .35, power: .55, blackout: .6, flicker: .4, click: .4, locker: .5, bash: .75, burst: .8, glass: .7, elevator: .5,
    stairs: .5, caught: .8, shatter: .6, shelf: .6, safe: .55, bucket: .5, creak: .45, ice: .55, drawer: .5,
    tap: .35, keybeep: .3, keyok: .4, keyng: .45, button: .5, equip: .4, radio: .3, choice: .3, batwarn: .35, clear: .55, fail: .6, waitend: .55 };
  const audio = SY.audio = {
    // 音の流れ：効果音 out・BGM bus.bgm・声 bus.voice・うなり bus.hum → 全体 master → スピーカー（β0.11.1。大きさは設定の画面で変える）
    ac: null, out: null, master: null, bus: {}, muted: CG.ls.get(KEY_MUTE, '0') === '1',
    // 保存した大きさ。β0.12.1 でうなりのはじめの値を 15% にしたので、それより前に保存したもの（v が無い）はうなりだけ新しい値にする
    vol: (() => { const sv = CG.ls.getJSON(KEY_VOL) || {}, v = Object.assign({}, T.vol, sv); if (sv.v !== 2) v.hum = T.vol.hum; v.v = 2; return v; })(),
    setVol(k, v) {
      this.vol[k] = Math.max(0, Math.min(1, Math.round(v * 10) / 10)); CG.ls.setJSON(KEY_VOL, this.vol); this.applyVol();
    },
    applyVol() {
      if (!this.ac) return;
      const t = this.ac.currentTime, V = this.vol;
      this.master.gain.setTargetAtTime(this.muted ? 0 : .8 * V.all, t, .03);
      this.out.gain.setTargetAtTime(V.sfx, t, .03);
      ['bgm', 'voice', 'hum'].forEach(k => this.bus[k].gain.setTargetAtTime(V[k], t, .03));
    },
    start() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ac = this.ac = new AC();
      this.master = ac.createGain(); this.master.connect(ac.destination);
      this.out = ac.createGain(); this.out.connect(this.master);
      ['bgm', 'voice', 'hum'].forEach(k => { const g = this.bus[k] = ac.createGain(); g.connect(this.master); });
      this.applyVol(); this.seLoad();
      this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // 施設の低いうなり（ずっと鳴る）
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = 46; g.gain.value = .025;
      const o2 = ac.createOscillator(), g2 = ac.createGain(); o2.type = 'sine'; o2.frequency.value = 92.7; g2.gain.value = .006;
      o.connect(g).connect(this.bus.hum); o2.connect(g2).connect(this.bus.hum); o.start(); o2.start();
    },
    // 効果音（β0.12.0。ElevenLabs の効果音生成で作った assets/se/<名前>.mp3。作り方は dev/se.sh・dev/se-list.txt）
    // 読みこめていない間・失敗したときは、前からの合成の音で鳴らす（呼ぶ側で se() が false なら合成）
    seBuf: {},
    seLoad() {
      SE_NAMES.forEach(n => fetch('assets/se/' + n + '.mp3?v=' + SY.VERSION).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then(b => new Promise((ok, ng) => this.ac.decodeAudioData(b, ok, ng))).then(buf => { this.seBuf[n] = buf; }).catch(() => { }));
    },
    se(name, vol = 1, pan = 0, rate = 1, loop = false) {
      const ac = this.ac, buf = this.seBuf[name]; if (!ac || !buf) return null;
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.playbackRate.value = rate; s.loop = loop;
      g.gain.value = vol * (SE_VOL[name] || .5);
      s.connect(g);
      if (pan && ac.createStereoPanner) { const pn = ac.createStereoPanner(); pn.pan.value = pan; g.connect(pn).connect(this.out); } else g.connect(this.out);
      s.start(); return { s, g };
    },
    // 無線の声（β0.11.0）：吹き込んだ声を、こもった音・ひずみ・ザーッという雑音・プツッで無線らしくする
    vbuf: {}, vload(id) {
      if (!this.ac || this.vbuf[id]) return this.vbuf[id];
      this.vbuf[id] = fetch('assets/voice/' + id + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((ok, ng) => this.ac.decodeAudioData(b, ok, ng))).then(buf => (this.vbuf[id] = buf)).catch(() => (this.vbuf[id] = 'ng'));
      return this.vbuf[id];
    },
    voice(buf) {
      const ac = this.ac; if (!ac || !buf || !buf.duration) return 0;
      const t = ac.currentTime + .06, s = ac.createBufferSource(); s.buffer = buf;
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2900;
      const pk = ac.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1500; pk.Q.value = 1; pk.gain.value = 5;
      const ws = ac.createWaveShaper(), cv = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * 2.4) / Math.tanh(2.4); }
      ws.curve = cv; const g = ac.createGain(); g.gain.value = 1.15;
      s.connect(hp).connect(lp).connect(pk).connect(ws).connect(g).connect(this.bus.voice); s.start(t);
      // 話しているあいだの雑音
      const n = ac.createBufferSource(); n.buffer = this.noise; n.loop = true;
      const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2200; nf.Q.value = .7;
      const ng = ac.createGain(), end = t + buf.duration;
      ng.gain.setValueAtTime(0, t - .05); ng.gain.linearRampToValueAtTime(.05, t); ng.gain.setValueAtTime(.05, end); ng.gain.linearRampToValueAtTime(0, end + .12);
      n.connect(nf).connect(ng).connect(this.bus.voice); n.start(t - .05); n.stop(end + .15);
      this.bgmDuck(buf.duration + .2);
      this.hit(2600, .05, .14); setTimeout(() => this.hit(1800, .06, .16), (buf.duration + .1) * 1000);   // プツッ（始め・終わり）
      return buf.duration + .1;
    },
    // BGM（β0.11.0。開発者が作った曲 assets/bgm/shadowed-dread.mp3、90 秒・72BPM・13.333 秒で 1 区切り）
    // calm＝落ち着いた所（0 秒から流し、13.333〜40 秒をくり返す）、chase＝見つかった（53.333〜80 秒の盛り上がりをくり返す）、
    // over＝捕まった（80 秒からの終わりを 1 回）、off＝消す。切りかえは重ねて入れかえる。区切りの秒は SY.T.bgm。
    bgmBuf: null, bgmCur: null, bgmMode: 'off', bgmWant: null,
    bgm(mode) {
      const ac = this.ac; if (!ac) return;
      if (!this.bgmBuf) {
        this.bgmWant = mode;
        if (!this.bgmLoad) this.bgmLoad = fetch('assets/bgm/shadowed-dread.mp3').then(r => r.arrayBuffer())
          .then(b => new Promise((ok, ng) => ac.decodeAudioData(b, ok, ng)))
          .then(buf => { this.bgmBuf = buf; const w = this.bgmWant; this.bgmWant = null; if (w) this.bgm(w); }).catch(() => { });
        return;
      }
      if (mode === this.bgmMode) return;
      const B = T.bgm, t = ac.currentTime, first = this.bgmMode === 'off' && !this.bgmUsed;
      const fadeOut = mode === 'over' ? .25 : mode === 'chase' ? 1.2 : 3;
      if (this.bgmCur) { const c = this.bgmCur; c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(c.g.gain.value, t); c.g.gain.linearRampToValueAtTime(0, t + fadeOut); c.s.stop(t + fadeOut + .05); this.bgmCur = null; }
      this.bgmMode = mode; if (mode === 'off') return;
      this.bgmUsed = true;
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = this.bgmBuf;
      let at = 0, fadeIn = .05;
      if (mode === 'calm') { s.loop = true; s.loopStart = B.calm[0]; s.loopEnd = B.calm[1]; at = first ? 0 : B.calm[0]; fadeIn = first ? .05 : 3; }
      else if (mode === 'chase') { s.loop = true; s.loopStart = B.chase[0]; s.loopEnd = B.chase[1]; at = B.chase[0]; fadeIn = .4; }
      else at = B.over;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(B.vol, t + fadeIn);
      s.connect(g).connect(this.bus.bgm); s.start(t, at);
      this.bgmCur = { s, g };
    },
    bgmDuck(sec) {   // 無線の声のあいだ、BGM を少し下げる
      const c = this.bgmCur, ac = this.ac; if (!c || !ac || this.bgmMode === 'over') return;
      const t = ac.currentTime, v = T.bgm.vol;
      c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(c.g.gain.value, t);
      c.g.gain.linearRampToValueAtTime(v * T.bgm.duck, t + .3); c.g.gain.setValueAtTime(v * T.bgm.duck, t + sec); c.g.gain.linearRampToValueAtTime(v, t + sec + .8);
    },
    mute(m) { this.muted = m; CG.ls.set(KEY_MUTE, m ? '1' : '0'); this.applyVol(); },
    hit(freq, dur, vol, pan = 0) {
      const ac = this.ac; if (!ac) return;
      const s = ac.createBufferSource(); s.buffer = this.noise;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = ac.createGain(), pn = ac.createStereoPanner ? ac.createStereoPanner() : null, t = ac.currentTime;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      s.connect(f).connect(g); if (pn) { pn.pan.value = pan; g.connect(pn).connect(this.out); } else g.connect(this.out);
      s.start(t, rnd(0, .5)); s.stop(t + dur);
    },
    tone(f0, f1, dur, vol) {
      const ac = this.ac; if (!ac) return;
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + dur);
    }
  };

  /* ---------- 操作 ---------- */
  addEventListener('keydown', e => {
    G.keys[e.code] = true;
    if ((e.code === 'KeyE' || e.code === 'KeyF') && G.running && !G.paused && !e.repeat) interact();
    if (e.code === 'Space' && G.running && !G.paused && !e.repeat) actionDown();
    if (e.code === 'KeyL' && G.running && !G.paused && !e.repeat) toggleLight();
    if (e.code === 'KeyC' && G.running && !G.paused && !e.repeat) toggleSit();
    if (G.running && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { G.keys[e.code] = false; if (e.code === 'Space') actionUp(); });
  addEventListener('blur', () => { G.keys = {}; actionUp(); });

  let look = null, stickId = null, stickO = null;
  const stick = $('#stick'), knob = stick.querySelector('i');
  const locked = () => document.pointerLockElement === canvas;
  const PC = !matchMedia('(pointer:coarse)').matches;
  canvas.addEventListener('pointerdown', e => {
    if (!G.running || G.paused) return;
    audio.start();
    if (e.pointerType === 'mouse') {
      if (locked()) { if (e.button === 0) interact(); return; }   // マウス固定中の左クリックで調べる
      if (!locked() && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (_) { } }
      if (!locked()) look = { id: e.pointerId, x: e.clientX, y: e.clientY };   // マウスを固定できないときはドラッグで見回す
      return;
    }
    const leftLow = e.clientX < innerWidth * .45 && e.clientY > innerHeight * .35;
    if (leftLow && stickId === null) {
      stickId = e.pointerId; stickO = [e.clientX, e.clientY];
      stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.hidden = false;
    } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
  });
  // iPhone の「画面の左右の端から指をすべらせると前のページに戻る」を、遊んでいる間は止める（左のスティックの操作で、ちくわゲームズのトップへ戻ってしまうため）
  canvas.addEventListener('touchstart', e => { if (!G.running) return; const x = e.changedTouches[0].clientX; if (e.cancelable && (x < 32 || x > innerWidth - 32)) e.preventDefault(); }, { passive: false });
  function turn(dx, dy, k) {
    G.yaw += dx * k; G.pitch += dy * k;
    G.pitch = Math.max(-1.15, Math.min(1.15, G.pitch));
  }
  document.addEventListener('mousemove', e => { if (locked() && G.running && !G.paused) turn(e.movementX, e.movementY, T.lookPC); });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === stickId) {
      let dx = e.clientX - stickO[0], dy = e.clientY - stickO[1]; const l = Math.hypot(dx, dy), m = 45;
      if (l > m) { dx *= m / l; dy *= m / l; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; G.mv = [dx / m, dy / m];
    } else if (look && e.pointerId === look.id && !locked()) {
      turn(e.clientX - look.x, e.clientY - look.y, e.pointerType === 'mouse' ? T.lookPC * 1.6 : T.lookTouch);
      look.x = e.clientX; look.y = e.clientY;
    }
  });
  const up = e => {
    if (e.pointerId === stickId) { stickId = null; stick.hidden = true; knob.style.transform = ''; G.mv = [0, 0]; }
    if (look && e.pointerId === look.id) look = null;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  $('#act').addEventListener('click', () => { audio.start(); interact(); });
  const bAct = $('#bAct');
  bAct.addEventListener('pointerdown', e => { e.preventDefault(); audio.start(); try { bAct.setPointerCapture(e.pointerId); } catch (_) { } if (G.running && !G.paused) actionDown(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => bAct.addEventListener(t, actionUp));
  bAct.addEventListener('contextmenu', e => e.preventDefault());
  $('#bSit').addEventListener('pointerdown', e => { e.preventDefault(); audio.start(); toggleSit(); });

  /* ---------- アクション（乗る・降りる・押したまま歩くと走る） ----------
     入り口は doAction() の 1 つ。あとで「走ったまま視線を向けるだけで効く」形にするときは、ここを呼ぶ条件だけ変える */
  const near = (pl, x, z) => Math.hypot(Math.max(pl.x0 - x, 0, x - pl.x1), Math.max(pl.z0 - z, 0, z - pl.z1));
  function findMount() {
    const px = player.position.x, pz = player.position.z, fx = Math.sin(G.yaw), fz = Math.cos(G.yaw);
    let best = null, bd = T.mountReach;
    for (const pl of plats) {
      const d = near(pl, px, pz); if (d >= bd) continue;
      const cx = Math.min(Math.max(px, pl.x0), pl.x1) - px, cz = Math.min(Math.max(pz, pl.z0), pl.z1) - pz, l = Math.hypot(cx, cz);
      if (l > .05 && Math.acos(Math.max(-1, Math.min(1, (cx * fx + cz * fz) / l))) > T.mountAngle) continue;   // 正面になければ乗らない
      best = pl; bd = d;
    }
    return best;
  }
  const softOff = new Set();      // 乗っているあいだ当たりを切っている物
  function setSolid(pl, on) { pl.meshes.forEach(m => { m.checkCollisions = on; }); if (on) softOff.delete(pl); else softOff.add(pl); }
  function mount(pl) {
    const r = T.radius;
    player.position.x = pl.x1 - pl.x0 > 2 * r ? Math.min(Math.max(player.position.x, pl.x0 + r), pl.x1 - r) : (pl.x0 + pl.x1) / 2;
    player.position.z = pl.z1 - pl.z0 > 2 * r ? Math.min(Math.max(player.position.z, pl.z0 + r), pl.z1 - r) : (pl.z0 + pl.z1) / 2;
    setSolid(pl, false); G.on = pl; G.footY = pl.top;
    if (!audio.se('creak')) { audio.hit(500, .15, .3); audio.tone(220, 330, .15, .06); }
  }
  const freeAt = (x, z) => G.tut ? SY.tut.free(x, z) : [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => {
    const ch = (SY.MAP[Math.floor(-(z + b * T.radius) / C)] || '')[Math.floor((x + a * T.radius) / C)];
    return ch && ch !== '#';
  });
  function dismount() {
    const pl = G.on, r = T.radius + .06;
    for (const turnBy of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {   // 正面 → 左右 → 後ろの順に、壁でない所へ降りる
      const fx = Math.sin(G.yaw + turnBy), fz = Math.cos(G.yaw + turnBy);
      let x = player.position.x, z = player.position.z;
      for (let i = 0; i < 40 && x > pl.x0 - r && x < pl.x1 + r && z > pl.z0 - r && z < pl.z1 + r; i++) { x += fx * .1; z += fz * .1; }
      if (!freeAt(x, z)) continue;
      player.position.x = x; player.position.z = z;
      G.on = null; G.footY = 0; if (!audio.se('creak', .7, 0, 1.15)) audio.hit(400, .15, .3);
      return;
    }
  }
  function doAction() {
    if (G.on) return dismount();
    const pl = findMount(); if (pl) mount(pl);
  }
  function actionDown() { if (G.hidden) return unhide(); if (G.sit) return toggleSit(false); G.actHeld = true; if (!G.moving) doAction(); }   // 座っているときは立つだけ
  // 座る（β0.17.1）：目が低く・ゆっくり・走れない。見つかりにくく、足音も小さい。物かげに座ると、その向こうのちくわ君からは見えない
  function toggleSit(on) {
    if (!G.running || G.paused || G.hidden || G.on) return;
    const v = on === undefined ? !G.sit : on; if (v === !!G.sit) return;
    G.sit = v; G.actHeld = false; $('#bSit').textContent = v ? '立つ' : '座る'; $('#bSit').classList.toggle('on', v);
    if (!audio.se('step2', .6, 0, .8)) audio.hit(300, .1, .15);
  }   // 止まっているときは乗り降り。歩いているときは押している間 走る
  function actionUp() { G.actHeld = false; }

  /* ---------- 調べる（画面の真ん中に何があるか） ---------- */
  let msgTimer = 0, aim = null;
  function say(t, sec = 3.5) { $('#msg').textContent = t; msgTimer = sec; }
  SY.say = say;
  SY.input = { interact, actionDown, actionUp, toggleLight, toggleSit, turn, openBag, closeAll };   // コントローラー（js/padplay.js）から使う
  // 調べられる物（metadata を持つメッシュ）。小さい物は見えない当たり（visibility 0）を一回り大きく付けている
  let inter = null;
  const tmpV = new V3();
  function findAim() {
    const hit = scene.pick(engine.getRenderWidth() / 2, engine.getRenderHeight() / 2, m => m.isPickable && m.isVisible && m.isEnabled() && m !== player);
    if (hit && hit.hit && hit.distance <= T.reach + .6 && hit.pickedMesh.metadata) return hit.pickedMesh.metadata;
    // 真ん中から少しずれていても、近くて見えている物を選ぶ（いちばん真ん中に近いもの）
    if (!inter) inter = scene.meshes.filter(m => m.metadata && m.metadata.kind);
    const eye = camera.globalPosition, fwd = camera.getDirection(V3.Forward());
    let best = null, bestA = T.aimAngle;
    for (const m of inter) {
      if (m.isDisposed() || !m.isEnabled()) continue;
      m.getBoundingInfo().boundingSphere.centerWorld.subtractToRef(eye, tmpV);
      const d = tmpV.length(); if (d < .01 || Math.hypot(tmpV.x, tmpV.z) > T.reach) continue;   // 床の物も届くように、横の距離で見る
      const a = Math.acos(Math.max(-1, Math.min(1, V3.Dot(fwd, tmpV.scale(1 / d)))));
      if (a >= bestA) continue;
      // 間に壁などがないか
      const r = scene.pickWithRay(new B.Ray(eye, tmpV.clone().normalize(), d), x => x.isPickable && x.isVisible && x.isEnabled() && x !== player);
      if (r && r.hit && r.pickedMesh !== m && r.distance < d - .35 && !(r.pickedMesh.metadata && r.pickedMesh.metadata.kind === m.metadata.kind)) continue;
      best = m.metadata; bestA = a;
    }
    return best;
  }
  function aimName(a) {
    if (!a) return '';
    if (a.kind === 'door') return SY.DOORS[a.door].name;
    if (a.kind === 'lockerBack') return has('key-lab') ? 'ロッカーに隠れる' : 'ロッカー';
    if (a.kind === 'pickup') return SY.ITEMS[a.item].kind === 'memo' ? 'メモ' : SY.ITEMS[a.item].name;
    if (a.kind === 'gear') return SY.gear(a.gear).name;
    return SY.NAMES[a.kind] || '';
  }
  const has = id => G.inv.includes(id);
  function give(id) {
    if (has(id)) return;
    G.inv.push(id);
    const it = SY.ITEMS[id];
    audio.tone(1300, 2000, .25, .1); audio.se('pickup');
    say(`「${it.name}」を手に入れた。`);
    $('#bBag').classList.add('new');
    if (it.kind === 'memo') openMemo(id);
    if (id === 'key-lab' && !E.on) setTimeout(spawnEnemy, T.enemy.spawnDelay * 1000);
    if (id === 'radio') { G.flags.radio = true; setTimeout(() => talk('start'), 1200); }
    if (id === 'fuse' && G.flags.radio) setTimeout(() => talk('fuse'), 900);
    saveGame();
  }
  function openDoor(ch, quiet) {
    const d = doors[ch]; if (!d || d.open) return;
    d.open = true; d.panel.checkCollisions = false;
    if (d.led) d.led.forEach(l => { l.material = lampGreenM; });
    if (quiet) { d.t = 1; d.hinge.rotation.y = d.base - 1.55; return; }
    if (!audio.se('door')) { audio.tone(140, 70, 1.4, .18); audio.hit(250, .9, .35); }
    saveGame();
  }
  function seLocked() { if (!audio.se('locked')) audio.hit(300, .25, .5); }
  function interact() {
    if (G.paused) return;
    if (G.hidden) return unhide();
    if (!aim) return;
    if (G.tut && SY.tut && SY.tut.interact(aim)) return;   // チュートリアルの部屋の物（js/tutorial.js）
    const k = aim.kind, F = G.flags;
    if (k === 'door') {
      const d = doors[aim.door], info = SY.DOORS[aim.door];
      if (d.open) return say(SY.TEXTS.doorOpen);
      const ck = G.char === 'chinko';
      // 2人のモードで変わる扉（β0.8.0）：珍光は古い扉に体当たり。相棒の部屋の扉は電子ロック
      if (info.code === 'clean') { (audio.se('keybeep') || audio.hit(1500, .05, .15)); return openKeypad('クリーンルーム：暗証番号', SY.CLEAN_CODE, () => { openDoor('J'); say('ピッ――「認証しました」。クリーンルームの扉が開いた。'); }, 'ブー。「暗証番号がちがいます」'); }
      if (aim.door === 'H' && ck) return bash('H');
      if (aim.door === 'B' && ck) return bash('B');
      if (aim.door === 'A' && ck) { seLocked(); return say('監禁部屋の扉。電子ロックだ。……中から、がたすのくしゃみが聞こえる。'); }
      if (aim.door === 'C' && ck && F.gaveFuse && !F.power) { if (!has('key-tank')) { seLocked(); return say('非常階段の扉。鍵がかかっている。'); } return bash('C'); }
      if (info.power && !F.power && !F.bypass) { seLocked(); return say(SY.TEXTS.exitNoPower); }
      if ((info.flag && !F[info.flag]) || (info.key && !has(info.key))) { seLocked(); return say(info.locked || `${info.name}。鍵がかかっている。`); }
      openDoor(aim.door);
      return say(info.use || (info.key ? `${SY.ITEMS[info.key].name}を使った。${info.name}が開いた。` : `${info.name}が開いた。`));
    }
    if (k === 'pickup') {
      const m = pickups[aim.pid]; if (m) { m.dispose(); delete pickups[aim.pid]; }
      if (!G.picked.includes(aim.pid)) G.picked.push(aim.pid);
      if (aim.item === 'key-elev') return takeElevKey();
      return give(aim.item);
    }
    if (k === 'gear' || k === 'battery') {
      dropGear(aim.id); if (!G.picked.includes(aim.id)) G.picked.push(aim.id);
      if (k === 'battery') {
        G.bat = Math.min(100, G.bat + T.battery.pick); G.batWarn = 0; if (!audio.se('pickup')) audio.hit(1600, .06, .25);
        say(`電池を見つけた。懐中電灯に入れた。（残り ${Math.round(G.bat)}%）`); saveGame(); return;
      }
      const it = SY.gear(aim.gear); G.owned.push(aim.gear);
      const cur = G.equip[it.slot], auto = cur === 'normal' || cur === 'none';
      if (auto) setEquip(it.slot, it.key);
      audio.tone(1300, 2000, .25, .1); audio.se('pickup'); $('#bBag').classList.add('new');
      say(`「${it.name}」を手に入れた。${auto ? '身につけた。' : ''}${it.desc}（持ち物の画面で付けかえられる）`, 5.5);
      saveGame(); return;
    }
    if (k === 'decon') {
      if (F.decon) return say(SY.TEXTS.deconDone);
      if (G.deconT > 0) return say(SY.TEXTS.deconBusy);
      (audio.se('button') || audio.hit(900, .1, .3)); say(SY.TEXTS.deconRun, 4); G.deconT = 9; audio.mist(9);
      return;
    }
    if (k === 'pod') {
      F.pod = (F.pod || 0) + 1;
      if (has('card-1')) return say(SY.TEXTS.pod3);
      if (F.pod < 2) { (audio.se('tap') || audio.hit(900, .08, .2)); return say(SY.TEXTS.pod1); }
      say(SY.TEXTS.pod2); if (!audio.se('ice')) { audio.hit(1800, .15, .5); audio.hit(400, .3, .3); }
      return setTimeout(() => { give('card-1'); setTimeout(() => { audio.sting(.45); G.flick = .8; say('――いま、凍った目が、こちらを見た。', 3); }, 2600); }, 1200);
    }
    if (k === 'podEmpty') return hide();
    if (k === 'terminal') {
      if (F.unlock) return say(SY.TEXTS.termDone);
      (audio.se('keybeep') || audio.hit(1500, .05, .15)); return openKeypad('端末：非常用暗証番号', SY.TERM_CODE, () => {
        F.unlock = true; if (doors.F.led) doors.F.led.forEach(l => { l.material = lampGreenM; });
        say(SY.TEXTS.termOk, 4); saveGame();
      }, SY.TEXTS.termNg);
    }
    if (k === 'rack') {
      (audio.se('tap') || audio.hit(900, .08, .2));
      return say(`ラック ${aim.n}。点滅していない赤いランプを数えた。……${SY.RACK_RED[aim.n - 1]}つ。`, 4);
    }
    if (k === 'bucket') {
      F.bucket = (F.bucket || 0) + 1;
      if (has('key-cell')) return say(SY.TEXTS.bucketEmpty);
      if (F.bucket < 2) { (audio.se('tap') || audio.hit(900, .08, .2)); return say(SY.TEXTS.bucket); }
      say(SY.TEXTS.bucket2); if (!audio.se('bucket')) audio.hit(600, .5, .3);
      return setTimeout(() => give('key-cell'), 1200);
    }
    if (k === 'lockerBack') {
      if (has('key-lab')) return hide();
      if (!audio.se('locker', .8)) audio.hit(700, .4, .3); say(SY.TEXTS.lockerBack);
      return setTimeout(() => give('key-lab'), 1200);
    }
    if (k === 'locker') return hide();
    if (k === 'safe') {
      if (has('key-tank')) return say(SY.TEXTS.safeEmpty);
      if (G.char === 'chinko' && F.radio && !F.t_safe) { F.t_safe = 1; talk('safe'); }
      (audio.se('tap') || audio.hit(900, .08, .2)); return openKeypad('金庫', SY.SAFE_CODE, () => {
        setSafeLamp(true); if (!audio.se('safe')) audio.hit(500, .3, .4); say(SY.TEXTS.safeOpen); setTimeout(() => give('key-tank'), 900);
      }, SY.TEXTS.safeWrong);
    }
    if (k === 'panel') {
      if (F.power || F.bypass) return say(SY.TEXTS.panelOn);
      if (F.gaveFuse) {
        if (G.char === 'chinko') return say(SY.TEXTS.panelGave);
        if (G.bat < T.batBypass) { (audio.se('tap') || audio.hit(900, .08, .2)); return say(SY.TEXTS.panelBatLow); }
        G.bat -= T.batBypass; F.bypass = true; exitLamp.material = lampGreenM; if (!audio.se('power')) { audio.tone(60, 120, 1.2, .18); audio.hit(1200, .1, .3); }
        saveGame(); return say(SY.TEXTS.panelBat, 4.5);
      }
      if (!has('fuse')) { (audio.se('tap') || audio.hit(900, .08, .2)); return say(SY.TEXTS.panel); }
      const pn = partner();
      return choose('fuse', ok => {
        G.inv = G.inv.filter(i => i !== 'fuse'); panelLamp.material = lampGreenM; if (!audio.se('power')) { audio.tone(60, 120, 1.6, .2); audio.hit(300, .5, .4); }
        if (!ok) { F.power = true; exitLamp.material = lampGreenM; say(SY.TEXTS.panelFuse); talk('kept', 1500); }
        else { F.gaveFuse = true; openDoor(G.char === 'chinko' ? 'A' : 'H', true); say(`ヒューズをはめて、${pn}の部屋のほうへ電気を回した。遠くで、扉の開く音がした。`, 4); talk('gave', 2500); }
        saveGame();
      });
    }
    // 地下1階・地上1階のしかけ（β0.9.0）
    if (k === 'exhibit') { (audio.se('tap') || audio.hit(900, .08, .2)); return say(SY.TEXTS['exhibit' + aim.n], 4.5); }
    if (k === 'armCtl') {
      if (F.armDone) return say(SY.TEXTS.armDone);
      if (!has('armkey')) { (audio.se('tap') || audio.hit(900, .08, .2)); return say(SY.TEXTS.armCtl); }
      F.armDone = true; armSmash(false); say(SY.TEXTS.armGo, 4.5); makeNoise(); saveGame(); return;
    }
    if (k === 'acase') return say(F.armDone ? SY.TEXTS.acaseBroken : SY.TEXTS.acase);
    if (k === 'reception') {
      if (F.recDone) return say(SY.TEXTS.receptionEmpty);
      F.recDone = true; if (!audio.se('drawer')) audio.hit(700, .2, .3); say(SY.TEXTS.reception); return setTimeout(() => give('key-desk'), 900);
    }
    if (k === 'gdesk') {
      if (has('card-sec')) return say(SY.TEXTS.gdeskEmpty);
      if (!has('key-desk')) { seLocked(); return say(SY.TEXTS.gdesk); }
      if (!audio.se('drawer')) audio.hit(700, .2, .3); say(SY.TEXTS.gdeskOpen); return setTimeout(() => give('card-sec'), 900);
    }
    if (k === 'secpanel') {
      if (F.exitOpen) return say(SY.TEXTS.secpanelDone);
      F.exitOpen = true; secLamp.material = lampGreenM; openDoor('Q');
      // 最後の山場：明かりが消え、ちくわ君が地上まで上がってくる
      G.black = 4; G.flick = 1.5; G.shake = 1; if (!audio.se('blackout')) audio.hit(250, .6, .6); audio.sting(.8); say(SY.TEXTS.secpanelGo, 4.5);
      if (E.on && E.node) { if (E.floor !== G.floor) E.arriveT = Math.min(E.arriveT, 4); else { E.state = 'chase'; E.alarmT = 6; E.lose = 0; E.path = null; E.lastSeen = [player.position.x, player.position.z]; } }
      saveGame(); return;
    }
    if (k === 'heavy') {
      if (F.shelf) return;
      F.shelf = true; if (!audio.se('shelf')) { audio.hit(160, .6, .6); audio.tone(90, 50, .8, .15); } G.shake = .6; makeNoise();
      moveShelf(); say(SY.TEXTS.heavyPush); saveGame(); return;
    }
    (audio.se('tap') || audio.hit(900, .08, .2));
    say(SY.TEXTS[k] || '……');
  }

  /* ---------- 4 桁の番号を押す画面（金庫・端末） ---------- */
  let code = '', kp = null;
  const showCode = () => { $('#kpShow').textContent = (code + '＿＿＿＿').slice(0, 4).split('').join(' '); };
  function openKeypad(title, answer, ok, ng) { kp = { answer, ok, ng }; $('#kpTitle').textContent = title; pause(true); code = ''; showCode(); $('#kpMsg').textContent = ''; $('#keypad').hidden = false; }
  function closeKeypad() { $('#keypad').hidden = true; pause(false); }
  function kpPress(d) {
    (audio.se('keybeep') || audio.hit(1200, .05, .15));
    if (d === 'c') code = ''; else if (code.length < 4) code += d;
    showCode(); $('#kpMsg').textContent = '';
  }
  function kpEnter() {
    if (code.length < 4) return;
    if (code === kp.answer) { closeKeypad(); (audio.se('keyok') || audio.tone(500, 900, .3, .1)); kp.ok(); }
    else { (audio.se('keyng') || audio.hit(300, .3, .4)); $('#kpMsg').textContent = kp.ng; code = ''; showCode(); }
  }
  $('#kpPad').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) kpPress(b.dataset.k); });
  $('#kpOk').addEventListener('click', kpEnter);
  $('#kpClose').addEventListener('click', closeKeypad);
  addEventListener('keydown', e => {
    if ($('#keypad').hidden) return;
    if (/^Digit\d$/.test(e.code) || /^Numpad\d$/.test(e.code)) kpPress(e.code.slice(-1));
    else if (e.code === 'Backspace' || e.code === 'Delete') kpPress('c');
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') kpEnter();
    else if (e.code === 'Escape') closeKeypad();
  });

  /* ---------- 持ち物とメモの画面 ---------- */
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function pause(on) {
    G.paused = on; if (on) G.pauseT = performance.now(); G.keys = {}; G.mv = [0, 0]; G.actHeld = false;
    if (on && document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  }
  const doneOf = {
    cell: () => doors.A.open, lab: () => doors.B.open, safe: () => has('key-tank'), power: () => !!(G.flags.power || G.flags.bypass), down: () => G.floor === 2,
    cell2: () => doors.H.open, lab2: () => doors.B.open, safe2: () => has('key-tank'), power2: () => !!(G.flags.power || G.flags.gaveFuse),
    decon: () => doors.D.open, card: () => doors.E.open, code: () => !!G.flags.unlock, key: () => has('key-elev'), rise: () => G.floor >= 3,
    clean: () => doors.J.open, pass: () => has('pass'), up: () => G.floor >= 4, sec: () => doors.R.open, unlock: () => !!G.flags.exitOpen, escape: () => false
  };
  const objective = () => SY.OBJECTIVES.find(o => (!o.char || o.char === G.char) && !doneOf[o.id]());
  function hintHtml() {
    const o = objective(); if (!o) return '';
    const n = Math.max(G.hintN[o.id] || 0, G.hintStart || 0);   // がたすは賢いので、1 つめがはじめから見える
    return `<h3>いまの目的</h3><p class="goal">${esc(o.goal)}</p>` +
      (n ? `<ul class="hints">${o.hints.slice(0, n).map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : '') +
      (n < o.hints.length ? `<button class="hintb" data-hint>${n ? 'もっと詳しいヒント' : 'ヒントを見る'}</button>` : '');
  }
  const SLOT_N = { shoes: '靴', clothes: '服', acc: 'アクセサリー', charm: 'お守り' };
  function equipHtml() {
    let h = `<h3>装備</h3><ul class="equip">`;
    for (const slot in SY.EQUIP) {
      const opts = SY.EQUIP[slot].filter((x, i) => i === 0 || G.owned.includes(x.key));
      const cur = SY.EQUIP[slot].find(x => x.key === G.equip[slot]) || SY.EQUIP[slot][0];
      h += `<li><span class="sl">${SLOT_N[slot]}</span><div class="opts">` +
        opts.map(o => `<button data-eq="${slot}:${o.key}"${o.key === cur.key ? ' class="on"' : ''}>${esc(o.name)}</button>`).join('') +
        `</div>${cur.desc ? `<span class="ed">${esc(cur.desc)}</span>` : ''}</li>`;
    }
    const st = G.stats;
    h += `</ul><p class="stat">速さ ${st.speed.toFixed(2)} m/秒 ・ 懐中電灯 ${Math.round(G.bat)}%${G.flags.charmUsed ? ' ・ お守りは砕けた' : ''}</p>`;
    return h;
  }
  function setEquip(slot, key) { G.equip[slot] = key; G.stats = calcStats(); }
  function openBag() {
    G.giveSure = false;
    pause(true); $('#bBag').classList.remove('new');
    const keys = G.inv.filter(id => SY.ITEMS[id].kind !== 'memo'), memos = G.inv.filter(id => SY.ITEMS[id].kind === 'memo');
    const li = id => `<li><b>${esc(SY.ITEMS[id].name)}</b><span>${esc(SY.ITEMS[id].desc || '')}</span></li>`;
    $('#bagBody').innerHTML = G.tut ? `<h3>持ち物</h3>${keys.length ? `<ul class="items">${keys.map(li).join('')}</ul>` : '<p class="none">まだ何も持っていない。</p>'}<p class="stat">拾った物は、ここに入る。（チュートリアル）</p>` :
      `<h3>持ち物</h3>${keys.length ? `<ul class="items">${keys.map(li).join('')}</ul>` : '<p class="none">まだ何も持っていない。</p>'}` +
      `<h3>メモ</h3>${memos.length ? `<ul class="memos">${memos.map(id => `<li><button data-memo="${id}">${esc(SY.ITEMS[id].name)}</button></li>`).join('')}</ul>` : '<p class="none">まだ拾っていない。</p>'}` +
      equipHtml() + hintHtml() + `<div class="giveup"><button data-giveup>${G.giveSure ? 'ほんとうにあきらめる' : 'あきらめる'}</button></div>`;
    $('#bag').hidden = false;
  }
  function openMemo(id) {
    pause(true);
    $('#memoTitle').textContent = SY.ITEMS[id].name;
    $('#memoText').textContent = SY.ITEMS[id].text;
    $('#memo').hidden = false;
  }
  // 音の設定の画面（index.html）を開いているあいだは止める。とじたら、ほかの画面が開いていなければ動かす
  SY.sndPause = on => { if (!G.running || G.ended) return; if (on) pause(true); else if ($('#bag').hidden && $('#memo').hidden && $('#choice').hidden && $('#keypad').hidden) pause(false); };
  function closeAll() { $('#bag').hidden = true; $('#memo').hidden = true; $('#snd').hidden = true; if (!G.ended) pause(false); }
  $('#bBag').addEventListener('click', () => { if (G.running) openBag(); });
  $('#bagBody').addEventListener('click', e => {
    const q = e.target.closest('[data-eq]'); if (q) { const [sl, k] = q.dataset.eq.split(':'); setEquip(sl, k); (audio.se('equip') || audio.hit(700, .06, .2)); saveGame(); return openBag(); }
    const b = e.target.closest('[data-memo]'); if (b) { $('#bag').hidden = true; openMemo(b.dataset.memo); return; }
    if (e.target.closest('[data-hint]')) { const o = objective(); if (o) G.hintN[o.id] = Math.min(o.hints.length, Math.max(G.hintN[o.id] || 0, G.hintStart || 0) + 1); return openBag(); }
    if (e.target.closest('[data-giveup]')) { if (!G.giveSure) { G.giveSure = true; return openBag(); } $('#bag').hidden = true; endGame('giveup'); }
  });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAll));
  addEventListener('keydown', e => {
    if (!G.running || G.ended || !$('#keypad').hidden) return;
    if (e.code === 'KeyI' || e.code === 'Tab') { e.preventDefault(); $('#bag').hidden && $('#memo').hidden ? openBag() : closeAll(); }
    else if (e.code === 'Escape' && G.paused) closeAll();
    // PC：持ち物・メモ・音の設定は E／F／Space／Enter でも閉じる（開いたのと同じキーの押しっぱなし・直後は無視）
    else if (G.paused && !e.repeat && /^(KeyE|KeyF|Space|Enter|NumpadEnter)$/.test(e.code) && performance.now() - (G.pauseT || 0) > 250 && $('#choice').hidden) {
      if (!$('#snd').hidden) { e.preventDefault(); $('#sndClose').click(); }
      else if (!$('#bag').hidden || !$('#memo').hidden) { e.preventDefault(); closeAll(); }
    }
  });
  // PC では「とじる」ボタンにキーの案内を付ける
  if (!matchMedia('(pointer:coarse)').matches) document.querySelectorAll('[data-close],#sndClose').forEach(b => { b.textContent = 'とじる（E）'; });

  /* ---------- 終わりの画面（脱出・あきらめる）と共有 ---------- */
  const KEY_BEST = 'kenkyujo-best';
  const fmt = t => { t = Math.floor(t); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  function endGame(type, ed) {
    if (G.ended) return;
    G.ended = true; pause(true); audio.siren(false); audio.bgm(type === 'caught' ? 'over' : 'off');
    const tm = fmt(G.t), clear = type === 'clear', caught = type === 'caught';
    if (!caught) CG.ls.del(KEY_SAVE);   // 脱出・あきらめたら、セーブは消す（捕まったときは残して、やり直せるように）
    $('#endRetry').hidden = !(caught && CG.ls.getJSON(KEY_SAVE));
    G.hidden = false; $('#hideov').hidden = true; $('#redv').style.opacity = 0; if (audio.dr) audio.dr.gain.value = 0;
    let bestTxt = '';
    if (clear) {
      const best = +CG.ls.get(KEY_BEST, 0) || 0;
      if (!best || G.t < best) { CG.ls.set(KEY_BEST, String(Math.floor(G.t))); bestTxt = best ? 'ベストタイム更新！' : 'はじめての脱出！'; }
      else bestTxt = 'ベスト ' + fmt(best);
    }
    $('#endTitle').textContent = clear ? '脱出' : caught ? '捕まった……' : 'まだ、地下にいる……';
    $('#endSub').textContent = clear ? 'エレベーターの扉が開くと、夜明けの光が差しこんだ。' : caught ? '暗闇の中で、ちくわ君は、静かに笑っていた。' : '出口は、見つからないままだ。';
    $('#endTime').textContent = (clear ? 'クリアタイム ' : '生き延びた時間 ') + tm;
    $('#endAgain').textContent = caught ? 'もう一度、はじめから' : 'もう一度はじめから';
    $('#endBest').textContent = bestTxt;
    // エンディング（β0.8.0）
    const en = ed && SY.ENDINGS[G.char] && SY.ENDINGS[G.char][ed.key];
    $('#endStory').hidden = $('#endEnds').hidden = !en;
    if (en) {
      $('#endTitle').textContent = `END ${ed.key}`;
      $('#endSub').textContent = '「' + en.title + '」';
      $('#endStory').textContent = en.text + (ed.trueEnd ? '\n\n――――\n' + SY.ENDINGS.TRUE.title + '\n\n' + SY.ENDINGS.TRUE.text : '');
      $('#endEnds').textContent = `このモードで見たエンディング：${['A', 'B', 'C', 'D'].map(k => ed.seen.includes(k) ? k : '・').join(' ')}（${ed.seen.length}/4）` + (ed.trueEnd ? '　真エンド ✓' : '');
    }
    const msg = clear ? `サイレント夜の研究施設から ${tm} で脱出した……！${en ? `（END ${ed.key}「${en.title}」）` : ''}` : caught ? `サイレント夜の地下で ${tm} 生き延びたけど、ちくわ君に捕まった……` : `サイレント夜の地下で ${tm} 生き延びた……`;
    $('#endShare').onclick = () => CG.share.open({ msg, tags: ['サイレント夜'], url: CG.pageUrl() });
    $('#hud').hidden = true;
    // 脱出したら、先にエンディングだけを見せて、「つづき」でクレジット → 時間・共有などの画面（1.0.1。前はクレジットが先だった）
    const rest = ['#endTime', '#endBest', '#endShare', '#endAgain'], roll = clear && SY.credits;
    rest.forEach(s => { $(s).hidden = !!roll; }); $('#endNext').hidden = !roll;
    $('#endNext').onclick = () => {
      $('#end').hidden = true;
      SY.credits(() => { rest.forEach(s => { $(s).hidden = false; }); $('#endNext').hidden = true; $('#end').hidden = false; });
    };
    $('#end').hidden = false; if (!caught && !audio.se(clear ? 'clear' : 'fail')) audio.tone(clear ? 300 : 120, clear ? 900 : 60, 1.6, .15);
  }
  $('#endAgain').addEventListener('click', () => { CG.ls.del(KEY_SAVE); location.reload(); });
  // 捕まったら、保存した所からやり直す（広告での復活は、広告を出すと決まってからここに入れる）
  $('#endRetry').addEventListener('click', () => { try { sessionStorage.setItem('kenkyujo-retry', '1'); } catch (_) { } location.reload(); });


  /* ---------- 隠れる（ロッカー） ---------- */
  function hide() {
    G.sit = false; $('#bSit').textContent = '座る'; $('#bSit').classList.remove('on');
    let b = hides[0], bd = 1e9;
    for (const l of hides) { const d = Math.hypot(l.x - player.position.x, l.z - player.position.z); if (d < bd) { bd = d; b = l; } }
    G.hid = { ex: b.ex, ez: b.ez };
    G.hidden = true; G.on = null; G.footY = 0; G.actHeld = false;
    player.position.x = b.x; player.position.z = b.z; G.yaw = G.hy = b.yaw; G.pitch = 0;
    flash.setEnabled(false); $('#hideov').hidden = false;
    if (!audio.se('locker')) audio.hit(500, .2, .35); say(`${b.what}の中で、息をひそめた。`, 3);
  }
  function unhide() {
    if (!G.hidden) return;
    G.hidden = false; player.position.x = G.hid.ex; player.position.z = G.hid.ez;
    flash.setEnabled(G.light); $('#hideov').hidden = true; if (!audio.se('locker', .7, 0, 1.15)) audio.hit(400, .15, .3); E.near = 0;
  }

  /* ---------- 敵：サイレントキメラ ちくわ君（巡回 → 追う → 見失って探す） ---------- */
  const E = { on: false, node: null, state: 'patrol', x: 0, z: 0, path: null, pt: 0, wp: 0, lastSeen: null, timer: 0, lose: 0, near: 0, dist: 99, yaw: 0, anim: 0, pathT: 0, hearLen: 99, spotted: false, stepT: 0, arms: [] };
  const BLOCK = new Set(['11,9', '4,8', '6,10', '4,10', '1,8', '1,9', '7,2', '10,2', '12,1', '13,3',
    '5,14', '6,14', '7,14', '8,14', '5,16', '13,16', '1,23', '2,23', '4,23', '5,23', '1,21', '7,21', '7,23', '9,21', '8,22', '9,23', '11,23', '13,21', '13,22']);   // 置いてある物のマス（敵はよける）
  const chOf = (c, r) => (SY.MAP[r] || '')[c];
  EXTRA_BLOCK.forEach(k => BLOCK.add(k));
  const passE = (c, r) => { const ch = chOf(c, r); if (!ch || '#CGseugxzKQ'.includes(ch) || BLOCK.has(c + ',' + r)) return false; return doors[ch] ? doors[ch].open : true; };
  const opaque = (c, r) => { const ch = chOf(c, r); return !ch || ch === '#' || (doors[ch] && !doors[ch].open); };
  const cc = x => Math.floor(x / C), cr = z => Math.floor(-z / C);
  function bfs(a, b) {
    if (a[0] === b[0] && a[1] === b[1]) return [];
    if (!passE(b[0], b[1])) return null;
    const key = (c, r) => c + ',' + r, prev = { [key(a[0], a[1])]: null }, q = [a];
    while (q.length) {
      const [c, r] = q.shift();
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = [c + dc, r + dr], k = key(n[0], n[1]);
        if (k in prev || !passE(n[0], n[1])) continue;
        prev[k] = [c, r];
        if (n[0] === b[0] && n[1] === b[1]) { const out = []; let cur = n; while (cur && !(cur[0] === a[0] && cur[1] === a[1])) { out.unshift(cur); cur = prev[key(cur[0], cur[1])]; } return out; }
        q.push(n);
      }
    }
    return null;
  }
  function los(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .25);
    for (let i = 1; i < n; i++) { const t = i / n; if (opaque(cc(ax + (bx - ax) * t), cr(az + (bz - az) * t))) return false; }
    return true;
  }
  // まっすぐ近づいてよいか（間に置き物のマス BLOCK が無い）
  function clearE(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .25), pc = cc(bx) + ',' + cr(bz);
    for (let i = 1; i < n; i++) { const t = i / n, k = cc(ax + (bx - ax) * t) + ',' + cr(az + (bz - az) * t); if (k !== pc && BLOCK.has(k)) return false; }
    return true;
  }
  // ちくわ君がぶつかる物（段ボール・棚・机などの当たりの箱。最初に使うときに集める）
  let eSolids = null;
  function enemySolids() {
    if (!eSolids) { const dp = new Set(Object.values(doors).map(d => d.panel)); eSolids = scene.meshes.filter(m => m.checkCollisions && m !== player && !dp.has(m)).filter(m => { m.computeWorldMatrix(true); const bb = m.getBoundingInfo().boundingBox, a = bb.minimumWorld, b = bb.maximumWorld; return b.x - a.x < 6 && b.z - a.z < 6 && b.y > .25 && a.y < 1; }); }
    return eSolids.map(m => { const bb = m.getBoundingInfo().boundingBox, a = bb.minimumWorld, b = bb.maximumWorld; return { m, x0: a.x, x1: b.x, z0: a.z, z1: b.z, top: b.y }; });   // 動く物（倒れた棚など）もあるので、箱の位置は毎回読む
  }
  // 座っているとき：ちくわ君との間に、高さ .5m 以上の物があれば見えない
  function behindCover(ax, az, bx, bz) {
    for (const o of enemySolids()) {
      if (!o.m.checkCollisions || !o.m.isEnabled() || o.top < .5) continue;
      let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
      for (const [p, q, lo, hi] of [[ax, dx, o.x0, o.x1], [az, dz, o.z0, o.z1]]) {
        if (Math.abs(q) < 1e-6) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
        let a = (lo - p) / q, b = (hi - p) / q; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) break;
      }
      if (t0 <= t1 && t1 > .02 && t0 < .98) return true;
    }
    return false;
  }
  function buildEnemy() {
    const n = new B.TransformNode('enemy', scene), meshes = [];
    const skin = mat('eSkin', { color: hex('#b8895f'), emissive: hex('#2c1709'), spec: new C3(.12, .12, .12) });
    const dark = mat('eDark', { color: hex('#0a0505') });
    const red = mat('eRed', { color: C3.Black(), emissive: hex('#ff2014') }); red.disableLighting = true;
    const add = (m, parent, x, y, z) => { m.parent = parent; m.position.set(x, y, z); m.isPickable = false; meshes.push(m); return m; };
    const cyl = (h, d, m) => { const c = B.MeshBuilder.CreateCylinder('e', { height: h, diameter: d, tessellation: 14 }, scene); c.material = m; return c; };
    add(cyl(1.4, .58, skin), n, 0, 1.15, 0);
    const neck = add(cyl(.5, .3, skin), n, 0, 1.95, .08); neck.rotation.x = .25;
    const head = cyl(.62, .5, skin); head.rotation.x = Math.PI / 2; add(head, n, 0, 2.2, .26);
    const hole = B.MeshBuilder.CreateDisc('hole', { radius: .2, tessellation: 20 }, scene); hole.material = dark; hole.rotation.y = Math.PI; add(hole, n, 0, 2.2, .58);
    for (const sx of [-1, 1]) { const e = B.MeshBuilder.CreateSphere('eye', { diameter: .07 }, scene); e.material = red; add(e, n, sx * .17, 2.36, .55); }
    E.arms = [];
    for (const sx of [-1, 1]) {
      const sh = new B.TransformNode('sh', scene); sh.parent = n; sh.position.set(sx * .42, 1.75, 0);
      const arm = cyl(1.7, .1, skin); add(arm, sh, 0, -.85, 0); const hand = cyl(.3, .07, dark); add(hand, sh, 0, -1.75, 0);
      E.arms.push(sh);
      add(cyl(1.0, .17, skin), n, sx * .17, .5, 0);
    }
    const l = new B.PointLight('eLight', new V3(0, 2.2, .5), scene); l.parent = n; l.diffuse = hex('#ff2a1a'); l.range = 5; l.intensity = .55;
    meshes.forEach(m => sg.addShadowCaster(m));
    E.node = n; E.light = l;
    { const f = footSrc.createInstance('foot'); f.parent = n; f.position.set(0, .009, 0); f.scaling.set(1.7, 1, 1.6); f.isPickable = false; }   // 足もとの影
    // 見た目は開発者が作ったモデル（β0.14.0。Meshy で作って dev/blender/chikuwa_kun.py で軽くした）に骨と動きを入れたもの（β0.19.0。dev/blender/chikuwa_rig.py）。
    // 動きは idle（待機）・walk（歩き）・chase（追いかけ）・catch（捕まえ。1 回だけ）。読めたら上の仮の形を隠す
    if (!LITE) texCap(T.mobile.texEnemy);   // ちくわ君は間近で見るので、少し細かく
    const body = E.body = new B.TransformNode('eBody', scene); body.parent = n; body.scaling.setAll(1.25);
    if (B.SceneLoader && B.SceneLoader.ImportMeshAsync) B.SceneLoader.ImportMeshAsync('', 'assets/models/', 'chikuwa_kun_rig.glb', scene).then(r => {
      r.meshes[0].parent = body;
      r.meshes.forEach(me => { me.isPickable = false; me.receiveShadows = true; me.alwaysSelectAsActiveMesh = true; if (me.material) me.material.maxSimultaneousLights = 10; if (me.getTotalVertices() > 0) sg.addShadowCaster(me); });
      meshes.forEach(m => { m.visibility = 0; sg.removeShadowCaster(m); });
      E.anims = {}; r.animationGroups.forEach(g => { g.stop(); E.anims[g.name] = g; });
      for (const k of ['idle', 'walk', 'chase']) { const g = E.anims[k]; if (g) { g.start(true, 1); g.weight = k === 'idle' ? 1 : 0; } }
      E.animW = { idle: 1, walk: 0, chase: 0 };
    }).catch(e => console.warn('ちくわ君のモデルを読めませんでした', e));
    if (!ghost) ghost = makeGhost();   // 一瞬見える姿も先に読んでおく
  }
  // 動きの切りかえ（0.25 秒で重みを入れかえる）。歩き・追いかけの速さは、そのときの移動の速さに合わせる
  function enemyAnim(dt, moving, sp) {
    const A = E.anims; if (!A || E.catching) return;
    const want = !moving ? 'idle' : E.state === 'chase' ? 'chase' : 'walk', k = Math.min(1, dt / .25);
    for (const nm of ['idle', 'walk', 'chase']) { const g = A[nm]; if (!g) continue; E.animW[nm] += ((nm === want ? 1 : 0) - E.animW[nm]) * k; g.weight = E.animW[nm]; }
    const ET = T.enemy;
    if (A.walk) A.walk.speedRatio = Math.max(.7, Math.min(1.4, sp / ET.patrol));
    if (A.chase) A.chase.speedRatio = Math.max(.7, Math.min(1.4, sp / ET.chase));
  }
  // 捕まえる動き（1 回だけ）
  function enemyCatch() {
    const A = E.anims; if (!A || !A.catch) return;
    E.catching = true; ['idle', 'walk', 'chase'].forEach(nm => { if (A[nm]) A[nm].weight = 0; });
    A.catch.stop(); A.catch.weight = 1; A.catch.start(false, 1);
  }
  function spawnEnemy() {
    if (E.on || G.ended) return;
    if (!E.node) buildEnemy();
    const q = SY.cellPos(12, 9); E.x = q.x; E.z = q.z; E.on = true; E.state = 'patrol'; E.path = null; E.wp = 0; E.floor = 1;
    if (G.floor !== 1) { E.arriveT = 30; E.node.setEnabled(false); E.light.setEnabled(false); return; }
    E.node.setEnabled(true); E.light.setEnabled(true); G.shake = .5; audio.bang(); audio.growl();
    say('……どこかで、重いものを引きずる音がした。', 4.5);
  }
  const WPS1 = [[11, 6], [11, 8], [13, 10], [9, 10], [11, 8], [6, 6], [6, 8], [2, 10], [5, 9], [6, 9], [3, 5], [12, 5], [9, 3], [2, 2]];
  const WPS2 = [[2, 18], [7, 18], [12, 19], [7, 16], [6, 15], [3, 22], [2, 21], [5, 22], [12, 22], [11, 21], [8, 21], [11, 15], [12, 14], [2, 15]];
  const WPS3 = [[3, 29], [3, 32], [9, 33], [16, 32], [3, 36], [9, 37], [13, 31], [6, 31], [15, 28]];
  const WPS4 = [[2, 41], [2, 43], [8, 45], [16, 44], [8, 48], [3, 45], [12, 43], [6, 40], [14, 41], [14, 48]];
  const WPSF = { 1: WPS1, 2: WPS2, 3: WPS3, 4: WPS4 };
  let WPS = WPS1;
  const arriveAt = () => SY.cellPos(...findCh(SY.ARRIVE[G.floor] || 'T'));
  // 階をまたいで追ってくる：ちがう階にいるあいだは arriveT を数え、0 になったら降りてきた場所に現れる
  function arrive() {
    const q = arriveAt(); E.x = q.x; E.z = q.z; E.floor = G.floor; E.state = G.flags.alarm && G.floor === 2 ? 'chase' : 'patrol';
    E.path = null; E.wp = 0; E.lose = 0; E.lastSeen = [player.position.x, player.position.z];
    E.node.setEnabled(true); E.light.setEnabled(true);
    audio.bang(); audio.growl(); G.shake = .6; say('……下の階から、何かが上がってきた。', 4);
  }
  function updateEnemy(dt) {
    if (!E.on) return;
    if (E.floor !== G.floor) {
      E.dist = 99;
      if ((E.arriveT -= dt) <= 0) {
        const q = arriveAt();
        if (Math.hypot(player.position.x - q.x, player.position.z - q.z) < 5) { E.arriveT = 8; if (!E.warned) { E.warned = true; audio.scrape(); say('……階段の上で、何かが待っている。', 4); } }   // 降りてくる所の目の前には出ない
        else arrive();
      }
      return;
    }
    WPS = WPSF[G.floor];
    if (E.alarmT > 0) E.alarmT -= dt;
    const ET = T.enemy, px = player.position.x, pz = player.position.z, hid = G.hidden;
    const d = E.dist = Math.hypot(px - E.x, pz - E.z), eC = [cc(E.x), cr(E.z)], pC = [cc(px), cr(pz)];
    // 見える・聞こえる
    const sight = ET.sight * G.stats.sightMul * (G.light && G.bat > 0 ? 1 : T.battery.offSight);   // 明かりを消すと見つかりにくい
    const sees = !hid && d < sight * (G.sit ? T.sit.sight : 1) && los(E.x, E.z, px, pz) && !(G.sit && behindCover(E.x, E.z, px, pz));
    E.pathT -= dt;
    if (E.pathT <= 0) { const p = bfs(eC, pC); E.hearLen = p ? p.length * C : 99; E.pathT = .4; if (E.state === 'chase' || E.state === 'search') E.path = null; }
    const noise = hid ? 0 : (G.run ? ET.hearRun : G.moving ? ET.hearWalk : ET.hearStill) * (G.moving ? G.stats.hearMul : 1) * (G.sit ? (G.moving ? T.sit.hear : T.sit.still) : 1);
    const hears = !hid && E.hearLen <= noise;
    if (sees || hears) {
      if (E.state !== 'chase') {
        E.state = 'chase'; E.path = null; audio.growl();
        if (!E.spotted) { E.spotted = true; audio.sting(); G.shake = 1; G.flick = 1.4; say('……見つかった！', 2.5); } else { audio.sting(.5); G.shake = .6; }
      }
      E.lose = 0; if (sees) E.lastSeen = [px, pz]; else E.lastSeen = E.lastSeen || [px, pz];
    } else if (E.state === 'chase' && !(E.alarmT > 0 && !hid)) {
      E.lose += dt;
      if (E.lose > ET.loseTime) { E.state = 'search'; E.timer = ET.searchTime; E.path = null; }
    }
    // 行き先
    let tx = null, tz = null, sp = ET.patrol;
    if (E.state === 'chase') {
      sp = sees ? ET.chase : ET.chaseHear;
      if (sees && los(E.x, E.z, px, pz) && d < 4 && clearE(E.x, E.z, px, pz)) { tx = px; tz = pz; }   // 間に置き物のマスがあるときは、まっすぐ来ずに道をたどる
      else { const t = sees || hears || (E.alarmT > 0 && !hid) ? [px, pz] : E.lastSeen; E.tgt = [cc(t[0]), cr(t[1])]; }
    } else if (E.state === 'search') {
      sp = ET.search; E.tgt = [cc(E.lastSeen[0]), cr(E.lastSeen[1])];
      if (eC[0] === E.tgt[0] && eC[1] === E.tgt[1]) { E.timer -= dt; if (E.timer <= 0) { E.state = 'patrol'; E.path = null; } }
    } else {
      E.tgt = WPS[E.wp % WPS.length];
      if (eC[0] === E.tgt[0] && eC[1] === E.tgt[1]) { E.wp = (E.wp + 1 + Math.floor(Math.random() * 3)) % WPS.length; E.path = null; }
    }
    if (tx === null && E.tgt && !(eC[0] === E.tgt[0] && eC[1] === E.tgt[1] && E.state !== 'patrol' && E.state !== 'chase')) {
      if (!E.path || E.pt >= E.path.length) { E.path = bfs(eC, E.tgt); E.pt = 0; if (!E.path) { E.wp++; E.path = null; } }
      if (E.path && E.path[E.pt]) { const n = E.path[E.pt], q = SY.cellPos(n[0], n[1]); tx = q.x; tz = q.z; }
    } else if (tx === null && E.state === 'chase' && E.lastSeen) { tx = E.lastSeen[0]; tz = E.lastSeen[1]; }
    let moving = false;
    if (tx !== null) {
      const dx = tx - E.x, dz = tz - E.z, l = Math.hypot(dx, dz), st = sp * dt;
      if (l <= st) { E.x = tx; E.z = tz; if (E.path) E.pt++; } else { E.x += dx / l * st; E.z += dz / l * st; moving = true; }
      if (l > .05) { let da = Math.atan2(dx, dz) - E.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); E.yaw += da * Math.min(1, dt * 6); }
    }
    // 物にめりこまない：当たりの箱の中に入ったら、いちばん近い辺の外へ押し出す（段ボールをすり抜ける不具合の修正）
    { const er = .45; let pushed = false; for (const o of enemySolids()) {
      if (!o.m.checkCollisions || !o.m.isEnabled()) continue;
      const dd = [E.x - (o.x0 - er), o.x1 + er - E.x, E.z - (o.z0 - er), o.z1 + er - E.z], m = Math.min(...dd);
      if (m <= 0) continue;
      const i = dd.indexOf(m); if (i === 0) E.x = o.x0 - er; else if (i === 1) E.x = o.x1 + er; else if (i === 2) E.z = o.z0 - er; else E.z = o.z1 + er; pushed = true;
    }
      // 押し返されて行き先のマスの真ん中に着けないときは、その点を飛ばす（引っかかって止まらないように）
      E.stuck = pushed && moving ? (E.stuck || 0) + dt : 0;
      if (E.stuck > 1.2) { E.stuck = 0; if (E.path && E.pt < E.path.length) E.pt++; else { E.path = null; if (E.state === 'patrol') E.wp = (E.wp + 1) % WPS.length; } } }
    E.anim += dt * (moving ? sp * 2.2 : .8);
    const n = E.node; n.position.set(E.x, 0, E.z); n.rotation.y = E.yaw;
    if (E.anims) { n.rotation.z = 0; n.rotation.x = 0; enemyAnim(dt, moving, sp); }   // 骨の動きがあるときは、体のかたむきも動きにまかせる
    else { n.rotation.z = Math.sin(E.anim * .5) * .06; n.rotation.x = .08 + (E.state === 'chase' ? .12 : 0); }
    E.arms.forEach((a, i) => { a.rotation.x = Math.sin(E.anim + i * Math.PI) * (moving ? .6 : .12); a.rotation.z = (i ? -1 : 1) * (.06 + Math.sin(E.anim * .7) * .05); });
    // 重い足音（近いほど大きく。左右の向きも）
    if (moving && d < 16) {
      E.stepT -= dt * sp; if (E.stepT <= 0) {
        E.stepT = 1.0; const rx = (E.x - px) * Math.cos(G.yaw) - (E.z - pz) * Math.sin(G.yaw);
        { const v = Math.max(.05, .55 * (1 - d / 16)), pn = Math.max(-1, Math.min(1, rx / Math.max(d, .5))); if (!audio.se('estep', v / .55, pn, rnd(.9, 1.08))) audio.hit(140, .22, v, pn); }
      }
    }
    // 捕まる・ロッカーの前で粘られて見つかる
    if (!hid && d < ET.catch && (E.state === 'chase' || E.state === 'search')) return caught();
    if (hid && d < 2.2 && E.state !== 'patrol') { E.near += dt; if (E.near > ET.hideFind) return caught(); } else E.near = Math.max(0, E.near - dt * .6);
  }
  function caught() {
    if (G.caught || G.ended) return;
    if (G.equip.charm === 'omamori' && !G.flags.charmUsed) return charmSave();
    if (G.char === 'chinko' && !G.flags.shook) return shakeOff();
    G.caught = true; enemyCatch(); audio.sting(); if (!audio.se('caught')) audio.hit(300, .6, .7); G.shake = 2; $('#redv').style.opacity = 1;
    say('――見つかった。', 2);
    setTimeout(() => endGame('caught'), 1100);
  }

  // 横丁のお守り：1 度だけ身代わりになり、ちくわ君をいちばん遠い巡回地点へ退かせる
  // 珍光：1 度だけ振りほどく（格闘技の経験）
  function shakeOff() { G.flags.shook = true; repel(SY.LINES.shake); if (!audio.se('bash', .9, 0, .8)) audio.hit(120, .6, .9); }
  function repel(msg) {
    if (G.hidden) unhide();
    const pc = [cc(player.position.x), cr(player.position.z)]; let best = null, bl = -1;
    WPS.forEach((w, i) => { const p = bfs(pc, w); if (p && p.length > bl) { bl = p.length; best = i; } });
    if (best !== null) { const q = SY.cellPos(...WPS[best]); E.x = q.x; E.z = q.z; E.wp = best; }
    E.state = 'patrol'; E.path = null; E.lose = 0; E.near = 0; E.alarmT = 0;
    G.shake = 1.4; G.flick = 1.2; audio.sting(.8); audio.growl(); say(msg, 5); saveGame();
  }
  function charmSave() {
    G.flags.charmUsed = true; G.owned = G.owned.filter(k => k !== 'omamori'); setEquip('charm', 'none');
    if (G.hidden) unhide();
    const pc = [cc(player.position.x), cr(player.position.z)]; let best = null, bl = -1;
    WPS.forEach((w, i) => { const p = bfs(pc, w); if (p && p.length > bl) { bl = p.length; best = i; } });
    if (best !== null) { const q = SY.cellPos(...WPS[best]); E.x = q.x; E.z = q.z; E.wp = best; }
    E.state = 'patrol'; E.path = null; E.lose = 0; E.near = 0; E.alarmT = 0;
    $('#fade').classList.add('flash'); setTimeout(() => $('#fade').classList.remove('flash'), 120);
    G.shake = 1.4; G.flick = 1.2; audio.sting(.8); audio.growl(); if (!audio.se('shatter')) audio.hit(3000, .4, .6);
    say('お守りが、音を立てて砕けた。……ちくわ君が、悲鳴をあげて闇に退いた。', 5);
    saveGame();
  }

  /* ---------- こわさの演出（心音・うなり・ふいの物音・停電・画面の赤み・ゆれ） ---------- */
  Object.assign(audio, {
    thump(v) {
      const ac = this.ac; if (!ac) return;
      if (this.se('heart', v / .5)) return;
      [[0, 1], [.2, .7]].forEach(([dl, k]) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + dl;
        o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(34, t + .16);
        g.gain.setValueAtTime(v * k, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
        o.connect(g).connect(this.out); o.start(t); o.stop(t + .22);
      });
    },
    sting(k = 1) {
      const ac = this.ac; if (!ac) return;
      if (this.se('sting', k)) return;
      const t = ac.currentTime, f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.connect(this.out);
      [190, 201, 283, 449].forEach(fr => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(fr * 1.6, t); o.frequency.exponentialRampToValueAtTime(fr * .6, t + 1.4);
        g.gain.setValueAtTime(.11 * k, t); g.gain.exponentialRampToValueAtTime(.001, t + 1.5);
        o.connect(g).connect(f); o.start(t); o.stop(t + 1.6);
      });
      this.hit(2400, .5, .7 * k);
    },
    growl() {
      const ac = this.ac; if (!ac) return;
      if (this.se('growl', 1, 0, rnd(.9, 1.05))) return;
      const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(44, t + 1.2);
      f.type = 'lowpass'; f.frequency.value = 320; lf.frequency.value = 22; lg.gain.value = .07; lf.connect(lg).connect(g.gain);
      g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.2, t + .15); g.gain.exponentialRampToValueAtTime(.001, t + 1.4);
      o.connect(f).connect(g).connect(this.out); o.start(t); lf.start(t); o.stop(t + 1.5); lf.stop(t + 1.5);
    },
    bang() { if (this.se('bang', 1, rnd(-.9, .9), rnd(.85, 1.1))) return; this.hit(170, .7, .75, rnd(-.9, .9)); this.tone(95, 38, .6, .16); },
    scrape() {
      const ac = this.ac; if (!ac) return;
      if (this.se('scrape', 1, rnd(-.9, .9))) return;
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), pn = ac.createStereoPanner ? ac.createStereoPanner() : null;
      s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(380, t); f.frequency.exponentialRampToValueAtTime(1500, t + 1.6);
      g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.26, t + .5); g.gain.linearRampToValueAtTime(.001, t + 1.7);
      s.connect(f).connect(g); if (pn) { pn.pan.value = rnd(-.9, .9); g.connect(pn).connect(this.out); } else g.connect(this.out); s.start(t, rnd(0, .4)); s.stop(t + 1.8);
    },
    whisper() {
      const ac = this.ac; if (!ac) return;
      if (this.se('whisper', 1, rnd(-1, 1))) return;
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain(), pn = ac.createStereoPanner ? ac.createStereoPanner() : null;
      s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 7; f.frequency.value = rnd(1400, 2300);
      lf.frequency.value = rnd(5, 8); lg.gain.value = .03; lf.connect(lg).connect(g.gain);
      g.gain.setValueAtTime(.0, t); g.gain.linearRampToValueAtTime(.06, t + .7); g.gain.linearRampToValueAtTime(0, t + 2.6);
      s.connect(f).connect(g); if (pn) { pn.pan.value = rnd(-1, 1); g.connect(pn).connect(this.out); } else g.connect(this.out);
      s.start(t); lf.start(t); s.stop(t + 2.7); lf.stop(t + 2.7);
    },
    drone() {
      const ac = this.ac; if (!ac || this.dr) return;
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 37; f.type = 'lowpass'; f.frequency.value = 150; g.gain.value = 0;
      o.connect(f).connect(g).connect(this.bus.hum); o.start(); this.dr = g;
    }
  });
  let hbT = 0;
  const redv = $('#redv');
  const AMB = [
    () => { audio.bang(); say('……いまの音は、なんだ。', 3); },
    () => { audio.scrape(); say('壁の向こうで、何かが引っかいている。', 3.5); },
    () => { audio.whisper(); say('……耳もとで、誰かが何か言った。', 3.5); },
    () => { G.black = rnd(.9, 2); if (!audio.se('blackout')) { audio.hit(250, .5, .5); audio.tone(120, 50, 1.2, .12); } },
    () => { G.flick = rnd(.8, 1.8); if (!audio.se('flicker')) audio.hit(1800, .12, .3); },
    () => { audio.whisper(); G.flick = 1; },
    () => { if (G.flags.radio && G.danger < .1) { G.flags.t_chat = 0; talk('chat'); } else { audio.bang(); } },
    () => { if (!glimpse()) { audio.scrape(); say('……すぐ近くで、何かが息をしている。', 3.5); } }
  ];
  // ふいに、ちくわ君の姿が一瞬だけ見える（本物ではない。遠く離れているときだけ）
  let ghost = null;
  // 一瞬見える姿は、骨のない元のモデル（骨つきの複製は本体の骨につられて本体の場所に描かれるため）。読めないうちは仮の形の複製
  function makeGhost() {
    const gh = new B.TransformNode('ghost', scene), fb = E.node.getChildMeshes(true).filter(m => m.name !== 'eLight' && m.getClassName() === 'Mesh');
    const tmp = fb.map(m => { const c = m.clone('ghostP', gh); if (c) { c.visibility = 1; c.isPickable = false; } return c; }).filter(Boolean);
    const bd = new B.TransformNode('ghostBody', scene); bd.parent = gh; bd.scaling.setAll(1.25);
    if (B.SceneLoader && B.SceneLoader.ImportMeshAsync) B.SceneLoader.ImportMeshAsync('', 'assets/models/', 'chikuwa_kun.glb', scene).then(r => {
      r.meshes[0].parent = bd; r.meshes.forEach(me => { me.isPickable = false; if (me.material) me.material.maxSimultaneousLights = 10; });
      tmp.forEach(m => m.dispose());
    }).catch(() => { });
    gh.setEnabled(false); return gh;
  }
  function glimpse() {
    if (G.t < 60 || G.hidden || G.on) return false;
    if (E.on && E.floor === G.floor && E.dist < 16) return false;
    if (!E.node) { buildEnemy(); E.node.setEnabled(false); E.light.setEnabled(false); }
    const px = player.position.x, pz = player.position.z, s = Math.sin(G.yaw), c = Math.cos(G.yaw);
    for (const d of [10, 9, 8, 7, 6]) {
      const x = px + s * d, z = pz + c * d, ch = chOf(cc(x), cr(z));
      if (!ch || ch === '#' || BLOCK.has(cc(x) + ',' + cr(z)) || !los(px, pz, x, z)) continue;
      if (!ghost) ghost = makeGhost();
      ghost.position.set(x, 0, z); ghost.rotation.set(.15, G.yaw + Math.PI, 0); ghost.setEnabled(true);
      audio.sting(.6); G.shake = .8;
      setTimeout(() => { G.flick = .5; }, 200);
      const gh = ghost; setTimeout(() => { if (!gh.isDisposed()) gh.setEnabled(false); }, 380);   // モデルの読みこみで作り直されても落ちないように
      setTimeout(() => say('……いま、通路の先に、何かが立っていた。', 3.5), 700);
      return true;
    }
    return false;
  }
  // 懐中電灯：電池が減る・少ないと暗くちらつく・消せる
  function toggleLight(on) {
    G.light = on === undefined ? !G.light : on;
    if (!G.hidden) flash.setEnabled(G.light);
    if (!audio.se('click', 1, 0, G.light ? 1.1 : .9)) audio.hit(G.light ? 2200 : 1700, .04, .25);
    $('#bLight').classList.toggle('off', !G.light);
    say(G.light ? '懐中電灯をつけた。' : '懐中電灯を消した。……暗闇なら、見つかりにくい。', 2.5);
  }
  $('#bLight').addEventListener('click', () => { if (G.running && !G.paused) toggleLight(); });
  const batBar = $('#bat i');
  function updateBattery(dt) {
    const BT = T.battery;
    if (G.light && !G.hidden && G.bat > 0) G.bat = Math.max(0, G.bat - BT.drain * G.stats.batMul * dt);
    const w = Math.round(G.bat) + '%'; if (batBar.style.width !== w) { batBar.style.width = w; $('#bat').classList.toggle('low', G.bat < BT.low); }
    const lv = G.bat <= 0 ? 3 : G.bat < BT.empty ? 2 : G.bat < BT.low ? 1 : 0;
    if (lv > G.batWarn) {
      G.batWarn = lv; (audio.se('batwarn') || audio.hit(1400, .05, .2));
      say(['', '懐中電灯の光が、弱くなってきた。電池を探さないと。', '電池が、もうほとんどない……！', '……電池が切れた。光が、ほとんど届かない。'][lv], 4);
      if (lv === 3) { G.flick = 1.2; audio.sting(.35); }
    }
  }
  function batK() {
    const BT = T.battery, b = G.bat;
    if (b <= 0) return BT.deadK * (Math.random() < .04 ? .3 : 1);
    if (b < BT.empty) return (.35 + .25 * b / BT.empty) * (Math.random() < .12 ? rnd(0, .3) : 1);
    if (b < BT.low) return (.6 + .4 * (b - BT.empty) / (BT.low - BT.empty)) * (Math.random() < .03 ? rnd(.1, .5) : 1);
    return 1;
  }
  function updateHorror(dt) {
    const near = E.on && E.floor === G.floor;
    const target = near ? Math.max(0, 1 - E.dist / 13) * (E.state === 'chase' ? 1 : .5) : 0;
    G.danger += (target - G.danger) * Math.min(1, dt * 2.5);
    const dg = G.danger;
    // BGM：見つかって追われている（chase）・探されている（search）あいだは盛り上がり、巡回にもどったら落ち着いた所へ
    if (!G.ended && !G.caught) audio.bgm(G.tut ? 'off' : near && (E.state === 'chase' || E.state === 'search') ? 'chase' : 'calm');
    audio.drone(); if (audio.dr) audio.dr.gain.setTargetAtTime(dg * .09 + (E.on ? .012 : 0), audio.ac.currentTime, .3);
    if (E.on && dg > .05) { hbT -= dt * (.9 + dg * 2.4); if (hbT <= 0) { hbT = 1; audio.thump(.12 + dg * .5); G.shake = Math.max(G.shake, dg * .3); } }
    G.amb -= dt;
    if (G.amb <= 0) { G.amb = rnd(14, 30) * (E.on ? .7 : 1); if (!G.hidden && !G.tut) AMB[Math.floor(Math.random() * AMB.length)](); }
    if (G.black > 0) G.black -= dt;
    // 画面：赤み・色のにじみ・周辺の暗さ・ざらつき・霧
    const pulse = .5 + .5 * Math.sin(performance.now() * (.004 + dg * .008));
    redv.style.opacity = G.caught ? 1 : Math.min(.9, dg * (.55 + .25 * pulse));
    fx.chromaticAberration.aberrationAmount = 10 + dg * 60 + G.shake * 40 + (G.wob || 0) * 70;
    fx.imageProcessing.vignetteWeight = 4 + dg * 7;
    fx.grain.intensity = 16 + dg * 22;
    scene.fogDensity = T.fog * (G.fogK || 1) + dg * .05;
    G.shake = Math.max(0, G.shake - dt * 1.2);
    const base = T.flash.intensity * batK();
    if (G.flick > 0) { G.flick -= dt; flash.intensity = Math.random() < .55 ? base * rnd(0, .25) : base * .9; }
    else flash.intensity = G.black > 0 ? base * .15 : base * (1 - dg * .25 * Math.random());
    hemi.intensity = (G.hemiK || 0) * (G.black > 0 || G.tutDark ? .03 : 1 - dg * .4);
  }


  /* ---------- 地下2階のしかけ：除染の霧・警報・サイレン ---------- */
  Object.assign(audio, {
    mist(sec) {
      const ac = this.ac; if (!ac) return;
      const m = this.se('mist', 1, 0, 1, true);
      if (m) { const t = ac.currentTime, v = m.g.gain.value; m.g.gain.setValueAtTime(0, t); m.g.gain.linearRampToValueAtTime(v, t + .5); m.g.gain.setValueAtTime(v, t + sec - 1); m.g.gain.linearRampToValueAtTime(0, t + sec); m.s.stop(t + sec + .1); return; }
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = this.noise; s.loop = true; f.type = 'highpass'; f.frequency.value = 2500;
      g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.12, t + .6); g.gain.setValueAtTime(.12, t + sec - 1); g.gain.linearRampToValueAtTime(.001, t + sec);
      s.connect(f).connect(g).connect(this.out); s.start(t); s.stop(t + sec + .1);
    },
    siren(on) {
      const ac = this.ac; if (!ac) return;
      if (!on) { if (this.sr) { this.sr.g.gain.value = 0; if (this.sr.s) this.sr.s.stop(); this.sr = null; } return; }
      if (this.sr) return;
      const sm = this.se('siren', 1, 0, 1, true); if (sm) { this.sr = sm; return; }
      const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'square'; o.frequency.value = 700; lf.frequency.value = .9; lg.gain.value = 220; lf.connect(lg).connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 1600; g.gain.value = .045; o.connect(f).connect(g).connect(this.out); o.start(); lf.start();
      this.sr = { g };
    }
  });
  const ALARM_C = hex('#ff2a18');
  function alarm(quiet) {
    if (G.flags.alarm && !quiet) return;
    G.flags.alarm = true; audio.siren(true);
    bulbs.forEach(b => { if (b.floor === 2) { b.l.diffuse = ALARM_C; b.base = ALARM_C; } });
    if (quiet) return;
    G.shake = 1; G.flick = 1.2; audio.sting(.7); say(SY.TEXTS.alarm, 4.5);
    if (E.on) { if (E.floor === G.floor) { E.state = 'chase'; E.alarmT = 9; E.lose = 0; E.path = null; E.lastSeen = [player.position.x, player.position.z]; } else E.arriveT = Math.min(E.arriveT, 3); }
    saveGame();
  }

  /* ---------- 階の切りかえ（非常階段を降りる） ---------- */
  function findCh(ch) { let r = null; SY.MAP.forEach((l, row) => { const c = l.indexOf(ch); if (c >= 0) r = [c, row]; }); return r; }
  function toFloor(n) {
    G.floor = n;
    bulbs.forEach(b => b.l.setEnabled(b.floor === n)); tankLight.setEnabled(n === 1); outL.setEnabled(n === 4);
    scene.fogColor = [null, new C3(.01, .01, .014), new C3(.012, .016, .022), new C3(.05, .055, .06), new C3(.045, .04, .035)][n];
    G.fogK = n === 3 ? .6 : n === 4 ? .5 : 1;   // 上の階は明るく、霧もうすい
    G.hemiK = n === 3 ? .55 : n === 4 ? .5 : 0;
    WPS = WPSF[n];
    if (E.on && E.floor !== n) { E.node.setEnabled(false); E.light.setEnabled(false); }
  }
  function setRoom(rn) { G.room = rn; $('#room').textContent = rn; $('#room').classList.remove('show'); void $('#room').offsetWidth; $('#room').classList.add('show'); }
  // 上の階へ（2：非常階段・3：エレベーター・4：地上への階段）。暗転して、その階の着く場所へ
  const FLOOR_IN = {
    2: { room: '除染室', yaw: Math.PI, msg: '……地下2階。空気が、凍るように冷たい。', talk: 'b2' },
    3: { room: 'エレベーターホール', yaw: Math.PI, msg: '……地下1階。扉が開くと、まぶしいほど白い廊下だった。', talk: 'b1' },
    4: { room: '階段室', yaw: Math.PI, msg: '……地上1階。上のほうで、風がうなっている。', talk: 'f1' }
  };
  function moveFloor(n) {
    if (G.trans || G.floor >= n) return;
    G.trans = true; pause(true); $('#fade').classList.add('on');
    if (n === 3) { if (!audio.se('elevator')) { audio.tone(70, 90, 1.8, .15); setTimeout(() => audio.hit(1800, .3, .25), 1700); } }   // エレベーターのうなりと、着いた音
    else if (!audio.se('stairs')) for (let i = 0; i < 8; i++) setTimeout(() => audio.hit(rnd(300, 420), .14, .25 - i * .02, rnd(-.2, .2)), 300 + i * 190);
    setTimeout(() => {
      const f = FLOOR_IN[n];
      toFloor(n); audio.siren(false);
      const q = arriveAt(); player.position.x = q.x; player.position.z = q.z; G.yaw = f.yaw; G.pitch = 0;
      if (E.on) { E.floor = E.floor || 1; E.arriveT = G.flags.bonusDecoy ? 60 : 40; }
      setRoom(f.room); G.seenRoom[f.room] = 1;
      $('#fade').classList.remove('on'); G.trans = false; pause(false);
      say(f.msg, 4.5); talk(f.talk, 5000);
      saveGame();
    }, 2000);
  }
  const descend = () => moveFloor(2);

  /* ---------- 2人の話（β0.8.0）：無線・分かれ道・体当たり・エレベーターで待つ・エンディング ---------- */
  const partner = () => G.char === 'chinko' ? 'がたす' : 'ちんこう';
  // 無線のやりとり。字幕（#radio）に 1 行ずつ出す。ゲームは止めない
  const radioQ = []; let radioT = 0;
  function talk(key, delay) {
    const set = SY.RADIO[G.char]; let lines = set && set[key];
    if (!lines || !G.flags.radio && key !== 'start') return;
    if (G.flags['t_' + key] && key !== 'chat' && key !== 'safe') return;
    G.flags['t_' + key] = 1;
    let vkey = key;
    if (key === 'chat') { if (radioQ.length || radioT > 0) return; const ci = Math.floor(Math.random() * lines.length); lines = lines[ci]; vkey = 'chat' + (ci + 1); }
    // 声の番号（台本の番号）：<g|c>-<場面>-<何行目>。SY.VOICES にあるものだけ先に読んでおく
    const vp = G.char === 'chinko' ? 'c' : 'g', vs = SY.VOICES || [];
    lines = lines.map((l, i) => { const id = vp + '-' + vkey + '-' + (i + 1), has = vs.indexOf(id) >= 0; if (has) audio.vload(id); return [l[0], l[1], has ? id : null]; });
    // 出来事への返事は、話の途中でも割りこむ（前の話の残りは捨てる）
    const cut = /^(bash|gave|kept|key|decoy|silent|elev|wait|go)/.test(key);
    const go = () => { if (cut) { radioQ.length = 0; radioT = .01; } lines.forEach(l => radioQ.push(l)); if (radioT <= 0) radioT = .01; (audio.se('radio') || audio.hit(2600, .05, .12)); };
    delay ? setTimeout(go, delay) : go();
  }
  function updateRadio(dt) {
    if (radioT <= 0) return;
    if ((radioT -= dt) > 0) return;
    const el = $('#radio'), l = radioQ.shift();
    if (!l) { el.classList.remove('on'); radioT = 0; return; }
    let vd = 0;
    if (l[2]) {
      const vb = audio.vbuf[l[2]];
      if (vb && vb.then && (l.w = (l.w || 0) + 1) < 15) { radioQ.unshift(l); radioT = .1; return; }   // まだ読みこみ中なら 1.5 秒まで待つ
      if (vb && vb.duration) vd = audio.voice(vb);
    }
    el.innerHTML = (l[0] ? `<b>📻 ${esc(l[0])}</b>` : '') + esc(l[1]); el.classList.add('on');
    el.classList.toggle('me', l[0] === (G.char === 'chinko' ? '珍光' : 'がたす'));
    radioT = vd ? Math.max(1.6, vd + .45) : Math.max(2.4, l[1].length * .085);
  }
  // 分かれ道：2 つから選ぶ（ok＝b を選んだ＝相棒を助ける）
  function choose(key, cb) {
    const ch = SY.CHOICES[key], pn = partner(), f = t => t.replace(/\{p\}/g, pn);
    pause(true); G.choosing = true;
    $('#chTitle').textContent = f(ch.title); $('#chA').textContent = f(ch.a); $('#chB').textContent = f(ch.b);
    $('#choice').hidden = false;
    const done = v => { $('#choice').hidden = true; G.choosing = false; $('#chA').onclick = $('#chB').onclick = null; pause(false); (audio.se('choice') || audio.hit(800, .08, .25)); cb(v); };
    $('#chA').onclick = () => done(false); $('#chB').onclick = () => done(true);
  }
  // 大きな音：ちくわ君が同じ階にいれば、その場所を探しに来る
  function makeNoise() {
    if (!E.on || E.floor !== G.floor) return;
    E.lastSeen = [player.position.x, player.position.z]; if (E.state === 'patrol') { E.state = 'search'; E.timer = T.enemy.searchTime; E.path = null; }
  }
  // 珍光の体当たり（3 回で開く。そのたびに大きな音）
  function bash(ch) {
    const F = G.flags, k = 'bash' + ch; F[k] = (F[k] || 0) + 1;
    if (!audio.se('bash', 1, 0, rnd(.92, 1.05))) { audio.hit(140, .5, .8); audio.tone(80, 40, .5, .2); } G.shake = 1.1; makeNoise();
    if (F[k] < T.bash) { say(SY.TEXTS['bash' + ch][F[k] - 1], 3); if (F[k] === 2) talk('bash' + ch, 600); return; }
    openDoor(ch); if (!audio.se('burst')) audio.hit(90, 1, .9);
    if (ch === 'H') say('扉が、ふっとんだ。……自由だ。寒いけど。', 3.5);
    if (ch === 'B') { say('研究室の扉が、ちょうつがいごと倒れた。……奥で、何かが目をさました気がする。', 4); if (!E.on) setTimeout(spawnEnemy, T.enemy.spawnDelay * 1000); }
    if (ch === 'C') { say('扉が、ねじ曲がって開いた。施設じゅうに、音がひびきわたった。', 4); if (E.on && E.floor === G.floor) { E.state = 'chase'; E.alarmT = 5; E.lose = 0; E.path = null; } }
  }
  // 工房のロボットアームが展示ケースを割る（quiet：つづきからのとき、動かさずに割れた形にする）
  function armSmash(quiet) {
    armLamp.material = lampGreenM; caseG.setEnabled(false);
    const pk = pickups.pass; if (pk) { pk.setEnabled(true); pk.hb.setEnabled(true); }
    if (quiet) { armJ2.rotation.x = 2.5; return; }
    let t = 0; const ob = scene.onBeforeRenderObservable.add(() => {
      t += engine.getDeltaTime() / 1000; armJ.rotation.y = Math.min(1, t) * .5; armJ2.rotation.x = 1.9 + Math.min(1, t / .8) * .6;
      if (t > .8 && !G.smashed) { G.smashed = true; if (!audio.se('glass')) { audio.hit(3200, .5, .8); audio.hit(500, .4, .6); } G.shake = .8; }
      if (t > 1.2) scene.onBeforeRenderObservable.remove(ob);
    });
  }
  function moveShelf() { heavy.position.x += .9; heavyPose(.05); heavyHb.dispose(); const f = pickups.fuse; if (f) { f.setEnabled(true); f.hb.setEnabled(true); } }
  // 起動キー：静かに持ち出すか、警報で引きつけるか
  function takeElevKey() {
    const go = () => choose('key', ok => {
      if (ok) { G.flags.decoy = true; give('key-elev'); setTimeout(alarm, 700); talk('decoy', 3000); }
      else { G.flags.silent = true; give('key-elev'); say('そっと、台の重さをごまかした。……警報は、鳴らなかった。', 4); talk('silent', 2500); }
    });
    if (G.flags.radio) { talk('key'); setTimeout(go, 5500); } else go();
  }
  // 非常口から外に出たら：先に行く／待つ（待つと 15 秒、ちくわ君がやって来る。β0.9.0 まではエレベーター）
  function exitChoice() {
    if (G.elevAsked) return;
    G.elevAsked = true; talk('elev');
    setTimeout(() => choose('elev', ok => {
      if (!ok) { G.flags.went = true; talk('go'); setTimeout(() => finish(), 1800); return; }
      G.flags.waited = true; G.waitT = T.waitSec; talk('wait');
      if (E.on && E.node) { if (E.floor !== G.floor) E.arriveT = 0; else { E.state = 'chase'; E.alarmT = T.waitSec; E.lose = 0; E.path = null; } }
    }), G.flags.radio ? 3500 : 300);
  }
  function updateWait(dt) {
    if (!(G.waitT > 0)) return;
    const inEl = player.position.z < -(51 * C - .2);
    if (inEl) G.waitT -= dt;
    $('#msg').textContent = inEl ? `${partner()}を待っている……あと ${Math.ceil(G.waitT)} 秒` : '非常口の外で待とう。'; msgTimer = .3;
    if (G.waitT <= 0) { G.waitT = 0; (audio.se('waitend') || audio.hit(400, .4, .6)); finish(); }
  }
  // エンディングを決めて、終わりの画面へ
  const KEY_ENDS = 'kenkyujo-ends';
  function finish() {
    const F = G.flags, h = (F.gaveFuse ? 1 : 0) + (F.decoy ? 1 : 0);
    const e = F.waited ? (h === 2 ? 'A' : 'B') : (h >= 1 ? 'C' : 'D');
    const rec = CG.ls.getJSON(KEY_ENDS) || {}, mine = rec[G.char] || { seen: [] };
    if (!mine.seen.includes(e)) mine.seen.push(e);
    mine.last = { gaveFuse: !!F.gaveFuse, decoy: !!F.decoy, end: e };
    rec[G.char] = mine; CG.ls.setJSON(KEY_ENDS, rec);
    const other = rec[G.char === 'chinko' ? 'gatasu' : 'chinko'];
    const trueEnd = e === 'A' && other && other.seen.includes('A');
    endGame('clear', { key: e, trueEnd, seen: mine.seen });
  }
  // モードに合わせて世界を整える（はじめから・つづきからの両方で、restore の前に呼ぶ）
  function applyChar(fresh) {
    const ck = G.char === 'chinko';
    for (const id in pickups) { const m = pickups[id]; if (m.char && m.char !== G.char) { m.dispose(); delete pickups[id]; } }
    if (!ck) { heavy.dispose(); heavyHb.dispose(); }
    else if (pickups.fuse) { pickups.fuse.setEnabled(false); pickups.fuse.hb.setEnabled(false); }
    if (pickups.pass && !G.flags.armDone) { pickups.pass.setEnabled(false); pickups.pass.hb.setEnabled(false); }   // 展示ケースが割れるまで取れない
    G.hintStart = (SY.CHARS.find(c => c.key === G.char) || {}).hintStart || 0;
    if (fresh) {
      if (ck) { const q = SY.cellPos(16, 9); player.position.x = q.x + .3; player.position.z = q.z; G.yaw = -Math.PI / 2; G.room = '第2監禁室'; G.seenRoom['第2監禁室'] = 1; }
      // 相棒のモードで選んだことが、こちらに少しだけ効く
      const rec = CG.ls.getJSON(KEY_ENDS) || {}, o = rec[ck ? 'gatasu' : 'chinko'];
      if (o && o.last && o.last.gaveFuse) { G.flags.bonusBat = true; setTimeout(() => say(SY.LINES.bonusFuse, 4.5), 5200); }
      if (o && o.last && o.last.decoy) { G.flags.bonusDecoy = true; setTimeout(() => say(SY.LINES.bonusDecoy, 4.5), 10500); }
    }
    G.stats = calcStats();
  }

  /* ---------- セーブ（自動）と、つづきから ---------- */
  const KEY_SAVE = 'kenkyujo-save-v1';
  let saveFlash = 0;
  function saveGame() {
    if (!G.running || G.ended || G.caught || G.trans || G.tut) return;   // チュートリアルの間は保存しない
    const px = G.hidden ? G.hid.ex : player.position.x, pz = G.hidden ? G.hid.ez : player.position.z;
    CG.ls.setJSON(KEY_SAVE, {
      v: 1, char: G.char, floor: G.floor, inv: G.inv, flags: G.flags, hintN: G.hintN, t: Math.floor(G.t), seenRoom: G.seenRoom, room: G.room,
      doors: Object.keys(doors).filter(k => doors[k].open), picked: G.picked, equip: G.equip, owned: G.owned, bat: Math.round(G.bat), light: G.light, pos: [+px.toFixed(2), +pz.toFixed(2), +G.yaw.toFixed(2)],
      enemy: { on: E.on, floor: E.floor || 1, arriveT: Math.max(5, Math.round(E.arriveT || 0)) }
    });
    saveFlash = 1.6;
  }
  function restore(s) {
    G.char = s.char || G.char; applyChar(false); G.inv = s.inv || []; G.flags = s.flags || {}; G.hintN = s.hintN || {}; G.t = s.t || 0; G.seenRoom = s.seenRoom || {}; G.picked = s.picked || [];
    (s.doors || []).forEach(ch => openDoor(ch, true));
    G.picked.forEach(id => { const m = pickups[id]; if (m) { m.dispose(); delete pickups[id]; } dropGear(id); });
    G.owned = s.owned || []; G.bat = s.bat === undefined ? 100 : s.bat; G.batWarn = 0;   // β0.6.0 までのセーブには無い
    if (s.equip) for (const sl in G.equip) if (s.equip[sl]) G.equip[sl] = s.equip[sl];
    G.stats = calcStats();
    if (s.light === false) { G.light = false; flash.setEnabled(false); $('#bLight').classList.add('off'); }
    if (G.flags.power) { panelLamp.material = lampGreenM; exitLamp.material = lampGreenM; }
    if (G.flags.gaveFuse) panelLamp.material = lampGreenM;
    if (G.flags.bypass) exitLamp.material = lampGreenM;
    if (G.flags.shelf && G.char === 'chinko') moveShelf();
    G.stats = calcStats();
    if (G.inv.includes('key-tank')) setSafeLamp(true);
    if (G.flags.unlock && doors.F.led) doors.F.led.forEach(l => { l.material = lampGreenM; });
    if (G.flags.decon) mistM.alpha = 0;
    toFloor(s.floor || 1);
    player.position.x = s.pos[0]; player.position.z = s.pos[1]; G.yaw = s.pos[2]; G.pitch = 0;
    G.room = s.room || SY.roomAt(cc(s.pos[0]), cr(s.pos[1])) || G.room;
    if (G.flags.alarm && G.floor === 2) alarm(true);
    if (G.flags.armDone) armSmash(true);
    if (G.flags.exitOpen) secLamp.material = lampGreenM;
    // 敵は、いまの階でいちばん遠い巡回地点から（すぐ捕まらないように）
    const en = s.enemy || {};
    if (en.on || G.inv.includes('key-lab') || (G.char === 'chinko' && doors.B.open)) {
      if (!E.node) buildEnemy();
      E.on = true; E.floor = en.floor || 1; E.state = 'patrol'; E.path = null; E.arriveT = en.arriveT || 30;
      if (E.floor === G.floor) {
        const pc = [cc(player.position.x), cr(player.position.z)]; let best = null, bl = -1;
        WPSF[G.floor].forEach((w, i) => { const pth = bfs(pc, w); if (pth && pth.length > bl) { bl = pth.length; best = i; } });
        if (best === null) { E.floor = 0; E.arriveT = 30; E.node.setEnabled(false); E.light.setEnabled(false); }
        else { const q = SY.cellPos(...WPSF[G.floor][best]); E.x = q.x; E.z = q.z; E.wp = best; E.node.setEnabled(true); E.light.setEnabled(true); }
      } else { E.node.setEnabled(false); E.light.setEnabled(false); }
    }
  }
  SY.hasSave = () => !!CG.ls.getJSON(KEY_SAVE);
  SY.clearSave = () => CG.ls.del(KEY_SAVE);

  /* ---------- メインループ ---------- */
  let lowSolids = null;   // 低い当たりの物（最初のフレームで集める）
  scene.registerBeforeRender(() => {
    const dt = Math.min(.05, engine.getDeltaTime() / 1000), now = performance.now(), K = G.keys;
    if (SY.padFrame) SY.padFrame(dt);
    if (G.running && !G.paused) {
      let sx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + G.mv[0];
      let sz = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - G.mv[1];
      const l = G.hidden ? 0 : Math.hypot(sx, sz); if (l > 1) { sx /= l; sz /= l; }
      if (!G.tut) G.t += dt; const ck = fmt(G.t); if ($('#clock').textContent !== ck) $('#clock').textContent = ck;
      G.moving = l > .1; G.run = G.moving && !G.sit && (G.actHeld || G.padRun);
      const rm = G.run ? T.run : G.sit ? T.sit.speed : 1, sp = G.stats.speed * rm * dt, s = Math.sin(G.yaw), c = Math.cos(G.yaw);
      player.position.y = G.footY + .86;
      if (l > .05) player.computeWorldMatrix(true), player.moveWithCollisions(new V3((sz * s + sx * c) * sp, 0, (sz * c - sx * s) * sp));
      player.position.y = G.footY + .86;
      // 乗っている物から外れたら落ちる／降りたら当たりを戻す／物の中にいたら外へ出す（はまって動けなくなる不具合の対策）
      const px = player.position.x, pz = player.position.z, r = T.radius;
      if (G.on && (px < G.on.x0 - .05 || px > G.on.x1 + .05 || pz < G.on.z0 - .05 || pz > G.on.z1 + .05)) { G.on = null; G.footY = 0; }
      for (const pl of [...softOff]) if (pl !== G.on && near(pl, px, pz) > r + .02) setSolid(pl, true);
      if (!G.on) for (const pl of plats) {
        if (softOff.has(pl) || G.footY > 0 || px <= pl.x0 + .02 || px >= pl.x1 - .02 || pz <= pl.z0 + .02 || pz >= pl.z1 - .02) continue;
        const d = [px - pl.x0, pl.x1 - px, pz - pl.z0, pl.z1 - pz], m = Math.min(...d), i = d.indexOf(m), o = r + .05;
        if (i === 0) player.position.x = pl.x0 - o; else if (i === 1) player.position.x = pl.x1 + o; else if (i === 2) player.position.z = pl.z0 - o; else player.position.z = pl.z1 + o;
      }
      // 低い物（ソファ・低い机・鉢など）：当たりの丸みで上へすべって体がめりこむと動けなくなるので、外へ押し出す（β0.9.6）
      if (!lowSolids) {
        const platM = new Set(plats.flatMap(pl => pl.meshes));
        lowSolids = scene.meshes.filter(m => m.checkCollisions && m !== player && !platM.has(m)).map(m => { m.computeWorldMatrix(true); const bb = m.getBoundingInfo().boundingBox; return { m, x0: bb.minimumWorld.x, x1: bb.maximumWorld.x, z0: bb.minimumWorld.z, z1: bb.maximumWorld.z, top: bb.maximumWorld.y }; }).filter(o => o.top < 1.0 && o.x1 - o.x0 < 6 && o.z1 - o.z0 < 6);
      }
      if (!G.on && !G.hidden) for (const o of lowSolids) {
        if (!o.m.checkCollisions || !o.m.isEnabled()) continue;
        const qx = player.position.x, qz = player.position.z, d = [qx - (o.x0 - r), o.x1 + r - qx, qz - (o.z0 - r), o.z1 + r - qz], m = Math.min(...d);
        if (m <= .03) continue;
        const i = d.indexOf(m), e = r + .05;
        if (i === 0) player.position.x = o.x0 - e; else if (i === 1) player.position.x = o.x1 + e; else if (i === 2) player.position.z = o.z0 - e; else player.position.z = o.z1 + e;
      }
      if (G.moving) {
        G.bob += dt * 9 * rm * Math.min(1, l); G.step += dt * rm * (G.run ? T.runStep / T.run : 1) * Math.min(1, l);
        if (G.step > T.stepEvery) { G.step = 0; if (!audio.se('step' + (1 + Math.floor(Math.random() * 3)), G.run ? 1.4 : G.sit ? .45 : 1, rnd(-.15, .15), rnd(.9, 1.1))) audio.hit(rnd(420, 560), .12, G.run ? .34 : .22, rnd(-.2, .2)); }
      }
      if (G.hidden) G.yaw = Math.max(G.hy - .7, Math.min(G.hy + .7, G.yaw));
      if (G.floor === 1 && doors.C.open && player.position.z < -(12 * C + .9)) descend();
      if (G.floor === 2 && doors.G.open && player.position.z < -(25 * C + .3)) moveFloor(3);
      if (G.floor === 3 && doors.K.open && player.position.z < -(35 * C + .9)) moveFloor(4);
      if (G.floor === 4 && doors.Q.open && player.position.z < -(51 * C + .3)) exitChoice();
      updateWait(dt); updateRadio(dt);
      // 除染：霧が満ちて、晴れたら扉が開く
      if (G.deconT > 0) {
        G.deconT -= dt; const t = 9 - G.deconT; mistM.alpha = Math.min(.55, t * .25, Math.max(0, G.deconT * .2)); mist.isVisible = mistM.alpha > .01;
        if (t > 3.5 && t < 3.6) { G.black = 1.4; if (!audio.se('blackout')) audio.hit(250, .5, .5); }
        if (G.deconT <= 0) { G.flags.decon = true; mistM.alpha = 0; mist.isVisible = false; openDoor('D'); say(SY.TEXTS.deconDone, 4); }
      }
      // いまいる部屋の名前
      const col = Math.floor(player.position.x / C), row = Math.floor(-player.position.z / C);
      const rn = G.tut ? null : SY.roomAt(col, row);
      if (rn && rn !== G.room && !['非常階段', 'エレベーター', '地上への階段', '外'].includes(rn)) {
        if (SY.ROOM_MSG[rn] && !G.seenRoom[rn]) { G.seenRoom[rn] = 1; setTimeout(() => say(SY.ROOM_MSG[rn], 4.5), 900); }
        setRoom(rn); if (!(E.on && E.state === 'chase' && E.floor === G.floor)) saveGame();   // 部屋に入ったら自動で保存（追われている最中はしない）
      }
      updateEnemy(dt); updateHorror(dt); updateBattery(dt);
    }
    G.footVis += (G.footY - G.footVis) * Math.min(1, dt * 12);
    const sh = G.danger * .01 + G.shake * .03;
    camera.position.set(player.position.x + (Math.random() - .5) * sh, G.footVis + (G.eyeH = (G.eyeH || T.eye) + ((G.sit ? T.sit.eye : T.eye) - (G.eyeH || T.eye)) * Math.min(1, dt * 8)) + Math.sin(G.bob) * .03 * (G.run ? 1.6 : 1) + (Math.random() - .5) * sh, player.position.z + (Math.random() - .5) * sh);
    camera.rotation.set(G.pitch, G.yaw, 0);   // 水平がくずれないよう、傾け（ロール）は付けない
    if (G.wob) {   // チュートリアルの酔い：ゆらゆら傾く（G.wob は 0〜1）
      camera.rotation.z = Math.sin(now * .0011) * .1 * G.wob; camera.rotation.x += Math.sin(now * .0017) * .05 * G.wob; camera.rotation.y += Math.sin(now * .0009) * .07 * G.wob;
      camera.fov = (innerWidth < innerHeight ? 1.08 : 1.0) + Math.sin(now * .002) * .1 * G.wob;
    }
    if (SY.tut && G.tut) SY.tut.update(dt);

    // 扉を開く
    for (const ch in doors) { const d = doors[ch]; if (d.open && d.t < 1) { d.t = Math.min(1, d.t + dt * .7); d.hinge.rotation.y = d.base - 1.55 * (1 - Math.pow(1 - d.t, 3)); } }

    // 電球のちらつき
    bulbs.forEach(b => {
      if (b.off > 0) b.off -= dt; else if (Math.random() < (b.flicker + G.danger * .3) * dt * 10) b.off = rnd(.04, .25);
      let k = b.off > 0 || G.black > 0 ? .03 : .85 + Math.sin(now * .011 + b.base.r * 9) * .08;
      if (G.flags.alarm && b.floor === 2) k = Math.sin(now * .009) > 0 ? .95 : .08;   // 警報：赤く点滅
      b.l.intensity = k * b.pw; b.m.emissiveColor = b.base.scale(Math.min(1, k + .1));
    });
    // 地下2階：ランプの点滅・標本が揺れる・モニターの砂嵐・セーブの印
    if (G.floor === 2) {
      const bl = Math.floor(now / 300);
      ledMs.b1.emissiveColor.set(.23, .55, 1).scaleInPlace(bl % 2 ? 1 : .15); ledMs.b2.emissiveColor.set(.23, .55, 1).scaleInPlace(bl % 3 ? .15 : 1);
      ledMs.g1.emissiveColor.set(.23, 1, .42).scaleInPlace((bl + 1) % 2 ? 1 : .15); ledMs.g2.emissiveColor.set(.23, 1, .42).scaleInPlace(bl % 5 < 2 ? 1 : .15);
      specimens.forEach(o => { o.sp.position.y = o.y + Math.sin(now * .0012 + o.ph) * .08; o.sp.rotation.y += dt * .2; });
      if ((G.noiseT = (G.noiseT || 0) - dt) <= 0) {
        G.noiseT = .15; const x = noiseTex.getContext();
        for (let i = 0; i < 300; i++) { const v = Math.random() * 120 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 256, Math.random() * 160, 8, 3); }
        x.fillStyle = '#ff3a2a'; x.font = 'bold 16px monospace'; x.fillText('CAM 07  NO SIGNAL', 12, 150); noiseTex.update();
      }
    }
    if (saveFlash > 0) { saveFlash -= dt; $('#saved').classList.toggle('on', saveFlash > 0); }
    // 培養槽の光がゆっくり脈打つ
    const pulse = .55 + Math.sin(now * .0016) * .2;
    tankLight.intensity = pulse; tankM.emissiveColor = hex('#1f6b2c').scale(.6 + pulse);
    tankGlow.forEach(g => g.m.emissiveColor = g.base.scale(.55 + pulse * .8));   // GLB の緑の液も脈打つ（読めていなければ空）

    aim = G.running && !G.paused && !G.hidden ? findAim() : null;
    $('#dot').classList.toggle('hot', !!aim);
    $('#act').disabled = !aim && !G.hidden;
    const nm = (G.hidden ? '出る' : aimName(aim)) + (PC ? '（E）' : '');
    if ($('#act').dataset.nm !== nm) { $('#act').dataset.nm = nm; $('#act').textContent = G.hidden ? '出る' + (PC ? '（E）' : '') : aim ? '調べる：' + aimName(aim) + (PC ? '（E）' : '') : '調べる' + (PC ? '（E）' : ''); }
    const mp = G.running && !G.paused && !G.on ? findMount() : null;
    const al = G.on ? '降りる' : mp ? '乗る：' + SY.CLIMB[mp.key] : 'アクション';
    if (bAct.dataset.l !== al) { bAct.dataset.l = al; bAct.textContent = al; }
    bAct.classList.toggle('run', G.run);
    if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('#msg').textContent = '';
  });
  engine.runRenderLoop(() => scene.render());

  /* ---------- 画面の切りかえ（タイトル → プロローグ → 地下） ---------- */
  SY.begin = function (cont) {
    const sv = cont && CG.ls.getJSON(KEY_SAVE);
    if (sv) restore(sv); else applyChar(true);
    G.running = true; markPlay();
    $('#hud').hidden = false; $('#clock').hidden = false;
    $('#bBag').hidden = false; $('#bAct').hidden = false; $('#bSit').hidden = false; $('#bLight').hidden = false; $('#bat').hidden = false;
    $('#who').textContent = (SY.CHARS.find(c => c.key === G.char) || SY.CHARS[0]).name;
    setTimeout(() => say(cont ? '……まだ、悪夢の中にいる。' : '……ここは、どこだ。', 4), 600);
    if (!cont) CG.ls.del(KEY_SAVE);
    $('#room').textContent = G.room; $('#room').classList.add('show');
  };
  toFloor(1);
  SY.setChar = k => { G.char = k; CG.ls.set(KEY_CHAR, k); };
  // チュートリアル（js/tutorial.js）が使う、この中の道具
  SY.core = { B, scene, camera, player, G, audio, say, box, solid, hitbox, mat, hex, rnd, esc, placeGLB, platform, hides, bulbs, flash, hemi, tankLight, outL, toggleLight, hide, unhide, pause, give, canvas, bAct };
  SY.engine = engine; SY.scene = scene; SY.dbg = { E, enemySolids, behindCover, toggleSit, passE, BLOCK, talk, choose, finish, bash, exitChoice, moveFloor, toFloor, glimpse, toggleLight, gears, setEquip, caught, spawnEnemy, hide, unhide, lockers, hides, doors, saveGame, descend, alarm, findCh };
})();

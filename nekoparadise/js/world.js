/* ローポリ猫パラダイス — 世界の描画（エンジン・光と影・島・木や草花・雲や鳥やちょう・にぼし・丸い影）
   形は Blender で作った assets/models/island.glb と props.glb（dev/blender/）。面の色と、物のすきまの暗さは頂点の色に焼き込んである。
   日なたの影は、動かないものだけを最初に 1 回だけ影の地図に描いて使いまわす（毎フレームは描かない）。 */
(function () {
  const NP = window.NP, B = BABYLON, T = NP.T, L = NP.level;
  const W = NP.world = { nibo: [], time: 0, ready: false, cats: [] };
  const SUN = new B.Vector3(0.52, 0.74, -0.43).normalize();   // 太陽のある向き（南東の空）
  const V = NP.VERSION.replace(/\D/g, '');
  const M = 'assets/models/';

  /* 風：頂点の色の alpha が小さいほど大きくゆれる（木・つた・布）。
     press を付けると、足元の草花用：根もとからの高さで曲がり（根もとは動かない）、猫が通った所は寝て、ゆっくり起きる。press は寝る強さ */
  class Wind extends B.MaterialPluginBase {
    constructor(mat, press) { super(mat, 'NpWind', 200, { NPWIND: true, NPGRASS: !!press }); this.press = press || 0; this._enable(true); }
    getClassName() { return 'NpWind'; }
    getUniforms() {
      return {
        ubo: [{ name: 'npW', size: 4, type: 'vec4' }, { name: 'npA', size: 4, type: 'vec4' }, { name: 'npB', size: 4, type: 'vec4' }],
        vertex: '#ifdef NPWIND\nuniform vec4 npW;uniform vec4 npA;uniform vec4 npB;\n#endif'
      };
    }
    bindForSubMesh(ubo) {
      const s = W.step; ubo.updateFloat4('npW', W.time, this.press, 0, 0);
      ubo.updateFloat4('npA', s.x, s.y, s.z, 0); ubo.updateFloat4('npB', s.tx, s.ty, s.tz, 0);
    }
    getCustomCode(t) {
      if (t === 'fragment') return {   // 葉や草の面は、明るさを上向きに寄せて、やわらかく見せる
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: 'float npq=clamp((1.-vColor.a)*2.4,0.,.72);normalW=normalize(mix(normalW,vec3(0.,1.,0.),npq));'
      };
      return t !== 'vertex' ? null : {
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        float npk=1.-color.a;
        #ifdef NPGRASS
        npk=clamp(position.y*1.05,0.,.5);
        #endif
        if(npk>.004){float q=worldPos.x*.55+worldPos.z*.4,g=.65+.35*sin(npW.x*.45+q*.35);vec3 np0=worldPos.xyz;
          worldPos.x+=npk*g*(.10*sin(npW.x*1.3+q)+.014*sin(npW.x*3.1+q*2.));worldPos.z+=npk*g*(.06*sin(npW.x*1.05+q*1.3)+.012*sin(npW.x*2.7+q*1.7));
          #ifdef NPGRASS
          vec3 ab=npB.xyz-npA.xyz;float u=clamp(dot(np0.xz-npA.xz,ab.xz)/max(dot(ab.xz,ab.xz),1e-4),0.,1.);
          vec3 c=npA.xyz+ab*u;vec2 away=np0.xz-c.xz;float dd=length(away);
          float f=(1.-smoothstep(.06,.40,dd))*(1.-u*smoothstep(.02,.3,length(ab.xz)))*(1.-smoothstep(.12,.5,abs(np0.y-position.y-c.y)))*npW.y;
          worldPos.xz+=away/max(dd,.001)*smoothstep(0.,.16,dd)*f*npk*.75;worldPos.y-=f*npk*.6;
          #endif
        }`
      };
    }
  }

  /* 草を寝かせる場所：猫の足元（先）と、少し遅れてついてくる点（後ろ）。この 2 点の間の草が、後ろほど起きている */
  W.step = { x: 0, y: -99, z: 0, tx: 0, ty: -99, tz: 0 };
  W.updateStep = function (dt) {
    const p = NP.game.p, s = W.step; if (!p) return;
    if (Math.hypot(p.x - s.x, p.z - s.z) > 1.5 || Math.abs(p.y - s.y) > 4) { s.x = s.tx = p.x; s.y = s.ty = p.y; s.z = s.tz = p.z; return; }
    const k = 1 - Math.exp(-dt * 3.2), h = 1 - Math.exp(-dt * 12);
    s.x = p.x; s.z = p.z; s.y += (p.y - s.y) * h;
    s.tx += (s.x - s.tx) * k; s.ty += (s.y - s.ty) * k; s.tz += (s.z - s.tz) * k;
  };

  W.init = function (canvas) {
    const engine = W.engine = new B.Engine(canvas, true, { antialias: true, preserveDrawingBuffer: true, stencil: false }, false);
    W.scale = Math.min(window.devicePixelRatio || 1, 2);   // 高精細の画面でも 2 倍まで（重いときは W.adapt が下げる）
    engine.setHardwareScalingLevel(1 / W.scale);
    const scene = W.scene = new B.Scene(engine);
    scene.clearColor = B.Color4.FromHexString('#CFEAF5FF');
    scene.ambientColor = B.Color3.Black();
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = B.Color3.FromHexString('#DBEDF4'); scene.fogStart = 45; scene.fogEnd = 330;
    scene.skipPointerMovePicking = true;

    const hemi = W.hemi = new B.HemisphericLight('hemi', new B.Vector3(0.1, 1, 0.15), scene);
    hemi.intensity = 0.80; hemi.diffuse = B.Color3.FromHexString('#EAF3FF'); hemi.groundColor = B.Color3.FromHexString('#DDD2CC'); hemi.specular = B.Color3.Black();
    const sun = W.sun = new B.DirectionalLight('sun', SUN.scale(-1), scene);
    sun.position = SUN.scale(60); sun.intensity = 0.56; sun.diffuse = B.Color3.FromHexString('#FFEBC4'); sun.specular = B.Color3.Black();
    sun.shadowFrustumSize = 58; sun.shadowMinZ = 10; sun.shadowMaxZ = 110;

    const cam = W.camera = new B.FreeCamera('cam', new B.Vector3(0, 3, -10), scene);
    cam.minZ = 0.08; cam.maxZ = 700; cam.fov = 0.95; cam.inputs.clear();

    const mat = (n, wind, press) => {
      const m = new B.StandardMaterial(n, scene); m.diffuseColor = B.Color3.White(); m.specularColor = B.Color3.Black(); m.backFaceCulling = false; m.twoSidedLighting = false;
      if (wind) new Wind(m, press); return m;
    };
    W.matStill = mat('still'); W.matWind = mat('wind', true); W.matGrass = mat('grass', true, 1); W.matBush = mat('bush', true, 0.3);
    NP.sky(scene, SUN); NP.sea(scene, SUN);
    /* 丸い影：やわらかくぼけた円 */
    const dt = new B.DynamicTexture('blobt', 64, scene, false), c = dt.getContext(), g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
    c.clearRect(0, 0, 64, 64); g.addColorStop(0, 'rgba(40,36,70,.46)'); g.addColorStop(0.55, 'rgba(40,36,70,.25)'); g.addColorStop(1, 'rgba(40,36,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); dt.update(); dt.hasAlpha = true;
    const bm = W.blobMat = new B.StandardMaterial('blobm', scene); bm.emissiveTexture = dt; bm.opacityTexture = dt; bm.diffuseColor = bm.specularColor = B.Color3.Black(); bm.disableLighting = true; bm.backFaceCulling = false; bm.zOffset = -2;
    W.blob = W.makeBlob(0.36);
    W.blob.setEnabled(false);
    return scene;
  };
  W.makeBlob = r => { const m = B.MeshBuilder.CreatePlane('blob', { size: r * 2 }, W.scene); m.material = W.blobMat; m.rotation.x = Math.PI / 2; m.isPickable = false; return m; };

  /* GLB を読んで並べる。onStep(0〜1) は読み込みの進み */
  W.load = async function (onStep) {
    let n = 0; const st = p => p.then(r => { onStep && onStep(++n / 3); return r; });
    const [isl, props] = await Promise.all([st(NP.glb.load(M + 'island.glb?v=' + V)), st(NP.glb.load(M + 'props.glb?v=' + V)), st(NP.cat.load(W.scene, M, V))]);
    W.buildIsland(isl); W.buildProps(props); W.buildAir(props); W.buildNibo(props); NP.birth.build(props); W.buildShadow();
    W.cat = NP.cat.create('orange', null, true);
    L.cats.forEach((d, i) => {
      const c = NP.cat.create(d.skin); c.root.position.set(d.x, d.y, d.z); c.root.rotation.y = d.yaw; c.play(d.anim, 0.85 + (i % 4) * 0.09, i * 0.7); W.cats.push(c);
      const b = W.makeBlob(0.33); b.position.set(d.x, d.y + 0.012, d.z); b.rotation.y = d.yaw; b.scaling.y = 1.3; c.blob = b;
    });
    W.ready = true;
  };

  /* 空の色と明るさ：night 0〜1（夜）、dusk 0〜1（夕焼け・朝焼け）。0, 0 で、ふだんの昼 */
  const C3 = B.Color3.FromHexString, MOOD = { hemi: ['#EAF3FF', '#7F93DA', '#FFD9C4'], ground: ['#DDD2CC', '#4A5590', '#D8A9A6'], sun: ['#FFEBC4', '#9DB4FF', '#FFB07A'], fog: ['#DBEDF4', '#2A3868', '#F0BFA8'], cloud: ['#FFFFFF', '#4A5A92', '#FFC9B4'] };
  Object.keys(MOOD).forEach(k => { MOOD[k] = MOOD[k].map(h => C3(h)); });
  W.mood = function (night, dusk) {
    const mixTo = (k, out) => { const [a, n, d] = MOOD[k]; ['r', 'g', 'b'].forEach(c => { const v = a[c] + (d[c] - a[c]) * dusk; out[c] = v + (n[c] - v) * night; }); };
    mixTo('hemi', W.hemi.diffuse); mixTo('ground', W.hemi.groundColor); mixTo('sun', W.sun.diffuse); mixTo('fog', W.scene.fogColor); mixTo('cloud', W.cloudMat.emissiveColor);
    W.hemi.intensity = 0.80 * (1 - 0.42 * night); W.sun.intensity = 0.56 * (1 - 0.45 * night);
    W.moodV = W.moodV || new B.Vector3(); W.moodV.set(night, dusk, W.time); NP.skyMat.setVector3('mood', W.moodV); NP.seaMat.setVector3('mood', W.moodV);
  };

  W.casters = [];
  W.buildIsland = function (g) {
    Object.keys(g).forEach(k => {
      const m = NP.glb.mesh(k, g[k], W.scene, W.matWind); m.freezeWorldMatrix();
      if (k !== 'far') { m.receiveShadows = true; W.casters.push(m); } else m.material = W.matStill;
    });
  };

  const TINT = {   // 花びら・貝・小石の色ちがい
    daisy: ['#FFFFFF', '#FFF2B8', '#FFD9E6'], tulip: ['#F47C8C', '#FFCF5E', '#F6A9C6'], bell: ['#A9B4F5', '#C9B2F2', '#8FC3F2'], poppy: ['#F2705E', '#F79A58', '#F78FA6'],
    shell: ['#F7C9C4', '#F3E2C4', '#E0D3EE'], star: ['#F5966E', '#F2B65E', '#EE8A96'], pebble: ['#FFFFFF', '#E7DDE4', '#EADFC9'], grass: ['#FFFFFF', '#EEF8D6', '#DDF3E2'], tall: ['#FFFFFF', '#F1F6CF', '#DFF2DD']
  };
  W.buildProps = function (P) {
    W.props = P; const G = {};
    const mtx = d => B.Matrix.Compose(new B.Vector3(d.s, d.s, d.s), B.Quaternion.RotationYawPitchRoll(d.ry, 0, 0), new B.Vector3(d.x, d.y, d.z));
    const cell = v => Math.max(-1, Math.min(1, Math.round(v / 13)));
    L.deco.forEach(d => { const k = d.t + (/grass|tall/.test(d.t) && d.t !== 'beachgrass' ? '|' + cell(d.x) + '|' + cell(d.z) : ''); (G[k] = G[k] || []).push(d); });
    L.trees.forEach(d => (G[d.t] = G[d.t] || []).push(d));
    const place = (name, list, tint) => {
      const base = name.replace('_p', ''), mt = /^(bush|berry)$/.test(base) ? W.matBush : /^(oak|sakura|pine|palm)$/.test(base) ? W.matWind : /^(shroom|pebble|shell|star)$/.test(base) ? W.matStill : W.matGrass;
      const m = NP.glb.mesh(name, P[name], W.scene, mt), a = new Float32Array(list.length * 16);
      list.forEach((d, i) => mtx(d).copyToArray(a, i * 16));
      m.thinInstanceSetBuffer('matrix', a, 16, true);
      if (tint) { const c = new Float32Array(list.length * 4); list.forEach((d, i) => { const q = B.Color3.FromHexString(tint[d.c % tint.length]); c.set([q.r, q.g, q.b, 1], i * 4); }); m.thinInstanceSetBuffer('color', c, 4, true); }
      m.thinInstanceRefreshBoundingInfo(false); m.freezeWorldMatrix(); m.receiveShadows = true;
      if (/oak|sakura|pine|palm|bush|berry/.test(name)) W.casters.push(m);
      return m;
    };
    W.grass = [];
    Object.keys(G).forEach(k => {
      const n = k.split('|')[0], petals = P[n + '_p'], m = place(n, G[k], petals ? null : TINT[n]);
      if (petals) place(n + '_p', G[k], TINT[n]);
      if (n === 'grass') W.grass.push({ m, n: G[k].length });
    });
  };

  W.buildShadow = function () {
    const sg = W.sg = new B.ShadowGenerator(W.engine.getCaps().maxTextureSize >= 4096 && !NP.isTouch() ? 4096 : 2048, W.sun);
    sg.usePercentageCloserFiltering = true; sg.filteringQuality = NP.isTouch() ? B.ShadowGenerator.QUALITY_LOW : B.ShadowGenerator.QUALITY_MEDIUM;
    sg.bias = 0.0022; sg.normalBias = 0; sg.darkness = 0.06; sg.transparencyShadow = false;
    W.casters.forEach(m => sg.addShadowCaster(m, false));
    sg.getShadowMap().refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  };

  /* 空と、島を飛ぶもの：雲・かもめ・ちょう・沖のヨット */
  W.buildAir = function (P) {
    const scene = W.scene, cm = W.cloudMat = new B.StandardMaterial('cloudm', scene); cm.disableLighting = true; cm.emissiveColor = B.Color3.White(); cm.fogEnabled = false; cm.backFaceCulling = false; cm.specularColor = B.Color3.Black();
    W.clouds = [];
    for (let i = 0; i < 13; i++) {
      const m = NP.glb.mesh('cl' + i, P['cloud' + (i % 3)], scene, cm), a = i * 0.483 * 2.1, r = 130 + (i * 47) % 130; m.ph = a; m.r = r; m.h = 40 + (i * 19) % 46; m.scaling.setAll(0.8 + (i * 7 % 5) * 0.18); W.clouds.push(m);
    }
    const part = (n, par, mat) => { const m = NP.glb.mesh(n, P[n], scene, mat || W.matStill); m.parent = par; return m; };
    W.gulls = [0, 1, 2, 3].map(i => {
      const root = new B.TransformNode('gull' + i, scene); part('gull', root); const r = part('gullwing', root), l = part('gullwing', root); l.scaling.x = -1;
      return { root, r, l, ph: i * 1.9, R: 13 + i * 5, h: 11 + i * 2.2 };
    });
    const cols = ['#FFFFFF', '#FFD36B', '#F7A9C4', '#A9CBF7', '#FFFFFF', '#FFB27A', '#CDB6F5', '#FFE48F', '#F7A9C4', '#FFFFFF'];
    const fl = L.deco.filter(d => TINT[d.t] && P[d.t + '_p']);
    W.flies = cols.map((c, i) => {
      const root = new B.TransformNode('fly' + i, scene), mt = new B.StandardMaterial('flym', scene); mt.diffuseColor = B.Color3.FromHexString(c); mt.emissiveColor = mt.diffuseColor.scale(0.35); mt.specularColor = B.Color3.Black(); mt.backFaceCulling = false;
      const r = part('wing', root, mt), l = part('wing', root, mt); l.scaling.x = -1; const f = fl[(i * 37) % fl.length];
      return { root, r, l, x: f.x, y: f.y, z: f.z, ph: i * 1.7 };
    });
    /* ヨット */
    const y = W.yacht = new B.TransformNode('yacht', scene), tri = (n, p, c) => { const m = new B.Mesh(n, scene), i = p.map((_, k) => k / 3).filter(k => k % 1 === 0); m.setVerticesData('position', p); m.setIndices(i); const q = new B.StandardMaterial(n, scene); q.diffuseColor = B.Color3.FromHexString(c); q.emissiveColor = q.diffuseColor.scale(0.25); q.specularColor = B.Color3.Black(); q.backFaceCulling = false; m.material = q; m.parent = y; };
    tri('sail', [0.1, 1, -0.4, 0.1, 8, -0.2, 0.9, 1.1, -4.2, 0, 1, 0.1, 0, 7, 0, 0.6, 1, 3.4], '#FFF9EC');
    tri('hull', [-1, .9, -4, 1, .9, -4, .7, -.3, -3.6, -1, .9, -4, .7, -.3, -3.6, -.7, -.3, -3.6, 1, .9, -4, 0, 1.1, 4.4, .7, -.3, -3.6, -1, .9, -4, -.7, -.3, -3.6, 0, 1.1, 4.4, .7, -.3, -3.6, 0, 1.1, 4.4, -.7, -.3, -3.6], '#E5786C');
  };

  /* にぼし：光る煮干し（回って浮かぶ）と、上へうすく消える光の柱・足もとの光の輪 */
  W.buildNibo = function (P) {
    const scene = W.scene;
    const fm = new B.StandardMaterial('fish', scene); fm.diffuseColor = B.Color3.White(); fm.emissiveColor = B.Color3.FromHexString('#6E5B2E'); fm.specularColor = B.Color3.Black(); fm.backFaceCulling = false;
    const t = new B.DynamicTexture('beamt', { width: 8, height: 128 }, scene, false), c = t.getContext(), g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,236,150,0)'); g.addColorStop(0.75, 'rgba(255,222,105,.19)'); g.addColorStop(1, 'rgba(255,226,120,.4)'); c.clearRect(0, 0, 8, 128); c.fillStyle = g; c.fillRect(0, 0, 8, 128); t.update(); t.hasAlpha = true;
    const bm = new B.StandardMaterial('beam', scene); bm.emissiveTexture = t; bm.opacityTexture = t; bm.disableLighting = true; bm.backFaceCulling = false; bm.fogEnabled = false; bm.diffuseColor = bm.specularColor = B.Color3.Black();
    L.nibo.forEach((d, i) => {
      const root = new B.TransformNode('nibo' + i, scene); root.position.set(d.x, d.y + 0.4, d.z);
      const body = NP.glb.mesh('nb', P.nibo, scene, fm); body.parent = root; body.scaling.setAll(1.15); body.rotation.z = 0.25;
      const beam = B.MeshBuilder.CreateCylinder('bm', { height: 4.6, diameterBottom: 0.34, diameterTop: 0.22, tessellation: 10, cap: B.Mesh.NO_CAP }, scene);
      beam.position.y = 1.95; beam.parent = root; beam.material = bm; beam.isPickable = false;
      W.nibo[i] = { root, d, got: false, t: 0, ph: i * 0.8, beam };
    });
  };
  W.setNiboCollected = function (i, on, anim) {
    const n = W.nibo[i]; if (!n) return;
    n.got = on;
    if (!on) { n.root.setEnabled(true); n.beam.setEnabled(true); n.root.scaling.setAll(1); n.t = 0; n.pop = false; }
    else if (anim) { n.pop = true; n.t = 0; n.beam.setEnabled(false); } else n.root.setEnabled(false);
  };

  /* 重いとき（1 秒の平均が 30fps を下回るのが続いたとき）は、描く細かさ → 草の数 の順に軽くする */
  let fT = 0, fN = 0, slow = 0; W.level = 0;
  W.adapt = function (dt) {
    if (document.hidden || dt > 0.2) { fT = fN = 0; return; }
    fT += dt; fN++;
    if (fT < 1.5) return;
    const fps = fN / fT; fT = fN = 0; W.fps = fps;
    slow = fps < 30 ? slow + 1 : 0;
    if (slow < 2 || W.level >= 4 || NP.noAdapt) return;
    slow = 0; W.level++;
    if (W.level !== 3) { W.scale = Math.max(0.75, W.scale * 0.78); W.engine.setHardwareScalingLevel(1 / W.scale); }
    else W.grass.forEach(g => { g.m.thinInstanceCount = Math.floor(g.n / 2); });
  };

  W.update = function (dt) {
    W.time += dt; W.updateStep(dt); const t = W.time;
    NP.seaMat.setFloat('t', t); NP.seaMat.setVector3('eye', W.camera.position);
    if (!W.ready) return;
    W.nibo.forEach(n => {
      if (n.pop) { n.t += dt; const k = n.t / 0.45; n.root.scaling.setAll(1 + k * 1.4); n.root.position.y += dt * 2.2; if (k >= 1) { n.pop = false; n.root.setEnabled(false); } return; }
      if (n.got) return;
      n.root.rotation.y = t * 2 + n.ph; n.root.position.y = n.d.y + 0.42 + Math.sin(t * 2.2 + n.ph) * 0.07;
    });
    W.clouds.forEach(c => { const a = c.ph + t * 0.004; c.position.set(Math.cos(a) * c.r, c.h, Math.sin(a) * c.r); c.rotation.y = -a + Math.PI / 2; });
    W.gulls.forEach(g => { const a = t * 0.22 + g.ph, f = Math.sin(t * 0.5 + g.ph) > 0.1 ? Math.sin(t * 7 + g.ph) * 0.5 : 0.12; g.root.position.set(Math.cos(a) * g.R, g.h + Math.sin(t * 0.6 + g.ph), 4 + Math.sin(a) * g.R); g.root.rotation.set(0, -a, 0.22); g.r.rotation.z = f; g.l.rotation.z = -f; });
    W.flies.forEach(g => { const a = t * 0.5 + g.ph, f = Math.abs(Math.sin(t * 9 + g.ph)) * 1.25; g.root.position.set(g.x + Math.sin(a) * 1.3 + Math.sin(a * 2.7) * 0.4, g.y + 0.5 + Math.sin(a * 1.9) * 0.22, g.z + Math.cos(a * 0.8) * 1.2); g.root.rotation.y = a * 1.3; g.r.rotation.z = f; g.l.rotation.z = -f; });
    const a = t * 0.006 + 0.9; W.yacht.position.set(Math.cos(a) * 78, T.SEA_Y, Math.sin(a) * 78); W.yacht.rotation.set(Math.sin(t * 0.7) * 0.03, -a, Math.sin(t * 0.9) * 0.05);
  };
})();

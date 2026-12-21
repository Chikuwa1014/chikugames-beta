/* 荒野開拓記（仮） — 描画の層：地面・土地の外の起伏・遠景の山なみ・境目の柵
   - 土地の中（±120m）は y = 0 の平らなまま（建築・当たり・ねらい・見本は y = 0 を前提にしている）。
     見た目の変化は、写真の混ぜ合わせ・色むら・草でつける。頂点の高さは変えない。
   - 起伏は柵の外だけ。126m から外側でなめらかに上がりはじめ、遠景の山なみ（半径 300〜1200m）へつなぐ。120〜126m は y = 0。
   - 起伏・遠景の山なみ・柵の外の飾り・柵（hOut・axis・buildTerrain・buildMountains・buildOutskirts・buildFence）は、持っている区画を囲む長方形 R（rect。
     世界の座標の x0・x1・z0・z1）から作る。作り直す（rebuild）のは起動のときと、土地を広げたときだけ。"0,0" だけなら R は ±120m で、今までと同じ絵になる
     （HALF は「1 区画の半分」＝ rect の外へのはみ出しに足す数）。R の中は、持っていない区画（L 字の欠け）も含めて全部 y = 0。
   - 道・畑・踏み固めは「マスの塗り分けの表」（全体の 360×360 マスの RawTexture。R＝土の道、G＝畑、B＝建物のまわりの踏み固め）を
     GroundPlugin が世界の座標から読み、ノイズで境目をくずして塗る。建てる・こわすたびに mark で該当マスだけ書きかえる。
     シェーダーは 720m（360 画素）を引く。材質は PBR（highp）なので足りるが、mediump だけの端末では 1 画素の 1/4 ほどずれるおそれがある。 */
(function () {
  const MZ = window.MZ, B = BABYLON, G = MZ.gfx, T = MZ.T, N = T.chunk, C = T.cell;
  const { fbm, smooth, mix3, Geo } = G;
  const HALF = T.half;   // 120（1 区画の半分。起伏の c ＝ rect からのはみ出し ＋ HALF）
  const CH = N * C;      // 区画の一辺（240m）
  /* 持っている区画を囲む長方形（世界の座標）。いつも "0,0" を含む */
  let R = { x0: -HALF, x1: HALF, z0: -HALF, z1: HALF, mx: 0, mz: 0, hx: HALF, hz: HALF, home: true };
  function rectOf(keys) {
    let cx0 = 0, cx1 = 0, cz0 = 0, cz1 = 0;
    (keys || []).forEach(k => { const c = k.indexOf(','), x = +k.slice(0, c), z = +k.slice(c + 1); cx0 = Math.min(cx0, x); cx1 = Math.max(cx1, x); cz0 = Math.min(cz0, z); cz1 = Math.max(cz1, z); });
    const x0 = cx0 * CH - CH / 2, x1 = cx1 * CH + CH / 2, z0 = cz0 * CH - CH / 2, z1 = cz1 * CH + CH / 2;
    return { x0, x1, z0, z1, mx: (x0 + x1) / 2, mz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, home: (keys || []).length <= 1 };
  }
  /* rect からのはみ出し（チェビシェフ距離。中は 0） */
  const outDist = (x, z) => Math.max(R.x0 - x, x - R.x1, R.z0 - z, z - R.z1, 0);

  /* ---------- マスの塗り分けの表 ---------- */
  /* 表は全体のマス G0〜G0+GN−1。左下の角は世界の x = (G0 − N/2)*C（−360m）、幅は GN*C（720m）。シェーダーへ入れる数（数は直書きしない） */
  const MK_HALF = (-(MZ.G0 - N / 2) * C).toFixed(1), MK_SPAN = (MZ.GN * C).toFixed(1);
  const GN = MZ.GN, mark = { data: new Uint8Array(GN * GN * 4), tex: null };
  const kindOf = t => { const d = t && MZ.BUILDS[t]; return !d ? 0 : d.road ? (d.wide ? 6 : d.paved ? 5 : d.pave ? 4 : 1) : d.park ? 7 : (d.food && !d.solid) ? 2 : 3; };   // 0＝なし、1＝土の道（road の欄で pave なし）、2＝畑（大きな畑も。食料で通れる物）、3＝そのほかの建物、4＝石畳（road で pave あり）、5＝舗装道路（paved あり。石畳とは別の値）、6＝大通り（wide あり）、7＝公園（park あり）
  function cellKind(gx, gz) {
    const ci = MZ.ci(gx, gz);
    if (ci < 0) return 0;
    const id = MZ.world.owner[ci];
    if (!id) return 0;
    const b = MZ.town.byId[id];
    return b ? kindOf(b.t) : 0;
  }
  /* 大通り・公園の「線」：A（アルファ。マスの中心の画素だけを読むので、まわりへにじまない）に、種類の基準値 ＋ 線の向きの 4 ビットを入れる。
     ビット：1＝東（+x）・2＝西・4＝北（+z）・8＝南。大通りは白い中央線（マスの中心から出る向き）、公園は小道。
     A の値：舗装道路 110・大通り 120〜135（120 ＋ ビット）・公園 20〜35（20 ＋ ビット）・石畳 255・無し 0 */
  const AV_A = 120, PK_A = 20;
  /* 敷地の地面（β0.5.0 の直し。建物の表の lot）：建物のマスと、そのまわり LOT_R マスの空いたマスに敷く。A＝42 コンクリートの打ちっぱなし・44 アスファルト・46 玉砂利・48 芝生（公園の 20〜35 と舗装道路の 110 の間。写真の sampler は足さない） */
  const LOT_R = T.lotR;   // 建物のまわりに敷くマスの数（2 マス＝4m。town.js もこの範囲の木・岩を片づける）
  const HOLE_A = 250;   // 穴のマス（A＝250。シェーダーは A が 0.97〜0.99 のマスを discard。石畳は A が 0.995 より上）
  const LOT_A = { concrete: 42, asphalt: 44, gravel: 46, lawn: 48 };
  const lotOfCell = (gx, gz) => { const ci = MZ.ci(gx, gz); if (ci < 0) return 0; const id = MZ.world.owner[ci]; if (!id) return 0; const b = MZ.town.byId[id], d = b && MZ.BUILDS[b.t]; return (d && d.lot && LOT_A[d.lot]) || 0; };
  const lotAt = ci => { const a = mark.data[ci * 4 + 3]; return a >= 41 && a <= 50; };
  const wideAt = (gx, gz) => { const ci = MZ.ci(gx, gz); if (ci < 0) return false; const id = MZ.world.owner[ci]; if (!id) return false; const b = MZ.town.byId[id]; return !!(b && MZ.BUILDS[b.t].wide); };
  /* 建物 b（大通り・公園）の中のマス (gx,gz) の線のビット。大通りは、4 辺の中央のすぐ外のマスが大通りか（つながり）で決める：
     3 方向以上（交差点）は線なし、2 方向が一直線ならその向き、曲がり角は L 字、行き止まり（1 方向）はつながった向きの線、つながりなしは置いたときの向き r（偶数は南北、奇数は東西） */
  function lineBits(b, gx, gz) {
    const d = MZ.BUILDS[b.t], w = d.w, g = MZ.town.gpos(b), i = gx - g[0], j = gz - g[1], m = (w - 1) >> 1;
    if (d.park) {   // 公園：真ん中で十字の小道
      if (i === m && j === m) return 15;
      if (i === m) return 12;
      if (j === m) return 3;
      return 0;
    }
    const cE = wideAt(g[0] + w, g[1] + m), cW = wideAt(g[0] - 1, g[1] + m), cN = wideAt(g[0] + m, g[1] + w), cS = wideAt(g[0] + m, g[1] - 1);
    const n = (cE ? 1 : 0) + (cW ? 1 : 0) + (cN ? 1 : 0) + (cS ? 1 : 0), h = cE || cW, v = cN || cS;
    if (n >= 3) return 0;
    if (n === 2 && h && v) {   // 曲がり角
      const ci = cE ? w - 1 : 0, cj = cN ? w - 1 : 0;
      if (i === m && j === m) return (cE ? 1 : 2) | (cN ? 4 : 8);
      if (j === m && i === ci) return 3;
      if (i === m && j === cj) return 12;
      return 0;
    }
    const alongX = n === 0 ? (b.r & 1) === 1 : h;
    if (alongX) return j === m ? 3 : 0;
    return i === m ? 12 : 0;
  }
  /* マス (gx,gz) の 4 つの値を、建物の表（owner）から求める */
  function writeCell(gx, gz) {
    const k = cellKind(gx, gz), o = MZ.ci(gx, gz) * 4;
    let b = 0;
    if (k === 3) b = 128;
    else {
      for (let dz = -1; dz <= 1 && !b; dz++) for (let dx = -1; dx <= 1; dx++) if (cellKind(gx + dx, gz + dz) === 3) { b = 128; break; }
    }
    mark.data[o] = k === 1 ? 255 : 0; mark.data[o + 1] = k === 2 ? 255 : 0; mark.data[o + 2] = b; mark.data[o + 3] = k === 4 ? 255 : k === 5 ? 110 : 0;   // A＝255 が石畳のマス、110 が舗装道路のマス
    if (k === 6 || k === 7) {   // 大通り・公園：A に種類 ＋ 線の向き
      const bd = MZ.town.byId[MZ.world.owner[MZ.ci(gx, gz)]];
      mark.data[o + 3] = (k === 6 ? AV_A : PK_A) + lineBits(bd, gx, gz);
    }
    if (k === 3) { const la = lotOfCell(gx, gz); if (la) mark.data[o + 3] = la; }
    if (k === 3 && MZ.metro) { const hb = MZ.town.byId[MZ.world.owner[MZ.ci(gx, gz)]]; if (hb && MZ.BUILDS[hb.t].hole && MZ.metro.isHole(hb, gx, gz)) mark.data[o + 3] = HOLE_A; }   // 穴（β0.6.3）：駅の入口・車両基地の口のマス。シェーダーが描かない
    else if (k === 0 && MZ.landAt(gx, gz)) {   // 空いたマス：LOT_R マス以内の建物に敷地の地面があれば同じ物を敷く
      let la = 0;
      for (let dz = -LOT_R; dz <= LOT_R && !la; dz++) for (let dx = -LOT_R; dx <= LOT_R && !la; dx++) la = lotOfCell(gx + dx, gz + dz);
      if (la) mark.data[o + 3] = la;
    }
  }
  /* 建物 b（x,z は左上のマス、w マス四方）のまわりの表だけ書きかえる。呼ぶのは owner を直したあと */
  function markBuilding(b) {
    const w = MZ.BUILDS[b.t].w, g = MZ.town.gpos(b);
    for (let gz = g[1] - 2 - LOT_R; gz < g[1] + w + 2 + LOT_R; gz++) for (let gx = g[0] - 2 - LOT_R; gx < g[0] + w + 2 + LOT_R; gx++) {
      if (MZ.inWorld(gx, gz)) writeCell(gx, gz);
    }
    /* 大通りは、となりの大通りの中央線がつながりで変わる（交差点・曲がり角・行き止まり）ので、となりの大通りの全部のマスも書き直す */
    if (MZ.BUILDS[b.t].wide) {
      const seen = new Set();
      for (let gz = g[1] - 1; gz <= g[1] + w; gz++) for (let gx = g[0] - 1; gx <= g[0] + w; gx++) {
        if (!MZ.inWorld(gx, gz) || (gx >= g[0] && gx < g[0] + w && gz >= g[1] && gz < g[1] + w)) continue;
        const id = MZ.world.owner[MZ.ci(gx, gz)], nbd = id && MZ.town.byId[id];
        if (!nbd || seen.has(id) || !MZ.BUILDS[nbd.t].wide) continue;
        seen.add(id);
        const g2 = MZ.town.gpos(nbd), w2 = MZ.BUILDS[nbd.t].w;
        for (let z2 = g2[1]; z2 < g2[1] + w2; z2++) for (let x2 = g2[0]; x2 < g2[0] + w2; x2++) writeCell(x2, z2);
      }
    }
    if (mark.tex) mark.tex.update(mark.data);
    if (G.grass) G.grass.dirty();
    if (G.nodes) G.nodes.dirty();
  }
  /* 区画 1 つぶん（広げたとき）。持っていない区画のマスは 0 のまま */
  function markChunk(key) {
    const c = key.indexOf(','), x0 = +key.slice(0, c) * N, z0 = +key.slice(c + 1) * N;
    for (let gz = z0; gz < z0 + N; gz++) for (let gx = x0; gx < x0 + N; gx++) writeCell(gx, gz);
    if (mark.tex) mark.tex.update(mark.data);
    if (G.grass) G.grass.dirty();
    if (G.nodes) G.nodes.dirty();
  }
  function markAll() {
    /* 持っている区画のマスだけ回す（持っていない区画は 0 のまま） */
    MZ.world.landKeys.forEach(key => {
      const c = key.indexOf(','), x0 = +key.slice(0, c) * N, z0 = +key.slice(c + 1) * N;
      for (let gz = z0; gz < z0 + N; gz++) for (let gx = x0; gx < x0 + N; gx++) writeCell(gx, gz);
    });
    if (mark.tex) mark.tex.update(mark.data);
    if (G.grass) G.grass.dirty();
    if (G.nodes) G.nodes.dirty();
  }

  /* ---------- 地面の材質（PBR）と GroundPlugin ---------- */
  let plugin = null, mat = null;
  function registerGround() {
    class GroundPlugin extends B.MaterialPluginBase {
      constructor(material) {
        super(material, 'GroundPhoto', 250, { GPHOTO: false, GCOBBLE: false, GCNRM: false, GCORM: false, GASPH: false, GANRM: false, GAORM: false });
        this.rect = [-HALF, HALF, -HALF, HALF];   // 持っている区画を囲む長方形（x0, x1, z0, z1）。シェーダーの「柵の外」の見た目の基準
        this.on = false; this.dirt = null; this.path = null; this.farm = null; this.mark = null;
        this.cob = null; this.cobN = null; this.cobO = null;   // 石畳の写真（色・法線・ORM。読めたものだけ。土・道・畑の写真とは別に有る無しを決める）
        this.asp = null; this.aspN = null; this.aspO = null;   // 舗装道路の写真（アスファルト。色・法線・ORM。読めたものだけ。町の組なので、村になるまで無い）
        this._enable(true);
      }
      /* 写真が読めたら col（土）・path・farm を渡す。null ならコードの色で描く */
      set(col, path, farm) {
        const on = !!(col && path && farm);
        this.dirt = on ? col : null; this.path = on ? path : null; this.farm = on ? farm : null;
        if (on !== this.on) { this.on = on; this.markAllDefinesAsDirty(); }
      }
      /* 石畳の写真：col が読めたときだけ GCOBBLE。法線（中・高）・ORM（高）は読めた分だけ */
      setCobble(col, nrm, orm) {
        this.cob = col || null; this.cobN = col ? (nrm || null) : null; this.cobO = col ? (orm || null) : null;
        this.markAllDefinesAsDirty();
      }
      /* 舗装道路の写真：col が読めたときだけ GASPH（読めなければ今までのコードの色）。法線（中・高）・ORM（高）は読めた分だけ */
      setAsphalt(col, nrm, orm) {
        this.asp = col || null; this.aspN = col ? (nrm || null) : null; this.aspO = col ? (orm || null) : null;
        this.markAllDefinesAsDirty();
      }
      isReadyForSubMesh() {
        if (this.asp && !(this.asp.isReady() && (!this.aspN || this.aspN.isReady()) && (!this.aspO || this.aspO.isReady()))) return false;
        if (this.cob && !(this.cob.isReady() && (!this.cobN || this.cobN.isReady()) && (!this.cobO || this.cobO.isReady()))) return false;
        if (!this.on) return true;
        return this.dirt.isReady() && this.path.isReady() && this.farm.isReady();
      }
      prepareDefines(defines) { defines.GPHOTO = this.on; defines.GCOBBLE = !!this.cob; defines.GCNRM = !!this.cobN; defines.GCORM = !!this.cobO; defines.GASPH = !!this.asp; defines.GANRM = !!this.aspN; defines.GAORM = !!this.aspO; }
      getClassName() { return 'GroundPlugin'; }
      getUniforms() { return { ubo: [{ name: 'gRect', size: 4, type: 'vec4' }, { name: 'gMapDark', size: 1, type: 'float' }], fragment: 'uniform vec4 gRect; uniform float gMapDark;' }; }
      getSamplers(samplers) { samplers.push('gMarkSampler', 'gDirtSampler', 'gPathSampler', 'gFarmSampler', 'gCobSampler', 'gCobNSampler', 'gCobOSampler', 'gAspSampler', 'gAspNSampler', 'gAspOSampler'); }
      bindForSubMesh(ubo) {
        ubo.updateFloat4('gRect', this.rect[0], this.rect[1], this.rect[2], this.rect[3]);
        ubo.updateFloat('gMapDark', this.mapDark || 0);
        ubo.setTexture('gMarkSampler', this.mark);
        if (this.cob) { ubo.setTexture('gCobSampler', this.cob); if (this.cobN) ubo.setTexture('gCobNSampler', this.cobN); if (this.cobO) ubo.setTexture('gCobOSampler', this.cobO); }
        if (this.asp) { ubo.setTexture('gAspSampler', this.asp); if (this.aspN) ubo.setTexture('gAspNSampler', this.aspN); if (this.aspO) ubo.setTexture('gAspOSampler', this.aspO); }
        if (!this.on) return;
        ubo.setTexture('gDirtSampler', this.dirt);
        ubo.setTexture('gPathSampler', this.path);
        ubo.setTexture('gFarmSampler', this.farm);
      }
      getCustomCode(type) {
        if (type === 'vertex') return null;
        return {
          CUSTOM_FRAGMENT_DEFINITIONS: `
            uniform sampler2D gMarkSampler;
            #ifdef GPHOTO
            uniform sampler2D gDirtSampler; uniform sampler2D gPathSampler; uniform sampler2D gFarmSampler;
            vec3 gTex(sampler2D s, vec2 uv) { return toLinearSpace(texture2D(s, uv).rgb); }
            #endif
            #ifdef GCOBBLE
            uniform sampler2D gCobSampler;
            #ifdef GCNRM
            uniform sampler2D gCobNSampler;
            #endif
            #ifdef GCORM
            uniform sampler2D gCobOSampler;
            #endif
            #endif
            #ifdef GASPH
            uniform sampler2D gAspSampler;
            #ifdef GANRM
            uniform sampler2D gAspNSampler;
            #endif
            #ifdef GAORM
            uniform sampler2D gAspOSampler;
            #endif
            #endif
            vec2 gRot(vec2 v, float k) { if (k < 0.5) return v; if (k < 1.5) return vec2(-v.y, v.x); if (k < 2.5) return -v; return vec2(v.y, -v.x); }
            float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
              return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }
`,
          CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
            {
              vec2 wp = vPositionW.xz;
              /* 穴（β0.6.3）：駅の入口・車両基地の口のマス（表の A が 250）は描かない（階段・坂の囲いと底は入口のモデルが持つ） */
              {
                vec2 hc = (floor(wp / 2.0) + 0.5) * 2.0;
                if (abs(hc.x) < ${MK_HALF} && abs(hc.y) < ${MK_HALF}) { float ha = texture2D(gMarkSampler, (hc + ${MK_HALF}) / ${MK_SPAN}).a; if (ha > 0.97 && ha < 0.99) discard; }
              }
              /* 柵の外の見た目の基準：持っている区画を囲む長方形からのはみ出し（チェビシェフ距離）＋ 120。"0,0" だけなら max(|x|, |z|) と同じ */
              float co = max(max(max(gRect.x - wp.x, wp.x - gRect.y), max(gRect.z - wp.y, wp.y - gRect.w)), 0.0) + ${HALF.toFixed(1)};
              vec2 wr = mat2(0.8, -0.6, 0.6, 0.8) * wp;
              float nb = gN(wp * 0.21) * 0.65 + gN(wp * 0.57 + 3.1) * 0.35;
              float bl = smoothstep(0.3, 0.7, nb);
              #ifdef GPHOTO
              vec3 dA = gTex(gDirtSampler, wp * (1.0 / 2.5));
              vec3 dB = gTex(gDirtSampler, wr * (1.0 / 3.4) + vec2(0.37, 0.71));
              vec3 dirt = mix(dA, dB, bl);
              vec3 pA = gTex(gPathSampler, wp * (1.0 / 1.3));
              vec3 pB = gTex(gPathSampler, wr * (1.0 / 1.9) + vec2(0.13, 0.52));
              vec3 path = mix(pA, pB, 1.0 - bl) * vec3(1.08, 1.0, 0.92);
              vec3 farm = gTex(gFarmSampler, wp * 0.5) * 0.95;
              #else
              vec3 dirt = vec3(0.2, 0.165, 0.1) * (0.8 + 0.4 * nb);
              vec3 path = vec3(0.3, 0.23, 0.15) * (0.85 + 0.3 * nb);
              vec3 farm = vec3(0.09, 0.06, 0.04) * (0.8 + 0.4 * nb);
              #endif
              /* 色むら（低い周波数のノイズ） */
              float g1 = gN(wp * 0.06 + 7.0) * 0.6 + gN(wp * 0.17 + 2.0) * 0.4, g2 = gN(wp * 0.012), g3 = gN(wp * 0.22 + vec2(2.0, 5.0));
              vec3 tc = mix(vec3(0.6, 0.55, 0.42), vec3(0.5, 0.5, 0.36), smoothstep(0.35, 0.7, g1));
              tc = mix(tc, vec3(0.66, 0.6, 0.47), smoothstep(0.55, 0.75, g2) * 0.6);
              tc = mix(tc, vec3(0.52, 0.45, 0.36), smoothstep(0.55, 0.72, g3) * 0.45);
              tc = mix(tc, vec3(0.46, 0.47, 0.34), smoothstep(0.6, 0.78, 1.0 - g3) * 0.35);
              vec3 tint = tc / vec3(0.56, 0.53, 0.39);
              /* 道・畑・踏み固め：マスの表を読んで、ノイズで境目をくずす（土地の外には表がない） */
              vec4 mk = texture2D(gMarkSampler, (wp + ${MK_HALF}) / ${MK_SPAN});
              if (abs(wp.x) >= ${MK_HALF} || abs(wp.y) >= ${MK_HALF}) mk = vec4(0.0);
              float pathv = smoothstep(0.36, 0.64, mk.r + (nb - 0.5) * 0.4);
              float trod = smoothstep(0.3, 0.75, mk.b * 1.5 + (nb - 0.5) * 0.45) * 0.55;
              float farmv = smoothstep(0.4, 0.6, mk.g + (nb - 0.5) * 0.3);
              vec3 col = mix(dirt, path, max(pathv, trod));
              col = mix(col, farm, farmv);
              col *= mix(tint, vec3(1.0), max(pathv, farmv)) * vec3(1.12, 1.05, 0.95);
              col *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.2, abs(mk.r - 0.78))) * step(0.5, mk.r);
              /* 土地の外はすこし野性味（暗めのオリーブ寄り） */
              col = mix(col, col * vec3(0.9, 0.95, 0.8), smoothstep(125.0, 330.0, co));
              /* 柵の外の丘：大きな模様の土の写真と色むらを薄く重ねて、のっぺりした帯に見えないようにする */
              float outer = smoothstep(125.0, 230.0, co);
              #ifdef GPHOTO
              vec3 bigA = gTex(gDirtSampler, wp * (1.0 / 29.0)), bigB = gTex(gDirtSampler, wr * (1.0 / 71.0) + vec2(0.4, 0.2));
              col = mix(col, mix(bigA, bigB, 0.5) * vec3(1.1, 1.02, 0.88), outer * 0.55);
              #endif
              float pat = gN(wp * 0.018 + 5.0) * 0.6 + gN(wp * 0.05) * 0.4;
              col *= mix(vec3(1.0), mix(vec3(0.85, 0.9, 0.7), vec3(1.12, 1.02, 0.86), smoothstep(0.35, 0.7, pat)), outer * 0.7);
              /* 石畳：表の A（マスの中心の画素。補間しない）が 255 のマス。1 マス（2m）に写真を 1 枚、マスごとに 90° ずつ回す。縁ははっきり出す */
              {
                vec2 cc = (floor(wp / 2.0) + 0.5) * 2.0;
                if (abs(cc.x) < ${MK_HALF} && abs(cc.y) < ${MK_HALF} && texture2D(gMarkSampler, (cc + ${MK_HALF}) / ${MK_SPAN}).a > 0.995) {
                  vec2 lp = wp - cc;
                  float k = floor(gH(floor(wp / 2.0)) * 4.0);
                  vec2 uv = gRot(lp, k) * 0.5 + 0.5;
                  float ao = 1.0;
                  #ifdef GCOBBLE
                  vec3 cob = toLinearSpace(texture2D(gCobSampler, uv).rgb);
                  #ifdef GCORM
                  /* 地面の材質が土の ORM の AO をもう掛けているので、石畳の AO は弱く重ねる（二重に暗くしない） */
                  ao = mix(1.0, texture2D(gCobOSampler, uv).r, 0.3);
                  #endif
                  #ifdef GCNRM
                  vec3 nt = texture2D(gCobNSampler, uv).xyz * 2.0 - 1.0;
                  vec2 nw = gRot(nt.xy, mod(4.0 - k, 4.0));
                  normalW = normalize(mix(normalW, normalize(vec3(nw.x, nt.z, nw.y)), 0.6));
                  #endif
                  #else
                  vec3 cob = vec3(0.30, 0.29, 0.27) * (0.78 + 0.44 * gN(wp * 5.0)) * (0.9 + 0.2 * gN(wp * 17.0));
                  #endif
                  /* 石畳でないとなりの側の縁 0.12m を暗くする（石畳どうしの間には線を出さない） */
                  float ed = 0.0;
                  vec2 nbr[4]; nbr[0] = vec2(2.0, 0.0); nbr[1] = vec2(-2.0, 0.0); nbr[2] = vec2(0.0, 2.0); nbr[3] = vec2(0.0, -2.0);
                  for (int i = 0; i < 4; i++) {
                    vec2 q = cc + nbr[i];
                    float nA = (abs(q.x) < ${MK_HALF} && abs(q.y) < ${MK_HALF}) ? texture2D(gMarkSampler, (q + ${MK_HALF}) / ${MK_SPAN}).a : 0.0;
                    if (nA < 0.5) { float d = 1.0 - dot(lp, nbr[i]) * 0.5; ed = max(ed, 1.0 - smoothstep(0.0, 0.12, d)); }
                  }
                  col = cob * ao * mix(1.0, 0.7, ed);
                }
              }
              /* 舗装道路：A が 110 のマス。大通り：A が 120〜135（120 ＋ 中央線の向き）のマス（同じアスファルトを使い回す。写真は足さない）。
                 アスファルトらしい暗い灰色＋細かいノイズ。舗装道路は、道でないとなりの側の縁 0.12m を少し明るく（縁石）。
                 大通りは、道でないとなりの側に歩道（外側 0.75m。縁石つき）、まん中に白い中央線（向きは A の下位 4 ビット） */
              {
                vec2 cc = (floor(wp / 2.0) + 0.5) * 2.0;
                float a0 = (abs(cc.x) < ${MK_HALF} && abs(cc.y) < ${MK_HALF}) ? texture2D(gMarkSampler, (cc + ${MK_HALF}) / ${MK_SPAN}).a : 0.0;
                if (a0 > 0.2 && a0 < 0.7) {
                  bool wide = a0 > 0.455;
                  vec2 lp = wp - cc;
                  float fine = gN(wp * 9.0) * 0.5 + gN(wp * 31.0) * 0.5;
                  vec3 asp = vec3(0.155, 0.16, 0.168) * (0.78 + 0.44 * fine) * (0.92 + 0.16 * gN(wp * 1.7));
                  #ifdef GASPH
                  /* アスファルトの写真：石畳と同じく 1 マス（2m）に 1 枚、マスごとに 90° ずつ回す。法線・AO も同じだけ回す */
                  float k = floor(gH(floor(wp / 2.0)) * 4.0);
                  vec2 uv = gRot(lp, k) * 0.5 + 0.5;
                  asp = toLinearSpace(texture2D(gAspSampler, uv).rgb) * (0.92 + 0.16 * gN(wp * 1.7));
                  #ifdef GAORM
                  asp *= mix(1.0, texture2D(gAspOSampler, uv).r, 0.3);
                  #endif
                  #ifdef GANRM
                  vec3 nt = texture2D(gAspNSampler, uv).xyz * 2.0 - 1.0;
                  vec2 nw = gRot(nt.xy, mod(4.0 - k, 4.0));
                  normalW = normalize(mix(normalW, normalize(vec3(nw.x, nt.z, nw.y)), 0.6));
                  #endif
                  #endif
                  float ed = 0.0, walk = 0.0, curb = 0.0;
                  vec2 nbr[4]; nbr[0] = vec2(2.0, 0.0); nbr[1] = vec2(-2.0, 0.0); nbr[2] = vec2(0.0, 2.0); nbr[3] = vec2(0.0, -2.0);
                  for (int i = 0; i < 4; i++) {
                    vec2 q = cc + nbr[i];
                    vec4 nm = (abs(q.x) < ${MK_HALF} && abs(q.y) < ${MK_HALF}) ? texture2D(gMarkSampler, (q + ${MK_HALF}) / ${MK_SPAN}) : vec4(0.0);
                    float nA = nm.a, d = 1.0 - dot(lp, nbr[i]) * 0.5;   // d：その辺からの距離（m）
                    if (wide) {
                      /* 道（舗装道路・大通り・石畳・土の道）が続いている辺は歩道なし。それ以外の辺に歩道 */
                      if (!((nA > 0.2) || (nm.r > 0.5))) { walk = max(walk, 1.0 - smoothstep(0.745, 0.755, d)); curb = max(curb, smoothstep(0.645, 0.655, d) * (1.0 - smoothstep(0.745, 0.755, d))); }
                    } else if (!(nA > 0.2 && nA < 0.7)) { ed = max(ed, 1.0 - smoothstep(0.0, 0.12, d)); }
                  }
                  col = mix(asp, vec3(0.46, 0.45, 0.42) * (0.9 + 0.2 * fine), ed);
                  if (wide) {
                    vec2 jf = abs(fract(wp / 1.5) - 0.5);
                    float joint = smoothstep(0.47, 0.5, max(jf.x, jf.y));
                    vec3 wk = vec3(0.50, 0.49, 0.46) * (0.9 + 0.2 * fine) * (1.0 - 0.2 * joint);
                    col = mix(asp, wk, walk);
                    col = mix(col, vec3(0.66, 0.65, 0.61), curb);
                    /* 中央線（マスの中心から、ビットの立っている向きへ。幅 0.15m） */
                    float bt = floor(a0 * 255.0 + 0.5) - 120.0;
                    float bE = mod(bt, 2.0), bW = mod(floor(bt / 2.0), 2.0), bN = mod(floor(bt / 4.0), 2.0), bS = mod(floor(bt / 8.0), 2.0);
                    float hw = 0.075, ax = 1.0 - smoothstep(hw - 0.02, hw + 0.02, abs(lp.x)), az = 1.0 - smoothstep(hw - 0.02, hw + 0.02, abs(lp.y));
                    float ln = max(max(bE * step(-hw, lp.x), bW * step(lp.x, hw)) * az, max(bN * step(-hw, lp.y), bS * step(lp.y, hw)) * ax);
                    col = mix(col, vec3(0.86, 0.85, 0.80), ln * 0.92 * (1.0 - walk));
                  }
                }
                /* 公園：A が 20〜35（20 ＋ 小道の向き）のマス。芝生（コードの色）と、まん中で十字の小道。公園でないとなりの側は、土との境をノイズでくずす */
                if (a0 > 0.06 && a0 < 0.16) {
                  vec2 lp = wp - cc;
                  float g1 = gN(wp * 4.0) * 0.5 + gN(wp * 13.0) * 0.5;
                  vec3 lawn = vec3(0.115, 0.215, 0.07) * (0.8 + 0.5 * g1) * (0.92 + 0.16 * gN(wp * 0.9));
                  float inside = 1.0;
                  vec2 nbr[4]; nbr[0] = vec2(2.0, 0.0); nbr[1] = vec2(-2.0, 0.0); nbr[2] = vec2(0.0, 2.0); nbr[3] = vec2(0.0, -2.0);
                  for (int i = 0; i < 4; i++) {
                    vec2 q = cc + nbr[i];
                    float nA = (abs(q.x) < ${MK_HALF} && abs(q.y) < ${MK_HALF}) ? texture2D(gMarkSampler, (q + ${MK_HALF}) / ${MK_SPAN}).a : 0.0;
                    if (!(nA > 0.06 && nA < 0.16)) { float d = 1.0 - dot(lp, nbr[i]) * 0.5; inside = min(inside, smoothstep(0.0, 0.35, d + (nb - 0.5) * 0.7)); }
                  }
                  col = mix(col, lawn, inside);
                  /* 小道：幅 0.9m。ビットの立っている向きへ、マスの中心から */
                  float bt = floor(a0 * 255.0 + 0.5) - 20.0;
                  float bE = mod(bt, 2.0), bW = mod(floor(bt / 2.0), 2.0), bN = mod(floor(bt / 4.0), 2.0), bS = mod(floor(bt / 8.0), 2.0);
                  float hw = 0.45, ax = 1.0 - smoothstep(hw - 0.12, hw + 0.04, abs(lp.x) + (nb - 0.5) * 0.25), az = 1.0 - smoothstep(hw - 0.12, hw + 0.04, abs(lp.y) + (nb - 0.5) * 0.25);
                  float pth = max(max(bE * step(-hw, lp.x), bW * step(lp.x, hw)) * az, max(bN * step(-hw, lp.y), bS * step(lp.y, hw)) * ax);
                  vec3 sand = vec3(0.34, 0.28, 0.19) * (0.85 + 0.3 * gN(wp * 11.0));
                  col = mix(col, sand, pth);
                }
                /* 敷地の地面：A が 42（コンクリートの打ちっぱなし）・44（アスファルト）・46（玉砂利）・48（芝生）。写真は舗装道路のアスファルトだけ使い回す */
                if (a0 > 0.162 && a0 < 0.196) {
                  vec2 lp = wp - cc;
                  float code = floor(a0 * 255.0 + 0.5);
                  float fine = gN(wp * 9.0) * 0.5 + gN(wp * 31.0) * 0.5;
                  vec3 lc; bool soft = false;
                  if (code < 43.0) {
                    /* 打ちっぱなし：3m 目地・型枠の小さな穴・うすいしみ */
                    vec2 jf = abs(fract(wp / 3.0) - 0.5);
                    float joint = smoothstep(0.484, 0.5, max(jf.x, jf.y));
                    vec2 hf = abs(fract(wp / 1.5) - 0.5);
                    float hole = 1.0 - smoothstep(0.0, 0.025, length(hf - 0.25));
                    lc = vec3(0.43, 0.425, 0.405) * (0.9 + 0.14 * fine) * (0.86 + 0.18 * gN(wp * 0.35)) * (1.0 - 0.3 * joint) * (1.0 - 0.25 * hole);
                  } else if (code < 45.0) {
                    lc = vec3(0.155, 0.16, 0.168) * (0.78 + 0.44 * fine) * (0.92 + 0.16 * gN(wp * 1.7));
                    #ifdef GASPH
                    float k = floor(gH(floor(wp / 2.0)) * 4.0);
                    lc = toLinearSpace(texture2D(gAspSampler, gRot(lp, k) * 0.5 + 0.5).rgb) * (0.92 + 0.16 * gN(wp * 1.7));
                    #endif
                    /* 駐車の白い線（4m おき） */
                    float pl = 1.0 - smoothstep(0.05, 0.08, abs(fract(wp.x / 4.0) - 0.5) * 4.0);
                    lc = mix(lc, vec3(0.78, 0.77, 0.72), pl * 0.6 * step(0.5, fract(wp.y / 12.0)));
                  } else if (code < 47.0) {
                    /* 玉砂利：細かい粒の明暗 */
                    float s1 = gN(wp * 23.0), s2 = gN(wp * 61.0 + 3.1), s3 = gN(wp * 140.0 + 7.3);
                    lc = mix(vec3(0.30, 0.29, 0.27), vec3(0.55, 0.53, 0.49), smoothstep(0.3, 0.8, s1 * 0.4 + s2 * 0.35 + s3 * 0.25)) * (0.85 + 0.15 * gN(wp * 0.5));
                    soft = true;
                  } else {
                    float g1 = gN(wp * 4.0) * 0.5 + gN(wp * 13.0) * 0.5;
                    lc = vec3(0.115, 0.215, 0.07) * (0.8 + 0.5 * g1) * (0.92 + 0.16 * gN(wp * 0.9));
                    soft = true;
                  }
                  /* 敷地でないとなりの側：コンクリート・アスファルトは縁 0.15m を少し暗く（縁石）、玉砂利・芝生は土との境をノイズでくずす */
                  float inside = 1.0, ed = 0.0;
                  vec2 nbr[4]; nbr[0] = vec2(2.0, 0.0); nbr[1] = vec2(-2.0, 0.0); nbr[2] = vec2(0.0, 2.0); nbr[3] = vec2(0.0, -2.0);
                  for (int i = 0; i < 4; i++) {
                    vec2 q = cc + nbr[i];
                    vec4 nm = (abs(q.x) < ${MK_HALF} && abs(q.y) < ${MK_HALF}) ? texture2D(gMarkSampler, (q + ${MK_HALF}) / ${MK_SPAN}) : vec4(0.0);
                    if (nm.a > 0.162 && nm.a < 0.196) continue;
                    if (nm.a > 0.2 && nm.a < 0.7) continue;   // 舗装道路・大通りとの間は、道の側が縁石・歩道を描く
                    float d = 1.0 - dot(lp, nbr[i]) * 0.5;
                    if (soft) inside = min(inside, smoothstep(0.0, 0.35, d + (nb - 0.5) * 0.7));
                    else ed = max(ed, 1.0 - smoothstep(0.0, 0.15, d));
                  }
                  col = mix(col, lc * mix(1.0, 0.72, ed), inside);
                }
              }
              surfaceAlbedo = col * mix(1.0, 0.16, gMapDark);   /* 地下の地図（β0.6.3）：地面を暗くする */
            }
`
        };
      }
    }
    return GroundPlugin;
  }

  /* ---------- 地形（柵の外だけ起伏） ---------- */
  /* c は「rect からのはみ出し ＋ 120」。"0,0" だけなら max(|x|, |z|) と同じ。山の高まりの r は rect の中心からの距離 */
  function hOut(x, z) {
    const c = outDist(x, z) + HALF;
    if (c <= HALF + 6) return 0;                          // rect の中と、そのすぐ外 6m までは平ら
    const r = Math.sqrt((x - R.mx) * (x - R.mx) + (z - R.mz) * (z - R.mz));
    const f = smooth(HALF + 6, HALF + 70, c);             // 6m 外から外側でなめらかに上がりはじめる
    let h = (fbm(x * 0.012 + 40, z * 0.012 + 40, 11, 4) - 0.35) * 9 + (fbm(x * 0.05, z * 0.05, 12, 3) - 0.5) * 1.6;
    h += smooth(110, 280, r) * Math.pow(fbm(x * 0.0065 + 3, z * 0.0065 + 7, 14, 4), 1.6) * 55;
    h = Math.max(h, 0) * f;
    return h * (1 - smooth(250, 300, r) * 0.6);
  }
  /* 柵の外へのびる高架の帯（β0.6.1 区切り 4）：のびる高架（口ごと。幅 30m・長さ T.hwyOut）の下だけ、起伏の高さを上の面の 2m 下（T.hwyY − 2）までにおさえ、帯の外 10m へなめらかにつなぐ（高架が起伏の中に入って見えない）。
     口がなければ hOut と同じ（HW_EDGES は、このあとで作る） */
  function bandW(x, z, pad) {
    let w = 0;
    for (let i = 0; i < HW_EDGES.length; i++) {
      const e = HW_EDGES[i], rx = x - e.x, rz = z - e.z, s = rx * e.dx + rz * e.dz, l = Math.abs(rx * e.dz - rz * e.dx), len = T.hwyOut;
      if (s < -12 || s > len + 40 + pad) continue;
      const k = (1 - smooth(15 + pad, 25 + pad, l)) * (s > len ? 1 - smooth(len, len + 40, s) : 1);
      if (k > w) w = k;
    }
    return w;
  }
  function hBand(x, z) {
    const h = hOut(x, z);
    if (!HW_EDGES.length || h <= 0) return h;
    const w = bandW(x, z, 0), cap = T.hwyY - 2;
    return h > cap ? h + (cap - h) * w : h;
  }
  /* 高架の帯（幅 30m + 左右 10m）の中か（木・岩を置かない） */
  const inBand = (x, z) => HW_EDGES.length > 0 && bandW(x, z, 6) > 0.02;
  /* 1 本の軸の座標の列（a0〜a1 は rect の範囲）：内側は一定の間かく、外側は rect から 210m まで、だんだん広げる */
  function axis(a0, a1, inStep, grow, first) {
    const lo = a0 - 6, hi = a1 + 6, ext = 204, out = [];
    for (let v = lo; v <= hi + 1e-6; v += inStep) out.push(v);
    if (Math.abs(out[out.length - 1] - hi) > 1e-3) out.push(hi);
    out[0] = lo;
    let s = first, d = 0;
    while (d < ext) { d += s; const p = Math.min(d, ext); out.push(hi + p); out.unshift(lo - p); s *= grow; }
    return out;
  }
  function buildTerrain(name, inStep, grow, first) {
    const xs = axis(R.x0, R.x1, inStep, grow, first), zs = axis(R.z0, R.z1, inStep, grow, first), nx = xs.length, nz = zs.length, g = new Geo();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = xs[i], z = zs[j];
      g.p.push(x, hBand(x, z), z); g.n.push(0, 1, 0); g.uv.push(x / 5, z / 5);
    }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i; g.q(a, a + 1, a + nx + 1, a + nx);
    }
    B.VertexData.ComputeNormals(g.p, g.i, g.n);
    const m = g.mesh(name, mat);
    m.receiveShadows = true; m.freezeWorldMatrix();
    return m;
  }
  /* 遠景の山なみ：前後 2 層の輪っか状の地形。雪はなし（荒野に合わない）。岩肌は彩度の低い赤茶〜灰色で、
     遠い層ほど空の地平の色に寄せる。写真（stone）は MountPlugin が三平面投影で大きく貼る（読めなければ頂点の色だけ） */
  function buildMountains(name, rMin, rMax, hBase, hRange, seed, mixFar) {
    const mx = R.mx, mz = R.mz;   // 輪の中心は rect の中心
    const A = 400, RN = 24, g = new Geo(); g.c = [];
    const H = G.SKYC.C_HORIZON;
    for (let j = 0; j <= RN; j++) {
      const t = j / RN, r = rMin + (rMax - rMin) * Math.pow(t, 1.3);
      for (let i = 0; i <= A; i++) {
        const a = i / A * Math.PI * 2, x = mx + Math.cos(a) * r, z = mz + Math.sin(a) * r;
        const n = fbm(x * 0.0035 / (r > 900 ? 1.6 : 1) + seed, z * 0.0035 / (r > 900 ? 1.6 : 1) + 3, 41 + seed, 5), ridge = 1 - Math.abs(n * 2 - 1);
        let y = smooth(rMin + 10, rMin + (rMax - rMin) * 0.5, r) * (hBase + Math.pow(ridge, 2.2) * hRange) * (0.55 + 0.45 * fbm(x * 0.001 + 2, z * 0.001, 42 + seed, 2));
        y -= 6 * (1 - smooth(rMin, rMin + 60, r));
        const nz = fbm(x * 0.02, z * 0.02, 43 + seed, 3), nz2 = fbm(x * 0.006 + 9, z * 0.006, 44 + seed, 2);
        /* 彩度の低い赤茶〜灰色（低いところは少し緑がかる） */
        let c = mix3([0.30, 0.27, 0.21], [0.30, 0.26, 0.22], nz2);
        c = mix3(c, [0.36, 0.34, 0.31], smooth(60, 200, y + (nz - 0.5) * 60));
        c = mix3(c, [0.27, 0.25, 0.20], smooth(0.55, 0.8, nz) * 0.5);
        const k = mixFar * (0.35 + 0.65 * t);   // 遠いほど地平の色へ
        c = mix3(c, [H.r, H.g, H.b], Math.min(0.85, k));
        g.p.push(x, y, z); g.n.push(0, 1, 0); g.uv.push(0, 0); g.c.push(c[0], c[1], c[2], 1);
      }
    }
    for (let j = 0; j < RN; j++) for (let i = 0; i < A; i++) {
      const a = j * (A + 1) + i; g.q(a, a + 1, a + A + 2, a + A + 1);
    }
    B.VertexData.ComputeNormals(g.p, g.i, g.n);
    const m = g.mesh(name, G.ground.mountMat);
    m.freezeWorldMatrix();
    return m;
  }
  /* 岩肌の写真を三平面投影で貼る材質の部品 */
  function registerMount() {
    class MountPlugin extends B.MaterialPluginBase {
      constructor(material) { super(material, 'MountPhoto', 255, { MPHOTO: false }); this.tex = null; this.on = false; this._enable(true); }
      set(tex) { const on = !!tex; this.tex = tex; if (on !== this.on) { this.on = on; this.markAllDefinesAsDirty(); } }
      isReadyForSubMesh() { return !this.on || this.tex.isReady(); }
      prepareDefines(d) { d.MPHOTO = this.on; }
      getClassName() { return 'MountPlugin'; }
      getSamplers(s) { s.push('mSampler'); }
      bindForSubMesh(ubo) { if (this.on) ubo.setTexture('mSampler', this.tex); }
      getCustomCode(type) {
        if (type === 'vertex') return null;
        return {
          CUSTOM_FRAGMENT_DEFINITIONS: `
            #ifdef MPHOTO
            uniform sampler2D mSampler;
            #endif
`,
          CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
            #ifdef MPHOTO
            {
              vec3 nw = abs(normalize(vNormalW));
              nw = pow(nw, vec3(4.0)); nw /= (nw.x + nw.y + nw.z);
              vec3 p = vPositionW * (1.0 / 230.0);
              vec3 tx = toLinearSpace(texture2D(mSampler, p.zy).rgb) * nw.x
                      + toLinearSpace(texture2D(mSampler, p.xz + 0.31).rgb) * nw.y
                      + toLinearSpace(texture2D(mSampler, p.xy + 0.67).rgb) * nw.z;
              surfaceAlbedo *= mix(vec3(1.0), clamp(tx * 2.6, 0.4, 1.7), 0.8);
            }
            #endif
`
        };
      }
    }
    return MountPlugin;
  }

  /* 柵の外：茶色い平らな帯に見えないよう、コードの木と草のかたまりを散らす（thin instance。形は固定）。
     "0,0" だけのときは今までと同じ（rect の中心から 144〜330m の輪っか。乱数の順も同じ）。
     広げたあとは、rect の外の帯（rect から minC〜maxC は、"0,0" のときの 144〜330m から 120 を引いた 24〜210m など）へ、帯の面積に比例した数を同じ密度で散らし、
     rect の中の持っていない区画（L 字の欠け）には木（outPine・outLeaf）を区画ごとに同じ密度で置く。数の割合は画質の outer のまま（apply） */
  const bandArea = (lo, hi) => (R.hx * 2 + 2 * hi) * (R.hz * 2 + 2 * hi) - (R.hx * 2 + 2 * lo) * (R.hz * 2 + 2 * lo);
  const homeArea = (lo, hi) => (CH + 2 * hi) * (CH + 2 * hi) - (CH + 2 * lo) * (CH + 2 * lo);
  function buildOutskirts() {
    const r = G.rng(T.seed + 99), out = [], owned = new Set(MZ.world.landKeys);
    const mk = (key, n, minC, maxC, sMin, sMax, yOff, tag) => {
      const m = MZ.models[key](), buf = [];   // 作り直す（ほかが使っている元の形とは別のメッシュにする）
      m.name = 'out_' + key + (tag || '');
      const put = (x, z) => {
        const sc = sMin + r() * (sMax - sMin);
        buf.push(...B.Matrix.Compose(new B.Vector3(sc, sc * (0.9 + r() * 0.3), sc), B.Quaternion.RotationAxis(B.Axis.Y, r() * 6.2832), new B.Vector3(x, hBand(x, z) + yOff, z)).m);
      };
      /* まとまりをつくる（ところどころ濃く、ところどころ空く）。乱数を 1 回使う（今までと同じ） */
      const clump = (x, z) => fbm(x * 0.012 + 70, z * 0.012, 95, 3) < 0.42 + r() * 0.2;
      let tries = 0, got = 0;
      if (R.home) {
        while (got < n && tries++ < n * 30) {
          const a = r() * 6.2832, d = minC + Math.sqrt(r()) * (maxC - minC), x = Math.cos(a) * d, z = Math.sin(a) * d;
          const c = Math.max(Math.abs(x), Math.abs(z));
          if (c < HALF + 8) continue;
          if (clump(x, z)) continue;
          if (inBand(x, z)) continue;   // 柵の外へのびる高架の下には置かない
          put(x, z); got++;
        }
      } else {
        const lo = minC - HALF, hi = maxC - HALF, nn = Math.round(n * bandArea(lo, hi) / homeArea(lo, hi));
        while (got < nn && tries++ < nn * 30) {
          const x = R.x0 - hi + r() * (R.x1 - R.x0 + 2 * hi), z = R.z0 - hi + r() * (R.z1 - R.z0 + 2 * hi), c = outDist(x, z);
          if (c < lo || c > hi || c < 8) continue;
          if (clump(x, z)) continue;
          if (inBand(x, z)) continue;
          put(x, z); got++;
        }
      }
      m.setEnabled(true); m.isVisible = true; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false;
      m.thinInstanceSetBuffer('matrix', new Float32Array(buf), 16, true);
      m.freezeWorldMatrix();
      m.metadata = { cap: m.thinInstanceCount };
      out.push(m);
    };
    mk('outPine', 320, HALF + 24, 330, 0.9, 1.5, -0.1);
    mk('outLeaf', 130, HALF + 24, 330, 0.9, 1.5, -0.1);
    mk('bush', 70, HALF + 14, 280, 1.0, 2.2, 0);
    mk('rock', 40, HALF + 16, 330, 0.8, 2.4, -0.3);
    /* rect の中の持っていない区画：木だけ。1 区画あたりの数は、帯と同じ密度（"0,0" のときの帯の面積との比） */
    if (!R.home) {
      const per = (n, lo, hi) => Math.max(1, Math.round(n * CH * CH / homeArea(lo, hi)));
      const gaps = [];
      for (let cz = Math.round((R.z0 + CH / 2) / CH); cz <= Math.round((R.z1 - CH / 2) / CH); cz++) for (let cx = Math.round((R.x0 + CH / 2) / CH); cx <= Math.round((R.x1 - CH / 2) / CH); cx++) if (!owned.has(cx + ',' + cz)) gaps.push([cx, cz]);
      const mkIn = (key, n, sMin, sMax, tag) => {
        const m = MZ.models[key](), buf = []; m.name = 'out_' + key + tag;
        gaps.forEach(g => {
          const x0 = g[0] * CH - CH / 2, z0 = g[1] * CH - CH / 2; let got = 0, tries = 0;
          while (got < n && tries++ < n * 30) {
            const x = x0 + 6 + r() * (CH - 12), z = z0 + 6 + r() * (CH - 12);
            if (fbm(x * 0.012 + 70, z * 0.012, 95, 3) < 0.42 + r() * 0.2) continue;
            const sc = sMin + r() * (sMax - sMin);
            buf.push(...B.Matrix.Compose(new B.Vector3(sc, sc * (0.9 + r() * 0.3), sc), B.Quaternion.RotationAxis(B.Axis.Y, r() * 6.2832), new B.Vector3(x, -0.1, z)).m);
            got++;
          }
        });
        if (!buf.length) { m.dispose(); return; }
        m.setEnabled(true); m.isVisible = true; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false;
        m.thinInstanceSetBuffer('matrix', new Float32Array(buf), 16, true);
        m.freezeWorldMatrix();
        m.metadata = { cap: m.thinInstanceCount };
        out.push(m);
      };
      mkIn('outPine', per(320, 24, 210), 0.9, 1.5, '_in');
      mkIn('outLeaf', per(130, 24, 210), 0.9, 1.5, '_in');
    }
    return out;
  }
  /* 土地の境目：柵（thin instance 1 つ）。持っている区画ごとに 4 つの辺を見て、となりの区画を持っていない辺にだけ 4m おきに杭を立てる
     （区画どうしの間には立てない。角の杭は 1 本。L 字も同じ）。杭の数は G.ground.fenceCount */
  /* 高速道路が土地の端（世界の外周）に着いた口（β0.6.1）：{ x, z, dx, dz }（口の真ん中の世界の座標 m・外へ向かう向き）。柵はその口（幅 12m ＋ 余白）だけ杭を抜き、柵の外へ高架をのばして描く */
  let HW_EDGES = [];
  const hwyPt = (n, p) => {
    const D = MZ.HWY, dx = D.DX[p.dir], dz = D.DZ[p.dir];
    return (p.dir & 1) ? { x: (p.a + 3 - N / 2) * C, z: (p.line - N / 2) * C, dx, dz } : { x: (p.line - N / 2) * C, z: (p.a + 3 - N / 2) * C, dx, dz };
  };
  function buildFence() {
    const post = MZ.models.post(), pm = [], owned = new Set(MZ.world.landKeys), seen = new Set();   // 毎回作り直す（前の物は片づける）
    const q = (x, z, ry) => {
      if (HW_EDGES.some(e => (e.dx !== 0 ? (Math.abs(x - e.x) < 1 && Math.abs(z - e.z) <= 7) : (Math.abs(z - e.z) < 1 && Math.abs(x - e.x) <= 7)))) return;   // 高速道路の口：杭を抜く
      const k = x + ',' + z; if (seen.has(k)) return; seen.add(k);
      const m = B.Matrix.Compose(new B.Vector3(1, 1, 1), B.Quaternion.RotationAxis(B.Axis.Y, ry), new B.Vector3(x, 0, z)); pm.push(...m.m);
    };
    owned.forEach(key => {
      const c = key.indexOf(','), cx = +key.slice(0, c), cz = +key.slice(c + 1), x0 = cx * CH - CH / 2, z0 = cz * CH - CH / 2, x1 = x0 + CH, z1 = z0 + CH;
      for (let v = 0; v <= CH + 1e-6; v += 4) {
        if (!owned.has((cx - 1) + ',' + cz)) q(x0, z0 + v, 0);
        if (!owned.has((cx + 1) + ',' + cz)) q(x1, z0 + v, 0);
        if (!owned.has(cx + ',' + (cz - 1))) q(x0 + v, z0, Math.PI / 2);
        if (!owned.has(cx + ',' + (cz + 1))) q(x0 + v, z1, Math.PI / 2);
      }
    });
    post.isVisible = true; post.alwaysSelectAsActiveMesh = true; post.receiveShadows = true;
    post.thinInstanceSetBuffer('matrix', new Float32Array(pm), 16, true);
    post.freezeWorldMatrix();
    G.ground.fence = post; G.ground.fenceCount = seen.size;
    if (G.post && G.post.addCaster) G.post.addCaster(post);
  }

  /* 柵の外へのびる高架（口ごとに 1 つ）。長さは T.hwyOut（300m）。柵の外の起伏は、高架の帯の下だけ上の面の 2m 下までにおさえてある（hBand）ので、高架が起伏に入らない。
     GLB（高速道路の最遠 b_hwy_xfar を 12m ごと・口に近い 48m は遠く用 b_hwy_far。柱 b_hwypier_far を 12m ごと）が届いていれば、それを thin instance で並べる（口あたり 25 本＋柱 25 本）。
     届いていない（低で読めない・まだ）ときは、コードの形（1 本のメッシュ。柱は 36m おき）。どちらも HW_EXT の 1 つ目が口ごとのメッシュ（metadata：len・tris・glb・parts） */
  let HW_EXT = [], HW_EXT_SIG = '';
  const EXT_STEP = 12, EXT_FAR = 4;   // 並べる間かく（m）・口に近い何本めまで遠く用を使うか
  function disposeHwyExt() { HW_EXT.forEach(m => { (m.metadata.parts || [m]).forEach(q => { if (G.post && G.post.removeCaster) G.post.removeCaster(q); q.dispose(false, false); }); }); HW_EXT = []; }
  const extGlb = () => {
    const xf = G.glbSlot && G.glbSlot('hwy', 'xfar'), pr = G.glbSlot && G.glbSlot('hwypier', 'far');
    if (!xf || !pr) return null;
    return { xf, far: (G.glbSlot('hwy', 'far')) || null, pier: pr };
  };
  const extSig = () => { const g = extGlb(); return g ? 'glb' + (g.far ? 'F' : '') : 'code'; };
  function triOf(ms) { return ms.reduce((a, m) => a + m.getTotalIndices() / 3, 0); }
  /* 口 e に GLB の高架を並べる。parts：作った thin instance のメッシュ */
  function extGlbEdge(e, len, g) {
    const th = Math.atan2(e.dx, e.dz), q = B.Quaternion.RotationAxis(B.Axis.Y, th), n = Math.floor(len / EXT_STEP), parts = [];
    const deckBuf = [[], []], pierBuf = [];   // 0＝最遠・1＝遠く用
    for (let k = 0; k < n; k++) {
      const s = EXT_STEP * (k + 0.5), x = e.x + e.dx * s, z = e.z + e.dz * s;
      deckBuf[(g.far && k < EXT_FAR) ? 1 : 0].push(...B.Matrix.Compose(new B.Vector3(1, 1, 1), q, new B.Vector3(x, 0, z)).m);
      const gy = hBand(x, z) - 0.5, hk = (4.4 - gy) / 4.4;   // 柱の足もとは地面の 0.5m 下。上（はりの上 4.4m）がげたの下にそろうように縮める
      pierBuf.push(...B.Matrix.Compose(new B.Vector3(1, hk, 1), q, new B.Vector3(x, gy, z)).m);
    }
    let tris = 0;
    const mk = (srcs, buf, tag) => {
      if (!buf.length) return;
      srcs.forEach((sm, i) => {
        const c = sm.clone('hwyExt_' + tag + i, null); c.parent = null;
        c.setEnabled(true); c.isVisible = true; c.isPickable = false; c.receiveShadows = true; c.alwaysSelectAsActiveMesh = true;
        c.thinInstanceSetBuffer('matrix', new Float32Array(buf), 16, true);
        c.freezeWorldMatrix();
        if (G.post && G.post.addCaster) G.post.addCaster(c);
        tris += c.getTotalIndices() / 3 * (buf.length / 16);
        parts.push(c);
      });
    };
    mk(g.xf, deckBuf[0], 'x'); mk(g.far || [], deckBuf[1], 'f'); mk(g.pier, pierBuf, 'p');
    const m = parts[0]; m.metadata = { len, tris: Math.round(tris), glb: true, parts, count: n };
    return m;
  }
  function buildHwyExt() {
    disposeHwyExt(); HW_EXT_SIG = extSig();
    const g = extGlb();
    HW_EDGES.forEach(e => {
      const len = T.hwyOut;
      if (len < 12) return;
      if (g) { HW_EXT.push(extGlbEdge(e, len, g)); return; }
      const gy = []; for (let z = 18; z < len; z += 36) gy.push(hBand(e.x + e.dx * z, e.z + e.dz * z));
      const m = MZ.models.hwyExt(len, gy);
      m.position.set(e.x, 0, e.z); m.rotation.y = Math.atan2(e.dx, e.dz);
      m.isVisible = true; m.isPickable = false; m.receiveShadows = true; m.freezeWorldMatrix();
      m.metadata = { len, tris: m.getTotalIndices() / 3, glb: false, parts: [m] };
      if (G.post && G.post.addCaster) G.post.addCaster(m);
      HW_EXT.push(m);
    });
    G.ground.hwyExt = HW_EXT;
  }
  /* GLB が届いた・片づけたとき（looks.js の repose から）：作りかたが変わるときだけ作り直す */
  function hwyExtLook() { if (HW_EDGES.length && extSig() !== HW_EXT_SIG) buildHwyExt(); }
  /* 柵の外の起伏と飾りを、高架の帯のぶんだけ作り直す（口が変わったとき） */
  function rebuildOuter() {
    if (!G.ground.hi) return;
    [G.ground.hi, G.ground.lo].forEach(m => { if (m) m.dispose(false, false); });
    (G.ground.outskirts || []).forEach(m => m.dispose(false, false));
    G.ground.hi = buildTerrain('terrainHi', 12, 1.1, 3);
    G.ground.lo = buildTerrain('terrainLo', 36, 1.3, 6); G.ground.lo.setEnabled(false);
    G.ground.outskirts = buildOutskirts();
    apply(G.key);
  }
  /* 高速道路の端の口が変わったとき（town.js の refreshOver から）：柵の杭を抜き直し、柵の外の起伏・高架を作り直す */
  let HW_SIG = '';
  function setHwy(edges) {
    HW_EDGES = edges.map(e => hwyPt(e.node, e.port));
    const sig = HW_EDGES.map(e => [e.x, e.z, e.dx, e.dz].join()).join('|');
    if (G.ground.fence) { if (G.post && G.post.removeCaster) G.post.removeCaster(G.ground.fence); G.ground.fence.dispose(false, false); G.ground.fence = null; buildFence(); }
    if (sig !== HW_SIG) { HW_SIG = sig; rebuildOuter(); }
    buildHwyExt();
  }
  /* 地形・山・柵・柵の外の飾りを、持っている区画から作る（起動のときと、土地を広げたときだけ）。前の物は影の一覧からも外して片づける */
  function buildScenery() {
    R = rectOf(MZ.world.landKeys);
    HW_SIG = HW_EDGES.map(e => [e.x, e.z, e.dx, e.dz].join()).join('|');
    if (plugin) plugin.rect = [R.x0, R.x1, R.z0, R.z1];
    G.ground.hi = buildTerrain('terrainHi', 12, 1.1, 3);
    G.ground.lo = buildTerrain('terrainLo', 36, 1.3, 6); G.ground.lo.setEnabled(false);
    /* 山：輪の中心は rect の中心。内側の半径は max(300, rect の長いほうの半分 + 180)（"0,0" だけなら 300＝今までと同じ。地形が rect から 210m で終わるので、その 30m 内側から山をはじめて、すきまを作らない）。遠い層の内側は近い層 + 550。外側の幅も今までと同じ */
    const rIn = Math.max(300, Math.max(R.hx, R.hz) + 180);
    G.ground.mountains = buildMountains('mountains', rIn, rIn + 700, 40, 250, 0, 0.22);
    G.ground.mountainsFar = buildMountains('mountainsFar', rIn + 550, rIn + 550 + 1450, 90, 380, 5, 0.55);
    G.ground.outskirts = buildOutskirts();
    buildFence();
    G.ground.rect = R;
    buildHwyExt();
  }
  function disposeScenery() {
    [G.ground.hi, G.ground.lo, G.ground.mountains, G.ground.mountainsFar].forEach(m => { if (m) m.dispose(false, false); });
    (G.ground.outskirts || []).forEach(m => m.dispose(false, false));
    if (G.ground.fence) { if (G.post && G.post.removeCaster) G.post.removeCaster(G.ground.fence); G.ground.fence.dispose(false, false); }
    G.ground.outskirts = []; G.ground.fence = null; disposeHwyExt();
  }
  /* 土地を広げたあと（持っている区画が変わったあと）に呼ぶ */
  function rebuild() {
    disposeScenery();
    buildScenery();
    apply(G.key);
  }

  function init() {
    const sc = G.scene;
    mark.tex = new B.RawTexture(mark.data, GN, GN, B.Constants.TEXTUREFORMAT_RGBA, sc, false, false, B.Texture.BILINEAR_SAMPLINGMODE);
    mark.tex.wrapU = B.Texture.CLAMP_ADDRESSMODE; mark.tex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    mat = G.ground.mat = new B.PBRMaterial('ground', sc);
    mat.metallic = 0; mat.roughness = 1; mat.albedoColor = new B.Color3(1, 1, 1); mat.maxSimultaneousLights = 4;
    G.ground.mountMat = new B.PBRMaterial('mountain', sc);
    G.ground.mountMat.metallic = 0; G.ground.mountMat.roughness = 1; G.ground.mountMat.maxSimultaneousLights = 4;
    const GP = registerGround();
    plugin = new GP(mat); plugin.mark = mark.tex;
    G.ground.plugin = plugin;
    G.ground.mountPlugin = new (registerMount())(G.ground.mountMat);
    buildScenery();
    markAll();
  }
  /* 写真が読めたとき（photo.js から）。got：{ ground, path, farm }（読めなければ null） */
  function setPhoto(got, tier) {
    const gs = got.ground;
    const cb = got.cobble;
    const ap = got.asphalt;
    if (plugin) plugin.setAsphalt(ap && ap.col, ap && ap.nrm, ap && ap.orm);   // 舗装道路の写真（町の組。無ければコードの色）
    if (plugin) plugin.setCobble(cb && cb.col, cb && cb.nrm, cb && cb.orm);   // 石畳の写真は、土・道・畑の写真とは別に有る無しを決める
    if (G.ground.mountPlugin) G.ground.mountPlugin.set(got.stone ? G.photo.view(got.stone.col, 1, 1) : null);
    if (gs && got.path && got.farm) {
      const S = 2.0;   // 地面の UV は 1 = 5 m → 2.5 m で 1 回
      G.photo.setMatTex(mat, null, G.photo.view(gs.nrm, S, S), G.photo.view(gs.orm, S, S), new B.Color3(1, 1, 1), true);
      plugin.set(gs.col, got.path.col, got.farm.col);
    } else {
      G.photo.setMatTex(mat, null, null, null, new B.Color3(1, 1, 1), false);
      plugin.set(null);
    }
  }
  function apply(key) {
    const q = G.Q[key];
    if (!G.ground.hi) return;
    G.ground.hi.setEnabled(q.hiTerrain); G.ground.lo.setEnabled(!q.hiTerrain);
    /* 柵の外の木・草のかたまりは、画質で数を変える（予算のため） */
    (G.ground.outskirts || []).forEach(m => { m.thinInstanceCount = Math.round(m.metadata.cap * q.outer); });
  }
  G.ground = { init, setHwy, mark: markBuilding, markAll, markChunk, setPhoto, apply, rebuild, hOut, hBand, hwyExtLook, hAt: () => 0, data: mark, rect: R, fenceCount: 0, lotAt };
})();

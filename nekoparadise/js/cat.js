/* ローポリ猫パラダイス — 猫の見た目（この 1 ファイルだけ）
   いまは箱と円柱で作った仮の猫。assets/models/cat.glb（骨つき・アニメ名 Idle/Walk/Run/JumpUp/Fall/Land/Sit など・正面 +Z・足元が原点）を
   置いたら、NP.T.catGlb = true にすると、読めた時点で仮の猫から入れかえる（読めない・無いときは仮の猫のまま）。
   外から使うのは NP.cat.create(scene) と、返ってきた cat.update(dt, st)・cat.root だけ。
   st = { speed, run, grounded, vy, sit, landT(1→0), t(秒) } */
(function () {
  const NP = window.NP, B = BABYLON;

  NP.cat = {
    create(scene) {
      const root = new B.TransformNode('cat', scene);
      const cat = { root, ph: 0, glb: null, parts: null, update: null };
      const mats = {};
      const mat = hex => mats[hex] || (mats[hex] = (() => { const m = new B.StandardMaterial('c' + hex, scene); m.diffuseColor = B.Color3.FromHexString(hex); m.specularColor = B.Color3.Black(); m.emissiveColor = B.Color3.FromHexString(hex).scale(0.08); return m; })());
      const TOP = '#E8964E', BELLY = '#FFF1DD', STRIPE = '#C9712F', DARKC = '#3A2E3F', PINKC = '#F28FA0';
      const PIV = new B.Vector3(0, 0.15, -0.12);                       // 体の回る中心（腰）
      const body = new B.TransformNode('catBody', scene); body.parent = root; body.position.copyFrom(PIV);
      const place = (m, parent, x, y, z, hex, ax, ay, az) => {          // 猫の座標（足元が原点）で置く。parent が body のときは腰からの差にする
        m.parent = parent; m.material = mat(hex);
        if (parent === body) m.position.set(x - PIV.x, y - PIV.y, z - PIV.z); else m.position.set(x, y, z);
        return m;
      };
      const bx = (w, h, d) => B.MeshBuilder.CreateBox('p', { width: w, height: h, depth: d }, scene);
      const cone = (r, h) => { const m = B.MeshBuilder.CreateCylinder('p', { height: h, diameterTop: 0, diameterBottom: r * 2, tessellation: 4 }, scene); m.convertToFlatShadedMesh(); return m; };

      /* 胴・おなか・しま */
      place(bx(0.2, 0.18, 0.3), body, 0, 0.23, -0.01, TOP);
      place(bx(0.16, 0.05, 0.26), body, 0, 0.15, -0.01, BELLY);
      [-0.08, 0.0, 0.08].forEach(z => place(bx(0.205, 0.04, 0.03), body, 0, 0.26, z - 0.03, STRIPE));
      /* 頭（首の節の上） */
      const head = new B.TransformNode('catHead', scene); head.parent = body; head.position.set(0, 0.34 - PIV.y, 0.14 - PIV.z);
      const hp = (m, x, y, z, hex) => { m.parent = head; m.material = mat(hex); m.position.set(x, y, z); return m; };
      hp(bx(0.17, 0.15, 0.15), 0, 0.0, 0.07, TOP);
      hp(bx(0.1, 0.06, 0.04), 0, -0.04, 0.155, BELLY);          // 口もと
      hp(bx(0.03, 0.025, 0.02), 0, -0.01, 0.175, PINKC);         // 鼻
      hp(bx(0.025, 0.035, 0.02), -0.045, 0.02, 0.152, DARKC);    // 目
      hp(bx(0.025, 0.035, 0.02), 0.045, 0.02, 0.152, DARKC);
      const ear = (sx) => { const e = cone(0.045, 0.09); hp(e, sx * 0.055, 0.1, 0.05, TOP); e.rotation.z = -sx * 0.18; return e; };
      ear(-1); ear(1);
      hp(bx(0.06, 0.03, 0.02), 0, 0.08, 0.145, STRIPE);          // ひたいのしま
      /* 脚 4 本（腰の節。回すと振れる） */
      const legs = {};
      const leg = (k, x, z) => {
        const n = new B.TransformNode('leg' + k, scene); n.parent = body; n.position.set(x - PIV.x, 0.15 - PIV.y, z - PIV.z);
        const m = bx(0.055, 0.15, 0.06); m.parent = n; m.material = mat(TOP); m.position.y = -0.075;
        const pw = bx(0.06, 0.035, 0.08); pw.parent = n; pw.material = mat(BELLY); pw.position.set(0, -0.135, 0.01);
        legs[k] = n; return n;
      };
      leg('FL', -0.07, 0.1); leg('FR', 0.07, 0.1); leg('BL', -0.07, -0.12); leg('BR', 0.07, -0.12);
      /* しっぽ（3 つの節。ゆらす） */
      const tail = [];
      let par = body, px = 0, py = 0.27 - PIV.y, pz = -0.16 - PIV.z;
      for (let i = 0; i < 3; i++) {
        const n = new B.TransformNode('tail' + i, scene); n.parent = par; n.position.set(px, py, pz);
        const m = bx(0.045, 0.045, 0.1); m.parent = n; m.material = mat(i === 2 ? DARKC : (i % 2 ? STRIPE : TOP)); m.position.z = -0.05;
        tail.push(n); par = n; px = 0; py = 0; pz = -0.1;
      }
      cat.parts = { body, head, legs, tail };
      cat.shadows = [];

      /* 手続きアニメ */
      cat.update = function (dt, st) {
        const t = st.t, P = cat.parts, lg = P.legs;
        if (cat.glb) return cat.glb.update(dt, st);
        const sp = st.speed;
        const air = !st.grounded;
        cat.ph += dt * (st.grounded ? Math.min(sp, 4) * 8.5 : 0);
        const amp = Math.min(0.95, 0.3 + sp * 0.2) * (sp > 0.1 ? 1 : 0);
        const s = Math.sin(cat.ph), c = Math.sin(cat.ph + Math.PI);
        let fl = -s * amp, fr = -c * amp, bl = -c * amp, br = -s * amp;   // 前へ振る = rotation.x がマイナス
        let pitch = 0, bob = Math.abs(Math.sin(cat.ph)) * 0.02 * Math.min(1, sp / 1.2), lean = Math.min(1, Math.max(0, (sp - 1.5) / 2)) * 0.1;
        let scY = 1, scXZ = 1, bodyY = 0, tailBase = 0.55, tailAmp = 0.35, tailRate = 2.2, flScale = 1, blScale = 1;
        pitch = lean;
        if (air) {
          if (st.vy > 0.5) { fl = fr = -0.95; bl = br = 0.75; pitch = -0.3; }        // 跳び上がり：前脚を前へ、後脚を後ろへ
          else { fl = fr = -0.4; bl = br = 0.5; pitch = 0.25; tailBase = 0.1; }     // 落ちる：脚をひろげる
          bob = 0;
        }
        if (st.landT > 0) {   // 着地：ぺたんとしゃがむ
          const k = Math.sin(st.landT * Math.PI);
          scY = 1 - 0.3 * k; scXZ = 1 + 0.1 * k; fl = fr = bl = br = 0.35 * k; pitch = 0.1 * k;
        }
        let headX = 0;
        if (st.sit) {
          pitch = -0.6; bodyY = -0.035; fl = fr = 0.6; bl = br = -1.45; flScale = 1.75; blScale = 0.85; headX = 0.55;
          tailBase = 0.1; tailAmp = 0.5; tailRate = 1.3;
        }
        P.body.rotation.x = pitch; P.body.position.y = PIV.y + bob + bodyY;
        lg.FL.rotation.x = fl; lg.FR.rotation.x = fr; lg.BL.rotation.x = bl; lg.BR.rotation.x = br;
        lg.FL.scaling.y = lg.FR.scaling.y = flScale; lg.BL.scaling.y = lg.BR.scaling.y = blScale;
        P.head.rotation.x = headX + Math.sin(t * 0.7) * 0.03;
        const rate = sp > 0.1 ? tailRate * 1.6 : tailRate;
        P.tail[0].rotation.x = tailBase - (sp > 3 ? 0.35 : 0);
        P.tail[0].rotation.y = Math.sin(t * rate) * tailAmp;
        P.tail[1].rotation.y = Math.sin(t * rate - 0.9) * tailAmp * 0.9;
        P.tail[2].rotation.y = Math.sin(t * rate - 1.8) * tailAmp * 0.9;
        P.tail[1].rotation.x = 0.15; P.tail[2].rotation.x = 0.25;
        root.scaling.set(scXZ, scY, scXZ);
      };

      /* GLB の口：読めたら、仮の猫を隠して差しかえる（アニメ名は Idle/Walk/Run/JumpUp/Fall/Land/Sit を部分一致で探す） */
      if (NP.T.catGlb && B.SceneLoader) {
        B.SceneLoader.ImportMeshAsync('', NP.T.catGlbDir, NP.T.catGlbFile, scene).then(res => {
          const m0 = res.meshes[0]; m0.parent = root;
          const groups = {}; (res.animationGroups || []).forEach(g => { g.stop(); groups[g.name.toLowerCase()] = g; });
          const find = k => { k = k.toLowerCase(); return groups[k] || Object.keys(groups).map(n => groups[n]).find(g => g.name.toLowerCase().indexOf(k) >= 0) || null; };
          const names = { idle: find('idle'), walk: find('walk'), run: find('run'), up: find('jumpup'), fall: find('fall'), land: find('land'), sit: find('sit') };
          let curName = '';
          const play = (k, loop) => { const g = names[k] || names.idle; if (!g || curName === k) return; Object.keys(names).forEach(n => { if (names[n] && names[n] !== g) names[n].stop(); }); g.start(loop, 1.0); curName = k; };
          body.setEnabled(false);
          cat.glb = {
            update(dt, st) {
              let k = 'idle', loop = true;
              if (st.sit) k = 'sit';
              else if (!st.grounded) k = st.vy > 0.5 ? 'up' : 'fall';
              else if (st.landT > 0) { k = 'land'; loop = false; }
              else if (st.speed > 2.2) k = 'run'; else if (st.speed > 0.2) k = 'walk';
              play(k, loop);
            }
          };
          play('idle', true);
        }).catch(e => { console.warn('cat.glb を読めなかったので仮の猫のままにする', e && e.message); });
      }
      return cat;
    }
  };
})();

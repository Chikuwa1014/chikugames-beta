/* ローポリ猫パラダイス — 猫の操作・カメラ・にぼしを拾う・落ちたら戻す（毎フレームの更新） */
(function () {
  const NP = window.NP, B = BABYLON, T = NP.T;
  const G = NP.game = { p: null, cam: { yaw: 0, pitch: 0.42, dist: 3.4, cx: 0, cy: 0, cz: 0 }, got: [], respawns: 0, t: 0, zoom: 1, onNibo: null, onAll: null, onRespawn: null };

  G.init = function () {
    G.p = NP.newPlayer();
    G.cam.yaw = G.p.yaw;
    NP.input.onJump = () => { if (NP.started && !NP.paused && !NP.menu && !NP.family.act) { G.p.jumpBuf = 0.2; } };
    NP.input.onAct = () => { if (NP.started && !NP.paused && !NP.menu && !NP.family.doAct()) G.toggleSit(); };
    NP.input.onLook = (dx, dy) => { if (!NP.started || NP.paused || NP.menu) return; const c = G.cam; c.yaw += dx * 0.0065; c.pitch = Math.max(-0.1, Math.min(1.25, c.pitch + dy * 0.005)); };
    G.snapCamera();
  };
  G.toggleSit = function () {
    const p = G.p;
    if (p.sit) { p.sit = false; return; }
    if (p.grounded && p.speed < 0.6) { p.sit = true; p.vx = p.vz = 0; }
  };
  G.setGot = function (arr) {
    G.got = arr.slice();
    NP.world.nibo.forEach((n, i) => NP.world.setNiboCollected(i, G.got.indexOf(i) >= 0, false));
  };

  /* カメラ：猫の少し上を中心に、斜め後ろ上から。間に壁があれば寄せる */
  const _t = new B.Vector3(), _p = new B.Vector3();
  G.snapCamera = function () { G.updateCamera(1, true); };
  G.updateCamera = function (dt, snap) {
    const c = G.cam, p = G.p, cam = NP.world.camera;
    const k = snap ? 1 : 1 - Math.exp(-dt * 12);
    c.cx += (p.x - c.cx) * k; c.cy += (p.y + 0.38 - c.cy) * (snap ? 1 : 1 - Math.exp(-dt * 8)); c.cz += (p.z - c.cz) * k;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const tx = c.cx, ty = c.cy + 0.15, tz = c.cz;
    let dx = -Math.sin(c.yaw) * cp, dy = sp, dz = -Math.cos(c.yaw) * cp;
    G.zoom = snap ? 1 : G.zoom + ((NP.family.act && NP.family.act.kind === 'family' ? 0.5 : 1) - G.zoom) * (1 - Math.exp(-dt * 1.8));   // 家族になる間は、近づいて見る
    const want = c.dist * G.zoom;
    let px = tx + dx * want, py = ty + dy * want, pz = tz + dz * want;
    /* 地面と海の下にもぐらない・壁にめり込まない */
    const hit = NP.rayT(tx, ty, tz, px + dx * 0.25, py + dy * 0.25, pz + dz * 0.25);
    let d = Math.min(1, hit) * (want + 0.25) - 0.25; d = Math.max(0.6, Math.min(want, d));
    px = tx + dx * d; py = ty + dy * d; pz = tz + dz * d;
    py = Math.max(py, NP.H(px, pz) + 0.2, T.SEA_Y + 0.35);
    cam.position.set(px, py, pz);
    _t.set(tx, ty, tz); cam.setTarget(_t);
    G.camDist = d;
  };

  G.update = function (dt) {
    const p = G.p, c = G.cam; G.t += dt;
    const act = NP.family.act, m = act ? { x: 0, z: 0, run: false } : NP.input.move();   // すりすりの間は動かない
    /* 画面の向き（x 右・z 前）→ 世界の向き */
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    const inp = { x: rx * m.x + fx * m.z, z: rz * m.x + fz * m.z, run: m.run };
    if (p.sit && Math.hypot(m.x, m.z) > 0.3) p.sit = false;   // 動こうとしたら立つ
    const fell = NP.step(p, inp, dt);
    if (fell) { G.respawns++; G.updateCamera(1, true); G.onRespawn && G.onRespawn(); }
    /* 地面にいる猫とは重ならない（そっと押しもどす） */
    NP.level.cats.forEach(c => { if (c.y > 0.01 || p.y > 0.3) return; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < 0.36 && d > 1e-4) { p.x += dx / d * (0.36 - d); p.z += dz / d * (0.36 - d); } });
    /* にぼし */
    const nibo = NP.world.nibo;
    for (let i = 0; i < nibo.length; i++) {
      const n = nibo[i]; if (n.got) continue;
      const d = n.d, dx = d.x - p.x, dz = d.z - p.z, dy = (d.y + 0.4) - (p.y + 0.2);
      if (dx * dx + dz * dz < 0.6 * 0.6 && Math.abs(dy) < 0.7) {
        G.got.push(i); NP.world.setNiboCollected(i, true, true);
        G.onNibo && G.onNibo(i, G.got.length);
        if (G.got.length >= T.NIBO_N) G.onAll && G.onAll();
      }
    }
    /* 見た目 */
    const cat = NP.world.cat; if (!cat) return;
    cat.root.position.set(p.x, p.y, p.z); cat.root.rotation.y = p.yaw;
    cat.update(dt, { speed: p.speed, run: p.speed > 2.2, grounded: p.grounded, vy: p.vy, sit: p.sit, landT: p.landT, t: G.t, act: NP.family.playerAnim() });
    NP.family.update(dt);
    /* 丸い影：足元の真下の地面 */
    const bl = NP.world.blob; let gy = NP.H(p.x, p.z);
    const cols = NP.level.cols;
    for (let i = 0; i < cols.length; i++) { const q = cols[i]; if (q.y1 <= p.y + 0.01 && q.y1 > gy && p.x > q.x0 - 0.1 && p.x < q.x1 + 0.1 && p.z > q.z0 - 0.1 && p.z < q.z1 + 0.1) gy = q.y1; }
    if (p.y - gy < 6) { const h = p.y - gy, s = Math.max(0.4, 1 - h * 0.12); bl.setEnabled(true); bl.position.set(p.x, gy + 0.02, p.z); bl.scaling.set(s, s * 1.35, s); bl.rotation.y = p.yaw; bl.visibility = Math.max(0.25, 1 - h * 0.13); }
    else bl.setEnabled(false);
    G.updateCamera(dt);
  };
})();

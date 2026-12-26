/* ローポリ猫パラダイス — 自前の簡単なキャラクター制御（物理エンジンは使わない。DOM も Babylon も使わない）
   猫＝足元が (x,y,z)、幅 2R・高さ H の箱。足場は NP.level.cols の箱と、島の地面（高さ NP.H(x, z)。丘と、海へ下る浜がある）。 */
(function () {
  const NP = window.NP = window.NP || {}, T = NP.T, EPS = 1e-3;

  NP.newPlayer = function () {
    const s = NP.level.spawn;
    return {
      x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, yaw: s.yaw, grounded: true, coyote: 0, jumpBuf: 0, sit: false,
      speed: 0, run: false, airSpeed: 0, landT: 0, landV: 0, hopRise: 0, groundT: 0, support: null, safe: { x: s.x, y: s.y, z: s.z },
      fallV: 0, lastLand: 0, tAir: 0
    };
  };

  const overlapXZ = (p, c, r) => p.x + r > c.x0 + EPS && p.x - r < c.x1 - EPS && p.z + r > c.z0 + EPS && p.z - r < c.z1 - EPS;
  const overlapY = (p, c) => p.y < c.y1 - EPS && p.y + T.H > c.y0 + EPS;

  /* 水平の押し戻し（axis 'x' か 'z'）。段が STEP 以下なら乗り、HOP 以下なら小ジャンプの合図（hopRise）、それ以上は壁 */
  function resolve(p, axis) {
    const cols = NP.level.cols;
    for (let it = 0; it < 4; it++) {
      let block = null, stepTo = -1;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!overlapY(p, c) || !overlapXZ(p, c, T.R)) continue;
        const rise = c.y1 - p.y;
        if (rise <= T.STEP) { if (c.y1 > stepTo) stepTo = c.y1; }
        else if (!block) block = c;
      }
      if (block) {
        const c = block, rise = c.y1 - p.y;
        if (rise <= T.HOP && p.grounded) p.hopRise = Math.max(p.hopRise, rise);
        if (axis === 'x') { if (p.vx > 0 || p.x < (c.x0 + c.x1) / 2) { p.x = c.x0 - T.R; } else { p.x = c.x1 + T.R; } if (rise > T.HOP) p.vx = 0; }
        else { if (p.vz > 0 || p.z < (c.z0 + c.z1) / 2) { p.z = c.z0 - T.R; } else { p.z = c.z1 + T.R; } if (rise > T.HOP) p.vz = 0; }
        continue;
      }
      if (stepTo > 0) { p.y = stepTo; if (p.vy < 0) p.vy = 0; }
      break;
    }
  }

  /* 1 ステップ（dt は小さく）。inp：{ x, z（世界の向きの入力 0..1）, run, jump（押した瞬間の合図は p.jumpBuf で渡す） } */
  function sub(p, inp, dt) {
    const mag = Math.min(1, Math.hypot(inp.x, inp.z));
    if (p.sit) { p.vx = p.vz = 0; }
    else {
      let tx = 0, tz = 0;
      if (mag > 0.05) {
        const sp = p.grounded ? (inp.run ? T.RUN : T.WALK) : p.airSpeed;
        tx = inp.x / mag * sp; tz = inp.z / mag * sp;
      }
      const acc = (p.grounded ? 30 : (mag > 0.05 ? 8 : 16)) * dt, dx = tx - p.vx, dz = tz - p.vz, dl = Math.hypot(dx, dz);
      if (dl <= acc) { p.vx = tx; p.vz = tz; } else { p.vx += dx / dl * acc; p.vz += dz / dl * acc; }
      const hs = Math.hypot(p.vx, p.vz);
      if (hs > 0.15 && mag > 0.05) {   // 動く向きへ体を向ける
        let d = Math.atan2(p.vx, p.vz) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        const turn = (p.grounded ? 14 : 6) * dt; p.yaw += Math.max(-turn, Math.min(turn, d));
      }
    }
    /* ジャンプ（地面かコヨーテ時間のうち） */
    if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
      p.vy = Math.sqrt(2 * T.G * T.JUMP_H); p.grounded = false; p.coyote = 0; p.jumpBuf = 0; p.sit = false;
      const hs = Math.hypot(p.vx, p.vz);
      if (mag > 0.05) { const sp = Math.max(hs, T.LEAP); p.vx = inp.x / mag * sp; p.vz = inp.z / mag * sp; p.airSpeed = sp; }
      else p.airSpeed = 1.6;
    }
    /* 水平 */
    p.hopRise = 0;
    p.x += p.vx * dt; resolve(p, 'x');
    p.z += p.vz * dt; resolve(p, 'z');
    if (p.grounded && p.hopRise > 0 && mag > 0.3 && !p.sit) {   // 低い段：小さく跳んで乗る
      p.vy = Math.sqrt(2 * T.G * (p.hopRise + 0.12)); p.grounded = false; p.airSpeed = Math.max(Math.hypot(p.vx, p.vz), T.WALK);
    }
    /* 垂直 */
    const wasG = p.grounded, prevY = p.y, prevVy = p.vy, prevSup = p.support;
    p.vy = Math.max(-30, p.vy - T.G * dt);
    p.y += p.vy * dt;
    p.grounded = false; p.support = null;
    const cols = NP.level.cols;
    if (p.vy <= 0) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!overlapXZ(p, c, T.FR)) continue;
        if (prevY >= c.y1 - EPS && p.y <= c.y1 && (!p.support || c.y1 > p.support.y1)) { p.support = c; }
      }
      if (p.support) { p.y = p.support.y1; }
      const gy = NP.H(p.x, p.z);   // 坂を下るときは、地面からはなれないように吸いつける
      if ((!p.support || p.support.y1 < gy) && (p.y <= gy || (wasG && prevSup === 'ground' && p.y - gy < 0.12))) { p.y = gy; p.support = 'ground'; }
      if (p.support) {
        if (!wasG && prevVy < -3.0) { p.landT = 1; p.landV = -prevVy; }
        p.vy = 0; p.grounded = true;
      }
    } else {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!overlapXZ(p, c, T.R)) continue;
        if (prevY + T.H <= c.y0 + EPS && p.y + T.H > c.y0) { p.y = c.y0 - T.H; p.vy = 0; break; }
      }
    }
    if (p.grounded) { p.coyote = 0.1; p.groundT += dt; p.tAir = 0; }
    else { p.coyote = Math.max(0, p.coyote - dt); p.groundT = 0; p.tAir += dt; }
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    if (p.landT > 0) p.landT = Math.max(0, p.landT - dt / 0.2);
    /* 安全な地面（足場の縁から少し内側に立って、しばらくたった所）を覚える */
    if (p.grounded && p.groundT > 0.3) {
      let ok;
      if (p.support === 'ground') ok = p.y > T.SEA_Y + 0.25;
      else {
        const c = p.support, m = Math.min(p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z);
        ok = m >= Math.min(0.3, 0.25 * Math.min(c.x1 - c.x0, c.z1 - c.z0));
      }
      if (ok) { p.safe.x = p.x; p.safe.y = p.y; p.safe.z = p.z; }
    }
    p.speed = Math.hypot(p.vx, p.vz);
  }

  /* 1 フレーム分（細かく割って進める）。海に入ったら true を返して安全な地面へ戻す */
  NP.step = function (p, inp, dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 90))), h = dt / n;
    p.run = !!inp.run;
    for (let i = 0; i < n; i++) sub(p, inp, h);
    if (p.y < T.WET_Y) { NP.respawn(p); return true; }
    return false;
  };
  NP.respawn = function (p) {
    p.x = p.safe.x; p.y = p.safe.y; p.z = p.safe.z; p.vx = p.vz = p.vy = 0; p.grounded = false; p.sit = false; p.coyote = 0; p.groundT = 0;
  };

  /* 視線の当たり（カメラを寄せる）：線分 a→b が箱に当たる最初の位置 0..1（当たらなければ 1） */
  NP.rayT = function (ax, ay, az, bx, by, bz) {
    let tmin = 1; const dx = bx - ax, dy = by - ay, dz = bz - az, cols = NP.level.cols;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      let t0 = 0, t1 = 1, ok = true;
      const sl = (o, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) ok = false; return; }
        let a = (lo - o) / d, b = (hi - o) / d; if (a > b) { const t = a; a = b; b = t; }
        if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) ok = false;
      };
      sl(ax, dx, c.x0, c.x1); if (ok) sl(ay, dy, c.y0, c.y1); if (ok) sl(az, dz, c.z0, c.z1);
      if (ok && t0 < tmin) tmin = t0;
    }
    return tmin;
  };
})();

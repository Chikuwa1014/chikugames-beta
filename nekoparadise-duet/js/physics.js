// ローポリ猫パラダイス β0.1.0 — 当たり判定と猫の動き（見た目とは分けた単純な箱・斜面・円盤）
// Babylon.js に依存しない純粋な JS。node でもテストできる。
(function (root) {
  var NP = root.NP = root.NP || {};

  var CFG = NP.CFG = {
    R: 0.17,          // 猫の当たり半径 (m)
    H: 0.32,          // 猫の高さ (m)
    STEP: 0.28,       // 自動でまたげる段差
    SNAP: 0.34,       // 下り坂・段差で地面に吸い付く距離
    G: 22,            // 重力
    JUMP_V: 7.0,      // ジャンプ初速（最高 約1.1m）
    JUMP_CUT: 0.5,    // ボタンを早く離したときの減速
    WALK: 2.1,
    RUN: 4.8,
    ACC_GROUND: 22,
    ACC_AIR: 7,
    CLIMB_V: 1.9,
    COYOTE: 0.12,
    BUFFER: 0.13,
    EDGE: 0.08,       // 足場の端に乗れるはみ出し
    WATER_Y: -0.7,    // これより下に落ちたら海
    MAX_FALL: -24,
    STEP_DT: 1 / 60
  };

  // ---- 当たり判定の形 ----
  // box : {k:'box', x0,y0,z0,x1,y1,z1, climb}
  // ramp: {k:'ramp', ..., axis:'x'|'z', dir:+1|-1}  dir の向きに y0→y1 へ上がる。斜面の下は中身が詰まったくさび
  // disk: {k:'disk', cx,cz,r,y0,y1}  島の土台
  function topAt(c, x, z, m) {
    if (c.k === 'disk') {
      var dx = x - c.cx, dz = z - c.cz, rr = c.r + m;
      return (dx * dx + dz * dz <= rr * rr) ? c.y1 : null;
    }
    if (x < c.x0 - m || x > c.x1 + m || z < c.z0 - m || z > c.z1 + m) return null;
    if (c.k === 'box') return c.y1;
    return rampHeight(c, x, z);
  }

  function rampHeight(c, x, z) {
    var t;
    if (c.axis === 'x') t = (x - c.x0) / (c.x1 - c.x0);
    else t = (z - c.z0) / (c.z1 - c.z0);
    t = Math.max(0, Math.min(1, t));
    if (c.dir < 0) t = 1 - t;
    return c.y0 + t * (c.y1 - c.y0);
  }

  function World(colliders) {
    this.cs = colliders;
  }

  // feet+step より低い面のうち一番高いもの
  World.prototype.groundAt = function (x, z, feet, step) {
    var best = -Infinity, lim = feet + step, cs = this.cs;
    for (var i = 0; i < cs.length; i++) {
      var h = topAt(cs[i], x, z, CFG.EDGE);
      if (h !== null && h <= lim + 1e-6 && h > best) best = h;
    }
    return best;
  };

  // 横方向の押し戻し。触れた面を contacts に入れる
  World.prototype.resolve = function (p, feet, contacts) {
    var R = CFG.R, cs = this.cs;
    for (var iter = 0; iter < 2; iter++) {
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (c.k === 'disk') {
          if (feet < c.y1 - CFG.STEP && feet + CFG.H > c.y0) {
            var dx = p.x - c.cx, dz = p.z - c.cz, d = Math.sqrt(dx * dx + dz * dz);
            if (d < c.r + R && d > 1e-6) {
              p.x = c.cx + dx / d * (c.r + R); p.z = c.cz + dz / d * (c.r + R);
            }
          }
          continue;
        }
        if (c.y0 >= feet + CFG.H) continue;
        var top;
        if (c.k === 'box') top = c.y1;
        else top = rampHeight(c, clamp(p.x, c.x0, c.x1), clamp(p.z, c.z0, c.z1));
        if (top <= feet + CFG.STEP) continue;
        var qx = clamp(p.x, c.x0, c.x1), qz = clamp(p.z, c.z0, c.z1);
        var ex = p.x - qx, ez = p.z - qz, dd = ex * ex + ez * ez;
        if (dd >= R * R) continue;
        var nx, nz;
        if (dd > 1e-10) {
          var dl = Math.sqrt(dd); nx = ex / dl; nz = ez / dl;
          p.x = qx + nx * R; p.z = qz + nz * R;
        } else {
          // 中に入りこんだ：一番浅い向きへ出す
          var pen = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z];
          var k = 0; for (var j = 1; j < 4; j++) if (pen[j] < pen[k]) k = j;
          nx = k === 0 ? -1 : k === 1 ? 1 : 0; nz = k === 2 ? -1 : k === 3 ? 1 : 0;
          if (k === 0) p.x = c.x0 - R; else if (k === 1) p.x = c.x1 + R;
          else if (k === 2) p.z = c.z0 - R; else p.z = c.z1 + R;
        }
        if (contacts && iter === 0) contacts.push({ c: c, nx: nx, nz: nz });
      }
    }
  };

  // 上昇中に天井へ頭をぶつけたら、その天井の下面を返す
  World.prototype.ceiling = function (x, z, headFrom, headTo) {
    var cs = this.cs, m = -CFG.R * 0.4, hit = Infinity;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.k === 'disk') continue;
      if (x < c.x0 - m || x > c.x1 + m || z < c.z0 - m || z > c.z1 + m) continue;
      if (c.y0 >= headFrom - 0.01 && c.y0 < headTo && c.y0 < hit) hit = c.y0;
    }
    return hit;
  };

  // カメラ用：線分と箱の交差（一番近い t、0..1）
  World.prototype.raycast = function (o, d, maxT) {
    var best = maxT, cs = this.cs;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.k !== 'box' || c.noCam) continue;
      var t0 = 0, t1 = best, ok = true;
      var mins = [c.x0, c.y0, c.z0], maxs = [c.x1, c.y1, c.z1], os = [o.x, o.y, o.z], ds = [d.x, d.y, d.z];
      for (var a = 0; a < 3 && ok; a++) {
        if (Math.abs(ds[a]) < 1e-9) { if (os[a] < mins[a] || os[a] > maxs[a]) ok = false; continue; }
        var ta = (mins[a] - os[a]) / ds[a], tb = (maxs[a] - os[a]) / ds[a];
        if (ta > tb) { var s = ta; ta = tb; tb = s; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        if (t0 > t1) ok = false;
      }
      if (ok && t0 > 0 && t0 < best) best = t0;
    }
    return best;
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ---- 猫の操作 ----
  function Cat(world, spawn) {
    this.w = world;
    this.spawn = spawn;
    this.reset(spawn);
    this.events = [];
  }

  Cat.prototype.reset = function (s) {
    this.x = s.x; this.z = s.z; this.feet = s.y; this.yaw = s.yaw || 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.grounded = true; this.mode = 'move';
    this.coyote = 0; this.buffer = 0; this.cut = false;
    this.climb = null; this.grabCool = 0;
    this.safe = { x: s.x, z: s.z, y: s.y, yaw: s.yaw || 0 };
    this.safeT = 0; this.airT = 0; this.peak = s.y;
  };

  // input: {mx, mz (ワールドの向き, 長さ0..1), run, jumpPressed, jumpHeld}
  Cat.prototype.step = function (dt, inp) {
    var C = CFG;
    if (inp.jumpPressed) this.buffer = C.BUFFER;
    this.buffer = Math.max(0, this.buffer - dt);
    this.grabCool = Math.max(0, this.grabCool - dt);
    if (this.mode === 'climb') { this.stepClimb(dt, inp); return; }

    var mag = Math.min(1, Math.sqrt(inp.mx * inp.mx + inp.mz * inp.mz));
    var tx = 0, tz = 0;
    if (mag > 0.05) {
      var sp = inp.run ? C.RUN : C.WALK * Math.min(1, mag / 0.8);
      tx = inp.mx / mag * sp; tz = inp.mz / mag * sp;
    }
    var k = Math.min(1, (this.grounded ? C.ACC_GROUND : C.ACC_AIR) * dt);
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;

    // ジャンプ
    if (this.buffer > 0 && (this.grounded || this.coyote > 0)) {
      this.vy = C.JUMP_V; this.grounded = false; this.coyote = 0; this.buffer = 0; this.cut = false;
      this.events.push({ t: 'jump' });
    }
    if (!inp.jumpHeld && this.vy > 0 && !this.cut && !this.grounded) { this.vy *= C.JUMP_CUT; this.cut = true; }

    // 横移動と押し戻し
    var p = { x: this.x + this.vx * dt, z: this.z + this.vz * dt };
    var contacts = [];
    this.w.resolve(p, this.feet, contacts);
    // ぶつかった向きの速度を消す
    for (var i = 0; i < contacts.length; i++) {
      var ct = contacts[i], vn = this.vx * ct.nx + this.vz * ct.nz;
      if (vn < 0) { this.vx -= vn * ct.nx; this.vz -= vn * ct.nz; }
    }
    this.x = p.x; this.z = p.z;

    // 登れる面にしがみつく（空中で、その面へ向かって入力しているとき）
    if (!this.grounded && this.grabCool <= 0 && mag > 0.2) {
      for (var k = 0; k < contacts.length; k++) {
        var cc = contacts[k];
        if (!cc.c.climb) continue;
        var into = -(inp.mx * cc.nx + inp.mz * cc.nz) / mag;
        if (into > 0.45 && this.feet < cc.c.y1 - 0.12 && this.feet > cc.c.y0 - 0.05) {
          this.startClimb(cc); return;
        }
      }
    }

    // 縦
    if (this.grounded) {
      var g = this.w.groundAt(this.x, this.z, this.feet, C.STEP);
      if (g >= this.feet - C.SNAP) { this.feet = g; this.vy = 0; }
      else { this.grounded = false; this.coyote = C.COYOTE; this.peak = this.feet; }
    }
    if (!this.grounded) {
      this.coyote = Math.max(0, this.coyote - dt);
      this.vy = Math.max(C.MAX_FALL, this.vy - C.G * dt);
      var nf = this.feet + this.vy * dt;
      if (this.vy > 0) {
        var ceil = this.w.ceiling(this.x, this.z, this.feet + C.H, nf + C.H);
        if (ceil < Infinity) { nf = ceil - C.H - 0.001; this.vy = 0; }
        this.feet = nf;
      } else {
        var g2 = this.w.groundAt(this.x, this.z, this.feet, C.STEP);
        if (nf <= g2) {
          var drop = this.peak - g2;
          this.feet = g2; this.vy = 0; this.grounded = true; this.cut = false;
          this.events.push({ t: 'land', drop: drop });
        } else this.feet = nf;
      }
      if (this.feet > this.peak) this.peak = this.feet;
    }

    // 向き
    var hs = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
    if (hs > 0.25 && mag > 0.05) this.yaw = turnTo(this.yaw, Math.atan2(this.vx, this.vz), dt * 12);

    // 海に落ちたら少し前の地面へ
    if (this.feet < C.WATER_Y) { this.respawn(); return; }

    // 安全な場所を覚える（足場の端から離れているときだけ）
    this.safeT -= dt;
    if (this.grounded && this.safeT <= 0) {
      this.safeT = 0.25;
      var ok = true, o = 0.45, pts = [[o, 0], [-o, 0], [0, o], [0, -o]];
      for (var q = 0; q < 4 && ok; q++) {
        if (this.w.groundAt(this.x + pts[q][0], this.z + pts[q][1], this.feet, C.STEP) < this.feet - 0.4) ok = false;
      }
      if (ok) this.safe = { x: this.x, z: this.z, y: this.feet, yaw: this.yaw };
    }
  };

  Cat.prototype.startClimb = function (ct) {
    var c = ct.c;
    this.mode = 'climb';
    this.climb = { c: c, nx: ct.nx, nz: ct.nz };
    this.vx = this.vz = 0; this.vy = 0; this.grounded = false;
    // 面にそろえる
    if (ct.nx > 0.5) this.x = c.x1 + CFG.R; else if (ct.nx < -0.5) this.x = c.x0 - CFG.R;
    if (ct.nz > 0.5) this.z = c.z1 + CFG.R; else if (ct.nz < -0.5) this.z = c.z0 - CFG.R;
    this.yaw = Math.atan2(-ct.nx, -ct.nz);
    this.events.push({ t: 'grab' });
  };

  Cat.prototype.stepClimb = function (dt, inp) {
    var C = CFG, cl = this.climb, c = cl.c;
    var mag = Math.min(1, Math.sqrt(inp.mx * inp.mx + inp.mz * inp.mz));
    var into = mag > 0.15 ? -(inp.mx * cl.nx + inp.mz * cl.nz) / mag : 0;
    var v = 0;
    if (mag > 0.15 && into < -0.5) {
      // 後ろへ倒すと手をはなす
      this.mode = 'move'; this.climb = null; this.grabCool = 0.35;
      this.vx = cl.nx * 1.6; this.vz = cl.nz * 1.6; this.vy = 0.5; this.peak = this.feet;
      this.events.push({ t: 'release' });
      return;
    }
    if ((mag > 0.15 && into > -0.5) || inp.jumpHeld) v = C.CLIMB_V * (inp.run ? 1.25 : 1);
    this.vy = v;
    this.feet += v * dt;
    if (this.feet >= c.y1 - 0.02) {
      // 上に乗り上げる
      var depth = Math.abs(cl.nx) > 0.5 ? (c.x1 - c.x0) : (c.z1 - c.z0);
      var inward = C.R + Math.min(0.3, depth * 0.5);
      var tx = this.x - cl.nx * inward, tz = this.z - cl.nz * inward;
      var g = this.w.groundAt(tx, tz, c.y1, C.STEP);
      this.x = tx; this.z = tz; this.feet = Math.max(g, c.y1);
      this.mode = 'move'; this.climb = null; this.grounded = true; this.vy = 0;
      this.vx = -cl.nx * 0.8; this.vz = -cl.nz * 0.8;
      this.events.push({ t: 'mantle' });
    }
  };

  Cat.prototype.respawn = function () {
    var s = this.safe;
    this.reset(s);
    this.safe = s;
    this.events.push({ t: 'respawn' });
  };

  function turnTo(a, b, k) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * Math.min(1, k);
  }

  NP.World = World;
  NP.Cat = Cat;
  NP.topAt = topAt;
  NP.rampHeight = rampHeight;
  NP.turnTo = turnTo;
})(typeof window !== 'undefined' ? window : globalThis);

/* ちくわくん（スケボーに乗って投げる）。胴・手・くつ・板は assets/hero.glb、腕と脚はゴムホースのようにここで毎回つなぐ */
import * as THREE from 'three';
import { BEND, blob, glowSprite } from './gl.js';
import { M } from './assets.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = t => t * t * (3 - 2 * t);
const DOWN = V(0, -1, 0);

/** 曲がる管（肩→手、腰→足） */
class Limb {
  constructor(r0, r1, mat, seg = 12, rad = 10) {
    this.r0 = r0; this.r1 = r1; this.seg = seg; this.rad = rad; const n = (seg + 1) * (rad + 1), g = new THREE.BufferGeometry(), ix = [];
    this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3));
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.end = V(0, -1, 0);
  }
  /** a→b、m：ひじ・ひざを引っぱる点 */
  set(a, m, b) {
    const T = V(0, 0, 0), N = V(0, 0, 0), B = V(0, 0, 0), P = V(0, 0, 0), up = Math.abs(b.x - a.x) > 0.6 * a.distanceTo(b) ? V(0, 0, 1) : V(1, 0, 0);
    for (let i = 0; i <= this.seg; i++) {
      const t = i / this.seg, u = 1 - t; P.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(m, 2 * u * t).addScaledVector(b, t * t); T.set(0, 0, 0).addScaledVector(a, -2 * u).addScaledVector(m, 2 * u - 2 * t).addScaledVector(b, 2 * t).normalize();
      B.crossVectors(T, up).normalize(); N.crossVectors(B, T); const r = lerp(this.r0, this.r1, t);
      for (let j = 0; j <= this.rad; j++) { const w = j / this.rad * 6.28319, c = Math.cos(w), s = Math.sin(w), k = (i * (this.rad + 1) + j) * 3, x = N.x * c + B.x * s, y = N.y * c + B.y * s, z = N.z * c + B.z * s; this.p[k] = P.x + x * r; this.p[k + 1] = P.y + y * r; this.p[k + 2] = P.z + z * r; this.n[k] = x; this.n[k + 1] = y; this.n[k + 2] = z; }
    }
    this.end.copy(T); this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}

/** かごの両わきの吹き流し（鎖のようにつないだ点を、風で後ろへ流す） */
class Streamer {
  constructor(mat, w = 0.13, n = 9, len = 0.17) { this.w = w; this.N = n; this.len = len; this.q = Array.from({ length: n }, () => V(0, 0, 0)); this.o = this.q.map(v => v.clone()); const g = new THREE.BufferGeometry(), ix = []; this.p = new Float32Array(n * 6); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.first = true; }
  step(at, dt, wind, t, s) {
    if (this.first || this.q[0].distanceTo(at) > 2) { this.q.forEach((v, i) => { v.copy(at); v.z += i * this.len; }); this.o.forEach((v, i) => v.copy(this.q[i])); this.first = false; }
    const f = Math.min(dt, 0.033);
    for (let i = 1; i < this.N; i++) { const q = this.q[i], o = this.o[i], x = q.x, y = q.y, z = q.z, k = i / this.N; q.x += (q.x - o.x) * 0.9 + (Math.sin(t * 13 - i * 0.9 + s) * 7 * k + s * 1.5) * f * f * 6; q.y += (q.y - o.y) * 0.9 + (-7 + Math.sin(t * 17 - i * 1.1 + s * 2) * 14 * k) * f * f * 4; q.z += (q.z - o.z) * 0.9 + wind * f * f * 6; o.set(x, y, z); }
    this.q[0].copy(at); const d = V(0, 0, 0); for (let r = 0; r < 4; r++) for (let i = 1; i < this.N; i++) { d.subVectors(this.q[i], this.q[i - 1]); const l = d.length() || 1; d.multiplyScalar((l - this.len) / l * (i === 1 ? 1 : 0.5)); this.q[i].sub(d); if (i > 1) this.q[i - 1].add(d); }
    this.q[0].copy(at); for (let i = 0; i < this.N; i++) { const q = this.q[i], w = this.w * (1 - i / this.N * 0.55) * 0.5, a = Math.sin(t * 9 - i * 0.7 + s) * 0.6 + 0.4; this.p.set([q.x - Math.sin(a) * w, q.y + Math.cos(a) * w, q.z, q.x + Math.sin(a) * w, q.y - Math.cos(a) * w, q.z], i * 6); }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

export function makeHero(root) {
  const g = new THREE.Group(); root.add(g);   // 場所（横・高さ）
  const turn = new THREE.Group(); g.add(turn);
  const src = M.body.mat, own = {};
  const tinted = k => { const m = src.clone(); m.onBeforeCompile = s => { s.uniforms.uBend = BEND; }; own[k] = m; return m; };
  const mesh = (n, mat = src) => { const m = new THREE.Mesh(M[n].geo, mat); m.castShadow = true; return m; };
  const mBody = tinted('body'), mDeck = tinted('deck'), mWheel = tinted('wheel'), mLens = tinted('lens');
  /* 板 */
  const board = new THREE.Group(); turn.add(board); const tilt = new THREE.Group(); board.add(tilt);
  const deck = mesh('deck', mDeck); tilt.add(deck); const wheels = []; for (const x of [-0.27, 0.27]) for (const z of [-0.66, 0.66]) { const w = mesh('wheel', mWheel); w.position.set(x, -0.155, z); tilt.add(w); wheels.push(w); }
  const edgeM = new THREE.MeshBasicMaterial({ color: 0xffffff }); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 1.25, 4, 8), edgeM); e.rotation.x = Math.PI / 2; e.position.set(s * 0.29, -0.05, 0); tilt.add(e); }
  const under = glowSprite('#fff', 2.4, 0.28); under.position.y = -0.2; tilt.add(under);
  /* 胴 */
  const body = new THREE.Group(); turn.add(body); const skin = mesh('body', mBody), bas = mesh('basket'), sh = mesh('shades'), le = mesh('shades_lens', mLens); body.add(skin, bas, sh, le);
  const acc = {}; for (const k of ['hachi', 'flower', 'crown', 'antenna']) { acc[k] = mesh('acc_' + k); acc[k].visible = false; body.add(acc[k]); }
  /* 手足 */
  const limbM = new THREE.MeshStandardMaterial({ color: 0xf6e2ba, roughness: 0.75 });
  const arms = [new Limb(0.072, 0.06, limbM), new Limb(0.072, 0.06, limbM)], legs = [new Limb(0.085, 0.07, limbM), new Limb(0.085, 0.07, limbM)];
  const hands = [mesh('hand_l'), mesh('hand_r')], shoes = [mesh('shoe'), mesh('shoe')]; for (const l of [...arms, ...legs]) turn.add(l.mesh); turn.add(...hands, ...shoes);
  /* 吹き流し */
  const ribM = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.9 }); const rib = [new Streamer(ribM), new Streamer(ribM)]; rib.forEach(r => root.add(r.mesh));
  const light = new THREE.PointLight(0xffffff, 7, 6.5, 1.6); light.position.set(0, 1.0, 1.5); g.add(light);
  const shadow = blob(1.5, 2.6); root.add(shadow);

  const A = { hand: [V(-0.8, 0.9, 0.1), V(0.8, 0.9, 0.1)], foot: [V(0.1, 0.45, -0.42), V(-0.1, 0.45, 0.42)], sq: 0, sv: 0, flip: 0, arm: 1, thr: 9, prevPh: 0, crouch: 0, lean: 0, pop: 0, t: 0, y: 0.72 };
  const col = new THREE.Color(), tmp = V(0, 0, 0), q = new THREE.Quaternion(), eu = new THREE.Euler();
  let SK = {};

  return {
    g, turn, body, A,
    /** 投げた瞬間（腕を左右交互に使う） */
    throwNow() { A.arm = 1 - A.arm; A.thr = 0; },
    land(v) { A.sv -= v; }, 
    skin(k) { SK = k; const dk = k.id === 'classic' ? 0xffffff : new THREE.Color(k.board).lerp(new THREE.Color(k.wheel), 0.45).multiplyScalar(1.6); mBody.color.set(k.tint); if (k.id === 'gold') { mBody.metalness = 0.75; mBody.roughness = 0.45; } else { mBody.metalness = src.metalness; mBody.roughness = src.roughness; } mBody.emissive.set(k.id === 'uchu' ? 0x5a3cff : k.id === 'neon' ? 0x1a90c0 : k.id === 'koori' ? 0x4a90d0 : k.id === 'gold' ? 0x6a4000 : 0xffffff); mBody.emissiveMap = ['uchu', 'neon', 'koori', 'gold'].includes(k.id) ? null : src.emissiveMap; mBody.emissiveIntensity = mBody.emissiveMap ? 1 : 0.35; mBody.needsUpdate = true; mDeck.color.set(dk); mWheel.color.set(k.wheel); limbM.color.set(0xf6e2ba).multiply(new THREE.Color(k.tint)); for (const a in acc) acc[a].visible = a === k.acc; },
    snap() { rib.forEach(r => r.first = true); },
    /** s：{ dt, t, x, ph, spin, grind(0|1|2), grindRot, lean, recoil, air, tricks, spd, rank色, fever, iv:投げる間隔, pose:'ride'|'show'|'win'|'lose' } */
    update(s) {
      const dt = s.dt; A.t += dt; col.copy(s.col); A.thr += dt;
      /* 着地・ジャンプでのびちぢみ（ばね） */
      if (A.prevPh > 0.25 && s.ph <= 0.05) A.sv -= 5.5; if (s.ph > 0.05 && A.prevPh <= 0.05 && !s.ramp) A.sv += 3; A.prevPh = s.ph;
      A.sv += (-A.sq * 190 - A.sv * 15) * Math.min(dt, 0.033); A.sq = clamp(A.sq + A.sv * Math.min(dt, 0.033), -0.35, 0.3);
      const air = s.air ? 1 : 0, e = Math.min(1, dt * 11), show = s.pose !== 'ride';
      A.lean += ((show ? 0 : s.lean) - A.lean) * e; A.crouch += ((s.grind ? 0.5 : air ? (s.tricks ? 0.9 : 0.55) : 0.16 + 0.07 * Math.sin(A.t * 7) + Math.abs(A.lean) * 0.35 + s.fast * 0.16) - A.crouch) * e;
      g.position.set(s.x, s.ph, 0); turn.rotation.set(0, s.spin + s.grindRot, 0);
      /* 板：技のときは縦に 1 回転、地面では傾きとガタつき */
      const flip = s.flip; tilt.rotation.z = flip - A.lean * 0.34; tilt.rotation.x = (air && !s.tricks ? -0.28 * Math.sin(Math.min(1, s.airK) * 3.14159) : 0) + s.ramp * -0.32 + (s.grind === 1 ? 0.05 * Math.sin(A.t * 40) : 0);
      board.position.y = 0.27 + (s.ph > 0.05 ? 0 : 0.012 * Math.sin(A.t * 47)) - (Math.abs(Math.sin(flip / 2)) * 0.28); board.rotation.y = -A.lean * 0.25;
      wheels.forEach(w => w.rotation.x -= dt * s.spd * 1.4);
      /* 胴 */
      const cr = A.crouch, hy = 0.76 - cr * 0.24 + A.sq * 0.6 + (flip && air ? 0.16 : 0), tw = show ? 0 : 0.2 + (A.arm ? 1 : -1) * Math.max(0, 1 - A.thr * 5) * 0.4;
      body.position.set(A.lean * 0.12, hy, 0.02); body.rotation.set(-0.1 - cr * 0.22 - s.fast * 0.1 + (show ? 0.14 : 0) - s.ramp * 0.1, -tw * (show ? 0 : 1), -A.lean * 0.42 + Math.sin(A.t * 7) * 0.018);
      const st = 1 + A.sq; body.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
      /* 足：板の上。板が回るあいだは板からはなれて縮める */
      const off = air && flip ? 0.22 + 0.1 * Math.abs(Math.sin(flip / 2)) : 0;
      for (let i = 0; i < 2; i++) {
        const f = i ? 1 : -1, F = A.foot[i]; tmp.set(-A.lean * 0.05 - f * 0.12, 0.17 + off, f * 0.4); tmp.applyEuler(eu.set(off ? 0 : tilt.rotation.x, 0, off ? 0 : tilt.rotation.z)); tmp.y += 0.27 + (off ? 0 : board.position.y - 0.27); F.lerp(tmp, off ? e * 1.6 > 1 ? 1 : e * 1.6 : 1);
        const hip = V(-f * 0.17, 0.05, f * 0.1).applyEuler(body.rotation).add(body.position), knee = V(-f * (0.3 + cr * 0.25), (hip.y + F.y) / 2 + 0.06, (hip.z + F.z) / 2 + f * 0.18); if (show && s.pose !== 'show') knee.x *= 0.7;
        legs[i].set(hip, knee, F); shoes[i].position.copy(F); shoes[i].rotation.set(off ? 0.25 * f : tilt.rotation.x, 0.95 + (i ? 0.25 : -0.3), off ? 0 : tilt.rotation.z);
      }
      /* 手：投げる腕は、振りかぶり→ふり切り。もう片方はバランスを取る */
      const thr = A.thr, act = A.arm, rest = Math.sin(A.t * 7 + 1) * 0.05;
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1, T = V(sd * (0.74 + cr * 0.12), hy + 0.42 + rest + Math.abs(A.lean) * 0.2 - sd * A.lean * 0.35, 0.12); let k = e * 1.4;
        if (s.pose === 'show') { if (i) T.set(0.62, hy + 1.02 + Math.sin(A.t * 6) * 0.05, -0.34); else T.set(-0.6, hy + 0.22, -0.18); }
        else if (s.pose === 'win') T.set(sd * 0.56, hy + 1.35 + Math.sin(A.t * 14 + i * 3) * 0.12, -0.15);
        else if (s.pose === 'lose') T.set(sd * 0.5, hy - 0.05, -0.3);
        else if (s.grind) T.set(sd * 1.0, hy + 0.55 + sd * Math.sin(A.t * 11) * 0.16, 0);
        else if (air) { if (s.tricks) T.set(sd * 0.92, hy + 0.95, 0.05); else if (i) T.set(0.42, hy - 0.22, -0.2); else T.set(-0.85, hy + 1.1, 0.2); }
        else if (i === act && thr < 0.24) { const u = thr / 0.24; T.set(sd * (0.5 - 0.3 * ss(u)), hy + 1.25 - 0.95 * u * u, -0.55 - 0.55 * Math.sin(u * 2.4)); k = 0.75; }
        else if (i !== act && s.iv - thr < 0.2) { T.set(sd * 0.62, hy + 1.12, 0.62); k = 0.3; }   // つぎに投げる腕
        A.hand[i].lerp(T, Math.min(1, k));
        const sho = V(sd * 0.31, 0.56, 0).multiply(body.scale).applyEuler(body.rotation).add(body.position), h = A.hand[i], mid = V((sho.x + h.x) / 2 + sd * 0.22, (sho.y + h.y) / 2 - 0.16, (sho.z + h.z) / 2 + 0.12);
        arms[i].set(sho, mid, h); hands[i].position.copy(h); q.setFromUnitVectors(DOWN, arms[i].end); hands[i].quaternion.slerp(q, 0.6);
      }
      /* 色 */
      edgeM.color.copy(col).multiplyScalar(2.4); under.material.color.copy(col); light.color.copy(col); light.intensity = 3.5 + s.pulse * 7; mLens.emissive.copy(col); mLens.emissiveMap = null; mLens.emissiveIntensity = 0.75 + s.pulse * 1.5; ribM.color.copy(col); ribM.emissive.copy(col);
      if (SK.rainbow) { mBody.color.setHSL((s.t * 0.4) % 1, 0.65, 0.72); mWheel.color.setHSL((s.t * 0.9) % 1, 1, 0.6); limbM.color.copy(mBody.color); }
      shadow.position.set(s.x, 0.02, 0); shadow.rotation.y = turn.rotation.y; shadow.scale.set(1.5 * (1 - Math.min(0.6, s.ph * 0.2)), 1, 2.6 * (1 - Math.min(0.6, s.ph * 0.2)));
      /* 吹き流しは、かごのふちに結ぶ（世界の座標で動かす） */
      g.updateMatrixWorld(true); const wd = 14 + s.spd * 1.3; rib.forEach((r, i) => { const sd = i ? 1 : -1; tmp.set(sd * 0.42, 1.12, 0.62); body.localToWorld(tmp); r.step(tmp, dt, wd, A.t, sd); });
    },
  };
}

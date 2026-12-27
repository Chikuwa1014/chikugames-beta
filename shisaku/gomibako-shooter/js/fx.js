/* 光の粒・けむり・衝撃の輪・ゴミの尾・飛び散るゴミ */
import * as THREE from 'three';
import { BEND, TIME, glowTex, canvasTex, flatPlane } from './gl.js';
import { M } from './assets.js';

const TRASH = ['t_paper', 't_can', 't_pet', 't_banana', 't_milk', 't_cup'];
export const TRASH_N = TRASH.length;
const _c = new THREE.Color(), rnd = (a, b) => a + Math.random() * (b - a);

export function makeFx(root) {
  /* ---- 光の粒と、けむり（1 粒 = 1 枚の板。速い粒は進む向きにのびる） ---- */
  const PMAX = 1400, SMAX = 160, qg = new THREE.PlaneGeometry(1, 1);
  const puffTex = canvasTex(128, 128, g => { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = Math.random() * 30, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 16 + Math.random() * 18, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } });
  function sys(max, add) {
    const g = new THREE.InstancedBufferGeometry(); g.index = qg.index; g.attributes.position = qg.attributes.position; g.attributes.uv = qg.attributes.uv;
    const at = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, A = at('iP'), B = at('iV'), D = at('iC');
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: add ? glowTex : puffTex }, uBend: BEND }, vertexShader: `#include <common>
      attribute vec4 iP, iV, iC; varying vec2 vU; varying vec4 vC; void main() { vU = uv; vC = iC; vec4 m = modelViewMatrix * vec4(iP.xyz, 1.0); vec3 v = mat3(modelViewMatrix) * iV.xyz; float l = length(v);
      ${add ? 'if (l > 1.5) { vec3 d = v / l, s = normalize(cross(d, m.xyz)); m.xyz += d * position.y * (iP.w + l * 0.05) + s * position.x * iP.w * 0.6; } else m.xy += position.xy * iP.w;' : 'float c = cos(iV.w), s = sin(iV.w); m.xy += mat2(c, -s, s, c) * position.xy * iP.w;'}
      m.xyz = bendV(m.xyz); gl_Position = projectionMatrix * m; }`, fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec4 vC; void main() { ${add ? 'gl_FragColor = vec4(vC.rgb * vC.a * texture2D(map, vU).a, 1.0);' : 'gl_FragColor = vec4(vC.rgb, vC.a * texture2D(map, vU).a);'} }` }));
    m.frustumCulled = false; m.renderOrder = add ? 9 : 8; root.add(m); return { g, A, B, D, L: [] };
  }
  const SP = sys(PMAX, true), SM = sys(SMAX, false), P = SP.L, K = SM.L;
  function spark(x, y, z, vx, vy, vz, life, col, grav = -14, size = 0.2) {
    if (P.length >= PMAX) P.shift(); _c.set(col); P.push({ x, y, z, vx, vy, vz, life, max: life, r: _c.r, g: _c.g, b: _c.b, grav, s: size });
  }
  function puff(x, y, z, o = {}) {
    if (K.length >= SMAX) K.shift(); _c.set(o.c || '#cfc8e0'); const l = o.life || rnd(0.5, 0.9);
    K.push({ x, y, z, vx: o.vx ?? rnd(-1, 1), vy: o.vy ?? rnd(0.3, 1.2), vz: o.vz ?? rnd(-0.5, 1), life: l, max: l, r: _c.r, g: _c.g, b: _c.b, s: o.s || 0.5, gr: o.gr ?? 1.8, a: o.a ?? 0.35, rot: Math.random() * 6, vr: rnd(-1.5, 1.5) });
  }
  /* ---- 広がる輪 ---- */
  const ringTex = canvasTex(256, 256, g => { const r = g.createRadialGradient(128, 128, 60, 128, 128, 127); [[0, 0], [0.55, 0.06], [0.86, 0.5], [0.94, 1], [1, 0]].forEach(([p, a]) => r.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
  const rings = [], pool = [];
  function ring(x, h, z, col, r0 = 0.6, grow = 7, life = 0.45, up) {
    const m = pool.pop() || new THREE.Mesh(flatPlane, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.material.color.set(col).multiplyScalar(1.8); m.position.set(x, h, z); m.rotation.set(up ? Math.PI / 2 : 0, 0, up === 2 ? Math.PI / 2 : 0); m.renderOrder = 8; root.add(m); rings.push({ m, r: r0, grow, life, max: life, c: m.material.color.clone() });
  }
  /* ---- ゴミの尾（平たい帯） ---- */
  const TB = 70, TN = 9, tg = new THREE.BufferGeometry(), tp = new Float32Array(TB * TN * 2 * 3), tc = new Float32Array(TB * TN * 2 * 3); { const ix = []; for (let b = 0; b < TB; b++) for (let k = 0; k < TN - 1; k++) { const a = (b * TN + k) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setIndex(ix); }
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3).setUsage(THREE.DynamicDrawUsage));
  const trails = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); trails.frustumCulled = false; trails.renderOrder = 7; root.add(trails);
  /* ---- 弾道のガイド線（点線が前へ流れる。明るい街でも見えるように、暗いふちを付ける） ---- */
  const GL = 6, GN = 64, gg = new THREE.BufferGeometry(), gp = new Float32Array(GL * GN * 6), gu = new Float32Array(GL * GN * 6); { const ix = []; for (let b = 0; b < GL; b++) for (let k = 0; k < GN - 1; k++) { const a = (b * GN + k) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } gg.setIndex(ix); }
  gg.setAttribute('position', new THREE.BufferAttribute(gp, 3).setUsage(THREE.DynamicDrawUsage)); gg.setAttribute('gu', new THREE.BufferAttribute(gu, 3).setUsage(THREE.DynamicDrawUsage));   // gu：横の位置（−1〜1）・長さ・当たるなら 1
  const guide = new THREE.Mesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uBend: BEND, time: TIME, col: { value: new THREE.Color('#4fe6ff') }, hit: { value: new THREE.Color('#ffe14a') } }, vertexShader: `#include <common>
    attribute vec3 gu; varying vec3 vG; varying float vZ; void main() { vG = gu; vec4 m = modelViewMatrix * vec4(position, 1.0); vZ = -m.z; m.xyz = bendV(m.xyz); gl_Position = projectionMatrix * m; }`, fragmentShader: `uniform float time; uniform vec3 col, hit; varying vec3 vG; varying float vZ;
    void main() { float x = abs(vG.x), d = fract(vG.y * 0.62 - time * 1.6), on = smoothstep(0.0, 0.08, d) * smoothstep(0.7, 0.62, d), core = smoothstep(0.62, 0.42, x);
      gl_FragColor = vec4(mix(vec3(0.02, 0.01, 0.06), mix(col, hit, vG.z) * 1.5, core), on * smoothstep(1.0, 0.86, x) * mix(0.7, 1.0, core) * mix(0.8, 1.0, vG.z) * smoothstep(0.0, 1.6, vG.y) * smoothstep(62.0, 46.0, vZ)); }` })); guide.frustumCulled = false; guide.renderOrder = 6; guide.visible = false; root.add(guide);
  /** paths：[{ p: [[x, 高さ, z], …], hit }]。null で消す */
  function setGuide(paths) {
    guide.visible = !!paths; if (!paths) return; const n = Math.min(GL, paths.length);
    for (let i = 0; i < n; i++) { const { p, hit } = paths[i]; let len = 0; for (let k = 0; k < GN; k++) { const q = p[Math.min(k, p.length - 1)]; if (k && k < p.length) len += Math.hypot(q[0] - p[k - 1][0], q[2] - p[k - 1][2]); const j = (i * GN + k) * 6, w = 0.1 + Math.max(0, -q[2]) * 0.005; gp.set([q[0] - w, q[1], q[2], q[0] + w, q[1], q[2]], j); gu.set([-1, len, hit ? 1 : 0, 1, len, hit ? 1 : 0], j); } }
    gg.setDrawRange(0, n * (GN - 1) * 6); gg.attributes.position.needsUpdate = gg.attributes.gu.needsUpdate = true;
  }
  /* ---- ゴミ（投げる分と飛び散る分をまとめて描く） ---- */
  const im = {}, cnt = {}, MAXT = 90, mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  for (const k of TRASH) { const m = new THREE.InstancedMesh(M[k].geo, M[k].mat, MAXT); m.frustumCulled = false; m.castShadow = true; m.count = 0; im[k] = m; cnt[k] = 0; root.add(m); }
  const put = (k, x, y, z, a, b, c, s) => { const n = TRASH[k]; if (cnt[n] >= MAXT) return; qt.setFromEuler(eu.set(a, b, c)); im[n].setMatrixAt(cnt[n]++, mt.compose(v3.set(x, y, z), qt, s3.setScalar(s))); };
  const bits = [];
  function scatter(x, y, z, n, sp = 6, s = 1.2) { for (let i = 0; i < n; i++) { if (bits.length > 110) bits.shift(); const a = Math.random() * 6.28, r = rnd(0.2, 1) * sp; bits.push({ k: Math.floor(Math.random() * TRASH_N), x, y, z, vx: Math.cos(a) * r * 0.7, vy: rnd(0.7, 1.5) * sp, vz: Math.sin(a) * r * 0.6 - sp * 0.3, a: Math.random() * 6, b: Math.random() * 6, wa: rnd(-14, 14), wb: rnd(-14, 14), s: s * rnd(0.7, 1.2), life: rnd(0.9, 1.5) }); } }
  /* ---- 飛んでいく物（倒したゴミ箱・ふた） ---- */
  const deb = [];
  const throwObj = (o, v, w, life = 1.3, done) => deb.push({ o, v, w, life, done, s: o.scale.x });

  return {
    P, guide, setGuide, spark, puff, ring, scatter, throwObj, put,
    clear() { P.length = K.length = bits.length = 0; deb.forEach(d => root.remove(d.o)); deb.length = 0; },
    /** 動かす。dz：道の流れ */
    update(dt, rdt, dz) {
      for (const p of P) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt + dz * 0.5; p.vy += p.grav * dt; p.vx *= 0.97; p.vz *= 0.97; p.life -= rdt; if (p.y < 0.05 && p.grav < 0) { p.y = 0.05; p.vy *= -0.4; } }
      for (let i = P.length - 1; i >= 0; i--) if (P[i].life <= 0) P.splice(i, 1);
      for (const p of K) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt + dz * 0.7; p.vx *= 0.96; p.vy *= 0.97; p.s += p.gr * dt; p.rot += p.vr * dt; p.life -= rdt; }
      for (let i = K.length - 1; i >= 0; i--) if (K[i].life <= 0) K.splice(i, 1);
      for (const r of rings) { r.life -= rdt; r.r += r.grow * rdt; r.m.scale.setScalar(r.r * 2); r.m.material.color.copy(r.c).multiplyScalar(Math.pow(Math.max(0, r.life / r.max), 1.4)); r.m.position.z += dz; }
      for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) { root.remove(rings[i].m); pool.push(rings[i].m); rings.splice(i, 1); }
      for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt + dz * 0.6; b.vy -= 19 * dt; b.a += b.wa * dt; b.b += b.wb * dt; b.life -= dt; if (b.y < 0.12 && b.vy < 0) { b.y = 0.12; b.vy *= -0.42; b.vx *= 0.7; b.wa *= 0.6; } }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
      for (const d of deb) { d.o.position.addScaledVector(d.v, dt); d.o.position.z += dz * 0.35; d.v.y -= 20 * dt; d.o.rotation.x += d.w.x * dt; d.o.rotation.y += d.w.y * dt; d.o.rotation.z += d.w.z * dt; d.life -= dt; if (d.o.position.y < 0.1 && d.v.y < 0) { d.v.y *= -0.4; d.w.multiplyScalar(0.7); puff(d.o.position.x, 0.2, d.o.position.z, { s: 0.7 }); } d.o.scale.setScalar(d.s * Math.min(1, Math.max(0.01, d.life * 4))); }
      for (let i = deb.length - 1; i >= 0; i--) if (deb[i].life <= 0) { root.remove(deb[i].o); deb[i].done && deb[i].done(); deb.splice(i, 1); }
    },
    /** 絵に写す。balls：投げたゴミ（b.tr に通った所が入る） */
    sync(balls, col) {
      let n = P.length; for (let i = 0; i < n; i++) { const p = P[i], k = Math.max(0, p.life / p.max), j = i * 4; SP.A.array.set([p.x, p.y, p.z, p.s * (0.6 + 0.4 * k)], j); SP.B.array.set([p.vx, p.vy, p.vz, 0], j); SP.D.array.set([p.r * 2.2, p.g * 2.2, p.b * 2.2, k], j); }
      SP.g.instanceCount = n; [SP.A, SP.B, SP.D].forEach(a => { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; });
      n = K.length; for (let i = 0; i < n; i++) { const p = K[i], k = Math.max(0, p.life / p.max), j = i * 4; SM.A.array.set([p.x, p.y, p.z, p.s], j); SM.B.array.set([0, 0, 0, p.rot], j); SM.D.array.set([p.r, p.g, p.b, p.a * k * Math.min(1, (1 - k) * 8)], j); }
      SM.g.instanceCount = n; [SM.A, SM.B, SM.D].forEach(a => { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; });
      for (const k of TRASH) cnt[k] = 0;
      for (const b of balls) if (b.vis) put(b.vk, b.vis.x, b.vis.y, b.vis.z, b.spin, b.spin * 0.7, b.spin * 0.3, b.vis.s);
      for (const b of bits) put(b.k, b.x, b.y, b.z, b.a, b.b, 0, b.s * Math.min(1, b.life * 4));
      for (const k of TRASH) { im[k].count = cnt[k]; im[k].instanceMatrix.needsUpdate = true; }
      const nb = Math.min(balls.length, TB); for (let i = 0; i < nb; i++) { const b = balls[i], t = b.tr || []; for (let k = 0; k < TN; k++) { const q = t[Math.min(k, t.length - 1)] || [0, -5, 0], a = 1 - k / (TN - 1), w = (b.vis ? b.vis.s : 1) * 0.16 * (0.25 + 0.75 * a), j = (i * TN + k) * 6; tp[j] = q[0] - w; tp[j + 3] = q[0] + w; tp[j + 1] = tp[j + 4] = q[1]; tp[j + 2] = tp[j + 5] = q[2]; const s = a * a * 0.85; for (const o of [0, 3]) { tc[j + o] = col.r * s; tc[j + o + 1] = col.g * s; tc[j + o + 2] = col.b * s; } } }
      tg.setDrawRange(0, nb * (TN - 1) * 6); tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true;
    },
  };
}

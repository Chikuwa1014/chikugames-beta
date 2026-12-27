/* ゴミ箱・アイテム・ギミック・障害物の見た目 */
import * as THREE from 'three';
import { SX, SZ, wx, wz, glowSprite, glowTex, blob, canvasTex, flatPlane, TIME } from './gl.js';
import { M } from './assets.js';

export const CAN_H = 1.75;
export const canR = c => c.r / 17, canTop = c => canR(c) * CAN_H;
const RIM = { n: '#22e6ff', big: '#4dff9a', gold: '#ffd23a', boss: '#ff3b3b' }, C = c => new THREE.Color(c), rnd = (a, b) => a + Math.random() * (b - a);

export function makeThings(root, fx, world) {
  const mats = {};   // 当たった瞬間だけ光る材質（ゴミ箱ごとに借りる）
  const canMat = M.can_n.mat; canMat.metalness = 0.62; canMat.color.setScalar(1.25); const hot = canMat.clone(); hot.emissiveMap = null; hot.emissive = C('#ffffff'); hot.emissiveIntensity = 0.9; hot.onBeforeCompile = THREE.Material.prototype.onBeforeCompile;
  const rimG = new THREE.TorusGeometry(1.02, 0.035, 6, 44); rimG.rotateX(Math.PI / 2); const rimM = {}; for (const k in RIM) rimM[k] = new THREE.MeshBasicMaterial({ color: C(RIM[k]).multiplyScalar(2.2) });
  const lidZ = { n: -1, big: -1, gold: -1, boss: -1 };

  function makeCanMesh(c) {
    const g = new THREE.Group(), k = c.kind, b = new THREE.Mesh(M['can_' + k].geo, canMat); b.castShadow = true; g.add(b);
    const hg = new THREE.Group(), l = new THREE.Mesh(M['can_' + k + '_lid'].geo, canMat), ly = M['can_' + k].box.max.y > 0 ? CAN_H : 0; l.castShadow = true;
    hg.position.set(0, ly, lidZ[k]); l.position.set(0, 0, -lidZ[k]); hg.add(l); g.add(hg);   // ちょうつがいは奥のふち
    const rim = new THREE.Mesh(rimG, rimM[k]); rim.position.y = CAN_H + 0.02; if (k === 'big') rim.scale.set(1, 1, 0.86); g.add(rim);
    const gl = glowSprite(RIM[k], k === 'boss' ? 4.4 : 3.2, k === 'gold' || k === 'boss' ? 0.5 : 0.26); gl.position.y = CAN_H * 0.95; g.add(gl); g.add(blob(3, 3));
    c.v = { b, l, hg, rim, gl, w: 0, wv: 0, lid: -2.1, lv: 0, ph: Math.random() * 6, was: 0, y: 1.2 }; c.mesh = g; g.scale.setScalar(canR(c)); root.add(g);
  }
  /** ko：決めて倒したとき { vx } 。なければそのまま消す */
  function dropCanMesh(c, ko) {
    if (!c.mesh) return; const g = c.mesh, v = c.v, r = canR(c); c.mesh = null;
    if (!ko) { root.remove(g); v.gl.material.dispose(); return; }
    const X = g.position.x, Z = g.position.z, big = c.kind === 'boss'; v.b.material = v.l.material = canMat; g.remove(v.gl, v.rim); v.gl.material.dispose(); g.remove(g.children[g.children.length - 1]);
    const lid = new THREE.Group(), p = new THREE.Vector3(); v.l.getWorldPosition(p); g.remove(v.hg); v.l.position.set(0, 0, 0); lid.add(v.l); lid.position.copy(p); lid.scale.setScalar(r); root.add(lid);
    fx.throwObj(lid, new THREE.Vector3(rnd(-3, 3), rnd(9, 12), rnd(-6, -2)), new THREE.Vector3(rnd(-16, 16), rnd(-6, 6), rnd(-12, 12)), 1.4);
    fx.throwObj(g, new THREE.Vector3((ko.dir || 0) * 3 + rnd(-2, 2), big ? 9 : rnd(6, 8.5), rnd(-13, -8)), new THREE.Vector3(rnd(-11, -6), rnd(-3, 3), rnd(-6, 6)), big ? 1.6 : 1.2);
    fx.scatter(X, r * 1.6, Z, big ? 46 : c.kind === 'big' ? 11 : 7, big ? 9 : 6, big ? 1.8 : 1.3); for (let i = 0; i < (big ? 18 : 5); i++) fx.puff(X + rnd(-1, 1) * r, r * rnd(0.2, 1.4), Z, { s: big ? 1.4 : 0.7, c: big ? '#8a5060' : '#cfc8d8', gr: big ? 4 : 2 });
  }
  function syncCans(cans, dt, t) {
    for (const c of cans) {
      if (!c.mesh) continue; const g = c.mesh, v = c.v, r = canR(c), f = Math.min(dt, 0.033), boss = c.kind === 'boss';
      if (c.hit > v.was + 1e-4) { v.wv += boss ? 5 : 7; v.lv += boss ? -9 : 13; } v.was = c.hit;
      v.wv += (-v.w * 260 - v.wv * 13) * f; v.w += v.wv * f; const s = 1 + Math.max(-0.3, Math.min(0.3, v.w));
      v.y += (0 - v.y) * Math.min(1, dt * 7); g.position.set(wx(c.x), 0, wz(c.y)); g.scale.set(r * s, r / s * (1 - v.y * 0.4), r * s);
      const op = boss ? -0.42 - 0.34 * Math.sin(t * 5 + v.ph) : -2.15 + 0.05 * Math.sin(t * 9 + v.ph); v.lv += ((op - v.lid) * 150 - v.lv * 12) * f; v.lid += v.lv * f; if (v.lid > -0.02) { v.lid = -0.02; v.lv *= -0.4; } if (v.lid < -2.5) { v.lid = -2.3; v.lv *= -0.3; } v.hg.rotation.x = v.lid;
      const m = c.hit > 0.09 ? hot : canMat; v.b.material = v.l.material = m;
      const sway = Math.max(-1, Math.min(1, (c.vxNow || 0) / 200)); g.rotation.set(0, c.kind === 'gold' ? t * 3 : boss ? Math.sin(t * 3) * 0.22 : Math.sin(t * 1.4 + v.ph) * 0.12, -sway * 0.12 + (boss ? Math.sin(t * 6) * 0.04 : 0)); if (boss) g.position.y = Math.abs(Math.sin(t * 6)) * 0.22;
      v.rim.material = rimM[c.kind]; if (c.kind === 'gold' && Math.random() < dt * 9) fx.spark(g.position.x + rnd(-1, 1) * r, rnd(0.4, 2) * r, g.position.z + r, 0, 0.6, 0, 0.5, '#ffe9a0', 0, 0.3);
    }
  }

  /* ---- アイテム ---- */
  const beamTex = canvasTex(32, 128, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.pow(Math.sin((x + 0.5) / w * Math.PI), 2) * Math.pow(y / h, 1.8); im.data.set([255, 255, 255, a * 255], (y * w + x) * 4); } g.putImageData(im, 0, 0); });
  const beamG = new THREE.PlaneGeometry(1.1, 6); beamG.translate(0, 3, 0);
  function makeItemMesh(it, color) {
    const g = new THREE.Group(), m = new THREE.Mesh(M['i_' + it.kind].geo, M['i_' + it.kind].mat), k = it.kind === 'bonus' ? 1.25 : 1.15; m.scale.setScalar(k); m.position.y = 1.15; m.castShadow = true; g.add(m);
    const gl = glowSprite(color, 2.5, 0.5); gl.position.y = 1.15; g.add(gl); const bm = new THREE.MeshBasicMaterial({ map: beamTex, color: C(color), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), b = new THREE.Mesh(beamG, bm); g.add(b);
    const rm = new THREE.MeshBasicMaterial({ map: glowTex, color: C(color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), r = new THREE.Mesh(flatPlane, rm); r.scale.setScalar(2.6); r.position.y = 0.03; g.add(r);
    it.v = { m, r, gl, d: [gl.material, bm, rm] }; it.mesh = g; root.add(g);
  }
  function dropItemMesh(it) { if (!it.mesh) return; root.remove(it.mesh); it.v.d.forEach(m => m.dispose()); it.mesh = null; }
  function syncItems(items, dt, t) { for (const it of items) if (it.mesh) { it.mesh.position.set(wx(it.x), 0, wz(it.y)); const v = it.v; v.m.rotation.set(0, Math.sin(t * 3 + it.x) * 0.7, Math.sin(t * 5) * 0.12); if (it.kind === 'bonus') v.m.rotation.y = t * 4; v.m.position.y = 1.15 + Math.sin(t * 5 + it.x) * 0.14; v.gl.position.y = v.m.position.y; v.r.scale.setScalar(2.4 + Math.sin(t * 8) * 0.35); } }

  /* ---- ギミック・障害物 ---- */
  const alphaT = canvasTex(256, 256, (g, w) => { const im = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / w * 2 - 1, a = Math.atan2(v, u), r = Math.hypot(u, v) / (0.86 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2)); const k = Math.max(0, Math.min(1, (1 - r) * 14)) * 255; im.data.set([k, k, k, 255], (y * w + x) * 4); } g.putImageData(im, 0, 0); }); alphaT.colorSpace = THREE.NoColorSpace;
  const pudM = world.wetMat({ color: 0x1c3a58, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.93, alphaMap: alphaT, map: null, polygonOffset: true, polygonOffsetFactor: -3 }, true); const puds = [];
  const lineM = new THREE.MeshBasicMaterial({ map: canvasTex(32, 4, (g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }), color: C('#22e6ff'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  function makeObjMesh(o) {
    const g = new THREE.Group(), L = o.len * SZ, Wd = o.w * SX, add = n => { const m = new THREE.Mesh(M[n].geo, M[n].mat); m.castShadow = true; m.receiveShadow = false; g.add(m); return m; };
    o.v = {};
    if (o.type === 'kicker') { add('kicker'); const e = new THREE.Mesh(new THREE.BoxGeometry(Wd * 0.96, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: C('#ffd84a').multiplyScalar(2.6) })); e.position.set(0, 0.98, -L); g.add(e); const b = blob(Wd * 1.35, L * 1.3); b.position.z = -L / 2; g.add(b); }
    else if (o.type === 'rail') { add('rail'); const p = new THREE.Mesh(flatPlane, lineM); p.scale.set(1.1, 1, L); p.position.set(0, 0.03, -L / 2); g.add(p); }
    else if (o.type === 'box') { add('box'); const b = blob(Wd * 1.5, L * 1.15); b.position.z = -L / 2; g.add(b); const e = new THREE.MeshBasicMaterial({ color: C('#ff3a90').multiplyScalar(2.2) }); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, L * 0.98), e); m.position.set(s * (Wd / 2 + 0.01), 0.42, -L / 2); g.add(m); } }
    else if (o.type === 'puddle') { const p = new THREE.Mesh(flatPlane, pudM); p.scale.set(Wd * 1.12, 1, L * 1.12); p.position.set(0, 0.025, -L / 2); p.receiveShadow = true; p.renderOrder = 1; p.rotation.y = 0; g.add(p); puds.push(p); o.v.p = p; }
    else if (o.type === 'cone') { const m = add('cone'); m.position.z = -L / 2; const b = blob(1.3, 1.3); b.position.z = -L / 2; g.add(b); }
    else if (o.type === 'bike') { const k = new THREE.Group(); k.position.z = -L / 2; for (const n of ['bike', 'bike_rider']) { const m = new THREE.Mesh(M[n].geo, M[n].mat); m.castShadow = true; k.add(m); if (n === 'bike_rider') o.v.rider = m; } o.v.w = []; for (const z of [0.58, -0.6]) { const w = new THREE.Mesh(M.bike_wheel.geo, M.bike_wheel.mat); w.position.set(0, 0.36, z); w.castShadow = true; k.add(w); o.v.w.push(w); } k.add(blob(1, 2.4)); g.add(k); o.v.k = k; }
    o.mesh = g; root.add(g);
  }
  function dropObjMesh(o) { if (!o.mesh) return; root.remove(o.mesh); const i = puds.indexOf(o.v.p); if (i >= 0) puds.splice(i, 1); o.mesh = null; }
  function syncObjs(objs, dt, t) {
    for (const o of objs) {
      if (!o.mesh) continue; o.mesh.position.set(wx(o.x), o.fly ? Math.max(0, o.fly.h) : 0, wz(o.y));
      if (o.fly) o.mesh.rotation.set(o.fly.rot * 0.7, o.fly.rot, o.fly.rot * 0.4);
      else if (o.type === 'bike') { o.v.w.forEach(w => w.rotation.x -= dt * 14); const a = -Math.atan2(o.vx, 120) * 0.6; o.v.k.rotation.y += (a - o.v.k.rotation.y) * Math.min(1, dt * 6); o.v.k.rotation.z = Math.sin(t * 6 + o.x * 0.02) * 0.05 + a * 0.3; o.v.rider.position.y = Math.abs(Math.sin(t * 9)) * 0.03; }
    }
  }
  return { makeCanMesh, dropCanMesh, syncCans, makeItemMesh, dropItemMesh, syncItems, makeObjMesh, dropObjMesh, syncObjs, puds };
}

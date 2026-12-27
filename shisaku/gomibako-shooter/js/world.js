/* 空・道・街・天気（見た目だけ） */
import * as THREE from 'three';
import { E, ROAD_W, Q, REFL, TIME, BEND, glowTex, canvasTex, flatPlane } from './gl.js';
import { loadCity, trimCities } from './assets.js';
import { THEMES } from './themes.js';

const SPAN = 132, NEAR = 20, TILE = ROAD_W, C = c => new THREE.Color(c), rnd = (a, b) => a + Math.random() * (b - a);
const NOISE = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;

export function makeWorld(gl) {
  const { scene, root, renderer, F } = gl;
  let T = THEMES[0], front = false, scroll = 0;

  /* ---- 空 ---- */
  const S = { top: { value: C('#000') }, mid: { value: C('#000') }, hor: { value: C('#000') }, fogC: { value: C('#000') }, sunD: { value: new THREE.Vector4() }, sunC: { value: C('#000') }, star: { value: 0 }, cloC: { value: C('#000') }, cloud: { value: 0 }, lineC: { value: C('#000') }, winC: { value: C('#000') }, line: { value: 0 }, aur: { value: 0 }, grid: { value: 0 }, neb: { value: 0 }, planet: { value: 0 }, time: TIME, low: { value: -0.02 } };
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: S,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.9999; }',
    fragmentShader: `varying vec3 vD; uniform vec3 top, mid, hor, fogC, sunC, cloC, lineC, winC; uniform vec4 sunD; uniform float star, cloud, line, aur, grid, neb, planet, time, low;
    ${NOISE}
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), y = d.y - low, h = max(y, 0.0);
      vec3 c = mix(hor, mid, smoothstep(0.0, 0.26, h)); c = mix(c, top, smoothstep(0.16, 0.75, h)); c = mix(fogC, c, smoothstep(-0.05, 0.05, y));
      vec2 g = vec2(az * 60.0, d.y * 62.0), id = floor(g), f = fract(g) - 0.5;
      if (star > 0.0) for (int k = 0; k < 2; k++) { vec2 q = g * (1.0 + float(k) * 0.7) + float(k) * 31.0; id = floor(q); f = fract(q) - 0.5; float r = hash(id); vec2 o = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.7; float b = smoothstep(0.93 - star * 0.05, 1.0, r); c += b * smoothstep(0.13, 0.0, length(f - o)) * star * (0.7 + 0.5 * sin(time * 3.0 + r * 90.0)) * smoothstep(0.02, 0.3, h) * mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.88, 1.0), hash(id + 1.3)) * 2.4; }
      if (neb > 0.0) { vec2 p = vec2(az * 1.3, d.y * 2.6); float a = fbm(p * 1.6 + fbm(p * 2.0) * 1.4 + time * 0.01), b = fbm(p * 2.4 + 9.0); c += neb * (vec3(0.42, 0.1, 0.62) * smoothstep(0.42, 0.85, a) + vec3(0.05, 0.28, 0.62) * smoothstep(0.45, 0.9, b) + vec3(1.0, 0.35, 0.6) * pow(smoothstep(0.5, 0.95, a), 3.0)) * 1.5; }
      if (planet > 0.0) { vec2 p = vec2(az + 0.36, d.y - 0.33) / 0.2; float r = length(p); if (r < 1.0) { vec3 n = vec3(p, sqrt(1.0 - r * r)); float l = clamp(dot(n, normalize(vec3(0.7, 0.5, 0.5))), 0.0, 1.0), b = fbm(vec2(p.y * 6.0 + fbm(p * 3.0) * 1.2, p.x)); c = mix(vec3(0.95, 0.5, 0.35), vec3(0.98, 0.85, 0.6), b) * (l * 1.5 + 0.03) + vec3(0.5, 0.3, 1.0) * pow(1.0 - n.z, 3.0) * 0.7; } vec2 q = vec2(p.x * 0.96 + p.y * 0.3, (p.y * 0.96 - p.x * 0.3) * 4.2); float rr = length(q); if ((r > 1.0 || q.y < 0.0) && rr > 1.3 && rr < 2.2) c = mix(c, vec3(1.0, 0.82, 0.7), (0.35 + 0.5 * vn(vec2(rr * 24.0, 1.0))) * smoothstep(1.3, 1.36, rr) * smoothstep(2.2, 2.1, rr)); }
      if (sunD.z > 0.0) { vec2 p = vec2(az - sunD.x, y - sunD.y); float r = length(p), e = 0.0035; float m = smoothstep(sunD.z + e, sunD.z - e, r); if (grid > 0.0) m *= step(0.0, sin((p.y / sunD.z) * 26.0 + 2.0) + 0.15 + p.y / sunD.z * 1.4); vec3 k = sunC; if (sunD.w < 3.0 && grid < 0.5) k *= 0.78 + 0.3 * fbm(p / sunD.z * 2.4 + 4.0); c = mix(c, k * sunD.w, m); c += sunC * (exp(-max(r - sunD.z, 0.0) * 14.0) * 0.32 + exp(-max(r - sunD.z, 0.0) * 4.0) * 0.12) * sunD.w * 0.5; }
      if (cloud > 0.0) { vec2 p = vec2(az * 1.8, h * 7.0) ; float a = fbm(p * vec2(1.2, 1.0) + vec2(time * 0.012, 0.0) + fbm(p * 2.2) * 0.6); float m = smoothstep(0.48, 0.8, a) * smoothstep(0.02, 0.12, h) * smoothstep(0.75, 0.25, h); c = mix(c, cloC * (0.6 + 0.9 * smoothstep(0.75, 0.5, a)), m * min(cloud, 1.0) * 0.85); }
      if (aur > 0.0) { float a = sin(az * 3.0 + sin(az * 5.0 + time * 0.2) * 0.8 + time * 0.1) * 0.06 + 0.42, k = exp(-pow((h - a) / 0.09, 2.0) * step(h, a) * 5.0 - max(h - a, 0.0) * 9.0); c += aur * k * mix(vec3(0.1, 0.9, 0.55), vec3(0.45, 0.25, 0.95), smoothstep(0.0, 0.2, h - a + 0.05)) * (0.35 + 0.65 * vn(vec2(az * 26.0, time * 0.3))) * 0.6; }
      if (line > 0.0) for (int k = 0; k < 2; k++) { float w = k == 0 ? 34.0 : 21.0, u = az * w + float(k) * 9.0, i = floor(u), hh = (0.035 + 0.12 * pow(hash(vec2(i, float(k) + 2.0)), 2.0)) * (k == 0 ? 1.25 : 0.75); if (y < hh) { vec3 b = mix(fogC, lineC, (k == 0 ? 0.45 : 0.75) * smoothstep(-0.03, 0.10, y)); vec2 q = vec2(fract(u) * 7.0, y * 190.0), j = floor(q); vec2 fr = abs(fract(q) - 0.5); if (hash(j + i * 7.0) > 0.62 && fr.x < 0.3 && fr.y < 0.28 && y > 0.0) b += winC * line * (0.3 + 0.7 * hash(j + 3.0)) * (k == 0 ? 0.45 : 0.9); c = b; } }
      gl_FragColor = vec4(c, 1.0);
    }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 40, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = -100; root.add(sky);

  /* ---- 光 ---- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); root.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = true; root.add(sun, sun.target);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 34, bottom: -16, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  /* 映りこみ用の小さな世界（空＋両わきのネオン） */
  const pm = new THREE.PMREMGenerator(renderer), envS = new THREE.Scene(), envSky = new THREE.Mesh(sky.geometry, skyMat), pan = []; envSky.frustumCulled = false; envS.add(envSky);
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1, 1), new THREE.MeshBasicMaterial({ fog: false })), s = i % 2 ? 1 : -1; m.position.set(s * rnd(7, 10), rnd(1.5, 6), -12 + i * 2.6); m.scale.set(1, rnd(1, 3.4), rnd(0.8, 2.6)); envS.add(m); pan.push(m); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ fog: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.2; envS.add(floor);
  let envRT = null;

  /* ---- 道（絵＋凹凸＋光る線＋水たまりの映りこみ） ---- */
  const U = { uDat: { value: null }, uMask: { value: null }, uCol: { value: C('#fff') }, uGlow: { value: 1 }, uRain: { value: 0 }, uPulse: { value: 0 }, uRefl: REFL.tex, uReflOn: REFL.on, uRes: REFL.res, uTime: TIME };
  const RIP = `${NOISE}
    vec2 ripple(vec2 p, float t) { vec2 s = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 q = p * (1.0 + float(i) * 0.6) + float(i) * 5.3, id = floor(q); float r = hash(id), a = fract(t * 1.3 + r); vec2 c = fract(q) - 0.5 - (vec2(hash(id + 2.0), hash(id + 5.0)) - 0.5) * 0.5; float d = length(c), w = sin((d - a * 0.5) * 46.0) * smoothstep(0.09, 0.0, abs(d - a * 0.5)) * (1.0 - a); s += c / max(d, 1e-3) * w; } return s; }`;
  /** 水面・ぬれた道の材質。puddle＝障害物の水たまり */
  function wetMat(o, puddle) {
    const m = new THREE.MeshStandardMaterial(o);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uBend: BEND });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uDat, uMask, uRefl; uniform vec3 uCol; uniform float uGlow, uRain, uPulse, uReflOn, uTime; uniform vec2 uRes;\n' + RIP)
        .replace('#include <roughnessmap_fragment>', puddle ? 'float roughnessFactor = roughness; vec2 sl = ripple(vW.xz * 1.7, uTime) * 0.35 + (vec2(vn(vW.xz * 3.0 + uTime), vn(vW.zx * 3.0 - uTime)) - 0.5) * 0.09;'
          : 'vec3 dt = texture2D(uDat, vMapUv).rgb; float roughnessFactor = dt.b; vec2 sl = (dt.rg - 0.5) * 1.5 * vec2(1.0, -1.0); float wet = 1.0 - smoothstep(0.1, 0.45, dt.b); if (uRain > 0.0) sl += ripple(vW.xz * 1.5, uTime) * 0.5 * wet;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(sl.x, 1.0, sl.y)), 0.0)).xyz);')
        .replace('#include <opaque_fragment>', `
          float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
          if (uReflOn > 0.0) { vec2 ru = gl_FragCoord.xy / uRes + sl * vec2(0.05, 0.09); vec3 rc = textureLod(uRefl, clamp(ru, 0.002, 0.998), roughnessFactor * 7.0).rgb; outgoingLight += min(rc, vec3(6.0)) * uReflOn * pow(1.0 - roughnessFactor, 1.6) * (0.16 + 0.84 * fr); }
          ${puddle ? 'diffuseColor.a *= 1.0;' : `float mk = texture2D(uMask, vMapUv).r; outgoingLight += uCol * mk * uGlow * (0.75 + 0.6 * uPulse) * (0.7 + 0.6 * smoothstep(0.0, 1.0, fract(vW.z * 0.03 + uTime * 0.6)));`}
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => puddle ? 'puddle' : 'road'; return m;
  }
  const roadMat = wetMat({ color: 0xffffff, roughness: 1, metalness: 0 });
  const LEN = 172; const strip = (w, x, sx = 1) => { const g = new THREE.PlaneGeometry(w, LEN, sx, 90); g.rotateX(-Math.PI / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + x + E) / TILE, -p.getZ(i) / TILE); return g; };
  const road = new THREE.Mesh(strip(ROAD_W, 0, 4), roadMat); road.receiveShadow = true; root.add(road);
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), sides = [];
  for (const s of [-1, 1]) { const g = strip(46, s * (E + 23), 8), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 3, u.getY(i) * 3); const m = new THREE.Mesh(g, sideMat); m.position.set(s * (E + 23), 0.0, 0); m.receiveShadow = true; root.add(m); sides.push(m); }
  /* 縁石とネオンの手すり */
  const curbTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1 + Math.random() * 9); } g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, w, 5); }, [1, 1]);
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 });
  const ex = (pts, seg = 90) => { const pos = [], uv = [], ix = [], n = pts.length; for (let k = 0; k <= seg; k++) for (let i = 0; i < n; i++) { pos.push(pts[i][0], pts[i][1], LEN / 2 - LEN * k / seg); uv.push(i / (n - 1), LEN * k / seg / 2.4); } for (let k = 0; k < seg; k++) for (let i = 0; i < n - 1; i++) { const a = k * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
  const circ = (r, y, x = 0) => Array.from({ length: 9 }, (_, i) => [x + Math.cos(i / 8 * 6.2832) * r, y + Math.sin(i / 8 * 6.2832) * r]);
  const neonMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), railMat = new THREE.MeshStandardMaterial({ color: 0x8a90a4, metalness: 0.8, roughness: 0.35 }), fixed = [road, ...sides];
  for (const s of [-1, 1]) {
    const flip = p => s > 0 ? p : p.map(([x, y]) => [-x, y]).reverse(), add = (p, m) => { const o = new THREE.Mesh(ex(flip(p)), m); o.material.side = THREE.DoubleSide; o.position.x = s * E; root.add(o); fixed.push(o); return o; };
    add([[0, 0], [0, 0.24], [0.05, 0.3], [0.36, 0.3], [0.42, 0.24], [0.42, -0.4]], curbMat);
    add([[-0.012, 0.12], [-0.02, 0.15], [-0.012, 0.18]], ledMat); add(circ(0.045, 0.98, 0.2), neonMat); add(circ(0.03, 0.66, 0.2), railMat);
  }
  const postG = new THREE.CylinderGeometry(0.045, 0.06, 0.78, 8); postG.translate(0, 0.62, 0); const posts = new THREE.InstancedMesh(postG, railMat, Math.ceil(SPAN / 4) * 2); posts.frustumCulled = false; root.add(posts);

  /* ---- 流れて、手前を過ぎたら奥へもどるもの ---- */
  const movers = new Set(), mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler();
  /** list：[x, y, z, 向き, 大きさ] */
  function inst(geo, mat, list, o = {}) {
    const m = new THREE.InstancedMesh(geo, mat, list.length); m.frustumCulled = false; m.castShadow = !!o.cast;
    list.forEach((p, i) => { qt.setFromEuler(eu.set(o.rx || 0, p[3], 0)); mt.compose(new THREE.Vector3(p[0], p[1], p[2]), qt, new THREE.Vector3().setScalar(p[4] || 1)); m.setMatrixAt(i, mt); });
    m.userData.z = list.map(p => p[2]); (o.to || city).add(m); movers.add(m); return m;
  }
  const city = new THREE.Group(); root.add(city);
  { const L = []; for (const s of [-1, 1]) for (let i = 0; i < Math.ceil(SPAN / 4); i++) L.push([s * (E + 0.2), 0, -i * 4]); posts.userData.z = L.map(p => p[2]); L.forEach((p, i) => posts.setMatrixAt(i, mt.makeTranslation(...p))); movers.add(posts); }
  const wrap = z => { const a = front ? 104 : NEAR; return a - (((a - z) % SPAN) + SPAN) % SPAN; };
  function flow() {
    for (const m of movers) { const a = m.instanceMatrix.array, z = m.userData.z; for (let i = 0; i < z.length; i++) a[i * 16 + 14] = wrap(z[i] + scroll); m.instanceMatrix.needsUpdate = true; }
    const o = scroll / TILE, z0 = front ? 66 : -66; for (const m of [road, ...sides]) m.position.z = z0; for (const m of fixed.slice(3)) m.position.z = z0;
    for (const k of ['map']) { if (roadMat[k]) roadMat[k].offset.y = (o - z0 / TILE) % 1; if (sideMat[k]) sideMat[k].offset.y = ((o - z0 / TILE) * 3) % 1; }
    curbTex.offset.y = ((scroll - z0) / 2.4) % 1;
  }

  /* ---- 灯りのにじみと、地面に落ちる明かり ---- */
  const poolMat = {}, haloG = new THREE.BufferGeometry(); let halo = null;
  const poolM = c => poolMat[c] || (poolMat[c] = new THREE.MeshBasicMaterial({ map: glowTex, color: C(c).multiplyScalar(0.55), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  const haloMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: glowTex }, sc: { value: 0 }, near: { value: NEAR }, px: { value: 500 }, uBend: BEND }, vertexShader: `#include <common>
    attribute vec4 col; uniform float sc, near, px; varying vec4 vC; void main() { vec3 p = position; p.z = near - mod(near - p.z - sc, ${SPAN.toFixed(1)}); vec4 m = modelViewMatrix * vec4(p, 1.0); m.xyz = bendV(m.xyz); vC = vec4(col.rgb, smoothstep(110.0, 50.0, -m.z)); gl_Position = projectionMatrix * m; gl_PointSize = col.a * px / max(-m.z, 0.5); }`, fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main() { gl_FragColor = vec4(vC.rgb * vC.a * texture2D(map, gl_PointCoord).a * 0.75, 1.0); }' });

  /* ---- 街を並べる ---- */
  let floats = [];
  function build(i, d) {
    for (const m of [...movers]) if (m !== posts) { movers.delete(m); m.dispose(); } city.clear(); floats = []; if (halo) { halo.geometry.dispose(); halo = null; }
    const G = d.glb, names = Object.keys(G), get = p => names.filter(n => n.startsWith(p)).map(n => [n, G[n]]), put = {}, add = (n, p) => (put[n] = put[n] || []).push(p), lamps = [];
    G._mat.emissiveIntensity = T.emi; G._mat.roughness = 1;
    const face = s => s > 0 ? -Math.PI / 2 : Math.PI / 2;   // 正面を道へ向ける
    const bs = get('b_'), len = m => m.box.max.x - m.box.min.x;
    for (const s of [-1, 1]) {
      if (bs.length) for (let z = 0, last = ''; z < SPAN;) {   // 道ぞいの建物
        const pool = bs.filter(b => b[0] !== last && len(b[1]) < SPAN - z + 0.8), b = pool[Math.floor(Math.random() * pool.length)]; if (!b) break;
        const L = len(b[1]), mid = (b[1].box.max.x + b[1].box.min.x) / 2; last = b[0]; add(b[0], [s * (E + 3.3 + (i === 7 ? 3 : 0)), 0, NEAR - z - L / 2 - s * mid * 0, face(s), 1]); z += L + T.gap * rnd(0.6, 1.4);
      }
      const tall = bs.filter(b => b[1].box.max.y > 8);
      if (tall.length && Q.c.back) for (let z = 3; z < SPAN - 4; z += rnd(9, 15)) { const b = tall[Math.floor(Math.random() * tall.length)]; add(b[0], [s * (E + rnd(12, 17)), -0.5, NEAR - z, face(s), rnd(1.1, 1.5)]); }   // 奥の高い建物
      const ps = get('p_'); let k = s > 0 ? 1 : 0;
      if (ps.length) for (let z = 2 + (s > 0 ? T.prop / 2 : 0); z < SPAN - 1; z += T.prop) { const p = ps[k++ % ps.length], x = s * (E + (p[1].box.max.z > 1.2 ? 2.2 : 1.15) + (i === 9 ? -0.4 : 0)); add(p[0], [x, 0, NEAR - z, face(s), 1]); const g = T.glow[p[0]]; if (g) lamps.push([x - s * g[1], g[0], NEAR - z, g]); }
      const fs = get('f_'); if (fs.length) for (let z = 4 + (s > 0 ? 12 : 0); z < SPAN - 6; z += rnd(17, 26)) { const f = fs[Math.floor(Math.random() * fs.length)]; add(f[0], [s * (i === 6 ? rnd(15, 22) : rnd(24, 48)), -0.3, NEAR - z, rnd(0, 6), rnd(0.85, 1.35)]); }
      const ss = get('s_'); if (ss.length) for (let z = 2; z < SPAN; z += rnd(3.4, 6)) { const f = ss[Math.floor(Math.random() * ss.length)]; add(f[0], [s * rnd(9, 30), rnd(-9, 11), NEAR - z, rnd(0, 6), rnd(0.8, 2)]); }
    }
    if (G.g_arch) add('g_arch', [0, 0, -40, 0, 1]), add('g_arch', [0, 0, -40 - SPAN / 2, 0, 1]);
    for (const n in put) { const m = inst(G[n].geo, G._mat, put[n], { cast: n === 'g_arch' }); if (n[0] === 's') floats.push(m); m.receiveShadow = false; }
    const byC = {}; for (const [x, y, z, g] of lamps) if (g[4]) (byC[g[2]] = byC[g[2]] || []).push([x - Math.sign(x) * 0.6, i === 9 ? 0.05 : 0.03, z, 0, g[4]]);
    for (const c in byC) { const m = inst(flatPlane, poolM(c), byC[c]); m.renderOrder = 2; }
    if (lamps.length) { const g = new THREE.BufferGeometry(), c = new THREE.Color(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => [l[0], l[1], l[2]]), 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(lamps.flatMap(l => { c.set(l[3][2]); return [c.r, c.g, c.b, l[3][3]]; }), 4)); halo = new THREE.Points(g, haloMat); halo.frustumCulled = false; halo.renderOrder = 5; city.add(halo); }
  }

  /* ---- 天気（すべてシェーダーで動かす） ---- */
  const WX = {   // 形（0 丸・1 すじ・2 花びら・3 文字）・数・色・大きさ・落ちる速さ・横の流れ・ゆれ・箱の大きさ
    dust: [0, 160, '#ffd8a0', 0.05, 0.15, 0.3, 0.6], rain: [1, 900, '#a8c4ff', 0.018, 17, 0.8, 0], snow: [0, 620, '#ffffff', 0.085, 1.7, 0.4, 0.9], petal: [2, 330, '#ffc0dc', 0.13, 1.1, 0.9, 1.4], ember: [0, 260, '#ff8a30', 0.055, -1.8, 0.5, 0.9], sand: [1, 420, '#ffcf96', 0.02, 0.5, 9, 0.2], data: [3, 300, '#50ffc8', 0.13, -1.5, 0, 0], star: [0, 340, '#e8dcff', 0.06, 0, 0, 0] };
  const qg = new THREE.PlaneGeometry(1, 1), WU = { uBend: BEND, time: TIME, sc: { value: 0 }, kind: { value: 0 }, col: { value: C('#fff') }, size: { value: 0.1 }, vy: { value: 0 }, vx: { value: 0 }, wob: { value: 0 }, spd: { value: 0 }, ctr: { value: 0 }, far: { value: 0 } };
  const wxMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: WU, vertexShader: `#include <common>
    attribute vec4 seed; uniform float time, sc, kind, size, vy, vx, wob, spd, ctr, far; varying vec2 vU; varying float vA, vS;
    void main() {
      vec3 B = mix(vec3(34.0, 15.0, 64.0), vec3(90.0, 46.0, 110.0), far), v = vec3(vx, -vy, 0.0);
      vec3 p = seed.xyz * B + v * time; p.x += sin(time * (1.0 + seed.w) + seed.x * 40.0) * wob; p.z += sc * mix(1.0, 0.35, far);
      p = mod(p, B); p -= vec3(B.x * 0.5, mix(0.0, 18.0, far), B.z - 9.0 - ctr); vU = uv - 0.5; vS = seed.w;
      vec4 m = modelViewMatrix * vec4(p, 1.0); float s = size * (0.6 + seed.w * 0.9);
      if (kind == 1.0) { vec3 d = normalize((viewMatrix * vec4(v + vec3(0.0, 0.0, spd), 0.0)).xyz), sd = normalize(cross(d, m.xyz)); m.xyz += d * vU.y * (0.5 + 0.045 * length(v + vec3(0.0, 0.0, spd))) + sd * vU.x * s; }
      else if (kind == 2.0) { float a = time * (2.0 + seed.w * 3.0) + seed.x * 30.0; vec3 q = vec3(vU.x, vU.y * cos(a), vU.y * sin(a)); float b = seed.y * 20.0 + time; q.xy = mat2(cos(b), -sin(b), sin(b), cos(b)) * q.xy; m.xyz += q * s * 1.6; }
      else m.xy += vU * s * 2.0 * vec2(1.0, kind == 3.0 ? 1.4 : 1.0 + spd * 0.02);
      vA = smoothstep(0.6, 3.0, -m.z) * smoothstep(far > 0.5 ? 104.0 : 56.0, 30.0, -m.z); m.xyz = bendV(m.xyz); gl_Position = projectionMatrix * m;
    }`, fragmentShader: `uniform float kind, time; uniform vec3 col; varying vec2 vU; varying float vA, vS;
    void main() { float a; vec3 c = col; vec2 p = vU * 2.0;
      if (kind == 1.0) a = (1.0 - abs(p.x)) * (1.0 - p.y * p.y) * 0.34;
      else if (kind == 2.0) { float r = length(vec2(p.x * 1.5, p.y)), n = smoothstep(0.0, 0.25, abs(p.x) + (1.0 - p.y) * 0.8 - 0.12); a = step(r, 0.95) * n; c *= 0.75 + 0.35 * p.y; }
      else if (kind == 3.0) { vec2 g = floor((vU + 0.5) * vec2(3.0, 5.0)); float h = fract(sin(dot(g + floor(time * 3.0 + vS * 9.0), vec2(12.9, 78.2)) + vS * 50.0) * 43758.5); a = step(0.5, h) * 0.8; c *= 1.8; }
      else { float r = length(p); a = smoothstep(1.0, 0.1, r); c *= 1.0 + 0.8 * smoothstep(0.5, 0.0, r); }
      gl_FragColor = vec4(c, a * vA); }` });
  let wx = null;
  function weather() {
    if (wx) { root.remove(wx); wx.geometry.dispose(); wx = null; }
    const c = WX[T.wx]; if (!c) return; const n = Math.round(c[1] * Q.c.wx), g = new THREE.InstancedBufferGeometry(); g.index = qg.index; g.attributes.position = qg.attributes.position; g.attributes.uv = qg.attributes.uv; g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4)); g.instanceCount = n;
    WU.kind.value = c[0]; WU.col.value.set(c[2]); if (T.wx === 'ember' || T.wx === 'star') WU.col.value.multiplyScalar(2.2); WU.size.value = c[3]; WU.vy.value = c[4]; WU.vx.value = c[5]; WU.wob.value = c[6]; WU.far.value = T.wx === 'star' || T.wx === 'data' ? 1 : 0;
    wx = new THREE.Mesh(g, wxMat); wx.frustumCulled = false; wx.renderOrder = 6; root.add(wx);
  }
  /* 速さの線 */
  const sg = new THREE.InstancedBufferGeometry(); sg.index = qg.index; sg.attributes.position = qg.attributes.position; sg.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 90 * 4 }, Math.random), 4)); sg.instanceCount = 90;
  const SU = { uBend: BEND, sc: { value: 0 }, len: { value: 1 }, k: { value: 0 }, col: { value: C('#fff') } };
  const lines = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: SU, vertexShader: `#include <common>
    attribute vec4 seed; uniform float sc, len; varying vec2 vP; void main() { float s = seed.x < 0.5 ? -1.0 : 1.0; vec3 p = vec3(s * (3.4 + fract(seed.x * 2.0) * 7.0), 0.25 + seed.y * 7.0, 0.0); p.z = 9.0 - mod(seed.z * 80.0 - sc * 3.2, 80.0); vP = position.xy; vec4 a = modelViewMatrix * vec4(p - vec3(0.0, 0.0, len * (position.y + 0.5)), 1.0); a.xyz = bendV(a.xyz); a.x += position.x * 0.03; gl_Position = projectionMatrix * a; }`, fragmentShader: 'uniform vec3 col; uniform float k; varying vec2 vP; void main() { gl_FragColor = vec4(col * k * (1.0 - abs(vP.x * 2.0)) * (0.5 + vP.y), 1.0); }' })); lines.frustumCulled = false; lines.renderOrder = 7; root.add(lines);

  /* 光の向き：いつもカメラの側から当てる */
  const aim = () => { const f = front ? -1 : 1, z = front ? 2 : -10; sun.position.set(T.key[2] * 3 * f, T.key[3] * 3, T.key[4] * 3 * f + z); sun.target.position.set(0, 0, z); };

  /* ---- 街を切りかえる ---- */
  let gen = 0;
  async function setTheme(i) {
    const my = ++gen, d = await loadCity(i); if (my !== gen) return false;
    T = THEMES[i]; const s = T.sky;
    S.top.value.set(s.top); S.mid.value.set(s.mid); S.hor.value.set(s.hor); S.fogC.value.set(s.hor).multiplyScalar(i === 9 ? 0.4 : 0.62); S.star.value = s.star;
    S.sunD.value.set(...(s.sun ? [s.sun[0], s.sun[1], s.sun[2], s.sun[4]] : [0, 0, 0, 0])); if (s.sun) S.sunC.value.set(s.sun[3]);
    S.cloud.value = s.cloud ? s.cloud[1] : 0; if (s.cloud) S.cloC.value.set(s.cloud[0]); S.line.value = s.line ? 1 : 0; if (s.line) { S.lineC.value.set(s.line[0]); S.winC.value.set(s.line[1]).multiplyScalar(s.line[2] * 1.4); }
    S.aur.value = s.aur || 0; S.grid.value = s.grid || 0; S.neb.value = s.neb || 0; S.planet.value = s.planet || 0;
    scene.fog.color.copy(S.fogC.value); [scene.fog.near, scene.fog.far] = T.fog;
    hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2] * 1.7; sun.color.set(T.key[0]); sun.intensity = T.key[1] * 1.5; aim();
    roadMat.map = d.road; U.uDat.value = d.dat; U.uMask.value = d.mask; for (const t of [d.dat, d.mask]) t.offset = d.road.offset; roadMat.needsUpdate = true; roadMat.color.setScalar([2, 1.05, 2.1, 1.3, 0.95, 1.35, 1.35, 1.05, 2.2, 2][i]); U.uRain.value = T.wx === 'rain' ? 1 : 0;
    sideMat.map = d.walk; sideMat.needsUpdate = true; sideMat.roughness = i === 8 ? 0.3 : 0.92; sides.forEach(m => m.visible = !!T.ground); if (T.ground) sideMat.color.set(T.ground);
    curbMat.color.set(['#6a5f86', '#e0c4a8', '#5a6890', '#d8b84a', '#dfe8f4', '#8a5a78', '#c88a3a', '#c89a70', '#2a4a5a', '#4a3f7a'][i]);
    F.exp.value = T.exp; F.tint.value.set(T.tint); haloMat.uniforms.near.value = front ? 104 : NEAR;
    pan.forEach((m, k) => m.material.color.set([T.neon, T.key[0], '#ff2e88', T.sky.hor, '#ffe0b0'][k % 5]).multiplyScalar(i === 1 || i === 7 ? 1.5 : 3.2)); floor.material.color.set(T.sky.mid).multiplyScalar(0.25);
    const o = envRT; envRT = pm.fromScene(envS, 0.02, 0.1, 300); scene.environment = envRT.texture; scene.environmentIntensity = T.env * 1.5; if (o) o.dispose();
    build(i, d); weather(); flow(); trimCities(i); return true;
  }
  /** 画質を変えたあと：影の細かさ・街の量・天気の量を合わせる */
  async function requality(i) { sun.castShadow = Q.c.shadow > 0; if (Q.c.shadow) { sun.shadow.mapSize.set(Q.c.shadow, Q.c.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } if (i >= 0) { build(i, await loadCity(i)); weather(); flow(); } }

  const hue = new THREE.Color();
  return {
    setTheme, requality, wetMat, sun, city, hide: [road, ...sides], get T() { return T; }, get wet() { return T.wet; }, noRefl: [lines],
    /** カメラが前から見るとき（タイトル・きせかえ）は、街を手前（+z）へ並べ直す */
    setFront(v) { if (front === v) return; front = v; sky.rotation.y = v ? Math.PI : 0; haloMat.uniforms.near.value = v ? 104 : NEAR; WU.ctr.value = v ? 50 : 0; lines.visible = !v; aim(); flow(); },
    /** dz：流れた長さ、col：ランクの色、glow：道の光、neon：手すりの色、fast：0〜1 */
    update(dt, dz, o) {
      scroll += dz; haloMat.uniforms.sc.value = scroll % SPAN; WU.sc.value += dz; if (WU.sc.value > 1e4) WU.sc.value -= 64 * 110; SU.sc.value = (SU.sc.value + dz) % 1000; WU.spd.value = dt > 0 ? dz / dt : 0;
      U.uCol.value.copy(o.col); U.uGlow.value = o.glow; U.uPulse.value = o.pulse; neonMat.color.copy(o.neon).multiplyScalar(2.6 + o.pulse); ledMat.color.copy(o.col).multiplyScalar(1.6 + o.pulse * 1.5);
      SU.len.value = 1.5 + o.fast * 7; SU.k.value = 0.05 + o.fast * 0.5; SU.col.value.copy(hue.set('#fff')).lerp(o.col, 0.35); haloMat.uniforms.px.value = o.px;
      if (wx) wx.visible = true; for (const m of floats) { const a = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) a[i * 16 + 13] += Math.sin(TIME.value * 0.7 + i * 2 + m.id) * dt * 0.25; }
      flow();
    },
  };
}

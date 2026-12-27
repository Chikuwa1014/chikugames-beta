/* ちくわげーむず β のトップ：スクロールで歩く、3Dの横丁（three.js 0.170.0。common/lib のもの）
 *
 * 画面いっぱいの canvas をページの背景に固定し、スクロールの位置でカメラとちくわくんを進める。
 * ・横丁：入口の門 → βのゲームの屋台（cards.js と同じ並び。左右こうご）→ 夜明けの出口
 * ・屋台：のれんにゲームの名前、奥の絵は cards.js のサムネイル。開発中・鍵つきは絵をぼかす
 * ・空と街の色：夕暮れ → 宵 → 夜 → 夜明け（SKY の表）
 * ・ちくわくん：スクロールすると歩き、止まるとこちらを向く。タップすると跳ねて、ふきだしでしゃべる
 * ・別のタブのときは描かない。動きを減らす設定のときは、スクロールしたときだけ描く
 * モデルは画像やファイルを使わず、ここで形を組み立てる。
 */
import * as THREE from 'three';

const stage = document.getElementById('stage');
const canvas = stage.querySelector('canvas');
const bubble = document.getElementById('bubble');
const scrim = document.getElementById('scrim');
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GAMES = (window.CHIKUWA_GAMES || []).filter(g => !g.adult && g.beta).slice().sort((a, b) => a.order - b.order);
const cardTop = window.CHIKUWA_TOP || { isUnlocked: () => false };
const N = GAMES.length, LAST = N + 1;      // 場面の番号：0＝入口、1〜N＝屋台、N+1＝出口
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

/* ---------- スクロールの位置 → 場面 ---------- */
const stops = [...document.querySelectorAll('.stop')];
let keys = [[0, 0], [1, LAST]];
function measure() {
  const vh = innerHeight, y0 = scrollY;
  keys = [[0, 0]];
  stops.forEach((el, i) => {
    const r = el.getBoundingClientRect(), a = r.top + y0;
    keys.push([a, i + 0.93], [a + Math.max(1, r.height - vh), i + 1.07]);   // 止まっているあいだも、少しずつ寄る
  });
  keys.push([Math.max(keys[keys.length - 1][0] + 1, root.scrollHeight - vh), LAST]);
}
function sceneAt(y) {
  for (let i = 1; i < keys.length; i++) if (y <= keys[i][0]) {
    const [a, p] = keys[i - 1], [b, q] = keys[i];
    return p + (q - p) * clamp((y - a) / (b - a || 1), 0, 1);
  }
  return LAST;
}

/* ---------- 空と街の色（0＝入口、1＝出口） ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const SKY = [
  // 位置, 空の上, 空の下, 霧, 街を照らす光の色と強さ, 星, 屋台の明かり
  [0.00, '#33285F', '#F2935C', '#7A4A5E', '#E8A89A', 1.5, 0.0, 0.8],
  [0.18, '#1E2358', '#A8587A', '#43305A', '#A07CB8', 1.1, 0.5, 1.0],
  [0.42, '#0B1034', '#2C3A72', '#1A2148', '#6A78C8', 0.8, 1.0, 1.0],
  [0.72, '#060A20', '#1C4358', '#112636', '#5E8FB0', 0.75, 1.0, 1.0],
  [0.88, '#3A4C8C', '#D98C8C', '#6A5A78', '#C0A0B8', 1.3, 0.4, 0.8],
  [1.00, '#78B2E0', '#FFDDA8', '#D8B49C', '#FFE6CC', 2.3, 0.0, 0.45],
].map(k => [k[0], hex(k[1]), hex(k[2]), hex(k[3]), hex(k[4]), k[5], k[6], k[7]]);
function skyAt(q) {
  let i = 1; while (i < SKY.length - 1 && SKY[i][0] < q) i++;
  const a = SKY[i - 1], b = SKY[i], k = ease((q - a[0]) / (b[0] - a[0]));
  return a.map((v, j) => Array.isArray(v) ? v.map((c, m) => c + (b[j][m] - c) * k) : v + (b[j] - v) * k);
}
const css = c => `rgb(${c.map(Math.round).join(',')})`;
function paintPage(sky) {      // 3D が使えないときも、ページの背景の色は変わる
  root.style.setProperty('--sky1', css(sky[1])); root.style.setProperty('--sky2', css(sky[2]));
}
/* 屋台の文字：場面に入るときに浮かび、出るときに消える */
function paintText(p) {
  stops.forEach((el, i) => {
    const d = p - (i + 1), o = 1 - ease((Math.abs(d) - 0.1) / 0.28);
    el.style.setProperty('--o', o.toFixed(3)); el.style.setProperty('--dy', (still ? 0 : clamp(-d, -0.4, 0.4) * 110).toFixed(1) + 'px');
    el.classList.toggle('away', o < 0.3);
  });
  const hero = document.getElementById('hero'), k = Math.round(p);
  if (hero) hero.style.setProperty('--o', (1 - ease(p / 0.45)).toFixed(3));
  // 文字の後ろの、うすい影
  const on = k >= 1 && k <= N; scrim.style.opacity = on ? 1 - ease((Math.abs(p - k) - 0.1) / 0.3) : 0; scrim.classList.toggle('flip', k % 2 === 0);
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { /* WebGL なし：カードの絵をそのまま出す */ }
measure();
addEventListener('resize', measure);
if (renderer) { root.classList.add('has3d'); measure(); main(); }
else {
  const f = () => { const p = sceneAt(scrollY); paintPage(skyAt(p / LAST)); paintText(p); };
  addEventListener('scroll', f, { passive: true }); f();
}

function main() {
  let ratio = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#7A4A5E', 9, 46);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // いつも同じ街並み

  /* ---------- 材料 ---------- */
  const std = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0 }, o));
  const M = {
    wood: std('#8A5A33'), woodLight: std('#B98250'), woodDark: std('#4A2E1B'),
    metal: std('#B9BCC4', { metalness: 0.6, roughness: 0.4 }), dashi: std('#D49A3E', { roughness: 0.15, emissive: '#5A2E08', emissiveIntensity: 0.6 }),
    daikon: std('#EFD9A8', { roughness: 0.55 }), egg: std('#C98F4E', { roughness: 0.4 }), konnyaku: std('#6C6466'),
    stick: std('#E3CC96'), meat: std('#A8562A', { roughness: 0.4 }), negi: std('#B8CC7A', { roughness: 0.5 }),
    coal: std('#2A1410', { emissive: '#FF4A14', emissiveIntensity: 1.4 }), bin: std('#2F5B46', { roughness: 0.2 }), white: std('#F4EDE0', { roughness: 0.4 }), red: std('#C8382A', { roughness: 0.5 }),
  };
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);

  /* ---------- 文字を描いた絵 ---------- */
  const FONT = '"M PLUS 1","Hiragino Sans","Noto Sans JP",sans-serif';
  const redraws = [];
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.userData.redraw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; };
    t.userData.redraw(); redraws.push(t.userData.redraw); return t;
  };
  const ROTATE = /[ー〜～（）()「」『』…\-―－]/;
  function tateGaki(x, text, cx, y, h, maxSize) {   // 縦書き
    const chars = [...text], size = Math.min(maxSize, h / chars.length);
    x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    chars.forEach((ch, i) => { x.save(); x.translate(cx, y + size * (i + 0.5)); if (ROTATE.test(ch)) x.rotate(Math.PI / 2); x.fillText(ch, 0, 0); x.restore(); });
  }
  function yokoGaki(x, text, cx, cy, w, maxSize) {  // 横書き。幅に合わせて小さくする
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${maxSize}px ${FONT}`;
    const k = Math.min(1, w / x.measureText(text).width); x.font = `900 ${maxSize * k}px ${FONT}`; x.fillText(text, cx, cy);
  }

  /* ---------- 光 ---------- */
  const hemi = new THREE.HemisphereLight('#E8A89A', '#3A2A30', 1.4); scene.add(hemi);
  const dir = new THREE.DirectionalLight('#FFD0A8', 0.6); scene.add(dir, dir.target);
  // 屋台の明かりは3つを使い回す（近い3軒ぶん。奥の屋台は、近づくと灯る）
  const warm = [0, 1, 2].map(() => { const l = new THREE.PointLight('#FFB468', 0, 9, 1.5); scene.add(l); return l; });
  const kunLight = new THREE.PointLight('#FFD6A8', 7, 6, 1.5); scene.add(kunLight);

  /* ---------- 横丁の形 ---------- */
  const GAP = 7, stallZ = i => -7 - i * GAP, side = i => i % 2 ? -1 : 1;   // i＝屋台（0から）
  const Z_END = stallZ(N - 1) - 9;
  // 空：上と下の色のまるい幕。カメラについてくる
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; uniform vec3 a; uniform vec3 b; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-0.02, 0.5, h)), 1.0); }',
  });
  const heaven = new THREE.Group(); scene.add(heaven);
  add(new THREE.SphereGeometry(100, 32, 20), skyMat, 0, 0, 0, heaven).renderOrder = -10;
  const starMat = new THREE.PointsMaterial({ color: '#FFF4D6', size: 0.45, fog: false, transparent: true, depthWrite: false });
  { const n = 520, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, e = 0.12 + rnd() * 1.2; p.set([Math.sin(a) * Math.cos(e) * 90, Math.sin(e) * 90, Math.cos(a) * Math.cos(e) * 90], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); heaven.add(new THREE.Points(g, starMat)); }
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const orb = (color, r) => {
    const g = new THREE.Group(); heaven.add(g);
    add(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }), 0, 0, 0, g);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, fog: false, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(r * 7); g.add(sp); return g;
  };
  const moon = orb('#FFF0C8', 3.4), sun = orb('#FFE0A0', 5);

  // 遠くの山（夜明けに見えてくる）
  const hillMat = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false });
  for (const [x, w, hh] of [[-34, 30, 13], [-10, 20, 7], [14, 24, 9], [40, 32, 15]]) add(new THREE.SphereGeometry(1, 32, 12), hillMat, x, -3, -76, heaven).scale.set(w, hh, 4);

  // 石畳
  const paveTex = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#4A4350'; x.fillRect(0, 0, w, h); let k = 3; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
    for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) {
      const v = 92 + r() * 34; x.fillStyle = `rgb(${v + 6},${v - 4},${v})`; x.beginPath();
      x.roundRect(i * 128 + (j % 2) * 64 + 4, j * 64 + 4, 120, 56, 9); x.fill();
    }
  });
  paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping; const LEN = 34 - Z_END + 40; paveTex.repeat.set(30, LEN / 2.4);
  const ground = add(new THREE.PlaneGeometry(72, LEN), std('#ffffff', { map: paveTex, roughness: 0.6 }), 0, 0, 20 - LEN / 2); ground.rotation.x = -Math.PI / 2;

  // 両わきの長屋（窓の明かりつき。4種類を使い回す）
  const wallTex = v => canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = ['#5A4032', '#4E3A38', '#63493A', '#46363A'][v]; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(0,0,0,0.22)'; for (let i = 0; i < w; i += 16) x.fillRect(i, 0, 3, h);
    windows(x, v, false);
  });
  const windows = (x, v, light) => {
    for (const [wx, wy, ww, wh, on] of [[24, 40, 88, 62, v !== 1], [146, 40, 88, 62, v !== 2], [30, 156, 100, 100, v !== 3], [156, 160, 70, 60, v % 2 === 0]]) {
      x.fillStyle = on ? (v === 3 ? '#FFC27A' : '#FFDC9C') : (light ? '#000' : '#2A2230'); x.fillRect(wx, wy, ww, wh);
      x.fillStyle = light ? '#000' : '#33231A'; for (let i = 0; i <= 4; i++) x.fillRect(wx + (ww - 4) * i / 4, wy, 4, wh); for (let j = 0; j <= 2; j++) x.fillRect(wx, wy + (wh - 4) * j / 2, ww, 4);
    }
  };
  const wallMats = [0, 1, 2, 3].map(v => std('#ffffff', { map: wallTex(v), emissive: '#FFB060', emissiveIntensity: 0.9, emissiveMap: canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); windows(x, v, true); }) }));
  { const houses = [[], [], [], []], mt = new THREE.Matrix4();
    for (const sx of [-1, 1]) for (let z = 7; z > Z_END - 16;) {
      const w = 3.4 + rnd() * 1.6, h = 3.6 + rnd() * 2.2; houses[Math.floor(rnd() * 4)].push([sx * (7.6 + rnd() * 0.7), h, z - w / 2, w]); z -= w + 0.1;
    }
    const all = houses.flat(), wall = new THREE.BoxGeometry(1, 1, 1), roofM = std('#2B2A38', { roughness: 0.7 });
    houses.forEach((list, v) => { const im = new THREE.InstancedMesh(wall, wallMats[v], list.length); im.frustumCulled = false;
      list.forEach(([x, h, z, w], i) => im.setMatrixAt(i, mt.makeScale(4, h, w).setPosition(x, h / 2, z))); scene.add(im); });
    const rg = new THREE.CylinderGeometry(0.02, 0.72, 1, 4, 1); rg.rotateY(Math.PI / 4);
    const im = new THREE.InstancedMesh(rg, roofM, all.length); im.frustumCulled = false;
    all.forEach(([x, h, z, w], i) => im.setMatrixAt(i, mt.makeScale(4.9, 1.5, w * 1.04).setPosition(x, h + 0.72, z))); scene.add(im);
  }

  // 横丁の上にわたした、ちょうちんの列
  const lampTex = canvasTex(8, 64, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3A2418'); g.addColorStop(0.13, '#3A2418'); g.addColorStop(0.14, '#B89880'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.86, '#B89880'); g.addColorStop(0.87, '#3A2418'); g.addColorStop(1, '#3A2418');
    x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(80,30,10,0.22)'; for (let y = 12; y < 54; y += 6) x.fillRect(0, y, w, 1.5);
  });
  { const pts = [], cols = [], wire = [];
    for (let z = 2.5, r = 0; z > Z_END - 14; z -= 3.5, r++) {
      const H = 5.3; let prev = null;
      for (let k = 0; k <= 8; k++) {
        const t = k / 8 * 2 - 1, p = new THREE.Vector3(t * 5.4, H - (1 - t * t) * 0.8, z + (r % 2 ? t : -t) * 0.8);
        if (prev) wire.push(prev, p); prev = p; if (k % 2) { pts.push(p); cols.push(new THREE.Color((k + r * 2) % 4 === 1 ? '#FF5A3A' : '#FFC878')); }
      }
    }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: '#1A1420' })));
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 16, 12), new THREE.MeshBasicMaterial({ map: lampTex, toneMapped: false }), pts.length), mt = new THREE.Matrix4(); im.frustumCulled = false;
    pts.forEach((p, i) => { im.setMatrixAt(i, mt.makeScale(1, 1.25, 1).setPosition(p.x, p.y - 0.28, p.z)); im.setColorAt(i, cols[i]); }); scene.add(im);
    const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p.x, p.y - 0.28, p.z)));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols.flatMap(c => [c.r, c.g, c.b]), 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex, size: 1.5, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })));
  }

  // 大きなちょうちん（門と屋台で使う）
  const chochinTex = word => canvasTex(256, 128, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#B8241B'); g.addColorStop(0.5, '#F0523E'); g.addColorStop(1, '#B8241B'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(90,10,6,0.35)'; x.lineWidth = 2; for (let y = 8; y < h; y += 12) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    x.fillStyle = '#1A0E08'; for (const u of [0.25, 0.75]) tateGaki(x, word, w * u, 18, h - 36, 30);
  });
  const chochinMats = ['ちくわ', 'おでん', 'βの味'].map(w => { const t = chochinTex(w); return std('#ffffff', { map: t, emissive: '#FF7A50', emissiveMap: t, emissiveIntensity: 1.1 }); });
  const swings = [];
  function chochin(parent, x, y, z, k, size = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(size); parent.add(g);
    add(new THREE.SphereGeometry(0.32, 24, 16), chochinMats[k % 3], 0, -0.6, 0, g).scale.y = 1.3;
    for (const yy of [-0.19, -1.01]) add(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16), M.woodDark, 0, yy, 0, g);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FF6A3D', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(2.1); sp.position.y = -0.6; g.add(sp);
    swings.push({ o: g, ph: x * 1.7 + z, k: 0.06 }); return g;
  }

  /* ---------- 入口の門 ---------- */
  const gate = new THREE.Group(); scene.add(gate);
  for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.17, 0.2, 4.6, 16), M.red, sx * 2.5, 2.3, 0, gate); box(0.6, 0.3, 0.6, M.woodDark, sx * 2.5, 0.15, 0, gate); chochin(gate, sx * 1.75, 3.35, 0.15, sx > 0 ? 0 : 1); }
  box(6.4, 0.24, 0.5, M.red, 0, 4.6, 0, gate); box(6.9, 0.16, 0.8, M.woodDark, 0, 4.85, 0, gate); box(5, 0.16, 0.3, M.red, 0, 3.42, 0, gate);
  const signTex = canvasTex(1024, 220, (x, w, h) => {
    x.fillStyle = '#2A1810'; x.fillRect(0, 0, w, h); x.strokeStyle = '#E9A55B'; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24);
    x.fillStyle = '#FFE3A8'; yokoGaki(x, 'ちくわ横丁', w / 2, h / 2 + 4, w - 120, 150);
  });
  box(4.1, 0.9, 0.12, M.woodDark, 0, 4.0, 0.08, gate);
  add(new THREE.PlaneGeometry(4, 0.86), std('#ffffff', { map: signTex, emissive: '#FFC070', emissiveMap: signTex, emissiveIntensity: 0.8 }), 0, 4.0, 0.15, gate);

  /* ---------- 屋台 ---------- */
  const ringGeo = new THREE.LatheGeometry([[0.06, -0.25], [0.1, -0.25], [0.1, 0.25], [0.06, 0.25], [0.06, -0.25]].map(p => new THREE.Vector2(p[0], p[1])), 20);
  const chikuwaMat = std('#C9772E', { roughness: 0.6 });
  const CLOTH = ['#24386E', '#8E2A2A', '#2C5A4C', '#6A3A6E', '#9A5A1E'], ROOF = ['#3B2A22', '#2E3448', '#4A2A28'];
  const stateOf = g => g.dev ? 'dev' : (g.lock && !cardTop.isUnlocked(g)) ? 'lock' : 'open';
  const LABEL = { dev: '準備中', lock: '限定', open: '遊べる' };
  const tane = [], stalls = [];

  // カウンターの上のもの（4種類）
  function ware(kind, p) {
    if (kind === 0) {           // おでん鍋
      const g = new THREE.Group(); g.position.set(0, 1.08, 0.12); p.add(g);
      box(1.7, 0.3, 0.04, M.metal, 0, 0.15, 0.36, g); box(1.7, 0.3, 0.04, M.metal, 0, 0.15, -0.36, g); box(0.04, 0.3, 0.76, M.metal, 0.85, 0.15, 0, g); box(0.04, 0.3, 0.76, M.metal, -0.85, 0.15, 0, g);
      add(new THREE.PlaneGeometry(1.68, 0.72), M.dashi, 0, 0.24, 0, g).rotation.x = -Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const o = new THREE.Group(); o.position.set(-0.63 + (i % 4) * 0.42, 0.27, i < 4 ? -0.17 : 0.17); o.rotation.y = rnd() * 3; g.add(o);
        if (i % 4 === 0) add(new THREE.CylinderGeometry(0.15, 0.15, 0.13, 20), M.daikon, 0, 0, 0, o);
        else if (i % 4 === 1) add(new THREE.SphereGeometry(0.11, 16, 12), M.egg, 0, 0.02, 0, o).scale.set(1, 0.85, 1.3);
        else if (i % 4 === 2) add(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 3), M.konnyaku, 0, 0.02, 0, o);
        else { const c = add(ringGeo, chikuwaMat, 0, 0.03, 0, o); c.rotation.z = Math.PI / 2; c.scale.setScalar(0.85); }
        tane.push({ o, y: 0.27, ph: rnd() * 6 });
      }
    } else if (kind === 1) {    // 串焼き
      box(1.8, 0.2, 0.5, M.woodDark, 0, 1.18, 0.15, p); box(1.68, 0.04, 0.38, M.coal, 0, 1.27, 0.15, p);
      for (let i = 0; i < 7; i++) {
        const g = new THREE.Group(); g.position.set(-0.72 + i * 0.24, 1.36, 0.2); g.rotation.x = 0.12; p.add(g);
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6), M.stick, 0, 0, 0.08, g).rotation.x = Math.PI / 2;
        for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(0.075, 12, 9), k % 2 ? M.negi : M.meat, 0, 0, -0.22 + k * 0.13, g).scale.y = 0.8;
      }
    } else if (kind === 2) {    // びんと湯のみ
      for (let i = 0; i < 5; i++) { const x = -0.8 + i * 0.22; add(new THREE.CylinderGeometry(0.075, 0.08, 0.42, 16), i % 2 ? M.bin : M.meat, x, 1.29, -0.05, p); add(new THREE.CylinderGeometry(0.03, 0.05, 0.18, 12), i % 2 ? M.bin : M.meat, x, 1.58, -0.05, p); add(new THREE.CylinderGeometry(0.081, 0.081, 0.16, 16), M.white, x, 1.28, -0.05, p); }
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 16), M.white, 0.45 + i * 0.26, 1.16, 0.3, p);
    } else {                    // どんぶり
      for (let i = 0; i < 3; i++) {
        const x = -0.62 + i * 0.62; add(new THREE.CylinderGeometry(0.24, 0.12, 0.2, 24), M.red, x, 1.18, 0.15, p); add(new THREE.CylinderGeometry(0.215, 0.215, 0.02, 24), M.dashi, x, 1.28, 0.15, p);
        const c = add(ringGeo, chikuwaMat, x, 1.32, 0.15, p); c.rotation.set(0, i, Math.PI / 2); c.scale.setScalar(0.55); add(new THREE.SphereGeometry(0.06, 12, 8), M.daikon, x + 0.08, 1.3, 0.25, p);
      }
    }
  }

  GAMES.forEach((game, i) => {
    const g = new THREE.Group(), s = side(i); g.position.set(s * 3.35, 0, stallZ(i)); g.rotation.y = -s * 0.72; scene.add(g);
    const roofM = std(ROOF[i % 3]);
    box(3, 0.98, 1.1, M.wood, 0, 0.49, 0, g); for (let k = -2; k <= 2; k++) box(0.05, 0.9, 0.03, M.woodDark, k * 0.68, 0.49, 0.56, g);
    box(3.3, 0.1, 1.35, M.woodLight, 0, 1.03, 0.05, g);
    for (const sx of [-1, 1]) for (const z of [-0.5, 0.6]) add(new THREE.CylinderGeometry(0.055, 0.055, 2.2, 10), M.wood, sx * 1.48, 2.1, z, g);
    const r1 = box(3.9, 0.1, 1.2, roofM, 0, 3.42, 0.52, g); r1.rotation.x = 0.36; const r2 = box(3.9, 0.1, 1.2, roofM, 0, 3.42, -0.52, g); r2.rotation.x = -0.36;
    box(3.2, 1.9, 0.06, M.woodDark, 0, 2.1, -0.56, g);
    ware(i % 4, g);
    // 奥の絵（ゲームのサムネイル）
    const pic = document.createElement('canvas'); pic.width = 160; pic.height = 90; const px = pic.getContext('2d');
    const small = document.createElement('canvas'); small.width = 20; small.height = 11; const sx2 = small.getContext('2d');
    const picTex = new THREE.CanvasTexture(pic); picTex.colorSpace = THREE.SRGBColorSpace; picTex.magFilter = THREE.NearestFilter; picTex.generateMipmaps = false; picTex.minFilter = THREE.LinearFilter;
    box(2.36, 1.36, 0.05, M.woodLight, 0, 2.02, -0.5, g);
    add(new THREE.PlaneGeometry(2.24, 1.26), new THREE.MeshBasicMaterial({ map: picTex }), 0, 2.02, -0.465, g);
    const drawPic = t => {
      try { px.save(); game.draw(px, t); } catch (e) { /* 絵が描けなくても、屋台は出す */ } px.restore();
      if (stateOf(game) !== 'open') {        // 開発中・鍵つきは、カードと同じようにぼかす
        sx2.drawImage(pic, 0, 0, 20, 11); px.imageSmoothingEnabled = true; px.drawImage(small, 0, 0, 160, 90); px.fillStyle = 'rgba(24,18,30,0.42)'; px.fillRect(0, 0, 160, 90);
      }
      picTex.needsUpdate = true;
    };
    drawPic(0.6);
    // のれん
    const nt = canvasTex(1024, 190, (x, w, h) => {
      x.fillStyle = CLOTH[i % 5]; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(0, 0, w, 12);
      x.fillStyle = '#FFF2D8'; yokoGaki(x, game.title, w / 2, h / 2 + 6, w - 90, 112);
      x.globalCompositeOperation = 'destination-out'; for (let k = 1; k < 5; k++) x.fillRect(w * k / 5 - 2, h * 0.62, 5, h);
      x.globalCompositeOperation = 'source-over';
    });
    const np = new THREE.Group(); np.position.set(0, 3.2, 0.98); g.add(np); box(3.3, 0.06, 0.06, M.woodDark, 0, 0, 0, np);
    add(new THREE.PlaneGeometry(3.15, 0.58), std('#ffffff', { map: nt, side: THREE.DoubleSide, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: nt, emissiveIntensity: 0.16 }), 0, -0.3, 0.01, np);
    swings.push({ o: np, ph: i * 1.3, k: 0.05, x: true });
    chochin(g, -1.75, 3.2, 0.85, i); chochin(g, 1.75, 3.2, 0.85, i + 1);
    // 立て看板（ジャンルと、遊べるかどうか）
    const at = canvasTex(160, 400, (x, w, h) => {
      const st = stateOf(game); x.fillStyle = '#FFE9BE'; x.fillRect(0, 0, w, h); x.strokeStyle = '#4A2E1B'; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12);
      x.fillStyle = '#2A1810'; tateGaki(x, game.kicker, w / 2, 26, h - 120, 54);
      x.fillStyle = st === 'dev' ? '#7A6E68' : st === 'lock' ? '#3A5BA8' : '#D23A2C'; x.fillRect(20, h - 80, w - 40, 56); x.fillStyle = '#FFF6E6'; yokoGaki(x, LABEL[st], w / 2, h - 50, w - 56, 38);
    });
    const sm = std('#ffffff', { map: at, emissive: '#FFD090', emissiveMap: at, emissiveIntensity: 0.6 });
    const an = add(new THREE.BoxGeometry(0.5, 1.25, 0.24), [M.woodDark, M.woodDark, M.woodDark, M.woodDark, sm, M.woodDark], s * 1.35, 0.68, 0.98, g);
    const sh = add(new THREE.PlaneGeometry(5, 3.4), new THREE.MeshBasicMaterial({ map: glowTex, color: '#000', transparent: true, opacity: 0.55, depthWrite: false }), 0, 0.012, 0, g); sh.rotation.x = -Math.PI / 2;
    const hitBox = add(new THREE.BoxGeometry(3.7, 3.7, 1.9), new THREE.MeshBasicMaterial({ visible: false }), 0, 1.85, 0.1, g); hitBox.userData.stall = i;
    stalls.push({ g, hitBox, drawPic, redraw: at.userData.redraw, light: g.localToWorld(new THREE.Vector3(0, 2.3, 2.5)) });
  });
  scene.updateMatrixWorld(); stalls.forEach(s => s.light.copy(s.g.localToWorld(new THREE.Vector3(0, 2.3, 2.5))));
  addEventListener('chikuwa-unlock', e => { GAMES.forEach((g, i) => { if (g.order === e.detail) { stalls[i].redraw(); stalls[i].drawPic(0.6); } }); once(); });

  // 湯気（いまの屋台のまわりだけ）
  const steam = [];
  for (let i = 0; i < 9; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 })); scene.add(sp); steam.push({ sp, ph: i / 9, x: (rnd() - 0.5) * 1.5 }); }

  /* ---------- ちくわくん ---------- */
  const kun = new THREE.Group(); scene.add(kun);
  const body = new THREE.Group(); kun.add(body);
  const R = 0.42, RI = 0.25, Y0 = 0.28, Y1 = 1.36, RB = 0.05, BULGE = 0.05;
  // 体：本物のちくわのように、ふちが丸い1本の筒（外がわ→上の切り口→穴の中→下の切り口）。
  // 表面は焼き目のまだら・小さな穴・油のつや。形も少しだけゆがませる
  const prof = [];   // [r, y, 場所]
  const arc = (cx, cy, a0, a1, zone, n = 6) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; prof.push([cx + Math.cos(a) * RB, cy + Math.sin(a) * RB, zone]); } };
  prof.push([(R + RI) / 2, Y0, 'rim']);
  arc(R - RB, Y0 + RB, -Math.PI / 2, 0, 'rim');
  for (let i = 1; i < 96; i++) { const y = Y0 + RB + (Y1 - Y0 - 2 * RB) * i / 96; prof.push([R * (1 + BULGE * Math.sin(Math.PI * (y - Y0) / (Y1 - Y0))), y, 'out']); }
  arc(R - RB, Y1 - RB, 0, Math.PI / 2, 'rim');
  arc(RI + RB, Y1 - RB, Math.PI / 2, Math.PI, 'rim');
  for (let i = 1; i < 12; i++) prof.push([RI, Y1 - RB - (Y1 - Y0 - 2 * RB) * i / 12, 'in']);
  arc(RI + RB, Y0 + RB, Math.PI, Math.PI * 1.5, 'rim');
  prof.push([(R + RI) / 2, Y0, 'rim']);
  // 筒の長さにそった位置（テクスチャの v）
  const lens = [0]; for (let i = 1; i < prof.length; i++) lens.push(lens[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const total = lens[lens.length - 1];
  const SEG = 200;
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  const vnoise = (x, y, px) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const X0 = ((xi % px) + px) % px, X1 = (X0 + 1) % px;
    const a = hash(X0, yi), b = hash(X1, yi), c = hash(X0, yi + 1), d = hash(X1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (u, v, f) => { let s = 0, amp = 0.5, n = 0; for (let o = 0; o < 5; o++) { s += vnoise(u * f, v * f, f) * amp; n += amp; amp *= 0.5; f *= 2; } return s / n; };
  const cl = x => Math.max(0, Math.min(1, x));
  const sstep = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  // 焼き皮の水ぶくれ：近い点までの距離で、丸いふくらみを作る（u は1周でつながる）
  const blister = (u, t, f, seed) => {
    const x = u * f, y = t * f * 0.42, xi = Math.floor(x), yi = Math.floor(y); let m = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = ((xi + dx) % f + f) % f, Y = yi + dy;
      const rr = 0.35 + hash(X + seed, Y + 9.2) * 0.65;   // ふくらみの大きさはばらばら
      const px = xi + dx + 0.15 + hash(X + seed, Y) * 0.7 - x, py = Y + 0.15 + hash(X + 5.1, Y + seed) * 0.7 - y;
      m = Math.min(m, Math.sqrt(px * px + py * py) / rr);
    }
    return Math.pow(cl(1 - m), 0.6);
  };
  /* 皮の様子。焼けぐあい burn（まんなかが焼けて、両はしは白い）・高さ h・焦げ char */
  const skin = (u, t) => {
    const n1 = fbm(u, t * 1.6, 5), n2 = fbm(u + 0.37, t * 3 + 3.1, 18);
    const tt = t + (n1 - 0.5) * 0.16;
    const burn = sstep(0.13, 0.25, tt) * (1 - sstep(0.75, 0.87, tt));
    const bl = Math.max(blister(u, t, 11, 1.3), blister(u, t, 24, 7.7) * 0.6);
    // たてに細かく寄ったしわ
    const wr = 1 - Math.abs(2 * fbm(u + n1 * 0.03, t * 1.3 + 8, 36) - 1);
    return { n1, n2, burn, bl, wr, h: burn * (bl * 0.4 + wr * 0.12) + n2 * 0.12 };
  };
  const bodyGeo = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), SEG, Math.PI);
  { // v を長さにそろえ、外がわだけ少しでこぼこに（角度でつながる波なので、つなぎ目が出ない）
    const pos = bodyGeo.attributes.position, uv = bodyGeo.attributes.uv;
    for (let k = 0; k < pos.count; k++) {
      const i = k % prof.length;   // three の LatheGeometry は 1周ごとに prof の数だけ並ぶ
      uv.setY(k, lens[i] / total);
      if (prof[i][2] !== 'out') continue;
      const x = pos.getX(k), z = pos.getZ(k), y = pos.getY(k), a = Math.atan2(x, z);
      const uu = uv.getX(k) % 1, t = (y - Y0) / (Y1 - Y0);
      const face = Math.exp(-((a * a) / 0.16 + (y - 0.8) * (y - 0.8) / 0.025));   // 目と口のところは平らに
      const w = 1 + 0.012 * Math.sin(3 * a + 1.3) + 0.008 * Math.sin(5 * a + y * 9) * (1 - face) + (skin(uu, t).h - 0.2) * 0.03 * (1 - face * 0.85);
      pos.setX(k, x * w); pos.setZ(k, z * w);
    }
    bodyGeo.computeVertexNormals();
    // 1周のつなぎ目で、向きをそろえる
    const nor = bodyGeo.attributes.normal, P = prof.length;
    for (let i = 0; i < P; i++) {
      const e = SEG * P + i, v = new THREE.Vector3(nor.getX(i) + nor.getX(e), nor.getY(i) + nor.getY(e), nor.getZ(i) + nor.getZ(e)).normalize();
      nor.setXYZ(i, v.x, v.y, v.z); nor.setXYZ(e, v.x, v.y, v.z);
    }
  }
  // テクスチャ：色・でこぼこ（同じノイズから）。u＝まわり（0.5 が正面）、v＝筒にそった長さ
  const TW = 1024, TH = 512;
  const rowInfo = []; // 行ごとに、場所と高さ（0＝下、1＝上）
  for (let j = 0; j < TH; j++) {
    const L = (j + 0.5) / TH * total; let i = 1; while (i < lens.length - 1 && lens[i] < L) i++;
    const f = (L - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
    const y = prof[i - 1][1] + (prof[i][1] - prof[i - 1][1]) * f;
    rowInfo.push({ zone: prof[i][2] === prof[i - 1][2] ? prof[i][2] : 'rim', t: (y - Y0) / (Y1 - Y0) });
  }
  const mixc = (c1, c2, k) => [c1[0] + (c2[0] - c1[0]) * k, c1[1] + (c2[1] - c1[1]) * k, c1[2] + (c2[2] - c1[2]) * k];
  const FLESH = [248, 232, 200], GOLD = [232, 164, 82], BROWN = [196, 112, 46], CHAR = [140, 72, 28], BLUSH = [240, 122, 104], INNER = [226, 200, 160];
  const colC = document.createElement('canvas'); colC.width = TW; colC.height = TH;
  const bumpC = document.createElement('canvas'); bumpC.width = TW; bumpC.height = TH;
  { const cx = colC.getContext('2d'), bx = bumpC.getContext('2d');
    const ci = cx.createImageData(TW, TH), bi = bx.createImageData(TW, TH);
    for (let j = 0; j < TH; j++) {
      const { zone, t } = rowInfo[j];
      for (let i = 0; i < TW; i++) {
        const u = i / TW;
        const pore = hash(i * 1.7, j * 2.3);
        let c, bump;
        if (zone === 'out') {
          const { n1, n2, burn, bl, h } = skin(u, t);
          // 白い身は、すこし赤みのむら。焼けた皮は金茶から茶へ、水ぶくれの頭は焦げる
          c = mixc(FLESH, [240, 208, 164], cl((n1 - 0.4) * 1.1));
          c = mixc(c, GOLD, cl(burn * (0.75 + n2 * 0.6)));
          c = mixc(c, BROWN, cl(burn * (bl * 0.45 + (n1 - 0.4) * 1.1)));
          c = mixc(c, CHAR, cl(burn * (bl * n1 * 2.2 - 0.7) * 1.1));
          // ほっぺ（正面の左右）。まわりは焼き目をうすくして、顔を見やすく
          const fa = (u - 0.5) * 6.283, fy = (t - 0.5) * 1.08;
          c = mixc(c, [240, 184, 108], Math.exp(-(fa * fa / 0.3 + fy * fy / 0.03)) * 0.6);
          const da = Math.abs(fa) - 0.5, dy = fy + 0.065;
          c = mixc(c, BLUSH, Math.exp(-(da * da / 0.012 + dy * dy / 0.0016)) * 0.75);
          bump = 0.15 + h * 0.8;
          if (pore > 0.996) { c = mixc(c, [170, 112, 66], 0.3); bump -= 0.15; }   // すり身の気泡
        } else {
          const n1 = fbm(u, t * 2.2, 5), n2 = fbm(u + 0.37, t * 3 + 3.1, 40);
          c = zone === 'in' ? mixc(INNER, [186, 140, 96], n1 * 0.8) : mixc(FLESH, [222, 172, 132], cl((n1 - 0.35) * 1.2));
          bump = 0.3 + n2 * 0.5;
          if (pore > 0.99) { c = mixc(c, [190, 146, 100], 0.35); bump -= 0.2; }   // 切り口の気泡
        }
        const k = (j * TW + i) * 4;
        ci.data[k] = c[0]; ci.data[k + 1] = c[1]; ci.data[k + 2] = c[2]; ci.data[k + 3] = 255;
        const g = cl(bump) * 255; bi.data[k] = bi.data[k + 1] = bi.data[k + 2] = g; bi.data[k + 3] = 255;
      }
    }
    cx.putImageData(ci, 0, 0); bx.putImageData(bi, 0, 0);
  }
  const colTex = new THREE.CanvasTexture(colC); colTex.colorSpace = THREE.SRGBColorSpace; colTex.anisotropy = 4; colTex.flipY = false; colTex.wrapS = THREE.RepeatWrapping;   // 1行目＝v 0
  const bumpTex = new THREE.CanvasTexture(bumpC); bumpTex.flipY = false; bumpTex.wrapS = THREE.RepeatWrapping;
  // つやに映りこむ景色（屋台の明かり・ちょうちん・月）。ちくわくんだけに使う
  const wetEnv = (() => {
    const es = new THREE.Scene(); es.background = new THREE.Color('#0B0D1C');
    const lamp = (color, power, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    lamp('#FFC98A', 9, 2.2, 1.2, -4, 2.5, 2.5); lamp('#FF6A3D', 5, 1, 1.6, -3, 1, 4.5); lamp('#BFD0FF', 5, 1.4, 2.6, 4.5, 3, 3); lamp('#FFE2B8', 3, 5, 1, 0, 5, 1); lamp('#5A2A18', 1, 12, 12, 0, -4, 0);
    const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(es, 0.02).texture; pm.dispose(); return t;
  })();
  const wet = o => new THREE.MeshPhysicalMaterial(Object.assign({ roughness: 0.55, clearcoat: 0.45, clearcoatRoughness: 0.35, envMap: wetEnv, envMapIntensity: 0.55 }, o));
  const bodyMat = wet({ map: colTex, bumpMap: bumpTex, bumpScale: 1.4, side: THREE.DoubleSide });
  add(bodyGeo, bodyMat, 0, 0, 0, body);
  // 顔（焼き皮の正面）。まるい黒目と、小さなにっこり口
  const onSurf = (mesh, a, y, out = 0.005) => { const d = R * (1 + BULGE) + out; mesh.position.set(Math.sin(a) * d, y, Math.cos(a) * d); mesh.rotation.y = a; body.add(mesh); return mesh; };
  const eyeMat = wet({ color: '#2A1710', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [-0.27, 0.27].map(a => {
    const e = onSurf(new THREE.Group(), a, 0.85, -0.004);
    add(new THREE.SphereGeometry(0.066, 28, 20), eyeMat, 0, 0, 0, e).scale.z = 0.45;
    // きらっとした光（大と小）
    const h1 = add(new THREE.SphereGeometry(0.021, 14, 10), white, -0.02, 0.026, 0.024, e), h2 = add(new THREE.SphereGeometry(0.01, 12, 8), white, 0.022, -0.022, 0.025, e);
    h1.scale.z = h2.scale.z = 0.4;
    e.scale.y = 1.12;
    return e;
  });
  const mouth = onSurf(new THREE.Group(), 0, 0.77, 0.002);
  add(new THREE.TorusGeometry(0.038, 0.0105, 10, 24, Math.PI), std('#6A2E14', { roughness: 0.4 }), 0, 0, 0, mouth).rotation.z = Math.PI;
  for (const x of [-0.038, 0.038]) add(new THREE.SphereGeometry(0.0105, 10, 8), std('#6A2E14', { roughness: 0.4 }), x, 0, 0, mouth);
  // 腕と足（すり身のまま）
  const limb = wet({ color: '#F3DDB2' });
  const arms = [-1, 1].map(sx => {
    const p = new THREE.Group(); p.position.set(sx * (R + 0.02), 0.78, 0); body.add(p);
    const a = add(new THREE.CapsuleGeometry(0.055, 0.24, 6, 10), limb, 0, -0.16, 0, p);
    add(new THREE.SphereGeometry(0.07, 12, 10), limb, 0, -0.32, 0, p);
    a.userData.side = sx; return p;
  });
  const legs = [-1, 1].map(sx => { const l = add(new THREE.CapsuleGeometry(0.07, 0.14, 6, 10), limb, sx * 0.16, 0.17, 0, kun); return l; });
  kun.traverse(m => { if (m.isMesh) m.castShadow = true; });   // 顔に屋台の影が落ちないように、影は受けない
  const hit = add(new THREE.CylinderGeometry(0.55, 0.55, 1.6, 12), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.8, 0, kun); // タップの当たり

  const blob = add(new THREE.CircleGeometry(0.62, 28), new THREE.MeshBasicMaterial({ map: glowTex, color: '#000', transparent: true, opacity: 0.8, depthWrite: false }), 0, 0.02, 0);
  blob.rotation.x = -Math.PI / 2;

  // 紙吹雪
  const confetti = [], confGeo = new THREE.PlaneGeometry(0.07, 0.11), confCols = ['#F0523E', '#F3DDB2', '#E9A55B', '#6FC3B2', '#FFD84A', '#9B7BD8'];
  function burst(p) {
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: confCols[i % 6], side: THREE.DoubleSide, transparent: true })); m.position.copy(p); scene.add(m);
      const a = Math.random() * 6.283, s = 1.5 + Math.random() * 2.5;
      confetti.push({ m, v: new THREE.Vector3(Math.cos(a) * s * 0.5, 3 + Math.random() * 3, Math.sin(a) * s * 0.35), sx: Math.random() * 9, sy: Math.random() * 9, life: 1.8 + Math.random() * 0.6 });
    }
  }

  /* ---------- 場面ごとの、カメラとちくわくんの位置 ---------- */
  let poses = [], W = 1, H = 1;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; renderer.setSize(W, H, false);
    camera.aspect = W / H; const tall = camera.aspect < 0.9; camera.fov = tall ? 50 : 36;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const far = clamp(3.3 / tanH, 13, 14), near = clamp(2.15 / tanH, 7.8, 10.5);
    // ox・oy：絵を画面のどちらへ寄せるか（文字の場所をあける）。画面の幅・高さに対する割合
    poses = [{ cam: V(0, 1.7, far), look: V(0, 2.6, 0), kun: V(tall ? 0 : 1.25, 0, tall ? 3 : 1.8), ox: 0, oy: tall ? -0.13 : -0.1 }];
    for (let i = 0; i < N; i++) {
      const s = side(i), z = stallZ(i);
      poses.push({ cam: V(0, 1.9, z + near), look: V(s * (tall ? 2.25 : 2.3), tall ? 1.75 : 1.6, z + 0.4), kun: V(s * (tall ? 1.25 : 0.8), 0, z + (tall ? 2.2 : 1.2)), ox: tall ? 0 : s * 0.2, oy: tall ? 0.2 : 0 });
    }
    poses.push({ cam: V(0, 1.6, Z_END + 7), look: V(0, 2.3, Z_END - 6), kun: V(0, 0, Z_END - (tall ? 2.5 : 2)), ox: 0, oy: tall ? 0.18 : 0.21 });
  }
  const P = { cam: V(0, 0, 0), look: V(0, 0, 0), kun: V(0, 0, 0), ox: 0, oy: 0 };
  function poseAt(p) {
    const i = clamp(Math.floor(p), 0, LAST - 1), k = p - i, e = ease(k), a = poses[i], b = poses[i + 1];
    P.cam.lerpVectors(a.cam, b.cam, k); P.look.lerpVectors(a.look, b.look, e); P.kun.lerpVectors(a.kun, b.kun, k); P.kun.x = a.kun.x + (b.kun.x - a.kun.x) * e;
    P.ox = a.ox + (b.ox - a.ox) * e; P.oy = a.oy + (b.oy - a.oy) * e;
  }

  /* ---------- さわる ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), look2 = new THREE.Vector2();
  let jumpT = -1, talkT = 0, line = 0;
  const LINES = ['いらっしゃい！', 'ちくわは穴が命！', 'あったかいの、あるよ', 'つまみ食いしてって', '横丁、おくまで行こ！', 'のびーる、ちくわ！', 'おでん、しみてるよ'];
  function pick(e) {
    ptr.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1); ray.setFromCamera(ptr, camera);
    const h = ray.intersectObjects([hit, ...stalls.map(s => s.hitBox)], false); return h.length ? h[0].object : null;
  }
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; look2.set(e.clientX / W * 2 - 1, e.clientY / H * 2 - 1); canvas.style.cursor = e.target === canvas && pick(e) ? 'pointer' : ''; }, { passive: true });
  canvas.addEventListener('click', e => {
    const o = pick(e); if (!o) return;
    if (o === hit) { if (jumpT < 0 && !still) { jumpT = 0; burst(kun.position.clone().add(V(0, 1.4, 0))); } say(LINES[line++ % LINES.length]); once(); }
    else stops[o.userData.stall].scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  });
  let talkTimer = 0;
  function say(text) { bubble.textContent = text; bubble.classList.add('on'); talkT = 2.6; if (still) { clearTimeout(talkTimer); talkTimer = setTimeout(() => bubble.classList.remove('on'), 2600); } }
  const headPos = V(0, 0, 0);

  /* ---------- 動き ---------- */
  let last = performance.now(), T = 0.6, pos = sceneAt(scrollY), phase = 0, walk = 0, picT = 0, yaw = 0;
  const camOff = new THREE.Vector2();
  function update(dt, t) {
    const target = sceneAt(scrollY), before = pos;
    pos = still ? target : pos + (target - pos) * (1 - Math.exp(-dt * 7)); if (Math.abs(target - pos) < 0.0004) pos = target;
    const v = dt > 0 && !still ? (pos - before) / dt : 0;          // 1秒あたりの場面の数
    poseAt(pos); paintText(pos);

    // 空と街
    const sky = skyAt(pos / LAST), c3 = (c, col) => col.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
    skyMat.uniforms.a.value.set(...sky[1]).divideScalar(255); skyMat.uniforms.b.value.set(...sky[2]).divideScalar(255); paintPage(sky);
    c3(sky[3], scene.fog.color); hillMat.color.copy(scene.fog.color).multiplyScalar(0.55); c3(sky[4], hemi.color); hemi.intensity = sky[5]; c3(sky[4], dir.color); dir.intensity = sky[5] * 0.7; starMat.opacity = sky[6];
    const q = pos / LAST; for (const m of wallMats) m.emissiveIntensity = 0.95 * sky[7];
    moon.position.set(16 - q * 26, 14 + Math.sin(clamp(q * 1.15, 0, 1) * Math.PI) * 26 - (q > 0.8 ? (q - 0.8) * 160 : 0), -80); moon.visible = q > 0.06 && q < 0.95;
    sun.position.set(0, -14 + ease((q - 0.82) / 0.18) * 24, -86); sun.visible = q > 0.82;

    // カメラ：指のほうへ少しだけ回り込む。文字の場所をあけて、絵をずらす
    camOff.x += (look2.x * 0.35 - camOff.x) * Math.min(1, dt * 3); camOff.y += (-look2.y * 0.15 - camOff.y) * Math.min(1, dt * 3);
    camera.position.set(P.cam.x + camOff.x, P.cam.y + camOff.y + Math.sin(phase * 2) * 0.02 * walk, P.cam.z); camera.lookAt(P.look);
    camera.setViewOffset(W, H, -P.ox * W, P.oy * H, W, H);
    heaven.position.set(camera.position.x, 0, camera.position.z); dir.position.set(-4, 9, P.cam.z + 5); dir.target.position.set(0, 0, P.cam.z - 6);

    // 屋台：近いものだけ出す。明かりは近い3軒へ
    const cur = pos - 1, base = Math.floor(cur);
    stalls.forEach((s, i) => { s.g.visible = i > cur - 1.9 && i < cur + 5.2; });
    warm.forEach((l, k) => { let i = base + ((k - base) % 3 + 3) % 3; const st = stalls[i]; l.intensity = st ? 24 * sky[7] * (1 - ease((i - cur - 1) / 1)) + 2 : 0; if (st) l.position.copy(st.light); });
    const near = stalls[clamp(Math.round(cur), 0, N - 1)];
    picT += dt; if (near && picT > 0.08 && Math.abs(cur - Math.round(cur)) < 0.5) { picT = 0; near.drawPic(t); }

    // ちくわくん：進むと歩く（奥を向く）。止まるとこちらを向く
    phase += clamp(Math.abs(v), 0, 1.6) * dt * 11; walk += (clamp(Math.abs(v) * 5, 0, 1) - walk) * Math.min(1, dt * 9);
    const lookYaw = clamp(look2.x * 0.5 - P.kun.x * 0.12, -0.5, 0.5), wantYaw = walk > 0.35 ? (v > 0 ? Math.PI * 0.86 : 0) : lookYaw;
    yaw += (wantYaw - yaw) * Math.min(1, dt * 7);
    let jy = 0, spin = 0, up = 0;
    if (jumpT >= 0) { jumpT += dt; const p = jumpT / 0.9; if (p >= 1) jumpT = -1; else { jy = Math.sin(p * Math.PI) * 1.1; spin = p * Math.PI * 2; up = 1; } }
    kun.position.copy(P.kun); kun.rotation.y = yaw + spin;
    body.position.y = jy + Math.abs(Math.sin(walk > 0.1 ? phase : t * 2.4)) * (0.04 + walk * 0.06);
    body.scale.set(1 + Math.sin(t * 4.8) * 0.012, 1 - Math.sin(t * 4.8) * 0.016 + up * 0.04, 1);
    body.rotation.z = Math.sin(walk > 0.1 ? phase : t * 1.3) * (0.035 + walk * 0.06); body.rotation.x = walk * 0.08;
    legs.forEach((l, i) => { const w = Math.sin(phase + i * Math.PI) * walk; l.position.set((i ? 1 : -1) * 0.16, 0.17 + jy + Math.max(0, w) * 0.09, w * 0.15); l.rotation.x = up ? (i ? 0.5 : -0.5) : -w * 0.7; });
    const wave = (t % 5) < 1.8 && walk < 0.3;
    arms.forEach((p, i) => {
      const s = i ? 1 : -1; let z = s * 0.18; if (up) z = s * 2.6; else if (i && wave) z = 2.3 + Math.sin(t * 12) * 0.45;
      p.rotation.z += (z - p.rotation.z) * Math.min(1, dt * 10); p.rotation.x = Math.sin(t * 2.4 + i) * 0.1 * (1 - walk) + Math.sin(phase + (i ? 0 : Math.PI)) * 0.8 * walk;
    });
    const bl = (t % 3.3) < 0.12 ? 0.12 : 1.12; eyes.forEach(e => { e.scale.y += (bl - e.scale.y) * Math.min(1, dt * 30); });
    blob.position.set(kun.position.x, 0.02, kun.position.z); blob.scale.setScalar(1 - jy * 0.35); blob.material.opacity = 0.8 - jy * 0.35;
    kunLight.position.set(kun.position.x - 0.7, 2.3, kun.position.z + 2.1);

    swings.forEach(s => { s.o.rotation[s.x ? 'x' : 'z'] = Math.sin(t * 1.2 + s.ph) * s.k; });
    tane.forEach(o => { o.o.position.y = o.y + Math.sin(t * 1.8 + o.ph) * 0.014; });
    steam.forEach(s => { const p = (t * 0.22 + s.ph) % 1; if (!near) return; s.sp.position.set(s.x + Math.sin(t + s.ph * 9) * 0.12 * p, 1.35 + p * 1.3, 0.2); near.g.localToWorld(s.sp.position); s.sp.scale.setScalar(0.35 + p * 0.8); s.sp.material.opacity = Math.sin(p * Math.PI) * 0.16; });
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i]; c.life -= dt; if (c.life <= 0 || c.m.position.y < 0) { scene.remove(c.m); c.m.material.dispose(); confetti.splice(i, 1); continue; }
      c.v.y -= 7 * dt; c.v.multiplyScalar(1 - dt * 0.8); c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.sx * dt; c.m.rotation.y += c.sy * dt; c.m.material.opacity = Math.min(1, c.life * 2);
    }
    if (talkT > 0 && !still) { talkT -= dt; if (talkT <= 0) bubble.classList.remove('on'); }
    camera.updateMatrixWorld(); headPos.set(0, 1.6 + jy, 0); kun.updateMatrixWorld(); kun.localToWorld(headPos).project(camera);
    bubble.style.left = clamp((headPos.x + 1) / 2 * W, 90, W - 90) + 'px'; bubble.style.top = (1 - headPos.y) / 2 * H + 'px';
  }

  let running = false, slow = 0, count = 0;
  function frame(now) {
    if (document.hidden) { running = false; return; }
    const raw = (now - last) / 1000, dt = clamp(raw, 0, 0.05); last = now; T += dt;   // 重い準備のあとは now が last より前になることがある
    update(dt, T); renderer.render(scene, camera);
    // 重い端末では、絵の細かさを下げる
    if (ratio > 1.25 && ++count > 20) { slow += raw > 0.03 ? 1 : 0; if (count === 80) { if (slow > 30) { ratio = 1.25; renderer.setPixelRatio(ratio); layout(); } count = 20; slow = 0; } }
    requestAnimationFrame(frame);
  }
  function kick() { if (still || running || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function once() { if (still) { update(0.05, 2.4); renderer.render(scene, camera); } }
  document.addEventListener('visibilitychange', kick);
  new ResizeObserver(() => { layout(); measure(); once(); }).observe(stage);
  new ResizeObserver(measure).observe(document.body);
  if (still) addEventListener('scroll', once, { passive: true });
  if (document.fonts && document.fonts.load) {      // 書体が読めたら、文字の絵を描き直す
    Promise.race([document.fonts.load('900 40px "M PLUS 1"', 'ちくわ横丁おでんβの味準備中限定遊べる' + GAMES.map(g => g.title + g.kicker).join('')), new Promise(r => setTimeout(r, 4000))]).then(() => { redraws.forEach(f => f()); once(); });
  }
  layout(); setTimeout(() => say('いらっしゃい！'), 900);
  if (still) once(); else kick();
}

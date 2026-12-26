/* ちくわげーむず β のトップ：3Dの屋台（three.js 0.170.0。common/lib のもの）
 *
 * 夜のおでん屋台。のれんに「ちくわげーむず」、奥の板に βのゲームの木札（cards.js と同じ並び）。
 * ・ちくわくん（3D）：ふだんは手をふって、指の方を見る。タップすると跳ねて、ふきだしでしゃべる
 * ・木札：タップすると、下のカードへ移って光らせる。開発中は「準備中」、鍵つきは「限定」の印
 * ・画面の外や別のタブのときは描かない。動きを減らす設定のときは止めた絵だけ
 * モデルは画像やファイルを使わず、ここで形を組み立てる。
 */
import * as THREE from 'three';

const stage = document.getElementById('stage');
const canvas = stage.querySelector('canvas');
const bubble = document.getElementById('bubble');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GAMES = (window.CHIKUWA_GAMES || []).filter(g => !g.adult && g.beta).slice().sort((a, b) => a.order - b.order);
const top = window.CHIKUWA_TOP || { isUnlocked: () => false };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
} catch (e) {
  stage.classList.add('no3d');
}
if (renderer) main();

function main() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const SKY = new THREE.Color('#141A33');
  scene.background = SKY;
  scene.fog = new THREE.Fog(SKY, 16, 34);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);

  /* ---------- 材料 ---------- */
  const std = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0 }, o));
  const M = {
    wood: std('#8A5A33'), woodLight: std('#B07A47'), woodDark: std('#4A2E1B'), roof: std('#3B2A22', { roughness: 0.9 }),
    metal: std('#B9BCC4', { metalness: 0.7, roughness: 0.35 }), dashi: std('#D49A3E', { roughness: 0.15, emissive: '#5A2E08', emissiveIntensity: 0.6 }),
    daikon: std('#EFD9A8', { roughness: 0.55 }), egg: std('#C98F4E', { roughness: 0.4 }), konnyaku: std('#6C6466', { roughness: 0.7 }),
    stick: std('#E3CC96'), ground: std('#2B2536', { roughness: 1 }), stone: std('#332D42', { roughness: 1 }),
  };
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);

  /* ---------- 光 ---------- */
  scene.add(new THREE.HemisphereLight('#6A78C8', '#2A1E2A', 0.9));
  const moon = new THREE.DirectionalLight('#9DB0FF', 0.7); moon.position.set(-6, 9, 6); scene.add(moon);
  const warm = new THREE.PointLight('#FFB060', 28, 14, 1.6); warm.position.set(0, 2.7, 1.2);
  warm.castShadow = true; warm.shadow.mapSize.set(1024, 1024); warm.shadow.bias = -0.002; scene.add(warm);

  /* ---------- 地面と夜空 ---------- */
  const ground = add(new THREE.PlaneGeometry(80, 80), M.ground, 0, 0, 0); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  // 石畳（すこしだけ）
  for (let i = 0; i < 70; i++) {
    const s = 0.3 + Math.random() * 0.35;
    const st = add(new THREE.CylinderGeometry(s, s, 0.02, 6), M.stone, (Math.random() - 0.5) * 16, 0.01, 0.6 + Math.random() * 6);
    st.rotation.y = Math.random() * 3; st.receiveShadow = true;
  }
  { // 星
    const n = 420, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 70; p[i * 3 + 1] = 4 + Math.random() * 22; p[i * 3 + 2] = -26 - Math.random() * 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFF4D6', size: 0.09, fog: false })));
  }
  const moonBall = add(new THREE.SphereGeometry(1.3, 32, 16), new THREE.MeshBasicMaterial({ color: '#FFF0C8', fog: false }), 9, 11, -25);
  // 遠くの横丁のシルエットと、ちょうちんの列
  const far = new THREE.MeshBasicMaterial({ color: '#0E1228', fog: false });
  for (let i = -9; i <= 9; i++) {
    if (Math.abs(i) < 2) continue;
    const w = 2.2 + Math.random(), h = 2.5 + Math.random() * 3;
    const b = add(new THREE.BoxGeometry(w, h, 2), far, i * 2.4, h / 2, -12 - Math.random() * 2);
    const roofG = new THREE.ConeGeometry(w * 0.8, 0.9, 4); const r = add(roofG, far, b.position.x, h + 0.4, b.position.z); r.rotation.y = Math.PI / 4;
    if (Math.random() < 0.7) add(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: '#FF8A4A', fog: false }), b.position.x + (Math.random() - 0.5) * w * 0.6, 1.6 + Math.random() * 0.6, b.position.z + 1.05);
  }

  /* ---------- 屋台 ---------- */
  const yatai = new THREE.Group(); scene.add(yatai);
  const W = 6;              // 屋台の幅
  const shadowAll = o => o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  // 台（カウンターの下）
  box(W, 1.1, 1.6, M.wood, 0, 0.55, -0.3, yatai);
  for (let i = -2; i <= 2; i++) box(0.06, 1.0, 0.02, M.woodDark, i * 1.2, 0.55, 0.51, yatai);
  box(W, 0.08, 0.04, M.woodDark, 0, 0.18, 0.52, yatai);
  // 車輪
  for (const sx of [-1, 1]) {
    const wh = add(new THREE.TorusGeometry(0.45, 0.07, 10, 28), M.woodDark, sx * (W / 2 + 0.05), 0.48, -0.3, yatai); wh.rotation.y = Math.PI / 2;
    for (let k = 0; k < 4; k++) { const sp = box(0.04, 0.86, 0.04, M.woodDark, sx * (W / 2 + 0.05), 0.48, -0.3, yatai); sp.rotation.x = k * Math.PI / 4; }
  }
  // カウンターの板
  box(W + 0.4, 0.12, 1.9, M.woodLight, 0, 1.16, -0.2, yatai);
  // 柱と屋根
  for (const sx of [-1, 1]) for (const z of [-1.0, 0.55]) add(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 10), M.wood, sx * (W / 2 - 0.1), 2.4, z, yatai);
  const roof = box(W + 1.2, 0.14, 2.9, M.roof, 0, 3.72, -0.15, yatai); roof.rotation.x = 0.16;
  box(W + 1.0, 0.18, 0.14, M.woodDark, 0, 3.56, 0.72, yatai);          // のきの梁
  // 奥の板（お品書き）
  box(W - 0.2, 1.75, 0.08, M.woodDark, 0, 2.2, -1.05, yatai);

  // おでん鍋
  const pot = new THREE.Group(); pot.position.set(0.55, 1.22, -0.15); yatai.add(pot);
  const PW = 2.4, PD = 1.0, PH = 0.42;
  box(PW, 0.05, PD, M.metal, 0, 0.02, 0, pot);
  box(PW, PH, 0.04, M.metal, 0, PH / 2, PD / 2, pot); box(PW, PH, 0.04, M.metal, 0, PH / 2, -PD / 2, pot);
  box(0.04, PH, PD, M.metal, PW / 2, PH / 2, 0, pot); box(0.04, PH, PD, M.metal, -PW / 2, PH / 2, 0, pot);
  for (const x of [-0.4, 0.4]) box(0.02, PH * 0.9, PD, M.metal, x, PH * 0.45, 0, pot);
  const dashi = add(new THREE.PlaneGeometry(PW - 0.04, PD - 0.04), M.dashi, 0, PH - 0.08, 0, pot); dashi.rotation.x = -Math.PI / 2;
  // 具（だしの中でゆれる）
  const tane = [];
  const ringGeo = (rin, rout, h) => new THREE.LatheGeometry([new THREE.Vector2(rin, -h / 2), new THREE.Vector2(rout, -h / 2), new THREE.Vector2(rout, h / 2), new THREE.Vector2(rin, h / 2), new THREE.Vector2(rin, -h / 2)], 28);
  const chikuwaMat = std('#C9772E', { roughness: 0.6 });
  const makeTane = (kind) => {
    const g = new THREE.Group();
    if (kind === 'daikon') { add(new THREE.CylinderGeometry(0.17, 0.17, 0.15, 24), M.daikon, 0, 0, 0, g); }
    else if (kind === 'egg') { const e = add(new THREE.SphereGeometry(0.12, 18, 12), M.egg, 0, 0.02, 0, g); e.scale.set(1, 0.85, 1.3); }
    else if (kind === 'konnyaku') { const k = add(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 3), M.konnyaku, 0, 0.01, 0, g); k.rotation.y = Math.random(); }
    else { const c = add(ringGeo(0.06, 0.1, 0.5), chikuwaMat, 0, 0.03, 0, g); c.rotation.z = Math.PI / 2; }
    return g;
  };
  const kinds = ['daikon', 'egg', 'konnyaku', 'chikuwa'];
  for (let i = 0; i < 12; i++) {
    const col = i % 3, row = Math.floor(i / 3) % 2;
    const g = makeTane(kinds[i % 4]);
    const x = -0.8 + col * 0.8 + (Math.random() - 0.5) * 0.25, z = -0.22 + row * 0.42 + (Math.random() - 0.5) * 0.1;
    g.position.set(x, PH - 0.08, z); g.rotation.y = Math.random() * 3;
    if (i % 4 === 1) { const s = add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), M.stick, 0, 0.2, 0, g); s.rotation.z = 0.35; }
    pot.add(g); tane.push({ g, y: g.position.y, ph: Math.random() * 6 });
  }
  shadowAll(yatai);
  dashi.castShadow = false;

  // 湯気
  const steamTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const steam = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }));
    yatai.add(s); steam.push({ s, ph: i / 14, x: (Math.random() - 0.5) * 2 + 0.55, z: -0.15 + (Math.random() - 0.5) * 0.6 });
  }

  /* ---------- 文字を描いた絵（のれん・ちょうちん・木札） ---------- */
  const FONT = '"M PLUS 1","Hiragino Sans","Noto Sans JP",sans-serif';
  const ROTATE = /[ー〜～（）()「」『』…\-―－]/;
  /* 縦書き：伸ばし棒やかっこは横に倒す。「、。」は右上へ */
  function tateGaki(x, text, cx, top, h, maxSize) {
    const chars = [...text];
    const size = Math.min(maxSize, h / chars.length);
    x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    chars.forEach((ch, i) => {
      const cy = top + size * (i + 0.5);
      x.save(); x.translate(cx, cy);
      if (ROTATE.test(ch)) x.rotate(Math.PI / 2);
      else if (/[、。，．]/.test(ch)) x.translate(size * 0.55, -size * 0.55);
      x.fillText(ch, 0, 0); x.restore();
    });
  }
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.userData.redraw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; };
    t.userData.redraw(); return t;
  };

  // のれん（「ちくわげーむず」を1枚に1文字）
  const NOREN = [...'ちくわげーむず'];
  const norenParts = [];
  const nW = (W + 0.6) / NOREN.length;
  NOREN.forEach((ch, i) => {
    const tex = canvasTex(128, 114, (x, w, h) => {
      x.fillStyle = '#25356E'; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, 0, w, 10);
      x.fillStyle = '#F6EBD3'; x.font = `900 76px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(ch, w / 2, h / 2 + 6);
    });
    const pivot = new THREE.Group(); pivot.position.set(-(W + 0.6) / 2 + nW * (i + 0.5), 3.5, 0.8); yatai.add(pivot);
    const m = add(new THREE.PlaneGeometry(nW - 0.05, 0.5), std('#ffffff', { map: tex, side: THREE.DoubleSide, roughness: 0.95 }), 0, -0.25, 0, pivot);
    m.castShadow = true;
    norenParts.push({ pivot, ph: i * 0.7 });
  });

  // ちょうちん（左右）
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const tex = canvasTex(256, 128, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#B8241B'); g.addColorStop(0.5, '#F0523E'); g.addColorStop(1, '#B8241B');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(90,10,6,0.35)'; x.lineWidth = 2;
      for (let y = 8; y < h; y += 12) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
      // 文字は正面（u＝0.25）とうしろ（u＝0.75）に。縦書き
      x.fillStyle = '#1A0E08';
      const word = sx < 0 ? 'おでん' : 'ちくわ';
      for (const u of [0.25, 0.75]) tateGaki(x, word, w * u, 18, h - 36, 30);
    });
    const pivot = new THREE.Group(); pivot.position.set(sx * (W / 2 + 0.35), 3.55, 0.85); yatai.add(pivot);
    add(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4), M.woodDark, 0, -0.15, 0, pivot);
    const body = add(new THREE.SphereGeometry(0.34, 28, 18), new THREE.MeshStandardMaterial({ map: tex, emissive: '#FF5A30', emissiveMap: tex, emissiveIntensity: 1.1, roughness: 0.6 }), 0, -0.72, 0, pivot);
    body.scale.set(1, 1.3, 1);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 16), M.woodDark, 0, -0.29, 0, pivot);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 16), M.woodDark, 0, -1.15, 0, pivot);
    const l = new THREE.PointLight('#FF6A3D', 6, 5, 1.6); l.position.set(0, -0.72, 0.3); pivot.add(l);
    lanterns.push({ pivot, ph: sx * 1.3 });
  }

  // 木札（βのゲーム。cards.js と同じ並び）
  const tags = [];
  const n = Math.max(GAMES.length, 1);
  const tagW = Math.min(0.6, (W - 0.6) / n - 0.07), tagH = 1.22;
  const tagState = g => g.dev ? 'dev' : (g.lock && !top.isUnlocked(g)) ? 'lock' : 'open';
  GAMES.forEach((g, i) => {
    const tex = canvasTex(128, 288, (x, w, h) => {
      const st = tagState(g);
      x.fillStyle = st === 'dev' ? '#BFAE8E' : '#EAD6AA'; x.fillRect(0, 0, w, h);
      // 木目
      x.strokeStyle = 'rgba(120,80,40,0.18)'; x.lineWidth = 2;
      for (let k = 0; k < 7; k++) { x.beginPath(); const xx = 12 + k * 17; x.moveTo(xx, 0); x.bezierCurveTo(xx + 6, h * 0.3, xx - 6, h * 0.7, xx + 3, h); x.stroke(); }
      x.strokeStyle = '#6B4424'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
      x.fillStyle = '#6B4424'; x.beginPath(); x.arc(w / 2, 16, 5, 0, Math.PI * 2); x.fill();
      x.fillStyle = st === 'dev' ? '#5A4A3A' : '#1E120A';
      tateGaki(x, g.title, w / 2, 32, h - 100, 44);
      // 印
      const label = st === 'dev' ? '準備中' : st === 'lock' ? '限定' : '遊べる';
      x.fillStyle = st === 'dev' ? '#7A7068' : st === 'lock' ? '#3A5BA8' : '#D23A2C';
      x.fillRect(16, h - 58, w - 32, 40);
      x.fillStyle = '#FFF6E6'; x.font = `800 ${label.length > 2 ? 24 : 28}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(label, w / 2, h - 37);
    });
    const pivot = new THREE.Group();
    pivot.position.set(-((n - 1) * (tagW + 0.07)) / 2 + i * (tagW + 0.07), 2.88, -0.98); yatai.add(pivot);
    const mesh = add(new THREE.BoxGeometry(tagW, tagH, 0.04), [M.woodDark, M.woodDark, M.woodDark, M.woodDark, std('#ffffff', { map: tex, roughness: 0.85 }), M.woodDark], 0, -tagH / 2, 0.03, pivot);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.tag = tags.length;
    tags.push({ pivot, mesh, tex, game: g, ph: i * 0.9, hover: 0, kick: 0 });
  });
  addEventListener('chikuwa-unlock', e => { for (const t of tags) if (t.game.order === e.detail) t.tex.userData.redraw(); if (still) renderOnce(); });

  /* ---------- ちくわくん ---------- */
  const kun = new THREE.Group(); scene.add(kun);
  const body = new THREE.Group(); kun.add(body);
  const R = 0.42, RI = 0.25;
  const C = { out: '#4A2810', cream: '#F3DDB2', yaki: '#C9772E', yakiD: '#B5651F', rim: '#E9A55B', hole: '#6B3A17' };
  const kmat = c => std(c, { roughness: 0.55 });
  // 体：帯ごとに色を変えた筒（下から 焼き目の濃い茶・焼き目・だし色（顔）・焼き目）
  const bands = [[0.28, 0.36, C.yakiD], [0.36, 0.56, C.yaki], [0.56, 1.06, C.cream], [1.06, 1.36, C.yaki]];
  for (const [y0, y1, c] of bands) add(new THREE.CylinderGeometry(R, R, y1 - y0, 40, 1, true), kmat(c), 0, (y0 + y1) / 2, 0, body);
  const rimTop = add(new THREE.RingGeometry(RI, R, 40), kmat(C.rim), 0, 1.36, 0, body); rimTop.rotation.x = -Math.PI / 2;
  const rimBot = add(new THREE.RingGeometry(RI, R, 40), kmat(C.yakiD), 0, 0.28, 0, body); rimBot.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(RI, RI, 1.08, 32, 1, true), std(C.hole, { side: THREE.BackSide, roughness: 0.9 }), 0, 0.82, 0, body);
  // 焦げ目
  for (const [a, y, s] of [[-0.9, 1.22, 0.09], [0.5, 1.16, 0.07], [1.9, 1.25, 0.08], [-0.3, 0.45, 0.07], [2.6, 0.46, 0.06]]) {
    const b = add(new THREE.SphereGeometry(s, 12, 8), kmat('#8E4A18'), Math.sin(a) * R, y, Math.cos(a) * R, body); b.scale.set(1.4, 0.6, 0.25); b.rotation.y = a;
  }
  // 顔（だし色の帯の正面）
  const onSurf = (mesh, a, y, out = 0.005) => { mesh.position.set(Math.sin(a) * (R + out), y, Math.cos(a) * (R + out)); mesh.rotation.y = a; body.add(mesh); return mesh; };
  const eyes = [-0.24, 0.24].map(a => {
    const e = onSurf(new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), std('#2A1A10', { roughness: 0.3 })), a, 0.84, -0.01);
    e.scale.set(1, 1.25, 0.5);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' })); hl.position.set(0.018, 0.022, 0.05); e.add(hl);
    return e;
  });
  [-0.48, 0.48].forEach(a => onSurf(new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: '#EE9A86', transparent: true, opacity: 0.85 })), a, 0.74, 0.004));
  const mouth = onSurf(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 18, Math.PI), std('#7A3A1A')), 0, 0.74, 0.004);
  mouth.rotation.z = Math.PI;
  // 腕と足
  const limb = std(C.cream, { roughness: 0.6 });
  const arms = [-1, 1].map(sx => {
    const p = new THREE.Group(); p.position.set(sx * (R + 0.02), 0.78, 0); body.add(p);
    const a = add(new THREE.CapsuleGeometry(0.055, 0.24, 6, 10), limb, 0, -0.16, 0, p);
    add(new THREE.SphereGeometry(0.07, 12, 10), limb, 0, -0.32, 0, p);
    a.userData.side = sx; return p;
  });
  const legs = [-1, 1].map(sx => { const l = add(new THREE.CapsuleGeometry(0.07, 0.14, 6, 10), kmat(C.yakiD), sx * 0.16, 0.17, 0, kun); return l; });
  kun.traverse(m => { if (m.isMesh) m.castShadow = true; });   // 顔に屋台の影が落ちないように、影は受けない
  // 足もとの影（跳ねても地面に残す）
  const blob = add(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.012, 0);
  blob.rotation.x = -Math.PI / 2;
  const hit = add(new THREE.CylinderGeometry(0.55, 0.55, 1.6, 12), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.8, 0, kun); // タップの当たり

  // 紙吹雪
  const confetti = [];
  const confGeo = new THREE.PlaneGeometry(0.07, 0.11);
  const confCols = ['#F0523E', '#F3DDB2', '#E9A55B', '#6FC3B2', '#FFD84A', '#9B7BD8'];
  function burst(p) {
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: confCols[i % confCols.length], side: THREE.DoubleSide, transparent: true }));
      m.position.copy(p); scene.add(m);
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5;
      confetti.push({ m, v: new THREE.Vector3(Math.cos(a) * s * 0.5, 3 + Math.random() * 3, Math.sin(a) * s * 0.35), spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0), life: 1.8 + Math.random() * 0.6 });
    }
  }

  /* ---------- 置き場所（画面の形でカメラを動かす） ---------- */
  let narrow = false;
  const look = new THREE.Vector3();
  const camBase = new THREE.Vector3();
  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    narrow = camera.aspect < 1.05;
    camera.fov = narrow ? 46 : 36; camera.updateProjectionMatrix();
    // ちくわくん：広い画面は屋台の右、せまい画面は屋台の前（すこし大きく）
    if (narrow) { kun.position.set(-1.5, 0, 1.7); kun.scale.setScalar(1.2); } else { kun.position.set(W / 2 + 1.0, 0, 0.3); kun.scale.setScalar(1.1); }
    blob.position.x = kun.position.x; blob.position.z = kun.position.z; blob.scale.setScalar(kun.scale.x);
    // 屋台全体が入るきょり（せまい画面は、ちょうちんが少し切れてもよい）
    const half = narrow ? W / 2 + 0.15 : W / 2 + 2.0;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const dist = Math.max(narrow ? 7 : 9, half / tanH);
    const cx = narrow ? 0 : 0.9;
    // 上にタイトルが重なるので、屋台は画面の下寄せ。すこし見下ろして、鍋の中と木札が見えるように
    look.set(cx, narrow ? 3.45 : 2.75, 0);
    camBase.set(cx, narrow ? 3.9 : 3.4, dist);
  }
  new ResizeObserver(() => { layout(); if (still) renderOnce(); }).observe(stage);
  layout();

  /* ---------- さわる ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(-9, -9), look2 = new THREE.Vector2();
  let hovered = null, jumpT = -1, talkT = 0, line = 0;
  const LINES = ['いらっしゃい！', 'ちくわは穴が命！', 'あったかいの、あるよ', 'βの試作、つまみ食いしてって', '木札をタップしてみてね', 'のびーる、ちくわ！', 'おでん、しみてるよ'];
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObjects([hit, ...tags.map(t => t.mesh)], false);
    return hits.length ? hits[0].object : null;
  }
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { const o = pick(e); hovered = o; stage.classList.toggle('hover', !!o); }
    const r = canvas.getBoundingClientRect();
    look2.set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    if (still) renderOnce();
  });
  canvas.addEventListener('pointerleave', () => { hovered = null; stage.classList.remove('hover'); });
  canvas.addEventListener('click', e => {
    const o = pick(e);
    if (!o) return;
    if (o === hit) {
      if (jumpT < 0) { jumpT = 0; burst(kun.position.clone().add(new THREE.Vector3(0, 1.4, 0))); }
      say(LINES[line++ % LINES.length]);
    } else {
      const t = tags[o.userData.tag]; t.kick = 1;
      const card = document.getElementById('game-' + t.game.order);
      if (card) {
        setTimeout(() => {
          card.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
          card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
        }, still ? 0 : 280);
      }
    }
    if (still) { stillT += 0.5; renderOnce(); }
  });
  function say(text) { bubble.textContent = text; bubble.classList.add('on'); talkT = 2.6; }
  setTimeout(() => say('いらっしゃい！'), 900);

  /* ---------- 動き ---------- */
  const head = new THREE.Vector3();
  function placeBubble() {
    head.set(0, 1.62, 0); kun.localToWorld(head); head.project(camera);
    bubble.style.left = ((head.x + 1) / 2 * stage.clientWidth) + 'px';
    bubble.style.top = ((1 - head.y) / 2 * stage.clientHeight) + 'px';
  }
  let last = performance.now(), T = 0, stillT = 1.2;
  function update(dt, t) {
    // カメラ：指のほうへ少しだけ回り込む
    const tx = camBase.x + look2.x * 0.6, ty = camBase.y - look2.y * 0.25;
    camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 3);
    camera.position.y += (ty - camera.position.y) * Math.min(1, dt * 3);
    camera.position.z = camBase.z;
    camera.lookAt(look);

    // ちくわくん
    let jy = 0, spin = 0, up = 0;
    if (jumpT >= 0) {
      jumpT += dt; const p = jumpT / 0.9;
      if (p >= 1) jumpT = -1; else { jy = Math.sin(p * Math.PI) * 1.1; spin = p * Math.PI * 2; up = 1; }
    }
    const bob = Math.abs(Math.sin(t * 2.4)) * 0.05;
    body.position.y = jy + bob;
    body.scale.set(1 + (jumpT < 0 ? Math.sin(t * 4.8) * 0.015 : 0), 1 - (jumpT < 0 ? Math.sin(t * 4.8) * 0.02 : -0.04), 1);
    const want = THREE.MathUtils.clamp(look2.x * 0.7 - kun.position.x * 0.06, -0.6, 0.6);
    kun.rotation.y += ((spin || 0) + want - kun.rotation.y) * (spin ? 1 : Math.min(1, dt * 4));
    body.rotation.z = Math.sin(t * 1.3) * 0.04;
    legs.forEach((l, i) => { l.position.y = 0.17 + (jumpT >= 0 ? jy * 0.9 : 0); l.rotation.x = jumpT >= 0 ? (i ? 0.5 : -0.5) : 0; });
    // 腕：右手はときどき手をふる。跳ねるときはばんざい
    const wave = (t % 5) < 1.8;
    arms.forEach((p, i) => {
      const sx = i ? 1 : -1;
      let z = sx * 0.18, x = 0;
      if (up) z = sx * 2.6;
      else if (i === 1 && wave) z = 2.3 + Math.sin(t * 12) * 0.45;
      else x = Math.sin(t * 2.4 + i) * 0.12;
      p.rotation.z += (z - p.rotation.z) * Math.min(1, dt * 10);
      p.rotation.x = x;
    });
    // まばたき
    const bl = (t % 3.3) < 0.12 ? 0.12 : 1.25;
    eyes.forEach(e => { e.scale.y += (bl - e.scale.y) * Math.min(1, dt * 30); });
    blob.scale.setScalar((1 - jy * 0.35) * kun.scale.x); blob.material.opacity = 0.35 - jy * 0.15;
    // のれん・ちょうちん・木札のゆれ
    norenParts.forEach(p => { p.pivot.rotation.x = Math.sin(t * 1.4 + p.ph) * 0.07 + 0.04; p.pivot.rotation.z = Math.sin(t * 0.9 + p.ph) * 0.015; });
    lanterns.forEach(l => { l.pivot.rotation.z = Math.sin(t * 1.1 + l.ph) * 0.06; l.pivot.rotation.x = Math.sin(t * 0.8 + l.ph) * 0.04; });
    tags.forEach(tg => {
      const h = hovered === tg.mesh ? 1 : 0;
      tg.hover += (h - tg.hover) * Math.min(1, dt * 10);
      tg.kick = Math.max(0, tg.kick - dt * 1.3);
      tg.pivot.rotation.z = Math.sin(t * 1.2 + tg.ph) * 0.025 + Math.sin(t * 14) * tg.kick * 0.25;
      tg.pivot.position.z = -0.98 + tg.hover * 0.12;
      tg.pivot.scale.setScalar(1 + tg.hover * 0.06);
    });
    // 具のゆれ
    tane.forEach(o => { o.g.position.y = o.y + Math.sin(t * 1.8 + o.ph) * 0.018; o.g.rotation.z = Math.sin(t * 1.3 + o.ph) * 0.06; });
    // 湯気
    steam.forEach(s => {
      const p = (t * 0.22 + s.ph) % 1;
      s.s.position.set(s.x + Math.sin(t + s.ph * 9) * 0.15 * p, 1.6 + p * 1.6, s.z);
      s.s.scale.setScalar(0.35 + p * 0.9);
      s.s.material.opacity = Math.sin(p * Math.PI) * 0.28;
    });
    warm.intensity = 28 + Math.sin(t * 7.3) * 0.8 + Math.sin(t * 11.1) * 0.5;
    // 紙吹雪
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i]; c.life -= dt;
      if (c.life <= 0 || c.m.position.y < 0) { scene.remove(c.m); c.m.material.dispose(); confetti.splice(i, 1); continue; }
      c.v.y -= 7 * dt; c.v.multiplyScalar(1 - dt * 0.8);
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt;
      c.m.material.opacity = Math.min(1, c.life * 2);
    }
    // ふきだし
    if (talkT > 0) { talkT -= dt; if (talkT <= 0) bubble.classList.remove('on'); }
    placeBubble();
  }

  // 画面の外・別のタブでは描かない
  let visible = true, running = false;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(stage);
  document.addEventListener('visibilitychange', kick);
  function frame(now) {
    if (!visible || document.hidden) { running = false; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    update(dt, T);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  function kick() {
    if (still || running || !visible || document.hidden) return;
    running = true; last = performance.now(); requestAnimationFrame(frame);
  }
  function renderOnce() {
    // 動きを減らす設定：止めた絵（タップしたぶんだけ進める）
    camera.position.copy(camBase); camera.lookAt(look);
    update(0.016, stillT); jumpT = -1;
    renderer.render(scene, camera);
  }
  // 書体が読めたら、文字の絵を描き直す
  if (document.fonts && document.fonts.load) {
    Promise.race([
      Promise.all([document.fonts.load(`900 40px "M PLUS 1"`, 'ちくわげーむず遊べる準備中限定'), document.fonts.load(`800 24px "M PLUS 1"`, '遊べる準備中')]),
      new Promise(r => setTimeout(r, 4000)),
    ]).then(() => {
      scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.map && m.map.userData.redraw) m.map.userData.redraw(); });
      if (still) renderOnce();
    });
  }
  if (still) { camera.position.copy(camBase); renderOnce(); } else kick();
}

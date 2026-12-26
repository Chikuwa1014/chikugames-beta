/* 描画の土台：大きさの写しかた・画質・道の曲がり（ベンド）・光のにじみと仕上げ */
import * as THREE from 'three';

/* ---- 平面（判定）と立体（見た目）の写しかた。判定は横 360 × 縦 640 の平面で行う ---- */
export const W = 360, H = 640, PX = 180, PY = 584, WALL = 14, SPAWN_Y = -210;
export const SX = 1 / 30, SZ = 1 / 16;
export const wx = x => (x - W / 2) * SX, wz = y => (y - PY) * SZ;
export const ROAD_W = (W - 2 * WALL) * SX, E = ROAD_W / 2;

/* ---- 遠くほど道を沈ませ、左右へうねらせる（見た目だけ。判定はまっすぐのまま） ---- */
export const BEND = { value: new THREE.Vector2(0, 0) }, BEND_FROM = 9;
const flat = THREE.ShaderChunk.project_vertex;
THREE.ShaderChunk.common += `
uniform vec2 uBend;
vec3 bendV(vec3 p) { float d = max(0.0, -p.z - ${BEND_FROM.toFixed(1)}); return vec3(p.xy + uBend * d * d, p.z); }
`;
THREE.ShaderChunk.project_vertex = flat.replace('gl_Position =', 'mvPosition.xyz = bendV(mvPosition.xyz);\n\tgl_Position =');
for (const k of ['depth', 'distanceRGBA']) THREE.ShaderLib[k].vertexShader = THREE.ShaderLib[k].vertexShader.replace('#include <project_vertex>', flat);   // 影は曲げない
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'mvPosition.xyz = bendV(mvPosition.xyz);\n\tgl_Position = projectionMatrix * mvPosition;');
THREE.Material.prototype.onBeforeCompile = function (s) { s.uniforms.uBend = BEND; };

/* ---- 画質（2 きれい・1 ふつう・0 軽い）。自動のときは重いと 1 段ずつ下げる ---- */
export const QLV = [
  { pr: 1, px: 0.55e6, msaa: 0, shadow: 0, refl: 0, blur: 0, wx: 0.45, back: false },
  { pr: 1.5, px: 1.1e6, msaa: 2, shadow: 1024, refl: 0, blur: 4, wx: 0.75, back: true },
  { pr: 2, px: 2.3e6, msaa: 4, shadow: 2048, refl: 0.4, blur: 6, wx: 1, back: true },
];
export const Q = { lv: 2, get c() { return QLV[this.lv]; } };

export const REFL = { tex: { value: null }, on: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } };
export const TIME = { value: 0 };

export function makeGL(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // 色の仕上げは下の FINAL で行う
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), root = new THREE.Group(); scene.add(root);   // root：水たまりに映す分（上下をひっくり返して描く）
  scene.fog = new THREE.Fog(0x000000, 30, 100);
  const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 420);

  /* 仕上げ用の 1 枚板 */
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad);
  const V = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (frag, u, o = {}) => new THREE.ShaderMaterial(Object.assign({ vertexShader: V, fragmentShader: 'varying vec2 vUv;\n' + frag, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }, o));
  const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(qs, cam2); };
  const mBright = pass(`uniform sampler2D t; uniform vec2 px; uniform float th;
    vec3 g(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); float m = max(c.r, max(c.g, c.b)), k = clamp(m - th + 0.35, 0.0, 0.7); k = k * k / 1.4; return c * max(k, m - th) / max(m, 1e-3); }
    void main() { vec3 a = g(vec2(-1, -1)), b = g(vec2(1, -1)), c = g(vec2(-1, 1)), d = g(vec2(1, 1)); vec4 w = 1.0 / (1.0 + vec4(max(a.r, max(a.g, a.b)), max(b.r, max(b.g, b.b)), max(c.r, max(c.g, c.b)), max(d.r, max(d.g, d.b)))); gl_FragColor = vec4((a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.0)), 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0.9 } });
  const mDown = pass(`uniform sampler2D t; uniform vec2 px; void main() { vec3 c = texture2D(t, vUv).rgb * 4.0; c += texture2D(t, vUv + px * vec2(-1, -1)).rgb + texture2D(t, vUv + px * vec2(1, -1)).rgb + texture2D(t, vUv + px * vec2(-1, 1)).rgb + texture2D(t, vUv + px * vec2(1, 1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  const mUp = pass(`uniform sampler2D t; uniform vec2 px; uniform float k; void main() { vec3 c = texture2D(t, vUv).rgb * 4.0; c += (texture2D(t, vUv + px * vec2(-1, 0)).rgb + texture2D(t, vUv + px * vec2(1, 0)).rgb + texture2D(t, vUv + px * vec2(0, 1)).rgb + texture2D(t, vUv + px * vec2(0, -1)).rgb) * 2.0; c += texture2D(t, vUv + px * vec2(-1, -1)).rgb + texture2D(t, vUv + px * vec2(1, -1)).rgb + texture2D(t, vUv + px * vec2(-1, 1)).rgb + texture2D(t, vUv + px * vec2(1, 1)).rgb; gl_FragColor = vec4(c / 16.0 * k, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.85 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const F = { t: { value: null }, b: { value: null }, bloom: { value: 0.6 }, blur: { value: 0 }, ca: { value: 0 }, vig: { value: 0.35 }, sat: { value: 1.08 }, tint: { value: new THREE.Color(1, 1, 1) }, exp: { value: 1 }, time: TIME, ctr: { value: new THREE.Vector2(0.5, 0.6) } };
  const mFinal = pass(`uniform sampler2D t, b; uniform float bloom, blur, ca, vig, sat, exp, time; uniform vec3 tint; uniform vec2 ctr;
    vec3 aces(vec3 c) { c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (c * 1.0); vec3 a = c * (c + 0.0245786) - 0.000090537, q = c * (0.983729 * c + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / q), 0.0, 1.0); }
    void main() {
      vec2 d = vUv - ctr; float r2 = dot(d, d);
      #if BLUR > 0
      vec3 c = vec3(0.0); float k = blur * (smoothstep(0.1, 0.5, abs(d.x)) + 0.6 * smoothstep(0.12, 0.45, d.y)), n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      for (int i = 0; i < BLUR; i++) { float s = (float(i) + n) / float(BLUR); vec2 u = vUv - d * k * s, e = d * ca * r2 * 2.0; c += vec3(texture2D(t, u - e).r, texture2D(t, u).g, texture2D(t, u + e).b); }
      c /= float(BLUR);
      #else
      vec3 c = texture2D(t, vUv).rgb;
      #endif
      c += texture2D(b, vUv).rgb * bloom;
      c *= exp * tint; c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, sat);
      vec2 w = vUv - 0.5; c *= 1.0 - vig * smoothstep(0.12, 0.62, dot(w, w));
      c = aces(max(c, 0.0)); c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 110.0;
      gl_FragColor = vec4(c, 1.0);
    }`, F, { defines: { BLUR: 6 } });

  let rt = null, rr = null, chain = [], w = 0, h = 0;
  const HF = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  /** css：画面の大きさ */
  function setSize(cw, ch) {
    const q = Q.c; let pr = Math.min(window.devicePixelRatio || 1, q.pr); pr = Math.min(pr, Math.sqrt(q.px / (cw * ch)));
    w = Math.max(2, Math.round(cw * pr)); h = Math.max(2, Math.round(ch * pr));
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    [rt, rr, ...chain].forEach(x => x && x.dispose());
    rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: q.msaa }, HF));
    rr = q.refl ? new THREE.WebGLRenderTarget(Math.round(w * q.refl), Math.round(h * q.refl), Object.assign({}, HF, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })) : null;
    REFL.tex.value = rr && rr.texture; REFL.res.value.set(w, h);
    chain = []; for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && Math.min(a, b) > 6; i++, a >>= 1, b >>= 1) chain.push(new THREE.WebGLRenderTarget(a, b, Object.assign({ depthBuffer: false }, HF)));
    if (mFinal.defines.BLUR !== q.blur) { mFinal.defines.BLUR = q.blur; mFinal.needsUpdate = true; }
    renderer.shadowMap.enabled = q.shadow > 0;
  }
  /** hideInRefl：映さないもの（道・地面・水たまり） */
  function render(hideInRefl, sun, wet) {
    renderer.info.reset();
    renderer.shadowMap.autoUpdate = true;
    REFL.on.value = rr && wet > 0 ? wet : 0;
    if (REFL.on.value) {
      const vis = hideInRefl.map(o => o.visible); hideInRefl.forEach(o => o.visible = false);
      root.scale.y = -1; const si = sun.shadow.intensity; sun.shadow.intensity = 0; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rr); renderer.clear(); renderer.render(scene, camera);
      root.scale.y = 1; sun.shadow.intensity = si; renderer.shadowMap.autoUpdate = true; hideInRefl.forEach((o, i) => o.visible = vis[i]);
    }
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    mBright.uniforms.t.value = rt.texture; mBright.uniforms.px.value.set(1 / w, 1 / h); draw(mBright, chain[0]);
    for (let i = 1; i < chain.length; i++) { mDown.uniforms.t.value = chain[i - 1].texture; mDown.uniforms.px.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); draw(mDown, chain[i]); }
    renderer.autoClear = false;
    for (let i = chain.length - 1; i > 0; i--) { mUp.uniforms.t.value = chain[i].texture; mUp.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); draw(mUp, chain[i - 1]); }
    renderer.autoClear = true;
    F.t.value = rt.texture; F.b.value = chain[0].texture; draw(mFinal, null);
  }
  return { renderer, scene, root, camera, setSize, render, F };
}

/* ---- 小道具 ---- */
export function canvasTex(w, h, paint, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
export const glowTex = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [0.12, 0.72], [0.3, 0.32], [0.6, 0.08], [1, 0]].forEach(([p, a]) => r.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
export const blobTex = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, 0.85], [0.45, 0.6], [0.75, 0.2], [1, 0]].forEach(([p, a]) => r.addColorStop(p, `rgba(0,0,0,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const flatGeo = new THREE.PlaneGeometry(1, 1); flatGeo.rotateX(-Math.PI / 2);
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
/** 足もとの、ぼんやりした影 */
export function blob(w, d) { const m = new THREE.Mesh(flatGeo, blobMat); m.scale.set(w, 1, d); m.position.y = 0.015; m.renderOrder = 1; return m; }
export const glowSprite = (c, s, op = 0.55) => { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, opacity: op, fog: false })); g.scale.set(s, s, 1); return g; };
export const flatPlane = flatGeo;

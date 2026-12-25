/* サイレント夜：壁と床の写真ふうの質感（assets/tex/ の画像。dev/blender/textures.py で作る）。
   game.js が作った材質（wallM・floorM・wallM2・floor2M）に、色の画像と凹凸（法線）の画像をかぶせる。
   新しいフロアの材質は SY.surface(材質, 'wall'|'floor', 'a'|'b') でかぶせられる。画像を読めないときは今までの絵のまま。 */
(function () {
  const SY = window.SY, B = window.BABYLON;
  if (!SY || !SY.scene || !B) return;
  const scene = SY.scene;
  const cache = {};
  const load = f => cache[f] || (cache[f] = new B.Texture('assets/tex/' + f, scene, false, false));

  /** 材質 m に画像をかぶせる。kind: 'wall'|'floor'、set: 'a'|'b'。繰り返しの数は、もとの絵の数をそのまま使う（u・v で上書きもできる） */
  SY.surface = function (m, kind, set, o = {}) {
    if (!m) return;
    const old = m.diffuseTexture, u = o.u ?? (old ? old.uScale : 1), v = o.v ?? (old ? old.vScale : 1);
    const col = load(`${kind}_${set}_col.jpg`), nrm = load(`${kind}_${set}_nrm.jpg`);
    for (const t of [col, nrm]) { t.uScale = u; t.vScale = kind === 'wall' ? 1 : v; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 4; }
    if (kind === 'wall') { col.uScale = nrm.uScale = 1; }
    m.diffuseTexture = col; m.bumpTexture = nrm; m.bumpTexture.level = o.bump ?? .4;
    m.diffuseColor = new B.Color3(1, 1, 1);
    m.specularColor = kind === 'floor' ? new B.Color3(.22, .22, .22) : new B.Color3(.06, .06, .06);
    m.specularPower = kind === 'floor' ? 24 : 16;
  };

  const g = n => scene.getMaterialByName(n);
  SY.surface(g('wallM'), 'wall', 'a');
  SY.surface(g('floorM'), 'floor', 'a');
  SY.surface(g('wallM2'), 'wall', 'b');
  SY.surface(g('floor2M'), 'floor', 'b');
})();

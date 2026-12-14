/* サイレント夜 — チュートリアル（飲み会の部屋）
   さらわれる前のクリスマスの夜。山のキャンプ場のログハウスの一室で、もう 1 人の友だち（相棒）とこたつで飲んでいる。
   選んだ 1 人（G.char）を動かして、操作を 1 つずつ教わる。敵・保存・AMB・無線・目的ヒントは無し。3〜5 分。
   ・はじめてこの端末で「はじめから」を押すと自動で始まる（保存キー kenkyujo-tut）。2 回目からは、タイトルの「チュートリアル」ボタンから。
   ・「とばす」（右上。Esc 2 回・コントローラーの B 長押しも）で、すぐ本編（またはタイトル）へ。
   ・終わり（またはとばす）は、sessionStorage の kenkyujo-tutgo を立てて読み直す（本編の状態にチュートリアルの跡を残さないため）。
     読み直したあと index.html が startMain()（プロローグ → SY.begin()）を始める。
   ・部屋は、地図のはるか外（OX, OZ）に作る。G.floor = 0。game.js の SY.core（中の道具）を使う。game.js 側は G.tut のときだけ分岐する。
   ・GLB（assets/models/tut_*.glb）が読めないときは、箱の仮の形のまま遊べる。 */
(function () {
  const SY = window.SY, K = SY.core;
  if (!K) return;
  const B = K.B, scene = K.scene, G = K.G, audio = K.audio, say = K.say, hex = K.hex, rnd = K.rnd, esc = K.esc, player = K.player;
  const V3 = B.Vector3, C3 = B.Color3, PI = Math.PI;
  const $ = s => document.querySelector(s);
  const KEY_TUT = 'kenkyujo-tut', KEY_GO = 'kenkyujo-tutgo';
  const OX = 400, OZ = 400, RH = 2.6;           // 部屋の南西のすみ（地図の外）と天井の高さ。部屋は 6m（東西 x）× 5m（南北 z）
  const X = x => OX + x, Z = z => OZ + z;
  const NAME = { gatasu: 'がたす', chinko: '珍光' };

  SY.NAMES = Object.assign(SY.NAMES || {}, {
    tutFridge: '冷蔵庫', tutCan: '缶ビール', tutBreaker: 'ブレーカー', tutCloset: 'クローゼットに隠れる', tutBed: 'ベッド', tutKotatsu: 'こたつ',
    tutPartner: '相棒', tutWindow: '窓', tutStove: '石油ストーブ', tutTree: 'クリスマスツリー', tutDoor: '入り口の扉'
  });
  SY.CLIMB = Object.assign(SY.CLIMB || {}, { tutBed: 'ベッド' });
  SY.ITEMS = Object.assign(SY.ITEMS || {}, { 'tut-beer': { name: '缶ビール', desc: 'よく冷えている。……あとで、乾杯に使う。', kind: 'item' } });

  /* ---------- 台本（P＝相棒・M＝自分。相棒が珍光のとき／がたすのとき） ---------- */
  const LN = {
    chinko: {   // 相棒が珍光（自分はがたす）
      start: [['P', 'おー、がたす。戻ったか。トイレ長かったな。'], ['P', '見ろよ、雪の山小屋でこたつだぞ。クリスマスの勝ち組って、俺たちのことだ。'], ['M', '……勝ち組の定義が、だいぶ狭いね。'], ['P', 'ま、とりあえず部屋の中でも見回してみろ。酔いがさめるぞ。']],
      walk: [['P', 'あー、ビール切れた。がたす、冷蔵庫から持ってきてくれ。'], ['P', '俺はいま、こたつから動けない。物理的に。'], ['M', '……こたつは物理法則じゃなくて、ただの怠け心だよ。']],
      inspect: [['P', '冷蔵庫は、そこ。扉を開けて、缶を取るだけだ。簡単だろ？']],
      fridge: [['P', '1 本だけかよ！ ……まあいい、大事に飲め。']],
      bag: [['P', '取ったか？ バッグの中で、ちゃんと確認しとけ。落とすなよ。'], ['M', '缶ビールを落とす人は、いないよ。……いや、ちんこうは落とす。']],
      dark: [['P', 'うおっ、真っ暗！？ ……ストーブとこたつと電気毛布、同時に使うからだ。'], ['M', 'それ、ちんこうが言い出したことだよね。'], ['P', '懐中電灯あるだろ！ 点けろ、点けろ！']],
      breaker: [['P', 'よし、見えた。ブレーカーは南の壁だ。上げてきてくれ。'], ['P', '俺？ 俺は、暗闇を守る係だ。']],
      power: [['P', 'おお、ついた！ お前は神か。'], ['M', '……ただの、レバーの上げ下げだよ。']],
      run: [['P', 'なあ、がたす。あのベッドにダイブしたくならないか？ 俺は、なる。'], ['P', '助走つけてけ。走れ走れー！']],
      mount: [['P', '今だ、飛び乗れ！ ベッドの手前まで行って、乗るんだ！']],
      onBed: [['P', 'どうだ、ふかふかだろ？'], ['M', '……ほこりっぽい。']],
      hide: [['P', 'よっしゃ、ここからはかくれんぼだ。'], ['P', '俺が鬼な。10 数えるから、クローゼットにでも隠れろ。']],
      hiding: [['P', 'いーち、にー、さーん……'], ['P', '……きゅー、じゅー！ もーいーかい？'], ['P', 'どこだー？ こたつの中か？ ……いねぇ。'], ['P', 'ベッドの下か？ ……ほこりしかねぇ。'], ['P', 'くそ、ぜんぜん見つからん！ 降参だ、出てこい！']],
      early: [['P', 'おいおい、まだ数えてる途中だぞ！']],
      hideDone: [['P', 'お前、隠れるのうまいな。……物音ひとつ、しなかった。'], ['M', '……ありがとう。たぶん、学生時代の経験だよ。']],
      sit: [['P', 'もういい、こたつ入れ。乾杯するぞ。'], ['P', 'こたつの近くで座れよ。立ったままだと、乾杯の格好がつかん。']],
      cheers: [['P', 'メリークリスマス！ 独り身に、乾杯だ！'], ['M', '……かんぱい。']],
      drunk: [['P', 'おい、ペース早くないか？ まだ 1 本目だぞ。'], ['M', '……あれ。天井が、まわってる。'], ['P', 'ははは、がたす、顔が真っ赤だ。'], ['P', '……なあ、窓の外、いま何か光らなかったか？'], ['M', '……きっと、雪……だよ……']],
      quip: ['ん？ ビール、まだか？', '俺は動かん。こたつが俺を離さない。', 'ふんどしが、ゆるんだ気がする。……気のせいだ。']
    },
    gatasu: {   // 相棒ががたす（自分は珍光）
      start: [['P', 'あ、ちんこう。おかえり。足音ですぐ分かったよ。'], ['P', '雪の山小屋で、こたつ。……いまの僕ら、たぶん日本でいちばん幸せな独身だよ。'], ['M', '……基準がせまいな。'], ['P', 'ちょっと、部屋を見回してみて。酔いがさめるから。']],
      walk: [['P', 'ちんこう、ビールが切れたんだ。冷蔵庫から取ってきてくれる？'], ['P', '僕、足がしびれてて……いや、猫背で腰が。']],
      inspect: [['P', '冷蔵庫は、そこだよ。扉を手前に引いて、中の缶を取るだけ。']],
      fridge: [['P', '1 本しかないね。ちんこう、半分こ……しないよね。']],
      bag: [['P', '取れた？ 持ち物を開いて、確かめてみて。'], ['M', '缶ビールだ。以上。'], ['P', 'いや、そこは「たしかに」って言ってよ。']],
      dark: [['P', 'わっ、真っ暗！ ……ブレーカーが落ちたんだ。こたつ・ストーブ・電気毛布で、1500W 超え。'], ['M', '……難しいことは、わからん。'], ['P', '懐中電灯をつけて。リュックに入ってたでしょ。']],
      breaker: [['P', 'ありがとう。ブレーカーは南の壁にあるよ。レバーを上げるだけ。'], ['P', '僕は動かないよ。暗闇で動く猫背は、ただの事故物件だから。']],
      power: [['P', '復旧！ ありがとう。助かった。'], ['M', '……まあな。だりぃけど。']],
      run: [['P', 'ねえ、ちんこう。あのベッドに、ダイブしたくならない？ 僕は、したい。……したことないけど。'], ['P', '助走をつけるのがコツらしいよ。走ってみて。']],
      mount: [['P', 'いまだ、行って！ ベッドの手前まで行って、乗るんだ！']],
      onBed: [['P', 'どう？ ふかふか？'], ['M', '……ほこりっぽい。']],
      hide: [['P', '次は、かくれんぼをしよう。大人になってから、いちばんやってない遊びだよ。'], ['P', '僕が鬼ね。10 数えるから、クローゼットにでも隠れて。']],
      hiding: [['P', 'いーち、にー、さーん……'], ['P', '……きゅう、じゅう。もう、いいかい？'], ['P', 'どこだろう。こたつの中……いない。'], ['P', 'ベッドの下……ほこりだけ。'], ['P', 'ぜんぜん見つからない。降参だよ。出てきて。']],
      early: [['P', 'ちょっと待って。まだ数えてる途中だよ。']],
      hideDone: [['P', 'ちんこう、クローゼットがミシミシいってたよ。バレバレだった。'], ['M', '……見つからなかったろ。'], ['P', '僕が気づかないふりを、してあげたんだよ。']],
      sit: [['P', 'こたつに入って。そろそろ、乾杯の時間だよ。'], ['P', 'こたつの近くで座ってね。立ったままの乾杯は、ちょっと格好がつかないから。']],
      cheers: [['P', 'メリークリスマス。独り身の、僕らに、乾杯。'], ['M', '乾杯だ。']],
      drunk: [['P', 'ちんこう、ペース早いよ。まだ 1 本目なのに。'], ['M', '……あれ。天井が、まわってる。'], ['P', 'ふふ、顔が真っ赤。……あれ、窓の外、いま何か光った？'], ['M', '……雪だろ……ねむ……']],
      quip: ['なに？ ……ごめん、考えごとしてた。冬コミの新刊。……入稿まで、あと 2 日しかないんだよね。', '僕のことは気にしないで。猫背は持病のせいだから。', 'ちんこうの足音は、すぐ分かるよ。']
    }
  };

  /* ---------- 操作の説明（PC・スマホ・コントローラー） ---------- */
  const CTL = {
    look: { pc: 'マウスで見回す（画面をクリックするとマウスが固定される。Esc で解除）', sp: '画面の右がわを、指でなぞって見回す', pad: '右スティックで見回す' },
    walk: { pc: 'W A S D（または矢印キー）で歩く', sp: '画面の左下を、指でなぞって歩く', pad: '左スティックで歩く' },
    inspect: { pc: '物に画面の真ん中を合わせて、E か F（または左クリック）で調べる', sp: '物に画面の真ん中を合わせて、下の「調べる」ボタン', pad: '物に画面の真ん中を合わせて、A ボタン' },
    bag: { pc: 'I キーで持ち物を開く', sp: '右上の 🎒 をタップして開く', pad: 'Y か ＋ で持ち物を開く' },
    bagClose: { pc: '閉じるのは、E・Space・Esc・「とじる」', sp: '「とじる」ボタンで閉じる', pad: 'Y・＋・B で閉じる' },
    light: { pc: 'L キーで、懐中電灯をつける', sp: '右上の 🔦 ボタンをタップ', pad: 'X ボタン' },
    run: { pc: 'Space キーを押したまま、W で前へ進むと走る', sp: '右の丸いボタンを押したまま、左下をなぞって進む', pad: 'R1・R2・L1・L2 のどれかを押しながら、左スティックで進む' },
    mount: { pc: 'ベッドの正面で Space キー（アクション）を押して乗る', sp: 'ベッドの正面で、右の丸いボタン（「乗る：ベッド」）', pad: 'ベッドの正面で B ボタン' },
    dismount: { pc: 'もう一度 Space キーで降りる', sp: '右の丸いボタン（「降りる」）', pad: 'B ボタンで降りる' },
    hide: { pc: 'クローゼットに画面の真ん中を合わせて、E か F で隠れる', sp: 'クローゼットに合わせて、下の「調べる」ボタンで隠れる', pad: 'クローゼットに合わせて、A ボタンで隠れる' },
    hideWait: { pc: '息をひそめて、じっと待つ（動けない）', sp: '息をひそめて、じっと待つ（動けない）', pad: '息をひそめて、じっと待つ（動けない）' },
    hideExit: { pc: '出る：E か Space キー', sp: '下の「出る」ボタン', pad: 'A か B ボタンで出る' },
    sit: { pc: 'C キーで座る（もう一度で立つ）', sp: '右の「座る」ボタン', pad: 'L3・R3（スティックを押しこむ）かセレクトで座る' }
  };
  const DEV_NAME = { pc: 'PC', sp: 'スマホ', pad: 'コントローラー' };

  const mk = (n, c, o) => K.mat(n, Object.assign({ color: hex(c) }, o || {}));
  let T = null, built = false, pn = '', mn = '';
  const world = {};   // build() が作る物

  /* ---------- 木の質感（canvas。assets/tex/tut_logwall.jpg・tut_floor.jpg があれば、読めたものに差しかえる） ---------- */
  function drawLog(x, w, h) {
    x.fillStyle = '#3a2414'; x.fillRect(0, 0, w, h);
    const n = 5, lh = h / n;
    for (let i = 0; i < n; i++) {
      const y0 = i * lh, g = x.createLinearGradient(0, y0, 0, y0 + lh);
      g.addColorStop(0, '#3a2414'); g.addColorStop(.16, '#8a5c38'); g.addColorStop(.5, '#9a6a42'); g.addColorStop(.84, '#80532f'); g.addColorStop(1, '#33200f');
      x.fillStyle = g; x.fillRect(0, y0, w, lh);
      for (let k = 0; k < 12; k++) { x.fillStyle = `rgba(50,28,12,${rnd(.04, .1)})`; x.fillRect(rnd(0, w), y0 + rnd(10, lh - 10), rnd(60, 220), 2); }
      if (Math.random() < .5) { x.fillStyle = 'rgba(45,25,10,.5)'; x.beginPath(); x.ellipse(rnd(40, w - 40), y0 + lh * rnd(.35, .65), rnd(6, 10), rnd(4, 6), 0, 0, 7); x.fill(); }
    }
  }
  function drawFloor(x, w, h) {
    x.fillStyle = '#5a3d24'; x.fillRect(0, 0, w, h);
    const n = 8, ph = h / n;
    for (let i = 0; i < n; i++) {
      x.fillStyle = `hsl(28,${rnd(32, 42)}%,${rnd(26, 34)}%)`; x.fillRect(0, i * ph + 1, w, ph - 2);
      for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(30,16,6,${rnd(.06, .2)})`; x.fillRect(rnd(0, w), i * ph + rnd(3, ph - 3), rnd(40, 200), 1); }
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(rnd(0, w), i * ph, 2, ph);
    }
  }
  const surf = [];   // {m, kind, u, v}
  const TEXFILE = { wall: 'tut_logwall', floor: 'tut_floor', ceil: 'tut_ceiling', door: 'tut_door' };
  function woodMat(name, kind, u, v) {
    const m = mk(name, '#ffffff', { spec: kind === 'floor' ? new C3(.1, .09, .07) : new C3(.05, .04, .03) });
    const t = new B.DynamicTexture(name + 'T', { width: 512, height: 512 }, scene, true);
    (kind === 'floor' ? drawFloor : drawLog)(t.getContext(), 512, 512); t.update();
    t.uScale = u; t.vScale = v; m.diffuseTexture = t;
    surf.push({ m, kind, u, v });
    return m;
  }
  function probeTextures() {   // 写真ふうの質感（色と法線マップ）があれば差しかえる（無ければ canvas のまま）
    for (const kind of ['wall', 'floor', 'ceil', 'door']) {
      const base = 'assets/tex/' + TEXFILE[kind];
      fetch(base + '.jpg', { method: 'HEAD' }).then(r => {
        if (!r.ok) return;
        surf.filter(s => s.kind === kind).forEach(s => {
          const t = new B.Texture(base + '.jpg', scene); t.uScale = s.u; t.vScale = s.v; t.anisotropicFilteringLevel = 8; s.m.diffuseTexture = t;
          const n = new B.Texture(base + '_n.jpg', scene); n.uScale = s.u; n.vScale = s.v; n.anisotropicFilteringLevel = 8; s.m.bumpTexture = n; s.m.useParallax = false;
          if (s.m.bumpTexture) s.m.bumpTexture.level = kind === 'wall' ? 1.2 : 1.0;
        });
      }).catch(() => { });
    }
  }

  /* GLB を置いたあと、壁にかける小物（ブレーカー・窓）が床から始まる形のとき、高さを合わせる */
  function liftTo(holder, cy, maxH) {
    try {
      const b = holder.getHierarchyBoundingVectors(true), h = b.max.y - b.min.y;
      if (b.min.y - holder.position.y < .25 && h < maxH) holder.position.y += cy - (b.min.y + b.max.y) / 2;
    } catch (_) { }
  }

  /* 扉（冷蔵庫）：ちょうつがいの node を回す。開く向きは、前（holder の +z）へ動く向きを試して決める */
  function nodeCenterZ(node, holder) {
    const ms = (node.getTotalVertices && node.getTotalVertices() > 0 ? [node] : []).concat(node.getChildMeshes ? node.getChildMeshes() : []);
    let mn_ = new V3(1e9, 1e9, 1e9), mx = new V3(-1e9, -1e9, -1e9);
    ms.forEach(m => { m.computeWorldMatrix(true); const bb = m.getBoundingInfo().boundingBox; mn_ = V3.Minimize(mn_, bb.minimumWorld); mx = V3.Maximize(mx, bb.maximumWorld); });
    holder.computeWorldMatrix(true);
    return V3.TransformCoordinates(mn_.add(mx).scale(.5), holder.getWorldMatrix().clone().invert()).z;
  }
  function setDoor(a) {
    const d = world.door; if (!d || !d.node) return;
    const n = d.node;
    if (n.rotationQuaternion) n.rotationQuaternion = d.q0.multiply(B.Quaternion.RotationAxis(V3.Up(), a)); else n.rotation.y = d.r0 + a;
    n.computeWorldMatrix(true);
  }
  function useDoor(node, holder) {
    const d = world.door = { node, cur: 0, target: 0, sign: 1, q0: node.rotationQuaternion ? node.rotationQuaternion.clone() : null, r0: node.rotation ? node.rotation.y : 0 };
    try { const z0 = nodeCenterZ(node, holder); setDoor(1.2); const z1 = nodeCenterZ(node, holder); d.sign = z1 > z0 ? 1 : -1; setDoor(0); } catch (_) { }
  }

  /* ---------- 部屋を作る ---------- */
  function build() {
    if (built) return; built = true;
    const box = K.box, solid = K.solid, ph = {};   // ph[名前]：その物の仮の形（GLB が読めたら隠す）
    const wood = mk('tutWood', '#6a4a30'), dark = mk('tutDark', '#3a2818'), cloth = mk('tutCloth', '#b8a88a'), metal = mk('tutMetal', '#8a8f90', { spec: new C3(.3, .3, .3) });

    // 天井のあかりの影（やわらかい影。影を落とす物はこの 1 つの光だけ。GLB の置き物を casters に足す）
    const casters = [];
    function addCaster(m) { casters.push(m); if (world.sg) world.sg.addShadowCaster(m); }
    const gl = (file, x, y, z, ry, hide, o = {}) => K.placeGLB(file, x, y, z, ry, hide, Object.assign({}, o, { onLoad: r => { r.meshes.forEach(m => { if (m.getTotalVertices && m.getTotalVertices() > 0 && !/shell/.test(file)) addCaster(m); }); if (o.onLoad) o.onLoad(r); } }));
    // 壁・床・天井（6m × 5m、高さ 2.6m）。窓は北の壁（z=5）の x=2.6〜3.8・高さ .95〜1.95
    const wm = (name, w, h) => woodMat(name, 'wall', w / 1.04, h / 1.04);   // 画像 1 枚＝壁 1.04m（丸太 4 本。殻の丸太と段がそろう）
    box(6.4, RH, .2, wm('tutW1', 6.4, RH), X(3), RH / 2, Z(-.1), { solid: true, cast: false });                  // 南
    box(.2, RH, 5, wm('tutW2', 5, RH), X(-.1), RH / 2, Z(2.5), { solid: true, cast: false });                      // 西
    box(.2, RH, 5, wm('tutW3', 5, RH), X(6.1), RH / 2, Z(2.5), { solid: true, cast: false });                      // 東
    box(2.8, RH, .2, wm('tutW4', 2.8, RH), X(1.2), RH / 2, Z(5.1), { solid: true, cast: false });                  // 北（窓の左）
    box(2.4, RH, .2, wm('tutW5', 2.4, RH), X(5.0), RH / 2, Z(5.1), { solid: true, cast: false });                  // 北（窓の右）
    box(1.2, .95, .2, wm('tutW6', 1.2, .95), X(3.2), .475, Z(5.1), { solid: true, cast: false });                  // 窓の下
    box(1.2, .65, .2, wm('tutW7', 1.2, .65), X(3.2), 1.95 + .325, Z(5.1), { solid: true, cast: false });           // 窓の上
    box(6, .1, 5, woodMat('tutFl', 'floor', 3, 2.5), X(3), -.05, Z(2.5), { cast: false });
    box(6.4, .1, 5.4, woodMat('tutCeil', 'ceil', 6.4 / 1.2, 5.4 / 1.2), X(3), RH + .05, Z(2.5), { cast: false });
    ph.beams = [.9, 2.5, 4.1].map(z => box(6, .18, .2, dark, X(3), RH - .09, Z(z), { cast: false }));                  // 天井のはり（仮。殻の GLB が読めたら隠す）
    // 床の敷物（こたつの下）
    ph.clutter = [box(2.7, .015, 2.3, mk('tutRug', '#7a2e26'), X(3.2), .008, Z(2.9), { cast: false })];

    // 窓の向こう：暗い青の夜と、ふぶく雪
    const night = B.MeshBuilder.CreatePlane('tutNight', { width: 14, height: 7, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
    night.position.set(X(3.2), 1.6, Z(8)); night.isPickable = false;
    const nm = mk('tutNightM', '#000000', { emissive: hex('#0c1830') }); nm.disableLighting = true; night.material = nm;
    const flake = new B.DynamicTexture('tutFlake', { width: 32, height: 32 }, scene, true);
    { const x = flake.getContext(), g = x.createRadialGradient(16, 16, 0, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); flake.update(); flake.hasAlpha = true; }
    const snow = new B.ParticleSystem('tutSnow', 260, scene);
    snow.particleTexture = flake; snow.emitter = new V3(X(3.2), 3.8, Z(6.2)); snow.minEmitBox = new V3(-3, 0, -1); snow.maxEmitBox = new V3(3, 0, 1.3);
    snow.direction1 = new V3(-.25, -1, -.15); snow.direction2 = new V3(.25, -1, .15); snow.minEmitPower = .5; snow.maxEmitPower = 1;
    snow.minLifeTime = 3; snow.maxLifeTime = 5; snow.emitRate = 70; snow.minSize = .035; snow.maxSize = .09; snow.gravity = new V3(0, -.25, 0);
    snow.color1 = new B.Color4(1, 1, 1, .9); snow.color2 = new B.Color4(.85, .92, 1, .8); snow.colorDead = new B.Color4(1, 1, 1, 0);
    snow.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; snow.preWarmCycles = 120; snow.preWarmStepOffset = 4; snow.start();
    // 窓（仮の枠とガラス）。tut_window.glb
    ph.win = [];
    for (const [w, h, d, x, y] of [[1.3, .06, .1, 3.2, 1.97], [1.3, .06, .1, 3.2, .93], [.06, 1.1, .1, 2.58, 1.45], [.06, 1.1, .1, 3.82, 1.45], [.04, 1.0, .06, 3.2, 1.45]]) ph.win.push(box(w, h, d, wood, X(x), y, Z(4.93), { cast: false }));
    { const g = B.MeshBuilder.CreatePlane('tutGlass', { width: 1.2, height: 1.0 }, scene); g.position.set(X(3.2), 1.45, Z(5)); g.material = mk('tutGlassM', '#9fb8d8', { alpha: .18, spec: new C3(.9, .9, .9) }); g.isPickable = false; ph.win.push(g); }
    world.win = gl('tut_window.glb', X(3.2), 0, Z(5.0), PI, ph.win, { onLoad: () => liftTo(world.win, 1.45, 1.7) });
    K.hitbox(1.3, 1.1, .3, X(3.2), 1.45, Z(4.85), { kind: 'tutWindow' });

    // 明かり：天井のペンダントライト（かさの中の電球。かさは tut_clutter.glb）・ストーブのほのお
    const bulbM = mk('tutBulb', '#000000', { emissive: hex('#ffd9a0') }); bulbM.disableLighting = true;
    const bulb = B.MeshBuilder.CreateSphere('tutBulbS', { diameter: .085, segments: 8 }, scene); bulb.position.set(X(3), RH - .47, Z(2.5)); bulb.material = bulbM; bulb.isPickable = false;
    const cord = B.MeshBuilder.CreateCylinder('tutCord', { height: .3, diameter: .02 }, scene); cord.position.set(X(3), RH - .15, Z(2.5)); cord.material = dark; cord.isPickable = false;
    const lamp = new B.PointLight('tutLamp', new V3(X(3), RH - .47, Z(2.5)), scene); lamp.diffuse = hex('#ffb866'); lamp.intensity = 1.5; lamp.range = 11;
    const stoveL = new B.PointLight('tutStoveL', new V3(X(5.3), .6, Z(2.2)), scene); stoveL.diffuse = hex('#ff7a2a'); stoveL.intensity = .7; stoveL.range = 4.5;
    world.lamp = lamp; world.bulbM = bulbM; world.stoveL = stoveL;
    try {   // やわらかい影（光は 1 つだけ。軽くするため 512・数フレームに 1 回）
      const sg = world.sg = new B.ShadowGenerator(512, lamp);
      if (scene.getEngine().webGLVersion > 1) { sg.usePercentageCloserFiltering = true; sg.filteringQuality = B.ShadowGenerator.QUALITY_LOW; } else { sg.useExponentialShadowMap = true; }
      sg.bias = .003; sg.normalBias = .02; sg.setDarkness(.15);
      sg.getShadowMap().refreshRate = 3;
      casters.forEach(m => sg.addShadowCaster(m));
    } catch (e) { console.warn('shadow', e); world.sg = null; }

    // 入り口の扉（南の壁。出られない）
    box(.95, 2.0, .08, woodMat('tutDoorM', 'door', 1, 1), X(4.9), 1, Z(.05), { kind: 'tutDoor', cast: false });
    ph.doorKnob = [box(.06, .06, .1, metal, X(4.55), 1.0, Z(.1), { cast: false })];
    // 丸太の壁・はり・戸口の金具の殻（tut_room_shell.glb。部屋の座標そのまま：Blender の x,y が部屋の x,z。当たりは上の壁の箱のまま）
    ph.shell = [...ph.beams, ...ph.doorKnob];
    world.shell = gl('tut_room_shell.glb', X(0), 0, Z(0), PI, ph.shell);

    // 石油ストーブ（東の壁ぎわ）。tut_stove.glb
    ph.stove = [box(.45, .6, .45, mk('tutStoveM', '#7a2e22'), X(5.55), .3, Z(2.2), { solid: true, kind: 'tutStove' })];
    { const t = B.MeshBuilder.CreateCylinder('tutStoveTop', { height: .04, diameter: .3 }, scene); t.position.set(X(5.55), .62, Z(2.2)); t.material = mk('tutGlow', '#000000', { emissive: hex('#ff6a1a') }); t.isPickable = false; ph.stove.push(t); }
    gl('tut_stove.glb', X(5.55), 0, Z(2.2), -PI / 2, ph.stove);

    // 冷蔵庫（東の壁ぎわ。扉は door という名前の子。ちょうつがいが原点）。tut_fridge.glb
    const fh = gl('tut_fridge.glb', X(5.66), 0, Z(3.9), -PI / 2, [], {
      onLoad: r => {
        const d = r.meshes.find(m => m.name === 'door') || (r.transformNodes || []).find(n => n.name === 'door') || r.meshes.find(m => /^door/i.test(m.name));
        if (d) { useDoor(d, fh); ph.fridge.forEach(m => m.setEnabled(false)); }
      }
    });
    ph.fridge = [];
    { const body = box(.6, 1.5, .62, mk('tutFridgeM', '#d8dcd8', { spec: new C3(.35, .35, .35) }), 0, .75, 0, { parent: fh, cast: false, kind: 'tutFridge' });
      const fs = mk('tutFridgeM2', '#c9cdc9', { spec: new C3(.35, .35, .35) });
      const hinge = new B.TransformNode('tutFHinge', scene); hinge.parent = fh; hinge.position.set(-.3, 0, .33);
      const dm = box(.6, 1.44, .04, fs, .3, .75, .02, { parent: hinge, cast: false });
      ph.fridge.push(body, dm, hinge);
      world.fhold = fh; useDoor(hinge, fh);   // 仮の扉（GLB が読めたら GLB の扉に切りかえ）
      K.hitbox(.7, 1.5, .8, X(5.55), .75, Z(3.9), { kind: 'tutFridge' });
      solid(.66, 1.5, .66, X(5.66), Z(3.9)); }
    // 缶ビール（扉を開けると見える）。tut_can.glb
    ph.can = [];
    { const c = B.MeshBuilder.CreateCylinder('tutCanP', { height: .15, diameter: .066 }, scene); c.position.set(X(5.3), .98, Z(3.9)); c.material = mk('tutCanM', '#c9d0d4', { emissive: hex('#222a30') }); c.isPickable = false; ph.can.push(c);
      const tr = box(.35, .03, .4, metal, X(5.25), .9, Z(3.9), { cast: false }); ph.can.push(tr);
      world.can = gl('tut_can.glb', X(5.55), .73, Z(3.9), 0, ph.can);   // 冷蔵庫の中の棚（高さ .73m）の上
      world.canHit = K.hitbox(.32, .4, .32, X(5.55), .85, Z(3.9), { kind: 'tutCan' });
      [world.can, world.canHit, c, tr].forEach(m => m && m.setEnabled(false)); }

    // ブレーカー（南の壁の高い所）。tut_breaker.glb
    ph.brk = [box(.34, .5, .12, mk('tutBrkM', '#7d8688', { spec: new C3(.3, .3, .3) }), X(2.9), 1.45, Z(.06), { kind: 'tutBreaker', cast: false })];
    ph.brk.push(box(.08, .16, .05, mk('tutLever', '#c2463a'), X(2.9), 1.5, Z(.14), { cast: false }));
    world.brk = gl('tut_breaker.glb', X(2.9), 0, Z(.06), 0, ph.brk, { onLoad: () => liftTo(world.brk, 1.45, .9) });
    K.hitbox(.6, .8, .5, X(2.9), 1.45, Z(.25), { kind: 'tutBreaker' });

    // ベッド（西の壁ぎわ。頭が西）。tut_bed.glb
    const bedFrame = box(2.0, .3, 1.0, wood, X(1.1), .2, Z(1.2), { solid: true, kind: 'tutBed' });
    ph.bed = [bedFrame, box(1.92, .14, .94, cloth, X(1.1), .39, Z(1.2), { cast: false, kind: 'tutBed' }), box(.4, .1, .7, mk('tutPillow', '#e8e0d0'), X(.3), .5, Z(1.2), { cast: false })];
    K.platform('tutBed', X(1.1), Z(1.2), 2.0, 1.0, .47, [bedFrame]);
    gl('tut_bed.glb', X(1.1), 0, Z(1.2), PI, ph.bed);   // 長い辺が東西（東向きに足もと）。頭の板は西の壁ぎわ

    // クローゼット（北西のすみ。正面は南）。tut_closet.glb
    ph.closet = [box(1.2, 2.0, .55, mk('tutClosetM', '#7a5636'), X(1.0), 1, Z(4.7), { solid: true, kind: 'tutCloset' })];
    ph.closet.push(box(.02, 1.9, .02, dark, X(1.0), 1, Z(4.41), { cast: false }), box(.05, .18, .04, metal, X(.9), 1.0, Z(4.39), { cast: false }), box(.05, .18, .04, metal, X(1.1), 1.0, Z(4.39), { cast: false }));
    gl('tut_closet.glb', X(1.0), 0, Z(4.7), PI, ph.closet);
    K.hitbox(1.3, 2.0, .5, X(1.0), 1, Z(4.25), { kind: 'tutCloset' });
    K.hides.push({ x: X(1.0), z: Z(4.72), ex: X(1.0), ez: Z(3.6), yaw: PI, what: 'クローゼット' });

    // こたつ（部屋の中ほど）。tut_kotatsu.glb。上には缶とつまみ
    ph.kot = [box(1.0, .06, 1.0, mk('tutKotTop', '#8a6240'), X(3.2), .44, Z(2.9), { cast: false, kind: 'tutKotatsu' }), box(1.3, .24, 1.3, mk('tutFuton', '#a83a32'), X(3.2), .3, Z(2.9), { solid: true, kind: 'tutKotatsu' })];
    for (const [x, z] of [[3.0, 2.75], [3.4, 3.0], [3.15, 3.1]]) ph.kot.push(B.MeshBuilder.CreateCylinder('tutOldCan', { height: .12, diameter: .066 }, scene));
    ph.kot.slice(2).forEach((c, i) => { const [x, z] = [[3.0, 2.75], [3.4, 3.0], [3.15, 3.1]][i]; c.position.set(X(x), .53, Z(z)); c.material = mk('tutOldCanM', '#7a8a96'); c.isPickable = false; });
    gl('tut_kotatsu.glb', X(3.2), 0, Z(2.9), 0, ph.kot);
    box(.5, .06, .5, mk('tutZab', '#4a5a7a'), X(4.3), .03, Z(2.9), { cast: false });   // 座ぶとん（自分）

    // 相棒（こたつの西がわで、東を向いてすわっている）。tut_gatasu.glb / tut_chinko.glb
    const pk = G.char === 'chinko' ? 'gatasu' : 'chinko';
    box(.5, .06, .5, mk('tutZab2', '#7a4a4a'), X(2.15), .03, Z(2.9), { cast: false });
    ph.person = [];
    const ph0 = gl('tut_' + pk + '.glb', X(2.15), 0, Z(2.9), PI / 2, ph.person);
    world.partner = { node: ph0, ry: PI / 2, to: PI / 2, bob: 0 };
    const skin = mk('tutSkin', '#e0b890'), P = (w, h, d, m, x, y, z, rx) => { const b = box(w, h, d, m, x, y, z, { parent: ph0, cast: false }); if (rx) b.rotation.x = rx; ph.person.push(b); return b; };
    if (pk === 'chinko') {   // がっしりしたふんどし姿（仮の形）
      P(.6, .5, .36, skin, 0, .62, 0); P(.62, .12, .38, mk('tutFund', '#f0ecdc'), 0, .34, 0); P(.62, .2, .7, skin, 0, .17, .1);
      const hd = B.MeshBuilder.CreateSphere('tutHead', { diameter: .26 }, scene); hd.parent = ph0; hd.position.set(0, 1.0, 0); hd.material = skin; hd.isPickable = false; ph.person.push(hd);
      P(.12, .4, .14, skin, -.37, .6, .08, .3); P(.12, .4, .14, skin, .37, .6, .08, .3);
    } else {                 // ひょろっとした猫背・メガネ（仮の形）
      P(.36, .5, .24, mk('tutHood', '#4e5c70'), 0, .6, .02, .35); P(.4, .16, .55, mk('tutJeans', '#2e3646'), 0, .16, .12);
      const hd = B.MeshBuilder.CreateSphere('tutHead', { diameter: .24 }, scene); hd.parent = ph0; hd.position.set(0, .94, .12); hd.material = skin; hd.isPickable = false; ph.person.push(hd);
      P(.2, .03, .02, mk('tutGlasses', '#1a1a1a'), 0, .96, .24); P(.1, .4, .12, mk('tutHood2', '#4e5c70'), -.24, .55, .1, .3); P(.1, .4, .12, mk('tutHood3', '#4e5c70'), .24, .55, .1, .3);
    }
    solid(.5, 1, .5, X(2.15), Z(2.9));
    K.hitbox(.8, 1.2, .8, X(2.15), .6, Z(2.9), { kind: 'tutPartner' });

    // クリスマスツリー（北東のすみ。まばたく飾り）
    ph.tree = [];
    const gm = mk('tutTreeM', '#1f5a32');
    for (let i = 0; i < 3; i++) { const c = B.MeshBuilder.CreateCylinder('tutTree', { height: .5, diameterTop: 0, diameterBottom: .75 - i * .2, tessellation: 12 }, scene); c.position.set(X(5.45), .4 + i * .32, Z(4.65)); c.material = gm; c.isPickable = false; if (i === 0) { c.metadata = { kind: 'tutTree' }; } ph.tree.push(c); }
    ph.tree.push(box(.14, .3, .14, wood, X(5.45), .15, Z(4.65), { cast: false, kind: 'tutTree' }));
    ph.tree.push(box(.01, .01, .01, wood, X(5.45), 1.2, Z(4.65), { cast: false }));
    world.tree = [];
    [['#ff3a3a', .22, 0], ['#ffd54a', .12, 1.7], ['#4ac8ff', .18, 3.1], ['#8aff7a', .1, 4.4], ['#ff7ae6', .2, 5.5], ['#ffd54a', .3, 2.2]].forEach(([c, r, a], i) => {
      const m = mk('tutOrn' + i, '#000000', { emissive: hex(c) }); m.disableLighting = true;
      const s = B.MeshBuilder.CreateSphere('tutOrn', { diameter: .07 }, scene); s.position.set(X(5.45) + Math.cos(a) * (.32 - r * .5) * .8, .35 + (i % 3) * .3 + r * .4, Z(4.65) + Math.sin(a) * (.32 - r * .5) * .8); s.material = m; s.isPickable = false;
      world.tree.push({ m, c: hex(c), ph: i * 1.3 });
    });
    solid(.5, 1.2, .5, X(5.45), Z(4.65));

    // 壁ぎわの小物：缶の山（東の壁ぎわの床）
    for (let i = 0; i < 4; i++) { const c = B.MeshBuilder.CreateCylinder('tutOldCan2', { height: .12, diameter: .066 }, scene); c.position.set(X(4.1 + i * .12), .06, Z(4.6)); c.material = mk('tutOldCanM2', '#7a8a96'); c.isPickable = false; ph.clutter.push(c); }

    // 散らかった小物（tut_clutter.glb。敷物・こたつの上・ブーツ・まき・コート・時計・ペンダントライト・ツリー・棚・リュック・段ボール・ポスターなど。部屋の座標そのまま）
    ph.clutter.push(...ph.tree, cord);
    world.glow = [];
    world.clutter = gl('tut_clutter.glb', X(0), 0, Z(0), PI, ph.clutter, {
      onLoad: r => r.meshes.forEach(me => { const ms = me.material ? (me.material.subMaterials || [me.material]) : []; ms.forEach(m => { if (m && m.name === 'mat_shade_glow') world.glow.push({ m, e: m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity }); }); })
    });
    world.ph = ph;
    probeTextures();
  }

  /* ---------- 字幕（相棒との会話。声なし） ---------- */
  const subQ = []; let subT = 0;
  function talkLines(lines, hold) { lines.forEach(l => subQ.push({ who: l[0] === 'P' ? pn : l[0] === 'M' ? mn : l[0], me: l[0] === 'M', text: l[1], hold })); }
  function updateSub(dt) {
    if ((subT -= dt) > 0) return;
    const el = $('#tutSub'), n = subQ.shift();
    if (!n) { el.classList.remove('on'); return; }
    el.innerHTML = `<b>${esc(n.who)}</b>${esc(n.text)}`; el.style.borderLeftColor = n.me ? '#8fd39a' : '#e9a55b'; el.classList.add('on');
    subT = n.hold || Math.max(2.4, n.text.length * .095 + .7);
    if (!audio.se('tap', .5, 0, n.me ? 1.2 : .9)) audio.tone(n.me ? 520 : 380, n.me ? 480 : 340, .06, .03);
  }
  const later = (sec, fn) => T.tm.push({ at: T.t + sec, fn });

  /* ---------- ステップ ---------- */
  const dist = (x, z) => Math.hypot(player.position.x - X(x), player.position.z - Z(z));
  const STEPS = [
    { id: 'look', goal: 'まわりを見回してみよう。', ctl: 'look',
      enter() { later(1.0, () => talkLines(LN[T.pk].start)); },
      done() { return T.look > 1.4; } },
    { id: 'walk', goal: '歩いて、冷蔵庫（東の壁ぎわ）まで行こう。', ctl: 'walk',
      enter() { talkLines(LN[T.pk].walk); },
      done() { return dist(5.1, 3.9) < 1.6; } },
    { id: 'inspect', goal: () => world.door && world.door.target ? '冷蔵庫の缶ビールを取ろう。' : '冷蔵庫を調べて、扉を開けよう。', ctl: 'inspect',
      enter() { talkLines(LN[T.pk].inspect); },
      done() { return G.inv.includes('tut-beer'); } },
    { id: 'bag', goal: () => T.bagOpened ? '持ち物の画面を、閉じよう。' : '持ち物を開いて、缶ビールを確かめよう。', ctl: () => T.bagOpened ? 'bagClose' : 'bag',
      enter() { T.bagOpened = false; later(.8, () => talkLines(LN[T.pk].bag)); },
      done() { const open = !$('#bag').hidden; if (open) T.bagOpened = true; return T.bagOpened && !open; } },
    { id: 'light', goal: '停電だ！ 懐中電灯をつけよう。', ctl: 'light',
      enter() { later(1.0, () => { blackout(); talkLines(LN[T.pk].dark); }); },
      done() { return T.dark && G.light; } },
    { id: 'breaker', goal: '南の壁のブレーカーを調べて、電気を戻そう。', ctl: 'inspect',
      enter() { talkLines(LN[T.pk].breaker); },
      done() { return !T.dark; } },
    { id: 'run', goal: '走ってみよう。部屋の中で助走をつけて！', ctl: 'run',
      enter() { T.runD = 0; later(.8, () => talkLines(LN[T.pk].power)); later(4.5, () => talkLines(LN[T.pk].run)); },
      done() { return T.runD > 4; } },
    { id: 'mount', goal: 'ベッドの前まで走って、乗ってみよう。', ctl: 'mount',
      enter() { talkLines(LN[T.pk].mount); },
      done() { return !!(G.on && G.on.key === 'tutBed'); } },
    { id: 'dismount', goal: 'ベッドから降りよう。', ctl: 'dismount',
      enter() { talkLines(LN[T.pk].onBed); },
      done() { return !G.on; } },
    { id: 'hide', goal: () => T.hideX ? '「出てこい」と言われた。クローゼットから出よう。' : G.hidden ? '息をひそめて、相棒が探しおわるまで待とう。' : '相棒がかくれんぼの鬼だ。クローゼットに隠れよう。', ctl: () => T.hideX ? 'hideExit' : G.hidden ? 'hideWait' : 'hide',
      enter() { T.hideT = 0; T.hideN = 0; T.hideX = false; T.wasHid = false; T.partnerTurn = -PI / 2; later(.5, () => talkLines(LN[T.pk].hide)); },
      done() { return T.hideDone; } },
    { id: 'sit', goal: 'こたつの近くに座ろう。乾杯だ！', ctl: 'sit',
      enter() { T.partnerTurn = PI / 2; talkLines(LN[T.pk].hideDone); later(.5, () => talkLines(LN[T.pk].sit)); },
      done() { return G.sit && dist(3.2, 2.9) < 2.2; } }
  ];

  const HIDE_AT = [.9, 3.6, 6.4, 9.2, 12.0];   // 隠れてからの秒（字幕 5 つ。最後で「出てこい」）

  /* 停電（ブレーカーが落ちた）。明かりを消す。ストーブの火だけ、ほんのり残る */
  function blackout() {
    T.dark = true; G.tutDark = true;
    if (!audio.se('blackout')) { audio.hit(250, .5, .5); audio.tone(120, 50, 1.2, .12); }
    G.light = false; K.flash.setEnabled(false); $('#bLight').classList.add('off'); G.flick = 1;
  }
  function powerOn() {
    T.dark = false; G.tutDark = false; G.flick = .6;
    G.light = false; K.flash.setEnabled(false); $('#bLight').classList.add('off');   // 明るい部屋では、懐中電灯はまぶしいので消す
    if (!audio.se('power')) { audio.tone(60, 120, 1.2, .18); audio.hit(1200, .1, .3); }
  }

  /* ---------- 見た目の更新（毎フレーム） ---------- */
  function animate(dt, now) {
    const w = world, l = w.lamp;
    const on = !T.dark;
    const k = on ? .94 + Math.sin(now * .011) * .03 : 0;
    l.intensity += (k * 1.5 - l.intensity) * Math.min(1, dt * 14); w.bulbM.emissiveColor = hex('#ffd9a0').scale(Math.min(1, k + .02));
    if (w.glow) w.glow.forEach(g => { g.m.emissiveIntensity = g.e * Math.min(1, k + .02); });   // かさの内がわも、停電で消える
    if (w.sg && w.sgDark !== !!T.dark) { w.sgDark = !!T.dark; w.sg.getShadowMap().refreshRate = T.dark ? 0 : 3; }   // 停電のあいだは影を更新しない
    w.stoveL.intensity = (T.dark ? .22 : .7) * (.9 + Math.sin(now * .017) * .06 + (Math.random() - .5) * .08);
    w.tree.forEach(o => { const v = on ? .35 + .65 * Math.max(0, Math.sin(now * .003 + o.ph)) : 0; o.m.emissiveColor = o.c.scale(v); });
    // 冷蔵庫の扉
    const d = w.door; if (d) { d.cur += (d.target - d.cur) * Math.min(1, dt * 4); setDoor(d.sign * d.cur); }
    // 相棒：息づかい・向きをなめらかに
    const p = w.partner; if (p && p.node) {
      p.bob += dt; p.node.position.y = Math.sin(p.bob * 1.6) * .006;
      let df = p.to - p.ry; while (df > PI) df -= 2 * PI; while (df < -PI) df += 2 * PI;
      p.ry += df * Math.min(1, dt * 3); p.node.rotation.y = p.ry;
    }
    // 酔い
    const wob = G.wob || 0;
    if (wob > .02) { const f = `blur(${(wob * 3.2).toFixed(1)}px) saturate(${(1 + wob * .4).toFixed(2)})`; if (K.canvas.style.filter !== f) K.canvas.style.filter = f; }
    else if (K.canvas.style.filter) { K.canvas.style.filter = ''; }
  }

  /* ---------- 説明の画面（上のカード） ---------- */
  const dev = () => T.devOv || (CG.pad && CG.pad.state && CG.pad.state.connected ? 'pad' : matchMedia('(pointer:coarse)').matches ? 'sp' : 'pc');
  let lastGuide = '';
  function drawGuide(force) {
    const st = STEPS[T.i]; if (!st) return;
    const goal = typeof st.goal === 'function' ? st.goal() : st.goal, key = typeof st.ctl === 'function' ? st.ctl() : st.ctl, dv = dev();
    const sig = [T.i, goal, key, dv].join('|'); if (!force && sig === lastGuide) return; lastGuide = sig;
    $('#tutN').textContent = `チュートリアル　${T.i + 1} / ${STEPS.length}`;
    $('#tutG').textContent = goal;
    $('#tutK').innerHTML = `<b>${DEV_NAME[dv]}</b>：${esc(CTL[key][dv])}`;
  }
  $('#tutK').addEventListener('click', () => { if (!T) return; const o = ['pc', 'sp', 'pad']; T.devOv = o[(o.indexOf(dev()) + 1) % 3]; drawGuide(true); });

  function stepEnter() {
    const st = STEPS[T.i]; if (!st) return;
    drawGuide(true); st.enter();
  }
  function advance() {
    T.ok = 0; $('#tut').classList.remove('ok');
    if (T.i + 1 >= STEPS.length) { finale(); return; }
    T.i++; stepEnter();
  }

  /* ---------- 乾杯 → 飲みすぎ → 暗転 → 本編（または、タイトル） ---------- */
  function finale() {
    T.fin = { t: 0, q: 0 }; K.pause(true); G.keys = {};
    $('#tut').classList.remove('ok');
    $('#tutN').textContent = 'チュートリアル　おしまい'; $('#tutG').textContent = '乾杯！'; $('#tutK').textContent = '';
    talkLines(LN[T.pk].cheers);
    say('カンッ！ ……缶ビールが、ぶつかる音がした。', 3.5);
    audio.tone(1800, 2400, .15, .08); setTimeout(() => audio.tone(2300, 2900, .12, .06), 90);
    later(5.5, () => talkLines(LN[T.pk].drunk));
  }
  function updateFinale(dt) {
    const f = T.fin; f.t += dt;
    G.wob = Math.max(0, Math.min(1, (f.t - 3) / 9));
    if (f.t > 6 && !f.w) { f.w = 1; audio.whisper(); }
    if (f.t > 9 && !f.s) { f.s = 1; audio.tone(90, 45, 2.4, .12); }
    if ((f.t > 8 && !subQ.length && subT <= 0 || f.t > 30) && !f.fade) { f.fade = f.t; $('#fade').classList.add('on'); }
    if (f.fade && f.t > f.fade + 1.8 && !T.ended) end('done');
  }

  /* ---------- 終わり・とばす ---------- */
  function reload() { try { location.reload(); } catch (_) { } }
  function end(kind) {
    if (T.ended) return; T.ended = true;
    $('#fade').classList.add('on');
    if (kind === 'done' && T.mode === 'title') {   // タイトルから来たときは、続きを選んでもらう
      const hasSave = SY.hasSave && SY.hasSave(); $('#tutEndNote').hidden = !hasSave;
      $('#tut').hidden = true; $('#hud').hidden = true; $('#tutEnd').hidden = false; return;
    }
    if (T.mode === 'auto') { try { sessionStorage.setItem(KEY_GO, '1'); } catch (_) { } }   // 本編へ（読み直したあと、プロローグ → SY.begin）
    setTimeout(reload, kind === 'skip' ? 700 : 300);
  }
  $('#tutMain').addEventListener('click', () => { try { sessionStorage.setItem(KEY_GO, '1'); } catch (_) { } reload(); });
  $('#tutTitle').addEventListener('click', reload);
  function skipPress() {
    if (!T || T.ended || T.fin) return;
    const b = $('#tutSkip');
    if (T.skipSure) { K.pause(true); end('skip'); return; }
    T.skipSure = true; b.textContent = 'ほんとうにとばす？'; b.classList.add('sure');
    clearTimeout(T.skipTm); T.skipTm = setTimeout(() => { T.skipSure = false; b.textContent = 'とばす'; b.classList.remove('sure'); }, 3200);
  }
  $('#tutSkip').addEventListener('click', skipPress);
  addEventListener('keydown', e => {   // Esc（マウス固定を外したあとの 2 回目）で「とばす」の確認。持ち物などを閉じる Esc は数えない
    if (!G.tut || e.code !== 'Escape' || e.repeat || G.paused || document.pointerLockElement) return;
    skipPress();
  }, true);

  /* ---------- 調べる ---------- */
  function interact(aim) {
    const k = aim.kind; if (!k || k.indexOf('tut') !== 0) return false;
    const tap = () => { if (!audio.se('tap')) audio.hit(900, .08, .2); };
    if (k === 'tutFridge' || k === 'tutCan') {
      const d = world.door;
      if (!d.target) {
        d.target = 1.75; T.fridgeOpen = true; if (!audio.se('door', .7, 0, 1.3)) audio.hit(500, .2, .3);
        [world.can, world.canHit, ...world.ph.can].forEach(m => m && m.setEnabled(true));
        say('冷蔵庫を開けた。……缶ビールが 1 本だけ、ぽつんと残っている。', 4); later(.8, () => talkLines(LN[T.pk].fridge)); return true;
      }
      if (!G.inv.includes('tut-beer')) {
        [world.can, world.canHit, ...world.ph.can].forEach(m => m && m.dispose());
        K.give('tut-beer'); return true;
      }
      tap(); say('冷蔵庫は、もう空っぽだ。', 3); return true;
    }
    if (k === 'tutBreaker') {
      if (T.dark) { powerOn(); say('ガチャン。ブレーカーを上げた。……明かりが、もどった。（懐中電灯は消した）', 4); later(.8, () => talkLines(LN[T.pk].power)); return true; }
      tap(); say('ブレーカー。レバーは、ちゃんと上がっている。', 3); return true;
    }
    if (k === 'tutCloset') { tap(); K.hide(); return true; }
    if (k === 'tutPartner') { tap(); T.qi = (T.qi || 0) + 1; say(`${pn}：「${LN[T.pk].quip[T.qi % LN[T.pk].quip.length]}」`, 4); return true; }
    tap();
    say({ tutBed: 'ふかふかの……山小屋のベッド。走って飛び乗れそうだ。', tutKotatsu: 'こたつ。一度入ると、人間をやめる。', tutWindow: '窓の外は、真っ白なふぶき。……ここは、あたたかい。',
      tutStove: '石油ストーブ。あたたかい。……ちゃんと換気は、してる。たぶん。', tutTree: 'クリスマスツリー。男たちの、ささやかな抵抗だ。', tutDoor: '入り口の扉。外はふぶきだ。……いまは、出られそうにない。' }[k] || '……', 4);
    return true;
  }

  /* ---------- 毎フレーム（game.js のメインループから） ---------- */
  let lastYaw = 0, lastPitch = 0, lastPos = null;
  function update(dt) {
    if (!T || T.ended && !T.fin) return;
    const now = performance.now();
    T.t += dt;
    for (let i = T.tm.length - 1; i >= 0; i--) if (T.t >= T.tm[i].at) { const f = T.tm[i].fn; T.tm.splice(i, 1); f(); }
    updateSub(dt); animate(dt, now);
    if (T.fin) { updateFinale(dt); return; }
    // 見回した量・走った距離
    let dy = G.yaw - lastYaw; while (dy > PI) dy -= 2 * PI; while (dy < -PI) dy += 2 * PI;
    if (!G.hidden && !G.paused) T.look += Math.abs(dy) + Math.abs(G.pitch - lastPitch);
    lastYaw = G.yaw; lastPitch = G.pitch;
    const px = player.position.x, pz = player.position.z;
    if (lastPos && G.run && !G.paused) T.runD += Math.hypot(px - lastPos[0], pz - lastPos[1]);
    lastPos = [px, pz];
    // かくれんぼ：隠れているあいだ、相棒が探す
    if (STEPS[T.i].id === 'hide') updateHide(dt);
    if (world.partner && T.partnerTurn !== undefined) world.partner.to = T.partnerTurn;
    drawGuide(false);
    if (T.ok > 0) { if ((T.ok -= dt) <= 0) advance(); return; }
    if (STEPS[T.i].done()) { T.ok = .9; $('#tut').classList.add('ok'); if (!audio.se('pickup', .6)) audio.tone(900, 1500, .12, .06); }
  }
  function updateHide(dt) {
    if (G.hidden) {
      if (!T.wasHid) { T.wasHid = true; T.hideT = 0; T.hideN = 0; subQ.length = 0; subT = 0; }
      T.hideT += dt;
      while (T.hideN < HIDE_AT.length && T.hideT >= HIDE_AT[T.hideN]) {
        const n = T.hideN++; talkLines([LN[T.pk].hiding[n]]);
        if (n === 1) T.partnerTurn = -.6; else if (n === 2) T.partnerTurn = PI / 2 - .2; else if (n === 3) T.partnerTurn = -.9;
        if (n === 4) { T.hideX = true; T.partnerTurn = PI / 2; }
      }
    } else if (T.wasHid) {
      T.wasHid = false;
      if (T.hideX) T.hideDone = true;
      else { T.hideN = 0; T.hideT = 0; subQ.length = 0; subT = 0; talkLines(LN[T.pk].early); T.partnerTurn = -PI / 2; }
    }
  }

  /* ---------- はじめる ---------- */
  function start(mode) {
    if (G.tut) return;
    build();
    const pk = G.char === 'chinko' ? 'gatasu' : 'chinko';
    pn = NAME[pk]; mn = NAME[G.char]; SY.NAMES.tutPartner = pn;
    T = G.tut = { mode, i: 0, t: 0, tm: [], pk, look: 0, runD: 0, ok: 0, dark: false };
    CG.ls.set(KEY_TUT, '1');   // この端末ではじめて見た印（2 回目からの「はじめから」では、自動では始まらない）
    // 世界の切りかえ：電灯・敵・保存・無線はなし。あたたかい色の霧と、部屋じゅうの明かり
    G.floor = 0; K.bulbs.forEach(b => b.l.setEnabled(false)); K.tankLight.setEnabled(false); K.outL.setEnabled(false);
    scene.fogColor = new C3(.07, .045, .03); G.fogK = .2; G.hemiK = .55; K.hemi.diffuse = hex('#ffdcae'); K.hemi.groundColor = hex('#5a3c26');
    G.light = false; K.flash.setEnabled(false); $('#bLight').classList.add('off');   // 懐中電灯は、はじめは消えている（あとで使い方を教わる）
    player.position.set(X(4.3), .86, Z(1.3)); G.yaw = PI; G.pitch = .05; G.footY = 0; G.room = '山小屋';
    lastYaw = G.yaw; lastPitch = G.pitch; lastPos = null;
    G.running = true; G.paused = false;
    $('#hud').hidden = false; $('#clock').hidden = true; $('#bat').hidden = true;
    $('#bBag').hidden = false; $('#bAct').hidden = false; $('#bSit').hidden = false; $('#bLight').hidden = false;
    $('#who').textContent = mn; $('#tut').hidden = false;
    setTimeout(() => say('……ここは、キャンプ場の山小屋。クリスマスの夜だ。', 4), 500);
    stepEnter();
  }

  SY.tut = {
    start, interact, update,
    free(x, z) {   // 乗り物から降りられる場所か（部屋の中で、こたつ・冷蔵庫・クローゼットなどの外）
      const lx = x - OX, lz = z - OZ;
      if (lx < .35 || lx > 5.65 || lz < .35 || lz > 4.65) return false;
      return ![[3.2, 2.9, .85], [5.66, 3.9, .55], [1.0, 4.7, .8], [2.15, 2.9, .5], [5.55, 2.2, .45], [5.45, 4.65, .5]].some(([cx, cz, r]) => Math.hypot(lx - cx, lz - cz) < r);
    },
    padB(down, dt) {   // コントローラー：B を 1.5 秒押しつづけると「とばす」
      if (!T || T.ended || T.fin) return;
      if (!down) { T.bHold = 0; return; }
      if ((T.bHold = (T.bHold || 0) + dt) > 1.5) { T.bHold = -99; K.pause(true); end('skip'); }
    }
  };
})();

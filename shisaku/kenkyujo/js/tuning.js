/* サイレント夜 — 調整用の数値（バランスはここだけを直す）
   長さの単位はメートル。マップの 1 マスは T.cell メートル。 */
const SY = window.SY = window.SY || {};

SY.VERSION = '1.1.1';
SY.GAME = 'kenkyujo';

SY.T = {
  mobile: { tex: 512, texEnemy: 1024, texLite: 256, load: 4 },   // スマホのメモリーの手当て：絵の大きさの上限（ふつう・ちくわ君・途中で落ちたあとの軽い設定）と、同時に読む GLB の数
  cell: 2,            // マップの 1 マス（m）
  wallH: 3,           // 天井の高さ（m）
  eye: 1.6,           // 目の高さ（m）
  radius: 0.3,        // 体の太さ（当たり判定の半径）
  lookPC: 0.0025,     // マウスで見回す速さ
  lookTouch: 0.006,   // 指で見回す速さ
  reach: 2.2,         // 「調べる」が届く距離（m）
  aimAngle: 0.38,     // 画面の真ん中からこの角度（ラジアン）までの物は調べられる
  fog: 0.12,          // 霧の濃さ（大きいほど先が見えない）
  flash: { intensity: 2.4, range: 16, angle: 0.84 },  // 懐中電灯（angle はラジアン。光の円の広さ）
  stepEvery: 0.48,    // 足音の間かく（秒。歩く速さ 1 のとき）
  run: 1.7,           // 走る速さ（歩く速さの何倍か）
  runStep: 1.5,       // 走るときの足音の速さ（倍）
  sit: { eye: .95, speed: .45, sight: .55, hear: .35, still: .3 },   // 座る（β0.17.1）：目の高さ（m）・歩く速さ（倍）・見つかる距離（倍）・足音が聞こえる距離（倍）・止まっている時（倍）。座ると物かげ（高さ .5m 以上の物）の向こうからは見えない
  mountReach: 0.9,    // 乗れる距離（物の端から体の中心まで。m）
  mountAngle: 1.0,    // 乗れる向き（正面からこの角度（ラジアン）まで）
  enemy: {            // 敵（サイレントキメラ ちくわ君）。速さは m/秒（歩く 2.2・走る 約 3.7）
    patrol: 1.3, search: 1.7, chase: 2.8, chaseHear: 2.4,
    catch: 0.9,       // この近さで見つかっていたら捕まる（m）
    sight: 9,         // 見つかる距離（m。間に壁・閉じた扉がなければ）
    hearRun: 12, hearWalk: 5.5, hearStill: 2,   // 音で気づく道のり（m）
    loseTime: 3.5,    // 見失ってから探しに切りかえるまで（秒）
    searchTime: 7,    // 探しているあいだの待ち時間（秒）
    hideFind: 2.8,     // ロッカーのそばに居続けられると見つかるまで（秒）
    spawnDelay: 2.5   // 研究室の鍵を取ってから現れるまで（秒）
  }
};

/* プレイする人（β0.8.0）。add は装備と同じように能力へ足す（…Mul は掛ける）
   がたす：物音を立てない・賢い（ヒントの 1 つめがはじめから見える）
   珍光：物音を立てやすい・力（古い扉に体当たり・倒れた棚を押しのける・捕まっても 1 度だけ振りほどく） */
SY.CHARS = [
  { key: 'gatasu', name: 'がたす', sub: '足音が小さい・ヒントが早い', add: { hearMul: 0.8 }, hintStart: 1 },
  { key: 'chinko', name: '雲紅亭珍光', sub: '足音が大きい・力ずくで進む', add: { hearMul: 1.35 }, hintStart: 0, power: true }
];
SY.T.bash = 3;          // 体当たりで扉が開くまでの回数
SY.T.waitSec = 15;      // エレベーターで相棒を待つ秒数
SY.T.batBypass = 40;    // ヒューズを相棒に回したとき、配電盤に直結する電池の量（%）

/* 基本の能力。装備で足し引きする。…Mul で終わるものは倍率（1 から掛ける） */
SY.BASE = { speed: 2.2, hp: 100, def: 0, lives: 3, speedMul: 1, hearMul: 1, sightMul: 1, batMul: 1, guard: 0 };

/* 音の大きさのはじめの値（β0.11.1。0〜1。設定の画面で変えると kenkyujo-vol に残る） */
SY.T.vol = { all: 1, bgm: 1, sfx: 1, voice: 1, hum: 0.15 };

/* BGM（β0.11.0）。曲は 13.333 秒（72BPM の 4 小節）で区切れる。秒は曲の中の位置 */
SY.T.bgm = {
  calm: [40 / 3, 40],          // ふだん：0 秒から流して、この間をくり返す（落ち着いた所）
  chase: [160 / 3, 80],        // 見つかった：この間をくり返す（盛り上がり）
  over: 80,                    // 捕まった：ここから終わりまで 1 回
  vol: 0.45,                   // 音の大きさ
  duck: 0.55                   // 無線の声のあいだの大きさ（vol の何倍か）
};

/* 懐中電灯の電池（β0.7.0）。100 が満タン */
SY.T.battery = {
  drain: 1 / 6,       // 1 秒で減る量（ついているときだけ。6 秒で 1）
  pick: 70,           // 電池を 1 つ拾うと増える量（100 まで）
  low: 25, empty: 10, // これより少ないと暗く・ちらつく／とても暗くちらつく
  deadK: 0.12,        // 0 のときの明るさ（ふつうの何倍か）
  offSight: 0.55      // 明かりを消しているとき、ちくわ君に見つかる距離の倍率
};

/* 装備。slot は shoes（靴）・clothes（服）・acc（アクセサリー）・charm（お守り）。
   いちばん上がはじめの装備。add の値を BASE に足す（…Mul は掛ける）。
   場所は world.js の SY.GEAR_AT */
SY.EQUIP = {
  shoes: [
    { key: 'normal', name: 'いつもの靴', desc: 'キャンプに履いてきたスニーカー。', add: {} },
    { key: 'run', name: 'ランニングシューズ', desc: '足が軽い。歩く・走る速さ ×1.12。', add: { speedMul: 1.12 } },
    { key: 'boots', name: 'ゴム底の長靴', desc: '足音が小さい。ちくわ君に聞こえる距離 ×0.6。', add: { hearMul: 0.6 } }
  ],
  clothes: [
    { key: 'normal', name: 'キャンプの服', desc: '酒のにおいがしみついている。', add: {} },
    { key: 'coat', name: '研究員の白衣', desc: '施設のにおいにまぎれる。見つかる距離 ×0.75。', add: { sightMul: 0.75 } }
  ],
  acc: [
    { key: 'none', name: 'なし', desc: '', add: {} },
    { key: 'lamp', name: 'ヘッドランプ', desc: '懐中電灯の電池が 1.5 倍長もちする。', add: { batMul: 1 / 1.5 } }
  ],
  charm: [
    { key: 'none', name: 'なし', desc: '', add: {} },
    { key: 'omamori', name: '横丁のお守り', desc: 'おでん横丁の古いお守り。1 度だけ、捕まったときに身代わりになる。', add: { guard: 1 } }
  ]
};
SY.gear = key => { for (const slot in SY.EQUIP) { const it = SY.EQUIP[slot].find(x => x.key === key && x.key !== 'normal' && x.key !== 'none'); if (it) return Object.assign({ slot }, it); } return null; };

/* 装備から能力を計算する（装備を増やしたら、ここは触らずに SY.EQUIP に足すだけ） */
SY.stats = function (eq, char) {
  const s = Object.assign({}, SY.BASE);
  const ch = SY.CHARS.find(x => x.key === char);
  const list = Object.keys(SY.EQUIP).map(slot => SY.EQUIP[slot].find(x => x.key === (eq && eq[slot])) || SY.EQUIP[slot][0]);
  if (ch && ch.add) list.push(ch);
  for (const it of list) {
    for (const k in it.add) {
      if (/Mul$/.test(k)) s[k] = (s[k] || 1) * it.add[k];
      else s[k] = (s[k] || 0) + it.add[k];
    }
  }
  s.speed *= s.speedMul;
  return s;
};

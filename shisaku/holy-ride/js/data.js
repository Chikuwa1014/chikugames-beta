/* サイレント・ダウンヒル：調整用の数値・人物・トリック・セリフ。window.HR の下に置く（画面が無くても動く。node のテストでも読む） */
(function (G) {
  const HR = G.HR = G.HR || {};
  HR.VERSION = '1.6.0';
  HR.TITLE = 'サイレント・ダウンヒル';
  HR.KEY = 'holy-ride-v1';

  // ---------- 滑り（長さ m・秒・度） ----------
  HR.T = {
    g: 11,                          // 重力（本物より少し強い。落ちるときのキレを出す）
    drag: .0074, dragTuck: .0060, dragAir: .004, landCap: 24,   // 空気の抵抗（ふだん／しゃがみ）
    mu: .028, brake: 6.5, edge: .9, // すべりの摩擦・ブレーキ・曲がるときの減速
    turn: 1.75, turnV: 34,          // 曲がる速さ（rad/s）と、速いほど曲がりにくくなる目安
    boost: 7, boostT: 1.8, boostRe: 12, boostLand: .10, boostPerf: .25,   // 上入力の加速（強さ・使い切るまでの秒・たまるまでの秒・着地で戻る割合）
    stick: 15,                      // 地面から離れにくさ（小さいコブで飛びはねない）
    minV: 5,                        // 止まらないための最低の速さ
    charge: .55, pop: 2.5, popMax: 3.0, popNice: 1.28,  // ため（秒）・踏み切りの強さ・ふちギリギリの倍率
    spin: 5.7, spinAcc: 24, flip: 4.6, flipAcc: 18,     // 空中の回る速さ（rad/s）
    tolYaw: 52, tolFlip: 62, perfYaw: 15, perfFlip: 20, // 着地のゆるし（度）
    combo: 6.5, multStep: .5, multMax: 5,
    edgeT: .30, edgeOn: .32, edgeEasy: .26, edgeHard: .24, edgePre: 2.6, edgePt: 1.25,   // 踏み切りのエッジ：効いているとみなす秒・量、同じ向きに回るときの速さの増え、逆の減り、踏み切った瞬間の回り出し、逆に回ったときの点の倍率
    deep: 2.2,                      // コースの外の深い雪の重さ（板の浮きが .3 のとき 0。浮く板は速くなる）
    railHold: .28, railSpin: 6.4, railEnd: .40,   // レールの上：左右を入れ続けて回りはじめるまでの秒・回る速さ（rad/s）・降りた後、着地の何秒前から板をそろえるか
    gspin: 6.2, gdrag: 1.4,         // グランドトリックの回る速さ（rad/s）と、しているあいだの減速
    zone: 9, zoneMul: 1.5, zoneSpin: 1.25, zoneBoost: 1.5,   // ゾーンの秒・得点・回転・加速の倍率
    cueT: .9, justW: .09, justUp: 1.2, justAir: 1.4,   // ゾーン中の踏み切り：輪郭が近づく秒・ジャストのゆるし（前後の秒）・上への足し・飛んでいる時間の最低
    bigT: .55, bigW: .11, bigUp: 1.2,                  // 大技：輪郭が重なるまでの秒・ゆるし・上への足し
    rtOn: .55, rtT: .34, rtHold: 1.2,                  // リバースターン：入れるエッジの深さ・板を返す秒・返した後に乗り続けられる秒
    // 闘気（フリーライドだけ）：空になるまでの秒（はじめ）、遠くへ行くほど減り方が早くなる目安 m（1＋s/kiFar＋(s/kiFar)²倍）、技で増える量（決まった分・点を割る数・上限）、のこりわずかの合図
    kiT0: 58, kiFar: 6500, kiAdd: .03, kiPt: 5600, kiMax: .25, kiLow: .28,
    // 闘気（炎）：続く秒、空気の抵抗・空中の重力の倍率、着地で残せる速さの足し、森へ入れる幅の足し m。fireGa＝炎のあいだのゾーンのたまり方
    fire: 14, fireGa: .5, fireDrag: .56, fireG: .78, fireCap: 9, fireMar: 6,
    vio: 12, hvAir: 2.2, hvCool: 16,                   // 紫のオーラ（ふつうのコース）に入るコンボ。重い演出が出る滞空の秒と、次に出るまでの秒
    lipDir: .12, lipW: .72, lipT: .3,                  // ジャンプ台・崖からの飛ぶ向き：道からずれてよい角度（rad）・下りる所の幅（道の幅の割合）・そろえるのにかける秒
    // 初心者モード：ふちの何秒前からためるか・何秒前に跳ぶか・跳ぶ強さ（ためた量）、倒したままの向きを無視する秒、着地の何秒前から回さないか・つかむ手をはなすか、着地のゆるしの倍率
    ezLoad: .7, ezPop: .05, ezCharge: .8, ezFree: .35, ezEnd: .45, ezOff: .24, ezTol: 1.8,
    // アルペンボード：最高速（ギネス世界記録 201.907km/h）、坂で速くなる強さ、深く曲がっているときの足し、速いほど曲がりにくくなる目安、ふちから飛び上がる強さの上限、カービングの点になるまでの秒・倒す量
    alpV: 201.907 / 3.6, alpA: 4.4, alpC: .35, alpTV: 70, alpUp: 7.5, cvT: .7, cvOn: .6,
    crash: 1.5
  };

  // ---------- 2 人 ----------
  HR.CHARS = {
    gatasu: { name: 'がたす', goofy: false, color: '#7FC4E8', short: 'よく回る、着地がきれい', shortE: 'Spins fast, lands clean', zone: '無音', zoneText: '音が消え、時間がゆっくりになる', sig: '配管グラブ',
      spin: 1.13, flip: 1.06, pop: .97, speed: .98, turn: 1.08, tol: 1.0, grab: 1.2 },
    chinko: { name: 'ちんこう', goofy: true, color: '#E8564A', short: '速い、高い、荒っぽい', shortE: 'Fast, big and rough', zone: 'ふんどし開放', zoneText: '一気に加速。木も雪だるまもはじき飛ばす', sig: '四股グラブ',
      spin: .96, flip: .97, pop: 1.14, speed: 1.05, turn: .95, tol: 1.2, grab: 1 }
  };

  // ---------- トリック ----------
  // 回転の基本点（180 度ごと）
  HR.SPIN = [0, 120, 320, 560, 900, 1350, 1900, 2550, 3300, 4150, 5100, 6200, 7400];
  HR.FLIP = [0, 550, 1400, 2700, 4400];
  // グラブ：dir＝つかむ向き（右の指・右スティック）。key＝キーボード。pt＝つかんだ瞬間、sec＝1 秒ごと
  HR.GRABS = [
    { id: 'indy', name: 'インディ', dir: [0, 0], key: 'KeyJ', pt: 100, sec: 260 },
    { id: 'nose', name: 'ノーズグラブ', dir: [0, -1], key: 'KeyI', pt: 140, sec: 300 },
    { id: 'tail', name: 'テールグラブ', dir: [0, 1], key: 'Comma', pt: 140, sec: 300 },
    { id: 'mute', name: 'ミュート', dir: [-1, 0], key: 'KeyU', pt: 120, sec: 280 },
    { id: 'melon', name: 'メランコリー', dir: [1, 0], key: 'KeyO', pt: 120, sec: 280 },
    { id: 'stale', name: 'ステイルフィッシュ', dir: [-1, 1], key: 'KeyM', pt: 180, sec: 340 },
    { id: 'method', name: 'メソッド', dir: [1, 1], key: 'KeyL', pt: 200, sec: 380 },
    { id: 'japan', name: 'ジャパン', dir: [-1, -1], key: 'KeyK', pt: 200, sec: 380 },
    { id: 'rocket', name: 'ロケット', dir: [1, -1], key: 'KeyP', pt: 220, sec: 400 }
  ];
  HR.RAILS = { '5050': ['50-50', 1], board: ['ボードスライド', 1.35], lip: ['リップスライド', 1.5], nose: ['ノーズプレス', 1.45], tail: ['テールプレス', 1.45] };
  // レールの上で回した技（id は 'spin:<180 度の数>:<レールの種類>'）も、同じ [名前, 倍率] で返す
  HR.RAIL_K = { box: 'ボックス', pipe: 'パイプ', rail: 'レール', log: '丸太' };
  HR.railTrick = id => { const [a, h, k] = id.split(':'); return a === 'spin' ? [HR.RAIL_K[k] + h * 180, 1.4 + .3 * h] : HR.RAILS[id]; };
  HR.GSPIN = [0, 60, 200, 360, 560, 800, 1050, 1320, 1600]; HR.PRESS_PT = 120;   // グランドトリック：180 度ごとの点・板を立てた 1 秒ごとの点
  HR.RAIL_PT = 34;                  // 1 m あたり
  // 点・ランク・称号・ふりがな（SSS だけ）。目安：まっすぐ跳ぶだけ＝C、360 前後とグラブ＝B〜A、縦横を毎回＝S、大技と長いコンボ＝SS、その両方を最後まで切らさない＝SSS
  HR.RANKS = [[0, 'D', '雪だるま'], [20000, 'C', '合宿初日'], [60000, 'B', '社員旅行の星'], [130000, 'A', '峠の英雄'], [250000, 'S', '聖夜の騎士'], [500000, 'SS', '静かなる伝説'], [1200000, 'SSS', '黎明を断つ者', 'ホーリーライダー']];

  // ---------- コース（s＝スタートからの道のり m、u＝まん中からの横ずれ m。右がプラス） ----------
  // SECT＝区間（grade 坂の急さ、w 半幅、berm 両側の土手、bend 細かい曲がり、gap 木までのすき間、mar 押し返すまでの幅、tree・open 木の種類と量）
  // FEAT：kick＝ジャンプ台（s はふちの位置、len 助走、h 高さ、w 半幅）、drop＝がけ（cliff 付きは大きな崖。gl・run＝下の坂の急さと長さ）、roll＝コブ
  // RAILS＝すべれる棒：u0→u1、h＝雪からの高さ。前に小さな台が付く。どのコースも、始まりは非常口、終わりは同じ大ジャンプとドライブイン
  const Y = { bg: '#e8c22a', fg: '#1a1a1a', bd: '#1a1a1a' }, BL = { bg: '#1c4a7a', fg: '#f2f4f0', bd: '#f2f4f0' }, DI = { bg: '#5b1410', fg: '#ffe9b8', bd: '#e6c27a' }, EXIT = [58, 13, 2.6, 1.3, ['立入禁止', 'ネリテック']];
  const trail = { berm: 1.5, bend: 7, gap: 2.6, open: 1.35, mar: 1.6 }, cliff = (s, h, w = 46) => ({ t: 'drop', cliff: 1, s, u: 0, w, len: 44 + h * 3, h, gl: .62, run: 70 + h * 3.6 }), drop = (s, h) => ({ t: 'drop', s, u: 0, w: 46, len: 34 + h * 2, h }), kick = (s, u, w, h) => ({ t: 'kick', s, u, w, len: 7 + h * 1.6, h }), log = (s0, s1, u0, u1) => ({ s0, s1, u0, u1, h: .95, k: 'log' }), BIG = { t: 'kick', s: 3096, u: 0, w: 19, len: 40, h: 11, big: 1 };
  // バックカントリーの地形（2027-01-01 開発者の指示「上級コースはバックカントリーに近づけたい」）：nat＝風が作った雪のふち（旗も線も無い）、pil＝岩に雪がのったこぶ（ピロー）、BC＝区間の型（spine 雪ひだの高さ、ridge 尾根、wall 岩壁、rock 岩の出やすさ、pow 粉雪）
  const nat = HR.nat = (s, u, w, h) => ({ t: 'kick', nat: 1, s, u, w, len: 11 + h * 3, h }), pil = (s, u, h = 2.1, w = 2.6) => ({ t: 'drop', nat: 1, pil: 1, s, u, w, len: 11, h }), ncl = (s, h, o) => Object.assign(cliff(s, h, 90), { nat: 1 }, o), rocks = (s0, s1, n, w, k = 5) => ({ k: 'rock', n, s0, s1, w, in: k });
  const BC = HR.BC = {
    face: (name, grade, w, o) => Object.assign({ id: 'face', name, grade, w, open: .05, gap: 10, pow: 1, rock: .5 }, o),
    spine: (name, grade, w, o) => Object.assign({ id: 'spine', name, grade, w, open: .02, gap: 16, pow: 1, rock: .9, spine: 4.2, mar: 3 }, o),
    ridge: (name, grade, w, o) => Object.assign({ id: 'ridge', name, grade, w, open: .03, gap: 12, pow: 1, rock: 1, ridge: 1, mar: -1.5, bend: 3 }, o),
    couloir: (name, grade, w, o) => Object.assign({ id: 'couloir', name, grade, w, open: .02, gap: 22, pow: 1, rock: 1.2, wall: 1, mar: 1, bend: 4 }, o),
    glacier: (name, grade, w, o) => Object.assign({ id: 'glacier', name, grade, w, open: .02, gap: 30, pow: 1, rock: 0, mar: 2, bend: 3 }, o)
  }, at = (s, q) => Object.assign({ s }, q), OUT = [300, -12, 3, 1.5, ['管理区域外', 'この先 自己責任'], Y], DAWN = { s: 2900, id: 'dawn', name: '夜明けの大ジャンプ', grade: .33, w: 20, tree: 'ice' }, TOP = { s: 0, id: 'exit', name: '非常口の裏山', grade: .28, w: 15 }, DRV = [3050, -18, 3, 1.4, ['ドライブイン', 'この下 すぐ'], DI], RAIL = { s0: 2960, s1: 2998, u0: 0, u1: 0, h: 1.1, k: 'rail' };
  // パーク（練習場）。ITEMS＝選べる物。a＝滑りだす所、v＝その時の速さ m/s、s＝物の始まり、e＝物を抜けた所、end＝ここまで来たら必ず戻る、w＝相棒が見ている所 [s, u]
  const item = (id, n, en, s, e, o) => Object.assign({ id, n, en, s, e, a: s - 62, v: 15, end: e + 170, w: [s + 4, 7.5] }, o);
  const ITEMS = [
    item('box', 'ボックス', 'Box', 130, 152), item('pipe', 'パイプ', 'Pipe', 330, 358), item('rail', 'レール', 'Rail', 540, 570), item('log', '丸太', 'Log', 750, 772),
    item('ks', 'キッカー 小', 'Small kicker', 950, 950, { a: 890, w: [946, 9.5] }), item('km', 'キッカー 中', 'Medium kicker', 1160, 1160, { a: 1092, v: 17, w: [1156, 11.5], end: 1330 }), item('kl', 'キッカー 大', 'Large kicker', 1400, 1400, { a: 1318, v: 19, w: [1396, 13], end: 1590 }),
    item('hp', 'ハーフパイプ', 'Halfpipe', 1660, 1960, { a: 1625, v: 16, w: [1668, 13], end: 2030 }), item('cl', '崖 18m', '18 m cliff', 2220, 2220, { a: 2130, v: 18, w: [2214, 15], end: 2440 })
  ], ps = (s, t) => [s, -13, 2.2, 1.1, [t], BL];
  HR.COURSES = {
    dawn: {
      name: '夜明けの下山', lv: '初級', L: 3420, ava: 2238, dawn: 2935, PIPE: [[1670, 2170]], lift: [1015, 1690],
      SECT: [
        { s: 0, id: 'exit', name: '非常口の裏山', grade: .27, w: 15 },
        { s: 430, id: 'forest', name: '樹氷の森', grade: .31, w: 19 },
        { s: 1010, id: 'park', name: '廃スキー場', grade: .27, w: 21 },
        { s: 1690, id: 'pipe', name: '凍った沢', grade: .29, w: 7.2 },
        { s: 2230, id: 'slide', name: '大雪崩', grade: .41, w: 30, tree: 'ice', open: .4 },
        { s: 2900, id: 'dawn', name: '夜明けの大ジャンプ', grade: .33, w: 20, tree: 'ice' }
      ],
      FEAT: [
        { t: 'kick', s: 96, u: 0, w: 8, len: 12, h: 2.7 },
        { t: 'roll', s: 170, u: 0, w: 14, len: 26, h: 1.3 },
        { t: 'kick', s: 262, u: -5, w: 5, len: 11, h: 3.1 }, { t: 'kick', s: 262, u: 7, w: 4.5, len: 9, h: 2.4 },
        { t: 'drop', s: 372, u: 0, w: 30, len: 46, h: 5 },
        { t: 'kick', s: 520, u: 0, w: 5, len: 11, h: 3.2 },
        { t: 'kick', s: 640, u: -9, w: 4, len: 10, h: 3.2 }, { t: 'kick', s: 655, u: 9, w: 4, len: 10, h: 3.2 },
        { t: 'drop', s: 772, u: 0, w: 30, len: 50, h: 6 },
        { t: 'kick', s: 905, u: 2, w: 6, len: 12, h: 3.6 },
        { t: 'kick', s: 1196, u: 7, w: 5.5, len: 13, h: 3.7, park: 1 }, { t: 'kick', s: 1196, u: -7, w: 5.5, len: 13, h: 3.1, park: 1 },
        { t: 'kick', s: 1420, u: 0, w: 8, len: 14, h: 4.3, park: 1 },
        { t: 'kick', s: 1585, u: 0, w: 9, len: 16, h: 5.2, park: 1 },
        { t: 'kick', s: 2205, u: 0, w: 6, len: 12, h: 3.6 },
        { t: 'drop', s: 2390, u: 0, w: 46, len: 40, h: 7 },
        { t: 'kick', s: 2530, u: -11, w: 7, len: 13, h: 4 }, { t: 'kick', s: 2530, u: 11, w: 7, len: 13, h: 4 },
        { t: 'roll', s: 2640, u: 0, w: 30, len: 34, h: 2 },
        { t: 'drop', s: 2745, u: 0, w: 46, len: 44, h: 9 },
        { t: 'kick', s: 3096, u: 0, w: 19, len: 40, h: 11, big: 1 }
      ],
      RAILS: [
        { s0: 430, s1: 452, u0: 6, u1: 6, h: .9, k: 'log' }, { s0: 430, s1: 452, u0: -6, u1: -6, h: .9, k: 'log' },
        { s0: 560, s1: 586, u0: 0, u1: 3, h: 1.0, k: 'log' }, { s0: 838, s1: 862, u0: -3, u1: -6, h: 1.0, k: 'log' },
        { s0: 1062, s1: 1086, u0: 0, u1: 0, h: .8, k: 'box' }, { s0: 1104, s1: 1132, u0: -8, u1: -8, h: 1.0, k: 'rail' }, { s0: 1104, s1: 1132, u0: 8, u1: 8, h: 1.0, k: 'rail' },
        { s0: 1290, s1: 1324, u0: 0, u1: 0, h: 1.1, k: 'pipe' }, { s0: 1290, s1: 1318, u0: 10, u1: 10, h: .9, k: 'rail' },
        { s0: 1492, s1: 1524, u0: -7, u1: -7, h: 1.0, k: 'rail' }, { s0: 1492, s1: 1524, u0: 7, u1: 7, h: 1.0, k: 'pipe' },
        { s0: 2960, s1: 2998, u0: 0, u1: 0, h: 1.1, k: 'rail' }
      ],
      scat: [{ k: 'fir', n: 95, s0: 455, s1: 985, w: 18, in: 3.5 }, { k: 'ice', n: 70, s0: 2270, s1: 2870, w: 30, in: 4 }],
      men: [[330, 9], [334, 10.5], [700, 4], [985, -8], [1160, 0], [1250, -12], [1365, 11], [2905, 9]],
      signs: [EXIT, [415, -13, 2.4, 1.2, ['この先 樹氷の森', 'スキー場 廃止'], { fg: '#1d3a5e', bd: '#1d3a5e' }], [1000, 17, 3.4, 1.5, ['ネリ高原スキー場', '1998年 閉鎖'], BL], [1680, -11, 2.4, 1.2, ['沢 注意'], Y], [2212, 16, 2.8, 1.3, ['雪崩 危険', '大声を出すな'], Y], [3050, -18, 3, 1.4, ['ドライブイン', 'この下 すぐ'], DI]]
    },
    kemono: {
      name: '獣道', lv: '中級', L: 3420, ava: 2520, dawn: 2935, need: ['dawn', 60000, 'B'],
      SECT: [
        { s: 0, id: 'exit', name: '非常口の裏山', grade: .27, w: 15 },
        Object.assign({ s: 330, id: 'trail', name: '獣道の入口', grade: .31, w: 5.4 }, trail),
        { s: 830, id: 'forest', name: '倒木の森', grade: .33, w: 13 },
        Object.assign({ s: 1270, id: 'trail', name: '熊の通り道', grade: .34, w: 4.8 }, trail, { bend: 9 }),
        { s: 1740, id: 'cliff', name: '木こりの崖', grade: .35, w: 15 },
        Object.assign({ s: 2140, id: 'trail', name: '沢づたい', grade: .33, w: 5.6 }, trail),
        { s: 2500, id: 'slide', name: '大雪崩', grade: .41, w: 24, tree: 'ice', open: .5 },
        { s: 2900, id: 'dawn', name: '夜明けの大ジャンプ', grade: .33, w: 20, tree: 'ice' }
      ],
      FEAT: [
        kick(96, 0, 8, 2.7), kick(200, 5, 4.5, 3), kick(200, -5, 4.5, 3), drop(300, 6),
        kick(425, 0, 2.8, 2.6), { t: 'roll', s: 505, u: 0, w: 8, len: 26, h: 1.5 }, drop(590, 7), kick(690, .6, 2.6, 2.8), drop(785, 8),
        kick(920, -6, 4, 3.4), kick(935, 6, 4, 3.4), drop(1060, 8), kick(1195, 0, 5, 3.8),
        kick(1350, 0, 2.6, 2.8), drop(1445, 8), kick(1545, -.6, 2.6, 3), { t: 'roll', s: 1610, u: 0, w: 8, len: 26, h: 1.7 }, drop(1690, 9),
        cliff(1870, 15), kick(2075, 0, 6, 3.8), kick(2215, 0, 2.8, 2.8), drop(2310, 8), kick(2410, .5, 2.8, 3),
        cliff(2650, 17), BIG
      ],
      RAILS: [log(455, 474, -1, 1), log(638, 660, 1, -1), log(862, 884, 4, 5), log(862, 884, -4, -5), log(985, 1010, 0, 3), log(1118, 1142, -2, 2), log(1382, 1402, 0, 1), log(1490, 1512, 0, 0), log(2246, 2266, 1, 0), log(2350, 2372, 0, -1), { s0: 2960, s1: 2998, u0: 0, u1: 0, h: 1.1, k: 'rail' }],
      scat: [{ k: 'fir', n: 95, s0: 850, s1: 1240, w: 13, in: 2.6 }, { k: 'ice', n: 30, s0: 2530, s1: 2880, w: 24, in: 4 }],
      men: [[330, 6], [845, -3], [1262, 4], [2130, -5]],
      signs: [EXIT, [318, -9, 2.4, 1.2, ['けもの道', 'この先 せまい']], [1255, 9, 2.4, 1.2, ['熊に注意', '目を合わせるな'], Y], [1752, -13, 2.8, 1.3, ['断崖 15m', '止まれ'], Y], [2478, 12, 2.8, 1.3, ['雪崩 危険', '大声を出すな'], Y], [3050, -18, 3, 1.4, ['ドライブイン', 'この下 すぐ'], DI]]
    },
    kaze: {
      name: '風の大斜面', sea: 1, lv: '上級', L: 3420, ava: 2500, dawn: 2935, need: ['kemono', 60000, 'B'],
      SECT: [TOP, at(320, BC.face('新雪の大斜面', .38, 24)), at(930, BC.ridge('風の尾根', .33, 10)), at(1420, BC.face('風の段々', .40, 24, { spine: 1.4 })), Object.assign(at(1990, BC.face('新雪の林', .36, 17)), { open: 1.1, gap: 4, rock: 0 }), at(2470, BC.face('大雪崩', .42, 27, { id: 'slide' })), DAWN],
      FEAT: [
        kick(96, 0, 8, 3), kick(200, 0, 6, 3.4),
        nat(430, 0, 10, 3), { t: 'roll', s: 520, u: 0, w: 24, len: 40, h: 2.2 }, nat(620, -8, 7, 3.2), nat(640, 9, 7, 3.4), drop(745, 8), nat(860, 0, 11, 3.8),
        nat(1040, 0, 5, 2.6), drop(1150, 6), nat(1265, 0, 5, 3), nat(1375, 0, 5.5, 3.4),
        drop(1510, 9), nat(1615, 0, 12, 3.8), drop(1725, 11), nat(1835, -9, 7, 3.6), nat(1850, 9, 7, 3.6), ncl(1960, 13),
        nat(2120, 0, 5, 3), drop(2230, 7), nat(2330, 3, 5, 3.2), drop(2430, 7),
        nat(2570, 0, 12, 4), drop(2690, 11), nat(2800, 0, 12, 4), BIG
      ],
      RAILS: [log(2170, 2192, 0, 2), log(2272, 2294, -3, 0), RAIL],
      scat: [rocks(360, 900, 26, 30, 9), rocks(1440, 1960, 30, 28, 8), { k: 'fir', n: 75, s0: 2010, s1: 2450, w: 17, in: 3.4 }, rocks(2500, 2880, 16, 28, 9)],
      men: [[232, 5]], signs: [EXIT, OUT, DRV]
    },
    gake: {
      name: '大断崖', sea: 1, lv: '超級', L: 3420, ava: 2470, dawn: 2935, day0: .1, need: ['kaze', 60000, 'B'],
      SECT: [TOP, at(300, BC.ridge('月の稜線', .35, 10)), at(700, BC.face('一の崖', .40, 19)), at(1110, BC.face('ピローの段', .46, 13, { gap: 5, open: .5, rock: .8 })), at(1500, BC.face('二の崖', .40, 21, { spine: 1.2 })), at(1990, BC.couloir('岩の回廊', .43, 7)), at(2440, BC.face('大雪崩', .44, 27, { id: 'slide', spine: 1.6 })), DAWN],
      FEAT: [
        kick(96, 0, 8, 3), kick(200, 0, 6, 3.6), nat(390, 0, 5, 2.8), ncl(515, 11), nat(660, 0, 6, 3.4),
        nat(790, 0, 7, 3.2), ncl(910, 23), nat(1080, 0, 8, 3.8),
        pil(1160, -4), pil(1160, 4), pil(1178, 0, 2.3), pil(1196, -5), pil(1196, 5), pil(1214, 1, 2.4), pil(1232, -4, 2.2), pil(1250, 3, 2.4), drop(1300, 8),
        pil(1355, 4), pil(1355, -4), pil(1373, 0, 2.3), pil(1391, -4), pil(1391, 5), pil(1409, 0, 2.5), nat(1470, 0, 7, 3.4),
        nat(1580, 0, 9, 4), ncl(1735, 32), nat(1945, 0, 8, 4),
        nat(2080, 0, 3.5, 2.6), drop(2190, 9), nat(2290, 0, 3.5, 2.8), drop(2395, 9),
        ncl(2620, 26), BIG
      ],
      RAILS: [RAIL],
      scat: [rocks(720, 1080, 22, 24, 8), rocks(1120, 1480, 26, 17, 9), rocks(1520, 1960, 26, 26, 8), rocks(2470, 2880, 16, 28, 9)],
      men: [[232, 5]], signs: [EXIT, OUT, DRV]
    },
    hida: {
      name: '雪ひだの壁', sea: 1, lv: '極級', L: 3420, ava: 2500, dawn: 2935, day0: .5, need: ['gake', 60000, 'B'],
      SECT: [TOP, at(310, BC.ridge('ひだの頭', .36, 9)), at(640, BC.spine('一の雪ひだ', .50, 21)), at(1200, BC.face('ひだの間', .44, 18, { spine: 2 })), at(1460, BC.spine('二の雪ひだ', .54, 22, { spine: 5 })), at(2080, BC.couloir('ひだの裂け目', .45, 6.5)), at(2460, BC.face('大雪崩', .45, 27, { id: 'slide', spine: 2.4 })), DAWN],
      FEAT: [
        kick(96, 0, 8, 3), kick(200, 0, 6, 3.6), nat(410, 0, 4.5, 2.8), drop(520, 7), nat(615, 0, 5, 3.4),
        drop(760, 9), nat(870, 0, 6, 3.4), ncl(1000, 16), nat(1150, 0, 7, 3.6),
        nat(1290, -7, 6, 3.4), nat(1305, 8, 6, 3.4), drop(1420, 10),
        nat(1560, 0, 6, 3.6), ncl(1700, 22), nat(1860, 0, 7, 3.8), drop(1985, 13),
        nat(2160, 0, 3.4, 2.8), drop(2270, 10), nat(2370, 0, 3.4, 3),
        ncl(2630, 24), BIG
      ],
      RAILS: [RAIL],
      scat: [rocks(660, 1190, 30, 30, 9), rocks(1220, 1440, 10, 22, 8), rocks(1480, 2060, 34, 30, 9), rocks(2480, 2880, 14, 28, 9)],
      men: [[232, 5]], signs: [EXIT, OUT, DRV]
    },
    hyoga: {
      name: '氷河の果て', sea: 1, lv: '神級', L: 3420, ava: 2500, dawn: 2935, day0: .62, need: ['hida', 130000, 'A'],
      SECT: [TOP, at(300, BC.ridge('ナイフの尾根', .40, 6.5)), at(760, BC.couloir('喉', .52, 5.6)), at(1120, BC.spine('氷河の肩', .52, 20, { spine: 4.6 })), at(1520, BC.glacier('氷の塔', .42, 10)), at(2120, BC.glacier('氷の裂け目', .46, 15)), at(2470, BC.face('大雪崩', .47, 27, { id: 'slide', spine: 3 })), DAWN],
      FEAT: [
        kick(96, 0, 8, 3), kick(200, 0, 6, 3.6), nat(400, 0, 3.4, 2.8), drop(510, 8), nat(610, 0, 3.4, 3), drop(715, 9),
        nat(850, 0, 3, 2.8), ncl(970, 18), nat(1085, 0, 3, 3),
        drop(1210, 11), nat(1310, 0, 6, 3.6), ncl(1440, 24),
        nat(1620, 0, 5, 3.4), drop(1730, 10), nat(1835, 0, 5, 3.6), drop(1940, 11), nat(2050, 0, 5, 3.8),
        ncl(2250, 38, { ice: 1 }), nat(2440, 0, 8, 4),
        ncl(2640, 28), BIG
      ],
      RAILS: [RAIL], walls: [{ k: 'serac', s0: 1545, s1: 2110, step: 13, gap: 3.5, sc: [.8, 1.6], rows: 2 }, { k: 'serac', s0: 2130, s1: 2440, step: 22, gap: 6, sc: [.7, 1.3] }],
      scat: [rocks(1140, 1500, 20, 28, 9), rocks(2480, 2880, 14, 28, 9)],
      men: [[232, 5]], signs: [EXIT, OUT, DRV]
    },
    // 終わらないコース。最初の区間だけ決めておき、先は course.js の KIT をつなぐ（最後の 1 つは、つなぎ始める位置の目印）
    park: {
      name: 'パーク', park: ITEMS, L: 3420, day: .16, lift: [20, 2100],
      SECT: [{ s: 0, id: 'park', name: 'スキー場のパーク', grade: .27, w: 21 }, { s: 1640, id: 'pipe', name: 'ハーフパイプ', grade: .29, w: 7.2 }, { s: 2010, id: 'cliff', name: '崖', grade: .34, w: 20 }],
      PIPE: [[1670, 1940]],
      FEAT: [Object.assign(kick(950, 0, 6.5, 2.5), { park: 1 }), Object.assign(kick(1160, 0, 8, 4.1), { park: 1 }), Object.assign(kick(1400, 0, 9.5, 5.6), { park: 1 }), cliff(2220, 18)],
      RAILS: [{ s0: 130, s1: 152, u0: 0, u1: 0, h: .7, k: 'box' }, { s0: 330, s1: 358, u0: 0, u1: 0, h: 1, k: 'pipe' }, { s0: 540, s1: 570, u0: 0, u1: 0, h: 1, k: 'rail' }, log(750, 772, 0, 0)],
      scat: [], men: [], signs: [ps(112, 'ボックス'), ps(312, 'パイプ'), ps(522, 'レール'), ps(732, '丸太'), ps(925, 'キッカー 小'), ps(1132, 'キッカー 中'), ps(1370, 'キッカー 大'), [2190, -15, 2.4, 1.2, ['崖 18m'], Y]]
    },
    free: { name: 'フリーライド', sea: 1, lv: '∞', SECT: [{ s: 0, id: 'exit', name: '非常口の裏山', grade: .27, w: 15 }, { s: 230 }] }
  };

  // 声の文（番号は assets/voice/ のファイル名）
  HR.LINES = {
    'g-start-1': '外だ。……スノーボード？ なんで2枚も。', 'g-start-2': 'ちんこう、うしろ！ とにかく滑って！', 'g-air-1': '跳んでる……！', 'g-air-2': '計算どおり！',
    'g-good-1': 'いまの、新刊の表紙にしたい！', 'g-good-2': '配管より、なめらか！', 'g-crash-1': 'メガネ、メガネ……！', 'g-crash-2': '腰、いった……。', 'g-chase': '雪崩と一緒に、来る！',
    'g-big': '見えた……ドライブインだ！', 'g-end': 'カレーうどん、2つ。あと、服。', 'g-zone': '……静かだ。', 'g-bury': 'ちくわ君が、のまれた……！',
    'c-start-1': 'おい、板があるぞ。乗るか。', 'c-start-2': '来た来た来た！ がたす、行くぞ！', 'c-air-1': 'うおおおお！', 'c-air-2': '軽い！ 何も着てないからな！',
    'c-good-1': '見たか、いまの！', 'c-good-2': '心頭滅却！', 'c-crash-1': '冷てえ！', 'c-crash-2': 'いまのは、四股だ。', 'c-chase': 'おいおい、山ごと来るぞ！',
    'c-big': '跳ぶぞ、がたす！ ふもとまで！', 'c-end': 'とりあえず、もつ煮！', 'c-zone': 'ふんどし、開放！', 'c-bury': 'あいつ、雪崩に食われたぞ！'
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* サイレント・ダウンヒル：調整用の数値・人物・トリック・セリフ。window.HR の下に置く（画面が無くても動く。node のテストでも読む） */
(function (G) {
  const HR = G.HR = G.HR || {};
  HR.VERSION = 'β0.5.0';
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
    gspin: 6.2, gdrag: 1.4,         // グランドトリックの回る速さ（rad/s）と、しているあいだの減速
    zone: 9, zoneMul: 1.5, zoneSpin: 1.25,
    crash: 1.5
  };

  // ---------- 2 人 ----------
  HR.CHARS = {
    gatasu: { name: 'がたす', goofy: false, color: '#7FC4E8', feat: '回転と空中のコントロールが得意。着地もていねい', zone: '無音', zoneText: '音が消え、時間がゆっくりになる', sig: '配管グラブ',
      spin: 1.13, flip: 1.06, pop: .97, speed: .98, turn: 1.08, tol: 1.0, grab: 1.2, bars: [5, 3, 3, 4] },
    chinko: { name: 'ちんこう', goofy: true, color: '#E8564A', feat: '速くて高く跳ぶ。少々の失敗は力で立て直す', zone: 'ふんどし開放', zoneText: '一気に加速。木も雪だるまもはじき飛ばす', sig: '四股グラブ',
      spin: .96, flip: .97, pop: 1.14, speed: 1.05, turn: .95, tol: 1.2, grab: 1, bars: [3, 5, 5, 3] }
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
  HR.GSPIN = [0, 60, 200, 360, 560, 800, 1050, 1320, 1600]; HR.PRESS_PT = 120;   // グランドトリック：180 度ごとの点・板を立てた 1 秒ごとの点
  HR.RAIL_PT = 34;                  // 1 m あたり
  HR.RANKS = [[0, 'D', '雪だるま'], [10000, 'C', '合宿初日'], [28000, 'B', '社員旅行の星'], [70000, 'A', '峠の英雄'], [150000, 'S', '聖夜の騎士'], [300000, 'SS', '静かなる伝説']];

  // ---------- コース（s＝スタートからの道のり m、u＝まん中からの横ずれ m。右がプラス） ----------
  HR.L = 3420;
  HR.SECT = [
    { s: 0, id: 'exit', name: '非常口の裏山', grade: .27, w: 15 },
    { s: 430, id: 'forest', name: '樹氷の森', grade: .31, w: 19 },
    { s: 1010, id: 'park', name: '廃スキー場', grade: .27, w: 21 },
    { s: 1690, id: 'pipe', name: '凍った沢', grade: .29, w: 7.2 },
    { s: 2230, id: 'slide', name: '大雪崩', grade: .41, w: 30 },
    { s: 2900, id: 'dawn', name: '夜明けの大ジャンプ', grade: .33, w: 20 }
  ];
  // kick＝ジャンプ台（s はふちの位置、len 助走、h 高さ、w 半幅）、drop＝がけ、roll＝コブ
  HR.FEAT = [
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
  ];
  // すべれる棒：u0→u1、h＝雪からの高さ。前に小さな台が付く
  HR.RAILS_AT = [
    { s0: 430, s1: 452, u0: 6, u1: 6, h: .9, k: 'log' }, { s0: 430, s1: 452, u0: -6, u1: -6, h: .9, k: 'log' },
    { s0: 560, s1: 586, u0: 0, u1: 3, h: 1.0, k: 'log' }, { s0: 838, s1: 862, u0: -3, u1: -6, h: 1.0, k: 'log' },
    { s0: 1062, s1: 1086, u0: 0, u1: 0, h: .8, k: 'box' }, { s0: 1104, s1: 1132, u0: -8, u1: -8, h: 1.0, k: 'rail' }, { s0: 1104, s1: 1132, u0: 8, u1: 8, h: 1.0, k: 'rail' },
    { s0: 1290, s1: 1324, u0: 0, u1: 0, h: 1.1, k: 'pipe' }, { s0: 1290, s1: 1318, u0: 10, u1: 10, h: .9, k: 'rail' },
    { s0: 1492, s1: 1524, u0: -7, u1: -7, h: 1.0, k: 'rail' }, { s0: 1492, s1: 1524, u0: 7, u1: 7, h: 1.0, k: 'pipe' },
    { s0: 2960, s1: 2998, u0: 0, u1: 0, h: 1.1, k: 'rail' }
  ];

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

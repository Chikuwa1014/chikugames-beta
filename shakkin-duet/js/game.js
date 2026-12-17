/* 残債ローグライク（仮）— ゲームの中身（画面に依存しない。node でも動く）
   SD.newRun → chooseTraits → [ 昼：work → takeFind → toNight → 夜：buy → sleep ] をくり返す。
   乱数は状態の中に持つので、保存して読み直しても同じ続きになる。 */
(function (root) {
'use strict';
const SD = root.SD || (root.SD = {});
SD.VERSION = 'β0.1.0';

/* ===== 調整用の数値（ボットで確かめて決める。dev/bot.js） ===== */
const CFG = SD.CFG = {
  DAYS: 30,               // 期限（日）
  START_DEBT: 1000000,    // 最初の残債（円）
  DEBT_LIMIT: 1300000,    // これを超えたら終わり
  INTEREST: 0.012,        // 毎晩の利息（残債に対して）
  INTEREST_MIN: 0.002,    // 利息はこれより下がらない
  LATE_NIGHTS: 3,         // この晩数つづけて返さないと延滞金
  LATE_FEE: 0.05,         // 延滞金（残債に対して）
  START_CASH: 3000,
  HP_MAX: 100,
  REST: 18,               // 寝るだけで戻る体力
  MEALS: [
    { id: 'none',  name: '素泊まり',     cost: 0,    hp: 0,  note: '食べずに寝る' },
    { id: 'teish', name: '定食',         cost: 1200, hp: 14, note: '大衆食堂の日替わり' },
    { id: 'sento', name: '銭湯と定食',   cost: 2800, hp: 30, note: '湯につかってから食べる' },
  ],
  OFFERS: 3,              // 毎朝の仕事の候補
  OFFERS_MAX: 6,
  TRAIT_MAX: 2,           // 選べる得意の数
  CHARM_MAX: 10,          // お守りの所持上限
  SET1: 3, SET2: 6,       // 同じ印がこの数そろうと効果が上がる
  FIND: 0.20,             // 仕事のあとに落とし物（お守り）を見つける確率
  SHOP: 0.45,             // 夜に古物売りが来る確率
  EVENT: 0.50,            // 夜に出来事が起きる確率
  BAD_SHARE: 0.5,         // 出来事のうち悪いものの割合
  SKILL_STEP: 0.03,       // 同じ種類の仕事を1回するごとに稼ぎ+3%
  SKILL_MAX: 0.30,
  PAY_VAR: 0.25,          // 単価のぶれ（±）
  PAY_SCALE: 0.39,          // 仕事の単価全体にかける倍率（ボットで調整）
  RUSH: 0.12,             // 「割増」の仕事が出る確率（×1.4）
  OT_HP: 1.5,             // 残業（同じ日の2件目）は体力がこの倍率でかかる
};

/* ===== 内職（仕事の候補） kind：te 手作業・ri 力仕事・yo 夜の仕事・ku 口の仕事 ===== */
const JOBS = SD.JOBS = [
  { id: 'nori',   name: '封筒の糊付け',       kind: 'te', pay: 22000, hp: 10, from: 1, text: '茶封筒の口に糊を引いて、百枚ずつ束ねる。' },
  { id: 'denwa',  name: '電話番',             kind: 'ku', pay: 19000, hp: 6,  from: 1, text: '鳴らない黒電話の前に座っている。鳴ったら「はい」とだけ言う。' },
  { id: 'zouka',  name: '造花の組み立て',     kind: 'te', pay: 27000, hp: 14, from: 1, text: '針金の茎に、色紙の花びらを一枚ずつ巻いていく。' },
  { id: 'neji',   name: 'ネジの仕分け',       kind: 'te', pay: 31000, hp: 17, from: 1, text: '混ざったネジを、長さと太さで箱に分ける。' },
  { id: 'bira',   name: 'チラシの封入',       kind: 'te', pay: 29000, hp: 15, from: 2, text: '何の店かわからないチラシを、封筒に一枚ずつ入れる。' },
  { id: 'danb',   name: '段ボールの組み立て', kind: 'ri', pay: 38000, hp: 23, from: 2, text: '階段の踊り場で、段ボールを組んでは積み上げる。' },
  { id: 'utsu',   name: '古い帳簿の書き写し', kind: 'te', pay: 37000, hp: 18, from: 3, text: '黄ばんだ帳簿の数字を、新しい帳面へ写す。知らない名前が並ぶ。' },
  { id: 'nimotsu',name: '荷物の積み下ろし',   kind: 'ri', pay: 49000, hp: 31, from: 5, text: '裏口に着いたトラックから、中身の分からない箱を下ろす。' },
  { id: 'keihin', name: '夜通しの検品',       kind: 'yo', pay: 64000, hp: 44, from: 8, text: '朝まで、蛍光灯の下で同じ部品の傷を探す。' },
  { id: 'kanban', name: '看板持ち',           kind: 'ku', pay: 33000, hp: 20, from: 4, text: '路地の角に立って、店の名前のない看板を持つ。' },
];
SD.KIND = { te: '手作業', ri: '力仕事', yo: '夜の仕事', ku: '口の仕事' };

/* ===== 得意（始めに選ぶ。代金は借金に上乗せ） ===== */
const TRAITS = SD.TRAITS = [
  { id: 'kiyou',  name: '手先が器用', cost: 60000, desc: '手作業の稼ぎ +25%',            fx: { kind: { te: 0.25 } } },
  { id: 'joubu',  name: '体が丈夫',   cost: 40000, desc: '体力の上限 +25、毎晩の回復 +6', fx: { hpMax: 25, rest: 6 } },
  { id: 'kuchi',  name: '口がうまい', cost: 60000, desc: '毎晩の利息 −0.4%、口の仕事 +20%', fx: { interest: -0.004, kind: { ku: 0.2 } } },
  { id: 'kyouun', name: '運が強い',   cost: 70000, desc: '落とし物と良い出来事が増える',   fx: { find: 0.10, luck: 0.2, dbl: 0.04 } },
  { id: 'hayaoki',name: '早起き',     cost: 70000, desc: '毎朝の仕事の候補 +1',           fx: { offers: 1 } },
  { id: 'kenyaku',name: '倹約家',     cost: 30000, desc: '食事と古物が 2割引',            fx: { meal: 0.2, shop: 0.2 } },
];

/* ===== お守り（印：kin 勤勉・ken 健康・un 強運・ke 倹約） ===== */
SD.MARKS = {
  kin: { name: '勤勉', color: '#C9772E', set1: '稼ぎ +10%', set2: '稼ぎ +25%', fx1: { pay: 0.10 }, fx2: { pay: 0.25 } },
  ken: { name: '健康', color: '#5E9C6A', set1: '体力の上限 +15・回復 +5', set2: '体力の上限 +30・回復 +10', fx1: { hpMax: 15, rest: 5 }, fx2: { hpMax: 30, rest: 10 } },
  un:  { name: '強運', color: '#B59A2E', set1: '稼ぎ2倍の確率 +8%', set2: '稼ぎ2倍の確率 +18%', fx1: { dbl: 0.08 }, fx2: { dbl: 0.18 } },
  ke:  { name: '倹約', color: '#5A7FA8', set1: '毎晩の利息 −0.2%', set2: '毎晩の利息 −0.4%', fx1: { interest: -0.002 }, fx2: { interest: -0.004 } },
};
const CHARMS = SD.CHARMS = [
  { id: 'gunte',   name: 'すり減った軍手',   mark: 'kin', price: 6000, desc: '稼ぎ +6%',                fx: { pay: 0.06 } },
  { id: 'enpitsu', name: 'ちびた鉛筆',       mark: 'kin', price: 5000, desc: '手作業の稼ぎ +12%',       fx: { kind: { te: 0.12 } } },
  { id: 'mezamashi',name:'古い目覚まし',     mark: 'kin', price: 8000, desc: '毎朝の仕事の候補 +1',     fx: { offers: 1 } },
  { id: 'anzengutsu',name:'安全靴',          mark: 'kin', price: 7000, desc: '力仕事の稼ぎ +12%・体力 −8%', fx: { kind: { ri: 0.12 }, kindHp: { ri: 0.08 } } },
  { id: 'shippu',  name: '湿布',             mark: 'ken', price: 5000, desc: '仕事の体力 −8%',          fx: { hpCut: 0.08 } },
  { id: 'kokuto',  name: '黒糖飴',           mark: 'ken', price: 4000, desc: '毎晩の回復 +5',           fx: { rest: 5 } },
  { id: 'haramaki',name: '色あせた腹巻き',   mark: 'ken', price: 6000, desc: '体力の上限 +10',          fx: { hpMax: 10 } },
  { id: 'manekineko',name:'欠けた招き猫',    mark: 'un',  price: 5000, desc: '落とし物 +6%',            fx: { find: 0.06 } },
  { id: 'saikoro', name: '角の丸いサイコロ', mark: 'un',  price: 7000, desc: '6%で稼ぎが2倍',           fx: { dbl: 0.06 } },
  { id: 'shiori',  name: '四つ葉のしおり',   mark: 'un',  price: 6000, desc: '悪い出来事が起きにくい',  fx: { luck: 0.15 } },
  { id: 'gamaguchi',name:'がま口',           mark: 'ke',  price: 4000, desc: '食事代 −15%',             fx: { meal: 0.15 } },
  { id: 'kirehashi',name:'帳面の切れ端',     mark: 'ke',  price: 8000, desc: '毎晩の利息 −0.08%',       fx: { interest: -0.0008 } },
  { id: 'nefuda',  name: '値札シール',       mark: 'ke',  price: 4000, desc: '古物の値段 −12%',         fx: { shop: 0.12 } },
];
const byId = (list, id) => list.find(x => x.id === id);
SD.job = id => byId(JOBS, id);
SD.trait = id => byId(TRAITS, id);
SD.charm = id => byId(CHARMS, id);

/* ===== 乱数（mulberry32。状態は数字1つ） ===== */
function rnd(st) {
  let t = (st.rng = (st.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (st, arr) => arr[Math.floor(rnd(st) * arr.length)];
function pickW(st, arr) {          // arr: [{w}, …]
  const sum = arr.reduce((s, x) => s + x.w, 0);
  let r = rnd(st) * sum;
  for (const x of arr) { if ((r -= x.w) < 0) return x; }
  return arr[arr.length - 1];
}
SD.rnd = rnd;

const r100 = n => Math.round(n / 100) * 100;

/* ===== 効果の合計（得意・お守り・印のそろい） ===== */
function addFx(t, fx, k = 1) {
  for (const key in fx) {
    const v = fx[key];
    if (typeof v === 'object') {
      t[key] = t[key] || {};
      for (const kk in v) t[key][kk] = (t[key][kk] || 0) + v[kk] * k;
    } else t[key] = (t[key] || 0) + v * k;
  }
}
SD.markCount = st => {
  const m = { kin: 0, ken: 0, un: 0, ke: 0 };
  st.charms.forEach(id => { const c = SD.charm(id); if (c) m[c.mark]++; });
  return m;
};
SD.fx = st => {
  const t = { kind: {}, kindHp: {} };
  st.traits.forEach(id => addFx(t, SD.trait(id).fx));
  st.charms.forEach(id => addFx(t, SD.charm(id).fx));
  const m = SD.markCount(st);
  for (const k in m) {
    if (m[k] >= CFG.SET2) addFx(t, SD.MARKS[k].fx2);
    else if (m[k] >= CFG.SET1) addFx(t, SD.MARKS[k].fx1);
  }
  return t;
};
SD.hpMax = st => CFG.HP_MAX + (SD.fx(st).hpMax || 0);
SD.interestRate = st => Math.max(CFG.INTEREST_MIN, CFG.INTEREST + (SD.fx(st).interest || 0));
SD.mealCost = (st, meal) => r100(meal.cost * (1 - Math.min(0.6, SD.fx(st).meal || 0)));
SD.shopPrice = (st, c) => r100(c.price * (1 - Math.min(0.6, SD.fx(st).shop || 0)));

/* ===== 帳簿の頁（監禁の手がかり。探索の行動が増えるまでは、何日かおきに1行ずつ読める） ===== */
SD.LEDGER = [
  '一番古い頁に、自分の名前がある。けれど、字は自分の筆跡ではない。',
  '「保証人」の欄に、同じ名前が三つ並んでいる。三つとも自分の名前だ。',
  '日付の欄だけが、なぜか毎年同じ日になっている。',
  '「返済済」の判が押された名前がいくつかある。その人たちの行き先は書いていない。',
  '帳場の男の字は几帳面だ。利息の計算だけは一度も間違えていない。',
  '最後の頁に「扉は、返し終えた者にだけ開く」と赤い字で書いてある。',
];
SD.RADIO = [
  '……あすの天気は、くもり。ところにより、にわか雨……',
  '……日雇いの求人は、けさも少なめ。寄せ場には人だけが多い……',
  '……古い演歌が、雑音にまぎれて途切れ途切れに流れている……',
  '……時刻は、午前六時。一日の始まりです……',
  '……ニュースです。……ザッ……行方の分からない……ザザッ……',
  '……今夜は冷えこむ見込み。体を冷やさないように……',
];

/* ===== 夜の出来事 ===== */
const EVENTS = SD.EVENTS = [
  { id: 'coffee', good: true,  w: 3, text: '隣の部屋の男が、何も言わずに缶コーヒーを置いていった。', fx: st => { st.hp = Math.min(SD.hpMax(st), st.hp + 8); return '体力 +8'; } },
  { id: 'futon',  good: true,  w: 2, text: '布団の下から、折りたたんだ千円札が三枚出てきた。',           fx: st => { st.cash += 3000; return '所持金 +3,000円'; } },
  { id: 'makete', good: true,  w: 2, text: 'インターホンが鳴る。「……今夜の利息は、まけといてやる」', fx: st => { st.mods.noInterest = true; return '今夜は利息なし'; } },
  { id: 'omake',  good: true,  w: 2, text: '廊下で古物売りの老人に呼び止められた。「おまけだ、持ってけ」', fx: st => { st.pendingFind = SD.rollCharms(st, 2); return 'お守りをひとつ選べる'; } },
  { id: 'hayaku', good: true,  w: 2, text: '三畳の部屋は静かで、珍しくぐっすり眠れそうだ。',         fx: st => { st.mods.rest += 10; return '今夜の回復 +10'; } },
  { id: 'kozeni', good: false, w: 3, text: '上着のポケットの小銭が、いつの間にか消えていた。',       fx: st => { if (st.cash <= 0) return '……盗られるものは、何もなかった'; const n = r100(Math.min(st.cash, Math.max(1000, st.cash * 0.15))); st.cash -= n; return '所持金 −' + SD.yen(n); } },
  { id: 'bai',    good: false, w: 2, text: 'インターホンが鳴る。「……今夜は、利息を倍にさせてもらう」', fx: st => { st.mods.interestMul = 2; return '今夜は利息が2倍'; } },
  { id: 'haikan', good: false, w: 3, text: '夜中じゅう、天井の配管がうなり続けた。ほとんど眠れない。', fx: st => { st.mods.rest -= 10; return '今夜の回復 −10'; } },
  { id: 'teiden', good: false, w: 2, text: 'ビルの電気が落ちた。明日の作業場は半分しか動かないらしい。', fx: st => { st.mods.offerCut = 1; return '明日の仕事の候補 −1'; } },
  { id: 'sekomi', good: false, w: 2, text: '帳場の窓口に「手数料」の札が増えていた。',                fx: st => { const n = r100(st.debt * 0.01); st.debt += n; return '残債 +' + SD.yen(n); } },
];

SD.yen = n => Math.round(n).toLocaleString('ja-JP') + '円';

/* ===== 1回の遊び（ラン）の始まり ===== */
SD.newRun = function (seed) {
  const st = {
    v: 1, ver: SD.VERSION,
    seed: (seed >>> 0) || ((Date.now() ^ (Math.random() * 1e9)) >>> 0),
    rng: 0, day: 1, phase: 'trait',
    debt: CFG.START_DEBT, cash: CFG.START_CASH, hp: CFG.HP_MAX,
    traits: [], charms: [], skill: { te: 0, ri: 0, yo: 0, ku: 0 },
    offers: [], last: null, pendingFind: null, shop: [], event: null,
    late: 0, mods: { rest: 0 }, ledger: 0,
    stats: { earned: 0, paid: 0, interest: 0, meals: 0, bought: 0, late: 0 },
    end: null, log: [],
  };
  st.rng = st.seed;
  return st;
};

SD.traitCost = ids => ids.reduce((s, id) => s + SD.trait(id).cost, 0);

SD.chooseTraits = function (st, ids) {
  if (st.phase !== 'trait') return false;
  ids = [...new Set(ids)].filter(id => SD.trait(id)).slice(0, CFG.TRAIT_MAX);
  st.traits = ids;
  st.debt += SD.traitCost(ids);
  st.hp = SD.hpMax(st);
  SD.startDay(st);
  return true;
};

/* ===== 朝：仕事の候補を引く ===== */
SD.startDay = function (st) {
  st.phase = 'day';
  const fx = SD.fx(st);
  let n = Math.min(CFG.OFFERS_MAX, CFG.OFFERS + (fx.offers || 0)) - (st.mods.offerCut || 0);
  n = Math.max(1, n);
  const pool = JOBS.filter(j => j.from <= st.day);
  const offers = [];
  const used = new Set();
  while (offers.length < n && used.size < pool.length) {
    const j = pick(st, pool);
    if (used.has(j.id)) continue;
    used.add(j.id);
    const rush = rnd(st) < CFG.RUSH;
    const vari = 1 + (rnd(st) * 2 - 1) * CFG.PAY_VAR;
    offers.push({ id: j.id, base: r100(j.pay * CFG.PAY_SCALE * vari * (rush ? 1.4 : 1)), hp: j.hp, rush });
  }
  st.offers = offers;
  st.ot = false;
  st.pendingFind = null;
  st.radio = pick(st, SD.RADIO);
  st.mods = { rest: 0 };
};

/* この仕事をしたらいくら・体力いくつ（見込み。2倍は入れない。ot＝残業） */
SD.preview = function (st, o, ot) {
  const j = SD.job(o.id), fx = SD.fx(st);
  const skill = Math.min(CFG.SKILL_MAX, st.skill[j.kind] * CFG.SKILL_STEP);
  const mul = 1 + (fx.pay || 0) + ((fx.kind || {})[j.kind] || 0) + skill;
  const hpMul = Math.max(0.4, 1 - (fx.hpCut || 0) - ((fx.kindHp || {})[j.kind] || 0));
  return { pay: r100(o.base * mul), hp: Math.max(1, Math.round(o.hp * hpMul * (ot ? CFG.OT_HP : 1))), skill };
};

/* ===== 昼：内職をする（結果のあと、残りの候補からもう1件「残業」できる。1日1回） ===== */
SD.canOvertime = st => st.phase === 'result' && !st.end && !st.ot && st.offers.some(o => !o.done);
SD.work = function (st, idx) {
  const ot = st.phase === 'result' && !st.end && !st.ot;
  if (st.phase !== 'day' && !ot) return null;
  const o = st.offers[idx];
  if (!o || o.done) return null;
  if (ot && st.pendingFind) st.pendingFind = null;
  const j = SD.job(o.id), fx = SD.fx(st), p = SD.preview(st, o, ot);
  o.done = true;
  if (ot) st.ot = true;
  const dbl = rnd(st) < (fx.dbl || 0);
  const pay = dbl ? p.pay * 2 : p.pay;
  st.cash += pay;
  st.hp -= p.hp;
  st.skill[j.kind]++;
  st.stats.earned += pay;
  const found = !ot && rnd(st) < CFG.FIND + (fx.find || 0);
  st.pendingFind = found ? SD.rollCharms(st, 2) : null;
  st.last = { id: o.id, pay, hp: p.hp, dbl, found, ot };
  st.phase = 'result';
  if (st.hp <= 0) { st.hp = 0; st.pendingFind = null; SD.finish(st, 'taore'); }
  return st.last;
};

SD.rollCharms = function (st, n) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 50) {
    const c = pick(st, CHARMS);
    if (!out.includes(c.id)) out.push(c.id);
  }
  return out;
};

/* お守りを持つ（上限なら drop 番目を捨てる。drop が無ければ持てない） */
function addCharm(st, id, drop) {
  if (st.charms.length >= CFG.CHARM_MAX) {
    if (drop == null || drop < 0 || drop >= st.charms.length) return false;
    st.charms.splice(drop, 1);
  }
  st.charms.push(id);
  const max = SD.hpMax(st);
  if (st.hp > max) st.hp = max;
  return true;
}
SD.takeFind = function (st, id, drop) {
  if (!st.pendingFind) return false;
  if (!id) { st.pendingFind = null; return true; }          // 拾わない
  if (!st.pendingFind.includes(id) || !addCharm(st, id, drop)) return false;
  st.pendingFind = null;
  return true;
};

/* ===== 扉を通ってドヤへ（夜） ===== */
SD.toNight = function (st) {
  if (st.phase !== 'result' || st.end) return false;
  st.pendingFind = null;
  st.phase = 'night';
  const fx = SD.fx(st);
  st.event = null;
  if (rnd(st) < CFG.EVENT) {
    const badShare = Math.max(0.1, CFG.BAD_SHARE - (fx.luck || 0));
    const good = rnd(st) >= badShare;
    const ev = pickW(st, EVENTS.filter(e => e.good === good));
    const res = ev.fx(st);
    st.event = { id: ev.id, good, res };
  }
  st.shop = rnd(st) < CFG.SHOP ? SD.rollCharms(st, 3).map(id => ({ id, sold: false })) : [];
  if (st.day % 5 === 0 && st.ledger < SD.LEDGER.length) st.ledgerNew = st.ledger++;
  else st.ledgerNew = null;
  return true;
};

SD.buy = function (st, i, drop) {
  if (st.phase !== 'night') return false;
  const s = st.shop[i];
  if (!s || s.sold) return false;
  const price = SD.shopPrice(st, SD.charm(s.id));
  if (st.cash < price) return false;
  if (!addCharm(st, s.id, drop)) return false;
  st.cash -= price;
  st.stats.bought += price;
  s.sold = true;
  return true;
};
SD.dropCharm = function (st, i) {
  if (i < 0 || i >= st.charms.length) return false;
  st.charms.splice(i, 1);
  const max = SD.hpMax(st);
  if (st.hp > max) st.hp = max;
  return true;
};

/* ===== 夜：食べて、返して、寝る ===== */
SD.sleep = function (st, o) {
  if (st.phase !== 'night') return null;
  o = o || {};
  const meal = CFG.MEALS.find(m => m.id === o.meal) || CFG.MEALS[0];
  let mcost = SD.mealCost(st, meal);
  const r = { meal: meal.id, mealCost: 0, paid: 0, interest: 0, late: 0, rest: 0 };
  if (st.cash >= mcost) { st.cash -= mcost; r.mealCost = mcost; st.stats.meals += mcost; } else { mcost = 0; r.meal = 'none'; }
  const mealHp = r.meal === meal.id ? meal.hp : 0;
  // 返済
  let pay = Math.max(0, Math.min(st.cash, Math.floor(o.pay || 0), st.debt));
  st.cash -= pay; st.debt -= pay; st.stats.paid += pay; r.paid = pay;
  if (st.debt <= 0) { st.debt = 0; SD.finish(st, 'clear'); return r; }
  // 延滞
  if (pay > 0) st.late = 0;
  else if (++st.late >= CFG.LATE_NIGHTS) {
    r.late = r100(st.debt * CFG.LATE_FEE); st.debt += r.late; st.stats.late += r.late; st.late = 0;
  }
  // 利息
  if (!st.mods.noInterest) {
    r.interest = r100(st.debt * SD.interestRate(st) * (st.mods.interestMul || 1));
    st.debt += r.interest; st.stats.interest += r.interest;
  }
  // 回復
  const fx = SD.fx(st);
  r.rest = Math.max(0, CFG.REST + (fx.rest || 0) + mealHp + (st.mods.rest || 0));
  st.hp = Math.min(SD.hpMax(st), st.hp + r.rest);
  st.lastNight = r;
  if (st.debt > CFG.DEBT_LIMIT) { SD.finish(st, 'limit'); return r; }
  if (st.day >= CFG.DAYS) { SD.finish(st, 'kigen'); return r; }
  const keepCut = st.mods.offerCut;
  st.day++;
  st.mods = { rest: 0, offerCut: keepCut };
  SD.startDay(st);
  st.mods.offerCut = 0;
  return r;
};

SD.ENDS = {
  clear: { win: true,  title: '扉が開いた',   text: '最後の札を窓口に置くと、インターホンの向こうで帳簿を閉じる音がした。鉄の扉の鍵が、外から回る。' },
  taore: { win: false, title: '倒れた',       text: '作業台に突っ伏したまま、起き上がれなかった。目が覚めると、また同じ地下室にいた。' },
  limit: { win: false, title: '上限を超えた', text: '「……ここまでだな」インターホンが切れる。帳簿に、新しい頁が足された。' },
  kigen: { win: false, title: '期限切れ',     text: '三十日目の夜が明けても、扉は開かなかった。札の数字だけが、また書きかえられる。' },
};
SD.finish = function (st, type) {
  st.end = { type, day: st.day, debt: st.debt };
  st.phase = 'end';
};

if (typeof module !== 'undefined' && module.exports) module.exports = SD;
})(typeof window !== 'undefined' ? window : globalThis);

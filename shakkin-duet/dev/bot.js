/* 自動プレイで数字を確かめる。node dev/bot.js [回数]
   ボットの種類：
     random … 何も考えずに選ぶ（初めての人のつもり）
     casual … 体力だけ気にして、稼げる仕事をとる。返済は気まぐれ（そこそこ考える人）
     steady … casual と同じだが、毎晩ほぼ全額返す（画面の初期値のまま）
     greedy … 体力が残る範囲でいちばん稼げる仕事。毎晩ほぼ全額返す。古物は安ければ買う（よく考える人）
   得意は ランダム／なし／各組み合わせ で比べる。 */
'use strict';
const path = require('path');
const SD = require(path.join(__dirname, '..', 'js', 'game.js'));
const CFG = SD.CFG;
if (process.env.CFG) Object.assign(CFG, JSON.parse(process.env.CFG));   // 例：CFG='{"PAY_SCALE":0.7}'
const N = +process.argv[2] || 3000;

function mulberry(a) { return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const BOTS = {
  random(st, R) {
    return {
      job: () => Math.floor(R() * st.offers.length),
      take: () => (R() < 0.7 ? st.pendingFind[Math.floor(R() * st.pendingFind.length)] : null),
      shop: () => st.shop.forEach((s, i) => { if (R() < 0.3) SD.buy(st, i, Math.floor(R() * 10)); }),
      ot: () => (R() < 0.4 ? st.offers.findIndex(o => !o.done) : -1),
      night: () => ({ meal: CFG.MEALS[Math.floor(R() * 3)].id, pay: Math.floor(st.cash * R()) }),
    };
  },
  casual(st, R) {
    return {
      job: () => {
        let best = -1, bv = -1;
        st.offers.forEach((o, i) => { const p = SD.preview(st, o); if (p.hp < st.hp - 5 && p.pay > bv) { bv = p.pay; best = i; } });
        if (best < 0) { st.offers.forEach((o, i) => { const p = SD.preview(st, o); if (best < 0 || p.hp < SD.preview(st, st.offers[best]).hp) best = i; }); }
        return best;
      },
      take: () => st.pendingFind[0],
      shop: () => { if (R() < 0.5) st.shop.forEach((s, i) => { if (st.cash > 20000) SD.buy(st, i, 0); }); },
      ot: () => { const i = st.offers.findIndex(o => !o.done && SD.preview(st, o, true).hp < st.hp - 30); return i; },
      night: () => ({ meal: st.hp < 50 ? 'sento' : 'teish', pay: R() < 0.8 ? Math.floor(st.cash * (0.5 + R() * 0.5)) : 0 }),
    };
  },
  steady(st, R) {   // casual と同じ選び方で、返済だけは毎晩ほぼ全額（画面の初期値のまま返す人）
    const c = BOTS.casual(st, R);
    c.night = () => { const meal = st.hp < 50 ? 'sento' : 'teish'; return { meal, pay: st.cash - SD.mealCost(st, CFG.MEALS.find(m => m.id === meal)) }; };
    return c;
  },
  greedy(st, R) {
    const reserve = () => 3000;
    return {
      job: () => {
        // 今夜「銭湯」で戻る分を見込み、明日も働ける体力を残す
        const rest = CFG.REST + (SD.fx(st).rest || 0) + 30;
        let best = -1, bv = -1;
        st.offers.forEach((o, i) => {
          const p = SD.preview(st, o);
          const after = st.hp - p.hp;
          if (after <= 0) return;
          const val = p.pay - (after + rest < 40 ? p.pay * 0.35 : 0);
          if (val > bv) { bv = val; best = i; }
        });
        if (best < 0) best = 0;
        return best;
      },
      take: () => {
        const order = ['gunte', 'enpitsu', 'saikoro', 'shippu', 'kokuto', 'kirehashi', 'haramaki', 'mezamashi', 'anzengutsu'];
        const pf = st.pendingFind.slice().sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
        return pf[0];
      },
      ot: () => {
        // 今夜の回復を見込んで、明日の朝に 45 以上残るなら残業する
        const rest = CFG.REST + (SD.fx(st).rest || 0) + 30 + (st.event && st.event.id === 'hayaku' ? 10 : 0);
        let best = -1, bv = 0;
        st.offers.forEach((o, i) => { if (o.done) return; const p = SD.preview(st, o, true); if (st.hp - p.hp > 0 && Math.min(SD.hpMax(st), st.hp - p.hp + rest) >= 45 && p.pay > bv) { bv = p.pay; best = i; } });
        return best;
      },
      shop: () => {
        if (st.day > 20) return;
        st.shop.forEach((s, i) => { const c = SD.charm(s.id); if (st.cash - SD.shopPrice(st, c) > 6000 && st.charms.length < CFG.CHARM_MAX) SD.buy(st, i); });
      },
      night: () => {
        const meal = st.hp < 70 ? 'sento' : 'teish';
        const mc = SD.mealCost(st, CFG.MEALS.find(m => m.id === meal));
        return { meal, pay: Math.max(0, st.cash - mc - reserve()) };
      },
    };
  },
};

function play(botName, traits, seed) {
  const R = mulberry(seed * 7 + 13);
  const st = SD.newRun(seed);
  const bot = BOTS[botName](st, R);
  if (traits === 'random') {
    const ids = SD.TRAITS.map(t => t.id).filter(() => R() < 0.3).slice(0, 2);
    SD.chooseTraits(st, ids);
  } else SD.chooseTraits(st, traits);
  let guard = 0;
  while (!st.end && guard++ < 200) {
    SD.work(st, bot.job());
    if (st.end) break;
    if (st.pendingFind) SD.takeFind(st, bot.take(), 0);
    const oi = bot.ot();
    if (oi >= 0) { SD.work(st, oi); if (st.end) break; }
    SD.toNight(st);
    if (st.pendingFind) SD.takeFind(st, bot.take(), 0);
    bot.shop();
    SD.sleep(st, bot.night());
  }
  return st;
}

function run(botName, traits, n) {
  const r = { clear: 0, taore: 0, limit: 0, kigen: 0, days: 0, debtLeft: 0, earned: 0, interest: 0 };
  for (let i = 0; i < n; i++) {
    const st = play(botName, traits, i + 1);
    r[st.end.type]++;
    if (st.end.type === 'clear') r.days += st.end.day; else r.debtLeft += st.debt;
    r.earned += st.stats.earned; r.interest += st.stats.interest;
  }
  const lose = n - r.clear;
  return {
    clear: (r.clear / n * 100).toFixed(1) + '%',
    倒れ: (r.taore / n * 100).toFixed(1) + '%', 上限: (r.limit / n * 100).toFixed(1) + '%', 期限: (r.kigen / n * 100).toFixed(1) + '%',
    クリア日: r.clear ? (r.days / r.clear).toFixed(1) : '-',
    負けの残債: lose ? Math.round(r.debtLeft / lose / 10000) + '万' : '-',
    稼ぎ: Math.round(r.earned / n / 10000) + '万', 利息: Math.round(r.interest / n / 10000) + '万',
  };
}

const rows = {};
for (const b of ['random', 'casual', 'steady', 'greedy']) rows[b + '・得意ランダム'] = run(b, 'random', N);
rows['greedy・得意なし'] = run('greedy', [], N);
for (const t of SD.TRAITS) rows['greedy・' + t.name] = run('greedy', [t.id], N);
const combos = [['kiyou', 'joubu'], ['kiyou', 'hayaoki'], ['joubu', 'kenyaku'], ['kuchi', 'kiyou'], ['kyouun', 'hayaoki']];
for (const c of combos) rows['greedy・' + c.map(id => SD.trait(id).name).join('＋')] = run('greedy', c, N);
console.log(`各 ${N} 回`);
console.table(rows);

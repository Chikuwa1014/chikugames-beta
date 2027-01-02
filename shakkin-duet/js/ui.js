/* 残債ローグライク（仮）— 画面。ゲームの中身は game.js（SD）、絵は scene.js */
(function () {
'use strict';
const SD = window.SD, CG = window.CG, CFG = SD.CFG;
CG.init({ game: 'shakkin-duet', title: '残債（仮）', version: SD.VERSION });

const KEY_RUN = 'shakkin-duet-run-v1';     // 途中のラン（毎回の操作のあとに保存）
const KEY_REC = 'shakkin-duet-rec-v1';     // 記録 { plays, clears, bestDay, bestLeft }

const HISTORY = [
  ['β0.2.0', '2027-01-01', ['英語版モードを追加。「English」のボタンで、日本語と英語を切りかえられる。']],
  ['β0.1.0', '2026-12-17', ['テスト版。行動は「内職」だけ', '得意（最大2つ・代金は借金に上乗せ）、お守り（最大10個・同じ印3つで強化）', '昼は雑居ビルの作業場、夜は扉の向こうのドヤ。30日・毎晩の利息']],
];

const $view = document.getElementById('view');
const esc = CG.esc, yen = SD.yen;
let st = null;                 // いまのラン
let ui = { meal: 'teish', pay: null, sel: [] };
let rec = CG.ls.getJSON(KEY_REC, null) || { plays: 0, clears: 0, bestDay: null, bestLeft: null };

const saveRun = () => { if (st && !st.end) CG.ls.setJSON(KEY_RUN, st); else CG.ls.del(KEY_RUN); };
const loadRun = () => { const s = CG.ls.getJSON(KEY_RUN, null); return s && s.v === 1 && s.ver === SD.VERSION && s.phase !== 'end' ? s : null; };   // 版がちがう途中のランは読まない（中身の形が変わるかもしれないため）

/* ===== 画面の拡大を止める（号口 CLAUDE.md 19 章） ===== */
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
document.addEventListener('touchstart', e => { if (e.touches.length > 1 && e.target.closest && e.target.closest('.modal')) e.preventDefault(); }, { passive: false });

/* ===== 場面の絵（canvas があれば描き続ける） ===== */
let sceneKind = 'day';
(function loop(ts) {
  const cv = document.getElementById('scene');
  if (cv) {
    const c = cv.getContext('2d');
    SD.Scene.draw(c, sceneKind, ts / 1000, st);
  }
  requestAnimationFrame(loop);
})(0);
const sceneHtml = () => `<canvas id="scene" class="scene" width="${SD.Scene.W}" height="${SD.Scene.H}"></canvas>`;

/* ===== 扉の場面転換 ===== */
function door(text, next) {
  const d = document.getElementById('door');
  document.getElementById('doorTxt').textContent = text;
  d.classList.add('on');
  setTimeout(() => { next(); window.scrollTo(0, 0); setTimeout(() => d.classList.remove('on'), 250); }, 650);
}

/* ===== 小さな部品 ===== */
function hud(place) {
  const max = SD.hpMax(st), low = st.hp < max * 0.3;
  const rate = (SD.interestRate(st) * 100).toFixed(2).replace(/0$/, '');
  return `<div class="hud">
    <div class="row"><span class="day"><b>${st.day}</b> / ${CFG.DAYS} 日目</span><span class="place">${place}</span></div>
    <div class="debt"><span class="lbl">残債</span><span class="num">${yen(st.debt)}</span><span class="rate">利息 毎晩${rate}%</span></div>
    <div class="stats"><span class="cash">所持金 <b>${yen(st.cash)}</b></span>
      <span class="hp">体力<span class="bar"><i class="${low ? 'low' : ''}" style="width:${Math.max(0, st.hp / max * 100)}%"></i></span><span>${st.hp} / ${max}</span></span></div>
  </div>`;
}
const markDot = id => { const m = SD.MARKS[id]; return `<span class="mark" style="background:${m.color}">${m.name[0]}</span>`; };
function charmsHtml(withButton = true) {
  const m = SD.markCount(st);
  const list = st.charms.length ? st.charms.map(id => { const c = SD.charm(id); return `<span class="charm">${markDot(c.mark)}${esc(c.name)}</span>`; }).join('') : '<span class="note" style="font-size:12px;color:var(--mute)">まだ何も持っていない</span>';
  const sets = Object.keys(SD.MARKS).map(k => {
    const on = m[k] >= CFG.SET1;
    return `<span class="${on ? 'on' : ''}">${SD.MARKS[k].name} ${m[k]}/${m[k] >= CFG.SET1 ? CFG.SET2 : CFG.SET1}</span>`;
  }).join('');
  return `<h2>お守り<small>${st.charms.length} / ${CFG.CHARM_MAX}　同じ印が${CFG.SET1}つ・${CFG.SET2}つで効果が上がる</small></h2>
    <div class="charms">${list}</div><div class="sets">${sets}</div>
    ${withButton && st.charms.length ? '<button class="btn small" style="margin-top:6px" data-act="charms">効果を見る・捨てる</button>' : ''}`;
}
function charmCard(id, extra) {
  const c = SD.charm(id);
  return `<span class="i"><span class="n">${markDot(c.mark)} ${esc(c.name)}</span><br><span class="d">${esc(c.desc)}（印：${SD.MARKS[c.mark].name}）</span></span>${extra || ''}`;
}

/* ===== モーダル ===== */
function modal(html, onClick) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="mbox">${html}</div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener('click', e => {
    if (e.target === m) return close();
    const b = e.target.closest('[data-m]');
    if (b) onClick(b.dataset.m, close, b);
  });
  return close;
}
/* お守りが満杯のとき、どれを捨てるか選ぶ。cb(drop) */
function askDrop(newId, cb) {
  const c = SD.charm(newId);
  const rows = st.charms.map((id, i) => `<button class="offer" data-m="${i}">${charmCard(id, '<span class="p">捨てる</span>')}</button>`).join('');
  modal(`<h3>お守りがいっぱい（${CFG.CHARM_MAX}個）</h3><p class="note">「${esc(c.name)}」を持つには、ひとつ捨てる。</p>${rows}<button class="btn" data-m="cancel">やめる</button>`,
    (v, close) => { close(); if (v !== 'cancel') cb(+v); });
}
function showCharms() {
  const m = SD.markCount(st);
  const sets = Object.keys(SD.MARKS).map(k => { const s = SD.MARKS[k]; return `<div>${markDot(k)} <b>${s.name}</b> ${m[k]}個　<span class="${m[k] >= CFG.SET1 ? 'good' : ''}">${CFG.SET1}つ：${s.set1}</span>　<span class="${m[k] >= CFG.SET2 ? 'good' : ''}">${CFG.SET2}つ：${s.set2}</span></div>`; }).join('');
  const rows = st.charms.map((id, i) => `<button class="offer" data-m="${i}">${charmCard(id, '<span class="p" style="color:var(--dim)">捨てる</span>')}</button>`).join('');
  const tr = st.traits.length ? st.traits.map(id => `${esc(SD.trait(id).name)}（${esc(SD.trait(id).desc)}）`).join('<br>') : 'なし';
  modal(`<h3>持ち物</h3><p class="note">得意：<br>${tr}</p><div style="font-size:12px;line-height:1.9">${sets}</div>${rows}<button class="btn" data-m="close">閉じる</button>`,
    (v, close) => {
      if (v === 'close') return close();
      const c = SD.charm(st.charms[+v]);
      if (confirm(`「${c.name}」を捨てますか？`)) { SD.dropCharm(st, +v); saveRun(); close(); render(); }
    });
}
function showHelp() {
  modal(`<h3>遊び方</h3>
  <p>目が覚めると、知らない部屋。首の札には「残債 ${yen(CFG.START_DEBT)}」。<b>${CFG.DAYS}日のうちに返し終えれば</b>、扉が開いてクリア。</p>
  <p class="note" style="margin-top:8px">● 昼は雑居ビルの作業場で<b>内職</b>をひとつ選ぶ。体力が残っていれば、もう1件<b>残業</b>もできる（体力は${CFG.OT_HP}倍）。同じ種類の仕事を続けると、少しずつ稼ぎが上がる。<br>
  ● 夜は鉄の扉を通って<b>ドヤ</b>へ。食事で体力を戻し、帳場の窓口で<b>返済</b>する。寝る前に残っている残債に<b>利息</b>がつく。${CFG.LATE_NIGHTS}晩つづけて返さないと延滞金。<br>
  ● 始めに<b>得意</b>を最大${CFG.TRAIT_MAX}つ選べる。代金は借金に上乗せされる。<br>
  ● <b>お守り</b>は落とし物や古物売りから手に入る（最大${CFG.CHARM_MAX}個）。同じ印が${CFG.SET1}つ・${CFG.SET2}つそろうと効果が上がる。<br>
  ● 体力が0になる・残債が${yen(CFG.DEBT_LIMIT)}を超える・${CFG.DAYS}日目の夜に返し終わっていない、のどれかで終わり。また最初から。</p>
  <p class="note">このテスト版の行動は「内職」だけです。</p>
  <button class="btn" data-m="close">閉じる</button>`, (v, close) => close());
}
function showHistory() {
  const h = HISTORY.map(([v, d, items]) => `<p><b>${v}</b>（${d}）</p><ul class="hist">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('');
  modal(`<h3>更新履歴</h3>${h}<button class="btn" data-m="close">閉じる</button>`, (v, close) => close());
}

/* ===== 画面ごとの描画 ===== */
function render() {
  if (!st) return renderTitle();
  if (st.phase === 'trait') return renderTrait();
  if (st.phase === 'day') return renderDay();
  if (st.phase === 'result') return renderResult();
  if (st.phase === 'night') return renderNight();
  return renderEnd();
}

function renderTitle() {
  const saved = loadRun();
  sceneKind = 'day';
  $view.innerHTML = `
    <div class="title"><div class="tt">残債</div><div class="ss">〜雑居ビルとドヤの三十日〜（仮）</div><div class="beta">${SD.VERSION}・テスト版</div></div>
    ${sceneHtml()}
    <button class="btn main" data-act="new">目を覚ます</button>
    ${saved ? `<button class="btn" data-act="cont">続きから（${saved.day}日目）</button>` : ''}
    <button class="btn" data-act="help">遊び方</button>
    <div class="box" style="margin-top:14px"><dl class="kv">
      <dt>遊んだ回数</dt><dd>${rec.plays}回</dd><dt>扉が開いた回数</dt><dd>${rec.clears}回</dd>
      <dt>いちばん早く返せた日</dt><dd>${rec.bestDay ? rec.bestDay + '日目' : '—'}</dd>
      <dt>いちばん惜しかった残債</dt><dd>${rec.bestLeft != null ? yen(rec.bestLeft) : '—'}</dd></dl></div>
    <div class="foot">${SD.VERSION}　<button data-act="hist">更新履歴</button></div>`;
}

const INTRO = [
  ['p', '……目が覚めると、知らない部屋にいた。'],
  ['p', 'むき出しのコンクリート。ゆれる裸電球。作業台の棚に、古いラジオと分厚い帳簿。'],
  ['p', '首から札が下がっている。赤い字で「残債 ' + yen(CFG.START_DEBT) + '」。'],
  ['p', 'どうしてここにいるのか、思い出せない。'],
  ['i', '起きたか。ここは作業場だ。仕事は毎朝、台の上に置いておく。'],
  ['i', '奥の鉄の扉の向こうが寝床だ。飯屋も銭湯も、帳場の窓口もある。利息は毎晩つける。'],
  ['i', CFG.DAYS + '日で返せ。返し終えたら、扉は外に開く。'],
  ['i', '……始める前に、得意なことを申告しろ。道具代は、借りに足しておく。'],
];
function renderIntro() {
  sceneKind = 'day';
  $view.innerHTML = `${sceneHtml()}<div class="story">${INTRO.map(([k, t], i) => k === 'p'
    ? `<p style="animation-delay:${i * 0.7}s">${esc(t)}</p>`
    : `<p class="intercom" style="animation-delay:${i * 0.7}s"><span class="who">インターホン（帳場の男）</span>「${esc(t)}」</p>`).join('')}</div>
    <button class="btn main" data-act="toTrait" style="opacity:0;animation:fadein .6s ${INTRO.length * 0.7}s forwards">得意を申告する</button>`;
}

function renderTrait() {
  sceneKind = 'day';
  const cost = SD.traitCost(ui.sel);
  const rows = SD.TRAITS.map(t => `<button class="trait ${ui.sel.includes(t.id) ? 'on' : ''}" data-act="trait" data-id="${t.id}">
    <span><span class="n">${esc(t.name)}</span><br><span class="d">${esc(t.desc)}</span></span><span class="c">＋${yen(t.cost)}</span></button>`).join('');
  $view.innerHTML = `<h2>得意の申告<small>最大${CFG.TRAIT_MAX}つ。代金は残債に上乗せ</small></h2>
    <div class="traits">${rows}</div>
    <div class="paper"><dl class="kv" style="color:var(--ink)"><dt style="color:#6b5e4a">はじめの残債</dt><dd>${yen(CFG.START_DEBT)}</dd>
      <dt style="color:#6b5e4a">得意の代金</dt><dd>＋${yen(cost)}</dd><dt style="color:#6b5e4a"><b>合計</b></dt><dd><b style="color:var(--red)">${yen(CFG.START_DEBT + cost)}</b></dd></dl></div>
    <button class="btn main" data-act="startRun">${ui.sel.length ? '申告して始める' : '何も申告しないで始める'}</button>`;
}

function nightReport() {
  const n = st.lastNight;
  if (!n || st.day === 1) return '';
  const meal = CFG.MEALS.find(m => m.id === n.meal);
  return `<div class="box" style="font-size:12px;color:var(--dim)">ゆうべの帳場：返済 <b style="color:var(--text)">${yen(n.paid)}</b>　利息 <span class="bad">＋${yen(n.interest)}</span>${n.late ? `　延滞金 <span class="bad">＋${yen(n.late)}</span>` : ''}　${esc(meal.name)}　体力 <span class="good">＋${n.rest}</span></div>`;
}

function jobRow(o, i, ot) {
  const j = SD.job(o.id), p = SD.preview(st, o, ot);
  const die = p.hp >= st.hp;
  const sk = Math.round(p.skill * 100);
  return `<button class="job k-${j.kind}" data-act="${ot ? 'ot' : 'work'}" data-i="${i}" ${o.done ? 'disabled' : ''}>
    <span class="t"><span class="name">${esc(j.name)}${o.rush ? '<span class="rush">割増</span>' : ''}</span><span class="pay">${yen(p.pay)}</span></span>
    <span class="sub"><span class="tag">${SD.KIND[j.kind]}</span><span class="${die ? 'warn' : ''}">体力 −${p.hp}${die ? '（倒れる）' : ''}</span>${sk ? `<span>慣れ +${sk}%</span>` : ''}</span>
    <span class="txt">${esc(j.text)}</span></button>`;
}

function renderDay() {
  sceneKind = 'day';
  $view.innerHTML = `${hud('雑居ビル・作業場')}${sceneHtml()}
    <p class="radio">ラジオ：${esc(st.radio || '')}</p>${nightReport()}
    <h2>今日の内職<small>ひとつ選ぶ</small></h2>
    <div class="jobs">${st.offers.map((o, i) => jobRow(o, i, false)).join('')}</div>
    ${charmsHtml()}
    <div class="foot"><button data-act="help">遊び方</button>　<button data-act="quit">タイトルへ</button></div>`;
}

function findHtml(title) {
  if (!st.pendingFind) return '';
  return `<h2>${title}</h2>${st.pendingFind.map(id => `<button class="offer" data-act="take" data-id="${id}">${charmCard(id, '<span class="p">拾う</span>')}</button>`).join('')}
    <button class="btn small" style="margin-top:6px" data-act="take" data-id="">拾わない</button>`;
}

function renderResult() {
  sceneKind = 'day';
  const l = st.last, j = SD.job(l.id);
  const left = st.offers.some(o => !o.done) && !st.ot;
  $view.innerHTML = `${hud('雑居ビル・作業場')}${sceneHtml()}
    <div class="box"><b>${l.ot ? '残業：' : ''}${esc(j.name)}</b><p style="font-size:13px;color:var(--dim)">${esc(j.text)}</p>
      <p style="margin-top:4px">稼ぎ <b style="color:var(--bulb)">＋${yen(l.pay)}</b>　体力 <span class="bad">−${l.hp}</span></p>
      ${l.dbl ? '<p class="good" style="font-size:13px">気がつくと、いつもの倍の量が片づいていた。稼ぎが2倍。</p>' : ''}</div>
    ${findHtml('作業台の下に、何か落ちている')}
    ${st.pendingFind ? '<p class="note">拾うか、拾わないかを先に決める。</p>' : ''}
    ${left && !st.pendingFind ? `<h2>残業する<small>残りの仕事を1件だけ。体力は${CFG.OT_HP}倍かかる</small></h2>
      <div class="jobs">${st.offers.map((o, i) => o.done ? '' : jobRow(o, i, true)).join('')}</div>` : ''}
    ${st.pendingFind ? '' : '<button class="btn door" data-act="toNight">鉄の扉を開けて、ドヤへ</button>'}
    ${charmsHtml()}`;
}

function renderNight() {
  sceneKind = 'night';
  const ev = st.event;
  const EVT = SD.EVENTS.find(e => ev && e.id === ev.id);
  const isPhone = ev && EVT && /^インターホン/.test(EVT.text);
  const evHtml = ev && EVT ? (isPhone
    ? `<div class="intercom"><span class="who">インターホン（帳場の男）</span>${esc(EVT.text.replace(/^インターホンが鳴る。/, ''))}<br><span class="${ev.good ? 'good' : 'bad'}" style="font-size:13px">${esc(ev.res)}</span></div>`
    : `<div class="box">${esc(EVT.text)}<br><span class="${ev.good ? 'good' : 'bad'}" style="font-size:13px">${esc(ev.res)}</span></div>`) : '';
  const ledger = st.ledgerNew != null ? `<div class="paper"><b style="font-size:12px;letter-spacing:.2em">古い帳簿の頁</b><br>${esc(SD.LEDGER[st.ledgerNew])}</div>` : '';
  const shop = st.shop.length ? `<h2>古物売りの老人<small>「どれも縁起物だ」</small></h2>${st.shop.map((s, i) => {
      const price = SD.shopPrice(st, SD.charm(s.id));
      return `<button class="offer ${s.sold ? 'sold' : ''}" data-act="buy" data-i="${i}" ${s.sold || st.cash < price ? 'disabled' : ''}>${charmCard(s.id, `<span class="p">${s.sold ? '買った' : yen(price)}</span>`)}</button>`;
    }).join('')}` : '';
  // 食事と返済
  if (st.cash < SD.mealCost(st, CFG.MEALS.find(m => m.id === ui.meal))) ui.meal = st.cash >= SD.mealCost(st, CFG.MEALS[1]) ? 'teish' : 'none';
  const meals = CFG.MEALS.map(m => { const c = SD.mealCost(st, m); return `<button class="meal ${ui.meal === m.id ? 'on' : ''}" data-act="meal" data-id="${m.id}" ${st.cash < c ? 'disabled' : ''}>${esc(m.name)}<small>${c ? yen(c) : '0円'}・体力＋${CFG.REST + (SD.fx(st).rest || 0) + m.hp + (st.mods.rest || 0)}</small></button>`; }).join('');
  const mc = SD.mealCost(st, CFG.MEALS.find(m => m.id === ui.meal));
  const max = Math.max(0, Math.min(st.debt, st.cash - mc));
  if (ui.pay == null || ui.pay > max) ui.pay = max;
  $view.innerHTML = `${hud('ドヤ・三畳間')}${sceneHtml()}
    ${evHtml}${ledger}
    ${findHtml('「おまけだ」老人が差し出したもの')}
    ${shop}
    <h2>晩めし</h2><div class="meals">${meals}</div>
    <h2>帳場の窓口<small>寝る前に返す。残った残債に利息がつく</small></h2>
    <div class="box pay"><div style="display:flex;justify-content:space-between"><span>返す額</span><b id="payv" style="color:var(--bulb)">${yen(ui.pay)}</b></div>
      <input type="range" id="payr" min="0" max="${max}" step="100" value="${ui.pay}">
      <div class="q"><button class="btn small" data-act="payq" data-f="1">全部</button><button class="btn small" data-act="payq" data-f="0.5">半分</button><button class="btn small" data-act="payq" data-f="0">返さない</button></div>
      <div class="calc" id="calc"></div></div>
    <button class="btn main" data-act="sleep">寝る</button>
    ${charmsHtml()}
    <div class="foot"><button data-act="help">遊び方</button>　<button data-act="quit">タイトルへ</button></div>`;
  const rng = document.getElementById('payr');
  rng.addEventListener('input', () => { ui.pay = +rng.value; calc(); });
  calc();
}
function calc() {
  const el = document.getElementById('calc'); if (!el) return;
  document.getElementById('payv').textContent = yen(ui.pay);
  const after = st.debt - ui.pay;
  if (after <= 0) { el.innerHTML = '<div class="good">これで返し終わる。</div>'; return; }
  const late = ui.pay <= 0 && st.late + 1 >= CFG.LATE_NIGHTS ? Math.round(after * CFG.LATE_FEE / 100) * 100 : 0;
  const intr = st.mods.noInterest ? 0 : Math.round((after + late) * SD.interestRate(st) * (st.mods.interestMul || 1) / 100) * 100;
  el.innerHTML = `<div><span>返したあとの残債</span><span>${yen(after)}</span></div>
    ${late ? `<div class="bad"><span>延滞金（${CFG.LATE_NIGHTS}晩つづけて返していない）</span><span>＋${yen(late)}</span></div>` : (ui.pay <= 0 && st.late > 0 ? `<div class="bad" style="font-size:12px">あと${CFG.LATE_NIGHTS - st.late - 1}晩返さないと延滞金</div>` : '')}
    <div><span>今夜の利息</span><span class="bad">＋${yen(intr)}</span></div>
    <div><span>あしたの朝の残債</span><b>${yen(after + late + intr)}</b></div>`;
}

function renderEnd() {
  const e = SD.ENDS[st.end.type];
  sceneKind = st.end.type === 'clear' ? 'day' : 'night';
  const s = st.stats;
  $view.innerHTML = `<div class="title"><div class="big" style="color:${e.win ? 'var(--bulb)' : 'var(--red2)'}">${e.title}</div></div>
    ${sceneHtml()}
    <p style="margin:10px 2px">${esc(e.text)}</p>
    <div class="box"><dl class="kv">
      <dt>${e.win ? '返し終えた日' : '終わった日'}</dt><dd>${st.end.day}日目</dd>
      ${e.win ? '' : `<dt>残った残債</dt><dd class="bad">${yen(st.debt)}</dd>`}
      <dt>稼いだ額</dt><dd>${yen(s.earned)}</dd><dt>返した額</dt><dd>${yen(s.paid)}</dd>
      <dt>払った利息</dt><dd>${yen(s.interest)}</dd>${s.late ? `<dt>延滞金</dt><dd>${yen(s.late)}</dd>` : ''}
      <dt>得意</dt><dd>${st.traits.map(id => esc(SD.trait(id).name)).join('・') || 'なし'}</dd>
      <dt>お守り</dt><dd>${st.charms.length}個</dd></dl></div>
    <button class="btn main" data-act="again">もう一度、目を覚ます</button>
    <button class="btn" data-act="share">結果をシェア</button>
    <button class="btn" data-act="title">タイトルへ</button>`;
}

/* ===== 操作 ===== */
function after() { saveRun(); render(); }
function finishRun() {
  rec.plays++;
  if (st.end.type === 'clear') { rec.clears++; if (!rec.bestDay || st.end.day < rec.bestDay) rec.bestDay = st.end.day; }
  else if (rec.bestLeft == null || st.debt < rec.bestLeft) rec.bestLeft = st.debt;
  CG.ls.setJSON(KEY_REC, rec);
  CG.ls.del(KEY_RUN);
}
function getCharm(id, done) {
  if (st.charms.length < CFG.CHARM_MAX) return done(null);
  askDrop(id, drop => done(drop));
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === 'new') {
    if (loadRun() && !confirm('続きのランがあります。新しく始めると、続きは消えます。よろしいですか？')) return;
    CG.ls.del(KEY_RUN); st = null; ui = { meal: 'teish', pay: null, sel: [] }; renderIntro(); window.scrollTo(0, 0); }
  else if (a === 'cont') { st = loadRun(); ui.pay = null; render(); }
  else if (a === 'help') showHelp();
  else if (a === 'hist') showHistory();
  else if (a === 'charms') showCharms();
  else if (a === 'toTrait') { st = SD.newRun(); ui.sel = []; render(); window.scrollTo(0, 0); }
  else if (a === 'trait') {
    const id = b.dataset.id;
    if (ui.sel.includes(id)) ui.sel = ui.sel.filter(x => x !== id);
    else if (ui.sel.length < CFG.TRAIT_MAX) ui.sel.push(id);
    else CG.toast(`得意は${CFG.TRAIT_MAX}つまで`);
    renderTrait();
  }
  else if (a === 'startRun') { SD.chooseTraits(st, ui.sel); saveRun(); door('一日目の朝', render); }
  else if (a === 'work' || a === 'ot') {
    const o = st.offers[+b.dataset.i], p = SD.preview(st, o, a === 'ot');
    if (p.hp >= st.hp && !confirm('この仕事をすると、体力が尽きて倒れます。それでもやりますか？')) return;
    SD.work(st, +b.dataset.i);
    if (st.end) { finishRun(); door('……', render); return; }
    after(); window.scrollTo(0, 0);
  }
  else if (a === 'take') {
    const id = b.dataset.id;
    if (!id) { SD.takeFind(st, null); return after(); }
    getCharm(id, drop => { if (st.charms.length >= CFG.CHARM_MAX && drop == null) return; SD.takeFind(st, id, drop); after(); });
  }
  else if (a === 'toNight') { SD.toNight(st); saveRun(); ui.pay = null; ui.meal = st.hp < SD.hpMax(st) * 0.6 ? 'sento' : 'teish'; door('鉄の扉の向こうへ', render); }
  else if (a === 'buy') {
    const s = st.shop[+b.dataset.i];
    getCharm(s.id, drop => { if (SD.buy(st, +b.dataset.i, drop)) after(); });
  }
  else if (a === 'meal') { ui.meal = b.dataset.id; renderNight(); }
  else if (a === 'payq') {
    const r = document.getElementById('payr'); const max = +r.max;
    ui.pay = Math.floor(max * +b.dataset.f / 100) * 100; if (+b.dataset.f === 1) ui.pay = max;
    r.value = ui.pay; calc();
  }
  else if (a === 'sleep') {
    const canPay = st.cash - SD.mealCost(st, CFG.MEALS.find(m => m.id === ui.meal)) > 0;
    if (ui.pay <= 0 && canPay && !confirm('今夜は返さずに寝ますか？（残債に利息がつきます）')) return;
    SD.sleep(st, { meal: ui.meal, pay: ui.pay });
    ui.pay = null;
    if (st.end) { finishRun(); door(st.end.type === 'clear' ? '鍵の回る音がした' : '……', render); return; }
    saveRun();
    door(`${st.day}日目の朝`, render);
  }
  else if (a === 'quit') { if (confirm('タイトルにもどります（続きから再開できます）')) { saveRun(); st = null; render(); } }
  else if (a === 'again') { st = null; ui = { meal: 'teish', pay: null, sel: [] }; renderIntro(); window.scrollTo(0, 0); }
  else if (a === 'title') { st = null; render(); }
  else if (a === 'share') {
    const msg = st.end.type === 'clear'
      ? `残債を${st.end.day}日目に返し終えて、地下の扉が開いた。`
      : `${st.end.day}日目、残債${yen(st.debt)}を残して「${SD.ENDS[st.end.type].title}」。扉はまだ開かない。`;
    CG.share.open({ msg, tags: ['残債ローグライク'] });
  }
});

render();
})();

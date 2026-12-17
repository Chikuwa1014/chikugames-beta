/* 画面の通しテスト（jsdom）。ボタンを押して最後まで遊び、エラーが出ないことを確かめる。
   使い方：node dev/ui-test.cjs <chikugames-beta の場所> [回数]
   jsdom は別の場所に入れておく（例：/tmp/jsd で npm install jsdom@24 → NODE_PATH=/tmp/jsd/node_modules）。
   canvas は描けないので、何でも受け付けるにせものの 2D に差しかえる（絵の見た目は確かめられない）。 */
'use strict';
const path = require('path');
const fs = require('fs');
const { JSDOM, ResourceLoader, VirtualConsole } = require('jsdom');

const BETA = path.resolve(process.argv[2] || '.');
const RUNS = +process.argv[3] || 20;
const GAME = path.resolve(__dirname, '..');

class Loader extends ResourceLoader {
  fetch(url, opt) {
    if (!url.startsWith('http://localhost/')) return Promise.resolve(Buffer.from(''));   // Google Fonts などは読まない
    let p = decodeURIComponent(new URL(url).pathname);
    if (p.includes('/common/')) p = path.join(BETA, 'common', p.split('/common/')[1]);
    else p = path.join(GAME, p.split('/shakkin-duet/')[1] || '');
    return Promise.resolve(fs.readFileSync(p));
  }
}

function fakeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'createRadialGradient' || k === 'createLinearGradient') ? () => grad : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
}

async function once(seed) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e && (e.stack || e.message) || e)));
  vc.on('error', e => errors.push('console.error ' + e));
  const html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8');
  let rs = seed * 9301 + 49297;
  const R = () => ((rs = (rs * 9301 + 49297) % 233280) / 233280);
  const dom = new JSDOM(html, {
    url: 'http://localhost/shakkin-duet/index.html', runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.HTMLCanvasElement.prototype.getContext = () => fakeCtx();
      w.confirm = () => true;
      const st = w.setTimeout.bind(w);
      w.setTimeout = (f, ms) => st(f, 0);
      w.scrollTo = () => {};
      w.addEventListener('error', e => errors.push('window ' + (e.error && e.error.stack || e.message)));
      w.Math.random = R;
    },
  });
  const w = dom.window, d = w.document;
  await new Promise(r => w.addEventListener('load', r));
  const tick = () => new Promise(r => setTimeout(r, 2));
  const click = el => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const q = s => d.querySelector(s);
  const qa = s => [...d.querySelectorAll(s)].filter(b => !b.disabled);

  if (seed % 4 === 1) w.SD.CFG.START_DEBT = 60000;      // 4回に1回は残債を小さくして、クリアの画面まで通す
  if (!q('[data-act=new]')) errors.push('タイトルが出ない');
  click(q('[data-act=new]')); await tick();
  if (!q('.intercom')) errors.push('はじめの話が出ない');
  click(q('[data-act=toTrait]')); await tick();
  const traits = qa('[data-act=trait]');
  if (traits.length !== w.SD.TRAITS.length) errors.push('得意の数がちがう');
  [0, 1, 2].forEach(() => { if (R() < 0.5) click(traits[Math.floor(R() * traits.length)]); });
  click(q('[data-act=startRun]')); await tick(); await tick();
  let steps = 0, sawNight = 0, sawOt = 0, sawBuy = 0, sawFind = 0, sawModal = 0;
  while (steps++ < 400) {
    await tick();
    const SD = w.SD;
    if (q('.modal')) { sawModal++; const m = [...d.querySelectorAll('.modal [data-m]')]; click(m[Math.floor(R() * m.length)]); continue; }
    if (q('[data-act=again]')) break;
    const work = qa('[data-act=work]');
    if (work.length) {                                  // 昼：体力が足りる仕事を選ぶ（たまに無理をする）
      const ok = work.filter(b => !b.querySelector('.warn'));
      click((ok.length && R() < 0.95 ? ok : work)[Math.floor(R() * (ok.length && R() < 0.95 ? ok : work).length)] || work[0]);
      continue;
    }
    const take = qa('[data-act=take]');
    if (take.length) { sawFind++; click(take[Math.floor(R() * take.length)]); continue; }
    const ot = qa('[data-act=ot]').filter(b => !b.querySelector('.warn'));
    if (ot.length && R() < 0.4 && !w.__ot) { sawOt++; w.__ot = 1; click(ot[0]); continue; }
    if (q('[data-act=toNight]')) { w.__ot = 0; click(q('[data-act=toNight]')); await tick(); continue; }
    if (q('[data-act=sleep]')) {
      sawNight++;
      const buy = qa('[data-act=buy]');
      if (buy.length && R() < 0.5) { sawBuy++; click(buy[0]); continue; }
      const meals = qa('[data-act=meal]'); if (meals.length) click(meals[Math.floor(R() * meals.length)]);
      const pq = qa('[data-act=payq]'); click(pq[R() < 0.85 ? 0 : Math.floor(R() * pq.length)]);
      // 返す額が範囲の中かを確かめる
      const r = q('#payr'); if (+r.value > +r.max) errors.push('返す額が上限を超えた');
      click(q('[data-act=sleep]')); await tick();
      continue;
    }
    if (qa('[data-act=charms]').length && R() < 0.02) { click(q('[data-act=charms]')); continue; }
    errors.push('進めるボタンが無い：' + d.getElementById('view').textContent.slice(0, 80));
    break;
  }
  const ended = !!q('[data-act=again]');
  if (!ended) errors.push('終わりまで行かなかった');
  // 保存：記録が増えている・途中のランは消えている
  const rec = JSON.parse(w.localStorage.getItem('shakkin-duet-rec-v1') || '{}');
  if (rec.plays !== 1) errors.push('記録が保存されない');
  if (w.localStorage.getItem('shakkin-duet-run-v1')) errors.push('終わったランが残っている');
  // シェアの文面に #ちくわげーむず
  let shared = '';
  w.open = u => { shared = u; };
  w.navigator.share = undefined;
  click(q('[data-act=share]')); await tick();
  const txt = w.CG.share.text({ msg: 'x', tags: ['残債ローグライク'] });
  if (!txt.includes('#ちくわげーむず')) errors.push('シェアにタグが無い');
  const endType = w.document.querySelector('.big').textContent;
  w.close();
  return { errors, endType, sawNight, sawOt, sawBuy, sawFind, sawModal };
}

(async () => {
  const sum = { ends: {}, nights: 0, ot: 0, buy: 0, find: 0, modal: 0, bad: 0 };
  for (let i = 1; i <= RUNS; i++) {
    const r = await once(i);
    sum.ends[r.endType] = (sum.ends[r.endType] || 0) + 1;
    sum.nights += r.sawNight; sum.ot += r.sawOt; sum.buy += r.sawBuy; sum.find += r.sawFind; sum.modal += r.sawModal;
    if (r.errors.length) { sum.bad++; console.log(`#${i}`, r.errors.slice(0, 5)); }
  }
  console.log(JSON.stringify(sum));
  console.log(sum.bad ? 'NG' : 'OK');
  process.exit(sum.bad ? 1 : 0);
})();

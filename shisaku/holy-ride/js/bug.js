/* バグ報告：直前の出来事・エラー・コントローラーの様子を端末に残し、一時停止か「音・データ」から送る。
   記録と送信は共通部品 common/v1/debug.js（受け口は worker/index.js の DEBUG_GAMES）。ここは、何を残すかと、送る画面だけ。
   送れないとき（お試しのページなど）は、同じ内容を文字で写せるようにする */
(function () {
  const HR = window.HR, D = CG.debug, $ = id => document.getElementById(id), L = (a, b) => HR.L(a, b), g = () => HR.game, X = HR.bug = {};
  const KINDS = [['pad', '操作がきかない', 'Controls stop working'], ['stop', '止まる・重い', 'Freezes or slow'], ['look', '見た目がおかしい', 'Looks wrong'], ['play', '技・得点・動き', 'Tricks, score, physics'], ['snd', '音', 'Sound'], ['etc', 'そのほか', 'Other']];
  let kind = '', from = 'title', busy = false, msg = '', text = '', at0 = null, keys = [], errs = {}, fps = 60, T0 = performance.now();
  const sec = () => +((performance.now() - T0) / 1000).toFixed(1), n1 = v => Number.isFinite(v) ? +v.toFixed(1) : null;
  const now = () => { const G = g(), r = G && G.r; return Object.assign({ st: G && G.st, c: HR.course && HR.course.id, p: G && G.pid }, r ? { s: n1(r.s), u: n1(r.u), m: r.mode, v: n1(r.speed) } : {}); };
  D.init({ key: HR.KEY + '-debuglog', max: 120, snap: now });

  /** 出来事を 1 件残す（画面の切りかえ・転倒・つなぎ直しなど。毎フレームのものは入れない） */
  X.add = (ev, o) => { try { D.add(ev, o); } catch (e) { /* 記録できなくても遊べる */ } };
  /** 毎フレームの処理で起きたエラー。同じものは 1 回だけ残す（止めずに続ける） */
  X.error = (where, e) => { const k = where + String(e && e.message); if (errs[k]) { errs[k]++; return; } if (Object.keys(errs).length > 20) return; errs[k] = 1; console.error(e); X.add('error', { at: where, msg: String(e && e.message), stk: String(e && e.stack || '').slice(0, 600) }); };
  /** 毎フレーム：押したボタンの直近 40 回と、コマ数をおぼえておく（保存はせず、送るときだけ付ける） */
  X.frame = (p, dt) => { if (dt > 0) fps += (1 / dt - fps) * .02; if (!p.any) return; keys.push([sec(), Object.keys(p.pressed).join('+'), g().st]); if (keys.length > 40) keys.shift(); };

  const pads = () => CG.pad.all().map(q => ({ i: q.index, id: q.id, map: q.mapping, ts: Math.round(q.timestamp), use: q.index === CG.pad.state.index, on: q.buttons.map((b, i) => b.pressed ? i : -1).filter(i => i >= 0), ax: [...q.axes].map(n1) }));
  /** 報告に付けるもの（報告の画面を開いたときの様子） */
  const look = () => ({ now: now(), t: sec(), fps: Math.round(fps), dev: HR.input.device, lang: HR.lang, mobile: !!HR.mobile, focus: document.hasFocus(), easy: !!(g().r && g().r.easy), pads: pads(), keys: keys.slice(), errs: Object.assign({}, errs) });
  const note = () => { const k = KINDS.find(k => k[0] === kind); return (k ? '【' + k[1] + '】' : '') + $('bugT').value.trim(); };
  const plain = () => [`サイレント・ダウンヒル ${HR.VERSION} ${innerWidth}x${innerHeight}`, note(), navigator.userAgent, JSON.stringify(at0), ...D.log.slice(-25).map(e => JSON.stringify(e))].join('\n');

  function draw() {
    $('bugK').innerHTML = KINDS.map(k => `<button class="bt${k[0] === kind ? ' on' : ''}" type="button" data-bk="${k[0]}" aria-pressed="${k[0] === kind}">${L(k[1], k[2])}</button>`).join('');
    $('bugT').placeholder = L('どこで、何をしたら、どうなった？（書かなくても送れます）', 'Where, what you did, what happened (optional)');
    $('bugS').textContent = busy ? L('送っています', 'Sending') : L('送る', 'Send'); $('bugS').disabled = busy; $('bugM').innerHTML = msg; $('bugC').hidden = !text;
  }
  X.open = f => { from = f; at0 = look(); msg = text = ''; kind = ''; HR.ui.show('bug'); draw(); };
  X.close = () => { $('bugT').blur(); HR.ui.show(from); };
  async function send() {
    if (busy) return; if (!kind && !$('bugT').value.trim()) { msg = L('種類を選ぶか、ひとこと書いてください。', 'Pick a type or write a short note.'); draw(); return; }
    busy = true; msg = text = ''; draw(); const r = await D.send(note(), { look: at0 }); busy = false;
    if (r.ok) { msg = L('送りました。受付番号 ', 'Sent. Report number ') + `<b>${CG.esc(r.code)}</b>`; $('bugT').value = ''; kind = ''; }
    else { text = plain(); msg = L('ここからは送れませんでした。「内容を写す」を押して、開発者に貼り付けて送ってください。', 'Could not send from here. Press "Copy report" and paste it to the developer.'); }
    draw();
  }
  $('bugK').addEventListener('click', e => { const b = e.target.closest('[data-bk]'); if (b) { kind = kind === b.dataset.bk ? '' : b.dataset.bk; draw(); } });
  $('bugS').addEventListener('click', send); $('bugX').addEventListener('click', X.close);
  $('bugC').addEventListener('click', async () => { const ok = await CG.copy(text); msg = ok === false ? L('写せませんでした。', 'Could not copy.') : L('写しました。開発者に貼り付けて送ってください。', 'Copied. Paste it to the developer.'); draw(); });
  HR.onLang.push(() => { if (!$('bug').hidden) draw(); });
  for (const k of ['blur', 'focus']) addEventListener(k, () => X.add(k)); document.addEventListener('visibilitychange', () => X.add(document.hidden ? 'hidden' : 'visible'));
  addEventListener('gamepadconnected', e => X.add('pad+', { i: e.gamepad.index, id: e.gamepad.id })); addEventListener('gamepaddisconnected', e => X.add('pad-', { i: e.gamepad.index }));
})();

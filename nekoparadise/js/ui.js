/* ローポリ猫パラダイス — 画面の表示（にぼしの数・お知らせ・お祝い）と保存 */
(function () {
  const NP = window.NP, T = NP.T, $ = s => document.querySelector(s);
  const U = NP.ui = {};

  /* 保存：拾ったにぼしの番号の一覧。版の番号つき */
  U.load = function () {
    const d = CG.ls.getJSON(NP.SAVE_KEY, null);
    if (!d || typeof d !== 'object' || d.v !== NP.SAVE_VER || !Array.isArray(d.nibo)) return { status: d ? 'broken' : 'none', nibo: [] };
    return { status: 'ok', nibo: d.nibo.filter(i => Number.isInteger(i) && i >= 0 && i < T.NIBO_N).filter((i, k, a) => a.indexOf(i) === k) };
  };
  U.save = function () { CG.ls.setJSON(NP.SAVE_KEY, { v: NP.SAVE_VER, nibo: NP.game.got.slice(), saved: Date.now() }); };
  U.reset = function () { CG.ls.del(NP.SAVE_KEY); };

  U.count = function () { $('#niboN').textContent = NP.game.got.length; $('#niboT').textContent = T.NIBO_N; };
  U.notice = function (txt, cls) {
    const el = document.createElement('div'); el.className = 'note' + (cls ? ' ' + cls : ''); el.textContent = txt;
    const box = $('#notes'); box.appendChild(el); while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => el.remove(), 3600);
  };
  U.bump = function () { const b = $('#nibo'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); };
  U.celebrate = function () { $('#cele').hidden = false; };
  U.sitLabel = function () { $('#bAct').textContent = NP.game.p.sit ? '立つ' : '座る'; };
})();

/* ローポリ猫パラダイス — 画面の表示（にぼしの数・お知らせ・お祝い）と保存 */
(function () {
  const NP = window.NP, T = NP.T, $ = s => document.querySelector(s);
  const U = NP.ui = {};

  /* 保存：拾ったにぼしの番号の一覧と、仲よし・家族（fam。β0.2 までの保存には無い）。版の番号つき */
  U.load = function () {
    const d = CG.ls.getJSON(NP.SAVE_KEY, null);
    if (!d || typeof d !== 'object' || d.v !== NP.SAVE_VER || !Array.isArray(d.nibo)) return { status: d ? 'broken' : 'none', nibo: [], fam: NP.family.clean(null) };
    return { status: 'ok', fam: NP.family.clean(d.fam), nibo: d.nibo.filter(i => Number.isInteger(i) && i >= 0 && i < T.NIBO_N).filter((i, k, a) => a.indexOf(i) === k) };
  };
  U.save = function () { CG.ls.setJSON(NP.SAVE_KEY, { v: NP.SAVE_VER, nibo: NP.game.got.slice(), fam: NP.family.dump(), saved: Date.now() }); };
  U.reset = function () { CG.ls.del(NP.SAVE_KEY); };

  U.count = function () { $('#niboN').textContent = NP.game.got.length; $('#niboT').textContent = T.NIBO_N; };
  U.notice = function (txt, cls) {
    const el = document.createElement('div'); el.className = 'note' + (cls ? ' ' + cls : ''); el.textContent = txt;
    const box = $('#notes'); box.appendChild(el); while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => el.remove(), 3600);
  };
  U.bump = function () { const b = $('#nibo'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); };
  U.celebrate = function () { $('#cele').hidden = false; };
  U.sitLabel = function () { const t = NP.game.p.sit ? '立つ' : NP.family.label() || '座る', b = $('#bAct'); if (b.textContent !== t) { b.textContent = t; b.classList.toggle('love', !!NP.family.label()); } };

  /* ---------- なかよし・家族 ---------- */
  const F = NP.family, C = NP.COATS, HEART = v => '♥'.repeat(v) + '♡'.repeat(3 - v);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const dot = s => { const e = el('i', 'dot'); e.style.background = 'linear-gradient(135deg,' + C[s][1] + ' 55%,' + C[s][2] + ' 55%)'; return e; };
  U.famCount = function () { $('#famN').textContent = F.count(); };
  /* 近くの猫の上に出す札（名前・ハート・できること）。毎フレーム。ときどき自動で保存する */
  let saveT = 0; const _v = new BABYLON.Vector3();
  U.tick = function (dt) {
    saveT += dt; if (saveT > 20 && F.count()) { saveT = 0; U.save(); }
    const n = F.near, tag = $('#tag'); tag.hidden = !n; if (!n) return;
    const e = NP.world.engine, cam = NP.world.camera, cv = $('#cv'); _v.set(n.x, n.y + (n.k ? 0.5 * n.k.s + 0.12 : 0.58), n.z);
    const q = BABYLON.Vector3.Project(_v, BABYLON.Matrix.IdentityReadOnly, NP.world.scene.getTransformMatrix(), cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight())), k = cv.clientWidth / e.getRenderWidth();
    tag.style.transform = 'translate(-50%,-100%) translate(' + Math.max(90, Math.min(innerWidth - 90, q.x * k)).toFixed(1) + 'px,' + Math.max(84, q.y * k).toFixed(1) + 'px)';
    const st = n.k ? '' : F.mateState(n.c.skin), key = NP.isTouch() ? '' : 'E：';
    const t = n.k ? n.k.d.n + '|' + (F.isKid(n.k) ? '子猫' : 'おとな') + '|' + key + 'なでる'
      : n.c.n + '|' + HEART(F.love[n.c.skin] || 0) + '|' + (st === 'ready' ? key + '家族になる' : (st === 'rest' ? '子育て中 ' : '') + key + 'すりすり');
    if (tag.dataset.t !== t) { tag.dataset.t = t; const a = t.split('|'); tag.textContent = ''; tag.append(el('b', '', a[0]), el('span', 'ht', a[1]), el('small', '', a[2])); }
  };
  U.family = function (type, d) {
    if (type === 'love') U.notice(d.c.n + ' と少し仲よくなった ' + HEART(d.v));
    else if (type === 'friend') U.notice(d.c.n + ' と仲よしになった！ もう一度さわると家族になれるよ');
    else if (type === 'rested') U.notice(d.c.n + ' の子育てが ひと休みしたよ');
    else if (type === 'full') U.notice('家族がいっぱい（' + F.MAX + 'ひき）。おとなの子を「かぞく」から旅に出せるよ');
    else if (type === 'grown') U.notice(d.n + ' が おとなになった！ 島でくらすよ');
    else if (type === 'off') U.notice(d.n + ' は旅に出た。いってらっしゃい！');
    else if (type === 'fade') { U.fade(true); return; }
    else if (type === 'birth') { NP.menu = true; $('#tag').hidden = true; $('#notes').textContent = ''; setTimeout(() => { NP.birth.start(d); U.fade(false); }, 250); }
    U.famCount(); U.save();
  };
  U.fade = on => $('#fade').classList.toggle('on', on);
  /* 生まれる場面のことば（大きい字と小さい字）。空なら消す */
  U.caption = function (a, b) { const c = $('#cap'); c.classList.remove('in'); if (!a) { c.textContent = ''; return; } c.textContent = ''; c.append(el('b', '', a), el('span', '', b)); void c.offsetWidth; c.classList.add('in'); };
  U.birthCard = function (d) {
    $('#birthH').textContent = '子猫が ' + d.kids.length + 'ひき うまれた！';
    const b = $('#birthL'); b.textContent = ''; d.kids.forEach(k => { const c = el('div', 'kid'); c.append(dot(k.d.skin), el('b', '', k.d.n), el('small', '', C[k.d.skin][0])); b.appendChild(c); });
    $('#birth').hidden = false; document.body.classList.add('born');
  };
  U.birthOk = function () { $('#birth').hidden = true; U.fade(true); setTimeout(() => { document.body.classList.remove('born'); NP.birth.end(); U.fade(false); }, 750); };
  /* 家族の一覧（開いている間は止まる） */
  U.famOpen = function () {
    if (!NP.started || NP.menu || F.act) return;
    NP.menu = true; $('#fam').hidden = false; $('#tag').hidden = true; U.famDraw();
  };
  U.famClose = function () { $('#fam').hidden = true; NP.menu = false; };
  U.famDraw = function () {
    const a = $('#famK'), b = $('#famF'); a.textContent = b.textContent = ''; $('#famH').textContent = 'かぞく ' + F.count() + '/' + F.MAX;
    if (!F.count()) a.appendChild(el('p', 'none', 'まだ子猫はいません。島の猫に3回すりすりして仲よくなり、もう一度さわると家族になれます。'));
    F.kids.forEach(k => {
      const r = el('div', 'row'), kid = F.isKid(k), pa = NP.level.cats.find(c => c.skin === k.d.pa), t = el('div', 'tx');
      t.append(el('b', '', k.d.n), el('small', '', C[k.d.skin][0] + '・' + (pa ? pa.n + 'との子' : '') + '・' + (kid ? '子猫' : 'おとな')));
      if (kid) { const g = el('span', 'bar'), i = el('i'); i.style.width = Math.round(k.d.age / F.GROW * 100) + '%'; g.appendChild(i); t.appendChild(g); }
      r.append(dot(k.d.skin), t);
      if (!kid) { const s = el('button', 'mini', '旅に出す'); let armed = false; s.onclick = () => { if (!armed) { armed = true; s.textContent = '本当に？'; s.classList.add('arm'); return; } F.sendOff(k.d.id); U.famDraw(); }; r.appendChild(s); }
      a.appendChild(r);
    });
    NP.level.cats.forEach(c => { const r = el('div', 'row'), t = el('div', 'tx'), v = F.love[c.skin] || 0; t.append(el('b', '', c.n), el('small', '', C[c.skin][0] + '・' + c.at)); r.append(dot(c.skin), t, el('span', 'ht', HEART(v))); if (F.rest[c.skin] > 0) t.appendChild(el('small', '', '子育て中')); b.appendChild(r); });
  };
})();

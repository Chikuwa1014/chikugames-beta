/* アフレコ：台本を1行ずつ録音して IndexedDB に残し、zip で書き出す（開発用ページ。どこからもリンクしない） */
(function () {
  const $ = (i) => document.getElementById(i);
  const L = window.LINES;
  const idx = new Map(L.map((l, i) => [l.id, i]));
  let cur = 0, rec = null, stream = null, ctx = null, raf = 0, playing = null;
  const have = new Map(); // id -> {blob, mime}

  // ---- IndexedDB ----
  let db;
  function openDB() {
    return new Promise((ok, ng) => {
      const r = indexedDB.open('afureko-v1', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('rec');
      r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error);
    });
  }
  const tx = (m) => db.transaction('rec', m).objectStore('rec');
  const put = (k, v) => new Promise((ok, ng) => { const r = tx('readwrite').put(v, k); r.onsuccess = ok; r.onerror = () => ng(r.error); });
  const del = (k) => new Promise((ok, ng) => { const r = tx('readwrite').delete(k); r.onsuccess = ok; r.onerror = () => ng(r.error); });
  const all = () => new Promise((ok, ng) => {
    const out = [], r = tx('readonly').openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue(); } else ok(out); };
    r.onerror = () => ng(r.error);
  });

  // ---- 対象の行 ----
  function visible() {
    const w = $('who').value, inner = $('inner').checked;
    return L.filter((l) => (w === 'all' || l.who === w) && (inner || !l.inner));
  }
  const ext = (m) => /mp4|aac/.test(m) ? 'm4a' : /ogg/.test(m) ? 'ogg' : /wav/.test(m) ? 'wav' : 'webm';
  function msg(t) { $('msg').textContent = t || ''; }

  function render() {
    const l = L[cur], v = visible();
    $('scene').textContent = (l.mode === 'g' ? 'がたすモード' : '珍光モード') + ' ／ ' + l.scene + '：' + l.sdesc + ' ／ ' + l.id;
    const p = L[cur - 1];
    $('prev').textContent = p && p.scene === l.scene && p.mode === l.mode ? '前の行　【' + p.who + '】 ' + p.text : '';
    const w2 = $('who2'); w2.textContent = '【' + l.who + '】'; w2.className = 'who ' + (l.who === 'がたす' ? 'g' : 'c');
    const ln = $('line'); ln.textContent = l.text; ln.className = 'line' + (l.inner ? ' inner' : '');
    const h = have.has(l.id);
    $('play').disabled = !h; $('del').disabled = !h; $('one').disabled = !h;
    $('prog').textContent = '録音ずみ ' + v.filter((x) => have.has(x.id)).length + ' / ' + v.length + '行';
    // 一覧
    let html = '', last = '';
    v.forEach((x) => {
      const k = x.mode + x.scene;
      if (k !== last) { html += '<h3>' + (x.mode === 'g' ? 'がたす' : '珍光') + 'モード・' + x.scene + '：' + x.sdesc + '</h3>'; last = k; }
      html += '<div class="item' + (x.id === l.id ? ' cur' : '') + '" data-id="' + x.id + '"><span class="mk">' + (have.has(x.id) ? '✔' : '・') + '</span><span class="t">【' + x.who + '】' + x.text.replace(/</g, '&lt;') + '</span></div>';
    });
    $('list').innerHTML = html;
    const c = $('list').querySelector('.cur'); if (c) c.scrollIntoView({ block: 'nearest' });
  }

  function go(d) {
    const v = visible(); if (!v.length) return;
    let i = v.findIndex((x) => x.id === L[cur].id);
    if (i < 0) { i = d > 0 ? -1 : v.length; }
    i = Math.max(0, Math.min(v.length - 1, i + d));
    cur = idx.get(v[i].id); stopPlay(); render();
  }

  // ---- 録音 ----
  async function start() {
    msg('');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) { msg('マイクを使えません（許可してください）：' + e.message); return; }
    const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
    const mt = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    const chunks = [], id = L[cur].id;
    rec = new MediaRecorder(stream, mt ? { mimeType: mt } : {});
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); cancelAnimationFrame(raf); $('lv').style.width = '0';
      if (ctx) { ctx.close(); ctx = null; }
      const mime = rec.mimeType || mt || 'audio/webm', blob = new Blob(chunks, { type: mime });
      rec = null; $('rec').classList.remove('on'); $('rec').textContent = '● 録音';
      if (blob.size < 800) { msg('短すぎて録れませんでした。もう一度どうぞ。'); return; }
      have.set(id, { blob, mime }); await put(id, { blob, mime, ts: Date.now() });
      msg('録りました：' + id);
      if ($('auto').checked) go(1); else render();
    };
    // メーター
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    (function tick() { an.getByteTimeDomainData(buf); let m = 0; for (const b of buf) m = Math.max(m, Math.abs(b - 128)); $('lv').style.width = Math.min(100, m / 128 * 140) + '%'; raf = requestAnimationFrame(tick); })();
    rec.start(); $('rec').classList.add('on'); $('rec').textContent = '■ とめる';
  }
  function toggle() { if (rec) rec.stop(); else start(); }

  function stopPlay() { if (playing) { playing.pause(); URL.revokeObjectURL(playing.src); playing = null; } }
  function play() {
    const h = have.get(L[cur].id); if (!h) return; stopPlay();
    playing = new Audio(URL.createObjectURL(h.blob)); playing.play().catch((e) => msg('再生できません：' + e.message));
  }

  // ---- 書き出し（zip・無圧縮）----
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(files) { // files: [{name, data:Uint8Array}]
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const u32 = (n) => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255], u16 = (n) => [n & 255, n >>> 8 & 255];
    for (const f of files) {
      const nm = enc.encode(f.name), c = crc(f.data), sz = f.data.length;
      const head = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(sz), ...u32(sz), ...u16(nm.length), ...u16(0)]);
      parts.push(head, nm, f.data);
      cen.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(sz), ...u32(sz), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nm);
      off += head.length + nm.length + sz;
    }
    let cl = 0; cen.forEach((p) => cl += p.length);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cl), ...u32(off), 0, 0]);
    return new Blob([...parts, ...cen, end], { type: 'application/zip' });
  }
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  async function exportZip() {
    const ids = [...have.keys()].sort(); if (!ids.length) { msg('まだ録音がありません'); return; }
    const files = [];
    for (const id of ids) { const h = have.get(id); files.push({ name: id + '.' + ext(h.mime), data: new Uint8Array(await h.blob.arrayBuffer()) }); }
    const meta = ids.map((id) => { const l = L[idx.get(id)]; return { id, who: l.who, text: l.text }; });
    files.push({ name: 'meta.json', data: new TextEncoder().encode(JSON.stringify(meta, null, 1)) });
    save(makeZip(files), 'afureko-' + new Date().toISOString().slice(0, 10) + '.zip');
    msg(ids.length + ' 行ぶんの zip を保存しました');
  }

  // ---- つなぐ ----
  $('rec').onclick = toggle; $('play').onclick = play;
  $('del').onclick = async () => { const id = L[cur].id; have.delete(id); await del(id); msg('消しました：' + id); render(); };
  $('prevb').onclick = () => go(-1); $('nextb').onclick = () => go(1);
  $('zip').onclick = exportZip;
  $('one').onclick = () => { const id = L[cur].id, h = have.get(id); if (h) save(h.blob, id + '.' + ext(h.mime)); };
  $('who').onchange = $('inner').onchange = () => { const v = visible(); if (v.length && !v.some((x) => x.id === L[cur].id)) cur = idx.get(v[0].id); render(); };
  $('list').onclick = (e) => { const it = e.target.closest('.item'); if (it) { cur = idx.get(it.dataset.id); stopPlay(); render(); } };
  document.addEventListener('keydown', (e) => {
    if (/SELECT|INPUT/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'p') play();
  });

  openDB().then(async (d) => {
    db = d; for (const [k, v] of await all()) if (idx.has(k)) have.set(k, v);
    const first = L.find((l) => !have.has(l.id)); if (first) cur = idx.get(first.id);
    render();
  }).catch((e) => { msg('保存の準備に失敗しました：' + e.message); render(); });
})();

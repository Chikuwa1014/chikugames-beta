/* 走りのPVを動画（MP4）にして保存する。
   画面の録画ではなく、1コマずつ（毎秒24コマ）描いて動画に書き出すので、遅い端末でもコマが落ちない。
   絵は WebCodecs の VideoEncoder、音は用意した AAC（assets/*.aac）をそのまま入れる。サーバーへは何も送らない。 */
(function () {
  const AD = window.AD, FPS = 24, LEN = 120, RATIO = 2.39, FINE = 1.5, PRIME = 1024;   // FINE：この倍率で大きく描いてから縮める（輪郭がなめらかになる）、PRIME：AAC の頭にある無音のサンプル数
  const S = AD.save = { busy: false };
  const AAC = { song: 'assets/akebono_highway.aac', inst: 'assets/akebono_highway_inst.aac' };

  /* ---------- MP4 の箱 ---------- */
  const u8 = (...a) => a, u16 = (...a) => a.flatMap(v => [v >> 8 & 255, v & 255]), u32 = (...a) => a.flatMap(v => [v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255]), str = s => [...s].map(c => c.charCodeAt(0)), zero = n => new Array(n).fill(0);
  const cat = list => { let n = 0; for (const p of list) n += p.length; const o = new Uint8Array(n); n = 0; for (const p of list) { o.set(p, n); n += p.length; } return o; };
  const box = (type, ...parts) => { const b = cat(parts); return cat([u32(b.length + 8), str(type), b]); };
  const full = (type, ver, flags, ...parts) => box(type, u32(ver << 24 | flags), ...parts);
  const table = list => { const o = new Uint8Array(list.length * 4), d = new DataView(o.buffer); list.forEach((v, i) => d.setUint32(i * 4, v)); return o; };
  const runs = list => { const r = []; for (const v of list) { const l = r[r.length - 1]; if (l && l[1] === v) l[0]++; else r.push([1, v]); } return r; };
  const MATRIX = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000);

  /* v = { w, h, codec, desc, color, list:[{ data, key, ts }] }、a = { rate, ch, conf, list:[Uint8Array] } または null */
  S.mux = function (v, a) {
    const TS = FPS * 512, sec = v.list.length / FPS, ms = Math.round(sec * 1000);
    /* 1秒ずつ、絵と音を交互にならべる */
    const tracks = [{ size: v.list.map(s => s.data.length), per: FPS, data: v.list.map(s => s.data) }]; if (a) tracks.push({ size: a.list.map(s => s.length), per: a.rate / 1024, data: a.list });
    const parts = [], rel = tracks.map(() => []), stsc = tracks.map(() => []); let pos = 0;
    for (let c = 0; c < Math.ceil(sec) + 1; c++) tracks.forEach((t, k) => { const from = Math.round(c * t.per), to = Math.min(t.data.length, Math.round((c + 1) * t.per)); if (from >= to) return; rel[k].push(pos); const last = stsc[k][stsc[k].length - 1]; if (!last || last[1] !== to - from) stsc[k].push([rel[k].length, to - from, 1]); for (let i = from; i < to; i++) { parts.push(t.data[i]); pos += t.size[i]; } });
    const c4 = v.codec.slice(0, 4), entry = () => {
      const colr = v.color && v.color.primaries ? box('colr', str('nclx'), u16({ bt709: 1, bt470bg: 5, smpte170m: 6 }[v.color.primaries] || 1, { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }[v.color.transfer] || 1, { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }[v.color.matrix] ?? 1), [v.color.fullRange ? 128 : 0]) : [];
      const conf = c4 === 'avc1' ? box('avcC', v.desc) : full('vpcC', 1, 0, u8(0, 40, 0x82, 1, 1, 1), u16(0));
      return box(c4, zero(6), u16(1), zero(16), u16(v.w, v.h), u32(0x480000, 0x480000, 0), u16(1), zero(32), u16(24, 0xffff), conf, colr);
    };
    const esds = () => { const d = (tag, ...p) => { const b = cat(p); return cat([[tag, b.length], b]); }; return full('esds', 0, 0, d(3, u16(2), [0], d(4, [0x40, 0x15], [0, 0, 0], u32(192000, 160000), d(5, a.conf)), d(6, [2]))); };
    const trak = (k, base) => {
      const vid = k === 0, t = tracks[k], scale = vid ? TS : a.rate, dur = vid ? t.size.length * 512 : t.size.length * 1024;
      const cts = vid ? v.list.map((s, i) => Math.round(s.ts / 1e6 * TS) - i * 512) : [], keys = vid ? v.list.flatMap((s, i) => s.key ? [i + 1] : []) : [], off = runs(cts);
      const stbl = box('stbl',
        full('stsd', 0, 0, u32(1), vid ? entry() : box('mp4a', zero(6), u16(1), zero(8), u16(a.ch, 16, 0, 0), u32(a.rate * 65536), esds())),
        full('stts', 0, 0, u32(1, t.size.length, vid ? 512 : 1024)),
        cts.some(x => x) ? full('ctts', 1, 0, u32(off.length), table(off.flat())) : [],
        vid ? full('stss', 0, 0, u32(keys.length), table(keys)) : [],
        full('stsc', 0, 0, u32(stsc[k].length), table(stsc[k].flat())),
        full('stsz', 0, 0, u32(0, t.size.length), table(t.size)),
        full('stco', 0, 0, u32(rel[k].length), table(rel[k].map(x => x + base))));
      return box('trak',
        full('tkhd', 0, 3, u32(0, 0, k + 1, 0, ms), zero(8), u16(0, 0, vid ? 0 : 256, 0), MATRIX, u32(vid ? v.w * 65536 : 0, vid ? v.h * 65536 : 0)),
        box('edts', full('elst', 0, 0, u32(1, ms, vid ? 0 : PRIME, 65536))),
        box('mdia', full('mdhd', 0, 0, u32(0, 0, scale, dur), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), str(vid ? 'vide' : 'soun'), zero(13)),
          box('minf', vid ? full('vmhd', 0, 1, zero(8)) : full('smhd', 0, 0, zero(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl)));
    };
    const ftyp = box('ftyp', str('isom'), u32(512), str(c4 === 'avc1' ? 'isomiso2avc1mp41' : 'isomiso2mp41'));
    const moov = base => box('moov', full('mvhd', 0, 0, u32(0, 0, 1000, ms, 65536), u16(256, 0), zero(8), MATRIX, zero(24), u32(tracks.length + 1)), ...tracks.map((_, k) => trak(k, base)));
    const head = ftyp.length + moov(0).length + 8;
    return new Blob([ftyp, moov(head), cat([u32(pos + 8), str('mdat')]), ...parts], { type: 'video/mp4' });
  };
  /* ADTS の AAC を1コマずつに分ける */
  S.adts = function (b, sec) {
    const list = [], idx = b[2] >> 2 & 15, ch = (b[2] & 1) << 2 | b[3] >> 6, type = (b[2] >> 6) + 1, rate = [96000, 88200, 64000, 48000, 44100, 32000][idx];
    for (let p = 0; p + 7 < b.length && list.length < Math.ceil((sec * rate + PRIME) / 1024);) { const n = (b[p + 3] & 3) << 11 | b[p + 4] << 3 | b[p + 5] >> 5; if (b[p] !== 255 || n < 8) break; list.push(b.subarray(p + (b[p + 1] & 1 ? 7 : 9), p + n)); p += n; }
    return { rate, ch, conf: [type << 3 | idx >> 1, (idx & 1) << 7 | ch << 3], list };
  };

  /* ---------- 題字と黒帯 ---------- */
  const FONT = 'Inter,"Helvetica Neue","Hiragino Sans","Noto Sans JP",sans-serif';
  function text(c, s, x, y, size, gap) {
    c.font = `300 ${size}px ${FONT}`; const w = [...s].map(k => c.measureText(k).width + size * gap); let p = x - (w.reduce((a, b) => a + b, 0) - size * gap) / 2;
    [...s].forEach((k, i) => { c.fillText(k, p, y); p += w[i]; });
  }
  function compose(c, src, w, h, t) {
    const vh = src.height * w / src.width, top = (h - vh) / 2, f = AD.replay.fade(t); c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    if (t < AD.replay.END) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, top, w, vh); }
    if (f.black > 0) { c.globalAlpha = f.black; c.fillRect(0, 0, w, h); }
    c.fillStyle = '#edebe6'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = w * .012;
    if (f.open > 0) { c.globalAlpha = f.open; text(c, 'AKEBONO HIGHWAY', w / 2, h * .5 - w * .016, w * .03, .32); text(c, 'アケボノハイウェイ', w / 2, h * .5 + w * .022, w * .018, .55); }
    if (f.close > 0) { c.globalAlpha = f.close; text(c, 'AKEBONO HIGHWAY', w / 2, h * .5 + w * .12, w * .03, .32); }
    c.shadowColor = 'transparent'; c.shadowBlur = 0;
  }

  /* ---------- 書き出し ---------- */
  /* 使える形をさがす。H.264 がいちばん広く再生できる */
  async function config(w, h) {
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f', 'vp09.00.40.08']) {
      const c = { codec, width: w, height: h, framerate: FPS, bitrate: w > 1300 ? 9e6 : 5e6, latencyMode: 'quality' }; if (codec[0] === 'a') c.avc = { format: 'avc' };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch (_) { }
    }
    return null;
  }
  S.can = () => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';
  const breath = () => new Promise(r => { const m = new MessageChannel(); m.port1.onmessage = () => { m.port1.close(); r(); }; m.port2.postMessage(0); });
  S.cancel = () => { S.stop = true; };
  /* len：秒（試験で短くするとき用）。sound：'song'｜'inst'｜'off'。view：できていく絵を見せる canvas。とちゅうでやめたら null を返す */
  S.make = async function ({ sound, view, small, onProgress, len = LEN }) {
    if (S.busy) return null; S.busy = true; S.stop = false; let enc = null, lock = null, film = false;
    try {
      let w = small ? 1280 : 1920, h = w * 9 / 16; if (!S.can()) throw new Error('VideoEncoder がありません');
      let conf = await config(w, h); if (!conf && !small) { w = 1280; h = 720; conf = await config(w, h); } if (!conf) throw new Error('使える動画の形がありません');
      let audio = null; if (AAC[sound]) { const r = await fetch(AAC[sound]); if (!r.ok) throw new Error('曲を読みこめません'); audio = S.adts(new Uint8Array(await r.arrayBuffer()), len); }
      try { lock = await navigator.wakeLock.request('screen'); } catch (_) { }
      if (S.stop) return null;
      const out = { w, h, codec: conf.codec, list: [] }; let err = null;
      enc = new VideoEncoder({ error: e => { err = e; }, output: (k, m) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); out.list.push({ data: d, key: k.type === 'key', ts: k.timestamp }); const dc = m && m.decoderConfig; if (dc) { if (dc.description && !out.desc) { const q = dc.description; out.desc = new Uint8Array(ArrayBuffer.isView(q) ? q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength) : q.slice(0)); } out.color = dc.colorSpace || out.color; } } });
      enc.configure(conf); view.width = w; view.height = h; const c = view.getContext('2d', { alpha: false });
      if (!AD.playFilm(true)) throw new Error('走りの記録がありません'); film = true; AD.exportSize(w * FINE, Math.round(w / RATIO / 2) * 2 * FINE);
      const N = FPS * len, cv = AD.engine.getRenderingCanvas();
      for (let i = 0; i < N; i++) {
        const t = i / FPS; if (t < AD.replay.END) { AD.game.t = t - 1 / FPS; AD.frame(1 / FPS); }
        compose(c, cv, w, h, t);
        const f = new VideoFrame(view, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: i % (FPS * 2) === 0 }); f.close();
        onProgress && onProgress(i / N);
        do { await breath(); } while (enc.encodeQueueSize > 3 && !err && !S.stop && (await new Promise(r => setTimeout(r, 4)), true));
        if (err) throw err; if (S.stop) return null;
      }
      await enc.flush(); if (err) throw err; if (S.stop) return null;
      const blob = S.mux(out, audio); onProgress && onProgress(1); return blob;
    } finally {
      try { if (enc && enc.state !== 'closed') enc.close(); } catch (_) { }
      if (lock) lock.release().catch(() => { }); if (film) { AD.exportSize(0); AD.endFilm(); } S.busy = false;
    }
  };
})();

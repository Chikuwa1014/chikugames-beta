/* 音：伴奏とお手本の歌を同じ時刻に鳴らす。キーと速さは stretch.js で作り直した音に入れかえる。位置（pos）は、いつも元の曲の秒で数える */
(function () {
  const P = window.PLAYER = { key: 0, speed: 1, inst: 1, guide: .5, playing: false, dur: 0, ready: false, busy: false }, RATE = 32000; let ac = null, src = null, now = null, gi, gv, node = null, p0 = 0, t0 = 0, wk = null, job = 0, vers = '';
  const decode = async u => { const r = await fetch(u); if (!r.ok) throw new Error('音を読み込めません'); const d = await r.arrayBuffer(), o = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE); return new Promise((ok, ng) => o.decodeAudioData(d, ok, ng)); };
  P.load = async (dir, v) => { vers = v; const [a, b] = await Promise.all([decode(dir + '/inst.mp3?v=' + v), decode(dir + '/vocal.mp3?v=' + v)]); src = now = { i: a, v: b, key: 0, speed: 1 }; P.dur = Math.min(a.duration, b.duration); P.ready = true; };
  P.unlock = () => { if (!ac) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 古い Safari */ } ac = P.ac = new (window.AudioContext || window.webkitAudioContext)(); gi = ac.createGain(); gv = ac.createGain(); const c = ac.createDynamicsCompressor(); c.threshold.value = -6; c.ratio.value = 6; gi.connect(c); gv.connect(c); c.connect(ac.destination); P.apply(); } if (ac.state !== 'running') return ac.resume(); };
  P.apply = () => { if (!ac) return; const t = ac.currentTime; gi.gain.setTargetAtTime(P.inst * .85, t, .02); gv.gain.setTargetAtTime(P.guide * 1.1, t, .02); };
  /** 耳に届いている所の秒 */
  P.pos = () => { if (!P.playing) return p0; const lag = ac.outputLatency || ac.baseLatency || 0; return Math.max(0, Math.min(P.dur, p0 + Math.max(0, ac.currentTime - t0 - lag) * now.speed)); };
  const raw = () => P.playing ? Math.max(0, p0 + (ac.currentTime - t0) * now.speed) : p0;
  const stop = f => { if (!node) return; const o = node, t = ac.currentTime; node = null; o.g.gain.setTargetAtTime(0, t, f / 3); o.s.forEach(s => { s.onended = null; try { s.stop(t + f * 2); } catch (e) { /* もう止まっている */ } }); };
  const start = (at, f = .02) => { const g1 = ac.createGain(), g2 = ac.createGain(), g = ac.createGain(), t = ac.currentTime + .04, r = Math.pow(2, now.key / 12), k = r / now.speed; g.gain.value = 1; g1.connect(gi); g2.connect(gv); const mk = (b, d) => { const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = r; s.connect(d); s.start(t, at * k); return s; };
    const fake = { gain: { setTargetAtTime: (v, t, c) => { g1.gain.setTargetAtTime(v, t, c); g2.gain.setTargetAtTime(v, t, c); } } }; for (const q of [g1, g2]) { q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(1, t + f); } const s = [mk(now.i, g1), mk(now.v, g2)]; node = { s, g: fake }; p0 = at; t0 = t; P.playing = true; s[0].onended = () => { node = null; P.playing = false; p0 = 0; P.onend && P.onend(); }; };
  P.play = async () => { if (!P.ready || P.playing) return; await P.unlock(); if (P.playing) return; start(p0 >= P.dur - .2 ? 0 : p0); };
  P.pause = () => { if (!P.playing) return; const p = P.pos(); stop(.03); P.playing = false; p0 = p; };
  P.seek = p => { p = Math.max(0, Math.min(P.dur - .3, p)); if (P.playing) { stop(.03); start(p); } else p0 = p; };
  /** キー（半音）と速さを変える。できあがるまでは前の音のまま続ける */
  P.tune = (key, speed) => { P.key = key; P.speed = speed; const id = ++job; const use = n => { if (id !== job) return; P.busy = false; const p = raw(), on = P.playing; if (on) stop(.05); now = n; if (on) start(Math.min(p, P.dur - .1), .05); P.onbusy && P.onbusy(); }; if (!key && speed === 1) return use(src);
    P.busy = true; P.onbusy && P.onbusy(); const k = Math.pow(2, key / 12) / speed, run = (b) => new Promise((ok, ng) => { wk.on[++wk.n] = ok; wk.onerror = ng; wk.postMessage({ id: wk.n, k, chs: Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)) }); });
    if (wk) wk.terminate(); wk = new Worker('js/stretch.js?v=' + vers); wk.n = 0; wk.on = {}; wk.onmessage = e => { wk.on[e.data.id](e.data.chs); };
    const buf = q => { const b = ac.createBuffer(q.length, q[0].length, RATE); q.forEach((d, i) => b.copyToChannel ? b.copyToChannel(d, i) : b.getChannelData(i).set(d)); return b; };
    P.unlock(); (async () => { const i = buf(await run(src.i)), v = buf(await run(src.v)); use({ i, v, key, speed }); })().catch(() => { if (id !== job) return; P.busy = false; P.key = now.key; P.speed = now.speed; P.onbusy && P.onbusy(true); }); };
  addEventListener('pageshow', () => { if (ac && P.playing && ac.state !== 'running') ac.resume(); });
})();

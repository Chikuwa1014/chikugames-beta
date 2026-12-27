/* 音：効果音・声は Web Audio、BGM は 1 曲を 3 つ（夜・雪崩・夜明け）に分けた物を区間で入れかえる。
   どれも「伴奏」と「歌（_vo）」の 2 本を同じ時刻に鳴らし、歌だけの大きさを A.lyric(0〜1) で動かす */
(function () {
  const HR = window.HR, A = HR.audio = { vol: { bgm: .7, lyric: 1, se: .9, voice: 1 } }; let ac = null, buf = {}, out = {}, loops = {}, trk = {}, cur = null, lyr = .2, lp, now = null, vsrc = null;
  const SE = ['glide', 'carve', 'wind', 'pop', 'land', 'landbig', 'rail', 'railon', 'crash', 'grab', 'whoosh', 'tree', 'avalanche', 'crack', 'roar', 'zone', 'score', 'perfect', 'cheer', 'door'];
  const V = '?v=' + encodeURIComponent(HR.VERSION);
  A.unlock = () => { if (!ac) { const X = window.AudioContext || window.webkitAudioContext; if (!X) return; ac = A.ac = new X(); const mk = d => { const g = ac.createGain(); g.connect(d); return g; }; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(ac.destination); out.se = mk(comp); out.voice = mk(comp); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.connect(comp); out.bgm = mk(lp); out.amb = mk(lp); A.apply();
      track('run'); load(); } if (ac.state !== 'running') ac.resume(); };
  const dec = async u => { const r = await fetch(u + V); if (!r.ok) throw 0; const d = await r.arrayBuffer(); return new Promise((ok, ng) => ac.decodeAudioData(d, ok, ng)); };
  const track = n => trk[n] = trk[n] || Promise.all([dec('assets/bgm/' + n + '.mp3'), dec('assets/bgm/' + n + '_vo.mp3').catch(() => null)]).catch(() => { delete trk[n]; return null; });
  const load = async () => { await Promise.all([...SE.map(n => ['assets/se/' + n + '.mp3', n]), ...Object.keys(HR.LINES).map(n => ['assets/voice/' + n + '.mp3', n])].map(async ([u, n]) => { try { buf[n] = await dec(u); } catch (e) { /* 無くても遊べる */ } })); ['glide', 'wind', 'rail', 'avalanche'].forEach(n => { if (!buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.loop = true; if (n !== 'avalanche') { s.loopStart = .05; s.loopEnd = buf[n].duration - .05; } g.gain.value = 0; s.connect(g); g.connect(n === 'rail' ? out.se : out.amb); s.start(); loops[n] = { s, g }; }); };
  A.apply = () => { if (!ac) return; out.se.gain.value = A.vol.se; out.amb.gain.value = A.vol.se; out.voice.gain.value = A.vol.voice * 1.25; out.bgm.gain.value = A.vol.bgm * .62; A.lyric(lyr); };
  A.play = (n, v = 1, rate = 1, pan = 0) => { if (!ac || !buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out.se); } else g.connect(out.se); s.start(); };
  /** 声。前の声と重ねない（force なら止めて言う） */
  A.say = (id, force) => { if (!HR.LINES[id]) return 0; if (vsrc && !force) return 0; if (vsrc) { try { vsrc.stop(); } catch (e) { } vsrc = null; } const d = buf[id] ? buf[id].duration : 2; if (HR.ui) HR.ui.sub(id, d + .5); if (!ac || !buf[id]) return d; const s = ac.createBufferSource(); s.buffer = buf[id]; s.connect(out.voice); vsrc = s; s.onended = () => { if (vsrc === s) vsrc = null; }; s.start(); if (cur) { const t = ac.currentTime, f = (g, v) => { g.cancelScheduledValues(t); g.setTargetAtTime(v, t, .05); g.setTargetAtTime(1, t + d, .25); }; f(cur.d.gain, .55); f(cur.vd.gain, .5); } return d; };
  /** 加速のモーター音（キュイーン）。その場で作る音なので、押している長さに合わせて澄んだ高い音まで上がり、はなすと下がって消える */
  let mot = null; A.motorOn = (c, dest, t) => {
    const g = c.createGain(), lpf = c.createBiquadFilter(), hp = c.createBiquadFilter(), os = []; hp.type = 'highpass'; hp.frequency.value = 200; lpf.type = 'lowpass'; lpf.Q.value = .5; lpf.frequency.value = 5200; lpf.connect(hp); hp.connect(g); g.connect(dest);
    const up = (p, a, b) => { p.setValueAtTime(a, t); p.exponentialRampToValueAtTime(a * Math.pow(b / a, .86), t + .5); p.exponentialRampToValueAtTime(b, t + 1.8); };
    // 倍率・形・大きさ：芯の音、少しずらした音（うなり）、2・3 倍の高い音、下で支える音
    const F0 = 250, F1 = 1480; for (const [ty, k, v] of [['sine', 1, .50], ['triangle', 1.006, .30], ['sine', 2, .20], ['sine', 3.01, .09], ['sawtooth', .5, .07]]) { const o = c.createOscillator(), q = c.createGain(); o.type = ty; up(o.frequency, F0 * k, F1 * k); q.gain.value = v; o.connect(q); q.connect(lpf); o.start(t); os.push([o, k]); }
    const vb = c.createOscillator(), vg = c.createGain(); vb.frequency.value = 27; vg.gain.value = 9; vb.connect(vg); os.slice(0, 2).forEach(([o]) => vg.connect(o.detune)); vb.start(t); os.push([vb, 0]);   // 回っている物の、こまかいふるえ
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.26, t + .07); g.gain.linearRampToValueAtTime(.17, t + 1.0);
    return at => { const f = p => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at); else { const v = p.value; p.cancelScheduledValues(at); p.setValueAtTime(v, at); } }; for (const [o, k] of os) { if (k) { f(o.frequency); o.frequency.setTargetAtTime(F0 * .8 * k, at + .01, .17); } o.stop(at + .7); } f(g.gain); g.gain.setTargetAtTime(0, at + .02, .13); };
  };
  A.motor = on => { if (!ac) return; if (on && !mot) mot = A.motorOn(ac, out.se, ac.currentTime); else if (!on && mot) { mot(ac.currentTime); mot = null; } };
  A.loop = (n, v, rate) => { const l = loops[n]; if (!l) return; l.g.gain.setTargetAtTime(v, ac.currentTime, .06); if (rate) l.s.playbackRate.setTargetAtTime(rate, ac.currentTime, .08); };
  A.quiet = () => { A.motor(false); ['glide', 'wind', 'rail', 'avalanche'].forEach(n => A.loop(n, 0)); };
  A.music = (n, fade = .5) => { if (!ac || now === n) return; now = n; const old = cur, t = ac.currentTime; cur = null; const end = (o, t) => { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, fade * .4); o.src.forEach(s => { try { s.stop(t + fade * 2.5); } catch (e) { } }); };
    if (!n) { if (old) end(old, t); return; } const next = { run: 'chase', chase: 'dawn', dawn: 'run' }[n]; for (const k in trk) if (k !== n && k !== next && k !== 'run') delete trk[k];
    track(n).then(b => { if (now !== n || cur) { if (old) end(old, ac.currentTime); return; } const t = ac.currentTime + .03; if (old) end(old, t); if (!b) return; const mk = d => { const g = ac.createGain(); g.connect(d); return g; }, o = cur = { n, src: [] }; o.g = mk(out.bgm); o.g.gain.setValueAtTime(old ? .5 : .8, t); o.g.gain.setTargetAtTime(1, t, .12); o.d = mk(o.g); o.vd = mk(o.d); o.v = mk(o.vd); o.f = ac.createBiquadFilter(); o.f.type = 'lowpass'; o.f.Q.value = .4; o.f.connect(o.v);
      b.forEach((q, i) => { if (!q) return; const s = ac.createBufferSource(); s.buffer = q; if (n !== 'dawn') { s.loop = true; s.loopEnd = Math.min(q.duration, BARS[n] * 60 / 174 * 4); } s.connect(i ? o.f : o.d); s.start(t); o.src.push(s); }); A.lyric(lyr, true); setTimeout(() => track(next), 4000); }); };
  const BARS = { run: 64, chase: 40 };
  /** 歌の大きさ。0＝伴奏だけ、.2＝うしろで薄く（こもらせる）、1＝前に出る */
  A.lyric = (h, now) => { lyr = h; if (!cur) return; const t = ac.currentTime, up = h > (cur.h || 0), k = now ? .01 : up ? .35 : .18; cur.h = h; cur.v.gain.setTargetAtTime(h <= .001 ? 0 : (.30 + .95 * Math.pow(h, 1.15)) * A.vol.lyric, t, k); cur.f.frequency.setTargetAtTime(1100 * Math.pow(16, HR.clamp(h * 1.15, 0, 1)), t, k); };
  A.muffle = on => { if (lp) lp.frequency.setTargetAtTime(on ? 620 : 20000, ac.currentTime, .12); };
  A.pause = on => { if (!ac) return; if (on) ac.suspend(); else ac.resume(); };
  A.dbg = () => cur && { n: cur.n, vol: cur.v.gain.value, cut: cur.f.frequency.value, src: cur.src.length };
})();

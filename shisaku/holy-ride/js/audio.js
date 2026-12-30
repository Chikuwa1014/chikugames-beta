/* 音：効果音・声は Web Audio、BGM は 1 曲を 3 つ（夜・雪崩・夜明け）に分けた物を区間で入れかえる。
   どれも「伴奏」と「歌（_vo）」の 2 本を同じ時刻に鳴らし、歌だけの大きさを A.lyric(0〜1) で動かす */
(function () {
  const HR = window.HR, A = HR.audio = { vol: { bgm: .7, lyric: 1, se: .9, voice: 1 } }; let ac = null, buf = {}, out = {}, loops = {}, trk = {}, cur = null, lyr = .2, lp, dk, now = null, vsrc = null;
  const SE = ['glide', 'carve', 'wind', 'pop', 'land', 'landbig', 'rail', 'railon', 'crash', 'grab', 'whoosh', 'tree', 'avalanche', 'crack', 'roar', 'zone', 'score', 'perfect', 'cheer', 'door', 'braam', 'rise'];
  const V = '?v=' + encodeURIComponent(HR.VERSION);
  A.unlock = () => { if (!ac) { const X = window.AudioContext || window.webkitAudioContext; if (!X) return; ac = A.ac = new X(); const mk = d => { const g = ac.createGain(); g.connect(d); return g; }; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(ac.destination); out.se = mk(comp); out.voice = mk(comp); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; dk = ac.createGain(); lp.connect(dk); dk.connect(comp); out.bgm = mk(lp); out.amb = mk(lp); A.apply();
      track('run'); load(); } if (ac.state !== 'running') ac.resume(); };
  const dec = async u => { const r = await fetch(u + V); if (!r.ok) throw 0; const d = await r.arrayBuffer(); return new Promise((ok, ng) => ac.decodeAudioData(d, ok, ng)); };
  const track = n => trk[n] = trk[n] || Promise.all([dec('assets/bgm/' + n + '.mp3'), dec('assets/bgm/' + n + '_vo.mp3').catch(() => null)]).catch(() => { delete trk[n]; return null; });
  const load = async () => { await Promise.all([...SE.map(n => ['assets/se/' + n + '.mp3', n]), ...Object.keys(HR.LINES).map(n => ['assets/voice/' + n + '.mp3', n])].map(async ([u, n]) => { try { buf[n] = await dec(u); } catch (e) { /* 無くても遊べる */ } })); ['glide', 'wind', 'rail', 'avalanche'].forEach(n => { if (!buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.loop = true; if (n !== 'avalanche') { s.loopStart = .05; s.loopEnd = buf[n].duration - .05; } g.gain.value = 0; s.connect(g); g.connect(n === 'rail' ? out.se : out.amb); s.start(); loops[n] = { s, g }; }); };
  A.apply = () => { if (!ac) return; out.se.gain.value = A.vol.se; out.amb.gain.value = A.vol.se; out.voice.gain.value = A.vol.voice * 1.25; out.bgm.gain.value = A.vol.bgm * .62; A.lyric(lyr); };
  A.play = (n, v = 1, rate = 1, pan = 0) => { if (!ac || !buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out.se); } else g.connect(out.se); s.start(); };
  /** 声。前の声と重ねない（force なら止めて言う） */
  A.say = (id, force) => { if (!HR.LINES[id]) return 0; if (vsrc && !force) return 0; if (vsrc) { try { vsrc.stop(); } catch (e) { } vsrc = null; } const d = buf[id] ? buf[id].duration : 2; if (HR.ui) HR.ui.sub(id, d + .5); if (!ac || !buf[id]) return d; const s = ac.createBufferSource(); s.buffer = buf[id]; s.connect(out.voice); vsrc = s; s.onended = () => { if (vsrc === s) vsrc = null; }; s.start(); if (cur) { const t = ac.currentTime, f = (g, v) => { g.cancelScheduledValues(t); g.setTargetAtTime(v, t, .05); g.setTargetAtTime(1, t + d, .25); }; f(cur.d.gain, .55); f(cur.vd.gain, .5); } return d; };
  /** 加速の音（ヒュイーーン）。ボックスに乗った音（rail.mp3：すべる音の中に 1614Hz の笛のような音がある）に近づける。
      その音そのものの速さを上げていく層と、息のまじった笛の音の層を重ね、すばやく上がって 1614Hz のあたりで伸ばす。はなすと下がって消える */
  let mot = null; A.motorOn = (c, dest, t, rail) => {
    const g = c.createGain(), os = [], P0 = 520, P1 = 1614, freq = []; g.connect(dest);
    const up = (p, k, a = P0, b = P1) => { p.setValueAtTime(a * k, t); p.exponentialRampToValueAtTime(b * .93 * k, t + .30); p.exponentialRampToValueAtTime(b * k, t + .55); p.linearRampToValueAtTime(b * 1.10 * k, t + 1.9); freq.push([p, a * k]); };
    if (!A.air || A.air.sampleRate !== c.sampleRate) { const n = c.sampleRate * 2, b = A.air = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    const loop = b => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; if (b === rail) { s.loopStart = .05; s.loopEnd = b.duration - .05; } s.start(t); os.push(s); return s; }, gain = v => { const q = c.createGain(); q.gain.value = v; q.connect(g); return q; };
    // 息のまじった笛：せまい帯だけ残した雑音（芯と、2 倍・3 倍の高さ）
    const air = loop(A.air); for (const [k, Q, v] of [[1, 26, 2.3], [2.01, 20, .75], [3.03, 14, .32]]) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = Q; up(f.frequency, k); air.connect(f); f.connect(gain(v)); }
    // 笛の芯：ゆれのある澄んだ音
    const vb = c.createOscillator(), vg = c.createGain(); vb.frequency.value = 6.3; vg.gain.value = 13; vb.connect(vg); vb.start(t); os.push(vb); for (const [k, v] of [[1, .20], [1.0035, .13], [2, .045]]) { const o = c.createOscillator(); o.type = 'sine'; up(o.frequency, k); vg.connect(o.detune); o.connect(gain(v)); o.start(t); os.push(o); }
    // ボックスをすべる音
    if (rail) { const s = loop(rail), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700; up(s.playbackRate, 1, .55, 1); s.connect(hp); hp.connect(gain(1.05)); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.34, t + .16); g.gain.linearRampToValueAtTime(.40, t + .5); g.gain.linearRampToValueAtTime(.30, t + 1.6);
    return at => { const f = p => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at); else { const v = p.value; p.cancelScheduledValues(at); p.setValueAtTime(v, at); } }; for (const [p, a] of freq) { f(p); p.setTargetAtTime(a, at + .01, .20); } os.forEach(o => o.stop(at + .8)); f(g.gain); g.gain.setTargetAtTime(0, at + .02, .14); };
  };
  A.motor = on => { if (!ac) return; if (on && !mot) mot = A.motorOn(ac, out.se, ac.currentTime, buf.rail); else if (!on && mot) { mot(ac.currentTime); mot = null; } };
  /** 闘気（炎）の燃える音。その場で作る：低いうなりと、ぱちぱち */
  let fr = null; A.fire = v => { if (!ac) return; if (!fr) { if (!v) return; const n = ac.sampleRate * 3, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let q = 0, c = 0; for (let i = 0; i < n; i++) { q = q * .985 + (Math.random() * 2 - 1) * .06; if (Math.random() < 14 / ac.sampleRate) c = .3 + Math.random() * .7; c *= .9965; d[i] = q * (1 + .3 * Math.sin(i / n * 6.2832 * 13)) + c * (Math.random() * 2 - 1) * .30; } for (let i = 0; i < 2000; i++) d[i] = d[i] * i / 2000 + d[n - 2000 + i] * (1 - i / 2000); const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true; s.loopEnd = (n - 2000) / ac.sampleRate; g.gain.value = 0; s.connect(g); g.connect(out.se); s.start(); fr = { g, v: 0 }; } if (fr.v !== v) { fr.v = v; fr.g.gain.setTargetAtTime(v, ac.currentTime, v ? .05 : .25); } };
  /** のこりわずかの鼓動 */
  A.beat = () => { if (!ac) return; const t = ac.currentTime; for (const [d, v] of [[0, .55], [.17, .38]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, t + d); o.frequency.exponentialRampToValueAtTime(42, t + d + .12); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(v, t + d + .012); g.gain.exponentialRampToValueAtTime(.001, t + d + .2); o.connect(g); g.connect(out.se); o.start(t + d); o.stop(t + d + .25); } };
  A.loop = (n, v, rate) => { const l = loops[n]; if (!l) return; l.g.gain.setTargetAtTime(v, ac.currentTime, .06); if (rate) l.s.playbackRate.setTargetAtTime(rate, ac.currentTime, .08); };
  A.quiet = () => { A.motor(false); A.fire(0); ['glide', 'wind', 'rail', 'avalanche'].forEach(n => A.loop(n, 0)); };
  A.music = (n, fade = .5) => { if (!ac || now === n) return; now = n; const old = cur, t = ac.currentTime; cur = null; const end = (o, t) => { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, fade * .4); o.src.forEach(s => { try { s.stop(t + fade * 2.5); } catch (e) { } }); };
    if (!n) { if (old) end(old, t); return; } const next = { run: 'chase', chase: 'dawn', dawn: 'run' }[n]; for (const k in trk) if (k !== n && k !== next && k !== 'run') delete trk[k];
    track(n).then(b => { if (now !== n || cur) { if (old) end(old, ac.currentTime); return; } const t = ac.currentTime + .03; if (old) end(old, t); if (!b) return; const mk = d => { const g = ac.createGain(); g.connect(d); return g; }, o = cur = { n, src: [] }; o.g = mk(out.bgm); o.g.gain.setValueAtTime(old ? .5 : .8, t); o.g.gain.setTargetAtTime(1, t, .12); o.d = mk(o.g); o.vd = mk(o.d); o.v = mk(o.vd); o.f = ac.createBiquadFilter(); o.f.type = 'lowpass'; o.f.Q.value = .4; o.f.connect(o.v);
      b.forEach((q, i) => { if (!q) return; const s = ac.createBufferSource(); s.buffer = q; if (n !== 'dawn') { s.loop = true; s.loopEnd = Math.min(q.duration, BARS[n] * 60 / 174 * 4); } s.connect(i ? o.f : o.d); s.start(t); o.src.push(s); }); A.lyric(lyr, true); setTimeout(() => track(next), 4000); }); };
  const BARS = { run: 64, chase: 40 };
  /** 歌の大きさ。0＝伴奏だけ、.2＝うしろで薄く（こもらせる）、1＝前に出る */
  A.lyric = (h, now) => { lyr = h; if (!cur) return; const t = ac.currentTime, up = h > (cur.h || 0), k = now ? .01 : up ? .35 : .18; cur.h = h; cur.v.gain.setTargetAtTime(h <= .001 ? 0 : (.30 + .95 * Math.pow(h, 1.15)) * A.vol.lyric, t, k); cur.f.frequency.setTargetAtTime(1100 * Math.pow(16, HR.clamp(h * 1.15, 0, 1)), t, k); };
  A.muffle = on => { if (lp) lp.frequency.setTargetAtTime(on ? 620 : 20000, ac.currentTime, .12); };
  /** 曲と風を引っこめる。v：残す大きさ、k：変わる速さ（秒） */
  A.duck = (v, k = .12) => { if (dk) dk.gain.setTargetAtTime(v, ac.currentTime, k); };
  A.pause = on => { if (!ac) return; if (on) ac.suspend(); else ac.resume(); };
  A.dbg = () => cur && { n: cur.n, vol: cur.v.gain.value, cut: cur.f.frequency.value, src: cur.src.length };
})();

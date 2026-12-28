"""紫のオーラでビッグエアを決めたときの音を作る（外の生成サービスは使わない）。使い方：python3 dev/braam.py
braam.mp3＝ドゥーン（映画の予告編の低いホルン）、rise.mp3＝着地の直前に吸いこまれる音。曲と同じホ短調の E でそろえる。
スマホのスピーカーは 150Hz より下がほとんど出ないので、250〜900Hz の倍音をわざと厚くしてある"""
import os, subprocess, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt
SR = 44100; R = np.random.default_rng(7); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/se')


def bend(f, t): return f * (1 - .055 * np.exp(-t / .05)) * 2 ** (-.35 / 12 * np.clip((t - 1.6) / 2, 0, 1))   # 下からしゃくって入り、最後に少し落ちる


def saw(f, cut):   # 倍音を 1 本ずつ足す。cut（Hz、時間で動く）より上は弱い
    ph = 2 * np.pi * np.cumsum(f) / SR + R.random() * 6.28; o = np.zeros_like(f)
    for k in range(1, 46):
        if f[0] * k > 5200: break
        o += np.sin(ph * k) / k / np.sqrt(1 + (f * k / cut) ** 6)
    return o


def lp(x, f, n=4): return sosfilt(butter(n, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, n=2): return sosfilt(butter(n, f, 'high', fs=SR, output='sos'), x)


def room(x, sec, wet):   # 大きな谷の残響（左右で別）
    n = int(sec * SR); d = np.exp(-np.arange(n) / SR * 5.2 / sec); o = []
    for _ in range(2): h = lp(R.standard_normal(n) * d, 2600, 2); h[:int(.018 * SR)] = 0; h /= np.sqrt((h ** 2).sum()); o.append(np.concatenate([x, np.zeros(n)]) + wet * fftconvolve(np.concatenate([x, np.zeros(n)]), h)[:len(x) + n])
    return np.stack(o, 1)


def braam():
    t = np.arange(int(3.2 * SR)) / SR; cut = 260 + 2100 * np.exp(-((t - .16) / .30) ** 2) + 900 * np.exp(-t / .9); env = np.clip(t / .028, 0, 1) * np.exp(-np.clip(t - .55, 0, None) / .75); x = np.zeros_like(t)
    for f, v in [(41.2, .9), (82.4, 1), (123.5, .55), (164.8, .60), (247, .28), (329.6, .20)]:   # E1 E2 B2 E3 B3 E4
        for c in (-9, -3, 4, 10): x += v * saw(bend(f * 2 ** (c / 1200), t) * (1 + .0016 * np.sin(2 * np.pi * (4.6 + c * .05) * t)), cut)
    x = np.tanh(x / np.abs(x).max() * 3.4) * env
    sub = np.sin(2 * np.pi * np.cumsum(38 + 62 * np.exp(-t / .07)) / SR) * np.exp(-t / .75) * np.clip(t / .003, 0, 1)
    hit = lp(R.standard_normal(len(t)), 900) * np.exp(-t / .10) * 2.2 + hp(lp(R.standard_normal(len(t)), 4200), 700) * np.exp(-t / .028) * .8
    return room(.80 * x + .85 * sub + .60 * hit, 2.6, .55)


def rise():   # 残響をさかさまにした音。最後で断ち切る
    t = np.arange(int(.9 * SR)) / SR; k = (t / .9) ** 2.6; n = R.standard_normal(len(t)); o = np.zeros_like(t)
    for f0, f1, v in [(300, 1500, 1), (900, 3800, .5)]:
        ph = np.cumsum(f0 * (f1 / f0) ** (t / .9)) / SR; o += v * lp(n * np.cos(2 * np.pi * ph), 420) * 1.4
    o += .5 * saw(82.4 * 2 ** (t / .9 * .5), 300 + 1500 * k); return np.stack([o * k] * 2, 1) * np.clip((.9 - t) / .012, 0, 1)[:, None]


for name, x, lufs in [('braam', braam(), -13), ('rise', rise(), -20)]:
    x = hp(x.T, 26).T; x = x / np.abs(x).max() * .95; e = int(.4 * SR)
    if name == 'braam': x[-e:] *= np.linspace(1, 0, e)[:, None] ** 2
    w = tempfile.mktemp('.wav'); wavfile.write(w, SR, (x * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', w, '-af', f'loudnorm=I={lufs}:TP=-1.2:LRA=11', '-ar', '44100', '-b:a', '112k', f'{OUT}/{name}.mp3'], check=True); os.remove(w); print(name, round(len(x) / SR, 2), '秒')

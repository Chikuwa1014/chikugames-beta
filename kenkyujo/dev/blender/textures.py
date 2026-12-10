"""サイレント夜：壁と床のタイル画像（継ぎ目なし）を作る。使い方: python textures.py <出力フォルダ>
numpy と Pillow だけ。 出力: wall_a/b_col.jpg・wall_a/b_nrm.jpg・floor_a/b_col.jpg・floor_a/b_nrm.jpg（各 1024）
 wall: 縦=壁の高さ(上が天井側)。腰より下は濃い色のペンキ、塗装のはがれ・青緑のカビ・水のすじ・しみ
 floor: 2m 四方（1枚=2m）。灰色のビニール床、継ぎ目、こすれ、しみ、ほこり
 a = 地下の古びた研究所（廃墟の壁・灰色の床。参考写真）, b = 一段くたびれた別フロア用（色違い）"""
import sys, os, numpy as np
from PIL import Image

N = 1024
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/tex_out'
os.makedirs(OUT, exist_ok=True)

def fbm(seed, lo=2, hi=7, aniso=(1, 1), size=N):
    """継ぎ目なしの雑音(0..1)。FFT で周波数を絞って作る"""
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(size)[:, None] * size, np.fft.fftfreq(size)[None, :] * size
    ky, kx = f[0] / aniso[0], f[1] / aniso[1]
    k = np.sqrt(kx ** 2 + ky ** 2) + 1e-6
    amp = np.where((k >= lo) & (k <= 2 ** hi), 1 / k ** 1.15, 0)
    ph = np.exp(2j * np.pi * rng.random((size, size)))
    a = np.real(np.fft.ifft2(amp * ph)); a = (a - a.min()) / (a.max() - a.min() + 1e-9)
    return a

def smooth(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)

def hexrgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255

def mix(a, b, m): return a * (1 - m[..., None]) + b * m[..., None]

def normal_from_height(h, strength):
    gy, gx = np.gradient(h)
    gx = np.roll(gx, 0, 1)
    n = np.dstack((-gx * strength, -gy * strength, np.ones_like(h)))
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * .5 + .5) * 255).astype(np.uint8)

def save(name, col, nrm):
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}_col.jpg', quality=82)
    Image.fromarray(nrm).save(f'{OUT}/{name}_nrm.jpg', quality=88)

def wall(name, seed, top, low, mold, under):
    v = np.linspace(0, 1, N)[:, None] * np.ones((1, N))     # 0=上 1=下
    big = fbm(seed, 2, 4); mid = fbm(seed + 1, 3, 7); fine = fbm(seed + 2, 40, 9)
    streak = fbm(seed + 3, 4, 8, aniso=(.12, 1))            # 縦のすじ(水)
    boundary = .58 + (fbm(seed + 4, 2, 3) - .5) * .05
    paint = mix(hexrgb(top)[None, None, :] * np.ones((N, N, 1)), hexrgb(low)[None, None, :] * np.ones((N, N, 1)), smooth(v, boundary - .004, boundary + .004))
    col = paint * (.82 + .3 * big[..., None]) * (.94 + .12 * fine[..., None])
    # 塗装のはがれ：しきい値の斑点。中は下地のしっくい、ふちは明るい
    F = mid * .55 + big * .75 + (v * .06)
    c0 = (F > .91).mean(); th = np.quantile(F, 1 - c0 * .75)        # はがれの面積を 25% へらす（2026-12-10 の指示）
    peel = smooth(F, th - .01, th + .01)
    edge = smooth(F, th - .025, th - .005) - peel
    ucol = hexrgb(under)[None, None, :] * (.7 + .5 * fine[..., None])
    col = mix(col, ucol, peel)
    col = col + (edge[..., None] * .12)
    # カビ(青緑)・しみ(茶)・水のすじ(暗い)
    mold_m = smooth(fbm(seed + 5, 2, 6) * .65 + big * .35 + (v * .12), .62, .78) * (.5 + .5 * smooth(fine, .3, .7))
    col = mix(col, hexrgb(mold)[None, None, :] * np.ones((N, N, 1)), mold_m * .85)
    stain = smooth(fbm(seed + 6, 3, 7), .6, .85) * .5
    col = mix(col, hexrgb('#3a2c1c')[None, None, :] * np.ones((N, N, 1)), stain)
    col *= (1 - .45 * smooth(streak, .6, .9) * (1 - v * .3))[..., None]
    col *= (1 - .55 * smooth(v, .94, 1.0))[..., None]            # 床ぎわの汚れ
    h = .5 * mid + .3 * fine - .35 * peel + .12 * edge - .08 * mold_m
    save(name, col, normal_from_height(h * 6, 5))

def floor(name, seed, base, seam, grime):
    g = np.linspace(0, 1, N)
    X, Y = np.meshgrid(g, g)
    big = fbm(seed, 2, 4); mid = fbm(seed + 1, 3, 7); fine = fbm(seed + 2, 60, 9)
    scuff = fbm(seed + 3, 8, 9, aniso=(1, .1)) * .5 + fbm(seed + 4, 8, 9, aniso=(.1, 1)) * .5
    col = hexrgb(base)[None, None, :] * np.ones((N, N, 1)) * (.78 + .35 * big[..., None]) * (.93 + .14 * fine[..., None])
    # 継ぎ目：1m 角のシート
    sx = np.minimum(np.abs((X * 2) % 1 - 0), np.abs(1 - (X * 2) % 1)); sy = np.minimum(np.abs((Y * 2) % 1), np.abs(1 - (Y * 2) % 1))
    line = np.maximum(smooth(.012 - np.minimum(sx, 1), 0, .012), smooth(.012 - np.minimum(sy, 1), 0, .012))
    line = np.maximum(smooth(.01 - sx, 0, .01), smooth(.01 - sy, 0, .01))
    col = mix(col, hexrgb(seam)[None, None, :] * np.ones((N, N, 1)), line * .8)
    col *= (1 - .18 * smooth(scuff, .55, .85))[..., None]
    gm = smooth(fbm(seed + 5, 2, 6) * .6 + mid * .4, .6, .8)
    col = mix(col, hexrgb(grime)[None, None, :] * np.ones((N, N, 1)), gm * .75)
    col += .05 * smooth(fbm(seed + 6, 80, 9), .7, 1)[..., None]  # ほこり
    h = .15 * fine + .3 * mid - .5 * line + .1 * scuff
    save(name, col, normal_from_height(h * 3, 3))

wall('wall_a', 11, '#7d8274', '#46594b', '#26362b', '#3e3b32')
wall('wall_b', 23, '#80877c', '#3a463e', '#242f27', '#363a35')
floor('floor_a', 31, '#8d9091', '#2a2b2b', '#3a2a1c')
floor('floor_b', 41, '#6f7476', '#1f2224', '#40281a')
print('ok')

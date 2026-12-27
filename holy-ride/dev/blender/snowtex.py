"""雪面のくり返し模様を作る（numpy だけ）。RG＝面の向き、B＝細かな明るさ。使い方：python3 snowtex.py <出力 jpg の入るフォルダ>"""
import numpy as np, sys
from PIL import Image
N = 1024; R = np.random.default_rng(5); fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.fftfreq(N)[None] * N


def band(lo, hi, ax=1., ay=1.):       # 決まった細かさだけの、つぎ目のない雑音
    f = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2) + 1e-6; w = np.exp(-(np.log(f / np.sqrt(lo * hi)) / np.log(hi / lo) * 1.9) ** 2); h = np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * w / f ** .5).real; return h / h.std()


drift = band(4, 14, 1, 1.9); d2 = 1 - np.abs(drift) * .9                       # 風でできた波（峰がとがる）
rip = band(20, 60, .8, 1.7); grain = band(150, 420); clod = band(40, 120); clod = np.clip(clod - 1.1, 0, None) ** .8
h = drift * 5.5 + d2 * 3.2 + rip * 1.15 + clod * 1.6 + grain * .34
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; print(gx.std(), gy.std()); k = .26 / gx.std()
b = .5 + .10 * grain + .09 * rip + .16 * np.clip(clod, 0, 2) - .04 * drift
im = np.stack([.5 + gx * k * .5, .5 + gy * k * .5, b], -1); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1] + '/snow.jpg', quality=86, subsampling=0)

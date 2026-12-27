"""fir.py の絵を 2 枚の webp にまとめる。すき間の色を葉の色でうめて、ふちが黒くならないようにする。使い方：python3 firpack.py <作業フォルダ> <assets/tex>"""
import sys, numpy as np
from PIL import Image, ImageFilter
def fill(im):
    a = np.asarray(im).astype(np.float32); al = a[..., 3:] / 255; col = a[..., :3] * al; w = al.copy(); out = a[..., :3] * (al > .5); done = (al > .5).astype(np.float32); r = 2
    while r < 200 and done.min() < 1:
        c = np.stack([np.asarray(Image.fromarray(col[..., i].astype(np.uint8)).filter(ImageFilter.BoxBlur(r))) for i in range(3)], -1); ww = np.asarray(Image.fromarray((w[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(r)))[..., None]; ok = (ww > 6) & (done < 1); out = np.where(ok, c * 255. / np.maximum(ww, 1), out); done = np.where(ok, 1, done); r *= 2
    return Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA')
W, O = sys.argv[1:3]
for n, L, s in (('fir_b', ['br0', 'br1'], (512, 640)), ('fir_t', ['tr00', 'tr01', 'tr10', 'tr11'], (512, 1024))):
    o = Image.new('RGBA', (s[0] * len(L), s[1]))
    for i, f in enumerate(L): o.paste(fill(Image.open(f'{W}/{f}.png').convert('RGBA')).resize(s, Image.LANCZOS), (i * s[0], 0))
    o.save(f'{O}/{n}.webp', quality=88, alpha_quality=90, method=6, exact=True)

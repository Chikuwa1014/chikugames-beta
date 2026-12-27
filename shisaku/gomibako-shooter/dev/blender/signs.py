"""看板・ラベルの絵を作る（PIL）。文字の書体は OFL の Google Fonts（FONTS に .ttf を置く。README 参照）"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, math, random
FONTS = os.environ.get('GOMI_FONTS', '/home/user/w/fonts'); OUT = '/tmp/gomi_signs'; os.makedirs(OUT, exist_ok=True)
F = {'dela': 'dela-gothic-one', 'reg': 'reggae-one', 'yuji': 'yuji-syuku', 'rock': 'rocknroll-one', 'potta': 'potta-one'}


def font(k, s): return ImageFont.truetype(f'{FONTS}/{F[k]}.ttf', int(s))


def fit(d, txt, k, w, h):
    s = h
    while s > 6:
        f = font(k, s); b = d.textbbox((0, 0), txt, font=f)
        if b[2] - b[0] <= w and b[3] - b[1] <= h: return f, b
        s *= 0.94
    return f, b


def put(im, txt, k, box, col, stroke=None, sw=0, glow=None):
    x0, y0, x1, y1 = box; d = ImageDraw.Draw(im); f, b = fit(d, txt, k, x1 - x0 - 2 * sw, y1 - y0 - 2 * sw)
    p = ((x0 + x1) / 2 - (b[0] + b[2]) / 2, (y0 + y1) / 2 - (b[1] + b[3]) / 2)
    if glow:
        g = Image.new('RGB', im.size, (0, 0, 0)); ImageDraw.Draw(g).text(p, txt, font=f, fill=glow, stroke_width=3); g = g.filter(ImageFilter.GaussianBlur(im.size[1] / 28 + 3))
        from PIL import ImageChops
        im.paste(ImageChops.screen(im, g)); d = ImageDraw.Draw(im)
    d.text(p, txt, font=f, fill=col, stroke_width=sw, stroke_fill=stroke)


def vput(im, txt, k, box, col, stroke=None, sw=0, glow=None):
    """縦書き"""
    x0, y0, x1, y1 = box; h = (y1 - y0) / len(txt)
    for i, ch in enumerate(txt):
        if ch in 'ー〜':
            t = Image.new('RGB', (int(x1 - x0), int(h)), im.getpixel((int(x0) + 2, int(y0 + h * i) + 2))); put(t, ch, k, (0, 0, t.size[0], t.size[1]), col); im.paste(t.rotate(-90, expand=True).resize(t.size), (int(x0), int(y0 + h * i))); continue
        put(im, ch, k, (x0, y0 + h * i, x1, y0 + h * (i + 1) - h * 0.06), col, stroke, sw, glow)


def save(im, n):
    p = f'{OUT}/{n}.png'; im.convert('RGB').save(p); return p


def panel(n, txt, bg, fg, w=512, h=160, k='dela', frame=None, vert=False, sub=None, glow=None, stripes=None, stroke=None, sw=0):
    """ふつうの看板。sub：下の小さな文字　stripes：地の縞の色"""
    p = f'{OUT}/{n}.png'
    im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im)
    if stripes:
        for i in range(-h, w, 48): d.polygon([(i, h), (i + 24, h), (i + 24 + h, 0), (i + h, 0)], fill=stripes)
    m = min(w, h) * 0.09
    if frame: d.rounded_rectangle((m * .5, m * .5, w - m * .5, h - m * .5), m, outline=frame, width=max(3, int(m * .45)))
    if vert: vput(im, txt, k, (m * 1.4, m * 1.4, w - m * 1.4, h - m * 1.4), fg, stroke, sw, glow)
    else:
        b = (m * 1.8, m * 1.3, w - m * 1.8, (h * 0.68 if sub else h - m * 1.3)); put(im, txt, k, b, fg, stroke, sw, glow)
        if sub: put(im, sub, 'rock', (m * 2, h * 0.72, w - m * 2, h - m * 1.4), fg)
    return save(im, n)


def label_wrap(n, bg, fg, txt, sub, band):
    im = Image.new('RGB', (512, 256), bg); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 512, 20), fill=band); d.rectangle((0, 236, 512, 256), fill=band)
    for x in (0, 256):
        d.ellipse((x + 40, 30, x + 216, 226), fill=band); put(im, txt, 'potta', (x + 30, 60, x + 226, 150), fg, bg, 5); put(im, sub, 'rock', (x + 60, 160, x + 196, 200), fg)
    return save(im, n)


def sticker_recycle(n='recycle', bg=(240, 240, 232), fg=(28, 120, 70)):
    S = 256; im = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(im); d.rounded_rectangle((8, 8, 248, 248), 28, outline=fg, width=8)
    for i in range(3):
        a = i * 2.0944 - 1.57
        p = [(128 + math.cos(a + t) * r, 118 + math.sin(a + t) * r) for t, r in ((0.15, 74), (1.35, 74), (1.35, 90), (1.95, 60), (1.35, 34), (1.35, 50), (0.15, 50))]
        d.polygon(p, fill=fg)
    put(im, '資源ごみ', 'dela', (40, 204, 216, 240), fg); return save(im, n)

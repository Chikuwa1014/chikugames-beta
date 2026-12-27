"""サイレント・ダウンヒル：板 14 枚の絵（上半分＝表・下半分＝裏）。使い方: python boardpaint.py <出力 assets/board> <太い字の書体>。形は js/gear.js が作る"""
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT, F = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); W, H = 2048, 256; f = lambda s: ImageFont.truetype(F, s)
def new(c): im = Image.new('RGB', (W, H), c); return im, ImageDraw.Draw(im)
def T(d, x, y, t, s, c, **k): d.text((x, y), t, font=f(s), fill=c, anchor='mm', **k)
def nz(sx, sy, seed=0): r = np.random.default_rng(seed).random((max(2, int(H / sy) + 3), max(2, int(W / sx) + 3))); return np.asarray(Image.fromarray((r * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
def ramp(v, cs): cs = np.array(cs, np.float32); v = np.clip(v, 0, 1) * (len(cs) - 1); i = np.clip(v.astype(int), 0, len(cs) - 2); t = (v - i)[..., None]; return Image.fromarray((cs[i] * (1 - t) + cs[i + 1] * t).astype(np.uint8))
X, Y = np.meshgrid(np.arange(W) / W, np.arange(H) / H)
def b01():   # 非常口
    a, d = new((12, 128, 78)); d.rectangle([700, 40, 1350, 216], fill=(240, 248, 242)); T(d, 1025, 128, '非常口', 150, (12, 128, 78))
    for i in range(6):
        for s in (1, -1): x = 1025 + s * (420 + i * 90); d.polygon([(x, 60), (x + s * 50, 128), (x, 196), (x + s * 22, 196), (x + s * 72, 128), (x + s * 22, 60)], fill=(240, 248, 242))
    b, e = new((240, 248, 242)); T(e, 1024, 128, 'EXIT', 230, (12, 128, 78)); return a, b
def b02():   # 聖夜の騎士
    a = ramp(Y * .7 + .3 * nz(300, 90, 1), [(8, 14, 40), (22, 44, 110), (10, 18, 52)]); d = ImageDraw.Draw(a); g = (226, 190, 96); d.rectangle([60, 116, 1988, 140], fill=g); d.rectangle([1340, 30, 1366, 226], fill=g); [d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=(250, 246, 226)) for x, y in [(random.Random(i).randint(80, 1960), random.Random(i + 99).randint(14, 240)) for i in range(60)]]
    b = ramp(X * 0 + Y, [(20, 38, 96), (8, 12, 34)]); T(ImageDraw.Draw(b), 1024, 128, 'SILENT KNIGHT', 170, g); return a, b
def b03():   # バナナ定食
    v = nz(60, 200, 4) * .25 + np.abs(Y - .5) * 1.2; a = ramp(v, [(255, 226, 70), (250, 205, 40), (214, 160, 30)]); d = ImageDraw.Draw(a); r = random.Random(4); [d.ellipse([x, y, x + s * 2.4, y + s], fill=(120, 78, 26)) for x, y, s in [(r.randint(0, 2040), r.randint(0, 250), r.randint(3, 12)) for _ in range(130)]]; d.rectangle([0, 0, 70, 256], fill=(92, 70, 24)); d.rectangle([1978, 0, 2048, 256], fill=(92, 70, 24)); d.ellipse([930, 40, 1120, 216], fill=(26, 74, 160)); T(d, 1025, 128, '甘熟', 74, (255, 240, 180))
    b, e = new((250, 246, 232)); T(e, 1024, 128, 'バナナ定食 480円', 170, (190, 40, 30)); return a, b
def b04():   # 三日月
    a = ramp(X * .6 + nz(200, 80, 5) * .4, [(10, 10, 18), (34, 32, 62), (70, 58, 110)]); m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); d.ellipse([1180, -40, 1500, 280], fill=255); d.ellipse([1250, -70, 1560, 250], fill=0); a.paste((250, 232, 160), (0, 0), m.filter(ImageFilter.GaussianBlur(1)))
    b, e = new((250, 232, 160)); T(e, 1024, 128, '三 日 月', 210, (30, 28, 56)); return a, b
def b05():   # ふたこぶ
    a, d = new((232, 190, 122)); 
    for i, c in enumerate([(214, 160, 92), (188, 128, 70), (150, 92, 50)]): d.polygon([(0, 256)] + [(x, 150 + i * 34 - 70 * abs(math.sin((x / 2048 + i * .13) * math.pi * 2)) * (1 - i * .2)) for x in range(0, 2049, 16)] + [(2048, 256)], fill=c)
    d.ellipse([300, 24, 372, 96], fill=(250, 240, 210)); b, e = new((150, 92, 50)); T(e, 1024, 128, 'ラクダは滑る', 190, (240, 214, 160)); return a, b
def b06():   # 双子山
    a, d = new((190, 60, 50)); [d.polygon([(c - 460, 256), (c, 18), (c + 460, 256)], fill=(28, 40, 66)) or d.polygon([(c - 120, 80), (c, 18), (c + 120, 80), (c + 60, 66), (c + 20, 96), (c - 30, 70), (c - 70, 98)], fill=(244, 246, 248)) for c in (620, 1430)]; d.ellipse([975, 20, 1075, 120], fill=(250, 220, 150))
    b, e = new((28, 40, 66)); T(e, 1024, 128, '双 子 山', 210, (244, 246, 248)); return a, b
def b07():   # ネリ高原
    a, d = new((244, 234, 208)); 
    for i, c in enumerate([(206, 62, 40), (232, 140, 44), (240, 196, 70), (40, 120, 130)]): d.line([(0, 200 - i * 30), (700, 200 - i * 30), (900, 90 - i * 30 + 60), (2048, 90 - i * 30 + 60)], fill=c, width=26, joint='curve')
    T(d, 1500, 208, 'ネリ高原スキー場 1998', 62, (60, 50, 44)); b, e = new((40, 120, 130)); T(e, 1024, 128, 'NERI KOGEN', 190, (244, 234, 208)); return a, b
def b08():   # 夜勤明け
    a = ramp(X + nz(400, 60, 6) * .12, [(14, 18, 50), (60, 40, 110), (200, 80, 100), (250, 170, 90), (255, 232, 170)]); d = ImageDraw.Draw(a); r = random.Random(2); [d.rectangle([x, 256 - h, x + 60, 256], fill=(16, 16, 34)) for x, h in [(i * 64, r.randint(30, 120)) for i in range(33)]]; [d.rectangle([x, y, x + 8, y + 10], fill=(255, 222, 130)) for x, y in [(r.randint(0, 2040), r.randint(190, 245)) for _ in range(120)]]
    b, e = new((255, 214, 130)); T(e, 1024, 128, 'お先に失礼します', 180, (60, 40, 110)); return a, b
def wood(seed, cs): return ramp(.5 + .5 * np.sin((Y * 5 + nz(700, 90, seed) * 4 + X * .6) * 9) * .55 + (nz(500, 3, seed + 1) - .5) * .5, cs)
def b09():   # まな板
    a = wood(7, [(206, 164, 108), (228, 194, 142), (240, 214, 168)]); d = ImageDraw.Draw(a); r = random.Random(9); [d.line([(x, y), (x + r.randint(-14, 14), y + r.randint(50, 130))], fill=(180, 138, 88), width=2) for x, y in [(r.randint(300, 1750), r.randint(10, 150)) for _ in range(120)]]; d.ellipse([1880, 98, 1940, 158], fill=(60, 40, 26)); b = wood(8, [(206, 164, 108), (236, 206, 158)]); T(ImageDraw.Draw(b), 1024, 128, 'まな板', 210, (110, 62, 34)); return a, b
def b10():   # 鉄板
    v = .5 + (nz(700, 2, 10) - .5) * .5 + (nz(200, 100, 11) - .5) * .4; a = ramp(v, [(44, 46, 50), (92, 96, 102), (150, 154, 160)]); d = ImageDraw.Draw(a)
    for x in range(40, 2040, 88):
        for y in range(28, 256, 66): o = 30 if (x // 88) % 2 else 0; s = 1 if ((x // 88 + y // 66) % 2) else -1; d.line([(x, y + o - 14 * s), (x + 40, y + o + 14 * s)], fill=(178, 182, 188), width=9)
    b = ramp(v, [(60, 30, 20), (120, 60, 34), (170, 96, 50)]); T(ImageDraw.Draw(b), 1024, 128, '本日の鉄板焼き', 190, (250, 232, 200)); return a, b
def b11():   # 座布団
    a, d = new((112, 32, 92)); [d.ellipse([x - r_, y - r_, x + r_, y + r_], outline=(226, 178, 90), width=5) for x in range(0, 2112, 96) for y in (0, 128, 256) for r_ in (64, 44, 24)]; d.rectangle([0, 0, 2048, 14], fill=(226, 178, 90)); d.rectangle([0, 242, 2048, 256], fill=(226, 178, 90)); b, e = new((226, 178, 90)); T(e, 1024, 128, '一枚 どうぞ', 200, (112, 32, 92)); return a, b
def b12():   # 雪かき
    a, d = new((206, 40, 34)); [d.rectangle([x, 0, x + 18, 256], fill=(170, 26, 24)) for x in range(60, 2048, 120)]; [d.rectangle([x + 18, 0, x + 26, 256], fill=(236, 96, 84)) for x in range(60, 2048, 120)]; d.rectangle([760, 60, 1290, 196], fill=(250, 226, 60)); T(d, 1025, 128, '雪かき', 120, (30, 28, 28)); b, e = new((250, 226, 60)); T(e, 1024, 128, '前方注意', 220, (30, 28, 28)); return a, b
def b13():   # 初雪
    a = ramp(nz(260, 120, 12) * .6 + Y * .4, [(236, 244, 250), (196, 222, 240), (150, 196, 228)]); d = ImageDraw.Draw(a); r = random.Random(5)
    for _ in range(34):
        x, y, s = r.randint(40, 2000), r.randint(20, 236), r.randint(14, 44)
        for k in range(6): t = k * math.pi / 3; e_ = (x + s * math.cos(t), y + s * math.sin(t)); d.line([(x, y), e_], fill=(255, 255, 255), width=4); [d.line([(x + s * .6 * math.cos(t), y + s * .6 * math.sin(t)), (x + s * .6 * math.cos(t) + s * .32 * math.cos(t + q), y + s * .6 * math.sin(t) + s * .32 * math.sin(t + q))], fill=(255, 255, 255), width=3) for q in (.9, -.9)]
    b, e = new((70, 130, 180)); T(e, 1024, 128, '初 雪', 220, (240, 248, 252)); return a, b
def b14():   # 雪崩
    a = ramp(np.clip(.5 + .5 * np.sin((Y * 1.6 + .35 * np.sin(X * 15) + nz(120, 60, 13) * .5) * 9), 0, 1), [(16, 40, 84), (34, 92, 150), (150, 198, 222), (246, 248, 246)]); d = ImageDraw.Draw(a); r = random.Random(6); [d.ellipse([x, y, x + s, y + s], fill=(250, 250, 248)) for x, y, s in [(r.randint(0, 2040), r.randint(0, 250), r.randint(4, 20)) for _ in range(260)]]
    b, e = new((16, 40, 84)); T(e, 1024, 128, '大声を出すな', 200, (246, 248, 246)); return a, b
def scuff(im, seed):
    r = random.Random(seed); l = Image.new('L', im.size, 0); d = ImageDraw.Draw(l); [d.line([(x, y), (x + w, y + r.uniform(-8, 8))], fill=r.randint(15, 80), width=1) for x, y, w in [(r.random() * 2048, r.random() * 512, r.random() * 120) for _ in range(260)]]; im.paste((225, 230, 235), (0, 0), l); return im
for i in range(1, 15):
    a, b = globals()[f'b{i:02d}'](); im = Image.new('RGB', (W, 512)); im.paste(a, (0, 0)); im.paste(b, (0, 256)); scuff(im, i).save(f'{OUT}/b{i:02d}.webp', quality=82, method=5)

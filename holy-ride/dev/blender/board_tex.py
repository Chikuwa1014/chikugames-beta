"""板の絵（上半分＝表・下半分＝裏）。がたす＝ネリテックの社員旅行の備品、ちんこう＝横綱"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, sys, os, glob
OUT = '/tmp/w/people'; os.makedirs(OUT, exist_ok=True); F = sys.argv[1]
f = lambda s: ImageFont.truetype(F, s)
def scuff(im, n, seed):
    random.seed(seed); l = Image.new('L', im.size, 0); d = ImageDraw.Draw(l)
    for _ in range(n): x, y = random.random() * 2048, random.random() * 512; w = random.random() * 120; d.line([(x, y), (x + w, y + random.uniform(-8, 8))], fill=random.randint(20, 110), width=1)
    im.paste((225, 230, 235), (0, 0), l); return im
im = Image.new('RGB', (2048, 512), (232, 236, 238)); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 2048, 256], fill=(226, 232, 236))
for i in range(9): d.polygon([(120 + i * 210, 0), (170 + i * 210, 0), (90 + i * 210, 256), (40 + i * 210, 256)], fill=(24, 96, 158) if i % 2 else (120, 190, 214))
d.rectangle([680, 60, 1370, 196], fill=(240, 244, 246)); d.text((1025, 105), 'NERITECH', font=f(92), fill=(18, 60, 110), anchor='mm'); d.text((1025, 172), '社員旅行 備品 No.07', font=f(34), fill=(60, 70, 80), anchor='mm')
d.rectangle([0, 256, 2048, 512], fill=(18, 60, 110)); d.text((1024, 384), 'ネリテック', font=f(210), fill=(236, 240, 244), anchor='mm')
for x in (190, 1858): d.ellipse([x - 70, 314, x + 70, 454], fill=(233, 165, 91)); d.ellipse([x - 32, 352, x + 32, 416], fill=(18, 60, 110))
scuff(im, 420, 1).save(OUT + '/board_gatasu.jpg', quality=88)
im = Image.new('RGB', (2048, 512), (16, 15, 17)); d = ImageDraw.Draw(im)
for i in range(40): d.line([(i * 60 - 200, 0), (i * 60 + 60, 256)], fill=(34, 30, 32), width=10)
d.rectangle([0, 112, 2048, 144], fill=(176, 26, 28)); d.text((560, 128), '雲紅亭', font=f(120), fill=(238, 232, 220), anchor='mm', stroke_width=8, stroke_fill=(16, 15, 17)); d.text((1500, 128), '珍光', font=f(130), fill=(238, 232, 220), anchor='mm', stroke_width=8, stroke_fill=(16, 15, 17))
d.rectangle([0, 256, 2048, 512], fill=(186, 28, 28)); d.text((1024, 382), '横 綱', font=f(230), fill=(244, 238, 226), anchor='mm')
scuff(im, 420, 2).save(OUT + '/board_chinko.jpg', quality=88)

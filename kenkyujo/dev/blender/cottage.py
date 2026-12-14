"""サイレント夜：チュートリアルのログハウス（山のキャンプ場・クリスマスの夜）の置き物とふたりの人物。
使い方: /tmp/bl/bvenv/bin/python cottage.py <GLB の出力フォルダ> <確認の絵のフォルダ>（ONLY=tut_kotatsu などで 1 つだけ。ONLY=mockup で部屋の見本の絵だけ）
  GLB:  tut_kotatsu・tut_fridge・tut_can・tut_bed・tut_closet・tut_breaker・tut_window・tut_stove・tut_gatasu・tut_chinko
  画像: ../../assets/tex/tut_logwall.jpg（丸太の壁・1m 四方で 4 本）・tut_floor.jpg（板の床・1.2m 四方）
単位 m・床 Z=0・正面は Blender の -Y（glTF では +Z）。暖かくて少し散らかった山小屋（あとの冷たい施設との対比）。
ゲームが開け閉めする物は名前を残して別メッシュにし、原点をちょうつがいの線に置く（fridge の door・door_freezer、closet の door_l・door_r、breaker の lever）。
木目・布・缶の絵は numpy で作った画像を JPEG で GLB に入れる（Blender 5.3 は画像をファイルに書いて読みなおさないと GLB が空になる）。"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *            # bpy, bmesh, math, OUT（= argv[1]）, mat, hexc, cube, cyl, finish, reset
import numpy as np
from PIL import Image, ImageDraw
from mathutils import Vector, Matrix, Euler, noise as mnoise

PREV = sys.argv[2] if len(sys.argv) > 2 else '/tmp/bl/prev'
os.makedirs(PREV, exist_ok=True)
TEXD = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/tex'))
WORK = os.path.join(PREV, 'work'); os.makedirs(WORK, exist_ok=True)

# ====================== 画像（numpy） ======================
def fbm(seed, lo=2, hi=7, aniso=(1, 1), size=512):
    """継ぎ目なしの雑音(0..1)"""
    rng = np.random.default_rng(seed)
    ky = np.fft.fftfreq(size)[:, None] * size / aniso[0]; kx = np.fft.fftfreq(size)[None, :] * size / aniso[1]
    k = np.sqrt(kx ** 2 + ky ** 2) + 1e-6
    amp = np.where((k >= lo) & (k <= 2 ** hi), 1 / k ** 1.15, 0)
    a = np.real(np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random((size, size)))))
    return (a - a.min()) / (a.max() - a.min() + 1e-9)

def sstep(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)

def rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255

def mixc(a, b, m): return a * (1 - m[..., None]) + b * m[..., None]

def solid(c, size):
    return np.ones((size, size, 1)) * rgb(c)[None, None, :]

def save_jpg(path, arr, q=84):
    Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).save(path, quality=q)

def t_wood(seed, base, dark, size=512, rings=6.0):
    """木目（板の長さ方向＝横）：細い繊維のすじ＋ゆるい年輪のしま＋ときどき節。リアル路線（β0.21.x）で細かくした"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n1 = fbm(seed, 1, 3, (1, .1), size); n3 = fbm(seed + 2, 1, 3, (1, 1), size)
    fib = fbm(seed + 3, 50, 10, (1, .03), size); fib2 = fbm(seed + 4, 14, 9, (1, .05), size)
    gr = .5 + .5 * np.sin(2 * np.pi * (Y * rings * .6 + 1.0 * n1 + .35 * n3))
    t = .28 * gr + .34 * fib + .2 * fib2 + .18 * n3
    col = mixc(solid(dark, size), solid(base, size), sstep(t, .22, .78) * .8 + .2)
    rng = np.random.default_rng(seed + 9)
    for _ in range(2):
        cx, cy = rng.random(), rng.random(); r0 = .02 + .02 * rng.random()
        dx = (X - cx + .5) % 1 - .5; dy = (Y - cy + .5) % 1 - .5; d = np.sqrt((dx / 1.7) ** 2 + dy ** 2); k = np.exp(-(d / r0) ** 2)
        col = mixc(col, solid(dark, size) * .7, .75 * k) * (1 - .15 * k * (.5 + .5 * np.sin(d / r0 * 14)))[..., None]
    return col * (.93 + .12 * n3[..., None])

def t_log(size=1024, rows=4, seed=3):
    """丸太の壁：横に長い丸太を rows 本。丸い断面の陰影・すき間の影・節・ひび。上下左右とも継ぎ目なし"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    tints = [('#9a7650', '#7a5836'), ('#a67f55', '#82603c'), ('#8f6c48', '#6e4e30'), ('#9d7a52', '#7c5a38'), ('#936f4a', '#73522f')]
    col = np.zeros((size, size, 3)); prof = np.zeros((size, size))
    n1 = fbm(seed, 1, 5, (1, .05), size); n2 = fbm(seed + 1, 6, 10, (1, .08), size); n3 = fbm(seed + 2, 2, 4, (1, 1), size)
    for r in range(rows):
        v = (Y * rows - r); m = (v >= 0) & (v < 1)
        vv = np.where(m, v, .5)
        p = np.sqrt(np.clip(1 - (2 * vv - 1) ** 2, 0, 1))             # 丸太の高さ（円）
        prof = np.where(m, p, prof)
        base, dk = tints[r % len(tints)]
        gr = .5 + .5 * np.sin(2 * np.pi * (vv * 3 + 1.1 * n1 + .35 * n3 + r * .37))
        t = .45 * gr + .55 * n2
        c = mixc(solid(dk, size), solid(base, size), sstep(t, .25, .75))
        col = np.where(m[..., None], c, col)
    shade = .5 + .62 * prof ** .9
    shade *= .45 + .55 * sstep(prof, .0, .3)                           # 丸太のあいだの深い影
    col = col * shade[..., None] * (.88 + .24 * n3[..., None])
    # 節
    rng = np.random.default_rng(seed + 7)
    for _ in range(9):
        cx, cy = rng.random(), rng.random(); r0 = .02 + .02 * rng.random()
        dx = np.minimum(np.abs(X - cx), 1 - np.abs(X - cx)); dy = np.minimum(np.abs(Y - cy), 1 - np.abs(Y - cy))
        d = np.sqrt((dx / 1.6) ** 2 + (dy * 1.0) ** 2)
        k = np.exp(-(d / r0) ** 2) * .75 + .25 * np.exp(-(d / (r0 * .5)) ** 2)
        k = k * (.6 + .4 * np.sin(d / r0 * 14) ** 2)
        col *= (1 - .6 * k)[..., None]
    # ひび（横に細長い暗い線）
    cr = fbm(seed + 9, 14, 9, (1, .04), size); col *= (1 - .5 * sstep(cr, .74, .82) * (prof > .35))[..., None]
    return col

def t_floor(size=1024, seed=21):
    """板の床：縦（Y 方向）に長い板が横に 8 枚、板ごとの色むらと継ぎ目、つなぎめ"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 8; pid = np.minimum(np.floor(X * n).astype(int), n - 1); fx = (X * n) % 1
    rng = np.random.default_rng(seed)
    tint = .8 + .35 * rng.random(n)
    off = rng.random(n)
    g1 = fbm(seed, 1, 5, (.06, 1), size); g2 = fbm(seed + 1, 6, 9, (.1, 1), size); g3 = fbm(seed + 2, 2, 4, (1, 1), size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fx * 2 + 1.0 * g1 + .5 * g3))
    t = .4 * gr + .6 * g2
    col = mixc(solid('#7a5632', size), solid('#a67a48', size), sstep(t, .2, .8)) * tint[pid][..., None]
    col = col * (.88 + .24 * g3[..., None])
    # 板のあいだの溝・板の長さ方向のつなぎめ（板ごとに位置がちがう）
    groove = sstep(np.abs(fx - .5), .465, .5)
    seam = np.exp(-(((Y + off[pid]) % 1) / .003) ** 2)
    col *= (1 - .65 * groove - .5 * seam)[..., None]
    col *= (1 - .25 * sstep(fbm(seed + 3, 3, 7, size=size), .6, .9))[..., None]   # 汚れ・すり減り
    return col

def t_fabric(c1, c2, size=512, seed=1, weave=96, pat=None):
    """布の織り目。pat=None は無地（c1 を基本に c2 をうすく混ぜる）"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    wv = .5 + .5 * np.sin(2 * np.pi * X * weave) * np.sin(2 * np.pi * Y * weave)
    n = fbm(seed, 2, 6, size=size); f = fbm(seed + 1, 40, 9, size=size)
    col = mixc(solid(c1, size), solid(c2, size), sstep(n, .35, .8) * .6)
    return col * (.86 + .14 * wv[..., None]) * (.94 + .1 * f[..., None])

def t_quilt(size=512, seed=5):
    """こたつ布団：赤と深い緑の格子（タータンふう）＋白い細い線＋キルティングのふくらみ"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    def bands(a):                    # 1 周期 = 1.0（4 つの帯）
        a = a % 1
        return np.where(a < .30, 1.0, np.where(a < .36, .0, np.where(a < .40, 2.0, np.where(a < .70, .0, np.where(a < .76, 1.0, 3.0)))))
    bx, by = bands(X), bands(Y)
    base = solid('#d23a30', size); green = solid('#2c7a48', size); white = solid('#f1e6c8', size); dark = solid('#5a1210', size)
    def stripe_col(b):
        return np.where(b[..., None] == 1.0, green, np.where(b[..., None] == 2.0, white, np.where(b[..., None] == 3.0, dark, base)))
    cx = stripe_col(bx); cy = stripe_col(by)
    col = .5 * cx + .5 * cy
    col = np.where(((bx == 1.0) & (by == 1.0))[..., None], solid('#1f5c36', size), col)
    wv = .5 + .5 * np.sin(2 * np.pi * X * 128) * np.sin(2 * np.pi * Y * 128)
    puf = .5 + .5 * np.sin(2 * np.pi * X * 4) * np.sin(2 * np.pi * Y * 4)       # キルティングのふくらみ
    st = np.exp(-(((X * 4) % 1 - 0) / .01) ** 2) + np.exp(-(((Y * 4) % 1 - 0) / .01) ** 2)     # ぬい目
    f = fbm(seed, 30, 9, size=size); n = fbm(seed + 1, 2, 5, size=size)
    col = col * (.84 + .16 * wv[..., None]) * (.9 + .15 * puf[..., None]) * (.95 + .1 * n[..., None])
    return col * (1 - .3 * np.clip(st, 0, 1))[..., None]

def t_futon_blue(size=512, seed=8):
    """敷き布団・掛け布団：藍色に白い小さな丸の連なる模様"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    base = solid('#24407a', size)
    cx = (X * 8) % 1 - .5; cy = (Y * 8) % 1 - .5
    d = np.sqrt(cx ** 2 + cy ** 2); ring = sstep(.3, .28, d) * sstep(d, .2, .22)
    cx2 = ((X * 8 + .5) % 1) - .5; cy2 = ((Y * 8 + .5) % 1) - .5
    d2 = np.sqrt(cx2 ** 2 + cy2 ** 2); dot = sstep(.09, .07, d2)
    pat = np.clip(ring * .9 + dot, 0, 1)
    col = mixc(base, solid('#e8e2cf', size), pat * .85)
    wv = .5 + .5 * np.sin(2 * np.pi * X * 96) * np.sin(2 * np.pi * Y * 96)
    n = fbm(seed, 2, 6, size=size)
    return col * (.84 + .16 * wv[..., None]) * (.86 + .24 * n[..., None])

def t_blanket(size=512, seed=9):
    """白い掛け布団（うすい灰のしまとやわらかい織り）。モダンな内装"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    f = fbm(seed, 60, 9, size=size); n = fbm(seed + 1, 2, 6, size=size)
    wv = .5 + .5 * np.sin(2 * np.pi * X * 96) * np.sin(2 * np.pi * Y * 96)
    col = solid('#f3f1ea', size) * (.9 + .1 * f[..., None]) * (.9 + .12 * n[..., None]) * (.94 + .06 * wv[..., None])
    stripe = sstep(np.abs(((Y * 6) % 1) - .5), .46, .5) * .12
    return col * (1 - stripe[..., None])

def t_grey(size=512, seed=17):
    """グレーの布（ソファ）：太い織り目"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    f = fbm(seed, 60, 9, size=size); n = fbm(seed + 1, 2, 6, size=size)
    wv = .5 + .5 * np.sin(2 * np.pi * X * 64) * np.sin(2 * np.pi * Y * 64) + .3 * (.5 + .5 * np.sin(2 * np.pi * Y * 32))
    col = mixc(solid('#5b5e63', size), solid('#7a7d82', size), sstep(n, .3, .8) * .5) * (.82 + .2 * f[..., None]) * (.86 + .14 * wv[..., None])
    return col

def t_can(kind, w=512, h=256):
    """ビール缶の絵（商品名・ロゴなし。アルミの首と底・金のなみ線・ちくわの輪切りの模様）。u＝ぐるっと一周、v＝上が 1"""
    im = Image.new('RGB', (w, h), '#1f4a8c' if kind == 0 else '#8c1f24'); d = ImageDraw.Draw(im)
    body = '#1f4a8c' if kind == 0 else '#8c1f24'
    gold = '#e3b23c'; silver = '#c9ccd0'
    top, bot = int(h * .12), int(h * .90)
    d.rectangle([0, 0, w, top], fill=silver); d.rectangle([0, bot, w, h], fill=silver)
    for i in range(0, w, 2): d.line([(i, top - 1), (i, top + 2)], fill='#9aa0a6')
    # 金のなみ線
    for off, wd, col in ((int(h * .40), 9, gold), (int(h * .68), 5, '#f4efe2')):
        pts = [(x, off + 9 * math.sin(2 * math.pi * x / (w / 4))) for x in range(0, w + 1, 4)]
        d.line(pts, fill=col, width=wd)
    # ちくわの輪切り（2 か所）
    for cx in (int(w * .25), int(w * .75)):
        cy = int(h * .54)
        d.ellipse([cx - 44, cy - 44, cx + 44, cy + 44], fill=gold)
        d.ellipse([cx - 36, cy - 36, cx + 36, cy + 36], fill='#f2d9a0' if kind == 0 else '#f0e4c8')
        d.ellipse([cx - 14, cy - 14, cx + 14, cy + 14], fill=body)
        d.ellipse([cx - 44, cy - 44, cx + 44, cy + 44], outline='#7a5a1a', width=2)
    # 小さなひし形の飾り
    for x in range(0, w, 32):
        y = int(h * .24)
        d.polygon([(x + 16, y - 7), (x + 23, y), (x + 16, y + 7), (x + 9, y)], fill=gold)
        y = int(h * .82)
        d.polygon([(x + 16, y - 6), (x + 22, y), (x + 16, y + 6), (x + 10, y)], fill='#f4efe2')
    a = np.asarray(im, float) / 255
    # 缶のたて方向のつや（左右のハイライト）
    x = np.linspace(0, 1, w)[None, :, None]; a = a * (.9 + .12 * np.sin(2 * np.pi * x * 2))
    return a

def t_bag(kind, w=256, h=384):
    """スナック袋の絵（商品名なし。ぎざぎざの星・大きな丸・しま）"""
    c = {0: ('#c8302a', '#f2c230', '#f5ecd0'), 1: ('#2f7a45', '#f4efe2', '#e8b73c'), 2: ('#e0a82c', '#b8281f', '#fff4d6')}[kind]
    im = Image.new('RGB', (w, h), c[0]); d = ImageDraw.Draw(im)
    for y in range(0, h, 24): d.rectangle([0, y, w, y + 6], fill=c[1] if kind != 1 else '#256a39')
    cx, cy, R = w // 2, int(h * .5), int(w * .36)
    pts = []
    for i in range(24):
        r = R if i % 2 == 0 else R * .72
        a = math.pi * 2 * i / 24; pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d.polygon(pts, fill=c[1])
    d.ellipse([cx - R * .55, cy - R * .55, cx + R * .55, cy + R * .55], fill=c[2], outline=c[0], width=4)
    d.ellipse([cx - R * .22, cy - R * .22, cx + R * .22, cy + R * .22], fill=c[0])
    d.rectangle([0, 0, w, int(h * .06)], fill=c[2]); d.rectangle([0, int(h * .94), w, h], fill=c[2])
    return np.asarray(im, float) / 255

TEXFILES = {}
import props as _props
_props.BEV_K = 1.5; _props.BEV_SEG = 2      # 面取りは 3 分割（かどがなめらかに光る）

def nrm_h(h, k=4.0):
    """高さ（0..1）から法線マップ（OpenGL ふう）"""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    n = np.dstack((-gx * k * h.shape[0] / 256, gy * k * h.shape[0] / 256, np.ones_like(h)))
    n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5

def t_enamel(size=512, seed=61, base='#f3f4f3', edge='#e1e3e3'):
    """冷蔵庫・ブレーカーなどの塗装：ほんのり黄ばんだ白＋たれ・すり傷・水あか。法線は細かいゆず肌"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n1 = fbm(seed, 2, 5, size=size); n2 = fbm(seed + 1, 30, 9, size=size); st = fbm(seed + 2, 4, 9, (1, .12), size)
    col = mixc(solid(base, size), solid(edge, size), sstep(n1, .35, .85) * .6) * (.95 + .08 * n2[..., None])
    col *= (1 - .08 * sstep(st, .62, .9) * (1 - Y * .4))[..., None]                   # 縦の水あかのすじ
    sc = fbm(seed + 3, 40, 10, (.2, 1), size); col = mixc(col, solid('#8a8a84', size), .35 * sstep(sc, .78, .88))   # すり傷
    col *= (1 - .3 * sstep(Y, .9, 1.0))[..., None]
    h = .5 * n2 + .5 * fbm(seed + 4, 80, 10, size=size)
    return col, nrm_h(h, 1.6)

def t_rug(size=512, seed=71):
    """ウールの敷物：赤地にくすんだ金とこげ茶の菱形もよう、ふちにしま。毛足のざらつき"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    base = solid('#8c2b22', size)
    cx = (X * 3) % 1 - .5; cy = (Y * 3) % 1 - .5
    d = np.abs(cx) + np.abs(cy)
    dia = sstep(.38, .34, d) * sstep(d, .26, .30)          # 菱形の輪
    dia2 = sstep(.17, .15, d)
    col = mixc(base, solid('#d4a24c', size), dia * .9)
    col = mixc(col, solid('#2c1a14', size), dia2 * .85)
    col = mixc(col, solid('#e6d6b0', size), sstep(.045, .03, np.abs(d - .46)) * .6)
    f = fbm(seed, 80, 10, size=size); f2 = fbm(seed + 1, 3, 6, size=size)
    col *= (.82 + .3 * f[..., None]) * (.9 + .2 * f2[..., None])
    return col, nrm_h(f * .8 + .2 * f2, 1.5)

def t_mikan(size=256, seed=73):
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    f = fbm(seed, 30, 8, size=size); n = fbm(seed + 1, 2, 5, size=size)
    col = mixc(solid('#e8791a', size), solid('#f2a02e', size), sstep(n, .3, .8)) * (.88 + .22 * f[..., None])
    return col, nrm_h(f, 2.5)

def t_manga(size=512, seed=81):
    """原稿用紙：枠線・コマ割り・描きこみ（線画）・吹き出し・トーン。白に近い紙"""
    im = Image.new('RGB', (size, int(size * 1.414)), '#f4f1e8'); d = ImageDraw.Draw(im); W, H = im.size; rnd = random.Random(seed)
    d.rectangle([W * .09, H * .07, W * .91, H * .93], outline='#7fa0d8', width=1)            # 水色の枠（内枠）
    d.rectangle([W * .14, H * .11, W * .86, H * .89], outline='#7fa0d8', width=1)
    for i in range(1, 8): d.line([(0, H * .07 + i * 8), (W * .06, H * .07 + i * 8)], fill='#b8c8ea', width=1)
    # コマ
    panels = [(.15, .12, .85, .38), (.15, .40, .50, .62), (.52, .40, .85, .62), (.15, .64, .85, .88)] if seed % 2 else [(.15, .12, .50, .42), (.52, .12, .85, .42), (.15, .44, .85, .66), (.15, .68, .50, .88), (.52, .68, .85, .88)]
    for (x0, y0, x1, y1) in panels:
        x0, y0, x1, y1 = x0 * W, y0 * H, x1 * W, y1 * H
        d.rectangle([x0, y0, x1, y1], outline='#222222', width=2)
        # 人物らしき線画：頭の円・体の線・髪の流れ
        cx = x0 + (x1 - x0) * rnd.uniform(.3, .7); cy = y0 + (y1 - y0) * .42; r = min(x1 - x0, y1 - y0) * .2
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline='#333', width=2)
        for k in range(5): d.arc([cx - r * 1.1, cy - r * 1.2, cx + r * 1.1, cy + r * .6], 200 + k * 25, 250 + k * 25, fill='#222', width=2)
        d.line([(cx - r * .5, cy - r * .1), (cx - r * .2, cy - r * .05)], fill='#333', width=2); d.line([(cx + r * .2, cy - r * .05), (cx + r * .5, cy - r * .1)], fill='#333', width=2)
        d.line([(cx, cy + r), (cx - r * .3, y1 - 3)], fill='#333', width=2); d.line([(cx, cy + r), (cx + r * .6, y1 - 3)], fill='#333', width=2)
        if rnd.random() < .6:                                                              # 吹き出し
            bx, by = x0 + (x1 - x0) * rnd.uniform(.05, .5), y0 + 6
            d.ellipse([bx, by, bx + (x1 - x0) * .38, by + (y1 - y0) * .26], fill='#ffffff', outline='#222', width=2)
            for k in range(3): d.line([(bx + 14, by + 12 + k * 7), (bx + (x1 - x0) * .38 - 14, by + 12 + k * 7)], fill='#555', width=1)
        if rnd.random() < .5:                                                              # スクリーントーン
            for yy in range(int(y0 + 4), int(y1 - 3), 5):
                for xx in range(int(x0 + 4 + (yy % 10) // 2), int(x1 - 3), 5):
                    if xx > cx + r * .3 and yy > cy + r * 1.3: d.point((xx, yy), fill='#666')
    a = np.asarray(im, float) / 255; a = np.clip(a, 0, 1)
    return a

def t_cover(i, size=256, seed=90):
    """同人誌の表紙：派手なベタ塗り＋ちくわと星のタイトルロゴふうの図形（文字は入れない）"""
    cols = [('#e8447a', '#ffd34a', '#2a2b5a'), ('#3aa0e0', '#fff2b0', '#1c2a4a'), ('#7a4ac8', '#ff9acb', '#fff'), ('#2f9a6a', '#ffe08a', '#10281c')][i % 4]
    im = Image.new('RGB', (size, int(size * 1.41)), cols[0]); d = ImageDraw.Draw(im); W, H = im.size
    for k in range(0, H, 14): d.line([(0, k), (W, k - 30)], fill=cols[1] if k % 28 == 0 else cols[0], width=3)
    d.ellipse([W * .18, H * .2, W * .82, H * .62], fill=cols[2]); d.ellipse([W * .28, H * .27, W * .72, H * .55], fill=cols[1])
    d.rectangle([W * .08, H * .72, W * .92, H * .88], fill='#fff'); d.rectangle([W * .12, H * .76, W * .6, H * .79], fill=cols[2]); d.rectangle([W * .12, H * .81, W * .45, H * .83], fill='#888')
    d.rectangle([0, 0, W - 1, H - 1], outline='#111', width=3)
    return np.asarray(im, float) / 255

def t_frost(size=256, seed=95):
    """窓の霜：すみとふちほど白く、羽のような結晶のむら。RGBA（アルファが霜の濃さ）"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    dx = np.minimum(X, 1 - X); dy = np.minimum(Y, 1 - Y)
    edge = np.exp(-(np.minimum(dx * 1.0, dy * 1.4) / .06) ** 1.2)                  # ふち
    corner = np.exp(-((np.hypot(dx, dy)) / .24) ** 1.6)                              # すみ
    cr = fbm(seed, 6, 9, size=size); fe = fbm(seed + 1, 20, 9, (1, .4), size); fe2 = fbm(seed + 2, 20, 9, (.4, 1), size)
    crystal = sstep(.55 * cr + .25 * fe + .25 * fe2, .45, .78)
    a = np.clip((.55 * corner + .55 * edge) * (.15 + .9 * crystal) + .03 * cr, 0, .92)
    rgb_ = np.ones((size, size, 3)) * np.array([.9, .95, 1.0]) * (.9 + .1 * fe[..., None])
    return np.dstack((np.clip(rgb_, 0, 1), a))

def t_cardboard(size=256, seed=77):
    f = fbm(seed, 2, 6, size=size); l = fbm(seed + 1, 20, 9, (1, .1), size)
    return mixc(solid('#a67c4e', size), solid('#c29a68', size), sstep(f, .3, .8)) * (.9 + .15 * l[..., None])

def t_fabric_n(c1, c2, seed, weave, size=512, pat=None):
    col = t_fabric(c1, c2, size=size, seed=seed, weave=weave)
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    h = .5 + .5 * np.sin(2 * np.pi * X * weave) * np.sin(2 * np.pi * Y * weave) + .4 * fbm(seed + 3, 30, 9, size=size)
    return col, nrm_h(h / h.max(), 2.0)

def make_textures():
    """画像を全部作って WORK に JPEG で書く（GLB 用。色 512・法線 256 で、GLB を小さく）。丸太の壁・床・天井・戸の画像（assets/tex）は tut_room.py が作る"""
    os.makedirs(TEXD, exist_ok=True)
    wa = t_wood(11, '#e6c796', '#c9a46f', 512); wb = t_wood(23, '#efd5a8', '#d4b07c', 512, rings=9); wd = t_wood(31, '#d3ae78', '#b38c58', 512, rings=5)   # 明るい松・杉（モダンな内装）
    def wn(a, k=1.6):                       # 木の法線：色のすじを高さに
        h = a.mean(axis=2); h = (h - h.min()) / (h.max() - h.min() + 1e-9); return nrm_h(h, k)
    quilt = t_quilt(); futon = t_futon_blue(); blanket = t_blanket()
    ca = t_fabric('#c7872a', '#8f5a1a', seed=41); cb = t_fabric('#2a4a7a', '#162a4c', seed=43); sheet = t_fabric('#e9e2cf', '#cfc4a6', seed=47, weave=128)
    enam, enam_n = t_enamel(); enam_r = t_enamel(seed=63, base='#9a3220', edge='#5e1c10')[0]; rug, rug_n = t_rug(); mik, mik_n = t_mikan()
    tex = {'wood_a': wa, 'wood_b': wb, 'wood_dark': wd, 'quilt': quilt, 'futon': futon, 'blanket': blanket, 'cush_a': ca, 'cush_b': cb, 'sheet': sheet, 'curtain': t_fabric('#efe6d2', '#d8ccb0', size=512, seed=51, weave=64), 'grey': t_grey(),
           'enamel': enam, 'enamel_r': enam_r, 'rug': rug, 'mikan': mik, 'manga1': t_manga(512, 81), 'manga2': t_manga(512, 82), 'cover0': t_cover(0), 'cover1': t_cover(1), 'cover2': t_cover(2), 'cover3': t_cover(3), 'cardboard': t_cardboard(),
           'can0': t_can(0), 'can1': t_can(1), 'bag0': t_bag(0), 'bag1': t_bag(1), 'bag2': t_bag(2)}
    norms = {'wood_a': wn(wa), 'wood_b': wn(wb), 'wood_dark': wn(wd), 'enamel': enam_n, 'enamel_r': enam_n, 'rug': rug_n, 'mikan': mik_n,
             'quilt': nrm_h((quilt.mean(axis=2) - quilt.mean()) * .6 + .5, 3.0), 'blanket': nrm_h(blanket.mean(axis=2), 2.0), 'futon': nrm_h(futon.mean(axis=2) * .5 + .3, 2.0),
             'sheet': nrm_h(sheet.mean(axis=2), 2.0), 'cush_a': nrm_h(ca.mean(axis=2), 2.0), 'cush_b': nrm_h(cb.mean(axis=2), 2.0), 'curtain': nrm_h(tex['curtain'].mean(axis=2), 2.0), 'grey': nrm_h(tex['grey'].mean(axis=2), 2.5)}
    fr = t_frost(); Image.fromarray((fr * 255).astype(np.uint8), 'RGBA').save(f'{WORK}/tut_frost.png'); TEXFILES['frost'] = f'{WORK}/tut_frost.png'
    for k, a in tex.items():
        p = f'{WORK}/tut_{k}.jpg'
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
        if k.startswith('can'): im = im.resize((384, 192), Image.LANCZOS)         # GLB を小さくするため画像は小さめ
        elif k.startswith('bag'): im = im.resize((192, 288), Image.LANCZOS)
        elif k.startswith('manga') or k.startswith('cover'): pass
        elif k in ('mikan', 'cardboard'): im = im.resize((192, 192), Image.LANCZOS)
        else: im = im.resize((512, 512), Image.LANCZOS)
        im.save(p, quality=76); TEXFILES[k] = p
    for k, a in norms.items():
        p = f'{WORK}/tut_{k}_n.jpg'; im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS); im.save(p, quality=72); TEXFILES[k + '_n'] = p
    print('textures ok')

# ====================== 材質・メッシュの道具 ======================
def img(k):
    for i in bpy.data.images:
        if i.name == f'tut_{k}.jpg': return i
    i = bpy.data.images.load(TEXFILES[k]); i.pack(); return i

def tmat(name, k, rough=.7, metal=0., tint=None, ns=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = img(k); L.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if k + '_n' in TEXFILES:
        tn = N.new('ShaderNodeTexImage'); tn.image = img(k + '_n'); tn.image.colorspace_settings.name = 'Non-Color'
        nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = ns
        L.new(tn.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    m.use_backface_culling = False
    return m

def frost_mat():
    m = bpy.data.materials.new('mat_frost'); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    i = bpy.data.images.load(TEXFILES['frost']); i.alpha_mode = 'STRAIGHT'; i.pack()
    t = N.new('ShaderNodeTexImage'); t.image = i; L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = .5
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    if hasattr(m, 'blend_method'):
        try: m.blend_method = 'BLEND'
        except Exception: pass
    m.use_backface_culling = False
    return m

def amat(name, col, alpha, rough=.05):
    m = mat(name, col, rough); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Alpha'].default_value = alpha
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    if hasattr(m, 'blend_method'):
        try: m.blend_method = 'BLEND'
        except Exception: pass
    m.use_backface_culling = False
    return m

def glow(name, col, es=3.0):
    m = mat(name, col, .5, 0, emit=col); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = es
    return m

def smooth(ob, ang=40):
    for p in ob.data.polygons: p.use_smooth = True
    if hasattr(ob.data, 'set_sharp_from_angle'): ob.data.set_sharp_from_angle(angle=math.radians(ang))

def put(name, me, m=None, ang=40, sm=True):
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if m is not None: ob.data.materials.append(m)
    if sm: smooth(ob, ang)
    return ob

def build(name, verts, faces, m, uvs=None, ang=40, sm=True):
    """頂点・面の一覧から作る。uvs は頂点ごとの (u,v)"""
    bm = bmesh.new(); vv = [bm.verts.new(v) for v in verts]
    for f in faces:
        try: bm.faces.new([vv[i] for i in f])
        except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if uvs:
        lay = bm.loops.layers.uv.new('UVMap')
        for f in bm.faces:
            for l in f.loops: l[lay].uv = uvs[l.vert.index]
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return put(name, me, m, ang, sm)

def uvbox(ob, size=1.0):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.cube_project(cube_size=size, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

def tcube(name, size, loc, m, tile=.5, bevel=.004, rot=(0, 0, 0)):
    """画像つきの箱（画像の 1 枚ぶん = tile メートル）"""
    ob = cube(name, size, loc, m, bevel, rot); uvbox(ob, tile); return ob

def blob(name, c, r, m, seg=16, rings=10, rot=(0, 0, 0), nz=0.0, seed=0, ang=60):
    """だ円体。nz があると雑音でゆがむ"""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    R = Euler(rot).to_matrix()
    for v in bm.verts:
        co = Vector(v.co)
        if nz: co *= 1 + nz * mnoise.noise(co * 1.7 + Vector((seed, seed * .7, seed * 1.3)))
        v.co = R @ Vector((co.x * r[0], co.y * r[1], co.z * r[2])) + Vector(c)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return put(name, me, m, ang)

def tube(name, a, b, r0, r1, m, seg=12, cap=True, ang=60):
    """円すい台（a から b へ、半径 r0→r1）＋両はしの丸い帽子"""
    a = Vector(a); b = Vector(b); d = b - a; L = d.length
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, cap_tris=False, segments=seg, radius1=r0, radius2=r1, depth=L)
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
    for v in bm.verts: v.co = rot @ v.co + (a + b) / 2
    if cap:
        for p, r in ((a, r0), (b, r1)):
            s = bmesh.new(); bmesh.ops.create_uvsphere(s, u_segments=seg, v_segments=max(4, seg // 2), radius=r)
            for v in s.verts: v.co = v.co + p
            tmp = bpy.data.meshes.new('t'); s.to_mesh(tmp); s.free(); bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return put(name, me, m, ang)

def lathe(name, prof, m, seg=24, uvh=None, deform=None, ang=45):
    """回転体。prof=[(半径, 高さ)…]。半径 0 の点はひとつの頂点。uvh があれば u=一周・v=高さ/uvh の UV を付ける。deform(x,y,z) で形をゆがめる"""
    verts = []; rows = []
    for (r, z) in prof:
        if r <= 1e-9:
            verts.append((0, 0, z)); rows.append([len(verts) - 1] * seg)
        else:
            idx = []
            for k in range(seg):
                a = 2 * math.pi * k / seg; verts.append((r * math.cos(a), r * math.sin(a), z)); idx.append(len(verts) - 1)
            rows.append(idx)
    faces = []
    for i in range(len(prof) - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            q = [rows[i][k], rows[i][k2], rows[i + 1][k2], rows[i + 1][k]]
            if prof[i][0] <= 1e-9: q = [rows[i][k], rows[i + 1][k2], rows[i + 1][k]]
            elif prof[i + 1][0] <= 1e-9: q = [rows[i][k], rows[i][k2], rows[i + 1][k]]
            faces.append(q)
    if deform: verts = [deform(*v) for v in verts]
    bm = bmesh.new(); vv = [bm.verts.new(v) for v in verts]; lay = bm.loops.layers.uv.new('UVMap') if uvh else None
    for f in faces:
        try: bm.faces.new([vv[i] for i in f])
        except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if uvh:
        for f in bm.faces:
            us = []
            for l in f.loops:
                co = l.vert.co; us.append(math.atan2(co.y, co.x) / (2 * math.pi) % 1.0 if (abs(co.x) + abs(co.y) > 1e-6) else None)
            known = [u for u in us if u is not None]
            if known and max(known) - min(known) > .5: us = [(u + 1 if (u is not None and u < .5) else u) for u in us]
            mean = sum(u for u in us if u is not None) / max(1, len(known))
            for l, u in zip(f.loops, us):
                l[lay].uv = (mean if u is None else u, min(1, max(0, prof_z_to_v(l.vert, uvh))))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return put(name, me, m, ang)

def prof_z_to_v(v, uvh): return v.co.z / uvh

def densify(prof, n=3):
    out = []
    for i in range(len(prof) - 1):
        for k in range(n):
            t = k / n; out.append((prof[i][0] * (1 - t) + prof[i + 1][0] * t, prof[i][1] * (1 - t) + prof[i + 1][1] * t))
    out.append(prof[-1]); return out

def grid(name, P, m, uvf=None, closed=False, flip=False, ang=50, sm=True):
    """P[行 i][列 j] = 3D 点。面は (i,j)-(i,j+1)-(i+1,j+1)-(i+1,j)。closed なら列が輪になる。uvf(i, j) -> (u, v)"""
    nv = len(P); nu = len(P[0]); verts = [tuple(p) for row in P for p in row]
    bm = bmesh.new(); vv = [bm.verts.new(v) for v in verts]; lay = bm.loops.layers.uv.new('UVMap')
    fl = []
    for i in range(nv - 1):
        for j in range(nu if closed else nu - 1):
            j2 = (j + 1) % nu
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            ids = [i * nu + j, i * nu + j2, (i + 1) * nu + j2, (i + 1) * nu + j]
            if flip: ids = ids[::-1]; q = q[::-1]
            try: f = bm.faces.new([vv[k] for k in ids])
            except ValueError: continue
            for l, (qi, qj) in zip(f.loops, q): l[lay].uv = uvf(qi, qj) if uvf else (qj / (nu - 1), qi / (nv - 1))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if m is not None: ob.data.materials.append(m)
    return ob, sm, ang

def gridob(name, P, m, uvf=None, closed=False, flip=False, ang=50):
    ob, sm, a = grid(name, P, m, uvf, closed, flip, ang)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    smooth(ob, ang); return ob

def join(objs, name=None):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    if name: bpy.context.active_object.name = name
    return bpy.context.active_object

def set_origin(ob, p):
    """原点を p（ワールド）に置く。形は動かさない"""
    p = Vector(p); ob.data.transform(Matrix.Translation(-p)); ob.location = p

def export_glb(name, keep=(), q=66, fmt='JPEG'):
    """名前を残す物（keep）以外を 1 つに合わせて GLB に書く"""
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    rest = [o for o in objs if o.name not in keep]
    bpy.ops.object.select_all(action='DESELECT')
    for o in rest: o.select_set(True)
    if rest:
        bpy.context.view_layer.objects.active = rest[0]; bpy.ops.object.join(); rest[0].name = name
    bpy.ops.object.select_all(action='DESELECT')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_image_format=fmt, export_jpeg_quality=q)
    tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
    for o in objs:
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            for k in range(3): mn[k] = min(mn[k], w[k]); mx[k] = max(mx[k], w[k])
    kb = os.path.getsize(f'{OUT}/{name}.glb') / 1024
    print(f'{name}: {tris} tris, {kb:.0f} KB, objs {[o.name for o in objs]}, x {mn.x:.2f}..{mx.x:.2f} y {mn.y:.2f}..{mx.y:.2f} z {mn.z:.2f}..{mx.z:.2f}')
    return tris, kb

def lights_and_cam(target, dist, az, el, w=640, h=640, lens=50, energy=2.6, warm=True):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.device = 'CPU'
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.resolution_x = w; sc.render.resolution_y = h
    sc.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs[0].default_value = (.3, .28, .27, 1)
    for nm, e, size, loc, rot, col in (('k', 160 * energy, 3, (-2, -3, 3.5), (50, 0, -30), (1, .93, .82)), ('f', 60 * energy, 3, (3, -2, 1.5), (70, 0, 60), (.85, .9, 1))):
        ld = bpy.data.lights.new(nm, 'AREA'); ld.energy = e; ld.size = size; ld.color = col
        lo = bpy.data.objects.new(nm, ld); sc.collection.objects.link(lo); lo.location = loc; lo.rotation_euler = tuple(math.radians(x) for x in rot)
    cam = bpy.data.cameras.new('c'); cam.lens = lens
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    a, e = math.radians(az), math.radians(el); t = Vector(target)
    co.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()

def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

def floor_plane(size=6, col='#5a4a3a'):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, -.001)); f = bpy.context.active_object; f.name = 'prevfloor'
    f.data.materials.append(mat('prevfloor', hexc(col), .9)); return f

def preview(name, target, dist, az=-35, el=20, w=640, h=640, **kw):
    """確認の絵：書き出したあと、同じ場面にゆかとライトを足して Cycles で描く。プレビュー用のゆかは GLB のあとで足す"""
    floor_plane(col='#8a735a'); lights_and_cam(target, dist, az, el, w, h, **kw); render(f'{PREV}/{name}.png')

# ====================== 材質の表（シーンごとに 1 回ずつ作る） ======================
_MC = {}
MT = {
    'paint_w':  lambda: mat('mat_paint_white', hexc('#f4f3ee'), .45, 0),
    'grey':     lambda: tmat('mat_sofa_grey', 'grey', .95, ns=1.5),
    'wood_a':   lambda: tmat('mat_wood', 'wood_a', .62),
    'wood_b':   lambda: tmat('mat_wood_light', 'wood_b', .6),
    'wood_dk':  lambda: tmat('mat_wood_dark', 'wood_dark', .55),
    'quilt':    lambda: tmat('mat_quilt', 'quilt', .95),
    'futon':    lambda: tmat('mat_futon', 'futon', .95),
    'blanket':  lambda: tmat('mat_blanket', 'blanket', .95),
    'cush_a':   lambda: tmat('mat_cushion_a', 'cush_a', .95),
    'cush_b':   lambda: tmat('mat_cushion_b', 'cush_b', .95),
    'sheet':    lambda: tmat('mat_sheet', 'sheet', .95),
    'curtain':  lambda: tmat('mat_curtain', 'curtain', .95),
    'can0':     lambda: tmat('mat_can_blue', 'can0', .3, .3),
    'can1':     lambda: tmat('mat_can_red', 'can1', .3, .3),
    'bag0':     lambda: tmat('mat_bag_red', 'bag0', .5),
    'bag1':     lambda: tmat('mat_bag_green', 'bag1', .5),
    'bag2':     lambda: tmat('mat_bag_gold', 'bag2', .5),
    'alu':      lambda: mat('mat_aluminum', hexc('#bfc3c7'), .3, 1.),
    'steel':    lambda: mat('mat_steel', hexc('#8a8e90'), .4, 1.),
    'dark':     lambda: mat('mat_dark', hexc('#1a1816'), .55, .1),
    'black':    lambda: mat('mat_black', hexc('#0e0d0c'), .5, 0),
    'glass_g':  lambda: mat('mat_glass_green', hexc('#2f5a3a'), .12),
    'label':    lambda: mat('mat_label', hexc('#e9dfc4'), .8),
    'red':      lambda: mat('mat_red', hexc('#b8281f'), .6),
    'red_dk':   lambda: mat('mat_red_dark', hexc('#7a1a14'), .6),
    'white':    lambda: mat('mat_white', hexc('#f1ede3'), .75),
    'ceramic':  lambda: mat('mat_ceramic', hexc('#eee8d6'), .3),
    'ceramic_b':lambda: mat('mat_ceramic_blue', hexc('#2c4f86'), .3),
    'green':    lambda: mat('mat_green', hexc('#2f6b3a'), .7),
    'edamame':  lambda: mat('mat_edamame', hexc('#6e9a3a'), .6),
    'karaage':  lambda: mat('mat_karaage', hexc('#b8742a'), .65),
    'gold':     lambda: mat('mat_gold', hexc('#e3b23c'), .35, 1.),
    'star':     lambda: glow('mat_star', hexc('#ffd34a'), 2.5),
    'led_r':    lambda: glow('mat_led_red', hexc('#ff3b2a'), 3),
    'led_g':    lambda: glow('mat_led_green', hexc('#4dff7a'), 3),
    'led_b':    lambda: glow('mat_led_blue', hexc('#4aa0ff'), 3),
    'glow':     lambda: glow('mat_glow', hexc('#ff6a14'), 1.6),
    'fridge':   lambda: tmat('mat_fridge', 'enamel', .36, .0, ns=.6),
    'rug':      lambda: tmat('mat_rug', 'rug', .98, ns=1.2),
    'mikan':    lambda: tmat('mat_mikan', 'mikan', .55, ns=1.5),
    'manga1':   lambda: tmat('mat_manga1', 'manga1', .9),
    'manga2':   lambda: tmat('mat_manga2', 'manga2', .9),
    'cover0':   lambda: tmat('mat_cover0', 'cover0', .5), 'cover1': lambda: tmat('mat_cover1', 'cover1', .5), 'cover2': lambda: tmat('mat_cover2', 'cover2', .5), 'cover3': lambda: tmat('mat_cover3', 'cover3', .5),
    'cardboard': lambda: tmat('mat_cardboard', 'cardboard', .9),
    'fridge_in':lambda: mat('mat_fridge_in', hexc('#dfe8ec'), .4),
    'rubber':   lambda: mat('mat_rubber', hexc('#2a2a2a'), .8),
    'metal_gy': lambda: mat('mat_metal_grey', hexc('#7d8082'), .5, .6),
    'paper':    lambda: mat('mat_paper', hexc('#f0e6c8'), .9),
    'pink':     lambda: mat('mat_pink', hexc('#e48aa0'), .7),
    'yellow':   lambda: mat('mat_yellow', hexc('#e3c43a'), .7),
    'blue':     lambda: mat('mat_blue', hexc('#2f6aa8'), .7),
    'glass':    lambda: amat('mat_glass', hexc('#aecde0'), .24, .03),
    'snow':     lambda: mat('mat_snow', hexc('#eef3fa'), .9),
    'kettle':   lambda: mat('mat_kettle', hexc('#c9ccd0'), .28, .9),
    'stove_r':  lambda: mat('mat_stove', hexc('#d6d3c8'), .5, .25),
    'skin':     lambda: mat('mat_skin', hexc('#e8bf9c'), .65),
    'skin_t':   lambda: mat('mat_skin_tan', hexc('#d3946a'), .65),
    'cheek':    lambda: mat('mat_cheek', hexc('#e0705f'), .7),
    'eyew':     lambda: mat('mat_eye_white', hexc('#f4f2ec'), .35),
    'hair_g':   lambda: mat('mat_hair_gatasu', hexc('#2a1e16'), .8),
    'hair_c':   lambda: mat('mat_hair_chinko', hexc('#16110e'), .85),
    'hoodie':   lambda: tmat('mat_hoodie', 'hoodie', .95) if 'hoodie' in TEXFILES else mat('mat_hoodie', hexc('#5b6b78'), .95),
    'pants_g':  lambda: mat('mat_sweatpants', hexc('#4a4d52'), .95),
    'sock':     lambda: mat('mat_sock', hexc('#e7e2d6'), .95),
    'frame_g':  lambda: mat('mat_glasses_frame', hexc('#101010'), .35, .3),
    'fund':     lambda: mat('mat_fundoshi', hexc('#f2eee4'), .92),
    'towel':    lambda: mat('mat_towel', hexc('#f4f1e8'), .95),
}
def M(n):
    if n not in _MC: _MC[n] = MT[n]()
    return _MC[n]

def new_scene():
    reset(); _MC.clear()

def scene_diff(fn, *a, **k):
    before = set(bpy.data.objects)
    fn(*a, **k)
    return [o for o in bpy.data.objects if o not in before and o.type == 'MESH']

def xf(obs, loc=(0, 0, 0), rot=(0, 0, 0), keep_origin=()):
    """物のかたまり obs を、原点まわりに rot（ラジアン）回してから loc へ動かし、形に焼きこむ（keep_origin の名前の物は、原点＝ちょうつがいを保ったまま動かす）"""
    R = Euler(rot).to_matrix().to_4x4(); W = Matrix.Translation(Vector(loc)) @ R
    keep = [o for o in obs if o.name.split('.')[0] in keep_origin]; rest = [o for o in obs if o not in keep]
    bpy.ops.object.select_all(action='DESELECT')
    for o in rest: o.select_set(True)
    if rest:
        bpy.context.view_layer.objects.active = rest[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for o in rest: o.data.transform(W)
    for o in keep:
        o.location = W @ o.location; o.rotation_euler = Euler(rot)

# ====================== 缶・袋・びん・皿 ======================
CAN_H = .122
def can_prof(dense=1):
    p = [(0, .0045), (.022, .0045), (.0265, .0008), (.0308, .0), (.0326, .008), (.0332, .018), (.0332, .098), (.0318, .107), (.0286, .1125), (.0268, .1165), (.0279, .1198), (.0256, .1198), (.0249, .1176), (0, .1176)]
    return densify(p, dense) if dense > 1 else p

def can_obj(name, kind=0, c=(0, 0, 0), rot=(0, 0, 0), crush=0.0, seed=0, seg=16):
    """ビール缶 1 本（ふつう crush=0、つぶれた缶 crush=.6〜1）。原点＝底の中心。UV は一周が u、上が v=1"""
    m = M('can%d' % kind)
    def df(x, y, z):
        if not crush: return (x, y, z)
        t = z / CAN_H; th = math.atan2(y, x); r = math.hypot(x, y)
        k = mnoise.noise(Vector((x * 55 + seed, y * 55, z * 55)))
        dent = crush * (.30 * max(0, math.sin(3 * th + 6 * t + seed)) + .22 * (k + .5)) * math.sin(math.pi * min(1, max(0, t))) ** .6
        rr = r * (1 - dent) * (1 + .12 * crush * math.sin(math.pi * t))
        x2 = rr * math.cos(th) + .02 * crush * t * t + .01 * crush * math.sin(7 * t + seed)
        y2 = rr * math.sin(th) * (1 - .15 * crush * math.sin(math.pi * t))
        return (x2, y2, z * (1 - .5 * crush) + .008 * crush * k)
    body = lathe(name, can_prof(2 if crush else 1), m, seg=seg, uvh=CAN_H, deform=df, ang=55)
    parts = [body]
    zt = CAN_H * (1 - .5 * crush) - .0012 + (.004 * crush)
    tab = cube('tab', (.0165, .0235, .0011), (.004 + .02 * crush, 0, zt + .001), M('alu'), bevel=.0003); parts.append(tab)
    parts.append(cyl('rivet', .0028, .0016, (.0 + .02 * crush, 0, zt + .0006), M('alu'), seg=8, bevel=0))
    ob = join(parts, name)
    ob.rotation_euler = Euler(rot); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob

def bag_obj(name, kind, c, rot, w=.17, hgt=.22, th=.045, seed=0):
    """スナック袋（ふくらんだ枕の形・上下にぎざぎざのとじめ）。原点＝袋の中心、厚みは Y 方向"""
    m = M('bag%d' % kind); nu, nv = 14, 18
    def pts(sign):
        P = []
        for i in range(nv + 1):
            v = i / nv * 2 - 1
            row = []
            for j in range(nu + 1):
                u = j / nu * 2 - 1
                t = (1 - abs(u) ** 3) ** .7 * (1 - abs(v) ** 5) ** .7
                cr = .0035 * math.sin(u * 34 + seed) * sstep_f(abs(v), .82, .97)
                wob = .004 * mnoise.noise(Vector((u * 2 + seed, v * 2, sign)))
                x = u * w / 2 * (1 - .07 * (1 - abs(v)) ** 2); z = v * hgt / 2
                row.append((x, sign * (th / 2 * t + cr + wob * t), z))
            P.append(row)
        return P
    f = gridob(name + '_f', pts(-1), m, uvf=lambda i, j: (j / nu, i / nv), flip=True)
    b = gridob(name + '_b', pts(1), m, uvf=lambda i, j: (1 - j / nu, i / nv))
    ob = join([f, b], name); ob.rotation_euler = Euler(rot); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return ob

def sstep_f(x, lo, hi):
    t = min(1, max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t)

def superbox(name, c, r, m, e=.35, seg=24, rings=14, ang=60):
    """角が丸い箱（ざぶとんなど）。e が小さいほど四角い"""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    for v in bm.verts:
        co = v.co; q = [math.copysign(abs(a) ** e, a) for a in co]
        v.co = (q[0] * r[0] + c[0], q[1] * r[1] + c[1], q[2] * r[2] + c[2])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return put(name, me, m, ang)

def sake_bottle(c, rot=(0, 0, 0), hat=True):
    parts = [lathe('bottle', [(0, 0), (.036, 0), (.0445, .008), (.0462, .02), (.0462, .15), (.041, .19), (.02, .232), (.0165, .245), (.0165, .295), (.0185, .3), (.0185, .306), (0, .306)], M('glass_g'), 22, ang=50),
             lathe('label', [(.0466, .062), (.0466, .135)], M('label'), 22),
             lathe('label_r', [(.0469, .088), (.0469, .109)], M('red'), 22),
             lathe('cap', [(.0182, .296), (.0188, .296), (.0188, .31), (.0, .31)], M('gold'), 16)]
    if hat:
        # サンタ帽（かたむけてかぶせる）
        h1 = tube('hat', (0, 0, .30), (.035, .01, .43), .056, .012, M('red'), seg=14, cap=False)
        h2 = tube('hat_tip', (.035, .01, .43), (.095, .02, .40), .014, .009, M('red'), seg=10, cap=False)
        rim = tube('hat_rim', (0, 0, .295), (0, 0, .322), .062, .062, M('white'), seg=18, cap=False)
        pom = blob('pom', (.097, .02, .393), (.02, .02, .02), M('white'), 12, 8, nz=.12)
        parts += [h1, h2, rim, pom]
    ob = join(parts, 'sake'); ob.rotation_euler = Euler(rot); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return ob

def ochoko(c):
    ob = lathe('ochoko', [(0, .0), (.012, .0), (.0165, .004), (.021, .034), (.023, .04), (.0215, .04), (.019, .036), (0, .033)], M('ceramic'), 18, ang=60)
    ring = tube('ochoko_ring', (0, 0, .031), (0, 0, .036), .0222, .0226, M('ceramic_b'), seg=18, cap=False)
    ob = join([ob, ring], 'ochoko'); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True); return ob

def plate(c, r=.085):
    ob = lathe('plate', [(0, .004), (r * .7, .004), (r * .92, .011), (r, .016), (r * .97, .016), (r * .9, .008), (r * .6, .0), (0, .0)], M('ceramic'), 26, ang=60)
    ob.location = c; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True); return ob

def edamame_plate(c):
    rnd = random.Random(5); parts = [plate(c, .075)]
    for i in range(15):
        a = rnd.random() * math.tau; r = rnd.random() * .045; x, y = c[0] + r * math.cos(a), c[1] + r * math.sin(a)
        z = c[2] + .018 + .008 * (1 - r / .06) + (.006 if i > 9 else 0)
        parts.append(blob('pod', (x, y, z), (.016, .0085, .0065), M('edamame'), 8, 6, rot=(rnd.random() * .5, rnd.random() * .5, rnd.random() * 3.14), nz=.12, seed=i))
    return join(parts, 'edamame_plate')

def karaage_plate(c):
    rnd = random.Random(9); parts = [plate(c, .09)]
    for i in range(7):
        a = i / 7 * math.tau + rnd.random() * .5; r = .03 + rnd.random() * .015 if i < 6 else 0
        x, y = c[0] + r * math.cos(a), c[1] + r * math.sin(a); z = c[2] + .016 + (.016 if i == 6 else 0)
        s = .02 + rnd.random() * .006
        parts.append(blob('kara', (x, y, z + s * .6), (s * 1.15, s, s * .8), M('karaage'), 10, 7, rot=(0, 0, rnd.random() * 3), nz=.3, seed=i * 3))
    parts.append(blob('lemon', (c[0] - .045, c[1] - .035, c[2] + .021), (.018, .008, .014), M('yellow'), 10, 6, rot=(0, .3, .6)))
    return join(parts, 'karaage_plate')

def mini_tree(c):
    parts = [lathe('tree', [(0, .32), (.03, .24), (.02, .24), (.055, .17), (.04, .17), (.08, .09), (.0, .09)], M('green'), 12, ang=60)]
    parts[0].data.materials.clear(); parts[0].data.materials.append(M('green'))
    parts.append(cyl('pot', .028, .04, (0, 0, .03), M('red_dk'), seg=12, bevel=.002))
    parts.append(cyl('trunk', .012, .06, (0, 0, .08), M('wood_dk'), seg=8, bevel=0))
    parts.append(blob('starx', (0, 0, .335), (.015, .015, .015), M('star'), 8, 6))
    cols = ['red', 'gold', 'led_b', 'led_r', 'gold', 'led_g', 'red', 'led_b']
    rnd = random.Random(3)
    for i, cn in enumerate(cols):
        z = .12 + .17 * (i / len(cols)); r = .075 * (1 - (z - .09) / .24) * .92
        a = i * 2.4 + .5
        parts.append(blob('orn', (r * math.cos(a), r * math.sin(a), z), (.008, .008, .008), M(cn), 8, 6))
    ob = join(parts, 'tree'); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True); return ob

def zabuton(c, mname, rot=0.):
    s = superbox('zabuton', (0, 0, .045), (.275, .275, .043), M(mname), e=.33)
    uvbox(s, .5)
    btn = blob('btn', (0, 0, .088), (.012, .012, .006), M('dark'), 8, 5)
    tufts = [blob('tuft', (sx * .262, sy * .262, .045), (.014, .014, .014), M('dark' if mname == 'cush_b' else 'red_dk'), 8, 5) for sx in (-1, 1) for sy in (-1, 1)]
    ob = join([s, btn] + tufts, 'cushion'); ob.rotation_euler = (0, 0, rot); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True); return ob

# ====================== 置き物 ======================
def b_can():
    """ビール缶 1 本（拾う物）。原点＝底の中心、高さ .122、直径 .066"""
    can_obj('tut_can', 0, seg=32)

def b_kotatsu():
    """こたつ：天板 .80 角で上面 z=.40。こたつ布団がまわりに垂れる。ざぶとん 2 枚（x=±.95）。上に缶・びん・袋・皿・ミニツリー。原点＝机の中心の床"""
    top = tcube('top', (.80, .80, .03), (0, 0, .385), M('wood_b'), .5, bevel=.006)
    rim = tcube('top_rim', (.84, .84, .012), (0, 0, .372), M('wood_dk'), .5, bevel=.003)
    # こたつ布団：角の丸い四角のまわりに垂れる（z=.372 から床ぎわまで）
    nu, nz = 120, 14
    P = []
    for i in range(nz + 1):
        s = i / nz; z = .366 + (.045 - .366) * s
        row = []
        for j in range(nu):
            th = math.tau * j / nu; c_, s_ = math.cos(th), math.sin(th); p = 6.0
            ex = math.copysign(abs(c_) ** (2 / p), c_); ey = math.copysign(abs(s_) ** (2 / p), s_)
            out = .012 + .09 * s ** 1.5 + .11 * s ** 1.4 * abs(math.sin(2 * th)) ** 5 + .018 * s * math.sin(11 * th + 3 * s) + .008 * mnoise.noise(Vector((c_ * 3, s_ * 3, s * 2)))
            R = .40 + out
            row.append((R * ex, R * ey, z - .012 * s * math.sin(15 * th)))
        P.append(row)
    per = 3.4 / .55
    quilt = gridob('quilt', P, M('quilt'), uvf=lambda i, j: (j / nu * per, i / nz * .8), closed=True, ang=60)
    cus = [zabuton((-.95, 0, 0), 'cush_a', .1), zabuton((.95, 0, 0), 'cush_b', -.1)]
    Z = .40
    R = lambda dx, dz: (-dx, -dz)      # ゲームでの置き方（ry=0）は Blender の x,y が逆向きに入るので、部屋の向き（dx＝東、dz＝北）で書く
    for i, (dx, dz, k) in enumerate([(.33, .06, 0), (.06, -.10, 1), (.30, -.30, 0)]): can_obj('can_s', k, (*R(dx, dz), Z), (0, 0, i))
    can_obj('can_c1', 0, (*R(-.02, -.33), Z), (0, 0, 1), crush=.85, seed=3)
    can_obj('can_c2', 1, (*R(.30, .20), Z), (.0, 0, 2), crush=.7, seed=7)
    can_obj('can_c3', 0, (*R(.10, .28), Z + .028), (0, math.pi / 2 + .05, 2.4), crush=.8, seed=11)   # 横たおしのつぶれ缶
    can_obj('can_l', 1, (*R(.20, -.12), Z + .033), (0, math.pi / 2, .5))                           # 横たおしの缶
    sake_bottle((*R(.34, .32), Z), (0, 0, .3))
    ochoko((*R(.20, .08), Z)); ochoko((*R(.12, .33), Z))
    edamame_plate((*R(.10, -.02), Z)); karaage_plate((*R(.16, -.30), Z))
    bag_obj('bag_b', 2, (*R(.34, -.12), Z + .021), (-math.pi / 2, 0, -.5), seed=2)
    mini_tree((*R(-.08, .33), Z))
    # コードとプラグ（こたつの足もと）
    cord = tube('cord', (.42, -.38, .012), (.85, -.62, .008), .004, .004, M('black'), 6)
    plug = cube('plug', (.03, .045, .018), (.88, -.64, .012), M('white'), bevel=.003, rot=(0, 0, .5))

def b_fridge():
    """小さな 2 ドアの冷蔵庫 .55w×.55d×1.2h。正面 -Y。door（広いほう）・door_freezer（うえの冷凍室）は別メッシュで、原点は左はし（正面から見て -X）のちょうつがい。開くと中に缶・牛乳・たまご"""
    W, D, H = .55, .55, 1.2; fr = M('fridge'); fin = M('fridge_in')
    parts = [cube('back', (W, .02, H - .05), (0, D / 2 - .01, H / 2 + .025), fr, bevel=.004),
             cube('side_l', (.03, D, H - .05), (-W / 2 + .015, 0, H / 2 + .025), fr, bevel=.012), cube('side_r', (.03, D, H - .05), (W / 2 - .015, 0, H / 2 + .025), fr, bevel=.012),
             cube('top', (W, D, .03), (0, 0, H - .015), fr, bevel=.013), cube('bot', (W, D, .04), (0, 0, .07), fr, bevel=.008),
             cube('mid', (W - .06, D - .04, .03), (0, -.01, .86), fin, bevel=.003),
             cube('back_in', (W - .06, .004, H - .12), (0, D / 2 - .022, H / 2 + .02), fin, bevel=0),
             cube('l_in', (.004, D - .04, H - .12), (-W / 2 + .032, -.01, H / 2 + .02), fin, bevel=0), cube('r_in', (.004, D - .04, H - .12), (W / 2 - .032, -.01, H / 2 + .02), fin, bevel=0),
             cube('top_in', (W - .06, D - .04, .004), (0, -.01, H - .032), fin, bevel=0), cube('bot_in', (W - .06, D - .04, .004), (0, -.01, .09), fin, bevel=0)]
    for sx in (-1, 1):
        for sy in (-1, 1): parts.append(cyl('foot', .02, .05, (sx * .22, sy * .2, .025), M('rubber'), seg=10, bevel=.002))
    parts.append(cube('grille', (.4, .008, .03), (0, -D / 2 + .004, .035), M('dark'), bevel=0))
    for z in (.29, .50, .69):
        parts.append(cube('shelf', (W - .07, D - .08, .008), (0, -.02, z), M('glass'), bevel=.002))
        parts.append(cube('shelf_f', (W - .07, .012, .014), (0, -D / 2 + .028, z), M('white'), bevel=.002))
    # 中身：缶・牛乳パック・たまごパック・ジャム・チーズ
    for i in range(4): can_obj('f_can', i % 2, (-.15 + .055 * i, -.03, .294), (0, 0, i))
    can_obj('f_can_l', 1, (.08, -.09, .524 + .033), (0, math.pi / 2, .2))
    for i in range(3): can_obj('f_can2', i % 2, (-.19 + .06 * i, .08, .524), (0, 0, i * 2))
    parts.append(tcube('milk', (.07, .07, .2), (.17, .02, .6), M('white'), .5, bevel=.004))
    parts.append(cube('milk_top', (.07, .035, .035), (.17, .02, .715), M('red'), bevel=.004, rot=(0, 0, 0)))
    parts.append(cube('eggs', (.16, .1, .06), (-.12, -.04, .722), M('paper'), bevel=.006))
    for i in range(6): parts.append(blob('egg', (-.17 + .033 * (i % 3), -.07 + .06 * (i // 3), .76), (.014, .014, .018), M('white'), 8, 6))
    parts.append(cyl('jam', .032, .08, (.17, .04, .12), M('red_dk'), seg=14, bevel=.003)); parts.append(cyl('jam_lid', .033, .014, (.17, .04, .168), M('gold'), seg=14, bevel=.002))
    parts.append(cube('cheese', (.1, .08, .05), (-.08, .05, .115), M('yellow'), bevel=.004))
    parts.append(cube('bottle_oj', (.06, .06, .002), (0, 0, .0), M('white'), bevel=0))
    parts.append(cube('freezer_box', (.16, .22, .08), (-.1, 0, .93), M('white'), bevel=.005)); parts.append(cube('ice', (.2, .1, .12), (.1, .02, 1.0), M('white'), bevel=.01))
    # ドア
    def door(name, z0, z1, handle_z, hh, extras):
        h = z1 - z0; zc = (z0 + z1) / 2; y0 = -D / 2 - .0225
        ds = [cube('slab', (W - .004, .045, h), (0, y0, zc), fr, bevel=.016), cube('liner', (W - .06, .006, h - .06), (0, y0 + .0245, zc), fin, bevel=.001),
              cube('seal', (W - .04, .006, h - .04), (0, y0 + .0225 + .0, zc), M('rubber'), bevel=.003),
              cube('inset', (W - .09, .004, h - .09), (0, y0 - .0235, zc), fr, bevel=.002),
              cyl('handle', .0105, hh, (W / 2 - .05, y0 - .04, handle_z), M('steel'), seg=14, bevel=.001),
              cyl('h_post1', .006, .028, (W / 2 - .05, y0 - .028, handle_z + hh / 2 - .02), M('steel'), rot=(math.pi / 2, 0, 0), seg=8, bevel=0), cyl('h_post2', .006, .028, (W / 2 - .05, y0 - .028, handle_z - hh / 2 + .02), M('steel'), rot=(math.pi / 2, 0, 0), seg=8, bevel=0),
              cube('hinge_pl', (.02, .006, .1), (-W / 2 + .012, y0 - .0245, zc + h / 2 - .08), M('steel'), bevel=.001), cube('hinge_pl2', (.02, .006, .1), (-W / 2 + .012, y0 - .0245, zc - h / 2 + .08), M('steel'), bevel=.001)]
        ds += extras(y0 - .0225, zc); ob = join(ds, name)
        set_origin(ob, (-W / 2 + .002, y0 + .0225, zc)); return ob
    def ex_main(yf, zc):
        e = []
        for i, (x, z, c_) in enumerate([(-.14, zc + .28, 'red'), (-.02, zc + .2, 'blue'), (.12, zc + .3, 'yellow'), (-.12, zc - .1, 'green'), (.0, zc - .22, 'pink'), (.14, zc - .02, 'yellow'), (-.2, zc + .08, 'blue')]):
            e.append(cyl('mag', .015, .008, (x, yf - .004, z), M(c_), rot=(math.pi / 2, 0, 0), seg=(5 if i % 3 == 2 else 12), bevel=.001))
        e.append(cube('cal', (.12, .002, .17), (.12, yf - .003, zc - .2), M('white'), bevel=0, rot=(0, -.05, 0)))
        e.append(cube('cal_top', (.12, .0025, .03), (.12, yf - .0035, zc - .13), M('red'), bevel=0, rot=(0, -.05, 0)))
        e.append(cube('note1', (.1, .002, .12), (-.1, yf - .002, zc + .22), M('paper'), bevel=0, rot=(0, .07, 0)))
        e.append(cube('note2', (.08, .002, .09), (.06, yf - .002, zc + .05), M('white'), bevel=0, rot=(0, -.1, 0)))
        for k in range(4): e.append(cube('ln', (.07 - .01 * (k % 2), .0025, .006), (-.1, yf - .0035, zc + .25 - k * .022), M('dark'), bevel=0, rot=(0, .07, 0)))
        return e
    door('door', .075, .845, .5, .3, ex_main); door('door_freezer', .875, 1.185, 1.03, .13, lambda yf, zc: [])

def b_bed():
    """木のシングルベッド（長さ 2.0 は X、幅 1.0 は Y。頭の板は -X がわ）。マットレス上面 z=.45。散らかった掛け布団と毛布・まくら。原点＝ベッドの中心の床。正面 -Y"""
    wd = M('wood_a'); wb = M('wood_dk')
    for sx in (-1, 1):
        for sy in (-1, 1): tcube('leg', (.07, .07, .26), (sx * .96, sy * .46, .13), wd, .4, bevel=.006)
    tcube('rail_f', (2.0, .05, .16), (0, -.465, .29), wd, .5, bevel=.006); tcube('rail_b', (2.0, .05, .16), (0, .465, .29), wd, .5, bevel=.006)
    tcube('rail_h', (.05, .96, .16), (-.975, 0, .29), wd, .5, bevel=.006); tcube('rail_t', (.05, .96, .16), (.975, 0, .29), wd, .5, bevel=.006)
    tcube('slats', (1.94, .92, .02), (0, 0, .235), wb, .4, bevel=.002)
    tcube('headboard', (.06, 1.0, .46), (-1.0, 0, .58), wd, .5, bevel=.008)
    tcube('head_top', (.08, 1.04, .04), (-1.0, 0, .83), wb, .5, bevel=.008)
    for sy in (-1, 1): tcube('post_h', (.07, .07, .62), (-1.0, sy * .5, .53), wd, .4, bevel=.006)
    tcube('footboard', (.05, 1.0, .22), (1.0, 0, .36), wd, .5, bevel=.006)
    # 敷き布団（藍色）・シーツ
    sb = superbox('futon', (0, 0, .345), (.96, .47, .105), M('sheet'), e=.5, seg=28, rings=14); uvbox(sb, .5)
    # 掛け布団・毛布：みだれた起伏（高さの格子）
    nu, nv = 72, 52; P = []
    for i in range(nv + 1):
        y = -.64 + 1.08 * i / nv; row = []
        for j in range(nu + 1):
            x = -.55 + 1.5 * j / nu
            ex = min(1, (x + .55) / .22) * min(1, (.95 - x) / .1)
            bump = .07 * mnoise.noise(Vector((x * 3.2, y * 3.2, 1))) + .03 * mnoise.noise(Vector((x * 9, y * 9, 4))) + .025 * math.sin(6 * x + 2 * y) * math.cos(4 * y) + .012 * mnoise.noise(Vector((x * 20, y * 20, 7))) + .07 * math.exp(-(((x - .35) / .3) ** 2 + ((y + .0) / .22) ** 2))
            base = .478 + max(0, ex) * bump
            if y < -.43: base -= ((-.43 - y) / .17) ** 1.4 * .24 + .0                    # ベッドのまえに垂れる
            row.append((x, y, max(.2, base)))
        P.append(row)
    cover = gridob('cover', P, M('blanket'), uvf=lambda i, j: (j / nu * 2.7, i / nv * 1.9), ang=60, flip=True)
    pil = superbox('pillow', (-.78, .0, .53), (.22, .3, .075), M('sheet'), e=.6); uvbox(pil, .5)
    pil.rotation_euler = (0, .12, .08)
    # 散らかった物：本・靴下・まるめた T シャツ・カップ
    tcube('book', (.18, .13, .025), (.5, .28, .53), M('wood_b'), .2, bevel=.002, rot=(0, 0, .5))
    blob('sock', (.15, -.2, .5), (.06, .025, .02), M('sock'), 10, 6, rot=(0, 0, .6), nz=.2)
    blob('shirt', (-.2, .3, .52), (.12, .09, .05), M('pink'), 12, 8, nz=.35, seed=4)
    cyl('mug', .035, .08, (-.32, .51, .5), M('ceramic'), seg=14, bevel=.002)
    can_obj('bed_can', 1, (.78, -.12, .475), (0, 1.57, .4), crush=.5, seed=2)
    blob('floor_sock', (.55, -.62, .012), (.07, .03, .012), M('sock'), 10, 6, rot=(0, 0, 1.2), nz=.2)

def b_closet():
    """木の洋服だんす 1.0w×.6d×1.9h（中に入れる）。扉は閉じている。door_l・door_r は別メッシュで、原点はそれぞれの外がわのちょうつがい（左の扉は x=-.5、右は x=+.5）。正面 -Y。原点＝中心の床"""
    W, D, H = 1.0, .6, 1.9; wd = M('wood_a'); wb = M('paint_w')
    tcube('side_l', (.03, D, H - .1), (-W / 2 + .015, 0, .09 + (H - .1) / 2), wd, .5, bevel=.004); tcube('side_r', (.03, D, H - .1), (W / 2 - .015, 0, .09 + (H - .1) / 2), wd, .5, bevel=.004)
    tcube('back', (W - .04, .015, H - .1), (0, D / 2 - .008, .09 + (H - .1) / 2), wb, .5, bevel=0)
    tcube('top', (W + .04, D + .03, .05), (0, 0, H - .025), wd, .5, bevel=.006); tcube('crown', (W + .07, D + .05, .03), (0, 0, H + .012), wb, .5, bevel=.01)
    tcube('floor_p', (W - .04, D - .04, .03), (0, 0, .105), wd, .5, bevel=.003)
    tcube('plinth', (W + .02, D + .02, .09), (0, 0, .045), wb, .5, bevel=.006)
    cube('rod', (W - .06, .02, .02), (0, .05, 1.75), M('steel'), bevel=.004)
    for i, c_ in enumerate(['hoodie', 'red', 'blue', 'green']):       # 中のハンガーの服
        cube('cloth', (.05, .3, .6), (-.3 + .2 * i, .05, 1.43), M('red' if i == 0 else ('blue' if i == 1 else ('green' if i == 2 else 'pink'))), bevel=.02)
    for z in (1.2,): tcube('shelf', (W - .06, D - .06, .02), (0, 0, z - .65), wb, .5, bevel=.002)
    def door(name, sx):
        h = H - .16; zc = .09 + .035 + h / 2; wdoor = W / 2 - .018; y0 = -D / 2 - .0135
        xc = sx * (W / 2 - wdoor / 2 - .015)
        ds = [tcube('slab', (wdoor, .027, h), (xc, y0, zc), wd, .5, bevel=.004)]
        for pz, ph in ((zc + .47, .6), (zc - .43, .62)):          # 浮き彫りのパネル
            ds.append(tcube('panel', (wdoor - .14, .012, ph), (xc, y0 - .014, pz), wb, .5, bevel=.004))
        for k in range(5): ds.append(cube('vent', (wdoor - .2, .004, .012), (xc, y0 - .021, zc + .62 + k * .0 - .02 * k + .07), M('black'), bevel=0))
        ds.append(cyl('knob', .02, .03, (sx * .04 + sx * .0, y0 - .028, zc), M('steel'), rot=(math.pi / 2, 0, 0), seg=14, bevel=.003))
        ds.append(cyl('knob_b', .028, .008, (sx * .04, y0 - .015, zc), wb, rot=(math.pi / 2, 0, 0), seg=14, bevel=.002))
        ds.append(cube('hinge', (.014, .02, .1), (sx * (W / 2 - .003), y0 + .008, zc + .6), M('steel'), bevel=.002))
        ds.append(cube('hinge2', (.014, .02, .1), (sx * (W / 2 - .003), y0 + .008, zc - .6), M('steel'), bevel=.002))
        ob = join(ds, name); set_origin(ob, (sx * (W / 2 - .003), y0 + .0135, zc)); return ob
    door('door_l', -1); door('door_r', 1)
    # 扉のすきまからはみ出たマフラー
    nv, nu = 14, 4; P = []
    for i in range(nv + 1):
        t = i / nv; row = []
        for j in range(nu + 1):
            u = j / nu - .5
            row.append((u * .09 + .012 * math.sin(t * 9), -D / 2 - .004 - .03 * math.sin(t * 2.2) - .02 * t, 1.25 - t * .42 + .02 * u))
        P.append(row)
    gridob('scarf', P, M('quilt'), uvf=lambda i, j: (j / nu * .5, i / nv * 1.2), ang=60)

def b_breaker():
    """壁につけるブレーカーボックス .30w×.10d×.40h。背面が y=0（壁に平らに付く）、正面 -Y。lever は別メッシュ（原点＝レバーの軸。いまは下＝切れている向き）。原点＝背面の下はしの中心"""
    g = mat('mat_breaker_g', hexc('#d7dada'), .45, .1); W, D, H = .30, .10, .40
    cube('back', (W, .012, H), (0, -.006, H / 2), g, bevel=.003)
    cube('side_l', (.012, D, H), (-W / 2 + .006, -D / 2, H / 2), g, bevel=.003); cube('side_r', (.012, D, H), (W / 2 - .006, -D / 2, H / 2), g, bevel=.003)
    cube('top', (W, D, .012), (0, -D / 2, H - .006), g, bevel=.003); cube('bot', (W, D, .012), (0, -D / 2, .006), g, bevel=.003)
    cube('panel', (W - .04, .008, H - .04), (0, -.03, H / 2), M('dark'), bevel=.002)
    cube('hinge_b', (.012, .02, .06), (-W / 2 - .002, -D + .01, H * .25), g, bevel=.002); cube('hinge_t', (.012, .02, .06), (-W / 2 - .002, -D + .01, H * .75), g, bevel=.002)
    cube('mainbox', (.1, .045, .13), (0, -.0525, .30), M('black'), bevel=.005); cube('mainplate', (.12, .004, .18), (0, -.076, .29), M('white'), bevel=.001)
    cube('slot', (.02, .01, .09), (0, -.08, .29), M('black'), bevel=.002)
    cube('on_mark', (.03, .002, .012), (0, -.079, .355), M('led_g'), bevel=0); cube('off_mark', (.03, .002, .012), (0, -.079, .225), M('red'), bevel=0)
    bpy.ops.object.select_all(action='DESELECT')
    for r_, z in enumerate((.17, .095)):
        for i in range(6):
            x = -.1 + .04 * i; cube('brk', (.032, .036, .05), (x, -.052, z), M('black'), bevel=.003)
            cube('tab', (.016, .018, .012), (x, -.074, z + (.012 if (i + r_) % 3 else -.012)), M('white'), bevel=.002)
    cube('label', (.24, .002, .022), (0, -.049, .205), M('paper'), bevel=0)
    for i in range(8): cube('lab_t', (.018, .0015, .004), (-.105 + i * .03, -.0505, .205), M('dark'), bevel=0)
    cyl('conduit', .014, .07, (0, -.05, H + .028), g, seg=12, bevel=.002)
    for i, c_ in enumerate(('red', 'blue', 'black')): cyl('wire', .004, .13, (-.012 + .012 * i, -.05, H - .04), M(c_), seg=6, bevel=0)
    lv = join([tube('lever_arm', (0, 0, 0), (0, 0, -.08), .009, .009, M('steel'), 10), blob('knob', (0, 0, -.095), (.02, .02, .02), M('red'), 12, 8)], 'lever')
    set_origin(lv, (0, 0, 0)); lv.location = (0, -.086, .305)
    # lever のメッシュは原点まわりに作ったので、位置をずらすだけ

def b_window():
    """木枠の窓 1.2w×1.0h・4 枚のガラス（うすく青い）。裏がわが y=0、正面（部屋がわ）が -Y。原点＝枠の下はしの中心。外がわ（+Y）の窓台に雪、部屋がわに窓台・カーテン・豆電球"""
    wd = M('paint_w'); wb = M('paint_w'); W, H = 1.2, 1.0
    for nm, sz, loc in (('f_b', (W, .08, .07), (0, -.04, .035)), ('f_t', (W, .08, .07), (0, -.04, H - .035)), ('f_l', (.07, .08, H - .14), (-W / 2 + .035, -.04, H / 2)), ('f_r', (.07, .08, H - .14), (W / 2 - .035, -.04, H / 2))):
        tcube(nm, sz, loc, wd, .4, bevel=.004)
    tcube('mull_v', (.035, .055, H - .14), (0, -.04, H / 2), wd, .4, bevel=.003); tcube('mull_h', (W - .14, .055, .035), (0, -.04, H / 2), wd, .4, bevel=.003)
    pw = (W - .14 - .035) / 2 + .004; ph = (H - .14 - .035) / 2 + .004
    for sx in (-1, 1):
        for sz in (-1, 1): cube('glass', (pw, .006, ph), (sx * (.0175 + pw / 2 - .002), -.04, H / 2 + sz * (.0175 + ph / 2 - .002)), M('glass'), bevel=0)
    fp = tcube('frost', (W - .14, .002, H - .14), (0, -.0455, H / 2), frost_mat(), 1.0, bevel=0)
    bpy.context.view_layer.objects.active = fp; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.reset(); bpy.ops.object.mode_set(mode='OBJECT')
    tcube('sill_in', (W + .12, .14, .035), (0, -.11, -.0175), wd, .4, bevel=.006)
    tcube('sill_out', (W + .06, .2, .03), (0, .1, -.015), wd, .4, bevel=.005)
    rnd = random.Random(4)
    for i in range(9):
        x = -W / 2 + .06 + (W - .12) * i / 8; blob('snow', (x + rnd.uniform(-.02, .02), .1 + rnd.uniform(-.02, .02), .02), (.085, .1, .05 + rnd.random() * .03), M('snow'), 12, 8, nz=.18, seed=i * 2)
    blob('snow_b', (0, .1, .035), (W / 2 + .02, .09, .04), M('snow'), 20, 8, nz=.1, seed=9)
    blob('snow_f', (-W / 2 + .04, .02, .04), (.06, .04, .045), M('snow'), 10, 6, nz=.2, seed=2)
    # カーテンロッドとカーテン
    cyl('rod', .012, W + .3, (0, -.19, H + .09), wd, rot=(0, math.pi / 2, 0), seg=10, bevel=0)
    for sx in (-1, 1): blob('finial', (sx * (W / 2 + .15), -.19, H + .09), (.022, .022, .022), M('gold'), 10, 6)
    for sx in (-1, 1):
        nu, nv = 26, 12; P = []
        for i in range(nv + 1):
            t = i / nv; row = []
            for j in range(nu + 1):
                u = j / nu; x = sx * (W / 2 + .1 - u * .30 + (-sx * 0))
                row.append((x * 1.0, -.2 - .03 * math.sin(u * 8 * math.pi) - .02 * t * (1 - u), H + .08 - t * (.95 - .12 * u)))
            P.append(row)
        gridob('curtain', P, M('curtain'), uvf=lambda i, j: (j / nu * 1.0, i / nv * 1.5), ang=60)
    # 豆電球（窓の上のふちに）
    pts = [(-W / 2 + .05 + (W - .1) * t, -.095, H - .075 - .05 * math.sin(math.pi * t) * (1 if t > 0 else 0) - .035 * (1 - math.sin(math.pi * t))) for t in [i / 12 for i in range(13)]]
    cols = ['led_r', 'led_g', 'led_b', 'star', 'led_r']
    for i, p in enumerate(pts):
        blob('bulb', p, (.014, .014, .02), M(cols[i % len(cols)]), 8, 6)
    for a, b in zip(pts[:-1], pts[1:]): tube('wire', a, b, .0025, .0025, M('black'), 5, cap=False)

def b_stove():
    """石油ストーブ（円筒形）とやかん。半径 .21・高さ .46（やかんを入れて .62）。暖かいオレンジに光る芯（mat_glow）。原点＝中心の床。正面 -Y"""
    s = M('stove_r')
    lathe('body', [(0, .02), (.19, .02), (.205, .035), (.212, .07), (.212, .25), (.2, .285), (.15, .3), (.0, .3)], s, 32, ang=50)
    for z, r in ((.045, .214), (.265, .214)): cyl('band', r, .018, (0, 0, z), M('steel'), seg=32, bevel=.002)
    lathe('core_pot', [(.145, .3), (.14, .31), (.115, .34), (.115, .39), (.095, .39), (.095, .31)], M('glow'), 28, ang=60)
    cube('window_fr', (.17, .012, .1), (0, -.205, .17), M('black'), bevel=.004)
    cube('window', (.14, .012, .075), (0, -.211, .17), M('glow'), bevel=.002)
    cyl('knob', .02, .03, (.14, -.165, .06), M('black'), rot=(math.pi / 2, 0, 0), seg=12, bevel=.003)
    cyl('gauge', .012, .02, (-.15, -.15, .24), M('gold'), rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
    cube('handle', (.14, .02, .016), (0, .2, .27), M('steel'), bevel=.004)
    for i in range(12):
        a = math.tau * i / 12; tube('guard', (.158 * math.cos(a), .158 * math.sin(a), .31), (.158 * math.cos(a), .158 * math.sin(a), .44), .004, .004, M('steel'), 6, cap=False)
    for z in (.33, .44):
        lathe('ring', [(.16, z), (.16, z + .008)], M('steel'), 24)
    lathe('grate', [(.0, .445), (.158, .445)], M('steel'), 24)
    # やかん
    kz = .45
    lathe('kettle', [(0, kz), (.08, kz), (.095, kz + .025), (.1, kz + .07), (.08, kz + .125), (.05, kz + .15), (.0, kz + .155)], M('kettle'), 24, ang=55)
    lathe('lid', [(.05, kz + .15), (.05, kz + .158), (.0, kz + .17)], M('red'), 16)
    blob('lid_knob', (0, 0, kz + .178), (.014, .014, .014), M('black'), 8, 6)
    tube('spout', (.085, 0, kz + .07), (.15, 0, kz + .14), .026, .012, M('kettle'), 12)
    for i in range(8):
        a0 = math.pi * i / 8; a1 = math.pi * (i + 1) / 8
        tube('kh', (.095 * math.cos(a0) * -1, 0, kz + .09 + .095 * math.sin(a0)), (.095 * math.cos(a1) * -1, 0, kz + .09 + .095 * math.sin(a1)), .008, .008, M('black'), 8)

# ====================== 人物（あぐら） ======================
def surf_y(c, r, x, z):
    """だ円体の頭の前がわの表面の y（x, z の位置）"""
    t = 1 - ((x - c[0]) / r[0]) ** 2 - ((z - c[2]) / r[2]) ** 2
    return c[1] - r[1] * math.sqrt(max(0.0, t))

def seat_cushion(mname):
    s = superbox('zabuton', (0, 0, .047), (.285, .285, .046), M(mname), e=.33); uvbox(s, .5)
    btn = blob('btn', (0, 0, .092), (.012, .012, .006), M('dark'), 8, 5)
    tufts = [blob('tuft', (sx * .272, sy * .272, .047), (.014, .014, .014), M('dark'), 8, 5) for sx in (-1, 1) for sy in (-1, 1)]
    return join([s, btn] + tufts, 'cushion_seat')

def band(name, c, rx, ry, z, h, m, n=48, bulge=.012, rows=5, wob=.0, closed=True, seed=0):
    """だ円のまわりを 1 周する帯（腰のふんどし・はちまき）。中央が少しふくらむ"""
    P = []
    for i in range(rows):
        t = i / (rows - 1); b = math.sin(math.pi * t) * bulge; row = []
        for j in range(n):
            a = math.tau * j / n; w = wob * mnoise.noise(Vector((math.cos(a) * 2 + seed, math.sin(a) * 2, t * 2)))
            row.append((c[0] + (rx + b + w) * math.cos(a), c[1] + (ry + b + w) * math.sin(a), z + (t - .5) * h))
        P.append(row)
    return gridob(name, P, m, closed=True, ang=70)

def limb(name, pts, rs, m, seg=12):
    """関節の点（pts）をつなぐ太さ rs の腕・脚"""
    out = [tube(f'{name}{i}', pts[i], pts[i + 1], rs[i], rs[i + 1], m, seg, cap=False) for i in range(len(pts) - 1)]
    out += [blob(f'{name}_j{i}', pts[i], (rs[i],) * 3, m, seg, max(6, seg // 2)) for i in range(len(pts))]      # 関節は 1 つの球（つなぎめのちらつきを避ける）
    return out

def foot(c, m, rx, ry, rz, yaw=0.0):
    """足（かかとから足の指 5 本まで。-Y を向く）"""
    out = [blob('foot', c, (rx, ry, rz), m, 12, 8, rot=(0, 0, yaw))]
    for k in range(5):
        dx = (k - 2) * rx * .42; dy = -ry * (.95 - .06 * abs(k - 2)); r = rx * (.26 - .02 * abs(k - 2))
        p = Vector((dx, dy, -rz * .1)); p = Euler((0, 0, yaw)).to_matrix() @ p
        out.append(blob('toe', (c[0] + p.x, c[1] + p.y, c[2] + p.z), (r, r * 1.2, r * .9), m, 6, 4))
    return out

def hand(c, m, r=.04, rot=(0, 0, 0)):
    return blob('hand', c, (r, r * 1.15, r * .7), m, 10, 8, rot=rot)

def b_gatasu():
    """がたす：ひょろっとした猫背の眼鏡の男（藍のパーカーとグレーのスウェット、ぼさぼさの髪）。ざぶとんの上であぐら、右手（モデルの -X がわ）にビール缶、左手はひざ。原点＝ざぶとんの中心の床・正面 -Y"""
    S = M('skin'); H = M('hoodie'); P = M('pants_g')
    parts = [seat_cushion('cush_b')]
    # からだ（猫背：胸が前に落ち、背中がうしろへ丸くふくらむ）
    parts += [blob('pelvis', (0, 0, .165), (.14, .10, .085), P, 14, 8),
              blob('belly', (0, -.04, .30), (.125, .095, .17), H, 14, 10),
              blob('chest', (0, -.15, .475), (.14, .10, .145), H, 14, 10),
              blob('hump', (0, .02, .53), (.105, .07, .105), H, 14, 10),
              blob('hood', (0, -.05, .65), (.115, .075, .05), H, 14, 8),
              blob('sh_l', (.17, -.17, .575), (.06, .06, .06), H, 10, 8), blob('sh_r', (-.17, -.17, .575), (.06, .06, .06), H, 10, 8),
              blob('pocket', (0, -.185, .385), (.095, .022, .05), H, 12, 6)]
    parts.append(tube('neck', (0, -.18, .62), (0, -.255, .69), .042, .04, S, 10))
    for sx in (-1, 1): parts.append(tube('cord', (sx * .02, -.185, .62), (sx * .025, -.205, .52), .0045, .0045, M('white'), 6, cap=False))
    # 頭（前のめり）
    hc = (0, -.30, .775); hr = (.093, .108, .118)
    head = blob('head', hc, hr, S, 20, 14); parts.append(head)
    # 顔：頭が前へかたむいているので、少し傾けた点を使う
    def fy(x, z): return surf_y(hc, hr, x, z) + .0
    ex = .038; ez = .78
    for sx in (-1, 1):
        y = fy(sx * ex, ez)
        parts.append(blob('eye', (sx * ex, y + .003, ez), (.0135, .008, .0135), M('eyew'), 10, 8))
        parts.append(blob('pupil', (sx * ex + sx * -.002, y - .0035, ez - .002), (.0062, .003, .0062), M('black'), 8, 6))
        ring = torus('rim', .0275, .0028, (sx * ex, y - .009, ez), M('frame_g'), rot=(math.pi / 2, 0, 0)); parts.append(ring)
        parts.append(cyl('lens', .0275, .0014, (sx * ex, y - .009, ez), M('glass'), rot=(math.pi / 2, 0, 0), seg=16, bevel=0))
        parts.append(blob('brow', (sx * ex, y - .002, ez + .036), (.021, .005, .0055), M('hair_g'), 8, 6, rot=(0, sx * -.28, 0)))
        parts.append(blob('cheek', (sx * .06, fy(sx * .06, ez - .035) + .004, ez - .035), (.021, .006, .016), M('cheek'), 10, 6))
        parts.append(blob('ear', (sx * .094, -.29, ez - .0), (.011, .018, .03), S, 8, 6))
        parts.append(tube('temple', (sx * .063, y - .006, ez + .003), (sx * .090, -.29, ez + .004), .0026, .0026, M('frame_g'), 6, cap=False))
    parts.append(tube('bridge', (-.012, fy(0, ez) - .01, ez + .003), (.012, fy(0, ez) - .01, ez + .003), .0025, .0025, M('frame_g'), 6, cap=False))
    parts.append(blob('nose', (0, fy(0, ez - .03) - .003, ez - .028), (.011, .015, .018), S, 10, 8))
    parts.append(blob('mouth', (0, fy(0, ez - .068) - .0, ez - .066), (.02, .004, .006), M('black'), 10, 6, rot=(0, .0, 0)))
    parts.append(blob('chin', (0, -.335, ez - .09), (.03, .03, .025), S, 8, 6))
    # ぼさぼさの髪：ほぼうしろ半分の帽子 ＋ とがった毛束
    parts.append(blob('hair', (0, -.27, ez + .04), (.099, .112, .092), M('hair_g'), 18, 12))
    rnd = random.Random(8)
    for i in range(16):
        a = rnd.uniform(0, math.tau); el = rnd.uniform(.15, 1.3)
        d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el) * .8 + .3, math.sin(el))).normalized()
        if d.y < -.2: d.y *= -.2
        base = Vector((0, -.27, ez + .04)) + Vector((d.x * .095, d.y * .105, d.z * .088))
        L = rnd.uniform(.05, .095); tip = base + (d + Vector((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), rnd.uniform(-.1, .4)))).normalized() * L
        parts.append(tube('tuft', base, tip, .02, .003, M('hair_g'), 6, cap=False))
    for sx in (-1, 1):
        parts.append(tube('fringe', (sx * .05, -.355, ez + .075), (sx * .075, -.395, ez + .05), .016, .003, M('hair_g'), 6, cap=False))
    # 腕：右（-X）は缶を持つ、左（+X）はひざの上
    parts += limb('arm_r', [(-.17, -.17, .575), (-.225, -.24, .385), (-.135, -.385, .455)], [.04, .034, .03], H, 10)
    parts += limb('arm_l', [(.17, -.17, .575), (.245, -.22, .385), (.33, -.28, .205)], [.04, .034, .03], H, 10)
    can_obj('g_can', 0, (-.135, -.43, .395), (0, 0, 0.0)); parts.append(bpy.context.active_object)
    parts.append(hand((-.135, -.415, .455), S, .038)); parts.append(hand((.34, -.28, .2), S, .036, rot=(0, 0, .5)))
    for k, z in enumerate((.43, .455, .48)): parts.append(tube('fing', (-.165, -.455, z), (-.105, -.462, z), .0082, .0072, S, 6))
    parts.append(tube('thumb', (-.1, -.40, .44), (-.1, -.455, .50), .009, .007, S, 6))
    # 脚（あぐら）
    parts += limb('leg_r', [(-.095, -.01, .165), (-.37, -.27, .12), (.07, -.335, .07)], [.065, .055, .04], P, 12)
    parts += limb('leg_l', [(.095, -.01, .165), (.37, -.27, .12), (-.11, -.26, .15)], [.065, .055, .04], P, 12)
    parts.append(blob('foot_r', (.12, -.36, .062), (.045, .095, .038), M('sock'), 12, 8, rot=(0, 0, .35)))
    parts.append(blob('foot_l', (-.16, -.27, .145), (.045, .095, .038), M('sock'), 12, 8, rot=(0, 0, -.35)))
    ob = join(parts, 'tut_gatasu'); return ob

def b_chinko():
    """雲紅亭珍光：恰幅のいい格闘技経験者。白いふんどし（ふつうの伝統的な下着）と頭にはちまきのタオルだけ。ざぶとんの上であぐら、右手（-X がわ）にお猪口、左手はひざ。だるい先輩ふうに少しのけぞる。原点＝ざぶとんの中心の床・正面 -Y"""
    S = M('skin_t'); F = M('fund'); T = M('towel'); HA = M('hair_c')
    parts = [seat_cushion('cush_a')]
    parts += [blob('pelvis', (0, .0, .17), (.21, .15, .11), S, 18, 10),
              blob('belly', (0, -.09, .335), (.255, .205, .205), S, 22, 14),
              blob('chest', (0, -.04, .57), (.27, .175, .175), S, 22, 14),
              blob('sh_l', (.315, -.03, .645), (.105, .1, .105), S, 14, 10), blob('sh_r', (-.315, -.03, .645), (.105, .1, .105), S, 14, 10),
              blob('trap', (0, -.01, .70), (.16, .11, .08), S, 14, 8)]
    parts.append(tube('neck', (0, -.05, .72), (0, -.085, .81), .1, .095, S, 14))
    hc = (0, -.095, .935); hr = (.135, .145, .15)
    parts.append(blob('head', hc, hr, S, 22, 16, rot=(-.08, 0, 0)))
    def fy(x, z): return surf_y(hc, hr, x, z)
    ez = .94
    for sx in (-1, 1):
        x = sx * .054; y = fy(x, ez)
        parts.append(blob('eye', (x, y + .004, ez), (.0215, .011, .0145), M('eyew'), 12, 8))
        parts.append(blob('pupil', (x, y - .0035, ez - .002), (.0085, .004, .0085), M('black'), 8, 6))
        parts.append(blob('lid', (x, y - .0015, ez + .0085), (.0245, .0125, .0095), S, 12, 8))       # 重たいまぶた
        parts.append(blob('brow', (sx * .057, y - .003, ez + .03), (.035, .0085, .0105), HA, 10, 6, rot=(0, sx * .22, 0)))
        parts.append(blob('cheek', (sx * .092, fy(sx * .092, ez - .05) + .005, ez - .05), (.032, .011, .026), M('cheek'), 10, 8))
        parts.append(blob('ear', (sx * .138, -.085, ez), (.015, .024, .038), S, 8, 6))
    parts.append(blob('nose', (0, fy(0, ez - .035) - .006, ez - .035), (.027, .026, .027), M('skin'), 12, 8))
    parts.append(blob('must_l', (-.025, fy(-.025, ez - .075) - .002, ez - .077), (.03, .01, .012), HA, 10, 6, rot=(0, -.25, 0)))
    parts.append(blob('must_r', (.025, fy(.025, ez - .075) - .002, ez - .077), (.03, .01, .012), HA, 10, 6, rot=(0, .25, 0)))
    parts.append(blob('mouth', (0, fy(0, ez - .098) - .0, ez - .098), (.03, .006, .012), M('black'), 10, 6))
    parts.append(blob('teeth', (0, fy(0, ez - .093) - .002, ez - .093), (.024, .004, .005), M('eyew'), 10, 6))
    parts.append(blob('chin', (0, fy(0, ez - .12) + .0, ez - .125), (.07, .05, .04), S, 12, 8))
    parts.append(blob('stubble', (0, fy(0, ez - .115) - .004, ez - .122), (.065, .035, .028), HA, 12, 8, rot=(0, 0, 0)))
    parts[-1].scale = (1, 1, 1)
    # 短い髪（頭の上とうしろ）
    parts.append(blob('hair', (0, -.07, ez + .03), (.14, .15, .125), HA, 20, 12, rot=(-.08, 0, 0)))
    # はちまき（タオル）：ひたいに巻いて、右うしろでむすぶ
    parts.append(band('hachimaki', (0, -.095, 0), .1215 + .012, .131 + .012, ez + .05, .06, T, n=40, bulge=.008, rows=5))
    parts.append(blob('knot', (.14, -.04, ez + .05), (.026, .026, .026), T, 10, 8))
    for sx, L in ((0.02, .11), (-.02, .085)):
        P = [[(.14 + sx + .028 * (j - 1) + .01 * i * (1 if sx > 0 else -1), -.04 + .02 * i, ez + .04 - .12 * i / 4) for j in range(3)] for i in range(5)]
        parts.append(gridob('tail', P, T, ang=70))
    # ふんどし：腰の帯・前だれ・横のむすび目（ふつうの伝統的な下着。控えめに）
    parts.append(band('fund_belt', (0, -.09, 0), .243, .198, .245, .07, F, n=56, bulge=.014, rows=5, wob=.002))
    nu, nv = 9, 12; P = []
    for i in range(nv + 1):
        t = i / nv; w = .09 - .03 * t; y = -.292 - .105 * t ** .9; z = .255 - .09 * t
        P.append([(w * (2 * j / (nu - 1) - 1) , y - .012 * math.sin(j * 1.7 + t * 3) * t, z) for j in range(nu)])
    parts.append(gridob('fund_panel', P, F, ang=70))
    Pb = [[(w_ * (2 * j / (nu - 1) - 1), .108 + .09 * t_ ** .9 + .012 * math.sin(j * 1.3 + t_ * 3) * t_, .255 - .155 * t_) for j in range(nu)] for t_, w_ in ((i / nv, .1 - .02 * i / nv) for i in range(nv + 1))]
    parts.append(gridob('fund_back', Pb, F, ang=70))
    parts.append(gridob('fund_panel_b', [[(p[0], p[1] + .006, p[2] - .002) for p in r] for r in P], F, ang=70))
    parts.append(blob('fund_knot', (.215, -.19, .245), (.04, .035, .035), F, 10, 8))
    for sy_, ax in ((1, .1), (-1, -.05)):
        parts.append(tube('fund_tail', (.225, -.19, .24), (.28 + ax * .3, -.17 - ax, .13), .018, .012, F, 8, cap=False))
    # 腕：右（-X）にお猪口、左（+X）はひざの上
    parts += limb('arm_r', [(-.315, -.03, .645), (-.385, -.17, .41), (-.235, -.39, .45)], [.095, .078, .066], S, 12)
    parts += limb('arm_l', [(.315, -.03, .645), (.40, -.15, .42), (.46, -.27, .245)], [.095, .078, .066], S, 12)
    parts.append(hand((-.235, -.40, .455), S, .058, rot=(0, 0, .3))); parts.append(hand((.47, -.28, .24), S, .055, rot=(0, 0, -.4)))
    cup = ochoko((-.235, -.415, .475)); parts.append(cup)
    parts.append(tube('thumb', (-.205, -.385, .47), (-.205, -.43, .505), .014, .011, S, 8))
    for k in range(3): parts.append(tube('fing', (-.27, -.435 - .004 * k, .465 + .012 * k), (-.2, -.45, .475 + .012 * k), .0105, .009, S, 6))
    # 脚（あぐら）
    parts += limb('leg_r', [(-.15, -.01, .17), (-.46, -.285, .145), (.25, -.40, .10)], [.12, .095, .065], S, 12)
    parts += limb('leg_l', [(.15, -.01, .17), (.46, -.285, .145), (-.22, -.30, .19)], [.12, .095, .065], S, 12)
    parts += foot((.30, -.40, .095), S, .055, .1, .048, .0)
    parts += foot((-.30, -.31, .20), S, .055, .1, .048, .0)
    ob = join(parts, 'tut_chinko'); return ob

# ====================== 部屋の見本（確認の絵） ======================
def file_mat(name, path, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); L.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m

def mockup(view='a'):
    """6m × 5m の部屋に置き物を並べて Cycles で描く（ゲームの見た目の目安）"""
    new_scene()
    RW, RD, RH = 6.0, 5.0, 2.6
    logm = file_mat('mat_logwall', f'{TEXD}/tut_logwall.jpg', .85); flm = file_mat('mat_floor', f'{TEXD}/tut_floor.jpg', .6)
    for nm, sz, loc, mm, tile in (('floor', (RW, RD, .1), (0, 0, -.05), flm, 1.2), ('ceil', (RW + .2, RD + .2, .1), (0, 0, RH + .05), M('wood_dk'), .5),
                                   ('wall_n', (RW + .2, .1, RH), (0, RD / 2 + .05, RH / 2), logm, 1.0), ('wall_s', (RW + .2, .1, RH), (0, -RD / 2 - .05, RH / 2), logm, 1.0),
                                   ('wall_w', (.1, RD, RH), (-RW / 2 - .05, 0, RH / 2), logm, 1.0), ('wall_e', (.1, RD, RH), (RW / 2 + .05, 0, RH / 2), logm, 1.0)):
        o = cube(nm, sz, loc, mm, bevel=0); uvbox(o, tile)
    def place(fn, loc, rot=0., keep=()):
        obs = scene_diff(fn); xf(obs, loc, (0, 0, rot), keep_origin=keep); return obs
    place(b_kotatsu, (0, -.2, 0))
    ga = scene_diff(b_gatasu); xf(ga, (-.95, -.2, 0), (0, 0, math.pi / 2))
    ch = scene_diff(b_chinko); xf(ch, (.95, -.2, 0), (0, 0, -math.pi / 2))
    place(b_bed, (-1.95, -1.5, 0))
    place(b_closet, (-2.2, RD / 2 - .3, 0), 0, ('door_l', 'door_r'))
    place(b_window, (.3, RD / 2, 1.0), 0)
    place(b_window, (-RW / 2, .6, 1.0), -math.pi / 2)
    place(b_breaker, (1.9, RD / 2, 1.2), 0, ('lever',))
    place(b_fridge, (2.55, RD / 2 - .28, 0), 0, ('door', 'door_freezer'))
    place(b_stove, (RW / 2 - .6, -1.0, 0), -math.pi / 2)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 90; sc.cycles.device = 'CPU'
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.04, .05, .09, 1)
    def light(kind, name, loc, energy, col, size=.2, rot=None):
        ld = bpy.data.lights.new(name, kind); ld.energy = energy; ld.color = col
        if kind == 'POINT': ld.shadow_soft_size = size
        else: ld.size = size
        lo = bpy.data.objects.new(name, ld); sc.collection.objects.link(lo); lo.location = loc
        if rot: lo.rotation_euler = rot
    light('POINT', 'lamp', (0, -.2, 2.35), 700, (1, .72, .42), .3)
    light('POINT', 'stove_l', (RW / 2 - .8, -1.0, .5), 120, (1, .45, .18), .15)
    light('AREA', 'fill', (-2.6, -2.2, 2.4), 300, (1, .85, .65), 3, (math.radians(50), 0, math.radians(-40)))
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, RD / 2 + 1.2, 1.2), rotation=(math.pi / 2, 0, 0)); bd = bpy.context.active_object
    bm_ = mat('backdrop', hexc('#0b1430'), 1, 0, emit=hexc('#1a2c5a')); bm_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.2; bd.data.materials.append(bm_)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(-RW / 2 - 1.2, .6, 1.2), rotation=(0, math.pi / 2, 0)); bd2 = bpy.context.active_object; bd2.data.materials.append(bm_)
    cam = bpy.data.cameras.new('c'); cam.lens = 21
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    if view == 'a': co.location = (-2.75, -2.3, 1.75); tg = Vector((.4, .6, .7))
    elif view == 'b': co.location = (2.8, -2.3, 1.7); tg = Vector((-.6, .8, .6))
    else: co.location = (.2, -2.35, 1.5); tg = Vector((0, .4, .6))
    co.rotation_euler = (tg - Vector(co.location)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x = 1280; sc.render.resolution_y = 800
    render(f'{PREV}/room_mockup_{view}.png')

def sheet_chars():
    """人物を 4 方向から（正面・右・うしろ・上から）"""
    for name, fn, tg in (('tut_gatasu', b_gatasu, (0, -.1, .45)), ('tut_chinko', b_chinko, (0, -.1, .55))):
        for az in (0, 90, 180):
            new_scene(); scene_diff(fn); preview(f'{name}_az{az}', tg, 2.3, az, 12, 640, 640)

def test_open():
    """開閉の確認の絵：冷蔵庫の扉・クローゼットの扉・ブレーカーのレバーを回してみる（原点がちょうつがいの線にあれば、ふちを軸に回る）"""
    new_scene(); scene_diff(b_fridge)
    for n, a in (('door', -100), ('door_freezer', -70)): bpy.data.objects[n].rotation_euler = (0, 0, math.radians(a))
    preview('test_fridge_open', (0, -.2, .6), 3.0, -35, 15)
    new_scene(); scene_diff(b_closet)
    bpy.data.objects['door_l'].rotation_euler = (0, 0, math.radians(105)); bpy.data.objects['door_r'].rotation_euler = (0, 0, math.radians(-105))
    preview('test_closet_open', (0, 0, .95), 4.5, -30, 12)
    new_scene(); scene_diff(b_breaker); bpy.data.objects['lever'].rotation_euler = (math.radians(180), 0, 0)
    preview('test_breaker_on', (0, 0, .2), 1.4, -28, 12)

# ====================== 実行 ======================
def run_prop(name, fn, target, dist, az=-35, el=22, w=640, h=640, keep=(), fmt='JPEG', **kw):
    new_scene(); scene_diff(fn)
    tr, kb = export_glb(name, keep=keep, fmt=fmt)
    preview(name, target, dist, az, el, w, h, **kw)
    return tr, kb

PROPS = {
    'tut_can':     (b_can, (0, 0, .06), .32, -30, 20, {}),
    'tut_kotatsu': (b_kotatsu, (0, 0, .3), 2.9, -30, 32, {}),
    'tut_fridge':  (b_fridge, (0, 0, .6), 3.0, -30, 15, dict(keep=('door', 'door_freezer'))),
    'tut_bed':     (b_bed, (0, 0, .35), 4.0, -40, 28, {}),
    'tut_closet':  (b_closet, (0, 0, .95), 4.5, -30, 12, dict(keep=('door_l', 'door_r'))),
    'tut_breaker': (b_breaker, (0, 0, .2), 1.4, -28, 12, dict(keep=('lever',))),
    'tut_window':  (b_window, (0, 0, .5), 3.0, -25, 8, dict(fmt='AUTO')),
    'tut_stove':   (b_stove, (0, 0, .3), 1.6, -30, 18, {}),
    'tut_gatasu':  (b_gatasu, (0, -.1, .45), 2.2, -25, 15, {}),
    'tut_chinko':  (b_chinko, (0, -.1, .55), 2.4, -25, 15, {}),
}

if __name__ == '__main__':
    only = os.environ.get('ONLY'); make_textures()
    if only and only.startswith('mockup'): mockup(only[7:] or 'a'); sys.exit(0)
    if only == 'sheet': sheet_chars(); sys.exit(0)
    if only == 'open': test_open(); sys.exit(0)
    for n, (fn, tg, di, az, el, kw) in PROPS.items():
        if only and only != n: continue
        run_prop(n, fn, tg, di, az, el, **kw)


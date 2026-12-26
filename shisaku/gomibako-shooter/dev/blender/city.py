"""街 10 種類（city0.glb 〜 city9.glb）。1 つの街＝いくつかの建物・小物で、絵は 1 枚にまとめる。
向き：正面は -Y（glTF では +Z）。原点は正面の足もとのまんなか。うしろの面は見えないので作らない。
名前：b_…（道の両側に並ぶ建物）、p_…（道ばたの小物）、f_…（遠くの大きなもの）、g_…（道をまたぐ門。原点は道のまんなか）"""
from kit import *
import kit, signs as S, random
from PIL import Image, ImageDraw, ImageFilter
from mathutils import noise as NZ
i_theme = int(sys.argv[1]); out = sys.argv[2]; prev = sys.argv[3] if len(sys.argv) > 3 else None
reset(); rn = random.Random(10 + i_theme); U = rn.uniform


def M(n, c, r=.7, me=0, **k):
    k.setdefault('ao', .9); k.setdefault('dirt', .55); k.setdefault('var', .16); return mat(n, c, r, me, **k)


def E_(n, c, p=1.0): return mat(n, c, .4, 0, emit=c, power=p, dirt=0, var=.06, ao=.05)


def windows():
    """窓の中のようす（あかり・カーテン・人影・棚）"""
    r = []
    for i in range(8):
        im = Image.new('RGB', (128, 160), (0, 0, 0)); d = ImageDraw.Draw(im); w = random.Random(i)
        a, b = [((255, 214, 140), (190, 110, 50)), ((255, 236, 190), (200, 140, 80)), ((190, 226, 255), (70, 110, 160)), ((255, 170, 120), (140, 50, 40)), ((255, 220, 150), (150, 90, 50)), ((30, 34, 52), (12, 14, 26)), ((36, 40, 60), (16, 18, 30)), ((255, 190, 210), (150, 60, 110))][i]
        for y in range(160): t = y / 160; d.line((0, y, 128, y), fill=tuple(int(a[k] * (1 - t) + b[k] * t) for k in range(3)))
        dk = tuple(int(v * .45) for v in b)
        if i in (0, 4, 6): d.polygon([(0, 0), (40, 0), (22, 160), (0, 160)], fill=dk); d.polygon([(128, 0), (88, 0), (106, 160), (128, 160)], fill=dk)
        if i in (1, 5): [d.line((0, y, 128, y), fill=dk, width=3) for y in range(0, 96, 9)]
        if i in (2, 4): d.ellipse((50, 74, 78, 104), fill=dk); d.rectangle((40, 102, 88, 160), fill=dk)
        if i in (1, 3, 7): d.rectangle((0, 112, 128, 118), fill=dk); [d.rectangle((x, 112 - w.randint(14, 40), x + 10, 112), fill=dk) for x in range(8, 120, 15)]
        im = im.filter(ImageFilter.GaussianBlur(1.6)); p = S.save(im, f'win{i}'); r.append(mat(f'win{i}', img=p, img_emit=.95 if i not in (5, 6) else .35, rough=.12, dirt=.2, ao=.3))
    return r


WIN = windows()
def win(w, h, x, z, y=0.0, fr=None, lit=.6, sill=True, bars=1, rail=False, d=.09):
    """窓：枠・ガラス・さん・窓台"""
    fr = fr or M('wfr', '#3a3d46', .4, .5); g = rn.choice(WIN[:5] + WIN[7:]) if rn.random() < lit else rn.choice(WIN[5:7])
    o = [quad(w, h, g, (x, y - .015, z), (0, 0, PI))]
    for s in (-1, 1): o.append(box(.07, d, h + .14, fr, (x + s * (w / 2 + .03), y - d / 2, z), b=0))
    for s in (-1, 1): o.append(box(w + .2, d * (1.7 if s < 0 and sill else 1), .07, fr, (x, y - d / 2 * (1.7 if s < 0 and sill else 1), z + s * (h / 2 + .03)), b=0))
    for k in range(bars): o.append(box(.04, .05, h, fr, (x - w / 2 + w * (k + 1) / (bars + 1), y - .03, z), b=0))
    if rail:
        for q in range(4): o.append(box(w + .16, .025, .03, fr, (x, y - .2, z - h / 2 + .1 + q * .13), b=0))
    return o


def ac(x, y, z):
    """室外機"""
    m = M('ac', '#c9ccc8', .55, streak=.5); k = M('ack', '#2a2c30', .6)
    return [box(.78, .3, .56, m, (x, y - .15, z), b=.03), cyl(.21, .02, k, loc=(x - .12, y - .305, z), rot=(PI / 2, 0, 0), seg=16), cyl(.07, .035, m, loc=(x - .12, y - .31, z), rot=(PI / 2, 0, 0), seg=10), box(.7, .3, .04, k, (x, y - .15, z - .32), b=0)]


def pipe(pts, r=.05, m=None): return tube(pts, r, m or M('pipe', '#7b7f86', .45, .5, streak=.4), 8, 0)


def board(n, txt, w, h, loc, bg, fg, kind='dela', vert=False, d=.16, glow=1.0, rot=0, frame=None, sub=None, side=None, fr=None, glowc=None, both=False, stripes=None):
    """光る看板の箱。rot=90° で道に突き出す（both で両面）"""
    px = 420; a = w / h; W_, H_ = (int(px * a ** .5), int(px / a ** .5)); p = S.panel(n, txt, bg, fg, W_, H_, kind, frame, vert, sub, glow=glowc, stripes=stripes)
    m = mat('sg_' + n, img=p, img_emit=glow, rough=.35, dirt=.15, ao=.1); b = M('sgfr', '#23242c', .4, .6) if not side else side
    o = [box(w + .1, d, h + .1, b, (0, 0, 0), b=.025), quad(w, h, m, (0, -d / 2 - .012, 0), (0, 0, PI))]
    if both: o.append(quad(w, h, m, (0, d / 2 + .012, 0)))
    if rot: o += [box(.06, .05, .05, b, (w / 2 + .1, 0, z), b=0) for z in (-h * .35, h * .35)]
    T_ = Matrix.Translation(loc) @ Matrix.Rotation(rot, 4, 'Z')
    for q in o: q.data.transform(T_)
    return o


def lantern(x, y, z, r=.2, h=.5, txt='おでん', c=(232, 44, 28), n=None):
    """赤ちょうちん"""
    n = n or 'cho_' + txt; im = Image.new('RGB', (512, 256), c); d = ImageDraw.Draw(im)
    for q in range(0, 256, 18): d.line((0, q, 512, q), fill=tuple(int(v * .72) for v in c), width=3)
    for x0 in (0, 256): S.vput(im, txt, 'yuji', (x0 + 80, 22, x0 + 176, 234), (24, 10, 8))
    m = mat(n, img=S.save(im, n), img_emit=1.0, rough=.7, dirt=0, ao=.05); k = M('chok', '#15110f', .5)
    pr = [(r * .55, 0), (r * .86, h * .12), (r, h * .35), (r, h * .65), (r * .86, h * .88), (r * .55, h)]
    P = catmull([(a, b, 0) for a, b in pr], 2)
    g = grid(1, 1, 12, len(P) - 1, m, lambda u, v: (math.sin(u * 2 * PI) * P[round(v * (len(P) - 1))].x, -math.cos(u * 2 * PI) * P[round(v * (len(P) - 1))].x, P[round(v * (len(P) - 1))].y))
    return [place(g, (x, y, z)), cyl(r * .6, .06, k, loc=(x, y, z - .02), seg=12), cyl(r * .6, .06, k, loc=(x, y, z + h + .02), seg=12), tube([(x, y, z + h), (x, y, z + h + .2)], .012, k, 4)]


def roof(w, d, z, ov=.35, rise=.9, c='#3a4450', snow=0, y0=0):
    """かわらの屋根（正面に下がる片流れ＋棟）。snow：雪の厚み"""
    m = M('kawara' + c, c, .45, .1, streak=.2, dirt=.6); o = []; n = max(6, int((w + 2 * ov) / .3)); X = w / 2 + ov
    def f(u, v): x = -X + u * 2 * X; k = abs(math.sin(u * n * PI)); return (x, y0 - ov + v * (d * .55 + ov), z + v ** .92 * rise + .055 * k + .0)
    o.append(grid(1, 1, n * 4, 5, m, f)); shade(o[-1], 80)
    for i in range(n): x = -X + (i + .5) * 2 * X / n; o.append(cyl(.075, .09, m, loc=(x, y0 - ov - .02, z + .02), rot=(PI / 2, 0, 0), seg=8))
    o += [box(2 * X, .08, .12, M('hana', '#4a2f1e', .7), (0, y0 - ov + .06, z - .07), b=0), box(2 * X + .05, .26, .26, m, (0, y0 + d * .55, z + rise + .06), b=.08)]
    for s in (-1, 1): o += [prism([(0, 0), (d * .55, 0), (d * .55, rise)], .06, M('tuma', '#d8c8a8', .8), b=0)]; o[-1].data.transform(Matrix.Translation((s * w / 2, y0, z - .02)) @ Matrix.Rotation(PI / 2, 4, 'Z'))
    if snow:
        sm = M('snow', '#f2f6fc', .85, dirt=.1, dirtc='#8aa0c8', bump=.25, bscale=8, var=.05)
        def g(u, v):
            x = -X - .06 + u * (2 * X + .12); e = min(1, min(u, 1 - u) * 14) ** .5; q = snow * e * (1 + .3 * NZ.noise(Vector((x * .8, v * 3, z)))); vv = v * (d * .55 + ov + .1); lip = .1 if v < .01 else 0
            return (x, y0 - ov - .08 + vv, z + .06 + (v ** .92) * rise + (q if v > .01 else -.02 - .12 * abs(NZ.noise(Vector((x * 1.7, 0, z))))))
        o.append(grid(1, 1, 22, 8, sm, g))
    return o


def noren(n, txt, w, h, x, y, z, bg, fg, k='yuji', slits=3):
    p = S.panel(n, txt, bg, fg, int(180 * w / h), 180, k); m = mat('nr_' + n, img=p, img_emit=.22, rough=.9, dirt=.35, ao=.2); r = []
    for i in range(slits):
        g = grid(1, 1, 4, 3, m, lambda u, v: (x - w / 2 + (i + u * .96 + .02) * w / slits, y - .05 * math.sin(u * PI) * (1 - v) - .02 * i, z - h / 2 + v * h))
        for l in g.data.uv_layers['src'].data: l.uv.x = (i + l.uv.x) / slits
        r.append(g)
    return r + [tube([(x - w / 2 - .12, y, z + h / 2), (x + w / 2 + .12, y, z + h / 2)], .025, M('take', '#c9a45a', .6), 6)]


def shell(w, d, h, m, z0=0, drop='bf'): return box(w, d, h, m, (0, d / 2, z0 + h / 2), b=.03, drop=drop)


def rooftop(w, d, h, big=True):
    """屋上：手すり壁・水タンク・アンテナ・箱"""
    c = M('para', '#5a5c66', .8, streak=.4); t = M('tank', '#b8c4cc', .4, .3, streak=.5); k = M('ack', '#2a2c30', .6); o = [box(w + .12, .2, .4, c, (0, .1, h + .18), b=.02)] + [box(.2, d, .4, c, (s * (w / 2 - .04), d / 2, h + .18), b=.02) for s in (-1, 1)]
    if big: x = U(-w * .22, w * .22); o += [cyl(.62, 1.2, t, loc=(x, d * .5, h + 1.45), seg=16, b=.08)] + [box(.09, .09, .9, k, (x + a * .42, d * .5 + b * .42, h + .45), b=0) for a in (-1, 1) for b in (-1, 1)]
    x = U(-w * .4, w * .4); o += [tube([(x, .5, h), (x, .5, h + 2.4)], .025, k, 5)] + [box(.6 - q * .12, .03, .03, k, (x, .5, h + 2.3 - q * .22), b=0) for q in range(3)]
    return o


def tower(n, w, d, h, wall, fl=2.8, z1=3.2, cols=3, lit=.6, wallc=None, ribs=False, acs=.2, glass=False):
    """雑居ビル・オフィスの本体。1 階は別に付ける"""
    m = wall; tr = M(n + 'tr', wallc or '#4a4d58', .6, streak=.35); o = [shell(w, d, h, m)]; k = int((h - z1) / fl)
    for f in range(k):
        z = z1 + (f + .5) * fl; o.append(box(w + .1, .1, .14, tr, (0, -.05, z1 + f * fl), b=0))
        for c in range(cols):
            x = -w / 2 + w * (c + .5) / cols; o += win(w / cols * (.86 if glass else .62), fl * (.78 if glass else .52), x, z, 0, lit=lit, bars=1 if not glass else 2, sill=not glass)
            if rn.random() < acs: o += ac(x + .1, -.02, z - fl * .5 + .34)
    if ribs: o += [box(.2, .24, h - z1, tr, (-w / 2 + w * c / cols, -.1, z1 + (h - z1) / 2), b=.02) for c in range(cols + 1)]
    # 側面の窓（道の手前・奥からも見える）
    for s in (-1, 1):
        for f in range(k):
            if rn.random() < .75:
                g = rn.choice(WIN); q = quad(.8, 1.1, g, (0, -.02, 0), (0, 0, PI)); q.data.transform(Matrix.Translation((s * (w / 2 + .012), d * .35, z1 + (f + .5) * fl)) @ Matrix.Rotation(s * PI / 2, 4, 'Z')); o.append(q)
    return o + rooftop(w, d, h, w > 3.5)


def shopfront(n, w, z, name, bg, fg, kind='dela', aw=None, glass=(255, 226, 170), sub=None):
    """1 階の店：ガラス戸・看板・日よけ"""
    im = Image.new('RGB', (512, 256), glass); d = ImageDraw.Draw(im); q = random.Random(n)
    for y in range(256): t = y / 256; d.line((0, y, 512, y), fill=tuple(int(v * (1 - .45 * t)) for v in glass))
    for y in (110, 160, 210):
        d.rectangle((0, y, 512, y + 6), fill=(90, 58, 36)); x = 4
        while x < 505: h_ = q.randint(14, 36); d.rectangle((x, y - h_, x + 14, y), fill=tuple(q.randint(60, 230) for _ in range(3))); x += q.randint(17, 24)
    for x in (200, 330): d.ellipse((x, 60, x + 34, 98), fill=(50, 34, 30)); d.rectangle((x - 8, 96, x + 42, 256), fill=(50, 34, 30))
    im = im.filter(ImageFilter.GaussianBlur(1)); m = mat('sf_' + n, img=S.save(im, 'sf_' + n), img_emit=.9, rough=.12, dirt=.15, ao=.3); fr = M('sff', '#5a4030', .6)
    o = [quad(w - .5, z - .95, m, (0, -.02, (z - .95) / 2 + .12), (0, 0, PI)), box(w, .3, .12, M('step', '#8a8a90', .8), (0, -.15, .06), b=.02)] + [box(.1, .12, z - .9, fr, (-w / 2 + .25 + (w - .5) * c / 4, -.06, (z - .9) / 2 + .1), b=0) for c in range(5)]
    o += board(n, name, w - .3, .72, (0, -.12, z - .42), bg, fg, kind, glow=.85, sub=sub)
    if aw:
        im = Image.new('RGB', (256, 64), aw[0]); d = ImageDraw.Draw(im); [d.rectangle((x, 0, x + 15, 64), fill=aw[1]) for x in range(0, 256, 32)]
        am = mat('aw_' + n, img=S.save(im, 'aw_' + n), rough=.85, img_emit=.12, dirt=.4, ao=.4); o.append(grid(1, 1, 16, 3, am, lambda u, v: ((u - .5) * (w - .1), -1.25 + v * 1.25 if v > .3 else -1.25, z - .95 - .25 + (v - .33) * .8 if v > .3 else z - 1.42 + .04 * abs(math.sin(u * 16 * PI)))))
    return o


def pole(h=7.5):
    """電柱：変圧器・がいし・街灯・張り紙"""
    c = M('denchu', '#8a8780', .85, streak=.4); k = M('dk', '#2a2c32', .5, .4); t = M('trans', '#9aa2a8', .5, .3, streak=.6); o = [cyl(.15, h, c, r2=.11, loc=(0, 0, h / 2), seg=12)]
    for z in (h - .4, h - 1.1): o.append(box(.09, 1.7, .1, k, (0, 0, z), b=0)); o += [cyl(.05, .16, M('gaishi', '#f0ece2', .3), loc=(0, y, z + .12), seg=8) for y in (-.75, -.35, .35, .75)]
    o += [cyl(.27, .75, t, loc=(.32, 0, h - 2.1), seg=14, b=.04), box(.1, .5, .06, k, (.1, 0, h - 1.7), b=0)]
    o += [tube([(0, -.05, h - 2.7), (0, -.7, h - 2.35), (0, -1.0, h - 2.45)], .03, k, 6, 3), box(.2, .42, .1, k, (0, -1.1, h - 2.5), b=.03), box(.15, .34, .03, E_('lampw', '#fff0c8', 1.3), (0, -1.1, h - 2.56), b=0)]
    o += board('chirashi', 'ちくわ質店', .28, 1.5, (0, -.19, 2.6), (250, 214, 40), (190, 30, 30), 'dela', True, d=.03, glow=.12); return o


def vending(x=0):
    """自動販売機"""
    im = Image.new('RGB', (256, 440), (226, 34, 40)); d = ImageDraw.Draw(im); d.rectangle((16, 16, 240, 270), fill=(236, 246, 255)); q = random.Random(3)
    for r in range(3):
        for c in range(6): a = 26 + c * 36; b = 28 + r * 80; col = q.choice([(40, 140, 80), (220, 60, 40), (250, 190, 40), (50, 100, 200), (110, 60, 40)]); d.rounded_rectangle((a, b, a + 24, b + 52), 5, fill=col); d.rectangle((a + 3, b + 18, a + 21, b + 32), fill=(255, 255, 255)); d.rectangle((a, b + 60, a + 24, b + 66), fill=(60, 200, 120))
    S.put(im, 'おでん缶', 'potta', (20, 280, 236, 336), (255, 240, 200)); d.rectangle((40, 372, 216, 420), fill=(30, 20, 24)); m = mat('vend', img=S.save(im, 'vend'), img_emit=.8, rough=.25, dirt=.1, ao=.1); b_ = M('vendb', '#c8242c', .35)
    return [box(1.05, .7, 1.85, b_, (x, .35, .95), b=.03), quad(1.0, 1.75, m, (x, -.012, .96), (0, 0, PI))]


def crates(n=3):
    y = M('crate', '#e0a818', .5, wear=.2); g = M('bott', '#3a2412', .15); o = []
    for i in range(n): o += [box(.46, .36, .3, y, (0, .2, .16 + i * .31), (0, 0, U(-.1, .1)), .02)]
    o += [cyl(.035, .2, g, loc=(-.14 + (k % 3) * .14, .12 + (k // 3) * .16, .16 + n * .31), seg=8) for k in range(6)]; return o


def rock(r, m, seed=0, sq=(1, 1, .7), amp=.35, sub=3, ang=32):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); me = bpy.data.meshes.new('r'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('r', me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    for v in me.vertices: p = v.co.copy(); k = 1 + amp * NZ.fractal(p * 1.3 + Vector((seed, seed * 2, 0)), 1, 2, 4); v.co = Vector((p.x * sq[0], p.y * sq[1], p.z * sq[2])) * k * r
    return shade(o, ang)


def arch(n, txt, bg, fg, kind, pil, h=9.2, w=13.4, bw=9.5, bh=1.7, sub=None, glow=.95, deco=None, frame=None):
    """道をまたぐ門の基本形"""
    o = [cyl(.24, h, pil, loc=(s * w / 2, 0, h / 2), seg=16) for s in (-1, 1)] + [cyl(.4, .5, pil, loc=(s * w / 2, 0, .25), seg=16, b=.06) for s in (-1, 1)]
    for z in (h - .15, h - bh - .75): o.append(tube([(-w / 2, 0, z), (-w / 4, 0, z + .45), (0, 0, z + .6), (w / 4, 0, z + .45), (w / 2, 0, z)], .11, pil, 8, 5))
    for i in range(12): x = -w / 2 + w * (i + .5) / 12; e = .6 * (1 - (2 * x / w) ** 2); o.append(tube([(x, 0, h - bh - .75 + e), (x + (.4 if i % 2 else -.4), 0, h - .15 + e)], .04, pil, 5))
    o += board(n, txt, bw, bh, (0, -.25, h - bh / 2 + .1), bg, fg, kind, d=.25, glow=glow, sub=sub, frame=frame, both=False); return o


# ───────── 街 ─────────
def t0():   # おでん横丁の夜
    wd = M('yaki', '#4a2c1a', .75, bump=.5, bscale=6, bstretch=(14, 1, .5), streak=.2); wl = M('shik', '#c9b48c', .85, streak=.35); mt = M('mort', '#6a6070', .85, streak=.5, bump=.2, bscale=20); ti = M('tile', '#5a3a4a', .4, streak=.5); r = []
    def yatai(n, txt, bg, fg, c2):   # 屋台
        W, H = 3.0, 2.5; o = [box(W, 1.3, .95, wd, (0, .75, .5), b=.03), box(W + .3, .5, .07, M('dai', '#a8713c', .5), (0, .05, .98), b=.02), box(W + .5, 1.9, .12, M('yanek', c2, .6, streak=.3), (0, .55, H + .28), (-.1, 0, 0), .04)]
        o += [box(.09, .09, H, wd, (s * (W / 2 - .05), y, H / 2), b=0) for s in (-1, 1) for y in (-.25, 1.3)] + noren(n, txt, W, .62, 0, -.32, H - .2, bg, fg, 'yuji', 4)
        o += [box(W - .2, .05, 1.5, M('yback', '#7a3a1c', .8), (0, 1.38, 1.7), b=0), quad(W - .3, 1.3, mat('sf_y' + n, img=S.OUT + '/sf_iza.png', img_emit=.8, rough=.4, dirt=.1), (0, 1.34, 1.75), (0, 0, PI))]
        pot = M('nabe', '#b9bec6', .3, .9); o += [box(1.3, .7, .22, pot, (-.4, .5, 1.08), b=.03), box(1.18, .58, .02, mat('dashi', '#c98a3a', .15, emit='#d88a30', power=.4, dirt=0), (-.4, .5, 1.19), b=0)]
        for i in range(9): x = -.9 + (i % 5) * .25; y = .35 + (i // 5) * .3; o.append([ball(.09, M('tama', '#fbf0dc', .4), (x, y, 1.21), u=8, v=6), cyl(.07, .22, M('chk', '#d08a3e', .5), loc=(x, y, 1.22), rot=(0, PI / 2, .4), seg=8), box(.17, .17, .06, M('kon', '#6a6a72', .4), (x, y, 1.22), b=.01)][i % 3])
        for x in (-1.72, 1.72): o += lantern(x, -.35, H - .75, .24, .58)
        for x in (-.9, .1, 1.0): o += [cyl(.18, .06, M('isu', '#c23a2a', .5), loc=(x, -.75, .55), seg=12), cyl(.03, .52, M('dk', '#2a2c32', .5, .4), loc=(x, -.75, .27), seg=6), cyl(.15, .03, M('dk', '#2a2c32', .5, .4), loc=(x, -.75, .02), seg=10)]
        return o
    shopfront('iza', 2, 3, '酒', (0, 0, 0), (255, 255, 255))
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
    r.append(join('b_yatai', yatai('oden', 'おでん', (196, 30, 34), (255, 244, 220), '#8a2a22'), 1.5)); r.append(join('b_yatai2', yatai('ramen', 'らーめん', (28, 52, 120), (255, 244, 220), '#2a3a6a'), 1.4))
    W = 5.4; o = [shell(W, 4, 5.4, wl)] + shopfront('izakaya', W - .4, 2.7, '居酒屋 こんにゃん', (30, 18, 14), (255, 206, 90), 'yuji') + roof(W, 1.4, 2.9, .5, .45, y0=-.05) + roof(W, 4, 5.4, .5, 1.5)
    for x in np.linspace(-W / 2 + .05, W / 2 - .05, 5): o.append(box(.13, .1, 2.2, wd, (x, -.03, 4.3), b=0))
    for x in (-1.9, -.65, .65, 1.9): o += win(1.0, 1.2, x, 4.3, 0, wd, .85, bars=3, rail=x < 0)
    for x in (-2.2, -1.1, 0, 1.1, 2.2): o += lantern(x, -.6, 1.36, .17, .42, '居酒屋')
    r.append(join('b_izakaya', o + board('sakev', '地酒', .5, 1.7, (-W / 2 - .1, -.5, 4.4), (240, 232, 210), (170, 24, 24), 'yuji', True, rot=PI / 2, both=True), 1.1))
    W = 4.2; o = tower('zak', W, 4, 14, mt, cols=2, acs=.5, lit=.65) + shopfront('snack', W - .2, 3.0, 'スナック ちくわ', (120, 20, 90), (255, 220, 250), 'reg')
    for i, (t, bg, fg) in enumerate((('カラオケ', (20, 60, 200), (255, 255, 255)), ('BAR 串', (18, 14, 24), (255, 60, 140)), ('まーじゃん', (20, 120, 70), (255, 240, 120)), ('占い', (90, 30, 150), (255, 220, 120)), ('ホルモン', (210, 40, 30), (255, 250, 230)))): o += board('zk%d' % i, t, 1.15, 1.5, (W / 2 - .15, -.72, 4.2 + i * 1.75), bg, fg, 'dela' if i % 2 == 0 else 'reg', len(t) > 3, rot=PI / 2, both=True, glow=1.0)
    r.append(join('b_zakkyo', o + [pipe([(-W / 2 + .2, -.1, 0), (-W / 2 + .2, -.1, 13)]), pipe([(-W / 2 + .4, -.1, 3), (-W / 2 + .4, -.1, 11)], .035)], .9))
    W = 5.0; o = tower('bil', W, 4, 9.5, ti, cols=3, lit=.7, wallc='#3a2834') + shopfront('yakitori', W - .2, 3.0, '焼きとり', (180, 24, 20), (255, 236, 190), 'reg', aw=((230, 60, 40), (250, 240, 220))) + board('yakiv', '大衆酒場', .95, 4.4, (-W / 2 + .1, -.62, 6.2), (255, 206, 40), (190, 20, 20), 'dela', True, rot=PI / 2, both=True)
    r.append(join('b_sakaba', o, .95)); r.append(join('p_pole', pole(), 1.0)); r.append(join('p_vending', vending() + [place(q, (.95, 0, 0)) for q in crates(3)], 1.0))
    st = M('st', '#2a2c32', .5, .4); o = [cyl(.06, 3.0, st, loc=(0, 0, 1.5), seg=8), tube([(0, 0, 2.9), (0, -.25, 3.05), (0, -.5, 2.95)], .03, st, 6, 3)] + lantern(0, -.5, 2.1, .3, .68, '横丁'); r.append(join('p_lamp', o, 1.0))
    red = M('shu', '#c02a22', .45, streak=.2); o = arch('yokocho', 'おでん横丁', (150, 18, 22), (255, 226, 120), 'reg', red, bw=8.6, bh=1.8, frame=(255, 206, 90))
    for i in range(9): x = -5.4 + i * 1.35; o += lantern(x, -.1, 9.2 - 2.5 + .55 * (1 - (x / 6.7) ** 2) - .85, .3, .74, '祭')
    r.append(join('g_arch', o, 1.1)); return r


def t1():   # 夕焼け商店街
    r = []; cr = M('cream', '#d9bd96', .85, streak=.5); pk = M('salmon', '#b87860', .8, streak=.4); gr = M('mint', '#8fa890', .8, streak=.45); wd = M('ita', '#7a5030', .75, bump=.5, bscale=6, bstretch=(1, 1, 12))
    def shop(n, wall, name, bg, fg, aw, goods, rf, kind='dela'):
        W = 5.0; o = [shell(W, 4, 5.6, wall)] + shopfront(n, W - .1, 3.0, name, bg, fg, kind, aw=aw) + roof(W, 4, 5.6, .4, 1.3, rf)
        for x in (-1.5, 0, 1.5): o += win(1.05, 1.15, x, 4.4, 0, M('alw', '#c9ccd0', .4, .4), .55, bars=1, rail=True)
        o += ac(1.6, -.05, 3.45)
        for k in range(3):   # 店先の台と品物
            x = -1.5 + k * 1.5; o += [box(1.25, .8, .5, wd, (x, -.75, .27), (-.0, 0, 0), .02), box(1.2, .75, .06, wd, (x, -.75, .58), (.25, 0, 0), .01)]
            for q in range(10): c = goods[(k + q // 5) % len(goods)]; o.append(ball(.105, M('g' + c, c, .4), (x - .46 + (q % 5) * .23, -.98 + (q // 5) * .32, .58 + (q // 5) * .09), u=8, v=6))
        return o
    r.append(join('b_yaoya', shop('yaoya', cr, '八百屋 だいこん', (30, 120, 60), (255, 250, 220), ((40, 140, 70), (250, 246, 230)), ['#e8402c', '#5aa838', '#f2a02c', '#f4eedc'], '#5a4a44'), 1.1))
    r.append(join('b_niku', shop('niku', pk, 'お肉の はんぺん堂', (196, 40, 36), (255, 244, 220), ((220, 50, 40), (250, 246, 230)), ['#c8503c', '#e09a5a', '#8a3a2a'], '#4a5a6a', 'rock'), 1.1))
    r.append(join('b_dagashi', shop('daga', gr, 'だがし がんも', (250, 190, 40), (120, 40, 20), ((60, 110, 190), (250, 246, 230)), ['#ff6a9a', '#48b8e8', '#ffd23c', '#7ad060'], '#6a3a34', 'potta'), 1.1))
    # 銭湯
    W = 7.0; o = [shell(W, 5, 4.4, cr)] + roof(W, 5, 4.4, .7, 1.8, '#3e4a54') + roof(3.4, 1.6, 3.2, .4, .8, '#3e4a54', y0=-1.3) + noren('yu', 'ゆ', 2.6, .9, 0, -1.25, 2.55, (24, 70, 150), (255, 255, 255), 'yuji', 3) + [box(.2, .2, 3.2, wd, (s * 1.6, -1.2, 1.6), b=.02) for s in (-1, 1)]
    for x in (-2.6, 2.6): o += win(1.4, 1.3, x, 2.0, 0, wd, 1, bars=3)
    o += [quad(2.8, 2.3, WIN[1], (0, -.02, 1.3), (0, 0, PI)), cyl(.5, 13, M('entotsu', '#a89a90', .85, streak=.6), r2=.38, loc=(2.4, 4, 6.5), seg=16)] + board('sentov', 'ちくわ湯', .6, 4, (2.4, 3.5, 10), (168, 154, 144), (30, 40, 70), 'yuji', True, d=.02, glow=.05) + board('sento', 'ちくわ湯', 2.6, .6, (0, -1.7, 3.55), (60, 30, 16), (255, 226, 160), 'yuji', glow=.7)
    r.append(join('b_sento', o, .95)); W = 4.4; o = tower('mans', W, 4, 9, pk, cols=2, acs=.4, lit=.5, wallc='#8a5a4a') + shopfront('kissa', W - .1, 3.0, '純喫茶 こんぶ', (80, 40, 24), (255, 222, 150), 'yuji', aw=((110, 50, 30), (220, 180, 120)))
    r.append(join('b_kissa', o, .95)); r.append(join('p_pole', pole(), 1))
    st = M('lamp', '#3e6a5c', .5, .4); o = [cyl(.08, 4.4, st, loc=(0, 0, 2.2), seg=10), cyl(.16, .5, st, loc=(0, 0, .25), seg=10, b=.03), tube([(0, 0, 4.2), (0, -.5, 4.7), (0, -.95, 4.5)], .04, st, 6, 4), ball(.24, E_('suzu', '#ffe2a0', 1.1), (0, -.95, 4.25), u=14, v=10)]
    o += [place(quad(.6, .95, mat('flag', img=S.panel('flag', '大売出', (230, 60, 50), (255, 246, 200), 200, 320, 'potta', None, True), img_emit=.3, rough=.8, dirt=.2), (0, 0, 0), (0, 0, PI), both=False), (0, -.42, 3.4))]; o.append(dup(o[-1], rot=(0, 0, 0))); o[-1].data.flip_normals(); r.append(join('p_lamp', o, 1.1))
    o = [cyl(.26, 1.1, M('post', '#d02a22', .35), loc=(0, .2, .62), seg=18, b=.02), cyl(.3, .12, M('post', '#d02a22', .35), loc=(0, .2, .06), seg=18, b=.02), ball(.29, M('post', '#d02a22', .35), (0, .2, 1.17), scale=None, u=18, v=10), box(.3, .04, .05, M('postk', '#1a1012', .5), (0, -.06, 1.0), b=0)]; r.append(join('p_post', o + [place(q, (1.1, 0, 0)) for q in vending()], 1))
    o = arch('ginza', 'ちくわ銀座', (240, 226, 190), (200, 50, 40), 'potta', M('archg', '#4a7a6a', .5, .3, streak=.4), bw=8.4, bh=1.6, glow=.7, frame=(226, 90, 60))
    for i in range(13): x = -6 + i; o.append(ball(.16, E_('suzu', '#ffe2a0', 1.1), (x, -.15, 6.75 + .6 * (1 - (x / 6.7) ** 2) - .22), u=10, v=8))
    r.append(join('g_arch', o, 1.1)); return r


def t2():   # 雨のネオン街
    r = []; a = M('gla', '#1b2436', .25, .3, streak=.2); b = M('pan', '#343c50', .5, .2, streak=.4); c = M('dtile', '#2a2030', .35, streak=.4)
    def neon(pts, col, k=.05): return tube(pts, k, E_('ne' + col, col, 1.6), 6)
    def big(n, w, h, wall, cols, signs, glass=True):
        o = tower(n, w, 5, h, wall, 3.0, 4.2, cols, .7, '#20283a', True, .1, glass) + shopfront(n, w - .3, 3.9, signs[0][0], signs[0][1], signs[0][2], 'dela', glass=(200, 236, 255))
        for i, (t, bg, fg, W, H, z, sx) in enumerate(signs[1:]): o += board(f'{n}{i}', t, W, H, (sx * (w / 2 - .2), -W / 2 - .15, z), bg, fg, ['reg', 'dela'][i % 2], True, .3, 1.0, PI / 2, frame=fg, both=True, glowc=fg)
        for x in (-w / 2 - .06, w / 2 + .06): o.append(neon([(x, -.12, 4.2), (x, -.12, h)], ['#22e6ff', '#ff2e88', '#c86bff'][int(h) % 3]))
        return o + [neon([(-w / 2, -.12, h + .4), (w / 2, -.12, h + .4)], '#ff2e88')]
    r.append(join('b_neo1', big('neoa', 6, 19, a, 3, [('GAME ちくわ', (20, 20, 60), (90, 240, 255)), ('カラオケ', (30, 8, 60), (255, 90, 190), 1.5, 6.4, 9.5, 1), ('24H', (8, 30, 44), (90, 250, 255), 1.4, 2.4, 14.8, -1)]), 1))
    r.append(join('b_neo2', big('neob', 5, 23, b, 2, [('ドラッグ こんぶ', (240, 230, 40), (220, 20, 60)), ('ホテル', (50, 10, 20), (255, 210, 60), 1.5, 5, 15, -1), ('寿司', (150, 16, 20), (255, 255, 255), 1.7, 3.2, 8, 1), ('麻雀', (6, 50, 34), (110, 255, 170), 1.3, 3, 18.6, 1)], False), 1))
    o = big('neoc', 7, 13, c, 4, [('ネオン食堂', (180, 20, 90), (255, 240, 250)), ('居酒屋', (180, 24, 20), (255, 240, 200), 1.3, 3.8, 8, 1)])   # 大きな画面
    im = Image.new('RGB', (512, 320), (20, 10, 50)); d = ImageDraw.Draw(im)
    for y in range(320): d.line((0, y, 512, y), fill=(int(255 - y * .5), 40 + y // 4, 140 + y // 3))
    d.rounded_rectangle((60, 70, 210, 270), 40, fill=(240, 206, 150)); [d.rectangle((60, y, 210, y + 26), fill=(190, 100, 40)) for y in (96, 220)]; d.rectangle((70, 140, 200, 168), fill=(14, 14, 24)); S.put(im, 'STYLISH', 'dela', (222, 70, 500, 150), (255, 255, 255)); S.put(im, 'ゴミは箱へ', 'potta', (222, 170, 500, 240), (90, 250, 255))
    for y in range(0, 320, 4): d.line((0, y, 512, y), fill=(0, 0, 0))
    lm = mat('led', img=S.save(im.filter(ImageFilter.GaussianBlur(.8)), 'led'), img_emit=1.0, rough=.2, dirt=0); o += [box(6.2, .4, 4.0, M('sgfr', '#23242c', .4, .6), (0, -.3, 10.2), b=.05), quad(5.9, 3.7, lm, (0, -.52, 10.2), (0, 0, PI))]; r.append(join('b_neo3', o, 1.05))
    st = M('st', '#2a2c32', .4, .6); o = [cyl(.09, 6, st, loc=(0, 0, 3), seg=10), tube([(0, 0, 5.9), (0, -.8, 6.3), (0, -1.7, 6.2)], .05, st, 8, 4), box(.3, .8, .08, st, (0, -1.8, 6.2), b=.02), box(.22, .7, .03, E_('lampc', '#c8ecff', 1.5), (0, -1.8, 6.15), b=0)] + board('walk', 'ゴミ捨場', .5, 1.5, (0, -.16, 2.7), (20, 60, 160), (255, 255, 255), 'dela', True, d=.08, glow=.5); r.append(join('p_lamp', o, 1))
    r.append(join('p_vending', vending() + [place(q, (1.1, 0, 0)) for q in vending()], 1)); r.append(join('p_pole', pole(8), 1))
    o = [cyl(.2, 10, st, loc=(s * 6.7, 0, 5), seg=12) for s in (-1, 1)] + [box(13.6, .3, .3, st, (0, 0, z), b=.03) for z in (9.9, 8.4)] + [tube([(-6.7 + i * 1.12, 0, 8.4), (-6.14 + i * 1.12, 0, 9.9), (-5.58 + i * 1.12, 0, 8.4)], .05, st, 5) for i in range(12)] + board('neoarch', 'ネオン一番街', 7.2, 1.7, (0, -.35, 9.2), (22, 6, 44), (255, 100, 200), 'reg', d=.3, frame=(80, 240, 255), glowc=(255, 40, 150))
    for s in (-1, 1): o += [box(.5, .4, 1.4, st, (s * 4.7, -.3, 9.0), b=.05)] + [cyl(.17, .06, E_('sig' + c_, c_, 1.3), loc=(s * 4.7, -.52, 9.42 - k * .42), rot=(PI / 2, 0, 0), seg=14) for k, c_ in enumerate(('#ff3030', '#5a4a10', '#0e4a34'))]
    r.append(join('g_arch', o, 1.1)); return r


def t3():   # 港の倉庫
    r = []
    def br(T, b): t = T.n('TexBrick'); t.inputs['Scale'].default_value = 2.2; t.inputs['Mortar Size'].default_value = .018; mp = T.n('Mapping'); mp.inputs['Rotation'].default_value = (PI / 2, 0, 0); T.l(T.n('TexCoord').outputs['Object'], mp.inputs[0]); T.l(mp.outputs[0], t.inputs[0]); t.inputs[1].default_value = lin('#a8482e'); t.inputs[2].default_value = lin('#7a3020'); t.inputs[3].default_value = lin('#8a8078'); return {'col': t.outputs[0], 'h': T.math('MULTIPLY', t.outputs[1], -.6)}
    bk = M('brick', '#9a4028', .85, tex=br, streak=.3); st = M('st', '#3a4650', .45, .7, wear=.3); wh = M('wh', '#d8d4c8', .8, streak=.4); rs = M('rust', '#7a4a30', .8, .3, streak=.6)
    for n, W, num in (('b_soko', 9, 3), ('b_soko2', 7, 7)):
        H = 5.4; o = [prism([(-W / 2, 0), (W / 2, 0), (W / 2, H), (0, H + 2), (-W / 2, H)], 6, bk, (0, 3, 0)), tube([(-W / 2 - .2, -.08, H + .02), (0, -.08, H + 2.1), (W / 2 + .2, -.08, H + .02)], .16, wh, 6), box(3.6, .16, 3.4, M('shut', '#4a6a78', .5, .5, streak=.6), (0, -.06, 1.75), b=.02), box(4.0, .24, .24, wh, (0, -.1, 3.55), b=.02), cyl(.75, .1, wh, loc=(0, -.05, H + .6), rot=(PI / 2, 0, 0), seg=28)]
        for q in range(12): o.append(box(3.5, .05, .06, M('shut2', '#3a5460', .5, .5), (0, -.15, .3 + q * .27), b=0))
        o += board(n + 'no', str(num), 1.15, 1.15, (0, -.13, H + .6), (216, 212, 200), (40, 60, 90), 'dela', d=.03, glow=.12) + board(n + 's', 'ちくわ港運', 3.2, .7, (0, -.12, 4.4), (24, 50, 80), (240, 244, 250), 'dela', d=.08, glow=.45)
        for s in (-1, 1): o += win(1.2, 1.3, s * (W / 2 - 1.2), 2.6, 0, wh, .7, bars=2); o += [tube([(s * 2.3, -.1, 4.3), (s * 2.3, -.7, 4.6), (s * 2.3, -.95, 4.35)], .03, st, 6, 3), lathe([(.05, .12), (.26, 0)], st, 12, (s * 2.3, -.95, 4.22)), ball(.1, E_('lampw', '#ffe6a8', 1.5), (s * 2.3, -.95, 4.2), u=8, v=6)]
        o.append(box(W + .6, 6.2, .1, M('trr', '#4a5058', .6, .5, streak=.5), (0, 3, H + 1), b=0)) if False else None; r.append(join(n, o, 1))
    def cont(c, txt, z=0, x=0, rot=0, nm=''):   # コンテナ：波板
        m = M('ct' + c, c, .5, .25, streak=.55, wear=.35, wearc='#7a4a34', wearw=.04); L, D, H = 6.0, 2.4, 2.5
        def f(u, v): q = (u * 26) % 1; k = 1 if .15 < q < .5 else 0; return ((u - .5) * (L - .3), -.02 + .07 * k, .15 + v * (H - .3))
        g = grid(1, 1, 156, 1, m, f); shade(g, 20); o = [box(L - .1, D - .1, H - .08, m, (0, D / 2 + .06, H / 2), b=0, drop='bf')] if 0 else [box(L, D - .12, H, m, (0, D / 2 + .08, H / 2), b=0, drop='bf')]
        o = [g, box(L, D - .1, .06, m, (0, D / 2, H - .03), b=0)] + [box(.16, .16, H, m, (s * (L / 2 - .08), .0, H / 2), b=.02) for s in (-1, 1)] + [box(L, .16, .16, m, (0, 0, q), b=.02) for q in (.08, H - .08)] + [box(.06, D, H, m, (s * (L / 2 - .05), D / 2, H / 2), b=0) for s in (-1, 1)]
        for s in (-1, 1): o += [tube([(s * L / 2 + s * .03, y, .15), (s * L / 2 + s * .03, y, H - .15)], .025, st, 5) for y in (.6, 1.1, 1.5, 2.0)]
        o += board('ct' + nm + txt, txt, 2.6, .8, (-1.2, -.06, 1.7), tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)), (245, 245, 240), 'dela', d=.01, glow=.12)
        for q in o: q.data.transform(Matrix.Translation((x, 0, z)) @ Matrix.Rotation(rot, 4, 'Z'))
        return o
    r.append(join('b_cont1', cont('#b83a2a', 'ODEN') + cont('#2a62b0', 'KOBU', 2.55, .25), 1)); r.append(join('b_cont2', cont('#d8941e', 'CHIKUWA') + cont('#2c8a56', 'GANMO', 2.55, -.2) + cont('#b83a2a', 'ODEN', 5.1, .15, nm='b'), 1)); r.append(join('b_cont3', cont('#5a4a9a', 'HANPEN'), 1))
    o = [box(.18, .18, 8.5, st, (0, .2, 4.25), b=.02), box(1.5, .3, .8, st, (0, .1, 8.5), b=.03)] + [cyl(.17, .1, E_('fl', '#fff4d0', 1.6), loc=(-.5 + (k % 3) * .5, -.08, 8.3 + (k // 3) * .4), rot=(PI / 2, 0, 0), seg=12) for k in range(6)] + [box(.35, .02, .05, st, (0, .06, .5 + k * .35), b=0) for k in range(20)]; r.append(join('p_lamp', o, .9))
    dr = M('drum', '#2a6a8a', .45, .4, streak=.6, wear=.4, wearc='#8a5030'); o = [lathe([(0, 0), (.29, 0), (.3, .02), (.29, .28), (.31, .3), (.29, .32), (.29, .58), (.31, .6), (.29, .62), (.29, .88), (.3, .9), (.27, .9), (.27, .87), (0, .87)], [dr, rs, M('drum3', '#c88a1e', .5, .3, streak=.5)][k], 18, (-.6 + k * .62, .3 + (k % 2) * .2, .0)) for k in range(3)]
    pl = M('pal', '#a8825a', .8); o += [box(1.1, .12, .03, pl, (1.5, .05 + k * .2, .16), b=0) for k in range(6)] + [box(.1, 1.1, .12, pl, (1.05 + k * .45, .55, .08), b=0) for k in range(3)] + [box(.9, .8, .7, M('kib', '#b88a58', .8, bump=.3), (1.5, .55, .55), b=.02)]; r.append(join('p_drums', o, 1))
    ye = M('cr', '#e8a01c', .5, .3, streak=.4, wear=.4, wearc='#6a4a30'); o = []   # 橋形クレーン
    for s in (-1, 1):
        for y in (-1.5, 1.5): o += [box(.4, .4, 10, ye, (s * 6.9, y, 5), b=.03), box(.7, .7, .5, st, (s * 6.9, y, .3), b=.05)]
        o += [box(.3, 3.4, .3, ye, (s * 6.9, 0, 5), b=.02), tube([(s * 6.9, -1.5, .6), (s * 6.9, 1.5, 5)], .08, ye, 6), tube([(s * 6.9, 1.5, 5), (s * 6.9, -1.5, 9.6)], .08, ye, 6)]
    for y in (-1.5, 1.5): o += [box(18, .35, .9, ye, (0, y, 10.2), b=.04)]
    o += [box(2.2, 3.4, .9, st, (1.5, 0, 11), b=.06), box(1.0, .9, 1.1, ye, (-1.6, -1.6, 9.2), b=.05), quad(.8, .6, WIN[0], (-1.6, -2.07, 9.2), (0, 0, PI))] + [ball(.18, E_('rl', '#ff3020', 1.5), (x, -1.7, 10.85), u=10, v=8) for x in (-8.6, -3, 3, 8.6)] + board('crane', '安全第一', 5, .75, (2.2, -1.75, 10.2), (240, 240, 232), (30, 120, 60), 'dela', d=.06, glow=.55)
    for i in range(9): o.append(quad(.4, .85, M('hz', '#1a1a1e', .6), (-8.5 + i * .45, -1.69, 10.2), (0, .35, PI))) if i < 5 else None
    r.append(join('g_arch', o, 1)); return r


def t4():   # 雪の温泉街
    r = []; wd = M('kuri', '#4a2e1e', .7, bump=.5, bscale=6, bstretch=(12, 1, .6)); wl = M('shiro', '#e0d4bc', .85, streak=.25); sn = M('snow', '#f2f6fc', .85, dirt=.1, dirtc='#8aa0c8', bump=.25, bscale=8, var=.05); sh = E_('shoji', '#ffd890', .8); ish = M('ishi', '#8a8c94', .85, bump=.5, bscale=14)
    def pile(w, d, h, x=0, y=0, z=0): o = ball(1, sn, u=20, v=10); displace(o, lambda a, b, c: .12 * NZ.noise(Vector((a * 2 + x, b * 2, c)))); return place(o, (x, y, z), (0, 0, 0), (w, d, h))
    def ryokan(n, W, F, name, bg):
        o = [shell(W, 4.5, F * 2.7 + .3, wl)]
        for f in range(F):
            z = f * 2.7 + .3
            for x in np.linspace(-W / 2 + .08, W / 2 - .08, int(W / 1.4) + 1): o.append(box(.16, .14, 2.7, wd, (x, -.05, z + 1.35), b=0))
            k = int(W / 1.4); o.append(box(W + .1, .16, .2, wd, (0, -.06, z + .02), b=0))
            for c in range(k):
                x = -W / 2 + W * (c + .5) / k
                if f == 0 and c == k // 2: continue
                o += [quad(W / k - .2, 1.6, sh if rn.random() < .75 else M('shojid', '#8a7a6a', .8), (x, -.03, z + 1.35), (0, 0, PI))] + [box(.03, .04, 1.6, wd, (x + d_, -.04, z + 1.35), b=0) for d_ in (-.3, 0, .3)] + [box(W / k - .2, .04, .03, wd, (x, -.04, z + 1.35 + q), b=0) for q in (-.4, 0, .4)]
            if f: o += [box(W + .3, .9, .1, wd, (0, -.45, z), b=.01), box(W + .3, .06, .08, wd, (0, -.88, z + .8), b=0)] + [box(.05, .05, .8, wd, (x, -.88, z + .4), b=0) for x in np.linspace(-W / 2 - .1, W / 2 + .1, 14)] + [pile(W / 2 + .1, .12, .09, 0, -.88, z + .84)]
            if f < F - 1 or F == 1: o += roof(W, 1.2, z + 2.55, .6, .35, '#3a3e48', .16, y0=-.5) if f == 0 and F > 1 else []
        o += roof(W, 4.5, F * 2.7 + .3, .7, 1.7, '#3a3e48', .32) + noren(n, 'ゆ', 1.5, .8, 0, -.25, 2.2, bg, (255, 255, 255), 'yuji', 2) + [quad(1.3, 2.2, WIN[0], (0, -.03, 1.4), (0, 0, PI))] + board(n + 's', name, 2.6, .55, (0, -1.12, 2.95), (54, 30, 18), (255, 222, 150), 'yuji', glow=.8)
        for x in (-W * .4, -W * .22, W * .22, W * .4): o += lantern(x, -.95, 2.05, .2, .5, '湯', (255, 150, 60))
        return o + [pile(W * .3, .5, .35, -W * .3, -.5, 0), pile(W * .25, .45, .28, W * .33, -.4, 0)]
    r.append(join('b_ryokan', ryokan('ryo', 7, 3, '旅館 だし巻き', (150, 24, 30)), 1)); r.append(join('b_yado', ryokan('yad', 5.6, 2, '湯宿 はんぺん', (28, 60, 120)), 1.05)); r.append(join('b_miyage', ryokan('miy', 5.6, 1, 'おみやげ', (40, 110, 70)), 1.1))
    o = [box(.6, .6, .25, ish, (0, 0, .12), b=.04), cyl(.14, .9, ish, loc=(0, 0, .7), seg=10), box(.5, .5, .14, ish, (0, 0, 1.2), b=.03), box(.36, .36, .36, E_('toro', '#ffb050', 1.3), (0, 0, 1.45), b=0)] + [box(.08, .08, .38, ish, (a * .19, b * .19, 1.45), b=0) for a in (-1, 1) for b in (-1, 1)] + [lathe([(.48, 0), (.46, .08), (.1, .32), (0, .33)], ish, 6, (0, 0, 1.64)), lathe([(.5, .05), (.47, .17), (.25, .34), (0, .44)], sn, 14, (0, 0, 1.64)), pile(.6, .5, .18)]; r.append(join('p_toro', o, 1))
    pi = M('matsu', '#2a4a3c', .9, bump=.8, bscale=20); o = [cyl(.16, 1.2, M('miki', '#4a3626', .9), loc=(0, 0, .6), seg=8)]
    for k in range(5):
        R = 1.45 - k * .26; z = .9 + k * .85; w = lambda a, q, h_, R=R, k=k: (q * (1 + .13 * math.sin(a * 7 + k)), h_ - (.14 * abs(math.sin(a * 3.5 + k)) if q > .3 else 0)); o += [lathe([(.15, .2), (R, 0), (R * .55, .55), (.1, 1.2)], pi, 28, (0, 0, z), fn=w), lathe([(R * .97, .06), (R * .92, .17), (R * .55, .68), (.05, 1.28)], sn, 28, (0, 0, z), fn=w)]
    r.append(join('p_tree', o + [pile(.9, .8, .25)], 1)); r.append(join('p_lamp', [cyl(.07, 3.2, wd, loc=(0, 0, 1.6), seg=8), box(.08, .9, .08, wd, (0, -.35, 3.1), b=0)] + lantern(0, -.65, 2.2, .3, .7, '温泉', (255, 150, 60)) + [pile(.12, .55, .1, 0, -.35, 3.15), pile(.5, .5, .2)], 1))
    sh_ = M('shu', '#b03022', .5, streak=.2); o = [cyl(.36, 9, sh_, r2=.32, loc=(s * 6.7, 0, 4.5), seg=18) for s in (-1, 1)] + [cyl(.46, .7, M('dai', '#2a2226', .6), loc=(s * 6.7, 0, .35), seg=18, b=.05) for s in (-1, 1)] + [box(14.6, .4, .5, sh_, (0, 0, 7.6), b=.04)]
    o += [prism([(x, 9.0 + .55 * (abs(x) / 8.2) ** 2.4 + dz) for x, dz in [(-8.2, 0), (-5, 0), (0, 0), (5, 0), (8.2, 0)]] + [(x, 9.6 + .55 * (abs(x) / 8.2) ** 2.4) for x in (8.5, 5, 0, -5, -8.5)], .7, sh_, b=.03), prism([(x, 9.6 + .55 * (abs(x) / 8.2) ** 2.4) for x in (-8.7, -5, 0, 5, 8.7)] + [(x, 9.92 + .55 * (abs(x) / 8.2) ** 2.4) for x in (8.7, 5, 0, -5, -8.7)], .95, sn, b=.1)] + board('onsen', 'おでん温泉郷', 5.4, 1.1, (0, -.35, 8.35), (50, 28, 18), (255, 220, 140), 'yuji', d=.2, glow=.85, frame=(200, 150, 70)) + [pile(7.2, .2, .13, 0, 0, 7.87)]
    r.append(join('g_arch', o, 1.1)); return r


def t5():   # 夜桜の並木道
    r = []; bk = M('sakm', '#4a3430', .9, bump=1.0, bscale=10, bstretch=(1, 1, .3)); shu = M('shu', '#c0301f', .4, streak=.15); gs = M('gibo', '#d8a83a', .25, .9); ish = M('ishi', '#7a7a88', .85, bump=.5, bscale=14)
    def petals(T, b): n = T.noise(9, 3, .7); v = T.n('TexVoronoi'); v.inputs['Scale'].default_value = 11; return {'col': T.mix(T.step(v.outputs['Distance'], .15, .62), T.mix(T.step(n, .4, .65), lin('#ffd6e8'), lin('#ff9cc8')), lin('#d0689a')), 'h': T.math('MULTIPLY', v.outputs['Distance'], -1.6), 'emit': T.mix(T.step(v.outputs['Distance'], .1, .6), (.42, .17, .28, 1), (.10, .02, .05, 1))}
    pt = M('hana', '#ffb0d0', .8, tex=petals, dirt=.35, dirtc='#5a1c44', ao=1.2)
    def tree(sd, H):
        q = random.Random(sd); o = [tube([(0, 0, 0), (.1, .05, .8), (-.12, 0, 1.7), (.05, -.1, H * .6)], [.34, .24, .2, .15], bk, 10, 4)] + [tube([(math.cos(a) * .2, math.sin(a) * .2, .15), (math.cos(a) * .5, math.sin(a) * .5, 0)], [.14, .04], bk, 6) for a in np.linspace(0, 5.5, 5)]
        for i in range(7):
            a = i * .9 + q.random() * .5; R = q.uniform(1.0, 1.9); z = H * q.uniform(.62, 1.0); o.append(tube([(0, -.05, H * .42 + i * .1), (math.cos(a) * R * .5, math.sin(a) * R * .5, z - .5), (math.cos(a) * R, math.sin(a) * R, z)], [.12, .08, .03], bk, 6, 3))
            for k in range(2): p = rock(q.uniform(.62, .98), pt, sd * 9 + i * 3 + k, (1.15, 1.15, .72), .34, 3, 180); o.append(place(p, (math.cos(a) * R + q.uniform(-.4, .4), math.sin(a) * R + q.uniform(-.4, .4), z + .1 + k * .4)))
        o.append(place(rock(1.15, pt, sd, (1.2, 1.2, .75), .34, 3, 180), (0, 0, H + .35))); return o
    r += [join('b_sakura1', tree(1, 4.0), 1), join('b_sakura2', tree(5, 4.8), 1)]
    kf = lambda n, t, c=(255, 214, 190): mat('bon' + n, img=S.panel('bon' + n, t, c, (150, 30, 60), 200, 260, 'yuji', None, True), img_emit=1.0, rough=.8, dirt=0, ao=.05)
    o = [cyl(.05, 1.8, shu, loc=(0, 0, .9), seg=8), box(.5, .5, .1, shu, (0, 0, .05), b=.02), box(.62, .62, .08, shu, (0, 0, 2.42), b=.02), lathe([(.44, 0), (.05, .22), (0, .22)], shu, 6, (0, 0, 2.46))] + [quad(.42, .55, kf('a', '夜桜'), (0, 0, 0), (0, 0, 0)) for _ in range(4)]
    for k, q in enumerate(o[4:]): q.data.transform(Matrix.Translation((0, 0, 2.1)) @ Matrix.Rotation(k * PI / 2, 4, 'Z') @ Matrix.Translation((0, .21, 0)))
    o += [box(.04, .04, .6, shu, (a * .22, b * .22, 2.1), b=0) for a in (-1, 1) for b in (-1, 1)]; r.append(join('p_bonbori', o, 1.2))
    o = [box(4.9, .12, .12, shu, (0, .1, z), b=.02) for z in (.95, .55)] + [box(.18, .18, 1.2, shu, (x, .1, .6), b=.02) for x in (-2.4, -.8, .8)] + [lathe([(.1, 0), (.08, .06), (.13, .14), (.1, .24), (0, .36)], gs, 12, (x, .1, 1.2)) for x in (-2.4, -.8, .8)] + [box(4.9, .5, .2, ish, (0, .1, .1), b=.03)]; r.append(join('p_rail', o, .9))
    W = 5.6; wd = M('kuri', '#4a2e1e', .7, bump=.5, bscale=6, bstretch=(12, 1, .6)); o = [shell(W, 3.6, 3.0, M('shiro', '#d8c8b0', .85))] + roof(W, 3.6, 3.0, .7, 1.4, '#3a3648') + [quad(W - .6, 1.8, WIN[1], (0, -.03, 1.6), (0, 0, PI))] + [box(.12, .12, 3, wd, (x, -.06, 1.5), b=0) for x in np.linspace(-W / 2 + .1, W / 2 - .1, 5)] + noren('dango', '花見だんご', W - 1, .6, 0, -.35, 2.55, (240, 120, 160), (255, 255, 255), 'yuji', 5) + board('chaya', '茶屋', .6, 1.4, (W / 2 - .1, -.5, 2.0), (250, 240, 220), (190, 40, 80), 'yuji', True, rot=PI / 2, both=True)
    o += [box(2.2, .7, .08, M('mosen', '#c81e2e', .9), (x, -1.1, .48), b=.02) for x in (-1.4, 1.4)] + [box(.08, .6, .45, wd, (x, -1.1, .22), b=0) for x in (-2.3, -.5, .5, 2.3)]
    o += [lathe([(1.25, 0), (.0, .5)], M('kasa', '#d02a3a', .7), 24, (-1.4, -1.1, 2.3), sharp=80), cyl(.03, 2.4, wd, loc=(-1.4, -1.1, 1.3), seg=6)]; r.append(join('b_chaya', o, 1.05))
    o = [cyl(.4, 9.6, shu, r2=.34, loc=(s * 6.8, 0, 4.8), seg=18) for s in (-1, 1)] + [cyl(.52, .8, M('dai', '#221c22', .6), loc=(s * 6.8, 0, .4), seg=18, b=.05) for s in (-1, 1)] + [box(15, .42, .55, shu, (0, 0, 7.9), b=.04), box(.6, .3, 1.5, shu, (0, 0, 8.9), b=.03)]
    cv = lambda x: .6 * (abs(x) / 8.4) ** 2.4
    o += [prism([(x, 9.5 + cv(x)) for x in (-8.3, -5, 0, 5, 8.3)] + [(x, 10.1 + cv(x)) for x in (8.6, 5, 0, -5, -8.6)], .7, shu, b=.03), prism([(x, 10.1 + cv(x)) for x in (-8.8, -5, 0, 5, 8.8)] + [(x, 10.4 + cv(x)) for x in (9, 5, 0, -5, -9)], .95, M('dai', '#221c22', .6), b=.04)] + board('sakuragate', '桜', 1.2, 1.4, (0, -.35, 8.85), (40, 24, 40), (255, 190, 220), 'yuji', d=.15, frame=(216, 168, 58)) + [lathe([(.42, 0), (.44, .1), (.42, .2)], gs, 18, (s * 6.8, 0, 7.2)) for s in (-1, 1)]
    r.append(join('g_arch', o, 1)); return r


def t6():   # 工場地帯
    r = []; st = M('st', '#5a5f66', .45, .7, streak=.5, wear=.4); rs = M('rust', '#8a4a2a', .75, .3, streak=.7, bump=.3); ye = M('hzy', '#e8a81e', .5, .2, streak=.4, wear=.4, wearc='#4a3020'); pi = M('pp', '#9aa0a6', .4, .7, streak=.6); pr = M('pr', '#b0402a', .5, .4, streak=.4); wl = M('trt', '#6a5a50', .7, .3, streak=.7, bump=.4, bscale=5, bstretch=(16, 1, .2)); lp = E_('wl', '#ffb050', 1.5); rl = E_('rl', '#ff3020', 1.6)
    W = 8; o = [shell(W, 5, 7, wl)] + [prism([(x, 7), (x + 2.6, 7), (x + 2.6, 8.8)], 5, wl, (0, 2.5, 0)) for x in (-3.9, -1.3, 1.3)] + [box(W + .2, .2, .25, st, (0, -.05, z), b=0) for z in (3.4, 6.9)]
    for x in (-2.8, -.95, .95, 2.8): o += win(1.4, 1.8, x, 5.2, 0, st, .85, bars=3); o += [box(1.42, .04, .05, st, (x, -.04, 5.2 + d_), b=0) for d_ in (-.45, .45)]
    o += [box(3, .1, 2.9, ye, (-1.6, -.05, 1.5), b=.02)] + [box(2.9, .05, .05, st, (-1.6, -.11, .3 + q * .3), b=0) for q in range(9)] + win(1.6, 1.2, 2.3, 1.9, 0, st, 1) + board('kojo', 'ちくわ製鋼 第三工場', 6.4, .8, (0, -.12, 3.85), (40, 44, 50), (255, 200, 60), 'dela', d=.08, glow=.75)
    for z in (6.4, 6.0): o.append(pipe([(-W / 2 - .2, -.35, z), (W / 2 + .2, -.35, z)], .12, pi if z > 6.2 else pr))
    o += [pipe([(3.6, -.35, 6), (3.6, -.35, 0)], .12, pr), ball(.13, lp, (-3.4, -.25, 3.2), u=8, v=6), ball(.13, lp, (3.0, -.25, 3.2), u=8, v=6)]; r.append(join('b_kojo', o, 1))
    o = []   # タンク
    for x, R, H in ((-1.9, 1.7, 5.2), (1.8, 1.5, 7.4)):
        o += [lathe([(R, 0), (R, H), (R * .8, H + .35), (0, H + .6)], M('tk' + str(R), ['#a8aeb4', '#c0b8a8'][R < 1.6], .4, .5, streak=.7), 28, (x, 2, .3))] + [tube([(x + math.cos(a) * (R + .03), 2 + math.sin(a) * (R + .03), z) for a in np.linspace(0, 2 * PI, 28, endpoint=False)], .05, st, 5, closed=True) for z in np.arange(1.5, H, 1.6)]
        o += [tube([(x + math.cos(a) * (R + .4), 2 + math.sin(a) * (R + .4), .4 + (H - .3) * k / 28) for k, a in enumerate(np.linspace(-3.0, .2, 29))], .035, ye, 5), tube([(x + math.cos(a) * (R + .4), 2 + math.sin(a) * (R + .4), 1.3 + (H - .3) * k / 28) for k, a in enumerate(np.linspace(-3.0, .2, 29))], .025, ye, 5), ball(.14, rl, (x, 2, H + 1.05), u=8, v=6)] + [box(.5, .4, .03, st, (x + math.cos(a) * (R + .22), 2 + math.sin(a) * (R + .22), .4 + (H - .3) * k / 14), (0, 0, a), 0) for k, a in enumerate(np.linspace(-3.0, .2, 15))]
    o += board('tank', 'だし', 1.5, 1.3, (-1.9, .22, 3.6), (168, 174, 180), (190, 40, 30), 'dela', d=.02, glow=.15) + [pipe([(-3.6, -.1, .7), (3.6, -.1, .7)], .16, pr), pipe([(0, -.1, .7), (0, 1.8, .7), (0, 1.8, 5)], .13, pi)]; r.append(join('b_tank', o, 1))
    o = []   # 配管の棚
    for x in (-3, 0, 3): o += [box(.22, .22, 6, st, (x, y, 3), b=0) for y in (0, 1.6)] + [box(.2, 1.8, .2, st, (x, .8, z), b=0) for z in (2.2, 4.0, 5.8)]
    for z in (2.45, 4.25, 6.05):
        for k in range(4): c = [pi, pr, rs, ye][(k + int(z)) % 4]; R = .12 + .05 * (k % 3); o.append(cyl(R, 7.2, c, loc=(0, .1 + k * .45, z + R - .1), rot=(0, PI / 2, 0), seg=12)); o += [cyl(R + .05, .08, st, loc=(x, .1 + k * .45, z + R - .1), rot=(0, PI / 2, 0), seg=12) for x in (-1.6, 1.4)]
    o += [tube([(-1.6 + math.cos(a) * .22, -.25, 2.55 + math.sin(a) * .22) for a in np.linspace(0, 2 * PI, 16, endpoint=False)], .035, pr, 6, closed=True)] + [ball(.12, lp, (x, -.2, 3.85), u=8, v=6) for x in (-3, 0, 3)]; r.append(join('b_pipes', o, .95))
    o = [cyl(1.25, 20, M('ent', '#b0a69c', .85, streak=.6), r2=.8, loc=(0, 0, 10), seg=24)] + [cyl(.86 + .02 * k, 1.1, M('entr', '#c83a22', .6, streak=.4), r2=.84 + .02 * k, loc=(0, 0, 19.3 - k * 2.3), seg=24) for k in range(3)] + [ball(.2, rl, (math.cos(a) * 1.0, math.sin(a) * 1.0, 18), u=8, v=6) for a in (-1.57, .5, 2.6)] + [tube([(-.95 + .3 * z / 20, -.95, z) for z in (0, 20)], .04, st, 4)]; r.append(join('f_chimney', o, .7))
    o = [box(4.8, .06, .08, st, (0, 0, z), b=0) for z in (.15, 1.0, 1.9)] + [cyl(.05, 2, st, loc=(x, 0, 1), seg=8) for x in (-2.4, -.8, .8, 2.4)] + [tube([(-2.4 + i * .3, 0, .15), (-2.1 + i * .3, 0, 1.0), (-2.4 + i * .3, 0, 1.9)], .012, st, 3, cap=False) for i in range(16)] + [tube([(-2.1 + i * .3, 0, .15), (-2.4 + i * .3, 0, 1.0), (-2.1 + i * .3, 0, 1.9)], .012, st, 3, cap=False) for i in range(16)] + board('kinen', '火気厳禁', 1.2, .5, (.0, -.06, 1.35), (230, 40, 30), (255, 255, 255), 'dela', d=.03, glow=.5); r.append(join('p_fence', o, .9))
    r.append(join('p_lamp', [cyl(.09, 5.4, st, loc=(0, 0, 2.7), seg=8), tube([(0, 0, 5.3), (0, -.6, 5.6), (0, -1.1, 5.5)], .05, st, 6, 3), lathe([(.06, .25), (.12, .22), (.34, 0)], st, 14, (0, -1.1, 5.25)), ball(.17, lp, (0, -1.1, 5.25), u=10, v=8)], 1))
    o = [box(.4, .4, 9.6, st, (s * 6.7, y, 4.8), b=0) for s in (-1, 1) for y in (-.8, .8)] + [tube([(s * 6.7, -.8, z), (s * 6.7, .8, z + 1.6)], .06, st, 5) for s in (-1, 1) for z in (.5, 2.4, 4.3, 6.2)] + [box(15, .25, .3, st, (0, y, 8.6), b=0) for y in (-.9, .9)]
    for y, R, m in ((-.55, .32, pr), (.2, .42, pi), (.85, .24, ye)): o += [cyl(R, 15.6, m, loc=(0, y, 8.8 + R), rot=(0, PI / 2, 0), seg=16)] + [cyl(R + .07, .12, st, loc=(x, y, 8.8 + R), rot=(0, PI / 2, 0), seg=16) for x in (-5, -2, 2, 5)]
    r.append(join('g_arch', o + board('goan', 'ご安全に！', 5.4, 1.2, (0, -1.1, 8.3), (255, 206, 30), (24, 22, 26), 'dela', d=.12, glow=.85, frame=(24, 22, 26)) + [ball(.16, rl, (x, -1.05, 9.3), u=8, v=6) for x in (-6.7, 6.7)], 1)); return r


def t7():   # 砂漠ハイウェイ
    r = []
    def strata(T, b): sp = T.n('SeparateXYZ'); T.l(T.n('TexCoord').outputs['Object'], sp.inputs[0]); z = T.math('ADD', T.math('MULTIPLY', sp.outputs[2], .55), T.math('MULTIPLY', T.noise(.6, 4), .7)); w = T.math('FRACT', z); return {'col': T.ramp(w, [(0, lin('#c8683a')), (.25, lin('#a04a2a')), (.45, lin('#d88a54')), (.7, lin('#b05a34')), (1, lin('#c8683a'))]), 'h': T.math('MULTIPLY', T.noise(3, 6, .7), 2.0)}
    rk = M('mesa', '#b05a34', .9, tex=strata, ao=2, dirt=.4, dirtc='#4a1c14'); gr = M('cac', '#4a8a4a', .7, bump=.3, bscale=50, var=.2, streak=.1); sp_ = M('toge', '#e8e0b8', .6); wd = M('ita', '#8a6a4a', .85, bump=.5, bscale=6, bstretch=(12, 1, .6), streak=.2); wh = M('whp', '#e0d8c8', .6, streak=.5); rd = M('rdp', '#c8382a', .5, streak=.4)
    def mesa(sd, R, H):
        n, k = 56, 14; vs = []
        for j in range(k + 1):
            t = j / k; q = 1.35 - .5 * min(1, t * 2.4) + (-.06 if t > .5 else 0) + .05 * math.sin(t * 18)
            for i in range(n): a = 2 * PI * i / n; f = 1 + .3 * NZ.noise(Vector((math.cos(a) * 1.3 + sd, math.sin(a) * 1.3, .2))) + .13 * NZ.noise(Vector((math.cos(a) * 5 + sd, math.sin(a) * 5, t * 1.2))); vs.append((math.cos(a) * R * q * f, math.sin(a) * R * q * f, H * t))
        fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k) for i in range(n)] + [tuple(k * n + i for i in range(n))]; return shade(mk('mesa', vs, fs, rk), 40)
    r += [join('f_mesa1', [mesa(1, 7, 11)], .55), join('f_mesa2', [mesa(4, 4, 15), place(mesa(7, 3, 9), (6, 1, 0))], .55)]
    def rib(R): return lambda a, q, z: (q * (1 - .13 * abs(math.sin(a * 6))), z)
    def limb(pts, R):
        o = tube(pts, [R * .9, R, R, R * .95, R * .5], gr, 24, 6); me = o.data
        for i, v in enumerate(me.vertices):
            if i % 2: v.co -= v.normal * R * .16
        return [o]
    o = limb([(0, 0, 0), (0, 0, 1.6), (0, 0, 3.0), (0, 0, 3.6)], .32) + limb([(.2, 0, 1.3), (.8, 0, 1.35), (1.0, 0, 1.9), (1.0, 0, 2.7)], .2) + limb([(-.2, 0, 1.8), (-.7, 0, 1.85), (-.85, 0, 2.3), (-.85, 0, 2.9)], .18)
    fw = M('cfl', '#ff6aa0', .6, dirt=0); o += [ball(.11, fw, (x, 0, z), u=8, v=6) for x, z in ((0, 3.66), (1.0, 2.76), (-.85, 2.96))]; r.append(join('p_saboten1', o, 1.1))
    r.append(join('p_saboten2', limb([(0, 0, 0), (0, 0, .9), (0, 0, 1.7), (0, 0, 2.1)], .28) + limb([(-.15, 0, .7), (-.6, 0, .8), (-.7, 0, 1.2), (-.7, 0, 1.6)], .16) + [place(rock(.35, rk, 3), (.8, -.2, .1)), ball(.1, fw, (0, 0, 2.14), u=8, v=6)], 1.1))
    r.append(join('p_rocks', [place(rock(1.0, rk, 1), (0, 0, .3)), place(rock(.55, rk, 2), (1.3, -.3, .15)), place(rock(.3, rk, 5), (.7, -.9, .1))], 1))
    W = 8; o = [place(shell(5, 4, 3.2, wh), (1.5, 1.5, 0))] + [place(q, (1.5, 1.5, 0)) for q in shopfront('diner', 4.8, 3.0, 'DINER おでん', (200, 40, 40), (255, 240, 200), 'dela', aw=((210, 50, 40), (240, 230, 210)))] + [box(5.2, .3, .35, rd, (1.5, 1.45, 3.3), b=.04)]
    o += [box(6.5, 3.6, .35, wh, (-.6, -1.4, 4.2), b=.05), box(6.6, .1, .22, rd, (-.6, -3.22, 4.2), b=.02)] + [box(.25, .25, 4.1, wh, (x, -1.4, 2.05), b=.02) for x in (-3.0, 1.8)] + [box(5.8, 2.8, .03, E_('gsl', '#fff0d0', 1.0), (-.6, -1.4, 4.01), b=0)]
    for x in (-1.6, .5): o += [box(.7, .5, 1.6, rd, (x, -1.4, .95), b=.06), quad(.5, .4, WIN[2], (x, -1.67, 1.35), (0, 0, PI)), tube([(x + .36, -1.4, 1.2), (x + .6, -1.4, .7), (x + .5, -1.4, .4), (x + .38, -1.4, .9)], .025, M('dk', '#1a1a1e', .5), 6, 4), box(1.4, .9, .16, M('stp', '#a8a098', .8), (x, -1.4, .08), b=.03)]
    r.append(join('b_gas', o, 1)); o = [cyl(.14, 7.5, wh, loc=(x, 0, 3.75), seg=10) for x in (-.9, .9)] + board('gas', 'GAS', 2.6, 1.5, (0, -.1, 7.2), (200, 36, 30), (255, 250, 230), 'dela', d=.3, frame=(255, 220, 90), glowc=(255, 90, 60)) + board('motel', 'MOTEL ちくわ', 2.4, .75, (0, -.1, 5.9), (20, 60, 90), (120, 250, 255), 'reg', d=.2, glowc=(40, 200, 255)); r.append(join('p_sign', o, 1.1))
    o = [cyl(.09, 5, wd, loc=(a * .9, b * .9, 2.5), rot=(b * .08, -a * .08, 0), seg=8) for a in (-1, 1) for b in (-1, 1)] + [tube([(-1, -1, 1), (1, -1, 3)], .05, wd, 5), tube([(1, -1, 1), (-1, -1, 3)], .05, wd, 5), cyl(1.2, 2, wd, loc=(0, 0, 6), seg=20), lathe([(1.4, 0), (0, .9)], M('tin', '#8a5a40', .6, .4, streak=.6), 20, (0, 0, 7))] + [cyl(1.23, .08, M('dk', '#1a1a1e', .5), loc=(0, 0, z), seg=20) for z in (5.3, 6, 6.7)]; r.append(join('b_tower', o, 1))
    o = [cyl(.09, 6, wd, loc=(0, 0, 3), seg=8), box(1.6, .1, .12, wd, (0, 0, 5.6), b=0)] + [cyl(.04, .14, M('gaishi', '#7ad0c0', .2), loc=(x, 0, 5.74), seg=8) for x in (-.7, 0, .7)]
    for q in o: q.data.transform(Matrix.Rotation(PI / 2, 4, 'Z'))
    r.append(join('p_pole', o, .8)); o = [cyl(.28, 9, wd, loc=(s * 6.7, 0, 4.5), seg=12) for s in (-1, 1)] + [cyl(.24, 14.6, wd, loc=(0, 0, 8.9), rot=(0, PI / 2, 0), seg=12)] + board('route', 'ROUTE ちくわ', 6.6, 1.6, (0, -.15, 7.6), (110, 66, 36), (255, 232, 180), 'reg', d=.2, glow=.55) + [tube([(x, 0, 8.8), (x, -.05, 8.4)], .03, M('dk', '#1a1a1e', .5), 5) for x in (-3, 3)]
    bo = M('hone', '#efe6d0', .6, dirt=.6); sk = ball(.3, bo, u=14, v=10); sk.data.transform(Matrix.Translation((0, -.3, 9.35)) @ Matrix.Diagonal((1, .8, 1.3, 1))); o += [sk, box(.3, .3, .4, bo, (0, -.35, 8.95), b=.08)] + [tube([(s * .25, -.3, 9.5), (s * .9, -.35, 9.6), (s * 1.3, -.4, 10.1)], [.12, .09, .0], bo, 8, 5) for s in (-1, 1)] + [ball(.08, M('dk', '#1a1a1e', .5), (s * .13, -.53, 9.4), u=8, v=6) for s in (-1, 1)]
    r.append(join('g_arch', o, 1)); return r


def t8():   # サイバー都市
    r = []; bl = M('cb', '#141c26', .3, .6, var=.1, dirt=.3); b2 = M('cb2', '#22303c', .35, .6, wear=.2, dirt=.3); cy = E_('cy', '#22e6ff', 1.3); gr = E_('cg', '#4dff9a', 1.3); pu = E_('cp', '#c86bff', 1.3)
    def tw(n, w, h, c1, c2, sd):
        q = random.Random(sd); o = [shell(w, 5, h, bl)]
        for i in range(int(h / 1.1)): z = 1 + i * 1.1; o.append(box(w * q.uniform(.3, .92), .12, .62, b2, (q.uniform(-.1, .1) * w, -.06, z), b=.02)); q.random() < .8 and o.append(box(w * q.uniform(.15, .8), .03, .07, c1 if q.random() < .7 else c2, (q.uniform(-.1, .1) * w, -.135, z - .12), b=0))
        for i in range(int(h * 1.6)): o.append(box(.16, .02, .24, rn.choice([c1, c2, E_('cw', '#eafaff', .8)]), (q.uniform(-.45, .45) * w, -.13, q.uniform(1.5, h - 1)), b=0))
        for s in (-1, 1): o += [box(.35, .5, h, b2, (s * w / 2, 0, h / 2), b=.05), box(.06, .04, h - .6, c1, (s * w / 2, -.27, h / 2), b=0)] + [box(.05, .1, .1, c2, (s * (w / 2 + .2), 1 + q.random() * 3, z), b=0) for z in np.arange(1, h, 1.4)]
        o += [box(w * .7, 3, 1.4, b2, (0, 2.2, h + .7), b=.1), box(w * .72, .05, .08, c1, (0, .68, h + .9), b=0), cyl(.05, 4, b2, loc=(w * .2, 2, h + 3), seg=6), ball(.14, E_('rl', '#ff3050', 1.5), (w * .2, 2, h + 5), u=8, v=6)]; return o
    r.append(join('b_cy1', tw('a', 5, 18, cy, gr, 1) + board('cy1', '電脳横丁', 1.2, 5.4, (2.6, -.9, 8), (4, 20, 30), (80, 240, 255), 'dela', True, .2, 1, PI / 2, (80, 240, 255), both=True, glowc=(30, 200, 255)), .95)); r.append(join('b_cy2', tw('b', 6.4, 27, gr, pu, 2) + board('cy2', 'CHIKUWA.EXE', 4.6, 1.2, (0, -.35, 6.5), (4, 26, 18), (110, 255, 170), 'reg', d=.15, glowc=(40, 255, 140)), .85)); r.append(join('b_cy3', tw('c', 4.4, 13, pu, cy, 3) + board('cy3', 'データ串', 1.1, 3.8, (-2.3, -.85, 7), (24, 6, 40), (224, 150, 255), 'dela', True, .2, 1, PI / 2, (224, 150, 255), both=True, glowc=(180, 70, 255)), .95))
    o = [box(.5, .5, .3, b2, (0, 0, .15), b=.05), box(.18, .18, 4.6, b2, (0, 0, 2.5), b=.03), box(.05, .03, 3.8, cy, (0, -.1, 2.6), b=0), box(.2, 1.5, .1, b2, (0, -.7, 4.8), b=.03), box(.12, 1.3, .03, cy, (0, -.7, 4.74), b=0)]; r.append(join('p_lamp', o, 1))
    o = [cyl(.7, .35, b2, loc=(0, 0, .18), seg=8, b=.06), tube([(math.cos(a) * .55, math.sin(a) * .55, .38) for a in np.linspace(0, 2 * PI, 24, endpoint=False)], .03, gr, 5, closed=True)]; hm = E_('holo', '#38ffb0', .55)   # ちくわの立体映像
    for k in range(9): R = .42; z = 1.0 + k * .17; o.append(tube([(math.cos(a) * R, math.sin(a) * R, z) for a in np.linspace(0, 2 * PI, 20, endpoint=False)], .022, hm if k not in (1, 2, 6, 7) else gr, 5, closed=True))
    o += [tube([(math.cos(a) * .42, math.sin(a) * .42, 1.0), (math.cos(a) * .42, math.sin(a) * .42, 2.36)], .012, hm, 4) for a in np.linspace(0, 2 * PI, 10, endpoint=False)]; r.append(join('p_holo', o, 1.1))
    o = []   # 六角の門
    hx = [(math.cos(PI / 6 * k) * 7.4, math.sin(PI / 6 * k) * 9.6 + .2) for k in range(7)]; hx = [(-7, 0), (-7.6, 4.5), (-5.6, 9.4), (5.6, 9.4), (7.6, 4.5), (7, 0)]
    for a, b in zip(hx, hx[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); an = math.atan2(b[1] - a[1], b[0] - a[0]); c = ((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); o += [box(L + .3, 1.0, .6, b2, c, (0, -an, 0), .08), box(L - .3, .04, .1, cy, (c[0], -.53, c[2]), (0, -an, 0), 0), box(L * .5, .04, .06, pu, (c[0] * .985, -.53, c[2] - .18 if abs(an) < .1 else c[2]), (0, -an, 0), 0)]
    r.append(join('g_arch', o + board('cyg', 'SECTOR 串', 4.4, 1.1, (0, -.6, 9.9), (4, 16, 30), (80, 240, 255), 'dela', d=.15, glowc=(30, 200, 255), frame=(80, 240, 255)), 1)); return r


def t9():   # 宇宙ハイウェイ
    r = []; wh = M('sw', '#d8dce6', .35, .3, streak=.1, wear=.2, dirt=.4); dk = M('sd', '#2a2c3a', .4, .6); gd = M('foil', '#d8a030', .25, .9, bump=1.0, bscale=12); cy = E_('cy', '#5ad8ff', 1.4); pu = E_('cp', '#c86bff', 1.4)
    def crat(T, b): v = T.n('TexVoronoi'); v.inputs['Scale'].default_value = 1.6; d = v.outputs['Distance']; return {'col': T.mix(T.step(d, .1, .5), lin('#4a4258'), lin('#8a7f98')), 'h': T.math('ADD', T.math('MULTIPLY', T.step(d, .0, .32), 2.0), T.math('MULTIPLY', T.noise(5, 6), 1.5))}
    rk = M('ast', '#6a6078', .9, tex=crat, ao=1.5)
    def ast(sd, R):
        o = rock(R, rk, sd, (1.2, .9, .85), .5, 4)
        for k in range(9):
            c = Vector((math.sin(k * 2.4 + sd), math.cos(k * 1.7 + sd), math.sin(k * 1.1))).normalized() * R
            for v in o.data.vertices: d = (v.co.normalized() * R - c).length / (R * (.28 + .1 * (k % 3))); v.co *= 1 - .13 * max(0, 1 - d * d) if d < 1 else 1
        return shade(o, 60)
    r += [join('s_ast1', [ast(1, 1.6)], .9), join('s_ast2', [ast(5, 1.0)], .9)]; cr = E_('cry', '#8a6aff', .6); o = [ast(9, .9)]
    for k in range(7): a = k * .9; q = lathe([(.0, 0), (.16, .1), (.18, .9), (0, 1.35)], cr, 6, sharp=20); o.append(place(q, (math.sin(a) * .3, math.cos(a) * .3, .45), (math.cos(a) * -.5, math.sin(a) * .5, 0), .7 + .15 * (k % 3)))
    r.append(join('s_crystal', o, .9))
    sp = Image.new('RGB', (256, 128), (16, 26, 80)); d = ImageDraw.Draw(sp); [d.line((x, 0, x, 128), fill=(150, 170, 220), width=2) for x in range(0, 256, 32)]; [d.line((0, y, 256, y), fill=(150, 170, 220), width=2) for y in range(0, 128, 32)]; pm = mat('solar', img=S.save(sp, 'solar'), rough=.15, dirt=0, img_emit=.18)
    o = [cyl(.7, 1.8, gd, loc=(0, 0, 0), seg=16, b=.06), cyl(.5, .4, wh, loc=(0, 0, 1.05), seg=16, b=.05), lathe([(0, 0), (.5, .12), (.95, .42)], wh, 24, (0, 0, 1.4)), cyl(.03, .8, dk, loc=(0, 0, 1.8), seg=6), ball(.1, E_('rl', '#ff3050', 1.5), (0, 0, 2.2), u=8, v=6)]
    for s in (-1, 1): o += [cyl(.05, 1.0, dk, loc=(s * 1.1, 0, 0), rot=(0, PI / 2, 0), seg=6), box(3.0, .08, 1.3, dk, (s * 3.0, 0, 0), b=.02), quad(2.9, 1.2, pm, (s * 3.0, -.05, 0), (0, 0, PI))]
    r.append(join('s_sat', o, 1))
    ck = M('rkt', '#e8b468', .4, tex=lambda T, b: T.mix(T.step(T.math('SINE', T.math('MULTIPLY', (lambda s_: (T.l(T.n('TexCoord').outputs['Object'], s_.inputs[0]), s_.outputs[2])[1])(T.n('SeparateXYZ')), 4.2)), .1, .5), lin('#f3ddb2'), lin('#b8682e'))); o = [lathe([(.55, -1.6), (.62, -1.5), (.65, 0), (.62, 1.4), (.5, 1.6)], ck, 28), lathe([(.5, 1.6), (.36, 2.2), (0, 2.7)], wh, 24), lathe([(.3, -1.6), (.5, -2.1)], dk, 20), cyl(.24, .1, cy, loc=(0, -.62, .6), rot=(PI / 2, 0, 0), seg=18), tube([(math.cos(a) * .27, -.64, .6 + math.sin(a) * .27) for a in np.linspace(0, 2 * PI, 18, endpoint=False)], .05, wh, 6, closed=True), lathe([(0, -3.4), (.2, -2.6), (.34, -2.0)], E_('fire', '#ffa030', 1.5), 14)]
    for k in range(4): a = k * PI / 2 + PI / 4; f = prism([(.5, -.6), (1.2, -1.7), (1.15, -2.1), (.5, -1.5)], .08, M('fin', '#d8303a', .4), b=.02); f.data.transform(Matrix.Rotation(a, 4, 'Z')); o.append(f)
    r.append(join('s_rocket', o, 1))
    o = [cyl(.9, 4.2, wh, rot=(0, PI / 2, 0), seg=20, b=.12), cyl(.95, .3, dk, loc=(-1.0, 0, 0), rot=(0, PI / 2, 0), seg=20), cyl(.95, .3, dk, loc=(1.0, 0, 0), rot=(0, PI / 2, 0), seg=20), cyl(.5, .8, dk, loc=(2.4, 0, 0), rot=(0, PI / 2, 0), seg=16, b=.05), box(.8, .8, 1.6, wh, (0, .3, 1.3), b=.08)] + [cyl(.2, .06, WIN[2], loc=(-.6 + k * .6, -.9, .1), rot=(PI / 2, 0, 0), seg=14) for k in range(3)] + board('iss', 'ちくわ宇宙局', 2.2, .4, (0, -.95, -.42), (216, 220, 230), (40, 50, 120), 'dela', d=.02, glow=.25) + [ball(.1, cy, (x, -.8, .75), u=8, v=6) for x in (-1.8, 1.8)]; r.append(join('s_station', o, 1))
    o = [cyl(.16, .9, dk, loc=(0, 0, .45), seg=8, b=.03), cyl(.2, .12, pu, loc=(0, 0, .95), seg=12), cyl(.26, .1, wh, loc=(0, 0, 1.05), seg=12, b=.02)]; r.append(join('p_lamp', o, 1))
    R = 7.6; pt = [(math.cos(a) * R, 0, math.sin(a) * R + 2.2) for a in np.linspace(0, 2 * PI, 72, endpoint=False)]; o = [tube(pt, .38, wh, 10, closed=True), tube([(x * .955, -.02, (z - 2.2) * .955 + 2.2) for x, _, z in pt], .07, cy, 6, closed=True)]
    for k in range(12): a = 2 * PI * k / 12; q = box(1.1, 1.1, .7, dk, (0, 0, 0), b=.08); q.data.transform(Matrix.Translation((math.cos(a) * R, 0, math.sin(a) * R + 2.2)) @ Matrix.Rotation(PI / 2 - a, 4, 'Y')); o.append(q); e = box(.6, .04, .2, pu, (0, -.57, 0), b=0); e.data.transform(Matrix.Translation((math.cos(a) * R, 0, math.sin(a) * R + 2.2)) @ Matrix.Rotation(PI / 2 - a, 4, 'Y')); o.append(e)
    r.append(join('g_arch', o, 1)); return r


obs = [t0, t1, t2, t3, t4, t5, t6, t7, t8, t9][i_theme]()
for o in list(bpy.context.scene.objects):
    if o not in obs: bpy.data.objects.remove(o)
print(i_theme, {o.name: sum(len(q.vertices) - 2 for q in o.data.polygons) for o in obs}, flush=True)
if prev:
    A = [o for o in obs if o.name[0] != 'g']; row(A, .8); w = sum(o.dimensions.x + .8 for o in A)
    for o in obs:
        if o.name[0] == 'g': o.location = (0, 9, 11 if i_theme != 8 else 28)
    preview(obs, prev, cam=(w * .08, -w * 1.02, 9), at=(0, 0, 8.5), lens=38, size=(1500, 820), samples=12, light=9)
else: bake_export(obs, out, 2048, orm=1024, nrm=1024, emi=1024, samples=6, quality=80)

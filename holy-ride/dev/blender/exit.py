"""サイレント・ダウンヒル：スタートの「非常口」（研究施設の裏の壁・開いた鉄の扉・中の廊下・誘導灯・ひさし・配管）。
使い方: /tmp/bl/bvenv/bin/python exit.py <作業フォルダ> <出力フォルダ assets/models> <誘導灯の字のフォント.ttf> [標本数] [--look]
座標：X 右左、+Y が坂の下（こちら）向き、Z 上。原点は扉の前の地面。ゲームでは壁の面が z = 5.5。
  exit … 扉まわり 15m（絵 2048）　exitw … 建物の残り（絵 1024）　exits … 誘導灯と札（字の絵に光ごと焼く）　pool … 扉と灯が雪に落とす光（絵 512。ゲームでは雪に足し算でのせる）"""
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bk import *
W, OUT, FONT = sys.argv[1:4]; SAMP = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4].isdigit() else 160; os.makedirs(W, exist_ok=True); sc = start(SAMP, 6)
for a in [('conc', (.30, .30, .295), .9, 0, .14, .55, 0, .42, .45, .10, .25), ('conc2', (.20, .20, .20), .9, 0, .14, .8, 0, .35, .4, .10, .2), ('joint', (.07, .07, .07)), ('snow', (.84, .88, .95), .9, 0, .04, 2), ('ice', (.62, .74, .86), .15, 0, .05), ('door', (.30, .335, .33), .5, 0, .05, 2, 0, .16, .4, .03), ('frame', (.20, .22, .22), .5, 0, .05, 2, 0, .2, .4), ('steel', (.42, .44, .46), .35, 0, .06, 3, .6), ('galv', (.40, .42, .44), .5, 0, .16, 9, .3, .2, .3), ('rust', (.24, .11, .05), .9, 0, .25, 8), ('dark', (.03, .032, .036), .6), ('rubber', (.03, .03, .03), .9), ('wallin', (.62, .63, .58), .7, 0, .04, 1, 0, .06, .5), ('dado', (.17, .33, .28), .6, 0, .05, 1, 0, .05, .5), ('floor', (.33, .36, .33), .35, 0, .10, 2, 0, 0, .5, .05), ('ceil', (.55, .55, .52), .9, 0, .05, 2, 0, 0, .5), ('red', (.50, .03, .02), .35), ('glass', (.02, .03, .045), .08, 0, 0), ('white', (.7, .7, .67), .5, 0, .06, 3, 0, .2, .3), ('yel', (.65, .42, .04), .5, 0, .08, 4, 0, .2)]: mat(*a)
mat('tube', (.93, 1, .95), em=16, var=0); mat('lamp', (1, .72, .42), em=30, var=0); mat('lit', (1, .82, .55), em=1.6, var=.2, scale=1.2)
AT = Atlas(1024, FONT); T = AT.text


def guide(d, w, h, im):
    """避難口誘導灯：緑の地に、扉へ走る人と字"""
    S = 3; im = Image.new('RGB', (w * S, h * S), (0, 122, 66)); d = ImageDraw.Draw(im); g = (0, 122, 66); u = h * S / 100; WH = (240, 252, 244)
    d.rectangle((8 * u, 9 * u, 78 * u, 91 * u), fill=WH); d.rectangle((13 * u, 14 * u, 73 * u, 91 * u), fill=WH)
    def limb(ps, r):
        for a, b in zip(ps, ps[1:]): d.line((a[0] * u, a[1] * u, b[0] * u, b[1] * u), fill=g, width=int(r * 2 * u))
        for a in ps: d.ellipse(((a[0] - r) * u, (a[1] - r) * u, (a[0] + r) * u, (a[1] + r) * u), fill=g)
    d.ellipse((46 * u, 17 * u, 58 * u, 29 * u), fill=g); limb([(46, 35), (40, 54)], 5.4); limb([(48, 34), (57, 44), (66, 41)], 3.1); limb([(44, 34), (32, 38), (27, 49)], 3.1); limb([(41, 54), (52, 62), (50, 79)], 3.9); limb([(39, 55), (32, 68), (17, 70)], 3.9)
    d.line((8 * u, 91 * u, 78 * u, 91 * u), fill=g, width=int(2 * u)); T(d, 152 * u, 40 * u, '非常口', int(41 * u), WH); T(d, 152 * u, 77 * u, 'EXIT', int(23 * u), WH); return im.resize((w, h), Image.LANCZOS)


U_ex = AT.add(700, 310, guide)
def plate(lines, bg, fg, sizes):
    def f(d, w, h, im): d.rectangle((0, 0, w, h), fill=bg); [T(d, w / 2, h * (i + .5) / len(lines), t, s, fg) for i, (t, s) in enumerate(zip(lines, sizes))]
    return f
U_no = AT.add(300, 220, plate(('関係者以外', '立入禁止'), (226, 224, 214), (150, 26, 18), (54, 62))); U_num = AT.add(150, 100, plate(('E-3',), (210, 212, 208), (30, 34, 40), (58,))); U_push = AT.add(260, 60, plate(('開放厳禁',), (200, 160, 30), (24, 22, 20), (44,)))
AT.im.save(W + '/exart.png'); AM = artmat(W + '/exart.png'); GL = artmat(W + '/exart.png', em=2.6, name='guide'); PI = math.pi; IN = []; far = []
# こちら（+Y）を向く絵
face = lambda uv, x, y, z, w, h, m=AM, **k: panel(uv, x, y, z, w, h, m, rz=PI, **k)

# ---------- 壁：打ちはなしのコンクリート（板の継ぎ目・セパレーターの穴・雨だれ） ----------
DW, DH = 1.86, 2.16                                      # 扉の穴
def wall(x0, x1, grp):
    x = x0
    while x < x1 - .01:
        w = min(1.8, x1 - x); z = 0
        for h in (.9, 1.8, 1.8, 1.8, 1.8, .7):
            a, b = x, x + w; hole = b > -DW / 2 and a < DW / 2 and z < DH
            if hole:
                for (p, q) in ((a, min(b, -DW / 2)), (max(a, DW / 2), b)):
                    if q - p > .02: box((p + q) / 2, -.12, z, q - p - .012, .24, h - .012, 'conc', .006, grp=grp)
                if z + h > DH: p, q = max(a, -DW / 2), min(b, DW / 2); box((p + q) / 2, -.12, DH, q - p, .24, z + h - DH - .012, 'conc', .006, grp=grp)
            else: box(x + w / 2, -.12, z, w - .012, .24, h - .012, 'conc', .006, grp=grp)
            if grp is parts and not hole:
                for i in (.22, .78):
                    for j in ((.25, .75) if h > 1 else (.5,)): cyl((x + w * i, -.02, z + h * j), (x + w * i, .003, z + h * j), .016, 'joint', 8)
            z += h
        x += w
    box((x0 + x1) / 2, -.2, 0, x1 - x0, .2, 8.8, 'joint', 0, grp=far) if not (x0 < 0 < x1) else [box((a + b) / 2, -.2, c, b - a, .2, e - c, 'joint', 0, grp=far) for a, b, c, e in ((x0, -DW / 2, 0, 8.8), (DW / 2, x1, 0, 8.8), (-DW / 2, DW / 2, DH, 8.8))]
wall(-7.2, 7.2, parts); wall(-23.4, -7.2, far); wall(7.2, 23.4, far)
for x0, x1, g in ((-7.2, 7.2, parts), (-23.4, -7.2, far), (7.2, 23.4, far)): c = (x0 + x1) / 2; w = x1 - x0; box(c, .02, 8.7, w, .55, .34, 'conc2', .02, grp=g); box(c, .06, 9.02, w, .75, .42, 'snow', .17, seg=3, grp=g); box(c, -6, 8.7, w, 12, .3, 'snow', .05, grp=far)
box(-23.4, -6, 0, .2, 12, 8.8, 'conc', 0, grp=far); box(23.4, -6, 0, .2, 12, 8.8, 'conc', 0, grp=far)
# 高い窓（スチールの枠・1 つだけ明かり）
for i in range(9):
    x = -20 + i * 5; g = parts if abs(x) < 7 else far
    if i == 4: continue
    box(x, .0, 5.55, 2.3, .10, 1.12, 'frame', .01, grp=g); box(x, .03, 5.62, 2.12, .08, .98, 'lit' if i == 6 else 'glass', 0, grp=g); [box(x + q, .075, 5.62, .035, .03, .98, 'frame', 0, grp=g) for q in (-.53, 0, .53)]; box(x, .10, 5.47, 2.4, .24, .07, 'conc2', .01, grp=g); box(x, .13, 5.54, 2.3, .20, .09, 'snow', .04, seg=2, grp=g)

# ---------- 扉の中の廊下 ----------
CL = 7.5; cx = 0; box(0, -CL / 2 - .2, -.06, 2.3, CL, .1, 'floor', 0); box(0, -CL / 2 - .2, 2.42, 2.3, CL, .1, 'ceil', 0)
for q in (-1, 1): box(q * 1.17, -CL / 2 - .2, 0, .06, CL, 2.45, 'wallin', 0); box(q * 1.13, -CL / 2 - .2, 0, .03, CL, 1.05, 'dado', 0); box(q * 1.10, -CL / 2 - .2, 1.05, .05, CL, .05, 'white', .01); box(q * 1.11, -CL / 2 - .2, .04, .04, CL, .10, 'rubber', 0)
box(0, -CL - .2, 0, 2.3, .06, 2.45, 'wallin', 0); box(0, -CL - .15, .04, .95, .05, 2.05, 'door', .01); box(0, -CL - .11, 1.35, .30, .02, .45, 'glass', 0); box(0, -CL - .12, 1.0, .8, .03, .05, 'steel', .01)
for y in (-1.7, -4.2, -6.6): box(0, y, 2.36, 1.25, .16, .05, 'white', .01); box(0, y, 2.335, 1.15, .06, .03, 'tube', 0)
cyl((-.98, -1.5, .06), (-.98, -1.5, .50), .075, 'red', 14, smooth=True); cyl((-.98, -1.5, .5), (-.98, -1.5, .58), .03, 'dark', 8); box(1.10, -2.6, 1.3, .06, .4, .5, 'red', .01)
for i in range(4): box(0, -.7 - i * 2.0, -.008, 1.1, .02, .004, 'joint', 0)
pipe([(.75, -.3, 2.3), (.75, -7.5, 2.3)], .035, 'galv'); pipe([(.62, -.3, 2.33), (.62, -7.5, 2.33)], .02, 'galv')
# ---------- 扉：両開きの鉄の扉。右（画面では左）が開いている ----------
for q in (-1, 1): box(q * (DW / 2 - .02), -.04, 0, .09, .30, DH + .02, 'frame', .008)
box(0, -.04, DH - .04, DW + .08, .30, .09, 'frame', .008); box(0, -.02, -.03, DW, .34, .05, 'steel', .005)
def leaf(P, inside):
    b = lambda *a, **k: box(*a, P=P, **k); w = .88; b(w / 2, 0, .02, w, .045, DH - .06, 'door', .006)
    for s in (-1, 1):
        y = s * .026; b(w * .5, y, 1.32, .24, .012, .54, 'frame', .003); b(w * .5, y * 1.12, 1.345, .19, .012, .49, 'glass', 0); b(w / 2, y, .03, w - .04, .008, .26, 'steel', 0)
        for i in range(5): cyl((w * .5 - .09 + i * .045, y * 1.4, 1.345), (w * .5 - .09 + i * .045, y * 1.4, 1.835), .0025, 'dark', 4, P=P)
    if inside: y = inside * .07; b(w / 2, y, .98, w - .16, .035, .05, 'steel', .01); [b(p, inside * .045, .96, .06, .05, .09, 'dark', .008) for p in (.10, w - .10)]
    b(w - .09, -inside * .035 if inside else .035, .97, .05, .03, .17, 'steel', .006); cyl((w - .09, (-inside or 1) * .05, 1.05), (w - .2, (-inside or 1) * .075, 1.05), .011, 'steel', 8, P=P)
    for z in (.25, 1.1, 1.9): cyl((0, 0, z), (0, 0, z + .13), .017, 'steel', 8, P=P)
leaf(Matrix.Translation((-DW / 2 + .045, .06, 0)), -1)
A = math.radians(180 - 104); PO = Matrix.Translation((DW / 2 - .045, .10, 0)) @ Matrix.Rotation(PI - math.radians(104), 4, 'Z'); leaf(PO, 1); pipe([(DW / 2 - .1, .02, DH - .1), (DW / 2 - .35, .22, DH - .1), (DW / 2 + .02, .52, DH - .1)], .012, 'steel', 6); box(DW / 2 - .2, -.02, DH - .15, .26, .06, .07, 'galv', .01)
face(U_num, -DW / 2 + .2, .088, 1.95, .15, .10); face(U_push, -DW / 2 + .485, .088, .72, .26, .06)
# ---------- 誘導灯・ひさし・外の灯 ----------
box(0, .10, 2.36, .98, .13, .46, 'white', .012); face(U_ex, 0, .169, 2.385, .925, .41, GL); cyl((0, .1, 2.82), (0, .1, 2.98), .02, 'galv', 8)
box(0, .62, 3.02, 3.0, 1.30, .14, 'conc2', .015); box(0, 1.275, 3.0, 3.04, .03, .18, 'galv', .004); box(0, .64, 3.15, 2.94, 1.26, .30, 'snow', .13, seg=3); icicles(-1.48, 1.48, 1.27, 3.01, 34)
for q in (-1, 1): pipe([(q * 1.42, .02, 3.9), (q * 1.42, 1.15, 3.16)], .018, 'galv', 6); box(q * 1.42, .02, 3.84, .12, .02, .16, 'galv', .003)
for i in range(3): box(q * 0 - 1.0 + i, .62, 2.985, .04, 1.2, .03, 'joint', 0)
LX = 1.62; box(LX, .03, 2.28, .13, .05, .22, 'galv', .01); cyl((LX, .06, 2.39), (LX, .13, 2.39), .07, 'dark', 14); cyl((LX, .13, 2.39), (LX, .22, 2.39), .055, 'lamp', 14, .04)
for i in range(3): a = i * PI / 3; dx, dz = math.cos(a) * .07, math.sin(a) * .07; pipe([(LX + dx, .10, 2.39 + dz), (LX + dx * .8, .24, 2.39 + dz * .8), (LX - dx * .8, .24, 2.39 - dz * .8), (LX - dx, .10, 2.39 - dz)], .004, 'galv', 4)
pipe([(LX, .035, 2.5), (LX, .035, 4.6), (4.4, .035, 4.6), (4.4, .035, 8.6)], .016, 'galv', 6); box(4.4, .05, 4.5, .18, .09, .2, 'galv', .01)
# ---------- 踏み段・こすれ止め・雪 ----------
box(0, .75, -.22, 2.7, 1.5, .20, 'conc2', .015); box(0, .6, -.022, 1.5, .8, .02, 'dark', 0); [box(0, .25 + i * .06, -.006, 1.46, .012, .012, 'galv', 0) for i in range(12)]
for q in (-1, 1): pipe([(q * 1.28, 1.42, -.1), (q * 1.28, 1.42, .92), (q * 1.28, .05, .92)], .021, 'yel', 8); pipe([(q * 1.28, 1.42, .48), (q * 1.28, .05, .48)], .017, 'yel', 8)
wallcut = lambda v: v.y < -.02
drift(-4.3, .2, 3.2, 1.9, .85, 3, cut=wallcut); drift(4.9, .2, 3.4, 1.7, .75, 8, cut=wallcut); drift(-2.2, .5, 1.1, 1.0, .35, 5, cut=wallcut); drift(2.2, .4, 1.1, 1.0, .40, 6, cut=wallcut)
for x, s, h, k in ((-12, 6, .9, 11), (-19, 6, 1.1, 12), (12, 6, 1.0, 13), (19, 6, .9, 14)): drift(x, .1, s, 1.9, h, k, cut=wallcut, grp=far)
# ---------- 配管・配電盤・換気口・札・カメラ ----------
for x, r, m in ((-2.9, .057, 'galv'), (-3.08, .057, 'galv'), (-3.3, .08, 'rust'), (5.6, .06, 'galv')):
    pipe([(x, .11, -.1), (x, .11, 8.75)], r, m, 12, smooth=True); [box(x, .07, z, r * 2 + .07, .14, .035, 'steel', .004) for z in (.7, 2.5, 4.3, 6.1, 7.9)]
for z in (1.6, 4.9): cyl((-3.3, .11, z), (-3.3, .11, z + .14), .105, 'rust', 12)
box(3.1, .10, 1.05, .62, .20, .95, 'galv', .012); box(3.1, .205, 1.09, .55, .015, .86, 'galv', .004); box(3.33, .22, 1.48, .03, .02, .12, 'dark', .003); box(3.1, .12, 2.0, .66, .26, .07, 'snow', .03, seg=2); pipe([(3.0, .08, 2.0), (3.0, .08, 4.6)], .02, 'galv', 6); pipe([(3.2, .08, -.1), (3.2, .08, 1.05)], .024, 'galv', 6)
box(-5.1, .04, 2.5, 1.2, .09, .85, 'galv', .01); [box(-5.1, .10, 2.56 + i * .095, 1.1, .07, .012, 'galv', 0, rx=-.6) for i in range(8)]; box(-5.1, .07, 2.55, 1.1, .01, .75, 'dark', 0)
face(U_no, -1.75, .012, 1.42, .48, .35); box(-1.75, .004, 1.41, .50, .012, .37, 'steel', .003)
box(-1.75, .06, 3.45, .10, .12, .12, 'white', .01); pipe([(-1.75, .1, 3.5), (-1.75, .28, 3.46)], .016, 'white', 6); box(-1.72, .36, 3.36, .10, .28, .10, 'white', .02, rz=.35, rx=.25)

# ---------- 光・焼きこみ ----------
ex = join(parts, 'exit'); fw = join(far, 'exitw'); sg = join(signs, 'exits'); sg.data.uv_layers[0].name = 'UV'; [setattr(n, 'uv_map', 'UV') for m in (AM, GL) for n in m.node_tree.nodes if n.type == 'UVMAP']; [cull(o, [(x, y, z) for x in (-9, 0, 9) for y in (1.5, 6, 16) for z in (.4, 3, 6)]) for o in (ex, fw)]; unwrap(ex, .0010); unwrap(fw)
moon = sun((-.5, -.42, -.6), 1.05, (.62, .76, 1), .012); world((.10, .15, .28), .55)
lights = [area((0, y, 2.30), (.93, 1, .94), 13, 1.1, sy=.10) for y in (-1.7, -4.2, -6.6)] + [area((LX, .27, 2.39), (1, .70, .40), 9, .09, (0, .8, -.6)), area((0, .19, 2.59), (.12, 1, .45), 3.4, .9, (0, 1, -.25), .40)]
gm = bpy.data.meshes.new('pool'); G = 28; gm.from_pydata([(-6 + 12 * i / G, .2 + 11 * j / G, -.10) for j in range(G + 1) for i in range(G + 1)], [], [(j * (G + 1) + i, j * (G + 1) + i + 1, (j + 1) * (G + 1) + i + 1, (j + 1) * (G + 1) + i) for j in range(G) for i in range(G)]); l = gm.uv_layers.new(name='UV')
for p in gm.polygons:
    for k in p.loop_indices: v = gm.vertices[gm.loops[k].vertex_index].co; l.data[k].uv = ((v.x + 6) / 12, (v.y - .2) / 11)
pool = bpy.data.objects.new('pool', gm); sc.collection.objects.link(pool); mat('pool', (.85, .88, .92), var=0); gm.materials.append(MAT['pool'])
if '--look' in sys.argv:
    look(W + '/exlook0.png', (-1.2, 13.5, 1.6), (.5, 0, 2.4), 30); look(W + '/exlook1.png', (-1.0, 5.2, 1.6), (.2, 0, 1.7), 26); sys.exit()
def at(o, n, s, k): return bake(o, f'{W}/{n}.png', s, k)
e = at(ex, 'exit', 2048, 1.0); f = at(fw, 'exitw', 1024, 1.0); a = at(sg, 'exits', 1024, 1.0); moon.hide_render = True; world((0, 0, 0), 0); p = at(pool, 'pool', 512, .55)
im = np.asarray(Image.open(p)).astype(np.float32); y, x = np.mgrid[0:512, 0:512] / 511; k = np.clip(np.minimum(x, 1 - x) * 7, 0, 1) * np.clip(y * 5, 0, 1); im = im * (k * k * (3 - 2 * k))[..., None]; Image.fromarray(im.astype('uint8')).filter(ImageFilter.GaussianBlur(1.6)).save(p)   # ふちを 0 にする
finish(ex, e); finish(fw, f); finish(sg, a); finish(pool, p); export([ex, fw, sg, pool], OUT + '/exit.glb')

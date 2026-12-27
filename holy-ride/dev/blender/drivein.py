"""サイレント・ダウンヒル：ゴールの「麓のドライブイン」（食堂・看板・自販機コーナー・トラック・駐車場・国道）。
使い方: /tmp/bl/bvenv/bin/python drivein.py <作業フォルダ> <出力フォルダ assets/models> <看板の字のフォント.ttf> [焼きこみの標本数]
座標：X 右、Y 坂を下る向き、Z 上。原点は駐車場の手前のふち（ゲームの s = L-60, u = 0）。食堂の正面は坂の上（-Y）を向く。
光（夜明けの逆光・空・店の明かり）は Cycles で絵に焼きこむ。ゲームでは光の計算をしない（unlit）。
  lot   … 駐車場の地面 1 枚（絵 2048）
  house … 建物・車・小物を 1 つにまとめた物（絵 2048）
  sign  … 看板・自販機の光る面（字の絵をそのまま貼る）"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFont
W, OUT, FONT = sys.argv[1:4]; SAMP = int(sys.argv[4]) if len(sys.argv) > 4 else 48; os.makedirs(W, exist_ok=True); R = random.Random(5)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMP; sc.cycles.max_bounces = 4

# ---------- 材質（色むら付き） ----------
MAT = {}
def mat(n, c, rough=.8, em=0, var=.12, scale=3., metal=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if em: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = em
    if var:
        co = t.nodes.new('ShaderNodeNewGeometry'); no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 6; r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = 1 - var * 2; r.inputs['To Max'].default_value = 1 + var
        x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1; x.inputs[6].default_value = (*c, 1); t.links.new(co.outputs['Position'], no.inputs['Vector']); t.links.new(no.outputs['Fac'], r.inputs['Value']); t.links.new(r.outputs['Result'], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*c, 1)
    MAT[n] = m; return m
for a in [('wall', (.62, .55, .42)), ('wall2', (.30, .16, .09)), ('roof', (.33, .07, .05)), ('trim', (.75, .72, .66)), ('frame', (.10, .10, .11), .4), ('conc', (.42, .42, .42)), ('snow', (.86, .89, .95), .9, 0, .04), ('steel', (.45, .47, .5), .35), ('dark', (.03, .032, .036), .6), ('tire', (.02, .02, .022), .9), ('chrome', (.72, .73, .75), .2), ('glassd', (.03, .05, .07), .1, 0, 0), ('wood', (.36, .20, .10)), ('floor', (.32, .28, .22)), ('warm', (1, .72, .40), .8, 0, .05), ('red', (.55, .04, .03), .4, 0, .06), ('blue', (.04, .14, .38), .4, 0, .06), ('white', (.80, .80, .78), .45, 0, .06), ('green', (.05, .22, .12), .4, 0, .06), ('silver', (.55, .57, .6), .35, 0, .05), ('seat', (.42, .06, .05)), ('pole', (.30, .30, .31)), ('mud', (.20, .16, .13))]: mat(*a)
mat('lamp', (1, .78, .50), em=14, var=0); mat('tube', (.90, .96, 1), em=9, var=0); mat('mark', (1, .45, .10), em=6, var=0); mat('tail', (1, .05, .02), em=2.5, var=0); mat('noren', (.10, .12, .30), var=.08)

parts = []; signs = []
def add(o, m, grp=parts):
    o.data.materials.clear(); o.data.materials.append(MAT[m] if isinstance(m, str) else m); grp.append(o); return o
def box(x, y, z, sx, sy, sz, m, bev=.02, rz=0, rx=0, ry=0, seg=1, base=True, P=None):
    """base=True なら z は下の面の高さ。P＝親の行列"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(sx, sy, sz) * .45), segments=seg, profile=.6, affect='EDGES')
    M = Matrix.Translation((x, y, z + (sz / 2 if base else 0))) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y'); bm.transform((P or Matrix()) @ M)
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); return add(o, m)
def cyl(a, b, r, m, n=10, r2=None, P=None):
    a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bm.transform((P or Matrix()) @ Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); return add(o, m)
def mound(x, y, sx, sy, h, seed, m='snow'):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.15], context='VERTS'); from mathutils import noise
    for v in bm.verts: k = 1 + .30 * noise.noise(v.co * 2.2 + Vector((seed, 0, 0))) + .12 * noise.noise(v.co * 6 + Vector((0, seed, 0))); v.co = Vector((x + v.co.x * sx * k, y + v.co.y * sy * k, max(-.05, v.co.z * h * k)))
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('m', me); sc.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return add(o, m)

# ---------- 看板の字の絵 ----------
AT = Image.new('RGB', (2048, 2048), (8, 8, 10)); D = ImageDraw.Draw(AT); cur = [0, 0, 0]
def art(w, h, f):
    if cur[0] + w > 2048: cur[0] = 0; cur[1] += cur[2] + 4; cur[2] = 0
    im = Image.new('RGB', (w, h)); f(ImageDraw.Draw(im), w, h, im); x, y = cur[0], cur[1]; assert y + h <= 2048, 'atlas'; AT.paste(im, (x, y)); cur[0] += w + 4; cur[2] = max(cur[2], h); return ((x + 1) / 2048, 1 - (y + h - 1) / 2048, (x + w - 1) / 2048, 1 - (y + 1) / 2048)
def tx(d, cx, cy, s, size, fill, **k): d.text((cx, cy), s, font=ImageFont.truetype(FONT, size), fill=fill, anchor='mm', **k)
smat = bpy.data.materials.new('sign'); smat.use_nodes = True
def panel(uv, x, y, z, w, h, rz=0, P=None, sided=1):
    """看板の面。rz=0 で -Y（坂の上）を向く。z は下のふち"""
    M = (P or Matrix()) @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z'); me = bpy.data.meshes.new('s'); me.from_pydata([M @ Vector(p) for p in ((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h))], [], [(0, 1, 2, 3)]); l = me.uv_layers.new(name='UV')
    for i, q in enumerate(((uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3]))): l.data[i].uv = q
    o = bpy.data.objects.new('s', me); sc.collection.objects.link(o); return add(o, smat, signs)

def main_sign(d, w, h, im):
    d.rectangle((0, 0, w, h), fill=(196, 26, 20)); d.rectangle((14, 14, w - 14, h - 14), outline=(255, 226, 150), width=8)
    for i in range(0, w, 34):
        for y in (14, h - 14): d.ellipse((i - 6, y - 6, i + 6, y + 6), fill=(255, 244, 190))
    tx(d, w * .355, h * .5, 'ドライブイン', 142, (255, 250, 235)); tx(d, w * .815, h * .5, 'ふもと', 158, (255, 222, 70))
U_main = art(1560, 260, main_sign)
def pole_sign(d, w, h, im):
    d.rectangle((0, 0, w, h), fill=(250, 240, 215)); d.rectangle((0, 0, w, 150), fill=(200, 28, 20)); tx(d, w / 2, 78, 'ふもと', 110, (255, 250, 235))
    for i, (c, f) in enumerate((('お', 1), ('食', 1), ('事', 1))): tx(d, w / 2, 236 + i * 132, c, 128, (30, 40, 110))
    d.rectangle((0, h - 128, w, h), fill=(18, 60, 130)); tx(d, w / 2, h - 64, '24時間', 84, (255, 240, 120))
U_pole = art(400, 760, pole_sign)
def arrow(d, w, h, im):
    d.rectangle((0, 0, w, h), fill=(22, 20, 30)); d.polygon([(10, h * .3), (w * .62, h * .3), (w * .62, 8), (w - 8, h / 2), (w * .62, h - 8), (w * .62, h * .7), (10, h * .7)], fill=(255, 196, 40)); tx(d, w * .36, h * .5, '営業中', 72, (150, 20, 10))
U_arrow = art(420, 200, arrow)
U_menu = art(980, 96, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(250, 238, 200)), [tx(d, 98 + i * 196, h / 2, t, 50, (150, 24, 12)) for i, t in enumerate(('うどん', 'カレー', '焼肉定食', 'ラーメン', 'もつ煮'))]))
U_vsign = art(560, 90, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(255, 214, 40)), tx(d, w / 2, h / 2, '自動販売機コーナー', 56, (20, 30, 90))))
U_road = art(420, 260, lambda d, w, h, im: (d.rounded_rectangle((0, 0, w - 1, h - 1), 18, fill=(12, 60, 150), outline=(240, 245, 250), width=8), tx(d, w / 2, 90, '横丁方面', 70, (245, 248, 252)), tx(d, w / 2, 186, '24 km', 74, (245, 248, 252))))
def vend(col, title, kind):
    def f(d, w, h, im):
        d.rectangle((0, 0, w, h), fill=col); d.rectangle((14, 14, w - 14, 104), fill=(252, 250, 240)); tx(d, w / 2, 60, title, 46 if len(title) > 4 else 60, col)
        if kind == 'can':
            for r in range(3):
                y = 122 + r * 92; d.rectangle((16, y, w - 16, y + 84), fill=(236, 244, 250))
                for i in range(7): x = 24 + i * (w - 48) / 7; c = [(196, 30, 24), (30, 90, 170), (60, 34, 20), (240, 180, 40), (30, 130, 70), (230, 230, 235), (120, 40, 110)][(i * 3 + r * 2) % 7]; d.rounded_rectangle((x + 3, y + 10, x + 25, y + 62), 5, fill=c); d.rectangle((x + 5, y + 28, x + 23, y + 40), fill=(250, 250, 250)); d.rectangle((x + 4, y + 68, x + 24, y + 77), fill=(200, 40, 40) if r else (50, 90, 200))
        else:
            d.rectangle((24, 122, w - 24, 300), fill=(255, 236, 190)); d.ellipse((50, 170, w - 50, 290), fill=(120, 24, 16)); d.ellipse((60, 172, w - 60, 252), fill=(226, 170, 84) if kind != 'burger' else (196, 124, 52)); 
            for i in range(9): d.arc((70 + i * 9, 184, 130 + i * 9, 244), 20, 200, fill=(250, 240, 210), width=5)
            tx(d, w / 2, 340, {'udon': '¥300 あつあつ', 'burger': '¥250 ふかふか'}[kind], 34, (255, 245, 200))
        d.rectangle((24, h - 96, w - 24, h - 30), fill=(20, 20, 24)); d.rectangle((w - 66, h - 170, w - 24, h - 112), fill=(210, 210, 214))
    return art(280, 540, f)
U_v = [vend((190, 24, 20), 'うどん・そば', 'udon'), vend((24, 70, 160), 'つめた〜い', 'can'), vend((200, 40, 24), 'あったか〜い', 'can'), vend((230, 130, 20), 'ハンバーガー', 'burger'), vend((245, 245, 240), 'コーヒー', 'can')]
def side(d, w, h, im):
    for y in range(h): c = y / h; d.line((0, y, w, y), fill=(int(20 + 220 * c), int(40 + 110 * c), int(110 - 30 * c)))
    d.ellipse((w * .60, h * .30, w * .84, h * .30 + w * .24), fill=(255, 240, 200)); d.polygon([(w * .28, h), (w * .56, h * .22), (w * .90, h)], fill=(70, 80, 130)); d.polygon([(w * .47, h * .47), (w * .56, h * .22), (w * .66, h * .44), (w * .60, h * .40), (w * .55, h * .50), (w * .51, h * .41)], fill=(245, 248, 255))
    for i in range(7): d.arc((i * w / 6 - 90, h * .80, i * w / 6 + 90, h * 1.3), 180, 360, fill=(240, 246, 255), width=9)
    tx(d, w * .24, h * .40, '夜明便', 150, (255, 246, 214), stroke_width=8, stroke_fill=(150, 20, 16))
U_side = art(1100, 380, side)
U_front = art(330, 70, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(150, 18, 14)), tx(d, w / 2, h / 2, '麓 運 送', 52, (255, 236, 150))))
U_noren = art(700, 130, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(24, 32, 84)), [tx(d, w * (i + .5) / 4, h / 2, t, 92, (246, 240, 224)) for i, t in enumerate('お食事処')], [d.rectangle((w * i / 4 - 2, 30, w * i / 4 + 2, h), fill=(8, 10, 24)) for i in (1, 2, 3)]))
AT.save(W + '/sign.png')

# ---------- 食堂 ----------
X0, X1, Y0, Y1 = -17, 8, 27, 38; H = 3.7
box(-4.5, 32.5, -.2, 25.6, 11.6, .38, 'conc', .04); box(-4.5, Y1, 0, 25, .25, H, 'wall'); box(X0, 32.5, 0, .25, 11, H, 'wall'); box(X1, 32.5, 0, .25, 11, H, 'wall'); box(-4.5, 32.5, .18, 24.6, 10.6, .02, 'floor', 0)
box(-4.5, Y0, 0, 25, .22, .85, 'wall2', .02); box(-4.5, Y0, 2.75, 25, .24, .95, 'wall', .02)              # 腰の板と、窓の上
xs = [-17, -14, -11, -8, -5.9]; xe = [-3.1, -1, 2, 5, 8]
for x in xs + xe: box(x, Y0, .85, .14, .16, 1.9, 'frame', .01)
for a in (xs, xe):
    for i in range(len(a) - 1): box((a[i] + a[i + 1]) / 2, Y0, 1.75, a[i + 1] - a[i], .06, .05, 'frame', 0); box((a[i] + a[i + 1]) / 2, Y0 - .06, .82, a[i + 1] - a[i] + .1, .26, .06, 'trim', .01)
box(-4.5, Y0 - .02, .18, 2.9, .30, .03, 'dark', 0); box(-5.2, Y0 + .02, .2, 1.2, .05, 2.45, 'frame', .01); box(-3.8, Y0 - .1, .2, 1.2, .05, 2.45, 'frame', .01); box(-5.2, Y0 - .01, .75, 1.0, .02, 1.8, 'warm', 0); box(-3.8, Y0 - .13, .75, 1.0, .02, 1.8, 'warm', 0)
box(-4.5, Y1 - .2, .2, 24.5, .05, 3.3, 'warm', 0); box(-6, Y1 - 2.4, .2, 15, .6, 1.05, 'wood', .02); box(-6, Y1 - 2.45, 1.25, 15.2, .8, .06, 'trim', .01); box(-6, Y1 - .5, 1.7, 14, .35, .05, 'wood', 0)
for i in range(26): x = -12.6 + i * .52; cyl((x, Y1 - .5, 1.75), (x, Y1 - .5, 1.95 + R.random() * .12), .06, R.choice(['green', 'wood', 'white', 'red']), 7)
for i in range(9): x = -13 + i * 1.6; cyl((x, Y1 - 3.3, .2), (x, Y1 - 3.3, .8), .05, 'chrome', 8); cyl((x, Y1 - 3.3, .8), (x, Y1 - 3.3, .92), .2, 'seat', 12)
for x in (-15.4, -12.4, -9.4, .6, 3.6, 6.4):
    box(x, 29.6, .85, 1.5, .8, .06, 'wood', .02); box(x, 29.6, .2, .12, .3, .65, 'dark', 0)
    for q in (-1, 1): box(x + q * 1.0, 29.6, .2, .45, .85, .45, 'seat', .05, seg=2); box(x + q * 1.22, 29.6, .5, .12, .85, .65, 'seat', .05, seg=2)
for x in range(-15, 8, 3):
    for y in (29.6, 33.5): cyl((x, y, 2.75), (x, y, 3.5), .02, 'dark', 6); cyl((x, y, 2.55), (x, y, 2.8), .24, 'red', 14, .08); cyl((x, y, 2.50), (x, y, 2.56), .14, 'lamp', 10)
box(-4.5, 32.3, H, 26.4, 13, .22, 'roof', .03); box(-4.5, 32.6, H + .2, 26.2, 12.4, .42, 'snow', .18, seg=3); box(-4.5, Y0 - 1.0, 2.86, 25.6, 1.9, .10, 'red', .02, rx=.16)   # 屋根とひさし
for i in range(17): box(-16.9 + i * 1.55, Y0 - 1.0, 2.93, .72, 1.92, .06, 'white', .01, rx=.16)
box(-4.5, Y0 - .75, 3.10, 25.4, 1.2, .16, 'snow', .07, rx=.16, seg=2)
for i in range(46): x = -17 + i * .56 + R.random() * .2; l = .08 + R.random() * .32; cyl((x, Y0 - 1.95, 2.78), (x, Y0 - 1.95, 2.78 - l), .022, 'snow', 5, .003)       # つらら
for x in (-15, -9.5, -4, 1.5, 6.5): cyl((x, Y0 + 1.6, H + .2), (x, Y0 + 1.6, H + 1.6), .06, 'steel', 6); cyl((x, Y0 + 3.4, H + .3), (x, Y0 + 1.7, H + 3.2), .05, 'steel', 6)
box(-4.5, Y0 + 1.6, H + .75, 21.6, .35, 3.55, 'frame', .03); panel(U_main, -4.5, Y0 + 1.40, H + .85, 21.2, 3.35); box(-4.5, Y0 + 1.6, H + 4.3, 21.7, .5, .22, 'snow', .1, seg=2)
panel(U_menu, 2.4, Y0 - .13, 2.95, 5.4, .53); panel(U_noren, -4.5, Y0 - .22, 2.10, 2.9, .55)
cyl((5.2, 36, H), (5.2, 36, H + 2.6), .28, 'steel', 12); cyl((5.2, 36, H + 2.6), (5.2, 36, H + 2.9), .4, 'steel', 12, .15); box(-13, 35, H + .5, 1.6, 1.2, 1.1, 'silver', .05)
# ---------- 自販機コーナー ----------
box(13.6, 31, -.1, 9.6, 6.4, .25, 'conc', .03); box(13.6, 33.6, 0, 9.4, .2, 3.0, 'wall'); box(18.3, 31.2, 0, .2, 5, 3.0, 'wall'); box(13.6, 30.6, 3.0, 10, 6.8, .16, 'roof', .03); box(13.6, 30.7, 3.14, 9.8, 6.6, .36, 'snow', .15, seg=3)
for x in (9.2, 13.6, 18.1): cyl((x, 27.6, 0), (x, 27.6, 3), .07, 'white', 8)
box(13.6, 27.25, 2.62, 9.6, .12, .62, 'frame', .02); panel(U_vsign, 13.6, 27.17, 2.66, 5.0, .54)
for i in range(5): x = 10.0 + i * 1.62; box(x, 32.9, .15, 1.34, .95, 2.15, ['red', 'blue', 'red', 'wood', 'white'][i], .04, seg=2); panel(U_v[i], x, 32.41, .28, 1.20, 1.98)
for x in (11.5, 15.8): box(x, 31, 2.88, 1.6, .16, .06, 'tube', 0)
box(11, 29.6, .15, 1.8, .45, .42, 'wood', .03); box(15.5, 29.4, .15, 1.8, .45, .42, 'wood', .03); cyl((18, 29, .15), (18, 29, .95), .24, 'silver', 12)
# ---------- 高い看板 ----------
px, py = 21.5, 24; cyl((px, py, 0), (px, py, 13.4), .22, 'pole', 12); box(px, py, 0, 1.3, 1.3, .5, 'conc', .05); box(px, py, 6.6, 3.9, .5, 6.6, 'frame', .05); panel(U_pole, px, py - .27, 6.75, 3.6, 6.3); panel(U_pole, px, py + .27, 6.75, 3.6, 6.3, math.pi); box(px, py, 13.2, 4.1, .7, .3, 'snow', .13, seg=2)
box(px - .2, py, 4.6, 4.2, .4, 1.7, 'frame', .05); panel(U_arrow, px - .2, py - .22, 4.7, 3.9, 1.5)

# ---------- 車 ----------
def wheel(P, x, y, r, w):
    cyl((x - w / 2, y, r), (x + w / 2, y, r), r, 'tire', 18, P=P)
    for q in (-1, 1): cyl((x + q * w * .48, y, r), (x + q * w * .54, y, r), r * .56, 'chrome', 14, P=P)
def truck(x, y, rz, cab, art_side=False, long=7.2):
    """前は -Y を向く（rz=0）"""
    P = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z'); b = lambda *a, **k: box(*a, P=P, **k)
    b(0, .2, .75, 2.2, long + 1.6, .22, 'dark', .02); b(0, -3.2, .72, 2.42, 1.9, 1.15, cab, .10, seg=3); b(0, -3.05, 1.80, 2.36, 1.62, 1.12, cab, .16, seg=3); b(0, -3.84, 1.98, 2.06, .10, .78, 'glassd', .04, rx=-.06); b(0, -3.1, 1.98, 2.40, .95, .66, 'glassd', .05)
    b(0, -4.16, .95, 1.7, .08, .52, 'chrome', .02)
    for i in range(5): b(0, -4.21, 1.0 + i * .09, 1.55, .04, .04, 'dark', 0)
    b(0, -4.26, .50, 2.5, .26, .34, 'chrome', .05, seg=2); b(0, -3.75, 2.98, 2.2, .5, .30, cab, .08, seg=2); panel(U_front, 0, -4.02, 3.00, 1.7, .27, P=P)
    for q in (-1, 1):
        b(q * .95, -4.17, 1.02, .36, .08, .26, 'lamp' if art_side else 'chrome', .03); b(q * 1.36, -3.95, 1.75, .10, .16, .55, 'chrome', .03); cyl((q * 1.15, -3.95, 2.2), (q * 1.36, -3.95, 2.2), .02, 'dark', 5, P=P); wheel(P, q * 1.02, -3.0, .48, .30); wheel(P, q * 1.02, 2.1, .48, .34); wheel(P, q * 1.02, 3.2, .48, .34)
    b(0, 1.15, 1.05, 2.46, long - .6, 2.55, 'white' if not art_side else 'silver', .05); b(0, 1.15, 3.58, 2.40, long - .8, .22, 'snow', .10, seg=2); b(0, -3.0, 2.93 + .28, 2.1, 1.0, .14, 'snow', .06, seg=2)
    for i in range(6):
        for q in (-1, 1): b(q * 1.24, -1.7 + i * 1.12, .98, .05, .10, .09, 'mark', 0)
    if art_side:
        for q in (-1, 1): panel(U_side, q * 1.245, 1.15, 1.2, long - .9, 2.25, math.pi / 2 * q, P=P)
        for i in range(9): b(-1.0 + i * .25, -4.02, 3.36, .10, .08, .08, 'mark', 0)
truck(-29, 21, .30, 'blue', True); truck(-24.4, 23, .30, 'green'); truck(29.5, 26, -.42, 'red', True)
def kei(x, y, rz, c, van=False):
    P = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z'); b = lambda *a, **k: box(*a, P=P, **k); b(0, 0, .28, 1.48, 3.3, .75, c, .12, seg=3)
    if van: b(0, .1, .95, 1.42, 3.0, .85, c, .16, seg=3); b(0, -1.42, 1.08, 1.22, .10, .55, 'glassd', .04, rx=-.12); b(0, .2, 1.12, 1.46, 2.3, .46, 'glassd', .05); b(0, .1, 1.78, 1.3, 2.7, .12, 'snow', .05, seg=2)
    else: b(0, -.85, .95, 1.40, 1.25, .80, c, .16, seg=3); b(0, -1.47, 1.06, 1.2, .08, .52, 'glassd', .04, rx=-.12); b(0, -.85, 1.08, 1.44, .75, .45, 'glassd', .05); b(0, .75, .95, 1.46, 1.8, .28, c, .02); b(0, .75, .98, 1.3, 1.65, .30, 'snow', .1, seg=2); b(0, -.85, 1.73, 1.25, 1.1, .11, 'snow', .05, seg=2)
    for q in (-1, 1): b(q * .55, -1.66, .62, .28, .05, .18, 'chrome', .03); wheel(P, q * .66, -1.05, .28, .16); wheel(P, q * .66, 1.05, .28, .16)
    b(0, -1.68, .36, 1.4, .08, .16, 'dark', .02)
kei(-13.5, 22.2, .05, 'white'); kei(-9.8, 22.5, -.04, 'silver', True); kei(5.6, 22.3, .06, 'red', True); kei(9.4, 22.0, -.03, 'white', True)
# ---------- 線・車止め・雪の山・国道 ----------
for i in range(9): x = -15.6 + i * 3.55 + (3.0 if i > 4 else 0); box(x, 22.2, .012, .11, 4.6, .006, 'white', 0)
for i in range(4): box(-32.2 + i * 4.6, 22, .012, .13, 10.5, .006, 'white', 0, rz=.30)
for (x, y, sx, sy, h) in [(-34, 8, 4, 7, 1.7), (-22, 3, 7, 2.4, 1.1), (33, 11, 4.5, 6, 2.0), (22, 4, 6, 2.6, 1.3), (-20.4, 31, 1.9, 3.4, 1.5), (20.6, 33, 1.7, 3, 1.4), (12, 2, 5, 1.6, .7), (-35, 32, 3, 6, 1.6), (36, 36, 3, 6, 1.5)]: mound(x, y, sx, sy, h, x + y)
box(0, 52, -.02, 150, 8.4, .04, 'dark', 0); box(0, 47.4, 0, 150, .6, .5, 'snow', .2, seg=2); box(0, 57, 0, 150, 1.4, .8, 'snow', .3, seg=2)
for i in range(22): box(-72 + i * 7, 52, .022, 3.6, .15, .006, 'white', 0)
for i in range(38): x = -74 + i * 4; cyl((x, 56, 0), (x, 56, .8), .06, 'white', 7)
for z in (.55, .72): box(0, 55.93, z, 148, .05, .12, 'white', .02)
for i in range(6):
    x = -62 + i * 25; cyl((x, 46.4, 0), (x, 46.4, 9), .16, 'conc', 9, .11); box(x, 46.4, 8.1, 2.2, .12, .12, 'steel', 0); box(x, 46.4, 7.3, 1.6, .1, .1, 'steel', 0); cyl((x + .35, 46.4, 6.2), (x + .35, 46.4, 7.0), .2, 'steel', 9); cyl((x, 46.4, 6.0), (x, 48.0, 6.4), .04, 'steel', 6); box(x, 48.1, 6.34, .3, .6, .12, 'tube', .02)
    if i < 5:
        for q, z in ((-1, 8.2), (0, 8.2), (1, 8.2), (.7, 7.35)):
            p = [(x + 25 * t / 8, 46.4 + 0, z - 3.0 * (t / 8) * (1 - t / 8)) for t in range(9)]
            for a, c in zip(p, p[1:]): cyl((a[0] + 0, a[1] + q * .9 * 0, a[2] + q * .02), (c[0], c[1], c[2] + q * .02), .02, 'dark', 3)
cyl((-26, 45.6, 0), (-26, 45.6, 4.6), .07, 'steel', 8); panel(U_road, -26, 45.5, 2.9, 2.9, 1.8)
for x in (-6.5, -2.5): cyl((x, Y0 - 2.6, 0), (x, Y0 - 2.6, 2.1), .02, 'steel', 6); box(x + .3, Y0 - 2.6, .55, .55, .03, 1.5, 'red', 0)   # のぼり

# ---------- まとめる・光・焼きこみ ----------
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = name; return o
house = join(parts, 'house'); sign = join(signs, 'sign')
me = bpy.data.meshes.new('lot'); g = 24; vs = [(-40 + 80 * i / g, -4 + 52 * j / g, .008) for j in range(g + 1) for i in range(g + 1)]; fs = [(j * (g + 1) + i, j * (g + 1) + i + 1, (j + 1) * (g + 1) + i + 1, (j + 1) * (g + 1) + i) for j in range(g) for i in range(g)]; me.from_pydata(vs, [], fs); l = me.uv_layers.new(name='UV')
for p in me.polygons:
    for k in p.loop_indices: v = me.vertices[me.loops[k].vertex_index].co; l.data[k].uv = ((v.x + 40) / 80, (v.y + 4) / 52)
lot = bpy.data.objects.new('lot', me); sc.collection.objects.link(lot)
# 地面：ぬれたアスファルト・残った雪・タイヤの跡。手前のふちは雪にとけこむ
gm = bpy.data.materials.new('lotm'); gm.use_nodes = True; nt = gm.node_tree; N = nt.nodes; K = nt.links; bs = N['Principled BSDF']; bs.inputs['Roughness'].default_value = .75
def nd(t, **k):
    n = N.new(t); [setattr(n, a, v) for a, v in k.items()]; return n
geo = nd('ShaderNodeNewGeometry'); sep = nd('ShaderNodeSeparateXYZ'); K.new(geo.outputs['Position'], sep.inputs[0])
def noi(s, d=6, st=(1, 1, 1)):
    m = nd('ShaderNodeMapping'); m.inputs['Scale'].default_value = st; n = nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = s; n.inputs['Detail'].default_value = d; K.new(geo.outputs['Position'], m.inputs[0]); K.new(m.outputs[0], n.inputs['Vector']); return n.outputs['Fac']
def ma(op, a, b=0., c=None):
    n = nd('ShaderNodeMath', operation=op); 
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: K.new(v, n.inputs[i])
    return n.outputs[0]
def rng(v, a, b, c=0., d=1.):
    n = nd('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); K.new(v, n.inputs[0]); [setattr(n.inputs[i + 1], 'default_value', q) for i, q in enumerate((a, b, c, d))]; return n.outputs[0]
x, y = sep.outputs[0], sep.outputs[1]; n1 = noi(.22); n2 = noi(1.6); tr = noi(.9, 4, (1.6, .10, 1)); edge = ma('ADD', rng(y, 2.5, 9, .55, 0.), ma('ADD', rng(ma('ABSOLUTE', x), 30, 38, 0., .5), rng(y, 38, 45, 0., .22)))
snowf = rng(ma('ADD', ma('ADD', ma('MULTIPLY', n1, .75), ma('MULTIPLY', n2, .28)), ma('ADD', edge, ma('MULTIPLY', ma('SUBTRACT', tr, .5), .35))), .56, .66)
mx = nd('ShaderNodeMix', data_type='RGBA'); mx.inputs[6].default_value = (.045, .047, .055, 1); mx.inputs[7].default_value = (.82, .86, .93, 1); K.new(snowf, mx.inputs[0]); mv = nd('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mv.inputs[0].default_value = 1; K.new(mx.outputs[2], mv.inputs[6]); K.new(rng(noi(9, 8), .3, .7, .72, 1.12), mv.inputs[7]); K.new(mv.outputs[2], bs.inputs['Base Color']); lot.data.materials.append(gm)
# 光（ゲームの夜明けと同じ向き）
su = bpy.data.lights.new('sun', 'SUN'); su.energy = 4.0; su.angle = .03; su.color = (1, .78, .55); so = bpy.data.objects.new('sun', su); so.rotation_euler = Vector((-.45, -.80, -.42)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.46, .55, .80, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.0
for (px_, py_, c, e, s) in [(-9, 32, (1, .72, .42), 560, 6), (2, 32, (1, .72, .42), 560, 6), (13.6, 30.5, (.85, .93, 1), 150, 4), (-4.5, 25.4, (1, .5, .3), 60, 8)]:
    a = bpy.data.lights.new('a', 'AREA'); a.energy = e; a.color = c; a.size = s; o = bpy.data.objects.new('a', a); o.location = (px_, py_, 2.5); sc.collection.objects.link(o)
# 看板の材質（光る字）
t = smat.node_tree; im = bpy.data.images.load(W + '/sign.png'); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = im; t.links.new(ti.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
bpy.ops.object.select_all(action='DESELECT'); house.select_set(True); bpy.context.view_layer.objects.active = house
while house.data.uv_layers: house.data.uv_layers.remove(house.data.uv_layers[0])
house.data.uv_layers.new(name='UV'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0008, area_weight=0.); bpy.ops.object.mode_set(mode='OBJECT')
print('tris', sum(len(p.vertices) - 2 for p in house.data.polygons))
if '--look' in sys.argv:
    c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.lens = 28; sc.render.resolution_x = 1280; sc.render.resolution_y = 720; sc.cycles.samples = 20; sc.cycles.use_denoising = True
    co.location = (2, -16, 3.2); co.rotation_euler = (math.radians(88), 0, .05); sc.render.filepath = W + '/look.png'; bpy.ops.render.render(write_still=True); sys.exit()
SC = .62
def bake(o, name, size):
    im = bpy.data.images.new(name, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m in o.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; [setattr(q, 'select', q == n) for q in m.node_tree.nodes]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='COMBINED', margin=6, use_clear=True)
    import numpy as np; a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size, size, 4)[::-1, :, :3] * SC; a = np.where(a <= .0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-6), 1 / 2.4) - .055); p = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')); 
    p.save(f'{W}/{name}.png'); return p
sc.cycles.use_denoising = False
for o, n in ((lot, 'lot'), (house, 'house')): bake(o, n, 2048)
from PIL import ImageFilter
def simple(o, png):
    m = bpy.data.materials.new(o.name); m.use_nodes = True; i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(png); m.node_tree.links.new(i.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index = 0
for n in ('lot', 'house'): Image.open(f'{W}/{n}.png').filter(ImageFilter.MedianFilter(3)).save(f'{W}/{n}_f.png')
simple(lot, W + '/lot_f.png'); simple(house, W + '/house_f.png'); simple(sign, W + '/sign.png')
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in (lot, house, sign)]
bpy.ops.export_scene.gltf(filepath=OUT + '/drivein.glb', use_selection=True, export_image_format='JPEG', export_jpeg_quality=86, export_animations=False, export_normals=False, export_yup=True)
print('OK', os.path.getsize(OUT + '/drivein.glb') // 1024, 'KB')

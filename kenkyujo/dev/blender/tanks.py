"""サイレント夜：培養槽の GLB 2 つ。使い方: /tmp/bl/bvenv/bin/python tanks.py <出力フォルダ>
（ONLY=culture_tank_broken または ONLY=specimen_jar で 1 つだけ。確認の絵は preview_*.png）
単位 m・床 Z=0・正面は Blender の -Y。原点は槽の中心の床。

 culture_tank_broken : 地下3階の培養室の割れた培養槽（古い 1.7 角の台・円柱を置きかえる。ゲームの台の当たり・調べる当たりはそのまま）。
     重い鋼の台（ボルト・バルブ・ゲージ・制御箱・ケーブル）と上ぶた（配管・ホース）、4 本のタイロッド、
     厚みのあるガラスの筒（うしろ半分は残り、前の右がわが大きく割れてぎざぎざ。上のふたから垂れ下がるガラスの破片）、
     下がった液面（えんしょく：緑）と内がわのガラスに残った緑のすじ・ひび（画像）、中にぶら下がる空のチューブ、
     床にこぼれた緑の液と散らばったガラスの破片。材質の名前: mat_liquid・mat_spill は緑に光る（ゲームが脈打たせる）。
 specimen_jar        : 地下2階の標本槽のガラスと液体（tank_frame.glb の台座の中に入る。ガラスの筒・緑の液と液面のふち・泡の柱・
     何かわからない黒っぽい標本）。ガラスは mat_glass（半透明）、液体は mat_liq_*、泡は mat_bubbles。
     半透明のものの描く順番はゲーム側（alphaIndex）で決める。"""
import sys, os, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from props import *
from furniture import joinw, lump, tube, wire
from reactor import lampmat

# ---------- 道具 ----------
def to_img(name, arr_or_pil, fmt='PNG', nonc=False, q=82):
    """numpy / PIL の画像をファイルに書いて読みなおし、pack する（Blender 5.3 は書かないと GLB が空になる）。fmt は PNG（アルファあり）か JPEG"""
    im = arr_or_pil if isinstance(arr_or_pil, Image.Image) else Image.fromarray(np.uint8(np.clip(arr_or_pil, 0, 1) * 255))
    ext = 'png' if fmt == 'PNG' else 'jpg'
    p = f'{OUT}/{name}.{ext}'
    if fmt == 'PNG': im.save(p, optimize=True)
    else: im.convert('RGB').save(p, quality=q)
    b = bpy.data.images.load(p); b.pack()
    if nonc: b.colorspace_settings.name = 'Non-Color'
    return b

def jpegify(m):
    """rust_weathered が焼いた画像（PNG）を JPEG に変えて、材質につなぎなおす（GLB を小さくする）"""
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            nonc = n.image.colorspace_settings.name == 'Non-Color'
            src = n.image.filepath_raw
            if not src: continue
            im = Image.open(bpy.path.abspath(src)).convert('RGB')
            n.image = to_img(os.path.basename(src).rsplit('.', 1)[0] + '_j', im, 'JPEG', nonc, 80)

def smooth(ob, ang=40):
    for p in ob.data.polygons: p.use_smooth = True
    if hasattr(ob.data, 'set_sharp_from_angle'): ob.data.set_sharp_from_angle(angle=math.radians(ang))

def build(name, verts, faces, m, uvs=None, sm=True, ang=40, recalc=True):
    bm = bmesh.new(); vv = [bm.verts.new(v) for v in verts]
    fs = []
    for f in faces:
        try: fs.append(bm.faces.new([vv[i] for i in f]))
        except ValueError: pass
    if recalc: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if uvs:
        lay = bm.loops.layers.uv.new('uv')
        for f in bm.faces:
            for l in f.loops: l[lay].uv = uvs[l.vert.index]
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if m: ob.data.materials.append(m)
    if sm: smooth(ob, ang)
    return ob

def alpha_mat(name, col, alpha, rough=.05, emit=None, es=1.0, tex=None, cull=False, metal=0.):
    m = mat(name, col, rough, metal, emit=emit)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Strength'].default_value = es
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    if hasattr(m, 'blend_method'):
        try: m.blend_method = 'BLEND'
        except Exception: pass
    m.use_backface_culling = cull
    if tex is not None:
        N = m.node_tree.nodes; L = m.node_tree.links
        t = N.new('ShaderNodeTexImage'); t.image = tex
        L.new(t.outputs['Color'], b.inputs['Base Color'])
        if emit: L.new(t.outputs['Color'], b.inputs['Emission Color'])
        L.new(t.outputs['Alpha'], b.inputs['Alpha'])    # 画像のアルファをそのままつなぐ（GLB が BLEND と見分ける）
    return m

def curve_pts(ctrl, n=5):
    """制御点を Catmull-Rom でなめらかにつなぐ"""
    P = [Vector(c) for c in ctrl]; P = [P[0]] + P + [P[-1]]; out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2]); return [tuple(p) for p in out]

def hose(name, ctrl, r, m, n=8):
    pts = curve_pts(ctrl, max(3, n // 2))
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (c[0], c[1], c[2], 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.active_object
    ob.data.materials.append(m)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def export_multi(name):
    """合わせずに（名前を残して）出す。半透明の物はゲームが名前で見分ける"""
    bpy.ops.object.select_all(action='DESELECT')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs: o.select_set(True)
    # 同じ材質の物は 1 つにまとめる（液体の前・うしろ・液面 `liq_*` は名前で分けるのでそのまま）
    groups = {}
    for o in objs:
        if o.name.startswith('liq') or len(o.data.materials) != 1: continue
        groups.setdefault(o.data.materials[0].name, []).append(o)
    for mn, g in groups.items():
        if len(g) < 2: continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in g: o.select_set(True)
        bpy.context.view_layer.objects.active = g[0]; bpy.ops.object.join(); bpy.context.active_object.name = mn
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_image_format='AUTO')
    tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    print(f'{name}: {tris} tris, {len(objs)} objs, {os.path.getsize(f"{OUT}/{name}.glb") // 1024} KB')

def shot(name, dist, target, az, el, lens=50, res=(640, 640)):
    preview(name, dist, target, az, el)

# ---------- 筒の壁（上のふちがぎざぎざでもよい） ----------
def wall_angles(hfun, step_ok=6., step_bad=(3., 7.)):
    """角度（度）の並び。割れた所は不ぞろいに細かく"""
    a = -180.; out = [a]
    while a < 180:
        bad = hfun(a) is not None and hfun(a)[1]
        a += random.uniform(*step_bad) if bad else step_ok
        out.append(min(a, 180.))
    out[-1] = 180.
    return out

def ring_wall(name, R1, R0, zb, hf, m, angs, uvH=None):
    """厚みのある筒の壁。R1 が外、R0 が内。hf(角度) = 上の高さ。uvH があれば UV（u＝角度、v＝高さ/uvH）をつける"""
    V = []; F = []; UV = []
    for a in angs:
        t = math.radians(a); c, s = math.cos(t), math.sin(t); h = hf(a)
        for R, z in ((R1, zb), (R1, h), (R0, zb), (R0, h)):
            V.append((R * c, R * s, z)); UV.append(((a + 180) / 360, (z - zb) / uvH if uvH else 0))
    for i in range(len(angs) - 1):
        o0, o1 = i * 4, (i + 1) * 4
        ob0, ot0, ib0, it0 = o0, o0 + 1, o0 + 2, o0 + 3
        ob1, ot1, ib1, it1 = o1, o1 + 1, o1 + 2, o1 + 3
        F += [(ob0, ob1, ot1, ot0), (ib1, ib0, it0, it1), (ot0, ot1, it1, it0), (ob1, ob0, ib0, ib1)]
    return build(name, V, F, m, UV if uvH else None, ang=50)

def film_wall(name, R, zb, hf, m, angs, uvH):
    V = []; F = []; UV = []
    for a in angs:
        t = math.radians(a); c, s = math.cos(t), math.sin(t); h = hf(a)
        for z in (zb, h): V.append((R * c, R * s, z)); UV.append(((a + 180) / 360, (z - zb) / uvH))
    for i in range(len(angs) - 1):
        F.append((i * 2, (i + 1) * 2, (i + 1) * 2 + 1, i * 2 + 1))
    return build(name, V, F, m, UV, recalc=False)

def blob(name, cx, cy, r, z, m, seed, n=30, stretch=(1., 1.), rot=0., amp=.35):
    """平らな不ぞろいな水たまり（扇形）"""
    V = [(cx, cy, z)]; F = []
    c0, s0 = math.cos(rot), math.sin(rot)
    for i in range(n):
        a = 2 * math.pi * i / n
        rr = r * (1 + amp * noise.noise(Vector((math.cos(a) * 1.3 + seed, math.sin(a) * 1.3, seed * .5))) + .12 * noise.noise(Vector((math.cos(a) * 5 + seed, math.sin(a) * 5, 3))))
        x, y = math.cos(a) * rr * stretch[0], math.sin(a) * rr * stretch[1]
        V.append((cx + x * c0 - y * s0, cy + x * s0 + y * c0, z))
    for i in range(n): F.append((0, 1 + i, 1 + (i + 1) % n))
    ob = build(name, V, F, m, sm=False, recalc=False)
    for p in ob.data.polygons: p.normal  # noqa
    # 上向きにそろえる
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    bm.to_mesh(ob.data); bm.free()
    return ob

def shard(name, pts2, z0, th, m, tilt=(0, 0), rot=0., loc=(0, 0)):
    """床のガラスの破片：多角形（外形）に厚み th をつけて、少し傾ける"""
    n = len(pts2); V = [(p[0], p[1], 0) for p in pts2] + [(p[0], p[1], th) for p in pts2]
    F = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    ob = build(name, V, F, m, sm=False)
    ob.rotation_euler = (tilt[0], tilt[1], rot); ob.location = (loc[0], loc[1], z0)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True)
    return ob

def rand_poly(rmin, rmax, k):
    n = k; out = []
    base = [random.uniform(0, 1) for _ in range(n)]; base.sort()
    for i, u in enumerate(base):
        a = 2 * math.pi * (i + random.uniform(-.25, .25)) / n
        r = random.uniform(rmin, rmax) * (1.6 if i % 3 == 0 else .55)    # 細長いとげのある形
        out.append((math.cos(a) * r, math.sin(a) * r))
    return out

# ---------- 画像 ----------
def font(sz):
    try: return ImageFont.load_default(size=sz)
    except TypeError: return ImageFont.load_default()

def gauge_img():
    N = 256; im = Image.new('RGB', (N, N), (214, 207, 184)); d = ImageDraw.Draw(im)
    d.ellipse((6, 6, N - 6, N - 6), outline=(40, 40, 40), width=5)
    cx = cy = N / 2
    for i in range(0, 11):
        a = math.radians(225 - i * 27)
        r0, r1 = 92, 108 if i % 5 == 0 else 100
        d.line((cx + math.cos(a) * r0, cy - math.sin(a) * r0, cx + math.cos(a) * r1, cy - math.sin(a) * r1), fill=(30, 30, 30), width=3 if i % 5 == 0 else 2)
    d.pieslice((28, 28, N - 28, N - 28), 225 + 27 * 7 - 360, 225 + 27 * 10 - 360 + 0, fill=None, outline=(170, 40, 30), width=6) if False else None
    for i in range(8, 11):
        a = math.radians(225 - i * 27); a2 = math.radians(225 - (i + 1) * 27)
        d.line((cx + math.cos(a) * 80, cy - math.sin(a) * 80, cx + math.cos(a2) * 80, cy - math.sin(a2) * 80), fill=(170, 40, 30), width=7)
    d.text((cx - 22, cy + 38), 'kPa', fill=(40, 40, 40), font=font(26))
    d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=(30, 30, 30))
    # ひびとよごれ
    rng = np.random.default_rng(3); a = np.asarray(im).astype(np.float32)
    a *= (1 - .25 * np.clip(rng.standard_normal((N, N)) * 0, 0, 1))[..., None]
    return Image.fromarray(np.uint8(a)).filter(ImageFilter.GaussianBlur(.6))

def plate_img():
    im = Image.new('RGB', (384, 128), (176, 170, 150)); d = ImageDraw.Draw(im)
    d.rectangle((3, 3, 380, 124), outline=(50, 46, 40), width=3)
    d.text((16, 10), 'CULTURE TANK  CT-03', fill=(40, 36, 30), font=font(30))
    d.text((16, 52), 'CAUTION  LIQUID LEVEL LOW', fill=(120, 30, 20), font=font(22))
    d.text((16, 86), 'DO NOT OPEN WHILE FILLED', fill=(50, 46, 40), font=font(20))
    return im

def film_img(hole_u, W=640, H=320):
    """割れた槽の内がわのガラスに残る緑の液のすじ・かわいた液のあと・ひび（アルファつき）。u＝角度（-180..180 → 0..1）、v＝高さ（下 → 上）。画像の上が v=1"""
    rng = np.random.default_rng(11); random.seed(12)
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    def X(u): return (u % 1.0) * W
    def Y(v): return (1 - v) * H
    # 液面（v≈.2）より上にすじ。割れた縁のあたりから流れ落ちる
    for k in range(190):
        near = random.random() < .6
        u = (hole_u + random.gauss(0, .13)) if near else random.random()
        v0 = random.uniform(.45, .98) if near else random.uniform(.3, .9)
        ln = random.uniform(.08, .5); w = random.uniform(1.2, 4)
        col = (random.randint(40, 90), random.randint(170, 235), random.randint(70, 120))
        al = random.randint(70, 190)
        x = X(u)
        for s in range(int(ln * H)):
            y = Y(v0) + s
            x += random.gauss(0, .25)
            ww = w * (1 - .35 * s / max(1, ln * H))
            d.line((x - ww / 2, y, x + ww / 2, y), fill=(*col, int(al * (1 - .5 * s / max(1, ln * H)))))
        d.ellipse((x - w * .8, Y(v0) + ln * H - w * .6, x + w * .8, Y(v0) + ln * H + w * 1.4), fill=(*col, min(255, al + 40)))
    # かわいた液の帯（液面のあとの輪）
    for k in range(5):
        v = random.uniform(.2, .4); y = Y(v); a = random.randint(40, 90)
        pts = [(x, y + 3 * math.sin(x / 40 + k) + random.gauss(0, 1.2)) for x in range(0, W, 8)]
        d.line(pts, fill=(60, 150, 80, a), width=random.randint(2, 5))
    arr = np.asarray(img).astype(np.float32)
    # 下の方ほど濃く、低周波のかわいたしみ
    yy = np.linspace(1, 0, H)[:, None]
    n = rng.standard_normal((H // 16, W // 16)); n = np.asarray(Image.fromarray(np.uint8(np.clip(n * 40 + 128, 0, 255))).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
    stain = np.clip((n - .55) * 3, 0, 1) * np.clip((.5 - yy) * 2.2 + .25, 0, 1)
    arr[..., 3] = np.maximum(arr[..., 3], stain * 130)
    arr[..., 0] = np.where(stain > 0, np.maximum(arr[..., 0], 50), arr[..., 0]); arr[..., 1] = np.where(stain > 0, np.maximum(arr[..., 1], 150), arr[..., 1]); arr[..., 2] = np.where(stain > 0, np.maximum(arr[..., 2], 70), arr[..., 2])
    img = Image.fromarray(np.uint8(np.clip(arr, 0, 255)), 'RGBA'); d = ImageDraw.Draw(img)
    # ひび：割れた所から枝わかれして走る
    def crack(x, y, ang, ln, depth):
        for s in range(int(ln)):
            ang += random.gauss(0, .08); nx, ny = x + math.cos(ang) * 2, y + math.sin(ang) * 2
            d.line((x, y, nx, ny), fill=(225, 240, 235, 170 if depth < 2 else 110), width=1)
            x, y = nx, ny
            if depth < 3 and random.random() < .018: crack(x, y, ang + random.choice((-1, 1)) * random.uniform(.4, 1.0), ln * random.uniform(.3, .6), depth + 1)
    for k in range(26):
        u = hole_u + random.choice((-1, 1)) * random.uniform(.07, .24); v = random.uniform(.45, 1.0)
        crack(X(u), Y(v), random.choice((math.pi / 2, -math.pi / 2)) + random.gauss(0, .5), random.uniform(40, 150), 0)
    return img

def hl_img(W=128, H=256):
    """ガラスに映る窓の細長い反射（たての帯。アルファがうすい）"""
    a = np.zeros((H, W, 4), np.float32); a[..., :3] = 1
    x = np.arange(W)[None, :] / W; y = np.arange(H)[:, None] / H
    for cx, w, k in ((.18, .035, .55), (.3, .012, .35), (.7, .02, .22)):
        a[..., 3] += k * np.exp(-((x - cx) / w) ** 2) * (.4 + .6 * np.sin(np.pi * y)) * (1 - .3 * y)
    a[..., 3] = np.clip(a[..., 3], 0, .7)
    return Image.fromarray(np.uint8(a * 255), 'RGBA')

def bubbles_img(W=128, H=512, seed=4):
    rng = random.Random(seed)
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    n = 60
    for i in range(n):
        v = rng.random(); y = H * (1 - v)
        r = 2 + 7 * v * rng.random() + rng.random() * 2          # 上ほど大きい
        x = W / 2 + rng.gauss(0, 7 + 14 * v)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(190, 255, 205, 34), outline=(215, 255, 225, 175), width=1)
        d.ellipse((x - r * .55, y - r * .6, x - r * .15, y - r * .2), fill=(255, 255, 255, 200))
    return img.filter(ImageFilter.GaussianBlur(.5))

def flesh_img(N=256, seed=9):
    rng = np.random.default_rng(seed)
    def fn(beta, sd):
        r = np.random.default_rng(sd); F = np.fft.fft2(r.standard_normal((N, N)))
        f = np.sqrt(np.fft.fftfreq(N)[:, None] ** 2 + np.fft.fftfreq(N)[None, :] ** 2); f[0, 0] = 1
        n = np.real(np.fft.ifft2(F / f ** beta)); return (n - n.mean()) / n.std()
    a, b, c = fn(1.6, seed), fn(1.0, seed + 1), fn(.4, seed + 2)
    base = np.array([.17, .10, .085])[None, None, :] * (1 + .22 * a[..., None]) + np.array([.05, .02, .02])[None, None, :] * np.clip(b, 0, 3)[..., None]
    veins = np.exp(-(np.abs(fn(2.0, seed + 3)) * 9) ** 2)    # 細い血管
    base += veins[..., None] * np.array([.12, .02, .03])[None, None, :]
    base += np.clip(c - 1.2, 0, 2)[..., None] * np.array([.08, .07, .05])[None, None, :]   # 淡い斑
    return np.clip(base, 0, 1) ** (1 / 2.2)

def uv_cube(ob, size=.5):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.cube_project(cube_size=size); bpy.ops.object.mode_set(mode='OBJECT')

def hexbolt(name, x, y, z, r, h, m, rot=(0, 0, 0)):
    return cyl(name, r, h, (x, y, z), m, rot=rot, seg=6, bevel=0)

# ======================================================================
#   割れた培養槽
# ======================================================================
def culture_tank_broken():
    reset(); random.seed(21)
    ST = mat('mat_tmp_steel', hexc('#6f7a7c'), .45, 1.)
    R1, R0 = .70, .665                  # ガラスの外・内の半径
    ZB, ZT = .30, 2.40                  # ガラスの下・上（台・ふたに入る）
    TC = -60.                           # 割れた方向（度。Blender。-90 が正面、+X が右）
    # ---- 鋼の部品（まとめて 1 つの材質に焼く） ----
    P = []
    P.append(cube('base', (1.7, 1.7, .16), (0, 0, .08), ST, .02))
    P.append(cube('kick', (1.78, 1.78, .035), (0, 0, .0175), ST, .008))
    P.append(cyl('plinth', .8, .14, (0, 0, .23), ST, seg=40, bevel=.012))
    P.append(cyl('plinth_r', .73, .018, (0, 0, .305), ST, seg=40, bevel=0))
    P.append(cyl('tplinth', .8, .10, (0, 0, 2.45), ST, seg=40, bevel=.012))
    P.append(cube('top', (1.7, 1.7, .22), (0, 0, 2.61), ST, .02))
    for i in range(14):                                   # 台の上のボルトの輪
        t = 2 * math.pi * i / 14
        P.append(hexbolt('bolt', .765 * math.cos(t), .765 * math.sin(t), .175, .027, .03, ST))
        P.append(hexbolt('bolt', .765 * math.cos(t + .2), .765 * math.sin(t + .2), 2.5 + .0, .027, .03, ST)) if False else None
        P.append(hexbolt('bolt', .76 * math.cos(t), .76 * math.sin(t), 2.735, .027, .03, ST))
    for sx in (-1, 1):                                    # 台の四すみの大きなボルト・タイロッド
        for sy in (-1, 1):
            P.append(hexbolt('bolt', sx * .77, sy * .77, .175, .04, .04, ST))
            P.append(tube('rod', (sx * .64, sy * .64, .16), (sx * .64, sy * .64, 2.5), .026, ST, 10))
            P.append(hexbolt('nut', sx * .64, sy * .64, .185, .05, .035, ST))
            P.append(hexbolt('nut', sx * .64, sy * .64, 2.525, .05, .035, ST))
            P.append(hexbolt('nut', sx * .64, sy * .64, 2.745, .05, .035, ST)) if False else None
    # 上ぶたの配管（天井まで。z=3.0 が天井）
    for (x, y, r) in ((-.35, .15, .06), (.28, .38, .05), (.42, -.2, .045)):
        P.append(tube('pipe', (x, y, 2.72), (x, y, 3.02), r, ST, 14))
        P.append(cyl('flange', r * 1.7, .028, (x, y, 2.74), ST, seg=14, bevel=0))
        P.append(cyl('flange', r * 1.7, .028, (x, y, 2.93), ST, seg=14, bevel=0))
        for k in range(4):
            t = math.pi / 2 * k + .4
            P.append(hexbolt('b', x + math.cos(t) * r * 1.35, y + math.sin(t) * r * 1.35, 2.756, .009, .02, ST))
    # 中央の太い配管（曲がって上へ）
    P.append(tube('elbow1', (0, -.1, 2.72), (0, -.1, 2.88), .07, ST, 14))
    P.append(tube('elbow2', (0, -.1, 2.88), (-.12, -.1, 2.88), .07, ST, 14))
    P.append(cyl('elbow_j', .085, .12, (-.04, -.1, 2.88), ST, rot=(0, math.pi / 2, 0), seg=14, bevel=0))
    P.append(tube('elbow3', (-.2, -.1, 2.88), (-.2, -.1, 3.02), .06, ST, 14))
    P.append(cyl('flange', .1, .03, (0, -.1, 2.74), ST, seg=16, bevel=0))
    # 台の前の排水管とバルブ
    P.append(tube('drain1', (-.38, -.78, .22), (-.38, -1.02, .22), .05, ST, 12))
    P.append(tube('drain2', (-.38, -1.02, .22), (-.38, -1.02, .06), .05, ST, 12))
    P.append(cyl('drain_fl', .075, .03, (-.38, -.8, .22), ST, rot=(math.pi / 2, 0, 0), seg=14, bevel=0))
    P.append(cyl('drain_fl2', .075, .03, (-.38, -.94, .22), ST, rot=(math.pi / 2, 0, 0), seg=14, bevel=0))
    P.append(cube('valve_body', (.12, .1, .11), (-.38, -.87, .22), ST, .012))
    P.append(tube('valve_stem', (-.38, -.87, .27), (-.38, -.87, .37), .014, ST, 8))
    # ゲージの台座
    P.append(cyl('gauge_body', .105, .06, (.4, -.88, .095), ST, rot=(math.pi / 2, 0, 0), seg=24, bevel=.006))
    P.append(tube('gauge_pipe', (.4, -.85, .045), (.55, -.85, .045), .015, ST, 8))
    # 横の配管（右がわ）
    P.append(tube('side1', (.8, .2, .22), (1.0, .2, .22), .055, ST, 12))
    P.append(tube('side2', (1.0, .2, .22), (1.0, .2, .06), .055, ST, 12))
    P.append(cyl('side_fl', .08, .03, (.84, .2, .22), ST, rot=(0, math.pi / 2, 0), seg=14, bevel=0))
    # 上ふたのうしろの配電盤（箱）
    P.append(cube('jb', (.3, .12, .2), (-.35, .72, 2.84), ST, .01))
    # 上ぶたに垂れ下がる受け皿の縁・つり金具
    for k in range(3):
        t = math.radians(150 + k * 40)
        P.append(cube('lug', (.1, .05, .16), (.82 * math.cos(t), .82 * math.sin(t), 2.62), ST, .008))
    joinw(P, 'mat_tank_steel', hexc('#667174'), 512, k=1.2, hmax=3.0, less=.15, grime=('#16241a', '#4a5a40'))
    jpegify(bpy.data.materials['mat_tank_steel_baked'])

    # ---- 小物の材質 ----
    dark = mat('mat_tk_dark', hexc('#0e1011'), .45, .2)
    rubber = mat('mat_tk_rubber', hexc('#121413'), .55, 0.)
    gasket = mat('mat_tk_gasket', hexc('#171a18'), .6, 0.)
    wheel_m = mat('mat_tk_wheel', hexc('#7d1a14'), .5, .3)
    brass = mat('mat_tk_brass', hexc('#9a7a38'), .4, 1.)
    gimg = to_img('tank_gauge', gauge_img(), 'JPEG')
    gm = mat('mat_tk_gauge', (1, 1, 1), .35)
    t = gm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = gimg; gm.node_tree.links.new(t.outputs['Color'], gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    pimg = to_img('tank_plate', plate_img(), 'JPEG')
    pm = mat('mat_tk_plate', (1, 1, 1), .5, .2)
    t = pm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = pimg; pm.node_tree.links.new(t.outputs['Color'], pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    lamps = [lampmat('mat_tk_lg', '#3aff7a', .0), lampmat('mat_tk_la', '#ffb020', .0), lampmat('mat_tk_lr', '#ff3a22', .9)]
    # ゲージ（文字盤は板に貼る）。針は 0 のあたりを指して止まっている
    bpy.ops.mesh.primitive_plane_add(size=1, location=(.4, -.9135, .095), rotation=(math.pi / 2, 0, 0))
    gf = bpy.context.active_object; gf.name = 'gauge_face'; gf.scale = (.19, .19, 1); bpy.ops.object.transform_apply(scale=True); gf.data.materials.append(gm)
    # 板のおもて（x の向きをそろえる）
    gf.rotation_euler = (math.pi / 2, 0, 0)
    cube('needle', (.007, .004, .075), (.4 - .018, -.918, .095 + .0), dark, .0, rot=(0, math.radians(-62), 0))
    cyl('gauge_ring', .108, .012, (.4, -.907, .095), brass, rot=(math.pi / 2, 0, 0), seg=28, bevel=0)
    # 制御箱（前の左）
    cube('cbox', (.34, .07, .15), (-.0, -.885, .09), dark, .008)
    for i in range(3): cyl('lamp', .014, .01, (-.1 + i * .1, -.925, .12), lamps[i], rot=(math.pi / 2, 0, 0), seg=12, bevel=0)
    cube('cplate', (.3, .004, .045), (-.0, -.925, .06), pm, .0)
    # 手まわしバルブ（赤）
    torus('wheel', .06, .011, (-.38, -.87, .385), wheel_m, rot=(0, 0, 0))
    for k in range(4):
        t = math.pi / 4 + k * math.pi / 2
        tube('spoke', (-.38, -.87, .385), (-.38 + math.cos(t) * .055, -.87 + math.sin(t) * .055, .385), .006, wheel_m, 6)
    # ガスケット（ガラスの上下）
    torus('gasket', .685, .026, (0, 0, ZB + .01), gasket)
    torus('gasket', .685, .026, (0, 0, ZT - .01), gasket)
    # ケーブル：制御箱 → 床をはって左へ、上ぶたのうしろから垂れ下がるケーブル
    hose('cable', [(-.1, -.92, .1), (-.15, -1.05, .02), (-.5, -1.25, .012), (-.9, -1.1, .012), (-1.25, -.7, .012), (-1.3, -.2, .012)], .014, rubber, 6)
    hose('cable', [(.1, -.92, .1), (.18, -1.1, .014), (.6, -1.35, .012), (1.0, -1.2, .012)], .012, rubber, 6)
    hose('cable_top', [(-.1, .55, 2.6), (-.1, .9, 2.4), (-.25, 1.05, 1.5), (-.4, 1.1, .5), (-.3, 1.25, .02), (.1, 1.4, .012), (.5, 1.2, .012)], .018, rubber, 7)
    hose('cable_top', [(-.28, .72, 2.74), (-.4, .95, 2.2), (-.7, 1.0, 1.2), (-.85, .96, .3), (-1.0, .8, .012)], .012, rubber, 7)
    # 上ぶたから天井へ：太いホース（じゃばら）2 本
    hose('hose', [(.3, -.3, 2.72), (.45, -.45, 2.95), (.7, -.4, 3.04)], .05, rubber, 8)
    hose('hose', [(-.5, -.3, 2.72), (-.7, -.3, 2.85), (-.8, -.1, 3.04)], .05, rubber, 8)
    # 槽の中にぶらさがる空のチューブ（先は切れて開いている）
    hose('feed', [(.12, .1, 2.42), (.12, .12, 2.0), (.2, .0, 1.5), (.28, -.1, 1.1), (.3, -.12, .86)], .028, rubber, 10)
    cyl('feed_end', .03, .035, (.3, -.12, .86), dark, rot=(.2, 0, 0), seg=12, bevel=0)
    hose('probe', [(-.2, .15, 2.42), (-.22, .2, 2.1), (-.25, .3, 1.6), (-.2, .35, 1.3)], .014, rubber, 8)
    cyl('probe_tip', .02, .12, (-.2, .35, 1.24), brass, seg=12, bevel=.002)
    # ---- ガラス ----
    HOLE_W = 78.                                             # 割れた穴の半分の角度
    teeth = {}
    rr = random.Random(5)
    def H(a):
        d = abs((a - TC + 180) % 360 - 180)
        if d >= HOLE_W + 40: return ZT + .02
        key = round(a * 4) / 4
        if key not in teeth: teeth[key] = rr.random()
        if d < HOLE_W: base = .78 + .12 * math.sin(a * .21) + .2 * teeth.setdefault(('b', int(a / 11)), rr.random())
        else: base = .78 + (ZT - .78) * ((d - HOLE_W) / 40) ** 1.1
        spike = (teeth[key] ** 1.6) * (.5 if d < HOLE_W else .55 + .4 * (d - HOLE_W) / 40)
        return min(ZT + .02, base + spike)
    def hinfo(a):
        d = abs((a - TC + 180) % 360 - 180)
        return (H(a), d < HOLE_W + 40)
    angs = wall_angles(hinfo)
    glass_m = alpha_mat('mat_glass', hexc('#bfe3d4'), .24, .03)
    ring_wall('glass', R1, R0, ZB - .01, H, glass_m, angs, uvH=ZT - ZB)
    # 内がわの緑のすじ・ひび（画像）
    film_m = alpha_mat('mat_film', hexc('#4fb86a'), 1.0, .3, emit=hexc('#2fbf55'), es=.35, tex=to_img('tank_film', film_img((TC + 180) / 360), 'PNG'))
    film_wall('film', R0 - .003, ZB, lambda a: H(a) - .015, film_m, angs, ZT - ZB)
    # 上ふたからぶらさがるガラスの破片（ぎざぎざ）
    random.seed(8)
    for k in range(12):
        a0 = TC + random.uniform(-HOLE_W - 6, HOLE_W + 6) if False else TC + (k - 5.5) * (2 * (HOLE_W - 12) / 11) + random.uniform(-3, 3)
        wdt = random.uniform(5, 9); ln = random.uniform(.12, .5) * (1 - .3 * abs(k - 5.5) / 5.5)
        if abs((a0 - TC)) < 20: ln *= 1.2
        z0 = ZT + .015; zl = z0 - ln - .05
        aa, bb, mm = a0 - wdt / 2, a0 + wdt / 2, a0 + random.uniform(-.3, .3) * wdt
        V = []
        for R in (R1, R0):
            for (a, z) in ((aa, z0), (bb, z0), (mm, zl)):
                t = math.radians(a); V.append((R * math.cos(t), R * math.sin(t), z))
        F = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
        build('glass_shard', V, F, glass_m, sm=False)
    # ---- 液体（水位がさがった） ----
    LV = .60
    liq_m = alpha_mat('mat_liquid', hexc('#2fd060'), .55, .08, emit=hexc('#22c050'), es=.9, cull=True)
    for flip, nm in ((False, 'liq_back'), (True, 'liq_front')):
        V = []; F = []; n = 56
        for i in range(n + 1):
            t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t); r = R0 - .008
            V += [(r * c, r * s, ZB + .005), (r * c, r * s, LV)]
        for i in range(n):
            q = (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1)
            F.append(q if flip else q[::-1])
        build(nm if flip else 'liq_back', V, F, liq_m, recalc=False)
    # 液面（波うつ）
    V = [(0, 0, LV)]; F = []; n = 40; rings = 4
    for j in range(1, rings + 1):
        for i in range(n):
            t = 2 * math.pi * i / n; r = (R0 - .008) * j / rings
            V.append((r * math.cos(t), r * math.sin(t), LV + .006 * noise.noise(Vector((r * 4 * math.cos(t), r * 4 * math.sin(t), 2))) + (.012 * (j / rings) ** 6)))
    for i in range(n): F.append((0, 1 + i, 1 + (i + 1) % n))
    for j in range(1, rings):
        for i in range(n):
            a, b = 1 + (j - 1) * n + i, 1 + (j - 1) * n + (i + 1) % n
            F.append((a, b, b + n, a + n))
    surf = build('liq_surface', V, F, liq_m, recalc=False)
    bm = bmesh.new(); bm.from_mesh(surf.data)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    bm.to_mesh(surf.data); bm.free()
    # 底にたまったどろ（暗い緑）
    sl = mat('mat_tk_sludge', hexc('#16301c'), .35)
    ob = lump('sludge', (.0, 0, ZB + .02), .56, 1.0, 1.0, .12, 31, .22, 4); ob.data.materials.append(sl)
    # ---- 床：こぼれた緑の液と、ガラスの破片 ----
    spill_m = alpha_mat('mat_spill', hexc('#2fd060'), .62, .05, emit=hexc('#22c050'), es=.6)
    cx, cy = math.cos(math.radians(TC)), math.sin(math.radians(TC))
    blob('spill', cx * 1.05, cy * 1.05, .62, .007, spill_m, 3, stretch=(1.35, .9), rot=math.radians(TC) + 1.57, amp=.3)
    blob('spill', cx * 1.5 + .3, cy * 1.5 + .15, .3, .0075, spill_m, 7, stretch=(1.3, .9), rot=.4)
    blob('spill', -.38, -1.2, .28, .0072, spill_m, 12, stretch=(.7, 1.5), rot=.1)
    blob('spill', .1, -1.4, .18, .0074, spill_m, 14, stretch=(1.2, .8), rot=.9)
    blob('spill', 1.35, -.2, .22, .0073, spill_m, 18, stretch=(1.2, .8), rot=.5)
    blob('spill', .85, -1.55, .15, .0076, spill_m, 21)
    for k in range(10):
        a = math.radians(TC + random.uniform(-60, 60)); r = random.uniform(1.0, 1.9)
        blob('drop', math.cos(a) * r, math.sin(a) * r, random.uniform(.025, .07), .0078, spill_m, 40 + k, n=14)
    # 上の板の下の水（上から垂れた）
    blob('spill', 1.05, .25, .15, .0077, spill_m, 25, stretch=(.8, 1.2))
    shard_m = alpha_mat('mat_glass_shard', hexc('#d4efe4'), .38, .02)
    random.seed(77)
    for k in range(34):
        a = math.radians(TC + random.gauss(0, 38)); r = random.uniform(.9, 1.9) if random.random() < .8 else random.uniform(.85, 1.2)
        sz = random.uniform(.025, .1) if k > 4 else random.uniform(.13, .22)
        poly = rand_poly(sz * .6, sz, random.choice((3, 4, 4, 5)))
        shard('floor_shard', poly, .0, .004, shard_m, tilt=(random.gauss(0, .08), random.gauss(0, .08)), rot=random.uniform(0, 6.28), loc=(math.cos(a) * r, math.sin(a) * r))
    for k in range(4):     # 台のふちにもたれかかった大きめの破片
        a = math.radians(TC + random.uniform(-40, 40)); r = 1.0
        poly = [(-.07, 0), (.07, 0), (.045, .26), (-.01, .34)]
        ob = shard('lean_shard', poly, .0, .006, shard_m, tilt=(math.radians(random.uniform(55, 70)), 0), rot=random.uniform(0, 6.28), loc=(math.cos(a) * r, math.sin(a) * r))
    bpy.context.view_layer.update()
    export_multi('culture_tank_broken')
    shot('tank', 5.2, (0, 0, 1.35), -40, 10)
    shot('tank_close', 3.0, (cx * .6, cy * .6, .9), -75, 14)

# ======================================================================
#   標本槽のガラス・液体・標本
# ======================================================================
def specimen_jar():
    reset(); random.seed(33)
    R1, R0 = .36, .345
    ZB, ZT = .26, 2.03
    LV = 1.80                                              # 液面
    # ガラスの筒
    angs = [-180 + i * 7.5 for i in range(49)]
    glass_m = alpha_mat('mat_glass', hexc('#cfe8e0'), .16, .02)
    ring_wall('glass', R1, R0, ZB, lambda a: ZT, glass_m, angs, uvH=ZT - ZB)
    # 液体（前の面・うしろの面）と液面
    liq_m = alpha_mat('mat_liq_body', hexc('#2fd060'), .26, .1, emit=hexc('#1fbf4c'), es=.45, cull=True)
    for flip, nm in ((False, 'liq_back'), (True, 'liq_front')):
        V = []; F = []; n = 40
        for i in range(n + 1):
            t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t); r = R0 - .004
            V += [(r * c, r * s, ZB + .01), (r * c, r * s, LV)]
        for i in range(n):
            q = (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1)
            F.append(q if flip else q[::-1])
        build(nm, V, F, liq_m, recalc=False)
    # 液面：まん中がへこんでふちがガラスをはいあがる（メニスカス）
    sm_ = alpha_mat('mat_liq_surface', hexc('#7dffa0'), .55, .02, emit=hexc('#4fdc7a'), es=1.0)
    V = [(0, 0, LV - .002)]; F = []; n = 40; rings = 6
    for j in range(1, rings + 1):
        for i in range(n):
            t = 2 * math.pi * i / n; r = (R0 - .004) * j / rings; q = j / rings
            V.append((r * math.cos(t), r * math.sin(t), LV - .002 + .03 * q ** 8))
    for i in range(n): F.append((0, 1 + i, 1 + (i + 1) % n))
    for j in range(1, rings):
        for i in range(n):
            a, b = 1 + (j - 1) * n + i, 1 + (j - 1) * n + (i + 1) % n
            F.append((a, b, b + n, a + n))
    surf = build('liq_surface', V, F, sm_, recalc=False)
    bm = bmesh.new(); bm.from_mesh(surf.data)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    bm.to_mesh(surf.data); bm.free()
    # 液面の線（ガラスの内がわにそった、うすい白緑の帯）
    V = []; F = []; n = 40
    for i in range(n + 1):
        t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t); r = R0 - .0015
        V += [(r * c, r * s, LV - .006), (r * c, r * s, LV + .03)]
    for i in range(n): F.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
    lm = alpha_mat('mat_liq_line', hexc('#b8ffd0'), .5, .1, emit=hexc('#8affb0'), es=.8)
    build('liq_line', V, F, lm, recalc=True)
    # ---- 泡の柱 ----
    bimg = to_img('jar_bubbles', bubbles_img(), 'PNG')
    bm_ = alpha_mat('mat_bubbles', hexc('#ffffff'), 1.0, .2, tex=bimg)
    for k, (cx, cy, rot, wd) in enumerate(((-.2, .13, .3, .17), (-.2, .13, 1.4, .17), (.2, .2, -.5, .12), (.2, .2, .6, .12), (-.02, -.22, .9, .1))):
        z0, z1 = ZB + .06, LV - .02
        if k == 4: z1 = LV - .5
        V = [(-wd, 0, z0), (wd, 0, z0), (wd, 0, z1), (-wd, 0, z1)]
        c, s = math.cos(rot), math.sin(rot)
        V = [(cx + x * c - y * s, cy + x * s + y * c, z) for (x, y, z) in V]
        build('bubbles', V, [(0, 1, 2, 3)], bm_, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], sm=False, recalc=False)
    # エアストーン（底の泡の出どころ）
    steel = mat('mat_jar_dark', hexc('#1a1d1c'), .5, .4)
    cyl('airstone', .035, .03, (-.2, .13, ZB + .015), steel, seg=12, bevel=0)
    tube('airtube', (-.2, .13, ZB + .03), (-.2, .13, ZB + .1), .006, steel, 6)
    # ---- 標本：何かわからない黒っぽいかたまり ----
    fimg = to_img('jar_flesh', flesh_img(), 'JPEG', q=78)
    fm = mat('mat_specimen', (1, 1, 1), .38)
    t = fm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = fimg
    fm.node_tree.links.new(t.outputs['Color'], fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    pale = mat('mat_specimen_pale', hexc('#6a5a50'), .45)
    parts = []
    parts.append(lump('body', (.0, .0, 1.18), .17, 1.0, .85, 1.55, 4, .5, 3))
    parts.append(lump('body2', (.05, -.02, .88), .15, .9, .8, 1.1, 8, .5, 3))
    parts.append(lump('lobe', (-.06, .07, 1.5), .09, .7, .8, 1.5, 12, .6, 3))
    parts.append(lump('lobe', (.0, .1, .72), .09, 1.0, 1.0, 1.0, 17, .6, 3))
    for i, (x, y, z, r) in enumerate([(.13, .06, 1.1, .045), (-.12, -.08, 1.02, .05), (.08, .13, 1.3, .035), (-.06, -.13, 1.28, .04), (.15, -.06, .85, .03), (-.1, .02, .78, .04)]):
        parts.append(lump('g', (x, y, z), r, 1, 1, 1, 20 + i, .5, 3))
    for o in parts: o.data.materials.append(fm)
    # つり下げる管（上のふたから）と、からだから出る管
    parts.append(hose('cord', [(0, 0, ZT + .02), (.01, .01, 1.9), (-.015, -.01, 1.72), (.0, .0, 1.5)], .014, fm, 6))
    parts.append(hose('cord', [(.05, .02, ZT + .02), (.08, .05, 1.92), (.09, .03, 1.7), (.06, 0, 1.52)], .01, fm, 6))
    parts.append(hose('limb', [(.1, .04, 1.2), (.2, .06, 1.12), (.26, .0, .98), (.22, -.06, .84)], .022, fm, 8))
    parts.append(hose('limb', [(-.12, -.02, 1.4), (-.22, -.05, 1.5), (-.27, .0, 1.66), (-.24, .06, 1.78)], .016, fm, 8))
    parts.append(hose('limb', [(-.08, -.05, 1.0), (-.16, -.12, .92), (-.2, -.1, .78), (-.14, -.06, .66)], .019, fm, 8))
    for k in range(7):    # 細い繊維
        a = k * .9; zz = random.uniform(.8, 1.6)
        parts.append(hose('fiber', [(math.cos(a) * .12, math.sin(a) * .12, zz), (math.cos(a) * .19, math.sin(a) * .19, zz + random.uniform(-.1, .1)), (math.cos(a) * .24, math.sin(a) * .24, zz + random.uniform(.05, .25)), (math.cos(a + .3) * .27, math.sin(a + .3) * .27, zz + random.uniform(.2, .4))], .005, fm, 6))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    sp = bpy.context.active_object; sp.name = 'specimen'
    uv_cube(sp, .45)
    for p in sp.data.polygons: p.use_smooth = True
    export_multi('specimen_jar')
    # 確認：台座と並べて
    tf = os.environ.get('FRAME')
    if tf:
        bpy.ops.import_scene.gltf(filepath=tf)
    shot('jar', 4.6, (0, 0, 1.2), -30, 8)
    shot('jar_close', 1.8, (0, 0, 1.4), -20, 6)

if __name__ == '__main__':
    o = os.environ.get('ONLY')
    for n, f in [('culture_tank_broken', culture_tank_broken), ('specimen_jar', specimen_jar)]:
        if not o or o == n: f()

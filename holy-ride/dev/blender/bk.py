"""建物を作るときの共通の道具（材質・箱・管・雪・絵の貼り付け・焼きこみ）。exit.py と drivein.py が使う。
光と影は Cycles で絵に焼きこみ、ゲームでは光の計算をしない（unlit）。だから、光が物を通り抜けることが無い"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = random.Random(5); MAT = {}; parts = []; signs = []


def start(samples, bounces=5):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.max_bounces = bounces; s.cycles.sample_clamp_indirect = 3; return s


def mat(n, c, rough=.8, em=0, var=.10, scale=3., metal=0, streak=0, grime=0, speck=0, bump=0):
    """var＝大きな色むら、streak＝雨だれの縦すじ、grime＝すみの汚れ（AO）、speck＝細かなざらつき、bump＝でこぼこ"""
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; L = t.links.new; N = t.nodes.new
    if em: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = em
    geo = N('ShaderNodeNewGeometry'); fac = None
    def noi(s, st=(1, 1, 1), d=6):
        a = N('ShaderNodeMapping'); a.inputs['Scale'].default_value = st; q = N('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = s; q.inputs['Detail'].default_value = d; L(geo.outputs['Position'], a.inputs[0]); L(a.outputs[0], q.inputs['Vector']); return q.outputs['Fac']
    def rng(v, a, b_, lo, hi):
        q = N('ShaderNodeMapRange'); L(v, q.inputs[0]); [setattr(q.inputs[i + 1], 'default_value', k) for i, k in enumerate((a, b_, lo, hi))]; return q.outputs[0]
    def mul(a, b_):
        if a is None: return b_
        q = N('ShaderNodeMath'); q.operation = 'MULTIPLY'; L(a, q.inputs[0]); L(b_, q.inputs[1]); return q.outputs[0]
    if var: fac = mul(fac, rng(noi(scale), .3, .7, 1 - var * 2, 1 + var))
    if streak: fac = mul(fac, rng(noi(2.2, (1.6, 1.6, .10), 8), .42, .70, 1.0, 1 - streak)); fac = mul(fac, rng(noi(9, (1, 1, .05), 4), .5, .75, 1.0, 1 - streak * .6))
    if speck: fac = mul(fac, rng(noi(60, d=3), .3, .7, 1 - speck, 1 + speck))
    if grime: ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .5; ao.samples = 8; fac = mul(fac, rng(ao.outputs['AO'], .25, .95, 1 - grime, 1))
    if fac is None: b.inputs['Base Color'].default_value = (*c, 1)
    else: x = N('ShaderNodeVectorMath'); x.operation = 'SCALE'; x.inputs[0].default_value = c; L(fac, x.inputs['Scale']); L(x.outputs[0], b.inputs['Base Color'])
    if bump: q = N('ShaderNodeBump'); q.inputs['Strength'].default_value = bump; q.inputs['Distance'].default_value = .02; L(noi(14), q.inputs['Height']); L(q.outputs[0], b.inputs['Normal'])
    MAT[n] = m; return m


def put(bm, m, grp=None, name='o', smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(MAT[m] if isinstance(m, str) else m); (parts if grp is None else grp).append(o)
    if smooth: [setattr(p, 'use_smooth', True) for p in me.polygons]
    return o


def box(x, y, z, sx, sy, sz, m, bev=.02, rz=0, rx=0, ry=0, seg=1, base=True, P=None, grp=None):
    """base=True なら z は下の面の高さ。P＝親の行列"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(sx, sy, sz) * .45), segments=seg, profile=.6, affect='EDGES')
    M = Matrix.Translation((x, y, z + (sz / 2 if base else 0))) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y'); bm.transform((P or Matrix()) @ M); return put(bm, m, grp)


def cyl(a, b, r, m, n=10, r2=None, P=None, grp=None, smooth=False):
    a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bm.transform((P or Matrix()) @ Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return put(bm, m, grp, smooth=smooth)


def pipe(ps, r, m, n=8, **k):
    for a, b in zip(ps, ps[1:]): cyl(a, b, r, m, n, **k)


def drift(x, y, sx, sy, h, seed, m='snow', cut=None, grp=None):
    """吹きだまり。cut(v) が真の点は消す（壁の中に入る所など）"""
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=26, y_segments=20, size=1)
    for v in bm.verts:
        d = math.hypot(v.co.x, v.co.y); k = max(0, 1 - d * d); k = k * k * (3 - 2 * k) * .55 + k * .45; q = Vector((v.co.x * sx, v.co.y * sy, seed)); z = h * k * (1 + .35 * noise.noise(q * .9) + .10 * noise.noise(q * 4)); v.co = Vector((x + v.co.x * sx, y + v.co.y * sy, z - .05))
    if cut: bmesh.ops.delete(bm, geom=[v for v in bm.verts if cut(v.co)], context='VERTS')
    return put(bm, m, grp, smooth=True)


def icicles(x0, x1, y, z, n, lo=.06, hi=.38, m='ice'):
    x = x0
    while x < x1:
        x += (x1 - x0) / n * R.uniform(.3, 1.8); l = lo + (hi - lo) * R.random() ** 2.4
        if x < x1: cyl((x, y + R.uniform(-.02, .02), z + .02), (x, y, z - l), .012 + l * .045, m, 6, .002)


class Atlas:
    """看板の絵を 1 枚にまとめる"""
    def __init__(s, size, font): s.n = size; s.im = Image.new('RGB', (size, size), (8, 8, 10)); s.c = [0, 0, 0]; s.font = font
    def add(s, w, h, f):
        if s.c[0] + w > s.n: s.c = [0, s.c[1] + s.c[2] + 4, 0]
        im = Image.new('RGB', (w, h)); im = f(ImageDraw.Draw(im), w, h, im) or im; x, y = s.c[:2]; assert y + h <= s.n, 'atlas'; s.im.paste(im, (x, y)); s.c[0] += w + 4; s.c[2] = max(s.c[2], h); return ((x + 1) / s.n, 1 - (y + h - 1) / s.n, (x + w - 1) / s.n, 1 - (y + 1) / s.n)
    def text(s, d, cx, cy, t, size, fill, **k): d.text((cx, cy), t, font=ImageFont.truetype(s.font, size), fill=fill, anchor='mm', **k)


def panel(uv, x, y, z, w, h, m, rz=0, P=None, grp=None):
    """絵を貼る面。rz=0 で -Y を向く。z は下のふち"""
    M = (P or Matrix()) @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z'); me = bpy.data.meshes.new('s'); me.from_pydata([M @ Vector(p) for p in ((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h))], [], [(0, 1, 2, 3)]); l = me.uv_layers.new(name='ART')
    for i, q in enumerate(((uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3]))): l.data[i].uv = q
    o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(m); (signs if grp is None else grp).append(o); return o


def artmat(png, em=0, uv='ART', name='art'):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(png); u = t.nodes.new('ShaderNodeUVMap'); u.uv_map = uv; t.links.new(u.outputs[0], i.inputs[0]); b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .5; t.links.new(i.outputs[0], b.inputs['Base Color'])
    if em: t.links.new(i.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = em
    return m


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = name; return o


def cull(o, cams):
    """どのカメラの場所からも裏向きになる面（壁の裏・見えない屋根の上など）を捨てる。絵の割りつけを、見える面に使うため"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); C = [Vector(c) for c in cams]; n = len(bm.faces); bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(f.normal.dot(c - f.calc_center_median()) < -.01 for c in C)], context='FACES'); print(o.name, 'cull', n, '->', len(bm.faces)); bm.to_mesh(o.data); bm.free()


def unwrap(o, margin=.0008):
    """焼きこむ絵の割りつけ（UV）。看板の絵の割りつけ（ART）は残す"""
    l = o.data.uv_layers.new(name='UV'); o.data.uv_layers.active = l; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=margin, area_weight=0.); bpy.ops.object.mode_set(mode='OBJECT'); print(o.name, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons))


def sun(d, e, c, ang=.03):
    a = bpy.data.lights.new('sun', 'SUN'); a.energy = e; a.angle = ang; a.color = c; o = bpy.data.objects.new('sun', a); o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o


def area(p, c, e, s, d=(0, 0, -1), sy=None):
    a = bpy.data.lights.new('a', 'AREA'); a.energy = e; a.color = c; a.size = s
    if sy: a.shape = 'RECTANGLE'; a.size_y = sy
    o = bpy.data.objects.new('a', a); o.location = p; o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o


def world(c, e): w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*c, 1); b.inputs[1].default_value = e


def look(path, loc, at, lens=28, samples=24, size=(1280, 720)):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; c.lens = lens; o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); s.render.resolution_x, s.render.resolution_y = size; n = s.cycles.samples; s.cycles.samples = samples; s.cycles.use_denoising = True; s.view_settings.view_transform = 'Standard'; s.render.filepath = path; bpy.ops.render.render(write_still=True); s.cycles.samples = n


def bake(o, path, size, scale=.62, kind='COMBINED'):
    im = bpy.data.images.new('bake', size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m in {x for x in o.data.materials}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; [setattr(q, 'select', q == n) for q in m.node_tree.nodes]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['UV']; bpy.context.scene.cycles.use_denoising = True; bpy.ops.object.bake(type=kind, margin=6, use_clear=True)
    a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size, size, 4)[::-1, :, :3] * scale; a = np.where(a > .7, .7 + .3 * (1 - np.exp(-(a - .7) / .3)), a); a = np.where(a <= .0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-6), 1 / 2.4) - .055); p = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')).filter(ImageFilter.MedianFilter(3)); p.save(path); return path


def finish(o, png):
    """焼いた絵だけの材質にする"""
    for n in [l.name for l in o.data.uv_layers if l.name != 'UV']: o.data.uv_layers.remove(o.data.uv_layers[n])
    m = artmat(png, uv='UV', name=o.name); o.data.materials.clear(); o.data.materials.append(m); [setattr(p, 'material_index', 0) for p in o.data.polygons]


def export(objs, path, q=86):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_image_format='JPEG', export_jpeg_quality=q, export_animations=False, export_normals=False, export_yup=True); print('OK', path, os.path.getsize(path) // 1024, 'KB')

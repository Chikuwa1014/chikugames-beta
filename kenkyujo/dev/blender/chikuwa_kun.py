"""ちくわ君（敵）のモデルを Web 用に軽くする（β0.14.0）。
開発者が Meshy で作った GLB（約 25MB・41 万三角形・画像 3 枚）を、三角形を減らし、画像を 1024 の JPEG にして書き出す。
使い方：/tmp/bl/bvenv/bin/python dev/blender/chikuwa_kun.py <元の GLB> <出力フォルダ> [三角形の目標=30000] [画像の大きさ=1024]
出力：<出力フォルダ>/chikuwa_kun.glb と、確認の絵 view_<向き>.png（正面＝glTF の +Z）"""
import bpy, sys, math, os
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
SRC, OUT = a[0], a[1]; TARGET = int(a[2]) if len(a) > 2 else 30000; RES = int(a[3]) if len(a) > 3 else 1024
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = min(1, TARGET / tris); bpy.ops.object.modifier_apply(modifier='dec')
# 足もとを原点に（Blender の Z が上）
zmin = min((ob.matrix_world @ v.co).z for v in ob.data.vertices)
for v in ob.data.vertices: v.co.z -= zmin
for im in bpy.data.images:
    if im.size[0] > RES: im.scale(RES, RES)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/chikuwa_kun.glb', export_format='GLB', use_selection=True, export_apply=True,
                          export_yup=True, export_image_format='JPEG', export_jpeg_quality=82)
t2 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
print('tris', tris, '->', t2, 'dim', tuple(round(x, 3) for x in ob.dimensions))
# 確認の絵（正面＝Blender の -Y）
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.device = 'CPU'
sc.render.resolution_x = sc.render.resolution_y = 512
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .37, .4, 1)
for ang, e in ((0, 3), (2.2, 1.5), (-2.2, 1.2)):
    l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'SUN')); l.data.energy = e; l.rotation_euler = (math.radians(50), 0, ang); sc.collection.objects.link(l)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
h = ob.dimensions.z
for name, az in (('front', 0), ('right', 90), ('back', 180), ('left', 270)):
    r = math.radians(az); d = h * 1.9
    cam.location = (math.sin(r) * d, -math.cos(r) * d, h * .55); cam.rotation_euler = (math.radians(90), 0, r)
    sc.render.filepath = f'{OUT}/view_{name}.png'; bpy.ops.render.render(write_still=True)

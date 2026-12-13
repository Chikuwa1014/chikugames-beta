# 冷凍ポッド（pod_full.glb の器）に、開発者の Meshy 製「凍った研究員」を入れる → pod_frozen.glb
import bpy, bmesh, sys, os, numpy as np
from PIL import Image, ImageFilter
POD, MESHY, OUT = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
CORPSE = {'mat_shoe','mat_pants','mat_coat','mat_seam','mat_pocket','mat_skin','mat_hair','mat_face_ln'}
bpy.ops.import_scene.gltf(filepath=POD)
for ob in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    bm = bmesh.new(); bm.from_mesh(ob.data)
    idx = {i for i, m in enumerate(ob.data.materials) if m and m.name.split('.')[0] in CORPSE}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in idx], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(ob.data); bm.free()
pod_objs = set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=MESHY)
new = [o for o in bpy.context.scene.objects if o not in pod_objs]
meshes = [o for o in new if o.type == 'MESH']
r = meshes[0]
bpy.context.view_layer.objects.active = r
for o in new: o.select_set(o is r)
# 親を外して変形を確定
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in new:
    if o is not r: bpy.data.objects.remove(o)
print('faces before', len(r.data.polygons))
d = r.modifiers.new('dec', 'DECIMATE'); d.ratio = 16000 / len(r.data.polygons); bpy.ops.object.modifier_apply(modifier='dec')
print('faces after', len(r.data.polygons))
import mathutils
vs = np.array([r.matrix_world @ v.co for v in r.data.vertices])
mn, mx = vs.min(0), vs.max(0); print('bbox', mn, mx)
H = 1.72; s = H / (mx[2] - mn[2])
r.scale = (s, s, s); bpy.ops.object.transform_apply(scale=True)
vs = np.array([v.co for v in r.data.vertices]); mn, mx = vs.min(0), vs.max(0)
r.location = (-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, .2 - mn[2]); bpy.ops.object.transform_apply(location=True)
vs = np.array([v.co for v in r.data.vertices]); print('placed', vs.min(0), vs.max(0))
# 質感：凍らせる（色を青白く寄せ、霜の点々）。画像は 1024 に
mat = r.data.materials[0]; mat.name = 'mat_researcher'
for n in mat.node_tree.nodes:
    if n.type != 'TEX_IMAGE' or not n.image: continue
    im = n.image; w, h = im.size
    px = np.flipud(np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4))
    pil = Image.fromarray((px * 255).astype(np.uint8), 'RGBA')
    target = 1024
    lab = [l.to_node.name + ':' + l.to_socket.name for l in n.outputs[0].links]
    if any('Base Color' in x for x in lab):
        a = np.asarray(pil.convert('RGB').resize((target, target), Image.LANCZOS), dtype=np.float32) / 255
        ice = np.array([.80, .88, .93]); g = a.mean(2, keepdims=True)
        a = a * .55 + g * .2 + ice * .25            # 色をあせさせて青白く
        rng = np.random.default_rng(7); fr = rng.random((target, target, 1))
        fr = np.asarray(Image.fromarray((fr[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float32)[..., None] / 255
        a = a + np.clip((fr - .55) * 2.2, 0, 1) * .35   # 霜の点々
        out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
        size = target
    else:
        size = 1024 if 'Normal' in ' '.join(lab) or any('Normal' in x for x in lab) else 512
        out = pil.convert('RGB').resize((size, size), Image.LANCZOS)
    path = f'/tmp/rs/tex_{n.name}.jpg'.replace(' ', '_')
    # 画素の上下：Blender の pixels は下から。PIL へは上下そのままで戻すので揃う
    out.save(path, quality=86)
    ni = bpy.data.images.load(path); ni.colorspace_settings.name = im.colorspace_settings.name
    n.image = ni; print('tex', n.name, lab, size)
# 少しつやを足す（凍った表面）
b = [n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]
print([ (l.from_node.name, l.to_socket.name) for l in mat.node_tree.links])
for o in bpy.context.scene.objects: o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='JPEG', export_jpeg_quality=86, export_apply=True)
print('size', os.path.getsize(OUT))

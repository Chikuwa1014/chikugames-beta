"""サイレント夜：赤黒いドロドロの塊(blob_a/b/c.glb)。使い方: python gore.py <出力フォルダ>
単位m、原点は床の中心(Z=0が床)。つやのある濡れた質感(粗さ低)。虫・ウジはゲーム側(kenkyujo/js/gore.js)で動かす。"""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, noise

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bl/out'
os.makedirs(OUT, exist_ok=True)

def hexc(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c)

def mat(name, col, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .8
    return m

def lump(name, loc, r, sx, sy, sz, seed, amp=.35, subdiv=4):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    for v in bm.verts:
        p = v.co.copy()
        n = noise.noise(p * 3.2 + Vector((seed, seed * .7, seed * 1.3))) * amp + noise.noise(p * 9 + Vector((seed, 0, 0))) * amp * .35
        v.co = p * (1 + n)
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
        if v.co.z < 0: v.co.z *= .15       # 底は床にそってつぶす
    bm.normal_update()
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    return ob

def build(name, seed):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    flesh = mat('mat_gore_flesh', hexc('#2e0507'), .14)
    dark = mat('mat_gore_dark', hexc('#140405'), .35)
    pale = mat('mat_gore_sinew', hexc('#6a3330'), .22)
    parts = [lump('main', (0, 0, .09), .24, 1.2, 1.0, .75, seed)]
    for i in range(random.randint(3, 5)):
        a = random.uniform(0, 6.28); d = random.uniform(.13, .3)
        parts.append(lump(f'l{i}', (math.cos(a) * d, math.sin(a) * d, .04), random.uniform(.07, .14), 1.3, 1, .6, seed + i * 3, .4, 3))
    for i in range(7):   # 表面の小さな肉片
        a = random.uniform(0, 6.28); d = random.uniform(.02, .22)
        parts.append(lump(f'chunk{i}', (math.cos(a) * d, math.sin(a) * d, random.uniform(.1, .2)), random.uniform(.025, .055), 1.2, 1, .8, seed + i * 5, .5, 2))
    parts.append(lump('puddle', (0, 0, .004), .38, 1.15, 1.0, .02, seed + 9, .5, 4))   # 床に広がる汚れ
    for p in parts:
        bpy.context.view_layer.objects.active = p
        p.data.materials.append(flesh); p.data.materials.append(dark); p.data.materials.append(pale)
        for poly in p.data.polygons:
            c = poly.center
            n = noise.noise(c * 6 + Vector((seed, 3, 1)))
            poly.material_index = 1 if p.name == 'puddle' else (2 if p.name.startswith('chunk') else 0)
            poly.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f'{name}: {tris} tris, dim {tuple(round(x, 2) for x in o.dimensions)}')
    # 確認用の絵
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24
    sc.render.resolution_x = sc.render.resolution_y = 512
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .02, .025, 1)
    sp = bpy.data.lights.new('f', 'SPOT'); sp.energy = 120; sp.spot_size = math.radians(60); sp.color = (1, .95, .85)
    so = bpy.data.objects.new('f', sp); sc.collection.objects.link(so); so.location = (0, -1.2, 1.4)
    so.rotation_euler = (Vector((0, 1.2, -1.4)).to_track_quat('-Z', 'Y')).to_euler()
    bpy.ops.mesh.primitive_plane_add(size=5); fl = bpy.context.active_object
    fm = bpy.data.materials.new('fl'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .12, .12, 1); fl.data.materials.append(fm)
    cam = bpy.data.cameras.new('c'); cam.lens = 50; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (.7, -1.0, .8); co.rotation_euler = (Vector((0, 0, .08)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{OUT}/preview_{name}.png'; bpy.ops.render.render(write_still=True)

for n, s in (('blob_a', 1.3), ('blob_b', 4.7), ('blob_c', 8.1)):
    build(n, s)

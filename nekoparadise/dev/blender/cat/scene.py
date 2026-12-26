"""Blender のシーンを作る（メッシュ Cat、アーマチュア、材質）。"""
import bpy, bmesh, math, numpy as np, os
from mathutils import Vector
from cfg import *
import geom

HERE = os.path.dirname(os.path.abspath(__file__))

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_material(name, img_path, double=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 1.0; b.inputs['Metallic'].default_value = 0.0
    try: b.inputs['Specular IOR Level'].default_value = 0.0
    except Exception: pass
    tex = nt.nodes.new('ShaderNodeTexImage')
    img = bpy.data.images.load(img_path); img.pack(); img.name = name; img.colorspace_settings.name = 'sRGB'
    tex.image = img; tex.interpolation = 'Closest'; tex.extension = 'EXTEND'
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    m.use_backface_culling = not double
    return m

def build_mesh(M, pal_path, eye_path):
    me = bpy.data.meshes.new('Cat'); ob = bpy.data.objects.new('Cat', me)
    bpy.context.scene.collection.objects.link(ob)
    verts = M.V; faces = [list(f[0]) for f in M.F]
    me.from_pydata(verts, [], faces); me.update()
    me.materials.append(make_material('Palette', pal_path, double=True))
    me.materials.append(make_material('Eyes', eye_path, double=False))
    uv = me.uv_layers.new(name='UVMap')
    for pi, f in enumerate(M.F):
        poly = me.polygons[pi]; poly.material_index = f[2]; poly.use_smooth = False
        if f[2] == 0:
            u, v = cell_uv(f[1], f[4])
            for li in poly.loop_indices: uv.data[li].uv = (u, v)
        else:
            for k, li in enumerate(poly.loop_indices): uv.data[li].uv = f[3][k]
    # 頂点グループ
    for n in BONE_NAMES: ob.vertex_groups.new(name=n)
    for vi, w in enumerate(M.W):
        tot = sum(w.values())
        items = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(v for _, v in items)
        for n, wt in items: ob.vertex_groups[n].add([vi], wt / tot, 'REPLACE')
    return ob

def make_armature():
    arm = bpy.data.armatures.new('Armature'); ob = bpy.data.objects.new('Armature', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, h, t, p in BONES:
        b = arm.edit_bones.new(n); b.head = h; b.tail = t; eb[n] = b
        if p: b.parent = eb[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob

def unwrap(ob):
    """体の面を開いて 1 枚の絵にならべる（目は、もとの UV のまま）"""
    me = ob.data; uv = me.uv_layers.active; keep = {}
    for p in me.polygons:
        p.select = p.material_index == 0
        if p.material_index == 1:
            for li in p.loop_indices: keep[li] = tuple(uv.data[li].uv)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.context.scene.tool_settings.use_uv_select_sync = False
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.006, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT'); uv = me.uv_layers.active
    for li, q in keep.items(): uv.data[li].uv = q
    ob.select_set(False)
    return [[tuple(uv.data[li].uv) for li in p.loop_indices] for p in me.polygons]

def build(pal_path, eye_path):
    clear()
    M = geom.build()
    mesh = build_mesh(M, pal_path, eye_path); M.UV = unwrap(mesh)
    arm = make_armature()
    md = mesh.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    mesh.parent = arm
    return M, mesh, arm

"""サイレント・ダウンヒル：ドライブインで出むかえる客 4 人。荒野開拓記の住民（MakeHuman の CC0 の素材から作った物）に、手をふる・手を上げる姿勢を付ける。
使い方: /tmp/bl/bvenv/bin/python drivers.py <machizukuri/assets/models> <出力フォルダ assets/models>
姿勢は形の変化（モーフ）2 つ：a＝手を上げきった形、b＝外へふった形。ゲームで重みを動かす。"""
import bpy, sys, math, os
from mathutils import Vector, Matrix
SRC, OUT = sys.argv[1:3]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; out = []
def active(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
for i, (k, arms) in enumerate((('a', 'LR'), ('c', 'R'), ('g', 'LR'), ('b', 'LR'))):
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/b_person_{k}_v2.glb'); o = [q for q in bpy.context.selected_objects if q.type == 'MESH'][0]; active(o); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vs = [v.co for v in o.data.vertices]; z0 = min(v.z for v in vs); zt = max(v.z for v in vs); H = zt - z0; cx = sum(v.x for v in vs) / len(vs); cy = sum(v.y for v in vs) / len(vs)
    for v in o.data.vertices: v.co -= Vector((cx, cy, z0))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0002); bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 3200 / max(3200, sum(len(p.vertices) - 2 for p in o.data.polygons)); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth()
    # 肩・ひじ・手首（手の先の位置から見つもる）
    J = {}
    for s in (1, -1):
        hand = [v.co for v in o.data.vertices if v.co.x * s > 0 and .40 * H < v.co.z < .50 * H]; tip = max(hand, key=lambda v: v.x * s); J[s] = (Vector((s * .098 * H, .012, .815 * H)), None, Vector((tip.x - s * .02, tip.y, .485 * H)))
        J[s] = (J[s][0], (J[s][0] + J[s][2]) / 2 + Vector((s * .012, .01, .01)), J[s][2])
    A = bpy.data.armatures.new('r'); ar = bpy.data.objects.new('r', A); sc.collection.objects.link(ar); active(ar); bpy.ops.object.mode_set(mode='EDIT')
    def bone(n, a, b, p=None): e = A.edit_bones.new(n); e.head = a; e.tail = b; e.parent = A.edit_bones[p] if p else None
    bone('hip', (0, 0, .50 * H), (0, 0, .62 * H)); bone('chest', (0, 0, .62 * H), (0, 0, .83 * H), 'hip'); bone('head', (0, 0, .83 * H), (0, 0, H), 'chest')
    for s, n in ((1, 'L'), (-1, 'R')): a, e, w = J[s]; bone('clav' + n, (s * .02 * H, 0, .82 * H), a, 'chest'); bone('u' + n, a, e, 'clav' + n); bone('f' + n, e, w, 'u' + n); bone('h' + n, w, w + (w - e).normalized() * .1 * H, 'f' + n); bone('t' + n, (s * .055 * H, 0, .5 * H), (s * .055 * H, 0, .27 * H), 'hip'); bone('s' + n, (s * .055 * H, 0, .27 * H), (s * .06 * H, 0, .02 * H), 't' + n)
    bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active = ar; bpy.ops.object.parent_set(type='ARMATURE_NAME')
    # 重みは自分で付ける：わきの下で切ると、腕は胴とつながっていないかたまりになる（自動の重みは、腕と胴がくっついて破れる）
    V = o.data.vertices; nb = [[] for _ in V]; cut = .73 * H
    for e in o.data.edges: a_, b_ = e.vertices; nb[a_].append(b_); nb[b_].append(a_)
    comp = {}; side = {}
    for v in V:
        if v.index in comp or v.co.z > cut: continue
        st = [v.index]; comp[v.index] = v.index; grp = []
        while st:
            q = st.pop(); grp.append(q)
            for r in nb[q]:
                if r not in comp and V[r].co.z <= cut: comp[r] = v.index; st.append(r)
        mx = sum(V[q].co.x for q in grp) / len(grp); low = min(V[q].co.z for q in grp); side[v.index] = (1 if mx > 0 else -1) if abs(mx) > .085 * H and low > .36 * H else 0
    sm = lambda t: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, t))); G = {b.name: o.vertex_groups.get(b.name) or o.vertex_groups.new(name=b.name) for b in A.bones}
    for v in V:
        c = v.co; s = 1 if c.x > 0 else -1; n = 'L' if s > 0 else 'R'; arm = sm((c.x * s - .078 * H) / (.040 * H)) if c.z > cut else abs(side[comp[v.index]])
        if c.z > .86 * H: arm = 0
        a_, e_, w_ = J[s]; el = sm(((e_.z + .025) - c.z) / .05); hd = sm(((w_.z + .012) - c.z) / .03); W = {'u' + n: arm * (1 - el), 'f' + n: arm * el * (1 - hd), 'h' + n: arm * el * hd}; r = 1 - arm
        cl = r * sm((c.x * s - .03 * H) / (.06 * H)) * sm((c.z - .74 * H) / (.05 * H)) * (1 if c.z < .86 * H else 0); W['clav' + n] = cl; r -= cl; W['head' if c.z > .85 * H else 'chest' if c.z > .6 * H else 'hip'] = r
        for g in G.values(): g.remove([v.index])
        for g, x in W.items():
            if x > .001: G[g].add([v.index], x, 'REPLACE')
    def pose(up, out_, bend):
        for s, n in ((1, 'L'), (-1, 'R')):
            on = n in arms; a, e, w = J[s]
            def turn(b, d):     # 骨を世界の向き d へ
                pb = ar.pose.bones[b]; bpy.context.view_layer.update(); M = pb.matrix.copy(); cur = (M.to_3x3() @ Vector((0, 1, 0))).normalized(); q = cur.rotation_difference(Vector(d).normalized()); pb.matrix = Matrix.Translation(M.translation) @ q.to_matrix().to_4x4() @ Matrix.Translation(-M.translation) @ M; bpy.context.view_layer.update()
            if on: turn('clav' + n, (s * 1, 0, .55)); turn('u' + n, (s * out_, -.18, up)); turn('f' + n, (s * bend, -.10, 1)); turn('h' + n, (s * bend, -.1, 1))
            else: turn('u' + n, (s * .30, -.15, -1)); turn('f' + n, (s * .02, -.75, -.55))
    def snap():
        dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); return [v.co.copy() for v in e.data.vertices]
    pose(.75, .75, -.10); base = snap(); [setattr(p, 'matrix_basis', Matrix()) for p in ar.pose.bones]; pose(.55, .95, .75); b = snap(); [setattr(p, 'matrix_basis', Matrix()) for p in ar.pose.bones]; pose(1, .35, -.05); c = snap()
    o.modifiers.clear(); active(o); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.data.objects.remove(ar)
    for v, q in zip(o.data.vertices, base): v.co = q
    o.shape_key_add(name='Basis')
    for n, q in (('wave', b), ('high', c)):
        kb = o.shape_key_add(name=n)
        for v, z in zip(kb.data, q): v.co = z
    for m in o.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image: n.image.scale(512, 512)
    o.name = o.data.name = f'fan{i}'; o.location = (i * 1.3, 0, 0); out.append(o)
    print(k, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons), 'H', round(H, 2))
bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in out]
if '--look' in sys.argv:
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1); sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.type = 'ORTHO'; c.ortho_scale = 6; co.location = (2, -6, 1.1); co.rotation_euler = (math.pi / 2, 0, 0); sc.render.resolution_x = 1200; sc.render.resolution_y = 520
    out[1].data.shape_keys.key_blocks['wave'].value = 1; out[2].data.shape_keys.key_blocks['high'].value = 1; sc.render.filepath = '/tmp/w/di/fans.png'; bpy.ops.render.render(write_still=True); [setattr(q, 'value', 0) for z in out for q in z.data.shape_keys.key_blocks]
bpy.ops.export_scene.gltf(filepath=OUT + '/fans.glb', use_selection=True, export_image_format='JPEG', export_jpeg_quality=86, export_animations=False, export_morph=True, export_morph_normal=False, export_yup=True)
print('OK', os.path.getsize(OUT + '/fans.glb') // 1024, 'KB')

"""サイレント・ダウンヒル：滑る 2 人（がたす・ちんこう）と板を作る。
使い方: /tmp/bl/bvenv/bin/python people.py <Meshy の GLB のフォルダ> <出力フォルダ assets/models> [gatasu|chinko|board]
骨は動きを付けない（姿勢はゲームの js/pose.js が毎フレーム作る）。足の裏 Z=0・正面 -Y・左が +X（glTF では正面 +Z）。
  がたす：頭だけ Meshy の形を使い、体は「配管屋の防寒着」（紺・反射の帯）と手袋・ブーツを新しく作る（T シャツとかばんのままだと腕を上げたとき裂けるため）
  ちんこう：Meshy の体のまま（ふんどし）。長靴だけ足す
どちらも 1 つのメッシュ・骨 22 本・色と法線の画像 1024。"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix, noise
SRC, OUT = sys.argv[1], sys.argv[2]; WHAT = sys.argv[3] if len(sys.argv) > 3 else 'gatasu'
W = '/tmp/w/people'; os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True)
sc = None
def reset():
    global sc
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply_mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, v in k.items(): setattr(m, a, v)
    active(o); bpy.ops.object.modifier_apply(modifier=m.name)
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def tube(vs, fs, pts, n=20):
    """pts=[(x,y,z,rx,ry)]：断面の楕円をつないだ筒（向きは道すじに直角。両はしは丸くふさぐ）"""
    P = [Vector(p[:3]) for p in pts]; o = len(vs); ref = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = d.cross(ref)
        a = a.normalized() if a.length > .05 else Vector((1, 0, 0)); b = d.cross(a).normalized()
        for k in range(n):
            t = 2 * math.pi * k / n; vs.append(tuple(P[i] + a * math.cos(t) * p[3] + b * math.sin(t) * p[4]))
    for i in range(len(pts) - 1):
        for k in range(n): fs.append((o + i * n + k, o + i * n + (k + 1) % n, o + (i + 1) * n + (k + 1) % n, o + (i + 1) * n + k))
    fs.append(tuple(o + k for k in range(n))[::-1]); fs.append(tuple(o + (len(pts) - 1) * n + k for k in range(n)))

def mesh(name, vs, fs):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return o

def boot(vs, fs, x, top=.27, yo=0.):
    tube(vs, fs, [(x, .02 + yo, .30 if top > .28 else top, .070, .075), (x, .02 + yo, .16, .066, .078), (x, .005 + yo, .09, .062, .105), (x, -.01 + yo, .05, .060, .13), (x, -.012 + yo, .0, .058, .135)], 18)
    tube(vs, fs, [(x, .07 + yo, .045, .052, .046), (x, -.07 + yo, .05, .058, .046), (x, -.15 + yo, .042, .052, .038), (x, -.185 + yo, .035, .034, .026)], 18)

# ---------- 骨 ----------
def rig(j):
    A = bpy.data.armatures.new('rig'); ar = bpy.data.objects.new('rig', A); sc.collection.objects.link(ar); active(ar); bpy.ops.object.mode_set(mode='EDIT')
    def bone(n, h, t, p=None):
        e = A.edit_bones.new(n); e.head = h; e.tail = t; e.roll = 0
        if p: e.parent = A.edit_bones[p]
    c = lambda k: Vector(j[k])
    bone('pelvis', c('hipc'), c('waist')); bone('spine', c('waist'), c('ribs'), 'pelvis'); bone('chest', c('ribs'), c('neck0'), 'spine')
    bone('neck', c('neck0'), c('neck1'), 'chest'); bone('head', c('neck1'), c('top'), 'neck')
    for s, k in ((1, 'L'), (-1, 'R')):
        m = lambda q: Vector((j[q][0] * s, j[q][1], j[q][2]))
        bone('clav' + k, m('clav'), m('shoulder'), 'chest'); bone('uarm' + k, m('shoulder'), m('elbow'), 'clav' + k); bone('farm' + k, m('elbow'), m('wrist'), 'uarm' + k); bone('hand' + k, m('wrist'), m('tip'), 'farm' + k)
        bone('thigh' + k, m('hip'), m('knee'), 'pelvis'); bone('shin' + k, m('knee'), m('ankle'), 'thigh' + k); bone('foot' + k, m('ankle'), m('toe'), 'shin' + k)
    bpy.ops.object.mode_set(mode='OBJECT'); return ar
def bind(o, ar):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active = ar; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    bad = [v for v in o.data.vertices if not any(g.weight > 0 for g in v.groups)]
    if bad:
        from mathutils.kdtree import KDTree
        ok = [v for v in o.data.vertices if any(g.weight > 0 for g in v.groups)]; kd = KDTree(len(ok)); [kd.insert(v.co, i) for i, v in enumerate(ok)]; kd.balance()
        for v in bad:
            for g in ok[kd.find(v.co)[1]].groups: o.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    print('重みなし', len(bad))
def rigid(o, ar, f):
    """f(点)→{骨:重み}"""
    for b in ar.data.bones: o.vertex_groups.new(name=b.name)
    for v in o.data.vertices:
        for n, w in f(v.co).items():
            if w > 0: o.vertex_groups[n].add([v.index], w, 'REPLACE')
    o.parent = ar; m = o.modifiers.new('Armature', 'ARMATURE'); m.object = ar

# ---------- 画像 ----------
def bake(hi, lo, size, name, kinds=('color', 'normal')):
    res = {}
    for kind in kinds:
        im = bpy.data.images.new(f'{name}_{kind}', size, size); im.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'
        m = lo.data.materials[0]; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
        bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
        sc.cycles.samples = 1 if kind != 'color' else 8
        bpy.ops.object.bake(type='EMIT' if kind == 'color' else 'NORMAL', use_selected_to_active=True, cage_extrusion=.02, max_ray_distance=.05, margin=8)
        im.filepath_raw = f'{W}/{name}_{kind}.png'; im.file_format = 'PNG'; im.save(); res[kind] = im.filepath_raw; m.node_tree.nodes.remove(n)
    return res
def jpg(p, q=84):
    from PIL import Image
    o = p.rsplit('.', 1)[0] + '.jpg'; Image.open(p).convert('RGB').save(o, quality=q); return o
def mat(name, col, nrm=None, rough=.7, spec=.3):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(col); t.image.pack(); L.new(t.outputs[0], b.inputs['Base Color'])
    if nrm:
        q = N.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(nrm); q.image.pack(); q.image.colorspace_settings.name = 'Non-Color'; nm = N.new('ShaderNodeNormalMap'); L.new(q.outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0; return m

def person(key, H):
    b0 = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{key}.glb'); ob = [o for o in bpy.data.objects if o not in b0 and o.type == 'MESH'][0]
    M = ob.matrix_world.copy(); ob.parent = None; ob.data.transform(M); ob.matrix_world = Matrix()
    z = [v.co.z for v in ob.data.vertices]; s = H / (max(z) - min(z)); ob.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation((0, 0, -min(z))))
    bs = ob.active_material.node_tree.nodes['Principled BSDF']; bc = bs.inputs['Base Color'].links[0].from_node.image; nm = bs.inputs['Normal'].links[0].from_node.inputs['Color'].links[0].from_node.image
    out = []
    from PIL import Image
    for im, n in ((bc, 'c'), (nm, 'n')):
        w, h = im.size; a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, im.channels)[::-1, :, :3]; p = f'{W}/{key}_src_{n}.png'; Image.fromarray((a * 255 + .5).clip(0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(p); out.append(jpg(p))
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(ob.data); bm.free()
    for o in list(bpy.data.objects):
        if o is not ob and o not in b0: bpy.data.objects.remove(o)
    return ob, s, out

def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]
    p = f'{OUT}/{name}.glb'; bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_animations=False, export_yup=True, export_skins=True, export_image_format='AUTO', export_tangents=False)
    print(name, 'KB', os.path.getsize(p) // 1024, 'tris', sum(tris(o) for o in objs if o.type == 'MESH'))

def boots_obj(xs, yo, name, col=(.02, .02, .022), trim=(.45, .06, .05)):
    vs, fs = [], []
    for x in xs: boot(vs, fs, x, yo=yo)
    o = mesh(name, vs, fs); apply_mod(o, 'REMESH', mode='VOXEL', voxel_size=.008); apply_mod(o, 'SMOOTH', factor=.6, iterations=5); apply_mod(o, 'DECIMATE', ratio=min(1, 2200 / tris(o)))
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .5
    m2 = bpy.data.materials.new(name + '_t'); m2.use_nodes = True; b = m2.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*trim, 1); b.inputs['Roughness'].default_value = .6
    o.data.materials.append(m); o.data.materials.append(m2)
    for p in o.data.polygons: p.use_smooth = True; p.material_index = 1 if (p.center.z > .235 or p.center.z < .022) else 0
    return o

def gatasu():
    reset(); H = 1.72; head, s, tx = person('gatasu', H)
    # 頭と首だけ残す（首の下は上着のえりに入る）
    bm = bmesh.new(); bm.from_mesh(head.data); kill = [v for v in bm.verts if v.co.z < 1.395 or (v.co.z < 1.46 and abs(v.co.x) > .085)]; bmesh.ops.delete(bm, geom=kill, context='VERTS')
    # つながっていない切れはし（かばんのひも）を捨てる
    seen = set(); parts = []
    for v in bm.verts:
        if v in seen: continue
        st = [v]; seen.add(v); c = []
        while st:
            u = st.pop(); c.append(u)
            for e in u.link_edges:
                w = e.other_vert(u)
                if w not in seen: seen.add(w); st.append(w)
        parts.append(c)
    parts.sort(key=len, reverse=True); drop = [v for c in parts[1:] if max(v.co.z for v in c) < 1.5 for v in c]; bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.to_mesh(head.data); bm.free(); apply_mod(head, 'DECIMATE', ratio=min(1, 5500 / tris(head)))
    head.data.materials.clear(); head.data.materials.append(mat('g_head', tx[0], tx[1], .6))
    j = dict(hipc=(0, .01, .88), waist=(0, .01, 1.00), ribs=(0, .012, 1.19), neck0=(0, .02, 1.405), neck1=(0, .0, 1.50), top=(0, 0, 1.72), clav=(.03, .015, 1.36), shoulder=(.175, .015, 1.335), elbow=(.345, .015, 1.13), wrist=(.505, .0, .945), tip=(.60, -.005, .83),
             hip=(.09, .01, .87), knee=(.10, .0, .47), ankle=(.105, .02, .10), toe=(.105, -.13, .03))
    vs, fs = [], []
    tube(vs, fs, [(0, .01, .765, .185, .142), (0, .01, .80, .192, .150), (0, .01, .90, .180, .145), (0, .01, 1.0, .170, .138), (0, .01, 1.12, .180, .142), (0, .01, 1.24, .190, .142), (0, .012, 1.33, .170, .125), (0, .015, 1.385, .115, .098), (0, .012, 1.42, .088, .088), (0, .004, 1.475, .086, .088)], 32)   # 上着の胴とえり
    tube(vs, fs, [(0, .085, 1.42, .075, .035), (0, .135, 1.39, .11, .045), (0, .14, 1.32, .10, .035), (0, .125, 1.26, .05, .02)], 20)     # たたんだフード
    for q in (1, -1):
        S, E, R = (Vector((j[k][0] * q, *j[k][1:])) for k in ('shoulder', 'elbow', 'wrist'))
        tube(vs, fs, [(*(S + Vector((-.06 * q, 0, .0))), .07, .078), (*S, .072, .076), (*S.lerp(E, .5), .064, .067), (*E, .059, .062), (*E.lerp(R, .55), .054, .056), (*E.lerp(R, .93), .050, .052)], 20)
    jac = mesh('jac', vs, fs)
    vs, fs = [], []
    tube(vs, fs, [(0, .01, .98, .150, .12), (0, .012, .90, .163, .13), (0, .012, .82, .155, .128)], 28)
    for q in (1, -1): tube(vs, fs, [(.072 * q, .012, .90, .088, .118), (.088 * q, .012, .80, .092, .108), (.096 * q, .008, .64, .080, .090), (.10 * q, .0, .47, .072, .078), (.103 * q, .012, .30, .074, .082), (.105 * q, .018, .175, .078, .090)], 22)
    pan = mesh('pan', vs, fs)
    vs, fs = [], []
    for q in (1, -1):
        R, T = Vector((j['wrist'][0] * q, *j['wrist'][1:])), Vector((j['tip'][0] * q, *j['tip'][1:])); d = (T - R).normalized()
        tube(vs, fs, [(*(R - d * .035), .052, .056), (*(R + d * .015), .042, .048), (*(R + d * .06), .034, .052), (*(R + d * .12), .032, .050), (*(R + d * .175), .024, .036)], 18)
        tube(vs, fs, [(*(R + d * .03 + Vector((0, -.03, 0))), .02, .02), (*(R + d * .09 + Vector((0, -.066, 0))), .017, .017), (*(R + d * .12 + Vector((0, -.072, 0))), .012, .012)], 12)
    glo = mesh('glo', vs, fs)
    his = []; seeds = {'jac': 3, 'pan': 11, 'glo': 7}
    for o, amp in ((jac, .011), (pan, .010), (glo, .003)):
        apply_mod(o, 'REMESH', mode='VOXEL', voxel_size=.006 if o is not glo else .004); apply_mod(o, 'SMOOTH', factor=.7, iterations=14 if o is not glo else 6)
        me = o.data; me.update(); nn = [v.normal.copy() for v in me.vertices]; sd = seeds[o.name]
        for v, n in zip(me.vertices, nn):     # 布のしわ（細長いうねり）と、キルトのふくらみ
            p = v.co; a = noise.noise(Vector((p.x * 7 + sd, p.y * 7, p.z * 15))); b = noise.noise(Vector((p.x * 16, p.y * 16 + sd, p.z * 34)))
            r = (1 - abs(a)) ** 3 * 1.0 + (1 - abs(b)) ** 4 * .4 - .7
            v.co = p + n * r * amp
        his.append(o)
    lows = []
    for o in his:
        lo = o.copy(); lo.data = o.data.copy(); lo.name = 'lo_' + o.name; sc.collection.objects.link(lo); n = {'jac': 4200, 'pan': 2600, 'glo': 1100}[o.name]; apply_mod(lo, 'DECIMATE', ratio=min(1, n / tris(lo))); lows.append(lo)
        # 色は位置で塗る（紺の作業用防寒着・黄色と銀の反射帯・ファスナー）
        m = bpy.data.materials.new('p'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; N.clear(); at = N.new('ShaderNodeVertexColor'); at.layer_name = 'c'; ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .09; ao.samples = 6; mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .7
        em = N.new('ShaderNodeEmission'); ou = N.new('ShaderNodeOutputMaterial'); L.new(at.outputs[0], mx.inputs[6]); L.new(ao.outputs['Color'], mx.inputs[7]); L.new(mx.outputs[2], em.inputs[0]); L.new(em.outputs[0], ou.inputs[0]); o.data.materials.append(m)
        ca = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); NAVY = (.022, .040, .085); GREY = (.10, .105, .11); YEL = (.80, .62, .02); SIL = (.62, .64, .66); ORG = (.75, .16, .02)
        for v in o.data.vertices:
            p = v.co; x, y, z = p; c = NAVY; g = 1 + .22 * noise.noise(p * 40) + .15 * noise.noise(p * 9)
            if o.name == 'jac':
                E = Vector((j['elbow'][0] * (1 if x > 0 else -1), *j['elbow'][1:])); S = Vector((j['shoulder'][0] * (1 if x > 0 else -1), *j['shoulder'][1:])); R = Vector((j['wrist'][0] * (1 if x > 0 else -1), *j['wrist'][1:]))
                arm = abs(x) > .235 or (abs(x) > .19 and z > 1.15); ta = (p - S).dot((E - S).normalized()) if arm else 0
                if not arm:
                    if z > 1.30: c = ORG                                              # 肩の切りかえ（橙）
                    bz = z - .955
                    if abs(bz) < .038: c = YEL if abs(bz) > .014 else SIL
                    if abs(abs(x) - .115) < .026 and .99 < z < 1.30: c = YEL if abs(abs(x) - .115) > .010 else SIL
                    if y < 0 and abs(x) < .006 and z < 1.47: c = (.5, .5, .5)
                    if z < .785: c = GREY
                else:
                    if ta < .05: c = ORG
                    if abs(ta - .155) < .034: c = YEL if abs(ta - .155) > .012 else SIL
                    if (p - E).dot((R - E).normalized()) > .195: c = GREY
            elif o.name == 'pan':
                c = (.055, .058, .062)
                if abs(z - .36) < .034: c = YEL if abs(z - .36) > .012 else SIL
                if .44 < z < .58 and y < -.02: c = (.03, .031, .033)
            else: c = (.65, .22, .03) if noise.noise(p * 3) > -2 and (abs(x) > .545) else (.05, .05, .055)
            ca.data[v.index].color = (c[0] * g, c[1] * g, c[2] * g, 1)
    hi = his[0]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in his]; bpy.context.view_layer.objects.active = hi; bpy.ops.object.join()
    lo = lows[0]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in lows]; bpy.context.view_layer.objects.active = lo; bpy.ops.object.join(); lo.name = 'body'
    active(lo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
    for p in lo.data.polygons: p.use_smooth = True
    lo.data.materials.clear(); t = bpy.data.materials.new('t'); t.use_nodes = True; lo.data.materials.append(t); b = bake(hi, lo, 1024, 'gatasu')
    lo.data.materials.clear(); lo.data.materials.append(mat('g_wear', jpg(b['color']), jpg(b['normal'], 88), .62)); bpy.data.objects.remove(hi)
    ar = rig(j); bind(lo, ar)
    k = lambda p: min(1, max(0, (p.z - 1.45) / .07)); rigid(head, ar, lambda p: {'neck': 1 - k(p), 'head': k(p)})
    # めがね（元の形は細くて遠くから見えないので、太めの丸い枠をかける）
    f = [v.co for v in head.data.vertices if 1.585 < v.co.z < 1.625 and abs(v.co.x) < .035]; fy = min(p.y for p in f) + .013; ez = 1.612; vs, fs = [], []
    def ring(cx):
        o = len(vs); N, M = 22, 6
        for i in range(N):
            a = 2 * math.pi * i / N; c = Vector((cx + math.cos(a) * .0245, fy - .004 + abs(cx + math.cos(a) * .0245) * .18, ez + math.sin(a) * .0215)); r = Vector((math.cos(a), 0, math.sin(a)))
            for k in range(M): t = 2 * math.pi * k / M; vs.append(tuple(c + r * math.cos(t) * .0026 + Vector((0, 1, 0)) * math.sin(t) * .0026))
        for i in range(N):
            for k in range(M): fs.append((o + i * M + k, o + i * M + (k + 1) % M, o + (i + 1) % N * M + (k + 1) % M, o + (i + 1) % N * M + k))
    ring(.032); ring(-.032); tube(vs, fs, [(-.009, fy - .003, ez + .004, .002, .002), (0, fy - .006, ez + .006, .002, .002), (.009, fy - .003, ez + .004, .002, .002)], 6)
    for q_ in (1, -1): tube(vs, fs, [(.056 * q_, fy + .006, ez + .003, .0024, .0024), (.074 * q_, fy + .035, ez + .003, .0024, .0024), (.078 * q_, fy + .10, ez, .0024, .0024)], 6)
    gl = mesh('glasses', vs, fs); gm = bpy.data.materials.new('glasses'); gm.use_nodes = True; gb = gm.node_tree.nodes['Principled BSDF']; gb.inputs['Base Color'].default_value = (.02, .018, .016, 1); gb.inputs['Roughness'].default_value = .3; gl.data.materials.append(gm); rigid(gl, ar, lambda p: {'head': 1})
    bo = boots_obj((.105, -.105), 0, 'boots', (.035, .03, .026), (.09, .09, .095)); rigid(bo, ar, lambda p: {('footL' if p.x > 0 else 'footR'): 1})
    export('gatasu', [ar, lo, head, bo, gl])

def chinko():
    reset(); H = 1.75; ob, s, tx = person('chinko', H); q = s
    J0 = dict(hip=(.10, .06, 1.00), knee=(.13, .07, .565), ankle=(.15, .09, .09), toe=(.16, -.12, .03), clav=(.03, .02, 1.52), shoulder=(.18, .02, 1.48), elbow=(.255, .04, 1.14), wrist=(.285, .06, .91), tip=(.295, .05, .80))
    j = {k: tuple(c * q for c in v) for k, v in J0.items()}; j.update(hipc=(0, .05 * q, 1.0 * q), waist=(0, .05 * q, 1.12 * q), ribs=(0, .04 * q, 1.34 * q), neck0=(0, .02 * q, 1.55 * q), neck1=(0, -.01 * q, 1.66 * q), top=(0, 0, 1.89 * q))
    ob.name = 'body'; apply_mod(ob, 'DECIMATE', ratio=min(1, 12000 / tris(ob)))
    ob.data.materials.clear(); ob.data.materials.append(mat('c_body', tx[0], tx[1], .55))
    for p in ob.data.polygons: p.use_smooth = True
    ar = rig(j); bind(ob, ar)
    # 手と体・左右の脚で重みが混ざらないようにする：わきの下より下で、つながっているかたまりごとに「腕」か「体」を決める
    G = {g.index: g.name for g in ob.vertex_groups}; me = ob.data; cut = None
    nb = [[] for _ in me.vertices]
    for e in me.edges: a_, b_ = e.vertices; nb[a_].append(b_); nb[b_].append(a_)
    lab = {}
    for zc in (1.30, 1.27, 1.24, 1.21, 1.18, 1.15, 1.10):
        lab = {}; comps = []
        for v in me.vertices:
            if v.index in lab or v.co.z > zc * q: continue
            st = [v.index]; lab[v.index] = len(comps); c = []
            while st:
                u = st.pop(); c.append(u)
                for w in nb[u]:
                    if w not in lab and me.vertices[w].co.z <= zc * q: lab[w] = len(comps); st.append(w)
            comps.append(c)
        big = sorted(comps, key=len, reverse=True)[:4]; arms = [c for c in big if len(c) > 200 and np.mean([abs(me.vertices[i].co.x) for i in c]) > .2 * q]
        print('わき', zc, [len(c) for c in big], 'arms', len(arms))
        if len(arms) == 2: cut = zc; break
    isA = set(i for c in arms for i in c)
    for v in me.vertices:
        x, y, z = v.co; side = 'L' if x > 0 else 'R'; low = z <= (cut or 1.1) * q; arm = v.index in isA; wd = {G[g.group]: g.weight for g in v.groups}; nw = {}
        for n, w in wd.items():
            ia = n[:4] in ('uarm', 'farm', 'hand'); leg = n[:4] in ('thig', 'shin', 'foot')
            if n[-1] in 'LR' and n[-1] != side and abs(x) > .012: continue
            if low and ia != arm: continue
            if not low and (leg or n[:4] in ('hand', 'farm')): continue
            nw[n] = w
        if arm:      # 腕の骨の区間で決めなおす（太ももの重みが混ざった手を直す）
            zz = z / q; nw = {'uarm' + side: 1.} if zz > 1.19 else {'uarm' + side: (zz - 1.09) / .1, 'farm' + side: (1.19 - zz) / .1} if zz > 1.09 else {'farm' + side: 1.} if zz > .945 else {'farm' + side: (zz - .885) / .06, 'hand' + side: (.945 - zz) / .06} if zz > .885 else {'hand' + side: 1.}
        if low and not arm and z < .5 * q: nw = {n: w for n, w in nw.items() if n[:4] in ('thig', 'shin', 'foot')} or {'shin' + side: 1.}
        if sum(nw.values()) < 1e-4: nw = {('pelvis' if z < 1.12 * q else 'spine'): 1.} if not arm else {'farm' + side: 1.}
        t = sum(nw.values())
        for g in list(v.groups): ob.vertex_groups[g.group].remove([v.index])
        for n, w in nw.items():
            if w > 0: ob.vertex_groups[n].add([v.index], w / t, 'REPLACE')
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < .16 * q], context='VERTS'); bm.to_mesh(ob.data); bm.free()
    bo = boots_obj((j['ankle'][0], -j['ankle'][0]), j['ankle'][1] - .02, 'boots', (.45, .035, .03), (.75, .73, .7)); rigid(bo, ar, lambda p: {('footL' if p.x > 0 else 'footR'): 1})
    export('chinko', [ar, ob, bo])

def board():
    """板 2 枚（x に沿う・長さ 1.56 m）。表と裏の絵は board_tex.py が描く"""
    for key in ('gatasu', 'chinko'):
        reset(); L_ = .78; n = 48; m = 10; vs, fs, uv = [], [], []
        def prof(x):
            a = abs(x); w = .148 - .016 * math.cos(min(1, a / .58) * math.pi / 2) ** 1.0 + 0
            if a > .58: w = .148 * math.sqrt(max(0, 1 - ((a - .58) / .2) ** 2.4))
            z = 0 if a < .56 else .30 * (a - .56) ** 1.5 * 1.9
            return max(w, .002), z
        for side in (0, 1):
            for i in range(n + 1):
                x = -L_ + 2 * L_ * i / n; w, z = prof(x)
                for k in range(m + 1): y = w * (2 * k / m - 1); vs.append((x, y, z + (.011 if side == 0 else 0))); uv.append((.5 + x / (2 * L_) * .98, (.75 if side == 0 else .25) + y / .148 * .235))
        r = m + 1
        for side in (0, 1):
            o = side * (n + 1) * r
            for i in range(n):
                for k in range(m): q = (o + i * r + k, o + (i + 1) * r + k, o + (i + 1) * r + k + 1, o + i * r + k + 1); fs.append(q if side == 0 else q[::-1])
        o = (n + 1) * r
        for i in range(n):
            for k in (0, m): q = (i * r + k, (i + 1) * r + k, o + (i + 1) * r + k, o + i * r + k); fs.append(q[::-1] if k == 0 else q)
        ob = mesh('board', vs, fs); ul = ob.data.uv_layers.new(name='u')
        for l in ob.data.loops: ul.data[l.index].uv = uv[l.vertex_index]
        ob.data.materials.append(mat('board', f'{W}/board_{key}.jpg', None, .28)); apply_mod(ob, 'BEVEL', width=.002, segments=1)
        for p in ob.data.polygons: p.use_smooth = abs(p.normal.z) > .5
        vs, fs = [], []                                   # 金具（ベース・ハイバック・ストラップ）
        def box(c, d, rz=0, ry=0, rx=0):
            R = Matrix.Translation(c) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X'); b = len(vs)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1): vs.append(tuple(R @ Vector((sx * d[0], sy * d[1], sz * d[2]))))
            for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)): fs.append(tuple(b + i for i in f))
        for x, rz in ((.26, -.26), (-.26, .12)):
            R = Matrix.Translation((x, 0, .02)) @ Matrix.Rotation(rz, 4, 'Z')
            box(R @ Vector((0, 0, .0)), (.062, .15, .010), rz); box(R @ Vector((0, .125, .12)), (.055, .010, .11), rz, rx=-.22)
            for sx in (-1, 1): box(R @ Vector((sx * .066, .03, .035)), (.006, .10, .028), rz)
            for yy, zz in ((.0, .125), (-.115, .085)):
                for t in range(6):
                    a = math.pi * (t + .5) / 6; box(R @ Vector((math.cos(a) * .070, yy, .03 + math.sin(a) * (zz - .03))), (.017 if 0 < t < 5 else .006, .020, .006), rz)
        bi = mesh('bind', vs, fs); mm = bpy.data.materials.new('bind'); mm.use_nodes = True; b = mm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.03, .03, .034, 1); b.inputs['Roughness'].default_value = .45; bi.data.materials.append(mm); apply_mod(bi, 'BEVEL', width=.004, segments=2)
        export('board_' + key, [ob, bi])
{'gatasu': gatasu, 'chinko': chinko, 'board': board}[WHAT]()

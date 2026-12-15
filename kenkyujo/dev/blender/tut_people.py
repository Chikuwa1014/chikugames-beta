"""サイレント夜：チュートリアルの相棒 2 人（がたす・ちんこう）を、開発者の Meshy モデルから作る。
使い方: /tmp/bl/bvenv/bin/python tut_people.py <Meshy の GLB のフォルダ（gatasu.glb・chinko.glb）> <GLB の出力フォルダ（assets/models）> <確認の絵のフォルダ>
  ONLY=gatasu または ONLY=chinko で 1 人だけ。PREVIEW=1 で作り直さず、書き出した GLB を古い版と並べて描く。DEBUG=rest で骨の合わせ具合の絵。
入力：Meshy の人物（立った A ポーズ・身長 1.9 m・正面は Blender の -Y・1 メッシュ約 6 万三角形・画像 3 枚 2048）。
  1. 身長に合わせて縮める（がたす 1.72 m・ちんこう 1.75 m）。足の裏を Z=0 にそろえる。
  2. 形をうすくする（Decimate で約 1.5 万三角形）。
  3. 骨を入れる（背骨・首・頭・鎖骨・腕・手・もも・すね・足の 22 本）。重みは自動（ARMATURE_AUTO）。
  4. ざぶとんにあぐらでなく「足を前に投げ出して」すわるポーズ（もも＝水平に前・ひざをすこし曲げる）。上半身は起こす。
     がたす：猫背（背骨・首が前に落ち、肩がまるい）で、前腕をこたつの天板のふちにのせる。
     ちんこう：ゆったり広く。右手は右のももの上、左手は天板に。
     腕は 2 本の骨のぶんだけ自分で解いて（IK ふう）、手首を天板（上面 z=.40）の上に合わせる。
  5. ポーズを焼きこんで（Armature の modifier を適用）ただの形にし、骨を消して書き出す。
  6. 画像：色 1024 JPEG・法線 1024 JPEG・粗さ＝定数、金属＝0。ざぶとん（cottage.py の `seat_cushion`）つき。
置き方は古い人物と同じ：原点＝ざぶとんの中心の床・正面 -Y（glTF では +Z）。tutorial.js は変えなくてよい。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
A_IN = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bl/meshy_in'
A_OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/bl/out'
A_PREV = sys.argv[3] if len(sys.argv) > 3 else '/tmp/bl/prev'
sys.argv = [sys.argv[0], A_OUT, A_PREV]      # cottage / props が argv を読む
import numpy as np
import cottage as C                           # ざぶとんと、確認の絵の道具（ライト・カメラ）を借りる
from cottage import bpy, Vector, Matrix, Euler
os.makedirs(A_OUT, exist_ok=True); os.makedirs(A_PREV, exist_ok=True)
WORK = os.path.join(A_PREV, 'work_people'); os.makedirs(WORK, exist_ok=True)
TEX = 1024
TRIS = {'gatasu': 15000, 'chinko': 15000}

# ---------- 人ごとの設定 ----------
# 骨の位置は Meshy のもとの形（身長 1.89 m・足の裏 Z=0・正面 -Y）での値。左（+X）だけ書く
J = {
    'gatasu': dict(H=1.72, sit_z=.215, hip=(.09, .06, .98), knee=(.105, .07, .545), ankle=(.105, .09, .09), toe=(.11, -.14, .03),
                   pelvis_top=1.10, spine_top=1.30, neck0=1.53, neck1=1.64, head1=1.89, clav=(.03, .03, 1.50), shoulder=(.19, .05, 1.47),
                   elbow=(.25, .045, 1.18), wrist=(.24, -.005, .92), tip=(.235, -.03, .80)),
    'chinko': dict(H=1.75, sit_z=.235, hip=(.10, .06, 1.00), knee=(.13, .07, .565), ankle=(.15, .09, .09), toe=(.16, -.12, .03),
                   pelvis_top=1.12, spine_top=1.34, neck0=1.55, neck1=1.66, head1=1.89, clav=(.03, .02, 1.52), shoulder=(.18, .02, 1.48),
                   elbow=(.255, .04, 1.14), wrist=(.285, .06, .91), tip=(.295, .05, .80)),
}

def log(*a): print(*a, flush=True)

# ---------- 画像 ----------
def find_tex(ob):
    m = ob.active_material; b = m.node_tree.nodes['Principled BSDF']
    bc = b.inputs['Base Color'].links[0].from_node.image
    nm = b.inputs['Normal'].links[0].from_node.inputs['Color'].links[0].from_node.image
    return bc, nm

def small_image(src, size, path, noncolor=False, q=82):
    """元の画像を size にして JPEG に書く（Blender 5.3 は書いて読みなおさないと GLB に入らない）"""
    im = src.copy(); im.scale(size, size)
    im.filepath_raw = path; im.file_format = 'JPEG'
    sc = bpy.context.scene; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = q
    im.save_render(path, scene=sc) if not noncolor else _save_raw(im, path, q)
    bpy.data.images.remove(im)
    out = bpy.data.images.load(path); out.pack()
    if noncolor: out.colorspace_settings.name = 'Non-Color'
    return out

def _save_raw(im, path, q):
    """法線の画像は色変換なしで書く（save_render は表示用の変換が入るので、PIL で書く）"""
    from PIL import Image
    w, h = im.size; a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, im.channels)[::-1, :, :3]
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q)

# ---------- 骨 ----------
BONES = ['pelvis', 'spine', 'chest', 'neck', 'head']
def build_armature(j, s, split=False):
    """j の関節の位置から骨を作る（s＝ここまでの倍率はもう形にかけてあるので、位置にもかける）"""
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0)); ar = bpy.context.active_object; ar.name = 'rig'
    A = ar.data; A.name = 'rig'
    for b in list(A.edit_bones): A.edit_bones.remove(b)
    def V(p, sx=1): return Vector((p[0] * sx * s, p[1] * s, p[2] * s))
    def bone(name, h, t, parent=None, connect=False):
        e = A.edit_bones.new(name); e.head = h; e.tail = t; e.roll = 0
        if parent: e.parent = A.edit_bones[parent]; e.use_connect = connect
        return e
    hz = j['hip'][2]; c = lambda z, y: V((0, y, z))
    bone('pelvis', c(hz, j['hip'][1] - .01), c(j['pelvis_top'], j['hip'][1] - .01))
    bone('spine', c(j['pelvis_top'], j['hip'][1] - .01), c(j['spine_top'], .04), 'pelvis', True)
    bone('chest', c(j['spine_top'], .04), c(j['neck0'], .02), 'spine', True)
    bone('neck', c(j['neck0'], .02), c(j['neck1'], -.01), 'chest', True)
    bone('head', c(j['neck1'], -.01), c(j['head1'], -.0), 'neck', True)
    for k, sx in (('L', 1), ('R', -1)):
        bone('clav.' + k, V(j['clav'], sx), V(j['shoulder'], sx), 'chest')
        bone('uarm.' + k, V(j['shoulder'], sx), V(j['elbow'], sx), 'clav.' + k, True)
        if split:      # 前腕を 2 つに分けて、ひねり（手首の回転）を肘から手首へ少しずつ配る
            mid = [(a + b) / 2 for a, b in zip(j['elbow'], j['wrist'])]
            bone('farm.' + k, V(j['elbow'], sx), V(mid, sx), 'uarm.' + k, True)
            bone('farm2.' + k, V(mid, sx), V(j['wrist'], sx), 'farm.' + k, True)
            bone('hand.' + k, V(j['wrist'], sx), V(j['tip'], sx), 'farm2.' + k, True)
        else:
            bone('farm.' + k, V(j['elbow'], sx), V(j['wrist'], sx), 'uarm.' + k, True)
            bone('hand.' + k, V(j['wrist'], sx), V(j['tip'], sx), 'farm.' + k, True)
        bone('thigh.' + k, V(j['hip'], sx), V(j['knee'], sx), 'pelvis')
        bone('shin.' + k, V(j['knee'], sx), V(j['ankle'], sx), 'thigh.' + k, True)
        bone('foot.' + k, V(j['ankle'], sx), V(j['toe'], sx), 'shin.' + k, True)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ar

def bone_len(ar, n): b = ar.data.bones[n]; return (b.tail_local - b.head_local).length

def aim(ar, name, d, head=None, face=None, roll=0.0):
    """骨 name を、向き d（世界座標）に向ける。head を決めなければ親のポーズから位置を引き継ぐ。
    face=(骨のなかの向き, 世界での向き) があれば、そのぶんだけ骨の軸まわりにひねる（手のひらを下に向けるなど）"""
    pb = ar.pose.bones[name]; b = pb.bone; rest = b.matrix_local
    rd = (rest.to_3x3() @ Vector((0, 1, 0))).normalized()
    R = rd.rotation_difference(Vector(d).normalized()).to_matrix() @ rest.to_3x3()
    dn = Vector(d).normalized()
    if face is not None:
        nl, nw = face; n_now = R @ nl
        a = n_now - dn * n_now.dot(dn); w = Vector(nw) - dn * Vector(nw).dot(dn)
        if a.length > 1e-6 and w.length > 1e-6:
            ang = a.angle(w); sgn = 1 if a.cross(w).dot(dn) >= 0 else -1
            roll = sgn * ang * roll if roll else sgn * ang
            R = Matrix.Rotation(roll, 3, dn) @ R
    if head is None:
        pm = pb.parent.matrix; pr = pb.parent.bone.matrix_local
        head = (pm @ pr.inverted() @ rest).translation
    pb.matrix = Matrix.Translation(head) @ R.to_4x4()
    bpy.context.view_layer.update()

def tilt(t, side=0.0):
    """前へ t 度かたむけた「上」の向き（正面は -Y）"""
    t = math.radians(t); return Vector((side, -math.sin(t), math.cos(t)))

def solve_arm(S, W, a, b, pole):
    """肩 S・手首 W・上腕 a・前腕 b・ひじの向きの目安 pole から、ひじの位置を返す"""
    d = W - S; D = d.length; u = d / D
    if D > (a + b) * .999: D = (a + b) * .999; W = S + u * D
    cs = (a * a + D * D - b * b) / (2 * a * D); sn = math.sqrt(max(0, 1 - cs * cs))
    p = Vector(pole) - u * Vector(pole).dot(u); p.normalize()
    return S + u * (a * cs) + p * (a * sn), W

POSE = {
    # lean＝背骨・胸・首・頭の前へのかたむき（度）、thigh＝ももの向き（開き）、wrist＝手首の目標（左 L の位置。右は x を反転）
    # がたす：ノート PC（こたつの上。キーボードの手前のふちが人から約 .72 m、キーの面 z≈.417）で原稿を打つ。上腕は体のそば（ひじは下・うしろ）、前腕を前へ
    'gatasu': dict(split=True, hy=-.14, pelvis=2, spine=20, chest=36, neck=42, head=28, clav=(-.05, -.14), thigh=.10, shin=(.04, -.30), foot=(.22, -.55, .75),
                   wrist_L=(.09, -.76, .50), wrist_R=(-.09, -.76, .50), pole_L=(.15, .6, -.8), pole_R=(-.15, .6, -.8), handpitch=.08),
    'chinko': dict(hy=-.10, pelvis=0, spine=9, chest=19, neck=22, head=6, clav=(.0, .0), thigh=.28, shin=(.10, -.34), foot=(.30, -.5, .8),
                   wrist_L=(.20, -.74, .445), wrist_R=(-.22, -.30, .39), pole_L=(.7, .3, -.7), pole_R=(-.8, .4, -.5), handpitch=-.10),
}

def pose(ar, key, j, s):
    P = POSE[key]; hz = j['sit_z']
    aim(ar, 'pelvis', tilt(P['pelvis']), head=Vector((0, P['hy'], hz)))
    aim(ar, 'spine', tilt(P['spine'])); aim(ar, 'chest', tilt(P['chest'])); aim(ar, 'neck', tilt(P['neck'])); aim(ar, 'head', tilt(P['head']))
    for k, sx in (('L', 1), ('R', -1)):
        # 鎖骨：まるい肩ぶん前・下へ
        cb = ar.data.bones['clav.' + k]; rd = (cb.tail_local - cb.head_local).normalized()
        aim(ar, 'clav.' + k, Vector((sx * abs(rd.x), rd.y + P['clav'][0], rd.z + P['clav'][1])))
        # 脚
        th = Vector((sx * P['thigh'], -1, .02)); aim(ar, 'thigh.' + k, th)
        aim(ar, 'shin.' + k, Vector((sx * P['shin'][0], -.93, P['shin'][1])))
        aim(ar, 'foot.' + k, Vector((sx * P['foot'][0], P['foot'][1], P['foot'][2])))
    # 腕：手首を目標に合わせ、手のひらは下へ（天板）か内がわ（もも）
    for k, sx in (('L', 1), ('R', -1)):
        S = ar.pose.bones['clav.' + k].tail.copy()
        a = bone_len(ar, 'uarm.' + k); b = bone_len(ar, 'farm.' + k) + (bone_len(ar, 'farm2.' + k) if 'farm2.' + k in ar.pose.bones else 0)
        Wt = Vector(P['wrist_' + k]); E, W = solve_arm(S, Wt, a, b, P['pole_' + k])
        on_thigh = abs(Wt.y) < .5
        aim(ar, 'uarm.' + k, E - S)
        palm_rest = ar.data.bones['hand.' + k].matrix_local.to_3x3().inverted() @ Vector((-sx, 0, 0))
        palm_w = Vector((0, 0, -1)) if not on_thigh else Vector((-sx * .5, 0, -.9))
        segs = ('farm', 'farm2') if 'farm2.' + k in ar.pose.bones else ('farm',)
        fr = (.25, .6) if len(segs) == 2 else (.45,)
        for sn, f in zip(segs, fr):
            fn_ = ar.data.bones[sn + '.' + k].matrix_local.to_3x3().inverted() @ Vector((-sx, 0, 0))
            aim(ar, sn + '.' + k, W - E, face=(fn_, palm_w), roll=f)
        hd = (W - E).normalized(); hd = Vector((hd.x * .6, hd.y, P['handpitch'])).normalized() if not on_thigh else Vector((sx * .0, -.9, -.4)).normalized()
        aim(ar, 'hand.' + k, hd, face=(palm_rest, palm_w))
        log(k, 'wrist err', round((ar.pose.bones[('farm2.' if 'farm2.' + k in ar.pose.bones else 'farm.') + k].tail - Wt).length, 3), 'reach', round((Wt - S).length, 3), 'a+b', round(a + b, 3))

# ---------- 取りこみ ----------
def import_person(path, key):
    j = J[key]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    ob = [o for o in new if o.type == 'MESH'][0]
    for o in new:
        if o is not ob: bpy.data.objects.remove(o)
    ob.parent = None; ob.name = 'tut_' + key
    bc, nm = find_tex(ob)
    bcs = small_image(bc, TEX, f'{WORK}/{key}_color.jpg', q=80)
    nms = small_image(nm, TEX, f'{WORK}/{key}_normal.jpg', noncolor=True, q=85)
    # 縮める・足の裏をそろえる
    me = ob.data; P = np.array([v.co[:] for v in me.vertices])
    h0 = P[:, 2].max() - P[:, 2].min(); s = j['H'] / h0
    M = Matrix.Scale(s, 4) ; T = Matrix.Translation((0, 0, -P[:, 2].min() * s))
    me.transform(T @ M); me.update()
    return ob, s * h0 / 1.894 * 0 + s, bcs, nms, h0

def weld(ob):
    """同じ位置の点を 1 つにする（UV は面ごとなので残る）。つなぎ目の点が別々に動いて裂けるのを防ぐ"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data); n = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(ob.data); bm.free(); ob.data.update()
    log('weld', n, '->', len(ob.data.vertices))

def fill_weights(ob):
    """重みのない点は、いちばん近い重みのある点から写す"""
    from mathutils.kdtree import KDTree
    vs = ob.data.vertices; ok = [v for v in vs if any(g.weight > 0 for g in v.groups)]
    kd = KDTree(len(ok)); [kd.insert(v.co, i) for i, v in enumerate(ok)]; kd.balance()
    n = 0
    for v in vs:
        if any(g.weight > 0 for g in v.groups): continue
        src = ok[kd.find(v.co)[1]]; n += 1
        for g in src.groups: ob.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    return n

def decimate(ob, target):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    md = ob.modifiers.new('dec', 'DECIMATE'); md.decimate_type = 'COLLAPSE'; md.ratio = min(1, target / n); md.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier='dec')
    return n, sum(len(p.vertices) - 2 for p in ob.data.polygons)

def make_material(key, bcs, nms):
    m = bpy.data.materials.new(f'mat_{key}'); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = bcs; L.new(t.outputs['Color'], b.inputs['Base Color'])
    tn = N.new('ShaderNodeTexImage'); tn.image = nms; nmn = N.new('ShaderNodeNormalMap'); nmn.inputs['Strength'].default_value = .8
    L.new(tn.outputs['Color'], nmn.inputs['Color']); L.new(nmn.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = .62; b.inputs['Metallic'].default_value = 0
    for sk in ('Specular IOR Level',):
        if sk in b.inputs: b.inputs[sk].default_value = .35
    return m

def build_one(key):
    C.new_scene()
    cush = C.scene_diff(C.seat_cushion, 'cush_b' if key == 'gatasu' else 'cush_a')
    ob, s, bcs, nms, h0 = import_person(f'{A_IN}/{key}.glb', key)
    j = J[key]
    # 骨の位置はもとの 1.89 m の値なので、かけた倍率 s をかける
    s0 = s
    ar = build_armature(j, s0, split=bool(POSE[key].get('split')))
    ob.data.materials.clear(); ob.data.materials.append(make_material(key, bcs, nms))
    weld(ob)
    n0, n1 = decimate(ob, TRIS[key]); log(key, 'tris', n0, '->', n1)
    if os.environ.get('DEBUG') == 'rest':
        return debug_rest(ob, ar, key)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active = ar
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    vg = [v for v in ob.data.vertices if not any(g.weight > 0 for g in v.groups)]
    log('verts without weights:', len(vg), 'of', len(ob.data.vertices))
    if vg: log('filled', fill_weights(ob))
    if os.environ.get('DEBUG') == 'weights': return debug_weights(ob, ar, key)
    bpy.context.view_layer.objects.active = ar; bpy.ops.object.mode_set(mode='POSE')
    if not os.environ.get('NOPOSE'): pose(ar, key, j, s0)
    if os.environ.get('DUMP'):
        for b in ar.pose.bones: log('  ', b.name, [round(x, 2) for x in b.head], [round(x, 2) for x in b.tail])
    bpy.ops.object.mode_set(mode='OBJECT')
    # 焼きこむ
    bpy.context.view_layer.objects.active = ob
    for md in list(ob.modifiers):
        if md.type == 'ARMATURE': bpy.ops.object.modifier_apply(modifier=md.name)
    ob.parent = None
    bpy.data.objects.remove(ar)
    for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
    bpy.ops.object.shade_smooth()
    me = ob.data; me.update()
    if key == 'gatasu':      # 手の位置（キーボードの面 z=.417・手前のふち y=-.76・キー y=-.775〜-.895・横 ±.14）に合っているか
        for nm, sg in (('L(+x)', 1), ('R(-x)', -1)):
            H = np.array([v.co[:] for v in me.vertices if v.co.y < -.62 and v.co.z < .56 and v.co.x * sg > 0 and v.co.z > .3])
            if len(H): log('hand', nm, 'n', len(H), 'x', H[:, 0].min().round(3), H[:, 0].max().round(3), 'y', H[:, 1].min().round(3), H[:, 1].max().round(3), 'z', H[:, 2].min().round(3), H[:, 2].max().round(3))
    # 書き出し
    C.OUT = A_OUT
    objs = [ob] + cush
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join(); ob.name = 'tut_' + key
    bpy.ops.export_scene.gltf(filepath=f'{A_OUT}/tut_{key}.glb', export_format='GLB', use_selection=True, export_apply=True,
                              export_yup=True, export_image_format='JPEG', export_jpeg_quality=82)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    P = np.array([(ob.matrix_world @ v.co)[:] for v in ob.data.vertices])
    log(f'tut_{key}: {tris} tris, {os.path.getsize(f"{A_OUT}/tut_{key}.glb") / 1024:.0f} KB, x {P[:,0].min():.2f}..{P[:,0].max():.2f} y {P[:,1].min():.2f}..{P[:,1].max():.2f} z {P[:,2].min():.2f}..{P[:,2].max():.2f}')

# ---------- 確認の絵 ----------
def wb_setup(w=700, h=900):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = w; sc.render.resolution_y = h
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    return sc

def cam_at(loc, target, ortho=None, lens=50):
    cam = bpy.data.cameras.new('c'); cam.lens = lens
    if ortho: cam.type = 'ORTHO'; cam.ortho_scale = ortho
    co = bpy.data.objects.new('c', cam); bpy.context.scene.collection.objects.link(co); bpy.context.scene.camera = co
    co.location = loc; co.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return co

def debug_rest(ob, ar, key):
    """骨の合わせ具合：点と骨の線を npz に書く（matplotlib で描く）"""
    P = np.array([v.co[:] for v in ob.data.vertices])
    bl = np.array([[*b.head_local[:], *b.tail_local[:]] for b in ar.data.bones])
    np.savez(f'{A_PREV}/rest_{key}.npz', P=P, B=bl, names=[b.name for b in ar.data.bones])

def debug_weights(ob, ar, key): log('weights debug not implemented')

def img_scene(path, loc, rot):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in new if o.parent is None]
    for r in roots:
        r.rotation_mode = 'XYZ'; r.location = loc; r.rotation_euler = (r.rotation_euler.x, r.rotation_euler.y, rot)
    return new

def drop_laptop(ob):
    """確認用：tut_clutter.glb のノート PC の面を消す（画面が相棒の反対を向いているので、向きを直した PC（FLIPLAP=<glb>）に置きかえて見るため）"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data)
    fs = [f for f in bm.faces if abs(f.calc_center_median().x - 3.02) < .17 and abs(f.calc_center_median().y - 2.9) < .13 and .399 < f.calc_center_median().z < .65
          and all(abs(v.co.x - 3.02) < .2 and abs(v.co.y - 2.9) < .16 for v in f.verts)]
    bmesh.ops.delete(bm, geom=fs, context='FACES'); bm.to_mesh(ob.data); bm.free(); log('dropped laptop faces', len(fs))

def clutter_scene(path, dx):
    """こたつの上の小物（ノート PC・原稿）。部屋の座標（相棒は x=2.15・z=2.9 で東＝+x を向く）を、人の座標（正面 -Y）へ回して置く"""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    if os.environ.get('FLIPLAP'):
        drop_laptop([o for o in new if o.type == 'MESH'][0])
        b2 = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.environ['FLIPLAP']); new += [o for o in bpy.data.objects if o not in b2]
    R = Euler((0, 0, math.radians(-90))).to_matrix().to_4x4()
    for o in new:
        if o.parent is None:
            o.rotation_mode = 'XYZ'; o.matrix_world = Matrix.Translation((dx, 0, 0)) @ R @ Matrix.Translation((-2.15, -2.9, 0)) @ o.matrix_world

def previews(keys):
    """古い人物（左）と新しい人物（右）を、こたつ（ゲームと同じ置き方：人の原点から正面へ 1.05 m が天板の中心）といっしょに並べて描く。
    ONLYNEW=1 なら新しい人物だけ大きく"""
    models = os.path.join(HERE, '../../assets/models'); old_dir = os.environ.get('OLD_DIR', '')
    only_new = bool(os.environ.get('ONLYNEW'))
    views = (('q', -35, 22, 3.0, 60), ('s', -90, 10, 3.0, 55), ('f', 0, 28, 2.6, 55), ('t', -35, 55, 2.6, 55), ('h', -25, 38, 1.5, 55))
    if not only_new: views = (('q', -14, 20, 3.4, 40), ('s', -90, 8, 3.4, 40), ('t', -8, 60, 3.0, 40))
    for key in keys:
        for view, az, el, dist, lens in views:
            C.new_scene()
            for dx, src in ((-1.9, f'{old_dir}/tut_{key}.glb'), (0 if only_new else 1.9, f'{A_OUT}/tut_{key}.glb')):
                if only_new and dx < 0: continue
                if not os.path.exists(src): continue
                img_scene(src, (dx, 0, 0), 0)
                img_scene(f'{models}/tut_kotatsu.glb', (dx, -1.05, 0), 0)
                if not os.environ.get('NOCLUTTER'): clutter_scene(f'{models}/tut_clutter.glb', dx)
            C.floor_plane(size=9, col='#8a735a')
            cx = 0 if only_new else 0
            C.lights_and_cam((cx, -.7 if view == 'h' else -.45, .45), dist * (.8 if only_new else 2.0), az, el, 1000 if only_new else 1500, 760, lens=lens)
            C.render(f'{A_PREV}/{"new" if only_new else "cmp"}_{key}_{view}.png'); log('wrote', view)

# ---------- ざぶとんの画像 ----------
def prep_cushion_textures():
    C.make_textures_cushion = True
    ca = C.t_fabric('#c7872a', '#8f5a1a', seed=41); cb = C.t_fabric('#2a4a7a', '#162a4c', seed=43)
    from PIL import Image
    for k, a in (('cush_a', ca), ('cush_b', cb)):
        p = f'{WORK}/tut_{k}.jpg'; Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(p, quality=76); C.TEXFILES[k] = p
        pn = f'{WORK}/tut_{k}_n.jpg'; Image.fromarray((np.clip(C.nrm_h(a.mean(axis=2), 2.0), 0, 1) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS).save(pn, quality=72); C.TEXFILES[k + '_n'] = pn

if __name__ == '__main__':
    only = os.environ.get('ONLY'); keys = [only] if only else ['gatasu', 'chinko']
    if os.environ.get('PREVIEW'): previews(keys); sys.exit(0)
    prep_cushion_textures()
    for k in keys: build_one(k)

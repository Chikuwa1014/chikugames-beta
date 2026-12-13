"""ちくわ君（敵）に骨と動きを付ける（β0.15.0）。
入力 assets/models/chikuwa_kun.glb（骨なし・chikuwa_kun.py の出力）→ 出力 assets/models/chikuwa_kun_rig.glb。
使い方：/tmp/bl/bvenv/bin/python dev/blender/chikuwa_rig.py <入力 GLB> <出力 GLB> <確認の絵のフォルダ>
骨（25 本）：背骨 root・spine1〜3・head、口 jaw_low・jaw_up、下の管の足 6 本×2 節（legN_1・legN_2）、上と横の大きな管 6 本（tubeN）。
重み：骨の線分までの距離で自分で配る（自動の重みは、ばらばらな管の多いこのメッシュでは破たんしやすいので使わない）。
  葉の骨（足・管）は届く範囲を決め、口のまわりは口の楕円で上あご・下あごへ。1 頂点 4 本まで。
動き（24fps・くり返す・最初と最後が同じポーズ）：idle 4 秒・walk 1.58 秒（38 コマ）・chase 0.92 秒（22 コマ）・catch 1.42 秒（34 コマ・くり返さない）。
座標は Blender（Z が上、正面は -Y）。"""
import bpy, sys, os, math, json, struct
import numpy as np
from mathutils import Vector, Matrix, Euler

a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
SRC, DST, PIC = a[0], a[1], a[2]
os.makedirs(PIC, exist_ok=True)
FPS = 24

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
sc = bpy.context.scene; sc.render.fps = FPS
n = len(ob.data.vertices)
co = np.empty(n * 3); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)

# ---------------------------------------------------------------- 骨の位置
BONES = {}   # 名前 -> dict(head, tail, parent, kind, R)
def add(name, head, tail, parent, kind, R=0.0):
    BONES[name] = dict(head=np.array(head, float), tail=np.array(tail, float), parent=parent, kind=kind, R=R)

add('root',   (0, 0, 0),    (0, 0, .30),  None,     'spine')
add('spine1', (0, 0, .30),  (0, 0, .75),  'root',   'spine')
add('spine2', (0, 0, .75),  (0, 0, 1.15), 'spine1', 'spine')
add('spine3', (0, 0, 1.15), (0, 0, 1.50), 'spine2', 'spine')
add('head',   (0, 0, 1.50), (0, 0, 1.91), 'spine3', 'spine')
# 口：メッシュの正面の穴（口の中の暗い部分）を調べて決めた。中心 (0, -0.25, 1.33)、高さ 1.0〜1.65、幅 ±0.25
MC = np.array([0.0, -0.20, 1.33]); MRX, MRZ = 0.34, 0.40
add('jaw_low', (0, -0.08, 1.30), (0, -0.48, 1.30), 'spine3', 'jaw')
add('jaw_up',  (0, -0.08, 1.40), (0, -0.48, 1.40), 'spine3', 'jaw')

# 下の管の足：床に付いている管の先（z<0.12 の頂点のかたまり）から、周りに 6 本
FEET = [(.48, .18), (0.0, .44), (-.30, .48), (-.44, -.14), (-.26, -.48), (.34, -.42)]
# 実際のメッシュの低い頂点に合わせて、足先を近くの頂点の平均へ寄せる
for i, (fx, fy) in enumerate(FEET):
    low = co[(co[:, 2] < .14) & (np.hypot(co[:, 0] - fx, co[:, 1] - fy) < .14)]
    if len(low): fx, fy = low[:, 0].mean(), low[:, 1].mean()
    r = math.hypot(fx, fy); d = np.array([fx, fy]) / r
    H = (d[0] * .22, d[1] * .22, .62); K = (d[0] * r * .92, d[1] * r * .92, .30); F = (fx, fy, .03)
    add(f'leg{i}_1', H, K, 'spine1', 'leg', .26)
    add(f'leg{i}_2', K, F, f'leg{i}_1', 'leg', .22)

# 上と横の大きな管：高い所（z>0.8）で、横へいちばん張り出した管の先を、角度 6 方向から探す
TUBES = []
ang = np.arctan2(co[:, 1], co[:, 0]); rad = np.hypot(co[:, 0], co[:, 1])
for i, a0 in enumerate([.0, 60, 120, 180, 240, 300]):
    a0r = math.radians(a0 + 10)
    dang = np.abs(np.arctan2(np.sin(ang - a0r), np.cos(ang - a0r)))
    msk = (dang < math.radians(32)) & (co[:, 2] > (.85 if i % 2 == 0 else 1.05))
    idx = np.where(msk)[0]
    top = idx[np.argsort(-rad[idx])[:25]]
    tip = co[top].mean(0)
    r = math.hypot(tip[0], tip[1]); d = np.array([tip[0], tip[1]]) / r
    base = (d[0] * .26, d[1] * .26, tip[2] - (tip[2] - .26 * 0) * .02)
    base = (d[0] * .26, d[1] * .26, tip[2] * .97)
    add(f'tube{i}', base, tuple(tip), 'spine2' if tip[2] < 1.2 else 'spine3', 'tube', .24)
    TUBES.append(tip)

# ---------------------------------------------------------------- 重み
names = list(BONES.keys())
def seg_dist(P, h, t):
    v = t - h; L2 = float(v @ v); s = np.clip(((P - h) @ v) / L2, 0, 1)
    q = h + s[:, None] * v
    return np.linalg.norm(P - q, axis=1), s
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

W = np.zeros((n, len(names)))
for j, nm in enumerate(names):
    b = BONES[nm]
    if b['kind'] == 'jaw': continue
    d, s = seg_dist(co, b['head'], b['tail'])
    w = 1.0 / (d + .04) ** 3
    if b['kind'] in ('leg', 'tube'):
        fall = np.clip(1 - d / b['R'], 0, 1) ** 2
        w = w * fall
        if nm.endswith('_1') or b['kind'] == 'tube':
            w = w * (0.04 + 0.96 * smooth(0.0, 0.6, s))   # 根もとは体の骨に任せる
    W[:, j] = w
# 口のまわり：口の楕円の内側（正面の殻だけ）を上あご・下あごへ
ex = (co[:, 0] - MC[0]) / MRX; ez = (co[:, 2] - MC[2]) / MRZ
m = 1 - np.clip(np.sqrt(ex * ex + ez * ez), 0, 1)
m = smooth(0.0, 0.55, m) * smooth(0.0, -0.18, co[:, 1] * 1.0 + 0.02 + 0.0)   # 前（y<0）の殻だけ
low = smooth(1.40, 1.26, co[:, 2])
jl = names.index('jaw_low'); ju = names.index('jaw_up')
rest = W.sum(1, keepdims=True); rest[rest == 0] = 1
Wn = W / rest * (1 - m[:, None])
Wn[:, jl] = m * low
Wn[:, ju] = m * (1 - low) * .8
# 上位 4 本だけ残して正規化
idx4 = np.argsort(-Wn, axis=1)[:, :4]
W4 = np.take_along_axis(Wn, idx4, 1)
W4[W4 < .02] = 0
W4 = W4 / W4.sum(1, keepdims=True)

# ---------------------------------------------------------------- 骨を作る
arm_d = bpy.data.armatures.new('rig'); arm = bpy.data.objects.new('Armature', arm_d); sc.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = {}
for nm in names:
    b = BONES[nm]; e = arm_d.edit_bones.new(nm)
    e.head = Vector(b['head']); e.tail = Vector(b['tail'])
    eb[nm] = e
for nm in names:
    p = BONES[nm]['parent']
    if p: eb[nm].parent = eb[p]; eb[nm].use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')
ob.parent = arm; ob.matrix_parent_inverse = Matrix.Identity(4)
mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
vgs = {nm: ob.vertex_groups.new(name=nm) for nm in names}
for k in range(4):
    for nm_i in range(len(names)):
        sel = np.where((idx4[:, k] == nm_i) & (W4[:, k] > 0))[0]
        for vi in sel: vgs[names[nm_i]].add([int(vi)], float(W4[vi, k]), 'REPLACE')
print('weights done; max bones/vertex', int((W4 > 0).sum(1).max()))

# ---------------------------------------------------------------- 動き
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
PB = arm.pose.bones
RREST = {nm: arm.data.bones[nm].matrix_local.to_3x3() for nm in names}
for nm in names: PB[nm].rotation_mode = 'XYZ'
legdir = {}
for i in range(6):
    h = BONES[f'leg{i}_1']['head']; legdir[i] = Vector((h[0], h[1], 0)).normalized()
tubes_i = list(range(6))

class Pose:
    def __init__(self): self.rot = {}; self.loc = {}; self.scl = {}
    def r(self, nm, rx=0, ry=0, rz=0):
        R = Euler((rx, ry, rz), 'XYZ').to_matrix()
        self.rot[nm] = (self.rot[nm] @ R) if nm in self.rot else R
    def axis(self, nm, ax, ang):
        R = Matrix.Rotation(ang, 3, ax)
        self.rot[nm] = (self.rot[nm] @ R) if nm in self.rot else R
    def t(self, nm, x=0, y=0, z=0):
        o = self.loc.get(nm, Vector()); self.loc[nm] = o + Vector((x, y, z))
    def s(self, nm, sxz):
        self.scl[nm] = sxz

def apply(p, frame):
    for nm in names:
        pb = PB[nm]; Rr = RREST[nm]
        R = p.rot.get(nm)
        loc = p.loc.get(nm, Vector())
        # 世界の向きで決めた回転・移動を、骨の局所の向きへ変える
        pb.rotation_euler = (Rr.inverted() @ R @ Rr).to_euler('XYZ') if R is not None else Euler((0, 0, 0))
        pb.location = Rr.inverted() @ loc
        sx = p.scl.get(nm, 1.0)
        pb.scale = Vector((sx, 1, sx))
        pb.keyframe_insert('rotation_euler', frame=frame); pb.keyframe_insert('location', frame=frame); pb.keyframe_insert('scale', frame=frame)

def ground(p, i, L, sw, lift1=.55, lift2=1.0, swing=.30):
    """足 i：持ち上げ L（0〜1）・前後の振り sw（-1 後ろ〜1 前）"""
    r = legdir[i]; tdir = Vector((0, 0, 1)).cross(r)
    p.axis(f'leg{i}_1', 'X', -sw * swing)
    p.axis(f'leg{i}_1', tdir, lift1 * L); p.axis(f'leg{i}_2', tdir, lift2 * L)

def tubes(p, ph, amp, fr=1):
    for i in tubes_i:
        p.r(f'tube{i}', amp * math.sin(fr * ph + i * 1.1), amp * .8 * math.sin(fr * ph * 2 + i * 2.3) * .5 + amp * .5 * math.cos(fr * ph + i * 1.7), amp * .3 * math.sin(fr * ph + i))

def jaw(p, o):
    """口の開き o（0 閉じる〜1 大きく）"""
    p.r('jaw_low', .85 * o); p.t('jaw_low', 0, -.02 * o, -.12 * o)
    p.r('jaw_up', -.30 * o); p.t('jaw_up', 0, 0, .03 * o)

def idle(k, N):
    ph = 2 * math.pi * k / N; p = Pose()
    b = math.sin(ph)
    p.s('spine2', 1 + .035 * b); p.s('spine3', 1 + .03 * math.sin(ph - .5)); p.s('spine1', 1 + .02 * b)
    p.t('root', 0, 0, .012 * b)
    p.r('spine1', .02 * math.sin(ph), .02 * math.sin(2 * ph)); p.r('spine2', .03 * math.sin(ph + .6)); p.r('spine3', .04 * math.sin(ph + 1.2), .03 * math.sin(ph))
    p.r('head', .03 * math.sin(ph + 2.0), .03 * math.cos(ph))
    tubes(p, ph, .14, 1)
    for i in range(6): ground(p, i, 0, 0)
    jaw(p, .16 + .16 * math.sin(2 * ph - 1.0) * .8 + .0)
    return p

def walk(k, N, big=1.0, fast=False):
    ph = 2 * math.pi * k / N; p = Pose()
    for i in range(6):
        pi_ = ph - i * (2 * math.pi / 6) * 1.0
        L = max(0.0, math.sin(pi_)) ** 0.8
        ground(p, i, L, -math.cos(pi_), swing=.32 * big)
    p.t('root', .035 * big * math.sin(ph), 0, .02 * big * math.cos(2 * ph))
    p.r('spine1', .05 * big * math.sin(2 * ph), .07 * big * math.sin(ph), .10 * big * math.sin(ph))
    p.r('spine2', .05 * big * math.sin(2 * ph - .6), .06 * big * math.sin(ph - .7), .10 * big * math.sin(ph - .8))
    p.r('spine3', .04 * big * math.sin(2 * ph - 1.2), .05 * big * math.sin(ph - 1.4), .10 * big * math.sin(ph - 1.6))
    p.r('head', .04 * big * math.sin(2 * ph - 1.8), 0, .06 * big * math.sin(ph - 2.4))
    p.s('spine2', 1 + .02 * math.sin(2 * ph)); p.s('spine3', 1 + .02 * math.sin(2 * ph - 1))
    tubes(p, ph, .12 * big, 2)
    return p

def chase(k, N):
    ph = 2 * math.pi * k / N
    p = walk(k, N, big=1.7)
    for nm, v in (('spine1', .07), ('spine2', .08), ('spine3', .08), ('head', .06)): p.r(nm, v)   # 前のめり
    p.t('root', 0, -.03, 0)
    o = .55 + .4 * math.sin(2 * ph - 1.0)
    p.rot.pop('jaw_low', None); p.rot.pop('jaw_up', None); p.loc.pop('jaw_low', None); p.loc.pop('jaw_up', None)
    jaw(p, o)
    return p

def curve(pts, u):
    for (u0, v0), (u1, v1) in zip(pts, pts[1:]):
        if u <= u1:
            t = (u - u0) / (u1 - u0) if u1 > u0 else 1; t = t * t * (3 - 2 * t); return v0 + (v1 - v0) * t
    return pts[-1][1]

def catch(k, N):
    u = k / N; p = Pose()
    s = curve([(0, 0), (.28, -1.0), (.46, 1.25), (.62, 1.0), (.82, .35), (1, 0)], u)   # 負＝ため（そる）、正＝飛びかかり
    o = curve([(0, .1), (.2, .7), (.46, 1.0), (.66, .85), (.85, .3), (1, .1)], u)
    f = max(0, s)
    back = max(0, -s)
    lean = .38 * s
    for nm, w in (('spine1', .2), ('spine2', .3), ('spine3', .3), ('head', .2)): p.r(nm, -lean * w * 2.2 if s < 0 else lean * w * 2.2)
    p.t('root', 0, -.28 * f + .08 * back, .06 * f - .03 * back)
    p.s('spine2', 1 + .05 * f); p.s('spine3', 1 + .05 * f - .03 * back)
    for i in range(6): ground(p, i, 0, 0.0)
    for i in range(6):
        p.axis(f'leg{i}_1', 'X', -.35 * f + .15 * back)
    for i in tubes_i:
        v = legdir[0]; tip_dir = Vector(BONES[f'tube{i}']['tail'] - BONES[f'tube{i}']['head']); tip_dir.z = 0; tip_dir.normalize()
        tdir = Vector((0, 0, 1)).cross(tip_dir)
        p.axis(f'tube{i}', tdir, -.5 * back + .55 * f)     # ためで管を後ろへ寄せ、飛びかかりで前へふくらむ（外向きへ）
        p.r(f'tube{i}', .25 * f * math.sin(i * 1.3 + 1))
    jaw(p, o)
    return p

ANIMS = [('idle', idle, 96, True), ('walk', walk, 38, True), ('chase', chase, 22, True), ('catch', catch, 34, False)]
acts = {}
arm.animation_data_create()
for nm, fn, N, loop in ANIMS:
    act = bpy.data.actions.new(nm); arm.animation_data.action = act
    for k in range(N + 1):
        kk = k if (loop is False or k < N) else 0
        apply(fn(kk, N) if k <= N else fn(0, N), k)
    act.use_fake_user = True; act.frame_range = (0, N)
    acts[nm] = (act, N)
    if hasattr(act, 'use_frame_range'): act.use_frame_range = True
    # 補間はなめらか（既定のベジェ）のまま
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- 確認の絵（ポーズごと）
def set_pose(nm, k):
    act, N = acts[nm]; arm.animation_data.action = act; sc.frame_set(int(k)); bpy.context.view_layer.update()

sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.device = 'CPU'
sc.render.resolution_x = sc.render.resolution_y = 512
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .37, .4, 1)
for ang_, e in ((0, 3), (2.2, 1.5), (-2.2, 1.2)):
    l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'SUN')); l.data.energy = e; l.rotation_euler = (math.radians(50), 0, ang_); sc.collection.objects.link(l)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
H = 1.91
def shoot(path, az):
    r = math.radians(az); d = H * 1.9
    cam.location = (math.sin(r) * d, -math.cos(r) * d, H * .55); cam.rotation_euler = (math.radians(90), 0, r)
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)

def sheet(nm, az, tag):
    act, N = acts[nm]
    for j in range(6):
        k = round(j * N / 6) if nm != 'catch' else round(j * N / 5.0 * (5 / 6.0) * 1.0 + (0 if j < 5 else 0)) if False else (round(j * N / 6))
        set_pose(nm, k); shoot(f'{PIC}/_{tag}_{j}.png', az)

if os.environ.get('NOPIC') != '1':
    for nm, az, tag in (('idle', 35, 'idle'), ('walk', 35, 'walk'), ('chase', 35, 'chase'), ('catch', 35, 'catch'), ('catch', 90, 'catch_side')):
        sheet(nm, az, tag)
    set_pose('idle', 0)

# ---------------------------------------------------------------- 書き出し
for o in bpy.context.scene.objects: o.select_set(False)
ob.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
# 絵用の物（光・カメラ）は書き出さない（use_selection）
arm.animation_data.action = acts['idle'][0]; sc.frame_set(0)
kw = dict(filepath=DST, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
          export_image_format='JPEG', export_jpeg_quality=82, export_skins=True, export_animations=True,
          export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_range=False,
          export_optimize_animation_size=True)
try:
    bpy.ops.export_scene.gltf(**kw)
except TypeError as e:
    print('opt', e); kw.pop('export_optimize_animation_size'); kw.pop('export_frame_range', None); bpy.ops.export_scene.gltf(**kw)
# 重み（WEIGHTS_0）を float から 0〜255 の整数（正規化）にして、約 0.39MB 減らす
def shrink_weights(path):
    import numpy as _np
    d = open(path, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]; js = json.loads(d[20:20 + jl])
    bo = 20 + jl; bl = struct.unpack('<I', d[bo:bo + 4])[0]; bin_ = bytearray(d[bo + 8:bo + 8 + bl])
    prim = js['meshes'][0]['primitives'][0]; ai = prim['attributes']['WEIGHTS_0']; ac = js['accessors'][ai]
    bv = js['bufferViews'][ac['bufferView']]; o, ln = bv.get('byteOffset', 0), bv['byteLength']
    w = _np.frombuffer(bytes(bin_[o:o + ln]), dtype='<f4').reshape(-1, 4)
    q = _np.round(w * 255).astype(int)
    for i in range(len(q)):   # 合計をちょうど 255 に
        diff = 255 - q[i].sum()
        if diff: q[i, int(_np.argmax(q[i]))] += diff
    nb = q.astype('u1').tobytes(); new = bytearray(); delta = ln - len(nb)
    for v in js['bufferViews']:
        vo = v.get('byteOffset', 0)
        if vo > o: v['byteOffset'] = vo - delta
    bv['byteLength'] = len(nb)
    out = bytes(bin_[:o]) + nb + bytes(bin_[o + ln:])
    ac['componentType'] = 5121; ac['normalized'] = True
    ac.pop('min', None); ac.pop('max', None)
    out += b'\0' * (-len(out) % 4)
    js['buffers'][0]['byteLength'] = len(out)
    js_b = json.dumps(js, separators=(',', ':')).encode(); js_b += b' ' * (-len(js_b) % 4)
    blob = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js_b) + 8 + len(out)) + struct.pack('<II', len(js_b), 0x4E4F534A) + js_b + struct.pack('<II', len(out), 0x004E4942) + out
    open(path, 'wb').write(blob)
shrink_weights(DST)
d = open(DST, 'rb').read(); jl_ = struct.unpack('<I', d[12:16])[0]; js = json.loads(d[20:20 + jl_])
print('size', len(d), 'animations', [x['name'] for x in js.get('animations', [])], 'skins', len(js.get('skins', [])), 'joints', len(js['skins'][0]['joints']) if js.get('skins') else 0)


# ---------------------------------------------------------------- 動画用のコマ（VIDEO=<フォルダ> のとき。ffmpeg で mp4 にする）
if os.environ.get('VIDEO'):
    VD = os.environ['VIDEO']; os.makedirs(VD, exist_ok=True)
    sc.cycles.samples = 16; sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception as e: print('denoise', e)
    sc.render.resolution_x, sc.render.resolution_y = 640, 480
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0)); fl = bpy.context.active_object
    fm = bpy.data.materials.new('floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.32, .32, .33, 1); fl.data.materials.append(fm)
    for o in list(sc.objects):
        if o.type == 'LIGHT': bpy.data.objects.remove(o)
    for loc, e_, sz in (((3, -4, 5), 600, 3), ((-4, -2, 3), 250, 3), ((0, 4, 4), 300, 3)):   # 主光・補助光・逆光
        L = bpy.data.objects.new('L', bpy.data.lights.new('L', 'AREA')); L.data.energy = e_; L.data.size = sz; L.location = loc
        d_ = Vector((0, 0, 1)) - Vector(loc); L.rotation_euler = d_.to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(L)
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.12, .13, .15, 1)
    cam.data.lens = 40; cam.location = (3.2, -5.2, 1.6)
    cam.rotation_euler = (Vector((0, 0, 1.0)) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
    for nm, N in (('idle', 96), ('walk', 38), ('chase', 22), ('catch', 34)):
        act, _ = acts[nm]; arm.animation_data.action = act
        for k in range(N + (1 if nm == 'catch' else 0)):
            sc.frame_set(k); bpy.context.view_layer.update()
            sc.render.filepath = f'{VD}/{nm}_{k:03d}.png'; bpy.ops.render.render(write_still=True)
    print('frames done')
    fl.hide_render = True

# ---------------------------------------------------------------- 骨だけの絵（骨の位置）
if os.environ.get('NOPIC') != '1':
    set_pose('idle', 0)
    mat_cache = {}
    def emat(name, col):
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = col; e.inputs[1].default_value = 3
        o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); return m
    COL = {'spine': (1, .9, .2, 1), 'jaw': (1, .15, .15, 1), 'leg': (.2, .8, 1, 1), 'tube': (.4, 1, .4, 1)}
    # 体はうすく透かす
    gm = bpy.data.materials.new('ghost'); gm.use_nodes = True; nt = gm.node_tree; nt.nodes.clear()
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); dif = nt.nodes.new('ShaderNodeBsdfDiffuse'); dif.inputs[0].default_value = (.7, .6, .5, 1)
    mx = nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .86
    o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(dif.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0])
    ob.data.materials.clear(); ob.data.materials.append(gm)
    for nm in names:
        b = BONES[nm]; h = Vector(b['head']); t = Vector(b['tail']); L = (t - h).length
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.035 if b['kind'] != 'jaw' else .04, radius2=.0, depth=L, location=(h + t) / 2)
        c = bpy.context.active_object; c.rotation_mode = 'QUATERNION'; c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(t - h)
        c.data.materials.append(emat(nm, COL[b['kind']]))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.03, location=h, segments=8, ring_count=6); s_ = bpy.context.active_object; s_.data.materials.append(c.data.materials[0])
    for k_, (az, tag) in enumerate(((0, 'front'), (90, 'side'))):
        shoot(f'{PIC}/_bones_{tag}.png', az)
print('done')

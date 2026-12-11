"""サイレント夜：地下2階（研究施設）の置き物。使い方: /tmp/bl/bvenv/bin/python b2.py <出力フォルダ>（ONLY=pod_full などで 1 つだけ）
単位 m・床 Z=0・原点は足元の中心・正面は Blender の -Y（ゲームでは +Z）。質感は灰色の塗装＋縦のすじ汚れ＋縁のはがれ＋法線（画像に焼く。reactor.py などと同じ）。
 pod_full / pod_empty : 冷凍ポッド（直径.9のガラスの筒・台座1.0角・高さ 2.44）。full は凍った研究員入り、empty は前のガラス戸が開いている（隠れ場所）
 freezer_container    : 冷凍コンテナ（幅1.2×奥行1.0×高さ1.06。前に観音開きの扉）
 crate_metal / crate_wood : 金属の箱（.9×.7×.7）と木箱（.8×.6×.6）
 terminal             : 制御室の立った端末（幅.7×奥行.5×高さ 1.1。傾いた画面の枠。画面の板（ゲーム側）が前に残る）
 rack                 : サーバーラック（幅.8×奥行.7×高さ 2.0。前面の LED はゲーム側）
 tank_frame           : 標本槽の台座・上蓋・柱・配管（.9角。ガラスの筒と液体はゲーム側。.25〜2.05 のあいだが空き）
 restraint_table      : 拘束台（.85×2.0×.8。ベルト・手かせつき）
 pipe_seg             : 天井の配管 1 区間（長さ 3.25、X 方向。高さ 2.4 と 2.33 の 2 本）
 nozzle               : 除染室の天井のノズル（ゲームの 2.8〜3.0 に合わせる）
 decon_floor          : 除染室の床の排水（中央の丸い排水口と周りの溝）。格子の板はゲーム側
props.py の道具を使う。"""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from props import *
import bmesh
from furniture import joinw, lump, tube
from reactor import lampmat, lens_mat

PAINT = '#8f989c'      # 地下2階の灰色の塗装
GRIME = ('#23262a', '#6a6e70')

def poly_obj(name, verts, faces, m=None):
    bm = bmesh.new(); vv = [bm.verts.new(v) for v in verts]
    for f in faces: bm.faces.new([vv[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    if m: ob.data.materials.append(m)
    return ob

def arc_shell(name, R, z0, z1, a0, a1, m, th=.012, n=24, hinge=None, swing=0.):
    """円筒の一部（角度は正面 -Y から、右 +X へ回る向き。度）。厚み th。hinge=(角度) の端を軸に swing 度だけ外（正面側）へ開く"""
    pts = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        pts.append((math.sin(a), -math.cos(a)))
    verts = []
    for (sx, sy) in pts:
        for r in (R, R - th):
            for z in (z0, z1): verts.append((sx * r, sy * r, z))
    if hinge is not None and swing:
        ha = math.radians(hinge); hx, hy = math.sin(ha) * R, -math.cos(ha) * R
        s = math.radians(swing); c, sn = math.cos(s), math.sin(s)
        nv = []
        for (x, y, z) in verts:
            dx, dy = x - hx, y - hy
            nv.append((hx + dx * c - dy * sn, hy + dx * sn + dy * c, z))
        verts = nv
    faces = []
    for i in range(n):
        b = i * 4; c = (i + 1) * 4   # 各列: outer z0, outer z1, inner z0, inner z1
        faces += [(b, c, c + 1, b + 1), (b + 2, b + 3, c + 3, c + 2), (b + 1, c + 1, c + 3, b + 3), (b, b + 2, c + 2, c)]
    faces += [(0, 1, 3, 2), (n * 4, n * 4 + 2, n * 4 + 3, n * 4 + 1)]
    ob = poly_obj(name, verts, faces, m)
    uv = ob.data.uv_layers.new(name='UVMap')     # u=角度/360（正面が 0）、v=高さ
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            vi = ob.data.loops[li].vertex_index
            uv.data[li].uv = ((a0 + (a1 - a0) * (vi // 4) / n) / 360.0, vi % 2)
    return ob

import numpy as np

def pnoise(seed, lo=2, hi=6, shape=(256, 256)):
    """継ぎ目なしの雑音(0..1)"""
    rng = np.random.default_rng(seed); h, w = shape
    ky = np.fft.fftfreq(h)[:, None] * h; kx = np.fft.fftfreq(w)[None, :] * w
    k = np.sqrt(kx ** 2 + ky ** 2) + 1e-6
    amp = np.where((k >= lo) & (k <= hi), 1 / k ** 1.0, 0)
    a = np.real(np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random(shape))))
    return (a - a.min()) / (a.max() - a.min() + 1e-9)

def sstep(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)

def frost_glass(name, full, seed):
    """ガラスのくもり（RGBA の画像。u=角度/360（正面が 0）、v=高さ）。ふちと下にくもりのまだら。full は前の窓の中央（顔〜胸）をうすくする"""
    H, W = 256, 256
    u = np.linspace(0, 1, W, endpoint=False)[None, :] * np.ones((H, 1))
    v = np.linspace(1, 0, H)[:, None] * np.ones((1, W))     # 画像の上が高い所（v=1）
    n1 = pnoise(seed, 2, 5, (H, W)); n2 = pnoise(seed + 1, 6, 18, (H, W))
    mott = n1 * .65 + n2 * .35
    edge = np.maximum(sstep(.3 - v, 0, .3), sstep(v - .88, 0, .12) * .8)           # 下と上のふち
    side = sstep(np.abs(((u + .5) % 1) - .5), .05, .35) * .55                       # 前から離れるほど（横と後ろ）くもる
    f = np.clip(sstep(mott + edge * .55 + side * .6, .55, .9) , 0, 1)
    f = np.clip(f + edge * .55, 0, 1)
    if full:
        d = np.abs(((u + .5) % 1) - .5)
        win = sstep(.16 - d, 0, .1) * sstep(1 - np.abs(v - .66) / .3, 0, .6)       # 前の窓（顔〜胸）
        f = f * (1 - win * .92)
        base_a = .22
    else:
        base_a = .12
    alpha = np.clip(base_a + f * (.6 if full else .5), 0, .92)
    rgb = np.array([.86, .93, .97]) * (.9 + .1 * n2[..., None])
    img = np.dstack([np.clip(rgb, 0, 1), alpha]).astype(np.float32)
    im = bpy.data.images.new(name, W, H, alpha=True)
    im.pixels.foreach_set(np.flipud(img).ravel()); im.pack()
    im.file_format = 'PNG'
    return im

def frost_glass_mat(name, im):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = im; t.extension = 'REPEAT'
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = .45
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m

def export_auto(name):
    """glass の RGBA 画像だけ PNG、ほかは JPEG にして書き出す"""
    for im in bpy.data.images:
        if im.name.startswith('glassfrost') or im.size[0] == 0: continue
        im.filepath_raw = f'{OUT}/_{im.name}.jpg'; im.file_format = 'JPEG'; im.save()
    bpy.ops.object.select_all(action='DESELECT')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_image_format='AUTO', export_jpeg_quality=85)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f'{name}: {tris} tris, {len(o.data.materials)} mats, dim {tuple(round(x,3) for x in o.dimensions)}')

def frost_pass(ob, res=512, top=.6, edge=.8, low=0., amount=.5, seed=1, hmax=1.0, k=1.0):
    """焼いた質感の上に、白い霜のまだら（上向きの面・角・下のほう）を重ねて焼き直す。法線にも霜の凹凸を足す"""
    m = ob.data.materials[0]; N = m.node_tree.nodes; L = m.node_tree.links
    bsdf = [n for n in N if n.type == 'BSDF_PRINCIPLED'][0]
    imgs = [n for n in N if n.type == 'TEX_IMAGE']
    ci = [n for n in imgs if 'DIFFUSE' in n.image.name]; ni = [n for n in imgs if 'NORMAL' in n.image.name]
    if not ci:   # 色がまだ画像でない材質（フタなど）は UV を作っておく
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003); bpy.ops.object.mode_set(mode='OBJECT')
    base = tuple(bsdf.inputs['Base Color'].default_value)
    tc = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 5 * k; n1.inputs['Detail'].default_value = 8; L.new(tc.outputs['Object'], n1.inputs['Vector'])
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 38 * k; n2.inputs['Detail'].default_value = 4; L.new(tc.outputs['Object'], n2.inputs['Vector'])
    gn = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(gn.outputs['Normal'], sep.inputs[0])
    zt = N.new('ShaderNodeMapRange'); zt.inputs['From Min'].default_value = .3; zt.inputs['From Max'].default_value = 1.0; zt.inputs['To Min'].default_value = 0; zt.inputs['To Max'].default_value = top
    L.new(sep.outputs['Z'], zt.inputs['Value'])
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = .03
    dt = N.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; L.new(bv.outputs['Normal'], dt.inputs[0]); L.new(gn.outputs['Normal'], dt.inputs[1])
    em = N.new('ShaderNodeMapRange'); em.inputs['From Min'].default_value = .99; em.inputs['From Max'].default_value = .85; em.inputs['To Min'].default_value = 0; em.inputs['To Max'].default_value = edge
    L.new(dt.outputs['Value'], em.inputs['Value'])
    sepp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sepp.inputs[0])
    lw = N.new('ShaderNodeMapRange'); lw.inputs['From Min'].default_value = 0; lw.inputs['From Max'].default_value = hmax; lw.inputs['To Min'].default_value = low; lw.inputs['To Max'].default_value = 0
    L.new(sepp.outputs['Z'], lw.inputs['Value'])
    a1 = N.new('ShaderNodeMath'); a1.operation = 'ADD'; L.new(zt.outputs['Result'], a1.inputs[0]); L.new(em.outputs['Result'], a1.inputs[1])
    a2 = N.new('ShaderNodeMath'); a2.operation = 'ADD'; L.new(a1.outputs[0], a2.inputs[0]); L.new(lw.outputs['Result'], a2.inputs[1])
    nm = N.new('ShaderNodeMath'); nm.operation = 'ADD'; L.new(n1.outputs['Fac'], nm.inputs[0]); L.new(n2.outputs['Fac'], nm.inputs[1]); nm.inputs[1].default_value = 0
    nm2 = N.new('ShaderNodeMath'); nm2.operation = 'MULTIPLY_ADD'; L.new(n2.outputs['Fac'], nm2.inputs[0]); nm2.inputs[1].default_value = .35; L.new(n1.outputs['Fac'], nm2.inputs[2])
    tot = N.new('ShaderNodeMath'); tot.operation = 'ADD'; L.new(nm2.outputs[0], tot.inputs[0]); L.new(a2.outputs[0], tot.inputs[1])
    rp = N.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = 1.0 - amount * .55 + .1; rp.color_ramp.elements[1].position = 1.0 - amount * .55 + .3
    L.new(tot.outputs[0], rp.inputs['Fac'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(rp.outputs['Color'], mx.inputs['Factor'])
    if ci: L.new(ci[0].outputs['Color'], mx.inputs['A'])
    else: mx.inputs['A'].default_value = base
    mx.inputs['B'].default_value = (.86, .92, .96, 1)
    L.new(mx.outputs['Result'], bsdf.inputs['Base Color'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .5; bump.inputs['Distance'].default_value = .01
    hh = N.new('ShaderNodeMath'); hh.operation = 'ADD'; L.new(rp.outputs['Color'], hh.inputs[0]); L.new(n2.outputs['Fac'], hh.inputs[1]); hh.inputs[1].default_value = 0
    L.new(rp.outputs['Color'], bump.inputs['Height'])
    if ni:
        nmn = N.new('ShaderNodeNormalMap'); L.new(ni[0].outputs['Color'], nmn.inputs['Color']); L.new(nmn.outputs[0], bump.inputs['Normal'])
    L.new(bump.outputs[0], bsdf.inputs['Normal'])
    nmat = bsdf.inputs['Roughness'].default_value
    imgs2 = {}
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 8
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    for kind in ('DIFFUSE', 'NORMAL'):
        img = bpy.data.images.new(f'{m.name}_F{kind}', res, res)
        if kind == 'NORMAL': img.colorspace_settings.name = 'Non-Color'
        tn = N.new('ShaderNodeTexImage'); tn.image = img; N.active = tn
        bpy.ops.object.bake(type=kind)
        imgs2[kind] = img
    m2 = bpy.data.materials.new(m.name + '_frost'); m2.use_nodes = True
    n2_ = m2.node_tree.nodes; l2 = m2.node_tree.links; b2_ = n2_['Principled BSDF']
    t1 = n2_.new('ShaderNodeTexImage'); t1.image = imgs2['DIFFUSE']; l2.new(t1.outputs['Color'], b2_.inputs['Base Color'])
    t2 = n2_.new('ShaderNodeTexImage'); t2.image = imgs2['NORMAL']; nmm = n2_.new('ShaderNodeNormalMap'); l2.new(t2.outputs['Color'], nmm.inputs['Color']); l2.new(nmm.outputs[0], b2_.inputs['Normal'])
    b2_.inputs['Roughness'].default_value = .8; b2_.inputs['Metallic'].default_value = .1
    ob.data.materials.clear(); ob.data.materials.append(m2)

def frostm(): return mat('mat_frost', hexc('#e6f2f8'), .9)

# ---------- 冷凍ポッド ----------
def pod(full):
    reset(); random.seed(31 if full else 32); m = M()
    parts = [cube('base', (1.0, 1.0, .16), (0, 0, .08), m['steel'], bevel=.015),
             cube('base2', (.94, .94, .04), (0, 0, .18), m['steel'], bevel=.01),
             cube('cap', (1.0, 1.0, .22), (0, 0, 2.33), m['steel'], bevel=.02),
             cyl('capcollar', .48, .05, (0, 0, 2.175), m['steel'], seg=20, bevel=0),
             cyl('basecollar', .48, .05, (0, 0, .225), m['steel'], seg=20, bevel=0)]
    for sgn in (-1, 1):   # 支柱（戸の縁）と後ろの柱
        for a in (50, 130):
            ar = math.radians(a * sgn)
            parts.append(cube('post', (.04, .04, 1.98), (math.sin(ar) * .47, -math.cos(ar) * .47, 1.2), m['steel'], bevel=.005, rot=(0, 0, -ar)))
    # 後ろの配管（天井へ）
    for x in (-.22, .22):
        parts.append(tube('pipe', (x, .36, 2.44), (x, .36, 3.0), .04, m['steel'], 10))
        parts.append(cyl('flange', .065, .02, (x, .36, 2.5), m['steel'], seg=12, bevel=0))
        parts.append(cyl('flange2', .065, .02, (x, .36, 2.92), m['steel'], seg=12, bevel=0))
    parts.append(tube('hose', (-.22, .36, .2), (-.22, .5, .12), .03, m['dark'], 8))
    joinw(parts, 'mat_pod_frame', hexc(PAINT), 512, k=1.4, hmax=2.5, less=.15, grime=GRIME)
    dark = mat('mat_pod_dark', hexc('#0e1011'), .4)
    # 前の飾り：銘板・ダイヤル・状態表示
    cube('plate', (.28, .008, .07), (-.2, -.503, .09), mat('mat_pod_tag', hexc('#c9c3a8'), .8), bevel=.002)
    cyl('dial', .05, .02, (.25, -.505, .09), dark, rot=(math.pi / 2, 0, 0), seg=16, bevel=0)
    cube('dial_n', (.004, .004, .035), (.25, -.516, .1), mat('mat_pod_nd', hexc('#d8d2c0'), .6), bevel=0, rot=(0, .6, 0))
    cube('disp', (.34, .012, .1), (0, -.503, 2.33), dark, bevel=.004)
    lamp = lampmat('mat_pod_lamp', '#ff3a22' if full else '#3aff7a', 1.2)
    cube('disp_l', (.3, .006, .06), (0, -.51, 2.33), lamp, bevel=0)
    # ガラス
    gl = frost_glass_mat('mat_pod_glass', frost_glass('glassfrost_' + ('full' if full else 'empty'), full, 5 if full else 8))
    if full:
        arc_shell('glass', .45, .2, 2.2, 0, 360, gl, n=30)
    else:
        arc_shell('glass', .45, .2, 2.2, 50, 310, gl, n=22)
        dr = arc_shell('door', .45, .2, 2.2, -50, 50, gl, n=8, hinge=50, swing=105)
        # 戸の持ち手（戸と同じだけ回す）
        s = math.radians(105); ha = math.radians(50); hx, hy = math.sin(ha) * .45, -math.cos(ha) * .45
        def rot(x, y): dx, dy = x - hx, y - hy; return (hx + dx * math.cos(s) - dy * math.sin(s), hy + dx * math.sin(s) + dy * math.cos(s))
        hxp, hyp = rot(-.02, -.462)
        cube('door_h', (.03, .03, .5), (hxp, hyp, 1.2), m['steel'], bevel=.004, rot=(0, 0, s))
        for z in (.35, 2.05):
            ex, ey = rot(math.sin(math.radians(-50)) * .45, -math.cos(math.radians(-50)) * .45)
            cube('door_rim', (.05, .03, .05), (ex, ey, z), m['steel'], bevel=.004)
    pf = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('mat_pod_frame')][0]
    frost_pass(pf, 256, top=.5, edge=.7, low=.7, amount=.55, seed=3, hmax=.6, k=1.4)
    if full: researcher()
    export_auto('pod_full' if full else 'pod_empty')
    for o in bpy.context.scene.objects: o.location.z += .0
    preview('pod_full' if full else 'pod_empty', 6.0, (0, 0, 1.2), -28, 8)

def researcher():
    """立ったまま凍った研究員（白衣・霜）。z=.2 が足元、正面 -Y。頭を少しうつむかせる"""
    coat = mat('mat_coat', hexc('#cdd5d8'), .8)
    skin = mat('mat_skin', hexc('#8fa0aa'), .7)
    pants = mat('mat_pants', hexc('#3c444c'), .8)
    hair = mat('mat_hair', hexc('#1b1613'), .9)
    shoe = mat('mat_shoe', hexc('#111314'), .6)
    z0 = .2
    for sx in (-1, 1):
        cube('shoe', (.1, .2, .06), (sx * .085, -.03, z0 + .03), shoe, bevel=.01)
        cyl('leg', .055, .78, (sx * .085, 0, z0 + .06 + .39), pants, seg=10, bevel=0)
    # 白衣：すそが広がる胴（楕円の筒）と上半身
    sk = cyl('skirt', 1, .6, (0, 0, z0 + .52), coat, seg=16, bevel=0); sk.scale = (.2, .14, 1)
    # すその先をすぼめる（上のほうを少し細く）
    bpy.context.view_layer.objects.active = sk
    for v in sk.data.vertices:
        if v.co.z > 0: v.co.x *= .86; v.co.y *= .9
    tr = cube('torso', (.37, .23, .5), (0, 0, z0 + 1.07), coat, bevel=.05)
    cube('collar', (.2, .18, .04), (0, -.01, z0 + 1.34), coat, bevel=.015)
    cube('seam', (.012, .006, .55), (0, -.118, z0 + .85), mat('mat_seam', hexc('#7e888e'), .9), bevel=0)    # 前の合わせ目
    cube('pocket', (.1, .008, .09), (-.12, -.118, z0 + .75), mat('mat_pocket', hexc('#aab4b8'), .9), bevel=.002)
    for sx in (-1, 1):   # 腕：肩から手までをだらりと
        tube('arm_u', (sx * .2, 0, z0 + 1.28), (sx * .235, -.04, z0 + .98), .045, coat, 10)
        tube('arm_l', (sx * .235, -.04, z0 + .98), (sx * .215, -.12, z0 + .74), .04, coat, 10)
        lump('hand', (sx * .21, -.135, z0 + .69), .045, .9, 1, 1.15, 3 + sx, .1, 2).data.materials.append(skin)
        lump('shoulder', (sx * .19, 0, z0 + 1.28), .06, 1, 1, .9, 8 + sx, .1, 2).data.materials.append(coat)
    tube('neck', (0, -.01, z0 + 1.34), (0, -.04, z0 + 1.42), .04, skin, 8)
    hd = lump('head', (0, -.075, z0 + 1.53), .115, .92, 1.0, 1.12, 5, .05, 3); hd.data.materials.append(skin)
    hd.rotation_euler.x = .35
    hr = lump('hair', (0, -.04, z0 + 1.58), .118, .95, 1.05, .75, 9, .08, 3); hr.data.materials.append(hair); hr.rotation_euler.x = .35
    # 閉じた目と口（うす暗い線）
    ln = mat('mat_face_ln', hexc('#2c3438'), .8)
    for sx in (-1, 1): cube('eye', (.035, .006, .006), (sx * .04, -.186, z0 + 1.51), ln, bevel=0, rot=(.35, 0, 0))
    cube('mouth', (.04, .006, .006), (0, -.19, z0 + 1.43), ln, bevel=0, rot=(.35, 0, 0))

# ---------- 冷凍コンテナ ----------
def freezer_container():
    reset(); random.seed(5); m = M()
    W, D, H = 1.2, 1.0, 1.0
    parts = [cube('body', (W, D, H), (0, 0, H / 2), m['steel'], bevel=.012),
             cube('base', (W + .02, D + .02, .06), (0, 0, .03), m['steel'], bevel=.008)]
    for i in range(7):    # 左右の側面のうねり（縦のリブ）
        y = -D / 2 + .1 + i * (D - .2) / 6
        for sx in (-1, 1): parts.append(cube('rib', (.025, .05, H - .16), (sx * (W / 2 + .008), y, H / 2), m['steel'], bevel=.006))
    for sx in (-1, 1):   # 観音扉の蝶番側のかど柱
        parts.append(cube('corner', (.05, .05, H), (sx * (W / 2 - .01), -D / 2 - .005, H / 2), m['steel'], bevel=.006))
    parts.append(cube('doorL', (.57, .02, H - .14), (-.29, -D / 2 - .008, H / 2), m['steel'], bevel=.008))
    parts.append(cube('doorR', (.57, .02, H - .14), (.29, -D / 2 - .008, H / 2), m['steel'], bevel=.008))
    body_ob = joinw(parts, 'mat_freezer', hexc('#98a2a6'), 512, k=1.5, hmax=1.0, less=.25, grime=GRIME)
    frost_pass(body_ob, 512, top=.5, edge=.8, low=.5, amount=.5, seed=4, hmax=.4, k=1.5)
    dark = mat('mat_frz_dark', hexc('#101213'), .4); ylw = mat('mat_frz_ylw', hexc('#c9a21a'), .5); blk = mat('mat_frz_blk', hexc('#16160f'), .6)
    # フタ（黄色）と、手前のふちの黄黒の帯
    cube('lid', (W + .03, D + .04, .06), (0, 0, H + .03), ylw, bevel=.01)
    for i in range(12):
        cube('hz', (.05, .01, .07), (-.55 + i * .1, -D / 2 - .0, .9), blk if i % 2 else ylw, bevel=0) if False else None
    for i in range(10):
        cube('hz', (.055, .008, .09), (-.5 + i * .11, -D / 2 - .022, .9), blk if i % 2 else ylw, bevel=0, rot=(0, .5, 0))
    # 扉のロックの棒と持ち手
    for sx in (-1, 1):
        for z in (.3, .6):
            cyl('latch', .014, .12, (sx * .035, -D / 2 - .03, z), dark, seg=8, bevel=0)
            cube('latch_h', (.05, .03, .016), (sx * .035, -D / 2 - .045, z + .05), dark, bevel=.004)
        for z in (.18, .72):
            cyl('hinge', .012, .08, (sx * .58, -D / 2 - .015, z), dark, seg=8, bevel=0)
    # 温度表示（表示窓）
    cube('disp_bz', (.22, .01, .1), (-.3, -D / 2 - .02, .8), dark, bevel=.004)
    cube('disp', (.18, .006, .07), (-.3, -D / 2 - .027, .8), lampmat('mat_frz_disp', '#7fd0ff', .9), bevel=0)
    # 雪の結晶の印（右の扉）
    wht = mat('mat_frz_snow', hexc('#d8e6ee'), .6)
    for a in (0, 60, 120):
        cube('sn', (.2, .006, .018), (.3, -D / 2 - .021, .72), wht, bevel=0, rot=(0, math.radians(a), 0))
    lid = [o for o in bpy.context.scene.objects if o.name.startswith('lid')][0]
    frost_pass(lid, 256, top=1.0, edge=.9, low=0, amount=.75, seed=5, hmax=1.0, k=1.5)
    export('freezer_container'); preview('freezer_container', 3.4, (0, 0, .5), -30, 18)

# ---------- 箱 ----------
def crate_metal():
    reset(); random.seed(6); m = M()
    W, D, H = .9, .7, .7
    parts = [cube('body', (W, D, H), (0, 0, H / 2), m['steel'], bevel=.012),
             cube('lid', (W + .02, D + .02, .04), (0, 0, H - .02), m['steel'], bevel=.01),
             cube('foot', (W + .02, D + .02, .05), (0, 0, .025), m['steel'], bevel=.008)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(cube('corner', (.06, .06, H - .05), (sx * (W / 2 - .0), sy * (D / 2 - .0), (H - .05) / 2 + .02), m['steel'], bevel=.008))
    for x in (-.28, 0, .28): parts.append(cube('rib', (.03, .012, H - .14), (x, -D / 2 - .006, H / 2), m['steel'], bevel=.004))
    joinw(parts, 'mat_crate_metal', hexc('#8b9496'), 512, k=1.5, hmax=.8, less=.2, grime=('#2a2218', '#6b5b3d'))
    dark = mat('mat_cm_dark', hexc('#101213'), .4); ylw = mat('mat_cm_ylw', hexc('#c9a21a'), .5)
    for sx in (-1, 1): cube('latch', (.06, .03, .035), (sx * .3, -D / 2 - .02, H - .1), dark, bevel=.005)
    cube('label', (.2, .006, .12), (.05, -D / 2 - .012, .35), mat('mat_cm_lbl', hexc('#d8d2b8'), .8), bevel=.002)
    cube('hz', (.2, .006, .03), (.05, -D / 2 - .014, .42), ylw, bevel=0)
    export('crate_metal'); preview('crate_metal', 3.0, (0, 0, .35), -30, 18)

def crate_wood():
    reset(); random.seed(7); m = M()
    W, D, H = .8, .6, .6
    parts = []
    for sy in (-1, 1):      # 前後の面：横板
        for i in range(5):
            parts.append(cube('pl', (W - .1, .018, .11), (0, sy * (D / 2 - .009), .055 + i * .1215), m['tag'], bevel=.003))
    for sx in (-1, 1):
        for i in range(5):
            parts.append(cube('pl', (.018, D - .1, .11), (sx * (W / 2 - .009), 0, .055 + i * .1215), m['tag'], bevel=.003))
        for sy in (-1, 1): parts.append(cube('post', (.06, .06, H), (sx * (W / 2 - .03), sy * (D / 2 - .03), H / 2), m['tag'], bevel=.004))
    parts.append(cube('top', (W, D, .03), (0, 0, H - .015), m['tag'], bevel=.003))
    parts.append(cube('brace', (.07, .014, .72), (0, -D / 2 - .004, H / 2), m['tag'], bevel=.003, rot=(0, math.atan2(W - .2, H - .1) * 1, 0)))
    parts.append(cube('brace2', (.07, .014, .72), (0, -D / 2 - .004, H / 2), m['tag'], bevel=.003, rot=(0, -math.atan2(W - .2, H - .1) * 1, 0)))
    joinw(parts, 'mat_crate_wood', hexc('#7a5a38'), 512, k=1.8, hmax=.6, less=.5, grime=('#1e1510', '#5a4630'))
    dk = mat('mat_cw_nail', hexc('#2a2c2e'), .5, .6)
    for sx in (-1, 1):
        for z in (.1, .3, .5): cyl('nail', .007, .006, (sx * (W / 2 - .03), -D / 2 - .012, z), dk, rot=(math.pi / 2, 0, 0), seg=6, bevel=0)
    cube('band', (W + .01, D + .01, .03), (0, 0, .1), mat('mat_cw_band', hexc('#555a5c'), .5, .6), bevel=.003)
    cube('stencil', (.2, .006, .08), (.1, -D / 2 - .01, .38), mat('mat_cw_st', hexc('#c8c2a8'), .8), bevel=0)
    export('crate_wood'); preview('crate_wood', 2.8, (0, 0, .3), -30, 18)

# ---------- 立った端末 ----------
def terminal():
    reset(); random.seed(9); m = M()
    th = math.atan2(.878, .479)          # 画面の面の傾き（X まわり）。法線は (0,-.878,.479)
    uy, uz = math.cos(th), math.sin(th)  # 画面の上向き (0,.479,.878)
    ny, nz = -math.sin(th), math.cos(th) # 法線
    cy, cz = -.26, 1.0                   # 画面の中心（ゲーム側の板）
    P0 = (cy - .012 * ny * -1 * -1, cz)  # 下の 2 行で面のすこし後ろ
    p0y, p0z = cy - .012 * ny, cz - .012 * nz
    def prof(t): return (p0y + t * uy, p0z + t * uz)
    f0, f1 = prof(-.2), prof(.28)
    wedge_pts = [(f0[0], f0[1]), (f1[0], f1[1]), (.2, f1[1] + .0), (.25, f0[1])]
    def ext(name, pts2, x0, x1, mm):
        v = []
        for (y, z) in pts2: v += [(x0, y, z), (x1, y, z)]
        n = len(pts2); faces = []
        for i in range(n):
            j = (i + 1) % n
            faces.append((i * 2, j * 2, j * 2 + 1, i * 2 + 1))
        faces.append(tuple(i * 2 for i in range(n))); faces.append(tuple(i * 2 + 1 for i in reversed(range(n))))
        return poly_obj(name, v, faces, mm)
    parts = [cube('body', (.7, .5, .82), (0, 0, .41 + .0), m['steel'], bevel=.012),
             cube('plinth', (.74, .54, .06), (0, 0, .03), m['steel'], bevel=.008),
             ext('head', wedge_pts, -.33, .33, m['steel'])]
    # 前のキーボード台（ななめ）
    parts.append(cube('shelf', (.6, .16, .03), (0, -.3, .78), m['steel'], bevel=.006, rot=(.18, 0, 0)))
    joinw(parts, 'mat_terminal', hexc('#8a9498'), 512, k=1.5, hmax=1.3, less=.2, grime=GRIME)
    dark = mat('mat_term_dark', hexc('#0e1011'), .4)
    # 画面の枠（画面の板はゲーム側。.5×.32）
    for sg in (-1, 1):
        cube('bz_u', (.62, .06, .035), (0, cy + sg * (.16 + .03) * uy, cz + sg * (.16 + .03) * uz), dark, bevel=.004, rot=(th, 0, 0))
        cube('bz_s', (.05, .32, .035), (sg * (.25 + .025), cy, cz), dark, bevel=.004, rot=(th, 0, 0))
    # キーパッド（4 けたの暗証番号のイメージ）・カード差込・ランプ・スピーカーの溝
    kp = mat('mat_term_key', hexc('#b8bcbc'), .4)
    cube('kp_base', (.22, .01, .3), (.17, -.253, .45), dark, bevel=.004)
    for r in range(4):
        for c in range(3): cube('key', (.05, .012, .04), (.17 + (c - 1) * .06, -.262, .55 - r * .065), kp, bevel=.005)
    cube('slot', (.16, .01, .018), (-.17, -.254, .55), dark, bevel=.002)
    cube('slot_e', (.18, .004, .004), (-.17, -.26, .575), mat('mat_term_ye', hexc('#c9a21a'), .5), bevel=0)
    for i, c in enumerate(('#3aff7a', '#ffb020', '#ff3a22')):
        cyl('lamp', .012, .008, (-.25 + i * .05, -.256, .42), lampmat('mat_term_l%d' % i, c, .8 if i == 0 else .0), rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
    for i in range(6): cube('grille', (.18, .004, .006), (-.17, -.254, .33 - i * .018), dark, bevel=0)
    for sx in (-1, 1):    # 側面の通気孔
        for i in range(6): cube('vent', (.004, .3, .01), (sx * .352, 0, .3 + i * .045), dark, bevel=0)
    # 後ろのケーブル
    tube('cable', (.15, .25, .1), (.25, .45, 0), .015, dark, 8)
    export('terminal'); preview('terminal', 3.6, (0, 0, .65), -30, 14)

# ---------- サーバーラック ----------
def rack():
    reset(); random.seed(11); m = M()
    W, D, H = .8, .7, 2.0
    parts = [cube('body', (W, D, H - .08), (0, 0, (H - .08) / 2 + .06), m['paint2'], bevel=.01),
             cube('top', (W + .02, D + .02, .05), (0, 0, H - .025), m['paint2'], bevel=.008),
             cube('foot', (W + .02, D + .02, .06), (0, 0, .03), m['paint2'], bevel=.006)]
    for sx in (-1, 1): parts.append(cube('rail', (.035, .02, H - .2), (sx * (W / 2 - .03), -D / 2 - .004, H / 2), m['paint2'], bevel=.004))
    joinw(parts, 'mat_rack', hexc('#6a7378'), 512, k=1.5, hmax=2.0, less=.1, grime=('#1a1c1e', '#5a5e60'))
    face = mat('mat_rack_face', hexc('#1b1f22'), .5, .3); face2 = mat('mat_rack_face2', hexc('#272d31'), .5, .3); dark = mat('mat_rack_dark', hexc('#08090a'), .4)
    yf = -D / 2 - .004
    for r in range(6):    # 6 段のサーバー（LED はゲーム側。.7+r*.16 が中心）
        z = .7 + r * .16
        cube('unit', (.72, .014, .135), (0, yf, z), face2, bevel=.003)
        for c in range(4):
            cube('bay', (.1, .006, .09), (.24 - c * .16 + .0, yf - .01, z - .002), dark, bevel=.002)
        cube('handle', (.5, .012, .01), (-.02, yf - .012, z - .055), mat('mat_rack_h', hexc('#6a7074'), .4, .6), bevel=.002) if False else None
    cube('lower', (.72, .014, .5), (0, yf, .33), face, bevel=.004)       # 下のパネル（ケーブル整理）
    for i in range(4): cube('lowv', (.14, .006, .4), (-.27 + i * .18, yf - .01, .33), dark, bevel=.002)
    cube('fanpanel', (.72, .014, .12), (0, yf, 1.66), face, bevel=.004)  # 上の通気
    for i in range(14): cube('vent', (.012, .006, .09), (-.32 + i * .049, yf - .01, 1.66), dark, bevel=0)
    # 前の上は看板用に平らにしておく（ゲーム側 y=1.85）
    cube('signpl', (.7, .012, .22), (0, yf, 1.86), face, bevel=.004)
    for sx in (-1, 1):   # 側面の通気孔・上のケーブル
        for i in range(10): cube('sv', (.004, .4, .012), (sx * (W / 2 + .003), 0, .8 + i * .08), dark, bevel=0)
    for x in (-.2, .1):
        tube('cab', (x, .2, H), (x + .05, .4, H + .0), .02, dark, 8)
    cube('trayrear', (.5, .3, .02), (0, .3, H + .01), mat('mat_rack_tray', hexc('#3a3f42'), .5, .5), bevel=.003)
    export('rack'); preview('rack', 4.0, (0, 0, 1.0), -28, 10)

# ---------- 標本槽の台座 ----------
def tank_frame():
    reset(); random.seed(13); m = M()
    parts = [cube('base', (.9, .9, .18), (0, 0, .09), m['steel'], bevel=.015),
             cube('base2', (.84, .84, .07), (0, 0, .215), m['steel'], bevel=.01),
             cube('top', (.9, .9, .2), (0, 0, 2.15), m['steel'], bevel=.015),
             cube('top2', (.84, .84, .04), (0, 0, 2.03), m['steel'], bevel=.01)]
    for sx in (-1, 1):
        for sy in (-1, 1): parts.append(tube('rod', (sx * .425, sy * .425, .25), (sx * .425, sy * .425, 2.05), .02, m['steel'], 8))
    for z in (.27, 2.01): parts.append(cyl('collar', .44, .035, (0, 0, z), m['steel'], seg=24, bevel=0) if False else torus('collar', .415, .028, (0, 0, z), m['steel']))
    # 上の配管（天井へ）
    for x in (-.2, .2):
        parts.append(tube('pipe', (x, .1, 2.25), (x, .1, 3.0), .045, m['steel'], 10))
        parts.append(cyl('flange', .07, .02, (x, .1, 2.3), m['steel'], seg=12, bevel=0))
        parts.append(cyl('flange2', .07, .02, (x, .1, 2.95), m['steel'], seg=12, bevel=0))
    parts.append(cyl('valve_s', .02, .18, (.2, .1, 2.6), m['steel'], rot=(0, math.pi / 2, 0), seg=8, bevel=0))
    parts.append(tube('drain', (-.3, .45, .1), (-.3, .6, .1), .04, m['steel'], 8))
    joinw(parts, 'mat_tank_frame', hexc('#7f8a8c'), 512, k=1.4, hmax=2.5, less=.2, grime=('#16241a', '#4a5a40'))
    dark = mat('mat_tk_dark', hexc('#0e1011'), .4)
    cube('panel', (.5, .01, .12), (0, -.452, .1), dark, bevel=.004)
    lamps = [lampmat('mat_tk_g', '#3aff7a', .8), lampmat('mat_tk_a', '#ffb020', .6), lampmat('mat_tk_r', '#ff3a22', .0)]
    for i in range(3): cyl('lamp', .012, .008, (-.15 + i * .075, -.458, .11), lamps[i], rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
    cyl('gauge', .042, .02, (.15, -.462, .11), dark, rot=(math.pi / 2, 0, 0), seg=16, bevel=0)
    cube('gauge_n', (.004, .004, .03), (.15, -.474, .115), mat('mat_tk_nd', hexc('#d8d2c0'), .6), bevel=0, rot=(0, -.5, 0))
    cube('tag', (.2, .006, .05), (0, -.452, 2.15), mat('mat_tk_tag', hexc('#c9c3a8'), .8), bevel=.002)
    wheel = torus('wheel', .045, .008, (.2, .1, 2.78), mat('mat_tk_wh', hexc('#8a1a14'), .5, .3))
    export('tank_frame'); preview('tank_frame', 5.5, (0, 0, 1.4), -28, 8)

# ---------- 拘束台 ----------
def restraint_table():
    reset(); random.seed(14); m = M()
    L = 1.9
    parts = [cube('deck', (.8, L, .06), (0, 0, .67), m['steel'], bevel=.01)]
    for sx in (-1, 1):
        for sy in (-1, 1): parts.append(cube('leg', (.06, .06, .64), (sx * .36, sy * .85, .32), m['steel'], bevel=.008))
        parts.append(cube('rail', (.04, L - .1, .04), (sx * .36, 0, .2), m['steel'], bevel=.006))
    for sy in (-1, 1): parts.append(cube('xbar', (.74, .04, .04), (0, sy * .85, .2), m['steel'], bevel=.006))
    parts.append(cube('foot', (.9, .08, .04), (0, -.85, .02), m['steel'], bevel=.006)); parts.append(cube('foot', (.9, .08, .04), (0, .85, .02), m['steel'], bevel=.006))
    joinw(parts, 'mat_rt_frame', hexc('#7f8a8c'), 512, k=1.4, hmax=.8, less=.15, grime=('#2a2218', '#6b5b3d'))
    pad = cube('pad', (.85, 2.0, .09), (0, 0, .755), mat('mat_rt_pad_', hexc('#3a4a44'), .8), bevel=.025)
    rust_weathered(pad, 'mat_rt_pad', hexc('#3e4d47'), 512, k=1.4, hmax=.5, less=.6, grime=('#1c1a14', '#4a4636'))
    belt = mat('mat_rt_belt', hexc('#1a1612'), .7); stl = mat('mat_rt_buckle', hexc('#8a8f90'), .4, .8)
    for y in (-.5, -.1, .35, .75):    # ベルト（胸・腰・もも・足首）
        cube('belt', (.92, .075, .012), (0, y, .805), belt, bevel=.003)
        cube('belt_s', (.012, .075, .12), (.455, y, .74), belt, bevel=.003); cube('belt_s', (.012, .075, .12), (-.455, y, .74), belt, bevel=.003)
        cube('buckle', (.05, .05, .02), (.15, y, .812), stl, bevel=.004)
    # 手かせ（両側）と短い鎖
    for sx in (-1, 1):
        cyl('cuff', .045, .06, (sx * .48, -.2, .8), stl, rot=(0, math.pi / 2, 0), seg=14, bevel=0)
        for i in range(3): cyl('chain', .012, .035, (sx * (.56 + i * .02), -.2, .78 - i * .06), stl, rot=(0, math.pi / 2 * (i % 2), 0), seg=6, bevel=0)
    cube('pillow', (.5, .22, .06), (0, .83, .83), mat('mat_rt_pil', hexc('#2e3b36'), .9), bevel=.02)
    # しみ（赤黒い・平らに）
    bl = mat('mat_rt_stain', hexc('#3a0d0d'), .35)
    for i, (x, y, r) in enumerate([(.1, -.3, .12), (-.15, .15, .09), (.2, .55, .1), (-.1, -.7, .07)]):
        ob = lump('stain', (x, y, .8), r, 1.2, .9, .05, 80 + i, .6, 2); ob.data.materials.append(bl)
    export('restraint_table'); preview('restraint_table', 4.8, (0, 0, .5), -40, 28)

# ---------- 天井の配管 ----------
def pipe_seg():
    reset(); random.seed(15); m = M()
    L = 3.25
    parts = []
    for (y, z) in ((0, 2.4), (-.14, 2.33)):
        parts.append(cyl('pipe', .07, L, (0, y, z), m['steel'], rot=(0, math.pi / 2, 0), seg=14, bevel=0))
        for x in (-L / 2 + .03, L / 2 - .03):
            parts.append(cyl('fl', .095, .03, (x, y, z), m['steel'], rot=(0, math.pi / 2, 0), seg=14, bevel=0))
    for x in (-1.0, .9):    # つり金具（天井まで）
        parts.append(cube('clamp', (.06, .3, .03), (x, -.07, 2.45), m['steel'], bevel=.004))
        parts.append(tube('rod', (x, -.07, 2.46), (x, -.07, 3.0), .012, m['steel'], 6))
    parts.append(cube('plate', (.1, .1, .01), (-1.0, -.07, 2.995), m['steel'], bevel=0)); parts.append(cube('plate', (.1, .1, .01), (.9, -.07, 2.995), m['steel'], bevel=0))
    joinw(parts, 'mat_pipe', hexc('#868f92'), 512, k=1.4, hmax=3.0, less=.1, grime=('#2a2218', '#6b5b3d'))
    # 弁・圧力計・色帯
    ylw = mat('mat_pp_y', hexc('#c9a21a'), .5); red = mat('mat_pp_r', hexc('#8a1a14'), .5)
    cyl('band', .074, .07, (-.4, 0, 2.4), ylw, rot=(0, math.pi / 2, 0), seg=14, bevel=0)
    cyl('band', .074, .07, (.45, -.14, 2.33), red, rot=(0, math.pi / 2, 0), seg=14, bevel=0)
    cyl('valve', .016, .12, (.3, 0, 2.5), m['dark'], seg=8, bevel=0); torus('wheel', .045, .008, (.3, 0, 2.57), red)
    export('pipe_seg'); preview('pipe_seg', 4.6, (0, 0, 2.5), -25, 5)

# ---------- 除染室の天井のノズル・床の排水 ----------
def nozzle():
    reset(); m = M(); ste = mat('mat_nz_steel', hexc('#9ba3a7'), .35, .8); dk = mat('mat_nz_dark', hexc('#101213'), .4)
    cyl('plate', .13, .02, (0, 0, 2.99), ste, seg=16, bevel=0)
    cyl('pipe', .03, .12, (0, 0, 2.93), ste, seg=10, bevel=0)
    cyl('flange', .05, .02, (0, 0, 2.86), ste, seg=12, bevel=0)
    cyl('neck', .035, .06, (0, 0, 2.82), ste, seg=10, bevel=0)
    # シャワーヘッド（ゲームの高さ 2.8〜3.0 に収める）
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=.16, radius2=.045, depth=.08, location=(0, 0, 2.77)); c = bpy.context.active_object; c.name = 'head'
    finish(c, ste, 0)
    cyl('face', .15, .012, (0, 0, 2.728), dk, seg=20, bevel=0)
    for i in range(8):   # 噴き出し口の点
        a = i * math.pi / 4
        cyl('hole', .012, .014, (math.sin(a) * .09, math.cos(a) * .09, 2.725), ste, seg=6, bevel=0)
    cyl('hole', .012, .014, (0, 0, 2.725), ste, seg=6, bevel=0)
    export('nozzle'); preview('nozzle', 1.0, (0, 0, 2.8), -30, -20)

def decon_floor():
    reset(); random.seed(17); m = M()
    parts = []
    # 中央の丸い排水口（格子は黒い溝のあるフタ）
    parts.append(cyl('ring', .42, .03, (0, 0, .02), m['steel'], seg=28, bevel=.004))
    # 周りの溝のふち（5.6 角の外側に、低い鉄の枠）
    S = 5.6; w = .06
    for sg in (-1, 1):
        parts.append(cube('edge_x', (S + .1, w, .035), (0, sg * (S / 2 + .02), .0175), m['steel'], bevel=.006))
        parts.append(cube('edge_y', (w, S + .1, .035), (sg * (S / 2 + .02), 0, .0175), m['steel'], bevel=.006))
    joinw(parts, 'mat_decon_floor', hexc('#7f8a8c'), 512, k=1.2, hmax=.1, less=.1, grime=('#2a2218', '#6b5b3d'))
    dk = mat('mat_df_dark', hexc('#080909'), .5); ylw = mat('mat_df_y', hexc('#c9a21a'), .5)
    cyl('drain_in', .36, .02, (0, 0, .03), dk, seg=28, bevel=0)
    for i in range(7): cube('slat', (.7, .035, .02), (0, -.3 + i * .1, .045), mat('mat_df_s', hexc('#6a7074'), .4, .7), bevel=0)
    for i in range(28):  # 床の黄色い警告の印（角に）
        pass
    for sx in (-1, 1):
        for sy in (-1, 1):
            for k in range(4): cube('hz', (.25, .09, .006), (sx * (S / 2 - .4), sy * (S / 2 - .3 - k * .18), .004), ylw if k % 2 == 0 else dk, bevel=0)
    export('decon_floor'); preview('decon_floor', 14, (0, 0, 0), -20, 55)

if __name__ == '__main__':
    import os
    o = os.environ.get('ONLY')
    jobs = [('pod_full', lambda: pod(True)), ('pod_empty', lambda: pod(False)), ('freezer_container', freezer_container), ('crate_metal', crate_metal), ('crate_wood', crate_wood),
            ('terminal', terminal), ('rack', rack), ('tank_frame', tank_frame), ('restraint_table', restraint_table), ('pipe_seg', pipe_seg), ('nozzle', nozzle), ('decon_floor', decon_floor)]
    for n, f in jobs:
        if not o or o == n: f()

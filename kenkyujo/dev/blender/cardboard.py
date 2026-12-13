"""サイレント夜：段ボール箱 2 種（地下3階の倉庫に積む）。使い方: /tmp/bl/bvenv/bin/python cardboard.py <出力フォルダ>（ONLY=cardboard_a などで 1 つだけ）
単位 m・床 Z=0・原点は底の中心・正面は Blender の -Y（ゲームでは +Z）。大きさは幅 .78 × 奥行 .48 × 高さ .58（ふたのかたむきも .58 以内）。
 cardboard_a : ふつうの箱。ガムテープが上（ふたの合わせめ）と両はしの側面に、角が少しつぶれ、矢印・割れ物マーク・白いラベル
 cardboard_b : 湿って下が黒ずみ、角がへこみ、ふたが少し浮いた箱
茶色のクラフト紙：細かい縦すじ（段ボールの波）・色むら・角の白っぽいこすれ。画像（色は 512・法線は 256）に焼いて JPEG で GLB に入れる。
使い方は `js/game.js` の「倉庫：ロッカー・棚」（横 2 × 3 段 = 6 個で 1 山、3 山で 18 個）。"""
import sys, math, os
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from props import *
import bmesh

W, D, H = .78, .48, .58

def body_obj(name, h, dents, sag=0.0):
    """角が少しつぶれた箱の本体（bmesh で分割して頂点を動かす）"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(W, D, h), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=7, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z + h / 2        # z は 0〜h
        if sag:                                          # 湿って下がふくらむ
            k = 1 + sag * (1 - z / h) ** 2
            x *= k; y *= k
        for (cx, cy, cz, r, amt) in dents:
            d = math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2)
            if d < r:
                f = (1 - d / r) ** 2 * amt
                # 角から箱の中心へ押し込む
                x += -math.copysign(1, cx) * f * .8; y += -math.copysign(1, cy) * f * .8; z += -f * (1 if cz > h / 2 else -1) * .8
        v.co = (x, y, z - h / 2)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    ob.location = (0, 0, h / 2)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=True)
    md = ob.modifiers.new('bv', 'BEVEL'); md.width = .006; md.segments = 2; md.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier='bv')
    for p in ob.data.polygons: p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=math.radians(40))
    return ob

def flat(name, pts, loc_y, thick, m):
    """XZ 平面の多角形（正面 -Y に向けて thick だけ出っぱる）。pts は (x, z)"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, 0, z)) for x, z in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    vv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, -thick, 0), verts=vv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    ob.location = (0, loc_y, 0); ob.data.materials.append(m)
    return ob

def arrow(x, z, s, ink, y):
    """上向き矢印（軸と三角の頭）"""
    return [flat('arrow', [(x - .012 * s, z), (x + .012 * s, z), (x + .012 * s, z + .09 * s), (x - .012 * s, z + .09 * s)], y, .0015, ink),
            flat('arrow_h', [(x - .045 * s, z + .09 * s), (x + .045 * s, z + .09 * s), (x, z + .16 * s)], y, .0015, ink)]

def glass_mark(x, z, s, ink, y):
    """割れ物マーク（グラスの絵）"""
    return [flat('g_cup', [(x - .05 * s, z + .15 * s), (x + .05 * s, z + .15 * s), (x + .012 * s, z + .075 * s), (x - .012 * s, z + .075 * s)], y, .0015, ink),
            flat('g_stem', [(x - .008 * s, z + .02 * s), (x + .008 * s, z + .02 * s), (x + .008 * s, z + .08 * s), (x - .008 * s, z + .08 * s)], y, .0015, ink),
            flat('g_base', [(x - .04 * s, z), (x + .04 * s, z), (x + .04 * s, z + .016 * s), (x - .04 * s, z + .016 * s)], y, .0015, ink),
            flat('g_box1', [(x - .065 * s, z - .012 * s), (x + .065 * s, z - .012 * s), (x + .065 * s, z - .004 * s), (x - .065 * s, z - .004 * s)], y, .0015, ink),
            flat('g_box2', [(x - .065 * s, z + .17 * s), (x + .065 * s, z + .17 * s), (x + .065 * s, z + .178 * s), (x - .065 * s, z + .178 * s)], y, .0015, ink)]

def label(x, z, w, h, y, paper, ink, lines=4, tilt=0.0):
    parts = [cube('label', (w, .003, h), (x, y - .0015, z), paper, bevel=.0005, rot=(0, tilt, 0))]
    for i in range(lines):
        lw = w * (.7 if i % 2 else .5)
        parts.append(cube('ln', (lw, .0035, .007), (x - w / 2 + .012 + lw / 2, y - .003, z + h / 2 - .025 - i * h / (lines + 1.2)), ink, bevel=0))
    for i in range(9):    # バーコードふう
        parts.append(cube('bar', (.004 + (i % 3) * .002, .0035, .022), (x + w / 2 - .075 + i * .0075, y - .003, z - h / 2 + .022), ink, bevel=0))
    return parts

def kraft_bake(ob, name, base_dark, base_light, res=512, nres=256, damp=0.0, scuff=1.0, seed=0.):
    """クラフト紙の色・法線を Cycles で画像に焼く（縦すじ＝段ボールの波・色むら・角のこすれ・湿りの黒ずみ）"""
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links
    for n in list(N):
        if n.type != 'OUTPUT_MATERIAL': N.remove(n)
    bsdf = N.new('ShaderNodeBsdfPrincipled'); L.new(bsdf.outputs[0], N['Material Output'].inputs[0])
    tc0 = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed, seed * .7, seed * 1.3); L.new(tc0.outputs['Object'], mp.inputs['Vector'])
    gn = N.new('ShaderNodeNewGeometry'); nsep = N.new('ShaderNodeSeparateXYZ'); L.new(gn.outputs['Normal'], nsep.inputs[0])
    osep = N.new('ShaderNodeSeparateXYZ'); L.new(tc0.outputs['Object'], osep.inputs[0])
    def math_(op, a, b=None, clamp=False):
        n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    def noise(sc, det=6, rg=.55):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = rg
        L.new(mp.outputs[0], n.inputs['Vector']); return n.outputs['Fac']
    def ramp(src, a, b, ca=None, cb=None):
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = a; r.color_ramp.elements[1].position = b
        if ca: r.color_ramp.elements[0].color = (*hexc(ca), 1); r.color_ramp.elements[1].color = (*hexc(cb), 1)
        L.new(src, r.inputs['Fac']); return r.outputs['Color']
    def mixc(f, a, b):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(f, x.inputs['Factor'])
        for key, v in (('A', a), ('B', b)):
            if isinstance(v, tuple): x.inputs[key].default_value = v
            else: L.new(v, x.inputs[key])
        return x.outputs['Result']
    # 段ボールの波（面の向きで縦すじの向きを決める：正面 → x、側面 → y、上 → x）
    ax, ay, az = (math_('ABSOLUTE', nsep.outputs[i]) for i in range(3))
    coord = math_('ADD', math_('ADD', math_('MULTIPLY', osep.outputs['X'], math_('ADD', ay, az)), math_('MULTIPLY', osep.outputs['Y'], ax)), 0.0)
    flute = math_('ADD', math_('MULTIPLY', math_('SINE', math_('MULTIPLY', coord, 2 * math.pi * 75)), .5), .5)
    # 色：むらと波
    big = noise(4, 6); mid = noise(22, 5); fine = noise(160, 3)
    tone = math_('ADD', math_('MULTIPLY', big, .55), math_('ADD', math_('MULTIPLY', mid, .25), math_('MULTIPLY', flute, .18)))
    col = ramp(tone, .3, .85, base_dark, base_light)
    # 繊維のざらつき
    col = mixc(math_('MULTIPLY', ramp(fine, .4, .7), .25), col, (*hexc(base_dark), 1))
    # 湿り：下ほど黒く、しみ状
    if damp:
        low = N.new('ShaderNodeMapRange'); low.inputs['From Min'].default_value = .0; low.inputs['From Max'].default_value = .38
        low.inputs['To Min'].default_value = 1.0; low.inputs['To Max'].default_value = -.25; L.new(osep.outputs['Z'], low.inputs['Value'])
        stain = math_('ADD', low.outputs['Result'], math_('MULTIPLY', math_('SUBTRACT', noise(6, 6), .5), .9))
        blot = ramp(math_('MULTIPLY', stain, damp), .25, .65)
        col = mixc(blot, col, (*hexc('#1a120a'), 1))
        # 上のほうのうすい水じみ
        wet = ramp(math_('ADD', noise(3.2, 5), math_('MULTIPLY', osep.outputs['Z'], -.25)), .45, .8)
        col = mixc(math_('MULTIPLY', wet, .35), col, (*hexc('#6b4a28'), 1))
    # 角・縁の白っぽいこすれ
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = .014
    dt = N.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; L.new(bv.outputs['Normal'], dt.inputs[0]); L.new(gn.outputs['Normal'], dt.inputs[1])
    em = N.new('ShaderNodeMapRange'); em.inputs['From Min'].default_value = .99; em.inputs['From Max'].default_value = .86; em.inputs['To Min'].default_value = 0; em.inputs['To Max'].default_value = 1
    L.new(dt.outputs['Value'], em.inputs['Value'])
    sc_ = ramp(math_('MULTIPLY', em.outputs['Result'], noise(70, 4)), .08 / max(scuff, .1), .3)
    col = mixc(math_('MULTIPLY', sc_, .8), col, (*hexc('#d9c4a0'), 1))
    L.new(col, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .88; bsdf.inputs['Metallic'].default_value = 0
    height = math_('ADD', math_('MULTIPLY', flute, .8), math_('MULTIPLY', fine, .5))
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .7; bump.inputs['Distance'].default_value = .002
    L.new(height, bump.inputs['Height']); L.new(bump.outputs[0], bsdf.inputs['Normal'])
    ob.data.materials.clear(); ob.data.materials.append(m)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'
    sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False
    imgs = {}
    for kind, r_ in (('DIFFUSE', res), ('NORMAL', nres)):
        img = bpy.data.images.new(f'{name}_{kind}', r_, r_)
        if kind == 'NORMAL': img.colorspace_settings.name = 'Non-Color'
        tn = N.new('ShaderNodeTexImage'); tn.image = img; N.active = tn
        bpy.ops.object.bake(type=kind)
        imgs[kind] = img
    m2 = bpy.data.materials.new(name + '_baked'); m2.use_nodes = True
    n2 = m2.node_tree.nodes; l2 = m2.node_tree.links; b2 = n2['Principled BSDF']
    t1 = n2.new('ShaderNodeTexImage'); t1.image = imgs['DIFFUSE']; l2.new(t1.outputs['Color'], b2.inputs['Base Color'])
    t2 = n2.new('ShaderNodeTexImage'); t2.image = imgs['NORMAL']; nm = n2.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = .8
    l2.new(t2.outputs['Color'], nm.inputs['Color']); l2.new(nm.outputs[0], b2.inputs['Normal'])
    b2.inputs['Roughness'].default_value = .9; b2.inputs['Metallic'].default_value = 0
    ob.data.materials.clear(); ob.data.materials.append(m2)

def join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    return objs[0]

def cardboard_a():
    reset(); ink = mat('mat_cb_ink', hexc('#2a241c'), .9)
    tape = mat('mat_cb_tape', hexc('#b99a62'), .3); paper = mat('mat_cb_label', hexc('#d8d4c6'), .8)
    body = body_obj('body', H, [(W / 2, -D / 2, H, .12, .026)])      # 手前右上の角が少しつぶれる
    kraft_bake(body, 'mat_cardboard_a', '#8d6334', '#b98a50', seed=1.3)
    y = -D / 2 - .0
    cube('seam', (W - .02, .004, .002), (0, 0, H + .0005), ink, bevel=0)
    cube('tape_top', (W - .01, .055, .003), (0, 0, H + .0012), tape, bevel=.0008)
    for sx in (-1, 1):
        cube('tape_side', (.003, .055, .2), (sx * (W / 2 + .0012), 0, H - .097), tape, bevel=.0008)
    cube('tape_front', (.055, .003, .12), (-.2, -D / 2 - .0012, H - .06), tape, bevel=.0008)
    arrow(-.27, .12, 1.0, ink, y - .0005); arrow(-.17, .12, 1.0, ink, y - .0005)
    glass_mark(.22, .1, 1.0, ink, y - .0005)
    label(.12, .38, .24, .15, y - .0005, paper, ink, tilt=.03)
    export('cardboard_a'); preview('cardboard_a', 3.0, (0, 0, .3), -32, 18)

def cardboard_b():
    reset(); ink = mat('mat_cb_ink', hexc('#2a241c'), .9)
    paper = mat('mat_cb_label', hexc('#bdb59c'), .85); dark = mat('mat_cb_dark', hexc('#120d08'), .9)
    bh = .53
    body = body_obj('body', bh, [(-W / 2, -D / 2, bh, .2, .05), (W / 2, D / 2, .12, .15, .04), (-W / 2, D / 2, bh * .5, .12, .02)], sag=.014)
    lid = cube('lid', (W + .004, D + .004, .02), (0, 0, 0), mat('tmp', hexc('#996633'), .9), bevel=.004)
    lid.rotation_euler = (.04, .012, .004); lid.location = (0, 0, .552 + .0096 + .0)
    bpy.context.view_layer.objects.active = lid; bpy.ops.object.transform_apply(location=True, rotation=True)
    kraft = join([body, lid])
    kraft_bake(kraft, 'mat_cardboard_b', '#7a5530', '#a97b47', damp=1.2, scuff=1.3, seed=7.1)
    cube('inner', (W - .03, D - .03, .004), (0, 0, bh + .0005), dark, bevel=0)
    y = -D / 2 - .003
    arrow(.25, .16, .9, ink, y); label(-.18, .33, .22, .13, y, paper, ink, lines=3, tilt=-.04)
    export('cardboard_b'); preview('cardboard_b', 3.0, (0, 0, .3), -32, 18)

if __name__ == '__main__':
    only = os.environ.get('ONLY')
    for n, f in (('cardboard_a', cardboard_a), ('cardboard_b', cardboard_b)):
        if not only or only == n: f()

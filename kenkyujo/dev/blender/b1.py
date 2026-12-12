"""サイレント夜：地下1階（外向けの先進科学の研究フロア。企業「ネリテック」の見学者向け）の置き物。
使い方: /tmp/bl/bvenv/bin/python b1.py <出力フォルダ>（ONLY=ctable などで 1 つだけ）
単位 m・床 Z=0・原点は足元の中心・正面は Blender の -Y（ゲームでは ry=0 のとき +Z）。
質感：きれいな白い樹脂・白い塗装・つや消しのアルミ・青いアクセント（#2a7bd6）。そこに、うっすらしたほこりと、ところどころ小さな血のあとを画像に焼く（JPEG）。
 elev_door     : エレベーターの扉（枠・2 枚の扉・呼び出しボタン。壁側が Blender +Y。ry=π で北の壁に付ける）
 chikuwa_model : 展示ロビーの台座とちくわの模型（台座の上面 .9、ちくわは高さ 1.05 に X 方向）
 ctable / chair: 会議室の長机（3.4×1.0、天板の上面 .77）といす（座面 .45。正面 -Y）
 whiteboard    : ホワイトボードの枠・キャスター付きの台（板は 2.6×1.2、中心の高さ 1.6。壁側が +Y。文字はゲーム側のポスター）
 desk_clean    : クリーンルームの作業台（1.6×.6、天板の上面 .9）
 arm_base / arm_j / arm_j2 : 工房のロボットアーム（台座・関節 1・関節 2。原点はそれぞれの回転の軸）
 acase         : 展示ケースの台（上面 .85）とガラスの枠の柱。ガラスの箱はゲーム側
 arm_ctl       : アームの操作盤（.6×.4×1.1。上面の中央は、ランプ armLamp（ゲーム側）のために空ける）
 cabinet       : データ室のキャビネット（幅 1.8×奥行 .5×高さ 2.0。ry=π/2 で東向き）
 desk_pc       : データ室の机（1.4×.7、天板の上面 .78）と PC（画面の板はゲーム側）
 locker_white  : 白いロッカー（.6×.6×2.0）
 stairs        : 地上への階段 7 段（幅 1.6、段ごとに奥行 .28・高さ .12+.18i）
props.py の道具を使う。"""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from props import *
import bmesh
from furniture import tube
from reactor import lampmat

WHITE = '#eef1f4'

def Ms():
    return dict(
        alu=mat('mat_alu', hexc('#b4bcc2'), .45, .6),
        blue=mat('mat_blue', hexc('#2a7bd6'), .4),
        blueglow=mat('mat_blue_glow', hexc('#1a4a88'), .4, 0, emit=hexc('#2a7bd6')),
        dk=mat('mat_dk', hexc('#1c2228'), .45, .1),
        wh=mat('mat_wh', hexc(WHITE), .35),
        red=mat('mat_red_btn', hexc('#b8231a'), .4),
        fabric=mat('mat_fabric', hexc('#2a6fc0'), .85),
        rub=mat('mat_rubber', hexc('#15181b'), .8))

def joinp(parts):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    return parts[0]

def clean_bake(parts, name, base=WHITE, res=512, k=1.0, dust=1.0, blood=1.0, seed=0., hmax=1.0,
               dustcol='#c9c1ad', up=True, rough=.4, metal=0., bumpk=1.0, colfn=None, bumpsc=70, bloodcols=('#4a0b0b', '#7d1212')):
    """白い塗装＋ほこり＋小さな血のあとを、ノイズで作って UV 展開し、画像（色・法線）に焼く"""
    ob = joinp(parts) if len(parts) > 1 else parts[0]
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links
    for n in list(N):
        if n.type != 'OUTPUT_MATERIAL': N.remove(n)
    bsdf = N.new('ShaderNodeBsdfPrincipled'); L.new(bsdf.outputs[0], N['Material Output'].inputs[0])
    tc0 = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (k, k, k); mp.inputs['Location'].default_value = (seed, seed * .7, seed * 1.3)
    L.new(tc0.outputs['Object'], mp.inputs['Vector']); tc = mp
    def noise(sc, det=6, rg=.55):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = rg
        L.new(tc.outputs[0], n.inputs['Vector']); return n
    def ramp(src, a, b, cola=None, colb=None):
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = a; r.color_ramp.elements[1].position = b
        if cola: r.color_ramp.elements[0].color = (*hexc(cola), 1); r.color_ramp.elements[1].color = (*hexc(colb), 1)
        L.new(src, r.inputs['Fac']); return r
    def mul(a, b):
        mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'
        if isinstance(a, float): mm.inputs[0].default_value = a
        else: L.new(a, mm.inputs[0])
        if isinstance(b, float): mm.inputs[1].default_value = b
        else: L.new(b, mm.inputs[1])
        return mm.outputs[0]
    def mix(f, a, b):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(f, x.inputs['Factor'])
        if isinstance(a, tuple): x.inputs['A'].default_value = a
        else: L.new(a, x.inputs['A'])
        if isinstance(b, tuple): x.inputs['B'].default_value = b
        else: L.new(b, x.inputs['B'])
        return x.outputs['Result']
    gn = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(gn.outputs['Normal'], sep.inputs[0])
    sepo = N.new('ShaderNodeSeparateXYZ'); L.new(tc0.outputs['Object'], sepo.inputs[0])
    # ほこり：上向きの面・低いところ・ノイズのまだら
    dn = ramp(noise(5, 8).outputs['Fac'], .42, .78)
    if up:
        zt = N.new('ShaderNodeMapRange'); zt.inputs['From Min'].default_value = .1; zt.inputs['From Max'].default_value = 1.0; zt.inputs['To Min'].default_value = .25; zt.inputs['To Max'].default_value = 1.0
        L.new(sep.outputs['Z'], zt.inputs['Value']); upf = zt.outputs['Result']
    else:
        upf = 1.0
    lw = N.new('ShaderNodeMapRange'); lw.inputs['From Min'].default_value = 0; lw.inputs['From Max'].default_value = hmax; lw.inputs['To Min'].default_value = 1.0; lw.inputs['To Max'].default_value = .55
    L.new(sepo.outputs['Z'], lw.inputs['Value'])
    df = mul(mul(dn.outputs['Color'], upf), lw.outputs['Result'])
    df = mul(df, .55 * dust)
    # 縁のうす汚れ
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = .02 / k
    dt = N.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; L.new(bv.outputs['Normal'], dt.inputs[0]); L.new(gn.outputs['Normal'], dt.inputs[1])
    em = N.new('ShaderNodeMapRange'); em.inputs['From Min'].default_value = .99; em.inputs['From Max'].default_value = .9; em.inputs['To Min'].default_value = 0; em.inputs['To Max'].default_value = 1
    L.new(dt.outputs['Value'], em.inputs['Value'])
    ef = mul(mul(em.outputs['Result'], ramp(noise(40, 3).outputs['Fac'], .35, .6).outputs['Color']), .5 * dust)
    c = colfn(dict(N=N, L=L, tc=tc, noise=noise, ramp=ramp, mix=mix, mul=mul)) if colfn else (*hexc(base), 1)   # colfn：木目・大理石などの下地の色（f1.py）
    c = mix(df, c, (*hexc(dustcol), 1))
    c = mix(ef, c, (*hexc('#9a9484'), 1))
    # 小さな血のあと：まだらの場所（大きなノイズ）の中だけ、細かい点。少しだけ縦にたれる
    if blood > 0:
        zone = ramp(noise(2.3, 3).outputs['Fac'], .61, .65).outputs['Color']
        pts = ramp(noise(26, 3).outputs['Fac'], .55, .6).outputs['Color']
        st = N.new('ShaderNodeMapping'); st.inputs['Scale'].default_value = (1, 1, .22); L.new(tc.outputs[0], st.inputs['Vector'])
        sn = N.new('ShaderNodeTexNoise'); sn.inputs['Scale'].default_value = 60; sn.inputs['Detail'].default_value = 2; L.new(st.outputs[0], sn.inputs['Vector'])
        drip = ramp(sn.outputs['Fac'], .6, .66).outputs['Color']
        bf = mul(zone, N.new('ShaderNodeMath').outputs[0]) if False else None
        mx = N.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; L.new(pts, mx.inputs[0]); L.new(drip, mx.inputs[1])
        bfac = mul(mul(zone, mx.outputs[0]), min(1.0, blood))
        bcol = ramp(noise(30, 2).outputs['Fac'], .3, .7, *bloodcols).outputs['Color']
        c = mix(bfac, c, bcol)
    L.new(c, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough; bsdf.inputs['Metallic'].default_value = metal
    # 法線の凹凸（ごく控えめ）
    bn = noise(bumpsc, 4, .6)
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .12 * bumpk; bump.inputs['Distance'].default_value = .004
    L.new(bn.outputs['Fac'], bump.inputs['Height']); L.new(bump.outputs[0], bsdf.inputs['Normal'])
    ob.data.materials.clear(); ob.data.materials.append(m)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'
    sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False
    imgs = {}
    for kind in ('DIFFUSE', 'NORMAL'):
        img = bpy.data.images.new(f'{name}_{kind}', res, res if kind == 'DIFFUSE' else res // 2 if False else res)
        if kind == 'NORMAL': img.colorspace_settings.name = 'Non-Color'
        tn = N.new('ShaderNodeTexImage'); tn.image = img; N.active = tn
        bpy.ops.object.bake(type=kind)
        imgs[kind] = img
    m2 = bpy.data.materials.new(name + '_baked'); m2.use_nodes = True
    n2 = m2.node_tree.nodes; l2 = m2.node_tree.links; b2 = n2['Principled BSDF']
    t1 = n2.new('ShaderNodeTexImage'); t1.image = imgs['DIFFUSE']; l2.new(t1.outputs['Color'], b2.inputs['Base Color'])
    t2 = n2.new('ShaderNodeTexImage'); t2.image = imgs['NORMAL']; nm = n2.new('ShaderNodeNormalMap'); l2.new(t2.outputs['Color'], nm.inputs['Color']); l2.new(nm.outputs[0], b2.inputs['Normal'])
    b2.inputs['Roughness'].default_value = rough; b2.inputs['Metallic'].default_value = metal
    ob.data.materials.clear(); ob.data.materials.append(m2)
    return ob

def hollow_tube(name, ro, ri, length, loc, m, seg=28, part='all'):
    """X 方向の筒（外 ro・内 ri・長さ length）。両端はふち"""
    bm = bmesh.new(); rings = []
    for x in (-length / 2, length / 2):
        rr = []
        for r in (ro, ri):
            rr.append([bm.verts.new((x, math.cos(2 * math.pi * i / seg) * r, math.sin(2 * math.pi * i / seg) * r)) for i in range(seg)])
        rings.append(rr)
    for i in range(seg):
        j = (i + 1) % seg
        if part in ('all', 'outer'): bm.faces.new([rings[0][0][i], rings[0][0][j], rings[1][0][j], rings[1][0][i]])      # 外
        if part in ('all', 'rest'):
            bm.faces.new([rings[0][1][j], rings[0][1][i], rings[1][1][i], rings[1][1][j]])      # 内
            bm.faces.new([rings[0][1][i], rings[0][1][j], rings[0][0][j], rings[0][0][i]])      # 左のふち
            bm.faces.new([rings[1][0][i], rings[1][0][j], rings[1][1][j], rings[1][1][i]])      # 右のふち
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.location = loc
    for p in me.polygons: p.use_smooth = (part != 'rest')
    ob.data.materials.append(m)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True)
    return ob

def rbox(name, size, loc, m, bevel=.004):
    return cube(name, size, loc, m, bevel)

# ---------- エレベーターの扉 ----------
def elev_door():
    reset(); m = Ms(); W = m['wh']
    fr = [cube('jamb', (.08, .08, 2.3), (sx * .74, -.02, 1.15), W, .006) for sx in (-1, 1)]
    fr.append(cube('header', (1.56, .08, .09), (0, -.02, 2.255), W, .006))
    fr.append(cube('callplate', (.14, .03, .34), (.97, -.005, 1.1), W, .008))
    fr.append(cube('sill', (1.3, .1, .02), (0, -.03, .01), W, .004))
    clean_bake(fr, 'mat_elev_frame', WHITE, 512, k=1.0, hmax=2.3, seed=1.3)
    dr = [cube('door', (.6, .04, 2.2), (sx * .305, -.02, 1.1), m['alu'], .004) for sx in (-1, 1)]
    clean_bake(dr, 'mat_elev_door', '#c3c9ce', 512, k=1.0, hmax=2.2, seed=4.1, rough=.42, metal=.55, dust=.8, blood=1.0)
    for sx in (-1, 1):
        cube('stripe', (.5, .006, .025), (sx * .305, -.042, 1.0), m['blue'], 0)
        cube('edge', (.012, .006, 2.1), (sx * .02, -.042, 1.1), m['blue'], 0)
    cube('disp', (.4, .012, .05), (0, -.066, 2.26), m['dk'], .002); cube('disp_l', (.26, .004, .014), (0, -.074, 2.26), m['blueglow'], 0)
    for z, mm in ((1.16, m['blueglow']), (1.04, m['alu'])):
        cyl('btn', .022, .012, (.97, -.027, z), mm, rot=(math.pi / 2, 0, 0), seg=16, bevel=0)
    cube('call_led', (.05, .006, .008), (.97, -.022, 1.3), m['blueglow'], 0)
    export('elev_door'); preview('elev_door', 5, (0, 0, 1.2), -25, 10)

# ---------- ちくわの模型と台座 ----------
def chikuwa_model():
    reset(); m = Ms(); W = m['wh']
    ps = [cube('plinth', (.78, .78, .8), (0, 0, .42), W, .01), cube('top', (.82, .82, .05), (0, 0, .875), W, .01)]
    clean_bake(ps, 'mat_pedestal', WHITE, 512, k=1.2, hmax=.9, seed=2.2, blood=1.0)
    cube('base', (.84, .84, .035), (0, 0, .0175), m['alu'], .004)
    cube('reveal', (.745, .745, .03), (0, 0, .85), m['blueglow'], 0)
    cube('plate', (.28, .008, .09), (0, -.392, .5), m['alu'], .002); cube('plate_l', (.22, .004, .008), (0, -.397, .52), m['blue'], 0)
    for sx in (-.2, .2):
        cube('cradle', (.06, .14, .045), (sx, 0, .925), m['alu'], .004)
    cream = mat('mat_chikuwa_cream', hexc('#F3DDB2'), .5)
    hollow_tube('chikuwa_in', .11, .05, .6, (0, 0, 1.05), cream, 28, 'rest')
    tb = hollow_tube('chikuwa', .11, .05, .6, (0, 0, 1.05), m['wh'], 28, 'outer')
    clean_bake([tb], 'mat_chikuwa', '#E9A55B', 512, k=2.2, dust=3.2, dustcol='#B8661F', up=True, hmax=2.2, blood=0, rough=.33, bumpk=.8)
    export('chikuwa_model'); preview('chikuwa_model', 2.8, (0, 0, .75), -35, 14)

# ---------- 会議室：長机・いす ----------
def ctable():
    reset(); m = Ms(); W = m['wh']
    ps = [cube('top', (3.4, 1.0, .05), (0, 0, .745), W, .02)]
    for sx in (-1, 1):
        ps.append(cube('leg', (.07, .78, .72), (sx * 1.5, 0, .36), W, .008))
    ps.append(cube('apron', (2.9, .06, .12), (0, .3, .66), W, .006))
    clean_bake(ps, 'mat_ctable', WHITE, 512, k=.7, hmax=.8, seed=3.7, blood=1.0)
    for sx in (-1, 1):
        cube('foot', (.12, .9, .03), (sx * 1.5, 0, .015), m['alu'], .004)
    cube('inlay', (2.2, .03, .003), (0, -.4, .7715), m['blue'], 0)
    cube('port', (.34, .2, .005), (0, 0, .7725), m['dk'], .002)
    for i in range(3): cyl('outlet', .02, .006, (-.09 + i * .09, 0, .777), m['alu'], seg=14, bevel=0)
    export('ctable'); preview('ctable', 5.5, (0, 0, .5), -30, 22)

def chair():
    reset(); m = Ms(); W = m['wh']
    ps = [cube('back', (.42, .05, .38), (0, .2, .7), W, .02, rot=(math.radians(-8), 0, 0)),
          cube('seatshell', (.44, .44, .03), (0, 0, .415), W, .012)]
    clean_bake(ps, 'mat_chair', WHITE, 256, k=2.2, hmax=.9, seed=5.2, blood=1.0)
    cube('cushion', (.4, .4, .05), (0, 0, .455), m['fabric'], .02)
    cube('backpad', (.36, .02, .3), (0, .168, .7), m['fabric'], .01, rot=(math.radians(-8), 0, 0))
    for sx in (-1, 1): cube('neck', (.03, .05, .22), (sx * .13, .19, .52), m['alu'], .004, rot=(math.radians(-8), 0, 0))
    cyl('col', .025, .3, (0, 0, .25), m['alu'], seg=12, bevel=0)
    for i in range(5):
        a = 2 * math.pi * i / 5
        tube('arm', (0, 0, .1), (math.sin(a) * .26, -math.cos(a) * .26, .07), .016, m['alu'], 8)
        cyl('caster', .03, .035, (math.sin(a) * .26, -math.cos(a) * .26, .035), m['rub'], seg=10, bevel=0)
    export('chair'); preview('chair', 2.4, (0, 0, .45), -35, 18)

def whiteboard():
    reset(); m = Ms(); W = m['wh']
    ps = [cube('board', (2.6, .02, 1.2), (0, .014, 1.6), W, .002)]
    clean_bake(ps, 'mat_wboard', '#f6f8fa', 512, k=1.0, hmax=2.2, seed=6.1, blood=.8, dust=.6, bumpk=.3)
    A = m['alu']
    cube('f_t', (2.66, .045, .03), (0, -.0, 2.215), A, .004); cube('f_b', (2.66, .045, .03), (0, -.0, .985), A, .004)
    for sx in (-1, 1): cube('f_s', (.03, .045, 1.26), (sx * 1.315, -.0, 1.6), A, .004)
    cube('tray', (2.0, .075, .022), (0, -.04, .97), A, .004)
    for i, c in enumerate(('#2a7bd6', '#1c2228', '#b8231a')):
        cyl('marker', .008, .12, (-.5 + i * .13, -.05, .991), mat('mat_mk%d' % i, hexc(c), .5), rot=(0, math.pi / 2, 0), seg=10, bevel=0)
    cube('eraser', (.1, .035, .03), (.6, -.05, .995), m['blue'], .004)
    for sx in (-1, 1):
        cube('up', (.05, .045, 1.15), (sx * 1.15, .006, .55), A, .004)
        cube('foot', (.05, .55, .04), (sx * 1.15, -.22, .075), A, .004)
        for y in (-.44, .02): cyl('caster', .03, .035, (sx * 1.15, y, .035), m['rub'], seg=10, bevel=0)
    cube('xbar', (2.3, .03, .03), (0, .006, .45), A, .004)
    export('whiteboard'); preview('whiteboard', 6, (0, 0, 1.2), -30, 10)

def desk_clean():
    reset(); m = Ms(); W = m['wh']; A = m['alu']
    ps = [cube('top', (1.6, .6, .05), (0, 0, .875), W, .01), cube('shelf', (1.4, .5, .03), (0, 0, .2), W, .006)]
    clean_bake(ps, 'mat_desk_clean', WHITE, 512, k=1.1, hmax=.95, seed=7.4, blood=1.0)
    for sx in (-1, 1):
        cube('leg', (.05, .5, .85), (sx * .7, 0, .425), A, .005)
        cube('foot', (.08, .56, .02), (sx * .7, 0, .01), A, .004)
    cube('trim', (1.62, .02, .018), (0, -.3, .85), m['blue'], 0)
    cube('tray', (.28, .22, .02), (.58, .0, .91), m['blue'], .004); cube('tray_i', (.22, .16, .012), (.58, .0, .92), m['dk'], .002)
    cube('rackb', (.3, .1, .02), (-.58, .05, .91), m['dk'], .002)
    for i in range(4): cyl('tube', .012, .09, (-.68 + i * .05, .05, .96), mat('mat_tube%d' % i, hexc('#cfe8ff'), .15), seg=8, bevel=0)
    export('desk_clean'); preview('desk_clean', 3.6, (0, 0, .55), -30, 22)

# ---------- 工房：ロボットアーム・展示ケースの台・操作盤 ----------
def arm_base():
    reset(); m = Ms()
    ps = [cyl('body', .35, .46, (0, 0, .23), m['wh'], seg=32, bevel=.01), cyl('cap', .31, .04, (0, 0, .48), m['wh'], seg=32, bevel=.004)]
    clean_bake(ps, 'mat_armbase', WHITE, 512, k=1.4, hmax=.6, seed=8.8, blood=1.0)
    cyl('ring', .355, .035, (0, 0, .03), m['alu'], seg=32, bevel=.004)
    torus('band', .353, .012, (0, 0, .3), m['blue'])
    for i in range(6):
        a = i * math.pi / 3 + .3; cyl('bolt', .015, .012, (math.sin(a) * .26, math.cos(a) * .26, .51), m['alu'], seg=8, bevel=0)
    cube('plate', (.18, .01, .06), (0, -.352, .22), m['alu'], .002)
    export('arm_base'); preview('arm_base', 2.6, (0, 0, .25), -35, 20)

def arm_j():
    """回転の軸が原点。下から上へ長さ 1.3 の第 1 関節（箱 .22×1.3×.22 の代わり）。上に第 2 関節の軸（X 方向）"""
    reset(); m = Ms()
    ps = [cube('turret', (.34, .3, .22), (0, 0, .1), m['wh'], .03), cube('link', (.2, .2, 1.1), (0, 0, .7), m['wh'], .03)]
    ps.append(cube('shoulder', (.26, .3, .22), (0, 0, 1.28), m['wh'], .04))
    clean_bake(ps, 'mat_arm_j', WHITE, 512, k=1.4, hmax=1.4, seed=9.5, blood=1.0)
    for sx in (-1, 1):
        cyl('pivot', .085, .05, (sx * .16, 0, 1.3), m['alu'], rot=(0, math.pi / 2, 0), seg=20, bevel=.004)
        cyl('pivot_b', .04, .03, (sx * .2, 0, 1.3), m['blue'], rot=(0, math.pi / 2, 0), seg=16, bevel=0)
    cube('stripe', (.205, .205, .05), (0, 0, .55), m['blue'], 0)
    for z in (.2, .85): cube('cable', (.04, .04, .35), (0, .115, z + .15), m['dk'], .01)
    export('arm_j'); preview('arm_j', 4, (0, 0, .7), -35, 14)

def arm_j2():
    """第 2 関節の軸が原点。+Z 方向へ長さ 1.0、先に打ちつける頭（ハンマー）"""
    reset(); m = Ms()
    ps = [cube('link', (.15, .15, .85), (0, 0, .45), m['wh'], .025), cube('hub', (.2, .12, .18), (0, 0, 0), m['wh'], .03)]
    clean_bake(ps, 'mat_arm_j2', WHITE, 512, k=1.6, hmax=1.0, seed=10.2, blood=1.0)
    cyl('pivot', .06, .16, (0, 0, 0), m['alu'], rot=(0, math.pi / 2, 0), seg=18, bevel=.004)
    cube('stripe', (.155, .155, .04), (0, 0, .3), m['blue'], 0)
    cube('wrist', (.12, .12, .06), (0, 0, .92), m['alu'], .008)
    cube('head', (.2, .2, .16), (0, 0, 1.03), m['alu'], .02)
    cube('face', (.16, .16, .03), (0, 0, 1.12), m['dk'], .008)
    export('arm_j2'); preview('arm_j2', 3, (0, 0, .5), -35, 14)

def acase():
    reset(); m = Ms(); A = m['alu']
    ps = [cube('plinth', (.88, .58, .83), (0, 0, .415), m['wh'], .015), cube('deck', (.9, .6, .03), (0, 0, .835), m['wh'], .01)]
    clean_bake(ps, 'mat_acase', WHITE, 512, k=1.4, hmax=.9, seed=11.3, blood=1.0)
    cube('base', (.92, .62, .025), (0, 0, .0125), A, .004)
    cube('reveal', (.84, .015, .02), (0, -.296, .74), m['blueglow'], 0)
    # ガラス（.8×.5×.5。高さ .85〜1.35）の角の柱とふち
    for sx in (-1, 1):
        for sy in (-1, 1): cube('post', (.03, .03, .5), (sx * .4, sy * .25, 1.1), A, .004)
    for sy in (-1, 1): cube('rail_x', (.84, .03, .025), (0, sy * .25, 1.3625), A, .004)
    for sx in (-1, 1): cube('rail_y', (.03, .5, .025), (sx * .4, 0, 1.3625), A, .004)
    cube('plate', (.3, .006, .07), (0, -.304, .5), A, .002); cube('plate_l', (.24, .004, .008), (0, -.309, .52), m['blue'], 0)
    export('acase'); preview('acase', 3.2, (0, 0, .85), -32, 16)

def arm_ctl():
    reset(); m = Ms(); A = m['alu']
    ps = [cube('body', (.6, .4, 1.04), (0, 0, .56), m['wh'], .02), cube('top', (.62, .42, .03), (0, 0, 1.085), m['wh'], .012)]
    clean_bake(ps, 'mat_armctl', WHITE, 512, k=1.4, hmax=1.1, seed=12.6, blood=1.0)
    cube('base', (.64, .44, .04), (0, 0, .02), A, .004)
    cube('panel', (.5, .02, .46), (0, -.205, .72), m['dk'], .008)
    cube('screen', (.34, .006, .14), (0, -.218, .84), m['blueglow'], .002)
    for i in range(6):
        cyl('btn', .02, .012, (-.17 + (i % 3) * .06, -.222, .64 - (i // 3) * .07), m['blue'] if i % 2 == 0 else m['alu'], rot=(math.pi / 2, 0, 0), seg=14, bevel=0)
    cyl('estop_b', .045, .012, (.15, -.216, .6), A, rot=(math.pi / 2, 0, 0), seg=20, bevel=0)
    cyl('estop', .032, .03, (.15, -.23, .6), m['red'], rot=(math.pi / 2, 0, 0), seg=20, bevel=.004)
    cyl('keyhole', .03, .01, (-.14, -.216, .52), A, rot=(math.pi / 2, 0, 0), seg=18, bevel=0)
    cube('keyslot', (.008, .006, .028), (-.14, -.223, .52), m['dk'], 0)
    cube('label', (.3, .004, .04), (0, -.222, .97), m['blue'], .001)
    export('arm_ctl'); preview('arm_ctl', 2.4, (0, 0, .55), -30, 14)

# ---------- データ室：キャビネット・机と PC ----------
def cabinet():
    reset(); m = Ms(); A = m['alu']
    ps = [cube('body', (1.8, .5, 2.0), (0, 0, 1.0), m['wh'], .015)]
    for i in range(3):
        ps.append(cube('door', (.58, .02, 1.88), (-.6 + i * .6, -.255, 1.0), m['wh'], .008))
    clean_bake(ps, 'mat_cabinet', WHITE, 512, k=.9, hmax=2.0, seed=13.9, blood=1.0)
    for i in range(3):
        x = -.6 + i * .6
        cube('handle', (.025, .03, .45), (x + .2, -.285, 1.0), A, .005)
        cube('label', (.18, .004, .05), (x - .1, -.267, 1.6), m['blue'], .001)
        cube('led', (.06, .004, .012), (x - .1, -.267, 1.5), m['blueglow'], 0)
        for j in range(5): cube('vent', (.3, .004, .008), (x - .06, -.267, .25 - j * .025), m['dk'], 0)
    cube('kick', (1.78, .46, .05), (0, 0, .025), m['dk'], .004)
    export('cabinet'); preview('cabinet', 5.5, (0, 0, 1.0), -25, 10)

def desk_pc():
    reset(); m = Ms(); A = m['alu']; W = m['wh']
    ps = [cube('top', (1.4, .7, .05), (0, 0, .755), W, .01), cube('drawers', (.4, .6, .68), (-.45, 0, .38), W, .01)]
    clean_bake(ps, 'mat_desk_pc', WHITE, 512, k=1.2, hmax=.8, seed=14.7, blood=1.0)
    cube('leg2', (.05, .6, .73), (.66, 0, .365), A, .005)
    for z in (.55, .3): cube('dhandle', (.2, .02, .02), (-.45, -.31, z), A, .004); cube('dline', (.36, .004, .006), (-.45, -.302, z - .12), m['dk'], 0)
    cube('trim', (1.42, .02, .015), (0, -.35, .73), m['blue'], 0)
    # PC：画面の板（ゲーム側。幅 .6・高さ .38・y=1.0・Blender y=+.25）のふちとスタンド
    my = .25
    for sx in (-1, 1): cube('bz_s', (.03, .05, .44), (sx * .315, my, 1.0), m['dk'], .004)
    for sz in (-1, 1): cube('bz_t', (.66, .05, .03), (0, my, 1.0 + sz * .205), m['dk'], .004)
    cube('neck', (.08, .05, .1), (0, my + .05, .85), A, .004); cube('stand', (.28, .2, .015), (0, my + .02, .78), A, .004)
    cube('kb', (.44, .15, .02), (0, -.13, .79), W, .006); cube('kb_k', (.4, .11, .006), (0, -.13, .802), m['dk'], .002)
    cube('mouse', (.06, .1, .028), (.38, -.15, .795), W, .012)
    cube('pad', (.2, .22, .004), (.38, -.15, .778), m['blue'], .001)
    cyl('mug', .04, .09, (.58, .2, .825), W, seg=16, bevel=.004)
    export('desk_pc'); preview('desk_pc', 3.4, (0, 0, .8), -30, 22)

def locker_white():
    reset(); m = Ms(); A = m['alu']; Wd, D, H = .6, .6, 2.0
    ps = [cube('body', (Wd, D, H), (0, 0, H / 2), m['wh'], .01), cube('door', (Wd - .03, .02, H - .06), (0, -D / 2 - .006, H / 2), m['wh'], .006)]
    clean_bake(ps, 'mat_locker_w', WHITE, 512, k=1.4, hmax=2.0, seed=15.5, blood=1.0)
    fy = -D / 2 - .02
    for z0 in (H * .86, H * .14):
        for i in range(6):
            cube(f'louver{z0:.2f}_{i}', (.28, .014, .012), (0, -D / 2 - .028, z0 + .05 - i * .02), m['dk'], .001, rot=(math.radians(-28), 0, 0))
    cube('plate', (.16, .006, .05), (0, fy - .006, H * .75), m['blue'], .002)
    cube('handle', (.03, .03, .16), (.2, -D / 2 - .04, H * .52), A, .006)
    cube('latch', (.045, .012, .05), (.2, -D / 2 - .03, H * .62), m['dk'], .003)
    for z0 in (H * .15, H * .85): cyl('hinge', .008, .12, (-Wd / 2 + .005, -D / 2 - .004, z0), A, seg=10, bevel=0)
    cube('base', (Wd + .006, D + .006, .05), (0, 0, .025), m['dk'], .004)
    cube('stripe', (.02, .006, 1.3), (-.2, -D / 2 - .019, H * .5), m['blue'], 0)
    export('locker_white'); preview('locker_white', 5.0, (0, 0, 1.0), -35, 12)

# ---------- 地上への階段 ----------
def stairs():
    reset(); m = Ms(); A = m['alu']
    ps = []
    for i in range(7):
        h = .12 + i * .18
        ps.append(cube(f'step{i}', (1.6, .28, h), (0, i * .28, h / 2), m['wh'], .004))
    clean_bake(ps, 'mat_stairs', WHITE, 512, k=1.0, hmax=1.3, seed=16.2, blood=1.0, dust=1.2)
    for i in range(7):
        h = .12 + i * .18
        cube(f'nose{i}', (1.6, .035, .012), (0, i * .28 - .125, h + .002), m['blue'], 0)
        for j in range(5): cube(f'grip{i}_{j}', (1.4, .004, .004), (0, i * .28 - .06 + j * .03, h + .003), A, 0)
    for sx in (-1, 1):
        cube('rail_post', (.04, .04, .9), (sx * .8, 0, .45), A, .005)
        tube('handrail', (sx * .8, 0, .9), (sx * .8, 6 * .28, .12 + 6 * .18 + .9), .022, A, 10)
        cube('rail_post2', (.04, .04, .9), (sx * .8, 6 * .28, .12 + 6 * .18 + .45), A, .005)
    export('stairs'); preview('stairs', 6, (0, .8, .7), -40, 22)

if __name__ == '__main__':
    import os
    o = os.environ.get('ONLY')
    jobs = [('elev_door', elev_door), ('chikuwa_model', chikuwa_model), ('ctable', ctable), ('chair', chair), ('whiteboard', whiteboard), ('desk_clean', desk_clean),
            ('arm_base', arm_base), ('arm_j', arm_j), ('arm_j2', arm_j2), ('acase', acase), ('arm_ctl', arm_ctl), ('cabinet', cabinet), ('desk_pc', desk_pc),
            ('locker_white', locker_white), ('stairs', stairs)]
    for n, f in jobs:
        if not o or o == n: f()

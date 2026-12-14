"""サイレント夜(kenkyujo) 小物モデル。使い方:
  /tmp/bl/bvenv/bin/python props.py <出力フォルダ>
  → fuse / key_rust / key_lab / key_tank / safe / locker の GLB と preview_*.png
規約: 単位m、Blender Z上。正面は Blender の -Y（glTF では +Z）、床に接する面が Z=0。
材質は PBR の定数色（画像なし）。名前は mat_*。"""
import bpy, bmesh, math, sys, os
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else (sys.argv[1] if len(sys.argv) > 1 else '/tmp/bl/out')
os.makedirs(OUT, exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, col, rough=.6, metal=0., emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.5
    return m

def hexc(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c)

BEV_K = 1.0   # 面取り幅の倍率（cottage.py は 1.5）
BEV_SEG = 2   # 面取りの分割数（cottage.py の山小屋は 3）
def finish(ob, m, bevel=0.0, smooth=True):
    ob.data.materials.append(m)
    if bevel:
        bpy.context.view_layer.objects.active = ob
        md = ob.modifiers.new('bv', 'BEVEL'); md.width = bevel * BEV_K; md.segments = BEV_SEG; md.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier='bv')
    if smooth:
        for p in ob.data.polygons: p.use_smooth = True
        ob.data.set_sharp_from_angle(angle=math.radians(35)) if hasattr(ob.data, 'set_sharp_from_angle') else None
    return ob

def cube(name, size, loc, m, bevel=.004, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return finish(ob, m, bevel)

def cyl(name, r, h, loc, m, rot=(0, 0, 0), seg=24, bevel=.002):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=seg, location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name
    return finish(ob, m, bevel)

def torus(name, R, r, loc, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=24, minor_segments=10, location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name
    return finish(ob, m, 0)

def export(name):
    bpy.ops.object.select_all(action='DESELECT')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')  # 原点は(0,0,0)のまま
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=85)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f'{name}: {tris} tris, {len(o.data.materials)} mats, dim {tuple(round(x,3) for x in o.dimensions)}')

def preview(name, dist, target, az=-35, el=18):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.resolution_x = 640; sc.render.resolution_y = 640
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.12, .13, .15, 1)
    ld = bpy.data.lights.new('k', 'AREA'); ld.energy = 120; ld.size = 3
    lo = bpy.data.objects.new('k', ld); sc.collection.objects.link(lo); lo.location = (-2, -3, 3.5); lo.rotation_euler = (math.radians(50), 0, math.radians(-30))
    ld2 = bpy.data.lights.new('f', 'AREA'); ld2.energy = 40; ld2.size = 3
    lo2 = bpy.data.objects.new('f', ld2); sc.collection.objects.link(lo2); lo2.location = (3, -2, 1.5); lo2.rotation_euler = (math.radians(70), 0, math.radians(60))
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, -.001)); fl = bpy.context.active_object
    fl.data.materials.append(mat('floor', hexc('#4a4d4f'), .9))
    cam = bpy.data.cameras.new('c'); cam.lens = 50
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    a, e = math.radians(az), math.radians(el)
    t = Vector(target)
    co.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{OUT}/preview_{name}.png'
    bpy.ops.render.render(write_still=True)


def rust_weathered(ob, name, base, res=1024, k=1.0, hmax=2.0, less=0.0, grime=('#2a2118', '#6b5b3d')):
    """ノイズで塗装→さびに変わる材質を作り、UV展開して画像に焼く(GLB用)。縁・下部・ノイズでさびが出る。"""
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N):
        if n.type != 'OUTPUT_MATERIAL': N.remove(n)
    out = N['Material Output']
    bsdf = N.new('ShaderNodeBsdfPrincipled'); L.new(bsdf.outputs[0], out.inputs[0])
    tc0 = N.new('ShaderNodeTexCoord')
    tc = N.new('ShaderNodeMapping'); tc.inputs['Scale'].default_value = (k, k, k); L.new(tc0.outputs['Object'], tc.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 7; nz.inputs['Detail'].default_value = 10; nz.inputs['Roughness'].default_value = .7
    L.new(tc.outputs[0], nz.inputs['Vector'])
    nz2 = N.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 40; nz2.inputs['Detail'].default_value = 6
    L.new(tc.outputs[0], nz2.inputs['Vector'])
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs[0], sep.inputs[0])
    # 下ほど濃く: 高さ(0..2m)→ 1-z/2
    low = N.new('ShaderNodeMapRange'); low.inputs['From Min'].default_value = 0; low.inputs['From Max'].default_value = hmax * k
    low.inputs['To Min'].default_value = .22 - less; low.inputs['To Max'].default_value = -.3 - less
    L.new(sep.outputs['Z'], low.inputs['Value'])
    add = N.new('ShaderNodeMath'); add.operation = 'ADD'; L.new(nz.outputs['Fac'], add.inputs[0]); L.new(low.outputs['Result'], add.inputs[1])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = .52; ramp.color_ramp.elements[1].position = .66
    L.new(add.outputs[0], ramp.inputs['Fac'])
    # さび色(濃淡)
    rc = N.new('ShaderNodeValToRGB'); rc.color_ramp.elements[0].color = (*hexc('#3a1a0a'), 1); rc.color_ramp.elements[1].color = (*hexc('#a8531f'), 1)
    L.new(nz2.outputs['Fac'], rc.inputs['Fac'])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    L.new(ramp.outputs['Color'], mix.inputs['Factor'])
    mix.inputs['A'].default_value = (*base, 1); L.new(rc.outputs['Color'], mix.inputs['B'])
    # 薄汚れ: 縦に流れたすじ汚れ + ところどころの茶色いしみ(参考写真ふう)
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (30, 30, 2.2)
    L.new(tc.outputs[0], mp.inputs['Vector'])
    st = N.new('ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 1; st.inputs['Detail'].default_value = 8; st.inputs['Roughness'].default_value = .6
    L.new(mp.outputs[0], st.inputs['Vector'])
    sr = N.new('ShaderNodeValToRGB'); sr.color_ramp.elements[0].position = .42; sr.color_ramp.elements[1].position = .6
    L.new(st.outputs['Fac'], sr.inputs['Fac'])
    bl = N.new('ShaderNodeTexNoise'); bl.inputs['Scale'].default_value = 3.5; bl.inputs['Detail'].default_value = 5
    L.new(tc.outputs[0], bl.inputs['Vector'])
    br = N.new('ShaderNodeValToRGB'); br.color_ramp.elements[0].position = .45; br.color_ramp.elements[1].position = .62
    L.new(bl.outputs['Fac'], br.inputs['Fac'])
    gm = N.new('ShaderNodeMath'); gm.operation = 'MAXIMUM'; L.new(sr.outputs['Color'], gm.inputs[0]); L.new(br.outputs['Color'], gm.inputs[1])
    gm2 = N.new('ShaderNodeMath'); gm2.operation = 'MULTIPLY'; gm2.inputs[1].default_value = 1.0; L.new(gm.outputs[0], gm2.inputs[0])
    gcol = N.new('ShaderNodeValToRGB'); gcol.color_ramp.elements[0].color = (*hexc(grime[0]), 1); gcol.color_ramp.elements[1].color = (*hexc(grime[1]), 1)
    L.new(bl.outputs['Fac'], gcol.inputs['Fac'])
    mix2 = N.new('ShaderNodeMix'); mix2.data_type = 'RGBA'
    L.new(gm2.outputs[0], mix2.inputs['Factor']); L.new(mix.outputs['Result'], mix2.inputs['A']); L.new(gcol.outputs['Color'], mix2.inputs['B'])
    # 縁の塗装はがれ: Bevel ノードで角を検出し、ノイズで欠けた斑点にして暗いさび色
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = .02 / k
    gn = N.new('ShaderNodeNewGeometry')
    dt = N.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; L.new(bv.outputs['Normal'], dt.inputs[0]); L.new(gn.outputs['Normal'], dt.inputs[1])
    em = N.new('ShaderNodeMapRange'); em.inputs['From Min'].default_value = .985; em.inputs['From Max'].default_value = .9; em.inputs['To Min'].default_value = 0; em.inputs['To Max'].default_value = 1
    L.new(dt.outputs['Value'], em.inputs['Value'])
    cn = N.new('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = 90; cn.inputs['Detail'].default_value = 4
    L.new(tc.outputs[0], cn.inputs['Vector'])
    cm = N.new('ShaderNodeMath'); cm.operation = 'MULTIPLY'; L.new(em.outputs['Result'], cm.inputs[0]); L.new(cn.outputs['Fac'], cm.inputs[1])
    cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .18; cr.color_ramp.elements[1].position = .3
    L.new(cm.outputs[0], cr.inputs['Fac'])
    mix3 = N.new('ShaderNodeMix'); mix3.data_type = 'RGBA'
    L.new(cr.outputs['Color'], mix3.inputs['Factor']); L.new(mix2.outputs['Result'], mix3.inputs['A']); mix3.inputs['B'].default_value = (*hexc('#2b1a10'), 1)
    L.new(mix3.outputs['Result'], bsdf.inputs['Base Color'])
    rg = N.new('ShaderNodeMapRange'); rg.inputs['To Min'].default_value = .5; rg.inputs['To Max'].default_value = .95
    L.new(ramp.outputs['Color'], rg.inputs['Value']); L.new(rg.outputs['Result'], bsdf.inputs['Roughness'])
    mt = N.new('ShaderNodeMapRange'); mt.inputs['To Min'].default_value = .3; mt.inputs['To Max'].default_value = .05
    L.new(ramp.outputs['Color'], mt.inputs['Value']); L.new(mt.outputs['Result'], bsdf.inputs['Metallic'])
    hs = N.new('ShaderNodeMath'); hs.operation = 'ADD'; L.new(st.outputs['Fac'], hs.inputs[0]); L.new(ramp.outputs['Color'], hs.inputs[1])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .6; bump.inputs['Distance'].default_value = .01; L.new(hs.outputs[0], bump.inputs['Height']); L.new(bump.outputs[0], bsdf.inputs['Normal'])
    # 焼く先の画像
    ob.data.materials.clear(); ob.data.materials.append(m)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 8
    sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False
    imgs = {}
    for kind in ('DIFFUSE', 'NORMAL'):
        img = bpy.data.images.new(f'{name}_{kind}', res, res)
        if kind == 'NORMAL': img.colorspace_settings.name = 'Non-Color'
        tn = N.new('ShaderNodeTexImage'); tn.image = img; N.active = tn
        bpy.ops.object.bake(type=kind)
        img.filepath_raw = f'{OUT}/{name}_{"col" if kind == "DIFFUSE" else "nrm"}.png'; img.file_format = 'PNG'; img.save()
        imgs[kind] = img
    m2 = bpy.data.materials.new(name + '_baked'); m2.use_nodes = True
    n2 = m2.node_tree.nodes; l2 = m2.node_tree.links; b2 = n2['Principled BSDF']
    t1 = n2.new('ShaderNodeTexImage'); t1.image = imgs['DIFFUSE']; l2.new(t1.outputs['Color'], b2.inputs['Base Color'])
    t2 = n2.new('ShaderNodeTexImage'); t2.image = imgs['NORMAL']; nm = n2.new('ShaderNodeNormalMap'); l2.new(t2.outputs['Color'], nm.inputs['Color']); l2.new(nm.outputs[0], b2.inputs['Normal'])
    b2.inputs['Roughness'].default_value = .8; b2.inputs['Metallic'].default_value = .15
    ob.data.materials.clear(); ob.data.materials.append(m2)

# ---------- 材質 ----------
def M():
    return dict(
        ceramic=mat('mat_ceramic', hexc('#cfc8b4'), .35),
        brass=mat('mat_brass', hexc('#b08a3c'), .35, 1.),
        steel=mat('mat_steel', hexc('#7a7e80'), .4, 1.),
        rust=mat('mat_rust', hexc('#6b3a1f'), .85, .5),
        paint=mat('mat_paint_green', hexc('#3b4a43'), .55, .3),
        paint2=mat('mat_paint_grey', hexc('#4d5457'), .6, .3),
        dark=mat('mat_dark', hexc('#171a19'), .5, .2),
        tag=mat('mat_tag', hexc('#c9bd96'), .8),
        red=mat('mat_lamp_red', hexc('#000000'), .3, 0, emit=hexc('#d23a2a')),
        glass=mat('mat_glass', hexc('#9fb0aa'), .1),
        yellow=mat('mat_yellow', hexc('#c9a21a'), .5),
        key_grey=mat('mat_keycap', hexc('#9a9c9e'), .4, .6))

# ---------- ヒューズ（筒型ガラス管ヒューズ＋金属キャップ。長さ約10cm、床に横置き） ----------
def fuse():
    reset(); m = M(); r = .014; L = .10
    tube = cyl('tube', r, L, (0, 0, r), m['ceramic'], rot=(0, math.pi / 2, 0))
    caps = [cyl('cap', r * 1.08, .022, (s * (L / 2 - .008), 0, r), m['brass'], rot=(0, math.pi / 2, 0), bevel=.002) for s in (-1, 1)]
    cyl('wire', .0012, L * .8, (0, 0, r), m['steel'], rot=(0, math.pi / 2, 0), seg=8, bevel=0)
    bpy.ops.object.select_all(action='DESELECT')
    for c in caps: c.select_set(True)
    bpy.context.view_layer.objects.active = caps[0]; bpy.ops.object.join()
    rust_weathered(tube, 'mat_fuse_tube', hexc('#bdb59c'), 256, k=12, hmax=.03, less=.45)
    rust_weathered(caps[0], 'mat_fuse_cap', hexc('#9a7a38'), 256, k=12, hmax=.03, less=.3)
    export('fuse'); preview('fuse', .35, (0, 0, .015), 30, 28)

# ---------- 鍵（古い鍵。種類で材質と札が変わる。長さ約12cm、手のひらに乗る向きで横置き） ----------
def key(name, base, tag):
    reset(); m = M(); z = .004; L = .12; mm = m['steel']
    metal = [cyl('shaft', .0045, L * .62, (-L * .06, 0, z), mm, rot=(0, math.pi / 2, 0), seg=12, bevel=0),
             torus('bow', .017, .004, (L * .38, 0, z), mm, rot=(math.pi / 2, 0, 0)),
             cyl('collar', .007, .008, (L * .22, 0, z), mm, rot=(0, math.pi / 2, 0), seg=12, bevel=0)]
    for i, (dx, h) in enumerate([(-.036, .016), (-.026, .011)]):
        metal.append(cube(f'bit{i}', (.007, .002, h), (-L * .31 + dx + .03, 0, z - h / 2 + .002), mm, bevel=.0005))
    metal.append(cube('bit_end', (.016, .0025, .018), (-L * .31 - .002, 0, z - .009), mm, bevel=.0005))
    bpy.ops.object.select_all(action='DESELECT')
    for o in metal: o.select_set(True)
    bpy.context.view_layer.objects.active = metal[0]; bpy.ops.object.join()
    rust_weathered(metal[0], 'mat_' + name, base, 512, k=14, hmax=.02, less=.3 if name != 'key_rust' else 0)
    if tag:
        cube('tag', (.034, .002, .022), (L * .38 + .036, .004, z), m['tag'], bevel=.001)
        cyl('string', .0012, .03, (L * .38 + .021, .002, z), m['steel'], rot=(0, math.pi / 2, 0), seg=6, bevel=0)
    export(name); preview(name, .4, (0, 0, .004), 25, 40)

# ---------- 金庫（.6×.7(奥行)×.9。正面 -Y。ランプは別材質 mat_lamp_red でゲーム側が緑に切替） ----------
def safe():
    """耐火金庫タイプ(参考: 黒灰色の家庭用耐火金庫)。W.6 D.7 H.9。正面 -Y、ヒンジは正面から見て右(+X)。
    ダイヤルの代わりに数字パッド。ランプ(mat_lamp_red)は別材質でゲームが緑に切替。"""
    reset(); m = M(); W, D, H = .6, .7, .9
    body = cube('body', (W, D, H), (0, 0, H / 2 + .03), m['paint2'], bevel=.014)
    door = cube('door', (W - .08, .03, H - .1), (-.01, -D / 2 - .008, H / 2 + .03), m['paint2'], bevel=.006)
    frame = cube('frame', (W - .05, .012, H - .07), (-.005, -D / 2 - .002, H / 2 + .03), m['paint2'], bevel=.004)
    bpy.ops.object.select_all(action='DESELECT')
    for p in (body, door, frame): p.select_set(True)
    bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
    rust_weathered(body, 'mat_safe_rust', hexc('#3a3c40'), 1024, k=2.2, hmax=H, less=.55, grime=('#1d1e20', '#55575a'))   # 黒灰色の塗装+薄い汚れ+縁のはがれ
    fy = -D / 2 - .028
    px, pz = -.075, H * .55 + .03        # 操作パネル(黒い成形パーツ)
    cube('panel', (.19, .016, .4), (px, fy, pz), m['dark'], bevel=.012)
    cube('display', (.1, .004, .03), (px - .01, fy - .01, pz + .15), m['glass'], bevel=.001)
    cyl('lamp', .008, .006, (px + .06, fy - .01, pz + .165), m['red'], rot=(math.pi / 2, 0, 0), seg=16, bevel=0)
    for i in range(12):  # 数字パッド 3x4
        cube(f'pad{i}', (.036, .006, .026), (px - .01 + (i % 3 - 1) * .045, fy - .011, pz + .095 - (i // 3) * .036), m['key_grey'], bevel=.003)
    cyl('keyhole_ring', .03, .008, (px, fy - .008, pz - .15), m['steel'], rot=(math.pi / 2, 0, 0), seg=32, bevel=.002)
    cyl('keyhole', .018, .01, (px, fy - .012, pz - .15), m['dark'], rot=(math.pi / 2, 0, 0), seg=24, bevel=0)
    cube('stripe', (.012, .004, .3), (px + .075, fy - .01, pz - .03), m['yellow'], bevel=.001)
    cube('logo', (.07, .004, .02), (.15, -D / 2 - .027, H * .88), m['steel'], bevel=.001)
    for z0 in (H * .22 + .03, H * .78 + .03):  # 大きな外ヒンジ(右)
        cube('hinge_plate', (.06, .02, .12), (W / 2 - .02, -D / 2 - .012, z0), m['paint2'], bevel=.004)
        cyl('hinge_pin', .012, .15, (W / 2 + .008, -D / 2 - .004, z0), m['steel'], seg=16, bevel=0)
    for s_ in (-1, 1):  # 黒いゴム足
        for t in (-1, 1): cyl('foot', .035, .03, (s_ * .24, t * .28, .015), m['dark'], seg=16, bevel=.004)
    export('safe'); preview('safe', 2.4, (0, 0, .45), -35, 18)

# ---------- ロッカー（.6×.6×2.0。正面 -Y、縦スリット2段・取っ手・ネームプレート） ----------
def locker():
    reset(); m = M(); W, D, H = .6, .6, 2.0
    body = cube('body', (W, D, H), (0, 0, H / 2), m['paint2'], bevel=.01)
    door = cube('door', (W - .03, .02, H - .06), (0, -D / 2 - .006, H / 2), m['paint2'], bevel=.006)
    parts = [body, door]
    # ドアの縁(うすい枠)
    fy = -D / 2 - .018
    parts += [cube('fr_t', (W - .06, .012, .025), (0, fy, H - .06), m['paint2'], bevel=.003),
              cube('fr_b', (W - .06, .012, .025), (0, fy, .08), m['paint2'], bevel=.003),
              cube('fr_l', (.025, .012, H - .12), (-W / 2 + .045, fy, H / 2), m['paint2'], bevel=.003),
              cube('fr_r', (.025, .012, H - .12), (W / 2 - .045, fy, H / 2), m['paint2'], bevel=.003)]
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
    rust_weathered(body, 'mat_locker_rust', hexc('#7d8082'), 1024)   # 灰色塗装+汚れ+縁のはがれ(画像に焼く)
    # ルーバー(斜めの板6枚×上下2か所)
    for z0 in (H * .86, H * .14):
        for i in range(6):
            cube(f'louver{z0:.2f}_{i}', (.28, .014, .012), (0, -D / 2 - .028, z0 + .05 - i * .02), m['dark'], bevel=.001, rot=(math.radians(-28), 0, 0))
    cube('plate', (.16, .006, .05), (0, -D / 2 - .028, H * .75), m['dark'], bevel=.002)
    cube('handle', (.03, .03, .16), (.2, -D / 2 - .04, H * .52), m['dark'], bevel=.006)
    cube('latch', (.045, .012, .05), (.2, -D / 2 - .03, H * .62), m['dark'], bevel=.003)
    for z0 in (H * .15, H * .85):
        cyl('hinge', .008, .12, (-W / 2 + .005, -D / 2 - .004, z0), m['dark'], seg=10, bevel=0)
    cube('base', (W + .006, D + .006, .05), (0, 0, .025), m['dark'], bevel=.004)
    export('locker'); preview('locker', 5.0, (0, 0, 1.0), -35, 12)

if __name__ == '__main__':
  fuse(); key('key_rust', hexc('#6b3a1f'), False); key('key_lab', hexc('#b08a3c'), True); key('key_tank', hexc('#7a7e80'), True); safe(); locker()

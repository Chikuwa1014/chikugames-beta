"""サイレント夜：地上1階（企業「ネリテック」の受付・来客・事務のフロア。クリーンな企業イメージ）の置き物。
使い方: /tmp/bl/bvenv/bin/python f1.py <出力フォルダ>（ONLY=reception などで 1 つだけ）
単位 m・床 Z=0・原点は足元の中心・正面は Blender の -Y（ゲームでは ry=0 のとき +Z＝北）。b1.py（地下1階）と同じ作り方。
質感：明るい木目・クリーム色・黒い革・真ちゅう色の金具。そこに、うっすらしたほこりと、ところどころ小さな血のあと（表のロビーはきれいめ、警備室・事務室は少し荒れている）を画像に焼く（JPEG）。
 reception     : 受付カウンター（5.2×.7、天板の上面 1.095。縦の木のよろい板・大理石風の天板・真ちゅうの縁）。正面（客側）は -Y
 plant_a / plant_b : 観葉植物（鉢と葉。a は幅広の葉のゴムの木、b は細長い葉の南国風。高さ 1.5 ほど。葉は板）
 sofa          : 革のソファ（1.8×.8、座面 .42・背もたれの上 .87。背は +Y）
 coffee_table  : 応接室のローテーブル（1.2×.6、天板の上面 .455）
 frame_portrait: 肖像画の額縁（絵の板 .9×1.1 の周り。絵の板が原点の高さ 1.7、壁側が +Y。ry=π で北の壁に付ける）
 desk_office   : 事務室の机（1.6×.8、天板の上面 .765）。画面の箱（ゲーム側）の枠と、いす・書類つき
 desk_exec     : 総務の机（1.6×.8、天板の上面 .765）。右の袖は引き出し 3 段。いすつき
 locker_cream  : 地上1階のロッカー（.6×.6×2.0。クリーム色の鉄＋木目の扉）
 stairs_up     : 2階への階段 8 段（幅 3.6、段ごとに奥行 .6・高さ .15+.3i。原点は 1 段目の中心、上りは +Y＝南）
 barricade     : 2階への階段口のバリケード（机・いすの山。幅 1.9。テープはゲーム側。テープの後ろ＝+Y に積む）
 stairs_down   : 地下へ下りる階段の穴（1.6×1.2。床の上だけで穴らしく見せる。下りは -Y）
 secmon        : 警備室の監視台（2.0×.5×.8）と、4 枚のモニターの枠（画面の箱はゲーム側）
 secpanel      : 警備室の制御盤（.7×.5×1.1。上の中央はランプ secLamp のために空ける）
 desk_sec      : 警備室の机（1.2×.6、天板の上面 .805）。いす・無線機つき
 exit_frame    : 非常口の表示板の枠（板 1.3×.32 の周り。板の面が原点。壁側が +Y）
b1.py の道具（clean_bake・Ms）を使う。"""
import sys, math, random, os
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from b1 import *
from furniture import tube

random.seed(7)
CREAM = '#efe6d2'

def M2():
    m = Ms()
    m.update(
        brass=mat('mat_brass', hexc('#c9a24e'), .3, .85),
        cream=mat('mat_cream', hexc(CREAM), .5),
        leather=mat('mat_leather', hexc('#14110e'), .42, .05),
        dkst=mat('mat_dkst', hexc('#2b3034'), .5, .3),
        paper=mat('mat_paper', hexc('#f1eee4'), .8),
        soil=mat('mat_soil', hexc('#2b1d14'), .9),
        greenled=mat('mat_gled', hexc('#0f5a2a'), .4, 0, emit=hexc('#2bd45a')),
        amberled=mat('mat_aled', hexc('#6a4a08'), .4, 0, emit=hexc('#e0a020')),
        redled=mat('mat_rled', hexc('#5a0f0a'), .4, 0, emit=hexc('#e03020')),
        yellow=mat('mat_yellow', hexc('#d9b21c'), .5),
        glass=mat('mat_glassg', hexc('#1f5b3a'), .15),
        steel=mat('mat_steel', hexc('#9aa3a8'), .4, .7),
        navy=mat('mat_navy', hexc('#1d2a44'), .85),
        white=mat('mat_whiteg', hexc('#f2f2ee'), .35),
        wood=mat('mat_woodplain', hexc('#b98a54'), .5),
        green=mat('mat_greenpl', hexc('#2f6a32'), .6),
    )
    return m

# ---------- 下地の色（clean_bake の colfn） ----------
def wood_fn(light='#dcb680', dark='#a9773f', grain='x', rings=7., seed=0.):
    """明るい木目。grain：'x'＝横目、'z'＝縦目"""
    def f(c):
        N, L, tc, mix = c['N'], c['L'], c['tc'], c['mix']
        mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed, seed * .6, seed * 1.4); L.new(tc.outputs[0], mp.inputs['Vector'])
        w = N.new('ShaderNodeTexWave'); w.wave_type = 'RINGS'; w.rings_direction = 'X' if grain == 'x' else 'Z'; w.wave_profile = 'SAW'
        w.inputs['Scale'].default_value = rings; w.inputs['Distortion'].default_value = 3.2; w.inputs['Detail'].default_value = 3; w.inputs['Detail Scale'].default_value = 2.2
        L.new(mp.outputs[0], w.inputs['Vector'])
        st = N.new('ShaderNodeMapping'); st.inputs['Scale'].default_value = (.5, 34, 34) if grain == 'x' else (34, 34, .5)
        L.new(mp.outputs[0], st.inputs['Vector'])
        sn = N.new('ShaderNodeTexNoise'); sn.inputs['Scale'].default_value = 1.0; sn.inputs['Detail'].default_value = 5; L.new(st.outputs[0], sn.inputs['Vector'])
        sr = c['ramp'](sn.outputs['Fac'], .38, .68)
        base = mix(w.outputs['Fac'], (*hexc(light), 1), (*hexc(dark), 1))
        return mix(c['mul'](sr.outputs['Color'], .55), base, (*hexc('#8a5c2c'), 1))
    return f

def marble_fn(base='#f0e8d6', vein='#b3a78d'):
    def f(c):
        N, L, tc, mix = c['N'], c['L'], c['tc'], c['mix']
        dn = N.new('ShaderNodeTexNoise'); dn.inputs['Scale'].default_value = 1.6; dn.inputs['Detail'].default_value = 4; L.new(tc.outputs[0], dn.inputs['Vector'])
        add = N.new('ShaderNodeVectorMath'); add.operation = 'ADD'; L.new(tc.outputs[0], add.inputs[0]); L.new(dn.outputs['Color'], add.inputs[1])
        w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'DIAGONAL'; w.wave_profile = 'SIN'
        w.inputs['Scale'].default_value = 2.1; w.inputs['Distortion'].default_value = 5; w.inputs['Detail'].default_value = 3; w.inputs['Detail Scale'].default_value = 2
        L.new(add.outputs[0], w.inputs['Vector'])
        vr = c['ramp'](w.outputs['Fac'], .9, .985)
        cl = c['ramp'](c['noise'](3, 5).outputs['Fac'], .35, .7, base, '#f6f1e4')
        return mix(c['mul'](vr.outputs['Color'], .8), cl.outputs['Color'], (*hexc(vein), 1))
    return f

def leaf_fn(a='#2a6430', b='#4f9042'):
    def f(c):
        return c['ramp'](c['noise'](7, 5).outputs['Fac'], .3, .72, a, b).outputs['Color']
    return f

def gilt_fn(a='#a8822f', b='#d6b45a'):
    def f(c):
        return c['ramp'](c['noise'](9, 4).outputs['Fac'], .3, .7, a, b).outputs['Color']
    return f

# ---------- 道具 ----------
def cone(name, r1, r2, h, loc, m, seg=28, bevel=.004):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1, radius2=r2, depth=h, end_fill_type='NGON', location=loc)
    ob = bpy.context.active_object; ob.name = name
    return finish(ob, m, bevel)

def settle(parts, loc=(0, 0, 0), rot=(0, 0, 0)):
    """部品をひとつにして、原点（0,0,0）まわりに回し、loc へ動かして、ゆがみを確定する"""
    ob = joinp(parts) if len(parts) > 1 else parts[0]
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    ob.rotation_euler = rot; ob.location = loc
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
    return ob

def ochair(m, x, y, rotz=0., tilt=(0, 0), z0=0., high=False, mm=None):
    """事務いす（背は -Y 側。机は +Y にある）。rotz で向きを回し、tilt（X・Y の傾き）で倒す。z0 は浮かせる高さ"""
    mm = mm or m['leather']
    ps = [cube('seat', (.5, .5, .08), (0, 0, .46), mm, .03),
          cube('back', (.46, .07, .5 if not high else .72), (0, -.24, .78 if not high else .88), mm, .03, rot=(math.radians(8), 0, 0))]
    for sx in (-1, 1):
        ps.append(cube('arm', (.04, .3, .035), (sx * .27, -.04, .62), m['dkst'], .006))
        ps.append(cube('armpost', (.03, .03, .16), (sx * .27, -.08, .54), m['dkst'], .004))
    ps.append(cyl('col', .03, .3, (0, 0, .27), m['steel'], seg=12, bevel=0))
    for i in range(5):
        a = 2 * math.pi * i / 5
        ps.append(tube('leg', (0, 0, .11), (math.sin(a) * .27, -math.cos(a) * .27, .06), .018, m['steel'], 8))
        ps.append(cyl('caster', .03, .035, (math.sin(a) * .27, -math.cos(a) * .27, .035), m['rub'], seg=10, bevel=0))
    settle(ps, (x, y, z0), (tilt[0], tilt[1], rotz))

def papers(m, items):
    """机の上の書類（x, y, z, 角度, 幅, 奥行）"""
    for (x, y, z, a, w, d) in items:
        cube('paper', (w, d, .004), (x, y, z), m['paper'], 0, rot=(0, 0, math.radians(a)))

def mug(m, x, y, z, col=None):
    cyl('mug', .04, .09, (x, y, z + .045), col or m['wh'], seg=16, bevel=.003)
    torus('mughandle', .028, .007, (x + .05, y, z + .045), col or m['wh'], rot=(math.pi / 2, 0, 0))

# ---------- 受付カウンター ----------
def reception():
    reset(); m = M2()
    W, D = 5.2, .7
    ps = [cube('body', (W, D, 1.03), (0, 0, .515), m['wood'], .01)]
    for i in range(int((W - .1) / .075)):   # 正面の縦のよろい板
        ps.append(cube('slat', (.05, .018, .86), (-W / 2 + .08 + i * .075, -D / 2 - .007, .52), m['wood'], 0))
    for sx in (-1, 1):
        ps.append(cube('endpost', (.06, D + .02, 1.03), (sx * (W / 2), 0, .515), m['wood'], .008))
    clean_bake(ps, 'mat_rec_wood', '#dcb680', 1024, k=.5, hmax=1.1, seed=1.9, blood=.35, dust=.5, bumpk=.5, rough=.5, colfn=wood_fn(grain='z', rings=6., seed=2.), bumpsc=120)
    top = [cube('top', (5.3, .8, .05), (0, 0, 1.07), m['cream'], .012)]
    clean_bake(top, 'mat_rec_top', CREAM, 1024, k=.5, hmax=1.1, seed=3.3, blood=.9, dust=.7, rough=.22, bumpk=.15, colfn=marble_fn())
    cube('topband', (5.31, .81, .012), (0, 0, 1.039), m['brass'], .003)
    cube('kick', (W - .06, .02, .06), (0, -D / 2 - .012, .05), m['brass'], .003)
    cube('rail_lo', (W - .3, .012, .012), (0, -D / 2 - .02, .16), m['brass'], 0)
    cube('rail_hi', (W - .3, .012, .012), (0, -D / 2 - .02, .98), m['brass'], 0)
    for x in (-1.6, 0, 1.6):
        cube('plate', (.26, .008, .07), (x, -D / 2 - .022, .74), m['brass'], .002)
    # 台の上：ベル・宿帳・電話・名札・ペン立て・ランプ
    cyl('bellbase', .05, .012, (-.8, -.06, 1.101), m['brass'], seg=20, bevel=.002)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.045, segments=20, ring_count=8, location=(-.8, -.06, 1.115)); bl = bpy.context.active_object; bl.name = 'bell'
    bl.scale = (1, 1, .7); bpy.ops.object.transform_apply(scale=True); finish(bl, m['brass'], 0)
    cyl('bellbtn', .01, .02, (-.8, -.06, 1.15), m['brass'], seg=10, bevel=0)
    cube('book_c', (.34, .26, .03), (1.05, -.1, 1.11), m['navy'], .005, rot=(0, 0, math.radians(8)))
    cube('book_p', (.31, .23, .022), (1.05, -.1, 1.115), m['paper'], .002, rot=(0, 0, math.radians(8)))
    cube('phone', (.17, .22, .06), (1.95, .12, 1.125), m['rub'], .01)
    cube('handset', (.04, .2, .035), (1.95, .12, 1.16), m['rub'], .01)
    cube('nameplate', (.3, .035, .07), (-1.7, .05, 1.14), m['brass'], .004, rot=(math.radians(-12), 0, 0))
    cyl('penpot', .04, .09, (-.2, .22, 1.145), m['brass'], seg=14, bevel=.003)
    for i in range(3):
        tube('pen', (-.2 + (i - 1) * .012, .22, 1.17), (-.2 + (i - 1) * .03, .22 + (i - 1) * .01, 1.25), .004, m['dk'], 6)
    cyl('lampbase', .07, .02, (1.6, .22, 1.11), m['brass'], seg=20, bevel=.004)
    tube('lampstem', (1.6, .22, 1.12), (1.6, .22, 1.42), .01, m['brass'], 8)
    cyl('lampshade', .11, .13, (1.6, .22, 1.43), m['glass'], seg=20, bevel=.004)
    export('reception'); preview('reception', 8.5, (0, 0, .7), -32, 18)

# ---------- 観葉植物 ----------
def leaf(name, base, yaw, length, width, tilt, droop, mm, n=7, fold=.5):
    """細長い葉の板（中央が少し折れて、先がたれる）。base：付け根の位置、yaw：向き（Z まわり）、tilt：立ちあがりの角（水平から）、droop：先でどれだけ下を向くか（ラジアン）"""
    bm = bmesh.new(); cs, sn = math.cos(yaw), math.sin(yaw)
    x = z = 0.; rows = []
    for i in range(n + 1):
        t = i / n; ang = tilt - droop * t * t
        if i > 0: x += math.cos(ang) * length / n; z += math.sin(ang) * length / n
        w = width * math.sin(math.pi * min(1., t * .96 + .04) ** .8) if 0 < i < n else .002
        rows.append((x, z, w))
    vs = []
    for (x, z, w) in rows:
        for yy, dz in ((w, -fold * w), (0, 0), (-w, -fold * w)):
            lx, ly, lz = x, yy, z + dz
            vs.append(bm.verts.new((base[0] + lx * cs - ly * sn, base[1] + lx * sn + ly * cs, base[2] + lz)))
    for i in range(n):
        a = i * 3
        bm.faces.new([vs[a + 1], vs[a + 4], vs[a + 3], vs[a]])
        bm.faces.new([vs[a + 2], vs[a + 5], vs[a + 4], vs[a + 1]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    ob.data.materials.append(mm)
    return ob

def plant(kind):
    reset(); m = M2(); name = 'plant_' + kind
    pot = [cone('pot', .17, .245, .46, (0, 0, .25), m['cream'], 30, .006), cyl('saucer', .24, .03, (0, 0, .015), m['cream'], seg=30, bevel=.004)]
    clean_bake(pot, 'mat_pot_' + kind, CREAM, 512, k=1.6, hmax=.6, seed=17.1 if kind == 'a' else 19.3, blood=.4, dust=.8, rough=.35)
    cyl('rim', .253, .02, (0, 0, .48), m['brass'], seg=30, bevel=.003)
    cyl('soil', .225, .02, (0, 0, .47), m['soil'], seg=24, bevel=0)
    lv = []
    if kind == 'a':   # ゴムの木風：太めの茎に、幅広の葉が互い違い
        tube('stem', (0, 0, .47), (0, 0, 1.12), .016, m['wood'], 8)
        for i in range(17):
            h = .62 + i * .033; yaw = i * 2.4 + random.uniform(-.2, .2); t = i / 16
            lv.append(leaf('lf', (math.cos(yaw) * .012, math.sin(yaw) * .012, h), yaw, .3 - t * .08 + random.uniform(-.02, .02), .1 - t * .02, math.radians(38 + t * 25), .55, m['green'], 6, .55))
        for k in range(3):
            lv.append(leaf('lf', (0, 0, 1.12), k * 2.1 + .3, .17, .06, math.radians(80), .25, m['green'], 5, .5))
    else:   # 南国風：細長い葉が鉢の中心から弧を描く
        for i in range(24):
            yaw = i * 2.4 + random.uniform(-.2, .2); r = random.uniform(.0, .04)
            tl = random.uniform(.55, .85)
            lv.append(leaf('lf', (math.cos(yaw) * r, math.sin(yaw) * r, .47), yaw, tl, .04 + random.uniform(0, .015), math.radians(random.uniform(52, 82)), random.uniform(1.2, 2.0), m['green'], 8, .35))
    clean_bake(lv, 'mat_leaf_' + kind, '#2f6a32', 512, k=1.3, hmax=1.6, seed=21.7, blood=.0, dust=1.3, rough=.5, up=True, bumpk=.2, colfn=leaf_fn('#2a6430', '#4f9042' if kind == 'a' else '#57994a'))
    export(name); preview(name, 3.2, (0, 0, .85), -35, 16)

# ---------- ソファ ----------
def sofa():
    reset(); m = M2()
    ps = [cube('seatbase', (1.52, .74, .2), (0, 0, .2), m['leather'], .02),
          cube('cushionL', (.74, .62, .14), (-.375, -.05, .35), m['leather'], .04),
          cube('cushionR', (.74, .62, .14), (.375, -.05, .35), m['leather'], .04),
          cube('backL', (.74, .2, .42), (-.375, .245, .62), m['leather'], .05, rot=(math.radians(-7), 0, 0)),
          cube('backR', (.74, .2, .42), (.375, .245, .62), m['leather'], .05, rot=(math.radians(-7), 0, 0)),
          cube('backframe', (1.8, .14, .64), (0, .33, .5), m['leather'], .03)]
    for sx in (-1, 1):
        ps.append(cube('arm', (.17, .8, .58), (sx * .815, 0, .37), m['leather'], .05))
    clean_bake(ps, 'mat_sofa', '#16120f', 1024, k=1.2, hmax=.9, seed=23.4, blood=.3, dust=.45, dustcol='#8d887c', rough=.38, bumpk=2.2, bumpsc=170)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cone('foot', .018, .028, .08, (sx * .78, sy * .33, .04), m['brass'], 12, 0)
    export('sofa'); preview('sofa', 4.3, (0, 0, .45), -35, 18)

# ---------- ローテーブル ----------
def coffee_table():
    reset(); m = M2()
    ps = [cube('top', (1.2, .6, .04), (0, 0, .435), m['wood'], .012), cube('shelf', (1.0, .46, .02), (0, 0, .15), m['wood'], .006)]
    clean_bake(ps, 'mat_ctab', '#dcb680', 512, k=1.5, hmax=.5, seed=25.2, blood=.5, dust=.9, rough=.45, colfn=wood_fn(grain='x', rings=8., seed=5.), bumpsc=100)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cube('leg', (.03, .03, .41), (sx * .54, sy * .24, .205), m['brass'], .004)
    cube('apron_f', (1.08, .015, .03), (0, -.255, .395), m['brass'], .002); cube('apron_b', (1.08, .015, .03), (0, .255, .395), m['brass'], .002)
    cyl('tray', .13, .012, (.28, .02, .46), m['brass'], seg=24, bevel=.003)
    mug(m, .22, .02, .466); mug(m, .35, .06, .466)
    cube('mag', (.22, .3, .008), (-.3, .0, .459), m['cream'], .001, rot=(0, 0, math.radians(-14)))
    cube('mag2', (.2, .28, .006), (-.29, .0, .466), m['blue'], .001, rot=(0, 0, math.radians(-4)))
    export('coffee_table'); preview('coffee_table', 3.0, (0, 0, .3), -35, 24)

# ---------- 肖像画の額縁 ----------
def frame_portrait():
    reset(); m = M2()
    Z = 1.7; iw, ih = .9, 1.1; fw = .1
    ps = [cube('f_t', (iw + 2 * fw, .08, fw), (0, .012, Z + ih / 2 + fw / 2), m['brass'], .012), cube('f_b', (iw + 2 * fw, .08, fw), (0, .012, Z - ih / 2 - fw / 2), m['brass'], .012)]
    for sx in (-1, 1):
        ps.append(cube('f_s', (fw, .08, ih), (sx * (iw / 2 + fw / 2), .012, Z), m['brass'], .012))
        ps.append(cube('in_s', (.03, .1, ih), (sx * (iw / 2 - .005), -.0, Z), m['brass'], .005))
    for sz in (-1, 1): ps.append(cube('in_t', (iw + .02, .1, .03), (0, 0, Z + sz * (ih / 2 - .005)), m['brass'], .005))
    ps.append(cube('plaque', (.34, .02, .08), (0, .04, Z - ih / 2 - fw - .07), m['brass'], .004))
    ps.append(cube('lamp', (.6, .07, .035), (0, -.005, Z + ih / 2 + fw + .06), m['brass'], .012))
    ps.append(cube('lamparm', (.03, .09, .03), (0, .0, Z + ih / 2 + fw + .02), m['brass'], .004))
    clean_bake(ps, 'mat_frame', '#c5a04a', 512, k=1.0, hmax=3.0, seed=27.1, blood=.3, dust=1.0, dustcol='#b8a98a', rough=.4, metal=.75, colfn=gilt_fn())
    cube('backing', (iw + .08, .01, ih + .08), (0, .045, Z), m['dk'], 0)
    export('frame_portrait'); preview('frame_portrait', 3.6, (0, 0, Z), 25, 6)

# ---------- 事務室の机 ----------
def desk_office():
    reset(); m = M2()
    W, D = 1.6, .8
    ps = [cube('top', (W, D, .04), (0, 0, .745), m['white'], .01),
          cube('modesty', (1.3, .02, .42), (0, .36, .5), m['white'], .004),
          cube('pedestal', (.42, .68, .62), (.55, -.0, .4), m['white'], .01),
          cube('legL', (.04, .7, .72), (-.76, 0, .36), m['white'], .006)]
    clean_bake(ps, 'mat_odesk', '#ece8dc', 512, k=1.1, hmax=.9, seed=29.5, blood=1.1, dust=1.2, rough=.45, bumpk=.4)
    cube('edge', (W + .004, D + .004, .014), (0, 0, .725), m['wood'], .004)
    for z in (.62, .46, .3): cube('handle', (.16, .02, .018), (.55, -.35, z), m['brass'], .004); cube('seam', (.4, .004, .006), (.55, -.347, z - .09), m['dk'], 0)
    # 画面（ゲーム側の箱 .5×.32×.04、中心の高さ .92、y=+.2）の枠と台
    my = .2
    for sx in (-1, 1): cube('bz_s', (.022, .05, .36), (sx * .261, my, .92), m['dk'], .004)
    for sz in (-1, 1): cube('bz_t', (.54, .05, .022), (0, my, .92 + sz * .171), m['dk'], .004)
    cube('housing', (.5, .03, .3), (0, my + .035, .92), m['dk'], .01)
    cube('neck', (.06, .05, .08), (0, my + .05, .8), m['alu'], .004); cube('stand', (.26, .18, .014), (0, my + .02, .772), m['alu'], .004)
    cube('kb', (.44, .15, .016), (-.02, -.14, .773), m['wh'], .006); cube('kb_k', (.4, .11, .006), (-.02, -.14, .783), m['dk'], .002)
    cube('mouse', (.06, .1, .03), (.32, -.16, .78), m['wh'], .014)
    papers(m, [(-.55, -.12, .766, 14, .24, .32), (-.5, -.1, .771, -9, .24, .32), (.62, .22, .766, 31, .22, .3)])
    mug(m, -.62, .25, .765, m['cream'])
    cube('phone', (.18, .2, .06), (-.6, .0, .8), m['dk'], .01)
    ochair(m, .1, -.76, math.radians(24), (0, 0))
    export('desk_office'); preview('desk_office', 4.2, (0, -.2, .6), -38, 22)

# ---------- 総務の机 ----------
def desk_exec():
    reset(); m = M2()
    W, D = 1.6, .8
    ps = [cube('top', (W, D, .05), (0, 0, .74), m['wood'], .012),
          cube('pedestal', (.5, .7, .68), (.5, 0, .375), m['wood'], .01),
          cube('legL', (.05, .7, .72), (-.75, 0, .36), m['wood'], .008),
          cube('modesty', (1.0, .02, .5), (-.12, .34, .46), m['wood'], .004)]
    for z in (.62, .37, .13):
        ps.append(cube('drawer', (.44, .02, .22), (.5, -.352, z), m['wood'], .01))
    clean_bake(ps, 'mat_gdesk', '#d3a86c', 1024, k=.8, hmax=.9, seed=31.6, blood=.9, dust=1.0, rough=.42, colfn=wood_fn('#d8ae74', '#9c6a36', grain='x', rings=7., seed=9.), bumpsc=100)
    cube('topedge', (W + .008, D + .008, .012), (0, 0, .715), m['brass'], .003)
    for z in (.62, .37, .13): cube('handle', (.16, .025, .02), (.5, -.375, z), m['brass'], .005)
    cube('keylock', (.025, .012, .03), (.5, -.37, .7), m['brass'], .002)
    cube('pad', (.64, .4, .012), (-.1, -.12, .771), m['leather'], .004)
    papers(m, [(-.1, -.06, .778, 8, .22, .3), (.18, .24, .767, -20, .25, .32), (-.7, .2, .767, 5, .2, .28)])
    cyl('lbase', .07, .02, (-.6, .22, .775), m['brass'], seg=20, bevel=.004)
    tube('lstem', (-.6, .22, .78), (-.6, .22, 1.02), .01, m['brass'], 8)
    cyl('lshade', .09, .15, (-.6, .22, 1.03), m['glass'], rot=(0, math.pi / 2, 0), seg=18, bevel=.004)
    cube('nameplate', (.26, .03, .06), (.05, .0, .8), m['brass'], .004, rot=(math.radians(-14), 0, 0))
    cyl('penpot', .035, .09, (.42, .2, .815), m['brass'], seg=12, bevel=.003)
    mug(m, .63, .1, .765, m['white'])
    cube('frame', (.14, .018, .18), (.65, .3, .87), m['brass'], .004, rot=(math.radians(-8), 0, 0))
    cube('phone', (.17, .22, .06), (-.55, -.18, .8), m['dk'], .01)
    ochair(m, -.1, -.8, math.radians(-12), (0, 0), high=True, mm=mat('mat_leather_br', hexc('#2a1a12'), .42, .05))
    export('desk_exec'); preview('desk_exec', 4.4, (0, -.2, .6), -38, 22)

# ---------- ロッカー（クリーム色の鉄＋木目の扉） ----------
def locker_cream():
    reset(); m = M2(); A = m['brass']; Wd, D, H = .6, .6, 2.0
    body = [cube('body', (Wd, D, H), (0, 0, H / 2), m['cream'], .01), cube('top', (Wd + .02, D + .02, .03), (0, 0, H + .015), m['cream'], .006)]
    clean_bake(body, 'mat_lockc_body', '#e8dfc9', 512, k=1.4, hmax=2.0, seed=33.2, blood=.5, dust=.9, rough=.5)
    door = [cube('door', (Wd - .03, .022, H - .08), (0, -D / 2 - .008, H / 2), m['wood'], .006)]
    clean_bake(door, 'mat_lockc_door', '#d3a86c', 512, k=1.0, hmax=2.0, seed=35.9, blood=.8, dust=.7, rough=.45, colfn=wood_fn('#dcb680', '#a9773f', grain='z', rings=9., seed=4.), bumpsc=100)
    fy = -D / 2 - .02
    for z0 in (H * .86, H * .14):
        for i in range(5): cube('louver', (.26, .012, .012), (0, fy - .008, z0 + .04 - i * .02), m['dk'], .001, rot=(math.radians(-28), 0, 0))
    cube('plate', (.16, .006, .05), (0, fy - .006, H * .74), A, .002)
    cube('handle', (.025, .03, .16), (.2, fy - .025, H * .52), A, .005)
    for z0 in (H * .15, H * .85): cyl('hinge', .008, .12, (-Wd / 2 + .005, -D / 2 - .004, z0), A, seg=10, bevel=0)
    cube('base', (Wd + .006, D + .006, .05), (0, 0, .025), m['dkst'], .004)
    export('locker_cream'); preview('locker_cream', 5.0, (0, 0, 1.0), -35, 12)

# ---------- 2階への階段 ----------
def stairs_up():
    reset(); m = M2()
    ps = []
    for i in range(8):
        h = .15 + i * .3
        ps.append(cube(f'step{i}', (3.6, .6, h), (0, i * .6, h / 2), m['cream'], .006))
    clean_bake(ps, 'mat_stairs_up', CREAM, 1024, k=.6, hmax=2.3, seed=37.3, blood=.4, dust=1.0, rough=.28, bumpk=.2, colfn=marble_fn('#e7dec8', '#a89c84'))
    for i in range(8):
        h = .15 + i * .3
        cube(f'nose{i}', (3.6, .04, .012), (0, i * .6 - .28, h + .004), m['brass'], .002)
        cube(f'runner{i}', (1.7, .46, .008), (0, i * .6 + .02, h + .004), m['navy'], .002)
    for sx in (-1, 1):
        x = sx * 1.74
        for i in (0, 4, 7):
            h = .15 + i * .3
            cube('post', (.05, .05, .95), (x, i * .6 + .1, h + .475), m['brass'], .006)
        tube('handrail', (x, .1, .15 + .95), (x, 7 * .6 + .1, .15 + 7 * .3 + .95), .025, m['brass'], 12)
        tube('lowrail', (x, .1, .15 + .55), (x, 7 * .6 + .1, .15 + 7 * .3 + .55), .012, m['brass'], 8)
    export('stairs_up'); preview('stairs_up', 9, (0, 2.0, 1.0), -40, 20)

# ---------- バリケード ----------
def barricade():
    reset(); m = M2()
    ps = []
    # 横に倒した机（天板が正面を向く）
    ps.append(cube('deskA', (1.5, .05, .78), (-.1, .16, .46), m['white'], .01, rot=(math.radians(-6), 0, math.radians(3))))
    for sx in (-1, 1): ps.append(cube('legA', (.04, .66, .72), (-.1 + sx * .68, .5, .46), m['white'], .006, rot=(0, 0, math.radians(3))))
    # さかさまに乗せた机
    ps.append(cube('deskB', (1.46, .8, .045), (.15, .38, 1.2), m['white'], .01, rot=(math.radians(10), math.radians(-5), math.radians(-8))))
    for sx in (-1, 1): ps.append(cube('legB', (.04, .7, .62), (.15 + sx * .66, .38, 1.55), m['white'], .006, rot=(math.radians(10), math.radians(-5), math.radians(-8))))
    ps.append(cube('deskC', (.9, .6, .04), (.62, .28, .45), m['white'], .008, rot=(0, math.radians(90), math.radians(12))))
    ps.append(cube('cab', (.45, .62, .6), (-.7, .26, .3), m['white'], .01, rot=(0, 0, math.radians(-4))))
    clean_bake(ps, 'mat_barr_desk', '#ece8dc', 512, k=.9, hmax=1.8, seed=39.4, blood=1.4, dust=1.4, rough=.45)
    # 板
    cube('plank1', (.14, .03, 1.7), (-.35, .06, .95), m['wood'], .004, rot=(0, math.radians(26), 0))
    cube('plank2', (.14, .03, 1.5), (.55, .08, .8), m['wood'], .004, rot=(0, math.radians(-34), 0))
    ochair(m, -.5, .5, math.radians(200), (math.radians(78), math.radians(10)), z0=1.45)
    ochair(m, .55, .34, math.radians(60), (math.radians(-64), math.radians(-8)), z0=.95)
    ochair(m, .0, .65, math.radians(-30), (math.radians(20), math.radians(70)), z0=.55)
    export('barricade'); preview('barricade', 5.4, (0, .3, 1.0), -25, 12)

# ---------- 地下へ下りる階段の穴 ----------
def stairs_down():
    reset(); m = M2()
    W, L = 1.6, 1.2
    cols = ['#5a5046', '#3a332c', '#26211c', '#161310', '#0b0908']
    n = 5; sd = L / n
    for i in range(n):
        mm = mat(f'mat_sd{i}', hexc(cols[i]), .8)
        cube(f'tread{i}', (W - .04, sd * .62, .004), (0, L / 2 - sd * (i + .31), .003), mm, 0)
        mr = mat(f'mat_sr{i}', hexc(cols[min(4, i + 1)]), .9)
        cube(f'riser{i}', (W - .04, sd * .38, .004), (0, L / 2 - sd * (i + .81), .003), mr, 0)
    for i in range(3): cube(f'nose{i}', (W - .04, .018, .006), (0, L / 2 - sd * i - .01, .006), m['brass'], 0)
    # ふち（真ちゅうの見切り）
    cube('edge_s', (W + .1, .06, .014), (0, L / 2 + .03, .007), m['brass'], .003)
    for sx in (-1, 1): cube('edge_x', (.05, L, .014), (sx * (W / 2 + .0), 0, .007), m['brass'], .003)
    cube('edge_n', (W + .05, .04, .014), (0, -L / 2 - .0, .007), m['dkst'], .003)
    # 手すり
    for sx in (-1, 1):
        x = sx * (W / 2 + .06)
        for y in (L / 2 - .04, -L / 2 + .12): cube('post', (.045, .045, .9), (x, y, .45), m['brass'], .005)
        tube('rail', (x, L / 2 - .04, .9), (x, -L / 2 + .12, .9), .022, m['brass'], 10)
        tube('rail2', (x, L / 2 - .04, .5), (x, -L / 2 + .12, .5), .01, m['brass'], 8)
    export('stairs_down'); preview('stairs_down', 3.6, (0, 0, .2), -35, 28)

# ---------- 警備室 ----------
def secmon():
    reset(); m = M2()
    ps = [cube('body', (2.0, .5, .77), (0, 0, .385), m['dkst'], .012), cube('top', (2.04, .54, .03), (0, 0, .785), m['dkst'], .01)]
    clean_bake(ps, 'mat_secmon', '#33393e', 512, k=.8, hmax=.9, seed=41.5, blood=1.3, dust=1.2, rough=.5, bumpk=.5)
    cube('kick', (1.96, .46, .04), (0, 0, .02), m['dk'], .004)
    for i in range(4): cube('drawer', (.44, .006, .3), (-.75 + i * .5, -.253, .44), m['dk'], .004); cube('dh', (.2, .02, .016), (-.75 + i * .5, -.262, .54), m['steel'], .004)
    cube('stripe', (1.96, .006, .02), (0, -.253, .7), m['yellow'], 0)
    cube('kb1', (.44, .16, .02), (-.5, -.12, .81), m['dk'], .005); cube('kb2', (.44, .16, .02), (.4, -.12, .81), m['dk'], .005)
    cyl('ball', .035, .03, (.78, -.12, .825), m['redled'], seg=12, bevel=0)
    cube('intercom', (.2, .1, .08), (.9, .1, .85), m['dk'], .006); cube('icgrill', (.12, .004, .04), (.9, .047, .86), m['steel'], 0)
    for i in range(3): cyl('ic', .012, .01, (.84 + i * .06, .047, .82), [m['greenled'], m['amberled'], m['redled']][i], rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
    tube('mic', (-.9, .15, .8), (-.9, .05, 1.0), .008, m['steel'], 8); cyl('micb', .05, .02, (-.9, .15, .81), m['steel'], seg=14, bevel=.003)
    mug(m, 0.1, .1, .8, m['cream'])
    # モニター 4 枚の枠（画面の箱 .8×.48×.06 は y=-.15、中心の高さ 1.3 と 1.85、x=±.45）
    for sx in (-.45, .45):
        for sz in (1.3, 1.85):
            for s in (-1, 1): cube('bz_s', (.02, .09, .52), (sx + s * .42, -.15, sz), m['dkst'], .004)
            for s in (-1, 1): cube('bz_t', (.84, .09, .02), (sx, -.15, sz + s * .25), m['dkst'], .004)
            cube('mhousing', (.78, .05, .46), (sx, -.095, sz), m['dkst'], .01)
            cube('mled', (.03, .006, .01), (sx + .34, -.198, sz - .24), m['greenled'], 0)
    for x in (-.93, 0, .93): cube('post', (.05, .06, 1.35), (x, -.04, 1.47), m['dkst'], .005)
    for z in (1.3, 1.85): cube('rail', (1.9, .03, .04), (0, -.04, z), m['dkst'], .004)
    export('secmon'); preview('secmon', 5.5, (0, 0, 1.2), -28, 12)

def secpanel():
    reset(); m = M2()
    ps = [cube('body', (.7, .5, 1.1), (0, 0, .55), m['dkst'], .012), cube('top', (.72, .52, .03), (0, 0, 1.085), m['dkst'], .01)]
    clean_bake(ps, 'mat_secpanel', '#46524c', 512, k=1.2, hmax=1.2, seed=43.7, blood=1.3, dust=1.1, rough=.5, bumpk=.6)
    fy = -.25
    cube('door', (.62, .012, 1.02), (0, fy - .006, .55), m['dkst'], .006); cube('seam', (.003, .014, 1.0), (0, fy - .01, .55), m['dk'], 0)
    for z in (.2, .9): cyl('hinge', .008, .1, (-.33, fy, z), m['brass'], seg=8, bevel=0)
    cube('label', (.44, .006, .06), (0, fy - .015, 1.0), m['brass'], .002); cube('labeltxt', (.36, .004, .01), (0, fy - .019, 1.0), m['dk'], 0)
    for i, mm in enumerate([m['greenled'], m['greenled'], m['amberled'], m['redled']]): cyl('led', .017, .012, (-.2 + i * .13, fy - .018, .88), mm, rot=(math.pi / 2, 0, 0), seg=12, bevel=0)
    for gx in (-.16, .16):
        cyl('gauge_r', .075, .02, (gx, fy - .02, .68), m['brass'], rot=(math.pi / 2, 0, 0), seg=24, bevel=.003)
        cyl('gauge_f', .062, .006, (gx, fy - .032, .68), m['paper'], rot=(math.pi / 2, 0, 0), seg=24, bevel=0)
        tube('needle', (gx, fy - .036, .68), (gx + .03, fy - .036, .72), .003, m['dk'], 6)
    cube('slot', (.24, .02, .1), (0, fy - .02, .44), m['dk'], .004); cube('lever', (.04, .06, .18), (0, fy - .05, .44), m['redled'], .006)
    cyl('leverk', .03, .03, (0, fy - .085, .52), m['redled'], rot=(math.pi / 2, 0, 0), seg=14, bevel=.004)
    cyl('keyh', .035, .01, (-.2, fy - .016, .3), m['brass'], rot=(math.pi / 2, 0, 0), seg=18, bevel=0); cube('keyslot', (.008, .006, .028), (-.2, fy - .023, .3), m['dk'], 0)
    for i in range(7):
        cube('warn', (.05, .004, .06), (.07 + i * .045, fy - .017, .26), m['yellow'] if i % 2 == 0 else m['dk'], 0, rot=(0, math.radians(25), 0))
    cube('warn_frame', (.34, .004, .09), (.17, fy - .014, .26), m['dk'], 0)
    cube('base', (.74, .54, .04), (0, 0, .02), m['dk'], .004)
    cyl('lamp_seat', .05, .01, (0, 0, 1.105), m['steel'], seg=16, bevel=0)
    for z in (.6, .35): cube('vent', (.2, .004, .006), (.25, fy - .013, z), m['dk'], 0)
    export('secpanel'); preview('secpanel', 3.0, (0, 0, .6), -32, 14)

def desk_sec():
    reset(); m = M2()
    ps = [cube('top', (1.2, .6, .05), (0, 0, .78), m['dkst'], .01), cube('pedestal', (.4, .56, .7), (.38, 0, .38), m['dkst'], .008), cube('legL', (.04, .56, .76), (-.58, 0, .38), m['dkst'], .006), cube('modesty', (.8, .02, .4), (-.15, .27, .5), m['dkst'], .004)]
    clean_bake(ps, 'mat_secdesk', '#3a4046', 512, k=1.2, hmax=.9, seed=45.2, blood=1.4, dust=1.3, rough=.5, bumpk=.5)
    cube('topplate', (1.18, .58, .008), (0, 0, .808), m['paper'], .002)
    for z in (.6, .36, .14): cube('handle', (.14, .02, .016), (.38, -.29, z), m['steel'], .004); cube('seam', (.38, .004, .006), (.38, -.287, z + .09), m['dk'], 0)
    cube('radio', (.06, .035, .13), (-.38, .12, .875), m['dk'], .006); tube('antenna', (-.38, .12, .94), (-.38, .12, 1.04), .005, m['dk'], 6)
    cube('charger', (.1, .08, .03), (-.38, .12, .825), m['dk'], .004)
    cube('clipboard', (.22, .3, .012), (.1, -.1, .82), m['wood'], .003, rot=(0, 0, math.radians(12))); cube('clippaper', (.2, .27, .003), (.1, -.1, .828), m['paper'], 0, rot=(0, 0, math.radians(12)))
    mug(m, .4, .1, .805, m['white'])
    cyl('light', .028, .16, (-.1, .18, .885), m['dk'], rot=(math.pi / 2, 0, math.radians(30)), seg=12, bevel=.004)
    cube('phone', (.18, .2, .06), (-.25, -.12, .835), m['dk'], .01)
    ochair(m, -.1, -.7, math.radians(-18), (0, 0), mm=m['dkst'])
    export('desk_sec'); preview('desk_sec', 3.8, (0, -.2, .6), -38, 22)

# ---------- 非常口の表示板の枠 ----------
def exit_frame():
    reset(); m = M2()
    w, h = 1.3, .32; Z = 2.5
    ps = [cube('f_t', (w + .08, .05, .04), (0, .0, Z + h / 2 + .02), m['wh'], .006), cube('f_b', (w + .08, .05, .04), (0, 0, Z - h / 2 - .02), m['wh'], .006)]
    for sx in (-1, 1): ps.append(cube('f_s', (.04, .05, h), (sx * (w / 2 + .02), 0, Z), m['wh'], .006))
    ps.append(cube('back', (w + .06, .035, h + .06), (0, .0275, Z), m['wh'], .006))
    clean_bake(ps, 'mat_exitframe', WHITE, 256, k=1.0, hmax=3.0, seed=47.8, blood=.8, dust=1.1, rough=.4)
    for sx in (-1, 1): cube('rod', (.015, .015, .3), (sx * .5, .03, Z + h / 2 + .15), m['alu'], .002)
    cube('cap', (w + .1, .03, .012), (0, 0.02, Z + h / 2 + .045), m['alu'], .003)
    export('exit_frame'); preview('exit_frame', 3.2, (0, 0, Z), -22, 6)

JOBS = [('reception', reception), ('plant_a', lambda: plant('a')), ('plant_b', lambda: plant('b')), ('sofa', sofa), ('coffee_table', coffee_table),
        ('frame_portrait', frame_portrait), ('desk_office', desk_office), ('desk_exec', desk_exec), ('locker_cream', locker_cream),
        ('stairs_up', stairs_up), ('barricade', barricade), ('stairs_down', stairs_down), ('secmon', secmon), ('secpanel', secpanel),
        ('desk_sec', desk_sec), ('exit_frame', exit_frame)]

def make_sheets():
    try:
        from PIL import Image, ImageDraw
    except Exception:
        return
    names = [n for n, _ in JOBS if os.path.exists(f'{OUT}/preview_{n}.png')]
    for s in range(0, len(names), 8):
        grp = names[s:s + 8]; w = h = 360
        sheet = Image.new('RGB', (w * 4, h * 2), (20, 22, 26)); d = ImageDraw.Draw(sheet)
        for i, n in enumerate(grp):
            im = Image.open(f'{OUT}/preview_{n}.png').convert('RGB').resize((w, h))
            sheet.paste(im, ((i % 4) * w, (i // 4) * h)); d.text(((i % 4) * w + 6, (i // 4) * h + 4), n, fill=(255, 255, 255))
        sheet.save(f'{OUT}/f1_sheet{s // 8}.png')

if __name__ == '__main__':
    o = os.environ.get('ONLY')
    for n, f in JOBS:
        if not o or o == n: f()
    make_sheets()

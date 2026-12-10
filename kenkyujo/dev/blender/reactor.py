"""サイレント夜：制御室を原子炉の中央制御室のテイストにするモデル（参考：原子炉制御盤の写真）。
 console_a / console_b : 操作卓（幅2.4×奥行.8、前面が -Y。机の高さ .8、奥にスロープの操作盤）。a=スイッチと指示計の列、b=古い CRT モニターとキーボード
 annunciator           : 壁の上に付ける警報表示窓の盤（幅2.4×高.8×奥行.12、前面 -Y。原点は背面中心の下）
 淡い灰緑色(#9db3a2)の鉄、白い名札、押しボタン・スイッチ・指示計。ランプは暗い発光の色つき。
props.py の道具を使う。"""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from props import *
import bmesh
from furniture import joinw

GREEN = '#9db3a2'

def lampmat(name, col, e=2.0):
    m = mat(name, hexc('#101010'), .3, 0, emit=hexc(col)); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = e; return m

def lens_mat(name='mat_lens_dirty', alpha=.58, col='#6e6a55'):
    m = mat(name, hexc(col), .55)
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Alpha'].default_value = alpha
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m

def switches(x0, y0, z0, nx, ny, pitch, m, rnd, tilt=0):
    for j in range(ny):
        for i in range(nx):
            cube('sw', (.012, .012, .02), (x0 + i * pitch, y0 + j * pitch * math.cos(tilt), z0 - j * pitch * math.sin(tilt)), m['steel'], bevel=.001)

def shell(W, D, H, slope):
    m = M()
    parts = [cube('cab', (W, D, H - .04), (0, 0, (H - .04) / 2), m['paint'], bevel=.01),
             cube('top', (W + .02, D + .02, .04), (0, 0, H - .02), m['paint'], bevel=.006)]
    # 奥のスロープ盤（くさび形：頭が高い）
    bm = bmesh.new()
    y0, y1 = D / 2 - .34, D / 2
    vs = [(-W / 2, y0, H), (W / 2, y0, H), (W / 2, y1, H), (-W / 2, y1, H), (-W / 2, y0, H + .03), (W / 2, y0, H + .03), (W / 2, y1, H + slope), (-W / 2, y1, H + slope)]
    vv = [bm.verts.new(v) for v in vs]
    for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vv[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('wedge'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('wedge', me); bpy.context.scene.collection.objects.link(ob); parts.append(ob)
    for x in (-W / 3, 0, W / 3):    # 前面の扉の割れ目
        parts.append(cube('seam', (.006, .006, H - .12), (x, -D / 2 - .002, (H - .04) / 2), m['dark'], bevel=0))
    return m, parts

def console(name, variant):
    reset(); random.seed(7 if variant == 'a' else 19)
    W, D, H = 2.4, .8, .8; sl = .16
    m, parts = shell(W, D, H, sl)
    joinw(parts, 'mat_console', hexc(GREEN), 1024, k=1.4, hmax=1.0, less=.25, grime=('#1d1f1a', '#6a6a58'))
    red = lampmat('mat_pb_red', '#e02a1a'); grn = lampmat('mat_pb_green', '#2aff6a'); amb = lampmat('mat_pb_amber', '#ffb020'); wht = mat('mat_label', hexc('#d8d6c8'), .7)
    lens = lens_mat('mat_lens_dirty', .6)
    yb = D / 2 - .17; zb = H + .045    # スロープ盤の面（傾き）
    ang = math.atan2(sl - .03, .34)
    def at_s(x, t):   # t: 0..1 手前→奥
        y = (D / 2 - .34) + t * .34; z = H + .03 + t * (sl - .03); return (x, y, z)
    if variant == 'a':
        for row in range(3):             # 押しボタンの列（色分け）
            for i in range(20):
                x = -W / 2 + .1 + i * .115; t = .2 + row * .28
                c = [red, grn, amb, wht][(i + row * 2) % 4] if (i + row) % 3 else red
                p = at_s(x, t)
                cyl('pb', .015, .012, (p[0], p[1], p[2] + .006), c, rot=(ang, 0, 0), seg=12, bevel=0)
                cyl('lens', .021, .02, (p[0], p[1], p[2] + .01), lens, rot=(ang, 0, 0), seg=12, bevel=.004)
        for i in range(9):               # 指示計
            p = at_s(-W / 2 + .2 + i * .27, .9)
            cyl('gauge_rim', .042, .014, (p[0], p[1] - .01, p[2] + .012), m['steel'], rot=(ang, 0, 0), seg=20, bevel=.002)
            cyl('gauge', .034, .016, (p[0], p[1] - .012, p[2] + .015), m['dark'], rot=(ang, 0, 0), seg=20, bevel=0)
            cube('needle', (.003, .003, .03), (p[0] + .004, p[1] - .014, p[2] + .026), wht, bevel=0, rot=(ang, 0, random.uniform(-.8, .8)))
        for i in range(8):               # 前の机に置いた切替スイッチ列
            cube('tgl', (.02, .02, .03), (-W / 2 + .25 + i * .29, -D / 2 + .15, H + .02), m['steel'], bevel=.003)
        for i in range(6):               # 名札
            cube('tag', (.12, .004, .03), (-W / 2 + .3 + i * .4, -D / 2 - .004, H - .16), wht, bevel=0)
    else:
        for i in range(5):               # ノブ（回転スイッチ）
            p = at_s(-W / 2 + .3 + i * .45, .65)
            cyl('knob', .025, .03, (p[0], p[1], p[2] + .02), m['dark'], rot=(ang, 0, 0), seg=16, bevel=.004)
            cube('knob_pt', (.004, .018, .004), (p[0], p[1] - .004, p[2] + .038), wht, bevel=0)
        for i in range(24):
            p = at_s(-W / 2 + .12 + (i % 12) * .2, .2 + (i // 12) * .3)
            cyl('pb', .012, .011, (p[0], p[1], p[2] + .0055), [grn, amb, red][i % 3], rot=(ang, 0, 0), seg=10, bevel=0)
            cyl('lens', .018, .018, (p[0], p[1], p[2] + .009), lens, rot=(ang, 0, 0), seg=10, bevel=.004)
        # 古い CRT モニター + キーボード + 紙の束
        # オシロスコープ風の測定器（ベージュの箱・四角いくぼんだ画面・下につまみの帯・上に持ち手）
        bz = H + .19; fy = -.19
        beige = mat('mat_crt', hexc('#b3ad98'), .6)
        cube('crt_body', (.56, .42, .36), (-.3, .02, bz), beige, bevel=.012)
        cube('crt_glass', (.38, .012, .24), (-.3, fy + .002, bz + .05), mat('mat_crt_glass', hexc('#05100a'), .15, .4, emit=hexc('#1c8a45')), bevel=.004)
        for sx, sz, w, h in ((0, .135, .44, .03), (0, -.035, .44, .03), (-.205, .05, .03, .2), (.205, .05, .03, .2)):
            cube('bz', (w, .02, h), (-.3 + sx, fy - .004, bz + sz), beige, bevel=.004)
        cube('strip', (.5, .015, .08), (-.3, fy - .004, bz - .1), beige, bevel=.004)
        kn = mat('mat_knob', hexc('#1c1c1c'), .45); kr = mat('mat_knob_red', hexc('#8c1a14'), .5)
        for i in range(5):
            cyl('knob', .016, .02, (-.3 - .2 + i * .1, fy - .02, bz - .1), kr if i in (1, 3) else kn, rot=(math.pi / 2, 0, 0), seg=16, bevel=.002)
        cube('handle', (.3, .03, .02), (-.3, .02 - .21, bz + .19), kn, bevel=.004)
        cube('handle2', (.3, .03, .02), (-.3, .02 - .21, bz + .19), kn, bevel=.004) if False else None
        blood = mat('mat_blood', hexc('#4a0508'), .12)
        import random as _r
        _r.seed(5)
        from furniture import lump as _lump
        for i in range(7):   # ガラスの上に飛んだ血（平たいしずく）
            bx = -.3 + _r.uniform(-.14, .14); bzz = bz + .05 + _r.uniform(-.09, .09); rr = _r.uniform(.012, .04)
            lo = _lump('blood%d' % i, (bx, fy - .004, bzz), rr, 1.0, .12, 1.0, 3 + i, .45, 2); lo.data.materials.append(blood)
        for i in range(4):   # 垂れたすじ
            bx = -.3 + _r.uniform(-.15, .15); L = _r.uniform(.04, .1)
            cube('drip%d' % i, (.007, .006, L), (bx, fy - .004, bz + .15 - L / 2 - _r.uniform(0, .03)), blood, bevel=0)
        cube('keyboard', (.46, .18, .03), (-.3, -.33, H + .02), mat('mat_kb', hexc('#c0bca8'), .6), bevel=.006)
        for i in range(3):
            cube('paper', (.3, .22, .004 + i * .004), (.6, -.05 + i * .01, H + .03 + i * .004), wht, bevel=0, rot=(0, 0, .15 * i))
        cube('binder', (.06, .26, .22), (.95, .15, H + .12), mat('mat_binder_blue', hexc('#2a4a8a'), .5), bevel=.004)
        cube('binder2', (.06, .26, .22), (1.02, .15, H + .12), mat('mat_binder_wh', hexc('#cfcfc4'), .5), bevel=.004)
    export(name); preview(name, 3.6, (0, 0, .6), -35, 24)

def annunciator():
    reset(); random.seed(3)
    m = M(); W, Hh, Dp = 2.4, .8, .12
    body = cube('body', (W, Dp, Hh), (0, -Dp / 2, Hh / 2), m['paint'], bevel=.008)
    joinw([body], 'mat_annunciator', hexc(GREEN), 1024, k=1.8, hmax=Hh, less=.2, grime=('#1d1f1a', '#6a6a58'))
    cream = mat('mat_window', hexc('#d8d2b8'), .5); lit_a = lampmat('mat_win_amber', '#ffb020', 2.2); lit_r = lampmat('mat_win_red', '#e02a1a', 2.2)
    covers = [lens_mat('mat_lens_dirty_%d' % i, a) for i, a in enumerate((.5, .62, .75))]
    nx, ny = 12, 5; ww, wh = .17, .11
    for j in range(ny):
        for i in range(nx):
            x = -W / 2 + .12 + i * (ww + .027); z = .1 + j * (wh + .04)
            c = lit_r if (i, j) in ((3, 1), (9, 3)) else lit_a if random.random() < .12 else cream
            cube('win', (ww, .012, wh), (x + ww / 2, -Dp - .004, z + wh / 2), c, bevel=.003)
            cube('cover', (ww + .006, .008, wh + .006), (x + ww / 2, -Dp - .014, z + wh / 2), covers[(i * 3 + j) % 3], bevel=.003)
    export('annunciator'); preview('annunciator', 3.4, (0, 0, .4), -25, 12)

def monitor_scope():
    """壁のモニター（オシロスコープ風）。原点＝画面の中心・背面。前面 -Y。開口 .9×.56、外形 1.06×.79。"""
    reset(); random.seed(11)
    m = M(); BEIGE = '#b3ad98'
    sw, sh, dp = .9, .56, .075
    ow, ot, ob_ = .08, .07, .16
    W = sw + 2 * ow; Hh = sh + ot + ob_; zc = (ot - ob_) / 2
    parts = [cube('barL', (ow, dp, Hh), (-(sw / 2 + ow / 2), -dp / 2, zc), m['paint'], bevel=.006),
             cube('barR', (ow, dp, Hh), ((sw / 2 + ow / 2), -dp / 2, zc), m['paint'], bevel=.006),
             cube('barT', (sw, dp, ot), (0, -dp / 2, sh / 2 + ot / 2), m['paint'], bevel=.006),
             cube('barB', (sw, dp + .02, ob_), (0, -(dp + .02) / 2, -sh / 2 - ob_ / 2), m['paint'], bevel=.006),
             cube('back', (W, .01, Hh), (0, .005, zc), m['paint'], bevel=0)]
    for sx in (-1, 1):   # ねじ（四隅）
        for z in (sh / 2 + ot / 2, -sh / 2 + .0):
            parts.append(cyl('screw', .008, .006, (sx * (sw / 2 + ow / 2), -dp - .001, z), m['dark'], rot=(math.pi / 2, 0, 0), seg=10, bevel=0))
    joinw(parts, 'mat_scope_body', hexc(BEIGE), 1024, k=1.6, hmax=Hh, less=.25, grime=('#3a352a', '#8a846c'))
    # 画面の奥のガラス枠（黒い目隠しの縁）
    cube('bezel_in', (sw + .01, .004, sh + .01), (0, -.002, 0), mat('mat_scope_dark', hexc('#0b0b0b'), .4), bevel=0)
    # 下のつまみの帯
    by = -dp - .02
    zb = -sh / 2 - ob_ / 2
    knob = mat('mat_knob', hexc('#1c1c1c'), .45); red = mat('mat_knob_red', hexc('#8c1a14'), .5)
    cap = mat('mat_knob_cap', hexc('#c9c4ae'), .5)
    for i, x in enumerate((-.38, -.24, -.10, .04, .18, .32)):
        cyl('kbase', .028, .006, (x, by - .003, zb + .005), cap, rot=(math.pi / 2, 0, 0), seg=20, bevel=0)
        cyl('knob', .02, .03, (x, by - .02, zb + .005), red if i in (1, 4) else knob, rot=(math.pi / 2, 0, 0), seg=20, bevel=.002)
        cube('mark', (.003, .003, .016), (x, by - .036, zb + .021), cap, bevel=0)
    for i, x in enumerate((-.45, .42)):   # 小ボタン
        cube('btn', (.04, .012, .022), (x, by - .008, zb + .035), knob, bevel=.002)
        cube('btn2', (.04, .012, .022), (x, by - .008, zb - .02), knob, bevel=.002)
    # 小さなランプ（汚れたレンズカバー付き）
    cyl('lamp', .008, .008, (.46, by - .004, zb), lampmat('mat_scope_lamp', '#ff5a20', 2.0), rot=(math.pi / 2, 0, 0), seg=14, bevel=0)
    cyl('lens', .013, .014, (.46, by - .008, zb), lens_mat('mat_lens_dirty_s', .6), rot=(math.pi / 2, 0, 0), seg=14, bevel=.002)
    # 側面の目盛りの小窓と調整つまみ（上）
    for x in (-.3, 0, .3):
        cyl('tk', .014, .012, (x, -dp - .006, sh / 2 + ot / 2), knob, rot=(math.pi / 2, 0, 0), seg=14, bevel=0)
    export('monitor_scope')
    for o in bpy.context.scene.objects: o.location.z += .5
    preview('monitor_scope', 2.2, (0, -.05, .5), -20, 8)

if __name__ == '__main__':
    import os
    o = os.environ.get('ONLY')
    if not o: console('console_a', 'a'); console('console_b', 'b'); annunciator(); monitor_scope()
    elif o == 'scope': monitor_scope()

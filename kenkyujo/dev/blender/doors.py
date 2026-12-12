"""サイレント夜：全フロアの扉・地下3階の非常階段・地下2階のエレベーターの中。
使い方: /tmp/bl/bvenv/bin/python doors.py <出力フォルダ>（ONLY=door_b3 などで 1 つだけ。確認の絵は doors_sheet0/1.png）
単位 m・床 Z=0。扉は「ちょうつがい側の端が原点」：板は x が .03〜1.17・z が .03〜2.17・厚み .08（y ±.04。ゲームの板は 1.2×2.2×.08）。手前も奥も同じように飾る。
 door_b3       : 地下3階（監禁部屋）の扉。さびた鉄・はげた緑の塗装・のぞき窓・ボルト・補強の帯・輪っかの取っ手・かんぬき・食事の小窓
 door_b2       : 地下2階（研究施設）の灰色の鉄扉。警告の帯・金属の蹴り板・小窓・レバー取っ手
 door_b2_cargo : 地下2階の搬出用エレベーターの扉 G（縦のリブ・縁の警告帯・T 字の取っ手）
 door_b1       : 地下1階の白い樹脂の扉（青い線・細長いガラスの小窓・アルミの縦の取っ手）
 door_b1_glass : 地下1階の会議室の扉 I（ガラスの板はゲーム側のまま。アルミの枠・取っ手・青い線だけ）
 door_f1       : 地上1階の木目の扉（6 枚の羽目板・真ちゅうのレバー・ちょうつがい）
 door_f1_exit  : 地上1階の非常口 Q（緑がかった金属の非常扉・押しバー・小窓・緑の帯）
 frame_b3 / frame_b2 / frame_b1 / frame_f1 : 扉の枠（原点は扉の開口部の床の中心。幅 1.2。板の周りに入れる細い枠）
 stairs_b3     : 地下3階の非常階段（1.7×1.1。下りは +Y。手すりが下へ向かって斜めに沈む。床の上だけで穴らしく見せる）
 elev_b2       : 地下2階のエレベーターの中（2×2 のマスの中心が原点。入り口は -Y。奥の壁の中央（1.6×2.6）は、ゲーム側の光る板のために空ける）
b1.py・f1.py の道具を使う。"""
import sys, math, random, os
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from f1 import *
from b2 import PAINT, GRIME
import numpy as np

random.seed(11)
DK = None

def base_mats():
    m = M2()
    m.update(paint=mat('mat_paintd', hexc('#808080'), .6), dkm=mat('mat_dkhole', hexc('#07080a'), .8),
             steelc=mat('mat_steelc', hexc('#aab2b6'), .35, .85),
             yellow=mat('mat_yellow2', hexc('#d9b21c'), .5),
             lamp=mat('mat_lamp_elev', hexc('#fff1d0'), .4, 0, emit=hexc('#fff1d0')))
    return m

def glass(name, col, alpha, rough=.05):
    m = mat(name, hexc(col), rough)
    m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = alpha
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    if hasattr(m, 'blend_method'):
        try: m.blend_method = 'BLEND'
        except Exception: pass
    return m

def stripe_mat(name, w, h, c1=(.85, .68, .06), c2=(.06, .06, .05), period=24, vertical=False, res=64):
    """警告の黄黒の斜めの帯の画像（幅:高さ = w:h）。cube の面の UV（0〜1）に貼る"""
    W = int(res * (w / min(w, h))) if w >= h else res
    H = res if w >= h else int(res * (h / w))
    W = max(W, 32); H = max(H, 32)
    xs, ys = np.meshgrid(np.arange(W), np.arange(H))
    s = (((xs + ys) // period) % 2).astype(np.float32)
    rgb = np.where(s[..., None] > 0, np.array(c1, np.float32), np.array(c2, np.float32))
    rgb = rgb * (.85 + .15 * np.random.default_rng(3).random((H, W, 1)))
    img = np.dstack([np.clip(rgb, 0, 1) ** (1 / 2.2), np.ones((H, W), np.float32)]).astype(np.float32)
    im = bpy.data.images.new(name, W, H, alpha=False)
    im.pixels.foreach_set(np.flipud(img).ravel()); im.pack()
    m = bpy.data.materials.new('mat_' + name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .55
    return m

def at0(parts):
    """全部を 1 つにして、原点を (0,0,0) に置く（ノイズの高さの基準がそろうように）"""
    ob = joinp(parts) if len(parts) > 1 else parts[0]
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return ob

def sides(fn):
    """手前（-y）と奥（+y）の両方に fn(s) で部品を作って、まとめて返す"""
    out = []
    for s in (-1, 1):
        r = fn(s)
        out += r if isinstance(r, list) else [r]
    return out

def bolts(rows, xs, ys, r, D, h=.012, seg=8):
    out = []
    for z in rows:
        for x in xs:
            for s in ys:
                out.append(cyl('bolt', r, h, (x, s * .052, z), D, rot=(math.pi / 2, 0, 0), seg=seg, bevel=0))
    return out

# ---------- 地下3階：さびた鉄の扉 ----------
def door_b3():
    reset(); m = base_mats(); D = m['paint']
    ps = [cube('slab', (1.14, .08, 2.14), (.6, 0, 1.1), D, .006)]
    for z in (.6, 1.25, 1.9):                                   # 補強の帯
        ps += sides(lambda s: cube('strap', (1.14, .012, .09), (.6, s * .046, z), D, 0))
    ps += bolts((.6, 1.25, 1.9), [.12 + i * .22 for i in range(5)], (-1, 1), .014, D)
    for x in (.06, 1.14):                                       # 縦の枠の山形鋼
        ps += sides(lambda s: cube('rib', (.05, .014, 2.1), (x, s * .047, 1.1), D, 0))
    for z in (.35, 1.1, 1.85):                                  # 帯ちょうつがい
        ps += sides(lambda s: cube('hingestrap', (.5, .018, .07), (.27, s * .058, z), D, 0))
        ps.append(cyl('barrel', .03, .16, (0, 0, z), D, seg=10, bevel=0))
    # のぞき窓（鉄格子つき）
    ps += sides(lambda s: cube('winframe', (.26, .024, .22), (.6, s * .052, 1.62), D, .004))
    ps += sides(lambda s: [cyl('bar', .006, .15, (.6 + i * .045, s * .07, 1.62), D, seg=6, bevel=0) for i in (-1, 0, 1)])
    # 食事の小窓
    ps += sides(lambda s: cube('flap', (.36, .022, .13), (.6, s * .052, .3), D, .004))
    # かんぬき・取っ手
    ps += sides(lambda s: [cube('plate', (.1, .014, .2), (1.03, s * .056, 1.0), D, .003),
                           cube('bolt_bar', (.4, .024, .035), (.85, s * .068, 1.2), D, .004),
                           cube('keeper', (.05, .03, .09), (1.05, s * .066, 1.2), D, .003),
                           torus('ring', .042, .009, (1.03, s * .082, 1.0), D, rot=(math.pi / 2, 0, 0))])
    ob = at0(ps)
    rust_weathered(ob, 'mat_door_b3', hexc('#4d5b52'), 640, k=1.0, hmax=2.2, less=-.08, grime=('#1d1a14', '#5a4c34'))
    for s in (-1, 1):
        cube('slit', (.2, .006, .02), (.6, s * .066, .3), m['dkm'], 0)
        cube('win_dk', (.16, .006, .12), (.6, s * .066, 1.62), m['dkm'], 0)
        cube('keyhole', (.012, .006, .03), (1.03, s * .064, .9), m['dkm'], 0)
    export('door_b3'); preview('door_b3', 4.4, (.6, 0, 1.1), -28, 8)

# ---------- 地下2階：灰色の鉄扉 ----------
def door_b2():
    reset(); m = base_mats(); D = m['paint']
    ps = [cube('slab', (1.14, .08, 2.14), (.6, 0, 1.1), D, .006)]
    ps += sides(lambda s: [cube('kick', (1.1, .012, .26), (.6, s * .046, .16), D, 0),
                           cube('rim_t', (1.1, .012, .04), (.6, s * .046, 2.12), D, 0)])
    for z in (.78, 1.05):
        ps += sides(lambda s: cube('pressed', (.92, .008, .035), (.6, s * .044, z), D, 0))
    ps += sides(lambda s: cube('winframe', (.3, .02, .46), (.6, s * .05, 1.55), D, .006))
    ps += sides(lambda s: [cube('rose', (.07, .012, .16), (1.03, s * .05, 1.0), D, .004),
                           cube('lever', (.15, .02, .03), (.96, s * .068, 1.0), D, .005),
                           cyl('hg', .022, .15, (0, 0, 1.1), D, seg=10, bevel=0)])
    ps += [cyl('hinge', .026, .18, (0, 0, z), D, seg=10, bevel=0) for z in (.4, 1.1, 1.8)]
    ob = at0(ps)
    rust_weathered(ob, 'mat_door_b2', hexc(PAINT), 640, k=1.0, hmax=2.2, less=.55, grime=GRIME)
    # 黄黒の警告の帯と金属の蹴り板のふち
    sm = stripe_mat('door_hazard', 1.1, .14, period=20)
    for s in (-1, 1):
        cube('hazard', (1.1, .006, .14), (.6, s * .054, .42), sm, 0)
        cube('hazard2', (1.1, .006, .06), (.6, s * .054, 1.9), stripe_mat('door_hazard2', 1.1, .06, period=14, res=32), 0)
        cube('glass_w', (.22, .008, .38), (.6, s * .052, 1.55), glass('mat_door_glass_b2', '#2f4650', .45), 0)
        cube('lever_a', (.15, .022, .03), (.96, s * .068, 1.0), m['steelc'], .004)
        cube('lever_g', (.03, .022, .06), (1.04, s * .068, 1.0), m['steelc'], .004)
    export('door_b2'); preview('door_b2', 4.4, (.6, 0, 1.1), -28, 8)

def door_b2_cargo():
    reset(); m = base_mats(); D = m['paint']
    ps = [cube('slab', (1.14, .08, 2.14), (.6, 0, 1.1), D, .006)]
    for i in range(7):                                          # 縦のリブ
        ps += sides(lambda s: cube('rib', (.06, .016, 2.0), (.12 + i * .15, s * .048, 1.1), D, .003))
    for z in (.2, 2.0):
        ps += sides(lambda s: cube('rail', (1.1, .02, .06), (.6, s * .05, z), D, .003))
    ps += sides(lambda s: [cube('hbase', (.12, .02, .14), (1.0, s * .056, 1.05), D, .004),
                           cyl('hpost', .014, .06, (.96, s * .08, 1.05), D, rot=(math.pi / 2, 0, 0), seg=8, bevel=0),
                           cyl('hbar', .017, .34, (.96, s * .11, 1.05), D, rot=(0, 0, 0), seg=10, bevel=0),
                           cyl('htop', .017, .2, (.96, s * .11, 1.22), D, rot=(0, math.pi / 2, 0), seg=10, bevel=0)])
    ps += [cyl('hinge', .026, .2, (0, 0, z), D, seg=10, bevel=0) for z in (.4, 1.1, 1.8)]
    ob = at0(ps)
    rust_weathered(ob, 'mat_door_b2c', hexc('#7d858a'), 640, k=1.0, hmax=2.2, less=.4, grime=GRIME)
    sm = stripe_mat('cargo_hazard', .1, 2.0, period=22, res=32)
    for s in (-1, 1):
        cube('hazard', (.1, .006, 2.0), (1.1, s * .056, 1.1), sm, 0)
        cube('lamp', (.06, .01, .06), (.2, s * .058, 2.0), m['amberled'], 0)
    export('door_b2_cargo'); preview('door_b2_cargo', 4.4, (.6, 0, 1.1), -28, 8)

# ---------- 地下1階：白い樹脂の扉 ----------
def door_b1():
    reset(); m = base_mats(); W = m['wh']
    ps = [cube('slab', (1.14, .08, 2.14), (.6, 0, 1.1), W, .01)]
    ps += sides(lambda s: [cube('panel', (1.0, .01, 1.9), (.6, s * .045, 1.1), W, .006)])
    clean_bake(ps, 'mat_door_b1', WHITE, 640, k=1.0, hmax=2.2, seed=21.3, blood=1.0, dust=1.0, rough=.4)
    A = m['alu']
    for s in (-1, 1):
        cube('line_v', (.014, .008, 2.0), (.2, s * .052, 1.1), m['blue'], 0)
        cube('line_h', (.88, .008, .02), (.62, s * .052, .3), m['blue'], 0)
        cube('winframe', (.17, .018, 1.12), (.84, s * .05, 1.5), A, .004)
        cube('win', (.11, .02, 1.05), (.84, s * .05, 1.5), glass('mat_door_glass_b1', '#bcd7ea', .3), 0)
        cube('kick', (1.0, .01, .12), (.6, s * .049, .1), A, .003)
        for z in (1.15, .85):
            cyl('stand', .01, .06, (1.06, s * .065, z), A, rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
        cyl('pull', .014, .4, (1.06, s * .095, 1.0), A, seg=12, bevel=0)
        cube('hb', (.03, .008, .05), (1.06, s * .046, 1.12), m['blueglow'], 0)
    for z in (.4, 1.1, 1.8): cyl('hinge', .02, .16, (0, 0, z), A, seg=10, bevel=0)
    export('door_b1'); preview('door_b1', 4.4, (.6, 0, 1.1), -28, 8)

def door_b1_glass():
    reset(); m = base_mats(); A = m['alu']
    for s in (-1, 1):
        cube('fr_t', (1.2, .1, .06), (.6, s * .0, 2.17, ), A, .004) if False else None
    for z in (.03, 2.17):
        cube('rail', (1.2, .1, .07), (.6, 0, z), A, .004)
    for x in (.03, 1.17):
        cube('stile', (.07, .1, 2.2), (x, 0, 1.1), A, .004)
    for s in (-1, 1):
        cube('line', (1.0, .008, .018), (.6, s * .054, .3), m['blue'], 0)
        for z in (1.35, .85):
            cyl('stand', .01, .08, (1.0, s * .07, z), A, rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
        cyl('pull', .016, .7, (1.0, s * .105, 1.1), A, seg=12, bevel=0)
    for z in (.4, 1.1, 1.8): cyl('hinge', .02, .16, (0, 0, z), A, seg=10, bevel=0)
    export('door_b1_glass'); preview('door_b1_glass', 4.4, (.6, 0, 1.1), -28, 8)

# ---------- 地上1階：木目の扉 ----------
def door_f1():
    reset(); m = base_mats(); D = m['wood']
    ps = [cube('slab', (1.14, .08, 2.14), (.6, 0, 1.1), D, .006)]
    for cx in (.32, .88):
        for z, h in ((.5, .56), (1.2, .7), (1.85, .5)):
            ps += sides(lambda s: cube('pad', (.42, .016, h), (cx, s * .046, z), D, .004))
    ob = at0(ps)
    clean_bake([ob], 'mat_door_f1', '#d3a86c', 640, k=1.0, hmax=2.2, seed=52.1, blood=.5, dust=.7, rough=.45,
               colfn=wood_fn('#dcb680', '#a9773f', grain='z', rings=9., seed=6.), bumpsc=100)
    B_ = m['brass']
    for s in (-1, 1):
        cube('bplate', (.06, .008, .22), (1.05, s * .056, 1.0), B_, .003)
        cyl('rose', .026, .014, (1.05, s * .066, 1.04), B_, rot=(math.pi / 2, 0, 0), seg=14, bevel=0)
        cube('lever', (.14, .018, .024), (.98, s * .082, 1.04), B_, .005)
        cyl('keyr', .01, .008, (1.05, s * .06, .92), B_, rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
        cube('kick', (1.0, .008, .14), (.6, s * .046, .1), B_, .003)
    for z in (.3, 1.1, 1.9): cyl('hinge', .016, .12, (0, 0, z), B_, seg=10, bevel=0)
    export('door_f1'); preview('door_f1', 4.4, (.6, 0, 1.1), -28, 8)

def door_f1_exit():
    reset(); m = base_mats(); D = m['paint']
    ps = [cube('slab', (1.14, .08, 2.14), (.6, 0, 1.1), D, .006)]
    ps += sides(lambda s: [cube('rim', (1.0, .01, .06), (.6, s * .045, .12), D, 0), cube('winframe', (.3, .02, .46), (.6, s * .05, 1.6), D, .006)])
    ps += [cyl('hinge', .024, .16, (0, 0, z), D, seg=10, bevel=0) for z in (.4, 1.1, 1.8)]
    ob = at0(ps)
    clean_bake([ob], 'mat_door_f1x', '#566a60', 640, k=1.0, hmax=2.2, seed=61.7, blood=.8, dust=.9, rough=.45, metal=.2)
    for s in (-1, 1):
        cube('glass_w', (.22, .008, .38), (.6, s * .052, 1.6), glass('mat_door_glass_f1', '#1f5b3a', .4), 0)
        cube('band', (.9, .006, .06), (.6, s * .05, 2.0), m['greenled'], 0)
        for x in (.28, .92):
            cube('mount', (.06, .03, .08), (x, s * .06, 1.0), m['steel'], .003)
        cube('pushbar', (.78, .035, .045), (.6, s * .09, 1.0), m['steel'], .006)
        cube('pad', (.12, .012, .1), (.6, s * .068, 1.0), m['redled'], 0)
    export('door_f1_exit'); preview('door_f1_exit', 4.4, (.6, 0, 1.1), -28, 8)

# ---------- 扉の枠 ----------
def frame_parts(D, deep=.14):
    ps = [cube('jamb', (.03, deep, 2.2), (sx * .585, 0, 1.1), D, 0) for sx in (-1, 1)]
    ps.append(cube('head', (1.2, deep, .03), (0, 0, 2.185), D, 0))
    ps.append(cube('sill', (1.2, deep, .02), (0, 0, .01), D, 0))
    return ps

def frame_b3():
    reset(); m = base_mats(); ob = at0(frame_parts(m['paint']))
    rust_weathered(ob, 'mat_frame_b3', hexc('#4a4a42'), 256, k=1.0, hmax=2.2, less=-.1, grime=('#1d1a14', '#5a4c34'))
    export('frame_b3'); preview('frame_b3', 4.4, (0, 0, 1.1), -28, 8)

def frame_b2():
    reset(); m = base_mats(); ob = at0(frame_parts(m['paint']))
    rust_weathered(ob, 'mat_frame_b2', hexc('#6d7478'), 256, k=1.0, hmax=2.2, less=.5, grime=GRIME)
    export('frame_b2'); preview('frame_b2', 4.4, (0, 0, 1.1), -28, 8)

def frame_b1():
    reset(); m = base_mats(); ob = at0(frame_parts(m['wh']))
    clean_bake([ob], 'mat_frame_b1', '#c3c9ce', 256, k=1.0, hmax=2.2, seed=71.2, blood=.5, rough=.4, metal=.5)
    export('frame_b1'); preview('frame_b1', 4.4, (0, 0, 1.1), -28, 8)

def frame_f1():
    reset(); m = base_mats(); ob = at0(frame_parts(m['wood']))
    clean_bake([ob], 'mat_frame_f1', '#b98a54', 256, k=1.0, hmax=2.2, seed=81.9, blood=.3, dust=.6, rough=.45,
               colfn=wood_fn('#cf9f64', '#9a6a36', grain='z', rings=9., seed=2.), bumpsc=100)
    export('frame_f1'); preview('frame_f1', 4.4, (0, 0, 1.1), -28, 8)

# ---------- 地下3階：非常階段（1.7×1.1。下りは +Y） ----------
def stairs_b3():
    reset(); m = base_mats(); D = m['paint']
    W, L = 1.7, 1.1; n = 6; sd = L / n
    cols = ['#3a3730', '#2a2823', '#1c1a17', '#121110', '#0a0a09', '#050505']
    for i in range(n):
        mm = mat(f'mat_b3sd{i}', hexc(cols[i]), .85)
        cube(f'tread{i}', (W - .22, sd * .62, .004), (0, -L / 2 + sd * (i + .31), .003), mm, 0)
        mr = mat(f'mat_b3sr{i}', hexc(cols[min(n - 1, i + 1)]), .9)
        cube(f'riser{i}', (W - .22, sd * .38, .004), (0, -L / 2 + sd * (i + .81), .003), mr, 0)
    sy = mat('mat_b3nose', hexc('#a8832a'), .6)
    for i in range(3): cube(f'nose{i}', (W - .22, .03, .006), (0, -L / 2 + sd * i + .015, .006), sy, 0)
    ps = []
    for sx in (-1, 1):                                          # 床のふちの鉄板（ふちどり）
        ps.append(cube('coam', (.13, L + .1, .012), (sx * (W / 2 - .065), 0, .006), D, .002))
    ps.append(cube('coam_n', (W, .1, .012), (0, -L / 2 - .05, .006), D, .002))
    # 手すり：下へ向かって斜めに沈む（高さ .95 → 床の下）
    z0, z1 = .95, -.1
    for sx in (-1, 1):
        x = sx * (W / 2 - .04)
        for y, h in ((-.5, .95), (.0, .65), (.5, .35)):
            ps.append(cyl('post', .017, h + .05, (x, y, (h - .05) / 2 - .0), D, seg=8, bevel=0))
        ps.append(tube('rail', (x, -.55, z0), (x, L / 2 + .08, z1), .024, D, 10))
        ps.append(tube('rail2', (x, -.55, .5), (x, L / 2 + .08, -.5 + .0), .012, D, 8))
        ps.append(cube('base', (.06, .09, .05), (x, -.55, .025), D, .003))
    ob = at0(ps)
    rust_weathered(ob, 'mat_stairs_b3', hexc('#4d5b52'), 512, k=1.4, hmax=1.0, less=-.05, grime=('#1d1a14', '#5a4c34'))
    export('stairs_b3'); preview('stairs_b3', 3.4, (0, 0, .3), -25, 32)

# ---------- 地下2階：エレベーターの中（2×2。入り口は -Y） ----------
def elev_b2():
    reset(); m = base_mats(); D = m['paint']
    ps = [cube('floor', (1.96, 1.96, .03), (0, 0, .015), D, 0), cube('ceil', (1.96, 1.96, .05), (0, 0, 2.425), D, 0)]
    for sx in (-1, 1):
        ps.append(cube('wall', (.03, 1.96, 2.4), (sx * .985, 0, 1.2), D, 0))
        for y in (-.65, 0, .65): ps.append(cube('seam', (.008, .02, 2.4), (sx * .965, y, 1.2), D, 0))
        ps.append(cube('kickw', (.02, 1.96, .12), (sx * .965, 0, .09), D, 0))
        ps.append(cube('back_s', (.2, .03, 2.4), (sx * .9, .965, 1.2), D, 0))
        ps.append(cyl('rail', .02, 1.5, (sx * .93, .05, .95), D, rot=(math.pi / 2, 0, 0), seg=10, bevel=0))
        for y in (-.55, .6): ps.append(cyl('stand', .01, .06, (sx * .955, y, .95), D, rot=(0, math.pi / 2, 0), seg=8, bevel=0))
    ps.append(cube('back_b', (1.6, .03, .1), (0, .965, .05), D, 0))
    ps.append(cube('back_t', (1.6, .03, .1), (0, .965, 2.35), D, 0))
    for i in range(11):                                         # 床の滑り止めの筋
        ps.append(cube('rib', (1.8, .03, .006), (0, -.9 + i * .18, .033), D, 0))
    for sx in (-1, 1): ps.append(cube('jamb', (.12, .1, 2.4), (sx * .94, -.95, 1.2), D, 0))
    ps.append(cube('lintel', (1.76, .1, .12), (0, -.95, 2.35), D, 0))
    ps.append(cube('sill', (1.3, .12, .03), (0, -.96, .015), D, 0))
    ob = at0(ps)
    rust_weathered(ob, 'mat_elev_b2', hexc('#80888d'), 640, k=1.0, hmax=2.4, less=.5, grime=GRIME)
    # 操作盤（右の壁）・ランプ・天井の明かり
    cube('cpanel', (.02, .3, .8), (.955, -.45, 1.3), m['steelc'], .003)
    for i in range(6):
        cyl('btn', .02, .014, (.94, -.45 + (i % 2) * .09 - .045, 1.55 - (i // 2) * .1), m['dk'] if i % 3 else m['blue'], rot=(0, math.pi / 2, 0), seg=14, bevel=0)
    cyl('keysw', .03, .016, (.94, -.45, 1.1), m['dk'], rot=(0, math.pi / 2, 0), seg=16, bevel=0)
    cube('keyslot', (.008, .008, .035), (.93, -.45, 1.1), m['alu'], 0)
    cube('disp', (.008, .16, .06), (.94, -.45, 1.78), m['amberled'], 0)
    cube('ceil_lamp', (1.2, .5, .01), (0, .35, 2.395), m['lamp'], 0)
    export('elev_b2'); preview('elev_b2', 4.2, (0, .2, 1.1), -18, 14)

JOBS = [('door_b3', door_b3), ('door_b2', door_b2), ('door_b2_cargo', door_b2_cargo), ('door_b1', door_b1), ('door_b1_glass', door_b1_glass),
        ('door_f1', door_f1), ('door_f1_exit', door_f1_exit), ('frame_b3', frame_b3), ('frame_b2', frame_b2), ('frame_b1', frame_b1),
        ('frame_f1', frame_f1), ('stairs_b3', stairs_b3), ('elev_b2', elev_b2)]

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
        sheet.save(f'{OUT}/doors_sheet{s // 8}.png')

if __name__ == '__main__':
    o = os.environ.get('ONLY')
    for n, f in JOBS:
        if not o or o == n: f()
    make_sheets()

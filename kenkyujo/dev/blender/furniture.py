"""サイレント夜：部屋の備品。使い方: python furniture.py <出力フォルダ>
 bed       : 廃屋の鉄パイプベッド＋汚れた毛布。中心が原点、長さ2.0が Blender の Y（頭は +Y）、幅1.0が X、マットレス上面 .49
 desk_office: 事務机（クリーム色の鉄、右に3段の袖）。中心が原点、1.6(X)×.8(Y)、天板上面 .81。袖の引き出しの正面は -Y
 desk_lab  : 実験台（黒い天板・白い鉄の脚・キャビネット）。中心が原点、1.0(X)×.6(Y)、天板上面 .83
 panel     : 配電盤。原点は背面の中心の床、背面が Y=0、正面は -Y（奥行き .1）、高さ .9、幅 .8。ランプはゲーム側(正面 x+.22・高さ .75)
props.py の道具(材質・weathering)を使う。単位m・床Z=0。"""
import sys, math
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from props import *
import bmesh
import random
from mathutils import Vector, noise

def lump(name, loc, r, sx, sy, sz, seed, amp=.35, subdiv=4):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    for v in bm.verts:
        p = v.co.copy()
        n = noise.noise(p * 3.2 + Vector((seed, seed * .7, seed * 1.3))) * amp + noise.noise(p * 8 + Vector((seed, 0, 0))) * amp * .5
        v.co = p * (1 + n); v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.location = loc
    for p in me.polygons: p.use_smooth = True
    return ob

def tube(name, a, b, r, m, seg=10):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, vertices=seg, location=(a + b) / 2)
    ob = bpy.context.active_object; ob.name = name
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); ob.data.materials.append(m)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def joinw(parts, name, base, res, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    rust_weathered(parts[0], name, base, res, **kw); return parts[0]

def bed():
    reset(); m = M(); wood = mat('mat_wood', hexc('#5a3d27'), .7)
    f = []
    for y, h in ((.97, .95), (-.97, .7)):     # 頭側・足側のパイプの枠
        for x in (-.47, .47): f.append(tube('post', (x, y, 0), (x, y, h), .018, m['steel']))
        f.append(tube('toprail', (-.47, y, h), (.47, y, h), .018, m['steel']))
        f.append(tube('midrail', (-.47, y, h * .42), (.47, y, h * .42), .014, m['steel']))
    for x in (-.47, .47): f.append(cube('siderail', (.035, 1.94, .06), (x, 0, .3), m['steel'], bevel=.004))
    f.append(cube('springs', (.92, 1.9, .015), (0, 0, .29), m['dark'], bevel=.002))
    joinw(f, 'mat_bed_frame', hexc('#6a6f6b'), 512, k=1.2, hmax=.9, less=.0)
    w = [cube('wood_head', (.88, .02, .34), (0, .97, .68), wood, bevel=.004), cube('wood_foot', (.88, .02, .25), (0, -.97, .5), wood, bevel=.004)]
    joinw(w, 'mat_bed_wood', hexc('#6b4a2e'), 256, k=2, hmax=.4, less=.5, grime=('#1e1510', '#5a4630'))
    mt = cube('mattress', (.92, 1.86, .12), (0, 0, .43), m['tag'], bevel=.03)
    rust_weathered(mt, 'mat_bed_mattress', hexc('#6f6a82'), 1024, k=1.4, hmax=.5, less=.9, grime=('#241d14', '#6e6046'))
    bl = [lump('blanket', (.02, -.12, .53), .5, .92, 1.15, .22, 2.2, .55, 5), lump('pile', (-.1, .35, .6), .22, 1.3, 1.0, .5, 7.1, .6, 4)]
    joinw(bl, 'mat_bed_blanket', hexc('#8a6f70'), 1024, k=1.6, hmax=.7, less=.95, grime=('#1c1a14', '#6b6a58'))
    export('bed'); preview('bed', 4.2, (0, 0, .35), -50, 25)

def desk_office():
    reset(); m = M(); cream = hexc('#b9b49c')
    f = [cube('top', (1.6, .8, .035), (0, 0, .7925), m['steel'], bevel=.008)]
    inset = cube('topface', (1.5, .7, .005), (0, 0, .812), m['steel'], bevel=.001)
    f.append(inset)
    for y in (-.36, .36): f.append(tube('legL', (-.76, y, 0), (-.76, y, .775), .02, m['steel'], 8))
    f.append(tube('rail_f', (-.76, -.36, .55), (-.76, .36, .55), .016, m['steel'], 8))
    f.append(cube('apron', (1.0, .02, .09), (-.1, .38, .72), m['steel'], bevel=.003))
    f.append(cube('ped', (.52, .74, .735), (.54, 0, .375 + .0), m['steel'], bevel=.01))
    for y in (-.36, .36): f.append(tube('legR', (.75, y, 0), (.75, y, .04), .02, m['steel'], 8))
    joinw(f, 'mat_desk_office', cream, 1024, k=1.6, hmax=.8, less=.55, grime=('#241c12', '#6b5b3d'))
    for i, (z, h) in enumerate(((.7, .1), (.55, .2), (.3, .35))):   # 3段の引き出し（正面 -Y）
        cube(f'dr{i}', (.46, .012, h - .02), (.54, -.376, z), m['steel'], bevel=.004)
        cube(f'hd{i}', (.2, .02, .018), (.54, -.388, z + h * .25), m['dark'], bevel=.004)
    export('desk_office'); preview('desk_office', 3.6, (0, 0, .4), -35, 24)

def desk_lab():
    reset(); m = M(); wh = hexc('#bfc1bb')
    top = cube('top', (1.0, .6, .04), (0, 0, .81), m['dark'], bevel=.004)
    rust_weathered(top, 'mat_lab_top', hexc('#1a1c1d'), 512, k=2, hmax=.83, less=.9, grime=('#0a0a0a', '#46473f'))
    f = []
    for x in (-.47, .47):   # 脚：板＋足のバー
        f.append(cube('leg', (.04, .46, .76), (x, 0, .38), m['steel'], bevel=.004))
        f.append(cube('foot', (.05, .56, .04), (x, 0, .02), m['steel'], bevel=.004))
    f.append(cube('rail', (.9, .03, .1), (0, .25, .72), m['steel'], bevel=.003))
    f.append(cube('cab', (.4, .5, .5), (.24, 0, .46), m['steel'], bevel=.008))
    joinw(f, 'mat_lab_frame', wh, 1024, k=2, hmax=.8, less=.5, grime=('#1f1f1a', '#6f6b56'))
    for i, z in enumerate((.6, .46, .32)):
        cube(f'dr{i}', (.36, .012, .12), (.24, -.256, z), m['steel'], bevel=.003)
        cube(f'hd{i}', (.12, .02, .014), (.24, -.268, z + .035), m['dark'], bevel=.003)
    export('desk_lab'); preview('desk_lab', 2.8, (0, 0, .4), -35, 22)

def wire(name, pts, r, color):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (c[0], c[1], c[2], 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.active_object
    ob.data.materials.append(mat('mat_wire_' + name.split('_')[0], color, .5))
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def panel():
    """配電盤：クリーム色の盤の扉が開き、主ブレーカー・黒いブレーカーの列・配線が見える（参考：分電盤の写真）。"""
    reset(); m = M(); W, H, Dp = .8, .9, .1; t = .012
    shell = [cube('back', (W, .01, H), (0, -.005, H / 2), m['paint'], bevel=.002),
             cube('left', (t, Dp, H), (-W / 2 + t / 2, -Dp / 2, H / 2), m['paint'], bevel=.002),
             cube('right', (t, Dp, H), (W / 2 - t / 2, -Dp / 2, H / 2), m['paint'], bevel=.002),
             cube('top', (W, Dp, t), (0, -Dp / 2, H - t / 2), m['paint'], bevel=.002),
             cube('bottom', (W, Dp, t), (0, -Dp / 2, t / 2), m['paint'], bevel=.002),
             cube('plate', (W - .04, .008, H - .04), (0, -.014, H / 2), m['paint'], bevel=.002)]
    th = math.radians(150); hx, hy = -W / 2, -Dp   # 扉：左のちょうつがいで開く
    dl = W - .02; dc = (hx + math.cos(th) * dl / 2, hy - math.sin(th) * dl / 2 - .006, H / 2)
    shell.append(cube('door', (dl, .012, H - .01), dc, m['paint'], bevel=.003, rot=(0, 0, th)))
    joinw(shell, 'mat_panel_cabinet', hexc('#bdb59b'), 1024, k=2.0, hmax=H, less=.2, grime=('#2a2218', '#6b5b3d'))
    y0 = -.018
    grey = mat('mat_mccb', hexc('#c9c6b8'), .4); blk = mat('mat_breaker', hexc('#0e0f10'), .3); sil = mat('mat_busbar', hexc('#a8aaa6'), .3, 1.)
    grn = mat('mat_switch_green', hexc('#1f8a3a'), .4); redm = mat('mat_red', hexc('#b0201a'), .4); yel = mat('mat_label_yellow', hexc('#c9a21a'), .6)
    cube('mccb', (.16, .07, .22), (-.22, y0 - .035, .62), grey, bevel=.006)
    cube('mccb_sw', (.035, .03, .06), (-.22, y0 - .085, .63), grn, bevel=.003)
    cyl('mccb_red', .008, .01, (-.15, y0 - .075, .52), redm, rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
    cube('warn', (.09, .004, .06), (-.22, y0 - .006, .44), yel, bevel=.001)
    for row, zc in enumerate((.56, .24)):
        for i in range(8):
            x = .02 + i * .04
            cube(f'brk{row}_{i}', (.036, .05, .1), (x, y0 - .025, zc), blk, bevel=.003)
            cube(f'sw{row}_{i}', (.014, .012, .03), (x, y0 - .056, zc + .01), sil, bevel=.001)
    for z in (.43, .4): cube('busbar', (.5, .006, .012), (.02 + .14, y0 - .01, z), sil, bevel=.001)
    random.seed(5)
    cols = {'yellow': hexc('#c9a21a'), 'blue': hexc('#2848a8'), 'red': hexc('#a82418'), 'white': hexc('#d8d6cc')}
    for i in range(9):   # 主ブレーカーから上へ回る黄色い配線ほか
        c = ('yellow', 'blue', 'red', 'white')[i % 4]
        x0 = -.28 + (i % 3) * .05
        wire(f'{c}_a{i}', [(x0, y0 - .06, .73), (x0 - .02, y0 - .04, .82), (x0 + .1 + i * .015, y0 - .04, .84), (.2 + i * .01, y0 - .04, .68), (.12 + i * .02, y0 - .04, .6)], .005, cols[c])
    for i in range(16):  # 下の列から垂れる配線
        c = ('white', 'blue', 'red', 'yellow')[i % 4]
        x = .02 + (i % 8) * .04
        side = -1 if i % 2 else 1
        wire(f'{c}_b{i}', [(x, y0 - .03, .19), (x + random.uniform(-.02, .02), y0 - .035, .1), (x + side * random.uniform(.05, .25), y0 - .03, .06), (x + side * random.uniform(.1, .3), y0 - .02, .03)], .004, cols[c])
    cyl('lamp_post', .006, .09, (.22, -.06, .75), m['dark'], rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
    for sx in (-.2, .2): cyl('conduit', .02, .5, (sx, -.05, H + .25), m['dark'], seg=12, bevel=0)
    export('panel'); preview('panel', 2.2, (0, -.05, .5), -25, 10)

def chain():
    """壁につながれた鎖と足かせ（参考：囚人の手枷・太い鎖）。壁(X=0の面)から +X へ、床へたれて先に足かせ。原点=壁の面の床。
    壁側の板は Z=.6 に。鎖は太い輪を交互に90度ずつ回して並べる。"""
    reset(); m = M(); st = mat('mat_chain_iron', hexc('#6b7075'), .4, .9)
    plate = cube('anchor', (.03, .26, .3), (.015, 0, .6), st, bevel=.004)
    cube('anchor_ring', (.05, .05, .05), (.045, 0, .6), st, bevel=.006)
    P0 = Vector((.05, 0, .6)); P1 = Vector((.88, .0, .12))   # 板 → 足かせ
    n = 10; links = []
    bmc = bmesh.new()
    pts = []
    for i in range(n + 1):
        t = i / n; p = P0.lerp(P1, t); p.z = .6 - .55 * (t ** 1.6); pts.append(p)
    A, Bw, r = .058, .04, .017
    for i in range(n):
        c0 = (pts[i] + pts[i + 1]) / 2; d = (pts[i + 1] - pts[i]).normalized()
        up = Vector((0, 0, 1)); e2 = (up - d * up.dot(d)).normalized(); e3 = d.cross(e2)
        if i % 2: e2, e3 = e3, -e2          # 奇数番目は進行方向を軸に90度回す
        ring = []
        for ui in range(24):
            u = ui / 24 * 2 * math.pi
            pu = c0 + d * (A * math.cos(u)) + e2 * (Bw * math.sin(u))
            nu = (d * (math.cos(u) / A) + e2 * (math.sin(u) / Bw)).normalized()
            row = []
            for vi in range(8):
                v = vi / 8 * 2 * math.pi
                row.append(bmc.verts.new(pu + nu * (r * math.cos(v)) + e3 * (r * math.sin(v))))
            ring.append(row)
        for ui in range(24):
            for vi in range(8):
                bmc.faces.new((ring[ui][vi], ring[(ui + 1) % 24][vi], ring[(ui + 1) % 24][(vi + 1) % 8], ring[ui][(vi + 1) % 8]))
    bmesh.ops.recalc_face_normals(bmc, faces=bmc.faces)
    me = bpy.data.meshes.new('links'); bmc.to_mesh(me); bmc.free()
    lo = bpy.data.objects.new('links', me); bpy.context.scene.collection.objects.link(lo)
    lo.data.materials.append(st)
    for p in me.polygons: p.use_smooth = True
    # 足かせ：C 字の輪(欠けあり) + 耳 + ボルト
    c = P1 + Vector((0, 0, 0))
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=False, radius=1, segments=32)
    bm.free()
    bpy.ops.mesh.primitive_torus_add(major_radius=.075, minor_radius=.02, major_segments=40, minor_segments=10, location=(c.x, c.y, .02 + .0), rotation=(0, 0, 0))
    ring = bpy.context.active_object; ring.scale = (1, 1, .8)
    bpy.ops.object.transform_apply(scale=True)
    me = ring.data; bm = bmesh.new(); bm.from_mesh(me)
    dele = [v for v in bm.verts if (v.co.x - c.x) > .045 and abs(v.co.y - c.y) < .028]   # 口をあける
    bmesh.ops.delete(bm, geom=dele, context='VERTS'); bm.to_mesh(me); bm.free()
    ring.data.materials.append(st)
    for p in ring.data.polygons: p.use_smooth = True
    for sy in (-1, 1):
        cube('ear', (.05, .02, .045), (c.x + .1, c.y + sy * .035, .02), st, bevel=.004)
    cyl('bolt', .008, .1, (c.x + .1, c.y, .02), st, rot=(math.pi / 2, 0, 0), seg=10, bevel=.001)
    cube('shackle_link', (.04, .03, .03), (c.x - .09, c.y, .02), st, bevel=.004)
    export('chain'); preview('chain', 2.0, (.45, 0, .25), 55, 28)

import os
if __name__ == '__main__':
  for _n in (os.environ.get('ONLY') or 'bed,desk_office,desk_lab,panel,chain').split(','):
    globals()[_n]()

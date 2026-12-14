"""サイレント夜：チュートリアルの山小屋の散らかった小物（tut_clutter.glb）。1 つの GLB に部屋じゅうの小物をまとめる（呼び出しを減らすため）。
使い方: /tmp/bl/bvenv/bin/python tut_clutter.py <GLB の出力フォルダ（assets/models）> <確認の絵のフォルダ>
座標は「部屋の座標そのまま」（tut_room.py と同じ）：Blender の x＝東、y＝北、z＝上、原点＝部屋の南西のすみの床。
ゲームでは placeGLB('tut_clutter.glb', X(0), 0, Z(0), PI)。当たり判定は付けない（大きい物のまわりの当たりは tutorial.js の solid のまま）。
  敷物（こたつの下）・こたつの上の小物（ノート PC・原稿・同人誌・みかんかご・ティッシュ・リモコン）・ブーツ・まき・コート・かべ時計・
  ペンダントライト（mat_shade_glow は停電で消す）・クリスマスツリー・棚・リュック・段ボール・ポスター・ドアマット。
商品名・ロゴは入れない。"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cottage as C
from cottage import *
import props as _p
_p.BEV_SEG = 2; _p.BEV_K = 1.0      # 小物は面取りを軽く（三角形を減らす）

RW, RD, RH = 6.0, 5.0, 2.6
_MM = {}
def mm(key, col, rough=.7, metal=0.):
    if key not in _MM or _MM[key].name not in bpy.data.materials: _MM[key] = mat('mat_' + key, hexc(col), rough, metal)
    return _MM[key]

def emat_tex(name, key, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = img(key)
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = strength; b.inputs['Roughness'].default_value = .4
    return m

def quad(name, c, w, d, m, rotz=0., z=0., flip=False, uv=(0, 0, 1, 1)):
    """水平な四角（上向き）。中心 c＝(x,y,z)、横 w（x）・奥行き d（y）。画像は全面に 1 まい（uv=(u0,v0,u1,v1)）"""
    hx, hy = w / 2, d / 2
    V = [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0)]
    F = [[0, 1, 2, 3]]; u0, v0, u1, v1 = uv
    ob = build(name, V, F, m, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)], sm=False)
    ob.rotation_euler = (0, 0, rotz); ob.location = c
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob

def place(obs, loc=(0, 0, 0), rot=(0, 0, 0)):
    xf(obs, loc, rot)

def rot_about(obs, pivot, euler):
    P = Vector(pivot); M_ = Matrix.Translation(P) @ Euler(euler).to_matrix().to_4x4() @ Matrix.Translation(-P)
    for o in obs: o.data.transform(M_)

def mk(fn, *a, **k):
    return scene_diff(fn, *a, **k)

def tex_extra():
    """小さな画像を足す（キーボード・画面・時計・ドアマット・ポスター）"""
    rnd = random.Random(5)
    # キーボード
    W, H = 256, 128; im = Image.new('RGB', (W, H), '#17171a'); d = ImageDraw.Draw(im)
    for r in range(5):
        y = 6 + r * 16; n = 14 if r < 4 else 8; x0 = 6 + (r % 2) * 4
        for k in range(n):
            x = x0 + k * 17
            if x + 14 < W - 4: d.rounded_rectangle([x, y, x + 14, y + 12], radius=2, fill='#3a3b40', outline='#0c0c0e')
    d.rounded_rectangle([60, 86, 190, 98], radius=2, fill='#3a3b40')
    d.rounded_rectangle([86, 104, 170, 124], radius=3, fill='#202226', outline='#44464c')
    im.save(f'{WORK}/tut_kbd.jpg', quality=82); TEXFILES['kbd'] = f'{WORK}/tut_kbd.jpg'
    # 画面：原稿ソフト（うす暗いパネル・コマ割りのプレビュー）
    W, H = 256, 160; im = Image.new('RGB', (W, H), '#e8eaee'); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 10], fill='#33363d'); d.rectangle([0, 10, 38, H], fill='#cfd3da'); d.rectangle([W - 44, 10, W, H], fill='#cfd3da')
    for k in range(7): d.rectangle([4, 16 + k * 18, 34, 28 + k * 18], fill='#9aa2b0')
    d.rectangle([62, 18, 190, 150], fill='#fbfaf4', outline='#555')
    for (x0, y0, x1, y1) in ((68, 24, 128, 70), (132, 24, 184, 70), (68, 76, 184, 100), (68, 106, 120, 144), (124, 106, 184, 144)):
        d.rectangle([x0, y0, x1, y1], outline='#222', width=2)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2; d.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], outline='#444', width=1)
    for k in range(5): d.rectangle([W - 40, 18 + k * 24, W - 6, 34 + k * 24], fill='#b7bdc9')
    im.save(f'{WORK}/tut_screen.jpg', quality=84); TEXFILES['screen'] = f'{WORK}/tut_screen.jpg'
    # かべ時計の文字盤（数字は点で）
    S = 256; im = Image.new('RGB', (S, S), '#f2ecdc'); d = ImageDraw.Draw(im); c = S // 2
    for k in range(12):
        a = math.tau * k / 12; r0, r1 = (.8 if k % 3 == 0 else .86) * c, .93 * c
        d.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + r1 * math.sin(a), c - r1 * math.cos(a))], fill='#2a2018', width=6 if k % 3 == 0 else 3)
    d.ellipse([c - 8, c - 8, c + 8, c + 8], fill='#2a2018')
    im.save(f'{WORK}/tut_clock.jpg', quality=84); TEXFILES['clock'] = f'{WORK}/tut_clock.jpg'
    # ドアマット（コイアのあらい繊維）
    a = fbm(11, 60, 10, (1, .3), 256); b = fbm(12, 3, 6, size=256)
    col = mixc(solid('#4a3822', 256), solid('#8a6a42', 256), sstep(a, .3, .8)) * (.8 + .3 * b[..., None])
    save_jpg(f'{WORK}/tut_doormat.jpg', col, 80); TEXFILES['doormat'] = f'{WORK}/tut_doormat.jpg'
    save_jpg(f'{WORK}/tut_doormat_n.jpg', nrm_h(a, 3.0), 75); TEXFILES['doormat_n'] = f'{WORK}/tut_doormat_n.jpg'
    # 厚手のコート・ダウンの色むら（ステッチ）
    for key, c1, c2 in (('coat_a', '#1f3552', '#142338'), ('coat_b', '#c4651f', '#8a420f'), ('coat_c', '#5a5a52', '#3c3c36')):
        col = t_fabric(c1, c2, size=256, seed=hash(key) % 97, weave=80)
        save_jpg(f'{WORK}/tut_{key}.jpg', col, 78); TEXFILES[key] = f'{WORK}/tut_{key}.jpg'
        h = col.mean(axis=2); save_jpg(f'{WORK}/tut_{key}_n.jpg', nrm_h(h, 2.0), 72); TEXFILES[key + '_n'] = f'{WORK}/tut_{key}_n.jpg'

# ====================== 小物 ======================
def b_rug():
    """こたつの下の敷物 2.7×2.3（部屋の座標）。厚み .014・ふちがほんの少しまくれる・短いほうのふちに房"""
    cx, cy, w, d = 3.2, 2.9, 2.7, 2.3
    nu, nv = 24, 20; P = []
    for i in range(nv + 1):
        row = []
        for j in range(nu + 1):
            x = cx - w / 2 + w * j / nu; y = cy - d / 2 + d * i / nv
            e = min(j, nu - j, i, nv - i) / 2.0
            z = .006 + .008 * min(1, e) + .006 * max(0, 1 - e) * math.sin(x * 9 + y * 3) * .0 + .004 * mnoise.noise(Vector((x * 2.3, y * 2.3, 3))) * min(1, e) + (.006 * (1 - min(1, e)) if (i in (0, nv) or j in (0, nu)) else 0)
            row.append((x, y, z))
        P.append(row)
    gridob('rug', P, M('rug'), uvf=lambda i, j: (j / nu * w / 1.1, i / nv * d / 1.1), ang=70)
    for sx in (-1, 1):                           # 房
        for k in range(30):
            y = cy - d / 2 + .03 + k * (d - .06) / 29
            tube('fringe', (cx + sx * (w / 2 - .01), y, .007), (cx + sx * (w / 2 + .09 + .02 * mnoise.noise(Vector((k * .7, sx, 0)))), y + .015 * math.sin(k), .004), .003, .003, M('paper'), 5, cap=False)

def b_doormat():
    m = tmat('mat_doormat', 'doormat', .98, ns=1.2)
    quad('doormat', (4.9, .46, .016), .9, .5, m, .0)
    ob = bpy.context.active_object
    cube('doormat_b', (.9, .5, .014), (4.9, .46, .007), m, bevel=.004)

def b_laptop():
    """ノート PC（開いたところ）。原点＝机にふれる底の中心、キーボードが -Y、ヒンジが +Y"""
    dk = mm('lap_dark', '#2a2c30', .35, .5)
    cube('lap_base', (.32, .22, .016), (0, 0, .008), dk, bevel=.004)
    quad('lap_kbd', (0, -.035, .0166), .28, .12, tmat('mat_kbd', 'kbd', .6))
    hy = .11; zz = .016
    lid = cube('lap_lid', (.32, .008, .21), (0, hy, zz + .105), dk, bevel=.003)
    scr = quad('lap_scr', (0, 0, 0), .3, .19, emat_tex('mat_screen_glow', 'screen', .3))     # 画面（いったん水平に作り、あとで立てる）
    scr.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))                                 # 立てる（面は -Y を向く）
    scr.data.transform(Matrix.Translation((0, hy - .0045, zz + .105)))
    # 画面の向き：quad は上向き（+Z）なので X まわり +90° で -Y 向きになる
    rot_about([lid, scr], (0, hy, zz), (math.radians(-20), 0, 0))
    cyl('lap_led', .0016, .001, (.13, -.1, .0165), glow('mat_led_g2', hexc('#4dff7a'), 2))

def b_manga_set():
    """原稿の山・散らばった原稿・同人誌・ペン（こたつの上、部屋の座標。上面 z=.40）"""
    Z = .40
    p1 = M('manga1'); p2 = M('manga2'); paper = mm('paper_w', '#f1ede0', .9)
    cube('ms_block', (.21, .297, .03), (2.93, 3.14, Z + .015), paper, bevel=.001, rot=(0, 0, .12))          # 山
    quad('ms_top', (2.93, 3.14, Z + .0306), .21, .297, p1, .12)
    for i, (x, y, r, m_) in enumerate([(3.08, 3.06, -.35, p2), (3.02, 2.72, .5, p1), (2.84, 3.28, .9, p2)]):   # 散らばった原稿
        quad(f'ms_loose{i}', (x, y, Z + .031 + .0006 * i), .21, .297, m_, r)
    # 同人誌（A5 の薄い本。表紙つき）を 3 冊重ねる
    for i, (x, y, r) in enumerate([(3.4, 3.2, .3), (3.41, 3.19, .25), (3.39, 3.2, .38)]):
        zb = Z + .0075 * i
        cube(f'db{i}', (.148, .21, .007), (x, y, zb + .0035), paper, bevel=.001, rot=(0, 0, r))
        quad(f'db_cover{i}', (x, y, zb + .0072), .146, .208, M(f'cover{i}'), r)
    # ペン・消しゴム・インク
    pen = tube('ms_pen', (3.22, 3.31, Z + .005), (3.34, 3.12, Z + .005), .0045, .0045, mm('pen_b', '#16161a', .4, .3), 8)
    tube('ms_pencil', (2.74, 2.98, Z + .004), (2.74 + .17, 3.0, Z + .004), .004, .004, mm('pencil', '#e3b23c', .6), 6)
    tube('ms_pencil_tip', (2.74 + .17, 3.0, Z + .004), (2.74 + .19, 3.0, Z + .004), .004, .0012, mm('pencil_w', '#d9b88a', .8), 6, cap=False)
    cube('ms_eraser', (.04, .018, .012), (3.0, 3.34, Z + .006), mm('eraser', '#f4f4ee', .85), bevel=.002, rot=(0, 0, .5))
    cyl('ms_ink', .018, .04, (3.12, 3.34, Z + .02), mm('ink', '#101216', .25, .1), seg=14, bevel=.002); cyl('ms_ink_cap', .011, .012, (3.12, 3.34, Z + .046), mm('ink_cap', '#2a2c30', .5, .3), seg=12, bevel=.001)

def b_mikan_basket():
    """みかんのかご（こたつの上）。かごは編み目のだるま形、みかん 7 個＋こたつの上に 3 個・むきかけの皮"""
    c = (3.18, 2.76); Z = .40
    wood = M('wood_b')
    prof = [(0, .0), (.075, .0), (.092, .006), (.108, .06), (.118, .075), (.113, .077), (.1, .066), (.095, .016), (0, .012)]
    bk = lathe('basket', densify(prof, 2), wood, 20, uvh=.08, ang=60)
    h1 = tube('bh1', (-.108, 0, .07), (-.095, 0, .16), .006, .006, wood, 6); h2 = tube('bh2', (.108, 0, .07), (.095, 0, .16), .006, .006, wood, 6)
    h3 = tube('bh3', (-.095, 0, .16), (.095, 0, .16), .006, .006, wood, 6)
    mk_ = M('mikan'); rnd = random.Random(8)
    ms = []
    for i, (x, y, z) in enumerate([(-.04, -.03, .06), (.04, -.03, .06), (0, .045, .06), (-.05, .04, .07), (.05, .04, .07), (0, 0, .095), (.02, -.04, .1)]):
        ms.append(blob('mikan', (x, y, z), (.032, .032, .027), mk_, 10, 7, rot=(0, 0, rnd.random() * 6), nz=.07, seed=i))
        ms.append(cyl('stem', .005, .004, (x, y, z + .027), mm('stem', '#4f7a2c', .6), seg=6, bevel=0))
    place([bk, h1, h2, h3] + ms, (c[0], c[1], Z))
    for i, (x, y) in enumerate([(3.42, 2.74), (3.06, 3.0)]):               # 机の上にもころがる
        blob('mikan_t', (x, y, Z + .027), (.032, .032, .027), mk_, 10, 7, rot=(0, 0, i), nz=.07, seed=i + 10)
    blob('peel1', (3.34, 2.62, Z + .004), (.045, .03, .004), mk_, 10, 6, rot=(0, 0, .6), nz=.35, seed=3)
    blob('peel2', (3.30, 2.58, Z + .004), (.03, .022, .004), mk_, 10, 6, rot=(0, 0, 1.4), nz=.35, seed=5)

def b_tissue_remote():
    Z = .40
    bx = cube('tissue', (.235, .115, .058), (3.52, 2.62, Z + .029), mm('tissue_box', '#86b9c4', .6), bevel=.006, rot=(0, 0, .35))
    cube('tissue_top', (.17, .035, .004), (3.52, 2.62, Z + .059), mm('tissue_hole', '#1a2a30', .6), bevel=.001, rot=(0, 0, .35))
    # ティッシュのはみ出し
    nu, nv = 10, 8; P = []
    for i in range(nv + 1):
        row = []
        for j in range(nu + 1):
            u = j / nu - .5; v = i / nv
            row.append((3.52 + (u * .13) * math.cos(.35) - (.0) * math.sin(.35), 2.62 + u * .13 * math.sin(.35), Z + .058 + v * .07 * (1 - .8 * abs(2 * u)) + .01 * math.sin(u * 10)))
        P.append(row)
    gridob('tissue_pop', P, mm('tissue_w', '#f4f3ee', .95), uvf=lambda i, j: (j / nu, i / nv), ang=70)
    blob('tissue_ball', (3.43, 2.52, Z + .018), (.03, .026, .02), mm('tissue_w', '#f4f3ee', .95), 10, 8, nz=.4, seed=3)
    # リモコン
    dk = mm('remote', '#1c1d20', .45, .1)
    cube('remote', (.048, .175, .016), (3.04, 2.55, Z + .008), dk, bevel=.006, rot=(0, 0, 1.1))
    for k in range(10):
        r_, c_ = divmod(k, 2); a = 1.1
        lx, ly = (c_ - .5) * .02, -.02 + r_ * .02 - .04
        px = 3.04 + lx * math.cos(a) - ly * math.sin(a); py = 2.55 + lx * math.sin(a) + ly * math.cos(a)
        cyl('rb', .0065, .003, (px, py, Z + .0175), mm('rbtn', '#8d8f94', .5), seg=8, bevel=0)
    a = 1.1; lx, ly = 0, .068
    cyl('rb_pw', .008, .003, (3.04 + lx * math.cos(a) - ly * math.sin(a), 2.55 + lx * math.sin(a) + ly * math.cos(a), Z + .0175), mm('rpw', '#d03a2a', .5), seg=10, bevel=0)

def b_boots():
    """戸口のブーツ 1 足と雪どけの水たまり（南の壁ぎわ、戸 x 4.42〜5.37 の手前の右）"""
    lea = mm('boot_leather', '#4a3524', .55); rub = mm('boot_rubber', '#1c1a18', .85); fur = mm('boot_fur', '#cfc3ad', .95)
    def one(c, rot, tip=False):
        parts = [cube('sole', (.105, .29, .028), (0, .0, .014), rub, bevel=.012)]
        parts.append(tube('shaft', (0, -.055, .035), (0, -.05, .30), .062, .056, lea, 10, cap=False))
        parts.append(blob('toe', (0, .07, .06), (.055, .1, .05), lea, 14, 10, nz=.04))
        parts.append(blob('instep', (0, .0, .1), (.058, .1, .075), lea, 12, 8, nz=.04))
        parts.append(tube('fur', (0, -.05, .29), (0, -.05, .32), .068, .07, fur, 10, cap=False))
        for k in range(6): parts.append(cube('lace', (.08, .004, .006), (0, -.03 + .02 * k, .105 + .004 * math.sin(k)), fur, bevel=.001))
        ob = join(parts, 'boot')
        if tip: ob.rotation_euler = (0, math.radians(80), rot); ob.location = (c[0], c[1], .09)
        else: ob.rotation_euler = (0, 0, rot); ob.location = (c[0], c[1], 0)
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    one((5.0, .56), .5); one((5.22, .6), 2.8, tip=True)
    cyl('puddle', .24, .003, (5.12, .55, .0015), amat('mat_puddle', hexc('#1a1410'), .55, .05), seg=24, bevel=0)

def b_firewood():
    """まきの山（南東のすみ）。割った木の山 3 段＋立てかけの板。東の壁（x=6）にそって南北に 2 列"""
    wood = M('wood_dk'); lt = M('wood_b'); rnd = random.Random(2)
    base_x = 5.62
    for row in range(4):
        n = 6 - row
        for k in range(n):
            y = .22 + k * .105 + row * .052 + rnd.uniform(-.005, .005); z = .045 + row * .088
            length = rnd.uniform(.4, .46)
            o = cyl('log', .045 + rnd.uniform(-.006, .008), length, (base_x + rnd.uniform(-.02, .03), y, z), wood, rot=(0, math.pi / 2, rnd.uniform(-.06, .06)), seg=9, bevel=0)
            cyl('logend', .04, .004, (base_x - length / 2 - .001, y, z), lt, rot=(0, math.pi / 2, 0), seg=9, bevel=0)
    for k in range(2):
        cube('pallet', (.5, .08, .02), (base_x, .22 + k * .5, .012), wood, bevel=.003)
    cube('kindling', (.34, .035, .03), (5.55, .84, .05), lt, bevel=.003, rot=(0, 0, .2)); cube('kindling', (.3, .035, .03), (5.5, .88, .08), lt, bevel=.003, rot=(0, 0, -.15))

def b_coats():
    """南の壁のコートかけ（x 1.3〜2.3、戸の左）：板のフック 4 つに、ダウン・パーカー・マフラー・毛糸の帽子"""
    yb = .052
    wd = M('wood_dk')
    tcube('hook_board', (1.1, .026, .13), (1.8, yb + .013, 1.78), wd, .5, bevel=.004)
    iron = mm('hook', '#26262a', .4, .8)
    hx = [1.4, 1.68, 1.96, 2.2]
    for x in hx:
        tube('hook', (x, yb + .026, 1.78), (x, yb + .09, 1.78), .008, .008, iron, 8)
        tube('hook_t', (x, yb + .09, 1.78), (x, yb + .09, 1.84), .008, .006, iron, 8)
    def coat(x, key, w, ln, ph):
        m = tmat('mat_' + key, key, .9, ns=1.4)
        # ダウン：ふくらんだ横縞（ステッチ）を持つ筒を平らにつぶす
        prof = []
        n = 10
        for i in range(n + 1):
            t = i / n; z = ln * (1 - t)
            r = (w / 2) * (1 + .09 * math.sin(i * math.pi * 1.0 * 1)) * (1 - .1 * t)
            prof.append((r, z - ln + 1.76 - .02))
        body = lathe('coat', [(0, prof[0][1])] + prof + [(0, prof[-1][1])], m, 12, uvh=1.0, ang=70)
        body.scale = (1, .32, 1); bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.transform_apply(scale=True)
        sl = [tube('sleeve', (sx * (w / 2 - .03), 0, 1.76 - .08), (sx * (w / 2 + .03 + .02 * ph), .0, 1.76 - ln * .8), .055, .045, m, 8) for sx in (-1, 1)]
        col = tube('collar', (0, 0, 1.76 - .03), (0, .0, 1.76 + .0), w * .32, w * .3, m, 12, cap=False)
        ob = join([body] + sl + [col], 'coat'); ob.location = (x, yb + .1 + .02 * ph, 0)
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.transform_apply(location=True)
    coat(1.4, 'coat_a', .46, .72, 0); coat(1.68, 'coat_b', .42, .64, 1)
    # マフラー・帽子
    sc = []
    for i in range(14):
        sc.append(blob('scarf', (1.96, yb + .1 + .012 * (i % 2), 1.72 - i * .035), (.05, .02, .02), M('quilt'), 10, 6, nz=.1, seed=i))
    sc.append(blob('beanie', (2.2, yb + .105, 1.74), (.09, .09, .1), M('blanket'), 14, 10, nz=.05))
    sc.append(blob('pom', (2.2, yb + .105, 1.84), (.03, .03, .03), M('white'), 10, 8, nz=.15))

def b_clock():
    """かべ時計（南の壁。戸とブレーカーのあいだ）"""
    c = (3.85, .06, 1.95)
    cyl('clk_rim', .15, .035, (c[0], c[1] + .0, c[2]), M('wood_dk'), rot=(math.pi / 2, 0, 0), seg=28, bevel=.004)
    f = cyl('clk_face', .132, .004, (c[0], c[1] + .019, c[2]), tmat('mat_clock', 'clock', .6), rot=(math.pi / 2, 0, 0), seg=28, bevel=0)
    # 文字盤の UV：円の中心を 0.5 に
    me = f.data; me.uv_layers.new(name='UVMap2'); uv = me.uv_layers[-1].data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = ((co.x - c[0]) / .264 + .5, (co.z - c[2]) / .264 + .5)
    me.uv_layers.remove(me.uv_layers[0]) if len(me.uv_layers) > 1 else None
    dk = mm('clk_hand', '#1c1814', .5)
    cube('clk_h1', (.012, .004, .085), (c[0] + .02, c[1] + .022, c[2] + .035), dk, bevel=.001, rot=(0, math.radians(35), 0))
    cube('clk_h2', (.008, .004, .11), (c[0] - .045, c[1] + .024, c[2] + .0), dk, bevel=.001, rot=(0, math.radians(-120), 0))
    cyl('clk_pin', .008, .006, (c[0], c[1] + .024, c[2]), dk, rot=(math.pi / 2, 0, 0), seg=10, bevel=0)

def b_pendant():
    """ペンダントライト：天井から細いコード、ほうろうのかさ（内がわが光る。mat_shade_glow は停電で消す）。部屋の中央 (3, 2.5)"""
    cx, cy = 3.0, 2.5
    cord = tube('pd_cord', (cx, cy, RH), (cx, cy, RH - .38), .004, .004, mm('cord', '#14110e', .6), 6)
    cyl('pd_rose', .045, .02, (cx, cy, RH - .01), mm('pd_white', '#e6e0d0', .5), seg=16, bevel=.003)
    cyl('pd_cap', .022, .05, (cx, cy, RH - .4 + .02), mm('pd_brass', '#a07a30', .35, .9), seg=14, bevel=.002)
    shade = lathe('pd_shade', [(.035, RH - .39), (.05, RH - .405), (.11, RH - .43), (.2, RH - .5), (.215, RH - .52), (.205, RH - .525), (.19, RH - .505), (.1, RH - .44), (.04, RH - .41)], mm('pd_enamel', '#d7cfb8', .35, .2), 28, ang=50)
    inner = lathe('pd_inner', [(.04, RH - .412), (.1, RH - .443), (.19, RH - .505), (.196, RH - .515)], glow('mat_shade_glow', hexc('#ffb866'), .7), 28, ang=50)
    for o in (shade, inner): o.location = (cx, cy, 0)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (shade, inner): o.select_set(True)
    bpy.context.view_layer.objects.active = shade; bpy.ops.object.transform_apply(location=True)
    # 電球（口金だけ。たまは tutorial.js の球）
    cyl('pd_socket', .02, .05, (cx, cy, RH - .43), mm('pd_socket', '#3a3836', .5, .3), seg=12, bevel=.002)

def b_tree():
    """クリスマスツリー（北東のすみ (5.45, 4.65)）：ふさふさの段・鉢・星・オーナメントの玉は tutorial.js の光る玉と別の、光らない小さな飾り"""
    cx, cy = 5.45, 4.65
    gm = mm('tree_green', '#1d4a2a', .9); gm2 = mm('tree_green2', '#2b6a3a', .9)
    tiers = [(.30, .40, .40), (.55, .34, .36), (.80, .27, .32), (1.02, .21, .28), (1.22, .15, .24), (1.38, .08, .2)]
    rnd = random.Random(4)
    obs = []
    for ti, (z0, r, hgt) in enumerate(tiers):
        nu, nv = 22, 5; P = []
        for i in range(nv + 1):
            t = i / nv; row = []
            for j in range(nu):
                a = math.tau * j / nu
                rr = r * (1 - t) * (1 + .18 * math.sin(a * 9 + ti) * (1 - t) + .06 * math.sin(a * 23))
                droop = .05 * (1 - t) ** 2 * (.5 + .5 * math.sin(a * 9 + ti))
                row.append((cx + rr * math.cos(a), cy + rr * math.sin(a), z0 + hgt * t - droop * 0 + (.04 * math.sin(a * 9 + ti) * (1 - t) if i == 0 else 0)))
            P.append(row)
        obs.append(gridob(f'tier{ti}', P, gm if ti % 2 else gm2, uvf=lambda i, j: (j / 22 * 3, i / 5 * 1.5), closed=True, flip=True, ang=75))
    obs.append(cyl('tr_trunk', .035, .35, (cx, cy, .18), M('wood_dk'), seg=10, bevel=.002))
    obs.append(cyl('tr_pot', .13, .2, (cx, cy, .1), mm('tr_pot', '#8a2a20', .5), seg=16, bevel=.006))
    obs.append(blob('tr_star', (cx, cy, 1.62), (.05, .05, .05), glow('mat_star2', hexc('#ffd34a'), 1.8), 6, 4))
    # 光らない飾り（金・赤・銀の玉）と、ふさのモール
    cols = ['red', 'gold', 'white', 'red', 'gold', 'white', 'red']
    for k in range(18):
        z = .38 + rnd.random() * 1.0; rr = (.36 * (1 - (z - .3) / 1.2)) * .9 + .02; a = rnd.random() * math.tau
        blob('orn', (cx + rr * math.cos(a), cy + rr * math.sin(a), z), (.022, .022, .022), M(rnd.choice(cols)), 6, 4)
    for k in range(34):                                      # モール（金のすじ）
        t = k / 33; z = .4 + t * .95; a = t * 9.5; rr = (.36 * (1 - (z - .3) / 1.2)) * .95 + .03
        blob('tinsel', (cx + rr * math.cos(a), cy + rr * math.sin(a), z), (.02, .02, .012), M('gold'), 5, 3)
    cube('tr_gift1', (.16, .16, .13), (cx - .38, cy - .12, .065), mm('gift1', '#b33a3a', .6), bevel=.004, rot=(0, 0, .3)); cube('tr_ribbon', (.164, .02, .132), (cx - .38, cy - .12, .065), M('gold'), bevel=.002, rot=(0, 0, .3))
    cube('tr_gift2', (.13, .1, .09), (cx - .22, cy - .36, .045), mm('gift2', '#3a62a8', .6), bevel=.004, rot=(0, 0, -.4))
    cube('tr_gift3', (.12, .12, .1), (cx + .3, cy - .33, .05), mm('gift3', '#e0c24a', .6), bevel=.004, rot=(0, 0, .8))

def b_rucksack():
    """リュック（こたつの座ぶとんのうしろ）"""
    c = (4.85, 3.5); gn = mm('pack_green', '#3d5a3a', .85); gd = mm('pack_dk', '#2a3a2a', .85); strap = mm('pack_strap', '#1c1c1a', .8)
    parts = [superbox('pk_body', (c[0], c[1], .27), (.17, .12, .27), gn, e=.4, seg=14, rings=8), superbox('pk_pocket', (c[0] - .0, c[1] - .13, .17), (.14, .05, .13), gd, e=.4, seg=14, rings=8),
             superbox('pk_lid', (c[0], c[1] + .01, .5), (.16, .12, .05), gd, e=.4, seg=14, rings=8)]
    parts.append(cube('pk_strap', (.03, .02, .3), (c[0] - .1, c[1] + .1, .27), strap, bevel=.004)); parts.append(cube('pk_strap2', (.03, .02, .3), (c[0] + .1, c[1] + .1, .27), strap, bevel=.004))
    parts.append(blob('pk_torch', (c[0] + .19, c[1] - .03, .22), (.03, .03, .09), mm('torch', '#c43a20', .5, .3), 10, 8))
    # 全体をすこし回す
    bpy.ops.object.select_all(action='DESELECT')
    for p_ in parts: p_.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    rot_about(parts, (c[0], c[1], 0), (0, 0, .5))

def b_boxes():
    """段ボール箱（西の壁ぎわ。原稿の資料）。ふたが開いて、同人誌がのぞく"""
    m = M('cardboard')
    b1 = tcube('cb1', (.46, .34, .3), (.36, 3.4, .15), m, .5, bevel=.004, rot=(0, 0, .08)); b2 = tcube('cb2', (.4, .3, .26), (.34, 3.88, .13), m, .5, bevel=.004, rot=(0, 0, -.1))
    cube('cb_tape', (.06, .34, .002), (.36, 3.4, .301), mm('tape', '#c9a65e', .5), bevel=0, rot=(0, 0, .08))
    for k, (dx, dy) in enumerate([(-.1, -.03), (.0, .0), (.1, .03)]):
        cube(f'cb_book{k}', (.15, .02, .21), (.4 + dx, 3.4 + dy, .36), M('white'), bevel=.002, rot=(0, .1 * k - .1, .08))
    quad('cb_lid', (.64, 3.35, .003), .3, .4, m, .5)

def b_poster():
    """ポスター（西の壁、ベッドとクローゼットのあいだ）。ふちがすこしまくれる"""
    m = M('cover3'); x0, y0, z0, w, h = .06, 3.0, 1.55, .4, .56
    V = [(x0, y0 - w / 2, z0 - h / 2), (x0, y0 + w / 2, z0 - h / 2), (x0, y0 + w / 2, z0 + h / 2), (x0, y0 - w / 2, z0 + h / 2)]
    build('poster', V, [[0, 1, 2, 3]], m, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], sm=False)
    for sy in (-1, 1): cyl('pin', .007, .006, (.065, 3.0 + sy * .17, 1.86), mm('pin', '#c8302a', .4), rot=(0, math.pi / 2, 0), seg=8, bevel=0)

def b_shelf():
    """北の壁（窓の右）の棚。マグカップ・ランタン・ラジオ・本"""
    y = RD - .06; x0 = 4.35; z = 1.5
    wd = M('wood_dk')
    tcube('sh_board', (1.0, .17, .03), (x0 + .5, y - .07, z), wd, .5, bevel=.004)
    for sx in (.08, .92): tcube('sh_brk', (.03, .13, .12), (x0 + sx, y - .06, z - .075), wd, .5, bevel=.003)
    cyl('mug1', .038, .09, (x0 + .15, y - .07, z + .06), M('ceramic'), seg=16, bevel=.002); cyl('mug2', .038, .09, (x0 + .26, y - .08, z + .06), M('ceramic_b'), seg=16, bevel=.002)
    lan = [cyl('ln_base', .06, .02, (x0 + .5, y - .07, z + .025), mm('lantern', '#38502e', .5, .4), seg=14, bevel=.003), cyl('ln_glass', .05, .1, (x0 + .5, y - .07, z + .09), amat('mat_ln_glass', hexc('#e8dcb8'), .5, .1), seg=14, bevel=0),
           cyl('ln_top', .062, .018, (x0 + .5, y - .07, z + .15), mm('lantern', '#38502e', .5, .4), seg=14, bevel=.003)]
    cube('radio', (.2, .08, .12), (x0 + .78, y - .07, z + .075), mm('radio', '#6a5a46', .5), bevel=.008)
    cyl('radio_knob', .014, .01, (x0 + .72, y - .115, z + .08), mm('knob_b', '#161616', .4), rot=(math.pi / 2, 0, 0), seg=10, bevel=0)

def b_snack_floor():
    """床の小物：空き缶の山（北の壁ぎわ）・ビニール袋・つぶれたポテチの袋"""
    for i in range(3):
        can_obj('fc', i % 2, (4.0 + i * .12, 4.62 - .02 * i, 0), (0, 0, i * 1.3), crush=(.7 if i in (1, 3) else 0.), seed=i, seg=10)
    can_obj('fc_l', 0, (4.7, 4.3, .033), (0, math.pi / 2, .7), crush=0.8, seed=9, seg=10)
    bag_obj('floor_bag', 1, (3.8, 4.45, .021), (-math.pi / 2, 0, .5), seed=4)

def build_all():
    new_scene()
    mk(b_rug); mk(b_doormat); mk(b_laptop); mk(b_manga_set); mk(b_mikan_basket); mk(b_tissue_remote); mk(b_boots); mk(b_firewood)
    mk(b_coats); mk(b_clock); mk(b_pendant); mk(b_tree); mk(b_rucksack); mk(b_boxes); mk(b_poster); mk(b_shelf); mk(b_snack_floor)

def lay_laptop():
    pass

if __name__ == '__main__':
    only = os.environ.get('ONLY', '')
    make_textures(); tex_extra()
    if only == 'clutter' or only == '':
        # ノート PC は部屋の座標へ置く（こたつの西がわ、画面が西＝相棒のほうを向く）
        new_scene()
        la = mk(b_laptop); place(la, (3.02, 2.9, .40), (0, 0, math.pi / 2 * 1))
        for fn in (b_rug, b_doormat, b_manga_set, b_mikan_basket, b_tissue_remote, b_boots, b_firewood, b_coats, b_clock, b_pendant, b_tree, b_rucksack, b_boxes, b_poster, b_shelf, b_snack_floor): mk(fn)
        export_glb('tut_clutter', q=70)
        C.PREV = sys.argv[2] if len(sys.argv) > 2 else '/tmp/bl/prev'
        # 確認の絵：部屋の中を 3 方向から（壁・床の箱は足さない）
        bpy.ops.mesh.primitive_plane_add(size=20, location=(3, 2.5, -.001)); fl = bpy.context.active_object; fl.data.materials.append(mat('prevfloor', hexc('#6a5238'), .9))
        for nm, (az, el, tg, dist) in {'a': (-30, 28, (3.2, 2.9, .5), 4.2), 'b': (140, 22, (4.8, 1.0, .5), 3.4), 'c': (-120, 18, (1.4, 2.4, 1.2), 4.5)}.items():
            for o in [o for o in bpy.data.objects if o.type in ('LIGHT', 'CAMERA')]: bpy.data.objects.remove(o)
            lights_and_cam(tg, dist, az, el, 960, 640, 40, energy=3.0); render(f'{C.PREV}/clutter_{nm}.png')

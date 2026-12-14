"""サイレント夜：チュートリアルの貸別荘（明るいモダンな内装。開発者の参考写真ふう）の「殻」と、壁・床・天井・戸の質感。
使い方: /tmp/bl/bvenv/bin/python tut_room.py <GLB の出力フォルダ（assets/models）> <確認の絵のフォルダ>
  ONLY=tex   画像だけ（assets/tex に tut_wall・tut_floor・tut_ceiling・tut_door の col と _n。_n は法線マップ）
  ONLY=shell tut_room_shell.glb だけ
  ONLY=clutter tut_clutter.glb だけ（clutter は tut_clutter.py）
GLB の座標は「部屋の座標そのまま」：Blender の x＝東、y＝北、z＝上、原点＝部屋の南西のすみの床。
ゲームでは placeGLB('tut_room_shell.glb', X(0), 0, Z(0), PI)（回転 PI で Blender の x,y がそのまま部屋の x,z になる）。
画像は numpy で作る（外のテクスチャは使わない）。"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cottage as C
from cottage import *     # bpy, bmesh, np, Image, fbm, sstep, rgb, mixc, solid, save_jpg, put, gridob, build, join, export_glb, M, new_scene, ...

TEXD = C.TEXD; WORK = C.WORK

# ====================== 画像（高さ → 法線マップ） ======================
def nrm_from_h(h, k=4.0):
    """継ぎ目なしの高さ（0..1）から法線マップ（OpenGL ふう：緑が上）。k が大きいほど凹凸が強い"""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5   # gy は行（下）向き
    n = np.dstack((-gx * k * h.shape[0] / 256, gy * k * h.shape[0] / 256, np.ones_like(h)))
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * .5 + .5

def tmat2(name, colp, nrmp=None, rough=.8, metal=0., ns=1.0):
    """色の画像（と法線マップ）の材質。画像はファイルから読んで GLB に詰める"""
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(colp); t.image.pack(); L.new(t.outputs['Color'], b.inputs['Base Color'])
    if nrmp:
        tn = N.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(nrmp); tn.image.colorspace_settings.name = 'Non-Color'; tn.image.pack()
        nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = ns
        L.new(tn.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = False
    return m

def wood_grain(seed, size, lo=1, hi=5):
    """板・丸太の長さ方向（横）に伸びるすじ"""
    return fbm(seed, lo, hi, (1, .05), size)

def savepair(name, col, nrm, q=84, qn=80, nsize=512):
    """色は 1024、法線マップは nsize（なだらかなので 512 で足りる。合計の重さをおさえる）"""
    save_jpg(f'{TEXD}/{name}.jpg', col, q)
    Image.fromarray((np.clip(nrm, 0, 1) * 255).astype(np.uint8)).resize((nsize, nsize), Image.LANCZOS).save(f'{TEXD}/{name}_n.jpg', quality=qn)


PLASTER_TILE = 2.0
def wall_tex(size=1024, seed=7):
    """白い漆喰のかべ：ほんのり温かい白・ごく細かいむら・かすかなこて跡"""
    n1 = fbm(seed, 2, 5, size=size); n2 = fbm(seed + 1, 40, 10, size=size); n3 = fbm(seed + 2, 6, 9, (1, .3), size)
    col = solid('#f1ede4', size) * (.95 + .05 * n1[..., None]) * (.97 + .03 * n2[..., None]) * (.985 + .02 * n3[..., None])
    return col, nrm_from_h(.6 * n2 + .4 * n3, 1.2)

def floor_tex(size=1024, seed=21):
    """明るい自然木のフローリング：1 枚の画像＝2m、板の幅 .1m（20 枚）。細い継ぎ目・うすい節・ほこり"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 20; pid = np.minimum(np.floor(X * n).astype(int), n - 1); fx = (X * n) % 1
    rng = np.random.default_rng(seed)
    tint = .93 + .1 * rng.random(n); off = rng.random(n); seam2 = rng.random(n) * .3 + .5
    g1 = fbm(seed, 1, 5, (.05, 1), size); g2 = fbm(seed + 1, 6, 10, (.08, 1), size); g3 = fbm(seed + 2, 2, 4, (1, 1), size)
    fib = fbm(seed + 6, 80, 11, (.02, 1), size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fx * 2.5 + .8 * g1 + .4 * g3 + rng.random(n)[pid] * 3))
    t = .3 * gr + .3 * g2 + .4 * fib
    col = mixc(solid('#c99d66', size), solid('#e8c997', size), sstep(t, .2, .85)) * tint[pid][..., None] * (.94 + .1 * g3[..., None])
    groove = sstep(np.abs(fx - .5), .47, .5)
    seam = np.exp(-(((Y + off[pid]) % 1) / .003) ** 2) + np.exp(-(((Y + off[pid] + seam2[pid]) % 1) / .003) ** 2)
    col *= (1 - .4 * groove - .3 * np.clip(seam, 0, 1))[..., None]
    h = .5 * g2 + .3 * fib - .5 * groove - .4 * np.clip(seam, 0, 1)
    for _ in range(5):
        cx, cy = rng.random(), rng.random(); r0 = .01 + .008 * rng.random()
        dx = (X - cx + .5) % 1 - .5; dy = (Y - cy + .5) % 1 - .5; d = np.sqrt(dx ** 2 + (dy * .6) ** 2); k = np.exp(-(d / r0) ** 2)
        col = mixc(col, solid('#9a6e3c', size), .5 * k)
    col = mixc(col, solid('#b08850', size), sstep(fbm(seed + 4, 2, 6, size=size), .6, .9) * .25)
    h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 3.0)

def ceil_tex(size=1024, seed=33):
    """杉・松の本実（さねはぎ）の天井板：1 枚の画像＝1.2m、板の幅 .12m。明るい黄みの木、はっきりした木目"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 10; pid = np.minimum(np.floor(Y * n).astype(int), n - 1); fy = (Y * n) % 1
    rng = np.random.default_rng(seed); tint = .9 + .18 * rng.random(n)
    g1 = fbm(seed, 1, 4, (1, .05), size); g3 = fbm(seed + 2, 2, 4, size=size); fib = fbm(seed + 6, 60, 11, (1, .02), size); g2 = fbm(seed + 1, 8, 10, (1, .06), size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fy * 5 + 1.2 * g1 + .5 * g3 + rng.random(n)[pid] * 4))
    t = .4 * gr + .25 * g2 + .35 * fib
    col = mixc(solid('#dcb985', size), solid('#f6e3bd', size), sstep(t, .2, .85)) * tint[pid][..., None] * (.92 + .12 * g3[..., None])
    groove = sstep(np.abs(fy - .5), .475, .5); col *= (1 - .5 * groove)[..., None]
    for _ in range(6):
        cx, cy = rng.random(), rng.random(); r0 = .012 + .01 * rng.random()
        dx = (X - cx + .5) % 1 - .5; dy = (Y - cy + .5) % 1 - .5; d = np.sqrt((dx / 1.8) ** 2 + dy ** 2); k = np.exp(-(d / r0) ** 2)
        col = mixc(col, solid('#a87b48', size), .5 * k)
    h = .5 * g2 + .3 * gr * .3 - .6 * groove; h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 2.5)

def door_tex(size=512, seed=41):
    """戸：明るい木のたて板 4 枚＋うすい横ざん"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 4; fx = (X * n) % 1; pid = np.minimum(np.floor(X * n).astype(int), n - 1)
    rng = np.random.default_rng(seed); tint = .92 + .12 * rng.random(n)
    g1 = fbm(seed, 1, 4, (1, .05), size).T; g2 = fbm(seed + 1, 8, 10, (1, .06), size).T; g3 = fbm(seed + 2, 2, 4, size=size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fx * 3 + 1.2 * g1 + rng.random(n)[pid]))
    t = .4 * gr + .6 * g2
    col = mixc(solid('#c4975e', size), solid('#e6c590', size), sstep(t, .2, .85)) * tint[pid][..., None] * (.93 + .1 * g3[..., None])
    groove = sstep(np.abs(fx - .5), .47, .5); col *= (1 - .45 * groove)[..., None]
    h = .5 * g2 - .6 * groove; h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 3.0)

def make_room_textures():
    os.makedirs(TEXD, exist_ok=True)
    for f in ('tut_logwall.jpg', 'tut_logwall_n.jpg'):          # 丸太の壁の画像は使わなくなった
        if os.path.exists(f'{TEXD}/{f}'): os.remove(f'{TEXD}/{f}')
    c, n = wall_tex(); savepair('tut_wall', c, n, 82, 78, 512)
    c, n = floor_tex(); savepair('tut_floor', c, n, 84, 80, 512)
    c, n = ceil_tex(); savepair('tut_ceiling', c, n, 82, 80, 512)
    c, n = door_tex(); savepair('tut_door', c, n, 82, 80, 256)
    print('room textures ok')

# ====================== 殻（かべ飾り・天井の照明・階段・テレビ台・ソファなど。部屋の座標そのまま） ======================
RW, RD, RH = 6.0, 5.0, 2.6

def rot_about(obs, pivot, euler):
    P = Vector(pivot); M_ = Matrix.Translation(P) @ Euler(euler).to_matrix().to_4x4() @ Matrix.Translation(-P)
    for o in obs: o.data.transform(M_)

def glowm(name, col, es):
    return glow(name, hexc(col), es)

def b_shell():
    new_scene()
    wp = M('wood_b'); wa = M('wood_a'); wh = M('paint_w'); steel = M('steel'); dk = mat('mat_tv_black', hexc('#0c0d10'), .25, .1)
    # 巾木（はばき）：明るい木。戸の口はあける
    for nm, sz, loc in (('sk_s1', (4.42, .016, .09), (2.21, .008, .045)), ('sk_s2', (.63, .016, .09), (5.685, .008, .045)), ('sk_n', (RW, .016, .09), (RW / 2, RD - .008, .045)),
                        ('sk_w', (.016, RD, .09), (.008, RD / 2, .045)), ('sk_e', (.016, RD, .09), (RW - .008, RD / 2, .045))):
        tcube(nm, sz, loc, wp, .5, bevel=.003)
    # すみの柱（4 本）
    for x, y in ((.05, .05), (RW - .05, .05), (.05, RD - .05), (RW - .05, RD - .05)):
        tcube('post', (.1, .1, RH), (x, y, RH / 2), wp, .5, bevel=.004)
    # 戸まわりの枠と取っ手
    dx0, dx1, dy = 4.42, 5.37, .095
    for nm, sz, loc in (('trim_l', (.07, .03, 2.06), (dx0 - .035, dy + .005, 1.03)), ('trim_r', (.07, .03, 2.06), (dx1 + .035, dy + .005, 1.03)), ('trim_t', (1.14, .03, .08), ((dx0 + dx1) / 2, dy + .005, 2.04))):
        tcube(nm, sz, loc, wp, .5, bevel=.004)
    cyl('lever_rose', .03, .012, (dx0 + .08, dy + .006, 1.0), steel, rot=(math.pi / 2, 0, 0), seg=16, bevel=0)
    cube('lever', (.12, .012, .018), (dx0 + .14, dy + .045, 1.0), steel, bevel=.004); cyl('lever_p', .008, .045, (dx0 + .08, dy + .028, 1.0), steel, rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
    # 天井のダウンライト 5 つ（mat_downlight_glow は停電で消す）と火災報知器
    gl_m = glowm('mat_downlight_glow', '#fff0d0', 2.2)
    for (x, y) in ((2.0, 1.25), (4.0, 1.25), (2.0, 3.75), (4.0, 3.75), (3.0, 2.5)):
        cyl('dl_rim', .068, .008, (x, y, RH - .004), wh, seg=24, bevel=0); cyl('dl_lens', .052, .006, (x, y, RH - .009), gl_m, seg=24, bevel=0)
    cyl('smoke', .055, .03, (4.6, 1.9, RH - .015), wh, seg=20, bevel=.004); cyl('smoke_c', .018, .006, (4.6, 1.9, RH - .032), mat('mat_smoke_c', hexc('#c8c9c9'), .5), seg=12, bevel=0)
    cyl('smoke_led', .003, .003, (4.62, 1.9, RH - .034), glow('mat_led_r2', hexc('#ff3b2a'), 3), seg=6, bevel=0)
    # エアコン（東の壁、冷蔵庫・ストーブの上）
    ac = mat('mat_ac', hexc('#f2f3f2'), .4, 0)
    cube('ac_body', (.2, .86, .27), (RW - .1 - .004, 3.0, 2.2), ac, bevel=.03); cube('ac_slot', (.012, .8, .035), (RW - .205, 3.0, 2.115), mat('mat_ac_slot', hexc('#2b2d30'), .5), bevel=.004)
    cube('ac_vent', (.012, .78, .02), (RW - .202, 3.0, 2.32), mat('mat_ac_slot', hexc('#d4d6d6'), .5), bevel=.003)
    cube('ac_led', (.004, .02, .01), (RW - .2, 3.35, 2.2), glow('mat_led_g3', hexc('#4dff7a'), 2), bevel=0)
    # 壁のあかり（戸のそば、南の壁）。あたたかい光るガラス（mat_sconce_glow）
    cyl('sc_plate', .045, .012, (5.72, .006, 1.78), mat('mat_sc_metal', hexc('#a39a88'), .35, .8), rot=(math.pi / 2, 0, 0), seg=16, bevel=0)
    cyl('sc_arm', .008, .08, (5.72, .05, 1.78), mat('mat_sc_metal', hexc('#a39a88'), .35, .8), rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
    cyl('sc_glass', .06, .17, (5.72, .12, 1.78), glowm('mat_sconce_glow', '#ffcf90', 1.3), seg=18, bevel=0)
    cyl('sc_cap', .062, .012, (5.72, .12, 1.87), mat('mat_sc_metal', hexc('#a39a88'), .35, .8), seg=18, bevel=0)
    # 長い低い造りつけの棚（南の壁ぎわ）と、テレビ・DVD プレーヤー・DVD
    x0, x1, zd = .45, 3.4, .4
    tcube('tv_top', (x1 - x0, zd, .04), ((x0 + x1) / 2, zd / 2, .43), wp, .6, bevel=.004)
    tcube('tv_low', (x1 - x0 - .06, zd - .06, .03), ((x0 + x1) / 2, zd / 2, .19), wp, .6, bevel=.004)
    for x in (x0 + .02, (x0 + x1) / 2 + .35, x1 - .02): tcube('tv_side', (.04, zd, .41), (x, zd / 2, .21), wp, .6, bevel=.003)
    tcube('tv_back', (x1 - x0, .012, .24), ((x0 + x1) / 2, .008, .3), wp, .6, bevel=0)
    tx = 1.55
    cube('tv_foot', (.3, .16, .012), (tx, .2, .456), dk, bevel=.003); cube('tv_neck', (.07, .03, .06), (tx, .22, .49), dk, bevel=.003)
    cube('tv_frame', (.78, .05, .47), (tx, .21, .76), dk, bevel=.01)
    tvs = mat('mat_tv_screen', hexc('#101820'), .08, .2)
    cube('tv_screen', (.74, .004, .43), (tx, .184, .76), tvs, bevel=0)
    cube('dvd', (.38, .24, .05), (tx, .2, .225), mat('mat_dvd', hexc('#c9cbcc'), .35, .6), bevel=.004); cube('dvd_front', (.36, .004, .035), (tx, .078, .225), mat('mat_dvd_f', hexc('#15161a'), .4, .1), bevel=0)
    cube('dvd_led', (.01, .002, .006), (tx + .1, .075, .225), glow('mat_led_b2', hexc('#4aa0ff'), 3), bevel=0)
    for k, c_ in enumerate(('#c8482a', '#2a5ea8', '#e0c24a', '#3a8a5a', '#f0f0e8')):
        cube('dvd_case', (.014, .13, .19), (2.25 + k * .018, .22, .305), mat('mat_dvdc%d' % k, hexc(c_), .5), bevel=.001)
    # 開いた階段（西の壁ぎわ。かざり）：段板が片持ちでうく、斜めの桁と手すり、ロフトの床
    NS = 7; z0 = 1.95; run = .2; rise = .27
    for i in range(NS):
        tcube('tread', (.7, .24, .04), (.4, z0 + i * run + .12, rise * (i + 1) - .02), wp, .6, bevel=.004)
    L = math.hypot(NS * run, NS * rise); ang = math.atan2(NS * rise, NS * run)
    cz = rise * NS / 2
    st = tcube('stringer', (.05, L + .2, .26), (.78, z0 + NS * run / 2, cz), wp, .6, bevel=.004); rot_about([st], (.78, z0 + NS * run / 2, cz), (ang, 0, 0))
    for i in range(0, NS, 2): tube('rail_p', (.78, z0 + i * run + .1, rise * (i + 1)), (.78, z0 + i * run + .1, rise * (i + 1) + .65), .012, .012, wh, 8)
    rl = tcube('rail', (.04, L, .04), (.78, z0 + NS * run / 2 - .02, cz + .67), wp, .6, bevel=.004); rot_about([rl], (.78, z0 + NS * run / 2 - .02, cz + .67), (ang, 0, 0))
    tcube('loft', (.95, 1.0, .1), (.475, z0 + NS * run + .5, rise * NS + .0 + .03), wp, .6, bevel=.004)
    tcube('loft_rail', (.04, 1.0, .06), (.93, z0 + NS * run + .5, rise * NS + .5), wp, .6, bevel=.003)
    for yy in (z0 + NS * run + .05, z0 + NS * run + .5, z0 + NS * run + .95): tube('loft_p', (.93, yy, rise * NS + .1), (.93, yy, rise * NS + .5), .014, .014, wh, 8)
    # ソファ（グレーの布）：3 人がけ。ひじかけ・背・座面のクッション・かざりクッション 2 つ。窓の下、こたつの北
    gr = M("grey"); sx, sy, sw, sd = 3.2, 4.58, 1.85, .76   # 背を北の壁につける（こたつとの間を通れるように .7m あける）
    tcube('sofa_base', (sw, sd, .2), (sx, sy, .16), gr, .6, bevel=.03)
    for k in (-1, 1): tcube('sofa_arm', (.17, sd, .5), (sx + k * (sw / 2 - .085), sy, .35), gr, .6, bevel=.04)
    tcube('sofa_back', (sw - .3, .22, .52), (sx, sy + sd / 2 - .11, .5), gr, .6, bevel=.05)
    for k in (-1, 0, 1): tcube('sofa_seat', (.5, .62, .14), (sx + k * .51, sy - .06, .33), gr, .6, bevel=.035)
    for k in (-1, 0, 1): tcube('sofa_bk', (.5, .16, .36), (sx + k * .51, sy + .27, .6), gr, .6, bevel=.045, rot=(-.14, 0, 0))
    for nm, c_, loc, r in (('cush_t', '#2f7a6a', (sx - .6, sy + .1, .52), (-.2, 0, .3)), ('cush_w', '#efece4', (sx + .62, sy + .1, .52), (-.2, 0, -.25))):
        cb = cube(nm, (.38, .12, .38), loc, mat('mat_' + nm, hexc(c_), .9), bevel=.05, rot=r)
    for x in (sx - sw / 2 + .08, sx + sw / 2 - .08):
        for y in (sy - sd / 2 + .08, sy + sd / 2 - .08): cyl('sofa_leg', .02, .07, (x, y, .035), wp, seg=8, bevel=0)
    export_glb('tut_room_shell', q=70)


if __name__ == '__main__':
    only = os.environ.get('ONLY', '')
    C.make_textures()
    if only in ('', 'tex', 'shell'): make_room_textures()
    if only in ('', 'shell'): b_shell()

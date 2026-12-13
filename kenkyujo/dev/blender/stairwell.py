"""サイレント夜：階段室（折り返し階段・コンクリートの階段室）の GLB。
使い方: /tmp/bl/bvenv/bin/python stairwell.py <出力フォルダ>（ONLY=stairwell_1f などで 1 つだけ。確認の絵は preview_*.png）
単位 m・床 Z=0。ゲーム側の座標をそのまま使えるように、部品は「ゲーム座標のずれ（dx＝東＋・dz＝北＋・y＝高さ）」で書く（G()）。
Blender の (x, y) ＝ (-dx, -dz)。これは Babylon に読むと、置いた場所からのずれがそのまま dx・dz になる（ry=0 のとき）。
 stairwell_1f  : 地上1階の階段室（6×6m。原点＝部屋の中心 x=5, z=-81）。下りの折り返し階段（床の穴・踊り場・戻りの段・穴の壁）、
                 上りの折り返し階段（2階側の踊り場）、手すり、段のふちの滑り止め、内側のコンクリートの壁、防火扉の枠と開いた扉、非常灯。
 stairwell_b1  : 地下1階の「地上への階段」（4×4m の階段室。原点＝(28, -72)＝北側が入り口のゲート）。上りの 2 つの階段・踊り場・手すり・滑り止め・コンクリートの壁。
 lamp_stair    : 蛍光灯（灯りの管の材質は mat_tube_glow。ゲームがちらつきの材質に差し替える）
 exit_light    : 緑の誘導灯（走る人の絵は PIL で自作）。正面は -Y
 extinguisher  : 消火器
質感：コンクリートは numpy で作った画像（JPEG）を cube_project で貼る。それ以外は定数色の PBR。"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
from furniture import tube
import numpy as np

WALLS = not os.environ.get('NOWALL')       # 確認の絵では壁・天井を作らない
H = 3.0                                    # 天井の高さ
DEEP = -3.6                                # 穴の底

def G(dx, dz, y=0.): return (-dx, -dz, y)

def gbox(name, x0, x1, z0, z1, y0, y1, m, bevel=0.):
    return cube(name, (x1 - x0, z1 - z0, y1 - y0), G((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2), m, bevel)

def gtube(name, a, b, r, m, seg=8):
    return tube(name, G(*a), G(*b), r, m, seg)

def gpost(name, dx, dz, y0, y1, r, m, seg=8):
    return cyl(name, r, y1 - y0, G(dx, dz, (y0 + y1) / 2), m, seg=seg, bevel=0)

# ---------- 材質 ----------
def concrete_mat(N=512, seed=5):
    rng = np.random.default_rng(seed)
    def fn(beta, sd, ax=1., ay=1.):
        r = np.random.default_rng(sd); w = r.standard_normal((N, N)); F = np.fft.fft2(w)
        fx = np.fft.fftfreq(N)[:, None] * ax; fy = np.fft.fftfreq(N)[None, :] * ay
        f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1; F = F / f ** beta; F[0, 0] = 0
        n = np.real(np.fft.ifft2(F)); return (n - n.mean()) / n.std()
    n1, n2, n3 = fn(1.7, seed), fn(1.0, seed + 1), fn(.3, seed + 2)
    streak = fn(1.5, seed + 3, 4., .6)                       # たてのすじ汚れ
    base = .205 + .028 * n1 + .016 * n2 + .006 * n3
    base -= .028 * np.clip(streak, 0, 3) * .6
    pores = (fn(.05, seed + 4) > 2.55).astype(np.float32); base -= .05 * pores       # 気泡の小さなくぼみ
    yy = np.arange(N)[:, None]; xx = np.arange(N)[None, :]
    base -= .018 * (np.abs(yy - N / 2) < 2) + .012 * (np.abs(xx - 1) < 2)              # 型枠のつなぎ目
    rgb = np.dstack([base * 1.02, base * 1.0, base * .96])
    img = np.dstack([np.clip(rgb, 0, 1) ** (1 / 2.2), np.ones((N, N), np.float32)]).astype(np.float32)
    im = bpy.data.images.new('conc', N, N, alpha=False); im.pixels.foreach_set(np.flipud(img).ravel()); im.pack()
    m = bpy.data.materials.new('mat_concrete'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .93
    return m

def uvcube(ob, size=1.6):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.cube_project(cube_size=size)
    bpy.ops.object.mode_set(mode='OBJECT')

def joinp(parts):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    return parts[0]

def mats():
    return dict(conc=concrete_mat(), strip=mat('mat_nonslip', hexc('#2b2d2f'), .95),
                rail=mat('mat_rail', hexc('#c2c8cb'), .38, .3), paint=mat('mat_firedoor', hexc('#8d9992'), .55, .15),
                dark=mat('mat_voiddark', hexc('#040405'), 1.), white=mat('mat_housing', hexc('#e4e7e7'), .5),
                glow=mat('mat_tube_glow', hexc('#fffbe8'), .4, 0, emit=hexc('#fffbe8')),
                lens=mat('mat_lens', hexc('#f2f0e0'), .3, 0, emit=hexc('#f6f2d8')), black=mat('mat_black', hexc('#111214'), .6))

def finish_concrete(parts, size=1.6):
    ob = joinp(parts); uvcube(ob, size); return ob

# ---------- 階段（ゲーム座標） ----------
RISE, TR = .2, .28

def nosing(parts, x0, x1, z, top, m, front_south=True):
    """段のふちの滑り止め（暗い灰色の帯）"""
    d = .05
    if front_south: parts.append(gbox('nonslip', x0 + .04, x1 - .04, z, z + d, top, top + .01, m))
    else: parts.append(gbox('nonslip', x0 + .04, x1 - .04, z - d, z, top, top + .01, m))

def rail_slope(a, b, r, m, extra=.25, posts=0, post_bot=None, seg=8):
    """手すり（斜め）。a→b の両はしを水平に少し伸ばす。posts：途中の柱の数（post_bot(dz) が足もとの高さ）"""
    out = []
    (x1, z1, y1), (x2, z2, y2) = a, b
    sgn = 1 if z2 > z1 else -1
    out.append(gtube('rail', (x1, z1 - sgn * extra, y1), (x1, z1, y1), r, m, seg))
    out.append(gtube('rail', a, b, r, m, seg))
    out.append(gtube('rail', (x2, z2, y2), (x2, z2 + sgn * extra, y2), r, m, seg))
    for i in range(posts + 2):
        t = i / (posts + 1); z = z1 + (z2 - z1) * t; y = y1 + (y2 - y1) * t
        if post_bot: out.append(gpost('post', x1, z, post_bot(z), y, .014, m, 6))
    return out

# ====================== 地上1階の階段室 ======================
def build_1f(walls=True):
    reset(); m = mats(); C = m['conc']; cp = []; rest = []
    # --- 床の置き石（木目の床の上。穴のふち・玄関まわり。入り口の奥の南側 dz -3〜-1 と、上りの東側）
    cp.append(gbox('slabS', -3.0, 3.0, -3.0, -1.0, -.3, .012, C))
    cp.append(gbox('slabE', 1.25, 3.0, -1.0, 3.0, -.3, .012, C))
    # --- 下りの階段 A（西）：南の端 dz=-1 から北へ、7 段おりて踊り場へ
    zl = -1.0 + 7 * TR            # 踊り場のはじまり（dz .96）
    for i in range(7):
        z0 = -1.0 + i * TR; top = -(i + 1) * RISE
        cp.append(gbox(f'stepA{i}', -3.0, -1.7, z0, z0 + TR, DEEP, top, C))
        nosing(rest, -3.0, -1.7, z0, top, m['strip'])
    cp.append(gbox('landingD', -3.0, -.15, zl, 3.0, DEEP, -1.6, C))
    nosing(rest, -3.0, -1.7, zl, -1.6, m['strip'])
    # 戻りの階段 B（東寄り）：踊り場から南へさらに下る（床の下へ消える）
    for j in range(7):
        z1 = zl - j * TR; top = -1.6 - (j + 1) * RISE
        cp.append(gbox(f'stepB{j}', -1.5, -.15, z1 - TR, z1, DEEP, top, C))
        nosing(rest, -1.5, -.15, z1, top, m['strip'], front_south=False)
    cp.append(gbox('wellfloor', -1.7, -1.5, -1.0, zl, DEEP - .1, DEEP, C))
    cp.append(gbox('wellwallS', -1.7, -1.5, -1.04, -1.0, DEEP, -.3, m['dark']))
    rest.append(gbox('voidB', -1.5, -.15, -1.1, -1.04, DEEP, -.3, m['dark']))   # 戻りの階段が床の下の暗がりへつながる
    # --- 上りの階段 C（東）：南の端 dz=-1 から北へ 7 段、2階側の踊り場（y 1.5）へ
    rh = 1.5 / 8
    for i in range(7):
        z0 = -1.0 + i * TR; top = (i + 1) * rh
        cp.append(gbox(f'stepC{i}', -.15, 1.25, z0, z0 + TR, DEEP, top, C))
        nosing(rest, -.15, 1.25, z0, top, m['strip'])
    cp.append(gbox('landingU', -.15, 1.25, zl, 3.0, DEEP, 1.5, C))
    nosing(rest, -.15, 1.25, zl, 1.5, m['strip'])
    # --- 壁の内側（コンクリート）と防火扉の枠
    if walls:
        cp.append(gbox('wallW', -3.0, -2.96, -3.0, 3.0, DEEP, H, C))
        cp.append(gbox('wallN', -3.0, 3.0, 2.96, 3.0, DEEP, H, C))
        cp.append(gbox('wallE', 2.96, 3.0, -3.0, 3.0, 0, H, C))
        cp.append(gbox('wallS1', -3.0, -.65, -3.0, -2.96, 0, H, C))
        cp.append(gbox('wallS2', .65, 3.0, -3.0, -2.96, 0, H, C))
        cp.append(gbox('wallS3', -.65, .65, -3.0, -2.96, 2.1, H, C))
        # 入り口のすきま（2m のあなぐら）の中にも、枠のまわりのコンクリートのうち壁
        cp.append(gbox('infillL', -1.0, -.65, -3.3, -3.0, 0, H, C))
        cp.append(gbox('infillR', .65, 1.0, -3.3, -3.0, 0, H, C))
        cp.append(gbox('infillT', -.65, .65, -3.3, -3.0, 2.1, H, C))
    finish_concrete(cp)
    # --- 手すり（丸いパイプ）
    R = .022; rl = m['rail']
    # A 西の壁ぞい・戻りの B の東の壁ぞい・A/B の穴がわ
    rest += rail_slope((-2.92, -1.0, .9), (-2.92, zl, -.7), R, rl, posts=0)
    def topA(z):
        if z <= -1.0: return 0
        if z >= zl - .001: return -1.6
        return -(int((z + 1) / TR) + 1) * RISE
    def topC(z):
        if z <= -1.0: return 0
        if z >= zl - .001: return 1.5
        return (int((z + 1) / TR) + 1) * rh
    rest += rail_slope((-1.78, -1.0, .9), (-1.78, zl, -.7), R, rl, posts=2, post_bot=topA)
    rest += rail_slope((-1.42, zl, -.7), (-1.42, -.9, -2.1), R, rl, posts=0)
    rest += rail_slope((-.22, zl, -.7), (-.22, -.9, -2.1), R, rl, posts=0)
    # 穴のふちの柵（南側：B の上）
    for x in (-1.7, -.9, -.2):
        rest.append(gpost('gpost', x, -1.0, 0, 1.0, .02, rl, 8))
    rest.append(gtube('guard', (-1.7, -1.0, .95), (-.2, -1.0, .95), R, rl)); rest.append(gtube('guard2', (-1.7, -1.0, .5), (-.2, -1.0, .5), .014, rl, 6))
    # C：穴がわと外がわ
    rest += rail_slope((-.06, -1.0, .9), (-.06, zl, 2.4), R, rl, posts=2, post_bot=topC)
    rest.append(gtube('rail', (-.06, zl, 2.4), (-.06, 2.9, 2.4), R, rl))
    rest += rail_slope((1.18, -1.0, .9), (1.18, zl, 2.4), R, rl, posts=2, post_bot=topC)
    rest.append(gtube('rail', (1.18, zl, 2.4), (1.18, 2.9, 2.4), R, rl))
    for z in (1.9, 2.9):
        rest.append(gpost('post', -.06, z, 1.5, 2.4, .014, rl, 6)); rest.append(gpost('post', 1.18, z, 1.5, 2.4, .014, rl, 6))
    # 壁の手すり（上りの外がわが壁でないので、東の壁にも 1 本。入り口からの通路ぞい）
    # --- 防火扉の枠と、壁にそわせて開いている扉
    pt = m['paint']
    for sx in (-1, 1):
        rest.append(gbox('jamb', min(sx * .65, sx * .75), max(sx * .65, sx * .75), -3.0, -2.88, 0, 2.15, pt, .004))
    rest.append(gbox('head', -.75, .75, -3.0, -2.88, 2.05, 2.15, pt, .004))
    rest.append(gbox('leaf', .75, 1.8, -2.96, -2.9, .02, 2.07, pt, .004))              # 壁にそわせて開いた扉
    rest.append(gbox('leafkick', .78, 1.77, -2.9, -2.895, .03, .3, m['rail']))
    rest.append(gbox('lever', 1.55, 1.72, -2.9, -2.86, 1.0, 1.04, m['rail'], .004))
    rest.append(gbox('leafrose', 1.66, 1.74, -2.9, -2.885, .96, 1.08, m['rail'], .002))
    for y in (.4, 1.05, 1.7):
        rest.append(gpost('hinge', .78, -2.93, y - .07, y + .07, .02, m['rail'], 10))
    rest.append(gpost('holder', 1.7, -2.93, .0, .12, .03, m['black'], 10))              # 扉を押さえるマグネット
    # --- 非常灯（東の壁の天井ちかく）
    if walls:
        rest.append(gbox('emerg', 2.82, 2.96, -.4, .0, 2.5, 2.66, m['white'], .01))
        for dz in (-.33, -.07):
            rest.append(cyl('elens', .03, .02, G(2.8, dz, 2.58), m['lens'], rot=(0, math.pi / 2, 0), seg=14, bevel=0))
    return rest

# ====================== 地下1階の階段室（上りの 2 つの階段）======================
def build_b1(walls=True):
    reset(); m = mats(); C = m['conc']; cp = []; rest = []
    TR1 = .27; rh = 1.5 / 8
    # 階段 1（東半分）：入り口（北 dz=2）から南へ 7 段、踊り場（y 1.5）へ
    for i in range(7):
        z1 = 2.0 - i * TR1; top = (i + 1) * rh
        cp.append(gbox(f'step1_{i}', 0, 2.0, z1 - TR1, z1, -.1, top, C))
        nosing(rest, 0, 2.0, z1, top, m['strip'], front_south=False)
    zl = 2.0 - 7 * TR1                                         # dz 0.11
    cp.append(gbox('landing', -2.0, 2.0, -2.0, zl, -.1, 1.5, C))
    nosing(rest, 0, 2.0, zl, 1.5, m['strip'], front_south=False)
    # 階段 2（西半分）：踊り場から北へもどって、さらに上へ（暗がりへ）
    for k in range(7):
        z0 = zl + k * TR1; top = 1.5 + (k + 1) * rh
        cp.append(gbox(f'step2_{k}', -2.0, 0, z0, z0 + TR1, -.1, top, C))
        nosing(rest, -2.0, 0, z0, top, m['strip'])
    # 階段室の壁（床から天井の外 y=6.2 まで）
    TOP = 6.2
    if walls:
        cp.append(gbox('wallW', -2.0, -1.96, -2.0, 2.0, 0, TOP, C))
        cp.append(gbox('wallE', 1.96, 2.0, -2.0, 2.0, 0, TOP, C))
        cp.append(gbox('wallS', -2.0, 2.0, -2.0, -1.96, 0, TOP, C))
        cp.append(gbox('wallN1', -2.0, 0, 1.96, 2.0, 0, TOP, C))
        cp.append(gbox('wallN2', 0, 2.0, 1.96, 2.0, H, TOP, C))
        cp.append(gbox('capdark', -2.0, 2.0, -2.0, 2.0, TOP, TOP + .05, m['dark']))
        rest.append(gbox('upperdoor', -1.6, -.4, 1.93, 1.96, H + .05, H + 2.2, m['dark']))   # 上の階の暗い入り口
    finish_concrete(cp)
    R = .022; rl = m['rail']
    def pb1(z): return 0 if z >= 2.0 else min(1.5, int((2.0 - z) / TR1) * rh + rh)
    def pb2(z): return 1.5 if z <= zl else min(3.0, 1.5 + int((z - zl) / TR1) * rh + rh)
    rest += rail_slope((1.92, 2.0, .9), (1.92, zl, 2.4), R, rl)
    rest += rail_slope((.06, 2.0, .9), (.06, zl, 2.4), R, rl, posts=2, post_bot=pb1)
    rest += rail_slope((-.06, zl, 2.4), (-.06, 2.0, 3.9), R, rl, posts=2, post_bot=pb2)
    rest += rail_slope((-1.92, zl, 2.4), (-1.92, 2.0, 3.9), R, rl)
    return rest

# ====================== 小物 ======================
def lamp_stair():
    reset(); m = mats()
    gbox('housing', -.62, .62, -.09, .09, -.075, 0, m['white'], .006)
    gbox('side1', -.62, .62, -.09, -.07, -.1, -.07, m['white'], .004); gbox('side2', -.62, .62, .07, .09, -.1, -.07, m['white'], .004)
    gbox('tube', -.58, .58, -.03, .03, -.11, -.075, m['glow'], .008)
    for x in (-.6, .6): gbox('cap', x - .02, x + .02, -.05, .05, -.115, -.07, m['black'], .003)
    export('lamp_stair')

def exit_img():
    from PIL import Image, ImageDraw
    W, Hh = 768, 256; im = Image.new('RGB', (W, Hh), (8, 140, 72)); d = ImageDraw.Draw(im)
    d.rectangle((6, 6, W - 7, Hh - 7), outline=(235, 245, 238), width=6)
    wt = (245, 250, 246); lw = 17
    def line(p, q): d.line([p, q], fill=wt, width=lw); d.ellipse((p[0] - lw / 2, p[1] - lw / 2, p[0] + lw / 2, p[1] + lw / 2), fill=wt); d.ellipse((q[0] - lw / 2, q[1] - lw / 2, q[0] + lw / 2, q[1] + lw / 2), fill=wt)
    # 左：開いた戸の枠
    d.rectangle((70, 52, 190, 204), outline=wt, width=12); d.polygon([(190, 52), (190, 204), (150, 224), (150, 74)], fill=wt)
    # 中：走る人（自作の線の人）
    cx = 360; d.ellipse((cx + 18, 52, cx + 62, 96), fill=wt)
    line((cx + 36, 112), (cx + 6, 164)); line((cx + 36, 112), (cx + 80, 138)); line((cx + 36, 112), (cx - 22, 126))          # 胴・うで
    line((cx + 6, 164), (cx + 60, 184)); line((cx + 60, 184), (cx + 48, 228)); line((cx + 6, 164), (cx - 40, 190)); line((cx - 40, 190), (cx - 66, 156))
    # 右：矢印
    d.polygon([(560, 118), (640, 118), (640, 88), (710, 128), (640, 168), (640, 138), (560, 138)], fill=wt)
    return im

def exit_light():
    reset(); m = mats()
    im = exit_img(); p = '/tmp/exit_light_face.png'; im.save(p)
    bim = bpy.data.images.load(p); bim.pack()
    fm = bpy.data.materials.new('mat_exitface'); fm.use_nodes = True
    b = fm.node_tree.nodes['Principled BSDF']; t = fm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bim
    fm.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); fm.node_tree.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = .9; b.inputs['Roughness'].default_value = .4
    W, Hh, D = .62, .21, .09
    cube('body', (W, D, Hh), (0, -D / 2, Hh / 2), m['white'], .006)         # 背中が y=0（壁）・前が -y
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -D - .001, Hh / 2), rotation=(math.pi / 2, 0, 0))
    pl = bpy.context.active_object; pl.name = 'face'; pl.scale = (W - .02, Hh - .02, 1)
    bpy.ops.object.transform_apply(scale=True); pl.data.materials.append(fm)
    export('exit_light')

def ext_img():
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new('RGB', (160, 220), (240, 240, 236)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 159, 52), fill=(190, 28, 24)); d.rectangle((0, 168, 159, 219), fill=(190, 28, 24))
    try:
        f = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 54); f2 = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 26)
        d.text((80, 112), '消火器', font=f, fill=(30, 30, 30), anchor='mm'); d.text((80, 26), 'ABC', font=f2, fill=(255, 255, 255), anchor='mm')
    except Exception:
        d.ellipse((50, 70, 110, 150), fill=(190, 28, 24))
    return im

def extinguisher():
    reset(); m = mats()
    red = mat('mat_ext_red', hexc('#b4221d'), .32, .1); blk = mat('mat_ext_black', hexc('#17181a'), .6); gold = mat('mat_ext_gold', hexc('#c9a64a'), .35, .6)
    cyl('body', .075, .42, (0, 0, .25), red, seg=28, bevel=.004)
    cyl('shoulder', .06, .03, (0, 0, .475), red, seg=28, bevel=.01); cyl('neck', .03, .06, (0, 0, .52), gold, seg=16, bevel=.003)
    cyl('base', .078, .02, (0, 0, .045), blk, seg=28, bevel=.004)
    cube('valve', (.09, .05, .06), (0, 0, .565), blk, .006)
    cube('handle', (.15, .025, .018), (.0, 0, .612), blk, .004, rot=(0, math.radians(-8), 0))
    cube('lever', (.12, .02, .014), (.0, 0, .583), blk, .003, rot=(0, math.radians(14), 0))
    cyl('gauge', .024, .012, (.0, -.045, .56), gold, rot=(math.pi / 2, 0, 0), seg=14, bevel=0)
    tube('hose1', (.04, 0, .56), (.1, -.02, .5), .011, blk, 8); tube('hose2', (.1, -.02, .5), (.1, -.07, .33), .011, blk, 8)
    tube('hose3', (.1, -.07, .33), (.03, -.082, .28), .011, blk, 8); cyl('nozzle', .018, .05, (.025, -.083, .275), blk, rot=(0, math.radians(90), 0), seg=10, bevel=.002)
    im = ext_img(); p = '/tmp/ext_label.png'; im.save(p); bim = bpy.data.images.load(p); bim.pack()
    lm = bpy.data.materials.new('mat_ext_label'); lm.use_nodes = True
    b = lm.node_tree.nodes['Principled BSDF']; t = lm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bim
    lm.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -.0762, .26), rotation=(math.pi / 2, 0, 0))
    pl = bpy.context.active_object; pl.name = 'label'; pl.scale = (.1, .136, 1); bpy.ops.object.transform_apply(scale=True); pl.data.materials.append(lm)
    export('extinguisher')

def look(name, dist, target, az, el):
    """確認の絵（穴が見えるように、床の板は置かない）"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.resolution_x = 800; sc.render.resolution_y = 700; sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .37, .4, 1)
    for loc, e in (((-3, -4, 6), 600), ((4, 3, 5), 300)):
        ld = bpy.data.lights.new('k', 'AREA'); ld.energy = e; ld.size = 4
        lo = bpy.data.objects.new('k', ld); sc.collection.objects.link(lo); lo.location = loc; lo.rotation_euler = (math.radians(30), 0, 0)
    cam = bpy.data.cameras.new('c'); cam.lens = 35
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    a, e = math.radians(az), math.radians(el); t = Vector(target)
    co.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{OUT}/preview_{name}.png'; bpy.ops.render.render(write_still=True)

# ====================== 実行 ======================
def run_1f():
    if WALLS:
        build_1f(False); look('stairwell_1f_p', 10, G(-1.0, 1.0, -1.2), 30, 45)   # 壁なしの確認の絵（北東から）
    rest = build_1f(WALLS)
    export('stairwell_1f');

def run_b1():
    build_b1(False); look('stairwell_b1_p', 8, G(0, 0, 1.5), 40, 40)
    build_b1(WALLS); export('stairwell_b1')

JOBS = [('stairwell_1f', run_1f), ('stairwell_b1', run_b1), ('lamp_stair', lamp_stair), ('exit_light', exit_light), ('extinguisher', extinguisher)]

if __name__ == '__main__':
    o = os.environ.get('ONLY')
    for n, f in JOBS:
        if not o or o == n: f()

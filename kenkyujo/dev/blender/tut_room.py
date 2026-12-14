"""サイレント夜：チュートリアルの山小屋の「殻」（丸太の壁・はり・戸口の金具）と、床・壁・天井の質感（β0.21.x のリアル路線）。
使い方: /tmp/bl/bvenv/bin/python tut_room.py <GLB の出力フォルダ（assets/models）> <確認の絵のフォルダ>
  ONLY=tex   画像だけ（assets/tex に tut_logwall・tut_floor・tut_ceiling・tut_door の col と _n。_n は法線マップ）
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

# ---- 丸太 1 本ぶんの木肌（殻の丸太に貼る。横=長さ 1m、縦=ぐるっと一周） ----
def log_skin(size=1024, seed=3):
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n1 = wood_grain(seed, size, 1, 5); n2 = fbm(seed + 1, 8, 10, (1, .06), size); n3 = fbm(seed + 2, 2, 4, (1, 1), size); n4 = fbm(seed + 3, 24, 10, (1, .2), size)
    ring = .5 + .5 * np.sin(2 * np.pi * (Y * 6 + 1.1 * n1 + .5 * n3))
    fib = fbm(seed + 4, 60, 11, (1, .02), size)
    t = .3 * ring + .3 * n2 + .15 * n4 + .35 * fib
    col = mixc(solid('#6a4426', size), solid('#b08a5c', size), sstep(t, .2, .85))
    col = mixc(col, solid('#8c6a48', size), .25 * sstep(n3, .4, .9))               # 日に焼けたところ
    col *= (.86 + .26 * n3[..., None]) * (.95 + .1 * n4[..., None])
    h = .5 * n2 + .25 * n4 + .15 * ring
    # ひび（長い乾燥割れ）：細く長く、黒っぽい
    rng = np.random.default_rng(seed + 5)
    for _ in range(9):
        cy = rng.random(); x0 = rng.random(); L = .25 + .5 * rng.random(); wd = .004 + .004 * rng.random()
        dx = (X - x0 + .5) % 1 - .5; dy = ((Y - cy + .5) % 1 - .5) + .004 * (n1 - .5) * 6
        m = np.exp(-(dy / (wd * .5)) ** 2) * sstep(L / 2 - np.abs(dx), 0, .12) * sstep(fbm(seed + 30 + _, 4, 9, (1, .3), size), .3, .6)
        col *= (1 - .6 * m)[..., None]; h -= .6 * m
    # 節
    for _ in range(5):
        cx, cy = rng.random(), rng.random(); r0 = .02 + .025 * rng.random()
        dx = (X - cx + .5) % 1 - .5; dy = (Y - cy + .5) % 1 - .5
        d = np.sqrt((dx / 1.8) ** 2 + dy ** 2); k = np.exp(-(d / r0) ** 2)
        col = mixc(col, solid('#3a2412', size), .75 * k); h += .35 * np.exp(-(d / (r0 * 1.8)) ** 2) - .5 * k
        ringk = .5 + .5 * np.sin(d / r0 * 16); col *= (1 - .18 * k * ringk)[..., None]
    h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 5.0)

# ---- 壁の平らな面（丸太の列＋すき間の漆喰。殻が読めないときの代わりと、すき間の見え方） ----
PITCH = 1.04          # 1 枚の画像が壁の 1.04m ぶん（丸太 4 本＝.26m ずつ）
def wall_flat(size=1024, rows=4, seed=7):
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    skin, _ = log_skin(size, seed)
    col = np.zeros((size, size, 3)); h = np.zeros((size, size))
    gap = .055 / .26 / 2 * .0 + .12                      # 丸太の中心から見て、すき間の割合（片側）
    n3 = fbm(seed + 20, 3, 6, (1, 1), size); dirt = fbm(seed + 21, 20, 10, size=size)
    for r in range(rows):
        v = (Y * rows - r); m = (v >= 0) & (v < 1)
        vv = np.where(m, v, .5)
        edge = np.abs(vv - .5) * 2                       # 0=中心 1=ふち
        prof = np.sqrt(np.clip(1 - np.minimum(edge / .88, 1) ** 2, 0, 1))
        sh = np.roll(skin, int(size * (r * .31)), 1)
        lum = (.55 + .6 * prof ** .8)[..., None]
        c = sh * lum
        ch = solid('#5f584b', size) * (.8 + .3 * dirt[..., None]) * (.85 + .2 * n3[..., None])     # すき間の漆喰
        mix_ = sstep(edge, .86, .93)
        c = mixc(c, ch, mix_)
        col = np.where(m[..., None], c, col); h = np.where(m, prof * .9 - .35 * mix_ * 0 + .0, h)
        h = np.where(m & (edge > .9), .05, h)
    # 煙のくもり（上のほうが少し暗い）
    col *= (1 - .12 * (1 - Y))[..., None] * .98
    return col, nrm_from_h(h * .5 + .1 * fbm(seed + 9, 8, 10, (1, .08), size), 7.0)

def floor_tex(size=1024, seed=21):
    """板の床。1 枚の画像＝2m。板の幅 .2m（10 枚）。板ごとの色むら・つなぎ目・節・釘・すり減りの道・汚れ"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 10; pid = np.minimum(np.floor(X * n).astype(int), n - 1); fx = (X * n) % 1
    rng = np.random.default_rng(seed)
    tint = .82 + .3 * rng.random(n); hue = rng.random(n)
    off = rng.random(n); seam2 = rng.random(n) * .4 + .45
    g1 = fbm(seed, 1, 5, (.05, 1), size); g2 = fbm(seed + 1, 6, 10, (.08, 1), size); g3 = fbm(seed + 2, 2, 4, (1, 1), size); g4 = fbm(seed + 3, 30, 10, (.2, 1), size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fx * 3.5 + .8 * g1 + .4 * g3 + hue[pid] * 3))
    fib = fbm(seed + 6, 80, 11, (.02, 1), size)
    t = .35 * gr + .35 * g2 + .15 * g4 + .15 * fib
    c1 = solid('#6e4a28', size); c2 = solid('#b58a54', size)
    col = mixc(c1, c2, sstep(t, .15, .9) * .8 + .1) * tint[pid][..., None]
    col *= (.86 + .24 * g3[..., None])
    h = .5 * g2 + .3 * gr * .2 + .2 * g4
    # 板のあいだの溝（暗い）と、板の継ぎ目（長さ方向）
    groove = sstep(np.abs(fx - .5), .455, .5)
    seam = np.exp(-(((Y + off[pid]) % 1) / .0035) ** 2) + np.exp(-(((Y + off[pid] + seam2[pid]) % 1) / .0035) ** 2)
    col *= (1 - .6 * groove - .45 * np.clip(seam, 0, 1))[..., None]; h -= .55 * groove + .45 * np.clip(seam, 0, 1)
    # 節
    for _ in range(10):
        cx, cy = rng.random(), rng.random(); r0 = .012 + .012 * rng.random()
        dx = (X - cx + .5) % 1 - .5; dy = (Y - cy + .5) % 1 - .5; d = np.sqrt((dx * 1.0) ** 2 + (dy * .6) ** 2); k = np.exp(-(d / r0) ** 2)
        col = mixc(col, solid('#3a2410', size), .7 * k); h += .25 * np.exp(-(d / (r0 * 2)) ** 2) - .3 * k
    # 釘
    for i in range(n):
        for y in (off[i] % .5 + .02, (off[i] % .5 + .52)):
            for xx in (.2, .8):
                d = np.sqrt(((X - (i + xx) / n + .5) % 1 - .5) ** 2 * 6 + ((Y - y + .5) % 1 - .5) ** 2); k = np.exp(-(d / .004) ** 2)
                col *= (1 - .5 * k)[..., None]; h += .1 * k
    # すり減り：真ん中の通り道は明るく・ふちは暗く、汚れ（こぼした飲み物の輪染み）
    dirt = sstep(fbm(seed + 4, 2, 6, size=size), .5, .9) * .55
    col = mixc(col, solid('#2e1f12', size), dirt)
    col *= (.94 + .1 * fbm(seed + 8, 60, 10, size=size)[..., None])
    h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 4.0)

def ceil_tex(size=1024, seed=33):
    """天井の板張り：板の幅 .15m（1 枚＝1.2m）。煙でくすんだ色"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 8; pid = np.minimum(np.floor(Y * n).astype(int), n - 1); fy = (Y * n) % 1
    rng = np.random.default_rng(seed); tint = .8 + .3 * rng.random(n)
    g1 = fbm(seed, 1, 4, (1, .05), size); g2 = fbm(seed + 1, 8, 10, (1, .06), size); g3 = fbm(seed + 2, 2, 4, size=size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fy * 4 + .9 * g1 + .4 * g3 + rng.random(n)[pid]))
    t = .3 * gr + .35 * g2 + .35 * fbm(seed + 6, 60, 11, (1, .02), size)
    col = mixc(solid('#4a3018', size), solid('#8a6238', size), sstep(t, .2, .85)) * tint[pid][..., None] * (.85 + .25 * g3[..., None])
    groove = sstep(np.abs(fy - .5), .46, .5); col *= (1 - .8 * groove)[..., None]
    col *= (1 - .25 * sstep(fbm(seed + 3, 2, 5, size=size), .5, .9))[..., None]
    h = .5 * g2 + .3 * gr * .3 - .6 * groove; h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 3.5)

def door_tex(size=512, seed=41):
    """戸：縦の厚い板 5 枚＋横のさん。古びた茶色"""
    g = np.linspace(0, 1, size); X, Y = np.meshgrid(g, g)
    n = 5; fx = (X * n) % 1; pid = np.minimum(np.floor(X * n).astype(int), n - 1)
    rng = np.random.default_rng(seed); tint = .8 + .3 * rng.random(n)
    g1 = fbm(seed, 1, 4, (1, .05), size).T; g2 = fbm(seed + 1, 8, 10, (1, .06), size).T; g3 = fbm(seed + 2, 2, 4, size=size)
    gr = .5 + .5 * np.sin(2 * np.pi * (fx * 3 + 1.5 * g1 + rng.random(n)[pid]))
    t = .45 * gr + .55 * g2
    col = mixc(solid('#573621', size), solid('#9a6e43', size), sstep(t, .2, .85)) * tint[pid][..., None] * (.86 + .24 * g3[..., None])
    groove = sstep(np.abs(fx - .5), .455, .5); col *= (1 - .8 * groove)[..., None]
    rail = (np.abs(Y - .22) < .035) | (np.abs(Y - .78) < .035)
    col = np.where(rail[..., None], col * .78, col)
    col *= (1 - .3 * sstep(Y, .88, 1))[..., None]                    # 足もとの汚れ
    h = .5 * g2 - .6 * groove + .12 * rail; h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    return col, nrm_from_h(h, 4.0)

def make_room_textures():
    os.makedirs(TEXD, exist_ok=True)
    c, n = wall_flat(); savepair('tut_logwall', c, n, 82, 80, 1024)
    c, n = floor_tex(); savepair('tut_floor', c, n, 84)
    c, n = ceil_tex(); savepair('tut_ceiling', c, n, 80)
    c, n = door_tex(); savepair('tut_door', c, n, 82, 80, 256)
    c, n = log_skin(); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{WORK}/room_logskin.jpg', quality=82); Image.fromarray((n * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{WORK}/room_logskin_n.jpg', quality=78)
    # 殻・小物で使う木（はり・まくら木）。ほかの板と同じ質感
    print('room textures ok')

# ====================== 殻（丸太の壁・はり・戸口の金具） ======================
RW, RD, RH = 6.0, 5.0, 2.6
LOG_R = .13; LOG_BACK = .08           # 丸太の半径と、壁の面から外へ引っこめた深さ（出っぱり＝.05）
PITCHZ = .26; NLOG = 10
def log_mesh(name, a, b, zc, wall, m, seed, cutx=None):
    """壁にそう 1 本の丸太（部屋の内がわの弧だけ）。a→b が長さ方向（壁ごとの座標）。wall：'S' 'N' 'W' 'E'"""
    rnd = random.Random(seed); ln = abs(b - a); nL = max(4, int(ln / .45)); arcN = 9; half = math.radians(54)
    ph = [rnd.uniform(0, 6.3) for _ in range(3)]
    P = []; UV = []
    for i in range(nL + 1):
        s = i / nL; t = a + (b - a) * s
        wob = .006 * math.sin(s * ln * 1.7 + ph[0]) + .004 * math.sin(s * ln * 4.3 + ph[1])
        rr = LOG_R * (1 + .04 * math.sin(s * ln * .9 + ph[2]) + .02 * math.sin(s * ln * 3.1)) + .0
        zz = zc + wob
        row = []; urow = []
        for j in range(arcN + 1):
            ang = -half + 2 * half * j / arcN
            depth = rr * math.cos(ang) - LOG_BACK          # 壁の面から内向きの出っぱり
            vz = zz + rr * math.sin(ang)
            ni = depth
            if wall == 'S': p = (t, ni, vz)
            elif wall == 'N': p = (t, RD - ni, vz)
            elif wall == 'W': p = (ni, t, vz)
            else: p = (RW - ni, t, vz)
            row.append(p); urow.append((abs(t - a) / 1.0 + seed * .37, .5 + rr * ang / .82))
        P.append(row); UV.append(urow)
    ob = gridob(name, P, m, uvf=lambda i, j: UV[i][j], flip=False, ang=70)
    # 面の向きを部屋の内がわ（丸太の軸から外へ）にそろえる
    ax = {'S': Vector((0, -LOG_BACK, 0)), 'N': Vector((0, RD + LOG_BACK, 0)), 'W': Vector((-LOG_BACK, 0, 0)), 'E': Vector((RW + LOG_BACK, 0, 0))}[wall]
    bm_ = bmesh.new(); bm_.from_mesh(ob.data); bm_.faces.ensure_lookup_table()
    sc = 0
    for f in bm_.faces:
        c = f.calc_center_median(); r = c - Vector((ax.x if wall in 'WE' else c.x, ax.y if wall in 'SN' else c.y, zc))
        sc += 1 if f.normal.dot(r) > 0 else -1
    if sc < 0: bmesh.ops.reverse_faces(bm_, faces=bm_.faces[:])
    bm_.to_mesh(ob.data); bm_.free()
    return ob

def b_shell():
    new_scene()
    logm = tmat2('mat_log', f'{WORK}/room_logskin.jpg', f'{WORK}/room_logskin_n.jpg', .78, 0, 1.0)
    # 壁の丸太。窓（北、x 2.6〜3.8）・戸（南、x 4.42〜5.37）で切る
    logs = []
    for lv in range(NLOG):
        zc = LOG_R + PITCHZ * lv
        # 南（戸の分で切る）
        if lv <= 7: segs = [(0, 4.42), (5.37, RW)]
        else: segs = [(0, RW)]
        for k, (a, b) in enumerate(segs): logs.append(log_mesh(f'logS{lv}_{k}', a, b, zc, 'S', logm, lv * 5 + k))
        # 北（窓の分で切る。窓の高さのぶん 4〜7 段）
        if 4 <= lv <= 7: segs = [(0, 2.6), (3.8, RW)]
        else: segs = [(0, RW)]
        for k, (a, b) in enumerate(segs): logs.append(log_mesh(f'logN{lv}_{k}', a, b, zc, 'N', logm, lv * 5 + k + 100))
        logs.append(log_mesh(f'logW{lv}', 0, RD, zc, 'W', logm, lv * 3 + 200)); logs.append(log_mesh(f'logE{lv}', 0, RD, zc, 'E', logm, lv * 3 + 300))
    join(logs, 'logs')
    # 天井のはり（東西に走る 3 本）と、壁ぎわのまくら木
    beam = tmat2('mat_beam', f'{WORK}/room_logskin.jpg', f'{WORK}/room_logskin_n.jpg', .8, 0, 1.0)
    for i, y in enumerate((.9, 2.5, 4.1)):
        o = cyl(f'beam{i}', .11, RW - .1, (RW / 2, y, RH - .115), beam, rot=(0, math.pi / 2, 0), seg=14, bevel=0)
        uvcyl(o, RW - .1, .69)
    # 戸まわりの飾り板と金具
    wd = tmat2('mat_trim', f'{WORK}/room_logskin.jpg', f'{WORK}/room_logskin_n.jpg', .75, 0, .6)
    iron = mat('mat_iron', hexc('#2a2a2c'), .45, .9)
    dx0, dx1 = 4.42, 5.37; dy = .095
    for nm, sz, loc in (('trim_l', (.07, .03, 2.06), (dx0 - .035, dy + .005, 1.03)), ('trim_r', (.07, .03, 2.06), (dx1 + .035, dy + .005, 1.03)), ('trim_t', (1.0 + .14, .03, .08), ((dx0 + dx1) / 2, dy + .005, 2.04)),
                        ('sill_d', (1.0, .06, .025), ((dx0 + dx1) / 2, dy + .03, .0125))):
        o = tcube(nm, sz, loc, wd, .5, bevel=.004)
    for z in (.38, 1.62):             # 戸の帯金具（蝶つがい）
        cube('strap', (.62, .012, .045), (dx1 - .35, dy + .006, z), iron, bevel=.002)
        cyl('strap_e', .03, .012, (dx1 - .04, dy + .006, z), iron, rot=(math.pi / 2, 0, 0), seg=10, bevel=0)
        for k in range(4): cyl('rivet', .007, .01, (dx1 - .55 + k * .14, dy + .014, z), iron, rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
    # 取っ手（錠前つきのかんぬき風）
    cube('latch_plate', (.05, .014, .16), (dx0 + .08, dy + .007, 1.0), iron, bevel=.003)
    cyl('latch_knob', .02, .07, (dx0 + .08, dy + .045, 1.0), iron, rot=(math.pi / 2, 0, 0), seg=12, bevel=.002)
    cyl('latch_base', .035, .012, (dx0 + .08, dy + .015, 1.0), iron, rot=(math.pi / 2, 0, 0), seg=12, bevel=0)
    # ドア枠の下のほこり除け・スノーマット
    # 壁とゆかのさかいのまくら木（巾木）：丸太の下のすき間をかくす
    bm = tmat2('mat_skirt', f'{WORK}/room_logskin.jpg', f'{WORK}/room_logskin_n.jpg', .8, 0, .6)
    for nm, sz, loc in (('sk_n', (RW - .0, .018, .07), (RW / 2, RD - .062, .035)), ('sk_w', (.018, RD, .07), (.062, RD / 2, .035)), ('sk_e', (.018, RD, .07), (RW - .062, RD / 2, .035))):
        tcube(nm, sz, loc, bm, .5, bevel=.003)
    ob = join([o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name not in ('logs',)], 'trims')
    export_glb('tut_room_shell', q=70)

def uvcyl(ob, length, circ):
    """円柱の UV：長さ方向を u（1m で 1）、ぐるりを v に"""
    me = ob.data
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = math.atan2(co.z, co.y)       # 円柱は x 方向（回転済み）
            uv[li].uv = ((co.x + length / 2) / 1.0, a / (2 * math.pi) % 1.0 * 1.0)
    # 面ごとに折り返しをそろえる（0〜1 をまたぐ面）
    for poly in me.polygons:
        vs = [uv[li].uv[1] for li in poly.loop_indices]
        if max(vs) - min(vs) > .5:
            for li in poly.loop_indices:
                if uv[li].uv[1] < .5: uv[li].uv[1] += 1.0


if __name__ == '__main__':
    only = os.environ.get('ONLY', '')
    if only in ('', 'tex', 'shell', 'clutter'):
        if only in ('', 'tex', 'shell'): make_room_textures()
        if only in ('', 'shell'): b_shell()

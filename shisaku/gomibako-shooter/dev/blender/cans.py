"""ゴミ箱 4 種・投げるゴミ・強化アイテム（cans.glb・items.glb）"""
from kit import *
from cans_parts import paperball
import signs as S, random
which = sys.argv[1]; out = sys.argv[2]; prev = sys.argv[3] if len(sys.argv) > 3 else None
reset(); random.seed(4)
W = lambda *a: math.sin(sum(a))


def corr(n, amp, z0, z1):
    """縦の波板"""
    def f(a, r, z):
        k = max(0, min(1, (z - z0) / 0.05)) * max(0, min(1, (z1 - z) / 0.05)); return r + amp * k * (abs(math.sin(a * n / 2)) - 0.5), z
    return f


def bag(r, z, m, drop=0.28, n=64, seed=0):
    """口に折り返したゴミ袋"""
    rn = random.Random(seed); ph = [rn.random() * 6 for _ in range(4)]
    def w(a): return math.sin(a * 7 + ph[0]) * .5 + math.sin(a * 13 + ph[1]) * .35 + math.sin(a * 23 + ph[2]) * .25
    def f(a, rr, zz):
        k = max(0, (z - zz) / drop); o = rr > r
        return rr + w(a) * (0.03 + 0.05 * k) * (1 if o else -0.9), zz + (w(a * 1.0 + 1) * 0.07 * (k > .8) if o else 0)
    p = [(r + .05, z - drop), (r + .085, z - drop * .8), (r + .08, z - drop * .35), (r + .06, z - .02), (r + .02, z + .035), (r - .04, z + .02), (r - .08, z - .1), (r - .12, z - .4), (r - .2, z - .8)]
    return lathe(p, m, n, fn=f, sharp=80)


def trashfill(z, r, seed):
    """中に見えるゴミ"""
    rn = random.Random(seed); o = [lathe([(0, z + .12), (r * .5, z + .08), (r, z - .05)], mat('bagin', '#16161c', .35, bump=.8, bscale=6, var=.05), 20, sharp=180)]
    for i in range(7):
        a = i * 2.4 + rn.random(); q = rn.random() * r * .62; l = (math.cos(a) * q, math.sin(a) * q, z + .14)
        if i % 3 == 0: o.append(paperball(.19, mat('paper', '#e9e6dc', .9, bump=.3), i, l))
        elif i % 3 == 1: o.append(cyl(.1, .3, mat('soda' + str(i % 2), ['#d8322a', '#2a74d8'][i % 2], .3, .5), loc=l, rot=(1.2, a, .4), b=.02, seg=12))
        else: o.append(box(.24, .24, .4, mat('carton', '#dfe8ee', .7), l, (1.1, .5, a), .015))
    return o


def flat_text(img, w, h, loc, rot=(0, 0, 0), r=None, nm=None, **k):
    """絵のシール。r があれば円筒に沿って貼る（手前 -Y 向き）"""
    m = mat(nm or os.path.basename(img), img=img, rough=.5, **{'dirt': .35, **k})
    n = 10
    def f(u, v):
        x = (u - .5) * w
        if r: a = x / r; return (math.sin(a) * r + loc[0], -math.cos(a) * r + loc[1], loc[2] + (v - .5) * h)
        return (x + loc[0], loc[1], loc[2] + (v - .5) * h)
    return grid(w, h, n if r else 1, 1, m, f)


def can_n():
    zn = mat('zinc', '#a9b4bf', .42, .85, var=.2, dirt=.75, dirtc='#2b2620', streak=.35, bump=.15, bscale=30, wear=.0)
    zd = mat('zinc2', '#7f8a96', .5, .85, var=.2, dirt=.8, dirtc='#2b2620'); rub = mat('rub', '#17181c', .8)
    prof = [(.0, .05), (.8, .05), (.86, .02), (.9, .0), (.9, .07), (.865, .1), (.885, .34), (.94, .37), (.95, .42), (.9, .46), (.925, .95), (.965, .985), (.975, 1.03), (.94, 1.08), (.965, 1.55), (.99, 1.6), (.99, 1.68), (1.0, 1.72)]
    o = [lathe(prof, zn, 72, fn=corr(36, .035, .1, 1.6), sharp=55)]
    o.append(tube([(math.cos(a) * 1.0, math.sin(a) * 1.0, 1.75) for a in np.linspace(0, 2 * PI, 48, endpoint=False)], .055, zd, 10, closed=True))
    o.append(lathe([(.97, 1.72), (.93, 1.4), (.88, .6), (.0, .55)], mat('inz', '#4a5058', .6, .7), 40, sharp=60)); o[-1].data.flip_normals()
    for s in (-1, 1):
        o.append(box(.05, .34, .2, zd, (s * .99, 0, 1.33), b=.02))
        o.append(tube([(s * 1.0, -.13, 1.34), (s * 1.08, -.15, 1.3), (s * 1.16, -.12, 1.17), (s * 1.18, 0, 1.13), (s * 1.16, .12, 1.17), (s * 1.08, .15, 1.3), (s * 1.0, .13, 1.34)], .03, zd, 8, 4))
        for y in (-.11, .11): o.append(ball(.028, zd, (s * 1.02, y, 1.4), u=8, v=6))
    o.append(bag(.99, 1.75, mat('bag', '#22242c', .28, bump=1.0, bscale=9, bstretch=(1, 1, .35), var=.05, dirt=.2), seed=1)); o += trashfill(1.18, .82, 1)
    o.append(flat_text(S.panel('moyasu', 'もえるゴミ', (232, 72, 40), (255, 250, 238), 512, 190, 'dela', (255, 250, 238)), .92, .34, (0, 0, 1.27), r=1.0))
    b = join('can_n', o, 1.0)
    L = [lathe([(1.07, -.07), (1.09, -.02), (1.06, .02), (.98, .03), (.9, .1), (.6, .19), (.55, .19), (.52, .215), (.3, .25), (0, .26)], zn, 56, sharp=50),
         lathe([(1.07, -.07), (1.02, -.01), (.9, .06), (0, .2)], zd, 40, sharp=60),
         tube([(-.2, 0, .24), (-.19, 0, .36), (-.08, 0, .42), (.08, 0, .42), (.19, 0, .36), (.2, 0, .24)], .035, zd, 8, 4)]
    L[1].data.flip_normals()
    for x in (-.2, .2): L.append(cyl(.07, .03, zd, loc=(x, 0, .26), b=.01, seg=12))
    l = join('can_n_lid', L, .8); return [b, l]


def can_big():
    pl = mat('pgreen', '#2f8f58', .5, 0, var=.12, dirt=.6, streak=.2, bump=.12, bscale=60, wear=.35, wearc='#7fc79c')
    pd = mat('pgreen2', '#1d6a40', .55, 0, var=.1, dirt=.6, wear=.3, wearc='#7fc79c'); blk = mat('blk', '#15161a', .75, dirt=.4); st = mat('steel', '#9aa3ae', .3, .9)
    def tb(w0, d0, w1, d1, z0, z1, m, b):
        v = [(-w0, -d0, z0), (w0, -d0, z0), (w0, d0, z0), (-w0, d0, z0), (-w1, -d1, z1), (w1, -d1, z1), (w1, d1, z1), (-w1, d1, z1)]
        o = mk('tb', v, [(0, 3, 2, 1), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m); bev(o, b, 4, 30); return shade(o, 40)
    o = [tb(.72, .62, .95, .8, .16, 1.55, pl, .12)]
    for x in (-.55, -.275, 0, .275, .55): o.append(box(.07, .05, .82, pd, (x, -.715, .72), (-.125, 0, 0), .02))
    for s in (-1, 1):
        for y in (-.35, 0, .35): o.append(box(.05, .07, .9, pd, (s * .86, y, .78), (0, s * .165, 0), .02))
    # 口のふち（角丸の枠）
    fr = []; n = 40
    for i in range(n):
        a = 2 * PI * i / n; c, s_ = math.cos(a), math.sin(a); fr.append((math.copysign(abs(c) ** .35, c) * 1.0, math.copysign(abs(s_) ** .35, s_) * .86, 1.6))
    o.append(tube(fr, .07, pl, 8, closed=True)); o.append(tube([(x, y, 1.5) for x, y, _ in fr], .045, pd, 6, closed=True))
    inn = mk('inn', [(x * .95, y * .95, 1.6) for x, y, _ in fr] + [(x * .75, y * .75, .7) for x, y, _ in fr] + [(0, 0, .7)], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [(i + n, (i + 1) % n + n, 2 * n) for i in range(n)], mat('pin', '#123c26', .7), True)
    bm = bmesh.new(); bm.from_mesh(inn.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(inn.data); bm.free(); o.append(inn)
    o += trashfill(1.02, .72, 5)
    # 白いゴミ袋を山もりに
    wb = mat('wbag', '#e4e8ee', .3, bump=1.2, bscale=7, var=.05, dirt=.3)
    from mathutils import noise
    for i, (x, y, z, r) in enumerate(((-.42, .3, 1.35, .36), (.4, .34, 1.3, .38))):
        q = ball(r, wb, u=24, v=16); displace(q, lambda a, b, c: noise.noise(Vector((a * 7 + i, b * 7, c * 5))) * .09); place(q, (x, y, z)); o.append(q); o.append(tube([(x, y, z + r - .03), (x + .02, y, z + r + .07), (x - .05, y, z + r + .16)], [.05, .035, .08], wb, 8))
    for s in (-1, 1):
        o += [cyl(.24, .14, blk, loc=(s * .8, .52, .24), rot=(0, PI / 2, 0), b=.04, seg=24), cyl(.13, .16, st, loc=(s * .8, .52, .24), rot=(0, PI / 2, 0), b=.02, seg=16), box(.1, .3, .16, pd, (s * .62, -.42, .1), b=.03)]
        o.append(box(.26, .1, .12, pd, (s * .45, .92, 1.6), b=.03))
    o.append(tube([(-.6, .95, 1.6), (-.6, 1.05, 1.68), (.6, 1.05, 1.68), (.6, .95, 1.6)], .045, blk, 10, 5))
    o.append(flat_text(S.sticker_recycle(), .52, .52, (0, -.775, .98), nm='rec')); place(o[-1], (0, 0, 0), (0, 0, 0))
    o[-1].data.transform(Matrix.Translation((0, -.79, .98)) @ Euler((-.128, 0, 0)).to_matrix().to_4x4() @ Matrix.Translation((0, .775, -.98)))
    b = join('can_big', o, 1.0)
    # ふた：蝶番は奥のふち。原点＝中心、閉じた向き
    lid = [box(2.06, 1.78, .12, pl, (0, 0, .06), b=.055, seg=4), box(1.6, 1.34, .07, pd, (0, 0, .13), b=.03, seg=3), box(.5, .16, .07, pd, (0, -.93, .03), b=.03)]
    for x in (-.5, 0, .5): lid.append(box(.09, 1.2, .05, pl, (x, 0, .175), b=.02))
    lid.append(place(flat_text(S.panel('shigen', 'カン・ビン', (24, 104, 62), (238, 246, 232), 512, 170, 'dela'), 1.1, .36, (0, 0, 0)), (0, -.1, -.012), (PI / 2, 0, PI)))
    return [b, join('can_big_lid', lid, .8)]


def can_gold():
    g = mat('gold', '#f2b632', .2, 1.0, var=.06, dirt=.55, dirtc='#5a2c06', bump=.05, bscale=80); g2 = mat('gold2', '#ffd978', .12, 1.0, var=.03, dirt=.3, dirtc='#7a3c08')
    red = mat('gemr', '#ff2348', .05, .1, emit='#ff1438', power=.55, dirt=0, var=.3); blu = mat('gemb', '#28b8ff', .05, .1, emit='#1890ff', power=.55, dirt=0, var=.3); vel = mat('vel', '#7a0f26', .95, bump=.2)
    def flute(a, r, z):
        k = max(0, min(1, (z - .5) / .12)) * max(0, min(1, (1.32 - z) / .12)); return r - .05 * k * (1 - abs(math.cos(a * 12))) ** 1.0, z
    p = [(0, .02), (.62, .02), (.8, 0), (.84, .05), (.8, .12), (.68, .17), (.62, .25), (.66, .33), (.8, .42), (.9, .5), (.93, .62), (.9, .95), (.86, 1.2), (.86, 1.34), (.95, 1.42), (1.02, 1.5), (1.05, 1.58), (1.05, 1.68), (1.0, 1.74)]
    o = [lathe(p, g, 96, fn=flute, sharp=50), lathe([(1.0, 1.74), (.94, 1.72), (.79, 1.36), (.74, .8), (0, .75)], vel, 40, sharp=50)]; o[1].data.flip_normals()
    for z, r in ((.38, .73), (1.38, .9)):
        for i in range(28): a = 2 * PI * i / 28; o.append(ball(.045, g2, (math.cos(a) * r, math.sin(a) * r, z), u=8, v=6))
    o.append(tube([(math.cos(a) * 1.05, math.sin(a) * 1.05, 1.63) for a in np.linspace(0, 2 * PI, 48, endpoint=False)], .06, g2, 8, closed=True))
    for s in (-1, 1): o.append(tube([(s * .95, 0, 1.42), (s * 1.18, 0, 1.5), (s * 1.34, 0, 1.3), (s * 1.24, 0, 1.02), (s * 1.06, 0, .92), (s * .98, 0, 1.0), (s * 1.04, 0, 1.08)], [.05, .065, .07, .06, .05, .04, .05], g2, 10, 6))
    st = [(math.sin(i * PI / 5) * (.27 if i % 2 == 0 else .12), math.cos(i * PI / 5) * (.27 if i % 2 == 0 else .12)) for i in range(10)]
    o.append(prism(st, .1, g2, (0, -.93, .92), b=.025)); o.append(ball(.075, red, (0, -1.0, .92), scale=(1, .6, 1), u=8, v=6))
    for i in range(12):
        if i == 9: pass
        a = 2 * PI * i / 12; o.append(ball(.07, red if i % 2 else blu, (math.cos(a) * 1.05, math.sin(a) * 1.05, 1.52), u=7, v=5))
    b = join('can_gold', o, 1.1)
    L = [lathe([(1.1, -.04), (1.12, .02), (1.06, .08), (.95, .1), (.86, .2), (.62, .34), (.34, .42), (.2, .45), (.14, .5), (.17, .56), (.1, .62), (0, .63)], g, 64, fn=lambda a, r, z: (r - .03 * (1 - abs(math.cos(a * 12))) * (1 if .1 < z < .42 else 0), z), sharp=45), ball(.15, red, (0, 0, .76), u=10, v=7), lathe([(1.1, -.04), (1.0, .05), (0, .3)], vel, 40)]
    L[2].data.flip_normals()
    for i in range(24): a = 2 * PI * i / 24; L.append(ball(.05, g2, (math.cos(a) * 1.08, math.sin(a) * 1.08, .05), u=8, v=6))
    return [b, join('can_gold_lid', L, .8)]


def can_boss():
    ir = mat('biron', '#8e1526', .45, .35, var=.25, dirt=.85, dirtc='#120608', streak=.55, wear=.9, wearc='#c9b8a8', bump=.35, bscale=16, wearw=.03)
    dk = mat('bdark', '#2a2630', .45, .8, var=.2, dirt=.7, wear=.7, wearc='#a9a3b0', wearw=.025); bone = mat('bone', '#efe3c4', .35, 0, dirt=.6, dirtc='#5a3414', var=.12, streak=.3)
    fl = mat('flesh', '#7c1030', .3, 0, var=.25, bump=.5, bscale=8, dirt=.5, dirtc='#20020c'); tn = mat('tongue', '#e0385e', .22, 0, var=.15, bump=.4, bscale=26, dirt=.3, dirtc='#5a0a20')
    eye = mat('eyeg', '#ffd21e', .2, emit='#ffb800', power=1.6, dirt=0, var=.25); pup = mat('pup', '#14040a', .2, dirt=0); gl = mat('throat', '#ff5a1e', .6, emit='#ff3c08', power=1.4, dirt=0, var=.5)
    def dent(a, r, z): return r + .05 * math.sin(a * 3 + z * 4) * math.sin(z * 3 + a) - .1 * max(0, 1 - ((a - 4.1) ** 2 * 9 + (z - .75) ** 2 * 14)) - .08 * max(0, 1 - ((a - 5.5) ** 2 * 12 + (z - 1.1) ** 2 * 18)), z
    o = [lathe([(0, .03), (.8, .03), (.9, 0), (.92, .06), (.9, .12), (.93, .4), (1.0, .43), (1.01, .53), (.95, .56), (.98, .75), (1.0, .98), (1.07, 1.01), (1.08, 1.11), (1.01, 1.14), (1.03, 1.4), (1.05, 1.62)], ir, 72, fn=dent, sharp=45)]
    o.append(tube([(math.cos(a) * 1.06, math.sin(a) * 1.06, 1.66) for a in np.linspace(0, 2 * PI, 48, endpoint=False)], .1, dk, 10, closed=True))
    o.append(lathe([(1.0, 1.68), (.9, 1.5), (.78, 1.2), (.62, .95), (.4, .8)], fl, 48, sharp=70, fn=lambda a, r, z: (r + .04 * math.sin(a * 9 + z * 5), z))); o[-1].data.flip_normals()
    o.append(lathe([(.42, .82), (.2, .74), (0, .72)], gl, 24)); o[-1].data.flip_normals()
    N = 18
    for i in range(N):   # 下の歯
        a = 2 * PI * i / N + .17; big = 1.5 if i in (12, 14) else (1.0 if i % 2 else .72)
        o.append(place(lathe([(.105, 0), (.1, .1), (.07, .22), (.03, .32), (0, .36)], bone, 8, sharp=40), (math.cos(a) * .97, math.sin(a) * .97, 1.68), (0, 0, 0), (1, 1, big)))
        me = o[-1]; me.data.transform(Matrix.Translation((math.cos(a) * .97, math.sin(a) * .97, 1.68)) @ Matrix.Rotation(-.22, 4, Vector((-math.sin(a), math.cos(a), 0))) @ Matrix.Translation((-math.cos(a) * .97, -math.sin(a) * .97, -1.68)))
    # 舌：口から手前へたれる
    def tg(u, v):
        t = v; w = (.27 - .1 * max(0, t - .72) / .28 * 1.0) * (1 - max(0, t - .92) * 6); x = (u - .5) * 2 * w
        P = catmull([(0, .35, 1.0), (0, -.2, 1.5), (0, -.85, 1.92), (0, -1.28, 1.72), (0, -1.36, 1.25), (0, -1.5, .92), (0, -1.75, .86)], 8); q = t * (len(P) - 1); i = min(len(P) - 2, int(q)); p = P[i].lerp(P[i + 1], q - i)
        return (x, p.y, p.z - .1 * (1 - (2 * u - 1) ** 2) * (1 if t > .3 else .4) + .0)
    t1 = grid(1, 1, 10, 34, tn, tg); md = t1.modifiers.new('s', 'SOLIDIFY'); md.thickness = .09; md.offset = 0
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(t1.evaluated_get(dg)); t1.modifiers.clear(); t1.data = me; o.append(t1)
    # リベット・つぎはぎ・鎖・とげ
    for z in (.48, 1.06):
        for i in range(24): a = 2 * PI * i / 24; o.append(ball(.035, dk, (math.cos(a) * 1.05, math.sin(a) * 1.05, z), u=7, v=5))
    for a, z, w, h, r in ((-2.0, .78, .5, .34, .12), (-1.0, 1.34, .42, .26, -.2)):
        P = place(box(w, .05, h, dk, b=.02), (0, -1.03, z), (0, r, 0)); P.data.transform(Matrix.Rotation(a + PI / 2, 4, 'Z')); o.append(P)
        for sx in (-1, 1):
            for sz in (-1, 1): q = ball(.03, bone, (sx * (w / 2 - .06), -1.07, z + sz * (h / 2 - .06)), u=6, v=5); q.data.transform(Matrix.Rotation(a + PI / 2, 4, 'Z')); o.append(q)
    for s in (-1, 1):
        for k in range(3): o.append(place(lathe([(.13, 0), (.11, .06), (0, .42)], bone, 10, sharp=40), (s * 1.02, .3 - k * .3, 1.25 - .12 * abs(k - 1)), (0, s * 1.35, 0)))
        o += [ball(.24, dk, (s * 1.08, -.45, .82), u=14, v=10)]
        o += [tube([(s * 1.1, -.5, .82), (s * 1.42, -.75, .95), (s * 1.6, -1.05, .72), (s * 1.52, -1.3, .42)], [.1, .13, .12, .11], dk, 10, 6)]
        for k in range(3): o.append(tube([(s * 1.52 + (k - 1) * .11, -1.3, .42), (s * 1.52 + (k - 1) * .17, -1.52, .36), (s * 1.52 + (k - 1) * .16, -1.62, .14)], [.07, .055, .0], bone, 8, 4))
        o.append(ball(.17, ir, (s * 1.52, -1.3, .42), u=12, v=8))
    o.append(flat_text(S.panel('kiken', '危険', (250, 206, 30), (24, 16, 14), 300, 160, 'dela', (24, 16, 14)), .5, .27, (0, 0, .78), r=1.03, streak=.6, dirt=.7))
    b = join('can_boss', o, 1.35)
    # 上あご（ふた）。原点＝中心、蝶番は奥
    L = [lathe([(1.14, -.03), (1.17, .05), (1.14, .13), (1.02, .16), (.96, .3), (.7, .46), (.36, .55), (0, .57)], ir, 64, fn=lambda a, r, z: (r + .03 * math.sin(a * 5), z + .03 * math.sin(a * 3) * r), sharp=45), lathe([(1.14, -.03), (1.0, .04), (.7, .16), (0, .22)], fl, 48, fn=lambda a, r, z: (r, z + .03 * math.sin(a * 11) * r))]
    L[1].data.flip_normals()
    for i in range(16):
        a = 2 * PI * i / 16; big = 1.7 if i in (11, 13) else (.9 if i % 2 else 1.15); q = lathe([(.11, 0), (.1, .1), (.07, .22), (.03, .3), (0, .34)], bone, 8, sharp=40); L.append(place(q, (math.cos(a) * .98, math.sin(a) * .98, .0), (PI, 0, 0), (1, 1, big)))
    for s in (-1, 1):
        L += [ball(.3, dk, (s * .45, -.78, .4), scale=(1.1, .8, 1), u=20, v=14), ball(.265, eye, (s * .45, -.88, .42), scale=(1.05, .75, 1), u=20, v=14), ball(.1, pup, (s * .41, -1.065, .4), scale=(.55, .4, 1.4), u=12, v=8)]
        L.append(place(box(.68, .3, .13, ir, b=.045, seg=3), (s * .46, -.93, .64), (.15, s * .42, 0)))
        L.append(tube([(s * .72, -.1, .4), (s * 1.0, -.08, .72), (s * 1.02, -.18, 1.05), (s * .86, -.34, 1.3)], [.17, .15, .1, .0], bone, 12, 6))
    for i in range(3): L.append(place(lathe([(.12, 0), (.1, .06), (0, .3)], dk, 8, sharp=40), (0, -.45 + i * .4, .5 + .03 * i), (0, 0, 0)))
    return [b, join('can_boss_lid', L, 1.2)]


def trash():
    pa = mat('paper2', '#f1eee4', .92, bump=.35, bscale=14, var=.08, dirt=.35, dirtc='#6a6458')
    r = []
    r.append(join('t_paper', [paperball(.25, pa, 3)], 1.2))
    al = mat('alu', '#d5dae0', .25, 1, dirt=.3); lab = mat('cola', img=S.label_wrap('cola', (206, 28, 36), (255, 248, 232), 'ちくわ', 'COLA', (150, 12, 24)), rough=.28, dirt=.3)
    def cw(u, v): a = u * 2 * PI; k = 1 - .13 * math.exp(-((v - .55) ** 2) * 30) * (1 + math.sin(a * 2)) / 2; return (math.cos(a) * .125 * k, math.sin(a) * .125 * k, -.13 + v * .27)
    r.append(join('t_can', [grid(1, 1, 24, 6, lab, cw), lathe([(0, -.145), (.08, -.155), (.095, -.17), (.105, -.16), (.125, -.13)], al, 24), lathe([(.125, .14), (.1, .17), (.105, .182), (.095, .185), (.09, .172), (0, .172)], al, 24), box(.03, .06, .008, al, (0, .02, .178), b=.003)], 1.4))
    pb = mat('pet', '#a7dcef', .08, 0, dirt=.15, var=.1); cp = mat('cap', '#f4f6f8', .4, dirt=.2); lb = mat('tea', img=S.label_wrap('tea', (38, 128, 70), (255, 250, 220), 'お茶', 'おでん横丁', (22, 88, 48)), rough=.4, dirt=.2)
    r.append(join('t_pet', [lathe([(0, -.2), (.07, -.215), (.1, -.2), (.105, -.17), (.1, -.1), (.104, -.06), (.1, .1), (.09, .16), (.05, .215), (.035, .24), (.035, .27)], pb, 20, sharp=60, fn=lambda a, r_, z: (r_ * (1 - .1 * max(0, math.sin(a * 2 + z * 14))), z)), grid(1, 1, 20, 1, lb, lambda u, v: (math.cos(u * 2 * PI) * .107, math.sin(u * 2 * PI) * .107, -.07 + v * .15)), cyl(.043, .05, cp, loc=(0, 0, .285), b=.008, seg=16)], 1.2))
    ye = mat('ban', '#ffd42e', .5, dirt=.35, dirtc='#5a3a10', var=.15, streak=.2); yi = mat('bani', '#fff2c0', .8, var=.06); tip = mat('btip', '#4a3214', .8)
    q = [tube([(0, 0, .16), (0, 0, .24), (.02, 0, .31)], [.045, .032, .026], ye, 8), cyl(.028, .03, tip, loc=(.022, 0, .32), seg=8)]
    for i in range(4):
        a = i * PI / 2 + .3; c, s = math.cos(a), math.sin(a)
        for m, dz in ((ye, 0), (yi, -.012)):
            q.append(tube([(c * .02, s * .02, .18 + dz), (c * .13, s * .13, .15 + dz), (c * .23, s * .23, .0 + dz), (c * .27, s * .27, -.13 + dz)], [.05, .07, .06, .012], m, 8, 4, flat=(1, .22)))
    r.append(join('t_banana', q, 1.0))
    mc = S.label_wrap('milk', (246, 248, 250), (36, 84, 176), '牛乳', 'MILK', (120, 184, 236)); mm = mat('milk', img=mc, rough=.6, dirt=.3); mw = mat('milkw', '#eef2f5', .65)
    f = [box(.2, .2, .3, mw, (0, 0, -.03), b=.006), prism([(-.1, 0), (.1, 0), (.012, .1), (-.012, .1)], .2, mw, (0, 0, .12), b=.004), box(.022, .2, .05, mw, (0, 0, .24), b=.003)]
    for i in range(4): f.append(place(grid(1, 1, 1, 1, mm, lambda u, v: ((u - .5) * .19, -.1015, -.03 + (v - .5) * .29)), (0, 0, 0), (0, 0, i * PI / 2)))
    for x in f[3:]:
        for i, l in enumerate(x.data.uv_layers['src'].data): l.uv.x = l.uv.x * .5
    r.append(join('t_milk', f, 1.2))
    cu = mat('cup', img=S.label_wrap('cup', (250, 238, 214), (150, 74, 30), 'おでん', 'カップ', (224, 150, 70)), rough=.6, dirt=.3)
    r.append(join('t_cup', [grid(1, 1, 24, 1, cu, lambda u, v: (math.cos(u * 2 * PI) * (.1 + .04 * v), math.sin(u * 2 * PI) * (.1 + .04 * v), -.16 + v * .3)), cyl(.1, .01, mw, loc=(0, 0, -.16), seg=20), lathe([(.15, .13), (.152, .16), (.13, .17), (.05, .175), (0, .175)], mw, 24), tube([(.03, 0, .17), (.04, 0, .3), (.1, 0, .36)], .013, mat('straw', '#ff3e6c', .4), 8)], 1.2))
    return r


def items():
    def em(n, c, p=1.0): return mat(n, c, .22, .25, emit=c, power=p, dirt=.0, var=.08)
    ch = mat('ichrome', '#dfe6f2', .12, 1, dirt=.3); dk = mat('idark', '#1a1c28', .35, .6, dirt=.3, wear=.5); r = []
    # 連射＝いなずま
    bolt = [(.1, .5), (-.3, -.06), (-.05, -.06), (-.16, -.52), (.3, .1), (.04, .1), (.26, .5)]
    r.append(join('i_rate', [prism(bolt, .18, em('ic', '#1cd6ff', .8), b=.035, seg=3), prism([(x * 1.16 + (.02 if x > 0 else -.02), z * 1.12) for x, z in bolt], .1, ch, b=.03)], 1))
    # 数＝紙くず 3 つ
    pk = em('ip', '#ff2a80', .55); q = []
    for i in range(3): a = i * 2.094 + PI / 2; q += [paperball(.24, pk, i, (math.cos(a) * .24, 0, math.sin(a) * .24 - .04))]
    q.append(tube([(math.cos(a) * .52, 0, math.sin(a) * .52 - .02) for a in np.linspace(0, 2 * PI, 40, endpoint=False)], .04, ch, 10, closed=True)); r.append(join('i_multi', q, 1))
    # 速さ＝重なる矢じり
    ye = em('iy', '#ffd42a', .8); q = []
    for k in range(3): z = -.36 + k * .3; w = .46 - .06 * k; q.append(prism([(-w, z), (0, z + .34), (w, z), (w, z - .16), (0, z + .15), (-w, z - .16)], .16, ye if k != 1 else ch, b=.03, seg=3))
    r.append(join('i_speed', q, 1))
    # 威力＝鉄アレイ
    oe = em('io', '#ff7a1e', .8); q = [cyl(.06, .7, ch, loc=(0, 0, 0), rot=(0, PI / 2, 0), b=.01)]
    for s in (-1, 1): q += [cyl(.36, .13, oe, loc=(s * .33, 0, 0), rot=(0, PI / 2, 0), b=.035, seg=8), cyl(.27, .11, dk, loc=(s * .455, 0, 0), rot=(0, PI / 2, 0), b=.03, seg=8), cyl(.09, .09, ch, loc=(s * .54, 0, 0), rot=(0, PI / 2, 0), b=.02, seg=14)]
    r.append(join('i_power', q, 1))
    # 時間＝目ざまし時計
    gn = em('ig', '#2fe88a', .55); wh = mat('face', '#fbfbf4', .4, emit='#fbfbf4', power=.35, dirt=0); q = [cyl(.42, .24, gn, rot=(PI / 2, 0, 0), b=.05, seg=36)]
    for s in (-1, 1):
        q += [cyl(.34, .02, wh, loc=(0, s * .12, 0), rot=(PI / 2, 0, 0), seg=32), box(.045, .02, .26, dk, (0, s * .14, .1), b=.008), box(.2, .02, .045, dk, (s * -.08, s * .14, 0), b=.008), cyl(.04, .05, dk, loc=(0, s * .14, 0), rot=(PI / 2, 0, 0), b=.01, seg=12)]
        for i in range(12): a = i * PI / 6; q.append(box(.025, .012, .06, dk, (math.sin(a) * .28, s * .133, math.cos(a) * .28), (0, a, 0), 0))
        q += [place(lathe([(.17, 0), (.16, .07), (.1, .13), (0, .16)], ch, 18), (s * .25, 0, .4), (0, s * .55, 0)), tube([(s * .24, 0, -.33), (s * .34, 0, -.5)], [.045, .06], ch, 10)]
    q += [tube([(-.1, 0, .52), (0, 0, .62), (.1, 0, .52)], .022, ch, 8, 5)]; r.append(join('i_time', q, 1))
    # ボーナス＝金の星
    g = mat('igold', '#ffcf40', .15, .9, emit='#ffb01a', power=.5, dirt=.2, dirtc='#8a4a08'); vs = [(0, -.2, 0), (0, .2, 0)] + [(math.sin(i * PI / 5) * (.66 if i % 2 == 0 else .3), 0, math.cos(i * PI / 5) * (.66 if i % 2 == 0 else .3)) for i in range(10)]
    fs = [(0, 2 + (i + 1) % 10, 2 + i) for i in range(10)] + [(1, 2 + i, 2 + (i + 1) % 10) for i in range(10)]; s = mk('st', vs, fs, g); bm = bmesh.new(); bm.from_mesh(s.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(s.data); bm.free(); bev(s, .03, 3, 20); shade(s, 25)
    r.append(join('i_bonus', [s, tube([(math.cos(a) * .8, math.sin(a) * .8, 0) for a in np.linspace(0, 2 * PI, 44, endpoint=False)], .035, ch, 8, closed=True)], 1)); return r


R = {'cans': lambda: can_n() + can_big() + can_gold() + can_boss(), 'items': lambda: trash() + items()}
if which in R: obs = R[which]()
else: obs = globals()[which]()
if prev:
    obs2 = []
    for o in obs:
        if o.name.endswith('_lid'): o.rotation_euler = (-.5 if 'boss' in o.name else -1.95, 0, 0); b = obs2[-1]; o.parent = b; o.location = (0, 1.0, 1.75) ; o.data.transform(Matrix.Translation((0, -1.0, 0)))
        else: obs2.append(o)
    row(obs2); w = sum(o.dimensions.x for o in obs2); preview(obs2, prev, cam=(0, -max(6, w * 1.15), max(4, w * .75)), at=(0, 0, .6), lens=45, size=(1300, 640) if len(obs2) > 1 else (760, 720), samples=20)
else: bake_export(obs, out, 2048, orm=1024, nrm=1024, emi=1024 if which == 'items' else 512, samples=8)

"""くり返し置く物の形：草・花・しげみ・木・きのこ・石・貝・雲・にぼし・かもめ・ちょう。props.glb に入れる（1 つずつ、足元が原点）"""
from lib import *

LEAF = ['#45a567', '#57b86f', '#6fc97c', '#8dd98c', '#aee69c']
PINK = ['#ee9dba', '#f4b0c8', '#f7bccf', '#fcd3de', '#ffe8ec']
BARK = '#9a6f50'

def blade(g, x, y, h, w, lean, a, c0, c1, bend=.45, sway=.7):
    """草の葉 1 枚：根もとから先へ、曲がって細くなる（下 1 枚 + 先 1 枚）"""
    d = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-d.y, d.x, 0)) * w / 2; b = Vector((x, y, 0))
    m = b + d * lean * h * bend * .5 + Vector((0, 0, h * .58)); t = b + d * lean * h + Vector((0, 0, h))
    z0 = (g.M @ b).z; k = lambda q: sway * max(0, (q.z - z0) / .4) * .6   # ゆれの強さは、根もとからの高さで決める（根もとは動かない）
    g.face([b - s, b + s, m + s * .7, m - s * .7], c0, .06, k); g.face([m - s * .7, m + s * .7, t], c1, .06, k)

def grass(seed, n, h, spread, cols):
    g = G(seed); r = g.r
    for i in range(n):
        a = TAU * i / n + r.uniform(-.4, .4); d = r.uniform(0, spread); c = r.choice(cols)
        blade(g, math.cos(a) * d, math.sin(a) * d, h * r.uniform(.6, 1.1), .036, r.uniform(.25, .8), a, lite(c, -.12), lite(c, .10))
    return g

def flower(seed, kind):
    """花の色はゲーム側で掛けるので、花びらは白で作る（alpha ではなく、花びらだけ別の mesh『<名前>_p』にする）"""
    g = G(seed); p = G(seed); r = g.r; GR = '#5cb26b'
    if kind == 'daisy':
        for k, (x, y, h) in enumerate(((0, 0, .19), (.07, .05, .14), (-.06, .06, .12))):
            g.tube([(x * .4, y * .4, 0), (x, y, h)], [.007, .005], 3, GR, cap=False, sway=.3)
            for i in range(7):
                a = TAU * i / 7 + k; d = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-d.y, d.x, 0)); c = Vector((x, y, h)); L = .048
                p.face([c + d * .008, c + d * L * .7 - s * .014 + Vector((0, 0, .008)), c + d * L + Vector((0, 0, .002)), c + d * L * .7 + s * .014 + Vector((0, 0, .008))], '#ffffff', .05, .3)
            g.sway = .3; g.push(x, y, h - .004); g.lathe([(.018, 0), (.014, .012), (0, .018)], 5, '#ffc94d'); g.pop(); g.sway = 0
    if kind == 'tulip':
        for k, (x, y, h) in enumerate(((0, 0, .2), (.06, -.05, .15))):
            g.tube([(x * .5, y * .5, 0), (x, y, h)], [.008, .006], 3, GR, cap=False, sway=.3)
            for i in range(6):
                a = TAU * i / 6 + k; b = a + TAU / 6 * .9; m = (a + b) / 2; P = lambda q, R, z: (x + math.cos(q) * R, y + math.sin(q) * R, h + z)
                p.face([P(a, .012, 0), P(b, .012, 0), P(b, .03, .03), P(m, .024, .066), P(a, .03, .03)], '#ffffff' if i % 2 else '#eeeeee', .04, .3)
        for a in (.5, 2.6, 4.6): blade(g, 0, 0, .14, .035, .7, a, '#4ea366', '#6cc07a')
    if kind == 'bell':
        g.tube([(0, 0, 0), (.01, 0, .14), (.05, 0, .24), (.10, 0, .25)], [.008, .007, .006, .004], 3, GR, cap=False, sway=.4)
        for i, (x, z) in enumerate(((.02, .165), (.04, .21), (.07, .235), (.10, .235))):
            for q in range(5):
                a, b = TAU * q / 5, TAU * (q + 1) / 5; P = lambda t, R, zz: (x + math.cos(t) * R, (i % 2 - .5) * .02 + math.sin(t) * R, z + zz)
                p.face([P(a, .006, 0), P(b, .006, 0), P(b, .022, -.035), P((a + b) / 2, .02, -.045), P(a, .022, -.035)], '#ffffff' if q % 2 else '#ececec', .05, .4)
        for a in (1, 2.8, 4.9): blade(g, 0, 0, .13, .034, .8, a, '#4ea366', '#6cc07a')
    if kind == 'poppy':
        for k, (x, y, h) in enumerate(((0, 0, .22), (-.07, .03, .16))):
            g.tube([(x * .4, y * .4, 0), (x, y, h)], [.007, .005], 3, GR, cap=False, sway=.35)
            for i in range(5):
                a = TAU * i / 5 + k; d = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-d.y, d.x, 0)); c = Vector((x, y, h))
                p.face([c, c + d * .034 - s * .026 + Vector((0, 0, .022)), c + d * .052 + Vector((0, 0, .03)), c + d * .034 + s * .026 + Vector((0, 0, .022))], '#ffffff', .07, .35)
            g.sway = .35; g.push(x, y, h + .002); g.lathe([(.012, 0), (.012, .014), (0, .018)], 5, '#5b4a48'); g.pop(); g.sway = 0
        for a in (.2, 2.2, 4.2): blade(g, 0, 0, .1, .03, 1.0, a, '#4ea366', '#6cc07a')
    return g, p

def bush(seed, berry=False):
    g = G(seed); C = LEAF[0:4] if not berry else ['#3b8f62', '#4aa56c', '#5bb878', '#7acb86']
    for i, (x, y, z, r, n) in enumerate(((0, 0, .26, .42, 90), (.3, .1, .2, .3, 52), (-.24, .2, .18, .28, 48))):
        g.leaves(x, y, z, r, r, r * .85, n, .17, C, core='#2f7c52', seed=seed * 10 + i, sway=.25, low=-.35)
    if berry:
        for i in range(16):
            a = g.r.uniform(0, TAU); z = g.r.uniform(.1, .85); q = math.sqrt(1 - z * z); x, y, zz = .45 * q * math.cos(a), .45 * q * math.sin(a), .24 + .38 * z
            g.push(x, y, zz); g.lathe([(0, -.028), (.03, 0), (0, .028)], 5, '#e8506a'); g.pop()
    return g

def trunk(g, pts, rad, n, c, roots=5):
    g.tube(pts, rad, n, lambda i, j: lite(c, (-.10, .06, 0, -.04, .09)[(j * 2 + i) % 5]), cap=False, wob=.10)
    for k in range(roots):
        a = TAU * k / roots + .4; d = Vector((math.cos(a), math.sin(a), 0)); b = Vector(pts[0])
        g.tube([b + d * rad[0] * .55 + Vector((0, 0, .34)), b + d * rad[0] * 1.35 + Vector((0, 0, .10)), b + d * rad[0] * 2.1 + Vector((0, 0, -.05))], [rad[0] * .36, rad[0] * .30, .03], 5, lite(c, -.05), cap=False)

def tree(seed, kind):
    g = G(seed); r = g.r
    if kind in ('oak', 'sakura'):
        C = LEAF if kind == 'oak' else PINK; core = '#357f56' if kind == 'oak' else '#dd92ae'; bk = BARK if kind == 'oak' else '#83604f'
        trunk(g, [(0, 0, 0), (.05, .02, .7), (-.04, .06, 1.5), (.05, .02, 2.3), (.1, .0, 3.1)], [.26, .20, .175, .15, .08], 8, bk)
        B = [((-.02, .05, 1.65), (-.55, .2, 2.25), (-1.0, .35, 2.75)), ((.0, .05, 1.9), (.55, -.3, 2.4), (1.0, -.4, 2.85)), ((.02, .02, 2.1), (.15, .6, 2.7), (.2, .95, 3.0)), ((.0, .05, 1.8), (-.2, -.5, 2.3), (-.3, -.95, 2.7))]
        for b in B: g.tube(b, [.085, .06, .03], 5, lite(bk, .04), cap=False)
        K = [(0, 0, 3.75, 1.05, 170), (-1.0, .35, 3.0, .80, 115), (1.0, -.4, 3.05, .82, 115), (.25, 1.0, 3.15, .72, 95), (-.3, -1.0, 2.95, .74, 95)]
        if kind == 'sakura': K = [(x * 1.15, y * 1.15, z - .25 * (i > 0), q, n) for i, (x, y, z, q, n) in enumerate(K)]
        for i, (x, y, z, q, n) in enumerate(K): g.leaves(x, y, z, q, q, q * .78, n, .30 if kind == 'oak' else .25, C, core=core, seed=seed * 9 + i, sway=.35)
        # 幹のほら穴ときのこ
        g.push(.18, -.10, 1.05, rz=-.5); g.lathe([(0, 0), (.0, 0)], 6, '#3f2c26'); g.pop()
    if kind == 'pine':
        bk = '#8b6247'; trunk(g, [(0, 0, 0), (.02, 0, 1.2), (0, .02, 2.8), (0, 0, 4.3)], [.22, .17, .10, .03], 7, bk)
        C = ['#2f7d62', '#3a906c', '#4aa57a', '#63b98a', '#86cf9f']
        for i in range(6):                              # 段になった枝。すその先をとがらせて、少しずつ回す
            t = i / 5; z = 1.05 + 3.1 * t; R = 1.28 * (1 - t * .80); n = 15 - i; hh = .92 - .28 * t
            for layer, (dz, k, br) in enumerate(((0, 1, 0), (.13, .80, .10))):
                ph = i * .37 + layer * .2
                for j in range(n):
                    a, b = TAU * (j + ph) / n, TAU * (j + 1 + ph) / n; m = (a + b) / 2; q = R * k * r.uniform(.92, 1.08); w = TAU / n * .62
                    top = Vector((0, 0, z + hh + dz)); P = lambda t_, R_, z_: Vector((math.cos(t_) * R_, math.sin(t_) * R_, z + dz + z_))
                    lum = math.cos(m - 3.8) * .5 + .5; c = lite(C[min(4, int(lum * 2.6 + layer + r.random()))], br * .4); f = lambda p: .12 + .1 * t
                    g.face([top, P(m - w, q * .72, .10), P(m, q, -.10 + r.uniform(-.04, .04))], c, .05, .22); g.face([top, P(m, q, -.10), P(m + w, q * .72, .10)], lite(c, -.08), .05, .22)
        for i in range(7):                              # まつぼっくり
            a = i * 2.4; g.push(math.cos(a) * .75, math.sin(a) * .75, 1.05 + i * .28); g.lathe([(0, -.09), (.05, -.05), (.045, .0), (0, .05)], 5, '#a87850'); g.pop()
    if kind == 'palm':
        bk = '#b08a62'; n = 9; pts = [(.9 * (i / n) ** 1.7, 0, 3.5 * i / n) for i in range(n + 1)]
        for i in range(n):                              # 節のある幹：下の節ほど太く、上の口が少し開く
            a, b = Vector(pts[i]), Vector(pts[i + 1]); q = .19 - .08 * i / n
            g.tube([a, b], [q, q * 1.13], 7, lambda _i, j, i=i: lite(bk, (.04 if i % 2 else -.08) + (j % 3 - 1) * .05), cap=True)
        T = Vector(pts[-1])
        for k in range(11):
            a = TAU * k / 11 + r.uniform(-.15, .15); el = r.uniform(.25, .75) if k % 3 else r.uniform(.8, 1.1); L = r.uniform(1.5, 1.9); d = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-d.y, d.x, 0))
            C = lambda t: T + d * (L * t * math.cos(el * (1 - t))) + Vector((0, 0, L * (math.sin(el) * t - 1.05 * t * t * .75)))
            N = 9; g.tube([C(i / N) for i in range(N + 1)], [.03 * (1 - i / N) + .004 for i in range(N + 1)], 3, '#8fbf62', cap=False, sway=lambda i: .1 + .07 * i)
            for i in range(1, N + 1):
                t = i / N; p = C(t); pv = C(t - .5 / N); w = .46 * math.sin(math.pi * min(1, t * .86 + .12)) + .03; fw = (C(min(1, t + .05)) - C(t - .05)).normalized()
                for sd in (1, -1):
                    tip = p + s * sd * w + fw * w * .55 + Vector((0, 0, -w * .42)); c = r.choice(['#4fae6a', '#62be72', '#7acb7a', '#46a068'])
                    g.face([pv, p + fw * .05, tip], c if sd > 0 else lite(c, -.08), .05, .15 + .6 * t)
        for k in range(4): a = TAU * k / 4 + .4; g.push(T.x + .15 * math.cos(a), .15 * math.sin(a), T.z - .14); g.lathe([(0, -.12), (.09, -.07), (.11, .01), (.07, .08), (0, .10)], 6, '#8a5f3e' if k % 2 else '#7fae55'); g.pop()
    return g

def small():
    out = {}
    g = G(5)
    for x, y, s in ((0, 0, 1), (.08, .05, .7)):
        g.push(x, y, 0, s=s); g.lathe([(.022, 0), (.017, .05), (.02, .085)], 6, '#fff3df')
        g.lathe([(.022, .078), (.058, .076), (.066, .088), (.052, .118), (.026, .136), (0, .142)], 8, lambda i, j: '#f6e3cf' if i == 0 else '#e8604f')
        for a, zz, q in ((.3, .118, .046), (2.2, .124, .040), (4.1, .117, .048), (5.3, .134, .022)): g.push(math.cos(a) * q, math.sin(a) * q, zz); g.lathe([(.011, -.002), (.008, .008), (0, .010)], 5, '#fff6ea'); g.pop()
        g.pop()
    out['shroom'] = g
    g = G(6)
    for i, (x, y, s) in enumerate(((0, 0, .15), (.13, .05, .09), (-.07, .11, .07))): g.rock(x, y, -.01, s * 1.2, s, s * .6, '#f1ede6', n=12, seed=i + 3)
    out['pebble'] = g
    g = G(7)                                             # 二枚貝：すじのある扇
    n = 7
    for i in range(n):
        a, b = math.pi * (.08 + .84 * i / n), math.pi * (.08 + .84 * (i + 1) / n); m = (a + b) / 2; P = lambda t, R, z: (math.cos(t) * R, math.sin(t) * R - .03, z)
        g.face([(0, -.03, .012), P(a, .045, .030), P(m, .05, .038)], '#ffffff', .03); g.face([(0, -.03, .012), P(m, .05, .038), P(b, .045, .030)], '#eae2dc', .03)
        g.face([P(a, .045, .030), P(a, .078, .004), P(m, .086, .006), P(m, .05, .038)], '#fbf3ee', .03); g.face([P(m, .05, .038), P(m, .086, .006), P(b, .078, .004), P(b, .045, .030)], '#e6dcd6', .03)
    out['shell'] = g
    g = G(8)
    for i in range(5):
        a = TAU * i / 5; P = lambda t, R, z: (math.cos(t) * R, math.sin(t) * R, z); w = TAU / 10
        g.face([(0, 0, .032), P(a - w, .038, .012), P(a, .095, .006)], '#ffffff', .03); g.face([(0, 0, .032), P(a, .095, .006), P(a + w, .038, .012)], '#e2d8d2', .03)
    out['star'] = g
    out['beachgrass'] = grass(12, 9, .42, .07, ['#a9c46c', '#bccf7a', '#93b867'])
    # にぼし（正面は +X が頭）
    g = G(9); g.jit = .03; SIL, BK, BL = '#dfe6ea', '#7d93a8', '#fff4d8'
    X = [(-.20, .010, .016), (-.15, .018, .026), (-.05, .030, .046), (.06, .034, .052), (.13, .030, .044), (.185, .016, .022), (.20, .0, .0)]
    n = 8
    ring = lambda x, w, h: [(x, math.cos(TAU * k / n) * w, math.sin(TAU * k / n) * h + .012 * math.sin((x + .2) * 8)) for k in range(n)]
    for (a, b) in zip(X, X[1:]):
        A, B_ = ring(*a), ring(*b)
        for k in range(n):
            m = (k + .5) / n * TAU; s = math.sin(m); c = BK if s > .5 else (SIL if s > -.5 else BL)
            if a[0] > .1 and s < .5: c = lite(c, -.06)
            q = [A[k], B_[k], B_[(k + 1) % n], A[(k + 1) % n]]; g.face(q[::-1] if b[1] > 0 else [A[k], A[(k + 1) % n], B_[k]], c)
    for s in (1, -1):
        g.face([(-.19, 0, 0), (-.30, .004, s * .085), (-.255, 0, s * .012)], '#a9bac8')                       # 尾
        g.push(.135, s * .0275, .016, rx=-s * math.pi / 2); g.lathe([(.017, 0), (.012, .005)], 8, '#ffffff', cap_top=True); g.lathe([(.009, .004), (.008, .008)], 6, '#2b2f3a', cap_top=True); g.pop()
        g.face([(.075, s * .034, .028), (.082, s * .037, -.004), (.070, s * .035, -.030), (.064, s * .034, 0)], '#a9bac8')      # えら
        g.face([(.05, s * .033, -.018), (-.01, s * .055, -.045), (.0, s * .034, -.012)], '#b9c8d4')               # 胸びれ
    g.face([(.03, 0, .058), (-.04, 0, .085), (-.05, 0, .055)], '#8ba0b4')
    out['nibo'] = g
    # かもめ（羽は別。JS で動かす）
    g = G(10); g.tube([(0, -.32, .02), (0, -.18, .02), (0, .05, 0), (0, .22, .03), (0, .33, .06), (0, .38, .05)], [.03, .07, .10, .075, .055, .0], 6, '#ffffff')
    g.face([(-.09, -.42, .02), (.09, -.42, .02), (0, -.22, .04)], '#e6eaee'); g.tube([(0, .36, .055), (0, .45, .035)], [.022, .0], 4, '#f5a742')
    for s in (1, -1): g.push(s * .042, .33, .075); g.lathe([(0, -.012), (.012, 0), (0, .012)], 4, '#2b2f3a'); g.pop()
    out['gull'] = g
    g = G(11); g.face([(0, .10, .0), (0, -.10, 0), (.42, -.09, .05), (.42, .10, .06)], '#dfe5ea'); g.face([(.42, .10, .06), (.42, -.09, .05), (.78, -.10, .02)], '#cfd7de'); g.face([(.42, .10, .06), (.78, -.10, .02), (.86, -.12, .015), (.60, .06, .05)], '#4a4f5c')
    out['gullwing'] = g
    g = G(12); g.face([(0, .01, 0), (.055, .055, 0), (.07, .02, 0), (.03, -.004, 0)], '#ffffff', 0); g.face([(0, -.005, 0), (.03, -.004, 0), (.05, -.035, 0), (.022, -.05, 0)], '#f2e6e6', 0)
    out['wing'] = g
    # 雲：下が平らな、もこもこの面
    for k in range(3):
        g = G(20 + k); r = g.r; bm = bmesh.new(); N = (5, 7, 4)[k]
        for i in range(N):
            x = (i - (N - 1) / 2) * 5.2; q = 5.6 * (1 - abs(i - (N - 1) / 2) / N * 1.1) * r.uniform(.85, 1.15)
            b2 = bmesh.new(); bmesh.ops.create_icosphere(b2, subdivisions=2, radius=q)
            for v in b2.verts: v.co = v.co * r.uniform(.93, 1.07); v.co.z = max(v.co.z * .85, -q * .22 + r.uniform(-.1, .1)); v.co += Vector((x, r.uniform(-.05, .05) + (i % 2) * 2.2, 0))
            g.bm(b2, lambda p, n_: mix('#c9d6ea', '#ffffff', max(0, min(1, n_.z * .55 + .5 - n_.x * .15))), .015)
        bm.free(); out['cloud%d' % k] = g
    return out

def nest():
    """子猫の寝床：編んだかご・クッション・毛布・ハートの札。正面は +y（ゲームの +z）"""
    g = G(77); r = g.r; A, B = .58, .44; W = ['#d9a766', '#c98f4f', '#e6bd80', '#b97f45']
    E = lambda a, k=1, z=0: (A * k * math.cos(a), B * k * math.sin(a), z)
    dip = lambda a: 1 - .30 * max(0, math.sin(a)) ** 3                     # 正面はふちを低くして、中が見えるように
    N, R = 30, 4
    for j in range(R):
        for i in range(N):
            a, b = TAU * i / N, TAU * (i + 1) / N; o = .018 if (i + j) % 2 else -.004; k = .93 + .02 * j + o; h = .245 / R; ma = dip((a + b) / 2)
            z0, z1 = j * h * ma, (j + 1) * h * ma - .004; c = lite(W[(i * 7 + j * 3) % 4], r.uniform(-.05, .05)); p, q = E(a, k, z0), E(b, k, z0); p1, q1 = E(a, k + .015, z1), E(b, k + .015, z1)
            g.face([p, q, q1, p1], c, .03); g.face([E(b, k - .07, z0), E(a, k - .07, z0), E(a, k - .06, z1), E(b, k - .06, z1)], lite(c, -.12), .03); g.face([p1, q1, E(b, k - .06, z1), E(a, k - .06, z1)], lite(c, .10), .02)
    rim = [(E(TAU * i / N, 1.0)[0], E(TAU * i / N, 1.0)[1], .250 * dip(TAU * i / N)) for i in range(N + 1)]
    g.tube(rim, .032, 6, lambda i, j: W[(i + j) % 3], cap=False)
    # クッション：まん中がくぼむ、やわらかい面
    M = 5; cz = lambda k: .105 - .020 * (1 - k) + .012 * math.sin(k * 9)
    for i in range(20):
        a, b = TAU * i / 20, TAU * (i + 1) / 20
        for m in range(M):
            k0, k1 = m / M * .90, (m + 1) / M * .90; col = lite('#f7b8c4' if (i // 2 + m) % 2 else '#fbd3d8', r.uniform(-.03, .03)); q = [E(a, k0, cz(k0)), E(a, k1, cz(k1)), E(b, k1, cz(k1)), E(b, k0, cz(k0))]
            g.face(q if m else [q[0], q[1], q[2]], col, .02)
    # 毛布：後ろのふちにかかって、外へたれる
    bl = lambda u, v: (lambda a, k: (A * k * math.cos(a), B * k * math.sin(a)))(math.radians(205 + 100 * u), 1)
    prof = [(.52, .125), (.74, .150), (.90, .235), (1.00, .292), (1.10, .262), (1.15, .150), (1.17, .040)]
    for i in range(9):
        for m in range(len(prof) - 1):
            def P(u, w): a = math.radians(205 + 100 * u / 9); k, z = prof[w]; wv = .012 * math.sin(u * 2.3 + w); return (A * (k + wv) * math.cos(a), B * (k + wv) * math.sin(a), z + (.008 * math.cos(u * 1.9) if w < 6 else .012 * (u % 2)))
            c = '#7fb2dc' if (i + m) % 2 else '#f6f1e4'; g.face([P(i, m), P(i, m + 1), P(i + 1, m + 1), P(i + 1, m)], c, .03)
    # ハートの札
    g.push(0, .458, .10, rx=-.10); H = [(0, -.055), (.055, .005), (.052, .036), (.028, .050), (0, .030), (-.028, .050), (-.052, .036), (-.055, .005)]
    g.face([(-x, .012, z) for x, z in H], '#e8657f', 0)
    for k in range(8): a, b = H[k], H[(k + 1) % 8]; g.face([(-a[0], .012, a[1]), (-b[0], .012, b[1]), (-b[0], -.004, b[1]), (-a[0], -.004, a[1])], '#c24c66', 0)
    g.pop()
    # わきの灯り（小さなランタン）
    g.push(-.80, .10, 0); g.lathe([(.075, 0), (.075, .025), (.055, .035)], 8, '#5b5668'); g.lathe([(.050, .035), (.056, .11), (.046, .165)], 8, '#ffe9a8'); g.lathe([(.070, .165), (.052, .19), (.018, .225), (0, .23)], 8, '#5b5668')
    for k in range(4): a = TAU * k / 4; g.beam((.058 * math.cos(a), .058 * math.sin(a), .03), (.056 * math.cos(a), .056 * math.sin(a), .17), .010, .010, '#5b5668', 0)
    g.pop()
    # 毛布のふくらみ（子猫が出てくる前に、もぞもぞ動く）
    l = G(78); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    for v in bm.verts: v.co = Vector((v.co.x * .125, v.co.y * .115, max(-.01, v.co.z) * .125)) * l.r.uniform(.95, 1.05)
    l.bm(bm, lambda p, n: '#7fb2dc' if (int((p.x + 1) * 22) + int((p.y + 1) * 22)) % 2 else '#f6f1e4', .03)
    return g, l

def build():
    out = {}
    out['grass'] = grass(1, 8, .17, .08, ['#74cd79', '#86d684', '#9be08f']); out['tall'] = grass(2, 11, .33, .09, ['#66c474', '#80d181', '#a2df8b'])
    for i, k in enumerate(('daisy', 'tulip', 'bell', 'poppy')): out[k], out[k + '_p'] = flower(30 + i, k)
    out['bush'] = bush(3); out['berry'] = bush(4, True)
    for i, k in enumerate(('oak', 'sakura', 'pine', 'palm')): out[k] = tree(41 + i, k)
    out.update(small()); out['nest'], out['lump'] = nest(); return out
SOLID = ('oak', 'sakura', 'pine', 'palm', 'bush', 'berry', 'shroom', 'pebble', 'nest')

if __name__ == '__main__':
    import sys
    P = build(); M = []
    for n, g in P.items():
        cols = ao_bake(g, rays=24, dist=1.0 if n in ('oak', 'sakura', 'pine', 'palm') else .35, floor=0 if n in SOLID else None, power=.9) if n in SOLID else [[c] * len(p) for p, c in zip(g.P, g.C)]
        M.append((n, g, cols))
    print(*write_glb(sys.argv[1], M))

"""ちくわくん・スケボー・小物（hero.glb）と、道のギミック・障害物（objs.glb）"""
from kit import *
from cans_parts import paperball
import signs as S, random
which = sys.argv[1]; out = sys.argv[2]; prev = sys.argv[3] if len(sys.argv) > 3 else None
reset(); random.seed(2)
BH, BR = 1.28, .43


def yaki(T, base):
    """焼き色：上下の帯はきつね色、まん中は白っぽく、ところどころに焦げとふくれ"""
    co = T.n('TexCoord').outputs['Object']; sp = T.n('SeparateXYZ'); T.l(co, sp.inputs[0]); z = T.math('DIVIDE', sp.outputs[2], BH)
    z = T.math('ADD', z, T.math('MULTIPLY', T.math('SUBTRACT', T.noise(5, 4), .5), .07))
    band = T.ramp(z, [(0.0, (1, 1, 1)), (.035, (.12, .12, .12)), (.09, (.9, .9, .9)), (.23, (1, 1, 1)), (.31, (.06, .06, .06)), (.60, (.03, .03, .03)), (.69, (1, 1, 1)), (.88, (.95, .95, .95)), (.945, (.2, .2, .2)), (1.0, (.3, .3, .3))])
    bw = T.n('RGBToBW'); T.l(band, bw.inputs[0]); b = bw.outputs[0]
    spots = T.step(T.noise(9, 5, .65), .42, .66); blis = T.n('TexVoronoi'); blis.inputs['Scale'].default_value = 13; bl = T.step(blis.outputs['Distance'], .42, .08)
    f = T.math('MULTIPLY', b, T.math('ADD', .62, T.math('MULTIPLY', spots, .5)), True)
    c = T.mix(f, lin('#f7e4bd'), T.mix(spots, lin('#d98a3e'), lin('#a4551c')))
    burn = T.math('MULTIPLY', T.math('MULTIPLY', b, T.step(T.noise(17, 5, .7), .56, .7)), .8, True); c = T.mix(burn, c, lin('#4a200a'))
    pore = T.step(T.noise(60, 2), .66, .72); c = T.mix(T.math('MULTIPLY', pore, .25), c, lin('#c99a5a'))
    return {'col': c, 'rough': T.mixf(f, .55, .36), 'h': T.math('ADD', T.math('MULTIPLY', T.math('MULTIPLY', bl, b), .9), T.math('MULTIPLY', T.noise(30, 4), .25))}


def hero():
    ck = mat('chikuwa', '#e9b46a', tex=yaki, var=0, dirt=0, ao=.12); inn = mat('ckin', '#8a4f22', .7, dirt=0, bump=.3, bscale=20); cut = mat('ckcut', '#f3ddb2', .6, dirt=0, bump=.4, bscale=45, var=.08)
    r = []
    p = [(.24, .03), (.3, 0), (.37, .005), (.405, .035), (.42, .1), (.428, .3), (.432, .64), (.428, 1.0), (.42, 1.18), (.405, 1.245), (.37, 1.275), (.3, 1.28), (.24, 1.25)]
    pp = [(a.x, a.y) for a in catmull([(x, z, 0) for x, z in p], 4)]
    b = lathe(pp, ck, 64, sharp=180, fn=lambda a, q, z: (q * (1 + .012 * math.sin(a * 3 + z * 5) + .008 * math.sin(a * 5 - z * 9)), z))
    i = lathe([(.24, 1.25), (.215, 1.1), (.205, .64), (.215, .18), (.24, .03)], inn, 40, sharp=180); i.data.flip_normals() if i.data.polygons[0].normal.dot(i.data.polygons[0].center * Vector((1, 1, 0))) > 0 else None
    # 顔（正面 +Y）：ほっぺ・にやりとした口
    eyew = mat('cheek', '#f08a78', .6, dirt=0, var=.05); mo = mat('mouth', '#5a2412', .5, dirt=0, var=0); tooth = mat('tooth', '#ffffff', .25, dirt=0, var=0)
    def on(x, z, d=0): a = x / BR; return (math.sin(a) * (BR + d), math.cos(a) * (BR + d), z)
    f = [ball(.06, eyew, on(s * .27, .60, -.008), scale=None, u=14, v=8) for s in (-1, 1)]
    for q, s in zip(f, (-1, 1)): q.data.transform(Matrix.Translation(on(s * .27, .60, -.004)) @ Matrix.Rotation(-s * .27 / BR, 4, 'Z') @ Matrix.Diagonal((1.15, .28, .72, 1)) @ Matrix.Translation(-Vector(on(s * .27, .60, -.008))))
    mp = [on(-.12, .575, .002), on(-.06, .53, .006), on(.02, .52, .006), on(.1, .55, .006), on(.165, .625, .002)]
    f.append(tube(mp, [.008, .02, .022, .02, .006], mo, 8, 5)); f.append(tube([on(-.05, .537, .016), on(.02, .528, .018), on(.09, .553, .016)], [.004, .012, .004], tooth, 6, 5))
    # まゆ
    for s in (-1, 1): f.append(tube([on(s * .07, .955, .004), on(s * .17, .995, .008), on(s * .28, .97 + (.015 if s > 0 else -.01), .002)], [.014, .024, .008], mat('brow', '#3a1c0c', .6, dirt=0), 8, 4))
    r.append(join('body', [b, i] + f, 1.35))
    # サングラス：ひと続きのバイザー（レンズの光る線は shades_lens）
    fr = mat('shade', '#0b0c12', .12, .5, dirt=.1, var=.02); md = mat('shmetal', '#c9d2e2', .18, 1, dirt=.2)
    def vis(rad, z0, z1, a1, m, th, cut_=0.0):
        n = 28; vs = []; fs = []
        for k in range(n + 1):
            t = k / n * 2 - 1; a = t * a1; zc = (z0 + z1) / 2 + .03 * abs(t); h = (z1 - z0) / 2 * (1 - .45 * abs(t) ** 3) - cut_ * max(0, 1 - abs(t) * 7)
            lo = zc - h + (.05 * max(0, 1 - abs(t) * 6) if cut_ == 0 else 0)
            for q, z in ((rad, lo), (rad + th, lo + .01), (rad + th + .012, zc), (rad + th, zc + h - .008), (rad, zc + h)): vs.append((math.sin(a) * q, math.cos(a) * q, z))
        for k in range(n):
            for j in range(5): j2 = (j + 1) % 5; fs.append((k * 5 + j, k * 5 + j2, k * 5 + 5 + j2, k * 5 + 5 + j))
        fs += [tuple(range(5)), tuple(n * 5 + j for j in range(5))[::-1]]
        o = mk('v', vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return shade(o, 40)
    sh = [vis(.428, .7, .93, 1.02, fr, .045)]
    for s in (-1, 1): sh += [tube([(math.sin(s * a) * .455, math.cos(a) * .455, .835 - .02 * (a - 1)) for a in np.linspace(.98, 1.95, 10)], .022, fr, 8, flat=(.6, 1)), cyl(.03, .02, md, loc=(math.sin(s * 1.02) * .475, math.cos(1.02) * .475, .84), rot=(PI / 2, 0, -s * 1.02), b=.005, seg=12)]
    r.append(join('shades', sh, 1.0))
    ln = vis(.474, .765, .80, .86, mat('lens', '#ffffff', .2, emit='#ffffff', dirt=0, var=0), .012, .0); r.append(join('shades_lens', [ln], .6))
    # ゴミを入れた背負いかご（背中 -Y）
    wv = mat('wicker', '#c08a4a', .7, dirt=.7, dirtc='#3a1e0a', var=.25, bump=.3, bscale=40); st = mat('strap', '#2c2f3e', .7, dirt=.4, bump=.3, bscale=90); bk = mat('bkl', '#e0e6f0', .2, 1)
    k = []
    def bk_r(z): return .25 + .1 * (z / .62)
    for q in range(20):
        a = 2 * PI * q / 20; k.append(tube([(math.cos(a) * bk_r(z) * 1.05, math.sin(a) * bk_r(z) * .78, z) for z in (0, .31, .6)], .017, wv, 5))
    for w in range(11):
        z = .03 + w * .055; k.append(tube([(math.cos(a) * bk_r(z) * 1.05 * (1 + .035 * (1 if (j + w) % 2 else -1)), math.sin(a) * bk_r(z) * .78 * (1 + .035 * (1 if (j + w) % 2 else -1)), z) for j, a in enumerate(np.linspace(0, 2 * PI, 40, endpoint=False))], .024, wv, 5, closed=True))
    k.append(tube([(math.cos(a) * bk_r(.63) * 1.06, math.sin(a) * bk_r(.63) * .8, .63) for a in np.linspace(0, 2 * PI, 32, endpoint=False)], .035, wv, 7, closed=True)); k.append(cyl(.25, .03, wv, loc=(0, 0, .02)))
    k.append(lathe([(0, .52), (.32, .5)], mat('kdark', '#22160c', .9, dirt=0), 20)); k[-1].data.transform(Matrix.Diagonal((1.05, .78, 1, 1)))
    for q, (x, y, z, s_) in enumerate(((-.16, .02, .66, .17), (.14, .07, .67, .17), (.02, -.1, .68, .16), (.02, .1, .77, .13))): k.append(paperball(s_, mat('paper2', '#f1eee4', .92, bump=.35, dirt=.3, dirtc='#6a6458'), q, (x, y, z)))
    k += [cyl(.075, .26, mat('kcan', '#e0303a', .28, .5, dirt=.2), loc=(-.24, -.08, .72), rot=(.5, -.5, 0), b=.015, seg=14), box(.13, .13, .28, mat('kmilk', '#d8ecf6', .6, dirt=.2), (.24, -.07, .72), (.3, .4, .5), .01)]
    for o in k: o.data.transform(Matrix.Translation((0, -.68, .26)) @ Matrix.Rotation(-.06, 4, 'X'))
    for s in (-1, 1): k.append(tube([(s * .2, -.45, 1.0), (s * .28, -.33, 1.13), (s * .385, -.05, 1.17), (s * .36, .27, 1.06), (s * .37, .27, .5), (s * .4, 0, .34), (s * .26, -.4, .36)], .06, st, 8, 5, flat=(.28, 1)) if False else tube([(math.sin(s * a) * .45, math.cos(a) * .45, z) for a, z in ((2.7, 1.06), (2.2, 1.15), (1.6, 1.13), (1.25, 1.0), (1.2, .6), (1.3, .4), (1.8, .33), (2.6, .36))], .045, st, 8, 5, flat=(.3, 1)))
    r.append(join('basket', k, .8))
    # 手（白い手袋）。手首が原点、指先は -Z
    gv = mat('glove', '#fbfaf6', .6, dirt=.45, dirtc='#7a6a5a', var=.04, bump=.1); cf = mat('cuff', '#ff3d6e', .5, dirt=.3)
    def hand(s):
        q = [ball(.1, gv, (0, 0, -.1), scale=None, u=16, v=12)]; q[0].data.transform(Matrix.Translation((0, 0, -.1)) @ Matrix.Diagonal((1.0, .72, 1.05, 1)) @ Matrix.Translation((0, 0, .1)))
        for i, (x, l) in enumerate(((-.062, .1), (0, .12), (.06, .1))): q.append(tube([(x, 0, -.15), (x * 1.2, -.015, -.2), (x * 1.25, .015, -.2 - l * .5)], [.042, .044, .036], gv, 8, 4)); q.append(ball(.036, gv, (x * 1.25, .015, -.2 - l * .5), u=8, v=6))
        q += [tube([(s * .07, .02, -.08), (s * .13, .05, -.12), (s * .13, .06, -.17)], [.04, .042, .036], gv, 8, 4), ball(.036, gv, (s * .13, .06, -.17), u=8, v=6), lathe([(.05, .015), (.085, .02), (.095, -.01), (.085, -.045), (.05, -.05)], cf, 18)]
        return q
    r += [join('hand_l', hand(1), .8), join('hand_r', hand(-1), .8)]
    # スニーカー。足首が原点、つま先は +Y、底は z=-.17
    sw = mat('sole', '#f4f4f0', .55, dirt=.6, dirtc='#5a5248'); up = mat('shoe', '#ff3d6e', .5, dirt=.35, dirtc='#5a0a20', bump=.12, bscale=80, var=.06); dk = mat('shoed', '#1b1d2a', .6, dirt=.3); lc = mat('lace', '#ffffff', .7, dirt=.3)
    def shoe():
        ol = [(math.cos(a) * (.105 + .015 * math.sin(a)), .09 + math.sin(a) * .2) for a in np.linspace(0, 2 * PI, 28, endpoint=False)]
        def slab(z0, z1, k0, k1, m, b_):
            v = [(x * k0, .09 + (y - .09) * k0, z0) for x, y in ol] + [(x * k1, .09 + (y - .09) * k1, z1) for x, y in ol]; n = len(ol)
            o = mk('s', v, [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m); bev(o, b_, 2, 50); return shade(o, 50)
        q = [slab(-.17, -.115, 1.03, 1.08, sw, .014), slab(-.122, -.108, 1.09, 1.09, dk, .004)]
        t = ball(.11, up, (0, .19, -.09), u=18, v=12); t.data.transform(Matrix.Translation((0, .185, -.1)) @ Matrix.Diagonal((.98, .92, .72, 1)) @ Matrix.Translation((0, -.19, .09))); q.append(t)
        tc = ball(.112, sw, (0, .19, -.09), u=18, v=12); tc.data.transform(Matrix.Translation((0, .215, -.108)) @ Matrix.Diagonal((.95, .72, .58, 1)) @ Matrix.Translation((0, -.19, .09))); q.append(tc)
        q += [tube([(0, .12, -.075), (0, .05, -.04), (0, 0, .0), (0, -.005, .055)], [.092, .098, .092, .086], up, 16, 5), ball(.1, up, (0, -.01, -.075), u=16, v=10), tube([(math.cos(a) * .085, math.sin(a) * .085 - .005, .055) for a in np.linspace(0, 2 * PI, 20, endpoint=False)], .016, dk, 6, closed=True)]
        for i in range(3): y = .135 - i * .04; z = -.012 + i * .024; q.append(tube([(-.055, y - .012, z - .02), (0, y, z + .012), (.055, y - .012, z - .02)], .0115, lc, 6, 3))
        for s in (-1, 1): q.append(tube([(s * .092, -.06, -.07), (s * .1, .02, -.04), (s * .1, .1, -.085)], [.016, .02, .006], sw, 6, 4))
        return q
    r += [join('shoe', shoe(), .9)]
    # スケボー：そった板。原点＝板の上の中心、前は +Y
    deckimg = S.panel('deck', 'ちくわ', (20, 16, 34), (255, 214, 72), 768, 220, 'reg', None, stripes=(210, 34, 96), stroke=(255, 60, 120), sw=8)
    def deckf(u, v, dz):
        v = .5 + .5 * math.copysign(1 - (1 - abs(2 * v - 1)) ** 1.7, v - .5); y = (v - .5) * 2.16; t = abs(y); x = (u - .5) * .66; k = max(0, (t - .62) / .46); wv_ = 1 if k < .35 else math.sqrt(max(0, 1 - ((k - .35) / .65) ** 2.4)); x *= max(.02, wv_)
        return (x, y, .045 * (abs(u - .5) * 2) ** 2 * (1 - k * .8) + (.19 * k ** 1.5) + dz)
    grip = mat('grip', '#17181f', .93, dirt=.55, dirtc='#5b564c', bump=1.2, bscale=160, var=.2); ply = mat('ply', '#c78a4e', .55, dirt=.4, tex=lambda T, b: T.mix(T.step(T.math('SINE', T.math('MULTIPLY', T.n('NewGeometry').outputs['Position'] if False else T.noise(1, 0), 1)), 0, 1), b, b)); dm = mat('deckb', img=deckimg, rough=.3, dirt=.4, wear=0)
    top = grid(1, 1, 14, 44, grip, lambda u, v: deckf(u, v, 0)); bot = grid(1, 1, 14, 44, dm, lambda u, v: deckf(u, v, -.05)); bot.data.flip_normals()
    for i, l in enumerate(bot.data.uv_layers['src'].data): l.uv = (1 - l.uv.y if False else l.uv.y, l.uv.x)
    ed = [Vector(deckf(u, v, 0)) for u, v in [(0, j / 44) for j in range(45)] + [(i / 14, 1) for i in range(1, 15)] + [(1, 1 - j / 44) for j in range(1, 45)] + [(1 - i / 14, 0) for i in range(1, 14)]]
    n = len(ed); em = mk('edge', [tuple(p) for p in ed] + [(p.x, p.y, p.z - .05) for p in ed], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], ply); bm = bmesh.new(); bm.from_mesh(em.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(em.data); bm.free(); shade(em, 60)
    if em.data.polygons[10].normal.dot(em.data.polygons[10].center) < 0: em.data.flip_normals()
    bl = mat('bolt', '#d8dee8', .25, 1); al = mat('truck', '#aeb8c6', .3, .95, dirt=.6, wear=.4)
    d = [top, bot, em]
    for y in (-.66, .66):
        for x in (-.07, .07):
            for q in (-.07, .07): d.append(ball(.017, bl, (x, y + q, .006), u=8, v=6))
        f_ = 1 if y > 0 else -1
        d += [box(.2, .26, .03, al, (0, y, -.065), b=.008), prism([(-.07, 0), (.07, 0), (.045, -.09), (-.045, -.09)], .1, al, (0, y, -.075), b=.012), tube([(-.24, y, -.155), (-.1, y, -.15), (0, y - .02 * f_, -.13), (.1, y, -.15), (.24, y, -.155)], [.026, .034, .045, .034, .026], al, 10, 4), cyl(.03, .07, mat('bush', '#ff3d6e', .4), loc=(0, y - .06 * f_, -.1), rot=(.5 * f_, 0, 0), b=.008, seg=12), tube([(-.31, y, -.155), (.31, y, -.155)], .012, bl, 6)]
    r.append(join('deck', d, 1.0))
    wm = mat('wheelw', '#ffffff', .38, dirt=.35, dirtc='#6a6458', var=.03); r.append(join('wheel', [place(lathe([(0, -.045), (.035, -.045), (.04, -.055), (.075, -.055), (.1, -.03), (.1, .03), (.075, .055), (.04, .055), (.035, .045), (0, .045)], wm, 24), (0, 0, 0), (0, PI / 2, 0))] + [cyl(.034, .012, bl, loc=(s * .046, 0, 0), rot=(0, PI / 2, 0), b=.003, seg=14) for s in (-1, 1)], .8))
    # きせかえの小物
    rd = mat('hachi', '#e8242e', .75, dirt=.25, bump=.3, bscale=50); wt = mat('hachiw', '#fff8ea', .75, dirt=.2)
    q = [lathe([(.435, 1.03), (.45, 1.035), (.455, 1.08), (.45, 1.125), (.435, 1.13)], rd, 48, sharp=180), ball(.05, rd, (0, -.465, 1.08)), cyl(.055, .02, wt, loc=(0, .455, 1.08), rot=(PI / 2, 0, 0), seg=20, b=.005)]
    r.append(join('acc_hachi', q, .7))
    pk = mat('sakura', '#ff9cc6', .6, dirt=0, var=.12); q = []
    for (cx, cz, s_) in ((.2, 1.2, 1.0), (.33, 1.08, .7)):
        a0 = cx / BR; ctr = Vector((math.sin(a0) * .44, math.cos(a0) * .44, cz))
        for i in range(5):
            a = i * 2 * PI / 5; pe = ball(.07 * s_, pk, u=12, v=8); pe.data.transform(Matrix.Translation(ctr) @ Matrix.Rotation(-a0, 4, 'Z') @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, .02, .07 * s_)) @ Matrix.Diagonal((.8, .3, 1, 1))); q.append(pe)
        q.append(ball(.03 * s_, mat('kafun', '#ffd23c', .5, dirt=0), ctr + Vector((math.sin(a0), math.cos(a0), 0)) * .04, u=8, v=6))
    r.append(join('acc_flower', q, .6))
    g = mat('crown', '#ffc93a', .15, 1, dirt=.4, dirtc='#7a3c08'); q = []; pts = 7
    vs, fs = [], []; n = pts * 8
    for i in range(n):
        a = 2 * PI * i / n; h = .12 + .17 * (1 - abs(((i % 8) / 8) * 2 - 1)) ** 1.2; f_ = 1 + .14 * h / .29
        for rr in (.36, .325): vs += [(math.cos(a) * rr, math.sin(a) * rr, 1.24), (math.cos(a) * rr * f_, math.sin(a) * rr * f_, 1.24 + h)]
    for i in range(n): j = (i + 1) % n; A, B = i * 4, j * 4; fs += [(A, B, B + 1, A + 1), (A + 3, B + 3, B + 2, A + 2), (A + 1, B + 1, B + 3, A + 3), (A + 2, B + 2, B, A)]
    q.append(shade(mk('cr', vs, fs, g), 40)); q.append(tube([(math.cos(a) * .355, math.sin(a) * .355, 1.26) for a in np.linspace(0, 2 * PI, 36, endpoint=False)], .028, g, 8, closed=True))
    for i in range(pts): a = 2 * PI * (i * 8 + 4) / n; q += [ball(.035, g, (math.cos(a) * .41, math.sin(a) * .41, 1.55), u=10, v=8), ball(.032, mat('jem' + str(i % 3), ['#ff2348', '#28b8ff', '#3ae07a'][i % 3], .05, .2, emit=['#ff1438', '#1890ff', '#18c050'][i % 3], power=.5, dirt=0), (math.cos(a) * .37, math.sin(a) * .37, 1.33), u=10, v=8)]
    r.append(join('acc_crown', q, .7))
    q = []; mt = mat('ant', '#cfd6e6', .2, 1); gl = mat('antg', '#c86bff', .2, emit='#c86bff', power=1.5, dirt=0)
    for s in (-1, 1): q += [cyl(.05, .04, mt, loc=(s * .3, 0, 1.28), b=.01), tube([(s * .3, 0, 1.28), (s * .33, -.02, 1.45), (s * .28, -.06, 1.62)], [.016, .013, .011], mt, 8, 5), ball(.055, gl, (s * .28, -.06, 1.65), u=14, v=10)]
    r.append(join('acc_antenna', q, .5)); return r


def objs():
    r = []; L, Wd, H = 46 / 16, 74 / 30, .95
    wood = mat('plyw', '#c89a62', .6, dirt=.55, dirtc='#3a2412', var=.18, bump=.25, bscale=10, bstretch=(12, .7, 1), streak=.15, wear=.5, wearc='#e8caa0'); woodd = mat('plyd', '#8a6238', .65, dirt=.6, var=.2, bump=.3, bscale=10, bstretch=(1, .6, 10)); st = mat('ost', '#b9c2cf', .28, .95, dirt=.5, wear=.3); yl = mat('oyl', '#ffd21e', .5, emit='#ffc400', power=.35, dirt=.4, wear=.4, wearc='#4a4a4a'); bk = mat('obk', '#17181e', .6, dirt=.3)
    # キッカー：なめらかに反った面
    prof = [(t * L, H * t ** 1.55) for t in np.linspace(0, 1, 15)]
    def kf(u, v): i = v * 14; k = min(13, int(i)); y = prof[k][0] + (prof[k + 1][0] - prof[k][0]) * (i - k); z = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * (i - k); return ((u - .5) * Wd, y, z + .03)
    arrow = Image = None
    im = S.Image.new('RGB', (512, 640), (200, 154, 98)); d = S.ImageDraw.Draw(im)
    for i in range(0, 512, 128): d.line((i, 0, i, 640), fill=(120, 82, 44), width=4)
    for k in range(3): y = 560 - k * 170; d.polygon([(96, y), (256, y - 130), (416, y), (416, y - 64), (256, y - 194), (96, y - 64)], fill=(255, 210, 30))
    d.rectangle((0, 0, 512, 34), fill=(255, 210, 30))
    for i in range(-1, 14): d.polygon([(i * 44, 34), (i * 44 + 22, 34), (i * 44 + 40, 0), (i * 44 + 18, 0)], fill=(24, 24, 28))
    ki = S.save(im, 'kicker'); km = mat('kick', img=ki, rough=.5, dirt=.45, bump=.15, bscale=12, bstretch=(12, 1, 1), streak=.0)
    q = [grid(1, 1, 2, 14, km, kf)]
    for s in (-1, 1): q.append(prism([(0, .0)] + [(y, z + .02) for y, z in prof[1:]] + [(L, 0)], .07, woodd, b=.0)); q[-1].data.transform(Matrix.Translation((s * (Wd / 2 - .035), 0, 0)) @ Matrix.Rotation(PI / 2, 4, 'Z')); q.append(tube([(s * Wd / 2, y, z + .035) for y, z in prof], .028, yl, 6))
    q += [box(Wd - .14, .06, H, woodd, (0, L - .04, H / 2), b=0), tube([(-Wd / 2, L, H + .02), (Wd / 2, L, H + .02)], .045, st, 10), box(Wd, .34, .015, st, (0, .15, .022), (.06, 0, 0), 0)]
    for x in np.linspace(-1.05, 1.05, 6):
        for y in (.24, 1.3, 2.6): q.append(ball(.02, st, (x, y, H * (y / L) ** 1.55 + .034), u=6, v=4))
    r.append(join('kicker', q, .9))
    # レール：丸パイプと三角の足
    L = 230 / 16; q = [tube([(0, -.25, .3), (0, 0, .62), (0, .3, .68), (0, L - .3, .68), (0, L, .62), (0, L + .25, .3)], .075, st, 14, 6)]
    for i in range(6):
        y = .5 + (L - 1) * i / 5; q += [cyl(.04, .62, bk, loc=(0, y, .32), seg=10), tube([(-.32, y, .03), (0, y, .4), (.32, y, .03)], .03, bk, 8), box(.8, .16, .035, bk, (0, y, .02), b=.01), cyl(.085, .1, yl, loc=(0, y, .68), rot=(PI / 2, 0, 0), b=.01, seg=14)]
        for s in (-1, 1): q.append(cyl(.025, .02, st, loc=(s * .33, y, .045), seg=6))
    r.append(join('rail', q, .8))
    # ボックス：コンクリの台＋鉄の角
    W2, L2 = 56 / 30, 7.5; gi = S.panel('graf', 'GOMI!!', (150, 148, 152), (255, 46, 136), 1024, 128, 'reg', None, stroke=(30, 230, 255), sw=7); con = mat('conc', '#a3a19f', .8, dirt=.6, var=.16, bump=.5, bscale=28, streak=.35, wear=.35, wearc='#d6d3cc')
    q = [box(W2 - .06, L2, .56, con, (0, L2 / 2, .28), b=.02)]
    for s in (-1, 1): q += [box(.09, L2 + .02, .09, st, (s * (W2 / 2 - .045), L2 / 2, .565), b=.015), place(grid(1, 1, 1, 1, mat('graf', img=gi, rough=.7, dirt=.6), lambda u, v: ((u - .5) * 5, 0, .27 + (v - .5) * .4)), (s * (W2 / 2 - .024), L2 / 2, 0), (0, 0, s * PI / 2))]
    q += [box(W2, .09, .09, st, (0, .045, .565), b=.015), box(W2, .09, .09, st, (0, L2 - .045, .565), b=.015)]
    wi = S.Image.new('RGB', (512, 64), (255, 210, 30)); d = S.ImageDraw.Draw(wi)
    for i in range(-1, 9): d.polygon([(i * 64, 64), (i * 64 + 32, 64), (i * 64 + 64, 0), (i * 64 + 32, 0)], fill=(24, 24, 28))
    q.append(quad(W2 - .2, .3, mat('warn', img=S.save(wi, 'warn'), rough=.5, dirt=.5), (0, -.004, .28), (0, 0, PI))); r.append(join('box', q, .8))
    # コーン
    og = mat('cone', '#ff5a14', .45, dirt=.5, streak=.25, var=.08, emit=None, wear=.2, wearc='#ffb080'); rf = mat('refl', '#f4f6fa', .25, .1, emit='#ffffff', power=.18, dirt=.45); rb = mat('cbase', '#1d1e24', .8, dirt=.5)
    q = [lathe([(.3, .06), (.275, .1), (.24, .22)], og, 32), lathe([(.24, .22), (.246, .225), (.196, .4), (.19, .4)], rf, 32), lathe([(.19, .4), (.165, .49)], og, 32), lathe([(.165, .49), (.17, .495), (.127, .63), (.122, .63)], rf, 32), lathe([(.122, .63), (.07, .84), (.06, .86), (.045, .86), (.045, .8)], og, 32), box(.72, .72, .07, rb, (0, 0, .035), b=.025, seg=3)]
    r.append(join('cone', q, .9))
    # 自転車（ママチャリ）。進む向き +Y、車輪は別
    fm = mat('frame', '#f4f6fa', .22, .3, dirt=.45, wear=.25, wearc='#8a8f98'); ch = mat('chr', '#c8d0dc', .2, 1, dirt=.45); tr = mat('tire', '#16171b', .85, dirt=.4, bump=.4, bscale=50); sd = mat('sad', '#3a241a', .5, dirt=.3, bump=.1); RR = .36; yb, yf = -.58, .6
    w = [tube([(0, math.cos(a) * RR, math.sin(a) * RR) for a in np.linspace(0, 2 * PI, 32, endpoint=False)], .038, tr, 8, closed=True), tube([(0, math.cos(a) * .315, math.sin(a) * .315) for a in np.linspace(0, 2 * PI, 32, endpoint=False)], .018, ch, 6, closed=True), cyl(.035, .1, ch, rot=(0, PI / 2, 0), b=.008, seg=12)]
    for i in range(16): a = i * PI / 8; w.append(tube([(.03 * (1 if i % 2 else -1), 0, 0), (0, math.cos(a) * .31, math.sin(a) * .31)], .0055, ch, 4, cap=False))
    q = []; T_ = lambda *p, rr=.024, sm=0, m=fm: q.append(tube(p, rr, m, 10, sm))
    head0, head1, bb, seat = (0, .42, .72), (0, .36, .92), (0, -.08, .3), (0, -.24, .82)
    T_(head0, (0, .2, .42), bb, rr=.032, sm=5); T_((0, .38, .82), (0, .14, .56), (0, -.13, .42), rr=.022, sm=5); T_(bb, seat, rr=.027); T_(head0, head1, rr=.034)
    for s in (-1, 1):
        T_((s * .05, yb, RR + .0), (s * .04, -.08, .3), rr=.014); T_((s * .05, yb, RR), (s * .03, -.2, .68), rr=.012); T_((s * .05, .6, RR), (s * .05, .5, .62), (s * .025, .43, .72), rr=.016, sm=4)
        T_((s * .02, .33, 1.0), (s * .2, .36, 1.1), (s * .3, .2, 1.1), (s * .3, .02, 1.05), rr=.013, sm=5, m=ch); T_((s * .3, .1, 1.075), (s * .3, -.02, 1.045), rr=.022, m=sd)
        T_((s * .09, yb - .12, .8), (s * .09, -.22, .78), rr=.01, m=ch); T_((s * .09, yb - .08, .8), (s * .055, yb, RR), rr=.009, m=ch)
        q += [box(.09, .1, .025, tr, (s * .16, -.08 + s * .14, .3 - s * .08), b=.008), tube([(s * .04, -.08, .3), (s * .1, -.08 + s * .14, .3 - s * .08)], .011, ch, 6)]
    T_((0, .36, .9), (0, .33, 1.02), rr=.018, m=ch); T_((0, -.24, .8), (0, -.27, .93), rr=.014, m=ch)
    for y in (yb - .1, -.45, -.3): T_((-.09, y, .8), (.09, y, .8), rr=.008, m=ch)
    for (y0, a0, a1) in ((yb, .5, 3.0), (yf, .35, 2.75)): q.append(tube([(0, y0 + math.cos(a) * .425, RR + math.sin(a) * .425) for a in np.linspace(a0, a1, 14)], .045, fm, 8, flat=(1, .25)))
    sdl = ball(.12, sd, u=16, v=10); sdl.data.transform(Matrix.Translation((0, -.27, .96)) @ Matrix.Diagonal((.85, 1.35, .42, 1))); q += [sdl, cyl(.1, .02, ch, loc=(.05, -.08, .3), rot=(0, PI / 2, 0), seg=20), box(.03, .5, .13, fm, (.07, -.33, .33), b=.02), cyl(.055, .09, ch, loc=(0, .55, .82), rot=(PI / 2, 0, 0), b=.012, seg=14), ball(.045, mat('hl', '#fff6d8', .1, emit='#fff0c0', power=1.6, dirt=0), (0, .6, .82), u=12, v=8), box(.07, .03, .05, mat('tail', '#ff2020', .2, emit='#ff1010', power=1.2, dirt=0), (0, yb - .43, .62), b=.01)]
    # 前かご
    B = lambda u, z: (u[0] * (.15 + .035 * z / .24), .62 + u[1] * (.12 + .025 * z / .24), .9 + z)
    rg = [(-1, -1), (-.33, -1), (.33, -1), (1, -1), (1, -.33), (1, .33), (1, 1), (.33, 1), (-.33, 1), (-1, 1), (-1, .33), (-1, -.33)]
    for z in (0, .08, .16, .24): q.append(tube([B(u, z) for u in rg], .008 if z < .24 else .013, ch, 5, closed=True))
    for u in rg: q.append(tube([B(u, 0), B(u, .24)], .006, ch, 4, cap=False))
    q += [box(.3, .24, .012, ch, (0, .62, .9), b=0), box(.2, .16, .26, mat('kbag', '#d9b27a', .85, dirt=.4), (0, .62, 1.05), (.05, 0, .2), .012), tube([(.05, .62, 1.15), (.07, .66, 1.36)], .024, mat('negi', '#f4f8ea', .5, dirt=0), 8), tube([(.07, .66, 1.36), (.08, .7, 1.5), (.13, .76, 1.6)], [.024, .02, .004], mat('negi2', '#3fa050', .5, dirt=0), 8, 3)]
    # 乗り手：こんにゃん（ねこ耳のこんにゃく）
    kn = mat('konnya', '#8d8e96', .22, 0, var=.12, bump=.4, bscale=30, dirt=.2, tex=lambda T, b: T.mix(T.step(T.noise(55, 2), .62, .68), b, lin('#3c3d44'))); kd = mat('konnyad', '#5e5f68', .3); kw = mat('kw', '#ffffff', .2, dirt=0, var=0); kb = mat('kb', '#15151c', .15, dirt=0, var=0); pk = mat('kpk', '#f29aa8', .5, dirt=0)
    q2 = [box(.62, .34, .52, kn, (0, -.2, 1.26), (.12, 0, 0), .07, 4)]
    for s in (-1, 1):
        e = lathe([(.12, 0), (.1, .08), (0, .24)], kn, 4, sharp=50); q2.append(place(e, (s * .2, -.23, 1.5), (0, s * .12, PI / 4), (1, .7, 1))); q2.append(place(lathe([(.07, 0), (0, .15)], pk, 4), (s * .2, -.2, 1.51), (0, s * .12, PI / 4), (1, .7, 1)))
        q2 += [ball(.062, kw, (s * .15, -.035, 1.33), scale=(1, .5, 1.1), u=14, v=10) if False else place(ball(.062, kw, u=14, v=10), (s * .15, -.03, 1.33), (0, 0, 0), (1, .45, 1.1)), place(ball(.036, kb, u=10, v=8), (s * .14, -.002, 1.33), (0, 0, 0), (1, .4, 1.2)), tube([(s * .3, -.14, 1.2), (s * .36, .0, 1.15), (s * .3, .06, 1.1)], [.05, .045, .05], kn, 8, 5), tube([(s * .15, -.24, 1.03), (s * .17, .05, .8), (s * .16, -.08 + s * .14, .38 - s * .08)], [.07, .06, .05], kn, 8, 5), box(.11, .18, .07, kd, (s * .16, -.05 + s * .14, .35 - s * .08), b=.03), tube([(s * .22, -.02, 1.24), (s * .34, .0, 1.26)], .006, kb, 4), tube([(s * .22, -.02, 1.21), (s * .34, .0, 1.19)], .006, kb, 4)]
    q2 += [tube([(-.05, -.01, 1.225), (-.02, .0, 1.205), (0, .0, 1.22), (.02, .0, 1.205), (.05, -.01, 1.225)], .008, kb, 6), tube([(0, -.37, 1.12), (0, -.55, 1.15), (.05, -.66, 1.32), (.0, -.7, 1.45)], [.045, .042, .036, .02], kn, 8, 6), lathe([(.24, 0), (.25, .03), (.24, .12), (.17, .2), (0, .24)], mat('met', '#ff8a1e', .15, .1, dirt=.2), 24)]
    q2[-1].data.transform(Matrix.Translation((0, -.22, 1.52)) @ Matrix.Diagonal((.8, .62, .6, 1)))
    r += [join('bike', q, 1.2), join('bike_wheel', w, .9), join('bike_rider', q2, 1.0)]; return r


obs = {'hero': hero, 'objs': objs}[which]()
if prev:
    D = {o.name: o for o in obs}
    if which == 'hero':
        back = 'back' in prev; D['deck'].location.z = .27
        for i, (x, y) in enumerate(((-.27, -.66), (.27, -.66), (-.27, .66), (.27, .66))): w = dup(D['wheel']) if i else D['wheel']; w.location = (x, y, .115)
        for n in ('body', 'shades', 'shades_lens', 'basket', 'acc_hachi', 'acc_flower'): D[n].location.z = .72
        D['acc_crown'].location = (1.6, 0, -.2); D['acc_antenna'].location = (1.6, 0, -.9)
        D['hand_l'].location = (-.75, .1, 1.15); D['hand_r'].location = (.75, .1, 1.15); s2 = dup(D['shoe']); D['shoe'].location = (-.17, .3, .46); s2.location = (.17, -.35, .46)
        preview(obs, prev, cam=(2.2, -4.6, 2.9) if back else (1.6, 4.8, 1.9), at=(.2, 0, .95), lens=52, size=(760, 760), samples=24)
    else:
        D['bike_wheel'].location = (0, -.58, .36); w = dup(D['bike_wheel']); w.location = (0, 0, 0); w.data.transform(Matrix.Translation((0, .6, .36))); w.location = (0, 0, 0)
        for n in ('bike', 'bike_rider', 'bike_wheel'): D[n].rotation_euler.z = 0
        for o in (D['kicker'],): o.location = (-3.4, 0, 0)
        D['rail'].location = (-5.6, -1, 0); D['box'].location = (4.2, -.6, 0); D['cone'].location = (1.6, 0, 0)
        preview(obs, prev, cam=(2.6, -7.5, 4.6) if 'back' in prev else (-3, 7.5, 3.0), at=(-.4, .6, .5), lens=42, size=(1200, 700), samples=24)
else: bake_export(obs, out, 2048, orm=1024, nrm=1024, emi=1024 if which == 'hero' else 512, samples=8)

"""島（地面・灯台・家・岩・桟橋・暮らしの小物）を作って island.glb を書き出す。
使い方：node level.cjs > /tmp/level.json; python island.py /tmp/level.json ../../assets/models/island.glb
足場（cols）の上の面は、当たり判定と同じ高さで平らにする。横の張り出しは 0.15m まで。"""
import sys
from lib import *
from mathutils import geometry
import props

L = json.load(open(sys.argv[1])); LAND = Land(L); CO = {c['n']: c for c in L['cols'] if c['n']}
W1, W2, W3 = '#e2b384', '#c98f5f', '#a8734b'            # 木：明・中・暗
CREAM, WHITE, STONE, STONED = '#fff3d8', '#fffaf0', '#cdc7d2', '#b2abbe'
RED, BLUE, PINK, YEL, GREEN, NAVY, IRON = '#e5786c', '#7fb0e0', '#f0a0b4', '#ffd877', '#6fc387', '#56749f', '#4d4a63'
GRASS = ['#8fd485', '#9adc8c', '#a6e296', '#86cc80']; MOSS = '#8ccf7e'
R = random.Random(77)

def wood(k=.0): return lite(R.choice([W1, '#dba878', '#e8bd90', '#d6a070']), k)

# ================= 地面 =================
def terrain():
    g = G(1); g.jit = .018; pts = []; r = random.Random(3); cell = {}
    def ok(x, y, d):
        k = (int(x // .4), int(y // .4)); n = int(d / .4) + 1
        for i in range(k[0] - n, k[0] + n + 1):
            for j in range(k[1] - n, k[1] + n + 1):
                for q in cell.get((i, j), ()):
                    if (q[0] - x) ** 2 + (q[1] - y) ** 2 < d * d: return False
        return True
    def add(x, y): pts.append((x, y)); cell.setdefault((int(x // .4), int(y // .4)), []).append((x, y))
    boxes = [c for c in L['cols'] if c['y0'] < .3 and c['y1'] > .1]
    for i in range(72): a = TAU * i / 72; add(math.cos(a) * 33, math.sin(a) * 33)
    for _ in range(150000):                                       # 細かさ：道ぞい・物のきわ・波うちぎわは細かく、ほかは大きい三角
        a = r.uniform(0, TAU); q = 32 * math.sqrt(r.random()); x, y = math.cos(a) * q, math.sin(a) * q; d = LAND.inland(x, y); p = LAND.pathD(x, y)
        s = .82
        if .22 < p < .85: s = .27
        elif p < 1.2: s = .38
        elif d > 5.5: s = 2.0
        elif d > -.9: s = .62
        else:
            m = min([max(c['x0'] - x, x - c['x1'], c['z0'] - y, y - c['z1']) for c in boxes] or [9])
            if m < .7: s = .42
        if ok(x, y, s): add(x, y)
    V, E, F, *_ = geometry.delaunay_2d_cdt([Vector(p) for p in pts], [], [], 0, 1e-5)
    def z(x, y):
        h = LAND.H(x, y); d = LAND.inland(x, y); p = LAND.pathD(x, y)
        h += .035 * noise.noise(Vector((x * .5, y * .5, 0))) if d < 0 else 0
        if p < .7 and d < .5: h -= .035 * (1 - p / .7)
        return h - .004
    P3 = [Vector((v.x, v.y, z(v.x, v.y))) for v in V]
    for f in F:
        p = [P3[i] for i in f]; c = sum(p, Vector()) / 3; x, y = c.x, c.y; d = LAND.inland(x, y); pd = LAND.pathD(x, y); n = noise.noise(Vector((x * .22, y * .22, 3))); n2 = noise.noise(Vector((x * .9, y * .9, 9)))
        e = .12 * n2
        if d > 3.0 + e: col = mix('#e9d3a0', '#b8c8a4', min(1, (d - 3) / 3.5))         # ぬれた砂 → 海の底
        elif d > .15 + e * 2: col = mix('#fbecc4', '#f4dfad', min(1, max(0, d / 3)) + n2 * .2)
        elif d > -.35 + e * 2: col = mix('#d9dc9c', '#c6db92', .5 + n2)
        elif pd < .50 + e: col = mix('#e6cb9b', '#d6b684', .5 + n2 * 1.2)
        elif pd < .66 + e: col = mix('#c3cf8a', '#b3c97f', .5 + n2)
        else:
            t = max(0, min(1, .5 + n * 1.3 + n2 * .35)); col = mix('#7fcb7c', '#b0e593', t)
            if n2 > .38: col = mix(col, '#d3ea9a', .5)
        if len(p) == 3 and (p[1] - p[0]).cross(p[2] - p[0]).z < 0: p = p[::-1]
        g.face(p, col)
    nt0 = len(g.P)
    # 道の飛び石と、道のふちの小石
    for P in L['paths'][:2] + L['paths'][3:]:
        for (ax, ay), (bx, by) in zip(P, P[1:]):
            n = int(math.hypot(bx - ax, by - ay) / .62)
            for i in range(n):
                t = (i + .5) / n; x, y = ax + (bx - ax) * t + r.uniform(-.13, .13), ay + (by - ay) * t + r.uniform(-.13, .13)
                if LAND.inland(x, y) < -.2 and r.random() < .8: g.rock(x, y, LAND.H(x, y) - .085, r.uniform(.34, .5), r.uniform(.3, .42), .10, '#cfc6cf', n=16, flat=.8, top=lite('#ddd5da', r.uniform(-.06, .1)))
    g.noocc = nt0
    return g

# ================= 建物の部品（壁ぎわを y=0、外を -y とする）=================
def window(g, x, z, w, h, frame=WHITE, shutter=None, box=None):
    g.box(x, -.02, z, w, .05, h, '#8fc4e4', jit=0)
    for i, (a, b) in enumerate(((.12, .30), (.38, .46))):        # ガラスに映る空
        f = lambda t, u: (x - w / 2 + w * t, -.05, z + h * u); g.face([f(a, .06), f(b, .06), f(min(1, b + .42), .94), f(min(1, a + .42), .94)], '#d9f1fb', 0)
    for s in (-1, 1): g.box(x + s * w / 2, -.045, z - .04, .07, .09, h + .08, frame, .012)
    g.box(x, -.045, z + h, w + .16, .11, .08, frame, .015); g.box(x, -.07, z - .08, w + .22, .17, .07, frame, .015)
    g.box(x, -.05, z, .035, .05, h, frame); g.box(x, -.05, z + h * .52, w, .05, .035, frame)
    if shutter:
        for s in (-1, 1):
            sx = x + s * (w / 2 + .045 + .13); g.box(sx, -.035, z - .02, .24, .05, h + .04, shutter, .012)
            for k in range(5): g.box(sx, -.062, z + .05 + k * (h - .06) / 5, .17, .025, .045, lite(shutter, .22), 0, rx=-.35)
    if box:
        g.box(x, -.17, z - .27, w + .14, .20, .17, W2, .015); g.box(x, -.275, z - .20, w + .16, .02, .04, W1)
        for k in range(7):
            q = x - w / 2 + w * k / 6; g.leaves(q, -.17, z - .06, .08, .08, .07, 9, .09, props.LEAF[1:4], sway=.1); c = box[k % len(box)]
            g.push(q + R.uniform(-.03, .03), -.21, z + .01 + R.uniform(0, .04)); g.lathe([(0, 0), (.036, .02), (.024, .05), (0, .055)], 5, c); g.pop()

def door(g, x, w, h, c, arch=False):
    for s in (-1, 1): g.box(x + s * (w / 2 + .05), -.05, 0, .10, .13, h + .02, W3, .015)
    n = 5
    for k in range(n): g.box(x - w / 2 + w * (k + .5) / n, -.03, 0, w / n - .008, .06, h, lite(c, R.uniform(-.08, .1)), .006)
    for z in (.22, h - .3): g.box(x, -.065, z, w - .04, .03, .10, lite(c, -.22), .008); g.box(x - w / 2 + .10, -.085, z + .025, .2, .015, .05, IRON)
    g.box(x, -.06, h, w + .28, .17, .12, W3, .02)
    g.push(x + w * .33, -.09, h * .47); g.lathe([(0, -.035), (.035, 0), (0, .035)], 6, YEL); g.pop()
    # 猫の出入り口
    g.box(x, -.075, .10, .24, .02, .27, lite(c, -.35)); g.box(x, -.088, .12, .19, .012, .22, lite(c, .35)); g.face([(x - .03, -.096, .22), (x + .03, -.096, .22), (x, -.096, .17)], PINK)
    g.box(x, -.28, -.02, w + .3, .44, .10, STONE, .02, wob=.01)
    g.box(x, -.62, -.04, w + .1, .30, .07, STONED, .02, wob=.01)

def lantern(g, x, y, z, s=1):
    g.push(x, y, z, s=s); g.lathe([(.05, 0), (.075, .02), (.075, .04)], 6, IRON); g.lathe([(.058, .04), (.066, .17)], 6, lambda i, j: '#fff0b0' if j % 2 else '#ffe08a', jit=0)
    for k in range(6): a = TAU * k / 6; g.beam((math.cos(a) * .06, math.sin(a) * .06, .04), (math.cos(a) * .068, math.sin(a) * .068, .17), .012, .012, IRON, 0)
    g.lathe([(.095, .165), (.05, .22), (.018, .235), (.018, .26), (0, .275)], 6, IRON); g.pop()

def bricks(g, w, h, z0, c, rows=2, y=0.0, door=None):
    """壁の下の石づみ（正面だけ）"""
    for i in range(rows):
        x = -w / 2; hh = h / rows
        while x < w / 2 - .05:
            q = min(R.uniform(.22, .42), w / 2 - x); 
            if w / 2 - x - q < .12: q = w / 2 - x
            if not door or x + q < door[0] or x > door[1]: g.box(x + q / 2, y, z0 + i * hh, q - .02, .10, hh - .018, lite(c, R.uniform(-.13, .12)), .018, wob=.006)
            x += q

def cottage(name, wall, roof, front, style):
    """低い屋根の家：石づみの土台・しっくいの壁と木の骨組み・窓・戸・瓦を並べた平らな屋根（上の面は当たり判定と同じ高さ）"""
    c = CO[name]; g = G(hash_(name)); w, d, top = c['x1'] - c['x0'], c['z1'] - c['z0'], c['y1']; cx, cy = (c['x0'] + c['x1']) / 2, (c['z0'] + c['z1']) / 2
    iw, idp = w - .46, d - .46; wh = top - .34
    g.push(cx, cy, 0)
    g.box(0, 0, -.1, iw, idp, wh + .1, wall)
    for k, (rz, ln, off) in enumerate(((0, iw, idp / 2), (math.pi / 2, idp, iw / 2), (math.pi, iw, idp / 2), (-math.pi / 2, idp, iw / 2))):
        g.push(0, 0, 0, rz=rz); g.push(0, -off, 0)                       # 壁 1 枚ずつ
        bricks(g, ln + .08, .36, 0, STONE, 2, -.02, style['door'] if k == 0 else None)
        for s in (-1, 1): g.box(s * (ln / 2 - .02), -.02, .3, .15, .12, wh - .3, wood(-.12), .015)
        g.box(0, -.025, .34, ln, .09, .09, wood(-.15), .012); g.box(0, -.025, wh - .10, ln, .10, .11, wood(-.15), .012)
        for i in range(7):                                                # しっくいがはがれて見える所
            x, z = R.uniform(-ln / 2 + .3, ln / 2 - .3), R.uniform(.5, wh - .2); q = R.uniform(.05, .13); g.box(x, .0, z, q * 1.6, .02, q, lite(wall, R.choice([-.07, -.04, .5])), 0, wob=.015)
        if k == 0: front(g, ln, wh)
        elif style.get('tall') and k in (1, 3): 
            window(g, 0, 1.95, .62, .62, shutter=style['shutter'], box=[RED, YEL, WHITE]); g.beam((-ln / 2 + .1, -.03, 1.45), (ln / 2 - .1, -.03, 1.45), .08, .07, wood(-.15)); 
            for s in (-1, 1): g.beam((s * (ln / 2 - .1), -.03, .5), (s * .35, -.03, 1.42), .07, .06, wood(-.12))
        elif k in (1, 3): window(g, .15 if k == 1 else -.15, .78, .6, .52, shutter=style['shutter'], box=None)
        else:
            for s in (-1, 1): g.beam((s * (ln / 2 - .1), -.03, .45), (s * .12, -.03, wh - .1), .07, .06, wood(-.12))
        g.pop(); g.pop()
    # のき：垂木・軒の板・瓦
    n = 9
    for s in (-1, 1):
        for i in range(n): x = -w / 2 + .14 + (w - .28) * i / (n - 1); g.box(x, s * (d / 2 - .10), top - .36, .07, .36, .09, W3, .008)
        m = 8
        for i in range(m): y = -d / 2 + .14 + (d - .28) * i / (m - 1); g.box(s * (w / 2 - .10), y, top - .36, .36, .07, .09, W3, .008)
    g.box(0, 0, top - .27, w - .02, d - .02, .16, lite(roof, -.25), .0, skip_bottom=False)
    rows, nn = 9, int(w / .30); rd = d / rows
    for i in range(rows):                                                 # 上の面は平らにそろえ、すきまと色むらで瓦に見せる
        off = .5 * (i % 2)
        for k in range(nn + 1):
            a = -w / 2 + w * (k - off) / nn; b = a + w / nn; a, b = max(a, -w / 2), min(b, w / 2)
            if b - a < .05: continue
            q = R.uniform(-.13, .13); g.box((a + b) / 2, -d / 2 + rd * (i + .5), top - .115, b - a - .018, rd - .022, .115 - (.0 if R.random() < .8 else .012), lite(roof, q), .02, edge=.22)
    for s in (-1, 1):                                                     # たれ下がる軒先の瓦
        for k in range(nn): 
            x = -w / 2 + w * (k + .5) / nn; e = s * (d / 2 + .035); c1 = lite(roof, R.uniform(-.12, .1))
            g.face([(x - .13, e - s * .03, top - .03), (x + .13, e - s * .03, top - .03), (x + .11, e + s * .06, top - .22), (x, e + s * .07, top - .27), (x - .11, e + s * .06, top - .22)][::s], c1)
        mm = int(d / .3)
        for k in range(mm):
            y = -d / 2 + d * (k + .5) / mm; e = s * (w / 2 + .035); c1 = lite(roof, R.uniform(-.12, .1))
            g.face([(e - s * .03, y - .13, top - .03), (e - s * .03, y + .13, top - .03), (e + s * .06, y + .11, top - .22), (e + s * .07, y, top - .27), (e + s * .06, y - .11, top - .22)][::-s], c1)
    g.pop(); return g
def hash_(s): return sum(ord(c) * (i + 3) for i, c in enumerate(s))

def awning(g, x, z, w, c):
    n = 7
    for i in range(n):
        a, b = x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n; cc = c if i % 2 == 0 else WHITE
        g.face([(a, -.02, z), (a, -.62, z - .22), (b, -.62, z - .22), (b, -.02, z)][::-1], cc); g.face([(a, -.62, z - .22), (a + .01, -.63, z - .31), ((a + b) / 2, -.635, z - .345), (b - .01, -.63, z - .31), (b, -.62, z - .22)], cc)
    for s in (-1, 1): g.beam((x + s * w / 2 * .96, -.02, z - .45), (x + s * w / 2 * .96, -.60, z - .23), .03, .03, W3, 0)

def houses():
    out = G(2)
    def f_shed(g, w, h):
        door(g, -.62, .78, 1.32, '#8d6048'); window(g, .72, .82, .62, .5, shutter=GREEN, box=[PINK, WHITE, YEL]); lantern(g, -.02, -.16, 1.2); g.beam((-.02, 0, 1.5), (-.02, -.2, 1.48), .025, .025, IRON, 0)
        g.push(-.62, -.05, 1.50); g.box(0, 0, 0, .52, .04, .2, W1, .012); fish(g, 0, -.03, .10, .17, NAVY); g.pop()
    def f_h2(g, w, h):
        door(g, -.8, .86, 1.5, '#5f86b4'); window(g, .72, .9, .74, .66, shutter='#5f86b4', box=[RED, WHITE, YEL]); awning(g, .72, 2.05, 1.35, BLUE)
        window(g, -.8, 2.12, .56, .56, shutter='#5f86b4', box=[PINK, YEL]); window(g, .72, 2.3, .56, .5, shutter='#5f86b4', box=None); lantern(g, -.16, -.18, 1.38)
    def f_hut(g, w, h):
        door(g, -.5, .76, 1.25, '#c2707e'); window(g, .72, .74, .6, .52, shutter=PINK, box=[WHITE, YEL, PINK]); lantern(g, .1, -.16, 1.18)
        for k in range(5): net_float(g, 1.18, -.14, .62 + k * .17, k)                              # 浮き玉のかざり
    out.merge(cottage('shed', CREAM, RED, f_shed, {'shutter': GREEN, 'door': (-1.08, -.16)})); out.merge(cottage('H2', '#fff3da', BLUE, f_h2, {'shutter': '#5f86b4', 'tall': 1, 'door': (-1.30, -.30)})); out.merge(cottage('hut', '#fdeadd', PINK, f_hut, {'shutter': PINK, 'door': (-.95, -.05)}))
    # 家のわきの、つた
    for (x, y, rz, h) in ((-14.42, 1.35, -.2, 2.6), (4.62, -2.42, 0, 1.5), (5.42, 14.12, 0, 1.5)):
        for i in range(int(h * 16)): z = R.uniform(.05, h); q = .30 * (1 - z / h * .55); out.leaves(x + R.uniform(-q, q), y + R.uniform(-.05, .02), z, .07, .06, .07, 3, .12, props.LEAF[0:4], sway=.12)
    return out

def fish(g, x, y, z, s, c):
    """看板などの魚のしるし（正面 -y）"""
    P = lambda a, b: (x + a * s, y, z + b * s); g.face([P(-1, 0), P(-.4, -.42), P(.35, -.32), P(.62, 0), P(.35, .32), P(-.4, .42)], c, 0); g.face([P(.55, 0), P(1.05, -.4), P(.92, 0), P(1.05, .4)], c, 0)
    g.face([(x - .55 * s - .1 * s, y - .004, z + .04 * s), (x - .55 * s, y - .004, z - .06 * s), (x - .45 * s, y - .004, z + .04 * s), (x - .55 * s, y - .004, z + .14 * s)], WHITE, 0)
def net_float(g, x, y, z, k): g.push(x, y, z); g.lathe([(0, -.07), (.055, -.045), (.075, 0), (.055, .045), (0, .07)], 7, (RED, '#8fd0d4', YEL)[k % 3]); g.pop()

# ================= 灯台 =================
def lighthouse():
    g = G(4); x, y = L_X, L_Y = 0, 4; g.push(x, y, 0); N = 20; g.jit = .02
    rad = lambda z: 1.40 - .40 * min(1, z / 8.2)
    # 石の土台
    for i in range(3):
        q = 1.62 - i * .07; m = 15
        for j in [j for j in range(m) if abs(math.atan2(math.sin(TAU * (j + .5 * (i % 2)) / m + math.pi / 2), math.cos(TAU * (j + .5 * (i % 2)) / m + math.pi / 2))) > .42]: a = TAU * (j + .5 * (i % 2)) / m; g.box(math.cos(a) * (q - .12), math.sin(a) * (q - .12), i * .2 - .02, .24, TAU * q / m - .025, .19, lite(STONE, R.uniform(-.15, .1)), .025, rz=a, wob=.008)
    prof = []; z = 0
    while z < 8.01: prof.append((rad(z), z)); z += .4
    prof.append((rad(8.2), 8.2))
    def tc(i, j):
        z = (i + .5) * .4; c = [RED, '#fffaf0'][int(z / 2.05) % 2]; return lite(c, (-.05 if (i * 7 + j * 5) % 6 == 0 else .03 if (i * 3 + j) % 5 == 0 else 0))
    g.lathe(prof, N, tc)
    for z in (2.05, 4.1, 6.15): g.lathe([(rad(z) + .005, z - .06), (rad(z) + .055, z - .045), (rad(z) + .055, z + .045), (rad(z) + .005, z + .06)], N, '#f3e4c8')
    # 戸口（南）と階段・ひさし
    g.push(0, -1.33, 0); g.box(0, .1, 0, 1.12, .32, 1.55, '#efe2c9', .03); g.push(0, -.10, .1); door(g, 0, .74, 1.24, '#5f86b4'); g.pop()
    for s in (-1, 1): g.box(s * .50, -.10, 0, .13, .12, 1.5, STONE, .02)
    g.face([(-.72, -.30, 1.56), (.72, -.30, 1.56), (0, -.30, 1.98)], '#efe2c9'); 
    for s in (-1, 1): g.beam((s * .82, -.12, 1.50), (0, -.12, 2.04), .42, .07, RED, .015)
    g.push(0, -.31, 1.70); fish(g, 0, 0, 0, .15, NAVY); g.pop(); lantern(g, .72, -.10, 1.15, 1.1); g.pop()
    # 窓（らせんにのぼる）
    for (a, z) in ((-math.pi / 2, 3.0), (-math.pi / 2, 5.0), (math.pi, 2.4), (math.pi, 4.7), (0, 3.6), (math.pi / 2, 3.2), (math.pi / 2, 5.6)):
        q = rad(z + .3); g.push(math.cos(a) * (q - .03), math.sin(a) * (q - .03), z, rz=a + math.pi / 2); window(g, 0, 0, .40, .62); g.box(0, -.07, .70, .56, .16, .06, '#f3e4c8', .012); g.pop()
    # 回廊：持ち送り・板ばり・手すり
    g.lathe([(1.02, 7.35), (1.10, 7.7), (1.35, 7.95), (1.75, 8.12), (2.38, 8.2)], N, lambda i, j: lite('#f3e4c8', (-.04, .03)[j % 2]))
    for i in range(10): a = TAU * i / 10; g.push(0, 0, 0, rz=a); g.beam((1.0, 0, 7.45), (2.2, 0, 8.14), .10, .12, W2, .015); g.pop()
    g.lathe([(2.38, 8.16), (2.47, 8.2), (2.47, 8.40), (2.42, 8.43)], N, lambda i, j: lite(W2, (-.05, .08)[(i + j) % 2]))
    g.lathe([(2.42, 8.42), (2.2, 8.42)], N, W3)
    m = 26
    for j in range(m):                                                      # 放射に並んだ床板（上の面 8.5）
        a = TAU * j / m; b = TAU * (j + 1) / m; e = .012; c = wood(R.uniform(-.06, .08)); P = lambda t, q, z: (math.cos(t) * q, math.sin(t) * q, z)
        g.face([P(a + e, .8, 8.5), P(a + e * .5, 2.44, 8.5), P(b - e * .5, 2.44, 8.5), P(b - e, .8, 8.5)], c, .05); g.face([P(a + e * .5, 2.44, 8.40), P(b - e * .5, 2.44, 8.40), P(b - e * .5, 2.44, 8.5), P(a + e * .5, 2.44, 8.5)], lite(c, -.1))
    gap = [math.atan2(7.4 - 4, -.6)]                                         # LE4 から跳び移る所は、手すりをあけておく
    m = 18; P = lambda t, z, q=2.30: (math.cos(t) * q, math.sin(t) * q, z)
    for j in range(m):
        a, b = TAU * j / m, TAU * (j + 1) / m; op = lambda t: abs(math.atan2(math.sin(t - gap[0]), math.cos(t - gap[0]))) < .50
        if not op(a): g.beam(P(a, 8.5), P(a, 8.98), .055, .055, WHITE, .01); g.push(*P(a, 8.98)); g.lathe([(0, -.0), (.045, .03), (0, .075)], 6, YEL); g.pop()
        if not op(a) and not op(b):
            for z, q in ((8.94, .05), (8.74, .032)): g.beam(P(a, z), P(b, z), q, q, WHITE, 0)
    # 灯りの部屋：台・ガラス・レンズ・平らな屋根（上の面 9.3）
    g.lathe([(.92, 8.5), (.92, 8.62), (.84, 8.65)], 10, RED); g.lathe([(.80, 8.64), (.80, 9.08)], 10, lambda i, j: '#bfe6f5' if j % 2 else '#d6f1fa', jit=0)
    for k in range(10): a = TAU * k / 10; g.beam(P(a, 8.62, .81), P(a, 9.10, .81), .045, .045, IRON, 0)
    g.lathe([(.0, 8.66), (.26, 8.68), (.32, 8.82), (.32, 8.92), (.26, 9.04), (0, 9.06)], 8, lambda i, j: '#fff3b8' if (i + j) % 2 else '#ffe27a', jit=0)
    g.lathe([(.80, 9.05), (1.12, 9.05), (1.18, 9.12), (1.16, 9.22), (1.06, 9.3)], 12, lambda i, j: lite(IRON, (.0, .10)[j % 2])); g.lathe([(1.06, 9.3), (.55, 9.3), (.0, 9.3)], 12, lambda i, j: lite('#625e7d', (.0, .08)[(i + j) % 2]))
    # 風見：ねこ
    g.push(.62, .62, 9.3); g.tube([(0, 0, 0), (0, 0, .95)], [.03, .02], 6, IRON); g.lathe([(.07, 0), (.05, .06), (.03, .08)], 6, IRON); g.push(0, 0, .55); g.lathe([(0, -.05), (.05, 0), (0, .05)], 6, YEL); g.pop()
    for a, q in ((0, .2), (math.pi / 2, .2)): g.beam((-math.cos(a) * q, -math.sin(a) * q, .68), (math.cos(a) * q, math.sin(a) * q, .68), .018, .018, IRON, 0)
    g.push(0, 0, .95, rz=.6); cat = [(-.26, .02), (-.18, .02), (-.17, .10), (.02, .10), (.05, .02), (.11, .02), (.12, .16), (.20, .19), (.21, .27), (.17, .35), (.14, .30), (.09, .30), (.06, .35), (.03, .25), (-.14, .24), (-.22, .30), (-.30, .42), (-.35, .41), (-.27, .24), (-.26, .16)]
    tris = geometry.tessellate_polygon([[Vector((a, b, 0)) for a, b in cat]])
    for t in tris:
        for s in (-.012, .012): g.face([(cat[i][0], s, cat[i][1]) for i in t], '#ffcf5c', 0)
    g.pop(); g.pop()
    # 足もとの花だん
    for i in range(22):
        a = TAU * i / 22
        if abs(math.atan2(math.sin(a + math.pi / 2), math.cos(a + math.pi / 2))) < .55: continue
        g.leaves(math.cos(a) * 1.80, math.sin(a) * 1.80, .05, .19, .19, .17, 12, .15, props.LEAF[1:5], sway=.15)
        if i % 2: g.push(math.cos(a) * 1.84, math.sin(a) * 1.84, .22); g.lathe([(0, 0), (.05, .025), (.03, .06), (0, .06)], 6, (PINK, YEL, WHITE)[i % 3]); g.pop()
    g.pop(); return g

def ledges():
    """灯台のまわりの木の棚：板・枠・ほおづえ・柱（石の台つき）・ロープ・植木や布"""
    g = G(5)
    for k, n in enumerate(('LE1', 'LE2', 'LE3', 'LE4')):
        c = CO[n]; x, y, t = (c['x0'] + c['x1']) / 2, (c['z0'] + c['z1']) / 2, c['y1']; g.push(x, y, 0); m = 6
        for i in range(m): g.box(-.8 + 1.6 * (i + .5) / m, R.uniform(-.015, .015), t - .09, 1.6 / m - .02, 1.6 + R.uniform(-.03, .03), .09, wood(), .014)
        for s in (-1, 1): g.box(0, s * .66, t - .22, 1.62, .11, .13, W3, .015); g.box(s * .70, 0, t - .20, .10, 1.34, .11, W3, .015)
        g.tube([(0, 0, -.1), (0, 0, t - .2)], .105, 8, lambda i, j: lite(W2, (j % 3 - 1) * .08)); g.rock(0, 0, -.06, .62, .62, .34, STONE, n=18, seed=k)
        for a in range(4): q = TAU * a / 4 + math.pi / 4; g.beam((math.cos(q) * .08, math.sin(q) * .08, t - 1.0), (math.cos(q) * .82, math.sin(q) * .82, t - .21), .075, .075, W2, .012)
        for z in (t - 1.05, t - 1.0, t - .95): g.push(0, 0, z); g.lathe([(.105, -.022), (.135, 0), (.105, .022)], 8, '#f0dcae'); g.pop()
        z = .9
        while z < t - 1.3: g.beam((-.24, 0, z), (.24, 0, z), .045, .045, W1, .01); z += .42
        g.push(.0, -.835, t - .30); fish(g, 0, 0, 0, .10, (RED, BLUE, YEL, PINK)[k]); g.pop(); g.pop()
    return g

# ================= 木箱・樽 =================
def crate(g, x, y, s, top, k):
    g.push(x, y, 0); i_ = s - .10; g.box(0, 0, .01, i_, i_, top - .05, lite(W2, -.12))
    for q in range(4):
        g.push(0, 0, 0, rz=q * math.pi / 2); n = 3 if top < 1 else 6; h = (top - .06) / n
        for i in range(n): g.box(0, -i_ / 2 - .002, .02 + i * h, i_ - .06, .035, h - .014, wood(-.03), .008)
        e = s / 2 - .035; g.box(0, -e, .0, s, .055, .11, W2, .014); g.box(0, -e, top - .13, s, .055, .11, W2, .014)
        for sd in (-1, 1): g.box(sd * (s / 2 - .055), -e, .11, .10, .055, top - .24, W2, .014)
        g.beam((-s / 2 + .1, -e + .005, .14), (s / 2 - .1, -e + .005, top - .16), .085, .03, W1, .008)
        for a in (-1, 1):
            for z in (.055, top - .075): g.box(a * (s / 2 - .055), -e - .03, z - .012, .026, .012, .026, IRON)
        g.pop()
    n = 5
    for i in range(n): g.box(-s / 2 + s * (i + .5) / n, 0, top - .035, s / n - .014, s - .01, .035, wood(.05), .008)
    g.pop()
def barrel(g, h=.8):
    n = 12; P = [(.24, 0), (.285, .2), (.30, .4), (.285, .6), (.24, .8)]; P = [(r, z * h / .8) for r, z in P]
    g.lathe(P, n, lambda i, j: lite(W2, ((j * 5) % 4 - 1.5) * .07)); g.lathe([(.24, h), (.215, h), (.21, h - .03), (0, h - .03)], n, lambda i, j: lite(W1, (j % 3 - 1) * .06))
    for z, r in ((.13, .272), (.30, .300), (.50, .300), (.67, .272)): z *= h / .8; g.lathe([(r, z - .025), (r + .012, z - .02), (r + .012, z + .02), (r, z + .025)], n, IRON)

# ================= 東の大きな木・物干し台 =================
def bigtree():
    g = G(6); x, y = 9.5, -1.0; bk = '#ad8160'; g.push(x, y, 0)
    pts = [(0, 0, 0), (.03, 0, .9), (-.03, .03, 1.9), (.03, 0, 3.0), (0, .04, 4.1), (.04, 0, 5.2), (0, 0, 6.4), (0, 0, 7.4)]
    props.trunk(g, pts, [.50, .41, .37, .36, .33, .29, .22, .14], 11, bk, roots=8)
    g.pop()
    def limb(name, a, b, wid):                                             # 猫の通り道になる太い枝。上は当たり判定の高さで平ら、樹皮の板のような面
        c = CO[name]; t = c['y1']; a, b = Vector(a), Vector(b); n = 6; d = (b - a).normalized(); s = Vector((-d.y, d.x, 0)); prev = None
        for i in range(n + 1):
            q = i / n; p = a.lerp(b, q); w = wid / 2 * (1 - .22 * q) * R.uniform(.94, 1.05); h = .40 * (1 - .35 * q); hang = [(-w, 0), (w, 0), (w * 1.02, -h * .45), (w * .45, -h), (-w * .45, -h), (-w * 1.02, -h * .45)]
            ring = [p + s * u + Vector((0, 0, t + v - p.z)) for u, v in hang]
            if prev:
                for j in range(6): k = (j + 1) % 6; g.face([prev[j], prev[k], ring[k], ring[j]], lite(bk, .22 if j == 0 else (-.08, .04, -.12, .02, -.05)[j - 1]), .07)
            prev = ring
        g.face(prev, '#d9b489', 0); m = [p.lerp(sum(prev, Vector()) / 6, .45) + d * .004 for p in prev]; g.face(m, '#c79c70', 0)   # 切り口の年輪
        for i in range(5): q = R.uniform(.1, .9); p = a.lerp(b, q) + s * R.uniform(-.2, .2) * wid; g.leaves(p.x, p.y, t - .02, .10, .10, .03, 5, .09, ['#7fc06c', '#98d27e'], low=.2, sway=.05)
    limb('b1', (9.35, -1.0, 0), (8.02, -1.0, 0), .78); limb('b2', (8.9, -.62, 0), (8.9, 1.18, 0), .78)
    g.tube([(9.4, -.95, 3.2), (9.1, -.75, 3.55), (8.95, -.5, 3.68)], [.2, .19, .2], 7, bk)
    for p in (((9.5, -1, 4.8), (10.3, -1.4, 5.7), (10.9, -1.7, 6.6)), ((9.5, -1, 5.2), (8.7, -.7, 6.1), (8.2, -.3, 6.8)), ((9.5, -1, 5.5), (9.8, -.1, 6.5), (9.9, .5, 7.1)), ((9.5, -1, 5.4), (9.3, -1.9, 6.4), (9.2, -2.5, 7.0))): g.tube(p, [.17, .12, .06], 6, bk, cap=False)
    for i, (a, b, z, q, n) in enumerate(((9.5, -1, 8.2, 1.95, 420), (8.0, -.2, 7.1, 1.25, 230), (11.0, -1.7, 7.1, 1.3, 230), (10.0, .75, 7.3, 1.15, 200), (9.2, -2.8, 7.2, 1.2, 200))): g.leaves(a, b, z, q, q, q * .76, n, .36, props.LEAF, core='#357f56', seed=200 + i, sway=.35)
    # ブランコ・巣箱
    for s in (-1, 1): g.tube([(10.6 + s * .22, -1.45, 5.95), (10.6 + s * .22, -1.45, .62)], .013, 4, '#ecd9ab')
    g.box(10.6, -1.45, .58, .6, .24, .045, W1, .01)
    g.push(9.5, -1.42, 2.1); g.box(0, -.10, 0, .26, .22, .28, YEL, .012); g.box(0, -.215, .11, .08, .01, .08, '#4a3a33'); 
    for s in (-1, 1): g.beam((s * .20, -.12, .25), (0, -.12, .42), .30, .03, RED, .006)
    g.pop(); return g

def cloth(g, x, y, z, w, h, c, stripe=None, shape='towel'):
    """干した布：風でふくらんだ面。shape: towel / shirt / sock"""
    n, m = 5, 5
    if shape == 'towel':
        P = lambda i, j: (x - w / 2 + w * i / n, y + .05 * math.sin(i * 1.5 + j * .6) * (j / m) + .02, z - h * j / m)
        for i in range(n):
            for j in range(m): g.face([P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)], stripe if stripe and j % 2 else c, .02, lambda q, z=z: max(0, (z - q.z)) * .22)
        return
    O = {'shirt': [(-.5, 0), (-.16, .0), (0, -.10), (.16, 0), (.5, 0), (.62, -.40), (.36, -.46), (.34, -1), (-.34, -1), (-.36, -.46), (-.62, -.40)], 'sock': [(-.25, 0), (.25, 0), (.25, -.62), (.75, -.78), (.78, -1), (-.1, -1), (-.25, -.85)]}[shape]
    for t in geometry.tessellate_polygon([[Vector((a, b, 0)) for a, b in O]]): g.face([(x + O[i][0] * w, y + .03 * math.sin(O[i][1] * 5 + O[i][0] * 3), z + O[i][1] * h) for i in t], c, .03, lambda q, z=z: max(0, (z - q.z)) * .22)
    if shape == 'shirt': 
        for k in range(3): g.box(x, y - .015, z - h * (.28 + .2 * k), .025, .012, .025, WHITE)
        if stripe:
            for k in range(3): g.box(x, y - .008, z - h * (.42 + k * .18), w * .66, .006, h * .07, stripe)

def washline():
    g = G(7); c = CO['plank']; x0, x1, y, t = c['x0'], c['x1'], 1.6, c['y1']
    for i in range(3): yy = y - .8 / 2 + .8 * (i + .5) / 3; g.box((x0 + x1) / 2, yy, t - .10, x1 - x0, .8 / 3 - .018, .10, wood(), .016)
    for k in range(9): x = x0 + .2 + (x1 - x0 - .4) * k / 8; g.box(x, y, t - .19, .10, .74, .09, W3, .012)
    for k in range(18): 
        for s in (-1, 1): g.box(x0 + .2 + (x1 - x0 - .4) * (k // 2) / 8 + (k % 2 - .5) * .04, y + s * .27, t, .022, .022, .004, IRON)
    for x in (4.3, 9.0):
        for s in (-1, 1): g.beam((x + (.0), y + s * .55, -.05), (x, y + s * .26, t - .18), .13, .13, W2, .02)
        for z, q in ((1.2, .47), (2.6, .38)): g.beam((x, y - q, z), (x, y + q, z), .09, .07, W3, .014)
        g.beam((x, y - .50, 1.2), (x, y + .36, 2.6), .06, .05, W1, .01)
        for s in (-1, 1): g.rock(x, y + s * .55, -.08, .4, .4, .22, STONE, n=14, seed=int(x * 9 + s))
    for x in (4.5, 8.7): g.tube([(x, y, t - .05), (x, y, 6.05)], [.055, .045], 7, W2); g.beam((x, y - .3, 5.92), (x, y + .3, 5.92), .06, .06, W3, .01); g.push(x, y, 6.05); g.lathe([(.05, 0), (.07, .04), (0, .11)], 6, RED); g.pop()
    sag = lambda x: 5.95 - .13 * math.sin(math.pi * (x - 4.5) / 4.2)
    for s in (-.0, .26): g.tube([(4.5 + 4.2 * i / 12, y + s, sag(4.5 + 4.2 * i / 12) - (s > 0) * .02) for i in range(13)], .012, 4, '#fff6e2')
    items = [('towel', 5.05, .55, .72, PINK, WHITE), ('shirt', 5.78, .56, .62, BLUE, WHITE), ('sock', 6.28, .19, .34, RED, None), ('sock', 6.58, .19, .34, RED, None), ('towel', 7.1, .52, .60, YEL, '#ffedbc'), ('shirt', 7.78, .54, .60, WHITE, NAVY), ('towel', 8.32, .36, .44, GREEN, None)]
    for sh, x, w, h, c1, c2 in items:
        cloth(g, x, y, sag(x) + .01, w, h, c1, c2, sh)
        for s in (-1, 1): g.box(x + s * w * .33, y, sag(x) - .05, .028, .05, .10, '#ffe08a')
    for i in range(3): g.tube([(5.0 + i * 1.6, y + .26, sag(5 + i * 1.6) - .03), (5.0 + i * 1.6, y + .27, sag(5) - .26)], [.05, .012], 5, '#c5d3dd')   # 干物
    return g

# ================= 西の岩・草 =================
def rocks():
    g = G(8)
    for i, n in enumerate(('R1', 'R2', 'R3', 'R4', 'R5')):
        c = CO[n]; w, d, t = c['x1'] - c['x0'], c['z1'] - c['z0'], c['y1']; x, y = (c['x0'] + c['x1']) / 2, (c['z0'] + c['z1']) / 2
        g.chisel(x, y, -.15, w, d, t + .15, ('#b9b2c6', '#aaa3bc', '#b9b2c6', '#aca5be', '#b4adc4')[i], top='#d6d0da' if i < 4 else '#96d784', seed=31 + i)
        for k in range(16 + 6 * i):                                         # ふちからたれるコケと草
            s = R.choice([0, 1, 2, 3]); u = R.uniform(-.46, .46); px, py = ((u * w, -d / 2), (w / 2, u * d), (u * w, d / 2), (-w / 2, u * d))[s]
            nx, ny = ((0, -1), (1, 0), (0, 1), (-1, 0))[s]; h = R.uniform(.12, .42); q = R.uniform(.06, .15); tx, ty = -ny, nx
            P = lambda a, o, z: (x + px + tx * a + nx * o, y + py + ty * a + ny * o, t + z)
            g.face([P(-q, .04, .004), P(-q * .5, .09, -h * .6), P(0, .09, -h), P(q * .6, .09, -h * .5), P(q, .04, .004)], R.choice([MOSS, '#7cc274', '#9cd98a'])); g.face([P(-q, .04, .006), P(q, .04, .006), P(q * .5, -.16, .006), P(-q * .4, -.13, .006)], MOSS)
        if i < 4:
            for k in range(5): a, b = R.uniform(-.4, .4) * w, R.uniform(-.4, .4) * d; q = R.uniform(.10, .24); n6 = 6; g.face([(x + a + math.cos(TAU * j / n6) * q * R.uniform(.7, 1.1), y + b + math.sin(TAU * j / n6) * q * R.uniform(.7, 1.1), t + .005) for j in range(n6)], lite('#d6d0da', R.uniform(-.09, -.02)))
        for k in range(5 + i * 2): a = R.uniform(0, TAU); q = R.uniform(.55, .68); g.rock(x + math.cos(a) * w * q, y + math.sin(a) * d * q * .98, -.06, R.uniform(.2, .55), R.uniform(.2, .5), R.uniform(.15, .4), R.choice([STONE, STONED, '#b4adc4']), n=14)
    # 岩山の上：草と花、石の割れ目の花
    for k in range(60): 
        a, b = R.uniform(-1.6, 1.6), R.uniform(-1.5, 1.5)
        if math.hypot(a, b) < .45: continue
        for q in range(4): props.blade(g_at(g, -9.2 + a, 5.0 + b, 3.5), 0, 0, R.uniform(.08, .18), .03, .6, q * 1.6 + k, '#79c878', '#9ade8d'); g.pop()
        if k % 5 == 0: g.push(-9.2 + a, 5.0 + b, 3.62); g.lathe([(0, 0), (.04, .02), (.02, .045), (0, .045)], 5, (PINK, WHITE, YEL)[k % 3]); g.pop()
    return g
def g_at(g, x, y, z): return g.push(x, y, z)

# ================= 桟橋・小舟・浜 =================
def rope(g, a, b, sag, r=.022, c='#ecd9ab', n=8): 
    a, b = Vector(a), Vector(b); g.tube([a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)], r, 5, lambda i, j: lite(c, -.12 if (i + j) % 2 else .05))
def pier():
    g = G(9); c = CO['pier']; x0, x1, y, t = c['x0'], c['x1'], -6.0, .3; x = x0
    while x < x1 - .05:
        w = R.uniform(.17, .23); g.box(x + w / 2, y + R.uniform(-.025, .025), t - .07 , w - .022, 1.6 + R.uniform(-.05, .06), .07 - R.choice([0, 0, .008]), wood(R.uniform(-.08, .06)), .012, rz=R.uniform(-.008, .008)); x += w
    for s in (-1, 1): g.box((x0 + x1) / 2, y + s * .55, t - .22, x1 - x0, .13, .15, W3, .015)
    n = 6
    for i in range(n):
        px = x0 + .5 + (x1 - x0 - 1.0) * i / (n - 1)
        for s in (-1, 1):
            tall = .95 if i % 2 == 0 else .62; lo = LAND.H(px, y + s * .92) - .2; g.tube([(px, y + s * .92, lo), (px + R.uniform(-.02, .02), y + s * .92, tall)], [.12, .10], 9, lambda k, j: lite(W2, (j % 4 - 1.5) * .07)); g.push(px, y + s * .92, tall); g.lathe([(.115, -.03), (.12, .0), (.05, .06), (0, .065)], 9, '#fff3df'); g.pop()
            for z in (tall - .22, tall - .17, tall - .12): g.push(px, y + s * .92, z); g.lathe([(.10, -.026), (.135, 0), (.10, .026)], 9, '#ecd9ab'); g.pop()
            g.push(px, y + s * .92, -.80); g.lathe([(.12, -.08), (.15, 0), (.12, .1)], 8, '#6f9b78'); g.pop()
        g.beam((px, y - .92, .12), (px, y + .92, .12), .10, .10, W3, .012)
    for i in range(n - 1):
        a, b = x0 + .5 + 2 * i, x0 + 2.5 + 2 * i; h = lambda k: (.95 if k % 2 == 0 else .62) - .17
        rope(g, (a, y + .92, h(i)), (b, y + .92, h(i + 1)), .16)
        if i != 2: rope(g, (a, y - .92, h(i)), (b, y - .92, h(i + 1)), .16)
    # 先の灯り・浮き輪・係留の小舟
    g.tube([(31.0, -5.08, .55), (31.0, -5.08, 1.9), (30.85, -5.15, 2.05), (30.6, -5.25, 2.02)], .035, 6, IRON); lantern(g, 30.6, -5.25, 1.72, 1.15)
    g.push(27.5, -5.02 + .1, .52, rx=math.pi / 2)
    for j in range(16):
        a, b = TAU * j / 16, TAU * (j + 1) / 16; g.tube([(math.cos(a) * .2, math.sin(a) * .2, 0), (math.cos(b) * .2, math.sin(b) * .2, 0)], .055, 6, RED if (j // 2) % 2 else WHITE, cap=False)
    g.pop()
    g.push(26.4, -8.7, -.86, rz=.12); boat(g, BLUE); g.pop(); rope(g, (25.0, -6.92, .78), (26.22, -7.24, -.12), .15)
    # くい・海の岩
    for (a, b, s) in ((-24.6, -9.5, 1.5), (-25.6, -8.2, .9), (12.5, 23.2, 1.7), (13.9, 22.0, 1.0), (-14.5, 21.5, 1.4), (9, -25.2, 1.6), (10.4, -24.6, .9), (-17, -20, 1.2), (24.8, 9.5, 1.3)):
        z = LAND.H(a, b) - .1; g.rock(a, b, z, s * 1.5, s * 1.3, -z - .8 + s * .75, '#a59fb6', n=24, top='#c9c3d2', seed=int(a * 7 + b))
    return g
def boat(g, c, inside=True):
    """小舟（長さ 3m、へさきは +y）。底が z=0"""
    ST = [(-1.42, .46, .10, .52), (-.9, .62, .02, .50), (-.2, .70, .0, .50), (.5, .60, .0, .54), (1.05, .36, .05, .62), (1.5, .02, .22, .76)]
    sec = lambda y, w, b, t, k=1.0: [(-w * k, y, t), (-w * .92 * k, y, b + (t - b) * .55), (-w * .5 * k, y, b + (1 - k) * .4), (w * .5 * k, y, b + (1 - k) * .4), (w * .92 * k, y, b + (t - b) * .55), (w * k, y, t)]
    for a, b in zip(ST, ST[1:]):
        A, B = sec(*a), sec(*b); IA, IB = sec(*a, k=.90), sec(*b, k=.90 if b[1] > .1 else .5)
        for j in range(5): cc = (WHITE, c, lite(c, -.12), c, WHITE)[j]; g.face([A[j], A[j + 1], B[j + 1], B[j]][::-1], cc); g.face([IA[j], IA[j + 1], IB[j + 1], IB[j]], lite(W1, (-.05, -.12, 0, -.12, -.05)[j]))
        for s in (0, 5): g.beam(A[s], B[s], .07, .06, W3, .012)
    A = sec(*ST[0]); g.face(A, WHITE); g.face([(x, y + .05, z) for x, y, z in A][::-1], W1); g.beam(A[0], A[5], .07, .06, W3, .012)
    for y, w in ((-.75, .60), (.25, .60)): g.box(0, y, .30, w * 2 - .04, .24, .05, W1, .012)
    g.beam((-.42, -1.2, .56), (.30, 1.0, .60), .045, .045, W1, .01); g.box(.33, 1.14, .59, .16, .34, .03, W1, .008, rz=-.3)
    g.push(.0, -1.47, .28); fish(g, 0, 0, 0, .13, NAVY); g.pop()

# ================= 塀・ベンチ・段・柵 =================
def masonry(g, x0, x1, y0, y1, h, along, cap):
    """石づみの塀（1 個ずつの石）。along = 'x' か 'y'。cap = 上に平らな笠石をのせる"""
    top = h - (.12 if cap else 0); rows = max(2, int(top / .2)); hh = top / rows; a0, a1 = (x0, x1) if along == 'x' else (y0, y1); t = (y1 - y0) if along == 'x' else (x1 - x0); c = (y0 + y1) / 2 if along == 'x' else (x0 + x1) / 2
    B = lambda a, q, z, w, th, hgt, cc, b: g.box(a if along == 'x' else c, c if along == 'x' else a, z, w if along == 'x' else th, th if along == 'x' else w, hgt, cc, b, wob=.010)
    for i in range(rows):
        a = a0
        while a < a1 - .02:
            q = min(R.uniform(.24, .46), a1 - a); q = a1 - a if a1 - a - q < .14 else q
            last = not cap and i == rows - 1; g.box(*( (a + q / 2, c) if along == 'x' else (c, a + q / 2)), i * hh - (.05 if i == 0 else 0), *((q - .016, t + R.uniform(-.03, .03)) if along == 'x' else (t + R.uniform(-.03, .03), q - .016)), hh - (.0 if last else .014) + (.05 if i == 0 else 0), lite(R.choice([STONE, STONED, '#b9b1c4', '#cfc6cf']), R.uniform(-.06, .08)), .028, wob=0 if last else .008); a += q
    if cap:
        a = a0 - .05
        while a < a1 + .04: q = min(.55, a1 + .05 - a); q = a1 + .05 - a if a1 + .05 - a - q < .2 else q; B(a + q / 2, 0, top, q - .014, t + .12, .12, lite('#d8d1dc', R.uniform(-.07, .05)), .025); a += q
    for k in range(int((a1 - a0) * 7)):
        a = R.uniform(a0, a1); s = R.choice([-1, 1]); q = R.uniform(.05, .13); hg = R.uniform(.06, .24); o = t / 2 + (.07 if cap else .02)
        P = lambda u, v, z: (a + u, c + s * v, z) if along == 'x' else (c + s * v, a + u, z); g.face([P(-q, o, h + .004), P(q, o, h + .004), P(q * .5, o + .02, h - hg * .6), P(0, o + .02, h - hg), P(-q * .6, o + .02, h - hg * .5)], R.choice([MOSS, '#79bf73'])); g.face([P(-q, o, h + .005), P(q, o, h + .005), P(q * .4, o - .12, h + .005), P(-q * .4, o - .1, h + .005)], MOSS)

def yard():
    g = G(10); c = CO['wall1']; masonry(g, c['x0'], c['x1'], c['z0'], c['z1'], .9, 'x', True); c = CO['wall2']; masonry(g, c['x0'], c['x1'], c['z0'], c['z1'], .5, 'y', False)
    # ベンチ
    g.push(6.0, -9.0, 0)
    for i in range(4): g.box(0, -.25 + .5 * (i + .5) / 4, .405, 1.6, .5 / 4 - .016, .045, wood(), .012)
    for z in (.58, .74, .87 - .06): g.box(0, -.215, z, 1.6, .04, .085 if z < .8 else .09, wood(.03), .012)
    for s in (-1, 1): g.box(s * .66, -.22, 0, .08, .08, .9, W3, .014); g.box(s * .66, .17, 0, .08, .08, .41, W3, .014); g.box(s * .66, -.02, .33, .07, .46, .07, W3, .012); g.beam((s * .78, -.22, .64), (s * .78, .2, .64), .06, .05, W2, .01); g.box(s * .78, .17, .4, .05, .05, .25, W3)
    g.box(-.48, .0, .45, .36, .36, .09, PINK, .035); g.box(-.48, .0, .535, .3, .3, .012, lite(PINK, .3)); g.pop()
    # 石の段（ひなたぼっこの台）
    g.push(12, -12, 0)
    for i in range(3):
        for j in range(3): g.box(-.667 + i * .667, -.667 + j * .667, -.05, .645, .645, .40, lite(R.choice([STONE, '#cfc6cf', '#b9b1c4']), R.uniform(-.05, .08)), .035)
    g.pop()
    for k in range(18): a = R.uniform(0, TAU); q = 1.12 / max(abs(math.cos(a)), abs(math.sin(a))); g.leaves(12 + math.cos(a) * q, -12 + math.sin(a) * q, .0, .10, .10, .09, 5, .12, props.LEAF[1:4], sway=.15)
    # 柵
    for i in range(9): x = -13.9 + i * .475; h = .5 if i % 2 == 0 else .44; g.box(x, -9, -.05, .10, .045, h - .02, wood(.35), .01); g.face([(x - .05, -9.0235, h - .07), (x + .05, -9.0235, h - .07), (x, -9.0235, h)], WHITE); g.face([(x - .05, -8.9765, h - .07), (x, -8.9765, h), (x + .05, -8.9765, h - .07)], WHITE)
    for z in (.14, .32): g.box(-12, -8.96, z, 4.0, .035, .07, '#fff6e8', .008)
    return g

# ================= 暮らしの小物 =================
def gadgets():
    g = G(11); g.jit = .03
    for P in L['props']:
        t = P['t']; g.push(P['x'], P['z'], P['y'], rz=P['ry'])
        if t == 'barrel': barrel(g)
        if t == 'well':
            for i in range(3):
                m = 11
                for j in range(m): a = TAU * (j + .5 * (i % 2)) / m; g.box(math.cos(a) * .60, math.sin(a) * .60, i * .22 - .03, .2, TAU * .68 / m - .02, .215, lite(R.choice([STONE, STONED, '#cfc6cf']), R.uniform(-.06, .08)), .025, rz=a, wob=.008)
            g.lathe([(.76, .62), (.76, .75), (.50, .75), (.50, .5)], 11, lambda i, j: lite('#d8d1dc', (j % 3 - 1) * .05)); g.lathe([(.5, .42), (0, .42)], 11, '#6fb9d6')
            for s in (-1, 1): g.box(s * .62, 0, .7, .09, .09, 1.15, W2, .014)
            g.beam((-.70, 0, 1.55), (.70, 0, 1.55), .09, .09, W3, .012); g.tube([(-.22, 0, 1.55), (.22, 0, 1.55)], .085, 8, '#ecd9ab')
            for s in (-1, 1):
                for k in range(6): x = -.82 + 1.64 * (k + .5) / 6; g.beam((x, s * .62, 1.72), (x, 0, 2.18), .26, .04, lite(RED, R.uniform(-.12, .08)), .01)
            g.beam((-.86, 0, 2.19), (.86, 0, 2.19), .09, .07, lite(RED, -.2), .012); g.tube([(.1, 0, 1.5), (.1, 0, 1.08)], .012, 4, '#ecd9ab'); g.push(.1, 0, .86); g.lathe([(.09, 0), (.12, .2)], 8, lambda i, j: lite(W1, (j % 2) * .1 - .05)); g.lathe([(.118, .05), (.118, .08)], 8, IRON); g.lathe([(.11, .17), (0, .17)], 8, '#8fd0e8'); g.pop()
        if t == 'cathouse':                                                  # 猫の家（正面は南）。上は平らで乗れる
            g.box(0, .05, .02, 1.12, .98, .90, '#fff3dc'); 
            for z in range(5):
                for s in (-1, 1): g.box(s * .565, .05, .04 + z * .175, .03, .98, .165, lite('#fbe3c0', R.uniform(-.06, .05)), .008)
                g.box(0, .555, .04 + z * .175, 1.12, .03, .165, lite('#fbe3c0', R.uniform(-.06, .05)), .008); g.box(0, -.455, .04 + z * .175, 1.12, .03, .165, lite('#fbe3c0', R.uniform(-.06, .05)), .008)
            n = 9; pts = [(-.24, 0), (.24, 0)] + [(.24 * math.cos(math.pi * k / n), .36 + .24 * math.sin(math.pi * k / n)) for k in range(n + 1)]; g.face([(a, -.478, .06 + b) for a, b in pts], '#6b4a3c', 0)
            for k in range(n): a, b = math.pi * k / n, math.pi * (k + 1) / n; g.beam((.27 * math.cos(a), -.49, .42 + .27 * math.sin(a)), (.27 * math.cos(b), -.49, .42 + .27 * math.sin(b)), .06, .05, RED, 0)
            for s in (-1, 1): g.beam((s * .27, -.49, .04), (s * .27, -.49, .42), .06, .05, RED, 0); g.push(s * .30, -.02, 0); g.pop()
            for i in range(5):
                for k in range(5): g.box(-.65 + 1.3 * (k + .5) / 5, -.6 + 1.2 * (i + .5) / 5, .95, 1.3 / 5 - .014, 1.2 / 5 - .014, .10, lite(RED, R.uniform(-.12, .08)), .015)
            g.box(0, 0, .90, 1.26, 1.16, .06, lite(RED, -.3))
            for s in (-1, 1): g.push(s * .42, -.56, .98); g.lathe([(.13, 0), (.10, .10), (0, .26)], 4, RED, ph=.5); g.pop()                         # 耳のかざり（のきの前）
            g.push(0, -.50, .83); fish(g, 0, 0, 0, .12, NAVY); g.pop(); g.box(0, -.66, -.02, .7, .4, .035, PINK, .012); g.box(0, -.66, .016, .5, .26, .006, lite(PINK, .35))
        if t == 'bowls':
            for k, c in enumerate((BLUE, PINK)): g.push(k * .3 - .15, 0, 0); g.lathe([(.12, 0), (.09, .07), (.075, .07), (.065, .045), (0, .045)], 10, lambda i, j, k=k, c=c: c if i < 2 else ('#a5774e' if k else '#9fdcf0')); g.pop()
        if t == 'boat': g.push(0, 0, .02, rz=.35, ry=.10); boat(g, RED); g.pop()
        if t == 'rack':
            for x in (-.85, 0, .85):
                for s in (-1, 1): g.beam((x, s * .36, -.05), (x, -s * .05, 1.25), .05, .05, W2, .01)
            for z, y in ((1.18, 0), (.82, -.12), (.82, .12)):
                g.beam((-.98, y, z), (.98, y, z), .035, .035, W1, 0)
                for k in range(8):                                             # 開いた干物
                    x = -.82 + k * .235; q = R.uniform(.9, 1.1); c = R.choice(['#e8b58a', '#dfa679', '#eec39c']); g.face([(x - .06, y - .02, z), (x + .06, y - .02, z), (x + .085, y - .03, z - .12 * q), (x + .02, y - .025, z - .22 * q), (x + .05, y - .025, z - .29 * q), (x - .05, y - .025, z - .29 * q), (x - .02, y - .025, z - .22 * q), (x - .085, y - .03, z - .12 * q)], c); g.box(x, y - .028, z - .19 * q, .012, .008, .16 * q, '#c77f5a')
        if t == 'sign':
            g.tube([(0, 0, -.1), (0, 0, 1.25)], [.055, .045], 7, W3); g.push(0, 0, 1.25); g.lathe([(.06, 0), (0, .08)], 7, RED); g.pop()
            for z, a, c in ((.98, .15, W1), (.76, 2.7, '#f1d2a8'), (.54, 1.2, W1)):
                g.push(0, 0, z, rz=a); g.box(.26, -.05, 0, .52, .035, .17, c, .01); g.face([(.52, -.0675, 0), (.62, -.0675, .085), (.52, -.0675, .17)], c); g.face([(.52, -.0325, 0), (.52, -.0325, .17), (.62, -.0325, .085)], c); fish(g, .27, -.071, .085, .075, NAVY)
                for q in (.42, .47): g.box(q, -.07, .06, .02, .006, .05, NAVY)
                g.pop()
        if t == 'mailbox': g.box(0, 0, 0, .09, .09, .62, W2, .012); g.box(0, 0, .62, .30, .34, .25, RED, .03); g.box(0, 0, .87, .33, .37, .08, lite(RED, -.15), .03); g.box(0, -.175, .77, .18, .012, .03, '#5a3b3b'); g.box(.165, .02, .74, .015, .03, .16, YEL); g.box(.165, -.02, .85, .015, .1, .06, YEL)
        if t == 'veg':
            for s in (-1, 1): g.box(s * .98, 0, -.05, .08, 3.0, .27, wood(), .014); g.box(0, s * 1.46, -.05, 2.0, .08, .27, wood(), .014)
            g.box(0, 0, 0, 1.9, 2.85, .13, '#8f6a50')
            for i in range(3):
                x = -.6 + i * .6
                for k in range(6):
                    y = -1.2 + k * .48; g.rock(x, y, .09, .34, .34, .10, '#9d7558', n=10)
                    if i == 0: g.push(x, y, .17); g.lathe([(.055, 0), (.03, .03)], 6, '#f39a4e'); g.pop(); [props.blade(g_at(g, x, y, .18), 0, 0, .24, .035, .5, q * 1.05, '#58b16a', '#83d07f') or g.pop() for q in range(6)]
                    if i == 1: g.leaves(x, y, .20, .15, .15, .12, 22, .13, ['#83cf7d', '#a3e08c', '#bdeb9f'], low=-.1, sway=.05)
                    if i == 2:
                        g.tube([(x, y, .1), (x, y, .85)], .012, 4, W1); g.leaves(x, y, .52, .13, .13, .28, 26, .12, props.LEAF[0:4], sway=.1)
                        for q in range(4): a = q * 1.7 + k; g.push(x + math.cos(a) * .15, y + math.sin(a) * .15, .36 + q * .1); g.lathe([(0, -.035), (.036, 0), (0, .035)], 6, '#ef5d50'); g.pop()
        if t == 'logs':
            k = 0
            for r_, n in enumerate((4, 3, 2)):
                for i in range(n):
                    x = (i - (n - 1) / 2) * .33; z = .15 + r_ * .24; q = .155 * R.uniform(.92, 1.05); g.tube([(x, -.40, z), (x, .40, z)], q, 8, lambda a, j: lite('#94694c', (j % 3 - 1) * .1), cap=False)
                    for s in (-1, 1): g.push(x, s * .40, z, rx=math.pi / 2 * s); g.lathe([(q, 0), (q * .65, .002), (q * .6, .002), (q * .28, .003), (0, .003)], 8, lambda a, j: ('#ecc698', '#c99a6b', '#ecc698', '#d0a274')[a]); g.pop()
        if t == 'nets':
            g.box(0, 0, -.03, .95, .85, .30, W2, .02)
            for k in range(26): a, b = R.uniform(-.42, .42), R.uniform(-.36, .36); a2 = R.uniform(0, TAU); g.tube([(a, b, .28), (a + math.cos(a2) * .16, b + math.sin(a2) * .16, .40), (a + math.cos(a2) * .32, b + math.sin(a2) * .28, .30)], .014, 3, '#9fd4cf' if k % 2 else '#7fbdb9')
            for k in range(6): net_float(g, R.uniform(-.4, .4), R.uniform(-.34, .34), .38, k)
        if t == 'pots':
            for k, (x, y, s) in enumerate(((0, 0, 1), (.28, .08, .75), (-.22, .14, .65))):
                g.push(x, y, 0, s=s); g.lathe([(.10, 0), (.14, .17), (.16, .17), (.16, .22), (.13, .22), (.12, .18), (0, .18)], 9, lambda i, j: '#7d5a45' if i == 5 else lite('#d98a63', (j % 3 - 1) * .05)); g.leaves(0, 0, .30, .14, .14, .13, 26, .13, props.LEAF[1:5], low=-.3, sway=.12)
                for q in range(6): a = q * 1.05 + k; g.push(math.cos(a) * .10, math.sin(a) * .10, .37 + .04 * (q % 2)); g.lathe([(0, 0), (.04, .02), (.022, .05), (0, .05)], 5, (PINK, YEL, WHITE)[(k + q % 2) % 3]); g.pop()
                g.pop()
        if t == 'lamp':
            g.lathe([(.12, -.05), (.12, .08), (.07, .13), (.05, .2)], 8, IRON); g.tube([(0, 0, .15), (0, 0, 1.95)], [.04, .032], 7, IRON); g.lathe([(.035, 1.0), (.055, 1.03), (.035, 1.06)], 7, YEL); lantern(g, 0, 0, 1.92, 1.7)
            g.beam((-.16, 0, 1.82), (.16, 0, 1.82), .025, .025, IRON, 0); g.push(0, 0, 1.78); g.pop()
        if t == 'arch':                                                        # 花のアーチ
            m = 12; arc = [(1.0 * math.cos(math.pi * k / m), 0, 1.35 + .75 * math.sin(math.pi * k / m)) for k in range(m + 1)]
            for y in (-.2, .2): g.tube([(1.0, y, -.1)] + [(a, y, c) for a, _, c in arc] + [(-1.0, y, -.1)], .035, 6, WHITE)
            for k in range(0, m + 1): a = arc[k]; g.beam((a[0], -.2, a[2]), (a[0], .2, a[2]), .035, .035, WHITE, 0)
            for s in (-1, 1):
                for z in (.3, .65, 1.0): g.beam((s, -.2, z), (s, .2, z), .035, .035, WHITE, 0)
            for k in range(30):
                q = k / 29; s = 1 if q < .5 else -1; u = q * 4.7; p = (1.0, .15 + u) if u < 1.2 else ((-1.0, .15 + 4.7 - u) if u > 3.5 else (math.cos(math.pi * (u - 1.2) / 2.3), 1.35 + .75 * math.sin(math.pi * (u - 1.2) / 2.3)))
                g.leaves(p[0], R.uniform(-.12, .12), p[1], .17, .24, .15, 13, .14, props.LEAF[1:5], sway=.12)
                if k % 2: a = R.uniform(0, TAU); g.push(p[0] + math.cos(a) * .13, -.24 * R.choice([-1, 1]), p[1] + math.sin(a) * .1); g.lathe([(0, -.045), (.055, 0), (0, .045)], 6, (PINK, WHITE, '#f4bccb')[k % 3]); g.pop()
        if t == 'table':                                                       # 丘の上のお茶会（切り株と、お皿の魚）
            g.lathe([(.55, -.1), (.42, .10), (.40, .50), (.45, .55)], 11, lambda i, j: lite('#94694c', (j % 3 - 1) * .09)); g.lathe([(.45, .55), (.40, .55), (.28, .551), (.14, .552), (0, .552)], 11, lambda i, j: ('#94694c', '#ecc698', '#d9ad7d', '#ecc698')[i])
            g.push(.05, 0, .555); g.lathe([(.12, 0), (.19, .025), (.15, .018), (0, .015)], 12, lambda i, j: WHITE if i else BLUE); g.push(0, 0, .02, rx=-math.pi / 2); fish(g, 0, 0, 0, .13, '#8fa9bd'); g.pop(); g.pop()
            for k in range(3): a = 2.1 * k + .5; g.push(math.cos(a) * .95, math.sin(a) * .95, LAND.H(P['x'] + math.cos(a) * .95, P['z'] + math.sin(a) * .95) - P['y'], rz=a); g.box(0, 0, -.01, .42, .42, .11, (PINK, BLUE, YEL)[k], .045); g.box(0, 0, .098, .30, .30, .008, WHITE); g.pop()
        if t == 'stones':                                                      # 丸く並んだ古い石
            for k in range(7): a = TAU * k / 7; x, y = math.cos(a) * 1.35, math.sin(a) * 1.35; h = R.uniform(.55, 1.05); g.chisel(x, y, LAND.H(P['x'] + x, P['z'] + y) - P['y'] - .1, .38, .30, h, '#b4adc4', top='#a7d99a', seed=60 + k, seg=.6, rough=.05)
        g.pop()
    return g

def crates():
    g = G(12)
    for k, n in enumerate(('crateA', 'crateB', 'C0', 'C1')): c = CO[n]; crate(g, (c['x0'] + c['x1']) / 2, (c['z0'] + c['z1']) / 2, c['x1'] - c['x0'], c['y1'], k)
    return g

# ================= 沖の小島（遠くに見える。別のメッシュ）=================
def far():
    g = G(13)
    for i, (a, d, s) in enumerate(((.5, 120, 1.0), (2.1, 150, 1.5), (3.6, 110, .8), (5.0, 165, 1.7), (4.3, 135, 1.0))):
        x, y = math.cos(a) * d, math.sin(a) * d; g.push(x, y, -.9, rz=i * 1.3, s=s)
        g.lathe([(13, -.3), (11.5, .8), (10, 1.0)], 14, '#f4e3b6'); g.rock(0, 0, .7, 19, 16, 7.5, '#a9b6b4', n=60, top='#8ed089', seed=i + 5); g.rock(5, 2, .7, 11, 11, 4.5, '#b4bfb9', n=40, top='#9bd992', seed=i + 15); g.rock(-6, -2, .6, 8, 9, 3.5, '#a9b6b4', n=36, top='#8ed089', seed=i + 25)
        for k in range(16): q = R.uniform(0, TAU); r_ = R.uniform(1, 7); zz = 6.6 - r_ * .62; g.push(math.cos(q) * r_, math.sin(q) * r_, zz); [g.lathe([(1.15 - .3 * u, .5 + u * .9), (0, 2.1 + u * .9)], 6, lite('#4f9f7c', u * .12 + R.uniform(-.08, .08))) for u in range(2)]; g.lathe([(.18, -1), (.18, .6)], 5, W3); g.pop()
        if i in (1, 3): g.push(6, 1.5, 4.7); g.box(0, 0, 0, 2.2, 1.8, 1.5, CREAM); [g.beam((s_ * 1.4, 0, 1.4), (0, 0, 2.5), 2.1, .2, RED, 0) for s_ in (-1, 1)]; g.pop()
        g.pop()
    return g

def occluders():
    """木・しげみの足元が地面を暗くするための、目に見えない形（島の GLB には入れない）"""
    P = props.build(); g = G(1)
    for t in L['trees']: g.merge(P[t['t']], t['x'], t['z'], t['y'], rz=-t['ry'], s=t['s'])
    for d in L['deco']: g.merge(P[d['t']], d['x'], d['z'], d['y'], rz=-d['ry'], s=d['s'])
    return g.P

if __name__ == '__main__':
    parts = [('terrain', terrain()), ('house', houses()), ('light', lighthouse()), ('ledge', ledges()), ('tree', bigtree()), ('wash', washline()), ('rocks', rocks()), ('pier', pier()), ('yard', yard()), ('gadget', gadgets()), ('crate', crates())]
    for n, g in parts: print(n, g.tris())
    allp = G(1); stones = (parts[0][1].noocc, len(parts[0][1].P))        # 飛び石は小さいので、地面を暗くする計算から外す
    for n, g in parts: allp.P += g.P; allp.C += g.C; allp.K += g.K
    cols = ao_bake(allp, extra=occluders(), rays=26, dist=1.4, skip=stones)
    # 見えない所を描かないように、14m のマスごとに分ける
    S = {}
    for p, c, k in zip(allp.P, cols, allp.K):
        q = sum(p, Vector()) / len(p); key = (max(-1, min(1, round(q.x / 13))), max(-1, min(1, round(q.y / 13)))); S.setdefault(key, (G(1), []))
        S[key][0].P.append(p); S[key][0].K.append(k); S[key][1].append(c)
    M = [('land_%d_%d' % k, g, c) for k, (g, c) in sorted(S.items())]
    f = far(); M.append(('far', f, ao_bake(f, rays=14, dist=6)))
    print(*write_glb(sys.argv[2], M))

"""道と歩道の絵（街 10 種類）。numpy で描く。使い方：python roads.py <保存先>
road<i>.webp：色（横＝道幅、縦＝同じ長さ。上下につながる）　rdat<i>.webp：R 法線x・G 法線y・B 粗さ　rmask<i>.webp：光る線（ランクの色がのる）
walk<i>.webp：歩道の色"""
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
O = sys.argv[1]; N = 1024; rng = np.random.default_rng(7)


def noise(n, f, oct=5, seed=0, st=(1, 1), ro=.55):
    """上下左右につながるノイズ（0〜1）"""
    r = np.random.default_rng(seed); s = np.zeros((n, n), 'f'); a = 1; t = 0
    for o in range(oct):
        fx, fy = max(1, int(f * st[0] * 2 ** o)), max(1, int(f * st[1] * 2 ** o))
        if max(fx, fy) > n: break
        g = r.random((fy, fx)).astype('f'); y = np.arange(n) * fy / n; x = np.arange(n) * fx / n; y0 = y.astype(int); x0 = x.astype(int); ty = y - y0; tx = x - x0; ty = (ty * ty * (3 - 2 * ty))[:, None]; tx = (tx * tx * (3 - 2 * tx))[None]
        g00 = g[np.ix_(y0 % fy, x0 % fx)]; g01 = g[np.ix_(y0 % fy, (x0 + 1) % fx)]; g10 = g[np.ix_((y0 + 1) % fy, x0 % fx)]; g11 = g[np.ix_((y0 + 1) % fy, (x0 + 1) % fx)]
        s += a * ((g00 * (1 - tx) + g01 * tx) * (1 - ty) + (g10 * (1 - tx) + g11 * tx) * ty); t += a; a *= ro
    return s / t


def st(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], 'f')
def mix(a, b, t): return a + (b - a) * (t[..., None] if a.ndim == 3 or np.ndim(t) == 2 else t)
def full(c, n=N): return np.broadcast_to(C(c), (n, n, 3)).copy()


def draw(fn, n=N, blur=.8):
    """線や模様の型（0〜1）。上下につながるように 3 回描く"""
    im = Image.new('L', (n, n * 3)); d = ImageDraw.Draw(im)
    for k in range(3): fn(d, k * n)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)))[n:2 * n].astype('f') / 255


def cracks(n, seed, k=7):
    r = np.random.default_rng(seed)
    P = []
    for _ in range(k):
        x, y = r.random(2) * n; a = r.random() * 6.28; p = [(x, y)]
        for _ in range(26): a += r.normal() * .5; x += np.cos(a) * n * .02; y += np.sin(a) * n * .02; p.append((x, y))
        P.append(p)
    return draw(lambda d, o: [d.line([(a, b + o) for a, b in p], fill=255, width=2) for p in P], n, .6)


def out(i, col, h, ro, mask, hs=3.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * hs; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * hs; l = np.sqrt(dx * dx + dy * dy + 1)
    dat = np.stack([-dx / l * .5 + .5, dy / l * .5 + .5, np.clip(ro, 0, 1)], -1); sv = lambda a, n, q, s=None: (lambda im: (im.resize((s, s), Image.LANCZOS) if s else im).save(f'{O}/{n}{i}.webp', quality=q))(Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')))
    sv(col, 'road', 82); sv(dat, 'rdat', 80, 512); sv(mask, 'rmask', 70, 512)


def asphalt(c, seed, rough=.78, crack=.6):
    f = noise(N, 180, 3, seed); m = noise(N, 5, 6, seed + 1); g = noise(N, 3, 5, seed + 2, (6, 1)); col = full(c) * (.72 + .55 * f[..., None]) * (.8 + .42 * m[..., None]); ck = cracks(N, seed); col = mix(col, col * .3, ck * crack)
    # わだち（タイヤの通るところは黒くなめらか）
    x = np.linspace(0, 1, N)[None]; tr = sum(np.exp(-((x - q) / .035) ** 2) for q in (.17, .33, .67, .83)) * (.5 + .5 * g); col = mix(col, col * .62, np.clip(tr * .7, 0, 1)); return col, f * .5 - ck * .8 + m * .2, np.clip(rough + (f - .5) * .3 - tr * .22, .05, 1)


def paint(col, ro, h, m, c, seed, wear=.45):
    k = m * (1 - wear * st(noise(N, 26, 5, seed + 9), .5, .72)); return mix(col, full(c), k), ro * (1 - k * .25), h + k * .1


L = lambda x: int(x * N)
def edge(d, o, a=.03, w=.012): [d.rectangle((L(p), o, L(p + w), o + N), fill=255) for p in (a, 1 - a - w)]
def dash(d, o, w=.012, y0=.12, y1=.62): d.rectangle((L(.5 - w / 2), o + L(y0), L(.5 + w / 2), o + L(y1)), fill=255)
def lanes(d, o):
    for p in (.25, .75): [d.rectangle((L(p) - 3, o + L(q), L(p) + 3, o + L(q + .1)), fill=255) for q in (0, .25, .5, .75)]
def arrow(d, o, x, y, s=.05): d.polygon([(L(x), o + L(y)), (L(x + s), o + L(y + s * 1.6)), (L(x + s * .35), o + L(y + s * 1.6)), (L(x + s * .35), o + L(y + s * 5)), (L(x - s * .35), o + L(y + s * 5)), (L(x - s * .35), o + L(y + s * 1.6)), (L(x - s), o + L(y + s * 1.6))], fill=255)


def wet(col, ro, h, seed, lv=.55, c=.45):
    """ぬれた所・水たまり（粗さを下げる）"""
    p = st(noise(N, 3, 5, seed), lv, lv + .12); return mix(col, col * c, p * .9), ro * (1 - p) + .04 * p, h * (1 - p * .95)


def stones(nx, ny, seed, gap=.035, off=.5, jit=.25):
    """石だたみ・れんが・タイルの型：(目地, 石ごとの明るさ, ふくらみ)"""
    v, u = np.mgrid[0:N, 0:N].astype('f') / N; ry = np.floor(v * ny); uu = u * nx + (ry % 2) * off; rx = np.floor(uu) % nx; r = np.random.default_rng(seed).random((ny, nx)).astype('f'); fu, fv = uu % 1, v * ny % 1
    e = np.minimum(np.minimum(fu, 1 - fu) * N / nx, np.minimum(fv, 1 - fv) * N / ny); g = 1 - st(e, 1.5, 1.5 + gap * 120); return g, r[ry.astype(int), rx.astype(int)], st(e, 0, 14)


def road(i):
    if i == 0:   # 横丁：ぬれたアスファルト
        c, h, r = asphalt('#34323e', 1); c, r, h = paint(c, r, h, draw(lambda d, o: (edge(d, o), dash(d, o))), '#e8e2d0', 1); m = draw(lambda d, o: (edge(d, o, .012, .006), dash(d, o, .006, .16, .58))); c, r, h = wet(c, r, h, 11, .44)
    elif i == 1:   # 商店街：色ちがいの石だたみ
        g, v, b = stones(18, 18, 2, off=.5); zig = ((np.floor(np.mgrid[0:N, 0:N][1] / N * 18) + np.floor(np.mgrid[0:N, 0:N][0] / N * 18)) % 6 < 2).astype('f'); c = mix(full('#b08a6c'), full('#8c5a48'), zig) * (.8 + .35 * v[..., None]) * (.8 + .4 * noise(N, 60, 4, 3)[..., None]); c = mix(c, full('#4a3630'), g); cb = draw(lambda d, o: [d.rectangle((L(p), o, L(p + .05), o + N), fill=255) for p in (.05, .9)]); c = mix(c, c * [1.35, 1.3, 1.15], cb); h = b * .7 + noise(N, 90, 3, 4) * .3; r = .72 - .1 * v; m = draw(lambda d, o: (edge(d, o, .012, .006), dash(d, o, .006, .16, .58)))
    elif i == 2:   # 雨：水びたし
        c, h, r = asphalt('#23262f', 5, .6); c, r, h = paint(c, r, h, draw(lambda d, o: (edge(d, o), dash(d, o), lanes(d, o), arrow(d, o, .125, .2), arrow(d, o, .875, .2))), '#dfe6f0', 2); m = draw(lambda d, o: (edge(d, o, .012, .006), dash(d, o, .006, .16, .58))); c, r, h = wet(c, r, h, 12, .3, .4)
    elif i == 3:   # 港：コンクリートの板と黄色い線
        g, v, b = stones(3, 3, 6, off=0); f = noise(N, 120, 4, 7); q = noise(N, 6, 6, 8); c = full('#7d807e') * (.75 + .3 * f[..., None]) * (.7 + .5 * q[..., None]) * (.92 + .12 * v[..., None]); c = mix(c, c * .35, g); c = mix(c, full('#5a4030'), st(noise(N, 7, 6, 9), .58, .8) * .5); h = b * .3 + f * .4; r = .75 + (f - .5) * .3
        c, r, h = paint(c, r, h, draw(lambda d, o: (edge(d, o, .05, .02), [d.polygon([(L(.45), o + L(y)), (L(.55), o + L(y + .05)), (L(.55), o + L(y + .1)), (L(.45), o + L(y + .05))], fill=255) for y in np.arange(0, 1, .125)])), '#e8b42a', 3, .6); m = draw(lambda d, o: (edge(d, o, .012, .006), dash(d, o, .006, .16, .58))); c, r, h = wet(c, r, h, 13, .55)
    elif i == 4:   # 雪道：ふみ固めた雪とタイヤのあと
        f = noise(N, 60, 5, 10); q = noise(N, 4, 5, 11); c = full('#dfe8f4') * (.82 + .22 * f[..., None]); x = np.linspace(0, 1, N)[None]; tr = np.clip(sum(np.exp(-((x + (noise(N, 2, 2, 12) - .5) * .05 - p) / .045) ** 4) for p in (.2, .36, .64, .8)), 0, 1); tread = ((np.mgrid[0:N, 0:N][0] / 11 + np.abs((x * 60) % 2 - 1) * 1.5) % 1 < .45).astype('f'); c = mix(c, full('#8a93a8') * (.75 + .4 * q[..., None]), tr * (.55 + .35 * tread)); sl = st(q, .56, .72) * .7; c = mix(c, full('#4a5064'), sl * tr); h = f * .6 - tr * (.6 + .4 * tread); r = .85 - tr * .35 - sl * .3; m = draw(lambda d, o: edge(d, o, .012, .006))
    elif i == 5:   # 夜桜：石だたみに花びら
        g, v, b = stones(9, 14, 13); c = full('#5c5a70') * (.7 + .5 * v[..., None]) * (.75 + .45 * noise(N, 50, 5, 14)[..., None]); c = mix(c, full('#23212e'), g); h = b * .8 + noise(N, 60, 4, 15) * .3; r = .55 + .3 * v; c, r, h = wet(c, r, h, 14, .56); q = np.random.default_rng(5); P = [(q.random() * N, q.random() * N, q.uniform(3, 6), q.random() * 3.1, q.random()) for _ in range(900)]; e = lambda p: abs(p[0] / N - .5)
        pt = draw(lambda d, o: [d.polygon([(x + np.cos(a + t) * s * k, o + y + np.sin(a + t) * s * k) for t, k in ((0, 1.5), (1.2, .9), (2.2, .8), (3.14, 1.1), (4.1, .8), (5.1, .9))], fill=int(150 + 105 * z)) for x, y, s, a, z in P if z < .25 + e((x, y)) * 1.6], blur=.5); c = mix(c, full('#ffc0dc'), pt); r = r * (1 - pt) + .8 * pt; m = draw(lambda d, o: (edge(d, o, .012, .006), dash(d, o, .006, .16, .58)))
    elif i == 6:   # 工場：しま鋼板
        v, u = np.mgrid[0:N, 0:N].astype('f'); k = 32; a = ((u // k + v // k) % 2); du, dv = u % k - k / 2, v % k - k / 2; p = np.where(a > 0, du + dv, du - dv); w = np.where(a > 0, du - dv, du + dv); lug = st(1 - np.sqrt((p / 4.2) ** 2 + (w / 17) ** 2), 0, .5); g, vv, b = stones(4, 4, 16, off=0); f = noise(N, 8, 6, 17); c = full('#5c5a5a') * (.7 + .5 * f[..., None]) + lug[..., None] * .14; ru = st(noise(N, 6, 6, 18), .5, .68); c = mix(c, full('#6a3a1e') * (.7 + .5 * f[..., None]), ru * .75); c = mix(c, c * .25, g); h = lug * .9 + b * .4; r = .42 + ru * .4 - lug * .12
        c, r, h = paint(c, r, h, draw(lambda d, o: [d.polygon([(L(p), o + y), (L(p + .055), o + y + 44), (L(p + .055), o + y + 86), (L(p), o + y + 42)], fill=255) for p in (.03, .915) for y in np.arange(0, N, 85.333)]), '#e8a81e', 4, .6); m = draw(lambda d, o: (edge(d, o, .012, .006), dash(d, o, .006, .16, .58)))
    elif i == 7:   # 砂漠：ひび割れた道と砂
        c, h, r = asphalt('#6a5850', 19, .85, .9); c, r, h = paint(c, r, h, draw(lambda d, o: (edge(d, o), [d.rectangle((L(.487 + k), o, L(.495 + k), o + N), fill=255) for k in (0, .018)])), '#f0b43a', 5, .55); x = np.abs(np.linspace(-1, 1, N))[None]; sd = st(noise(N, 5, 6, 20, (2, 1)) * .55 + x ** 3 * .75, .52, .72); c = mix(c, full('#d29a62') * (.8 + .3 * noise(N, 90, 3, 21)[..., None]), sd); h = h * (1 - sd) + sd * noise(N, 14, 4, 22, (1, 4)); r = r * (1 - sd) + .95 * sd; m = draw(lambda d, o: edge(d, o, .012, .006))
    elif i == 8:   # サイバー：黒いガラス板と回路
        g, v, b = stones(8, 8, 23, off=0); c = full('#0c1620') * (.7 + .6 * v[..., None]); c = mix(c, full('#02060a'), g); r = .12 + v * .16 + g * .4; h = b * .4; q = np.random.default_rng(3)
        def cir(d, o):
            q = np.random.default_rng(3)
            for k in range(22):
                x, y = q.integers(1, 32, 2) * 32; p = [(x, y)]
                for _ in range(4): (x, y) = (x + q.integers(-3, 4) * 32, y) if q.random() < .4 else (x, y + q.integers(1, 5) * 32); p.append((x, y))
                d.line([(a, b + o) for a, b in p], fill=120, width=3); d.ellipse((x - 7, y + o - 7, x + 7, y + o + 7), fill=220)
        m = np.clip(draw(lambda d, o: (edge(d, o, .012, .008), dash(d, o, .01, .1, .6), [d.line((L(p), o, L(p), o + N), fill=110, width=3) for p in (.25, .75)])) + draw(cir) + g * .22, 0, 1)
    else:   # 宇宙：すけるガラスの道
        g, v, b = stones(6, 6, 24, off=0); q = noise(N, 3, 6, 25); s = (np.random.default_rng(9).random((N, N)) > .9985).astype('f'); c = mix(full('#0a0818'), full('#2c1658'), st(q, .4, .75)) + s[..., None] * .7; c = mix(c, full('#1a1838'), g); r = .08 + g * .4 + .08 * v; h = b * .3; m = np.clip(draw(lambda d, o: (edge(d, o, .012, .01), dash(d, o, .008, .1, .6), [d.polygon([(L(.5), o + L(y)), (L(.62), o + L(y + .09)), (L(.62), o + L(y + .11)), (L(.5), o + L(y + .02)), (L(.38), o + L(y + .11)), (L(.38), o + L(y + .09))], fill=150) for y in (.7, .78, .86)])) + g * .3, 0, 1)
    out(i, c, h, r, m)
    # 歩道
    n1 = noise(N, 40, 5, 30 + i); n2 = noise(N, 4, 5, 50 + i)
    if i in (0, 2): g, v, b = stones(8, 8, i, off=0); w = full(['#4c4856', '', '#363c4c'][i]) * (.75 + .4 * v[..., None]) * (.75 + .5 * n1[..., None]); w = mix(w, w * .35, g); bl = draw(lambda d, o: [d.rectangle((L(.42), o, L(.58), o + N), fill=255)]); w = mix(w, full('#c8a02a') * (.6 + .5 * n1[..., None]), bl * .75 * (1 - g))
    elif i == 1: g, v, b = stones(6, 12, i); w = full('#c0a088') * (.75 + .35 * v[..., None]) * (.8 + .35 * n1[..., None]); w = mix(w, w * .5, g)
    elif i == 3: g, v, b = stones(2, 4, i, off=0); w = full('#6e726e') * (.65 + .6 * n1[..., None]) * (.7 + .5 * n2[..., None]); w = mix(w, w * .35, g)
    elif i == 4: w = full('#e6eef8') * (.84 + .2 * n1[..., None]) * (.9 + .15 * n2[..., None])
    elif i == 5: w = mix(full('#3e5238'), full('#ffb4d4'), st(noise(N, 60, 4, 77), .5, .62) * .8) * (.6 + .7 * n1[..., None])
    elif i == 6: v, u = np.mgrid[0:N, 0:N]; gr = (((u % 32) < 5) | ((v % 64) < 5)).astype('f'); w = mix(full('#0e0c0c'), full('#6a6460') * (.6 + .7 * n1[..., None]), gr)
    elif i == 7: w = full('#c4875a') * (.75 + .4 * n1[..., None]) * (.8 + .4 * n2[..., None]) * (.93 + .1 * np.sin(np.mgrid[0:N, 0:N][0] / N * 6.283 * 14 + n2 * 9)[..., None])
    elif i == 8: g, v, b = stones(4, 4, i, off=0); w = full('#101c28') * (.6 + .9 * v[..., None]); w = mix(w, full('#1ec8e0'), g * .55)
    else: g, v, b = stones(4, 4, i, off=0); w = full('#1c1a34') * (.6 + .8 * v[..., None]); w = mix(w, full('#7a4ae0'), g * .5)
    Image.fromarray((np.clip(w, 0, 1) * 255).astype('u1')).resize((512, 512), Image.LANCZOS).save(f'{O}/walk{i}.webp', quality=80)


for i in range(10): road(i)

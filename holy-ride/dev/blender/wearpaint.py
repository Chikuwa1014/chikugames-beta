"""サイレント・ダウンヒル：ウェア 30 種類の絵を描く。使い方: python wearpaint.py <作業フォルダ（wear.py の出力）> <出力 assets/wear> <太い字の書体> [番号…]
体の位置（ひざ・ひじ・胸など）で色を決めるので、縫い目で柄がずれない。2 人の体つきが違っても同じ柄になる。"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
WK, OUT, FONT = sys.argv[1:4]; ONLY = sys.argv[4:]; N = 1024; os.makedirs(OUT, exist_ok=True)
hx = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
_rng = np.random.default_rng(5); LAT = _rng.random((32, 32, 32)).astype(np.float32)
def noise(p, f, o=1):
    r = 0; a = 1; s = 0
    for _ in range(o): r = r + a * nd.map_coordinates(LAT, (p * f).T % 32, order=1, mode='grid-wrap'); s += a; a *= .5; f *= 2.03
    return r / s
def cells(p, f, seed=1):
    """いちばん近い点と 2 番目までの距離（ヒョウ柄・迷彩・いくら）"""
    q = p * f; b = np.floor(q).astype(int); d1 = np.full(len(p), 9., np.float32); d2 = d1.copy(); idn = np.zeros(len(p), np.float32)
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2):
                c = b + (i, j, k); h = lambda n: (np.sin(c @ np.array([127.1, 311.7, 74.7]) * 1. + n * 17.3 + seed) * 43758.5453) % 1; e = np.sqrt(((c + np.stack([h(1), h(2), h(3)], 1) - q) ** 2).sum(1)); m = e < d1; d2 = np.where(m, d1, np.minimum(d2, e)); idn = np.where(m, h(4), idn); d1 = np.where(m, e, d1)
    return d1, d2, idn
class D:
    def __init__(s, key):
        z = np.load(f'{WK}/{key}.npz'); uv, pos, part = z['uv'], z['pos'], z['part']; j = dict(zip(('hipc', 'waist', 'ribs', 'neck0', 'shoulder', 'elbow', 'wrist', 'tip', 'hip', 'knee', 'ankle'), z['joints'])); P = np.zeros((N, N, 3), np.float32); I = np.full((N, N), -1, np.int16); q = uv.copy(); q[..., 0] *= N; q[..., 1] = (1 - q[..., 1]) * N
        for t, p, k in zip(q, pos, part):
            x0, y0 = np.floor(t.min(0) - 1).astype(int).clip(0, N - 1); x1, y1 = np.ceil(t.max(0) + 1).astype(int).clip(0, N - 1); X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a, b, c = t; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9: continue
            u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; w = 1 - u - v; m = (u > -.03) & (v > -.03) & (w > -.03); P[y0:y1 + 1, x0:x1 + 1][m] = (u[..., None] * p[0] + v[..., None] * p[1] + w[..., None] * p[2])[m]; I[y0:y1 + 1, x0:x1 + 1][m] = k
        ix = nd.distance_transform_edt(I < 0, return_distances=False, return_indices=True); s.p = P[ix[0], ix[1]].reshape(-1, 3); s.k = I[ix[0], ix[1]].reshape(-1); s.n = len(s.p); s.ao = np.asarray(Image.open(f'{WK}/{key}_color.png').convert('L'), np.float32).reshape(-1) / 255
        x, y, zz = s.p.T; s.x, s.y, s.z = x, y, zz; k = s.k; s.T = k == 0; s.A = (k == 1) | (k == 2); s.P = k == 3; s.G = k >= 4; hz, nz = j['hipc'][2], j['neck0'][2]; s.h = (zz - hz) / (nz - hz); s.front = y < j['waist'][1]; s.bot = (float(z['bot']) - hz) / (nz - hz); s.xn = x / .19; s.dn = j['neck0'][1]
        sg = np.where(k == 2, -1, 1)[:, None]; S, E, R = (j[n] * np.concatenate([sg, np.ones((s.n, 2))], 1) for n in ('shoulder', 'elbow', 'wrist')); l1 = np.linalg.norm(E - S, axis=1); l2 = np.linalg.norm(R - E, axis=1); a1 = ((E - S) / l1[:, None]); ta = ((s.p - S) * a1).sum(1); tb = ((s.p - E) * ((R - E) / l2[:, None])).sum(1); s.a = np.where((tb < .0) | (ta < l1 * .97), ta / l1, 1 + tb / l2); s.out = s.p[:, 0] * np.sign(sg[:, 0]) - (S + a1 * ta[:, None])[:, 0]   # 腕：0 肩・1 ひじ・2 手首
        H, K, A = j['hip'], j['knee'], j['ankle']; s.l = np.where(zz > K[2], (H[2] - zz) / (H[2] - K[2]), 1 + (K[2] - zz) / (K[2] - A[2])); lx = np.interp(zz, [A[2], K[2], H[2]], [A[0], K[0], H[0]]); s.lx = np.abs(x) - lx; s.ang = np.arctan2(y - np.interp(zz, [A[2], K[2], H[2]], [A[1], K[1], H[1]]), np.abs(x) - lx)   # 脚：0 腰・1 ひざ・2 足首
        s.c = np.zeros((s.n, 3), np.float32); s.gl = np.ones(s.n, np.float32)
    def set(s, m, col): s.c[m] = hx(col) if isinstance(col, str) else (col[m] if getattr(col, 'ndim', 0) == 2 else col); return s
    def base(s, t, a=None, p=None, g='1c1c20'): s.set(s.T, t).set(s.A, a or t).set(s.P, p or t).set(s.G, g); return s
    def mix(s, m, w, col): w = (w * m)[:, None]; s.c = s.c * (1 - w) + (hx(col) if isinstance(col, str) else col) * w; return s
    def zipper(s, col='888888'): return s.set(s.T & s.front & (np.abs(s.x) < .006) & (s.h < 1.12), col)
    def cuffs(s, col): return s.set(s.A & (s.a > 1.84), col)
    def hem(s, col, w=.05): return s.set(s.T & (s.h < s.bot + w), col)
    def band(s, m, v, c, w, col): return s.set(m & (np.abs(v - c) < w), col)
    def text(s, t, col, back=True, h=.70, size=.27, vert=False, stroke=None, x0=0.):
        """胸・背中に字を置く。size＝横幅（m）"""
        f = ImageFont.truetype(FONT, 200); W, Hh = (240, 230 * len(t) + 30) if vert else (int(f.getlength(t)) + 60, 280); im = Image.new('L', (W, Hh), 0); st = im.copy(); d = ImageDraw.Draw(im); d2 = ImageDraw.Draw(st)
        for i, (c, xy) in enumerate([(ch, (W / 2, 130 + 230 * i)) for i, ch in enumerate(t)] if vert else [(t, (W / 2, Hh / 2))]): d.text(xy, c, font=f, fill=255, anchor='mm'); d2.text(xy, c, font=f, fill=255, anchor='mm', stroke_width=14, stroke_fill=255)
        sc = size / W; u = ((s.x - x0) * (-1 if back else 1)) / sc + W / 2; zc = np.interp(h, [0, 1], [0, 1]); v = (zc - s.h) * s.hm / sc + Hh / 2; m = s.T & (s.front != back) & (u > 1) & (u < W - 2) & (v > 1) & (v < Hh - 2)
        for I, cc in ((st, stroke), (im, col)):
            if cc: s.mix(m, nd.map_coordinates(np.asarray(I, np.float32) / 255, [np.clip(v, 0, Hh - 1), np.clip(u, 0, W - 1)], order=1), cc)
        return s
# ---------- 30 種類（形・描き方） ----------
def w01(d): d.base('16407a', None, '1c222b').set(d.T & (d.h > .72), 'e8ecee').set(d.A & (d.a < .45), 'e8ecee').band(d.T, d.h, .69, .03, 'e07a1c').band(d.A, d.a, .5, .05, 'e07a1c').cuffs('16203a').zipper().text('NERITECH', 'ffffff', h=.42, size=.30).band(d.P, d.ang, 0, .35, '16407a')
def w02(d):
    d.base('d6e81c', None, 'd6e81c'); 
    for c in (.18, .52): d.band(d.T, d.h, c, .075, 'e2661a').band(d.T, d.h, c, .045, 'dfe4e6')
    d.band(d.A, d.a, .75, .16, 'e2661a').band(d.A, d.a, .75, .09, 'dfe4e6').band(d.P, d.l, 1.25, .13, 'e2661a').band(d.P, d.l, 1.25, .075, 'dfe4e6').set(d.P & (d.l > 1.6), '22252a').cuffs('22252a').zipper('22252a').text('警備', '22252a', h=.80, size=.13)
def w03(d):
    d.base('5a2a9a', None, '17171c'); s = d.z * 9 + d.x * 11; d.set((d.T | d.A) & (np.abs((s + noise(d.p, 9)) % 2.2 - 1) < .33), '18c0b4').set(d.T & (d.h > .60 + .18 * np.sin(d.x * 22)), 'f0508c').set(d.A & (d.a < .55), 'f0508c').set((d.T | d.A) & (np.abs((d.z * 14 - d.x * 9) % 3 - 1) < .10), 'ffe34a').band(d.P, d.ang, 0, .5, '18c0b4').cuffs('ffe34a').hem('17171c').zipper('ffe34a')
def camo(d, m, cs, f=9):
    q = d.p + .05 * np.stack([noise(d.p, 14), noise(d.p + 3, 14), noise(d.p + 7, 14)], 1); a, b = noise(q, f, 2), noise(q + 5, f * 1.4, 2); d.set(m, cs[0]).set(m & (a > .56), cs[1]).set(m & (b > .60), cs[2]).set(m & (a < .34), cs[3])
def w04(d): camo(d, ~d.G, ('eef1f3', 'b9c3ca', '7f8b95', 'd6dde1')); d.set(d.G, '3a4048').zipper('3a4048').cuffs('3a4048')
def w05(d):
    q = np.where(d.T | d.P, np.arctan2(d.y - d.dn * .5, d.x) * 4 / np.pi * 1.5, np.arctan2(d.y, d.out) * 3 / np.pi); q = np.where(d.P, d.ang * 3 / np.pi, q); v = np.where(d.A, d.a * 4.4, d.z / .065); m = (np.floor(q) + np.floor(v)) % 2 == 0; d.base('111114', None, '111114').set((d.T | d.A) & m, 'f2f2ee').set(d.P & m & (d.l < .35), 'f2f2ee').cuffs('c8202c').hem('c8202c').zipper('c8202c')
def w06(d): d.base('c81e22', None, '23262c').set(d.T & (np.abs(d.x) > .125) & (d.h < .75), 'f0f2f3').set(d.A & (d.a > 1.0), 'f0f2f3').band(d.A, d.a, 1.0, .05, 'dfe4e6').cuffs('23262c').zipper('f0f2f3').text('RESCUE', 'ffffff', h=.62, size=.31).text('救助', 'ffffff', back=False, h=.66, size=.07, x0=.085).band(d.P, d.l, 1.3, .06, 'dfe4e6').set(d.P & (np.abs(d.ang) < .4), 'c81e22')
def w07(d): d.base('efe6d2', None, '6a4a34').set(d.T & (d.h > .62 + .9 * d.x), 'e2752a').set(d.T & (d.h < .22 + .9 * d.x), '0f7d80').set(d.A & (d.k == 1), '0f7d80').set(d.A & (d.k == 2), 'e2752a').cuffs('efe6d2').zipper('2a2a2a').set(d.G, '0f7d80')
def w08(d): d.base('0d0d10', None, '0d0d10', '0a0a0c').set((d.T | d.A | d.P) & (np.abs((d.z * 1.0 + np.abs(d.x) * .8) % .17 - .085) < .0035), 'cfd6da').text('消灯', 'cfd6da', h=.62, size=.17).zipper('cfd6da')
def w09(d):
    s = np.sin((d.z * 46 + noise(d.p, 11, 2) * 9 + np.abs(d.x) * 14)); w = noise(d.p + 9, 6); d.base('e88a1e', None, 'e88a1e', '1b1410'); d.set(~d.G & (s > .52 + .5 * (w - .5)), '1b1410').set(d.T & d.front & (np.abs(d.x) < .07 + .02 * np.sin(d.z * 60)) & (d.h < .95), 'f6ead2').zipper('1b1410')
def w10(d): d.base('f1f3f4', None, 'e6e2d8', 'c9b89a').hem('c9b89a', .06).cuffs('c9b89a').zipper('c9b89a').set(d.T & (d.h > 1.12), 'e6e2d8')
def w11(d): n = noise(d.p, 10, 3); d.base('f6c93a', None, '3b2a1c', '3b2a1c'); d.mix(d.T | d.A, sm(.52, .72, n), 'c47a1c').mix(d.T | d.A, sm(.62, .74, noise(d.p + 4, 18, 2)) * .7, 'fff0a0').zipper('8a4a10')
def w12(d):
    g = np.clip(d.z / 1.5, 0, 1)[:, None]; d.c = hx('0a1030') * g + hx('2a4c8c') * (1 - g); a, _, i = cells(d.p, 24); d.set(~d.G & (a < .10 + .10 * i) & (i > .35), 'f6f2d0'); r = np.hypot(d.x - .05, (d.h - .74) * d.hm); r2 = np.hypot(d.x - .075, (d.h - .77) * d.hm); d.set(d.T & ~d.front & (r < .062) & (r2 > .055), 'ffe9a0').set(d.G, '0a1030').zipper('c8b060')
def w13(d):
    zs = np.interp(d.z, [.2, .75, 1.0, 1.2, 1.4], [0, 1, 2, 3, 4]); cs = np.stack([hx(c) for c in ('2a1a4a', '7a2a6a', 'e0503a', 'f79a3a', 'ffd98a')]); i = np.clip(zs.astype(int), 0, 3); f = (zs - i)[:, None]; d.c = cs[i] * (1 - f) + cs[i + 1] * f; d.set(d.G, '2a1a4a').zipper('2a1a4a')
def w14(d): n = noise(d.p, 12, 3); d.base('ecd2a0', None, 'ecd2a0', 'f4ead6'); b = np.where(d.A, d.a / 1.9, np.where(d.P, d.l / 2.1, (d.h + .1) / 1.2)); d.mix(~d.G, sm(.20, .32, b + .10 * n) * (1 - sm(.70, .82, b + .10 * n)) * (.55 + .6 * n), '9a5420').mix(~d.G, sm(.60, .72, noise(d.p + 8, 26, 2)) * .5, '6a3210')
def w15(d): n = noise(d.p, 5, 2); d.base('d9a528', None, 'c8921c', '2a2014').mix(d.T | d.A | d.P, sm(.45, .7, n), 'fbe08a').mix(d.T | d.A | d.P, sm(.55, .35, n) * .5, '8a5a10').zipper('fff4c8')
def w16(d): a, b, i = cells(d.p, 21, 4); d.base('e8481a', None, '201c1c', '201c1c'); m = d.T | d.A; d.mix(m, sm(.62, .15, a), 'ff8a3a').mix(m, sm(.22, .12, np.sqrt(np.maximum(a * a - 0, 0))), 'ffd0a0').mix(m, sm(.10, .0, b - a), 'a8280c')
def denim(d, m, c='2c4a78'): d.set(m, c); d.mix(m, .35 * noise(d.p, 40, 2) + .25 * sm(.5, .8, noise(d.p, 7)), 'a8bcd8')
def bib(d, c, strap=None): d.set(d.T & (d.h < .52) & (np.abs(d.x) < .115 + (d.h < .16) * 1.), c).set(d.T & (np.abs(np.abs(d.x) - .085) < .016) & (d.h >= .50) & (d.h < 1.0), strap or c)
def w17(d): d.base('8d9298', None, '2c4a78', '2a2d33').mix(d.T | d.A, sm(.4, .8, noise(d.p, 60)) * .35, 'c4c8cc').cuffs('6d7278').hem('6d7278').text('SILENT', '2a2d33', back=False, h=.62, size=.21); denim(d, d.P)
def w18(d):
    r = np.sqrt(d.x ** 2 + ((d.h - .5) * d.hm) ** 2 + (d.y * .4) ** 2); a = np.arctan2((d.h - .5) * d.hm, d.x); r = np.where(d.A, .16 + d.a * .13, r); q = (r * 22 + a * 1.2 + noise(d.p, 13, 2) * 3.2) % 5; cs = np.stack([hx(c) for c in ('ff4f7b', 'ffb52e', 'fff27a', '3cc6a0', '4a6ae0')]); i = q.astype(int) % 5; f = sm(.55, 1, q % 1)[:, None]; d.base('ffffff', None, 'ece6d8', '4a6ae0'); m = d.T | d.A; d.set(m, cs[i] * (1 - f) + cs[(i + 1) % 5] * f); d.mix(m, sm(.60, .75, noise(d.p, 24, 2)) * .5, 'ffffff')
def plaid(d, m, c0, c1, c2, w=.052):
    u = np.where(d.A, np.arctan2(d.y, d.out) * .075, np.arctan2(d.y - .012, d.x) * .17); v = np.where(d.A, d.a * .26, d.z); a, b = (u / w % 2 < 1), (v / w % 2 < 1); d.set(m, c0).set(m & (a ^ b), c1).set(m & a & b, c2)
def w19(d): d.base('b01c22', None, '6a4526', '3a2a1c'); plaid(d, d.T | d.A, 'c2242a', '701216', '140c0c'); bib(d, '6a4526', '4a2f18')
def w20(d): d.base('dfe3e0', None, '5c7264', 'd8c39a'); bib(d, '5c7264', '43564a'); d.cuffs('43564a').text('配管', 'f2c230', back=False, h=.33, size=.09).band(d.P, d.l, 1.0, .16, '43564a').mix(d.P | d.T, sm(.66, .78, noise(d.p, 8, 3)) * .5, '3a3228')
def w21(d): v = np.where(d.A, d.a * .27 + .02, d.z); d.base('f3efe4', None, '22355c', '22355c').set((d.T | d.A) & (v / .062 % 1 < .5) & (d.h < 1.0), '22355c').set(d.T & (d.h > 1.0), 'd23a30').cuffs('d23a30')
def w22(d): a, b, i = cells(d.p + .012 * noise(d.p, 40)[:, None], 19, 2); m = d.T | d.A; d.base('d9a45a', None, '15110e', '15110e').mix(m, sm(.30, .20, a), 'a8682a').set(m & (a > .24) & (a < .43) & (noise(d.p + 2, 36) > .42), '1c120c').hem('15110e').cuffs('15110e')
def w23(d): a, _, i = cells(d.p, 15, 7); d.base('1f8a5c', None, 'f1ead8', 'f1ead8').set((d.T | d.A) & (a < .27), 'fdf6e4').hem('f1ead8').cuffs('f1ead8')
def w24(d): d.base('7a1626', None, '7a1626', '1c1c20').set(d.A & (np.abs(d.out - .05) < .06) & (np.abs(d.y - d.dn) < .035) & (np.abs(np.abs(d.y - d.dn) - .02) < .009), 'ffffff').set(d.P & (np.abs(np.abs(d.ang) - .30) < .13), 'ffffff').zipper('ffffff').hem('4e0d18').cuffs('4e0d18').text('3年B組', 'ffffff', back=False, h=.68, size=.10, x0=.08).text('雪高', 'ffffff', h=.62, size=.19)
def w25(d): d.base('f1f3f2', None, '3a4654', '8fc8c0').set(d.T & d.front & (np.abs(d.x) < .045 * np.clip((d.h - .45) / .5, 0, 1) + .004), '3a4654').set(d.T & d.front & (np.abs(np.abs(d.x) - .10) < .045) & (np.abs(d.h + .05) < .015), 'b8c0c0').set(d.T & d.front & (np.abs(d.x - .10) < .035) & (np.abs(d.h - .60) < .008), 'b8c0c0').text('ネリテック研究所', '2c5a8a', h=.78, size=.30)
def w26(d): d.base('1c2f6a', None, 'eceae2', '1c2f6a'); m = d.T & ~d.front; r = np.hypot(d.x, (d.h - .52) * d.hm); d.set(m & (r < .135), 'f4f1e6').text('祭', 'c81e22', h=.52, size=.21).set(d.T & d.front & (np.abs(d.x) < .035), 'f4f1e6').set(d.T & (d.h < .0) & (((np.arctan2(d.y, d.x) * 5) % 2 < 1) ^ (((d.h * 9) % 2) < 1)), 'f4f1e6').cuffs('f4f1e6').band(d.T, d.h, .16, .035, 'c81e22')
def w27(d): f = '%s' % 'f6f4f0'; d.base('c21a20', None, 'c21a20', '18181a').set(d.T & d.front & (np.abs(d.x) < .032), f).hem(f, .13).set(d.A & (d.a > 1.70), f).set(d.T & (d.h > 1.0), f).band(d.T, d.h, .20, .06, '18181a').set(d.T & d.front & (np.abs(d.x) < .035) & (np.abs(d.h - .20) < .075) & ~((np.abs(d.x) < .02) & (np.abs(d.h - .20) < .04)), 'e8c040')
def w28(d): d.base('7a2430', None, '6a5a48', '3a2a24'); plaid(d, d.T | d.A, '8a2a38', '3a2030', 'c89a4a', .045); d.set(d.T & (np.abs(d.x) < .045) & d.front, '18141a').set(d.T & (d.h > 1.0), '18141a').cuffs('18141a')
def w29(d): d.base('f4f3ee', None, 'f4f3ee', '141418').text('静寂滑走', 'b01620', h=.40, size=.13, vert=True, stroke='d8a838').set(d.T & d.front & (np.abs(d.x) < .012), 'd8a838').band(d.A, d.a, 1.6, .05, 'd8a838').hem('b01620', .05).set(d.A & (np.abs(d.a - .35) < .10) & (d.out > .03), 'b01620').set(d.P & (np.abs(d.ang) < .16), 'd8a838')
def w30(d):
    g = np.clip((d.h + .4) / 1.4, 0, 1)[:, None]; d.base('10204c', None, 'c8d0d8', 'c8d0d8'); m = d.T; d.set(m, hx('0a1230') * (1 - g) + hx('24418a') * g); xx, zz = np.abs(d.x), (d.h - .52) * d.hm; d.set(m & ((xx < .017) & (np.abs(zz + .03) < .16) | (np.abs(zz - .035) < .017) & (xx < .10)), 'f0cf6a').hem('f0cf6a', .05).set(m & d.front & (np.abs(xx - .03) < .006) & False, 'f0cf6a').set(d.A & (d.a < .55), 'c8d0d8').band(d.A, d.a, .55, .04, 'f0cf6a').band(d.A, d.a, .28, .02, '7a8490').cuffs('f0cf6a').band(d.P, d.l, 1.0, .12, '9aa4ae').set(d.T & (d.h > 1.0), 'c8d0d8')
KIND = dict([(f'w{i:02d}', 'shell') for i in range(1, 10)] + [(f'w{i:02d}', 'down') for i in range(10, 17)] + [(f'w{i:02d}', 'hood') for i in range(17, 25)] + [(f'w{i:02d}', 'coat') for i in range(25, 31)])
def work(a):
    who, kind = a; ids = [k for k, v in KIND.items() if v == kind and (not ONLY or k in ONLY)]
    if not ids: return
    key = f'{who}_{kind}'; d = D(key); d.hm = .525 if who == 'gatasu' else .507; Image.open(f'{WK}/{key}_normal.png').convert('RGB').save(f'{OUT}/n_{key}.webp', quality=82, method=6); fab = .90 + .14 * noise(d.p, 55, 2) + .06 * (noise(d.p, 5) - .5); ao = .30 + .78 * np.clip(d.ao, 0, 1) ** 1.15
    for i in ids: d.c = np.zeros((d.n, 3), np.float32); globals()[i](d); c = np.clip(d.c * (fab * ao)[:, None], 0, 1); Image.fromarray((c * 255 + .5).astype(np.uint8).reshape(N, N, 3)).save(f'{OUT}/{i}_{who[0]}.webp', quality=80, method=5)
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex: list(ex.map(work, [(w, k) for k in ('shell', 'down', 'hood', 'coat') for w in ('gatasu', 'chinko')]))

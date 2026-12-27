"""猫の毛の模様と目を描く。python paint.py <作業フォルダ（cat_mesh.pkl がある所）> <書き出し先> [名前...]
体を開いた絵（UV）の 1 点ずつについて、その点が体のどこか（位置・部位）を求めて、縞・ぶち・白い所・毛の流れを式で塗る。
座標：正面 -Y、上 +Z、左 +X（メートル）。作者 Chikuwa1014"""
import sys, os, pickle, math, zlib
import numpy as np
from PIL import Image, ImageFilter

EX, EZ, ER = .0335, .3045, .0190                      # 目の位置（cfg.py の EYE_*。頭は 6mm 上がっている）

def dummy(p): Image.new('RGB', (2, 2), (255, 255, 255)).save(p); return p
def c3(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255
def sm(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise3(P, seed=0):
    """なめらかな 3 次元のでたらめ（-1〜1）"""
    r = np.random.RandomState(seed); T = r.rand(4096).astype(np.float32); i = np.floor(P).astype(np.int64); f = (P - i).astype(np.float32); f = f * f * (3 - 2 * f); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                h = ((i[:, 0] + a) * 73856093 ^ (i[:, 1] + b) * 19349663 ^ (i[:, 2] + c) * 83492791) & 4095
                out = out + T[h] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
    return out * 2 - 1

def raster(m, N):
    """UV の絵の各点に、体の上の位置・部位・面の番号を割りあてる"""
    V = np.array(m['V'], np.float32); pos = np.zeros((N, N, 3), np.float32); nrm = np.zeros((N, N, 3), np.float32); fid = -np.ones((N, N), np.int32); par = np.zeros((N, N), np.float32); edge = np.ones((N, N), np.float32); near = np.full((N, N), 9., np.float32)
    for k, (f, cell, mat) in enumerate(m['F']):
        if mat: continue
        uv = np.array(m['UV'][k], np.float32) * N; uv[:, 1] = N - uv[:, 1]; p = V[list(f)]; q = np.array([m['par'].get(i, 0) for i in f], np.float32)
        n = np.cross(p[1] - p[0], p[2] - p[0]); n /= np.linalg.norm(n) + 1e-12
        a, b, c = uv; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-6: continue
        x0, y0 = np.floor(uv.min(0) - 4).astype(int).clip(0, N - 1); x1, y1 = np.ceil(uv.max(0) + 4).astype(int).clip(0, N - 1)
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2
        L = [np.linalg.norm(uv[(i + 1) % 3] - uv[(i + 2) % 3]) for i in range(3)]; h = [abs(d) / l for l in L]
        dist = np.minimum(np.minimum(w0 * h[0], w1 * h[1]), w2 * h[2]); out = np.maximum(0, -dist)          # 面からはみ出した分（はみ出しは 4px まで塗りのばす）
        S = np.s_[y0:y1 + 1, x0:x1 + 1]; ok = (out < 4) & (out < near[S]); w = np.stack([w0, w1, w2], -1)
        pos[S][ok] = (w @ p)[ok]; par[S][ok] = (w @ q)[ok]; nrm[S][ok] = n; fid[S][ok] = k; near[S][ok] = out[ok]; edge[S][ok] = np.clip(dist, 0, 99)[ok]
    return pos, nrm, fid, par, edge

W_ = '#fffaf2'
SK = {   # base 地・light 明るい所（口もと・胸・腹）・stripe 縞・tip しっぽの先・amt 縞の濃さ・white 白い所の形
    'orange': dict(base='#f3a344', back='#ea9335', light='#ffe6b8', stripe='#cf6d1c', tip='#c76619', ear='#eb9a3c', inn='#f0a9a0', nose='#e8828a', amt=1, paw='#ffd596'),
    'kijitora': dict(base='#b08a62', back='#9c7650', light='#ead4b0', stripe='#46342a', tip='#33261f', ear='#8d6a4a', inn='#dba79a', nose='#c4736a', amt=1, paw='#c9a57c', spine=1),
    'sabashiro': dict(base='#a3abb8', back='#929bab', light='#ffffff', stripe='#4d5566', tip='#474f5f', ear='#8b94a4', inn='#f0b9bc', nose='#e59aa6', amt=1, paw='#ffffff', white='saba'),
    'calico': dict(base=W_, back=W_, light=W_, stripe='#e88f35', tip='#e88f35', ear='#e88f35', inn='#f4b4ac', nose='#ec8f9a', amt=0, paw=W_, white='calico'),
    'hachiware': dict(base='#34323c', back='#2c2a33', light=W_, stripe='#26242c', tip='#2a2831', ear='#2c2a33', inn='#dc9aa4', nose='#e58c98', amt=.5, paw=W_, white='hachi'),
    'white': dict(base='#fdf8ef', back='#f7f0e4', light='#ffffff', stripe='#efe3d0', tip='#f5ead9', ear='#f9f1e4', inn='#f7bcc0', nose='#f093a0', amt=.6, paw='#ffffff'),
    'gray': dict(base='#8795aa', back='#76859b', light='#b7c3d2', stripe='#64738a', tip='#5a687e', ear='#6d7b91', inn='#d5a5b2', nose='#7c6a7a', amt=.7, paw='#9fadbf'),
    'black': dict(base='#33323d', back='#2a2933', light='#42414e', stripe='#23222b', tip='#23222b', ear='#292831', inn='#83606e', nose='#57434f', amt=.7, paw='#3a3945'),
    # ここから下は、子猫にだけ出る模様（β0.3.0）
    'chashiro': dict(base='#f3a344', back='#ea9335', light='#fffaf2', stripe='#cf6d1c', tip='#c76619', ear='#eb9a3c', inn='#f4b4ac', nose='#ec8f9a', amt=1, paw='#fffaf2', white='saba'),
    'kijishiro': dict(base='#b08a62', back='#9c7650', light='#fffaf2', stripe='#46342a', tip='#33261f', ear='#8d6a4a', inn='#f0b0a8', nose='#e0858c', amt=1, paw='#fffaf2', white='hachi'),
    'cream': dict(base='#f8ddb0', back='#f2cf9a', light='#fff6e2', stripe='#e6b678', tip='#dfa968', ear='#efc68e', inn='#f5b9b0', nose='#ee9a9e', amt=.8, paw='#fff3da'),
    'sabi': dict(base='#3a3138', back='#30282f', light='#5a4336', stripe='#d5782f', tip='#d5782f', ear='#352c33', inn='#b57c7c', nose='#6b4a50', amt=0, paw='#8a5533', white='sabi'),
    'redpoint': dict(base='#fff3df', back='#fbe6c8', light='#fffaf0', stripe='#f3cf9f', tip='#e59a4e', ear='#e8a055', inn='#f5b9b0', nose='#ee9a9e', amt=.25, paw='#eeb273', white='point', pt='#e8a157'),
    # 島に住む猫（β0.4.0 でふやした 7 匹）
    'siam': dict(base='#f6e8d2', back='#ead6b8', light='#fff6e6', stripe='#e0c8a6', tip='#4a3630', ear='#46332e', inn='#c99a92', nose='#5a4038', amt=.15, paw='#5b443b', white='point', pt='#4e3932'),
    'ushi': dict(base=W_, back=W_, light=W_, stripe='#2d2b34', tip='#2d2b34', ear='#2d2b34', inn='#f2b0ae', nose='#ec8f9a', amt=0, paw=W_, white='ushi'),
    'bengal': dict(base='#dba052', back='#cb8a3c', light='#fbe6bd', stripe='#4a2c1b', tip='#2f1d14', ear='#b67c3a', inn='#e0a592', nose='#b8655a', amt=.0, paw='#e3b272', white='rosette'),
    'silver': dict(base='#d3d7de', back='#c0c6d0', light='#ffffff', stripe='#3e444f', tip='#343a45', ear='#aab1bd', inn='#f0b9bc', nose='#cf7f7c', amt=1, paw='#e6e9ee', spine=1),
    'abi': dict(base='#b9743f', back='#9a5a2d', light='#e9b27d', stripe='#8a4d27', tip='#3d241a', ear='#8a4f2b', inn='#dc9f8c', nose='#b05f50', amt=.22, paw='#c98a55', spine=1),
    'usumike': dict(base=W_, back=W_, light=W_, stripe='#f0c48e', tip='#f0c48e', ear='#f0c48e', inn='#f6bdb8', nose='#f09aa4', amt=0, paw=W_, white='calico', patch='#98a2b4'),
    'choco': dict(base='#7a4e38', back='#683f2c', light='#93634a', stripe='#5a3525', tip='#56321f', ear='#613a29', inn='#b98476', nose='#5e3a30', amt=.5, paw='#87583f'),
}
def bands(ph, w, aa): d = np.abs(ph - np.floor(ph) - .5); return 1 - sm(d, w * .5 - aa, w * .5 + aa)

def paint(name, m, R, seed):
    pos, nrm, fid, par, edge = R; ok = fid >= 0; P = pos[ok]; Nn = nrm[ok]; F = fid[ok]; t = par[ok]; ed = edge[ok]; s = SK[name]; x, y, z = P.T; ax = np.abs(x)
    parts = np.array(m['FP']); cells = np.array([f[1] or '' for f in m['F']]); pt = parts[F]; cl = cells[F]; C = {k: c3(v) for k, v in s.items() if isinstance(v, str) and v.startswith('#')}
    body = (pt == 'body') | (pt == 'neck'); head = pt == 'head'; leg = np.char.find('HF', '') == 0; hind = np.char.startswith(pt, 'H'); fore = np.char.startswith(pt, 'F'); leg = hind | fore; tail = pt == 'tail'
    n1 = noise3(P * 26, seed); n2 = noise3(P * 60, seed + 1); n3 = noise3(P * np.array([16, 13, 16]), seed + 2)
    col = np.tile(C['base'], (len(P), 1))
    def put(mask, c): 
        nonlocal col; mask = np.clip(mask, 0, 1)[:, None]; col = col * (1 - mask) + (c if getattr(c, 'ndim', 1) == 2 else np.asarray(c)[None]) * mask
    top = sm(z, .20, .27) * body + sm(z, .32, .38) * head; put(top * .85, C['back'])
    # ---- 明るい所：胸・腹・口もと・目のまわり・足先 ----
    lt = np.zeros(len(P), np.float32)
    lt = np.where(body, np.maximum(1 - sm(z + n1 * .010, .128, .146), sm(-(y) + n1 * .012, .098, .116) * (1 - sm(z + ax * .5 + n1 * .01, .235, .262))), lt)
    lt = np.where(head, np.maximum(sm(-y, .188, .204) * (1 - sm(z + ax * .25 + n1 * .003, .286, .297)), 1 - sm(z + n1 * .006, .252, .266)), lt)
    lt = np.where((pt == 'muzzle') | (pt == 'jaw'), 1, lt)
    put(lt, C['light'])
    put(leg * (1 - sm(z + n1 * .008, .030, .044)), C['paw'])
    dE = np.sqrt(((ax - EX) / (ER * 1.12)) ** 2 + ((z - EZ) / (ER * .99)) ** 2); fr = head & (y < -.13)
    put(fr * (1 - sm(dE, 1.20, 1.50)) * (.38 if C['base'].mean() > .3 else 0), C['light'] * .5 + C['base'] * .5)
    # ---- 縞 ----
    st = np.zeros(len(P), np.float32); aa = .035
    dn = np.clip((.275 - z) / .15, 0, 1)                                             # 背中 0 → 腹 1
    ph = (y + .42 * z) / .058 + n1 * .20; wd = (.56 + .10 * n2) * (1 - dn ** 1.7) - .02
    b = bands(ph, wd, aa); b2 = bands(ph + .5, .20 * sm(dn, .25, .5) * (1 - sm(dn, .75, .95)), aa)            # 大きい縞のあいだに、脇腹の短い縞
    st = np.where(body, np.maximum(b, b2) * (1 - lt), st)
    if s.get('spine'): st = np.where(body, np.maximum(st, (1 - sm(ax, .007, .010)) * (z > .22) * (Nn[:, 2] > .2)), st)
    up = sm(z, .110, .135); lg = bands(z / .036 + n1 * .30 + (ax - .045) * 4, .46 + .12 * n2 - .25 * sm(-Nn[:, 1], .3, .9), .05); th = bands(ph + .1, .50 * (1 - sm(-z, -.17, -.115)), aa)
    st = np.where(hind, np.where(z > .125, th, lg * sm(z, .040, .050)), st); st = np.where(fore, lg * sm(z, .040, .050) * (1 - sm(z, .150, .175)), st)
    st = np.where(tail, np.maximum(bands(t * .98 + n1 * .12, .50, .05), sm(t, 7.55, 7.7)), st)
    hz = sm(z, .317, .352); xx = x / (.62 + .55 * hz)                                       # ひたい：目の間から頭のうしろへ、ひろがる 5 本
    fh = np.zeros(len(P), np.float32)
    for q, w, lo in ((0, .0036, .318), (.0155, .0034, .322), (-.0155, .0034, .322), (.0330, .0040, .336), (-.0330, .0040, .336)):
        hw = w * sm(z, lo - .006, lo + .026) * (1 + .25 * n2); fh = np.maximum(fh, 1 - sm(np.abs(xx - q - n1 * .0012), hw - .0007, hw + .0007))
    fh *= (hz > 0) & (y > -.200)
    ck = np.zeros(len(P), np.float32)
    for z0, k, y0, y1, w in ((.303, .30, -.168, -.108, .0042), (.283, .16, -.172, -.112, .0044), (.264, .02, -.165, -.118, .0036)):       # ほお：目じりから後ろへ
        u = np.clip((y - y0) / (y1 - y0), 0, 1); hw = w * np.sin(math.pi * np.clip(u * .9 + .06, 0, 1)) * (1 + .2 * n2); ck = np.maximum(ck, (1 - sm(np.abs(z - (z0 + k * (y - y0) + n1 * .0015)), hw - .0008, hw + .0008)) * (y > y0) * (y < y1))
    ck *= ax > .046; bk = bands((y + .25 * z) / .036 + n1 * .2, .45, .05) * (y > -.128) * (z > .335)
    st = np.where(head, np.maximum(np.maximum(fh, ck), bk * (ax > .012)), st)
    put(st * s['amt'], C['stripe']); put(tail * sm(t, 7.55, 7.7), C['tip'])
    # ---- 白い所・ぶち ----
    wh = s.get('white'); WH = c3('#fffaf3')
    if wh in ('hachi', 'saba'):
        wide = .50 if wh == 'hachi' else .36
        f = (head & (y < -.125)) * (1 - sm(ax - (.004 + np.clip(.352 - z, 0, 1) * wide) + n2 * .0012, -.0008, .0008)); f = np.maximum(f, (pt == 'muzzle') | (pt == 'jaw') | (head & (z < .262)))
        bz = .150 if wh == 'hachi' else .172
        f = np.maximum(f, body * np.maximum(1 - sm(z + n1 * .016, bz - .001, bz + .001), (y < -.088 + n1 * .012) * (z < .262)))
        f = np.maximum(f, fore * (1 - sm(z + n1 * .012, *((.074, .076) if wh == 'hachi' else (.168, .170))))); f = np.maximum(f, hind * (1 - sm(z + n1 * .012, *((.058, .060) if wh == 'hachi' else (.090, .092)))))
        put(f, WH)
        if wh == 'hachi': put(tail * sm(t + n1 * .2, 7.9, 7.95), WH)
    PC = c3(s.get('patch', '#34303a'))
    if wh == 'calico':
        o = sm(n3 + .25 * n1, .10, .125); k = sm(noise3(P * np.array([13, 11, 13]) + 7.7, seed + 9) + .25 * n1, .12, .145); zone = body * sm(z + n1 * .02, .176, .182) + hind * sm(z + n1 * .02, .120, .126)
        put(o * zone, C['stripe']); put(k * zone, PC); put(tail * bands(t * .30 + .1 + n1 * .1, .55, .02), C['stripe']); put(tail * bands(t * .30 + .55 + n1 * .1, .42, .02), PC)
        hf = head * sm(z + ax * .20 + n1 * .010, .318, .321); put(hf * (x > .008 + n2 * .002), C['stripe']); put(hf * (x < -.012 + n2 * .002), PC); put(head * (x < -.052 + n1 * .01) * (z > .28), PC)
    if wh == 'point':                                                                    # ポイント：耳・顔のまん中・足先・しっぽだけ濃い
        pc = C['pt']; put(tail * sm(t, .2, 2.2) * .95, pc); put(leg * (1 - sm(z + n1 * .012, .045, .105)) * .95, pc)
        put(((pt == 'muzzle') | (pt == 'jaw')) * .88, pc); put(fr * (1 - sm(np.hypot(ax / .050, (z - .288) / .052) + n1 * .06, .62, 1.05)) * .85, pc)
    if wh == 'ushi':                                                                     # 牛柄：白に、大きな黒いぶち
        k = sm(noise3(P * np.array([11, 9.5, 11]) + 3.3, seed + 4) + .16 * n1, .06, .075); put(k * (body * sm(z + n1 * .02, .165, .170) + hind * sm(z, .115, .120)), C['stripe']); put(tail * 1., C['stripe'])
        put(head * sm(z + ax * .10 + n1 * .008, .322, .325) * (ax > .010 + n2 * .002), C['stripe'])
    if wh == 'rosette':                                                                  # ベンガル：ふちの黒い、豹のような輪の形
        r1 = noise3(P * np.array([52, 44, 52]), seed + 3) + .12 * n2; up = body * sm(z, .150, .175) + (hind | fore) * sm(z, .060, .085) + head * sm(z, .322, .335)
        put(up * sm(r1, .10, .17), C['stripe']); put(up * sm(r1, .40, .50) * (body | hind), C['back'] * .82); put(tail * bands(t * .98 + n1 * .12, .5, .05), C['stripe'])
    if wh == 'sabi':                                                                     # さび：黒の地に、細かい茶のまだら
        k = sm(noise3(P * np.array([34, 30, 34]), seed + 3) + .55 * n2, .10, .16); put(k * (body | leg | tail | head) * .92, C['stripe']); put(head * (y < -.125) * sm(x + n2 * .002, .004, .006) * (z > .285) * (z < .345) * .85, C['stripe'])
    # ---- 目のふち・鼻・口・耳・ひげ・足の指 ----
    ln = c3('#3a2522'); put(fr * (1 - sm(dE, .98, 1.07)) * sm(dE, .80, .98) * .16, ln if name not in ('white',) else c3('#7a5850'))
    put(fr * (1 - sm(np.abs(z - (EZ + .004 + (ax - EX - ER) * .55)), .0008, .0020)) * (ax > EX + ER * .9) * (ax < EX + ER * 1.55) * .8, ln)                # 目じり
    put((pt == 'jaw') * (Nn[:, 2] > .35), c3('#a34f55'))                                       # 口の中
    def cc(nm): return cl == nm
    put(cc('nose') * 1., C['nose']); put(cc('nose') * sm(z, .2795, .284) * .35, np.ones(3)); put(cc('mline') * 1., ln * .7 + C['nose'] * .3); put(cc('whisker') * 1., c3('#fffdf6') if name != 'white' else c3('#d9d2c6'))
    if wh == 'calico': put(cc('ear_out') * (x < 0), PC); put(cc('ear_out') * (x > 0), C['ear'])
    else: put(cc('ear_out') * 1., C['ear'])
    put(cc('ear_out') * sm(z, .405, .425) * .6 * (s['amt'] > 0), C['tip']); put(cc('ear_in') * 1., C['inn']); put(cc('ear_in') * (1 - sm(z, .355, .395)) * .45, C['inn'] * .72); put(cc('ear_fur') * 1., C['light'] * .5 + .5)
    for sx, k in ((-1, .034), (1, .034), (-1, .041), (1, .041)):
        isf = fore if k == .034 else hind; yf = -.103 if k == .034 else .128
        for d in (-.0072, .0072): put(isf * (np.sign(x) == sx) * (1 - sm(np.abs(ax - k - d), .0005, .0013)) * (y < yf) * (z < .036) * .62, col * .45)
        put(isf * (np.sign(x) == sx) * (1 - sm(np.abs(z - .037 - n2 * .001), .0004, .0016)) * (y < yf + .012) * .22, col * .5)
    dots = ((pt == 'muzzle') & (y < -.206)) * 1.                                                                   # ひげの根もとの点
    for a, b in ((.0165, .268), (.021, .2725), (.0225, .2655), (.0165, .2755)): put(dots * (1 - sm(np.hypot(ax - a, z - b), .0006, .0012)) * .5, col * .5)
    # ---- 毛の流れ・面ごとの明るさ・面のふち ----
    fur = noise3(P * np.array([520, 105, 420]), seed + 5) * .5 + noise3(P * np.array([900, 190, 700]), seed + 6) * .5; vert = noise3(P * np.array([560, 560, 110]), seed + 7); fur = np.where(leg | tail, vert, fur)
    skin = cc('nose') | cc('ear_in') | cc('mline') | cc('whisker'); dark = col.mean(1) < .3
    r = np.random.RandomState(seed).uniform(-1, 1, len(m['F']))[F]
    k = 1 + np.where(skin, .0, fur * .060) + r * .035 + np.where(skin, 0, (1 - sm(ed, .6, 2.6)) * np.where(dark, .16, .055))
    k *= 1 - .22 * (1 - sm(z, .10, .17)) * body - .12 * leg * sm(z, .13, .19) * (np.sign(x) * Nn[:, 0] < -.2)                       # 腹の下・脚の内側は少し暗く
    col = np.clip(col * k[:, None] + np.where(dark, fur * .012 + r * .010, 0)[:, None], 0, 1)
    N = len(fid); img = np.zeros((N, N, 3), np.float32); img[:] = C['base']; img[ok] = col
    return Image.fromarray((img * 255).round().astype(np.uint8))

def eye(kind, path, N=256):
    """目：ふちどり・虹彩のすじ・たて長の瞳・映りこみ。左右 2 枚ならび"""
    lo, hi = {'gold': ('#a8881c', '#f4e06a'), 'green': ('#2f8a58', '#a9e889'), 'blue': ('#2f6fc0', '#a6dcff')}[kind]; S = N * 3; yy, xx = np.mgrid[0:S, 0:S]; X = (xx + .5) / S * 2 - 1; Y = 1 - (yy + .5) / S * 2; out = Image.new('RGB', (N * 2, N))
    for side in (0, 1):
        s = 1 if side == 0 else -1; r = np.hypot(X, Y); a = np.arctan2(Y, X); img = np.tile(c3('#2a1a1c'), (S, S, 1)); ir = 1 - sm(r, .865, .885)
        g = sm(-Y, -.75, .85); streak = (np.sin(a * 46) * .5 + np.sin(a * 83 + 1) * .5) * sm(r, .35, .6) * .055
        c = c3(lo) * (1 - g[..., None]) + c3(hi) * g[..., None]; c = c * (1 + streak[..., None]) * (1 - .38 * sm(r, .62, .88))[..., None]; c = c + (c3(hi) - c) * (.35 * (1 - sm(np.abs(r - .52), .02, .16)) * sm(-Y, -.3, .5))[..., None]
        img = img * (1 - ir[..., None]) + c * ir[..., None]
        px = X + .03 * s; pu = 1 - sm(np.hypot(px / .43, (Y - .02) / .66), .97, 1.02); img = img * (1 - pu[..., None]) + c3('#0f0b10') * pu[..., None]
        img *= (1 - .42 * sm(Y, .30, .80) * ir)[..., None]                                            # 上まぶたの影
        for hx, hy, hr, al in ((-.22, .34, .185, 1), (.24, -.36, .085, .9), (.02, .50, .05, .7)): h = (1 - sm(np.hypot(X - hx, (Y - hy) * .92), hr - .02, hr + .02)) * al; img = img * (1 - h[..., None]) + h[..., None]
        out.paste(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((N, N), Image.LANCZOS), (side * N, 0))
    out.save(path, optimize=True)

if __name__ == '__main__':
    work, out = sys.argv[1:3]; names = sys.argv[3:] or list(SK); m = pickle.load(open(work + '/cat_mesh.pkl', 'rb')); big = raster(m, 1536)
    for n in names:
        if n not in SK: raise SystemExit('模様の名前が違う: ' + n)
        im = paint(n, m, big, 11 + zlib.crc32(n.encode()) % 97); size = 1024 if n == 'orange' else 512
        im.resize((size, size), Image.LANCZOS).save(f'{out}/cat_{n}.jpg', quality=88 if n == 'orange' else 86, subsampling=0); print(n, os.path.getsize(f'{out}/cat_{n}.jpg'))
    if not sys.argv[3:]:
        for k in ('gold', 'green', 'blue'): eye(k, f'{out}/eye_{k}.png')

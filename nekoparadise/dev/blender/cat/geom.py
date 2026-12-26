"""猫のメッシュ（ローポリ）を数値で作る（v3）。
v3：輪を並べた筒（tube）に「輪ごとに半周ずらす・角度と半径と位置を少しずらす」を足し、輪と輪の間を角度順に三角形でつないで
不規則な三角分割にする（小さめの三角形がたくさんある「ファセット」感）。縞・部位の色は、面の重心の位置で決める（縞が面に沿ってギザギザになる）。
面ごとに 8 段階の明るさ（±4%）をばらつかせる（パレットのマス = 明るさ段 * 32 + 部位）。"""
import math, numpy as np
from cfg import *

RNG = np.random.RandomState(20261211)

class Mesh:
    def __init__(self):
        self.V = []; self.W = []      # 頂点位置、骨の重み dict
        self.F = []                   # (頂点idx タプル, セル名 or None, 材質 0=パレット 1=目, uv, 明るさ段)
        self.grp = {}
        self.part = ''; self.FP = []; self.par = {}     # β0.2.0：面ごとの部位の名前と、頂点ごとの「筒の何番目か」（模様を描くときに使う）
    def vert(self, p, w):
        self.V.append(tuple(float(x) for x in p)); self.W.append(w); return len(self.V) - 1
    def face(self, idx, cell, mat=0, uv=None, shade=None):
        if mat == 0 and shade is None: shade = int(RNG.randint(0, NSHADE))
        self.F.append((tuple(idx), cell, mat, uv, shade)); self.FP.append(self.part)

def _norm(v):
    n = np.linalg.norm(v); return v / n if n > 1e-12 else v

def smooth(t, a, b):
    x = min(max((t - a) / (b - a), 0.0), 1.0); return x * x * (3 - 2 * x)

def densify(arr, sub):
    """Catmull-Rom で細かくする。arr: (n, k)。sub: 各すきまの分割数（整数 or リスト）。返す: 細かい列, 元の番号に対する小数の位置"""
    arr = np.asarray(arr, float); n = len(arr); out = []; par = []
    for i in range(n - 1):
        s = sub[i] if isinstance(sub, (list, tuple)) else sub
        p0 = arr[max(i - 1, 0)]; p1 = arr[i]; p2 = arr[i + 1]; p3 = arr[min(i + 2, n - 1)]
        for k in range(s):
            t = k / s
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)); par.append(i + t)
    out.append(arr[-1]); par.append(n - 1)
    return np.array(out), np.array(par)

def tube(M, st, segs, vref, cellf, wf, sub=2, jit=(0.15, 0.018, 0.11), calm=None, mod=None, stagger=True, minr=0.0009):
    """st: [(x, y, z, ru, rv)]（半径 0, 0 の端 = 頂点 1 つ）。ru = X 方向、rv = もう一方の半径。
    cellf(fc, par, cen) -> セル名。wf(par, pos) -> {骨: 重み}。calm(par) > 0.5 の輪はずらさない（足先）。
    mod(par, 角度(度, v 方向から)) -> 半径の倍率（指の溝）。"""
    D, PAR = densify(st, sub); m = len(D); pts = D[:, :3]; RU = np.maximum(D[:, 3], 0); RV = np.maximum(D[:, 4], 0)
    pole0 = st[0][3] < 1e-9 and st[0][4] < 1e-9; pole1 = st[-1][3] < 1e-9 and st[-1][4] < 1e-9
    X = np.array([1.0, 0, 0]); vref = np.array(vref, float); sgn = None
    rings = []; vpar = {}
    for i in range(m):
        T = _norm(pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]); v = _norm(np.cross(X, T))
        if sgn is None: sgn = 1.0 if v @ vref >= 0 else -1.0
        v = v * sgn
        isP = (i == 0 and pole0) or (i == m - 1 and pole1)
        if isP:
            k = M.vert(pts[i], wf(PAR[i], pts[i])); vpar[k] = PAR[i]; rings.append(('P', k)); continue
        c = 1.0 if (calm is not None and calm(PAR[i]) > 0.5) else 0.0
        nxt = pts[min(i + 1, m - 1)] if i + 1 < m else pts[i - 1]
        gap = np.linalg.norm(nxt - pts[i]) or 1e-3
        dpar = abs((PAR[min(i + 1, m - 1)] - PAR[i]) or (PAR[i] - PAR[i - 1]))
        ph = 0.5 * (i % 2) if (stagger and c == 0) else 0.0
        ids = []; angs = []
        for j in range(segs):
            a = 2 * math.pi * (j + ph) / segs
            rf = 1.0; dl = 0.0
            if c == 0:
                a += jit[0] * (RNG.rand() * 2 - 1) * (2 * math.pi / segs); rf += jit[1] * (RNG.rand() * 2 - 1); dl = jit[2] * (RNG.rand() * 2 - 1) * gap
                if i == 0 or i == m - 1: dl = 0.0
            if mod is not None:
                rf *= mod(PAR[i], math.degrees(a) % 360.0)
            ru = max(RU[i] * rf, minr); rv = max(RV[i] * rf, minr)
            p = pts[i] + T * dl + X * ru * math.sin(a) + v * rv * math.cos(a)
            pv = PAR[i] + (dl / gap) * dpar
            k = M.vert(p, wf(pv, p)); vpar[k] = pv; ids.append(k); angs.append(a % (2 * math.pi))
        order = np.argsort(angs); rings.append(('R', [angs[o] for o in order], [ids[o] for o in order]))
    M.par.update(vpar)
    P = lambda k: np.array(M.V[k])
    def cen_at(par): return np.array([np.interp(par, PAR, pts[:, d]) for d in range(3)])
    def tri(a, b, c):
        pa, pb, pc = P(a), P(b), P(c); fc = (pa + pb + pc) / 3; par = (vpar[a] + vpar[b] + vpar[c]) / 3; cen = cen_at(par)
        nrm = np.cross(pb - pa, pc - pa)
        if nrm @ (fc - cen) < 0: b, c = c, b
        M.face((a, b, c), cellf(fc, par, cen))
    for i in range(m - 1):
        A, B = rings[i], rings[i + 1]
        if A[0] == 'P' and B[0] == 'P': continue
        if A[0] == 'P':
            ids = B[2]
            for j in range(len(ids)): tri(A[1], ids[j], ids[(j + 1) % len(ids)])
            continue
        if B[0] == 'P':
            ids = A[2]
            for j in range(len(ids)): tri(B[1], ids[j], ids[(j + 1) % len(ids)])
            continue
        aa, ai = A[1], A[2]; bb, bi = B[1], B[2]
        a0 = aa[0]
        bu = [x if x >= a0 else x + 2 * math.pi for x in bb]; o = np.argsort(bu); bu = [bu[k] for k in o]; bi = [bi[k] for k in o]
        au = list(aa); na, nb = len(ai), len(bi); ia = ib = 0
        for _ in range(na + nb):
            nxa = au[ia + 1] if ia + 1 < na else au[0] + 2 * math.pi
            nxb = bu[ib + 1] if ib + 1 < nb else bu[0] + 2 * math.pi
            if (nxa <= nxb and ia < na) or ib >= nb:
                tri(ai[ia % na], ai[(ia + 1) % na], bi[ib % nb]); ia += 1
            else:
                tri(ai[ia % na], bi[(ib + 1) % nb], bi[ib % nb]); ib += 1
    return rings

def _ang(fc, cen):
    """上からの角度 0..180"""
    return math.degrees(math.atan2(abs(fc[0] - cen[0]), fc[2] - cen[2]))

def stripe_body(y, z, period=0.072, frac=0.50, k=0.55, off=0.0):
    """背中から脇腹へ下りる斜めの縞（下の端が前へ寄る）。縞なら True"""
    return (((y - k * z) / period + off) % 1.0) < frac

# ---------- 部品 ----------
_BODY0 = [  # x, y, z, rx, rz   前(胸)→後(お尻)（v3 の値。v4 で _scale_body が太くして後ろを少し伸ばす）
 (0, -0.140, 0.210, 0.0000, 0.0000), (0, -0.128, 0.209, 0.0411, 0.0499), (0, -0.108, 0.207, 0.0555, 0.0666), (0, -0.075, 0.203, 0.0599, 0.0718),
 (0, -0.030, 0.198, 0.0577, 0.0697), (0, 0.020, 0.194, 0.0555, 0.0655), (0, 0.0665, 0.192, 0.0577, 0.0655), (0, 0.113, 0.192, 0.0622, 0.0697),
 (0, 0.155, 0.190, 0.0599, 0.0676), (0, 0.185, 0.188, 0.0488, 0.0541), (0, 0.203, 0.186, 0.0289, 0.0333), (0, 0.209, 0.186, 0.0000, 0.0000)]
def _scale_body(st):
    out = []
    for x, y, z, rx, rz in st:
        y2 = y if y < 0.06 else 0.06 + (y - 0.06) * BODY_REAR
        out.append((x, y2, z, rx * BODY_W * (1.05 if 0 < y < 0.15 else 1.0), rz * BODY_H))
    return out
BODY_W = 1.20; BODY_H = 1.20; BODY_REAR = 1.10
BODY_ST = _scale_body(_BODY0)
NECK_ST = [(0, -0.080, 0.222, 0.0635, 0.0635), (0, -0.092, 0.248, 0.0610, 0.0620), (0, -0.106, 0.282, 0.0580, 0.0590), (0, -0.115, 0.300, 0.0560, 0.0560)]
HEAD_ST = [  # 後→前(鼻)。v4：幅は胸の約 1.15 倍、頬が張り、鼻先は短く丸い
 (0, -0.100, 0.308, 0.0000, 0.0000), (0, -0.108, 0.310, 0.0500, 0.0480), (0, -0.124, 0.310, 0.0745, 0.0640), (0, -0.145, 0.307, 0.0835, 0.0670),
 (0, -0.165, 0.302, 0.0825, 0.0660), (0, -0.185, 0.295, 0.0720, 0.0590), (0, -0.203, 0.287, 0.0520, 0.0460), (0, -0.218, 0.279, 0.0340, 0.0320),
 (0, -0.227, 0.274, 0.0180, 0.0190), (0, -0.2305, 0.272, 0.0000, 0.0000)]
EAR_TILT = 16; EAR_FACE = 16; EAR_LEAN = 0.18
EYE_FLOAT = 0.0018; EYE_BULGE = 0.0016; EYE_GAP_BACK = 0.0012
DENS = float(__import__('os').environ.get('DENS', '1.0'))
def S(n): return max(1, int(round(n * DENS)))

def build():
    M = Mesh()
    # ---- 胴 ----
    def wbody(par, p):
        y = p[1]
        s1 = smooth(y, 0.065, 0.12); s3 = 1 - smooth(y, -0.075, -0.015)
        return {'spine1': s1, 'spine2': max(0.0, 1 - s1 - s3), 'spine3': s3}
    def cbody(fc, par, cen):
        y = fc[1]; ang = _ang(fc, cen) + 9 * math.sin(y * 55 + fc[0] * 20)
        if y < -0.121: return 'chest'
        if y > 0.206: return 'rump'
        if ang > 120: return 'belly' if y > -0.07 else 'chest'
        if y < -0.075 and ang > 100: return 'chest'
        st = stripe_body(y, fc[2])
        if ang < 62: return 'back_s' if st else 'back'
        return 'side_s' if st else 'side'
    M.part = 'body'
    tube(M, BODY_ST, 11, (0, 0, 1), cbody, wbody, sub=[1] * 11, jit=(.22, .022, .16))
    # ---- 首 ----
    def wneck(par, p):
        t = smooth(par, 0.3, 2.0); return {'spine3': 1 - t, 'head': t} if t > 0 else {'spine3': 1.0}
    def cneck(fc, par, cen):
        if fc[1] < cen[1] - 0.012 and fc[2] < cen[2] + 0.02: return 'chest'
        return 'back_s' if stripe_body(fc[1], fc[2]) else 'back'
    M.part = 'neck'
    tube(M, NECK_ST, 9, (0, -1, 0), cneck, wneck, sub=1)
    # ---- 頭 ----
    def chead(fc, par, cen):
        x = abs(fc[0]); y = fc[1]; dz = fc[2] - cen[2]; ang = _ang(fc, cen)
        if y > -0.114: return 'head_top'
        if y < -0.204: return 'muzzle' if dz < 0.008 else 'blaze'
        if ang > 125: return 'chin' if y < -0.15 else 'face'
        if y < -0.178 and dz < -0.003: return 'muzzle'
        if ang < 58:
            if y < -0.172: return 'blaze' if x < 0.017 else 'head_top'
            xt = (x + 0.3 * (y + 0.12)) / 1.35
            if xt < 0.0045 or 0.0115 < xt < 0.0175 or 0.0245 < xt < 0.0305: return 'head_s'
            return 'head_top'
        if x > 0.045 and -0.175 < y < -0.118 and ((fc[2] / 0.016) % 1.0) < 0.42: return 'head_s'
        return 'face'
    f0 = len(M.F); hv0 = len(M.V)
    M.part = 'head'
    tube(M, HEAD_ST, 12, (0, 0, 1), chead, lambda par, p: {'head': 1.0}, sub=1, jit=(.16, .014, .10))
    hv1 = len(M.V)
    # ---- マズル（ふくらんだ口もと。左右 1 つずつ）----
    M.part = 'muzzle'
    for s in (1, -1):
        cx = s * 0.0135
        PL = [(cx, -0.198, 0.266, 0.007, 0.006), (cx, -0.207, 0.266, 0.0155, 0.0135), (cx, -0.217, 0.2655, 0.0165, 0.0145), (cx, -0.2265, 0.265, 0.0115, 0.0105), (cx, -0.2295, 0.2648, 0, 0)]
        tube(M, PL, 7, (0, 0, 1), lambda fc, par, cen: 'muzzle', lambda par, p: {'head': 1.0}, sub=1, jit=(0.25, 0.03, 0.0))
    M.grp['head'] = (f0, len(M.F))
    # ---- あご ----
    JST = [(0, -0.110, 0.2500, 0, 0), (0, -0.122, 0.2480, 0.034, 0.0135), (0, -0.160, 0.2440, 0.042, 0.0145), (0, -0.200, 0.2420, 0.028, 0.0125), (0, -0.222, 0.2440, 0, 0)]
    M.part = 'jaw'
    tube(M, JST, 6, (0, 0, 1), lambda fc, par, cen: 'chin', lambda par, p: {'jaw': 1.0}, sub=1, jit=(0.25, 0.03, 0.1))
    # ---- 脚 ----
    leg0 = len(M.V)
    def leg(P, x, rad, hind):
        M.part = ('H' if hind else 'F') + ('L' if x > 0 else 'R')
        names = ('thigh', 'shin', 'foot') if hind else ('upper_f', 'lower_f', 'paw_f'); sd = 'L' if x > 0 else 'R'
        st = [(x, y, z, r[0], r[1]) for (y, z), r in zip(P, rad)]
        st.append((x, P[5][0] - 0.0125, P[5][1] - 0.0045, 0, 0))
        top = (x * 0.80, P[0][0] + (0.004 if hind else 0.0), P[0][1] + 0.030, rad[0][0] * 0.85, rad[0][1] * 0.85)     # 付け根は胴の中へ少し入れる（肩・もものつなぎ目を目立たせない）
        st.insert(0, top)
        WT = {0: (1, 0, 0), 1: (1, 0, 0), 2: (.5, .5, 0), 3: (0, 1, 0), 4: (0, .5, .5), 5: (0, 0, 1), 6: (0, 0, 1), 7: (0, 0, 1)}
        def wleg(par, p):
            pp = min(max(par, 0), 7); i = int(min(pp, 6.999)); f = pp - i
            a = WT[i]; b = WT[min(i + 1, 7)]; w = [a[k] * (1 - f) + b[k] * f for k in range(3)]
            return {names[k] + sd: w[k] for k in range(3) if w[k] > 1e-4}
        def cleg(fc, par, cen):
            z = fc[2]
            if z < 0.0355:
                if par > 5.1 and 30 < _ang(fc, cen) < 62 and z > 0.012: return 'toe'
                return 'hindpaw' if hind else 'forepaw'
            st_ = stripe_body(fc[1], fc[2])
            if hind:
                if z > 0.118: return 'thigh_s' if st_ else 'thigh'
                return 'thigh_s' if ((z / 0.046) % 1.0) < 0.45 else 'hindleg'
            if z > 0.125: return 'foreleg'
            return 'foreleg_s' if ((z / 0.046) % 1.0) < 0.45 else 'foreleg'
        def mod(par, ad):      # 足先の指の切れ目（上側の ±36 度に溝）。足先の輪は 10 分割でずらさない
            g = smooth(par, 4.9, 5.7) * (1 - 0.25 * smooth(par, 6.4, 7.0))
            if g <= 0: return 1.0
            aa = ad if ad <= 180 else ad - 360
            if abs(aa) > 110: return 1.0
            return 1 - 0.10 * g * math.exp(-((abs(aa) - 45) / 11.0) ** 2)
        tube(M, st, 8, (0, -1, 0), cleg, wleg, sub=[1, 1, 1, 1, 1, 1, 1], calm=lambda par: 1.0 if par >= 4.0 else 0.0, mod=mod)
    FR = [(0.034, 0.036), (0.028, 0.031), (0.024, 0.025), (0.026, 0.0265), (0.0325, 0.0245), (0.0320, 0.0205)]
    HR = [(0.046, 0.066), (0.039, 0.051), (0.034, 0.039), (0.027, 0.028), (0.0325, 0.0245), (0.0320, 0.0205)]
    for s in (1, -1):
        leg(F_PTS, s * FRONT_X, FR, False)
        leg(H_PTS, s * HIND_X, HR, True)
    leg1 = len(M.V)
    # ---- しっぽ（根もとから上に立ち、先が前へ丸まる）----
    M.part = 'tail'
    TDX = [0, 0, 0, 0, 0.002, 0.008, 0.018, 0.032, 0.046]     # 先のほうは少し猫の左へ振る（横・斜めから見てフックがはっきり見える）
    tst = [(TDX[i], y, z, r, r) for i, ((y, z), r) in enumerate(zip(TAIL_P, TAIL_R))] + [(TDX[-1] + 0.006, TAIL_P[-1][0] - 0.016, TAIL_P[-1][1] - 0.016, 0, 0)]
    TW = {0: (1, 0, 0, 0), 1: (1, 0, 0, 0), 2: (.5, .5, 0, 0), 3: (0, 1, 0, 0), 4: (0, .5, .5, 0), 5: (0, 0, 1, 0), 6: (0, 0, .5, .5), 7: (0, 0, 0, 1), 8: (0, 0, 0, 1), 9: (0, 0, 0, 1)}
    def wtail(par, p):
        pp = min(max(par, 0), 9); i = int(min(pp, 8.999)); f = pp - i
        a = TW[i]; b = TW[min(i + 1, 9)]; k = [a[q] * (1 - f) + b[q] * f for q in range(4)]
        return {'tail%d' % (q + 1): k[q] for q in range(4) if k[q] > 1e-4}
    def ctail(fc, par, cen):
        if par >= 7.7: return 'tail_tip'
        if par < 1.3: return 'tail_base'
        return 'tail_s' if ((par * 0.95) % 1.0) < 0.5 else 'tail_mid'
    tube(M, tst, 7, (0, 0, 1), ctail, wtail, sub=[1, 1, 1, 1, 1, 1, 1, 1, 1], jit=(.2, .02, .10))
    # ---- 耳（v5：厚みのある三角錐。外側は丸み・内側はくぼんだピンク・根元に白い飾り毛。底は頭に埋める）----
    M.part = 'ear'
    for sd, s in (('L', 1), ('R', -1)):
        bx, by, bz = s * 0.050, -0.121, 0.343; tilt = math.radians(EAR_TILT); ca, sa = math.cos(tilt), math.sin(tilt)
        w = 0.0355; h = 0.073; yf, yb = -0.0095, 0.0095          # 底の厚み（前後）= 1.7cm
        th = math.radians(EAR_FACE); ct, st_ = math.cos(th), math.sin(th)      # 前の面を少し外向きに
        def P3(u, v, y):
            y = y - EAR_LEAN * max(v, 0)                             # 先を少し前へ倒す
            return np.array([bx + s * (v * sa + u * ct - y * st_), by + u * st_ + y * ct, bz + v * ca - u * 0.34])
        def wear(p):
            t = smooth(p[2], bz + 0.004, bz + 0.030)
            return {'ear' + sd: t, 'head': 1 - t} if t < 0.999 else {'ear' + sd: 1.0}
        def V(u, v, y):
            p = P3(u, v, y); return M.vert(p, wear(p))
        fl = (lambda t: t if s > 0 else t[::-1])
        vb = -0.012
        ec = P3(0, 0.03, 0.0)
        def ef(t, cell, front):
            pa, pb, pc = [np.array(M.V[i]) for i in t]; n = np.cross(pb - pa, pc - pa); cc = (pa + pb + pc) / 3
            ok = (n[1] < 0) if front else (n @ (cc - ec) > 0)
            M.face(t if ok else (t[0], t[2], t[1]), cell)
        FL = V(-w, vb, yf); FR = V(w, vb, yf); BR = V(w * 0.92, vb, yb); BL = V(-w * 0.92, vb, yb)
        T = V(0, h, 0.0015)
        # 外側（後ろ・横）：丸みを持たせるふくらみの頂点を各面に 1 つ
        Rb = V(0, 0.017, yb * 0.7 + 0.0065)
        SLb = V(-w * 0.62 - 0.0045, 0.017, 0.0008); SRb = V(w * 0.62 + 0.0045, 0.017, 0.0008)
        for t in ((BL, BR, Rb), (BR, T, Rb), (T, BL, Rb)): ef(t, 'ear_out', False)
        for t in ((FL, BL, SLb), (BL, T, SLb), (T, FL, SLb)): ef(t, 'ear_out', False)
        for t in ((BR, FR, SRb), (FR, T, SRb), (T, BR, SRb)): ef(t, 'ear_out', False)
        # 内側（前）：縁は地の色、内側へくぼませたピンク
        r = 0.0095; dep = 0.0070
        iL = V(-w + r * 1.25, vb + 0.011, yf + dep); iR = V(w - r * 1.25, vb + 0.011, yf + dep); iT = V(0.0, h - r * 2.3, yf + dep + 0.0045)
        outer = [FL, FR, T]; inner = [iL, iR, iT]
        for k in range(3):
            a_, b_ = outer[k], outer[(k + 1) % 3]; c_, d_ = inner[(k + 1) % 3], inner[k]
            for t in ((a_, b_, c_), (a_, c_, d_)): ef(t, 'ear_out', True)
        ef((iL, iR, iT), 'ear_in', True)
        g = lambda u, v: V(u, v, yf + dep - 0.0015)
        for t in ((g(-0.019, -0.003), g(-0.003, -0.002), g(-0.011, 0.018)), (g(0.003, -0.002), g(0.019, -0.003), g(0.011, 0.018)), (g(-0.007, 0.004), g(0.007, 0.004), g(0.0, 0.024))):
            ef(t, 'ear_fur', True)
    # ---- 顔の前面（目・鼻・口の線を置くための、前から見た表面の高さ）----
    M.part = 'face'
    hf = M.F[M.grp['head'][0]:M.grp['head'][1]]
    TRH = [None]
    def mkTR(): TRH[0] = np.array([[M.V[k] for k in f[0]] for f in hf])      # (n, 3, 3)
    mkTR()
    def front_y(x, z):
        best = None
        for t in TRH[0]:
            a, b, c = t
            d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
            if abs(d) < 1e-12: continue
            u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d
            v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d
            if u >= -1e-9 and v >= -1e-9 and u + v <= 1 + 1e-9:
                y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])
                if best is None or y < best: best = y
        return best
    # ---- 目（v5：目の形の小さなメッシュ。頭の面から 2〜3mm 前に浮かせ、まわりの頭の頂点を引っこめたくぼみに収める）----
    EYE_N = 14; AX, AZ = 1.10, 0.97; TILT = 0.06
    def eye_pt(ex, ez, er, a, s):
        return (ex + er * AX * math.sin(a), ez + er * AZ * math.cos(a) + er * TILT * math.sin(a) * s)
    EYE_INFO = []
    for s in (1, -1):
        ex, ez, er = s * EYE_X, EYE_Z, EYE_R
        smp = []
        for gx in np.linspace(-1.35, 1.35, 15):
            for gz in np.linspace(-1.35, 1.35, 15):
                if (gx / (AX * 1.3)) ** 2 + (gz / (AZ * 1.3)) ** 2 > 1: continue
                x, z = ex + er * gx, ez + er * gz; y = front_y(x, z)
                if y is not None: smp.append((x - ex, z - ez, y))
        smp = np.array(smp); A = np.c_[np.ones(len(smp)), smp[:, 0], smp[:, 1]]
        co_, *_ = np.linalg.lstsq(A, smp[:, 2], rcond=None)          # 面の平均の平面 y = a + b x + c z
        # くぼみ：目のまわりの頭の頂点を、平面より後ろ（+Y）へ引っこめる
        for i in range(hv0, hv1):
            x, y, z = M.V[i]
            if y > -0.14: continue
            d = math.hypot((x - ex) / (er * AX * 2.0), (z - ez) / (er * AZ * 2.0))
            if d >= 1: continue
            wgt = smooth(1 - d, 0.0, 0.55); py = co_[0] + co_[1] * (x - ex) + co_[2] * (z - ez)
            tgt = py + EYE_GAP_BACK
            if y < tgt: M.V[i] = (x, y + wgt * (tgt - y), z)
        EYE_INFO.append((s, ex, ez, er, co_))
    mkTR()
    for s, ex, ez, er, co_ in EYE_INFO:
        eb = 'eyeL' if s > 0 else 'eyeR'
        pl = lambda x, z: co_[0] + co_[1] * (x - ex) + co_[2] * (z - ez)
        c = M.vert((ex, pl(ex, ez) - EYE_FLOAT - EYE_BULGE, ez), {eb: 1}); ring = []
        for k in range(EYE_N):
            a = 2 * math.pi * k / EYE_N; x, z = eye_pt(ex, ez, er, a, s)
            ring.append(M.vert((x, pl(x, z) - EYE_FLOAT, z), {eb: 1}))
        for k in range(EYE_N):
            k2 = (k + 1) % EYE_N; uvs = []
            for vi in (c, ring[k2], ring[k]):
                p = M.V[vi]; lu = (p[0] - ex) / (er * AX) * .5 + .5; lv = (p[2] - ez - er * TILT * s * ((p[0] - ex) / (er * AX))) / (er * AZ) * .5 + .5
                uvs.append(((lu * .5 + (0.5 if s < 0 else 0.0)), lv))     # 目の画像は左右 2 枚並び（左半分 = 猫の左目 eyeL、右半分 = 右目 eyeR）
            M.face((c, ring[k2], ring[k]), None, 1, uvs)
    # ---- 鼻 ----
    nz = 0.2745; nyy = front_y(0.0, nz)
    n0 = M.vert((-0.0080, nyy + .0006, nz + .0050), {'head': 1}); n1 = M.vert((0.0080, nyy + .0006, nz + .0050), {'head': 1})
    n2 = M.vert((0, nyy + .0004, nz - .0058), {'head': 1}); n3 = M.vert((0, nyy - .0056, nz + .0012), {'head': 1})
    for f in ((n0, n3, n1), (n1, n3, n2), (n2, n3, n0), (n0, n1, n2)): M.face(f, 'nose')
    # ---- 口の線（ω）：表面にそわせた細い帯 ----
    half = [(0.0, 0.2625), (0.0040, 0.2598), (0.0090, 0.2594), (0.0132, 0.2610), (0.0158, 0.2640)]
    def strip(line, wd=0.0007):
        ids = []
        for k, (x, z) in enumerate(line):
            x0, z0 = line[max(k - 1, 0)]; x1, z1 = line[min(k + 1, len(line) - 1)]
            tx, tz = x1 - x0, z1 - z0; L = math.hypot(tx, tz); nx, nz_ = -tz / L, tx / L
            ids.append([M.vert((q[0], front_y(q[0], q[1]) - 0.0008, q[1]), {'head': 1}) for q in ((x + nx * wd, z + nz_ * wd), (x - nx * wd, z - nz_ * wd))])
        for k in range(len(ids) - 1):
            a, b = ids[k]; c, d = ids[k + 1]
            for t in ((a, b, d), (a, d, c)):
                pa, pb, pc = [np.array(M.V[i]) for i in t]
                M.face(t if np.cross(pb - pa, pc - pa)[1] < 0 else t[::-1], 'mline')
    strip([(-x, z) for x, z in half[:0:-1]] + half)
    strip([(0.0, 0.2700), (0.0, 0.2625)])
    # ---- ひげ（細く長い三角 1 枚。両面）----
    for s in (1, -1):
        for k, (dz, dyv, dzt) in enumerate(((0.005, -0.01, 0.014), (0.0, 0.015, -0.002), (-0.005, 0.04, -0.020))):
            b = np.array([s * 0.0205, -0.2105, 0.2685 + dz]); L = 0.078 - 0.003 * k
            tip = b + np.array([s * L * 0.95, 0.012 + dyv * 0.6, dzt * 0.8])
            a = M.vert(b + np.array([0, 0, 0.0009]), {'head': 1}); c = M.vert(b - np.array([0, 0, 0.0009]), {'head': 1}); t = M.vert(tip, {'head': 1})
            M.face((a, c, t) if s > 0 else (c, a, t), 'whisker')
    # 足の裏は床（z=0）より下に出ない
    M.V = [(x, y, max(z, 0.0) if leg0 <= i < leg1 else z - SH) for i, (x, y, z) in enumerate(M.V)]     # 脚以外は SH だけ上げる
    return M


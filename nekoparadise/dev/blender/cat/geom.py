"""猫のメッシュ（ローポリ）を数値で作る。
v7（β0.4.1）：胴・首・頭・脚は、丸い形をなめらかにつないだ 1 つの面から取り出し（surface）、左右対称のまま三角形をへらす（lowpoly）。しっぽ・あごは筒（tube）、耳・目・ひげは板。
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

def _ell(P, c, r, rx=0.0):
    """だ円体までのおおよその距離。rx = X 軸まわりの傾き（度）"""
    q = P - np.array(c, np.float32); r = np.array(r, np.float32)
    if rx:
        a = math.radians(rx); ca, sa = math.cos(a), math.sin(a); q = np.stack([q[..., 0], q[..., 1] * ca + q[..., 2] * sa, -q[..., 1] * sa + q[..., 2] * ca], -1)
    k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def _cone(P, a, b, ra, rb):
    """太さの変わる丸い棒"""
    a = np.array(a, np.float32); b = np.array(b, np.float32); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def _smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def _join(L, k):
    d = L[0]
    for e in L[1:]: d = _smin(d, e, k)
    return d

# ---------- 体の形（v7：本物の猫の体つき。胸が深く、腹が上がり、肩とももの筋肉から細い脚へ。後ろ脚はかかとが浮く）----------
def f_torso(P):
    return _join([_ell(P, (0, -.060, .204), (.056, .088, .067), -6), _ell(P, (0, -.108, .212), (.043, .044, .056), 0), _ell(P, (0, .045, .212), (.051, .105, .053), 4),
                  _ell(P, (0, .135, .212), (.052, .072, .055), 14), _cone(P, (0, .175, .216), (0, .222, .206), .036, .021)], .030)
def f_neck(P): return _join([_cone(P, (0, -.075, .232), (0, -.128, .292), .049, .046), _cone(P, (0, -.108, .215), (0, -.140, .272), .040, .036)], .02)
def f_head(P):
    X = np.abs(P[..., :1]); Q = np.concatenate([X, P[..., 1:]], -1)
    d = _join([_ell(P, (0, -.146, .317), (.071, .062, .053)), _ell(Q, (.036, -.156, .298), (.041, .043, .036))], .022)
    d = _smin(d, _cone(P, (0, -.172, .323), (0, -.212, .290), .026, .0130), .016)                      # ひたいから鼻すじ
    d = _smin(d, _ell(P, (0, -.194, .280), (.034, .030, .022)), .014)                                 # 口もとの土台
    d = _smin(d, _ell(Q, (.0128, -.2125, .2740), (.0165, .0175, .0135)), .006)                         # ひげの生える、ふくらみ
    return d
def f_leg(P, s, hind):
    J = H_PTS if hind else F_PTS; Q = P.copy(); Q[..., 0] = Q[..., 0] * s; x = HIND_X if hind else FRONT_X; p = lambda i, dx=0: (x + dx, J[i][0], J[i][1])
    if hind:
        L = [_ell(Q, (x - .004, .128, .180), (.031, .056, .062), -22), _cone(Q, p(0, -.004), p(1, .001), .040, .0265), _cone(Q, p(1, .001), p(3), .0245, .0128), _cone(Q, p(3), p(4), .0135, .0135)]
    else:
        L = [_ell(Q, (x - .001, -.082, .200), (.024, .040, .052), 16), _cone(Q, p(0), p(1), .029, .0205), _cone(Q, p(1), p(2), .0205, .0150), _cone(Q, p(2), p(3), .0150, .0148)]
    d = _join(L, .014); y, z = J[5]
    return _smin(d, _join([_ell(Q, (x, y + .010, .0150), (.0205, .0265, .0150)), _ell(Q, (x + .0075, y - .004, .0118), (.0095, .0150, .0118)), _ell(Q, (x - .0075, y - .004, .0118), (.0095, .0150, .0118))], .004), .010)
PARTS = [('body', f_torso), ('neck', f_neck), ('head', f_head)] + [(('H' if h else 'F') + ('L' if s > 0 else 'R'), (lambda P, s=s, h=h: f_leg(P, s, h))) for h in (False, True) for s in (1, -1)]
def fields(P): return np.stack([f(P) for _, f in PARTS], -1)
def fuse(D):
    d = _smin(D[..., 0], D[..., 1], .034); d = _smin(d, D[..., 2], .014)
    F = np.minimum(D[..., 3], D[..., 4]); H = np.minimum(D[..., 5], D[..., 6]); return _smin(_smin(d, F, .018), H, .020)
def skin_sdf(P): return fuse(fields(P))

def surface(h=.0036):
    """体の面を格子で取り出す（surface nets）。返す：頂点と四角の面"""
    lo = np.array([-(math.ceil(.10 / h) + .5) * h, -.255, -.012]); n = np.array([2 * math.ceil(.10 / h) + 2, int(.54 / h), int(.42 / h)])
    G = np.stack(np.meshgrid(*[lo[i] + h * np.arange(n[i]) for i in range(3)], indexing='ij'), -1).astype(np.float32); D = skin_sdf(G); In = D < 0
    c = [In[a:n[0] - 1 + a, b:n[1] - 1 + b, e:n[2] - 1 + e] for a in (0, 1) for b in (0, 1) for e in (0, 1)]; cnt = sum(k.astype(int) for k in c); act = (cnt > 0) & (cnt < 8)
    idx = -np.ones(act.shape, int); idx[act] = np.arange(act.sum()); V = lo + h * (np.argwhere(act) + .5); F = []
    for ax in range(3):
        a, b = In[tuple(slice(0, -1) if k == ax else slice(None) for k in range(3))], In[tuple(slice(1, None) if k == ax else slice(None) for k in range(3))]
        E = np.argwhere(a != b); u, v = [(1, 2), (2, 0), (0, 1)][ax]; eu = np.eye(3, dtype=int)[u]; ev = np.eye(3, dtype=int)[v]
        q = np.stack([idx[tuple((E - o).T)] for o in (eu + ev, ev, 0 * eu, eu)], 1); ins = a[tuple(E.T)]; q[~ins] = q[~ins][:, ::-1]; F.append(q)
    return project(V, 4), np.concatenate(F)
def project(V, it=2, lim=.004):
    V = np.array(V, np.float32); e = 5e-4
    for _ in range(it):
        d = skin_sdf(V); g = np.stack([skin_sdf(V + np.eye(3, dtype=np.float32)[k] * e) - skin_sdf(V - np.eye(3, dtype=np.float32)[k] * e) for k in range(3)], -1) / (2 * e)
        V = V - np.clip(d / np.maximum((g * g).sum(-1), .2), -lim, lim)[:, None] * g
    return V

TRIS = int(__import__('os').environ.get('TRIS', '1700'))
def lowpoly():
    """体の面を、左右対称のまま少ない三角形へへらす。顔と足先は細かく残す"""
    import bpy
    V, Q = surface(); me = bpy.data.meshes.new('skin'); me.from_pydata(V.tolist(), [], Q.tolist()); me.update(); ob = bpy.data.objects.new('skin', me); bpy.context.scene.collection.objects.link(ob)
    t = ob.modifiers.new('t', 'TRIANGULATE'); g = ob.vertex_groups.new(name='k')
    keep = np.maximum.reduce([np.where((V[:, 1] < -.150) & (V[:, 2] > .245),   .34, 0), np.where(V[:, 2] < .034, .36, 0), np.where(V[:, 2] < .11, .22, 0)])
    for i, k in enumerate(keep): g.add([i], float(1 - k), 'REPLACE')
    d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = TRIS / (2 * len(Q)); d.use_symmetry = True; d.symmetry_axis = 'X'; d.vertex_group = 'k'; d.vertex_group_factor = 1.0; d.use_collapse_triangulate = True
    o = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); W = np.array([v.co for v in o.vertices]); T = [tuple(p.vertices) for p in o.polygons]; ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    W = project(W, 2, .002); W[:, 2] = np.maximum(W[:, 2], 0); return W, T

def seg_t(p, a, b): a = np.array(a); d = np.array(b) - a; return float((np.array(p) - a) @ d / (d @ d))
def leg_w(p, sd, hind):
    """脚の骨の重み：関節の前後でなめらかに入れかえる"""
    J = H_PTS if hind else F_PTS; nm = ('thigh', 'shin', 'foot') if hind else ('upper_f', 'lower_f', 'paw_f'); q = (p[1], p[2])
    def at(i, w):                                             # 関節 i の「先のほう」にどれだけ入っているか
        a, b, c = [np.array(J[k]) for k in ({1: (0, 1, 3), 3: (1, 3, 4)}[i])]; n = _norm(b - a) + _norm(c - b); return smooth(float((np.array(q) - b) @ _norm(n)), -w, w)
    k = at(1, .020); f = at(3, .011); w = {nm[0]: 1 - k, nm[1]: k * (1 - f), nm[2]: k * f}
    if hind: g = smooth(H_PTS[4][0] - p[1] + (H_PTS[4][1] - p[2]) * .6, -.008, .008) * k * f; w['toe'] = g; w['foot'] -= g
    return {n + sd: v for n, v in w.items() if v > 1e-3}
def body_w(y):
    s1 = smooth(y, .055, .125); s3 = 1 - smooth(y, -.080, -.010); return {'spine1': s1, 'spine2': max(0., 1 - s1 - s3), 'spine3': s3}
def skin_w(V):
    D = fields(np.array(V, np.float32)); D = D - D.min(1, keepdims=True); S = np.exp(-D / np.array([.0075, .0075, .006, .006, .006, .0075, .0075])); S /= S.sum(1, keepdims=True); out = []
    for p, s in zip(V, S):
        w = {}
        for (nm, _), k in zip(PARTS, s):
            if nm[0] in 'FH' and len(nm) == 2: k = k * (1 - smooth(p[2], .200, .238)) + 1e-6                 # 背中まで脚に引っぱられないように
            if k < .02: continue
            if nm == 'body': b = body_w(p[1])
            elif nm == 'neck': t = smooth(seg_t(p, (0, -.085, .225), (0, -.135, .300)), .05, .85); b = {'spine3': 1 - t, 'head': t}
            elif nm == 'head': b = {'head': 1.}
            else: b = leg_w(p, nm[1], nm[0] == 'H')
            for n, v in b.items(): w[n] = w.get(n, 0) + v * k
        w = dict(sorted(((n, v) for n, v in w.items() if v > .01), key=lambda q: -q[1])[:4]); tot = sum(w.values()); out.append({n: v / tot for n, v in w.items()})
    return out

EYE_FLOAT = .0007; EYE_BULGE = .0030

def build():
    M = Mesh()
    # ---- 胴・首・頭・脚（ひと続きの面）----
    V, T = lowpoly(); W = skin_w(V)
    for p, w in zip(V, W): M.vert(p, w)
    D = fields(np.array([np.mean([V[i] for i in t], 0) for t in T], np.float32)); names = [n for n, _ in PARTS]; f0 = len(M.F)
    for t, d in zip(T, D): M.part = names[int(np.argmin(d))]; M.face(t, 'back')
    HF = [k for k in range(f0, len(M.F)) if M.FP[k] == 'head']
    # ---- あご（鳴くとき・あくびで開く）----
    M.part = 'jaw'
    JST = [(0, -.128, .2620, 0, 0), (0, -.142, .2610, .026, .0120), (0, -.162, .2580, .0265, .0110), (0, -.186, .2570, .0235, .0100), (0, -.206, .2590, .0150, .0085), (0, -.2165, .2620, 0, 0)]
    tube(M, JST, 8, (0, 0, 1), lambda fc, par, cen: 'chin', lambda par, p: {'jaw': 1.0}, sub=1, jit=(0, 0, 0))
    # ---- しっぽ ----
    M.part = 'tail'
    TDX = [0, 0, 0, 0, 0.002, 0.007, 0.015, 0.026, 0.038]
    tst = [(TDX[i], y, z + .006, r, r) for i, ((y, z), r) in enumerate(zip(TAIL_P, TAIL_R))] + [(TDX[-1] + .008, TAIL_P[-1][0] - .020, TAIL_P[-1][1] - .010, 0, 0)]
    TW = {0: (1, 0, 0, 0), 1: (1, 0, 0, 0), 2: (.5, .5, 0, 0), 3: (0, 1, 0, 0), 4: (0, .5, .5, 0), 5: (0, 0, 1, 0), 6: (0, 0, .5, .5), 7: (0, 0, 0, 1), 8: (0, 0, 0, 1), 9: (0, 0, 0, 1)}
    def wtail(par, p):
        pp = min(max(par, 0), 9); i = int(min(pp, 8.999)); f = pp - i
        a = TW[i]; b = TW[min(i + 1, 9)]; k = [a[q] * (1 - f) + b[q] * f for q in range(4)]
        w = {'tail%d' % (q + 1): k[q] for q in range(4) if k[q] > 1e-4}
        if pp < .6: w = {n: v * (.4 + pp) for n, v in w.items()}; w['spine1'] = .6 - pp
        return w
    tube(M, tst, 7, (0, 0, 1), lambda fc, par, cen: 'tail_mid', wtail, sub=[1, 1, 1, 1, 1, 1, 1, 1, 2], jit=(.10, .012, .05))
    # ---- 耳（v7：前と外へ口をあけた、丸みのある三角の筒。横から見ても耳の幅がある）----
    M.part = 'ear'
    for sd, s in (('L', 1), ('R', -1)):
        up = _norm(np.array([s * .30, -.10, 1.0])); fw = _norm(np.array([s * .62, -1.0, 0.0])); fw = _norm(fw - up * (fw @ up)); rt = np.cross(up, fw) * s     # fw = 耳の口の向き、rt = 頭の外がわ
        if rt[0] * s < 0: rt = -rt
        O = np.array([s * .0430, -.1330, .3480]); H = .072; A = [-112, -70, -25, 25, 70, 112]
        def ring(v, inn):
            w = .0330 * (1 - v) ** .80; dp = .0230 * (1 - v) ** .9; c = O + up * (H * v) - fw * (.004 * math.sin(math.pi * v)); th = .0030 if inn else 0
            return [c + rt * (max(w - th, .0004) * math.sin(math.radians(a))) - fw * (max(dp - th, .0004) * (math.cos(math.radians(a)) - .15)) for a in A]
        def wear(p): t = smooth((p - O) @ up, .012, .034); return {'ear' + sd: t, 'head': 1 - t} if t < .999 else {'ear' + sd: 1.}
        def tri(t, cell, ref, sg):
            a, b, c = [np.array(M.V[i]) for i in t]; n = np.cross(b - a, c - a); M.face(t if (n @ ((a + b + c) / 3 - ref)) * sg > 0 else (t[0], t[2], t[1]), cell)
        LV = (0, .30, .62); R = {}
        for inn in (0, 1):
            R[inn] = [[M.vert(p, wear(p)) for p in ring(v if not inn else .10 + v * .92, inn)] for v in LV]; tip = O + up * (H if not inn else H * .90); R[inn].append(M.vert(tip, wear(tip)))
        for inn in (0, 1):
            cell = 'ear_in' if inn else 'ear_out'; sg = -1 if inn else 1
            for l in range(3):
                a = R[inn][l]; b = R[inn][l + 1]; ref = O + up * (H * .5 * (l + .5) / 1.5) + fw * .004
                for k in range(5):
                    if l == 2: tri((a[k], a[k + 1], b), cell, ref, sg)
                    elif k % 2: tri((a[k], a[k + 1], b[k + 1]), cell, ref, sg); tri((a[k], b[k + 1], b[k]), cell, ref, sg)
                    else: tri((a[k], a[k + 1], b[k]), cell, ref, sg); tri((a[k + 1], b[k + 1], b[k]), cell, ref, sg)
        for e in (0, 5):                                                      # ふち
            for l in range(3):
                q = lambda n, l: R[n][l] if l == 3 else R[n][l][e]; a, b, c, d = q(0, l), q(0, l + 1), q(1, l + 1), q(1, l); ref = np.array(M.V[a]) - fw
                tri((a, b, c), 'ear_out', ref, 1); tri((a, c, d), 'ear_out', ref, 1)
        for u, h, l in ((-.018, .030, .010), (-.009, .040, .012), (.001, .030, .010)):          # 耳の口もとの白い毛
            b = O + rt * u + up * .008 + fw * .001; g = [b - rt * l * .6, b + rt * l * .6, b + up * h + rt * .010 - fw * .003]; tri([M.vert(p, wear(p)) for p in g], 'ear_fur', b - fw, 1)
    # ---- 顔の前面（目・鼻・口の線を置くための、前から見た表面の高さ）----
    M.part = 'face'
    hf = [M.F[k] for k in HF]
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
    # ---- 目（頭の丸みにそった、ゆるいふくらみ。目じりが少し上がる）----
    EYE_N = 14; AX, AZ = 1.14, 0.98; TILT = 0.20
    def shp(a): x = math.sin(a); z = math.cos(a); return x, z * (1 - .10 * abs(x) ** 3)
    for s in (1, -1):
        ex, ez, er = s * EYE_X, EYE_Z + .006, EYE_R; eb = 'eyeL' if s > 0 else 'eyeR'; vs = []; uv = []
        def pt(r, a):
            u, v = shp(a); u *= r; v *= r; x = ex + er * AX * u; z = ez + er * AZ * v + er * TILT * u * s
            vs.append(M.vert((x, front_y(x, z) - EYE_FLOAT - EYE_BULGE * (1 - r * r), z), {eb: 1})); uv.append(((u * .5 + .5) * .5 + (.5 if s < 0 else 0.), v * .5 + .5)); return len(vs) - 1
        c = pt(0, 0); A = [pt(.58, 2 * math.pi * k / 7) for k in range(7)]; Bq = [pt(1, 2 * math.pi * k / EYE_N) for k in range(EYE_N)]; T3 = []
        for k in range(7):
            k2 = (k + 1) % 7; T3 += [(c, A[k2], A[k]), (A[k], Bq[2 * k + 1], Bq[2 * k]), (A[k], A[k2], Bq[2 * k + 1]), (A[k2], Bq[(2 * k + 2) % 14], Bq[2 * k + 1])]
        for t in T3:
            a, b, d = [np.array(M.V[vs[i]]) for i in t]
            if np.cross(b - a, d - a)[1] > 0: t = (t[0], t[2], t[1])
            M.face(tuple(vs[i] for i in t), None, 1, [uv[i] for i in t])
    # ---- 鼻 ----
    nz = 0.2815; nyy = front_y(0.0, nz)
    n0 = M.vert((-0.0080, nyy + .0006, nz + .0050), {'head': 1}); n1 = M.vert((0.0080, nyy + .0006, nz + .0050), {'head': 1})
    n2 = M.vert((0, nyy + .0004, nz - .0058), {'head': 1}); n3 = M.vert((0, nyy - .0056, nz + .0012), {'head': 1})
    for f in ((n0, n3, n1), (n1, n3, n2), (n2, n3, n0), (n0, n1, n2)): M.face(f, 'nose')
    # ---- 口の線（ω）：表面にそわせた細い帯 ----
    half = [(0.0, 0.2690), (0.0040, 0.2664), (0.0088, 0.2656), (0.0135, 0.2668), (0.0175, 0.2695)]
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
    strip([(0.0, 0.2765), (0.0, 0.2690)])
    # ---- ひげ（細く長い三角 1 枚。両面）----
    for s in (1, -1):
        for k, (dz, dyv, dzt) in enumerate(((0.005, -0.01, 0.014), (0.0, 0.015, -0.002), (-0.005, 0.04, -0.020))):
            b = np.array([s * 0.0235, -0.2170, 0.2745 + dz]); L = 0.078 - 0.003 * k
            tip = b + np.array([s * L * 0.95, 0.012 + dyv * 0.6, dzt * 0.8])
            a = M.vert(b + np.array([0, 0, 0.0009]), {'head': 1}); c = M.vert(b - np.array([0, 0, 0.0009]), {'head': 1}); t = M.vert(tip, {'head': 1})
            M.face((a, c, t) if s > 0 else (c, a, t), 'whisker')
    return M

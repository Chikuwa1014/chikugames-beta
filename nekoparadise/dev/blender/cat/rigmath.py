"""自前の FK / 2 ボーン IK とスキニング（numpy）。ポーズ → 各骨の matrix_basis。"""
import math, copy, numpy as np
from mathutils import Matrix, Vector, Quaternion, Euler
from cfg import *

D = math.radians
BH = {n: Vector(h) for n, h, t, p in BONES}; BT = {n: Vector(t) for n, h, t, p in BONES}; BPAR = {n: p for n, h, t, p in BONES}
ORDER = BONE_NAMES
LEGS = {'fL': ('upper_fL', 'lower_fL', 'paw_fL', (0, 1, 0.6)), 'fR': ('upper_fR', 'lower_fR', 'paw_fR', (0, 1, 0.6)),
        'hL': ('thighL', 'shinL', 'footL', (0, -1, 0.6)), 'hR': ('thighR', 'shinR', 'footR', (0, -1, 0.6))}
REST = {}; RESTINV = {}
def init(arm_ob):
    for b in arm_ob.data.bones: REST[b.name] = b.matrix_local.copy(); RESTINV[b.name] = b.matrix_local.inverted()

def T(v): return Matrix.Translation(Vector(v))
def rx(a): return Matrix.Rotation(a, 3, 'X')
def between(a, b): return a.normalized().rotation_difference(b.normalized()).to_matrix()
def Rxyz(x=0, y=0, z=0):
    return Quaternion((0, 0, 1), D(z)) @ Quaternion((0, 1, 0), D(y)) @ Quaternion((1, 0, 0), D(x))

REST_ANKLE = {k: BH[v[2]] for k, v in LEGS.items()}

class Pose:
    def __init__(s):
        s.rt = Vector((0, 0, 0)); s.rr = Quaternion(); s.pivot = Vector((0, 0.05, 0.12))
        s.rel = {}; s.tr = {}; s.sc = {}; s.ik = {}; s.pole = {}
    def copy(s): return copy.deepcopy(s)
    def rot(s, b, x=0, y=0, z=0):
        s.rel[b] = Rxyz(x, y, z) @ s.rel.get(b, Quaternion()); return s
    def move(s, b, x=0, y=0, z=0):
        s.tr[b] = s.tr.get(b, Vector()) + Vector((x, y, z)); return s
    def root(s, t=None, r=None, pivot=None):
        if t is not None: s.rt = Vector(t)
        if r is not None: s.rr = Rxyz(*r)
        if pivot is not None: s.pivot = Vector(pivot)
        return s
    def mroot(s):
        return T(s.rt) @ T(s.pivot) @ s.rr.to_matrix().to_4x4() @ T(-s.pivot)
    def foot(s, leg, v, pitch=0.0, local=False):
        v = Vector(v)
        if local: v = s.mroot() @ v
        s.ik[leg] = (v, math.radians(pitch)); return s
    def scale(s, b, x=1, y=1, z=1):
        s.sc[b] = Vector((x, y, z)); return s

def lerp_pose(a, b, t):
    o = Pose()
    o.rt = a.rt.lerp(b.rt, t); o.rr = a.rr.slerp(b.rr, t); o.pivot = a.pivot.lerp(b.pivot, t)
    for k in set(a.rel) | set(b.rel):
        o.rel[k] = a.rel.get(k, Quaternion()).slerp(b.rel.get(k, Quaternion()), t)
    for k in set(a.tr) | set(b.tr): o.tr[k] = a.tr.get(k, Vector()).lerp(b.tr.get(k, Vector()), t)
    for k in set(a.sc) | set(b.sc): o.sc[k] = a.sc.get(k, Vector((1, 1, 1))).lerp(b.sc.get(k, Vector((1, 1, 1))), t)
    for k in set(a.ik) | set(b.ik):
        if k in a.ik and k in b.ik:
            o.ik[k] = (a.ik[k][0].lerp(b.ik[k][0], t), a.ik[k][1] + (b.ik[k][1] - a.ik[k][1]) * t)
        else: o.ik[k] = a.ik.get(k) or b.ik.get(k)
    for k in set(a.pole) | set(b.pole):
        pa = a.pole.get(k, Vector(LEGS[k][3])); pb = b.pole.get(k, Vector(LEGS[k][3])); o.pole[k] = pa.lerp(pb, t)
    return o

def ik2(H, A, l1, l2, pole):
    d = A - H; Dd = d.length; Dd = min(max(Dd, abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4)
    u = d.normalized(); pole = Vector(pole); w = pole - u * pole.dot(u); w.normalize()
    ca = (l1 * l1 + Dd * Dd - l2 * l2) / (2 * l1 * Dd); sa = math.sqrt(max(0, 1 - ca * ca))
    K = H + (u * ca + w * sa) * l1
    return K, H + u * Dd

def pose_eval(pose):
    P = {}; B = {}; absd = {}
    Mroot = pose.mroot()
    for n in ORDER:
        p = BPAR[n]
        Mp = Matrix.Identity(4) if p is None else P[p] @ RESTINV[p]
        for lk, (b1, b2, b3, pole) in LEGS.items():
            if n == b1 and lk in pose.ik:
                tgt, pitch = pose.ik[lk]
                h1, t1, t2, t3 = BH[b1], BT[b1], BT[b2], BT[b3]
                l1 = (t1 - h1).length; l2 = (t2 - t1).length
                Rf = rx(pitch)
                H = Mp @ (h1 + pose.tr.get(b1, Vector()))
                K, A2 = ik2(H, tgt, l1, l2, pose.pole.get(lk, pole))
                absd[b1] = between(t1 - h1, K - H); absd[b2] = between(t2 - t1, A2 - K); absd[b3] = Rf
        if n[:3] == 'toe':
            lk = 'h' + n[3]
            if lk in pose.ik: absd[n] = rx(max(pose.ik[lk][1], 0) * .8)
        if n in absd: R = Mp.to_3x3().inverted() @ absd[n]
        else: R = pose.rel.get(n, Quaternion()).to_matrix()
        extra = pose.tr.get(n, Vector())
        Rh = T(extra) @ T(BH[n]) @ R.to_4x4() @ T(-BH[n])
        if n == 'root': Rh = Mroot @ Rh
        if n in pose.sc:
            S = Matrix.Diagonal(Vector(tuple(pose.sc[n]) + (1,)))
            Rh = Rh @ T(BH[n]) @ S @ T(-BH[n])
        P[n] = Mp @ Rh @ REST[n]
        B[n] = RESTINV[n] @ Rh @ REST[n]
    return B, P

def apply_pose(arm_ob, pose):
    B, P = pose_eval(pose)
    for n, m in B.items():
        pb = arm_ob.pose.bones[n]; pb.rotation_mode = 'QUATERNION'; pb.matrix_basis = m
    return B, P

class Skinner:
    def __init__(self, v, W):
        self.v = np.hstack([np.array(v), np.ones((len(v), 1))]); self.W = W
    def verts(self, P):
        out = np.zeros((len(self.v), 3))
        for bi, n in enumerate(BONE_NAMES):
            col = self.W[:, bi]
            if not col.any(): continue
            M = np.array(P[n] @ RESTINV[n]); idx = col > 1e-6
            out[idx] += (self.v[idx] @ M.T)[:, :3] * col[idx, None]
        return out

def weights_matrix(M):
    W = np.zeros((len(M.V), NB))
    for vi, w in enumerate(M.W):
        items = sorted(w.items(), key=lambda kv: -kv[1])[:4]; tot = sum(v for _, v in items)
        for n, wt in items: W[vi, IDX[n]] = wt / tot
    return W

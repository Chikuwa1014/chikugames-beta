"""アニメの定義。clip(t) -> Pose。30fps、ループは最後のコマ = 最初のコマ。"""
import math, numpy as np
from mathutils import Vector, Quaternion, Matrix
from cfg import *
from rigmath import *

PI = math.pi
TAILUP = 1.0   # しっぽを上げる向きの符号（p.rot の x に掛ける）。preview で確かめる
def sm(a, b, t):
    x = min(max((t - a) / (b - a), 0.0), 1.0); return x * x * (3 - 2 * x)
def tri(t, a, b, c, d): return sm(a, b, t) * (1 - sm(c, d, t))
def lerp(a, b, t): return a + (b - a) * t
def sn(t, T, ph=0.0): return math.sin(2 * PI * t / T + ph)
def cs(t, T, ph=0.0): return math.cos(2 * PI * t / T + ph)

FA = {'fL': Vector((FRONT_X, F_PTS[3][0], F_PTS[3][1])), 'fR': Vector((-FRONT_X, F_PTS[3][0], F_PTS[3][1])),
      'hL': Vector((HIND_X, H_PTS[3][0], H_PTS[3][1])), 'hR': Vector((-HIND_X, H_PTS[3][0], H_PTS[3][1]))}
GROUND_ANKLE = F_PTS[3][1]; HOCK = H_PTS[3][1]     # 前足の手首・後ろ足のかかとの、立っているときの高さ
FLAT = -58; HEEL = 0.0165                            # 座る・伏せるとき：後ろ足のうらを、かかとまで床に付ける

def stand():
    p = Pose()
    for k, v in FA.items(): p.foot(k, v, 0)
    return p

def tail_side(p, bone, deg):
    """しっぽを横へ振る。軸は「その骨のいまの向き × X 軸」（v3：しっぽが立つ・寝るで向きが変わるので、いまの向きから出す）"""
    B, P = pose_eval(strip_ik(p)); M4 = P[bone] @ RESTINV[bone]
    d = (M4 @ BT[bone] - M4 @ BH[bone]).normalized(); n = d.cross(Vector((1, 0, 0)))
    if n.length < 1e-4: n = Vector((0, 0, 1))
    n.normalize(); par = BPAR[bone]; Rp = (P[par] @ RESTINV[par]).to_3x3(); axl = Rp.inverted() @ n
    p.rel[bone] = Quaternion(axl, D(deg)) @ p.rel.get(bone, Quaternion()); return p
def tail_up(p, bone, deg):
    p.rot(bone, x=-deg); return p      # +deg = 上へ（根もとが +Y 向きのとき）
def tail_wave(p, t, T, amp, ph=0.0, lag=0.55, bias=0.0):
    for i, b in enumerate(('tail1', 'tail2', 'tail3', 'tail4')):
        tail_side(p, b, amp[i] * math.sin(2 * PI * t / T + ph - lag * i) + bias * (i > 0))
    return p

def tail_flat(p, k=1.0):
    """v3：しっぽの休めの形は「根もとから上に立ち、先が前へ丸まる」。座る・伏せる・走る・空中では、これを後ろへ寝かせる（v2 までの休めの形に近づける）"""
    for b, a in (('tail1', -27), ('tail2', -55), ('tail3', -28), ('tail4', -58)): p.rot(b, x=a * k)
    return p

def eyes(p, open_=1.0, side='LR'):
    """目の開き（1 = 開く、0.04 = 線）。side: 'LR' 両目 / 'L' / 'R'（ウインク用）"""
    for s in side: p.scale('eye' + s, 1, 1, max(open_, 0.04))
    return p
def blink(p, t, t0):
    return eyes(p, 1 - 0.95 * tri(t, t0, t0 + .05, t0 + .09, t0 + .16))

def head_pos(p):
    B, P = pose_eval(strip_ik(p)); return P

def strip_ik(p):
    q = p.copy(); q.ik = {}; return q

def hip_world(p, leg):
    q = strip_ik(p); B, P = pose_eval(q); b1 = LEGS[leg][0]
    return (P[b1] @ RESTINV[b1]) @ BH[b1]

def world_of(p, bone, local):
    q = strip_ik(p); B, P = pose_eval(q)
    return (P[bone] @ RESTINV[bone]) @ Vector(local)

SK = None; TORSO = None; TAILM = None
def setup(M):
    global SK, TORSO, TAILM
    SK = Skinner(M.V, weights_matrix(M)); W = SK.W
    legb = [IDX[n] for n in BONE_NAMES if n.startswith(('upper', 'lower', 'paw', 'thigh', 'shin', 'foot', 'toe'))]
    TORSO = W[:, legb].sum(1) < 0.5
    TAILM = W[:, [IDX['tail%d' % i] for i in range(1, 5)]].sum(1) > 0.5
    TORSO &= ~TAILM
def skin(p):
    B, P = pose_eval(p); return SK.verts(P)
def settle(p):
    """胴・頭が床に付くように根もとを上下させる（足の IK 目標は世界座標のまま）"""
    for _ in range(3):
        V = skin(strip_ik(p)); mz = V[TORSO, 2].min(); p.rt = p.rt + Vector((0, 0, -mz))
    return p
def tail_adjust(p, droop=True, amt=1.5, maxit=80):
    """しっぽが床にめりこまない（めりこんでいれば上げる）。droop=True なら床に付くまで下げる"""
    TB = ('tail1', 'tail2', 'tail3', 'tail4')
    for _ in range(maxit):
        B, P = pose_eval(p); V = SK.verts(P); tz = V[TAILM, 2].min()
        if -0.0005 <= tz <= 0.004 or (tz > 0.004 and not droop): break
        sgn = 1.0 if tz < -0.0005 else -1.0     # +1: 上げる, -1: 下げる
        for b in TB:
            M4 = P[b] @ RESTINV[b]; d = (M4 @ BT[b] - M4 @ BH[b]).normalized()
            ax = d.cross(Vector((0, 0, 1)))
            if ax.length < 0.2: ax = Vector((1, 0, 0))
            ax.normalize()
            par = BPAR[b]; Rp = (P[par] @ RESTINV[par]).to_3x3(); axl = Rp.inverted() @ ax
            p.rel[b] = Quaternion(axl, sgn * D(amt)) @ p.rel.get(b, Quaternion())
    return p
def tail_ground(p, amt=1.5, maxit=80): return tail_adjust(p, True, amt, maxit)

# ------------------------------------------------------------------ Idle
def idle(t):
    T = 3.0; p = stand(); w = 2 * PI * t / T
    br = math.sin(2 * PI * t / 1.5)
    p.rot('spine3', x=1.2 * br); p.rot('spine2', x=0.6 * br); p.rot('head', x=-1.0 * br + 0.0); p.move('spine3', z=0.0015 * br)
    p.rot('head', z=4.0 * math.sin(w), y=2.0 * math.sin(w + 0.8))
    p.rot('spine2', z=1.2 * math.sin(w))
    tail_wave(p, t, T, (3, 7, 11, 14), lag=0.5)
    p.rot('tail1', x=-2.0 * math.sin(w + 1.0))
    # 耳ぴくっ
    fl = tri(t, 1.78, 1.84, 1.9, 2.0)
    p.rot('earL', x=-26 * fl, y=10 * fl, z=0); p.rot('earR', y=-4 * tri(t, 1.8, 1.86, 1.92, 2.0))
    p.rot('earR', x=-10 * tri(t, 0.45, 0.5, 0.54, 0.62))
    blink(p, t, 0.82); blink(p, t, 2.35) if False else None
    p.root(t=(0.003 * math.sin(w), 0, 0.0))
    return p

# ------------------------------------------------------------------ Walk / Run
GAIT_X = {'fL': FRONT_X, 'fR': -FRONT_X, 'hL': HIND_X, 'hR': -HIND_X}
def gait_foot(k, c, S, beta, lift, pf, ph):
    """c: 周期 0..1。足先（足首）の目標。前方が -Y。"""
    x = GAIT_X[k]; y0 = FA[k].y; z0 = FA[k].z
    cc = (c + ph) % 1.0
    if cc < beta:
        u = cc / beta; y = y0 - S / 2 + S * u; z = z0; pitch = lerp(-4, 2, u)
    else:
        u = (cc - beta) / (1 - beta); e = 0.5 - 0.5 * math.cos(PI * u)
        y = y0 + S / 2 - S * e; z = z0 + lift * math.sin(PI * u) ** 0.8
        pitch = (pf[0] if k[0] == 'f' else pf[1]) * math.sin(PI * u) + lerp(2, -4, e)
    return Vector((x, y, z)), pitch

def walk(t):
    p = stand(); c = t / 1.0; w = 2 * PI * c
    S = 0.235; beta = 0.60       # β0.2.0：ゲームの歩き 1.2m/s に合わせて歩幅を広げた
    off = {'hL': 0.0, 'fL': 0.25, 'hR': 0.5, 'fR': 0.75}
    for k in off:
        v, pitch = gait_foot(k, c, S, beta, 0.050, (-36, 18), off[k]); p.foot(k, v, pitch)
    p.root(t=(0.003 * math.sin(w), 0, -0.016 + 0.004 * math.cos(2 * w)), r=(0.8 * math.sin(2 * w + 1.0), 1.4 * math.sin(w + 0.5), 0), pivot=(0, 0.05, 0.12))
    for b, a in (('spine1', 3.5), ('spine2', 2.5), ('spine3', -2), ('head', -4.0)): p.rot(b, z=a * math.sin(w))
    p.rot('spine3', x=1.2 * math.sin(2 * w)); p.rot('head', x=2.0 * math.sin(2 * w + 0.3))
    tail_wave(p, t, 1.0, (4, 7, 10, 12), lag=0.6)
    p.rot('tail1', x=-5)
    p.rot('earL', z=0, y=3 * math.sin(w)); p.rot('earR', y=-3 * math.sin(w))
    return p

def run(t):
    p = stand(); c = t / 0.6; w = 2 * PI * c
    S = 0.30; beta = 0.42
    ph = {'hL': 0.0, 'hR': 0.05, 'fL': 0.5, 'fR': 0.55}
    for k in ph:
        v, pitch = gait_foot(k, c, S, beta, 0.080, (-48, 26), ph[k]); p.foot(k, v, pitch)
    arch = math.sin(w + 0.4)
    p.root(t=(0, 0, -0.010 + 0.010 * math.cos(w - 0.9)), r=(-5.0 * math.sin(w + 1.6), 0.6 * math.sin(2 * w), 0), pivot=(0, 0.05, 0.12))
    p.rot('spine1', x=-10 * arch); p.rot('spine2', x=-10 * arch); p.rot('spine3', x=-8 * arch)
    p.rot('head', x=3 + 9 * arch, z=2 * math.sin(2 * w))
    tail_flat(p, 0.75)
    for i, b in enumerate(('tail1', 'tail2', 'tail3', 'tail4')):
        p.rot(b, x=(-6, -3, 4, 8)[i] + 4 * math.sin(w - .6 * i)); tail_side(p, b, 5 * math.sin(2 * w - 0.5 * i))
    p.rot('earL', x=30, y=-8); p.rot('earR', x=30, y=8)
    return p

# ------------------------------------------------------------------ 空中
def crouch_pose(depth=1.0):
    p = stand()
    p.root(t=(0, 0, -0.045 * depth), r=(3 * depth, 0, 0))
    p.rot('spine1', x=-6 * depth); p.rot('spine2', x=-4 * depth); p.rot('spine3', x=-3 * depth); p.rot('head', x=-6 * depth)
    for k in ('hL', 'hR'): p.foot(k, FA[k] + Vector((0, -0.01 * depth, 0)), 6 * depth)
    for k in ('fL', 'fR'): p.foot(k, FA[k] + Vector((0, -0.012 * depth, 0)), 0)
    return p

def air_pose(flut=0.0, ph=0.0, up=1.0):
    """空中の姿勢（ジャンプ上昇・落下の共通）。足は体に対して決める"""
    p = Pose(); p.root(t=(0, 0, 0.0), r=(-14 * up, 0, 0), pivot=(0, 0.05, 0.19))
    p.rot('spine1', x=-4); p.rot('spine2', x=-3); p.rot('spine3', x=-2); p.rot('head', x=10 * up + 3)
    # 前脚：前上へ、後脚：後ろへ伸ばす（体座標）
    p.foot('fL', (FRONT_X + .03, -0.20, 0.17 + 0.02 * flut), -40, local=True); p.foot('fR', (-FRONT_X - .03, -0.20, 0.17 - 0.02 * flut), -40, local=True)
    p.foot('hL', (HIND_X + .02, 0.205, 0.10 + 0.02 * flut), 40, local=True); p.foot('hR', (-HIND_X - .02, 0.205, 0.10 - 0.02 * flut), 40, local=True)
    for k in ('fL', 'fR'): p.pole[k] = Vector((0, 1, -.2))
    for k in ('hL', 'hR'): p.pole[k] = Vector((0, -1, .6))
    tail_flat(p, 0.8)
    for i, b in enumerate(('tail1', 'tail2', 'tail3', 'tail4')): p.rot(b, x=(-6, -8, -6, 0)[i] + 6 * flut * math.sin(ph - .7 * i))
    p.rot('earL', x=22, y=-6); p.rot('earR', x=22, y=6)
    return p

def jumpup(t):
    D_ = 0.5
    cr = crouch_pose(1.0)
    if t < 0.17:
        return lerp_pose(base(), cr, sm(0.0, 0.17, t))
    ex = stand(); ex.root(t=(0, 0, 0.0), r=(-10, 0, 0), pivot=(0, 0.1, 0.19))
    ex.rot('spine2', x=4); ex.rot('spine3', x=4); ex.rot('head', x=6)
    for k in ('hL', 'hR'): ex.foot(k, FA[k] + Vector((0.0, 0.06, 0.05)), 40)
    for k in ('fL', 'fR'): ex.foot(k, FA[k] + Vector((0, -0.05, 0.07)), -20)
    tail_flat(ex, 0.6)
    for i, b in enumerate(('tail1', 'tail2', 'tail3', 'tail4')): ex.rot(b, x=(-5, -5, -3, 0)[i])
    if t < 0.30:
        q = lerp_pose(cr, ex, sm(0.17, 0.30, t))
        return q
    a = air_pose(0.0, 0.0)
    return lerp_pose(ex, a, sm(0.30, 0.50, t))

def fall(t):
    T = 0.4
    p = air_pose(math.sin(2 * PI * t / T), 2 * PI * t / T, up=0.6)
    w = 2 * PI * t / T
    p.rot('earL', x=6 * math.sin(2 * w), y=0); p.rot('earR', x=6 * math.sin(2 * w + 1))
    p.rot('spine3', x=2 * math.sin(w)); p.rot('head', x=-3 * math.sin(w + .5))
    eyes(p, 1.0)
    return p

def land(t):
    cr = crouch_pose(1.25)
    # 空中の姿勢（Fall の 0 秒に近い形）→ 着地して沈む → 立つ
    a = air_pose(0.0, 0.0, up=0.6)
    if t < 0.07: return lerp_pose(a, crouch_pose(0.6), sm(0.0, 0.07, t))
    if t < 0.14: return lerp_pose(crouch_pose(0.6), cr, sm(0.07, 0.14, t))
    q = lerp_pose(cr, base(), sm(0.14, 0.30, t))
    return q

# ------------------------------------------------------------------ 座り系
def base_sit():
    p = Pose()
    p.root(r=(-36, 0, 0), pivot=(0, 0.17, 0.19))
    p.rot('spine1', x=0); p.rot('spine2', x=0); p.rot('spine3', x=2); p.rot('head', x=24)
    tail_flat(p); p.rot('tail1', x=32)
    tail_side(p, 'tail1', 50); tail_side(p, 'tail2', 55); tail_side(p, 'tail3', 40); tail_side(p, 'tail4', 25)
    settle(p)
    # 前脚：肩の真下（やや前）、後脚：足を前へ折りたたむ
    for k in ('fL', 'fR'):
        h = hip_world(p, k); p.foot(k, (h.x * .86, h.y + 0.016, GROUND_ANKLE), 0)
    for k, s in (('hL', 1), ('hR', -1)):
        h = hip_world(p, k); p.foot(k, (s * 0.062, h.y - 0.020, HEEL), FLAT); p.pole[k] = Vector((s * .6, -.5, .8))
    tail_ground(p)
    return p

def sit(t):
    T = 3.0; p = base_sit(); br = math.sin(2 * PI * t / 1.5); w = 2 * PI * t / T
    p.rot('spine3', x=1.0 * br); p.rot('head', x=-1.2 * br, z=3 * math.sin(w))
    tail_side(p, 'tail3', 6 * math.sin(w - .6)); tail_side(p, 'tail4', 10 * math.sin(w - 1.0))
    p.rot('earL', x=-22 * tri(t, 1.9, 1.95, 2.0, 2.1))
    blink(p, t, 0.6)
    tail_ground(p)
    return p

def base():  # 立ちの基準 = Idle の 0 秒
    return idle(0.0)

# ------------------------------------------------------------------ Loaf（香箱）
def loaf(t):
    T = 4.0; w = 2 * PI * t / T; br = math.sin(2 * w)
    p = Pose(); p.root(r=(1.5, 0, 0), pivot=(0, 0.14, 0.19))
    p.rot('spine3', x=-3 + 1.2 * br); p.rot('spine2', x=0.8 * br); p.rot('head', x=-3 - 1.2 * br, z=3 * math.sin(w), y=2 * math.sin(w))
    tail_flat(p)
    for b, a in (('tail1', 60), ('tail2', 55), ('tail3', 45), ('tail4', 35)): tail_side(p, b, a + 3 * math.sin(w - .5))
    settle(p)
    for k in ('fL', 'fR'):
        h = hip_world(p, k); p.foot(k, (h.x * 0.7, h.y - 0.018, .020), 0); p.pole[k] = Vector((h.x * 4, 0.3, 1.0))
    for k in ('hL', 'hR'):
        h = hip_world(p, k); p.foot(k, (h.x * 1.1, h.y - 0.010, HEEL), FLAT); p.pole[k] = Vector((h.x * 4, -0.3, 1.0))
    tail_ground(p)
    sq = 0.42 + 0.0 * br
    eyes(p, 1 - 0.58 * sm(0, 0.01, t) - 0.38 * tri(t, 2.4, 2.5, 2.58, 2.7))
    p.rot('earL', x=-6, y=0); p.rot('earR', x=-6)
    return p

# ------------------------------------------------------------------ Sleep
def sleep(t):
    T = 4.0; w = 2 * PI * t / T; br = math.sin(2 * w)
    p = Pose(); p.root(r=(0, 0, 0), pivot=(0, 0.14, 0.19))
    p.rot('spine1', z=32 + 1.2 * br, x=-2); p.rot('spine2', z=42 + 1.5 * br); p.rot('spine3', z=46 + 1.5 * br); p.rot('head', z=48 + 1.0 * br, x=10)
    tail_flat(p)
    for b, a in (('tail1', 55), ('tail2', 60), ('tail3', 50), ('tail4', 35)): tail_side(p, b, a + 1.5 * math.sin(w - .5))
    settle(p)
    for k in ('fL', 'fR'):
        h = hip_world(p, k); p.foot(k, (h.x * 0.7, h.y - 0.018, .020), 0); p.pole[k] = Vector((h.x * 4, 0.3, 1.0))
    for k in ('hL', 'hR'):
        h = hip_world(p, k); p.foot(k, (h.x * 1.1, h.y - 0.010, HEEL), FLAT); p.pole[k] = Vector((h.x * 4, -0.3, 1.0))
    tail_ground(p)
    eyes(p, 0.06); p.rot('earL', x=-10, y=-6); p.rot('earR', x=-10, y=6)
    return p

# ------------------------------------------------------------------ Groom
def groom(t):
    p = sit(0.0)
    a = sm(0.0, 0.5, t) * (1 - sm(2.5, 3.0, t))
    lick = tri(t, 0.5, 0.6, 1.25, 1.35); wash = tri(t, 1.25, 1.4, 2.35, 2.5)
    cyc = (t - 1.35) / 0.55
    ph = sn(t, 0.55)              # なめる / 洗う周期
    # 頭を前足へ向ける
    p.rot('head', x=10 * a, z=-4 * a, y=-6 * a); p.rot('spine3', x=4 * a)
    p.rot('jaw', x=7 * lick * (0.5 + 0.5 * ph))
    # 前足（左）を顔へ。頭の座標に対する位置
    wy = math.sin(2 * PI * (t - 1.3) / 0.6) * wash
    wsh = sm(1.2, 1.5, t) * (1 - sm(2.4, 2.6, t))
    loc_l = Vector((0.062, -0.165, 0.235)); loc_w = Vector((0.040 + 0.004 * wy, -0.185 - 0.012 * wy, 0.262 + 0.032 * (0.5 + 0.5 * wy)))
    loc = loc_l.lerp(loc_w, wsh)
    tgt = world_of(p, 'head', loc)
    rest = p.ik['fL'][0]
    p.ik['fL'] = (rest.lerp(tgt, a), lerp(p.ik['fL'][1], -55, a))
    p.pole['fL'] = Vector((0.3, 1.0, 0.0))
    p.rot('earL', x=-10 * wash)
    eyes(p, 1 - 0.7 * a)
    tail_ground(p)
    return p

# ------------------------------------------------------------------ Stretch
def stretch(t):
    p = base(); a = tri(t, 0.1, 0.65, 1.35, 1.9); wob = tri(t, 0.65, 0.8, 1.2, 1.35) * math.sin(2 * PI * 5 * t)
    p.root(r=(22 * a, 0, 0), pivot=(0, 0.14, 0.19))
    p.rot('spine1', x=-12 * a); p.rot('spine2', x=-4 * a + 0.8 * wob); p.rot('spine3', x=-14 * a); p.rot('head', x=-18 * a)
    for k in ('fL', 'fR'):
        v, pt = p.ik[k]; p.ik[k] = (v + Vector((0, -0.095 * a, 0)), 0)
    for k in ('hL', 'hR'):
        v, pt = p.ik[k]; p.ik[k] = (v + Vector((0, 0.035 * a, 0)), 0)
    for i, b in enumerate(('tail1', 'tail2', 'tail3', 'tail4')): p.rot(b, x=-(8, 12, 12, 6)[i] * a)
    p.rot('jaw', x=24 * tri(t, 0.55, 0.8, 1.2, 1.4)); eyes(p, 1 - 0.75 * tri(t, 0.5, 0.75, 1.3, 1.5))
    p.rot('earL', x=14 * a); p.rot('earR', x=14 * a)
    return p

# ------------------------------------------------------------------ Rub
def rub(t):
    p = base(); a = tri(t, 0.1, 0.5, 0.9, 1.35); b = tri(t, 0.4, 0.8, 1.1, 1.45)
    sw = a * (0.7 + 0.3 * math.sin(2 * PI * t / 0.5))
    p.root(t=(0.03 * a, 0, -0.004 * a), r=(0, 0, -4 * a), pivot=(0, 0.05, 0.12))
    p.rot('spine1', z=-10 * b); p.rot('spine2', z=-6 * b); p.rot('spine3', z=8 * a)
    p.rot('head', x=14 * a, z=26 * a, y=22 * sw)
    p.move('head', x=0.008 * a, z=-0.012 * a)
    for i, bn in enumerate(('tail1', 'tail2', 'tail3', 'tail4')): tail_side(p, bn, (10, 20, 25, 30)[i] * b)
    for i, bn in enumerate(('tail1', 'tail2', 'tail3', 'tail4')): p.rot(bn, x=-(8, 12, 12, 8)[i] * b)
    eyes(p, 1 - 0.7 * a); p.rot('earL', x=14 * a); p.rot('earR', x=-4 * a)
    return p

# ------------------------------------------------------------------ Nose
def nose(t):
    p = base(); a = tri(t, 0.08, 0.3, 0.6, 0.95); sn_ = tri(t, 0.3, 0.35, 0.6, 0.68) * math.sin(2 * PI * t / 0.14)
    p.root(r=(5 * a, 0, 0), pivot=(0, 0.14, 0.19))
    p.rot('spine3', x=5 * a); p.rot('head', x=7 * a - 2.0 * sn_)
    p.move('head', y=-0.035 * a, z=-0.008 * a)
    for k in ('fL', 'fR'):
        v, pt = p.ik[k]; p.ik[k] = (v + Vector((0, -0.01 * a, 0)), 0)
    p.rot('earL', x=-8 * a); p.rot('earR', x=-8 * a); eyes(p, 1 - 0.3 * a)
    tail_side(p, 'tail2', 8 * a)
    return p

# ------------------------------------------------------------------ Paw
def paw(t):
    p = base()
    rest = FA['fL']
    ant = sm(0.0, 0.22, t); hit = sm(0.22, 0.34, t); ret = sm(0.5, 0.8, t)
    pts = [(rest, 0), (Vector((0.056, -0.080, 0.105)), -28), (Vector((0.044, -0.190, 0.082)), 12)]
    if t < 0.22: v = rest.lerp(pts[1][0], ant); pt = lerp(0, -28, ant)
    elif t < 0.5: v = pts[1][0].lerp(pts[2][0], hit); pt = lerp(-28, 12, hit)
    else: v = pts[2][0].lerp(rest, ret); pt = lerp(12, 0, ret)
    v = v + Vector((0, 0, 0.006 * math.sin(2 * PI * t / 0.8 * 2) * 0))
    p.ik['fL'] = (v, math.radians(pt)); p.pole['fL'] = Vector((0.2, 1.0, 0.3))
    lean = tri(t, 0.05, 0.3, 0.5, 0.8)
    p.root(r=(-2 * lean, 0, 0), pivot=(0, 0.14, 0.19)); p.move('root', x=-0.004 * lean)
    p.rot('head', x=6 * hit * (1 - ret), z=-5 * lean); p.rot('spine3', x=3 * lean)
    p.rot('earL', x=-10 * lean); p.rot('earR', x=-10 * lean)
    tail_side(p, 'tail2', -10 * lean); tail_side(p, 'tail3', -14 * lean)
    return p

# ------------------------------------------------------------------ Meow
def meow(t):
    p = base(); a = tri(t, 0.08, 0.28, 0.72, 0.92)
    j = tri(t, 0.12, 0.22, 0.7, 0.85) * (20 + 4 * math.sin(2 * PI * t / 0.14))
    p.rot('jaw', x=j); p.rot('head', x=-13 * a); p.rot('spine3', x=-3 * a); p.rot('spine2', x=-2 * a)
    p.move('head', y=-0.008 * a, z=0.004 * a)
    eyes(p, 1 - 0.22 * a)
    p.rot('earL', x=14 * a); p.rot('earR', x=14 * a)
    for i, bn in enumerate(('tail1', 'tail2', 'tail3', 'tail4')): p.rot(bn, x=-(4, 8, 10, 8)[i] * a)
    tail_side(p, 'tail3', 10 * a * math.sin(2 * PI * t / 0.5))
    return p

# ------------------------------------------------------------------ v2：種類ごとの立ち姿（ループ 3 秒・その場で小さく呼吸・しっぽゆらし）
def _breath(p, t, T, sp=1.0):
    br = math.sin(2 * PI * t / T); p.rot('spine3', x=1.0 * br * sp); p.rot('spine2', x=0.5 * br * sp); p.rot('head', x=-0.8 * br * sp)
    return br

def pose_elegant(t):
    """エレガント：頭を高く、前足をそろえ、しっぽを高く立てて先を丸める"""
    T = 3.0; w = 2 * PI * t / T; p = Pose()
    # 足：前足は体の中心線に寄せてそろえる。後ろ足は少し寄せる
    p.foot('fL', (0.028, FA['fL'].y - 0.012, FA['fL'].z), 0); p.foot('fR', (-0.028, FA['fR'].y - 0.012, FA['fR'].z), 0)
    p.foot('hL', (HIND_X * 0.92, FA['hL'].y, FA['hL'].z), 0); p.foot('hR', (-HIND_X * 0.92, FA['hR'].y, FA['hR'].z), 0)
    p.root(t=(0.001 * math.sin(w), 0, 0.0), r=(-3.0, 0, 0), pivot=(0, 0.14, 0.19 - SH))
    _breath(p, t, T, 0.8)
    p.rot('spine3', x=-5); p.rot('spine2', x=-2); p.rot('head', x=-9, z=3 * math.sin(w), y=1.5 * math.sin(w + 0.8))
    p.move('head', z=0.006)
    # しっぽ：根もとから高く立て、先を前へ丸める
    p.rot('tail1', x=-4); p.rot('tail3', x=6); p.rot('tail4', x=16)      # 休めの形（根もとから立って先が前へ丸まる）をさらに高く・丸く
    tail_wave(p, t, T, (2, 4, 6, 8), lag=0.6)
    p.rot('earL', x=-6, y=3); p.rot('earR', x=-6, y=-3)
    blink(p, t, 1.9)
    return p

def pose_playful(t):
    """遊び好き：片前足を軽く上げ、頭をかしげ、しっぽを高く。右目を閉じてウインク"""
    T = 3.0; w = 2 * PI * t / T; p = stand()
    fr = FA['fR']
    lift = 0.5 - 0.5 * math.cos(w)            # ゆっくり上下
    p.foot('fR', (fr.x - 0.012, fr.y - 0.040, fr.z + 0.050 + 0.008 * lift), -25)
    p.pole['fR'] = Vector((-0.2, 1.0, 0.3))
    p.root(t=(0.0, 0, 0.002 * math.sin(2 * w)), r=(1.5 + 0.8 * math.sin(2 * w), 2.0, 0), pivot=(0, 0.14, 0.19 - SH))
    _breath(p, t, T, 1.0)
    p.rot('spine3', z=4); p.rot('head', y=-15 - 1.5 * math.sin(w), z=5, x=-3)
    p.rot('tail1', x=-8); p.rot('tail4', x=8)
    tail_wave(p, t, T, (3, 7, 11, 15), lag=0.55)
    p.rot('earR', x=-10, y=-4); p.rot('earL', x=-4, y=4)
    p.rot('jaw', x=4)
    eyes(p, 1.0)      # ウインクは目の画像（wink_green の右半分 = 閉じた「＞」）で出す。スケールでつぶすと線が細くなって見えない
    return p

def pose_calm(t):
    """おだやか：頭を少し下げ、しっぽを低く巻く。両目を細く閉じる"""
    T = 3.0; w = 2 * PI * t / T; p = stand()
    p.root(t=(0, 0, -0.002 + 0.0012 * math.sin(w)), r=(1.5, 0, 0), pivot=(0, 0.14, 0.19 - SH))
    _breath(p, t, T, 1.2)
    p.rot('spine3', x=4); p.rot('spine2', x=1.5); p.rot('head', x=12, z=2 * math.sin(w), y=1.0 * math.sin(w + 1.0))
    tail_flat(p)
    for b, a in (('tail1', 22), ('tail2', 55), ('tail3', 70), ('tail4', 65)): tail_side(p, b, a + 2.0 * math.sin(w - 0.5 * int(b[-1])))
    for b, d in (('tail1', -26), ('tail2', -22), ('tail3', -12), ('tail4', -4)): p.rot(b, x=TAILUP * d)
    p.rot('earL', x=8, y=-2); p.rot('earR', x=8, y=2)
    eyes(p, 0.22 - 0.06 * math.sin(w))
    tail_ground(p)
    return p

CLIPS = [  # name, 秒, ループ, 関数
    ('Idle', 3.0, True, idle), ('Walk', 1.0, True, walk), ('Run', 0.6, True, run), ('JumpUp', 0.5, False, jumpup),
    ('Fall', 0.4, True, fall), ('Land', 0.3, False, land), ('Sit', 3.0, True, sit), ('Loaf', 4.0, True, loaf),
    ('Sleep', 4.0, True, sleep), ('Groom', 3.0, False, groom), ('Stretch', 2.0, False, stretch), ('Rub', 1.5, False, rub),
    ('Nose', 1.0, False, nose), ('Paw', 0.8, False, paw), ('Meow', 1.0, False, meow),
    ('PoseElegant', 3.0, True, pose_elegant), ('PosePlayful', 3.0, True, pose_playful), ('PoseCalm', 3.0, True, pose_calm)]

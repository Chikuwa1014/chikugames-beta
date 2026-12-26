"""ローポリ猫パラダイス：島づくりの道具（Blender の bmesh・BVH を使う）。
座標は X = 東、Y = 北、Z = 上（メートル。ゲームの x・z・y）。書き出すときに Z まわりに 180 度まわして glTF にする
（Babylon は左手系に読みかえるので、これでゲームの向きと合う）。
面ごとに色を持たせ、最後に「陰になる所」（まわりの物にふさがれている割合 AO）を頂点の色にかけて焼き込む。"""
import bpy, bmesh, json, math, struct, numpy as np, random
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau

def hx(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def mix(a, b, t): return hx_(a) * (1 - t) + hx_(b) * t
def hx_(c): return hx(c) if isinstance(c, str) else np.asarray(c, float)
def lite(c, k): 
    c = hx_(c); return np.clip(c + (1 - c) * k if k > 0 else c * (1 + k), 0, 1)

class G:
    """面のあつまり。push/pop で置く場所と向きを変える"""
    def __init__(self, seed=1):
        self.P = []; self.C = []; self.K = []   # 面の頂点、色、しるし（sway = 風でゆれる強さ）
        self.M = Matrix.Identity(4); self.stack = []; self.r = random.Random(seed); self.jit = 0.035; self.sway = 0.0
    def push(self, x=0, y=0, z=0, rz=0, rx=0, ry=0, s=1):
        self.stack.append(self.M.copy())
        self.M = self.M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Scale(s, 4)
        return self
    def pop(self): self.M = self.stack.pop()
    def __enter__(self): return self
    def __exit__(self, *a): self.pop()
    def face(self, pts, c, jit=None, sway=None):
        j = self.jit if jit is None else jit
        c = hx_(c) * (1 + self.r.uniform(-j, j))
        self.P.append([self.M @ Vector(p) for p in pts]); self.C.append(np.clip(c, 0, 1)); self.K.append(self.sway if sway is None else sway)
    def bm(self, bm, c, jit=None):
        """bmesh の面をそのまま足す。c は色か、(面の中心, 法線) → 色 の関数"""
        bm.normal_update()
        for f in bm.faces:
            col = c(f.calc_center_median(), f.normal) if callable(c) else c
            self.face([v.co.copy() for v in f.verts], col, jit)
        bm.free()
    # ---- 形 ----
    def box(self, cx, cy, z0, w, d, h, c, bev=0.0, rz=0, rx=0, ry=0, tw=1.0, td=1.0, edge=0.16, jit=None, top=None, skip_bottom=True, wob=0.0):
        """箱。bev = 角の面取り（ふちを明るくして、角のすれを見せる）。tw, td = 上の面の縮み。(cx, cy, z0) は底の中心"""
        r = self.r
        with self.push(cx, cy, z0, rz, rx, ry):
            hw, hd = w / 2, d / 2; b = min(bev, w * .3, d * .3, h * .3)
            def V(sx, sy, sz, ax):
                k = 1.0 if sz < 0 else 0.0
                fx = 1.0 if sz < 0 else tw; fy = 1.0 if sz < 0 else td
                x = sx * (hw * fx - (0 if ax == 0 else b)); y = sy * (hd * fy - (0 if ax == 1 else b)); z = (0 if ax == 2 else b) if sz < 0 else h - (0 if ax == 2 else b)
                return Vector((x, y, z)) + W[(sx, sy, sz)]
            W = {(a, e, f): Vector((r.uniform(-wob, wob), r.uniform(-wob, wob), r.uniform(-wob, wob))) for a in (-1, 1) for e in (-1, 1) for f in (-1, 1)}
            q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            base = hx_(c); ec = lite(base, edge); tc = hx_(top) if top is not None else base
            self.face([V(a, e, 1, 2) for a, e in q], tc, jit)
            if not skip_bottom: self.face([V(a, e, -1, 2) for a, e in q[::-1]], base, jit)
            for sy in (-1, 1): self.face([V(a, sy, e, 1) for a, e in (q if sy < 0 else q[::-1])], base, jit)
            for sx in (-1, 1): self.face([V(sx, a, e, 0) for a, e in (q if sx > 0 else q[::-1])], base, jit)
            if b > 0:
                for sx, sy in q:                                     # たての角
                    p = [V(sx, sy, -1, 0), V(sx, sy, 1, 0), V(sx, sy, 1, 1), V(sx, sy, -1, 1)]
                    self.face(p if sx * sy < 0 else p[::-1], ec, jit)
                for sx in (-1, 1):
                    p = [V(sx, -1, 1, 0), V(sx, 1, 1, 0), V(sx, 1, 1, 2), V(sx, -1, 1, 2)]; self.face(p if sx > 0 else p[::-1], ec, jit)
                for sy in (-1, 1):
                    p = [V(-1, sy, 1, 1), V(1, sy, 1, 1), V(1, sy, 1, 2), V(-1, sy, 1, 2)]; self.face(p if sy < 0 else p[::-1], ec, jit)
                for sx, sy in q:
                    p = [V(sx, sy, 1, 0), V(sx, sy, 1, 1), V(sx, sy, 1, 2)]; self.face(p if sx * sy > 0 else p[::-1], ec, jit)
    def beam(self, a, b, w, h, c, bev=0.012, edge=0.16):
        """a から b へのびる角材"""
        a, b = Vector(a), Vector(b); d = b - a; L = d.length
        self.stack.append(self.M.copy()); self.M = self.M @ Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        self.box(0, 0, 0, w, h, L, c, bev, edge=edge, skip_bottom=False); self.pop()
    def tube(self, path, rad, n, c, cap=True, jit=None, wob=0.0, sway=None):
        """折れ線にそった筒。rad は数か、点ごとの列。c は色か (i 番目の輪, j 番目の面) → 色"""
        P = [Vector(p) for p in path]; m = len(P); R = [rad] * m if not hasattr(rad, '__len__') else list(rad)
        rings = []; up = None
        for i in range(m):
            t = (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]).normalized()
            if up is None: up = t.orthogonal().normalized()
            u = (up - t * up.dot(t)).normalized(); v = t.cross(u); up = u
            rings.append([P[i] + (u * math.cos(TAU * j / n) + v * math.sin(TAU * j / n)) * R[i] * (1 + self.r.uniform(-wob, wob)) for j in range(n)])
        for i in range(m - 1):
            sw = sway(i) if callable(sway) else sway
            for j in range(n):
                k = (j + 1) % n; cc = c(i, j) if callable(c) else c
                if R[i + 1] < 1e-4: self.face([rings[i][j], rings[i][k], P[i + 1]], cc, jit, sw)
                elif R[i] < 1e-4: self.face([P[i], rings[i + 1][k], rings[i + 1][j]], cc, jit, sw)
                else: self.face([rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]], cc, jit, sw)
        if cap:
            c1 = c(m - 2, 0) if callable(c) else c
            if R[-1] > 1e-4: self.face(rings[-1], c1, jit)
            if R[0] > 1e-4: self.face(rings[0][::-1], c(0, 0) if callable(c) else c, jit)
    def lathe(self, prof, n, c, ph=0.0, jit=None, cap_top=False):
        """(半径, 高さ) の列をまわした形。c は色か (i, j, n) → 色"""
        for i in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[i], prof[i + 1]
            for j in range(n):
                a, b = TAU * (j + ph) / n, TAU * (j + 1 + ph) / n; cc = c(i, j) if callable(c) else c
                q = [(r0 * math.cos(a), r0 * math.sin(a), z0), (r0 * math.cos(b), r0 * math.sin(b), z0), (r1 * math.cos(b), r1 * math.sin(b), z1), (r1 * math.cos(a), r1 * math.sin(a), z1)]
                if r0 < 1e-5: q = [q[0], q[2], q[3]]
                elif r1 < 1e-5: q = q[:3]
                self.face(q, cc, jit)
        if cap_top:
            r, z = prof[-1]; self.face([(r * math.cos(TAU * (j + ph) / n), r * math.sin(TAU * (j + ph) / n), z) for j in range(n)], c(len(prof) - 2, 0) if callable(c) else c, jit)
    def rock(self, x, y, z, sx, sy, sz, c, n=22, top=None, flat=None, seed=None):
        """でこぼこの岩（点をばらまいた凸の形）。(x, y, z) は底の中心。top = 上を向いた面の色（こけ・日なた）。flat = 上を平らにする高さの割合"""
        r = random.Random(seed) if seed is not None else self.r; bm = bmesh.new()
        for i in range(n):
            u = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized() * r.uniform(.88, 1.0)
            zz = (u.z * .5 + .5) if u.z > -0.2 else 0.0
            if flat: zz = min(zz / flat, 1.0)
            bm.verts.new((u.x * sx / 2, u.y * sy / 2, zz * sz))
        bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.dissolve_limit(bm, angle_limit=0.12, verts=bm.verts, edges=bm.edges)
        for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
        cc = hx_(c); tc = hx_(top) if top is not None else lite(cc, .18)
        with self.push(x, y, z):
            self.bm(bm, lambda p, nn: tc if nn.z > .72 else (cc if nn.z > -.3 else lite(cc, -.2)), .07)
    def chisel(self, x, y, z0, w, d, h, c, top=None, seed=0, seg=1.0, rough=.09, tz=.0):
        """四角い岩：箱の横の面をけずったような、でこぼこの岩。上の面は z0+h で平ら（立てる）。"""
        r = random.Random(seed); bm = bmesh.new(); hw, hd = w / 2, d / 2
        lay = max(2, int(round(h / (.62 * seg))) + 1); per = []
        nx, ny = max(2, int(round(w / (.7 * seg)))), max(2, int(round(d / (.7 * seg))))
        for i in range(nx): per.append((-hw + w * i / nx, -hd))
        for i in range(ny): per.append((hw, -hd + d * i / ny))
        for i in range(nx): per.append((hw - w * i / nx, hd))
        for i in range(ny): per.append((-hw, hd - d * i / ny))
        rings = []
        for k in range(lay + 1):
            t = k / lay; ring = []
            step = r.uniform(-.02, .05) if 0 < k < lay else 0
            for px, py in per:
                f = 1 + (.10 * (1 - t)) + step
                ox = r.uniform(-rough, rough * .5) if k < lay else r.uniform(-.05, .02); 
                L = math.hypot(px, py); corner = abs(px) > hw - 1e-6 and abs(py) > hd - 1e-6
                q = f + ox / L * 1.0 - (.055 if corner else 0)
                ring.append(bm.verts.new((px * q, py * q, h * t + (r.uniform(-.12, .12) * h / lay if 0 < k < lay else 0) - (.0 if k == lay else 0))))
            rings.append(ring)
        n = len(per)
        for k in range(lay):
            for j in range(n):
                a, b, c2, d2 = rings[k][j], rings[k][(j + 1) % n], rings[k + 1][(j + 1) % n], rings[k + 1][j]
                if r.random() < .5: bm.faces.new((a, b, c2)); bm.faces.new((a, c2, d2))
                else: bm.faces.new((a, b, d2)); bm.faces.new((b, c2, d2))
        cen = bm.verts.new((r.uniform(-.2, .2), r.uniform(-.2, .2), h + tz))
        for j in range(n): bm.faces.new((rings[-1][j], rings[-1][(j + 1) % n], cen))
        cc = hx_(c); tc = hx_(top) if top is not None else lite(cc, .2)
        strata = [r.uniform(-.09, .09) for _ in range(lay + 2)]
        def colr(p, nn):
            if nn.z > .8: return tc
            return lite(cc, strata[int(max(0, min(lay, p.z / h * lay)))] + nn.x * .05)
        with self.push(x, y, z0): self.bm(bm, colr, .05)
    def leaves(self, cx, cy, cz, rx, ry, rz, n, size, cols, core=None, up=0.35, sway=.6, seed=None, low=-.55):
        """葉のかたまり：中の暗い芯と、外側にうろこのように重なる葉（まん中で折れた 2 枚の面）"""
        r = random.Random(seed) if seed is not None else self.r
        if core is not None:
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
            for v in bm.verts: v.co = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz)) * r.uniform(.78, .9)
            old = self.sway; self.sway = sway * .8
            with self.push(cx, cy, cz): self.bm(bm, core, .06)
            self.sway = old
        gold = math.pi * (3 - math.sqrt(5)); L = Vector((-.45, -.35, .8)).normalized()
        for i in range(n):
            z = 1 - (i + .5) / n * (1 - low); q = math.sqrt(max(0, 1 - z * z)); a = i * gold + r.uniform(-.25, .25)
            nrm = Vector((math.cos(a) * q, math.sin(a) * q, z)); k = r.uniform(.86, 1.08)
            p = Vector((nrm.x * rx, nrm.y * ry, nrm.z * rz)) * k + Vector((cx, cy, cz))
            down = Vector((0, 0, -1)); t = down - nrm * down.dot(nrm)
            if t.length < .2: t = Vector((math.cos(a * 3), math.sin(a * 3), 0))
            t = (t.normalized() + nrm * (up + r.uniform(-.1, .35)) + Vector((r.uniform(-.5, .5), r.uniform(-.5, .5), 0)) * .8).normalized()
            sd = t.cross(nrm).normalized(); s = size * r.uniform(.75, 1.25); up_ = sd.cross(t).normalized()
            if up_.dot(nrm) < 0: up_ = -up_
            b0 = p - t * s * .5; tip = p + t * s * .62; l = p + sd * s * .36 - up_ * s * .10; rr = p - sd * s * .36 - up_ * s * .10
            lum = nrm.dot(L); c = cols[min(len(cols) - 1, max(0, int((lum * .5 + .5) * len(cols) + r.uniform(-.6, .6))))]
            self.face([b0, tip, l], c, .05, sway); self.face([b0, rr, tip], lite(c, .07), .05, sway)
    # ---- まとめ ----
    def merge(self, o, x=0, y=0, z=0, rz=0, s=1):
        M = self.M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Scale(s, 4)
        for p, c, k in zip(o.P, o.C, o.K): self.P.append([M @ q for q in p]); self.C.append(c); self.K.append(k)
    def tris(self): return sum(len(p) - 2 for p in self.P)

def bvh_of(polys):
    V = []; F = []
    for p in polys: k = len(V); V.extend(p); F.append(list(range(k, k + len(p))))
    return BVHTree.FromPolygons(V, F)

def ao_bake(g, extra=(), rays=28, dist=1.6, floor=None, dark=(.50, .49, .60), power=.95, skip=None):
    """頂点ごとに半球へ光線をとばし、ふさがれた割合だけ暗くする（影は青みのある色）。返す: 面ごとの頂点色の列"""
    bvh = bvh_of((g.P if skip is None else g.P[:skip[0]] + g.P[skip[1]:]) + list(extra)); rnd = random.Random(7); out = []
    dirs = []
    for i in range(rays):
        z = math.sqrt((i + .5) / rays); a = i * 2.399963; q = math.sqrt(1 - z * z); dirs.append(Vector((q * math.cos(a), q * math.sin(a), z)))
    dk = np.array(dark); cache = {}
    for p, c, sw in zip(g.P, g.C, g.K):
        n = (p[1] - p[0]).cross(p[2] - p[0])
        if len(p) > 3 and n.length < 1e-9: n = (p[2] - p[0]).cross(p[3] - p[0])
        if n.length < 1e-12: out.append([c] * len(p)); continue
        n.normalize()
        if (callable(sw) or sw > 0) and n.z < 0: n = -n
        cen = sum(p, Vector()) / len(p); u = n.orthogonal().normalized(); v = n.cross(u); cs = []
        for q in p:
            key = (round(q.x, 3), round(q.y, 3), round(q.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            o = cache.get(key)
            if o is None:
                s = q.lerp(cen, .12) + n * .006; hit = 0.0
                for d in dirs:
                    dd = u * d.x + v * d.y + n * d.z
                    if floor is not None and dd.z < -.05 and (s.z - floor) / -dd.z < dist: hit += .6; continue
                    h = bvh.ray_cast(s, dd, dist)
                    if h[0] is not None: hit += 1 - .75 * (h[3] / dist)
                o = cache[key] = (1 - hit / rays) ** power
            cs.append(np.clip(c * (dk + (1 - dk) * o) * 1.03, 0, 1))
        out.append(cs)
    return out

def write_glb(path, meshes):
    """meshes: [(名前, G, 頂点色の列)]。位置 float32・色 ubyte4（a = 風でゆれる強さ）。法線は書かない（面ごとの陰影は画面側で出す）。
    色は sRGB の数のまま入れてある（ゲームの StandardMaterial が、そのまま掛けるため）。"""
    j = {'asset': {'version': '2.0', 'generator': 'nekoparadise/dev/blender (Chikuwa1014)'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes)))}],
         'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [{'name': 'land', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True}]}
    buf = bytearray()
    def view(b, tgt):
        while len(buf) % 4: buf.append(0)
        j['bufferViews'].append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(b), 'target': tgt}); buf.extend(b); return len(j['bufferViews']) - 1
    rep = {}
    for name, g, cols in meshes:
        idx = {}; V = []; C = []; I = []
        for p, cs, sw in zip(g.P, cols, g.K):
            ids = []
            for k, q in enumerate(p):
                if callable(sw): w = sw(q)
                else: w = sw
                col = tuple(int(round(x * 255)) for x in cs[k]) + (int(round(max(0, min(1, 1 - w)) * 255)),)
                key = (round(-q.x, 4), round(q.z, 4), round(q.y, 4)) + col     # 180 度まわして glTF（Y 上）へ
                i = idx.get(key)
                if i is None: i = idx[key] = len(V); V.append(key[:3]); C.append(col)
                ids.append(i)
            for k in range(1, len(ids) - 1): I.extend((ids[0], ids[k], ids[k + 1]))
        V = np.array(V, np.float32); C = np.array(C, np.uint8); I = np.array(I, np.uint32 if len(V) > 65535 else np.uint16); n = len(j['nodes']); a = len(j['accessors'])
        j['accessors'] += [{'bufferView': view(V.tobytes(), 34962), 'componentType': 5126, 'count': len(V), 'type': 'VEC3', 'min': V.min(0).tolist(), 'max': V.max(0).tolist()},
                           {'bufferView': view(C.tobytes(), 34962), 'componentType': 5121, 'normalized': True, 'count': len(C), 'type': 'VEC4'},
                           {'bufferView': view(I.tobytes(), 34963), 'componentType': 5125 if I.dtype == np.uint32 else 5123, 'count': len(I), 'type': 'SCALAR'}]
        j['meshes'].append({'name': name, 'primitives': [{'attributes': {'POSITION': a, 'COLOR_0': a + 1}, 'indices': a + 2, 'material': 0}]}); j['nodes'].append({'name': name, 'mesh': n})
        rep[name] = len(I) // 3
    while len(buf) % 4: buf.append(0)
    j['buffers'] = [{'byteLength': len(buf)}]; js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf))); f.write(struct.pack('<II', len(js), 0x4E4F534A) + js); f.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
    return rep, 28 + len(js) + len(buf)

# ---- 地面（js/data.js の NP.H・NP.coast と同じ式）----
class Land:
    def __init__(self, L): self.L = L
    def coast(self, a): return 20.6 + .8 * math.sin(2 * a + 1) + .5 * math.sin(3 * a + 2) + .3 * math.sin(5 * a)
    def inland(self, x, y): return math.hypot(x, y) - self.coast(math.atan2(y, x))
    def H(self, x, y):
        h = 0
        for q in self.L['hills']:
            d = math.hypot(x - q['x'], y - q['z']) / q['r']
            if d < 1: h += q['h'] * (.5 + .5 * math.cos(d * math.pi))
        r = math.hypot(x, y)
        if r < 18: return h
        d = self.inland(x, y)
        if d <= 0: return h
        return h * max(0, 1 - d / 3) - (.05 * d * d if d < 5 else 1.25 + .5 * (d - 5))
    def pathD(self, x, y):
        m = 99
        for P in self.L['paths']:
            for (ax, ay), (bx, by) in zip(P, P[1:]):
                dx, dy = bx - ax, by - ay; t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); m = min(m, math.hypot(x - ax - dx * t, y - ay - dy * t))
        return m

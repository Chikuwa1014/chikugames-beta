"""サイレント夜：除染室（地下2階）の床。使い方: /tmp/bl/bvenv/bin/python decon_floor.py <出力フォルダ>
単位 m・床 Z=0・原点は部屋の中心（5.6 角）。ゲームでは `placeGLB('decon_floor.glb', 中心, 0, ...[grate])`（古い平らな板は読めたら隠れる）。
本物の除染室の床：ステンレスの排水グレーチング（細い縦の板と横の棒に厚みがある）の 3×3 枚＋中央の丸い排水口（同心円とスポーク）、外周の溝、ふちの少し高い樹脂の枠。
グレーチングの隙間から、暗い濡れた排水槽（z=.005）が見える。ぬれたしみ・薬品の黄緑のかたまり・棒の交点のさび・排水口のそばの乾いた血は、画像（色・法線・粗さ）に焼く。
上面は z=.014〜.023（ふちだけ .03）。歩くのに当たり判定は付けない。"""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy, bmesh
import numpy as np
from props import reset, mat, hexc, export, preview, OUT

S = 5.6; R = 1024
ZS = .005          # 排水槽の底
BZ1 = .019; RZ1 = .012; FZ1 = .023   # 板・横棒・枠の上面
PW = 1.693; PG = .04; PC = (-PW - PG, 0, PW + PG)   # グレーチング 1 枚の幅・すきま・中心
BP = .062; RP = .17                                   # 板のならび・横棒のならび
RC = .5            # 排水口の丸い穴の半径

def slope(x, y):   # 中央の排水口へ、ほんの少し下る
    r = min(math.hypot(x, y), 3.9); return -.004 * (1 - r / 3.9)

# ---------- 画像（numpy） ----------
def fbm(seed, lo=2, hi=40, shape=(R, R), aniso=None):
    rng = np.random.default_rng(seed); h, w = shape
    ky = np.fft.fftfreq(h)[:, None] * h; kx = np.fft.fftfreq(w)[None, :] * w
    k = np.sqrt(kx ** 2 + ky ** 2) + 1e-6
    amp = np.where((k >= lo) & (k <= hi), 1 / k, 0)
    if aniso: amp = amp * np.exp(-(kx / aniso) ** 2)      # 横にのびたすじ
    a = np.real(np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random(shape))))
    return (a - a.min()) / (a.max() - a.min() + 1e-9)

def st(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)

ax = (np.arange(R) + .5) / R * S - S / 2
X, Y = np.meshgrid(ax, ax)      # 行が y（下から上）、列が x
RAD = np.hypot(X, Y)
EDGE = np.maximum(np.abs(X), np.abs(Y))

def col(h): return np.array(hexc(h))
def mixc(base, c, f): return base * (1 - f[..., None]) + np.array(c) * f[..., None]

def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)

def normal_from(h, k):
    gy, gx = np.gradient(h, axis=(0, 1)); gx *= k * R; gy *= k * R
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5

# 共通のしみの形
CRUST = fbm(11, 3, 30); BLOOD_N = fbm(23, 3, 60); WET = fbm(5, 2, 12)
near_edge = st(EDGE, 2.3, 2.7)
near_drain = 1 - st(RAD, .5, 1.3)
crust_m = st(CRUST, .6, .64) * np.clip(near_edge * 1.0 + near_drain * .6 - .1, 0, 1)
crust_core = st(CRUST, .66, .7) * np.clip(near_edge + near_drain * .5 - .1, 0, 1)
# 乾いた血：排水口のそば（少し +y 寄り）のしぶきと、溝へのびる細いあと
bx, by = X - .18, Y - .38
bl = st(BLOOD_N, .6, .66) * (1 - st(np.hypot(bx, by * 1.2), .15, .8))
trail = st(fbm(31, 8, 80, aniso=14), .55, .62) * (1 - st(np.abs(X - .2 - .05 * np.sin(Y * 3)), .02, .09)) * st(Y, .3, .5) * (1 - st(Y, 2.0, 2.6))
blood_m = np.clip(bl + trail * .8, 0, 1)

def steel_images():
    base = np.ones((R, R, 3)) * col('#bcc5c9')
    streak = fbm(3, 2, 200, aniso=12)        # 横のすじ（ブラシ仕上げ）
    base *= (.78 + .4 * streak)[..., None]
    dirt = st(fbm(7, 2, 25), .5, .75)
    base = mixc(base, col('#3d4244'), dirt * .55)
    # 外周のふち（樹脂のコーティング。青灰色）
    ep = EDGE > 2.7
    epc = col('#5d6e75') * (.8 + .35 * fbm(41, 4, 120))[..., None]
    scuff = st(fbm(43, 20, 250), .62, .7)
    epc = mixc(epc, col('#b4bcbe'), scuff * .6)
    # 角の黄色と黒の警告のしま
    corner = ((np.abs(X) > 2.2) & (np.abs(Y) > 2.2)) & ep | (((np.abs(X) > 2.7) & (np.abs(Y) > 1.9)) | ((np.abs(Y) > 2.7) & (np.abs(X) > 1.9)))
    stripe = ((X * np.sign(Y + 1e-6) + Y * np.sign(X + 1e-6)) * 11) % 1 < .5
    haz = np.where(stripe[..., None], col('#b9951c'), col('#1c1d1c')) * (.75 + .4 * fbm(47, 4, 100))[..., None]
    haz = mixc(haz, col('#8a8f8c'), st(fbm(49, 10, 200), .6, .7) * .7)
    epc = np.where((corner & ep)[..., None], haz, epc)
    base = np.where(ep[..., None], epc, base)
    # 棒の交点のさび（横棒の x の位置に、点々と）
    rust = np.zeros((R, R))
    for pi in PC:
        for m in range(14):
            rx = pi - PW / 2 + .06 + m * RP
            d = np.abs(X - rx)
            rust = np.maximum(rust, st(1 - d / .035, 0, 1) * 1.0)
    rn = fbm(61, 4, 120)
    rust = rust * st(rn, .35, .6) * np.clip(.35 + near_edge * .8 + near_drain * .6, 0, 1)
    rust = np.clip(rust + st(fbm(63, 2, 25), .72, .8) * .5 * (near_edge + near_drain * .8), 0, 1)
    base = mixc(base, col('#6e3b1c') * (.7 + .5 * fbm(65, 20, 200))[..., None], rust * .8)
    # 薬品の黄緑のこびりつき
    base = mixc(base, col('#8f9158') * (.7 + .4 * fbm(67, 10, 150))[..., None], crust_m * .6)
    base = mixc(base, col('#b4b78a'), crust_core * .4)
    # 乾いた血
    bc = mixc(np.ones((R, R, 3)) * col('#4a0f0c'), col('#220706'), st(fbm(69, 4, 60), .4, .7))
    base = mixc(base, bc, blood_m * .8)
    h = .5 + (streak - .5) * .35 + (fbm(71, 30, 250) - .5) * .25 + crust_m * .6 + rust * .25
    h = np.where(ep, .5 + (fbm(41, 4, 120) - .5) * .2, h)
    return base, normal_from(h, .0005)

def sump_images():
    base = np.ones((R, R, 3)) * col('#14181a')
    low = fbm(81, 2, 30)
    base *= (.6 + .9 * low)[..., None]
    stain = st(fbm(83, 2, 16), .52, .75)
    base = mixc(base, col('#241a10'), stain * .7)
    base = mixc(base, col('#101a1a'), st(WET, .55, .7) * .5)       # ぬれて青みがかったところ
    # 排水口の周りの茶色い水あか
    ring = st(1 - np.abs(RAD - .62) / .22, 0, 1) * st(fbm(85, 3, 50), .4, .7)
    base = mixc(base, col('#3a2815'), ring * .8)
    pit = 1 - st(RAD, .1, .5)
    base = mixc(base, col('#030404'), pit * .9)                     # 排水口の穴は真っ暗
    # 薬品のかたまり（黄緑のうすい殻）
    cr = crust_m * 1.0
    cc = col('#7f8548') * (.7 + .5 * fbm(87, 8, 150))[..., None]
    base = mixc(base, cc, cr * .85)
    base = mixc(base, col('#a9ad7c'), crust_core * .5)
    # 乾いた血
    bc = mixc(np.ones((R, R, 3)) * col('#5c1410'), col('#260807'), st(fbm(89, 4, 60), .4, .7))
    base = mixc(base, bc, blood_m * .95)
    # 粗さ：ぬれた場所はつるつる、かたまりはざらざら
    puddle = st(WET, .5, .62) * (1 - crust_m) * (1 - blood_m * .5)
    rough = .85 - .7 * puddle + .1 * (fbm(91, 20, 200) - .5)
    rough = np.where(crust_m > .1, .85, rough)
    rough = np.clip(rough, .08, 1)
    h = .5 + (fbm(93, 3, 200) - .5) * .25 + crust_m * 1.0 + crust_core * .5 + blood_m * .15 - puddle * .1
    return base, normal_from(h, .0007), rough

def to_img(name, arr, srgb_col=True, rgb=True):
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    if srgb_col: arr = srgb(arr)
    rgba = np.ones((h, w, 4), dtype=np.float32); rgba[..., :3] = arr
    img.colorspace_settings.name = 'sRGB' if srgb_col else 'Non-Color'
    img.pixels.foreach_set(rgba.ravel()); img.update()
    img.filepath_raw = f'/tmp/_decon_{name}.png'; img.file_format = 'PNG'; img.save()    # いったんファイルにして読み直す（pack だけだと中身が空になる）
    img2 = bpy.data.images.load(img.filepath_raw); img2.colorspace_settings.name = img.colorspace_settings.name; img2.pack()
    return img2

def make_mat(name, color, normal, mr=None, rough=.4, metal=.6):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    t1 = N.new('ShaderNodeTexImage'); t1.image = to_img(name + '_c', color); L.new(t1.outputs['Color'], b.inputs['Base Color'])
    t2 = N.new('ShaderNodeTexImage'); t2.image = to_img(name + '_n', normal, False)
    nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
    L.new(t2.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if mr is not None:
        m4 = mr.reshape(R // 4, 4, R // 4, 4).mean((1, 3)); a = np.zeros((R // 4, R // 4, 3)); a[..., 0] = 1; a[..., 1] = m4; a[..., 2] = metal
        t3 = N.new('ShaderNodeTexImage'); t3.image = to_img(name + '_mr', a, False)
        sp = N.new('ShaderNodeSeparateColor'); L.new(t3.outputs['Color'], sp.inputs['Color'])
        L.new(sp.outputs['Green'], b.inputs['Roughness']); L.new(sp.outputs['Blue'], b.inputs['Metallic'])
    return m

# ---------- 形 ----------
class Mesh:
    def __init__(self, name):
        self.bm = bmesh.new(); self.uv = self.bm.loops.layers.uv.new('UVMap'); self.name = name
    def _v(self, x, y, z): return self.bm.verts.new((x, y, z + slope(x, y)))
    sv = None   # ふちの枠の側面は、画像の外周の帯（樹脂）の色を使う
    def quad(self, pts, side=None):
        vs = [self._v(*p) for p in pts]; f = self.bm.faces.new(vs)
        for l, p in zip(f.loops, pts):
            if side is None: l[self.uv].uv = ((p[0] + S / 2) / S, (p[1] + S / 2) / S)
            elif self.sv is not None: l[self.uv].uv = (((p[1] if side == 'x' else p[0]) + S / 2) / S * .5 + .25, self.sv)
            elif side == 'x': l[self.uv].uv = ((p[1] + S / 2) / S, .5 + p[2] * 6)
            else: l[self.uv].uv = ((p[0] + S / 2) / S, .5 + p[2] * 6)
    def box(self, x0, x1, y0, y1, z0, z1, noend=None):
        """noend='x'：x の端の面を作らない（板の端は枠や排水口の下に隠れる）、'y'：y の端の面を作らない（横棒）"""
        if x1 - x0 < 1e-4 or y1 - y0 < 1e-4: return
        self.quad([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])
        self.quad([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], 'y') if noend != 'y' else None
        self.quad([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], 'y') if noend != 'y' else None
        self.quad([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], 'x') if noend != 'x' else None
        self.quad([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], 'x') if noend != 'x' else None
    def annulus(self, r0, r1, z0, z1, seg=36):
        for i in range(seg):
            a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
            c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
            self.quad([(r0 * c0, r0 * s0, z1), (r1 * c0, r1 * s0, z1), (r1 * c1, r1 * s1, z1), (r0 * c1, r0 * s1, z1)])
            self.quad([(r1 * c0, r1 * s0, z0), (r1 * c1, r1 * s1, z0), (r1 * c1, r1 * s1, z1), (r1 * c0, r1 * s0, z1)], 'y')
            self.quad([(r0 * c1, r0 * s1, z0), (r0 * c0, r0 * s0, z0), (r0 * c0, r0 * s0, z1), (r0 * c1, r0 * s1, z1)], 'y')
    def disc(self, r, z, seg=24):
        for i in range(seg):
            a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
            self.quad([(0, 0, z), (r * math.cos(a0), r * math.sin(a0), z), (r * math.cos(a1), r * math.sin(a1), z)] + [])
    def obj(self, m):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free()
        ob = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(ob)
        for p in me.polygons: p.use_smooth = False
        me.materials.append(m); return ob

def build():
    steel = Mesh('steel'); sump = Mesh('sump')
    # 排水槽の底（外周の溝も同じ面）
    h = S / 2 - .08
    sump.quad([(-h, -h, ZS), (h, -h, ZS), (h, h, ZS), (-h, h, ZS)])
    # ふちの枠（4 本。上面 .03）
    e0, e1 = 2.7, 2.8
    steel.sv = .004
    steel.box(-2.8, 2.8, e0, e1, 0, .03); steel.box(-2.8, 2.8, -e1, -e0, 0, .03)
    steel.box(-e1, -e0, -e0, e0, 0, .03); steel.box(e0, e1, -e0, e0, 0, .03)
    steel.sv = None
    # グレーチング 9 枚
    for pj, cy in enumerate(PC):
        for pi, cx in enumerate(PC):
            x0, x1, y0, y1 = cx - PW / 2, cx + PW / 2, cy - PW / 2, cy + PW / 2
            center = (pi == 1 and pj == 1)
            fw = .014
            # 枠（4 辺。中央の枠も丸く切らずに四角のまま、板は丸を避ける）
            steel.box(x0, x1, y0, y0 + fw, ZS, FZ1); steel.box(x0, x1, y1 - fw, y1, ZS, FZ1)
            steel.box(x0, x0 + fw, y0 + fw, y1 - fw, ZS, FZ1); steel.box(x1 - fw, x1, y0 + fw, y1 - fw, ZS, FZ1)
            ix0, ix1, iy0, iy1 = x0 + fw, x1 - fw, y0 + fw, y1 - fw
            def segs(a0, a1, perp):   # 排水口の丸の中を避ける
                if not center: return [(a0, a1)]
                d = RC * RC - perp * perp
                if d <= 0: return [(a0, a1)]
                hw = math.sqrt(d); out = []
                if a0 < -hw: out.append((a0, min(a1, -hw)))
                if a1 > hw: out.append((max(a0, hw), a1))
                return out
            n = int((iy1 - iy0 - .01) / BP)
            for k in range(n):
                y = iy0 + .02 + k * BP; yc = y + .004
                for (a, b) in segs(ix0, ix1, yc - 0 if True else 0) if not center else [s for s in segs(ix0 - cx, ix1 - cx, yc - cy)]:
                    aa, bb = (a, b) if not center else (a + cx, b + cx)
                    steel.box(aa, bb, y, y + .008, ZS, BZ1, 'x')
            nr = int((ix1 - ix0 - .01) / RP)
            for m in range(nr):
                x = ix0 + .06 + m * RP - .0035
                for (a, b) in ([(iy0, iy1)] if not center else [(s[0] + cy, s[1] + cy) for s in segs(iy0 - cy, iy1 - cy, x + .0035 - cx)]):
                    steel.box(x, x + .007, a, b, ZS, RZ1, 'y')
    # 中央の排水口：外の枠・同心円・スポーク・中心の栓
    steel.annulus(.47, .55, ZS, .03, 32)
    for r in (.12, .2, .28, .36, .43):
        steel.annulus(r, r + .026, ZS, BZ1 - .002, 28)
    for k in range(10):
        a = 2 * math.pi * k / 10; c, s = math.cos(a), math.sin(a)
        # 回転させた細い板（4 角を直接）
        w = .012; r0, r1 = .06, .47
        pts = lambda z: [(r0 * c - w * s, r0 * s + w * c, z), (r1 * c - w * s, r1 * s + w * c, z), (r1 * c + w * s, r1 * s - w * c, z), (r0 * c + w * s, r0 * s - w * c, z)]
        steel.quad(pts(.015))
        steel.quad([(r1 * c - w * s, r1 * s + w * c, ZS), (r1 * c + w * s, r1 * s - w * c, ZS), (r1 * c + w * s, r1 * s - w * c, .015), (r1 * c - w * s, r1 * s + w * c, .015)], 'y')
    steel.annulus(0.0001, .075, ZS, .024, 20)
    return steel, sump

def main():
    reset()
    sc, sn = steel_images(); uc, un, ur = sump_images()
    mst = make_mat('mat_decon_steel', sc, sn, rough=.5, metal=.18)
    msp = make_mat('mat_decon_sump', uc, un, mr=ur, rough=.5, metal=.0)
    steel, sump = build()
    steel.obj(mst); sump.obj(msp)
    export('decon_floor')
    return

if __name__ == '__main__':
    main()
    # 確認の絵（Cycles）
    import shutil
    _r = bpy.ops.render.render      # 床は暗い色なので、確認の絵は明かりを強くする
    def _bright(*a, **k):
        for lt in bpy.data.lights: lt.energy = 1500 if lt.name.startswith('k') else 500
        return _r(*a, **k)
    bpy.types.Operator  # noqa
    import types
    bpy.ops.render.render = _bright
    preview('decon_floor_near', 1.7, (.25, .2, 0), -25, 40)
    preview('decon_floor_far', 7.5, (0, 0, 0), -20, 55)
    preview('decon_floor_edge', 1.4, (2.3, -2.3, 0), -30, 35)

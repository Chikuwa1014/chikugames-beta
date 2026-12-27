"""サイレント・ダウンヒル：雪をかぶったモミの木の絵を作る。
枝 1 本（針葉と雪を本物の形で作る）を真上から描いた「枝の札」と、木 1 本を横から描いた「遠くの木の札」、枝の並び（fir.json）を出す。
ゲームでは、近い木は枝の札を fir.json の並びで組み、遠い木は横からの札を十字に立てる（js/world.js の firHi・firLo）。
使い方：<bpy の入った python> fir.py <作業フォルダ> [枚数の少ない試し描きなら draft]"""
import bpy, sys, math, json, os
import numpy as np
from mathutils import Matrix, Euler, Vector
W = sys.argv[1]; DRAFT = 'draft' in sys.argv; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../assets/tex'); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 8 if DRAFT else 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.cycles.max_bounces = 3; sc.render.threads_mode = 'AUTO'
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .92


def mat(n, c):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; return m


NEED = [mat('n%d' % i, c) for i, c in enumerate([(.014, .036, .022), (.024, .056, .032), (.040, .078, .046)])]; WOOD = mat('wood', (.05, .032, .022)); SNOW = mat('snow', (.80, .84, .92)); FROST = mat('frost', (.42, .50, .58))
BEND, SIDE = .30, .24          # 枝先の下がり・両わきの下がり（枝の長さを 1 としたとき）


def bend(p):
    p = p.copy(); p[:, 2] -= BEND * np.clip(p[:, 1], 0, 2) ** 2 + SIDE * np.abs(p[:, 0]); return p


def mesh(n, V, F, mats, mi):
    me = bpy.data.meshes.new(n); me.from_pydata(V.tolist(), [], F.tolist()); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index', np.asarray(mi, dtype=np.int32)); me.update(); o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); return o


def branch(seed, cover):
    """長さ 1 の枝。+Y が枝先、+Z が上"""
    R = np.random.default_rng(seed); tw = [((0, 0), (0, 1.0), .012)]; n = 19
    for i in range(n):
        y = .07 + .86 * i / (n - 1)
        for s in (-1, 1):
            ln = (.40 * math.sin(math.pi * (.16 + .80 * (y ** .85))) + .05) * R.uniform(.78, 1.12); a = math.radians(R.uniform(42, 58)); y0 = y + R.uniform(-.018, .018); e = (s * ln * math.sin(a), y0 + ln * math.cos(a)); tw.append(((0, y0), e, .006))
            for k in range(int(ln / .062)):
                t = (k + 1) * .062 / ln
                if t > .92: break
                for q in (-1, 1):
                    l2 = .085 * (1 - t * .6) * R.uniform(.7, 1.2); d = math.atan2(e[0], e[1] - y0) + q * math.radians(48); b = (e[0] * t, y0 + (e[1] - y0) * t); tw.append((b, (b[0] + math.sin(d) * l2, b[1] + math.cos(d) * l2), .0035))
    V, F, M = [], [], []; SV, SR = [], []
    for (x0, y0), (x1, y1), r in tw:
        L = math.hypot(x1 - x0, y1 - y0); dx, dy = (x1 - x0) / L, (y1 - y0) / L; i = len(V)
        for (x, y, rr) in ((x0, y0, r), (x1, y1, r * .4)):
            for q in range(4): c, s = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2); V.append((x - dy * c * rr, y + dx * c * rr, s * rr))
        for q in range(4): F.append((i + q, i + (q + 1) % 4, i + 4 + (q + 1) % 4, i + 4 + q)); M.append(3)
        m = int(L / (.0030 if r < .01 else .0045))
        for k in range(m):
            t = (k + R.random()) / m; x, y = x0 + dx * L * t, y0 + dy * L * t; ph = R.uniform(0, 6.283); fw = R.uniform(.5, .95); nl = .030 * R.uniform(.75, 1.2) * (1 if r < .01 else .8); sd = math.cos(ph) * math.sqrt(1 - fw * fw); up = math.sin(ph) * math.sqrt(1 - fw * fw) * .7; d = np.array((dx * fw - dy * sd, dy * fw + dx * sd, up)); w = np.array((-d[1], d[0], .3)); w /= np.linalg.norm(w); w *= .0019; b = np.array((x, y, 0.)); i = len(V); V += [tuple(b - w), tuple(b + w), tuple(b + d * nl * .7 + w * .8), tuple(b + d * nl), tuple(b + d * nl * .7 - w * .8)]; F.append((i, i + 1, i + 2, i + 3, i + 4)); M.append(int(R.integers(0, 3)))
        # 雪：小枝にそって、上に乗る。枝先は葉を見せる
        for k in range(max(1, int(L / .016))):
            t = (k + .5) / max(1, int(L / .016)); x, y = x0 + dx * L * t, y0 + dy * L * t; tip = max(abs(x) * 1.9, y - .25); nz = math.sin(x * 21 + seed) * math.sin(y * 17 + seed * 2) * .22
            if R.random() < cover + nz - max(0, tip - .35) * .62: SV.append((x + R.normal(0, .006), y + R.normal(0, .006), .010 + R.uniform(0, .010))); SR.append(R.uniform(.009, .019) * (1.15 if r > .004 else .9))
    F2 = [f if len(f) == 5 else f for f in F]; me = bpy.data.meshes.new('b'); me.from_pydata(bend(np.array(V)).tolist(), [], F2); [me.materials.append(m) for m in NEED + [WOOD]]; me.polygons.foreach_set('material_index', np.array(M, dtype=np.int32)); me.update(); o = bpy.data.objects.new('b%d' % seed, me); sc.collection.objects.link(o)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); ic = bpy.context.object; iv = np.array([v.co[:] for v in ic.data.vertices]); fc = np.array([p.vertices[:] for p in ic.data.polygons]); bpy.data.objects.remove(ic)
    c = np.array(SV); r = np.array(SR); SVV = (iv[None] * r[:, None, None] * np.array([1.15, 1.15, .72])[None, None] + c[:, None]).reshape(-1, 3); SF = (fc[None] + (np.arange(len(c)) * len(iv))[:, None, None]).reshape(-1, 3); s = mesh('s%d' % seed, bend(SVV), SF, [SNOW], np.zeros(len(SF)))
    bpy.context.view_layer.objects.active = s; rm = s.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = .0065; rm.use_smooth_shade = True; sm = s.modifiers.new('s', 'SMOOTH'); sm.iterations = 3; sm.factor = .6; dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(s.evaluated_get(dg)); s.modifiers.clear(); s.data = me2; s.data.materials.clear(); s.data.materials.append(SNOW); s.select_set(False)
    col = bpy.data.collections.new('c%d' % seed)
    for q in (o, s): col.objects.link(q); sc.collection.objects.unlink(q)
    return col


cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.clip_end = 100; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = .7; sun.angle = .6; so = bpy.data.objects.new('s', sun); sc.collection.objects.link(so); so.rotation_euler = (.35, .2, 0)


def shot(path, w, h, scale, loc, rot): sc.render.resolution_x, sc.render.resolution_y = w, h; cam.ortho_scale = scale; co.location = loc; co.rotation_euler = rot; sc.render.filepath = path; bpy.ops.render.render(write_still=True)


def put(col, M): e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = col; e.matrix_world = M; sc.collection.objects.link(e); return e


CW, CH = .92, 1.12             # 枝の札の大きさ（幅・長さ）
cols = [branch(1, .52), branch(2, .30)]; K = 1 if not DRAFT else 2
for i, c in enumerate(cols): e = put(c, Matrix()); shot(f'{W}/br{i}.png', 512 // K, int(512 * CH / CW) // K, max(CW, CH), (0, CH / 2 - .04, 3), (0, 0, 0)); bpy.data.objects.remove(e)
# ---------- 木 ----------
H = 7.2; TREES = []
for seed in (1, 2, 3):
    R = np.random.default_rng(seed * 7); L = []; lay = 20; slim = [1.0, .84, 1.08][seed - 1]
    for l in range(lay):
        t = l / (lay - 1); y = .70 + (H - 1.30) * t ** .84; ln = (1.42 * (1 - t) ** .80 + .40) * slim; nb = round(8.5 - 3 * t); off = R.uniform(0, 6.28)
        for b in range(nb): L.append([round(float(v), 4) for v in (y + R.uniform(-.13, .13), off + (b + R.uniform(-.22, .22)) / nb * 6.283, ln * R.uniform(.74, 1.14), -.26 + 1.0 * t ** 1.8 + R.uniform(-.12, .12))] + [int(R.random() < .36)])   # 高さ・向き・長さ・上向き・札の種類
    TREES.append(L)
json.dump({'H': H, 'cw': CW, 'ch': CH, 'bend': BEND, 'side': SIDE, 'trees': TREES}, open(OUT + '/fir.json', 'w'), separators=(',', ':'))
bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.15, radius2=.008, depth=H - .3, location=(0, 0, (H - .3) / 2)); bpy.context.object.data.materials.append(WOOD); so.rotation_euler = (.5, .35, 0)
for ti, L in enumerate(TREES[:2]):
    es = [put(cols[k], Matrix.Translation((0, 0, y)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(p, 4, 'X') @ Matrix.Scale(ln, 4)) for y, a, ln, p, k in L]; tip = [put(cols[1], Matrix.Translation((0, 0, H - .70)) @ Matrix.Rotation(q, 4, 'Z') @ Matrix.Rotation(1.35, 4, 'X') @ Matrix.Diagonal((.42, .78, .5, 1))) for q in (.4, 2.5, 4.6)]
    for v in range(2): a = v * math.pi / 2; shot(f'{W}/tr{ti}{v}.png', 512 // K, 1024 // K, 7.6, (math.sin(a) * 20, -math.cos(a) * 20, 3.60), (math.pi / 2, 0, a))
    for e in es + tip: bpy.data.objects.remove(e)
print('OK')

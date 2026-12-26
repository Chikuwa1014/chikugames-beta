"""スタイリッシュゴミ箱シューター：モデル作りの道具箱（Blender の bpy）

考え方：
  形は細かい部品（角を丸めた箱・ろくろ・管・板）を組み合わせて作り、質感は Cycles のノードで付けて、
  1 枚の絵（色・法線・粗さ/金属・光）に焼き込んで GLB にする。汚れ（隅）と塗装のはがれ（角）は焼くときに自動で付く。
単位は m。Blender では +Z が上、+Y が前（glTF では +Y が上、-Z が前＝ゲームの進む向き）。
"""
import bpy, bmesh, math, os, sys, time
import numpy as np
from mathutils import Vector, Matrix, Euler

PI = math.pi


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 8
    s.cycles.use_denoising = False
    s.render.bake.margin = 6
    MATS.clear()


# ───────── 質感 ─────────
MATS = {}


def lin(c):
    """#rrggbb → 線形の色"""
    if isinstance(c, str):
        c = c.lstrip('#'); c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c[:3]) + (1.0,)


class NT:
    """ノードを短く書くための小道具"""
    def __init__(s, nt): s.nt = nt

    def n(s, t, **k):
        nd = s.nt.nodes.new('ShaderNode' + t)
        for a, v in k.items(): setattr(nd, a, v)
        return nd

    def l(s, a, b): s.nt.links.new(a, b)

    def val(s, sock, v):
        if hasattr(v, 'is_output'): s.l(v, sock)
        else: sock.default_value = v

    def math(s, op, a, b=0.0, clamp=False):
        m = s.n('Math', operation=op, use_clamp=clamp); s.val(m.inputs[0], a); s.val(m.inputs[1], b); return m.outputs[0]

    def mix(s, f, a, b, mode='MIX'):
        m = s.n('Mix', data_type='RGBA', blend_type=mode); s.val(m.inputs[0], f); s.val(m.inputs[6], a); s.val(m.inputs[7], b); return m.outputs[2]

    def mixf(s, f, a, b):
        m = s.n('Mix', data_type='FLOAT'); s.val(m.inputs[0], f); s.val(m.inputs[2], a); s.val(m.inputs[3], b); return m.outputs[0]

    def ramp(s, f, pts):
        r = s.n('ValToRGB'); e = r.color_ramp.elements
        while len(e) < len(pts): e.new(0.5)
        for i, (p, c) in enumerate(pts):
            e[i].position = p; e[i].color = c if len(c) == 4 else (*c, 1)
        s.l(f, r.inputs[0]); return r.outputs[0]

    def step(s, f, a, b):
        m = s.n('MapRange', clamp=True); s.val(m.inputs[0], f); m.inputs[1].default_value = a; m.inputs[2].default_value = b; return m.outputs[0]

    def noise(s, scale, detail=4, rough=0.55, vec=None, stretch=None):
        co = vec or s.n('TexCoord').outputs['Object']
        if stretch:
            mp = s.n('Mapping'); mp.inputs['Scale'].default_value = stretch; s.l(co, mp.inputs[0]); co = mp.outputs[0]
        t = s.n('TexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough
        s.l(co, t.inputs['Vector']); return t.outputs[0]


def mat(name, color='#888888', rough=0.6, metal=0.0, emit=None, power=1.0, var=0.12, dirt=0.5, wear=0.0, wearc='#c9ccd2',
        dirtc='#1c1712', streak=0.0, bump=0.0, bscale=40, bstretch=None, img=None, img_emit=0.0, tex=None, wearw=0.02, ao=0.25):
    """塗装・金属・木などの共通の質感。
    var：色むら　dirt：隅の汚れ　wear：角のはがれ　streak：たれ汚れ　bump：表面の凹凸　img：貼る絵（UV）　tex(T, base)：模様を足す関数"""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); T = NT(nt)
    base = lin(color); e_col = None; hgt = None
    if img is not None:
        it = T.n('TexImage', interpolation='Cubic', extension='EXTEND'); it.image = img if not isinstance(img, str) else bpy.data.images.load(img, check_existing=True)
        uv = T.n('UVMap', uv_map='src'); T.l(uv.outputs[0], it.inputs[0]); col = it.outputs[0]
        if img_emit: e_col = T.mix(1.0, col, (img_emit,) * 3 + (1,), 'MULTIPLY')
    else:
        rgb = T.n('RGB'); rgb.outputs[0].default_value = base; col = rgb.outputs[0]
    ro = rough; me = metal
    if tex:
        r = tex(T, col)
        if isinstance(r, dict):
            col = r.get('col', col); ro = r.get('rough', ro); me = r.get('metal', me); hgt = r.get('h'); e_col = r.get('emit', e_col)
        else: col = r
    if var and img is None:
        n1 = T.noise(2.2, 5, 0.6); f = T.step(n1, 0.3, 0.7)
        col = T.mix(f, T.mix(1.0, col, (1 - var, 1 - var, 1 - var * 0.8, 1), 'MULTIPLY'), T.mix(1.0, col, (1 + var, 1 + var, 1 + var, 1), 'MULTIPLY'))
        ro = T.math('ADD', ro, T.math('MULTIPLY', T.math('SUBTRACT', T.noise(9, 4), 0.5), 0.25))
    aon = T.n('AmbientOcclusion', samples=8, only_local=True); aon.inputs['Distance'].default_value = ao; occ = aon.outputs['AO']
    if streak:
        st = T.step(T.noise(6, 4, 0.6, stretch=(1, 1, 0.08)), 0.5, 0.78)
        col = T.mix(T.math('MULTIPLY', st, streak), col, lin(dirtc)); ro = T.mixf(T.math('MULTIPLY', st, streak), ro, 0.85)
    if dirt:
        d = T.math('MULTIPLY', T.step(T.math('ADD', occ, T.math('MULTIPLY', T.math('SUBTRACT', T.noise(12, 5, 0.7), 0.5), 0.5)), 0.95, 0.35), dirt, True)
        col = T.mix(d, col, lin(dirtc)); ro = T.mixf(d, ro, 0.9)
    col = T.mix(1.0, col, T.ramp(occ, [(0.0, (0.35, 0.33, 0.38)), (0.8, (1, 1, 1))]), 'MULTIPLY')
    if wear:
        bv = T.n('Bevel', samples=6); bv.inputs['Radius'].default_value = wearw; ge = T.n('NewGeometry')
        dt = T.n('VectorMath', operation='DOT_PRODUCT'); T.l(bv.outputs[0], dt.inputs[0]); T.l(ge.outputs['Normal'], dt.inputs[1])
        ed = T.step(T.math('ADD', T.math('SUBTRACT', 1.0, dt.outputs['Value']), T.math('MULTIPLY', T.math('SUBTRACT', T.noise(22, 6, 0.75), 0.5), 0.18)), 0.04, 0.09)
        ed = T.math('MULTIPLY', ed, wear, True); col = T.mix(ed, col, lin(wearc)); me = T.mixf(ed, me, 0.9 if wearc != '#c0a070' else 0.0); ro = T.mixf(ed, ro, 0.4)
    if emit:
        e_col = lin(emit); e_col = tuple(v * power for v in e_col[:3]) + (1,)
    p = T.n('BsdfPrincipled'); T.val(p.inputs['Base Color'], col); T.val(p.inputs['Roughness'], ro); T.val(p.inputs['Metallic'], me)
    if bump or hgt is not None:
        h = T.noise(bscale, 5, 0.6, stretch=bstretch) if bump else None
        if h is not None: h = T.math('MULTIPLY', h, bump)
        if hgt is not None: h = T.math('ADD', h, hgt) if h is not None else hgt
        b = T.n('Bump'); b.inputs['Strength'].default_value = 1.0; b.inputs['Distance'].default_value = 0.02; T.l(h, b.inputs['Height']); T.l(b.outputs[0], p.inputs['Normal'])
    o = T.n('OutputMaterial'); T.l(p.outputs[0], o.inputs[0])
    em = T.n('Emission'); em.name = 'BAKE_EM'
    m['_bake'] = 1
    # 焼き込みで使う 4 つの値を、名前つきの中継ノードに入れておく
    for nm, v, isc in (('B_COL', col, 1), ('B_RO', ro, 0), ('B_ME', me, 0), ('B_EM', e_col if e_col is not None else (0, 0, 0, 1), 1)):
        if isc: k = T.n('Mix', data_type='RGBA'); k.inputs[0].default_value = 0; T.val(k.inputs[6], v)
        else: k = T.n('Mix', data_type='FLOAT'); k.inputs[0].default_value = 0; T.val(k.inputs[2], v)
        k.name = nm
    MATS[name] = m
    return m


# ───────── 形 ─────────
def mk(name, verts, faces, m=None, smooth=True, uvs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if m is not None: me.materials.append(m)
    if uvs is not None:
        for nm in ('src',):
            l = me.uv_layers.new(name=nm)
            for li, uv in enumerate(uvs): l.data[li].uv = uv
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    return ob


def place(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    M = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    if scale is not None: M = M @ Matrix.Diagonal((*((scale,) * 3 if isinstance(scale, (int, float)) else scale), 1))
    o.data.transform(M)
    if M.determinant() < 0: o.data.flip_normals()
    return o


def bev(o, w=0.01, seg=2, angle=40):
    """角を丸める"""
    if w <= 0: return o
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if es: bmesh.ops.bevel(bm, geom=es, offset=w, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True, miter_outer='ARC' if False else 'SHARP')
    bm.to_mesh(o.data); bm.free(); return o


def shade(o, angle=35):
    """なめらかな面と、はっきりした角を分ける"""
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    o.data.set_sharp_from_angle(angle=math.radians(angle)); return o


def box(sx, sy, sz, m, loc=(0, 0, 0), rot=(0, 0, 0), b=0.01, seg=2, drop=''):
    """箱。loc は中心。drop：消す面（'b' 底・'k' 奥 -Y・'t' 上 など）"""
    x, y, z = sx / 2, sy / 2, sz / 2
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = {'b': (0, 3, 2, 1), 't': (4, 5, 6, 7), 'k': (0, 1, 5, 4), 'r': (1, 2, 6, 5), 'f': (2, 3, 7, 6), 'l': (3, 0, 4, 7)}
    o = mk('box', v, [q for k, q in f.items() if k not in drop], m)
    if b: bev(o, min(b, min(sx, sy, sz) * 0.45), seg)
    shade(o); return place(o, loc, rot)


def quad(w, h, m, loc=(0, 0, 0), rot=(0, 0, 0), uv=(0, 0, 1, 1), both=False):
    """絵を貼る板。もとの向きは +Y を向く（正面から見て左→右、下→上）"""
    v = [(w / 2, 0, -h / 2), (-w / 2, 0, -h / 2), (-w / 2, 0, h / 2), (w / 2, 0, h / 2)]
    u0, v0, u1, v1 = uv
    o = mk('quad', v, [(0, 1, 2, 3)][::1], m, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    n = o.data.polygons[0].normal
    if n.y < 0: o.data.flip_normals()
    return place(o, loc, rot)


def lathe(prof, m, seg=32, loc=(0, 0, 0), rot=(0, 0, 0), close=False, sharp=35, fn=None):
    """ろくろ。prof = [(半径, 高さ)…] 下の外側から順に。fn(角度, 半径, 高さ) → (半径, 高さ) で波打たせる"""
    vs, fs = [], []
    n = len(prof)
    for i in range(seg):
        a = 2 * PI * i / seg
        for r, z in prof:
            if fn: r, z = fn(a, r, z)
            vs.append((math.cos(a) * r, math.sin(a) * r, z))
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1): fs.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
        if close: fs.append((i * n + n - 1, j * n + n - 1, j * n, i * n))
    o = mk('lathe', vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    shade(o, sharp); return place(o, loc, rot)


def cyl(r, h, m, r2=None, seg=20, loc=(0, 0, 0), rot=(0, 0, 0), b=0.0, cap=True):
    """円柱（loc は中心）"""
    r2 = r if r2 is None else r2
    p = [(r, -h / 2), (r2, h / 2)]
    if b: p = [(r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2)]
    if cap: p = [(0, -h / 2)] + p + [(0, h / 2)]
    return lathe(p, m, seg, loc, rot)


def ball(r, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=None, u=20, v=12):
    p = [(math.sin(PI * i / v) * r, -math.cos(PI * i / v) * r) for i in range(v + 1)]
    o = lathe(p, m, u, sharp=180); return place(o, loc, rot, scale)


def catmull(pts, n=6, closed=False):
    P = [Vector(p) for p in pts]; out = []
    N = len(P)
    for i in range(N if closed else N - 1):
        g = lambda k: P[k % N] if closed else P[max(0, min(N - 1, k))]
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in range(n):
            t = s / n
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed: out.append(P[-1])
    return out


def tube(pts, r, m, seg=10, smooth=0, closed=False, cap=True, flat=None):
    """点を通る管。r は数か、点ごとの列。flat=(横, 縦) で平たくする"""
    P = catmull(pts, smooth, closed) if smooth else [Vector(p) for p in pts]
    N = len(P); vs, fs = [], []
    rs = [r] * N if isinstance(r, (int, float)) else [float(np.interp(i / (N - 1), np.linspace(0, 1, len(r)), r)) for i in range(N)]
    prev = None
    for i in range(N):
        d = ((P[(i + 1) % N] - P[i - 1]) if closed else (P[min(N - 1, i + 1)] - P[max(0, i - 1)])).normalized()
        if prev is None: u = d.orthogonal().normalized() if abs(d.z) > 0.95 else d.cross(Vector((0, 0, 1))).normalized()
        else: u = (prev - d * prev.dot(d)).normalized()
        prev = u; w = d.cross(u)
        for k in range(seg):
            a = 2 * PI * k / seg; ca, sa = math.cos(a), math.sin(a)
            if flat: ca *= flat[0]; sa *= flat[1]
            vs.append(P[i] + (u * ca + w * sa) * rs[i])
    for i in range(N if closed else N - 1):
        j = (i + 1) % N
        for k in range(seg): l = (k + 1) % seg; fs.append((i * seg + k, i * seg + l, j * seg + l, j * seg + k))
    if cap and not closed: fs.append(tuple(range(seg))[::-1]); fs.append(tuple((N - 1) * seg + k for k in range(seg)))
    o = mk('tube', vs, fs, m)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return shade(o, 50)


def prism(poly, d, m, loc=(0, 0, 0), rot=(0, 0, 0), b=0.0, seg=2, hole=None):
    """多角形（XZ 面）を Y の向きに厚み d で押し出す"""
    n = len(poly); vs = [(x, -d / 2, z) for x, z in poly] + [(x, d / 2, z) for x, z in poly]
    fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = mk('prism', vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    if b: bev(o, b, seg)
    shade(o); return place(o, loc, rot)


def grid(w, h, nx, ny, m, fn, both=False):
    """格子の面。fn(u, v) → (x, y, z)（u, v は 0〜1）"""
    vs = [fn(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    fs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    uv = []
    for j in range(ny):
        for i in range(nx): uv += [(i / nx, j / ny), ((i + 1) / nx, j / ny), ((i + 1) / nx, (j + 1) / ny), (i / nx, (j + 1) / ny)]
    return shade(mk('grid', vs, fs, m, uvs=uv), 60)


def join(name, obs, pri=1.0):
    """部品を 1 つのモデルにまとめる。pri：絵の細かさの割り当て"""
    obs = [o for o in obs if o is not None]
    out = []
    for o in obs: out += o if isinstance(o, list) else [o]
    for o in out:
        if 'src' not in o.data.uv_layers: o.data.uv_layers.new(name='src')
    bpy.ops.object.select_all(action='DESELECT')
    for o in out: o.select_set(True)
    bpy.context.view_layer.objects.active = out[0]
    if len(out) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; o['pri'] = pri
    return o


def dup(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    n = o.copy(); n.data = o.data.copy(); bpy.context.scene.collection.objects.link(n); return place(n, loc, rot, scale)


def displace(o, f):
    """頂点を法線の向きに f(x, y, z) だけ動かす"""
    me = o.data; no = [v.normal.copy() for v in me.vertices]
    for v, nn in zip(me.vertices, no): v.co += nn * f(v.co.x, v.co.y, v.co.z)
    me.update(); return o


def subdiv(o, n=1):
    md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = n
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o


# ───────── 焼き込みと書き出し ─────────
def _bake_pass(obs, img, sock, kind='EMIT'):
    for m in {s.material for o in obs for s in o.material_slots}:
        nt = m.node_tree; T = NT(nt); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        t = nt.nodes.get('BAKE_T') or T.n('TexImage'); t.name = 'BAKE_T'; t.image = img
        for n in nt.nodes: n.select = False
        t.select = True; nt.nodes.active = t
        if kind == 'EMIT':
            em = nt.nodes['BAKE_EM']; k = nt.nodes[sock]
            T.l(k.outputs[2] if sock in ('B_COL', 'B_EM') else k.outputs[0], em.inputs[0]); T.l(em.outputs[0], out.inputs[0])
        else: T.l(next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED').outputs[0], out.inputs[0])
    bpy.ops.object.bake(type=kind, use_clear=True, margin=6)


def uvpack(obs, margin=0.0015):
    for o in obs:
        if 'UVMap' not in o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers['UVMap'].active = True; o.data.uv_layers['UVMap'].active_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in obs:
        p = o.get('pri', 1.0); l = o.data.uv_layers['UVMap'].data
        a = np.empty(len(l) * 2, 'f'); l.foreach_get('uv', a); l.foreach_set('uv', a * p)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, margin_method='FRACTION', shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')


def bake_export(obs, path, size=1024, orm=None, nrm=None, emi=None, samples=8, quality=82, tmp='/tmp/gomi_bake'):
    """obs を 1 枚の絵に焼いて GLB に書き出す。orm・nrm・emi：それぞれの絵の大きさ（0 で無し）"""
    t0 = time.time(); os.makedirs(tmp, exist_ok=True); s = bpy.context.scene; s.cycles.samples = samples
    orm = size // 2 if orm is None else orm; nrm = size if nrm is None else nrm; emi = size // 2 if emi is None else emi
    nm = os.path.splitext(os.path.basename(path))[0]
    # 焼くあいだは離して並べる（物どうしの影が付かないように）
    x = 0; back = []
    for o in obs:
        back.append(o.location.copy()); d = max(o.dimensions.x, o.dimensions.y, 1); x += d; o.location = (x, 0, 0); x += d
    uvpack(obs)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    px = {}

    def run(key, sz, sock, kind='EMIT', data=False):
        im = bpy.data.images.new(f'{nm}_{key}', sz, sz, float_buffer=False)
        if data: im.colorspace_settings.name = 'Non-Color'
        _bake_pass(obs, im, sock, kind); a = np.empty(sz * sz * 4, 'f'); im.pixels.foreach_get(a); px[key] = a.reshape(sz, sz, 4); return im
    ic = run('col', size, 'B_COL')
    ie = run('emi', emi, 'B_EM') if emi else None
    ino = run('nor', nrm, None, 'NORMAL', True) if nrm else None
    if orm:
        run('ro', orm, 'B_RO', data=True); run('me', orm, 'B_ME', data=True)
        io = bpy.data.images.new(f'{nm}_orm', orm, orm); io.colorspace_settings.name = 'Non-Color'
        a = np.ones((orm, orm, 4), 'f'); a[..., 1] = px['ro'][..., 0]; a[..., 2] = px['me'][..., 0]; io.pixels.foreach_set(a.ravel()); io.update()
    fm = bpy.data.materials.new(nm); fm.use_nodes = True; T = NT(fm.node_tree); p = next(n for n in fm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    def tx(im, data=False):
        im.pack(); t = T.n('TexImage'); t.image = im; return t.outputs[0]
    T.l(tx(ic), p.inputs['Base Color'])
    if ie: T.l(tx(ie), p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.0
    if orm:
        sp = T.n('SeparateColor'); T.l(tx(io), sp.inputs[0]); T.l(sp.outputs[1], p.inputs['Roughness']); T.l(sp.outputs[2], p.inputs['Metallic'])
    if ino: nn = T.n('NormalMap'); T.l(tx(ino), nn.inputs['Color']); T.l(nn.outputs[0], p.inputs['Normal'])
    for o, b in zip(obs, back):
        o.location = b; o.data.materials.clear(); o.data.materials.append(fm)
        o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
        if 'src' in o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers['src'])
        o.data.uv_layers[0].name = 'UVMap'
        for k in ('pri',):
            if k in o: del o[k]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=quality,
                              export_yup=True, export_apply=False, export_animations=False, export_tangents=False)
    tri = {o.name: sum(len(q.vertices) - 2 for q in o.data.polygons) for o in obs}
    print(f'[{nm}] {os.path.getsize(path) / 1024:.0f}KB 三角形 {sum(tri.values())} {tri} {time.time() - t0:.0f}s', flush=True)


def preview(obs, png, cam=(3, 4, 2.4), at=(0, 0, 0.6), lens=50, size=(900, 700), samples=24, bg=(0.05, 0.05, 0.07), light=1.0):
    """見本の絵（見た目の確かめ用）"""
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*bg, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 6
    c = bpy.data.cameras.new('c'); c.lens = lens; co = bpy.data.objects.new('c', c); s.collection.objects.link(co)
    co.location = cam; co.rotation_euler = (Vector(at) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); s.camera = co
    for loc, col, e, sz in (((4, 5, 6), (1, 0.93, 0.85), 420, 3), ((-5, 2, 3), (0.5, 0.75, 1), 260, 3), ((0, -5, 4), (1, 0.4, 0.8), 200, 3)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e * light; l.color = col; l.size = sz; lo = bpy.data.objects.new('l', l); s.collection.objects.link(lo)
        lo.location = loc; lo.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    s.cycles.samples = samples; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'
    s.render.resolution_x, s.render.resolution_y = size; s.render.filepath = png; bpy.ops.render.render(write_still=True)


def row(obs, gap=0.4):
    """見本のために横へ並べる"""
    x = 0
    for o in obs: w = o.dimensions.x; o.location.x = x + w / 2; x += w + gap
    for o in obs: o.location.x -= (x - gap) / 2

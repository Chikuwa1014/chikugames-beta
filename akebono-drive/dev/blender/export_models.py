"""アケボノハイウェイのMVのモデルを、ゲーム用の1つのファイル（assets/models.dat）に書き出す。
使い方：sh /mnt/project-files/akebono-mv/3d/setup.sh と 3d/env/fetch_assets.sh のあと
  /tmp/bl/bvenv/bin/python -B export_models.py <出力フォルダ>
形（全体を gzip で縮める）：先頭4バイト＝JSONの長さ、JSON（名前ごとの頂点数・箱・位置）、続けて頂点データ。
頂点：位置 uint16x4（箱の中の割合）、法線 int8x4、色 uint8x4（a=1 は置くときの色をかける）、aux uint8x4（つや・光の種類・乱数・金属）
座標は Blender の (x,y,z) を (x,z,y) に入れかえる（x 右・y 上・z 前）。
"""
import sys, os, json, struct, gzip
import numpy as np
D = '/mnt/project-files/akebono-mv/3d/'
for p in ('car', 'env', 'lib', 'road'): sys.path.insert(0, D + p)
import bpy
import util as U, parts as P, hero, traffic_kinds as T, models as Mo, interior
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/drv/out2'
os.makedirs(OUT, exist_ok=True)

# 光の種類：1 尾灯 2 前照灯 3 住宅の窓 4 店・事務所の窓 5 赤い航空灯 6 街灯 7 廊下の灯り 8 計器の灯り
TAIL, HEAD, WIN, SHOP, RED, LAMP, CORR, DIAL = range(1, 9)
# 名前: (色, つや, 光の種類, 金属, 置くときの色をかける)
CAR = {
    'k_paint_hero': ((.010, .015, .038), .95, 0, .3, 0), 'k_paint_attr': ((1, 1, 1), .9, 0, .2, 1), 'k_boxpaint': ((.36, .37, .38), .3, 0, 0, 0),
    'k_glass': ((.008, .010, .012), 1, 0, .2, 0), 'k_glass_dark': ((.006, .009, .01), 1, 0, .2, 0),
    'k_lens_red': ((.30, .012, .008), .8, TAIL, 0, 0), 'k_refl_tail': ((.30, .012, .008), .6, TAIL, 0, 0),
    'k_lens_garnish': ((.05, .004, .004), .8, 0, 0, 0), 'k_lens_amber': ((.28, .10, .008), .8, 0, 0, 0), 'k_refl_amberL': ((.2, .1, .02), .5, 0, 0, 0), 'k_refl_amberR': ((.2, .1, .02), .5, 0, 0, 0),
    'k_lens_clear': ((.2, .2, .2), .8, 0, 0, 0), 'k_lens_head': ((.6, .6, .62), .9, HEAD, 0, 0), 'k_refl_head': ((.6, .6, .62), .9, HEAD, 0, 0),
}
ENV = {
    'wall': ((.62, .60, .56), .1, 0, 0, 1), 'siding': ((.55, .54, .52), .15, 0, 0, 1), 'tilewall': ((.55, .52, .48), .3, 0, 0, 1), 'corrwall': ((.5, .48, .44), .1, CORR, 0, 0), 'corr': ((.6, .6, .55), .1, CORR, 0, 0),
    'stairwall': ((.4, .4, .38), .1, CORR, 0, 0), 'stair': ((.5, .5, .45), .1, CORR, 0, 0), 'stairglass': ((.03, .04, .05), .8, WIN, 0, 0),
    'conc': ((.24, .23, .21), .1, 0, 0, 0), 'concl': ((.38, .37, .34), .1, 0, 0, 0), 'block': ((.2, .19, .17), .1, 0, 0, 0), 'flatroof': ((.15, .15, .145), .2, 0, 0, 0), 'flatg': ((.11, .15, .12), .1, 0, 0, 0),
    'roof': ((.075, .08, .09), .4, 0, 0, 1), 'mroof': ((.16, .17, .18), .5, 0, .3, 1), 'metal': ((.2, .21, .22), .5, 0, .6, 0), 'white': ((.55, .55, .52), .3, 0, 0, 0), 'wood': ((.09, .055, .035), .1, 0, 0, 0),
    'glass': ((.02, .025, .03), .95, WIN, 0, 0), 'glass_shop': ((.03, .035, .04), .95, SHOP, 0, 0), 'officeglass': ((.02, .03, .035), .95, SHOP, 0, 0), 'towerglass': ((.03, .035, .04), .95, WIN, 0, 0), 'facglass': ((.03, .035, .04), .8, SHOP, 0, 0),
    'red': ((.3, .01, .01), .3, RED, 0, 0), 'polec': ((.22, .21, .2), .1, 0, 0, 0), 'insul': ((.4, .4, .38), .5, 0, 0, 0), 'trans': ((.25, .26, .26), .3, 0, 0, 0), 'dark': ((.02, .02, .022), .2, 0, 0, 0), 'pylon': ((.3, .31, .32), .4, 0, .4, 0),
    'bark': ((.055, .04, .03), 0, 0, 0, 0), 'broad': ((.050, .062, .026), 0, 0, 0, 1), 'sugi': ((.022, .040, .020), 0, 0, 0, 1), 'pinel': ((.03, .045, .02), 0, 0, 0, 1),
}
DROP = ('env_laundry', 'env_unit', 'env_frame', 'env_framew')


def lookup(m):
    n = m.name.split('.')[0]
    if n.startswith('env_'):
        k = n[4:].replace('_night', '')
        if k.startswith(('band', 'sgn')): return ((.5, .5, .5), .3, SHOP, 0, 0)
        if k in ENV: return ENV[k]
        if not n.startswith(DROP): print('  材質が表に無い', n)
        return ((.3, .3, .3), .1, 0, 0, 0)
    if n in CAR: return CAR[n]
    b = m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
    if b is None: return ((.02, .02, .02), .5, 0, 0, 0)
    c = b.inputs['Base Color']; col = tuple(c.default_value)[:3]
    if c.links: col = (.028, .027, .029) if 'headliner' not in n else (.10, .097, .092)
    em = DIAL if b.inputs['Emission Strength'].default_value > .1 or n in ('i_mark', 'i_needle', 'i_radio') else 0
    if n == 'i_needle': col = (1, .25, .06)
    if n == 'i_mark': col = (.55, .85, .75)
    if n == 'i_radio': col = (1, .55, .18)
    if n.startswith('i_arrow'): em = 0
    return (col, 1 - b.inputs['Roughness'].default_value, em, b.inputs['Metallic'].default_value, 0)


ITEMS, BLOBS = {}, []


def corners(obs, drop=(), keep=None):
    """面をほどいて (位置, 法線, 色, aux) の並びにする"""
    PP, NN, CC, AA = [], [], [], []
    for o, off in obs:
        me = o.data; me.calc_loop_triangles()
        n = len(me.loop_triangles)
        if not n: continue
        lp = np.empty(n * 3, 'i4'); me.loop_triangles.foreach_get('loops', lp)
        mi = np.empty(n, 'i4'); me.loop_triangles.foreach_get('material_index', mi)
        pi = np.empty(n, 'i4'); me.loop_triangles.foreach_get('polygon_index', pi)
        vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi)
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) + np.array(off, 'f4')
        nr = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        w = np.zeros(len(me.polygons), 'f4'); a = me.attributes.get('wid')
        if a: a.data.foreach_get('value', w)
        names = [m.name for m in me.materials]
        ok = np.array([not any(x.startswith(d) for d in drop) and (keep is None or keep(x)) for x in names])[mi]
        L = [lookup(m) for m in me.materials]
        lp = lp.reshape(-1, 3)[ok].ravel(); mm = np.repeat(mi[ok], 3); ww = np.repeat(w[pi[ok]], 3)
        PP.append(co[vi[lp]]); NN.append(nr[lp])
        CC.append(np.array([(*l[0], l[4]) for l in L], 'f4')[mm])
        AA.append(np.stack([np.array([l[1] for l in L], 'f4')[mm], np.array([l[2] for l in L], 'f4')[mm] / 255, np.modf(ww * 7.137 + .013)[0] % 1, np.array([l[3] for l in L], 'f4')[mm]], 1))
    return [np.concatenate(x) for x in (PP, NN, CC, AA)]


def put(name, obs, drop=(), keep=None):
    p, n, c, a = corners(obs, drop, keep)
    p = p[:, [0, 2, 1]]; n = n[:, [0, 2, 1]]
    lo, hi = p.min(0), p.max(0); sz = np.maximum(hi - lo, 1e-4)
    q = np.zeros((len(p), 4), 'u2'); q[:, :3] = np.round((p - lo) / sz * 65535)
    nn = np.zeros((len(p), 4), 'i1'); nn[:, :3] = np.round(np.clip(n, -1, 1) * 127)
    # 色は暗い所を細かく（平方根で入れ、読む側で2乗する）
    cc = np.round(np.clip(np.concatenate([np.sqrt(np.clip(c[:, :3], 0, 1)), c[:, 3:]], 1), 0, 1) * 255).astype('u1')
    aa = np.round(np.clip(a, 0, 1) * 255).astype('u1')
    raw = np.concatenate([q.view('u1').reshape(-1, 8), nn.view('u1').reshape(-1, 4), cc, aa], 1)
    uq, inv = np.unique(raw, axis=0, return_inverse=True); inv = inv.ravel().astype('u4')
    idx = inv.astype('u2') if len(uq) < 65536 else inv
    ITEMS[name] = dict(nv=len(uq), ni=len(idx), i32=int(len(uq) >= 65536), lo=[round(float(v), 4) for v in lo], sz=[round(float(v), 4) for v in sz])
    BLOBS.append((uq.tobytes(), idx.tobytes()))
    print(f'{name:12s} 三角 {len(idx)//3:6d} 頂点 {len(uq):6d}')


def thin(o, ratio, keepfull=()):
    """keepfull で始まる材質はそのまま、ほかの部品だけ面を減らす（塗装やガラスの縁を崩さない）"""
    import bmesh
    names = [m.name for m in o.data.materials]
    out = []
    for full in (True, False):
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c)
        bm = bmesh.new(); bm.from_mesh(c.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(names[f.material_index].startswith(k) for k in keepfull) != full], context='FACES')
        bm.to_mesh(c.data); bm.free()
        if not full and len(c.data.polygons):
            m = c.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
            dg = bpy.context.evaluated_depsgraph_get(); c.data = bpy.data.meshes.new_from_object(c.evaluated_get(dg))
        if len(c.data.polygons): out.append(c)
    return out


def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)


# ---- 主役の車 ----
fresh()
B, W, _ = hero.build_hero(level=1, detail=True)
KEEP = ('k_paint', 'k_glass', 'k_lens', 'k_plate', 'k_ink')
b = B.obj('hero')
put('hero', [(x, (0, 0, 0)) for x in thin(b, .33, KEEP)], drop=('k_refl_amber',))
w0 = W[1][0].obj('w'); put('wheel', [(x, (0, 0, 0)) for x in thin(w0, .35, ('k_rim',))])
ITEMS['wheel']['at'] = [[round(float(p[0]), 3), round(float(p[2]), 3), round(float(p[1]), 3)] for _, p in W]
# ---- 車内（PVの車内カットと同じ部品。ガラスは無し） ----
fresh()
M = interior.mats(P.mats())
B, _, _ = hero.build_hero(level=1, detail=False, M=M, incar=True)
I = U.Builder(); interior.lining(I, M); interior.dashboard(I, M); interior.rest(I, M)
a = B.obj('body'); i = I.obj('interior', sharp=50)
ib = [(x, (0, 0, 0)) for x in thin(i, .45, ('i_mark', 'i_needle', 'i_radio', 'i_headliner'))]
put('incar', ib + [(a, (0, 0, 0))], drop=('k_glass', 'i_glass', 'k_seat', 'k_shadowfig', 'k_refl', 'k_lens', 'k_ink', 'k_plate', 'k_bumper'))
# ---- ほかの車（面の細かさを1段下げる） ----
sb = T.smooth_body
T.smooth_body = lambda sp, level, *a, **k: sb(sp, min(level, 1), *a, **k)
for k in ('sedan', 'hatch', 'van', 'truck', 'trailer'):
    fresh(); M = P.mats(); pm = U.paint('k_paint_attr', None)
    o = (T.build_truck(k, M, pm, U.paint('k_boxpaint', (.36, .37, .38))) if k in ('truck', 'trailer') else T.build_car(k, M, pm)).obj(k)
    put(k, [(x, (0, 0, 0)) for x in thin(o, .30, ('k_paint', 'k_glass', 'k_lens', 'k_boxpaint', 'k_plate', 'k_gap'))], drop=('k_seat', 'k_shadowfig', 'k_ink', 'k_mirror', 'k_refl_amber'))
# ---- 街（PVの建物・電柱・鉄塔・木） ----
fresh()
def env(name, r, drop=DROP, ratio=None):
    me = r[0] if isinstance(r, tuple) else r
    if isinstance(me, (list, tuple)): me = me[0]
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    put(name, [(x, (0, 0, 0)) for x in (thin(o, ratio) if ratio else [o])], drop)
for n in range(4): env(f'house{n}', Mo.house(3 + n * 5, 'night'))
for n in range(2): env(f'apart{n}', Mo.apart(3 + n, 'night'))
env('mansion0', Mo.mansion(3, 'night', 9, 6)); env('mansion1', Mo.mansion(8, 'night', 12, 5)); env('danchi', Mo.mansion(4, 'night', 5, 8, True))
env('office0', Mo.office(3, 'night', 8)); env('office1', Mo.office(6, 'night', 5)); env('tower', Mo.tower(3, 'night'))
env('shop', Mo.shop(3, 'night')); env('factory', Mo.factory(3, 'night')); env('pole', Mo.pole(3, 'night')); env('pylon', Mo.pylon('night'))
env('broad', Mo.broadleaf(3, 2), ratio=.6); env('sugi0', Mo.sugi(3, 2)); env('sugi1', Mo.sugi(7, 2))

pos = 0; blob = b''
for (n, it), (v, ix) in zip(ITEMS.items(), BLOBS):
    it['v'] = len(blob); blob += v; it['i'] = len(blob); blob += ix; blob += b'\0' * (-len(blob) % 4)
js = json.dumps(ITEMS, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(os.path.join(OUT, 'models.dat'), 'wb').write(gzip.compress(struct.pack('<I', len(js)) + js + blob, 9, mtime=0))
print('できた', len(blob) // 1024, 'KB')

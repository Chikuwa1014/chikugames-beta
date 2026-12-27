"""サイレント・ダウンヒル：ウェアの形 4 種（shell 上着・down ダウン・hood パーカーとつなぎ・coat 長い上着）を、2 人の体に合わせて作る。
使い方: python wear.py <作業フォルダ> <出力フォルダ assets/models> <gatasu|chinko> <shell|down|hood|coat>
骨は people.py と同じ作り（同じ名前・同じ向き）なので、ゲームでは人の骨をそのまま使う（js/main.js の dress）。
絵は付けない。作業フォルダに、法線・すき間の暗さの画像と、画像の点ごとの体の位置（npz）を書き、wearpaint.py が 30 種類の絵を描く。"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix, noise
WK, OUT, WHO, KIND = sys.argv[1:5]; os.makedirs(WK, exist_ok=True)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'people.py')).read(); a = src.index('sc = None'); b = src.index('def jpg(')
W = WK; exec(src[a:b])       # 筒・骨・焼きこみの道具を借りる
if WHO == 'gatasu':
    J = dict(hipc=(0, .01, .88), waist=(0, .01, 1.00), ribs=(0, .012, 1.19), neck0=(0, .02, 1.405), neck1=(0, .0, 1.50), top=(0, 0, 1.72), clav=(.03, .015, 1.36), shoulder=(.175, .015, 1.335), elbow=(.345, .015, 1.13), wrist=(.505, .0, .945), tip=(.60, -.005, .83), hip=(.09, .01, .87), knee=(.10, .0, .47), ankle=(.105, .02, .10), toe=(.105, -.13, .03))
else:
    Q = .92129; J0 = dict(hip=(.10, .06, 1.00), knee=(.13, .07, .565), ankle=(.15, .09, .09), toe=(.16, -.12, .03), clav=(.03, .02, 1.52), shoulder=(.18, .02, 1.48), elbow=(.255, .04, 1.14), wrist=(.285, .06, .91), tip=(.295, .05, .80)); J = {k: tuple(c * Q for c in v) for k, v in J0.items()}
    J.update(hipc=(0, .05 * Q, 1.0 * Q), waist=(0, .05 * Q, 1.12 * Q), ribs=(0, .04 * Q, 1.34 * Q), neck0=(0, .02 * Q, 1.55 * Q), neck1=(0, -.01 * Q, 1.66 * Q), top=(0, 0, 1.89 * Q))
V = {k: Vector(v) for k, v in J.items()}; G = WHO == 'gatasu'; sm = lambda t: (lambda x: x * x * (3 - 2 * x))(min(1, max(0, t)))
reset(); hz, wz, rz, nz = V['hipc'].z, V['waist'].z, V['ribs'].z, V['neck0'].z; hy, wy, ry, ny = (V[k].y for k in ('hipc', 'waist', 'ribs', 'neck0'))
loose = {'shell': 0, 'down': .016, 'hood': .016, 'coat': .004}[KIND]; tr = .0 if G else -.010
def T(z, y, rx, ry_): return (0, y, z, rx + loose * .7 + tr, ry_ + loose)
bot = {'shell': hz - .10, 'down': hz - .055, 'hood': hz - .125, 'coat': hz - .34}[KIND]
rings = [T(bot, hy, .19 + (.075 if KIND == 'coat' else 0), .148 + (.07 if KIND == 'coat' else 0)), T(bot + .03, hy, .193 + (.07 if KIND == 'coat' else 0), .150 + (.066 if KIND == 'coat' else 0))]
if KIND == 'coat': rings += [T(hz - .16, hy, .218, .175)]
rings += [T(hz + .02, hy, .182, .150), T(wz, wy, .168, .143), T(rz - .06, (wy + ry) / 2, .176, .143), T(rz + .05, ry, .186, .143), T(V['shoulder'].z - .005, ny * .8, .168, .127), T(nz - .02, ny, .115, .100), T(nz + .02, ny * .7, .090, .092), T(nz + (.085 if KIND != 'hood' else .05), ny * .1 - (.0 if G else .006), .088, .092)]
def solid(name, parts, vox, smooth, dec, amp=0, sd=0):
    vs, fs = [], []; [tube(vs, fs, p, n) for p, n in parts]; o = mesh(name, vs, fs); apply_mod(o, 'REMESH', mode='VOXEL', voxel_size=vox); apply_mod(o, 'SMOOTH', factor=.7, iterations=smooth); return o
O = {}
tor = [(rings, 32)]
if KIND == 'hood': tor += [([(0, ny + .055, nz + .055, .10, .045), (0, ny + .120, nz + .02, .135, .060), (0, ny + .135, nz - .06, .125, .052), (0, ny + .115, nz - .14, .06, .028)], 24), ([(-.105, ny + .06, nz + .03, .035, .04), (-.085, ny - .02, nz + .045, .03, .034), (-.045, ny - .085, nz + .015, .024, .026)], 14), ([(.105, ny + .06, nz + .03, .035, .04), (.085, ny - .02, nz + .045, .03, .034), (.045, ny - .085, nz + .015, .024, .026)], 14)]
elif KIND == 'shell': tor += [([(0, ny + .065, nz + .015, .075, .035), (0, ny + .115, nz - .015, .11, .045), (0, ny + .12, nz - .085, .10, .035), (0, ny + .105, nz - .145, .05, .02)], 20)]
elif KIND == 'down': tor += [([(0, ny + .02, nz + .02, .112, .118), (0, ny + .005, nz + .055, .110, .114), (0, ny, nz + .085, .100, .104)], 24)]
O['torso'] = solid('torso', tor, .006, 12, 0)
for q, k in ((1, 'L'), (-1, 'R')):
    S, E, R, Tp = (Vector((V[n].x * q, V[n].y, V[n].z)) for n in ('shoulder', 'elbow', 'wrist', 'tip')); w = {'shell': 0, 'down': .013, 'hood': .010, 'coat': .010}[KIND]; ax = (E - S).normalized(); inn = Vector((-q, 0, .15)).normalized()
    cuff = .02 if KIND == 'coat' else 0
    O['arm' + k] = solid('arm' + k, [([(*(S + inn * .055), .062, .070), (*(S + inn * .01), .076 + w * .6, .080 + w * .6), (*S.lerp(E, .28), .070 + w, .074 + w), (*S.lerp(E, .6), .063 + w, .066 + w), (*E, .059 + w, .062 + w), (*E.lerp(R, .55), .054 + w, .057 + w), (*E.lerp(R, .90), .050 + w + cuff, .053 + w + cuff)], 22)], .006, 8, 0)
    d = (Tp - R).normalized(); fr = Vector((0, -1, 0))
    O['glo' + k] = solid('glo' + k, [([(*(R - d * .045), .046, .050), (*(R + d * .015), .041, .047), (*(R + d * .06), .034, .051), (*(R + d * .12), .032, .049), (*(R + d * .172), .024, .035)], 18), ([(*(R + d * .03 + fr * .03), .02, .02), (*(R + d * .09 + fr * .066), .017, .017), (*(R + d * .12 + fr * .072), .012, .012)], 12)], .004, 6, 0)
b = {'shell': 0, 'down': .004, 'hood': .013, 'coat': 0}[KIND]; H_, K_, A_ = V['hip'], V['knee'], V['ankle']; legs = [([(0, hy, wz - .02, .150, .122), (0, hy, hz + .02, .163, .132), (0, hy, hz - .06, .155, .130)], 28)]
for q in (1, -1): legs += [([(.80 * H_.x * q, H_.y, H_.z + .03, .088, .118), (.98 * H_.x * q, H_.y, H_.z - .07, .093 + b * .5, .110 + b * .4), (H_.lerp(K_, .55).x * q, H_.lerp(K_, .55).y, H_.lerp(K_, .55).z, .082 + b, .092 + b), (K_.x * q, K_.y, K_.z, .073 + b, .079 + b), (K_.lerp(A_, .45).x * q, K_.lerp(A_, .45).y, K_.lerp(A_, .45).z, .075 + b, .083 + b), (A_.x * q, A_.y - .002, .165, .080 + b * .6, .092 + b * .5)], 22)]
O['pants'] = solid('pants', legs, .006, 12, 0)
# ---------- しわ・キルト ----------
def limb(p, k):
    q = 1 if k == 'L' else -1; S, E, R = (Vector((V[n].x * q, V[n].y, V[n].z)) for n in ('shoulder', 'elbow', 'wrist')); l1 = (E - S).length; ta = (p - S).dot((E - S).normalized()); tb = (p - E).dot((R - E).normalized()); return (ta if ta < l1 and tb < .02 else l1 + tb), l1, l1 + (R - E).length
amp = {'torso': .011, 'pants': .010, 'glo': .003, 'arm': .009}
for n, o in O.items():
    me = o.data; me.update(); nn = [v.normal.copy() for v in me.vertices]; base = n.rstrip('LR') if n[:3] in ('arm', 'glo') else n; sd = {'torso': 3, 'pants': 11, 'arm': 5, 'glo': 7}[base]; am = amp[base] * ({'down': .35, 'hood': 1.15}.get(KIND, 1) if base != 'glo' else 1)
    for v, nr in zip(me.vertices, nn):
        p = v.co; a = noise.noise(Vector((p.x * 7 + sd, p.y * 7, p.z * 15))); c = noise.noise(Vector((p.x * 16, p.y * 16 + sd, p.z * 34))); r = ((1 - abs(a)) ** 3 + (1 - abs(c)) ** 4 * .4 - .7) * am
        if KIND == 'down' and base in ('torso', 'arm'):     # よこの縫い目で、ふくらみを分ける
            t = p.z if base == 'torso' else limb(p, n[-1])[0]; per = .078 if base == 'torso' else .070; s = abs(math.sin(math.pi * t / per)); top = base == 'torso' and p.z > nz - .02; r += (0 if top else .017 * (s ** .55 - .72)) + (.004 * noise.noise(p * 26))
        v.co = p + nr * r
# ---------- 低い形・焼きこみ ----------
lows, part = [], {}; PID = {'torso': 0, 'armL': 1, 'armR': 2, 'pants': 3, 'gloL': 4, 'gloR': 5}
for n, o in O.items():
    lo = o.copy(); lo.data = o.data.copy(); lo.name = 'lo_' + n; sc.collection.objects.link(lo); c = {'torso': 3000, 'armL': 950, 'armR': 950, 'pants': 2600, 'gloL': 500, 'gloR': 500}[n]; apply_mod(lo, 'DECIMATE', ratio=min(1, c / tris(lo))); at = lo.data.attributes.new('part', 'INT', 'FACE'); [setattr(x, 'value', PID[n]) for x in at.data]; lows.append(lo)
    m = bpy.data.materials.new('p'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; N.clear(); ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .09; ao.samples = 8; em = N.new('ShaderNodeEmission'); ou = N.new('ShaderNodeOutputMaterial'); L.new(ao.outputs['Color'], em.inputs[0]); L.new(em.outputs[0], ou.inputs[0]); o.data.materials.append(m)
def join(l): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in l]; bpy.context.view_layer.objects.active = l[0]; bpy.ops.object.join(); return l[0]
hi, lo = join(list(O.values())), join(lows); lo.name = 'wear'; lo.data.name = 'wear'
active(lo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.005); bpy.ops.object.mode_set(mode='OBJECT')
for p in lo.data.polygons: p.use_smooth = True
lo.data.materials.clear(); t = bpy.data.materials.new('wear'); t.use_nodes = True; lo.data.materials.append(t); key = f'{WHO}_{KIND}'; bake(hi, lo, 1024, key); bpy.data.objects.remove(hi)
me = lo.data; me.calc_loop_triangles(); uv = me.uv_layers.active.data; P = np.array([v.co for v in me.vertices], np.float32); LT = me.loop_triangles; pa = me.attributes['part'].data
np.savez(f'{WK}/{key}.npz', uv=np.array([[uv[l].uv[:] for l in x.loops] for x in LT], np.float32), pos=P[np.array([x.vertices[:] for x in LT])], part=np.array([pa[x.polygon_index].value for x in LT]), joints=np.array([J[k] for k in ('hipc', 'waist', 'ribs', 'neck0', 'shoulder', 'elbow', 'wrist', 'tip', 'hip', 'knee', 'ankle')], np.float32), bot=bot)
# ---------- 骨の重み（場所で決める） ----------
vp = {}
for f in me.polygons:
    for i in f.vertices: vp[i] = pa[f.index].value
ar = rig(J); B = {b.name for b in ar.data.bones}; [lo.vertex_groups.new(name=b.name) for b in ar.data.bones]
for v in me.vertices:
    p = v.co; x, y, z = p; k = 'L' if x > 0 else 'R'; pt = vp[v.index]; w = {}
    if pt == 0:
        a, c, d = sm((z - (hz + .02)) / (wz - hz)), sm((z - (rz - .10)) / .14), sm((z - (nz + .005)) / .05); s = sm((abs(x) - .085) / .09) * sm((z - (V['shoulder'].z - .13)) / .10) * (1 - d) * .55
        w = {'pelvis': (1 - a), 'spine': a * (1 - c), 'chest': a * c * (1 - d) * (1 - s), 'clav' + k: a * c * (1 - d) * s, 'neck': d * a}
        if z < hz - .03: th = sm((hz - .03 - z) / .22) * .82; side = sm((x / .10 + 1) / 2); w = {'pelvis': 1 - th, 'thighL': th * side, 'thighR': th * (1 - side)}
    elif pt in (1, 2):
        k = 'L' if pt == 1 else 'R'; t_, l1, l2 = limb(p, k); e = sm((t_ - l1 + .045) / .09); s = 1 - sm((t_ + .055) / .06); w = {'clav' + k: s * .6, 'uarm' + k: (1 - e) * (1 - s * .6), 'farm' + k: e}
    elif pt == 3:
        t_ = V['hip'].z - z; h = sm((t_ + .015) / .11) * sm((abs(x) + .02) / .05 if t_ < .12 else 1); n_ = sm((V['knee'].z + .05 - z) / .10); w = {'pelvis': 1 - h, 'thigh' + k: h * (1 - n_), 'shin' + k: h * n_}
    else:
        k = 'L' if pt == 4 else 'R'; t_, l1, l2 = limb(p, k); h = sm((t_ - l2 + .03) / .04); w = {'farm' + k: 1 - h, 'hand' + k: h}
    s = sum(w.values())
    for n, a in w.items():
        if a > 1e-3: lo.vertex_groups[n].add([v.index], a / s, 'REPLACE')
for v in me.vertices:   # 上着にかくれるズボンの上の方を細くして、足を開いたときに上着の外へ出ないようにする
    if vp[v.index] == 3 and v.co.z > bot + .03: c = .045 * sm((v.co.z - bot - .03) / .07); q = 1 if v.co.x > 0 else -1; ax = .5 * V['hip'].x * q; d = Vector((v.co.x - ax, v.co.y - V['hip'].y, 0)); v.co -= d * min(.6, c / max(d.length, .02))
lo.parent = ar; m = lo.modifiers.new('Armature', 'ARMATURE'); m.object = ar; me.attributes.remove(me.attributes['part']); t = lo.data.materials[0]; t.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .62
bpy.ops.object.select_all(action='DESELECT'); ar.select_set(True); lo.select_set(True); p = f'{OUT}/wear_{key}.glb'; bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_animations=False, export_yup=True, export_skins=True); print(key, 'KB', os.path.getsize(p) // 1024, 'tris', tris(lo))

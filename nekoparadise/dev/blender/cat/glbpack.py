"""Blender が書いた GLB を軽くする：アニメを「間引きキー（クリップ内で時刻共通）＋ 回転は SNORM16」に、
メッシュの属性（UV: ushort 正規化、joints: ubyte、weights: ubyte 正規化）を小さくして書き直す。見た目・動きは変えない。"""
import json, struct, sys, numpy as np

DROP_DEG = 1.5
TOLX = 1.6
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read_glb(path):
    d = open(path, 'rb').read()
    L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L])
    o = 20 + L; bl = struct.unpack('<I', d[o:o + 4])[0]; b = d[o + 8:o + 8 + bl]
    return j, b

def get(j, b, ai):
    a = j['accessors'][ai]; bv = j['bufferViews'][a['bufferView']]
    n = NC[a['type']]; dt = np.dtype(CT[a['componentType']]); off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.frombuffer(b, dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n)
    return arr

def qangle(a, b):
    d = np.abs((a * b).sum(-1)).clip(0, 1); return 2 * np.degrees(np.arccos(d))

def slerp(a, b, t):
    d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.abs(d).clip(0, 1)
    th = np.arccos(d); s = np.sin(th)
    w0 = np.where(s > 1e-6, np.sin((1 - t) * th) / np.maximum(s, 1e-9), 1 - t); w1 = np.where(s > 1e-6, np.sin(t * th) / np.maximum(s, 1e-9), t)
    r = a * w0 + b * w1; return r / np.linalg.norm(r, axis=-1, keepdims=True)

def fits(v, keys, kind, tol):
    n = len(v); keys = list(keys); e = 0.0
    for a, b in zip(keys[:-1], keys[1:]):
        if b - a < 2: continue
        t = ((np.arange(a + 1, b) - a) / (b - a))[:, None]
        if kind == 'rot': e = max(e, (qangle(v[a + 1:b], slerp(v[a][None], v[b][None], t)) / tol).max())
        else: e = max(e, (np.abs(v[a + 1:b] - (v[a][None] * (1 - t) + v[b][None] * t)).max(1) / tol).max())
        if e > 1.0: return False
    return True

def pick_keys(rots, trans, scales, tol_deg, tol_m, tol_s):
    """rots: {node: (n,4)} ... 共通のキー時刻を選ぶ（再帰的に最大誤差の所を足す）"""
    n = len(next(iter((rots or trans or scales).values())))
    keys = {0, n - 1}
    def err(f, a, b):
        t = (f - a) / (b - a); e = 0.0
        for q in rots.values(): e = max(e, qangle(q[f], slerp(q[a], q[b], t)) / tol_deg)
        for v in trans.values(): e = max(e, np.abs(v[f] - (v[a] * (1 - t) + v[b] * t)).max() / tol_m)
        for v in scales.values(): e = max(e, np.abs(v[f] - (v[a] * (1 - t) + v[b] * t)).max() / tol_s)
        return e
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        es = [(err(f, a, b), f) for f in range(a + 1, b)]; e, f = max(es)
        if e > 1.0: keys.add(f); stack.append((a, f)); stack.append((f, b))
    return sorted(keys)

def pack(src, dst, tol_deg=1.3, tol_m=0.0015, tol_s=0.02, snorm=True):
    j, b = read_glb(src)
    out = bytearray(); views = []; accs = []
    def addview(data, target=None):
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
        if target: v['target'] = target
        out.extend(data); views.append(v); return len(views) - 1
    def addacc(view, ct, count, typ, norm=False, mn=None, mx=None):
        a = {'bufferView': view, 'componentType': ct, 'count': int(count), 'type': typ}
        if norm: a['normalized'] = True
        if mn is not None: a['min'] = [float(x) for x in mn]; a['max'] = [float(x) for x in mx]
        accs.append(a); return len(accs) - 1
    cache = {}
    def copy_acc(ai, kind):
        if (ai, kind) in cache: return cache[(ai, kind)]
        a = j['accessors'][ai]; arr = get(j, b, ai)
        if kind == 'pos':
            f = arr.astype(np.float32); r = addacc(addview(f.tobytes(), 34962), 5126, len(f), 'VEC3', mn=f.min(0), mx=f.max(0))
        elif kind == 'uv':
            q = np.round(arr.astype(np.float64).clip(0, 1) * 65535).astype(np.uint16); r = addacc(addview(q.tobytes(), 34962), 5123, len(q), 'VEC2', norm=True)
        elif kind == 'joints':
            q = arr.astype(np.uint8); r = addacc(addview(q.tobytes(), 34962), 5121, len(q), 'VEC4')
        elif kind == 'weights':
            w = arr.astype(np.float64); q = np.round(w * 255).astype(np.int32)
            for i in range(len(q)):
                diff = 255 - q[i].sum()
                if diff: q[i, np.argmax(w[i])] += diff
            r = addacc(addview(q.astype(np.uint8).tobytes(), 34962), 5121, len(q), 'VEC4', norm=True)
        elif kind == 'idx':
            q = arr.astype(np.uint16) if arr.max() < 65535 else arr.astype(np.uint32)
            r = addacc(addview(q.tobytes(), 34963), 5123 if q.dtype == np.uint16 else 5125, len(q), 'SCALAR')
        elif kind == 'ibm':
            f = arr.astype(np.float32); r = addacc(addview(f.tobytes()), 5126, len(f), 'MAT4')
        cache[(ai, kind)] = r; return r
    nj = {}
    for m in j['meshes']:
        for p in m['primitives']:
            at = p['attributes']
            na = {'POSITION': copy_acc(at['POSITION'], 'pos'), 'TEXCOORD_0': copy_acc(at['TEXCOORD_0'], 'uv'),
                  'JOINTS_0': copy_acc(at['JOINTS_0'], 'joints'), 'WEIGHTS_0': copy_acc(at['WEIGHTS_0'], 'weights')}
            p['attributes'] = na; p['indices'] = copy_acc(p['indices'], 'idx')
    for s in j.get('skins', []): s['inverseBindMatrices'] = copy_acc(s['inverseBindMatrices'], 'ibm')
    for im in j.get('images', []):
        if 'bufferView' in im:
            bv = j['bufferViews'][im['bufferView']]; data = b[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
            im['bufferView'] = addview(data)
    # アニメ
    animbuf = bytearray(); animview = [None]
    nodes = j['nodes']; newanims = []; stats = {}
    for an in j['animations']:
        T = {}; R = {}; S = {}; RAW = {}; times = None
        for ch in an['channels']:
            sm_ = an['samplers'][ch['sampler']]; ti = get(j, b, sm_['input'])[:, 0]; v = get(j, b, sm_['output']).astype(np.float64)
            if times is None: times = ti
            nd = ch['target']['node']; path = ch['target']['path']; node = nodes[nd]
            if path == 'rotation':
                rest = np.array(node.get('rotation', [0, 0, 0, 1])); v = v / np.linalg.norm(v, axis=1, keepdims=True)
                for i in range(1, len(v)):
                    if (v[i] * v[i - 1]).sum() < 0: v[i] = -v[i]
                RAW[nd] = v
                if qangle(v, rest[None]).max() < DROP_DEG: continue
                R[nd] = v
            elif path == 'translation':
                rest = np.array(node.get('translation', [0, 0, 0]))
                if np.abs(v - rest).max() < 1e-5: continue
                T[nd] = v
            elif path == 'scale':
                rest = np.array(node.get('scale', [1, 1, 1]))
                if np.abs(v - rest).max() < 1e-4: continue
                S[nd] = v
        for nd in list(T) + list(S):      # 平行移動・拡縮を動かす骨は回転も書く（読み込み側の取り違えを避ける）
            if nd not in R and nd in RAW: R[nd] = RAW[nd]
        n = len(times)
        samplers = []; channels = []; tcache = {}
        def aadd(data, ct, typ, norm=False, mn=None, mx=None):
            while len(animbuf) % 4: animbuf.append(0)
            off = len(animbuf); animbuf.extend(data.tobytes())
            a = {'bufferView': -1, 'byteOffset': off, 'componentType': ct, 'count': len(data), 'type': typ}
            if norm: a['normalized'] = True
            if mn is not None: a['min'] = mn; a['max'] = mx
            accs.append(a); return len(accs) - 1
        def tacc_for(keys):
            k = tuple(keys)
            if k not in tcache:
                tk = times[list(keys)].astype(np.float32); tcache[k] = aadd(tk, 5126, 'SCALAR', mn=[float(tk.min())], mx=[float(tk.max())])
            return tcache[k]
        def add(nd, path, data, keys, ct, typ, norm):
            acc = aadd(data, ct, typ, norm)
            samplers.append({'input': tacc_for(keys), 'output': acc}); channels.append({'sampler': len(samplers) - 1, 'target': {'node': nd, 'path': path}})
        items = []
        for nd, v in R.items():
            nm = nodes[nd]['name']; td = tol_deg * (4.0 if nm.startswith(('ear', 'jaw', 'eye')) else 2.0 if nm.startswith('tail') else 1.0)
            items.append([nd, 'rotation', v, pick_keys({nd: v}, {}, {}, td, tol_m, tol_s), td, 'rot'])
        for nd, v in T.items(): items.append([nd, 'translation', v, pick_keys({}, {nd: v}, {}, tol_deg, tol_m, tol_s), tol_m, 'vec'])
        for nd, v in S.items(): items.append([nd, 'scale', v, pick_keys({}, {}, {nd: v}, tol_deg, tol_m, tol_s), tol_s, 'vec'])
        items.sort(key=lambda it: -len(it[3])); sets = []; nk = 0
        for it in items:
            nd, path, v, keys, tol, kind = it
            best = None
            for ks in sets:
                if len(ks) >= len(keys) and (best is None or len(ks) < len(best)) and fits(v, ks, kind, tol): best = ks
            if best is None and len(keys) > 2 and False: pass
            if best is None: best = keys; sets.append(keys)
            keys = best; nk += len(keys)
            if path == 'rotation':
                q = v[keys]
                if snorm: add(nd, path, np.round(q * 32767).astype(np.int16), keys, 5122, 'VEC4', True)
                else: add(nd, path, q.astype(np.float32), keys, 5126, 'VEC4', False)
            else: add(nd, path, v[keys].astype(np.float32), keys, 5126, 'VEC3', False)
        keys = list(range(nk))
        newanims.append({'name': an['name'], 'samplers': samplers, 'channels': channels})
        stats[an['name']] = dict(frames=n, keys=nk, channels=len(channels), duration=float(times[-1] - times[0]))
    av = addview(bytes(animbuf))
    for a in accs:
        if a['bufferView'] == -1: a['bufferView'] = av; a['byteOffset'] += views[av]['byteOffset'] - views[av]['byteOffset']
    j['animations'] = newanims; j['accessors'] = accs; j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    j.pop('extensionsRequired', None)
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    while len(out) % 4: out.append(0)
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(out), 0x004E4942)); f.write(bytes(out))
    return stats, total

if __name__ == '__main__':
    st, tot = pack(sys.argv[1], sys.argv[2]); print(tot)
    for k, v in st.items(): print(k, v)

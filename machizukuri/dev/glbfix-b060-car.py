#!/usr/bin/env python3
"""b_car.glb の直し（区切り 3 のレビュー 1・3。2026-12-20）。使い方：python3 -I dev/glbfix-b060-car.py 元.glb 出力.glb
 1. ハンドル（mesh wheel）の M_chrome.005 から、内側の銀の輪（半径 0.095〜0.145 の中に 3 頂点とも入る三角形 264 こ）を抜く。
    黒い外輪（半径 0.21）・ハブ・スポークだけが残り、ハンドルが 1 つに見える。
 2・3. ルームミラー（body の M_dark の先頭 12 三角形の箱 x ±0.1・y 1.29〜1.35・z −0.40〜−0.38）を、
    幅 0.12・高さ 0.04 に小さくして、運転席から見える位置（x +0.05〜+0.17）へ寄せる。支柱（M_chrome の 168〜175）も同じだけ動かす。
 運転手がわの面に鏡の板を 1 枚足す（新しい primitive。β0.6.9 から材質 M_mirror＝つるつるの金属で、うしろの空と地平線が映る。前は M_chrome で真っ白に見えた）。
β0.6.4 で車を作り直したときにこの直しを通し忘れ、ハンドルの銀の輪がもどり鏡の板が消えていた（β0.6.9 で通し直した）。b_car.glb を作り直したら、必ずこれを通す。
元の GLB は /mnt/project-files/machizukuri/models/b060/final/b_car.glb。"""
import json, struct, sys, math

def load(path):
    f = open(path, 'rb').read()
    jl = struct.unpack('<I', f[12:16])[0]
    j = json.loads(f[20:20 + jl])
    bo = 20 + jl + 8
    return f, jl, j, bo

def main(src, dst):
    f, jl, j, bo = load(src)
    bin_ = bytearray(f[bo:])
    def info(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        comp = {'VEC3': 3, 'SCALAR': 1}[a['type']]
        fmt = {5126: 'f', 5123: 'H', 5125: 'I'}[a['componentType']]
        st = bv.get('byteStride') or struct.calcsize(fmt) * comp
        return a, off, comp, fmt, st
    def read(i):
        a, off, comp, fmt, st = info(i)
        return [struct.unpack_from('<' + fmt * comp, bin_, off + k * st) for k in range(a['count'])]
    mesh = {m['name']: m for m in j['meshes']}
    # 1. ハンドルの銀の輪
    p = mesh['wheel']['primitives'][0]
    assert j['materials'][p['material']]['name'] == 'M_chrome.005'
    pos = read(p['attributes']['POSITION']); idx = [v[0] for v in read(p['indices'])]
    keep = []
    for t in range(0, len(idx), 3):
        rs = [math.hypot(pos[i][0], pos[i][1]) for i in idx[t:t + 3]]
        if not all(0.095 <= r <= 0.145 for r in rs): keep += idx[t:t + 3]
    a, off, comp, fmt, st = info(p['indices'])
    for k, v in enumerate(keep): struct.pack_into('<' + fmt, bin_, off + k * st, v)
    a['count'] = len(keep)
    print('wheel chrome tris', len(idx) // 3, '->', len(keep) // 3)
    # 2. ミラー
    prims = mesh['body']['primitives']
    dark = [q for q in prims if j['materials'][q['material']]['name'] == 'M_dark'][0]
    chrome = [q for q in prims if j['materials'][q['material']]['name'] == 'M_chrome'][0]
    def edit(q, tris, fn):
        pos = read(q['attributes']['POSITION']); idx = [v[0] for v in read(q['indices'])]
        used = {}
        for t in tris:
            for i in idx[3 * t:3 * t + 3]: used[i] = 1
        others = set(i for t in range(len(idx) // 3) if t not in tris for i in idx[3 * t:3 * t + 3])
        assert not (set(used) & others), 'shared vertices'
        a, off, comp, fmt, st = info(q['attributes']['POSITION'])
        for i in used:
            x, y, z = fn(pos[i]); struct.pack_into('<fff', bin_, off + i * st, x, y, z)
    cx, sx, dx = 0.11, 0.6, 0.11   # 中心 x を 0.11 へ、幅 0.2 → 0.12
    def mirror(v): return (cx + v[0] * sx, 1.325 + (v[1] - 1.32) * (0.04 / 0.06), -0.40 + (v[2] + 0.40) * 1.0 if v[2] < -0.39 else -0.385)
    edit(dark, set(range(12)), mirror)
    edit(chrome, set(range(168, 176)), lambda v: (v[0] + dx, v[1] - 0.004 if v[1] < 1.36 else v[1], v[2]))
    # 3. ミラーの鏡（運転手がわの面に、銀色の板を 1 枚足す。新しい primitive を足して、頂点・法線・添字をバイナリの終わりに足す）
    chrome_mat = len(j['materials']); j['materials'].append({'name': 'M_mirror', 'pbrMetallicRoughness': {'baseColorFactor': [0.82, 0.85, 0.88, 1], 'metallicFactor': 1, 'roughnessFactor': 0.03}})
    x0, x1, y0, y1, z = cx - 0.054, cx + 0.054, 1.311, 1.339, -0.3835
    pos = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    def add(data, comp, target, mn=None, mx=None):
        while len(bin_) % 4: bin_.append(0)
        bv = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data)}
        if target: bv['target'] = target
        bin_.extend(data); j['bufferViews'].append(bv)
        return len(j['bufferViews']) - 1
    bp = add(b''.join(struct.pack('<fff', *v) for v in pos), 3, 34962)
    bn = add(b''.join(struct.pack('<fff', 0, 0, 1) for _ in pos), 3, 34962)
    bi = add(struct.pack('<6H', 0, 1, 2, 0, 2, 3), 1, 34963)
    j['accessors'].append({'bufferView': bp, 'componentType': 5126, 'count': 4, 'type': 'VEC3', 'min': [x0, y0, z], 'max': [x1, y1, z]}); ap = len(j['accessors']) - 1
    j['accessors'].append({'bufferView': bn, 'componentType': 5126, 'count': 4, 'type': 'VEC3'}); an = len(j['accessors']) - 1
    j['accessors'].append({'bufferView': bi, 'componentType': 5123, 'count': 6, 'type': 'SCALAR'}); ai = len(j['accessors']) - 1
    prims.append({'attributes': {'POSITION': ap, 'NORMAL': an}, 'indices': ai, 'material': chrome_mat, 'mode': 4})
    while len(bin_) % 4: bin_.append(0)
    j['buffers'][0]['byteLength'] = len(bin_)
    jb = json.dumps(j, separators=(',', ':')).encode()
    jb += b' ' * ((4 - len(jb) % 4) % 4)
    out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(jb) + 8 + len(bin_)) + struct.pack('<I', len(jb)) + b'JSON' + jb + struct.pack('<I', len(bin_)) + b'BIN\x00' + bytes(bin_)
    open(dst, 'wb').write(out)

main(sys.argv[1], sys.argv[2])

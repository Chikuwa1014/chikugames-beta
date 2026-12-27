"""歌詞（<曲>.txt）と、歌声の文字起こし（ElevenLabs speech-to-text の JSON。1 文字ずつの時刻入り）を合わせて、songs/<曲>/lyrics.json を作る。
使い方：python3 align.py <曲> <文字起こし.json> <歌声.mp3>
聞きちがいの所は、前後の時刻から割りふる。行の頭は、歌声の音の立ち上がりに寄せる。"""
import sys, json, re, os, difflib
import numpy as np, librosa
H = os.path.dirname(os.path.abspath(__file__)); song, stt, vo = sys.argv[1:4]
secs, lines = [], []; gap = False
for l in open(f'{H}/{song}.txt').read().split('\n')[1:]:
    if not l.strip(): gap = True; continue
    m = re.match(r'\[(.+)\|([\d.]+)\]', l)
    if m: secs.append({'name': m[1], 't': float(m[2]), 'line': len(lines)}); gap = True; continue
    seg = []; p = 0
    for q in re.finditer(r'([一-龠々]+)\{(.+?)\}', l):
        seg += [[c, ''] for c in l[p:q.start()]]; seg.append([q[1], q[2]]); p = q.end()
    seg += [[c, ''] for c in l[p:]]; lines.append({'seg': seg, 'br': gap}); gap = False
SD = 'サイレント・ダウンヒル'; A, ref = [], []      # A＝比べる文字の列、ref＝(行, 区切り, その中の何文字目, 長さ)
for i, L in enumerate(lines):
    s = ''.join(x[0] for x in L['seg'])
    if s == SD:
        for k, (tok, a, b) in enumerate((('S', 0, 5), ('D', 6, 11))): A.append(tok); ref.append((i, a, b - a, 0, 1))
        continue
    for j, (t, r) in enumerate(L['seg']):
        for k, c in enumerate(t):
            if c not in ' 、・': A.append(c); ref.append((i, j, 1, k, len(t)))
B, T = [], []
for w in json.load(open(stt))['words']:
    if w['type'] != 'word': continue
    B.append({'silent': 'S', 'downhill': 'D'}.get(w['text'].lower(), w['text'])); T.append((w['start'], w['end']))
st, en = [None] * len(A), [None] * len(A)
for tag, a0, a1, b0, b1 in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
    if tag == 'equal':
        for k in range(a1 - a0): st[a0 + k], en[a0 + k] = T[b0 + k]
    elif tag == 'replace':                          # 聞きちがい：その区間の時刻を等分
        t0, t1, n = T[b0][0], T[b1 - 1][1], a1 - a0
        for k in range(n): st[a0 + k], en[a0 + k] = t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n
        print('聞きちがい', ''.join(A[a0:a1]), '←', ''.join(B[b0:b1]), round(t0, 2))
known = [i for i, v in enumerate(st) if v is not None]
for i in range(len(A)):
    if st[i] is None: st[i] = float(np.interp(i, known, [st[k] for k in known])); en[i] = st[i]; print('時刻なし', A[i], round(st[i], 2))
y, sr = librosa.load(vo, sr=16000); h = 160; r = librosa.feature.rms(y=y, frame_length=640, hop_length=h)[0]; r = r / np.percentile(r, 95)
out = []
for i, L in enumerate(lines):
    ix = [k for k in range(len(A)) if ref[k][0] == i]; s = [st[k] for k in ix]; e = [en[k] for k in ix]
    if A[ix[0]] == 'S': s[0] = max(s[0], e[0] - 1.2)   # のびすぎた聞き取りを直す
    t = int(s[0] * 100)                             # 頭：文字起こしの頭の前後 0.35 秒で、いちばん急に立ち上がる所
    a = max(0, t - 35); d = r[a + 6:t + 26] - r[a:t + 20]; k = int(d.argmax()) if len(d) else 0
    if len(d) and d[k] > .35: s[0] = min((a + k + 2) / 100, s[1] - .05 if len(s) > 1 else e[0])
    for k in range(1, len(s)): s[k] = max(s[k], s[k - 1] + .04)
    # 同じ時刻に固まった文字は、次に離れた時刻まで均等に散らす
    end = max(e[-1], s[-1] + .15); k = 0
    while k < len(s):
        n = k + 1
        while n < len(s) and s[n] - s[n - 1] < .06: n += 1
        if n - k > 1:
            lim = s[n] if n < len(s) else end
            for q in range(k, n): s[q] = s[k] + (lim - s[k]) * (q - k) / (n - k)
        k = n
    pts = {}                                        # 区切り（漢字のかたまり・かな 1 文字）ごとの始まりと終わり
    for q, k in enumerate(ix):
        _, j, w, sub, n = ref[k]; e0 = s[q + 1] if q + 1 < len(s) else end; e0 = min(e0, s[q] + max(.6, e[q] - s[q]))
        for z in range(w): pts[j + z] = [s[q] + (e0 - s[q]) * z / w, s[q] + (e0 - s[q]) * (z + 1) / w]  if w > 1 else [pts.get(j, [s[q]])[0], e0]
    row, last = [], s[0]
    for j, (t, rb) in enumerate(L['seg']):
        a, b = pts.get(j, [last, last]); row.append([t] + ([rb] if rb else ['']) + [round(a, 2), round(b, 2)]); last = b
    out.append({'s': round(s[0], 2), 'e': round(last, 2), 'w': row, **({'br': 1} if L['br'] else {})})
for i in range(len(out) - 1): assert out[i]['e'] <= out[i + 1]['s'] + .4, (out[i], out[i + 1])
json.dump({'sections': secs, 'lines': out}, open(f'{H}/../songs/{song}/lyrics.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for L in out: print(L['s'], L['e'], ''.join(x[0] for x in L['w']), ' '.join(str(x[2]) for x in L['w'])[:90])

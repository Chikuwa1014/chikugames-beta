# 抑揚を直すページ（yokuyo/）のデータを作る：声のもと（dev/voice-base/<番号>.mp3）から
#   音の高さ（WORLD の harvest、10ms ごと）と、文字の位置（ElevenLabs の forced-alignment。dev/yokuyo-align.json に残す）を調べ、
#   yokuyo/data.json と、試聴用の声のもと yokuyo/base/<番号>.mp3 を書く。
# 使い方：python3 kenkyujo/dev/yokuyo-data.py [--api]  （要 pyworld・numpy・ffmpeg。--api で ElevenLabs の文字合わせを使う。使わない・失敗した行は音量から見当で置く）
import json, os, re, subprocess, sys
import numpy as np, pyworld as pw
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(HERE, 'dev', 'voice-base'); OUT = os.path.join(HERE, 'yokuyo'); AL = os.path.join(HERE, 'dev', 'yokuyo-align.json')
DAIHON = '/mnt/project-files/kenkyujo/voice/daihon.md'; SENT = '/mnt/project-files/kenkyujo/voice/yomi-applied.tsv'
SR = 32000
def decode(p):
    raw = subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f64le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float64).copy()
lines = {}
for l in open(DAIHON, encoding='utf-8'):
    m = re.match(r'- \*\*(\S+)\*\* 【(.+?)】 (.*)', l.strip())
    if m: lines[m.group(1)] = (m.group(2), m.group(3))
sent = {}
if os.path.exists(SENT):
    for l in open(SENT, encoding='utf-8'):
        a = l.rstrip('\n').split('\t'); sent[a[0]] = a[2]
align = json.load(open(AL, encoding='utf-8')) if os.path.exists(AL) else {}
PUNC = r'[\s、。！？!?…・「」『』（）,.]'
def guess(x, text):
    # ElevenLabs の文字合わせが使えないときの見当：声のある所（10ms ごとの音量）をつなげ、文字（句読点は除く）を等しい間隔で置く
    hop = SR // 100; n = len(x) // hop
    e = np.array([np.sqrt(np.mean(x[k*hop:(k+1)*hop] ** 2)) + 1e-9 for k in range(n)])
    on = 20 * np.log10(e / e.max()) > -30
    # 短いすき間はつなげる
    k = 0
    while k < n:
        if not on[k]:
            j = k
            while j < n and not on[j]: j += 1
            if 0 < k and j < n and j - k < 8: on[k:j] = True
            k = j
        else: k += 1
    fr = np.nonzero(on)[0]
    cs = [c for c in text if not re.match(PUNC, c)]
    # 声のかたまりの数と、句読点で切った句の数が同じなら、句ごとにかたまりへ入れる
    runs = []; k = 0
    while k < n:
        if on[k]:
            j = k
            while j < n and on[j]: j += 1
            runs.append((k, j)); k = j
        else: k += 1
    ph = [q for q in re.split(PUNC + '+', text) if q]
    if len(runs) == len(ph) and len(ph) > 1:
        out = []
        for (ra, rb), q in zip(runs, ph):
            L = rb - ra
            for z, c in enumerate(q): out.append({'text': c, 'start': (ra + z * L / len(q)) / 100, 'end': (ra + (z + 1) * L / len(q)) / 100})
        return out
    if not len(fr) or not cs: return []
    out = []; m = len(fr)
    for q, c in enumerate(cs):
        a, b = fr[int(q * m / len(cs))], fr[min(m - 1, int((q + 1) * m / len(cs)) - 1)]
        out.append({'text': c, 'start': a / 100, 'end': (b + 1) / 100})
    return out
SMALL = set('ゃゅょぁぃぅぇぉゎャュョァィゥェォヮーっッ〜')
data = {}
os.makedirs(os.path.join(OUT, 'base'), exist_ok=True)
for f in sorted(os.listdir(BASE)):
    if not f.endswith('.mp3'): continue
    i = f[:-4]
    if i not in lines: continue
    who, disp = lines[i]; text = sent.get(i, disp)
    p = os.path.join(BASE, f)
    key = i + '|' + text
    x = decode(p)
    if key not in align and '--api' in sys.argv:
        r = subprocess.run(['curl', '-s', '-X', 'POST', 'https://api.elevenlabs.io/v1/forced-alignment', '-F', 'file=@' + p, '--form-string', 'text=' + text], capture_output=True, text=True)
        try: align[key] = json.loads(r.stdout)['characters']; json.dump(align, open(AL, 'w', encoding='utf-8'), ensure_ascii=False)
        except Exception: print('文字合わせ失敗', i, r.stdout[:120])
    chars = align.get(key) or guess(x, text)
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=10)
    segs = []
    for c in chars:
        ch = c['text']
        if re.match(PUNC, ch) or c['end'] <= c['start']: continue
        if ch in SMALL and segs and c['start'] - segs[-1][2] < .15: segs[-1][0] += ch; segs[-1][2] = c['end']; continue
        segs.append([ch, c['start'], c['end']])
    data[i] = {'who': who, 'text': disp, 'dur': round(len(x) / SR, 3), 'f0': [round(float(v), 1) for v in f0], 'segs': [[s[0], round(s[1], 3), round(s[2], 3)] for s in segs]}
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', p, '-c', 'copy', os.path.join(OUT, 'base', f)])
json.dump(data, open(os.path.join(OUT, 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(data), '行')

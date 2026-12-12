# 抑揚を直すページ（yokuyo/）で書き出した調整を、声に反映する。
#   声のもと dev/voice-base/<番号>.mp3 を WORLD（pyworld）で分けて、文字ごとの区切りで音の高さ（f0）を半音ぶん上げ下げし、
#   作り直して assets/voice/<番号>.mp3 に書く（調整はいつも「もと」から。重ねがけにはならない）。調整は dev/yokuyo-settings.json に足していく。
# 使い方：python3 kenkyujo/dev/yokuyo-apply.py <書き出した文字のファイル>  （中身は「よくよう {...}」か {...}）
import json, os, re, subprocess, sys
import numpy as np, pyworld as pw
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 32000
txt = open(sys.argv[1], encoding='utf-8').read()
new = json.loads(txt[txt.index('{'):txt.rindex('}') + 1])
SET = os.path.join(HERE, 'dev', 'yokuyo-settings.json')
allset = json.load(open(SET, encoding='utf-8')) if os.path.exists(SET) else {}
allset.update(new)
json.dump(allset, open(SET, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
D = json.load(open(os.path.join(HERE, 'yokuyo', 'data.json'), encoding='utf-8'))
for i, a in new.items():
    if i not in D: print('とばす（データにない）', i); continue
    segs = D[i]['segs']; b = a.get('b'); s = a['s']
    src = os.path.join(HERE, 'dev', 'voice-base', i + '.mp3')
    raw = subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', str(SR), '-f', 'f64le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float64).copy()
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=5)
    sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    semi = np.zeros(len(t)); R = 0.04
    for k, g in enumerate(segs):
        if k >= len(s) or not s[k]: continue
        s0, s1 = (b[k] if b else g[1:3])
        w = np.clip((t - s0 + R) / (2 * R), 0, 1) * np.clip((s1 + R - t) / (2 * R), 0, 1)
        semi += s[k] * w
    y = pw.synthesize(f0 * np.power(2, semi / 12), sp, ap, SR, frame_period=5)
    y = y / max(1e-9, np.abs(y).max()) * .9
    tmp = os.path.join('/tmp', 'yokuyo-' + i + '.f64')
    y.astype(np.float64).tofile(tmp)
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'f64le', '-ac', '1', '-ar', str(SR), '-i', tmp,
                    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', str(SR), '-b:a', '64k', os.path.join(HERE, 'assets', 'voice', i + '.mp3')])
    os.remove(tmp)
    print('直した：', i, s)

# 台本（daihon.md）から afureko/lines.js を作る。使い方：python3 kenkyujo/dev/afureko-lines.py <daihon.md>
import re, sys, json, os
src = open(sys.argv[1], encoding='utf-8').read().splitlines()
mode = None; scene = ''; sdesc = ''; out = []
for l in src:
    if l.startswith('## がたすモード'): mode = 'g'
    elif l.startswith('## 珍光モード'): mode = 'c'
    m = re.match(r'### (\w+)：(.*)', l)
    if m: scene, sdesc = m.group(1), m.group(2); continue
    m = re.match(r'- \*\*([gc]-\w+-\d+)\*\* 【(.+?)】 (.*)', l)
    if m:
        t = m.group(3)
        out.append({'id': m.group(1), 'mode': m.group(1)[0], 'who': m.group(2), 'scene': scene, 'sdesc': sdesc, 'text': t, 'inner': t.startswith('（')})
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afureko', 'lines.js')
open(here, 'w', encoding='utf-8').write('/* 台本（自動生成：dev/afureko-lines.py） */\nwindow.LINES = ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
print(len(out), '行')

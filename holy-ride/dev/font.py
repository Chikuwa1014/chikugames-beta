"""ゲームに出てくる文字だけを取り出した書体を作る。文言を足したら作り直す（足りない文字だけ端末の書体になり、ちぐはぐに見えるため）。
使い方: python dev/font.py <Shippori Mincho B1 800.ttf> <Zen Kaku Gothic New 500.ttf> <700.ttf> <900.ttf>　／　たしかめるだけ: python dev/font.py check
書体は Google Fonts のもの（SIL OFL 1.1。assets/font/OFL-*.txt）。pip install fonttools brotli"""
import sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = R + '/assets/font'
used = {c for f in [R + '/index.html', *glob.glob(R + '/js/*.js'), *glob.glob(R + '/tricks/*')] for c in open(f, encoding='utf-8').read() if c > ' '}
ALL = used | {chr(c) for c in [*range(0x20, 0x7f), *range(0x3041, 0x3097), *range(0x30a1, 0x30ff)]} | set('　、。・「」『』！？…―〜ー×％＋−→←↑↓○●')
TITLE = {chr(c) for c in range(0x20, 0x7f)} | {chr(c) for c in range(0x30a1, 0x30ff)} | set('夜・')
JOBS = [('title', TITLE), ('ui500', ALL), ('ui700', ALL), ('ui900', ALL)]


def tabular(f):
    """得点や速さが動くときに文字が左右にゆれないように、数字の幅をそろえる"""
    c, h, g = f.getBestCmap(), f['hmtx'], f['glyf']; ns = [c[ord(x)] for x in '0123456789']; w = max(h[n][0] for n in ns)
    for n in ns:
        a, l = h[n]; d = (w - a) // 2; g[n].coordinates.translate((d, 0)); g[n].recalcBounds(g); h[n] = (w, l + d)


if sys.argv[1:] == ['check']:
    have = set(TTFont(OUT + '/ui500.woff2').getBestCmap()); jp = {c for c in used if '　' <= c <= '鿿' or '！' <= c <= '～'}; miss = sorted(c for c in jp if ord(c) not in have)
    print('足りない文字：' + ''.join(miss) if miss else '全部 OK'); sys.exit(bool(miss))
for src, (name, chars) in zip(sys.argv[1:], JOBS):
    f = TTFont(src); lost = sorted(c for c in chars if ord(c) not in f.getBestCmap() and c >= '　'); o = subset.Options(); o.layout_features = ['ccmp', 'liga', 'kern']; o.flavor = 'woff2'; o.hinting = False; o.name_IDs = [0, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f)
    if name != 'title': tabular(f)
    p = f'{OUT}/{name}.woff2'; subset.save_font(f, p, o); print(name, len(f.getBestCmap()), '字', os.path.getsize(p) // 1024, 'KB', '書体に無い：' + ''.join(lost))

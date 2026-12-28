"""サイレント・ダウンヒル：ゴールの「麓のドライブイン」（食堂・看板・自販機コーナー・トラック・駐車場・国道）。2026-12-28 に、使いこまれた店に見えるように作り直した。
使い方: /tmp/bl/bvenv/bin/python drivein.py <作業フォルダ> <出力フォルダ assets/models> <看板の字のフォント.ttf> [焼きこみの標本数] [--look]
座標：X 右、Y 坂を下る向き、Z 上。原点は駐車場の手前のふち（ゲームの s = L-60, u = 0）。食堂の正面は坂の上（-Y）を向く。
光（夜明けの逆光・空・店の明かり）は Cycles で絵に焼きこむ。ゲームでは光の計算をしない（unlit）。
  lot   … 駐車場の地面 1 枚（絵 2048）
  house … 建物と小物（絵 2048）　cars … 車とトラック（絵 2048）
  sign  … 看板・自販機・張り紙の面（字の絵 ART に、光と影ごと焼く。絵 2048）"""
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bk import *
W, OUT, FONT = sys.argv[1:4]; SAMP = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4].isdigit() else 48; os.makedirs(W, exist_ok=True); sc = start(SAMP, 5); PI = math.pi
for a in [('wall', (.50, .46, .38), .85, 0, .10, .7, 0, .30, .45, .06, .15), ('board', (.17, .10, .065), .8, 0, .14, 2.5, 0, .30, .45, .05), ('roof', (.16, .075, .055), .6, 0, .16, 1.2, 0, .3, .3), ('trim', (.46, .44, .39), .7, 0, .08, 3, 0, .3, .4), ('frame', (.20, .19, .17), .4, 0, .06, 3, .3, .15, .4), ('conc', (.31, .31, .30), .9, 0, .14, 1, 0, .2, .45, .10, .2), ('snow', (.84, .88, .95), .9, 0, .04, 1.5, 0, 0, 0, .02), ('slush', (.40, .40, .41), .8, 0, .22, 2.5, 0, 0, .3, .10, .5), ('steel', (.42, .44, .46), .4, 0, .08, 4, .6, .15, .3), ('galv', (.38, .40, .42), .5, 0, .16, 9, .3, .25, .3), ('rust', (.20, .095, .045), .9, 0, .25, 8, 0, .3), ('dark', (.03, .032, .036), .6, 0, .1), ('tire', (.022, .022, .024), .9, 0, .15, 8, 0, 0, .3), ('chrome', (.62, .63, .65), .22, 0, .05, 5, .8), ('glassd', (.022, .03, .038), .08, 0, 0), ('wood', (.25, .14, .07), .6, 0, .16, 4, 0, .1, .4), ('floor', (.24, .20, .15), .6, 0, .12, 2, 0, 0, .5), ('inw', (.52, .44, .31), .85, 0, .08, 1, 0, .12, .5), ('red', (.36, .045, .03), .5, 0, .12, 4, 0, .15, .3), ('navy', (.035, .07, .16), .4, 0, .08, 3, 0, .1, .35), ('white', (.62, .62, .59), .4, 0, .06, 3, 0, .18, .4), ('cream', (.55, .50, .38), .4, 0, .07, 3, 0, .18, .4), ('green', (.05, .15, .085), .45, 0, .1, 3, 0, .15, .35), ('silver', (.42, .44, .46), .35, 0, .05, 3, .3, .12, .35), ('seat', (.27, .055, .045), .5, 0, .1, 4), ('pole', (.27, .28, .28), .6, 0, .15, 3, 0, .35), ('line', (.50, .50, .48), .9, 0, .3, 5), ('ice', (.62, .74, .86), .15, 0, .05), ('cloth', (.05, .06, .15), .9, 0, .1, 4), ('blue', (.05, .13, .30), .5, 0, .1, 4), ('yel', (.52, .34, .04), .5, 0, .12, 5, 0, .2), ('card', (.36, .26, .15), .9, 0, .12, 6)]: mat(*a)
mat('lamp', (1, .76, .48), em=11, var=0); mat('tube', (.90, .97, 1), em=9, var=0); mat('mark', (1, .42, .08), em=4, var=0); mat('head', (1, .93, .78), em=5, var=0); mat('curt', (.55, .40, .22), .9, .10, .16, 5)

# ---------- 絵：よごれと色あせのある看板 ----------
AT = Atlas(2048, FONT); T = AT.text; ng = np.random.default_rng(4)
def cloud(w, h, cell, st=1.):
    a = ng.random((max(2, int(h / cell / st)) + 2, max(2, int(w / cell)) + 2)); return np.asarray(Image.fromarray((a * 255).astype('uint8')).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
def age(im, k=1., bolts=(), seams=0):
    """色あせ・水のすじ・さび・板の継ぎ目"""
    w, h = im.size; a = np.asarray(im).astype(np.float32) / 255; g = a.mean(2, keepdims=True); fade = (.10 + .22 * cloud(w, h, 90))[..., None] * k; a = a * (1 - fade) + (g * .55 + .30) * fade; a *= (1 - .24 * k * np.clip(cloud(w, h, 9, 14) - .50, 0, 1) * 2)[..., None]; a *= (1 - .08 * k * cloud(w, h, 4))[..., None]
    y = np.linspace(0, 1, h)[:, None]; a *= (1 - .30 * k * np.clip(1 - np.minimum(y, 1 - y) * 14, 0, 1) * cloud(w, h, 30))[..., None]; x = np.arange(w)[None]
    for bx, by in bolts:
        L = ng.uniform(.25, .7) * h; m = np.exp(-((x - bx) / ng.uniform(2, 5)) ** 2) * np.clip(1 - (np.arange(h)[:, None] - by) / L, 0, 1) * (np.arange(h)[:, None] >= by) * .55 * k; a = a * (1 - m[..., None]) + np.array([.26, .12, .05]) * m[..., None]
    for i in range(1, seams): c = int(w * i / seams); a[:, c - 1:c + 2] *= .55
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
def pole_sign(d, w, h, im):
    d.rectangle((0, 0, w, h), fill=(228, 220, 198)); d.rectangle((0, 0, w, 150), fill=(156, 36, 28)); T(d, w / 2, 76, 'ふもと', 104, (238, 230, 212))
    for i, c in enumerate('お食事'): T(d, w / 2, 232 + i * 124, c, 116, (32, 42, 84))
    d.rectangle((0, h - 118, w, h), fill=(34, 66, 108)); T(d, w / 2, h - 60, '24時間', 74, (232, 224, 196)); return age(im, 1.1, [(12, 10), (w - 12, 10), (12, 160), (w - 12, 160)])
U_pole = AT.add(400, 720, pole_sign)
U_kan = AT.add(170, 620, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(140, 34, 28)), [T(d, w / 2, 90 + i * 112, c, 92, (224, 214, 192)) for i, c in enumerate('手打うどん')], age(im, 1.))[-1])
def vend(col, title, kind):
    def f(d, w, h, im):
        d.rectangle((0, 0, w, h), fill=col); d.rectangle((14, 14, w - 14, 98), fill=(224, 220, 206)); T(d, w / 2, 56, title, 42 if len(title) > 4 else 54, tuple(int(c * .7) for c in col))
        if kind == 'can':
            d.rectangle((14, 112, w - 14, 400), fill=(218, 228, 230))
            for r in range(3):
                y = 120 + r * 93; d.rectangle((18, y + 64, w - 18, y + 80), fill=(120, 124, 128))
                for i in range(8): x = 24 + i * (w - 48) / 8; c = [(140, 34, 28), (38, 76, 128), (58, 38, 26), (196, 156, 60), (44, 100, 66), (196, 196, 196), (92, 46, 84)][(i * 3 + r * 2) % 7]; d.rounded_rectangle((x + 4, y + 8, x + 23, y + 62), 4, fill=c); d.rectangle((x + 6, y + 28, x + 21, y + 40), fill=(206, 204, 196)); d.rectangle((x + 6, y + 68, x + 21, y + 77), fill=(150, 52, 46) if r else (56, 84, 140))
        else:
            d.rectangle((24, 116, w - 24, 300), fill=(206, 188, 150)); d.ellipse((50, 168, w - 50, 288), fill=(74, 26, 20)); d.ellipse((62, 170, w - 62, 250), fill=(176, 126, 64) if kind == 'udon' else (150, 96, 46)); [d.arc((72 + i * 9, 184, 128 + i * 9, 240), 20, 200, fill=(214, 200, 168), width=4) for i in range(9 if kind == 'udon' else 0)]; T(d, w / 2, 340, {'udon': '300円', 'burger': '250円'}[kind], 44, (226, 214, 180))
        d.rectangle((24, h - 96, w - 24, h - 30), fill=(22, 22, 25)); d.rectangle((w - 66, h - 166, w - 26, h - 112), fill=(150, 152, 154)); d.rectangle((w - 60, h - 160, w - 32, h - 150), fill=(20, 20, 22)); return age(im, .8)
    return AT.add(280, 540, f)
U_v = [vend((128, 38, 30), 'うどん・そば', 'udon'), vend((42, 74, 122), 'つめた〜い', 'can'), vend((136, 44, 32), 'あったか〜い', 'can'), vend((168, 106, 40), 'ハンバーガー', 'burger'), vend((188, 186, 178), 'コーヒー', 'can')]
def main_sign(d, w, h, im):
    d.rectangle((0, 0, w, h), fill=(222, 212, 186)); d.rectangle((0, h - 34, w, h), fill=(150, 34, 26)); d.rectangle((0, h - 44, w, h - 39), fill=(150, 34, 26)); T(d, w * .335, h * .43, 'ドライブイン', 138, (150, 32, 24)); T(d, w * .795, h * .43, 'ふもと', 164, (28, 38, 78)); return age(im, 1.15, [(x, y) for x in range(24, w, 253) for y in (10, h - 52)], 8)
U_main = AT.add(1500, 230, main_sign)
def arrow(d, w, h, im): d.rectangle((0, 0, w, h), fill=(206, 196, 168)); d.polygon([(14, h * .28), (w * .62, h * .28), (w * .62, 10), (w - 10, h / 2), (w * .62, h - 10), (w * .62, h * .72), (14, h * .72)], fill=(168, 48, 34)); T(d, w * .36, h * .5, '営業中', 68, (236, 228, 208)); return age(im, 1.1, [(10, 8), (w - 10, 8)])
U_arrow = AT.add(420, 190, arrow)
def side(d, w, h, im):
    for y in range(h): c = y / h; d.line((0, y, w, y), fill=(int(34 + 150 * c), int(48 + 78 * c), int(88 - 10 * c)))
    d.ellipse((w * .62, h * .30, w * .80, h * .30 + w * .18), fill=(222, 206, 170)); d.polygon([(w * .28, h), (w * .56, h * .24), (w * .90, h)], fill=(58, 64, 92)); d.polygon([(w * .475, h * .47), (w * .56, h * .24), (w * .655, h * .44), (w * .60, h * .41), (w * .55, h * .50), (w * .51, h * .42)], fill=(206, 210, 214))
    for i in range(7): d.arc((i * w / 6 - 90, h * .80, i * w / 6 + 90, h * 1.3), 180, 360, fill=(204, 212, 220), width=7)
    T(d, w * .24, h * .40, '夜明便', 140, (228, 216, 184), stroke_width=6, stroke_fill=(110, 28, 22)); return age(im, 1., [(i * 137 + 20, 8) for i in range(8)], 8)
U_side = AT.add(1100, 380, side)
U_road = AT.add(420, 260, lambda d, w, h, im: (d.rounded_rectangle((0, 0, w - 1, h - 1), 18, fill=(20, 62, 126), outline=(214, 220, 224), width=7), T(d, w / 2, 90, '横丁方面', 66, (220, 226, 230)), T(d, w / 2, 186, '24 km', 70, (220, 226, 230)), age(im, .7))[-1])
U_menu = AT.add(980, 90, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(214, 204, 176)), [T(d, 98 + i * 196, h / 2, t, 46, (120, 36, 26)) for i, t in enumerate(('うどん', 'カレー', '焼肉定食', 'ラーメン', 'もつ煮'))], age(im, .7, [(8, 6), (970, 6)]))[-1])
U_vsign = AT.add(560, 84, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(206, 172, 70)), T(d, w / 2, h / 2, '自動販売機コーナー', 52, (36, 40, 70)), age(im, .7, [(10, 6), (550, 6)]))[-1])
U_front = AT.add(330, 66, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(112, 26, 20)), T(d, w / 2, h / 2, '麓 運 送', 48, (222, 206, 160)), age(im, .7))[-1])
U_noren = AT.add(700, 150, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(34, 40, 78)), [T(d, w * (i + .5) / 4, h * .52, t, 88, (214, 208, 192)) for i, t in enumerate('お食事処')], [d.rectangle((w * i / 4 - 2, 26, w * i / 4 + 2, h), fill=(10, 11, 20)) for i in (1, 2, 3)], [d.rectangle((x, 0, x + ng.integers(4, 16), h), fill=None, outline=None) for x in ()], age(im, .8))[-1])
def paper(lines, bg, fg, s, w=150, h=210):
    return AT.add(w, h, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=bg), [T(d, w / 2, h * (i + .6) / (len(lines) + .2), t, s, fg) for i, t in enumerate(lines)], age(im, 1.))[-1])
U_p = [paper(('冬の', 'もつ煮', '定食'), (218, 208, 180), (140, 36, 26), 44), paper(('手打ち', 'うどん'), (196, 176, 130), (40, 36, 34), 42), paper(('営業中',), (150, 40, 30), (228, 218, 196), 46, 150, 90), paper(('お手洗い',), (206, 206, 200), (40, 50, 90), 34, 150, 60), paper(('チェーン', 'あります'), (212, 196, 110), (40, 38, 36), 32, 150, 100), paper(('大盛', '無料'), (206, 170, 70), (120, 30, 22), 60)]
U_num = AT.add(120, 60, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=(204, 204, 196)), T(d, w / 2, h / 2, '58-14', 34, (30, 78, 48)), age(im, .7))[-1])
AT.im.save(W + '/sign.png'); AM = artmat(W + '/sign.png', name='sign'); AL = artmat(W + '/sign.png', em=1.25, name='signl'); AV = artmat(W + '/sign.png', em=.75, name='signv')
pn = lambda uv, x, y, z, w, h, m=AM, **k: panel(uv, x, y, z, w, h, m, **k)

# ---------- 食堂 ----------
X0, X1, Y0, Y1 = -17, 8, 27, 38; H = 3.35
box(-4.5, 32.3, -.2, 25.8, 12.2, .36, 'conc', .03); box(-4.5, Y1, 0, 25, .25, H, 'inw'); box(X0, 32.5, 0, .25, 11, H, 'wall'); box(X1, 32.5, 0, .25, 11, H, 'wall'); box(-4.5, 32.5, .165, 24.6, 10.6, .02, 'floor', 0); box(-4.5, 32.5, H - .28, 24.6, 10.6, .04, 'inw', 0)
# 腰の下見板と、窓の上の壁（板を 1 枚ずつ重ねる）
for a, b in ((X0, -6.15), (-2.85, X1)):
    for i in range(5): box((a + b) / 2, Y0 - .03, .12 + i * .15, b - a, .10, .165, 'board', .006, rx=-.10)
    n = int((b - a) / 2.1); q = (b - a) / n
    for i in range(n + 1): box(a + q * i, Y0, .85, .09, .12, 1.75, 'frame', .006)
    for i in range(n):
        x = a + q * (i + .5); box(x, Y0 + .02, .87, q, .04, .045, 'frame', 0); box(x, Y0 + .02, 2.52, q, .05, .05, 'frame', 0); box(x, Y0 + .03, .87, .035, .035, 1.68, 'frame', 0)
        if i % 3 != 1: box(x - q * .26, Y0 + .16, 2.02, q * .46, .02, .52, 'curt', 0); box(x + q * .26, Y0 + .16, 2.0, q * .46, .02, .54, 'curt', 0)
    box((a + b) / 2, Y0 - .10, .80, b - a + .1, .22, .05, 'trim', .008); box((a + b) / 2, Y0 - .12, .85, b - a, .16, .05, 'snow', .024, seg=2)
box(-4.5, Y0, 2.58, 25, .20, .80, 'wall', .01); [box(X0 + .1 + i * 1.55, Y0 - .105, 2.6, .04, .02, .76, 'trim', 0) for i in range(17)]
for i, (x, z, w, h) in enumerate(((-8.3, 1.15, .42, .59), (-1.75, 1.2, .42, .59), (-9.9, 1.0, .0, .0), (4.2, 1.05, .45, .30), (-12.6, 1.1, .44, .44))):
    if w: pn(U_p[(0, 1, 0, 4, 5)[i]], x, Y0 - .012, z, w, h)
# 入口：風除けの小部屋・引き戸・のれん
for q in (-1, 1): box(-4.5 + q * 1.62, Y0 - .62, .16, .08, 1.3, 2.42, 'frame', .006); box(-4.5 + q * 1.62, Y0 - .62, .9, .03, 1.1, 1.55, 'glassd', 0)
box(-4.5, Y0 - 1.25, 2.38, 3.3, .10, .22, 'frame', .006); box(-4.5, Y0 - .62, 2.60, 3.6, 1.7, .10, 'roof', .01); box(-4.5, Y0 - .62, 2.69, 3.5, 1.6, .22, 'snow', .10, seg=3); icicles(-6.2, -2.8, Y0 - 1.44, 2.62, 26)
for q in (-1, 1): x = -4.5 + q * .74; [box(x + s * .70, Y0 + .02 * q, .19, .07, .05, 2.15, 'frame', .004) for s in (-1, 1)]; [box(x, Y0 + .02 * q, z, 1.45, .05, s, 'frame', .004) for z, s in ((.19, .22), (1.1, .06), (2.28, .07))]
pn(U_noren, -4.5, Y0 - 1.32, 1.86, 2.9, .56); cyl((-6.05, Y0 - 1.31, 2.42), (-2.95, Y0 - 1.31, 2.42), .016, 'wood', 8); pn(U_p[2], -5.35, Y0 - .02, 1.45, .40, .24); box(-4.5, Y0 - .9, .165, 2.0, 1.0, .02, 'dark', .005)
# 店の中：カウンター・椅子・卓・短冊の品書き・冷蔵庫・ストーブ
box(-6, Y1 - 2.4, .17, 15, .6, 1.0, 'wood', .02); box(-6, Y1 - 2.45, 1.17, 15.2, .75, .05, 'trim', .01); [box(-6, Y1 - .35, z, 14, .30, .04, 'wood', 0) for z in (1.5, 1.95)]
for i in range(60): x = -12.8 + R.random() * 13.6; z = R.choice((1.54, 1.99)); cyl((x, Y1 - .36, z), (x, Y1 - .36, z + .10 + R.random() * .18), .045, R.choice(['green', 'wood', 'white', 'red', 'dark', 'cream']), 7)
for i in range(22): box(-13 + i * .62, Y1 - .15, 2.42, .16, .01, .52, 'white' if i % 4 else 'cream', 0)
for i in range(9): x = -13 + i * 1.6; cyl((x, Y1 - 3.3, .17), (x, Y1 - 3.3, .76), .035, 'chrome', 8); cyl((x, Y1 - 3.3, .76), (x, Y1 - 3.3, .84), .17, 'seat', 14)
for x in (-15.4, -12.7, -9.9, -7.6, -.9, 1.6, 4.1, 6.6):
    for y in (28.6, 31.4):
        r = R.uniform(-.06, .06); box(x, y, .86, 1.25, .78, .04, 'wood', .012, rz=r); [cyl((x + a * .5, y + b * .3, .17), (x + a * .5, y + b * .3, .86), .02, 'dark', 6) for a in (-1, 1) for b in (-1, 1)]; cyl((x + .4, y + .1, .9), (x + .4, y + .1, 1.03), .025, 'red', 8); box(x + .25, y + .12, .9, .12, .07, .10, 'white', .01); box(x - .1, y + .2, .9, .2, .12, .02, 'card', 0)
        for q in (-1, 1): box(x + q * .85, y, .56, .38, .40, .05, 'seat', .02, rz=r); box(x + q * 1.02, y, .60, .05, .38, .42, 'seat', .02, rz=r); [cyl((x + q * .85 + a * .16, y + b * .16, .17), (x + q * .85 + a * .16, y + b * .16, .56), .012, 'steel', 5) for a in (-1, 1) for b in (-1, 1)]
box(6.9, Y1 - .7, .17, .8, .7, 1.9, 'white', .02); box(-2.6, 32.4, .17, .55, .5, .6, 'dark', .03); cyl((-2.6, 32.4, .77), (-2.6, 32.4, 3.0), .06, 'steel', 10)
for x in range(-15, 8, 3):
    for y in (29.8, 33.5): cyl((x, y, 2.5), (x, y, 3.1), .008, 'dark', 5); cyl((x, y, 2.34), (x, y, 2.52), .20, 'green', 16, .05); cyl((x, y, 2.33), (x, y, 2.37), .055, 'lamp', 10)
# 屋根：鼻かくし・といと縦どい・雪・つらら
box(-4.5, 32.2, H, 26.4, 13.4, .10, 'roof', .01); box(-4.5, Y0 - 1.25 + .74, H - .06, 26.5, .06, .30, 'roof', .01); box(-4.5, 32.6, H + .08, 26.2, 12.7, .36, 'snow', .16, seg=3)
cyl((-17.8, Y0 - .62, H - .06), (8.8, Y0 - .62, H - .06), .055, 'galv', 10)
for x in (-17.2, 8.15): pipe([(x, Y0 - .62, H - .08), (x, Y0 - .14, H - .4), (x, Y0 - .14, .1)], .038, 'galv', 8)
for i in range(120): bx = -17.7 + i * .222; drift(bx, Y0 - .58, .30, .16, R.uniform(.05, .16), i) if i % 3 == 0 else None
[o.data.transform(Matrix.Translation((0, 0, H + .32))) for o in parts[-40:]]
icicles(-17.6, -6.4, Y0 - .66, H - .10, 60); icicles(-2.6, 8.6, Y0 - .66, H - .10, 60)
# 屋根の看板：鉄骨の足場と、板をつないだ面。下から蛍光灯で照らす
SW, SZ, SH = 14.4, H + .75, 2.2; sy = Y0 + 1.5
for i in range(8): x = -4.5 - SW / 2 + .5 + i * (SW - 1) / 7; cyl((x, sy + .1, H), (x, sy + .1, SZ + SH), .035, 'rust', 6); cyl((x, sy + 1.7, H + .1), (x, sy + .1, SZ + SH * .8), .028, 'rust', 6)
for z in (SZ + .2, SZ + SH - .25): cyl((-4.5 - SW / 2, sy + .12, z), (-4.5 + SW / 2, sy + .12, z), .03, 'rust', 6)
box(-4.5, sy, SZ, SW + .08, .07, SH, 'galv', .006); pn(U_main, -4.5, sy - .045, SZ + .02, SW, SH - .04); box(-4.5, sy + .02, SZ + SH, SW + .1, .24, .13, 'snow', .06, seg=2)
for i in range(6): x = -4.5 - SW / 2 + 1.2 + i * 2.4; pipe([(x, sy, SZ - .05), (x, sy - .75, SZ - .02)], .014, 'galv', 5); box(x, sy - .78, SZ - .06, 1.25, .10, .05, 'white', .01, rx=.6); (box(x, sy - .745, SZ - .01, 1.15, .035, .025, 'tube', 0) if i != 4 else None)
pn(U_menu, 2.75, Y0 - .115, 2.68, 5.6, .52)
# 屋根の上と横：煙突・ダクト・室外機・ガスボンベ・水槽
cyl((5.2, 35, H), (5.2, 35, H + 1.7), .17, 'galv', 14); cyl((5.2, 35, H + 1.78), (5.2, 35, H + 1.95), .26, 'galv', 14, .06); [cyl((5.2 + math.cos(a) * .16, 35 + math.sin(a) * .16, H + 1.68), (5.2 + math.cos(a) * .2, 35 + math.sin(a) * .2, H + 1.8), .01, 'galv', 4) for a in (0, 2.1, 4.2)]; box(-13, 35, H + .35, 1.1, .5, .75, 'cream', .02); cyl((-10, 36, H), (-10, 36, H + 1.3), .12, 'rust', 10)
for i, x in enumerate((8.5, 8.5)): y = 29.4 + i * 1.3; box(x, y, .12, .32, .85, .62, 'cream', .015); cyl((x + .165, y - .12, .43), (x + .175, y - .12, .43), .24, 'dark', 18); box(x, y, .74, .34, .87, .10, 'snow', .045, seg=2)
for i in range(3): cyl((8.55, 32.4 + i * .42, .12), (8.55, 32.4 + i * .42, 1.25), .17, 'silver', 14, smooth=True); cyl((8.55, 32.4 + i * .42, 1.25), (8.55, 32.4 + i * .42, 1.42), .15, 'silver', 14, .05, smooth=True)
# 軒先の小物：ビールの箱・灰皿・傘立て・長椅子・雪かき・のぼり・縦看板・自転車・薪
for i, (x, z, c) in enumerate(((-15.9, .16, 'yel'), (-15.9, .47, 'yel'), (-15.4, .16, 'red'), (-15.42, .47, 'yel'), (-14.9, .16, 'blue'))): box(x, 26.55, z, .44, .36, .30, c, .012, rz=R.uniform(-.06, .06)); box(x, 26.55, z + .31, .36, .28, .015, 'snow', .005) if i in (1, 3, 4) else None
cyl((-7.0, 26.2, .16), (-7.0, 26.2, .80), .11, 'silver', 14, smooth=True); box(-2.2, 26.45, .16, .5, .28, .55, 'steel', .01); [cyl((-2.35 + i * .1, 26.45, .3), (-2.33 + i * .11, 26.43, 1.05), .014, ('dark', 'navy', 'white', 'red')[i], 6) for i in range(4)]
box(1.2, 26.35, .55, 1.7, .36, .045, 'wood', .01); [box(1.2 + q * .7, 26.35, .16, .06, .32, .39, 'steel', .005) for q in (-1, 1)]; box(1.5, 26.35, .595, .9, .32, .06, 'snow', .028, seg=2)
cyl((-10.6, 26.55, .16), (-10.75, 26.86, 1.55), .016, 'wood', 6); box(-10.58, 26.50, .10, .42, .05, .42, 'red', .015, rx=-.25); cyl((-11.2, 26.55, .16), (-11.25, 26.86, 1.5), .014, 'wood', 6); box(-11.18, 26.5, .12, .36, .03, .30, 'galv', .01, rx=-.2)
for i in range(34): r = i // 9; cyl((5.2 + (i % 9) * .15 + r * .07, 26.78, .22 + r * .13), (5.2 + (i % 9) * .15 + r * .07, 26.32, .22 + r * .13), .062, 'wood', 7)
box(3.4, 25.6, .02, .62, .5, .05, 'dark', .01); box(3.4, 25.6, .07, .58, .06, 1.55, 'frame', .01, rx=-.08); pn(U_p[0], 3.4, 25.56, .28, .50, 1.1)
for x, l in ((-7.9, .05), (-1.1, -.09)): cyl((x, Y0 - 2.4, 0), (x + l, Y0 - 2.4, 2.5), .014, 'galv', 6); cyl((x + l, Y0 - 2.4, 2.45), (x + l + .5, Y0 - 2.4, 2.43), .009, 'galv', 5); pn(U_kan, x + l + .26, Y0 - 2.38, .62, .46, 1.75, rz=.12); cyl((x, Y0 - 2.4, 0), (x, Y0 - 2.4, .12), .2, 'conc', 12)
# ---------- 自販機コーナー ----------
box(13.6, 31, -.1, 9.6, 6.4, .24, 'conc', .02); box(13.6, 33.6, 0, 9.4, .14, 2.75, 'wall', .01); box(18.3, 31.2, 0, .14, 5, 2.75, 'wall', .01); box(13.6, 30.6, 2.75, 10, 6.8, .08, 'galv', .01); box(13.6, 30.7, 2.81, 9.8, 6.6, .32, 'snow', .14, seg=3); [box(9.2 + i * .98, 30.6, 2.70, .05, 6.6, .05, 'rust', 0) for i in range(10)]
for i in range(40): box(8.75 + i * .25, 27.21, 2.72, .06, .04, .12, 'galv', 0)
for x in (9.2, 13.6, 18.1): cyl((x, 27.6, 0), (x, 27.6, 2.75), .045, 'rust', 8); box(x, 27.6, .1, .22, .22, .02, 'rust', 0)
box(13.6, 27.25, 2.30, 5.1, .06, .48, 'galv', .006); pn(U_vsign, 13.6, 27.21, 2.32, 5.0, .44); icicles(8.8, 18.4, 27.18, 2.74, 46)
for i in range(5): x = 10.0 + i * 1.62; box(x, 32.95, .14, 1.22, .82, 1.92, ['red', 'navy', 'red', 'wood', 'white'][i], .025, seg=2); pn(U_v[i], x, 32.53, .24, 1.12, 1.76, AV); box(x, 32.9, 2.06, 1.1, .7, .03, 'dark', 0)
for x in (11.5, 15.8): box(x, 30.6, 2.62, 1.3, .12, .05, 'white', .01); box(x, 30.6, 2.60, 1.2, .04, .03, 'tube', 0)
box(11, 29.6, .52, 1.8, .36, .04, 'wood', .01); [box(11 + q * .7, 29.6, .14, .05, .3, .38, 'steel', .004) for q in (-1, 1)]; box(15.5, 29.4, .78, 1.3, .7, .04, 'cream', .01); [cyl((15.5 + a * .55, 29.4 + b * .28, .14), (15.5 + a * .55, 29.4 + b * .28, .78), .018, 'steel', 6) for a in (-1, 1) for b in (-1, 1)]; [cyl((17.7, 28.9 + i * .5, .14), (17.7, 28.9 + i * .5, .82), .19, ('silver', 'blue')[i], 14) for i in range(2)]; box(9.3, 33, .14, .5, .5, .9, 'card', .01)
# ---------- 高い看板 ----------
px, py = 21.5, 24
for q in (-1, 1): cyl((px + q * .75, py, 0), (px + q * .75, py, 11.6), .10, 'pole', 12)
for z in (2.2, 4.0): cyl((px - .75, py, z), (px + .75, py, z), .04, 'pole', 6)
box(px, py, 0, 2.2, .9, .35, 'conc', .03); box(px, py, 6.2, 3.0, .34, 5.4, 'galv', .02); pn(U_pole, px, py - .18, 6.25, 2.9, 5.3, AL); pn(U_pole, px, py + .18, 6.25, 2.9, 5.3, AL, rz=PI); box(px, py, 11.58, 3.05, .42, .20, 'snow', .09, seg=2); box(px, py, 4.75, 2.9, .22, 1.2, 'galv', .02); pn(U_arrow, px, py - .12, 4.8, 2.75, 1.1); drift(px, py, 2.2, 1.5, .45, 3)

# ---------- 車：横から見た形を押し出し、上をしぼって丸める ----------
cars = []
def shell(P, prof, w, m, belt, tuck=.10, bev=.05, seg=3, grp=cars):
    """prof＝(y, z) の輪郭。belt より上は内へ倒す"""
    bm = bmesh.new(); vs = [[bm.verts.new((s * (w / 2 - (tuck * max(0, z - belt) / .7)), y, z)) for y, z in prof] for s in (-1, 1)]; n = len(prof); bm.faces.new(vs[0][::-1]); bm.faces.new(vs[1]); [bm.faces.new((vs[0][i], vs[0][(i + 1) % n], vs[1][(i + 1) % n], vs[1][i])) for i in range(n)]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True); bm.transform(P); return put(bm, m, grp, smooth=True)
def pane(P, w, belt, ps, tuck=.10, off=.008, m='glassd'):
    """横の窓"""
    for s in (-1, 1):
        bm = bmesh.new(); v = [bm.verts.new((s * (w / 2 - tuck * max(0, z - belt) / .7 + off), y, z)) for y, z in ps]; bm.faces.new(v if s > 0 else v[::-1]); bm.transform(P); put(bm, m, cars)
def wheel(P, x, y, r, w, s):
    cyl((x - w / 2, y, r), (x + w / 2, y, r), r, 'tire', 22, P=P, grp=cars, smooth=True); f = x + s * w / 2; cyl((f - s * .02, y, r), (f + s * .006, y, r), r * .62, 'silver', 18, P=P, grp=cars); cyl((f, y, r), (f + s * .02, y, r), r * .22, 'steel', 10, P=P, grp=cars); [cyl((f, y + math.cos(a) * r * .42, r + math.sin(a) * r * .42), (f + s * .010, y + math.cos(a) * r * .42, r + math.sin(a) * r * .42), r * .09, 'dark', 6, P=P, grp=cars) for a in np.arange(6) * PI / 3]
def arch(P, x, y, r, s): cyl((x - s * .10, y, r * .98), (x + s * .012, y, r * .98), r * 1.20, 'dark', 22, P=P, grp=cars)
def kei(x, y, rz, c, van=False, snow=.10):
    """軽トラ・軽のワゴン（前は -Y）"""
    P = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z'); b = lambda *a, **k: box(*a, P=P, grp=cars, **k); w = 1.46; B = .98
    if van:
        shell(P, [(-1.64, .30), (-1.66, .72), (-1.58, .98), (-1.16, 1.66), (-1.0, 1.75), (1.50, 1.76), (1.63, 1.62), (1.66, .95), (1.65, .30)], w, c, B); pane(P, w, B, [(-1.30, 1.02), (-.98, 1.56), (-.42, 1.58), (-.42, 1.02)]); pane(P, w, B, [(-.34, 1.02), (-.34, 1.58), (.62, 1.58), (.62, 1.02)]); pane(P, w, B, [(.70, 1.02), (.70, 1.58), (1.44, 1.57), (1.52, 1.02)]); b(0, 1.655, 1.05, 1.16, .02, .50, 'glassd', .01, rx=.03); b(0, .2, 1.74, 1.26, 2.5, snow + .02, 'snow', .05, seg=3)
        for q in (-1, 1): b(q * .735, .66, .42, .008, .012, 1.12, 'dark', 0); b(q * .735, -.38, .42, .008, .012, 1.12, 'dark', 0); b(q * .738, -.30, .86, .014, .13, .03, 'dark', 0)
    else:
        shell(P, [(-1.64, .30), (-1.66, .72), (-1.58, .98), (-1.16, 1.66), (-1.0, 1.75), (-.36, 1.75), (-.30, 1.60), (-.28, .40), (-.28, .30)], w, c, B); pane(P, w, B, [(-1.30, 1.02), (-.98, 1.56), (-.46, 1.58), (-.42, 1.02)]); b(0, -.275, 1.15, 1.0, .02, .40, 'glassd', .01); b(0, .70, .50, 1.40, 1.90, .10, 'dark', .01); b(0, .70, .62, 1.44, 1.92, .05, c, .01)
        for q in (-1, 1): b(q * .71, .70, .64, .035, 1.92, .29, c, .008); [b(q * .732, -.1 + i * .54, .64, .012, .03, .27, 'dark', 0) for i in range(4)]; b(q * .735, -.40, .42, .008, .012, 1.12, 'dark', 0)
        b(0, 1.65, .64, 1.42, .035, .29, c, .008); b(0, .70, .66, 1.36, 1.84, .24, 'snow', .10, seg=3); b(0, -.72, 1.74, 1.22, .62, snow, 'snow', .045, seg=3)
    P2 = P @ Matrix.Translation((0, -1.385, 1.305)) @ Matrix.Rotation(-.555, 4, 'X'); box(0, 0, 0, 1.16, .02, .70, 'glassd', .01, base=False, P=P2, grp=cars); [cyl((q, -.02, -.33), (q + .30, -.02, -.02), .007, 'dark', 5, P=P2, grp=cars) for q in (-.42, .10)]
    b(0, -1.68, .32, 1.42, .10, .20, 'dark', .03, seg=2); b(0, -1.668, .56, .62, .02, .12, 'dark', .005); b(0, 1.68, .32, 1.42, .08, .16, 'dark', .02); panel(U_num, 0, -1.735, .37, .30, .13, AM, P=P)
    for q in (-1, 1):
        b(q * .54, -1.665, .58, .26, .04, .19, 'chrome', .02, seg=2); b(q * .54, -1.688, .60, .20, .02, .14, 'glassd', .01); b(q * .55, -1.68, .50, .20, .02, .05, 'yel', .004); b(q * .60, 1.66, .55, .16, .03, .24, 'red', .008); b(q * .83, -1.30, 1.14, .13, .06, .19, 'dark', .02); cyl((q * .70, -1.34, 1.08), (q * .82, -1.30, 1.18), .011, 'dark', 5, P=P, grp=cars)
        for yy in (-1.06, 1.02): arch(P, q * .725, yy, .27, q); wheel(P, q * .66, yy, .27, .16, q)
def truck(x, y, rz, cab, deco=False, L=7.0):
    """大型の箱トラック（前は -Y）"""
    P = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z'); b = lambda *a, **k: box(*a, P=P, grp=cars, **k); w = 2.36; B = 1.72; f = -4.1
    shell(P, [(f, .62), (f - .03, 1.55), (f + .05, 1.72), (f + .26, 2.72), (f + .42, 2.86), (f + 1.75, 2.88), (f + 1.85, 2.72), (f + 1.86, .62)], w, cab, B, .07, .07); pane(P, w, B, [(f + .24, 1.80), (f + .42, 2.55), (f + 1.12, 2.57), (f + 1.12, 1.62), (f + .60, 1.62)], .07); P2 = P @ Matrix.Translation((0, f + .135, 2.20)) @ Matrix.Rotation(-.205, 4, 'X'); box(0, 0, 0, 2.02, .02, .78, 'glassd', .01, base=False, P=P2, grp=cars); [cyl((q, -.02, -.36), (q + .5, -.02, -.05), .010, 'dark', 5, P=P2, grp=cars) for q in (-.85, -.25, .30)]
    b(0, f - .035, 1.02, 1.5, .03, .46, 'dark', .01); [b(0, f - .06, 1.05 + i * .10, 1.46, .025, .035, 'chrome', .005) for i in range(5)]; b(0, f - .10, .42, 2.40, .24, .34, 'chrome' if deco else 'silver', .05, seg=2); b(0, f + .75, 2.86, 2.1, 1.0, .12, 'snow', .05, seg=3); panel(U_front, 0, f + .02, 2.90, 1.6, .26, AL, P=P); b(0, f + .10, 2.88, 1.7, .10, .30, cab, .02); panel(U_num, 0, f - .235, .50, .40, .18, AM, P=P)
    for q in (-1, 1):
        b(q * .94, f - .05, .98, .34, .05, .24, 'chrome', .02, seg=2); b(q * .94, f - .078, 1.01, .28, .02, .18, 'head' if deco else 'glassd', .01); b(q * 1.18, f + .02, 1.02, .05, .16, .14, 'yel', .01); b(q * 1.185, f + 1.16, .70, .012, .015, 1.9, 'dark', 0); b(q * 1.19, f + 1.05, 1.42, .025, .16, .04, 'dark', .005); pipe([(q * 1.12, f + .10, 2.5), (q * 1.42, f - .06, 2.45), (q * 1.42, f - .06, 1.75), (q * 1.14, f + .04, 1.70)], .014, 'dark', 5, P=P, grp=cars); b(q * 1.42, f - .02, 1.80, .20, .05, .46, 'dark', .02)
        arch(P, q * 1.17, f + 1.0, .47, q); wheel(P, q * 1.06, f + 1.0, .47, .28, q)
        for yy in (2.0, 3.1): wheel(P, q * .98, yy, .47, .44, q); b(q * .98, yy, .98, .5, 1.02, .02, 'dark', .005)
        b(q * .9, 3.75, .32, .5, .02, .5, 'tire', 0); b(q * 1.08, .15, .52, .04, 2.6, .05, 'steel', .01); b(q * 1.08, .15, .74, .04, 2.6, .05, 'steel', .01); b(q * .85, -.9, .55, .55, .95, .42, 'silver', .06, seg=3)
        for i in range(6): b(q * 1.225, -1.95 + i * 1.12, .93, .03, .09, .06, 'mark', .005)
    b(0, .4, .70, .8, L + .8, .20, 'dark', .01); C = -2.15 + L / 2; b(0, C, .98, 2.40, L, 2.45, 'white' if not deco else 'silver', .02); [b(q * 1.21, -2.15 + (i + .5) * L / 9, 1.10, .02, .05, 2.2, 'silver', .004) for q in (-1, 1) for i in range(9) if not deco]; [b(q * 1.205, C, z, .04, L + .02, .10, 'silver', .008) for q in (-1, 1) for z in (.96, 3.36)]; b(0, C, 3.42, 2.32, L - .1, .17, 'snow', .08, seg=3); b(0, C - L / 2 - .02, 3.0, 1.0, .10, .35, 'cream', .02)
    if deco: [panel(U_side, q * 1.215, C, 1.10, L - .12, 2.22, AM, rz=PI / 2 * q, P=P) for q in (-1, 1)]
truck(-29, 21, .30, 'navy', True); truck(-24.4, 23, .30, 'green'); truck(29.5, 26, -.42, 'red', True)
kei(-13.5, 22.2, .05, 'white'); kei(-9.8, 22.5, -.04, 'silver', True); kei(5.6, 22.3, .06, 'cream', True); kei(9.4, 22.0, -.03, 'white', True, .16)
# ---------- 線・車止め・雪の山・国道 ----------
for i in range(9): x = -15.6 + i * 3.55 + (3.0 if i > 4 else 0); box(x, 22.2, .010, .11, 4.6, .004, 'line', 0); box(x + 1.75, 24.6, 0, 1.5, .16, .12, 'conc', .02) if i not in (4,) else None
for i in range(4): box(-32.2 + i * 4.6, 22, .010, .13, 10.5, .004, 'line', 0, rz=.30)
for (x, y, sx, sy, h) in [(-34, 8, 5, 8, 2.0), (-22, 3, 8, 3, 1.2), (33, 11, 5.5, 7, 2.3), (22, 4, 7, 3.2, 1.4), (-20.6, 31, 2.4, 4.2, 1.7), (20.8, 33, 2.1, 3.6, 1.6), (12, 1.6, 6, 2.2, .7), (-35, 32, 3.6, 7, 1.8), (36, 36, 3.6, 7, 1.7), (-2, .8, 6, 1.8, .45)]: drift(x, y, sx, sy, h, x + y)
for i in range(46):   # 除雪で寄せた、よごれた雪のかたまり
    x, y = R.choice([(-22, 5.2), (22, 6.6), (-33, 14), (32, 17), (12, 3.2)]); x += R.gauss(0, 3.2); y += R.gauss(0, .7); s = R.uniform(.10, .34); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=s)
    for v in bm.verts: v.co *= 1 + .5 * noise.noise(v.co * 5 + Vector((i, 0, 0)))
    bm.transform(Matrix.Translation((x, y, s * .35))); put(bm, R.choice(['slush', 'snow']))
box(0, 52, -.02, 150, 8.4, .04, 'dark', 0); drift(-40, 47.2, 34, 1.3, .9, 1); drift(38, 47.2, 36, 1.3, .85, 2); drift(-30, 57.4, 46, 1.6, 1.1, 3); drift(34, 57.4, 42, 1.6, 1.1, 4); [box(-72 + i * 7, 52, .022, 3.6, .15, .004, 'line', 0) for i in range(22)]
for i in range(38): x = -74 + i * 4; cyl((x, 56, 0), (x, 56, .8), .06, 'white', 7)
for z in (.55, .72): box(0, 55.93, z, 148, .05, .12, 'white', .02)
for i in range(6):
    x = -62 + i * 25; cyl((x, 46.4, 0), (x, 46.4, 9), .16, 'conc', 9, .11); box(x, 46.4, 8.1, 2.2, .10, .10, 'steel', 0); box(x, 46.4, 7.3, 1.6, .08, .08, 'steel', 0); cyl((x + .35, 46.4, 6.2), (x + .35, 46.4, 7.0), .2, 'steel', 12); [cyl((x + q, 46.4, 8.2), (x + q, 46.4, 8.36), .045, 'white', 6) for q in (-.95, 0, .95)]; cyl((x, 46.4, 6.0), (x, 48.0, 6.4), .04, 'steel', 6); box(x, 48.1, 6.34, .3, .6, .10, 'tube', .02)
    if i < 5:
        for q, z in ((-1, 8.36), (0, 8.36), (1, 8.36), (.7, 7.35)):
            p = [(x + 25 * t / 8, 46.4, z + q * .02 - 3.0 * (t / 8) * (1 - t / 8)) for t in range(9)]; pipe(p, .018, 'dark', 3)
cyl((-26, 45.6, 0), (-26, 45.6, 4.6), .07, 'steel', 8); pn(U_road, -26, 45.5, 2.9, 2.9, 1.8); pipe([(-37, 46.4, 7.35), (-17.2, 38, 3.6)], .012, 'dark', 3)

# ---------- まとめる ----------
house = join(parts, 'house'); car = join(cars, 'cars'); sign = join(signs, 'sign'); sign.data.uv_layers[0].name = 'UV'
for m in (AM, AL, AV): [setattr(n, 'uv_map', 'UV') for n in m.node_tree.nodes if n.type == 'UVMAP']
me = bpy.data.meshes.new('lot'); g = 24; vs = [(-40 + 80 * i / g, -4 + 52 * j / g, .006) for j in range(g + 1) for i in range(g + 1)]; fs = [(j * (g + 1) + i, j * (g + 1) + i + 1, (j + 1) * (g + 1) + i + 1, (j + 1) * (g + 1) + i) for j in range(g) for i in range(g)]; me.from_pydata(vs, [], fs); l = me.uv_layers.new(name='UV')
for p in me.polygons:
    for k in p.loop_indices: v = me.vertices[me.loops[k].vertex_index].co; l.data[k].uv = ((v.x + 40) / 80, (v.y + 4) / 52)
lot = bpy.data.objects.new('lot', me); sc.collection.objects.link(lot)
# 地面：ひびと継ぎはぎのある、ぬれたアスファルト。踏まれてにごった雪（シャーベット）と、わだち、残った雪
gm = bpy.data.materials.new('lotm'); gm.use_nodes = True; nt = gm.node_tree; N = nt.nodes; K = nt.links; bs = N['Principled BSDF']
def nd(t, **k):
    n = N.new(t); [setattr(n, a, v) for a, v in k.items()]; return n
geo = nd('ShaderNodeNewGeometry'); sep = nd('ShaderNodeSeparateXYZ'); K.new(geo.outputs['Position'], sep.inputs[0])
def noi(s, d=6, st=(1, 1, 1), rot=0., t='ShaderNodeTexNoise', out='Fac', off=0.):
    m = nd('ShaderNodeMapping'); m.inputs['Scale'].default_value = st; m.inputs['Rotation'].default_value = (0, 0, rot); m.inputs['Location'].default_value = (off, off, 0); n = nd(t); n.inputs['Scale'].default_value = s
    if t == 'ShaderNodeTexNoise': n.inputs['Detail'].default_value = d
    else: n.feature = 'DISTANCE_TO_EDGE'
    K.new(geo.outputs['Position'], m.inputs[0]); K.new(m.outputs[0], n.inputs['Vector']); return n.outputs[out]
def ma(op, a, b=0.):
    n = nd('ShaderNodeMath', operation=op)
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: K.new(v, n.inputs[i])
    return n.outputs[0]
def rng(v, a, b, c=0., d=1.):
    n = nd('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); K.new(v, n.inputs[0]); [setattr(n.inputs[i + 1], 'default_value', q) for i, q in enumerate((a, b, c, d))]; return n.outputs[0]
def mix(f, a, b, mode='MIX'):
    n = nd('ShaderNodeMix', data_type='RGBA', blend_type=mode)
    for i, v in ((0, f), (6, a), (7, b)):
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        elif isinstance(v, tuple): n.inputs[i].default_value = (*v, 1)
        else: K.new(v, n.inputs[i])
    return n.outputs[2]
x, y = sep.outputs[0], sep.outputs[1]; big = noi(.16); mid = noi(.7, 8); fine = noi(5, 8); grain = noi(46, 3); track = ma('MULTIPLY', noi(1.35, 3, (1, .05, 1), .10), noi(1.1, 3, (.05, 1, 1), -.12, off=9)); edge = ma('ADD', rng(y, 3.5, 12, .42, 0.), ma('ADD', rng(ma('ABSOLUTE', x), 27, 38, 0., .42), rng(y, 38, 46, 0., .25)))
cover = ma('ADD', ma('ADD', ma('MULTIPLY', big, .55), ma('MULTIPLY', mid, .38)), ma('ADD', ma('MULTIPLY', fine, .14), ma('SUBTRACT', edge, ma('MULTIPLY', rng(track, .20, .34), .16)))); slush = rng(cover, .50, .62); white = rng(cover, .62, .80); wet = rng(noi(.32, 5, off=4), .46, .62)
asph = mix(rng(grain, .3, .7), (.050, .051, .055), (.105, .105, .108)); asph = mix(rng(noi(.45, 4, off=21), .52, .56, 0., .5), asph, (.060, .060, .066)); asph = mix(rng(ma('ADD', noi(.21, t='ShaderNodeTexVoronoi', out='Distance', d=0), ma('MULTIPLY', ma('SUBTRACT', mid, .5), .10)), -.004, .009, .38, 0.), asph, (.014, .014, .016)); asph = mix(ma('MULTIPLY', wet, .60), asph, (.030, .032, .040))
sl = mix(rng(fine, .3, .7), (.20, .20, .21), (.44, .45, .47)); col = mix(ma('MULTIPLY', slush, .88), asph, sl); col = mix(white, col, (.80, .84, .91)); K.new(col, bs.inputs['Base Color']); K.new(ma('SUBTRACT', .75, ma('MULTIPLY', wet, .30)), bs.inputs['Roughness']); bu = nd('ShaderNodeBump'); bu.inputs['Strength'].default_value = .5; bu.inputs['Distance'].default_value = .05; K.new(ma('ADD', cover, ma('MULTIPLY', fine, .3)), bu.inputs['Height']); K.new(bu.outputs[0], bs.inputs['Normal']); lot.data.materials.append(gm)
# 光（ゲームの夜明けと同じ向き）
sun((-.45, -.80, -.42), 3.6, (1, .78, .56)); world((.46, .55, .78), 1.0)
for (a, b, c, e, s) in [(-10.5, 31, (1, .74, .46), 210, 5), (-2, 31, (1, .74, .46), 210, 5), (5, 31, (1, .74, .46), 150, 4), (13.6, 30.5, (.86, .94, 1), 70, 4)]: area((a, b, 2.45), c, e, s)
CAMS = [(x, y, z) for x in (-40, 0, 40) for y in (-90, -20, 12, 24) for z in (1, 6, 40)]; cull(house, CAMS); cull(car, CAMS + [(-19, 24, 1.5), (18, 25, 1.5)]); unwrap(house); unwrap(car)
if '--look' in sys.argv: v = {'a': ((-3, 3, 2.0), (-3, 27, 2.6), 26), 'b': ((-9, 13, 1.7), (-12, 24, 1.3), 28), 'c': ((9, 14, 1.7), (17, 28, 3), 24), 'd': ((-13, 8, 1.8), (-27, 21, 1.8), 30)}[sys.argv[-1]]; look(W + '/look_' + sys.argv[-1] + '.png', *v, 10, (900, 500)); sys.exit()
jobs = {'lot': lot, 'house': house, 'cars': car, 'sign': sign}
for n, o in jobs.items(): finish(o, bake(o, f'{W}/{n}.png', 2048, .62 if n != 'sign' else .72))
export(list(jobs.values()), OUT + '/drivein.glb')

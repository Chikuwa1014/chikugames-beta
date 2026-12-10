"""サイレント夜：除染室のモデル。
 card_reader : カードキーで開く電子端末（幅.16×高.26×奥行.05。原点＝背面中心、前面 -Y。上 +.1 に LED の座、+.04 に小画面、-.03 にカード差込口）
 decon_panel : 除染ボタンのパネル（幅.55×高.7×奥行.09。原点＝背面中心、前面 -Y。大きな赤い非常ボタン、黄黒の帯、状態ランプ、スピーカー）
 lamp_tube   : 天井の電灯（鉄の枠の蛍光灯2本＋金網のカバー＋つり鎖。原点＝天井の取り付け位置、長さ 1.3m が X 方向。発光部の材質名は mat_tube_glow）
props.py の道具を使う。"""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from props import *
import bmesh
from furniture import joinw

def lampmat(name, col, e=2.0):
    m = mat(name, hexc('#101010'), .3, 0, emit=hexc(col)); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = e; return m

def rotx(): return (math.pi / 2, 0, 0)

def card_reader():
    reset(); random.seed(4)
    W, H, D = .16, .26, .05
    parts = [cube('body', (W, D, H), (0, -D / 2, 0), mat('mat_x', hexc('#8d9296'), .5), bevel=.006),
             cube('hood', (W + .01, .012, .03), (0, -D - .002, H / 2 - .012), mat('mat_x2', hexc('#8d9296'), .5), bevel=.003)]
    joinw(parts, 'mat_reader_body', hexc('#8f9498'), 512, k=1.4, hmax=H, less=.2, grime=('#2a2a26', '#6a6a60'))
    dark = mat('mat_dark_r', hexc('#0c0d0d'), .35)
    cube('screen_bezel', (.1, .006, .06), (0, -D - .002, .04), dark, bevel=.002)
    cube('screen', (.088, .004, .048), (0, -D - .006, .04), lampmat('mat_reader_screen', '#2c8a52', .8), bevel=0)
    # LED の座（リング）
    cyl('ledring', .018, .008, (0, -D - .003, .1), dark, rot=rotx(), seg=18, bevel=0)
    # カード差込口（くぼみ + 縁の黄色い線 + 矢印）
    cube('slot', (.1, .01, .012), (0, -D - .002, -.03), dark, bevel=.001)
    cube('slot_edge', (.112, .004, .004), (0, -D - .005, -.02), mat('mat_slot_y', hexc('#c9a21a'), .5), bevel=0)
    cube('slot_edge2', (.112, .004, .004), (0, -D - .005, -.04), mat('mat_slot_y2', hexc('#c9a21a'), .5), bevel=0)
    cube('arrow', (.012, .003, .02), (0, -D - .004, -.075), mat('mat_white', hexc('#d8d4c4'), .6), bevel=0)
    cube('arrow2', (.03, .003, .008), (0, -D - .004, -.088), mat('mat_white2', hexc('#d8d4c4'), .6), bevel=0)
    for sx in (-1, 1):   # ねじ
        for sz in (-1, 1):
            cyl('screw', .005, .004, (sx * .066, -D - .001, sz * .115), dark, rot=rotx(), seg=8, bevel=0)
    export('card_reader')
    for o in bpy.context.scene.objects: o.location.z += .5
    preview('card_reader', .9, (0, -.03, .5), -25, 6)

def decon_panel():
    reset(); random.seed(8)
    W, H, D = .55, .7, .09
    body = cube('body', (W, D, H), (0, -D / 2, 0), mat('mat_x', hexc('#c9cfd2'), .5), bevel=.01)
    top = cube('band', (W + .02, D + .01, .07), (0, -(D + .01) / 2, H / 2 - .035), mat('mat_x2', hexc('#c9cfd2'), .5), bevel=.004)
    joinw([body, top], 'mat_decon_body', hexc('#c4cacd'), 1024, k=1.5, hmax=H, less=.3, grime=('#3a3a34', '#7a7a6c'))
    dark = mat('mat_dark_d', hexc('#101112'), .4)
    ylw = mat('mat_ylw', hexc('#c9a21a'), .5)
    # 上の黄黒の斜め帯
    for i in range(10):
        cube('hz', (.032, .004, .055), (-W / 2 + .03 + i * .055, -D - .008, H / 2 - .035), ylw if i % 2 else dark, bevel=0, rot=(0, .6, 0)) if False else None
    for i in range(9):
        cube('hz', (.03, .004, .052), (-.24 + i * .06, -D - .008, H / 2 - .035), ylw if i % 2 == 0 else dark, bevel=0)
    # ボタンのくぼみ、黄色い枠、赤い大きな非常ボタン
    cyl('well', .1, .02, (0, -D - .004, -.02), dark, rot=rotx(), seg=32, bevel=0)
    torus('ring', .095, .012, (0, -D - .014, -.02), ylw, rot=rotx())
    cyl('btn_stem', .05, .03, (0, -D - .022, -.02), dark, rot=rotx(), seg=20, bevel=0)
    cyl('btn', .068, .035, (0, -D - .04, -.02), mat('mat_btn_red', hexc('#7a1410'), .3, 0, emit=hexc('#5a0a06')), rot=rotx(), seg=32, bevel=.008)
    # 上の名札（字なしの板）と小さな状態ランプ
    cube('label', (.34, .006, .06), (0, -D - .003, .2), mat('mat_label', hexc('#d8d2b8'), .7), bevel=.002)
    for i, e in enumerate(('#e08a1a', '#3a3a3a', '#3a3a3a')):
        cyl('lamp', .012, .008, (-.1 + i * .1, -D - .004, .125), lampmat('mat_dlamp%d' % i, e, 1.0 if i == 0 else .0), rot=rotx(), seg=14, bevel=0)
    # スピーカーの溝
    for i in range(6):
        cube('grille', (.2, .004, .006), (0, -D - .002, -.2 - i * .016), dark, bevel=0)
    # 警告の三角（黄）
    cube('tri', (.05, .004, .05), (-.2, -D - .003, -.27), ylw, bevel=0, rot=(0, math.pi / 4, 0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl('screw', .008, .006, (sx * .245, -D - .002, sz * .31), dark, rot=rotx(), seg=8, bevel=0)
    export('decon_panel')
    for o in bpy.context.scene.objects: o.location.z += .5
    preview('decon_panel', 1.8, (0, -.05, .5), -22, 6)

def lamp_tube():
    reset(); random.seed(2)
    L = 1.3
    m = M(); steel = mat('mat_steel_l', hexc('#8a8f90'), .45, .5)
    # 鉄の枠（下向きの溝形）
    parts = [cube('chan', (L + .06, .16, .025), (0, 0, -.2), steel, bevel=.004),
             cube('sideA', (L + .06, .012, .05), (0, .074, -.18), steel, bevel=.002),
             cube('sideB', (L + .06, .012, .05), (0, -.074, -.18), steel, bevel=.002),
             cube('capL', (.04, .16, .06), (-L / 2 - .03, 0, -.19), steel, bevel=.003),
             cube('capR', (.04, .16, .06), (L / 2 + .03, 0, -.19), steel, bevel=.003)]
    for sx in (-1, 1):   # つり鎖（天井から）
        for k in range(5):
            parts.append(cyl('link', .007, .045, (sx * .45, 0, -.03 - k * .036), steel, rot=(0, 0, 0) if k % 2 else (math.pi / 2, 0, 0), seg=8, bevel=0))
    joinw(parts, 'mat_lamp_body', hexc('#8a8f90'), 512, k=1.6, hmax=.3, less=.2, grime=('#2a2820', '#6a6450'))
    glow = lampmat('mat_tube_glow', '#e6f4ff', 2.0)
    for sy in (-.04, .04):
        cyl('tube', .014, L - .04, (0, sy, -.222), glow, rot=(0, math.pi / 2, 0), seg=14, bevel=0)
    # 金網のカバー（縦の棒 + 横の輪っか）
    wire = mat('mat_wire', hexc('#6a6e70'), .4, .6)
    for i in range(14):
        x = -L / 2 + .02 + i * (L - .04) / 13
        cyl('wv', .0035, .12, (x, 0, -.245), wire, rot=(math.pi / 2, 0, 0), seg=6, bevel=0)
        for sy in (-.07, .07):
            cyl('wc', .0035, .04, (x, sy, -.225), wire, rot=(0, 0, 0), seg=6, bevel=0)
    for sx in (-.65, 0, .65):
        cyl('wr', .0035, .16, (sx, 0, -.245), wire, rot=(math.pi / 2, 0, 0), seg=6, bevel=0)
    for sy in (-.075, .075):
        cyl('wl', .0035, L, (0, sy, -.245), wire, rot=(0, math.pi / 2, 0), seg=6, bevel=0)
    export('lamp_tube')
    for o in bpy.context.scene.objects: o.location.z += 1.2
    preview('lamp_tube', 2.8, (0, 0, .95), -30, -18)

if __name__ == '__main__':
    import os
    o = os.environ.get('ONLY')
    for n, f in (('reader', card_reader), ('panel', decon_panel), ('lamp', lamp_tube)):
        if not o or o == n: f()

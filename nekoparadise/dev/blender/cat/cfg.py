"""ローポリ猫パラダイス 猫モデル：定数（骨・パレットのマス）。Blender 座標（正面 -Y、上 +Z、左 = +X）。作者 Chikuwa1014"""
import numpy as np

# ---- パレット画像（16x16）のマス。index = row*16 + col。各マスは「部位」 ----
CELL_NAMES = [
 'back', 'back_s', 'side', 'side_s', 'belly', 'chest', 'head_top', 'head_s',
 'face', 'blaze', 'muzzle', 'chin', 'toe', 'foreleg', 'foreleg_s', 'forepaw',
 'thigh', 'thigh_s', 'hindleg', 'hindpaw', 'tail_base', 'tail_s', 'tail_mid', 'tail_tip',
 'ear_out', 'ear_in', 'nose', 'mouth', 'whisker', 'rump', 'ear_fur', 'mline']
CELL = {n: i for i, n in enumerate(CELL_NAMES)}
CELL_JP = {
 'back': '背中（体の上面の主色）', 'back_s': '背中の縞（縞の帯の色）', 'side': '体の横', 'side_s': '体の横の上側の縞',
 'belly': '腹', 'chest': '胸（体の前の先）', 'head_top': '頭のてっぺん・後頭部', 'head_s': '額の縞',
 'face': 'ほお・顔の横', 'blaze': '鼻すじ（顔の中央）', 'muzzle': '口もと・鼻まわり', 'chin': 'あご・頭の下',
 'toe': '足先の指の溝', 'foreleg': '前脚', 'foreleg_s': '前脚の縞', 'forepaw': '前足先',
 'thigh': 'もも（後脚の付け根）', 'thigh_s': 'ももの縞', 'hindleg': '後脚（すね）', 'hindpaw': '後足先',
 'tail_base': 'しっぽの付け根', 'tail_s': 'しっぽの縞（輪）', 'tail_mid': 'しっぽの中ほど', 'tail_tip': 'しっぽの先',
 'ear_out': '耳の外側', 'ear_in': '耳の内側', 'nose': '鼻', 'mouth': '口の中（あごの内側）',
 'whisker': 'ひげ', 'rump': 'お尻の先', 'ear_fur': '耳の内側の白い飾り毛', 'mline': '口の線（ω）'}

NSHADE = 8      # 面ごとの明るさのばらつき（±4%）。マス番号 = 明るさ段 * 32 + 部位番号
def cell_uv(name, shade=0):
    i = shade * 32 + CELL[name]; c, r = i % 16, i // 16
    return ((c + .5) / 16, 1 - (r + .5) / 16)

# ---- 骨 ----（v3：子猫〜若い猫の体形。頭は小さめ・首が見える・脚は長くまっすぐ・しっぽは根もとから上に立って先が前へ丸まる）
EYE_X = 0.0335; EYE_Z = 0.2985; EYE_R = 0.0190
FRONT_X = 0.034; HIND_X = 0.041
SH = -0.006         # 胴・頭・しっぽの骨を上げる量（負 = 上げる）
# 脚の折れ線（付け根→ひじ/ひざ→手首→足の骨の始まり→足の中ほど→足先）。(y, z)。x は脚ごと。後ろ脚の 3 番は「かかと」で、床から浮いている
F_PTS = [(-0.090, 0.195), (-0.062, 0.128), (-0.074, 0.060), (-0.078, 0.032), (-0.094, 0.0180), (-0.106, 0.0150)]
H_PTS = [(0.130, 0.200), (0.092, 0.124), (0.128, 0.090), (0.156, 0.064), (0.142, 0.0230), (0.126, 0.0150)]
# 骨に使う点は F_PTS/H_PTS の 0(付け根) 1(ひじ) 3(足首) 5(つま先)
TAIL_P = [(0.206, 0.200), (0.238, 0.206), (0.264, 0.230), (0.276, 0.268), (0.276, 0.312), (0.268, 0.354), (0.246, 0.392), (0.208, 0.412), (0.170, 0.404)]
TAIL_R = [0.0230, 0.0205, 0.0195, 0.0195, 0.0195, 0.0190, 0.0180, 0.0165, 0.0140]

def bones():
    """[(name, head, tail, parent)]"""
    B = []
    LEGB = ('upper_f', 'lower_f', 'paw_f', 'thigh', 'shin', 'foot', 'toe')
    def add(n, h, t, p):
        if n != 'root' and not n.startswith(LEGB): h = (h[0], h[1], h[2] - SH); t = (t[0], t[1], t[2] - SH)
        B.append((n, tuple(h), tuple(t), p))
    add('root', (0, 0, 0), (0, 0, 0.06), None)
    add('spine1', (0, 0.14, 0.19), (0, 0.05, 0.195), 'root')
    add('spine2', (0, 0.05, 0.195), (0, -0.04, 0.2), 'spine1')
    add('spine3', (0, -0.04, 0.2), (0, -0.11, 0.21), 'spine2')
    add('head', (0, -0.105, 0.255), (0, -0.2, 0.29), 'spine3')
    add('jaw', (0, -0.135, 0.262), (0, -0.215, 0.254), 'head')
    for sd, s in (('L', 1), ('R', -1)):      # v2：目の骨を左右に分けた（ウインク用）
        add('eye' + sd, (s * EYE_X, -0.19, EYE_Z), (s * EYE_X, -0.19, EYE_Z + 0.02), 'head')
    for sd, s in (('L', 1), ('R', -1)):
        add('ear' + sd, (s * 0.050, -0.122, 0.355), (s * 0.062, -0.124, 0.425), 'head')
    tp = TAIL_P
    for i, k in enumerate((0, 2, 4, 6)):
        e = (0, tp[k + 2][0], tp[k + 2][1])
        add('tail%d' % (i + 1), (0, tp[k][0], tp[k][1]), e, 'spine1' if i == 0 else 'tail%d' % i)
    for sd, s in (('L', 1), ('R', -1)):
        P = F_PTS; x = s * FRONT_X
        add('upper_f' + sd, (x, P[0][0], P[0][1]), (x, P[1][0], P[1][1]), 'spine3')
        add('lower_f' + sd, (x, P[1][0], P[1][1]), (x, P[3][0], P[3][1]), 'upper_f' + sd)
        add('paw_f' + sd, (x, P[3][0], P[3][1]), (x, P[5][0], P[5][1]), 'lower_f' + sd)
    for sd, s in (('L', 1), ('R', -1)):
        P = H_PTS; x = s * HIND_X
        add('thigh' + sd, (x, P[0][0], P[0][1]), (x, P[1][0], P[1][1]), 'spine1')
        add('shin' + sd, (x, P[1][0], P[1][1]), (x, P[3][0], P[3][1]), 'thigh' + sd)
        add('foot' + sd, (x, P[3][0], P[3][1]), (x, P[4][0], P[4][1]), 'shin' + sd)
        add('toe' + sd, (x, P[4][0], P[4][1]), (x, P[5][0] - .016, P[5][1]), 'foot' + sd)      # つま先（座るとき、かかとまで床に付けても、つま先は水平のまま）
    return B
BONES = bones()
BONE_NAMES = [b[0] for b in BONES]
NB = len(BONE_NAMES)
IDX = {n: i for i, n in enumerate(BONE_NAMES)}



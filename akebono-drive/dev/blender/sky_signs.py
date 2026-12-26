"""空の雲（PVの夜明け前の空 qwantani_dusk_2_puresky、CC0）と標識の絵を、ゲーム用に小さくする。
使い方：/tmp/bl/bvenv/bin/python -B sky_signs.py <出力フォルダ>"""
import sys, os
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2, numpy as np
from PIL import Image
OUT = sys.argv[1]; T = '/mnt/project-files/akebono-mv/3d/road/tex/'
h = cv2.imread('/tmp/akb/dl/hdri/qwantani_dusk_2_puresky/qwantani_dusk_2_puresky.hdr', -1)[..., ::-1]
H, W = h.shape[:2]
az = np.linspace(-1.1, 1.1, 1024); el = np.linspace(.62, 0, 288)
u = ((.590 + az / (2 * np.pi)) % 1 * W).astype(int); v = np.clip((.5 - el / np.pi) * H, 0, H - 1).astype(int)
l = np.log(h[v][:, u].mean(2) + 1e-4).astype('f4')
l -= np.median(l, 1, keepdims=True)                        # 高さごとの明るさを抜く
l -= cv2.GaussianBlur(l, (0, 0), 150, sigmaY=12)           # 左右の大きな傾きも抜き、雲だけ残す
d = np.clip(np.abs(l) * 1.9 - .06, 0, 1)
print('雲', d.mean(), d.max())
Image.fromarray((cv2.GaussianBlur(d, (0, 0), .8) * 255).astype('u1')).save(OUT + '/cloud.jpg', quality=84)
# 標識：1枚にまとめる（左上から 案内・出口・直進・80）
A = Image.new('RGB', (1024, 1024), (10, 60, 40))
for n, box in dict(sign_adv=(0, 0, 1024, 431), sign_exit=(0, 436, 512, 738), sign_thru=(516, 436, 1024, 676), sign_80=(0, 742, 256, 998)).items():
    im = Image.open(T + n + '_v4.png').convert('RGB'); print(n, im.size); A.paste(im.resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS), box[:2])
A.save(OUT + '/signs.jpg', quality=88)

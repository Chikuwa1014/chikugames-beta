import numpy as np
from mathutils import Vector
import rigmath
from rigmath import *
from cfg import *

GROUND_MODES = {'idle': 'g', 'walk': 'g', 'run': 'g', 'sit': 'g', 'land': 'g', 'loaf': 'g', 'sleep': 'g', 'groom': 'g', 'stretch': 'g', 'rub': 'g', 'nose': 'g', 'paw': 'g', 'meow': 'g', 'jumpup': 'j', 'fall': 'n', 'base_sit': 'g', 'pose_elegant': 'g', 'pose_playful': 'g', 'pose_calm': 'g'}

class Fixer:
    def __init__(self, M):
        self.sk = Skinner(M.V, weights_matrix(M))
        W = self.sk.W
        self.tailmask = W[:, [IDX['tail%d' % i] for i in range(1, 5)]].sum(1) > 0.5
        self.earmask = W[:, [IDX['earL'], IDX['earR']]].sum(1) > 0.5
        self.mask = ~(self.tailmask | self.earmask)
    def minz(self, pose):
        B, P = pose_eval(pose); V = self.sk.verts(P)
        return V[self.mask, 2].min(), V[self.tailmask, 2].min(), V
    def fix(self, pose, name, tol=0.0025):
        mode = GROUND_MODES.get(name, 'g'); info = {}
        if mode == 'n': return pose, info
        p = pose.copy()
        for _ in range(4):
            mz, tz, V = self.minz(p)
            break
        import anims
        if mode == 'g':
            for _ in range(6):                      # 足が床から浮いていたら根もとを下げる
                mz, tz, V = self.minz(p)
                if mz <= 0.003: break
                p.rt = p.rt + Vector((0, 0, -(mz - 0.0015)))
            mz, tz, V = self.minz(p)
            if mz < -0.0020:                        # v2：脚を縮めたので Run で前脚のひじが床にめりこむ → 根もとを上げる（±0.5cm 以内）
                p.rt = p.rt + Vector((0, 0, min(-mz - 0.0005, .006 if name in ('loaf', 'sleep', 'sit', 'groom') else 1)))      # 座る・伏せる：たたんだ脚は少し床にかくれてよい（体を浮かせない）
        anims.tail_adjust(p, droop=False)
        mz, tz, V = self.minz(p); info = dict(minz=mz, tailz=tz)
        return p, info

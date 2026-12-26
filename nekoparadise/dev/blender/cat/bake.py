"""python bake.py <出力フォルダ>  → cat.glb（Blender が書いたままの重い版。絵は仮）と cat_mesh.pkl（paint.py が模様を描くための形）"""
import sys, os, json, math, pickle
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, numpy as np
from mathutils import Quaternion
import scene, rigmath, anims, paint
from fixer import Fixer
from cfg import *

def make_action(arm, name, frames):
    arm.animation_data_create()
    act = bpy.data.actions.new(name); arm.animation_data.action = act
    Bs = [rigmath.pose_eval(p)[0] for p in frames]
    prev = {}; data = {n: {'loc': [], 'rot': [], 'sc': []} for n in BONE_NAMES}
    for B in Bs:
        for n, m in B.items():
            loc, q, sc = m.decompose()
            if n in prev and prev[n].dot(q) < 0: q = -q
            prev[n] = q
            data[n]['loc'].append(tuple(loc)); data[n]['rot'].append(tuple(q)); data[n]['sc'].append(tuple(sc))
    nf = len(frames)
    for n in BONE_NAMES:
        pb = arm.pose.bones[n]; pb.rotation_mode = 'QUATERNION'
        for key, path in (('loc', 'location'), ('rot', 'rotation_quaternion'), ('sc', 'scale')):
            if key == 'loc' and n != 'root': continue
            if key == 'sc' and n not in ('eyeL', 'eyeR'): continue
            arr = np.array(data[n][key]); const = (arr.max(0) - arr.min(0)).max() < 1e-5
            ident = (np.abs(arr[0]).max() < 1e-5) if key == 'loc' else (np.abs(arr[0] - 1).max() < 1e-5) if key == 'sc' else False
            if const and ident: continue
            for f in ([0, nf - 1] if const else range(nf)):
                setattr(pb, path, arr[f]); pb.keyframe_insert(path, frame=f, group=n)
    arm.animation_data.action = None
    act.use_fake_user = True
    tr = arm.animation_data.nla_tracks.new(); tr.name = name
    st = tr.strips.new(name, 0, act); st.name = name
    return act

def main(out, clips=True):
    os.makedirs(out, exist_ok=True)
    tmp = out
    M, mesh, arm = scene.build(paint.dummy(tmp + '/_body.png'), paint.dummy(tmp + '/_eye.png'))
    pickle.dump(dict(V=M.V, F=[(f[0], f[1], f[2]) for f in M.F], FP=M.FP, par=M.par, UV=M.UV), open(tmp + '/cat_mesh.pkl', 'wb'))
    bpy.context.view_layer.update(); rigmath.init(arm); anims.setup(M)
    fx = Fixer(M); rep = {}
    bpy.context.scene.render.fps = 30
    for name, dur, loop, fn in anims.CLIPS:
        n = int(round(dur * 30)) + 1; frames = []; mins = []; tz = []
        for i in range(n):
            t = i / 30.0
            if loop and i == n - 1: p = frames[0]
            else: p, info = fx.fix(fn(t), fn.__name__)
            frames.append(p)
            mz, tzz, _ = fx.minz(p); mins.append(mz); tz.append(tzz)
        make_action(arm, name, frames)
        rep[name] = dict(frames=n, dur=dur, loop=loop, minz=float(min(mins)), maxz=float(max(mins)), tailmin=float(min(tz)))
        print(name, rep[name])
    bpy.context.scene.frame_start = 0
    bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True); arm.select_set(True)
    path = f'{out}/cat.glb'
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True, export_all_influences=False,
        export_normals=False, export_tangents=False, export_morph=False, export_def_bones=False,
        export_optimize_animation_size=False, export_image_format='NONE', export_texcoords=True, export_cameras=False, export_lights=False)
    print('size', os.path.getsize(path))

if __name__ == '__main__':
    main(*sys.argv[1:])

"""猫を全部作り直す：python build.py <作業フォルダ> <assets/models のフォルダ>（形・骨・動き → cat.glb、模様 8 種・目 3 種）"""
import sys, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import glbpack
work, out = sys.argv[1:3]; os.makedirs(work, exist_ok=True)
subprocess.run([sys.executable, HERE + '/bake.py', work], check=True)
print('cat.glb', glbpack.pack(work + '/cat.glb', out + '/cat.glb')[1])
subprocess.run([sys.executable, HERE + '/paint.py', work, out], check=True)

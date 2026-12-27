#!/bin/sh
# 全部のモデルを作り直す。使い方：sh build.sh [街の番号…]（番号なし＝全部）
cd "$(dirname "$0")"; P=${BLENDER_PY:-/tmp/bl/bvenv/bin/python}; O=../../assets; J=${JOBS:-4}
if [ $# -eq 0 ]; then printf '%s\n' "cans.py cans $O/cans.glb" "cans.py items $O/items.glb" "hero.py hero $O/hero.glb" "hero.py objs $O/objs.glb"; set -- 0 1 2 3 4 5 6 7 8 9; else :; fi > /tmp/gomi_jobs
for i in "$@"; do echo "city.py $i $O/city$i.glb" >> /tmp/gomi_jobs; done
xargs -P "$J" -L 1 "$P" < /tmp/gomi_jobs 2>&1 | grep -E 'Error|line [0-9]+|KB'

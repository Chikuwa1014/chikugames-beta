#!/bin/sh
# Blender(bpy) をこのコンテナに入れ直す。使い方: sh /mnt/project-files/blender/setup.sh
# 実行: /tmp/bl/bvenv/bin/python スクリプト.py   （約15秒）
set -e
mkdir -p /tmp/bl && cd /tmp/bl
[ -x bvenv/bin/python ] || python3 -m venv bvenv
./bvenv/bin/pip install -q bpy numpy Pillow
./bvenv/bin/python -c "import bpy;print('Blender',bpy.app.version_string)"

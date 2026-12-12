#!/bin/sh
# 無線の声を入れる：吹き込んだファイル（名前＝台本の番号。例 g-start-1.m4a）を
# 前後の無音を切り、音量をそろえ、モノラル 64kbps の mp3 にして assets/voice/ に置き、js/voices.js の一覧を作り直す。
# 使い方：sh kenkyujo/dev/voice.sh <受け取ったファイルのフォルダ>
set -e
SRC="$1"; HERE="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$HERE/assets/voice"
[ -d "$SRC" ] || { echo "フォルダを指定してください"; exit 1; }
mkdir -p "$OUT"
for f in "$SRC"/*; do
  b="$(basename "$f")"; id="${b%.*}"
  case "$id" in [gc]-*-[0-9]*) ;; *) echo "とばす（番号の名前でない）：$b"; continue;; esac
  ffmpeg -loglevel error -y -i "$f" -ac 1 -ar 32000 \
    -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,loudnorm=I=-16:TP=-1.5:LRA=11" \
    -b:a 64k "$OUT/$id.mp3"
  echo "入れた：$id"
done
# 一覧を作り直す
python3 - "$OUT" "$HERE/js/voices.js" <<'P'
import sys, os, re
out, js = sys.argv[1], sys.argv[2]
ids = sorted(f[:-4] for f in os.listdir(out) if f.endswith('.mp3'))
s = open(js, encoding='utf-8').read()
body = ''.join(f"    '{i}',\n" for i in ids)
s = re.sub(r"SY\.VOICES = \[\n.*?  \];", "SY.VOICES = [\n" + body + "  ];", s, flags=re.S)
open(js, 'w', encoding='utf-8').write(s)
print(len(ids), '行ぶんの声')
P

#!/bin/sh
# 効果音を ElevenLabs で作って assets/se/<名前>.mp3 に置く（api.elevenlabs.io につながる環境だけ。キーはネットワーク側で入る）
# 使い方：sh kenkyujo/dev/se.sh [名前…]（名前なしで全部）
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$HERE/assets/se"; TMP="$(mktemp -d)"; mkdir -p "$OUT"
grep -v '^#' "$HERE/dev/se-list.txt" | while IFS='|' read -r name sec text; do
  [ -n "$name" ] || continue
  if [ $# -gt 0 ]; then case " $* " in *" $name "*) ;; *) continue;; esac; fi
  body=$(python3 -c 'import json,sys; print(json.dumps({"text":sys.argv[1],"duration_seconds":float(sys.argv[2]),"prompt_influence":0.6}))' "$text" "$sec")
  code=$(curl -s -X POST "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128" -H "Content-Type: application/json" -d "$body" -o "$TMP/$name.mp3" -w "%{http_code}")
  [ "$code" = 200 ] || { echo "失敗 $name $code"; continue; }
  ffmpeg -nostdin -loglevel error -y -i "$TMP/$name.mp3" -ac 1 -ar 44100 \
    -af "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-16:TP=-1:LRA=11" -b:a 80k "$OUT/$name.mp3"
  echo "作った：$name"
done
rm -rf "$TMP"

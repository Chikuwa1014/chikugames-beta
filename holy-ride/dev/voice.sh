#!/bin/sh
# 2人の声を ElevenLabs（Chikuwa1014 が作った声のキャラクター「ガタス」「ちんこう」）で作って assets/voice/ に置く。使い方：sh holy-ride/dev/voice.sh [番号…]
HERE="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$HERE/assets/voice"; TMP="$(mktemp -d)"; mkdir -p "$OUT"
grep -v '^#' "$HERE/dev/voice-list.txt" | while IFS='|' read -r id yomi sub; do
  [ -n "$id" ] || continue
  if [ $# -gt 0 ]; then case " $* " in *" $id "*) ;; *) continue;; esac; fi
  case "$id" in g-*) v=5TJaE4qpWEHIrgFxYgJI;; *) v=iovOMuofX0YCZJ1QHIep;; esac
  body=$(python3 -c 'import json,sys; print(json.dumps({"text":sys.argv[1],"model_id":"eleven_v4","language_code":"ja"}))' "$yomi")
  code=$(curl -s -X POST "https://api.elevenlabs.io/v1/text-to-speech/$v?output_format=mp3_44100_128" -H "Content-Type: application/json" -d "$body" -o "$TMP/$id.mp3" -w "%{http_code}")
  [ "$code" = 200 ] || { echo "失敗 $id $code"; head -c 300 "$TMP/$id.mp3"; continue; }
  ffmpeg -nostdin -loglevel error -y -i "$TMP/$id.mp3" -ac 1 -ar 32000 -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse,loudnorm=I=-15:TP=-1.2:LRA=11" -ar 32000 -b:a 64k "$OUT/$id.mp3"
  echo "入れた：$id"
done
rm -rf "$TMP"

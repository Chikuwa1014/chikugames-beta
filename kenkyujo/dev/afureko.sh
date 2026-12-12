#!/bin/sh
# アフレコ：afureko の zip（または展開したフォルダ）の録音を、ElevenLabs の Speech-to-Speech で
# キャラの声（がたす／珍光）に変えて mp3 にし、dev/voice.sh に渡して assets/voice/ に入れる。
# 使い方：sh kenkyujo/dev/afureko.sh <zip かフォルダ> [raw] [番号…]
#   raw       … 声は変えず、録った声のまま整えて入れる（本人の声を使う）
#   番号…     … 指定した行だけ（例 g-start-1）
# 声の ID は dev/afureko-voices.txt（がたす|<voice_id> と 珍光|<voice_id>。raw のときは不要）。
# api.elevenlabs.io につながる環境だけ（キーはネットワーク側で入る）。
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"; SRC="$1"; shift || true
[ -n "$SRC" ] || { echo "zip かフォルダを指定してください"; exit 1; }
RAW=0; ONLY=""
for a in "$@"; do [ "$a" = raw ] && RAW=1 || ONLY="$ONLY $a"; done
TMP="$(mktemp -d)"; IN="$TMP/in"; OUT="$TMP/out"; mkdir -p "$IN" "$OUT"
if [ -f "$SRC" ]; then unzip -q -o "$SRC" -d "$IN"; else cp "$SRC"/* "$IN"/; fi
vid() { grep -v '^#' "$HERE/dev/afureko-voices.txt" | awk -F'|' -v n="$1" '$1==n{print $2}'; }
for f in "$IN"/*; do
  b="$(basename "$f")"; id="${b%.*}"
  case "$id" in [gc]-*-[0-9]*) ;; *) continue;; esac
  [ -z "$ONLY" ] || case " $ONLY " in *" $id "*) ;; *) continue;; esac
  if [ "$RAW" = 1 ]; then cp "$f" "$OUT/$b"; continue; fi
  who=$(python3 -c 'import json,sys
for r in json.load(open(sys.argv[1])):
    if r["id"]==sys.argv[2]: print(r["who"])' "$IN/meta.json" "$id")
  case "$who" in がたす) key=がたす;; 珍光) key=珍光;; *) echo "話者が分からない：$id"; continue;; esac
  v="$(vid "$key")"; [ -n "$v" ] || { echo "afureko-voices.txt に $key の声がありません"; exit 1; }
  ffmpeg -nostdin -loglevel error -y -i "$f" -ac 1 -ar 44100 "$TMP/$id.wav"
  code=$(curl -s -X POST "https://api.elevenlabs.io/v1/speech-to-speech/$v?output_format=mp3_44100_128" \
    -F "audio=@$TMP/$id.wav" -F model_id=eleven_multilingual_sts_v2 -F remove_background_noise=true \
    -F 'voice_settings={"stability":0.5,"similarity_boost":0.8,"style":0.3}' -o "$OUT/$id.mp3" -w "%{http_code}")
  [ "$code" = 200 ] || { echo "失敗 $id $code"; rm -f "$OUT/$id.mp3"; continue; }
  echo "変えた：$id（$who）"
done
sh "$HERE/dev/voice.sh" "$OUT"
rm -rf "$TMP"

#!/bin/sh
# tools/render.sh [WxH] [exposures] : page -> 696 frames in 6 pieces -> sound -> render/three-swords.mp4
# a finished piece is kept, so an interrupted render picks up where it stopped. delete render/ to start over
set -e
cd "$(dirname "$0")/.."
SIZE=${1:-3840x2160}
export SUB="${2:-32}"
FF=${FFMPEG:-ffmpeg}
mkdir -p render
node build.mjs
node tools/wav.mjs render/mix.wav
for span in "0 5" "5 10" "10 15" "15 20" "20 25" "25 29"; do
  set -- $span
  piece=render/$SIZE-$SUB-$1.h264
  [ -f "$piece" ] && continue
  echo "seconds $1 to $2"
  node tools/encode.mjs "$piece.part" "$SIZE" "$1" "$2"
  mv "$piece.part" "$piece"
done
for start in 0 5 10 15 20 25; do cat "render/$SIZE-$SUB-$start.h264"; done > render/all.h264
"$FF" -nostdin -y -v error -r 24 -f h264 -i render/all.h264 -i render/mix.wav -map 0:v -map 1:a -c:v copy \
  -bsf:v "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1,setts=ts=N/(24*TB)" \
  -c:a aac -b:a 256k -t 29 -movflags +faststart render/three-swords.mp4
echo "render/three-swords.mp4"

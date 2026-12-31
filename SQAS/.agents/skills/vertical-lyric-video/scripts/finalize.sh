#!/usr/bin/env bash
# Dùng (chạy trong thư mục project): finalize.sh <tên-file-không-đuôi> [giây-chụp ...]
# Ví dụ: ./finalize.sh NoiChanTroiMoi_1080x1920 2.7 22.5 43.8
# Render H.264 + AAC 192k, chuyển yuv420p (dải TV), chụp khung kiểm tra vào output/.
set -euo pipefail
NAME="${1:?Cần tên file}"; shift || true
OUT="output/${NAME}.mp4"
mkdir -p output

npx tsc --noEmit
npx remotion render src/index.ts MainVideo "$OUT" \
  --codec=h264 --pixel-format=yuv420p --audio-codec=aac --audio-bitrate=192k --fps=30

# Remotion xuất khung JPEG nên pix_fmt có thể là yuvj420p: chuyển về yuv420p chuẩn
ffmpeg -y -loglevel error -i "$OUT" \
  -vf "scale=in_range=pc:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -preset slow -crf 16 -profile:v high -r 30 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a copy -movflags +faststart "output/_tmp.mp4"
mv "output/_tmp.mp4" "$OUT"

TIMES=("$@")
if [ ${#TIMES[@]} -eq 0 ]; then TIMES=(2.7 22.5 43.8); fi
i=1
for t in "${TIMES[@]}"; do
  ffmpeg -y -loglevel error -ss "$t" -i "$OUT" -frames:v 1 "output/check_${i}_${t}s.png"
  i=$((i+1))
done

ffprobe -v error -show_entries stream=codec_type,codec_name,profile,pix_fmt,width,height,r_frame_rate,bit_rate,sample_rate:format=duration,size \
  -of default=noprint_wrappers=1 "$OUT"

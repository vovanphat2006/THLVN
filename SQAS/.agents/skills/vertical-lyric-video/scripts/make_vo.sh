#!/usr/bin/env bash
# Dùng: make_vo.sh <thư-mục-input> "hook|Câu đọc" "s4|Câu khác" ...
# Tạo giọng đọc tiếng Việt bằng giọng "Linh" của macOS -> input/<tên>_vo.mp3, in ra độ dài từng file.
# Chỉ chạy trên macOS. Nếu người dùng có giọng đọc thật, thay file <tên>_vo.mp3 là đủ.
set -euo pipefail
IN="${1:?Cần thư mục input}"; shift
RATE="${VO_RATE:-165}"
for spec in "$@"; do
  name="${spec%%|*}"; text="${spec#*|}"
  say -v Linh -r "$RATE" -o "/tmp/${name}.aiff" "$text"
  ffmpeg -y -loglevel error -i "/tmp/${name}.aiff" -ar 44100 -ac 2 -b:a 192k "$IN/${name}_vo.mp3"
  printf "%s: " "$name"
  ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN/${name}_vo.mp3"
done

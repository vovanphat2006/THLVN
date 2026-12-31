#!/usr/bin/env bash
# Dùng: setup.sh <thư-mục-project> [--whisper]
# Kiểm tra Node/FFmpeg, chép template Remotion 9:16, npm install, tạo input/ output/.
set -euo pipefail

TARGET="${1:?Cần thư mục project, ví dụ: ./remotion-video}"
WHISPER="${2:-}"
SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "== Kiểm tra môi trường =="
command -v node >/dev/null || { echo "Thiếu Node.js (cài từ https://nodejs.org)"; exit 1; }
echo "Node $(node -v), npm $(npm -v)"
if ! command -v ffmpeg >/dev/null; then
  echo "Chưa có FFmpeg."
  if command -v brew >/dev/null; then
    echo "Cài bằng Homebrew..."
    HOMEBREW_NO_AUTO_UPDATE=1 NONINTERACTIVE=1 brew install ffmpeg
  else
    echo "Hãy cài FFmpeg thủ công."; exit 1
  fi
fi
ffmpeg -version | head -n 1

echo "== Chép template vào $TARGET =="
mkdir -p "$TARGET"
cp -Rn "$SKILL_DIR/resources/template/." "$TARGET/"
mkdir -p "$TARGET/input" "$TARGET/output"
cp -n "$SKILL_DIR/scripts/transcribe.py" "$TARGET/transcribe.py"

echo "== npm install =="
(cd "$TARGET" && npm install)

if [ "$WHISPER" = "--whisper" ]; then
  echo "== Cài faster-whisper trong .venv-whisper =="
  python3 -m venv "$TARGET/.venv-whisper"
  "$TARGET/.venv-whisper/bin/pip" install -q faster-whisper numpy
fi

echo "Xong. Việc tiếp theo: bỏ portrait.jpg và song.mp3 vào $TARGET/input, sửa $TARGET/src/config.ts"

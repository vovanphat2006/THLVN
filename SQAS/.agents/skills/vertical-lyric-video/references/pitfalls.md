# Lỗi đã gặp và cách xử lý

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `Target closed` khi `remotion render` trên macOS | Chrome Headless Shell tải về không chạy được | `remotion.config.ts` tự dùng `/Applications/Google Chrome.app/...` (`Config.setBrowserExecutable`) |
| `brew install ffmpeg` đứng ở `Do you want to proceed? [y/n]` | Homebrew chờ xác nhận | Gửi `y` vào tiến trình, hoặc chạy với `HOMEBREW_NO_AUTO_UPDATE=1 NONINTERACTIVE=1` |
| `faster-whisper`: `open() got an unexpected keyword argument 'metadata_errors'` | Phiên bản `av` không khớp | `transcribe.py` đã đổi sang đọc WAV thành mảng numpy, không qua `av` |
| `ffprobe` báo `pix_fmt=yuvj420p` | Remotion xuất khung JPEG (dải đầy đủ) | `finalize.sh` chuyển về `yuv420p` dải TV, giữ nguyên âm thanh |
| `Invalid duration for option ss: -i` | zsh không tách từ biến khi `set -- $p` | Dùng lệnh `ffmpeg -ss <giây>` viết rõ từng lần, không tách chuỗi bằng `set --` |
| CTA rớt dòng lẻ ("ai?" đứng một mình) | Chữ quá to hoặc quá dài | Giảm `size`, hoặc rút ngắn câu |
| Chữ hook che mặt | Căn giữa dọc | Đặt chữ hook ở phần dưới (`flex-end`) |
| Nút CTA đè thanh tiến độ | Khối chữ quá cao | Giảm khoảng cách, đặt tiến độ ở cạnh trên |
| Whisper nghe sai từ | Giọng hát, nhạc nền | Sửa tay trong `config.ts`, báo người dùng kiểm tra |

Không cài phần mềm vào máy người dùng mà không nói trước. Môi trường Whisper đặt trong `.venv-whisper` của project để dễ xóa.

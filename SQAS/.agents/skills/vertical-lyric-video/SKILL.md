---
name: vertical-lyric-video
description: >-
  Dựng video dọc 9:16 (1080x1920, 30fps, H.264 + AAC) bằng Remotion từ một ảnh chân dung,
  một bài hát/giọng đọc và kịch bản ngắn 30-60 giây (Hook 3 giây, 3 ý chính, CTA). Nền tối,
  font Be Vietnam Pro đậm, chữ hiện từng từ, highlight vàng/đỏ, lời bài hát sáng theo giọng hát
  (Whisper) và nhịp (BPM), thanh tiến độ cạnh trên, chuyển cảnh mượt. Dùng khi người dùng yêu cầu
  viết kịch bản + dựng video ngắn/reels/shorts/TikTok có chữ tiếng Việt, lyric video, hoặc
  "dựng lại video như lần trước". Không dùng cho video tạo bằng AI (dùng kling-ai) hay video ngang 16:9.
---

# Vertical Lyric Video (Remotion, 9:16)

Quy trình đã chạy thực tế: ảnh + nhạc → kịch bản → đồng bộ chữ với nhạc → render MP4 chuẩn → kiểm tra khung hình.

## Đầu vào cần có
- `portrait.jpg`: ảnh chân dung/bối cảnh (dọc càng tốt).
- `song.mp3` (tùy chọn): bài hát. Nếu không có thì chỉ dùng giọng đọc.
- Chủ đề, mục đích, thời lượng (30/45/60s), nội dung CTA. **Thiếu chủ đề thì hỏi**, đừng đoán lời bài hát.

Tất cả file media nằm trong thư mục `input/` của project (Remotion `publicDir`).

## Quy trình
1. **Môi trường**: chạy [scripts/setup.sh](./scripts/setup.sh) `<thư-mục-project> [--whisper]`. Script kiểm tra Node.js và FFmpeg (cài FFmpeg bằng Homebrew nếu thiếu), chép template, `npm install`, tạo `input/` và `output/`. Cờ `--whisper` tạo venv `.venv-whisper` cài `faster-whisper`. Cài phần mềm vào máy người dùng: nói rõ trước khi chạy.
2. **Chép lời + nhịp** (khi có nhạc): `python scripts/transcribe.py input/song.mp3 src/sync.json vi` (dùng python trong `.venv-whisper`). Ra mốc thời gian từng từ và BPM. Whisper có thể sai vài từ (ví dụ "lỡ" thành "lớp"): sửa theo ngữ cảnh và báo người dùng kiểm tra lại.
3. **Kịch bản**: theo cấu trúc trong [references/design-system.md](./references/design-system.md) (Hook 3s, Ý 1-3, CTA). Mỗi cảnh có chữ hiển thị và từ khóa cần highlight.
4. **Giọng đọc** (hook, kết ý 3, CTA): [scripts/make_vo.sh](./scripts/make_vo.sh) dùng giọng `Linh` của macOS (hơi máy, nên nói với người dùng và cho phép thay bằng file thật). Đo độ dài từng file bằng `ffprobe` rồi đặt mốc chữ cho khớp.
5. **Cấu hình video**: chỉ sửa `src/config.ts` (cảnh, chữ, màu, mốc thời gian, âm thanh). Không cần sửa `Video.tsx` trừ khi đổi thiết kế.
6. **Xem trước**: `npx remotion still MainVideo out/f.png --frame=N` cho hook, từng ý, CTA. Kiểm tra chữ không che mặt, không tràn lề, không bị rớt dòng lẻ (ví dụ "ai?" đứng một mình), nút/CTA không đè thanh nào.
7. **Xuất bản cuối**: [scripts/finalize.sh](./scripts/finalize.sh) `<tên-file> [giây-chụp ...]`. Render H.264 + AAC 192k, chuyển sang `yuv420p`, chụp khung hình kiểm tra vào `output/`.
8. **QA**: `ffprobe` xác nhận 1080x1920, 30fps, `yuv420p`, AAC; xem ảnh đầu/giữa/cuối. Chỉ nói đã xem video khi thực sự xem; mới xem khung tĩnh thì nói rõ như vậy.

## Quy tắc thiết kế (tóm tắt, chi tiết ở references)
- Nền tối `#05060a`, chữ trắng `#F5F7FA`, nhấn vàng `#FFD400` và đỏ `#FF3B3B`. Mỗi cảnh tối đa 2-3 cụm tô màu.
- Font **Be Vietnam Pro** 800/900, subset `vietnamese`. Chữ ở 1/3 dưới, không che khuôn mặt.
- Từ hiện lần lượt bằng spring; lời bài hát dùng chế độ "ghost" (mờ 20% rồi sáng đúng lúc hát).
- Khung ảnh "đập" nhẹ theo BPM; thanh tiến độ cạnh trên chia vạch theo cảnh.

## Lỗi đã gặp (xem [references/pitfalls.md](./references/pitfalls.md))
Chrome headless shell bị đóng (dùng Chrome hệ thống), `faster-whisper` lỗi `av` (đưa mảng numpy), `yuvj420p` (chuyển `yuv420p`), zsh không tách từ biến, `brew` hỏi `y/n`.

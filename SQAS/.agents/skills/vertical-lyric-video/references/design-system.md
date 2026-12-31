# Design system & cấu trúc kịch bản

## Thông số xuất
| Mục | Giá trị |
|---|---|
| Kích thước | 1080 x 1920 (9:16) |
| FPS | 30 |
| Video | H.264 High, `yuv420p`, CRF 16 (bước chuyển đổi cuối) |
| Âm thanh | AAC-LC 192 kbps, 48 kHz stereo |
| Thời lượng | 30-60s (bản mẫu: 45s = 1350 frame) |

## Màu sắc
| Tên | Hex | Dùng cho |
|---|---|---|
| Nền | `#05060a` (gradient `#1b2140` -> `#0a0c16` -> `#05060a`, tâm 50% 8%) | Toàn khung |
| Chữ chính | `#F5F7FA` | Chữ thường |
| Vàng | `#FFD400` | Từ khóa tích cực, nhãn "Ý n", "Bình luận", "Follow" |
| Đỏ | `#FF3B3B` | Từ khóa cảm xúc mạnh, "đi qua", "vắng em", "nhớ ai", nút CTA |
| Phụ đề | `#9AA3B5` | Dòng mô tả dưới nhãn ý |

Từ tô màu có `textShadow: 0 0 34px <màu>88`. Mọi chữ có bóng đen nhẹ để dễ đọc trên ảnh.

## Chữ
- Font: Be Vietnam Pro (`@remotion/google-fonts/BeVietnamPro`), weights 800 và 900, subsets `vietnamese`, `latin`.
- Cỡ chữ: Hook 108 | Lời bài hát 78-84 | CTA câu hỏi 96 | CTA dòng sau 56 | Nhãn ý 34 (900, letter-spacing 3) | Phụ đề nhãn 36 | Tiêu đề kênh 34 (900, letter-spacing 8).
- Chiều rộng tối đa khối chữ 940px, căn giữa, `line-height` 1.18. Câu dài tự xuống dòng bằng flex-wrap.
- Giới hạn: dòng CTA 56px chứa được khoảng 28 ký tự; dài hơn sẽ rớt dòng lẻ, hãy rút ngắn hoặc giảm cỡ chữ.

## Bố cục
- **Hook (0-3s)**: ảnh phủ toàn màn hình, tối 72%; chữ ở phần dưới (`flex-end`, `paddingBottom 330`).
- **Từ giây 2.6-3.5**: ảnh co lại thành thẻ (left 90, top 120, 900x900, bo góc 52). Dưới thẻ: nhãn vàng + phụ đề (top 1090), rồi khối chữ chính.
- **Thanh tiến độ**: cạnh trên, cao 14px, gradient vàng đến đỏ, vạch đen tại điểm đầu mỗi cảnh.
- **Tiêu đề kênh**: top 62, chữ trắng, từ cuối màu vàng.

## Hiệu ứng
- Chữ: `spring` (damping 13, stiffness 160, mass 0.6); dạng "hidden" trượt lên 34px, dạng "ghost" nảy 1.16 -> 1.
- Chuyển cảnh: chồng mờ 18 frame (±9) kèm trượt 46px/-34px, blur 14px/12px, scale 0.97 -> 1.
- Nhịp: `phase = ((t - songStart) / (60/BPM)) mod 1`, `pulse = exp(-phase*5)`; thẻ ảnh scale `1 + 0.018*pulse`, viền sáng vàng theo pulse. Nút CTA phồng theo sin(BPM).
- Ảnh: Ken Burns 1.04 -> 1.16 suốt video.

## Cấu trúc kịch bản 45s
| Cảnh | Giây | Nhiệm vụ | Chữ |
|---|---|---|---|
| Hook | 0-3 | Gây tò mò/đồng cảm, tối đa ~8 từ | 1 câu, 2 từ khóa màu |
| Ý 1 | 3-13 | Nỗi đau/bối cảnh | Nhãn "Ý 1 · ..." + lời/câu chính |
| Ý 2 | 13-24.5 | Chuyển biến/giải pháp | Nhãn "Ý 2 · ..." |
| Ý 3 | 24.5-36 | Bài học/khoảnh khắc đẹp | Nhãn "Ý 3 · ..." + câu chốt |
| CTA | 36-45 | 1 hành động rõ ràng | Câu hỏi + yêu cầu bình luận + follow + nút |

Với video 30s: rút mỗi ý còn 6s. Với 60s: kéo dài ý 2-3 hoặc thêm ví dụ, vẫn giữ 1 CTA.

## Đồng bộ âm thanh
- Nhạc vào ở `songStart` (3s) sau hook; fade-in 8 frame, fade-out 50 frame cuối.
- Giọng đọc không chồng lên nhạc: hook (0.1s), kết Ý 3 (sau khi nhạc hết), CTA (~0.4s sau khi cảnh CTA bắt đầu).
- Mốc từng từ lời bài hát = mốc Whisper + `songStart`.

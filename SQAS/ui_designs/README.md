# SQAS — Bộ thiết kế giao diện (HTML Prototype)

Thư mục này chứa bộ bản mẫu thiết kế giao diện (14 màn hình `SQAS-IF-001` → `SQAS-IF-014`) đối chiếu trực tiếp với ứng dụng React trong `../frontend/src/pages/` và bảng phân công `Ho_so_N1`.

## Cách xem
Mở trực tiếp file `index.html` bằng trình duyệt (Chrome / Edge / Safari / Cốc Cốc) — không cần chạy server.

## Danh sách file & ánh xạ mã nguồn React thật

| File thiết kế | Thành viên phụ trách (theo `Ho_so_N1`) | Mã màn hình | File React tương ứng trong `frontend/src/pages/` |
| :--- | :--- | :--- | :--- |
| `01_VoVanPhat_Core_Admin.html` | Võ Văn Phát (Nhóm trưởng) | `SQAS-IF-001`, `008`, `009`, `012`, `013`, `014` | `public/LoginPage.jsx`, `lecturer/LecturerSessionsPage.jsx`, `lecturer/LecturerQrDisplayPage.jsx`, `lecturer/LecturerRealtimePage.jsx`, `admin/AdminUsersPage.jsx`, `admin/AdminCatalogPage.jsx`, `admin/AdminBackupPage.jsx` |
| `02_LeHoangTien_Student_Core.html` | Lê Hoàng Tiên | `SQAS-IF-002`, `003`, `004` | `student/StudentHomePage.jsx`, `student/StudentSchedulePage.jsx`, `student/StudentScanQrPage.jsx` |
| `03_TranKieuDiem_Student_Lecturer.html` | Trần Kiều Diễm | `SQAS-IF-005`, `006`, `007` | `student/StudentAttendancePage.jsx`, `student/StudentLeaveRequestsPage.jsx`, `lecturer/LecturerClassesPage.jsx`, `lecturer/LecturerClassDetailPage.jsx` |
| `04_LeCaoQuocHiep_Leave_Reports.html` | Lê Cao Quốc Hiệp | `SQAS-IF-010`, `011` | `lecturer/LecturerLeaveRequestsPage.jsx`, `lecturer/LecturerReportsPage.jsx` |

## Quy trình làm việc nhóm trên Git (khuyến nghị)
1. Mỗi thành viên clone repo bằng **tài khoản GitHub cá nhân của chính mình**.
2. Tạo nhánh riêng cho module được giao (VD: `git checkout -b feat/if-002-004`).
3. Xem, chỉnh sửa/hoàn thiện giao diện hoặc test case của mình, sau đó `git add`, `git commit`, `git push` và tạo Pull Request vào nhánh chính để lưu lại lịch sử đóng góp thực tế.

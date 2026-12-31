-- ============================================================================
-- SQAS - File quản lý & khởi tạo tài khoản trong MySQL (XAMPP / phpMyAdmin)
-- ============================================================================
-- Tài khoản được lưu trực tiếp trong bảng `users` của CSDL `sqas_app` trên XAMPP,
-- KHÔNG hiển thị hay gắn cứng tài khoản/mật khẩu demo trên màn hình Đăng nhập.
--
-- DANH SÁCH TÀI KHOẢN & MẬT KHẨU ĐỂ ĐĂNG NHẬP / KIỂM THỬ:
-- ----------------------------------------------------------------------------
-- | Vai trò        | Tên đăng nhập   | Mật khẩu       | Mã số      | Ghi chú                    |
-- |----------------|-----------------|----------------|------------|----------------------------|
-- | Quản trị viên  | admin.fit       | 123456@        | ADM001     | Quản lý user, đào tạo, backup |
-- | Giảng viên     | gv.nguyenvanan  | 123456@        | GV10293    | GV phụ trách các lớp mẫu   |
-- | Giảng viên     | gv.lethikim     | 123456@        | GV10294    | GV bộ môn HTTT             |
-- | Sinh viên      | sv.tranvanb     | 123456@        | 4651050002 | SV có lịch học & điểm danh |
-- | Sinh viên      | sv.lethic       | 123456@        | 4651050003 | SV lớp CNTT K46A           |
-- | Sinh viên      | sv.phamminhd    | 123456@        | 4651050004 | SV lớp CNTT K46A           |
-- | Sinh viên      | sv.hoangthie    | 123456@        | 4651050005 | SV lớp CNTT K46B           |
-- | Sinh viên      | sv.vovanf       | 123456@        | 4651050006 | SV lớp CNTT K46B           |
-- | Sinh viên      | sv.chuacolich   | 123456@        | 4651050099 | SV chưa xếp lớp (Test TC_09)|
-- ----------------------------------------------------------------------------
--
-- Cách import vào XAMPP:
--   - Qua phpMyAdmin: mở http://localhost/phpmyadmin -> chọn CSDL `sqas_app` -> tab Import -> chọn file này -> Go.
--   - Qua Terminal (macOS):
--       /Applications/XAMPP/xamppfiles/bin/mysql -u root < database/seed_accounts.sql
-- ============================================================================

SET NAMES utf8mb4;
USE sqas_app;

INSERT INTO users (user_code, username, password_hash, full_name, email, phone, department, role, status)
VALUES
  (
    'ADM001',
    'admin.fit',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Quản trị viên Khoa CNTT',
    'admin.fit@qnu.edu.vn',
    NULL,
    'Khoa Công nghệ Thông tin',
    'admin',
    'active'
  ),
  (
    'GV10293',
    'gv.nguyenvanan',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'TS. Nguyễn Văn An',
    'gv.nguyenvanan@qnu.edu.vn',
    '0914123456',
    'Bộ môn Công nghệ Phần mềm',
    'lecturer',
    'active'
  ),
  (
    'GV10294',
    'gv.lethikim',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'ThS. Lê Thị Kim',
    'gv.lethikim@qnu.edu.vn',
    '0914223344',
    'Bộ môn Hệ thống Thông tin',
    'lecturer',
    'active'
  ),
  (
    '4651050002',
    'sv.tranvanb',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Trần Văn B',
    'sv.tranvanb@student.qnu.edu.vn',
    '0987654321',
    'CNTT K46A',
    'student',
    'active'
  ),
  (
    '4651050003',
    'sv.lethic',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Lê Thị Cẩm',
    'sv.lethic@student.qnu.edu.vn',
    '0987111222',
    'CNTT K46A',
    'student',
    'active'
  ),
  (
    '4651050004',
    'sv.phamminhd',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Phạm Minh Dũng',
    'sv.phamminhd@student.qnu.edu.vn',
    '0987111333',
    'CNTT K46A',
    'student',
    'active'
  ),
  (
    '4651050005',
    'sv.hoangthie',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Hoàng Thị Yến',
    'sv.hoangthie@student.qnu.edu.vn',
    '0987111444',
    'CNTT K46B',
    'student',
    'active'
  ),
  (
    '4651050006',
    'sv.vovanf',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Võ Văn Phúc',
    'sv.vovanf@student.qnu.edu.vn',
    '0987111555',
    'CNTT K46B',
    'student',
    'active'
  ),
  (
    '4651050099',
    'sv.chuacolich',
    '$2a$10$W7hNquBaB15ZBTFh2IuP2OCLRzay8KmteSGIUV594xUR5nF03jf7i',
    'Nguyễn Chưa Có Lịch',
    'sv.chuacolich@student.qnu.edu.vn',
    '0987999000',
    'CNTT K46C',
    'student',
    'active'
  )
ON DUPLICATE KEY UPDATE
  password_hash = VALUES(password_hash),
  full_name = VALUES(full_name),
  email = VALUES(email),
  phone = VALUES(phone),
  department = VALUES(department),
  role = VALUES(role),
  status = VALUES(status);

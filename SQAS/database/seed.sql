-- =====================================================
-- SQAS - Dữ liệu danh mục mẫu (Học kỳ & Môn học)
-- Lưu ý: Không chứa mật khẩu thật hoặc tài khoản demo.
-- Tài khoản quản trị ban đầu được tạo bằng script backend/scripts/seedAdmin.js đọc từ .env
-- =====================================================

USE sqas_app;

INSERT IGNORE INTO semesters (semester_code, name, academic_year, start_date, end_date, is_current) VALUES
  ('HK1-2526', 'Học kỳ 1', '2025-2026', '2025-09-01', '2026-01-15', 0),
  ('HK2-2526', 'Học kỳ 2', '2025-2026', '2026-01-20', '2026-06-30', 1),
  ('HK1-2627', 'Học kỳ 1', '2026-2027', '2026-09-01', '2027-01-15', 0);

INSERT IGNORE INTO subjects (subject_code, name, credits, department, status) VALUES
  ('INT3306', 'Phát triển ứng dụng Web', 3, 'Công nghệ phần mềm', 'active'),
  ('INT2208', 'Cơ sở dữ liệu nâng cao', 3, 'Hệ thống thông tin', 'active'),
  ('INT3110', 'Mạng máy tính & Truyền thông', 4, 'Mạng & An toàn thông tin', 'active'),
  ('INT3208', 'An toàn & Bảo mật thông tin', 3, 'Mạng & An toàn thông tin', 'active'),
  ('INT3401', 'Phát triển ứng dụng di động', 3, 'Công nghệ phần mềm', 'active');

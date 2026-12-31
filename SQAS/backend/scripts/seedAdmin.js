/**
 * Script tạo tài khoản Quản trị viên ban đầu từ file .env
 * Chạy: npm run seed:admin (trong thư mục backend/)
 */
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const db = require('../src/config/db');

async function seedAdmin() {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  const email = (process.env.ADMIN_EMAIL || '').trim();
  const fullName = (process.env.ADMIN_FULLNAME || 'Quản trị viên hệ thống').trim();
  const userCode = (process.env.ADMIN_CODE || 'ADM001').trim();

  if (!username || !password || !email) {
    console.error('Lỗi: Vui lòng cấu hình ADMIN_USERNAME, ADMIN_PASSWORD và ADMIN_EMAIL trong file .env.');
    process.exit(1);
  }

  try {
    const existing = await db.query(
      'SELECT id, username, role FROM users WHERE username = ? OR user_code = ? LIMIT 1',
      [username, userCode]
    );

    const passwordHash = await bcrypt.hash(password, 10);

    if (existing.length) {
      await db.query(
        'UPDATE users SET password_hash = ?, email = ?, full_name = ?, role = "admin", status = "active" WHERE id = ?',
        [passwordHash, email, fullName, existing[0].id]
      );
      console.log(`Đã cập nhật tài khoản quản trị "${username}" (ID: ${existing[0].id}).`);
    } else {
      const res = await db.query(
        `INSERT INTO users (user_code, username, password_hash, full_name, email, department, role, status)
         VALUES (?, ?, ?, ?, ?, 'Khoa Công nghệ Thông tin', 'admin', 'active')`,
        [userCode, username, passwordHash, fullName, email]
      );
      console.log(`Đã tạo mới tài khoản quản trị "${username}" (ID: ${res.insertId}).`);
    }
    process.exit(0);
  } catch (err) {
    console.error('Lỗi khi khởi tạo quản trị viên:', err.message);
    process.exit(1);
  }
}

seedAdmin();

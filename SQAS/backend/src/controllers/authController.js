const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const env = require('../config/env');
const { isNonEmpty, isValidEmail, isValidPhone, sanitizeUser } = require('../utils/validators');
const { logAudit } = require('../services/auditService');

async function login(req, res, next) {
  try {
    const { username, password } = req.body || {};

    if (!isNonEmpty(username) || !isNonEmpty(password)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.',
      });
    }

    const rows = await db.query(
      'SELECT * FROM users WHERE username = ? LIMIT 1',
      [String(username).trim()]
    );

    if (!rows.length) {
      await logAudit({
        action: 'LOGIN_FAILED',
        targetType: 'auth',
        details: { username: String(username).trim(), reason: 'not_found' },
        ipAddress: req.ip,
      });
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không đúng',
      });
    }

    const user = rows[0];
    const match = await bcrypt.compare(String(password), user.password_hash);
    if (!match) {
      await logAudit({
        userId: user.id,
        action: 'LOGIN_FAILED',
        targetType: 'auth',
        details: { username: user.username, reason: 'wrong_password' },
        ipAddress: req.ip,
      });
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không đúng',
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ Quản trị viên.',
      });
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      env.jwt.secret,
      { expiresIn: env.jwt.expiresIn }
    );

    await logAudit({
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      targetType: 'user',
      targetId: user.id,
      details: { role: user.role },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Đăng nhập thành công',
      data: {
        token,
        expiresIn: env.jwt.expiresIn,
        user: sanitizeUser(user),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await logAudit({
      userId: req.user.id,
      action: 'LOGOUT',
      targetType: 'user',
      targetId: req.user.id,
      ipAddress: req.ip,
    });
    return res.json({
      success: true,
      message: 'Đã đăng xuất khỏi hệ thống',
    });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const unreadRows = await db.query(
      'SELECT COUNT(*) AS unreadCount FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    const semRows = await db.query(
      'SELECT id, semester_code, name, academic_year FROM semesters ORDER BY is_current DESC, start_date DESC LIMIT 1'
    );
    return res.json({
      success: true,
      data: {
        user: req.user,
        unreadNotifications: unreadRows[0]?.unreadCount || 0,
        currentSemester: semRows[0] || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { full_name, email, phone, department } = req.body || {};

    if (!isNonEmpty(full_name) || !isNonEmpty(email)) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên và email không được để trống.',
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Địa chỉ email không đúng định dạng.',
      });
    }

    if (!isValidPhone(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại không đúng định dạng.',
      });
    }

    const dupEmail = await db.query(
      'SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1',
      [email.trim(), req.user.id]
    );
    if (dupEmail.length) {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được sử dụng bởi tài khoản khác.',
      });
    }

    await db.query(
      'UPDATE users SET full_name = ?, email = ?, phone = ?, department = ? WHERE id = ?',
      [
        full_name.trim(),
        email.trim(),
        phone ? String(phone).trim() : null,
        department ? String(department).trim() : req.user.department,
        req.user.id,
      ]
    );

    const updated = await db.query(
      'SELECT id, user_code, username, full_name, email, phone, department, role, status FROM users WHERE id = ?',
      [req.user.id]
    );

    await logAudit({
      userId: req.user.id,
      action: 'UPDATE_PROFILE',
      targetType: 'user',
      targetId: req.user.id,
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Cập nhật thông tin cá nhân thành công.',
      data: { user: updated[0] },
    });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!isNonEmpty(currentPassword) || !isNonEmpty(newPassword)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.',
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải có ít nhất 6 ký tự.',
      });
    }

    const rows = await db.query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), rows[0].password_hash);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu hiện tại không chính xác.',
      });
    }

    const newHash = await bcrypt.hash(String(newPassword), 10);
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);

    await logAudit({
      userId: req.user.id,
      action: 'CHANGE_PASSWORD',
      targetType: 'user',
      targetId: req.user.id,
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Đổi mật khẩu thành công.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  logout,
  me,
  updateProfile,
  changePassword,
};

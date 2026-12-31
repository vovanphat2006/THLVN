const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../config/db');

/**
 * Xác thực JWT và nạp thông tin người dùng hiện hành từ CSDL
 * để đảm bảo phân quyền (UC-13) và khóa tài khoản có hiệu lực ngay lập tức.
 */
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwt.secret);
    } catch {
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      });
    }

    const rows = await db.query(
      'SELECT id, user_code, username, full_name, email, phone, department, role, status FROM users WHERE id = ? LIMIT 1',
      [decoded.userId]
    );

    if (!rows.length) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản không tồn tại.',
      });
    }

    const user = rows[0];
    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản đang bị tạm khóa. Vui lòng liên hệ quản trị viên.',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Chưa xác thực người dùng.',
      });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền thực hiện chức năng này.',
      });
    }
    next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
};

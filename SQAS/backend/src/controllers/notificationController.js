const db = require('../config/db');

async function listNotifications(req, res, next) {
  try {
    const { unreadOnly } = req.query;
    let sql = 'SELECT id, title, message, type, is_read, related_url, created_at FROM notifications WHERE user_id = ?';
    const params = [req.user.id];

    if (unreadOnly === 'true') {
      sql += ' AND is_read = 0';
    }
    sql += ' ORDER BY created_at DESC LIMIT 100';

    const items = await db.query(sql, params);
    const unreadCount = items.filter((n) => !n.is_read).length;

    return res.json({
      success: true,
      data: { items, unreadCount },
    });
  } catch (err) {
    next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    const { id } = req.params;
    await db.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
    return res.json({ success: true, message: 'Đã đánh dấu đã đọc.' });
  } catch (err) {
    next(err);
  }
}

async function markAllAsRead(req, res, next) {
  try {
    await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [req.user.id]);
    return res.json({ success: true, message: 'Đã đánh dấu tất cả thông báo là đã đọc.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
};

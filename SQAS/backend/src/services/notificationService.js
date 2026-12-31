const db = require('../config/db');

async function createNotification({ userId, title, message, type = 'info', relatedUrl = null }) {
  try {
    const result = await db.query(
      'INSERT INTO notifications (user_id, title, message, type, related_url) VALUES (?, ?, ?, ?, ?)',
      [userId, title, message, type, relatedUrl]
    );
    return { ok: true, id: result.insertId };
  } catch (err) {
    console.error('[Notification Error]', err.message);
    return { ok: false, error: err.message };
  }
}

module.exports = {
  createNotification,
};

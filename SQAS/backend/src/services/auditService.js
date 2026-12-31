const db = require('../config/db');

async function logAudit({ userId = null, action, targetType = null, targetId = null, details = null, ipAddress = null }) {
  try {
    await db.query(
      'INSERT INTO audit_logs (user_id, action, target_type, target_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?)',
      [
        userId,
        action,
        targetType,
        targetId !== null && targetId !== undefined ? String(targetId) : null,
        details ? JSON.stringify(details) : null,
        ipAddress,
      ]
    );
  } catch (err) {
    console.error('[AuditLog Error]', err.message);
  }
}

module.exports = {
  logAudit,
};

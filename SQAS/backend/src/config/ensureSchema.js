const crypto = require('crypto');
const db = require('./db');
const env = require('./env');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateSessionCode() {
  let suffix = '';
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `SQ-${suffix}`;
}

async function generateUniqueSessionCode() {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const code = generateSessionCode();
    const existing = await db.query('SELECT id FROM sessions WHERE session_code = ? LIMIT 1', [code]);
    if (!existing.length) return code;
  }
  return `SQ-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/**
 * Tự động đồng bộ các cột mới (session_code, trạng thái 'late') vào CSDL đang chạy
 * mà không cần xóa/tạo lại bảng.
 */
async function ensureSchema() {
  const dbName = env.db.database;

  const sessionCodeCol = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'sessions' AND COLUMN_NAME = 'session_code' LIMIT 1`,
    [dbName]
  );

  if (!sessionCodeCol.length) {
    await db.query(
      'ALTER TABLE sessions ADD COLUMN session_code VARCHAR(16) NULL AFTER id, ADD UNIQUE KEY uq_sessions_code (session_code)'
    );
  }

  const missingCodes = await db.query('SELECT id FROM sessions WHERE session_code IS NULL OR session_code = ""');
  for (const row of missingCodes) {
    const code = await generateUniqueSessionCode();
    await db.query('UPDATE sessions SET session_code = ? WHERE id = ?', [code, row.id]);
  }

  const attStatusCol = await db.query(
    `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'attendances' AND COLUMN_NAME = 'status' LIMIT 1`,
    [dbName]
  );
  if (attStatusCol.length && !String(attStatusCol[0].COLUMN_TYPE).includes("'late'")) {
    await db.query(
      "ALTER TABLE attendances MODIFY COLUMN status ENUM('present', 'late', 'excused', 'absent') NOT NULL DEFAULT 'present'"
    );
  }

  const qrPausedCol = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'sessions' AND COLUMN_NAME = 'qr_paused' LIMIT 1`,
    [dbName]
  );
  if (!qrPausedCol.length) {
    await db.query('ALTER TABLE sessions ADD COLUMN qr_paused TINYINT(1) NOT NULL DEFAULT 0 AFTER notes');
  }

  const backupTypeCol = await db.query(
    `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'backups' AND COLUMN_NAME = 'backup_type' LIMIT 1`,
    [dbName]
  );
  if (backupTypeCol.length && !String(backupTypeCol[0].COLUMN_TYPE).includes("'diff'")) {
    await db.query(
      "ALTER TABLE backups MODIFY COLUMN backup_type ENUM('full', 'diff', 'attendance', 'manual') NOT NULL DEFAULT 'full'"
    );
  }

  await db.query(
    `CREATE TABLE IF NOT EXISTS system_settings (
      setting_key VARCHAR(80) PRIMARY KEY,
      setting_value JSON NOT NULL,
      updated_by BIGINT UNSIGNED NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
}

module.exports = {
  ensureSchema,
  generateUniqueSessionCode,
};

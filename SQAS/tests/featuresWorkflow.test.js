const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const bcrypt = require('../backend/node_modules/bcryptjs');
const jwt = require('../backend/node_modules/jsonwebtoken');

const app = require('../backend/src/app');
const db = require('../backend/src/config/db');
const env = require('../backend/src/config/env');
const { ensureSchema } = require('../backend/src/config/ensureSchema');

let server;
let baseUrl;
const createdUserIds = [];
const createdBackupIds = [];
const createdBackupFiles = [];
let createdClassId = null;
let createdSessionId = null;
let lecturerId = null;
let lecturerToken = '';
let studentId = null;
let studentToken = '';
let adminId = null;
let adminToken = '';
let previousBackupSchedule = null;

async function requestJson(urlPath, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

describe('Tích hợp quy trình Pause QR, Khiếu nại SV, Lịch sao lưu & OTP khôi phục', () => {
  before(async () => {
    await ensureSchema();
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const tag = crypto.randomBytes(3).toString('hex');
    const passHash = await bcrypt.hash('TestPass@123', 6);

    const lecRes = await db.query(
      `INSERT INTO users (user_code, username, password_hash, full_name, email, role, status)
       VALUES (?, ?, ?, 'GV Workflow', ?, 'lecturer', 'active')`,
      [`GV_W_${tag}`, `gv_w_${tag}`, passHash, `gvw_${tag}@test.local`]
    );
    lecturerId = lecRes.insertId;
    createdUserIds.push(lecturerId);
    lecturerToken = jwt.sign({ userId: lecturerId, role: 'lecturer' }, env.jwt.secret, { expiresIn: '1h' });

    const stuRes = await db.query(
      `INSERT INTO users (user_code, username, password_hash, full_name, email, role, status)
       VALUES (?, ?, ?, 'SV Workflow', ?, 'student', 'active')`,
      [`SV_W_${tag}`, `sv_w_${tag}`, passHash, `svw_${tag}@test.local`]
    );
    studentId = stuRes.insertId;
    createdUserIds.push(studentId);
    studentToken = jwt.sign({ userId: studentId, role: 'student' }, env.jwt.secret, { expiresIn: '1h' });

    const admRes = await db.query(
      `INSERT INTO users (user_code, username, password_hash, full_name, email, role, status)
       VALUES (?, ?, ?, 'Admin Workflow', ?, 'admin', 'active')`,
      [`AD_W_${tag}`, `ad_w_${tag}`, passHash, `adw_${tag}@test.local`]
    );
    adminId = admRes.insertId;
    createdUserIds.push(adminId);
    adminToken = jwt.sign({ userId: adminId, role: 'admin' }, env.jwt.secret, { expiresIn: '1h' });

    let [sub] = await db.query('SELECT id FROM subjects LIMIT 1');
    if (!sub) {
      const subRes = await db.query(
        `INSERT INTO subjects (subject_code, name, credits, department, status)
         VALUES (?, 'Mon Test Workflow', 3, 'CNTT', 'active')`,
        [`SUB_W_${tag}`]
      );
      sub = { id: subRes.insertId };
    }
    let [sem] = await db.query('SELECT id FROM semesters LIMIT 1');
    if (!sem) {
      const semRes = await db.query(
        `INSERT INTO semesters (semester_code, name, academic_year, start_date, end_date, is_current)
         VALUES (?, 'HK Test', '2025-2026', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 120 DAY), 1)`,
        [`SEM_W_${tag}`]
      );
      sem = { id: semRes.insertId };
    }

    const clsRes = await db.query(
      `INSERT INTO classes (class_code, name, subject_id, semester_id, lecturer_id, room, status)
       VALUES (?, 'Lop Workflow Test', ?, ?, ?, 'B2.101', 'active')`,
      [`CLS_W_${tag}`, sub.id, sem.id, lecturerId]
    );
    createdClassId = clsRes.insertId;

    await db.query('INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)', [createdClassId, studentId]);

    const now = new Date();
    const start = new Date(now.getTime() - 10 * 60 * 1000);
    const end = new Date(now.getTime() + 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    const sessRes = await db.query(
      `INSERT INTO sessions (class_id, title, session_date, start_time, end_time, room, status, created_by)
       VALUES (?, 'Buoi Workflow Test', CURDATE(), ?, ?, 'B2.101', 'active', ?)`,
      [createdClassId, fmt(start), fmt(end), lecturerId]
    );
    createdSessionId = sessRes.insertId;

    const existingSched = await db.query(
      "SELECT setting_value FROM system_settings WHERE setting_key = 'backup_schedule' LIMIT 1"
    );
    previousBackupSchedule = existingSched.length ? existingSched[0].setting_value : null;
  });

  after(async () => {
    if (previousBackupSchedule !== null) {
      await db.query(
        "UPDATE system_settings SET setting_value = ? WHERE setting_key = 'backup_schedule'",
        [typeof previousBackupSchedule === 'string' ? previousBackupSchedule : JSON.stringify(previousBackupSchedule)]
      );
    } else {
      await db.query("DELETE FROM system_settings WHERE setting_key = 'backup_schedule'");
    }
    if (createdBackupIds.length) {
      const ph = createdBackupIds.map(() => '?').join(',');
      await db.query(`DELETE FROM backups WHERE id IN (${ph})`, createdBackupIds);
    }
    for (const filePath of createdBackupFiles) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore cleanup
      }
    }
    if (createdSessionId) {
      await db.query('DELETE FROM sessions WHERE id = ?', [createdSessionId]);
    }
    if (createdClassId) {
      await db.query('DELETE FROM classes WHERE id = ?', [createdClassId]);
    }
    if (createdUserIds.length) {
      const ph = createdUserIds.map(() => '?').join(',');
      await db.query(`DELETE FROM audit_logs WHERE user_id IN (${ph})`, createdUserIds);
      await db.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, createdUserIds);
      await db.query(`DELETE FROM users WHERE id IN (${ph})`, createdUserIds);
    }
    await db.pool.end();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('tạm dừng / tiếp tục quét QR chặn và mở lại điểm danh đúng quy trình', async () => {
    const initialQr = await requestJson(`/api/lecturer/sessions/${createdSessionId}/qr`, { token: lecturerToken });
    assert.equal(initialQr.status, 200);
    assert.equal(initialQr.data.data.active, true);
    const liveToken = initialQr.data.data.qrToken;

    const pauseRes = await requestJson(`/api/lecturer/sessions/${createdSessionId}/toggle-pause`, {
      method: 'POST',
      token: lecturerToken,
    });
    assert.equal(pauseRes.status, 200);
    assert.equal(pauseRes.data.qrPaused, true);

    const pausedQr = await requestJson(`/api/lecturer/sessions/${createdSessionId}/qr`, { token: lecturerToken });
    assert.equal(pausedQr.status, 200);
    assert.equal(pausedQr.data.data.active, false);
    assert.equal(pausedQr.data.data.paused, true);

    const blockedCheckin = await requestJson('/api/student/checkin', {
      method: 'POST',
      token: studentToken,
      body: { qrToken: liveToken },
    });
    assert.equal(blockedCheckin.status, 400);
    assert.equal(blockedCheckin.data.code, 'QR_PAUSED');

    const resumeRes = await requestJson(`/api/lecturer/sessions/${createdSessionId}/toggle-pause`, {
      method: 'POST',
      token: lecturerToken,
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.data.qrPaused, false);

    const okCheckin = await requestJson('/api/student/checkin', {
      method: 'POST',
      token: studentToken,
      body: { qrToken: liveToken },
    });
    assert.equal(okCheckin.status, 200);
    assert.equal(okCheckin.data.success, true);
  });

  it('sinh viên gửi khiếu nại điểm danh tạo thông báo cho giảng viên', async () => {
    const res = await requestJson('/api/student/attendance-complaint', {
      method: 'POST',
      token: studentToken,
      body: {
        sessionId: createdSessionId,
        message: 'Em đã quét QR đúng giờ nhưng mạng chập chờn, nhờ thầy đối chiếu lại.',
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.success, true);

    const notifs = await db.query(
      "SELECT id, title FROM notifications WHERE user_id = ? AND title LIKE '%Phản hồi điểm danh%' ORDER BY id DESC LIMIT 1",
      [lecturerId]
    );
    assert.equal(notifs.length, 1);
  });

  it('admin cấu hình lịch sao lưu, tạo bản sao lưu attendance, cấp OTP & chặn OTP sai', async () => {
    const saveSched = await requestJson('/api/admin/backups/schedule', {
      method: 'POST',
      token: adminToken,
      body: {
        enabled: true,
        frequency: 'weekly',
        runTime: '03:30',
        retentionDays: 14,
        notifyEmail: 'backup@sqas.edu.vn',
      },
    });
    assert.equal(saveSched.status, 200);
    assert.equal(saveSched.data.data.schedule.frequency, 'weekly');
    assert.equal(saveSched.data.data.schedule.runTime, '03:30');

    const getSched = await requestJson('/api/admin/backups/schedule', { token: adminToken });
    assert.equal(getSched.status, 200);
    assert.equal(getSched.data.data.schedule.retentionDays, 14);

    const createBk = await requestJson('/api/admin/backups', {
      method: 'POST',
      token: adminToken,
      body: { backupType: 'attendance' },
    });
    assert.equal(createBk.status, 201);
    assert.equal(createBk.data.data.backupType, 'attendance');
    createdBackupIds.push(createBk.data.data.id);
    createdBackupFiles.push(createBk.data.data.filePath);

    const reqOtp = await requestJson(`/api/admin/backups/${createBk.data.data.id}/request-otp`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(reqOtp.status, 200);
    assert.match(reqOtp.data.data.otpPreview, /^\d{6}$/);

    const badRestore = await requestJson(`/api/admin/backups/${createBk.data.data.id}/restore`, {
      method: 'POST',
      token: adminToken,
      body: { otp: '000000' },
    });
    assert.equal(badRestore.status, 400);

    const exportAudit = await requestJson('/api/admin/backups/audit-logs/export', { token: adminToken });
    assert.equal(exportAudit.status, 200);
    assert.match(exportAudit.headers.get('content-type') || '', /text\/csv/);
  });
});

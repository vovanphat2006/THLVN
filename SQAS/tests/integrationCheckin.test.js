const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const bcrypt = require('../backend/node_modules/bcryptjs');
const jwt = require('../backend/node_modules/jsonwebtoken');

const app = require('../backend/src/app');
const db = require('../backend/src/config/db');
const env = require('../backend/src/config/env');
const { ensureSchema } = require('../backend/src/config/ensureSchema');
const { generateQrPayload } = require('../backend/src/utils/qrToken');

let server;
let baseUrl;
const createdUserIds = [];
let createdClassId = null;
let createdSessionId = null;
let lecturerToken = '';
let outsiderToken = '';
const studentTokens = [];

async function requestJson(urlPath, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Tích hợp quy tắc điểm danh một lần & tải 100 sinh viên đồng thời', () => {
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
       VALUES (?, ?, ?, 'GV Test', ?, 'lecturer', 'active')`,
      [`GV_T_${tag}`, `gv_test_${tag}`, passHash, `gv_${tag}@test.local`]
    );
    const lecturerId = lecRes.insertId;
    createdUserIds.push(lecturerId);
    lecturerToken = jwt.sign({ userId: lecturerId, role: 'lecturer' }, env.jwt.secret, { expiresIn: '1h' });

    const outRes = await db.query(
      `INSERT INTO users (user_code, username, password_hash, full_name, email, role, status)
       VALUES (?, ?, ?, 'SV Ngoai Lop', ?, 'student', 'active')`,
      [`SV_OUT_${tag}`, `sv_out_${tag}`, passHash, `sv_out_${tag}@test.local`]
    );
    createdUserIds.push(outRes.insertId);
    outsiderToken = jwt.sign({ userId: outRes.insertId, role: 'student' }, env.jwt.secret, { expiresIn: '1h' });

    const [sub] = await db.query('SELECT id FROM subjects LIMIT 1');
    const [sem] = await db.query('SELECT id FROM semesters LIMIT 1');

    const clsRes = await db.query(
      `INSERT INTO classes (class_code, name, subject_id, semester_id, lecturer_id, room, status)
       VALUES (?, 'Lop Test Concurrency', ?, ?, ?, 'A1.101', 'active')`,
      [`CLS_T_${tag}`, sub.id, sem.id, lecturerId]
    );
    createdClassId = clsRes.insertId;

    // Tạo 100 sinh viên và ghi danh vào lớp
    for (let i = 1; i <= 100; i += 1) {
      const code = `SV_${tag}_${String(i).padStart(3, '0')}`;
      const uRes = await db.query(
        `INSERT INTO users (user_code, username, password_hash, full_name, email, role, status)
         VALUES (?, ?, ?, ?, ?, 'student', 'active')`,
        [code, code.toLowerCase(), passHash, `Sinh vien ${i}`, `${code.toLowerCase()}@test.local`]
      );
      createdUserIds.push(uRes.insertId);
      await db.query('INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)', [createdClassId, uRes.insertId]);
      studentTokens.push({
        id: uRes.insertId,
        token: jwt.sign({ userId: uRes.insertId, role: 'student' }, env.jwt.secret, { expiresIn: '1h' }),
      });
    }

    const now = new Date();
    const start = new Date(now.getTime() - 10 * 60 * 1000);
    const end = new Date(now.getTime() + 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    const sessRes = await db.query(
      `INSERT INTO sessions (class_id, title, session_date, start_time, end_time, room, status, created_by)
       VALUES (?, 'Buoi Test 100 SV', CURDATE(), ?, ?, 'A1.101', 'active', ?)`,
      [createdClassId, fmt(start), fmt(end), lecturerId]
    );
    createdSessionId = sessRes.insertId;
  });

  after(async () => {
    if (createdSessionId) {
      await db.query('DELETE FROM sessions WHERE id = ?', [createdSessionId]);
    }
    if (createdClassId) {
      await db.query('DELETE FROM classes WHERE id = ?', [createdClassId]);
    }
    if (createdUserIds.length) {
      const placeholders = createdUserIds.map(() => '?').join(',');
      await db.query(`DELETE FROM users WHERE id IN (${placeholders})`, createdUserIds);
    }
    await db.pool.end();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('từ chối mã QR đã hết hạn và sinh viên không thuộc lớp', async () => {
    const expiredQr = generateQrPayload({
      sessionId: createdSessionId,
      rotationSeconds: 45,
      secret: env.qr.hmacSecret,
      nowMs: Date.now() - 60_000,
    });
    const resExpired = await requestJson('/api/student/checkin', {
      method: 'POST',
      token: studentTokens[0].token,
      body: { qrToken: expiredQr.token },
    });
    assert.equal(resExpired.status, 400);
    assert.equal(resExpired.data.message, 'Mã QR đã hết hạn, vui lòng quét mã mới');

    const freshQr = generateQrPayload({
      sessionId: createdSessionId,
      rotationSeconds: 45,
      secret: env.qr.hmacSecret,
    });
    const resOutsider = await requestJson('/api/student/checkin', {
      method: 'POST',
      token: outsiderToken,
      body: { qrToken: freshQr.token },
    });
    assert.equal(resOutsider.status, 403);
  });

  it('xử lý 100 sinh viên điểm danh đồng thời trong < 2 giây và chặn điểm danh trùng lần 2', async () => {
    const qrRes = await requestJson(`/api/lecturer/sessions/${createdSessionId}/qr`, {
      token: lecturerToken,
    });
    assert.equal(qrRes.status, 200);
    assert.equal(qrRes.data.data.active, true);
    const qrToken = qrRes.data.data.qrToken;

    const tStart = Date.now();
    const results = await Promise.all(
      studentTokens.map((st) =>
        requestJson('/api/student/checkin', {
          method: 'POST',
          token: st.token,
          body: { qrToken },
        })
      )
    );
    const elapsedMs = Date.now() - tStart;

    const okCount = results.filter((r) => r.status === 200 && r.data.success).length;
    assert.equal(okCount, 100);
    assert.ok(elapsedMs < 2000, `100 check-in đồng thời mất ${elapsedMs}ms (>= 2000ms)`);

    // Điểm danh lại lần 2 bởi SV đầu tiên -> phải bị chặn (409)
    const dupRes = await requestJson('/api/student/checkin', {
      method: 'POST',
      token: studentTokens[0].token,
      body: { qrToken },
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.data.message, 'Bạn đã điểm danh buổi học này');

    // Giảng viên điểm danh tay cho SV đã quét QR -> cảnh báo trùng (409)
    const manualDup = await requestJson(`/api/lecturer/sessions/${createdSessionId}/manual-attendance`, {
      method: 'POST',
      token: lecturerToken,
      body: { studentId: studentTokens[0].id, status: 'present' },
    });
    assert.equal(manualDup.status, 409);
  });
});

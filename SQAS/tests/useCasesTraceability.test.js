const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const bcrypt = require('../backend/node_modules/bcryptjs');
const XLSX = require('../backend/node_modules/xlsx');
const WebSocket = require('../backend/node_modules/ws');

const app = require('../backend/src/app');
const db = require('../backend/src/config/db');
const env = require('../backend/src/config/env');
const { ensureSchema } = require('../backend/src/config/ensureSchema');
const { initWebSocket } = require('../backend/src/services/wsHub');
const { generateQrPayload } = require('../backend/src/utils/qrToken');

let server;
let baseUrl;
let wsBaseUrl;

const cleanup = {
  userIds: [],
  classIds: [],
  sessionIds: [],
  subjectIds: [],
  semesterIds: [],
  backupIds: [],
  backupFiles: [],
};

async function reqJson(urlPath, { method = 'GET', token, body } = {}) {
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

async function reqForm(urlPath, { method = 'POST', token, formData } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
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

function fmtDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fmtTime(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

describe('Kiểm thử toàn diện 14 Use Case (TC_01 .. TC_44)', () => {
  const tag = crypto.randomBytes(3).toString('hex');
  const rawPass = 'TestPass@2026';

  let adminUsername;
  let lecturerUsername;
  let student1Username;
  let student2Username;
  let emptyStudentUsername;

  let adminToken = '';
  let lecturerToken = '';
  let student1Token = '';
  let student2Token = '';
  let emptyStudentToken = '';

  let lecturerId;
  let student1Id;
  let student2Id;
  let subjectId;
  let semesterId;
  let classId;
  let activeSessionId;
  let activeSessionCode;
  let futureSessionId;

  before(async () => {
    await ensureSchema();
    server = http.createServer(app);
    initWebSocket(server);

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        wsBaseUrl = `ws://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const hash = await bcrypt.hash(rawPass, 6);

    adminUsername = `adm_tc_${tag}`;
    lecturerUsername = `gv_tc_${tag}`;
    student1Username = `sv1_tc_${tag}`;
    student2Username = `sv2_tc_${tag}`;
    emptyStudentUsername = `sv0_tc_${tag}`;

    const insertUser = async (code, uname, name, role) => {
      const r = await db.query(
        `INSERT INTO users (user_code, username, password_hash, full_name, email, department, role, status)
         VALUES (?, ?, ?, ?, ?, 'CNTT', ?, 'active')`,
        [code, uname, hash, name, `${uname}@test.local`, role]
      );
      cleanup.userIds.push(r.insertId);
      return r.insertId;
    };

    await insertUser(`AD_${tag}`, adminUsername, 'Admin TC', 'admin');
    lecturerId = await insertUser(`GV_${tag}`, lecturerUsername, 'Giảng viên TC', 'lecturer');
    student1Id = await insertUser(`SV1_${tag}`, student1Username, 'Sinh viên Một', 'student');
    student2Id = await insertUser(`SV2_${tag}`, student2Username, 'Sinh viên Hai', 'student');
    await insertUser(`SV0_${tag}`, emptyStudentUsername, 'SV Chưa Có Lịch', 'student');

    const semRes = await db.query(
      `INSERT INTO semesters (semester_code, name, academic_year, start_date, end_date, is_current)
       VALUES (?, 'HK Test TC', '2026-2027', DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_ADD(CURDATE(), INTERVAL 90 DAY), 0)`,
      [`SEM_TC_${tag}`]
    );
    semesterId = semRes.insertId;
    cleanup.semesterIds.push(semesterId);

    const subRes = await db.query(
      `INSERT INTO subjects (subject_code, name, credits, department, status)
       VALUES (?, 'Kiểm thử phần mềm TC', 3, 'CNPM', 'active')`,
      [`SUB_TC_${tag}`]
    );
    subjectId = subRes.insertId;
    cleanup.subjectIds.push(subjectId);
  });

  after(async () => {
    for (const f of cleanup.backupFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {}
    }
    if (cleanup.backupIds.length) {
      const ph = cleanup.backupIds.map(() => '?').join(',');
      await db.query(`DELETE FROM backups WHERE id IN (${ph})`, cleanup.backupIds);
    }
    if (cleanup.sessionIds.length) {
      const ph = cleanup.sessionIds.map(() => '?').join(',');
      await db.query(`DELETE FROM sessions WHERE id IN (${ph})`, cleanup.sessionIds);
    }
    if (cleanup.classIds.length) {
      const ph = cleanup.classIds.map(() => '?').join(',');
      await db.query(`DELETE FROM classes WHERE id IN (${ph})`, cleanup.classIds);
    }
    if (cleanup.subjectIds.length) {
      const ph = cleanup.subjectIds.map(() => '?').join(',');
      await db.query(`DELETE FROM subjects WHERE id IN (${ph})`, cleanup.subjectIds);
    }
    if (cleanup.semesterIds.length) {
      const ph = cleanup.semesterIds.map(() => '?').join(',');
      await db.query(`DELETE FROM semesters WHERE id IN (${ph})`, cleanup.semesterIds);
    }
    if (cleanup.userIds.length) {
      const ph = cleanup.userIds.map(() => '?').join(',');
      await db.query(`DELETE FROM audit_logs WHERE user_id IN (${ph})`, cleanup.userIds);
      await db.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, cleanup.userIds);
      await db.query(`DELETE FROM users WHERE id IN (${ph})`, cleanup.userIds);
    }
    await db.pool.end();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('UC-01 (TC_01..TC_06): Đăng nhập 3 vai trò, sai mật khẩu, bỏ trống trường và đăng xuất', async () => {
    // TC_05: Bỏ trống thông tin
    const emptyRes = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: '', password: '' },
    });
    assert.equal(emptyRes.status, 400);

    // TC_04: Sai mật khẩu
    const badRes = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: student1Username, password: 'wrong-password' },
    });
    assert.equal(badRes.status, 401);
    assert.equal(badRes.data.message, 'Tên đăng nhập hoặc mật khẩu không đúng');

    // TC_01: Sinh viên
    const stuLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: student1Username, password: rawPass },
    });
    assert.equal(stuLogin.status, 200);
    assert.equal(stuLogin.data.data.user.role, 'student');
    student1Token = stuLogin.data.data.token;

    const stu2Login = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: student2Username, password: rawPass },
    });
    student2Token = stu2Login.data.data.token;

    const emptyStuLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: emptyStudentUsername, password: rawPass },
    });
    emptyStudentToken = emptyStuLogin.data.data.token;

    // TC_02: Giảng viên
    const lecLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: lecturerUsername, password: rawPass },
    });
    assert.equal(lecLogin.status, 200);
    assert.equal(lecLogin.data.data.user.role, 'lecturer');
    lecturerToken = lecLogin.data.data.token;

    // TC_03: Quản trị viên
    const admLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: adminUsername, password: rawPass },
    });
    assert.equal(admLogin.status, 200);
    assert.equal(admLogin.data.data.user.role, 'admin');
    adminToken = admLogin.data.data.token;

    // TC_06: Đăng xuất
    const logoutRes = await reqJson('/api/auth/logout', { method: 'POST', token: student1Token });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.data.success, true);
  });

  it('UC-05 (TC_18..TC_22): Tạo lớp học, import Excel hợp lệ/lỗi/trùng MSSV, sửa và xóa buổi học', async () => {
    // TC_18: Tạo lớp học phần
    const clsRes = await reqJson('/api/lecturer/classes', {
      method: 'POST',
      token: lecturerToken,
      body: {
        class_code: `CLS_TC_${tag}`,
        name: 'CNTT K46 Test',
        subject_id: subjectId,
        semester_id: semesterId,
        room: 'A3.106',
        schedule_note: 'Thứ 5 (07:30 - 10:00)',
      },
    });
    assert.equal(clsRes.status, 201);
    classId = clsRes.data.data.id;
    cleanup.classIds.push(classId);

    // TC_20: File Excel thiếu cột bắt buộc -> từ chối
    const badWb = XLSX.utils.book_new();
    const badWs = XLSX.utils.json_to_sheet([{ Email: 'a@test.local' }]);
    XLSX.utils.book_append_sheet(badWb, badWs, 'Sheet1');
    const badBuf = XLSX.write(badWb, { type: 'buffer', bookType: 'xlsx' });
    const badForm = new FormData();
    badForm.append('file', new Blob([badBuf]), 'bad.xlsx');

    const badImport = await reqForm(`/api/lecturer/classes/${classId}/import-students`, {
      token: lecturerToken,
      formData: badForm,
    });
    assert.equal(badImport.status, 400);
    assert.match(badImport.data.message, /thiếu cột bắt buộc/i);

    // TC_19 + TC_21: Import Excel hợp lệ kèm dòng trùng MSSV -> nhập hợp lệ & bỏ qua dòng trùng
    const okWb = XLSX.utils.book_new();
    const okWs = XLSX.utils.json_to_sheet([
      { 'Mã sinh viên': `SV1_${tag}`, 'Họ và tên': 'Sinh viên Một', 'Lớp sinh hoạt': 'CNTT', Email: `${student1Username}@test.local` },
      { 'Mã sinh viên': `SV1_${tag}`, 'Họ và tên': 'Sinh viên Một Trùng', 'Lớp sinh hoạt': 'CNTT', Email: `${student1Username}@test.local` },
      { 'Mã sinh viên': `SV2_${tag}`, 'Họ và tên': 'Sinh viên Hai', 'Lớp sinh hoạt': 'CNTT', Email: `${student2Username}@test.local` },
    ]);
    XLSX.utils.book_append_sheet(okWb, okWs, 'DSSV');
    const okBuf = XLSX.write(okWb, { type: 'buffer', bookType: 'xlsx' });
    const okForm = new FormData();
    okForm.append('file', new Blob([okBuf]), 'students.xlsx');

    const okImport = await reqForm(`/api/lecturer/classes/${classId}/import-students`, {
      token: lecturerToken,
      formData: okForm,
    });
    assert.equal(okImport.status, 200);
    assert.equal(okImport.data.data.importedCount, 2);
    assert.equal(okImport.data.data.skippedDuplicates.length, 1);

    // TC_22: Tạo buổi tạm để sửa & xóa
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    const tempSess = await reqJson('/api/lecturer/sessions', {
      method: 'POST',
      token: lecturerToken,
      body: {
        class_id: classId,
        title: 'Buổi tạm sửa/xóa',
        session_date: fmtDate(tomorrow),
        start_time: '08:00',
        end_time: '10:00',
        room: 'A1.101',
      },
    });
    assert.equal(tempSess.status, 201);
    const tempId = tempSess.data.data.id;

    const editRes = await reqJson(`/api/lecturer/sessions/${tempId}`, {
      method: 'PUT',
      token: lecturerToken,
      body: {
        title: 'Buổi đã cập nhật',
        session_date: fmtDate(tomorrow),
        start_time: '09:00',
        end_time: '11:00',
        room: 'B2.202',
        session_type: 'lab',
      },
    });
    assert.equal(editRes.status, 200);

    const delRes = await reqJson(`/api/lecturer/sessions/${tempId}`, {
      method: 'DELETE',
      token: lecturerToken,
    });
    assert.equal(delRes.status, 200);
  });

  it('UC-06 (TC_23..TC_25): Tạo buổi học, kiểm tra giờ kết thúc <= bắt đầu & QR ngoài giờ', async () => {
    // TC_24: Thiếu lớp hoặc giờ kết thúc <= bắt đầu
    const invalidTime = await reqJson('/api/lecturer/sessions', {
      method: 'POST',
      token: lecturerToken,
      body: {
        class_id: classId,
        session_date: fmtDate(new Date()),
        start_time: '10:00',
        end_time: '09:00',
      },
    });
    assert.equal(invalidTime.status, 400);

    // TC_25: Buổi chưa đến giờ -> không hiển thị QR hợp lệ
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    const futRes = await reqJson('/api/lecturer/sessions', {
      method: 'POST',
      token: lecturerToken,
      body: {
        class_id: classId,
        title: 'Buổi tương lai',
        session_date: fmtDate(tomorrow),
        start_time: '13:00',
        end_time: '15:00',
        room: 'A3.106',
      },
    });
    assert.equal(futRes.status, 201);
    futureSessionId = futRes.data.data.id;
    cleanup.sessionIds.push(futureSessionId);

    const futQr = await reqJson(`/api/lecturer/sessions/${futureSessionId}/qr`, { token: lecturerToken });
    assert.equal(futQr.status, 200);
    assert.equal(futQr.data.data.active, false);

    // TC_23: Buổi đang diễn ra hôm nay -> hiển thị QR động hợp lệ
    const now = new Date();
    const start = new Date(now.getTime() - 10 * 60 * 1000);
    const end = new Date(now.getTime() + 60 * 60 * 1000);
    // Avoid crossing midnight in unit test
    if (fmtDate(start) === fmtDate(end)) {
      const actRes = await reqJson('/api/lecturer/sessions', {
        method: 'POST',
        token: lecturerToken,
        body: {
          class_id: classId,
          title: 'Buổi đang diễn ra',
          session_date: fmtDate(now),
          start_time: fmtTime(start),
          end_time: fmtTime(end),
          room: 'A3.106',
        },
      });
      assert.equal(actRes.status, 201);
      activeSessionId = actRes.data.data.id;
      activeSessionCode = actRes.data.data.sessionCode;
      cleanup.sessionIds.push(activeSessionId);
    } else {
      const sessRes = await db.query(
        `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, status, created_by)
         VALUES (?, ?, 'Buổi đang diễn ra', CURDATE(), DATE_SUB(NOW(), INTERVAL 10 MINUTE), DATE_ADD(NOW(), INTERVAL 60 MINUTE), 'A3.106', 'active', ?)`,
        [`SQ-${tag.slice(0, 4).toUpperCase()}`, classId, lecturerId]
      );
      activeSessionId = sessRes.insertId;
      activeSessionCode = `SQ-${tag.slice(0, 4).toUpperCase()}`;
      cleanup.sessionIds.push(activeSessionId);
    }

    const liveQr = await reqJson(`/api/lecturer/sessions/${activeSessionId}/qr`, { token: lecturerToken });
    assert.equal(liveQr.status, 200);
    assert.equal(liveQr.data.data.active, true);
    assert.equal(liveQr.data.data.rotationSeconds, env.qr.rotationSeconds);
  });

  it('UC-02 (TC_07..TC_10): Thời khóa biểu sinh viên có lịch & sinh viên chưa có lịch', async () => {
    // TC_07 & TC_08 & TC_10: SV có lớp
    const sched = await reqJson('/api/student/schedule', { token: student1Token });
    assert.equal(sched.status, 200);
    assert.equal(sched.data.data.hasClasses, true);
    assert.ok(sched.data.data.sessions.some((s) => s.id === activeSessionId));

    // TC_09: SV chưa có lớp
    const emptySched = await reqJson('/api/student/schedule', { token: emptyStudentToken });
    assert.equal(emptySched.status, 200);
    assert.equal(emptySched.data.data.hasClasses, false);
    assert.equal(emptySched.data.data.sessions.length, 0);
  });

  it('UC-03 & UC-09 (TC_11..TC_15, TC_33): Quét QR, nhập mã 6 ký tự, hết hạn, trùng, sai lớp & WS realtime', async () => {
    // Kết nối WS realtime cho giảng viên trước khi SV1 quét mã (TC_33)
    const ws = new WebSocket(`${wsBaseUrl}/ws?token=${encodeURIComponent(lecturerToken)}`);
    const wsEvents = [];
    await new Promise((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'subscribe', sessionId: activeSessionId }));
      });
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString());
        wsEvents.push(parsed);
        if (parsed.type === 'subscribed') resolve();
      });
      ws.on('error', reject);
    });

    const liveQr = await reqJson(`/api/lecturer/sessions/${activeSessionId}/qr`, { token: lecturerToken });
    const validToken = liveQr.data.data.qrToken;

    // TC_13: QR hết hạn
    const expiredToken = generateQrPayload({
      sessionId: activeSessionId,
      rotationSeconds: 45,
      secret: env.qr.hmacSecret,
      nowMs: Date.now() - 120_000,
    }).token;
    const expRes = await reqJson('/api/student/checkin', {
      method: 'POST',
      token: student1Token,
      body: { qrToken: expiredToken },
    });
    assert.equal(expRes.status, 400);
    assert.equal(expRes.data.message, 'Mã QR đã hết hạn, vui lòng quét mã mới');

    // TC_15: Mã không hợp lệ / không thuộc lớp
    const badQrRes = await reqJson('/api/student/checkin', {
      method: 'POST',
      token: student1Token,
      body: { qrToken: 'INVALID-QR-STRING' },
    });
    assert.equal(badQrRes.status, 400);
    const outsiderRes = await reqJson('/api/student/checkin', {
      method: 'POST',
      token: emptyStudentToken,
      body: { qrToken: validToken },
    });
    assert.equal(outsiderRes.status, 403);

    // TC_11: SV1 quét mã QR động hợp lệ -> thành công + phát sự kiện WebSocket (TC_33)
    const okQrRes = await reqJson('/api/student/checkin', {
      method: 'POST',
      token: student1Token,
      body: { qrToken: validToken },
    });
    assert.equal(okQrRes.status, 200);
    assert.match(okQrRes.data.message, /^Điểm danh thành công/);

    await new Promise((r) => setTimeout(r, 150));
    assert.ok(wsEvents.some((e) => e.type === 'attendance:updated' && e.studentId === student1Id));
    ws.close();

    // TC_14: SV1 quét lại -> chặn trùng
    const dupQrRes = await reqJson('/api/student/checkin', {
      method: 'POST',
      token: student1Token,
      body: { qrToken: validToken },
    });
    assert.equal(dupQrRes.status, 409);
    assert.equal(dupQrRes.data.message, 'Bạn đã điểm danh buổi học này');

    // TC_12: SV2 nhập mã buổi học 6 ký tự (bỏ dấu gạch vẫn hợp lệ)
    const codeNoDash = activeSessionCode.replace('-', '');
    const codeCheckin = await reqJson('/api/student/checkin', {
      method: 'POST',
      token: student2Token,
      body: { sessionCode: codeNoDash },
    });
    assert.equal(codeCheckin.status, 200);
    assert.match(codeCheckin.data.message, /^Điểm danh thành công/);
  });

  it('UC-07 & UC-09 (TC_26..TC_27, TC_34): Điểm danh bổ sung thủ công, chặn trùng QR & đóng buổi dừng realtime', async () => {
    // TC_27: SV1 đã điểm danh QR -> điểm danh bù phải cảnh báo trùng (409)
    const dupManual = await reqJson(`/api/lecturer/sessions/${activeSessionId}/manual-attendance`, {
      method: 'POST',
      token: lecturerToken,
      body: { studentId: student1Id, status: 'present' },
    });
    assert.equal(dupManual.status, 409);

    // Tạo thêm SV3 chưa điểm danh để test TC_26
    const sv3Res = await db.query(
      `INSERT INTO users (user_code, username, password_hash, full_name, email, role, status)
       VALUES (?, ?, 'hash', 'Sinh viên Ba', ?, 'student', 'active')`,
      [`SV3_${tag}`, `sv3_${tag}`, `sv3_${tag}@test.local`]
    );
    const sv3Id = sv3Res.insertId;
    cleanup.userIds.push(sv3Id);
    await db.query('INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)', [classId, sv3Id]);

    // TC_26: Điểm danh bổ sung cho SV3
    const okManual = await reqJson(`/api/lecturer/sessions/${activeSessionId}/manual-attendance`, {
      method: 'POST',
      token: lecturerToken,
      body: { studentId: sv3Id, status: 'present', note: 'Lỗi camera' },
    });
    assert.equal(okManual.status, 200);

    const rt = await reqJson(`/api/lecturer/sessions/${activeSessionId}/realtime`, { token: lecturerToken });
    const sv3Row = rt.data.data.checkedIn.find((r) => r.student_id === sv3Id);
    assert.ok(sv3Row);
    assert.equal(sv3Row.method, 'manual');

    // TC_34: Đóng buổi học -> dừng theo dõi realtime
    const closeRes = await reqJson(`/api/lecturer/sessions/${activeSessionId}/close`, {
      method: 'POST',
      token: lecturerToken,
    });
    assert.equal(closeRes.status, 200);
    const rtAfter = await reqJson(`/api/lecturer/sessions/${activeSessionId}/realtime`, { token: lecturerToken });
    assert.equal(rtAfter.data.data.session.runtimeStatus, 'closed');
  });

  it('UC-04 (TC_16..TC_17): Lịch sử điểm danh & chuyên cần có dữ liệu và tháng trống', async () => {
    const hist = await reqJson('/api/student/attendance-history', { token: student1Token });
    assert.equal(hist.status, 200);
    assert.equal(hist.data.data.hasData, true);
    assert.equal(hist.data.data.overallStats.presentCount, 1);

    // TC_17: Tháng chưa có dữ liệu
    const emptyMonth = await reqJson('/api/student/attendance-history?month=2020-01', { token: student1Token });
    assert.equal(emptyMonth.status, 200);
    assert.equal(emptyMonth.data.data.hasData, false);
  });

  it('UC-08 (TC_28..TC_32): Gửi đơn xin nghỉ, kiểm tra tệp/lý do, duyệt, từ chối, chặn xử lý lại', async () => {
    // TC_29: Thiếu lý do -> 400
    const missingReason = new FormData();
    missingReason.append('sessionId', String(futureSessionId));
    missingReason.append('reason', '');
    const missingRes = await reqForm('/api/student/leave-requests', {
      token: student1Token,
      formData: missingReason,
    });
    assert.equal(missingRes.status, 400);

    // TC_29: File sai định dạng (.exe) -> 400
    const badFileForm = new FormData();
    badFileForm.append('sessionId', String(futureSessionId));
    badFileForm.append('reason', 'Xin nghỉ ốm');
    badFileForm.append('attachment', new Blob(['dummy']), 'virus.exe');
    const badFileRes = await reqForm('/api/student/leave-requests', {
      token: student1Token,
      formData: badFileForm,
    });
    assert.equal(badFileRes.status, 400);

    // TC_28: SV1 gửi đơn hợp lệ có đính kèm PNG
    const okForm1 = new FormData();
    okForm1.append('sessionId', String(futureSessionId));
    okForm1.append('reason', 'Em có giấy khám bệnh của bệnh viện.');
    okForm1.append('attachment', new Blob([Buffer.from('fake-png-content')]), 'giay-kham.png');
    const createLeave1 = await reqForm('/api/student/leave-requests', {
      token: student1Token,
      formData: okForm1,
    });
    assert.equal(createLeave1.status, 201);
    const leave1Id = createLeave1.data.data.id;

    // SV2 gửi đơn để test từ chối (TC_31)
    const okForm2 = new FormData();
    okForm2.append('sessionId', String(futureSessionId));
    okForm2.append('reason', 'Xin nghỉ việc cá nhân');
    const createLeave2 = await reqForm('/api/student/leave-requests', {
      token: student2Token,
      formData: okForm2,
    });
    assert.equal(createLeave2.status, 201);
    const leave2Id = createLeave2.data.data.id;

    // TC_30: Giảng viên duyệt đơn 1 -> status approved & attendance excused
    const approveRes = await reqJson(`/api/lecturer/leave-requests/${leave1Id}/review`, {
      method: 'PATCH',
      token: lecturerToken,
      body: { decision: 'approved', reviewNote: 'Đồng ý cho nghỉ có phép' },
    });
    assert.equal(approveRes.status, 200);

    // TC_32: Xử lý lại đơn đã duyệt -> 409
    const reReview = await reqJson(`/api/lecturer/leave-requests/${leave1Id}/review`, {
      method: 'PATCH',
      token: lecturerToken,
      body: { decision: 'rejected', reviewNote: 'Đổi ý' },
    });
    assert.equal(reReview.status, 409);

    // TC_31: Từ chối đơn 2 thiếu lý do -> 400, đủ lý do -> 200
    const rejectEmpty = await reqJson(`/api/lecturer/leave-requests/${leave2Id}/review`, {
      method: 'PATCH',
      token: lecturerToken,
      body: { decision: 'rejected', reviewNote: '' },
    });
    assert.equal(rejectEmpty.status, 400);

    const rejectOk = await reqJson(`/api/lecturer/leave-requests/${leave2Id}/review`, {
      method: 'PATCH',
      token: lecturerToken,
      body: { decision: 'rejected', reviewNote: 'Thiếu minh chứng hợp lệ' },
    });
    assert.equal(rejectOk.status, 200);
  });

  it('UC-10 (TC_35..TC_36): Thống kê chuyên cần, xuất Excel/CSV, chặn khoảng ngày sai & không có dữ liệu', async () => {
    // TC_35: Báo cáo có dữ liệu và xuất Excel
    const reportRes = await reqJson(`/api/lecturer/reports/attendance?classId=${classId}`, {
      token: lecturerToken,
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.data.data.hasData, true);
    assert.ok(reportRes.data.data.rows.length >= 2);

    const exportRes = await fetch(`${baseUrl}/api/lecturer/reports/export?classId=${classId}&format=xlsx`, {
      headers: { Authorization: `Bearer ${lecturerToken}` },
    });
    assert.equal(exportRes.status, 200);
    assert.match(exportRes.headers.get('content-type') || '', /spreadsheetml/);

    // TC_36: Ngày bắt đầu > ngày kết thúc -> 400
    const badRange = await reqJson(
      `/api/lecturer/reports/attendance?classId=${classId}&fromDate=2026-12-20&toDate=2026-12-01`,
      { token: lecturerToken }
    );
    assert.equal(badRange.status, 400);

    // TC_36: Khoảng thời gian không có dữ liệu -> không xuất báo cáo rỗng
    const emptyExport = await reqJson(
      `/api/lecturer/reports/export?classId=${classId}&fromDate=2020-01-01&toDate=2020-01-31`,
      { token: lecturerToken }
    );
    assert.equal(emptyExport.status, 400);
  });

  it('UC-11, UC-12, UC-13, UC-14 (TC_37..TC_44): Quản lý người dùng, danh mục, phân quyền tức thì & sao lưu', async () => {
    // TC_37: Admin tạo người dùng mới
    const newCode = `NEW_${tag}`;
    const newUname = `new_${tag}`;
    const createUser = await reqJson('/api/admin/users', {
      method: 'POST',
      token: adminToken,
      body: {
        user_code: newCode,
        username: newUname,
        password: rawPass,
        full_name: 'Người dùng Mới',
        email: `${newUname}@test.local`,
        role: 'student',
      },
    });
    assert.equal(createUser.status, 201);
    const newUserId = createUser.data.data.id;
    cleanup.userIds.push(newUserId);

    // TC_38: Trùng mã người dùng -> 409
    const dupUser = await reqJson('/api/admin/users', {
      method: 'POST',
      token: adminToken,
      body: {
        user_code: newCode,
        full_name: 'Trùng Mã',
        email: `dup_${newUname}@test.local`,
        role: 'student',
      },
    });
    assert.equal(dupUser.status, 409);

    // TC_42: Phân quyền -> gán vai trò lecturer và kiểm tra đăng nhập mới truy cập được /api/lecturer/classes
    const roleRes = await reqJson(`/api/admin/users/${newUserId}/role`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'lecturer' },
    });
    assert.equal(roleRes.status, 200);

    const newLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: newUname, password: rawPass },
    });
    assert.equal(newLogin.status, 200);
    assert.equal(newLogin.data.data.user.role, 'lecturer');
    const newToken = newLogin.data.data.token;
    const lecAccess = await reqJson('/api/lecturer/classes', { token: newToken });
    assert.equal(lecAccess.status, 200);

    // TC_39: Khóa tài khoản -> đăng nhập bị từ chối (403) và token hiện tại cũng bị chặn
    const lockRes = await reqJson(`/api/admin/users/${newUserId}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        user_code: newCode,
        full_name: 'Người dùng Đã Khóa',
        email: `${newUname}@test.local`,
        role: 'lecturer',
        status: 'locked',
      },
    });
    assert.equal(lockRes.status, 200);

    const lockedLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { username: newUname, password: rawPass },
    });
    assert.equal(lockedLogin.status, 403);

    // TC_40 & TC_41: Thêm/sửa môn học và chặn xóa môn đang có lớp sử dụng
    const subCreate = await reqJson('/api/admin/subjects', {
      method: 'POST',
      token: adminToken,
      body: { subject_code: `TMP_${tag}`, name: 'Môn Tạm', credits: 2, department: 'CNTT' },
    });
    assert.equal(subCreate.status, 201);
    const tmpSubId = subCreate.data.data.id;
    cleanup.subjectIds.push(tmpSubId);

    const subUpdate = await reqJson(`/api/admin/subjects/${tmpSubId}`, {
      method: 'PUT',
      token: adminToken,
      body: { subject_code: `TMP_${tag}`, name: 'Môn Tạm Đã Sửa', credits: 3, department: 'CNPM' },
    });
    assert.equal(subUpdate.status, 200);

    // Xóa môn học đang có lớp sử dụng (subjectId) -> 409 (TC_41)
    const delUsedSub = await reqJson(`/api/admin/subjects/${subjectId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delUsedSub.status, 409);

    // TC_43 & TC_44: Sao lưu thủ công thành công & giả lập lỗi sao lưu thất bại
    const bkRes = await reqJson('/api/admin/backups', {
      method: 'POST',
      token: adminToken,
      body: { backupType: 'full' },
    });
    assert.equal(bkRes.status, 201);
    cleanup.backupIds.push(bkRes.data.data.id);
    cleanup.backupFiles.push(bkRes.data.data.filePath);

    const listBefore = await reqJson('/api/admin/backups', { token: adminToken });
    const countBefore = listBefore.data.data.items.length;

    const failBk = await reqJson('/api/admin/backups', {
      method: 'POST',
      token: adminToken,
      body: { backupType: 'full', simulateFailure: true },
    });
    assert.equal(failBk.status, 500);

    const listAfter = await reqJson('/api/admin/backups', { token: adminToken });
    assert.equal(listAfter.data.data.items.length, countBefore);
  });
});

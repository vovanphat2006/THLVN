const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const db = require('../config/db');
const env = require('../config/env');
const { generateUniqueSessionCode } = require('../config/ensureSchema');
const { generateQrPayload } = require('../utils/qrToken');
const { calculateStudentAttendanceStats } = require('../utils/attendanceStats');
const { formatVnDate, formatVnTime } = require('../utils/dateTime');
const { isNonEmpty, isValidEmail } = require('../utils/validators');
const { logAudit } = require('../services/auditService');
const { broadcastSessionUpdate } = require('../services/wsHub');
const { createNotification } = require('../services/notificationService');

function computeSessionRuntimeStatus(session, now = new Date()) {
  if (session.status === 'cancelled') return 'cancelled';
  if (session.status === 'closed') return 'closed';
  const start = new Date(session.start_time).getTime();
  const end = new Date(session.end_time).getTime();
  const nowMs = now.getTime();
  if (nowMs < start) return 'upcoming';
  if (nowMs > end) return 'closed';
  return 'active';
}

async function getDashboard(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const now = new Date();

    const classes = await db.query(
      `SELECT c.id, c.class_code, c.name, sub.subject_code, sub.name AS subject_name,
              (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS student_count
       FROM classes c
       JOIN subjects sub ON c.subject_id = sub.id
       WHERE c.lecturer_id = ? AND c.status = 'active'`,
      [lecturerId]
    );

    const todaySessions = await db.query(
      `SELECT se.*, c.class_code, c.name AS class_name, sub.subject_code, sub.name AS subject_name,
              (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS total_students,
              (SELECT COUNT(*) FROM attendances a WHERE a.session_id = se.id AND a.status IN ('present', 'late', 'excused')) AS attended_count
       FROM sessions se
       JOIN classes c ON se.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       WHERE c.lecturer_id = ? AND DATE(se.start_time) = CURDATE() AND se.status <> 'cancelled'
       ORDER BY se.start_time ASC`,
      [lecturerId]
    );

    const pendingLeaves = await db.query(
      `SELECT COUNT(*) AS count
       FROM leave_requests lr
       JOIN classes c ON lr.class_id = c.id
       WHERE c.lecturer_id = ? AND lr.status = 'pending'`,
      [lecturerId]
    );

    return res.json({
      success: true,
      data: {
        classesCount: classes.length,
        totalStudentsCount: classes.reduce((acc, c) => acc + Number(c.student_count || 0), 0),
        todaySessionsCount: todaySessions.length,
        pendingLeavesCount: pendingLeaves[0]?.count || 0,
        todaySessions: todaySessions.map((s) => ({
          ...s,
          runtimeStatus: computeSessionRuntimeStatus(s, now),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getCatalogOptions(_req, res, next) {
  try {
    const semesters = await db.query('SELECT id, semester_code, name, academic_year, is_current FROM semesters ORDER BY start_date DESC');
    const subjects = await db.query("SELECT id, subject_code, name, credits, department FROM subjects WHERE status = 'active' ORDER BY subject_code ASC");
    return res.json({ success: true, data: { semesters, subjects } });
  } catch (err) {
    next(err);
  }
}

async function listClasses(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { semesterId, search, status } = req.query;
    const now = new Date();

    let sql = `
      SELECT c.*, sub.subject_code, sub.name AS subject_name, sub.credits,
             sem.semester_code, sem.name AS semester_name, sem.academic_year,
             (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS student_count,
             (SELECT COUNT(*) FROM sessions se WHERE se.class_id = c.id AND se.status <> 'cancelled') AS session_count
      FROM classes c
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN semesters sem ON c.semester_id = sem.id
      WHERE c.lecturer_id = ?
    `;
    const params = [lecturerId];

    if (semesterId) {
      sql += ' AND c.semester_id = ?';
      params.push(semesterId);
    }
    if (status && status !== 'all') {
      sql += ' AND c.status = ?';
      params.push(status);
    }
    if (search && search.trim()) {
      sql += ' AND (c.class_code LIKE ? OR c.name LIKE ? OR sub.name LIKE ? OR sub.subject_code LIKE ?)';
      const q = `%${search.trim()}%`;
      params.push(q, q, q, q);
    }

    sql += ' ORDER BY c.created_at DESC';
    const items = await db.query(sql, params);

    if (items.length) {
      const classIds = items.map((c) => c.id);
      const placeholders = classIds.map(() => '?').join(',');
      const sessRows = await db.query(
        `SELECT se.id, se.class_id, se.session_date, se.start_time, se.end_time, se.status,
                (SELECT COUNT(*) FROM attendances a WHERE a.session_id = se.id AND a.status IN ('present', 'late', 'excused')) AS attended_count
         FROM sessions se
         WHERE se.class_id IN (${placeholders}) AND se.status <> 'cancelled'
         ORDER BY se.start_time DESC`,
        classIds
      );

      for (const cls of items) {
        const clsSess = sessRows.filter((s) => s.class_id === cls.id);
        const activeSess = clsSess.find((s) => computeSessionRuntimeStatus(s, now) === 'active');
        const todaySess = clsSess.find((s) => {
          const d = new Date(s.start_time);
          return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate()
          );
        });
        const closedSess = clsSess.filter((s) => computeSessionRuntimeStatus(s, now) === 'closed');
        const totalExpected = closedSess.length * Number(cls.student_count || 0);
        const totalAttended = closedSess.reduce((acc, s) => acc + Number(s.attended_count || 0), 0);
        cls.attendanceRate = totalExpected > 0 ? Math.round((totalAttended / totalExpected) * 100) : null;
        cls.closedSessionsCount = closedSess.length;
        cls.activeSessionId = activeSess?.id || todaySess?.id || clsSess[0]?.id || null;
        cls.isLiveNow = Boolean(activeSess);
        cls.latestSession = clsSess[0] || null;
      }
    }

    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
}

async function createClass(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { class_code, name, subject_id, semester_id, room, schedule_note } = req.body || {};

    if (!isNonEmpty(class_code) || !isNonEmpty(name) || !subject_id || !semester_id) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mã lớp, tên lớp, môn học và học kỳ.',
      });
    }

    const dup = await db.query('SELECT id FROM classes WHERE class_code = ? LIMIT 1', [class_code.trim()]);
    if (dup.length) {
      return res.status(409).json({
        success: false,
        message: 'Mã lớp học phần đã tồn tại.',
      });
    }

    const result = await db.query(
      `INSERT INTO classes (class_code, name, subject_id, semester_id, lecturer_id, room, schedule_note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        class_code.trim(),
        name.trim(),
        subject_id,
        semester_id,
        lecturerId,
        room ? room.trim() : null,
        schedule_note ? schedule_note.trim() : null,
      ]
    );

    await logAudit({
      userId: lecturerId,
      action: 'CREATE_CLASS',
      targetType: 'class',
      targetId: result.insertId,
      details: { class_code: class_code.trim(), name: name.trim() },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo lớp học thành công.',
      data: { id: result.insertId },
    });
  } catch (err) {
    next(err);
  }
}

async function updateClass(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;
    const { name, subject_id, semester_id, room, schedule_note, status } = req.body || {};

    const existing = await db.query('SELECT id FROM classes WHERE id = ? AND lecturer_id = ? LIMIT 1', [id, lecturerId]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học hoặc bạn không có quyền.' });
    }

    if (!isNonEmpty(name) || !subject_id || !semester_id) {
      return res.status(400).json({ success: false, message: 'Tên lớp, môn học và học kỳ không được để trống.' });
    }

    await db.query(
      `UPDATE classes SET name = ?, subject_id = ?, semester_id = ?, room = ?, schedule_note = ?, status = ?
       WHERE id = ?`,
      [
        name.trim(),
        subject_id,
        semester_id,
        room ? room.trim() : null,
        schedule_note ? schedule_note.trim() : null,
        status || 'active',
        id,
      ]
    );

    return res.json({ success: true, message: 'Cập nhật thông tin lớp học thành công.' });
  } catch (err) {
    next(err);
  }
}

async function deleteClass(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const existing = await db.query('SELECT id FROM classes WHERE id = ? AND lecturer_id = ? LIMIT 1', [id, lecturerId]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học.' });
    }

    const sessions = await db.query('SELECT id FROM sessions WHERE class_id = ? LIMIT 1', [id]);
    if (sessions.length) {
      return res.status(409).json({
        success: false,
        message: 'Lớp học đã có buổi học liên quan, không thể xóa.',
      });
    }

    await db.query('DELETE FROM classes WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Đã xóa lớp học.' });
  } catch (err) {
    next(err);
  }
}

async function getClassDetail(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const rows = await db.query(
      `SELECT c.*, sub.subject_code, sub.name AS subject_name, sub.credits,
              sem.semester_code, sem.name AS semester_name, sem.academic_year
       FROM classes c
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN semesters sem ON c.semester_id = sem.id
       WHERE c.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học.' });
    }

    const students = await db.query(
      `SELECT u.id, u.user_code, u.username, u.full_name, u.email, u.phone, u.department, ce.enrolled_at
       FROM class_enrollments ce
       JOIN users u ON ce.student_id = u.id
       WHERE ce.class_id = ?
       ORDER BY u.user_code ASC`,
      [id]
    );

    const now = new Date();
    const sessions = await db.query(
      `SELECT se.*,
              (SELECT COUNT(*) FROM attendances a WHERE a.session_id = se.id AND a.status IN ('present', 'late', 'excused')) AS attended_count
       FROM sessions se
       WHERE se.class_id = ?
       ORDER BY se.start_time DESC`,
      [id]
    );

    return res.json({
      success: true,
      data: {
        classInfo: rows[0],
        students,
        sessions: sessions.map((s) => ({
          ...s,
          runtimeStatus: computeSessionRuntimeStatus(s, now),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function addStudentToClass(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;
    const { student_code, full_name, email, department } = req.body || {};

    const cls = await db.query('SELECT id FROM classes WHERE id = ? AND lecturer_id = ? LIMIT 1', [id, lecturerId]);
    if (!cls.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học.' });
    }

    if (!isNonEmpty(student_code)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập mã sinh viên.' });
    }

    const code = student_code.trim();
    const existingUsers = await db.query('SELECT id, role, full_name FROM users WHERE user_code = ? LIMIT 1', [code]);

    let studentId;
    if (existingUsers.length) {
      if (existingUsers[0].role !== 'student') {
        return res.status(400).json({
          success: false,
          message: `Mã ${code} thuộc tài khoản không phải sinh viên.`,
        });
      }
      studentId = existingUsers[0].id;
    } else {
      if (!isNonEmpty(full_name)) {
        return res.status(400).json({
          success: false,
          message: 'Sinh viên chưa có trong hệ thống. Vui lòng nhập thêm Họ và tên để tạo tài khoản.',
        });
      }
      const userEmail = isNonEmpty(email) ? email.trim() : `${code.toLowerCase()}@student.qnu.edu.vn`;
      if (!isValidEmail(userEmail)) {
        return res.status(400).json({ success: false, message: 'Email sinh viên không hợp lệ.' });
      }
      const randomPass = '123456@';
      const passHash = await bcrypt.hash(randomPass, 10);
      const insertUser = await db.query(
        `INSERT INTO users (user_code, username, password_hash, full_name, email, department, role, status)
         VALUES (?, ?, ?, ?, ?, ?, 'student', 'active')`,
        [code, code.toLowerCase(), passHash, full_name.trim(), userEmail, department ? department.trim() : null]
      );
      studentId = insertUser.insertId;
    }

    try {
      await db.query('INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)', [id, studentId]);
    } catch (e) {
      if (e && e.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          success: false,
          message: `Mã sinh viên ${code} đã có trong lớp học này (trùng lặp).`,
        });
      }
      throw e;
    }

    return res.status(201).json({
      success: true,
      message: `Đã thêm sinh viên ${code} vào lớp.`,
    });
  } catch (err) {
    next(err);
  }
}

async function removeStudentFromClass(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id, studentId } = req.params;

    const cls = await db.query('SELECT id FROM classes WHERE id = ? AND lecturer_id = ? LIMIT 1', [id, lecturerId]);
    if (!cls.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học.' });
    }

    await db.query('DELETE FROM class_enrollments WHERE class_id = ? AND student_id = ?', [id, studentId]);
    return res.json({ success: true, message: 'Đã xóa sinh viên khỏi lớp.' });
  } catch (err) {
    next(err);
  }
}

function downloadImportTemplate(_req, res) {
  const sampleRows = [
    {
      'Mã sinh viên': '4651050001',
      'Họ và tên': 'Nguyễn Minh Anh',
      'Lớp sinh hoạt': 'CNTT K46A',
      'Email': '4651050001@student.qnu.edu.vn',
    },
    {
      'Mã sinh viên': '4651050002',
      'Họ và tên': 'Trần Quốc Bảo',
      'Lớp sinh hoạt': 'CNTT K46A',
      'Email': '4651050002@student.qnu.edu.vn',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 16 }, { wch: 26 }, { wch: 16 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSachSinhVien');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="SQAS_Mau_Danh_Sach_Sinh_Vien.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

function pickField(row, candidates) {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const found = keys.find((k) => k.trim().toLowerCase() === cand.toLowerCase());
    if (found && row[found] !== undefined && row[found] !== null) {
      return String(row[found]).trim();
    }
  }
  return '';
}

async function importStudentsFromExcel(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const cls = await db.query('SELECT id FROM classes WHERE id = ? AND lecturer_id = ? LIMIT 1', [id, lecturerId]);
    if (!cls.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học.' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn tệp Excel hoặc CSV.' });
    }

    let rows;
    try {
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        return res.status(400).json({ success: false, message: 'File Excel không có dữ liệu. Vui lòng chọn lại file.' });
      }
      rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
    } catch {
      return res.status(400).json({ success: false, message: 'File Excel sai định dạng. Vui lòng chọn lại file.' });
    }

    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'File Excel không có dòng dữ liệu nào. Vui lòng chọn lại file.' });
    }

    // Kiểm tra cột bắt buộc
    const firstHeaders = Object.keys(rows[0]).map((h) => h.trim().toLowerCase());
    const codeCandidates = ['mã sinh viên', 'ma sinh vien', 'mssv', 'student_code', 'ma_sv'];
    const nameCandidates = ['họ và tên', 'ho va ten', 'họ tên', 'ho ten', 'full_name', 'fullname'];

    const hasCodeCol = firstHeaders.some((h) => codeCandidates.includes(h));
    const hasNameCol = firstHeaders.some((h) => nameCandidates.includes(h));

    if (!hasCodeCol || !hasNameCol) {
      return res.status(400).json({
        success: false,
        message: 'File Excel thiếu cột bắt buộc ("Mã sinh viên" và "Họ và tên"). Vui lòng tải file mẫu và chọn lại file.',
      });
    }

    const existingEnrolled = await db.query(
      `SELECT u.user_code FROM class_enrollments ce JOIN users u ON ce.student_id = u.id WHERE ce.class_id = ?`,
      [id]
    );
    const enrolledCodeSet = new Set(existingEnrolled.map((r) => r.user_code.toUpperCase()));
    const seenInFile = new Set();

    let importedCount = 0;
    const skippedDuplicates = [];
    const warnings = [];

    for (let idx = 0; idx < rows.length; idx += 1) {
      const row = rows[idx];
      const rowNum = idx + 2;
      const studentCode = pickField(row, ['Mã sinh viên', 'Ma sinh vien', 'MSSV', 'student_code', 'ma_sv']);
      const fullName = pickField(row, ['Họ và tên', 'Ho va ten', 'Họ tên', 'Ho ten', 'full_name', 'fullname']);
      const department = pickField(row, ['Lớp sinh hoạt', 'Lop sinh hoat', 'Lớp', 'Lop', 'department']);
      const emailRaw = pickField(row, ['Email', 'email']);

      if (!studentCode || !fullName) {
        warnings.push(`Dòng ${rowNum}: Thiếu mã sinh viên hoặc họ tên, đã bỏ qua.`);
        continue;
      }

      const upperCode = studentCode.toUpperCase();
      if (seenInFile.has(upperCode)) {
        skippedDuplicates.push({ row: rowNum, studentCode, reason: 'Trùng mã sinh viên trong file' });
        continue;
      }
      seenInFile.add(upperCode);

      if (enrolledCodeSet.has(upperCode)) {
        skippedDuplicates.push({ row: rowNum, studentCode, reason: 'Sinh viên đã có trong lớp' });
        continue;
      }

      const existingUsers = await db.query('SELECT id, role FROM users WHERE user_code = ? LIMIT 1', [studentCode]);
      let studentId;

      if (existingUsers.length) {
        if (existingUsers[0].role !== 'student') {
          warnings.push(`Dòng ${rowNum}: Mã ${studentCode} không phải vai trò sinh viên, đã bỏ qua.`);
          continue;
        }
        studentId = existingUsers[0].id;
      } else {
        const email = emailRaw && isValidEmail(emailRaw) ? emailRaw : `${studentCode.toLowerCase()}@student.qnu.edu.vn`;
        const randomPass = '123456@';
        const passHash = await bcrypt.hash(randomPass, 10);

        try {
          const userRes = await db.query(
            `INSERT INTO users (user_code, username, password_hash, full_name, email, department, role, status)
             VALUES (?, ?, ?, ?, ?, ?, 'student', 'active')`,
            [studentCode, studentCode.toLowerCase(), passHash, fullName, email, department || null]
          );
          studentId = userRes.insertId;
        } catch (errInsert) {
          warnings.push(`Dòng ${rowNum}: Không thể tạo tài khoản cho ${studentCode} (trùng username hoặc email).`);
          continue;
        }
      }

      await db.query('INSERT IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)', [id, studentId]);
      enrolledCodeSet.add(upperCode);
      importedCount += 1;
    }

    await logAudit({
      userId: lecturerId,
      action: 'IMPORT_STUDENTS',
      targetType: 'class',
      targetId: id,
      details: { importedCount, skippedDuplicatesCount: skippedDuplicates.length },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: `Đã nhập ${importedCount} sinh viên vào lớp.${skippedDuplicates.length ? ` Bỏ qua ${skippedDuplicates.length} dòng trùng.` : ''}`,
      data: {
        importedCount,
        skippedDuplicates,
        warnings,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function listSessions(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { classId } = req.query;
    const now = new Date();

    let sql = `
      SELECT se.*, c.class_code, c.name AS class_name, sub.subject_code, sub.name AS subject_name,
             (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS total_students,
             (SELECT COUNT(*) FROM attendances a WHERE a.session_id = se.id AND a.status IN ('present', 'late', 'excused')) AS attended_count
      FROM sessions se
      JOIN classes c ON se.class_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      WHERE c.lecturer_id = ?
    `;
    const params = [lecturerId];

    if (classId) {
      sql += ' AND se.class_id = ?';
      params.push(classId);
    }

    sql += ' ORDER BY se.start_time DESC';
    const rows = await db.query(sql, params);

    return res.json({
      success: true,
      data: {
        items: rows.map((r) => ({
          ...r,
          runtimeStatus: computeSessionRuntimeStatus(r, now),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function createSession(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { class_id, title, session_date, start_time, end_time, room, session_type, notes } = req.body || {};

    if (!class_id || !session_date || !start_time || !end_time) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn lớp học, ngày học, giờ bắt đầu và giờ kết thúc.',
      });
    }

    const cls = await db.query('SELECT id, room FROM classes WHERE id = ? AND lecturer_id = ? LIMIT 1', [class_id, lecturerId]);
    if (!cls.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lớp học.' });
    }

    const startDt = new Date(`${session_date}T${start_time}`);
    const endDt = new Date(`${session_date}T${end_time}`);

    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
      return res.status(400).json({ success: false, message: 'Ngày hoặc giờ học không hợp lệ.' });
    }

    if (endDt <= startDt) {
      return res.status(400).json({
        success: false,
        message: 'Giờ kết thúc phải sau giờ bắt đầu.',
      });
    }

    const enrolledCount = await db.query('SELECT COUNT(*) AS count FROM class_enrollments WHERE class_id = ?', [class_id]);
    if ((enrolledCount[0]?.count || 0) === 0) {
      return res.status(400).json({
        success: false,
        message: 'Lớp học chưa có sinh viên nào. Vui lòng thêm sinh viên trước khi tạo buổi điểm danh.',
      });
    }

    const now = new Date();
    const initialStatus = now >= startDt && now <= endDt ? 'active' : 'scheduled';
    const sessionCode = await generateUniqueSessionCode();

    const result = await db.query(
      `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, notes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sessionCode,
        class_id,
        title ? title.trim() : null,
        session_date,
        `${session_date} ${start_time.length === 5 ? `${start_time}:00` : start_time}`,
        `${session_date} ${end_time.length === 5 ? `${end_time}:00` : end_time}`,
        room ? room.trim() : cls[0].room,
        session_type === 'lab' ? 'lab' : 'theory',
        notes ? notes.trim() : null,
        initialStatus,
        lecturerId,
      ]
    );

    await logAudit({
      userId: lecturerId,
      action: 'CREATE_SESSION',
      targetType: 'session',
      targetId: result.insertId,
      details: { class_id, sessionCode, session_date, start_time, end_time },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: `Tạo buổi học thành công (Mã buổi học: ${sessionCode}).`,
      data: { id: result.insertId, sessionCode },
    });
  } catch (err) {
    next(err);
  }
}

async function updateSession(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;
    const { title, session_date, start_time, end_time, room, session_type, notes, status } = req.body || {};

    const existing = await db.query(
      `SELECT se.id FROM sessions se JOIN classes c ON se.class_id = c.id WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    if (!session_date || !start_time || !end_time) {
      return res.status(400).json({ success: false, message: 'Ngày và khung giờ học không được để trống.' });
    }

    const startDt = new Date(`${session_date}T${start_time}`);
    const endDt = new Date(`${session_date}T${end_time}`);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime()) || endDt <= startDt) {
      return res.status(400).json({ success: false, message: 'Giờ kết thúc phải sau giờ bắt đầu.' });
    }

    const now = new Date();
    let nextStatus = status || 'scheduled';
    if (nextStatus !== 'cancelled' && nextStatus !== 'closed') {
      nextStatus = now >= startDt && now <= endDt ? 'active' : 'scheduled';
    }

    await db.query(
      `UPDATE sessions
       SET title = ?, session_date = ?, start_time = ?, end_time = ?, room = ?, session_type = ?, notes = ?, status = ?
       WHERE id = ?`,
      [
        title ? title.trim() : null,
        session_date,
        `${session_date} ${start_time.length === 5 ? `${start_time}:00` : start_time}`,
        `${session_date} ${end_time.length === 5 ? `${end_time}:00` : end_time}`,
        room ? room.trim() : null,
        session_type === 'lab' ? 'lab' : 'theory',
        notes ? notes.trim() : null,
        nextStatus,
        id,
      ]
    );

    return res.json({ success: true, message: 'Cập nhật buổi học thành công.' });
  } catch (err) {
    next(err);
  }
}

async function deleteSession(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const existing = await db.query(
      `SELECT se.id FROM sessions se JOIN classes c ON se.class_id = c.id WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    await db.query('DELETE FROM sessions WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Đã xóa buổi học.' });
  } catch (err) {
    next(err);
  }
}

async function getSessionQr(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const rows = await db.query(
      `SELECT se.*, c.class_code, c.name AS class_name, sub.subject_code, sub.name AS subject_name
       FROM sessions se
       JOIN classes c ON se.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    const session = rows[0];
    if (!session.session_code) {
      session.session_code = await generateUniqueSessionCode();
      await db.query('UPDATE sessions SET session_code = ? WHERE id = ?', [session.session_code, session.id]);
    }
    const now = new Date();
    const runtimeStatus = computeSessionRuntimeStatus(session, now);

    if (runtimeStatus !== 'active' || session.qr_paused) {
      return res.json({
        success: true,
        data: {
          active: false,
          paused: Boolean(session.qr_paused && runtimeStatus === 'active'),
          runtimeStatus,
          session,
          sessionCode: session.session_code,
          rotationSeconds: env.qr.rotationSeconds,
          message:
            session.qr_paused && runtimeStatus === 'active'
              ? 'Mã QR đang được giảng viên tạm dừng quét. Nhấn Tiếp tục để phát lại mã QR.'
              : runtimeStatus === 'upcoming'
                ? 'Chưa đến giờ điểm danh. Mã QR chỉ hiển thị trong khung giờ điểm danh.'
                : 'Đã hết giờ điểm danh hoặc buổi học đã đóng. Mã QR đã hết hiệu lực.',
        },
      });
    }

    const qr = generateQrPayload({
      sessionId: session.id,
      rotationSeconds: env.qr.rotationSeconds,
      secret: env.qr.hmacSecret,
      nowMs: now.getTime(),
    });

    return res.json({
      success: true,
      data: {
        active: true,
        runtimeStatus: 'active',
        session,
        sessionCode: session.session_code,
        qrToken: qr.token,
        issuedAt: qr.issuedAt,
        expiresAt: qr.expiresAt,
        rotationSeconds: qr.rotationSeconds,
        serverTime: now.getTime(),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function closeSession(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const rows = await db.query(
      `SELECT se.id FROM sessions se JOIN classes c ON se.class_id = c.id WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    await db.query("UPDATE sessions SET status = 'closed', qr_paused = 0 WHERE id = ?", [id]);
    broadcastSessionUpdate(id, { event: 'session_closed' });

    return res.json({ success: true, message: 'Đã đóng phiên điểm danh buổi học.' });
  } catch (err) {
    next(err);
  }
}

async function togglePauseSession(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const rows = await db.query(
      `SELECT se.id, se.qr_paused, se.start_time, se.end_time, se.status
       FROM sessions se
       JOIN classes c ON se.class_id = c.id
       WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    const session = rows[0];
    if (computeSessionRuntimeStatus(session, new Date()) !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể tạm dừng hoặc tiếp tục buổi học đang diễn ra.',
      });
    }

    const nextPaused = session.qr_paused ? 0 : 1;
    await db.query('UPDATE sessions SET qr_paused = ? WHERE id = ?', [nextPaused, id]);
    broadcastSessionUpdate(id, { event: nextPaused ? 'qr_paused' : 'qr_resumed', qrPaused: Boolean(nextPaused) });

    await logAudit({
      userId: lecturerId,
      action: nextPaused ? 'PAUSE_SESSION_QR' : 'RESUME_SESSION_QR',
      targetType: 'session',
      targetId: id,
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      qrPaused: Boolean(nextPaused),
      message: nextPaused ? 'Đã tạm dừng quét QR cho buổi học.' : 'Đã tiếp tục phát mã QR điểm danh.',
    });
  } catch (err) {
    next(err);
  }
}

async function getRealtimeAttendance(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;

    const rows = await db.query(
      `SELECT se.*, c.class_code, c.name AS class_name, sub.subject_code, sub.name AS subject_name
       FROM sessions se
       JOIN classes c ON se.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    const session = rows[0];
    const now = new Date();
    const runtimeStatus = computeSessionRuntimeStatus(session, now);

    const roster = await db.query(
      `SELECT u.id AS student_id, u.user_code, u.full_name, u.department, u.email,
              a.id AS attendance_id, a.status, a.method, a.checked_in_at, a.note
       FROM class_enrollments ce
       JOIN users u ON ce.student_id = u.id
       LEFT JOIN attendances a ON a.session_id = ? AND a.student_id = u.id
       WHERE ce.class_id = ?
       ORDER BY u.user_code ASC`,
      [id, session.class_id]
    );

    const checkedIn = roster.filter((r) => ['present', 'late', 'excused'].includes(r.status));
    const notCheckedIn = roster.filter((r) => !['present', 'late', 'excused'].includes(r.status));

    return res.json({
      success: true,
      data: {
        session: {
          ...session,
          runtimeStatus,
        },
        summary: {
          totalStudents: roster.length,
          checkedInCount: checkedIn.length,
          notCheckedInCount: notCheckedIn.length,
          presentCount: roster.filter((r) => r.status === 'present').length,
          lateCount: roster.filter((r) => r.status === 'late').length,
          excusedCount: roster.filter((r) => r.status === 'excused').length,
        },
        checkedIn,
        notCheckedIn,
        roster,
        syncedAt: now.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function manualAttendance(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;
    const { studentId, status = 'present', note } = req.body || {};

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn sinh viên.' });
    }

    const rows = await db.query(
      `SELECT se.id, se.class_id FROM sessions se JOIN classes c ON se.class_id = c.id WHERE se.id = ? AND c.lecturer_id = ? LIMIT 1`,
      [id, lecturerId]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy buổi học.' });
    }

    const enrolled = await db.query(
      'SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ? LIMIT 1',
      [rows[0].class_id, studentId]
    );
    if (!enrolled.length) {
      return res.status(400).json({ success: false, message: 'Sinh viên không thuộc lớp học này.' });
    }

    const existing = await db.query(
      'SELECT id, status, method FROM attendances WHERE session_id = ? AND student_id = ? LIMIT 1',
      [id, studentId]
    );

    if (existing.length && existing[0].method === 'qr' && ['present', 'late'].includes(existing[0].status)) {
      return res.status(409).json({
        success: false,
        message: 'Sinh viên đã điểm danh bằng mã QR trước đó, không thể ghi nhận trùng lặp.',
      });
    }

    const now = new Date();
    const targetStatus = ['present', 'late', 'absent', 'excused'].includes(status) ? status : 'present';
    const hasCheckinTime = targetStatus === 'present' || targetStatus === 'late';

    if (existing.length) {
      await db.query(
        `UPDATE attendances SET status = ?, method = 'manual', checked_in_at = ?, marked_by = ?, note = ? WHERE id = ?`,
        [targetStatus, hasCheckinTime ? now : null, lecturerId, note ? note.trim() : null, existing[0].id]
      );
    } else {
      await db.query(
        `INSERT INTO attendances (session_id, student_id, status, method, checked_in_at, marked_by, note)
         VALUES (?, ?, ?, 'manual', ?, ?, ?)`,
        [id, studentId, targetStatus, hasCheckinTime ? now : null, lecturerId, note ? note.trim() : null]
      );
    }

    broadcastSessionUpdate(id, {
      event: 'manual_update',
      studentId: Number(studentId),
      status: targetStatus,
      method: 'manual',
    });

    await logAudit({
      userId: lecturerId,
      action: 'MANUAL_ATTENDANCE',
      targetType: 'session',
      targetId: id,
      details: { studentId, status: targetStatus },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Đã cập nhật điểm danh thủ công thành công.',
    });
  } catch (err) {
    next(err);
  }
}

async function listLeaveRequests(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const { status, classId, semesterId } = req.query;

    let sql = `
      SELECT lr.*, u.user_code AS student_code, u.full_name AS student_name, u.department AS student_department,
             c.class_code, c.name AS class_name, c.semester_id,
             sem.name AS semester_name, sem.academic_year,
             sub.name AS subject_name,
             se.session_date, se.start_time, se.end_time, COALESCE(se.room, c.room) AS room
      FROM leave_requests lr
      JOIN classes c ON lr.class_id = c.id
      JOIN semesters sem ON c.semester_id = sem.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN users u ON lr.student_id = u.id
      JOIN sessions se ON lr.session_id = se.id
      WHERE c.lecturer_id = ?
    `;
    const params = [lecturerId];

    if (semesterId) {
      sql += ' AND c.semester_id = ?';
      params.push(semesterId);
    }
    if (classId) {
      sql += ' AND lr.class_id = ?';
      params.push(classId);
    }
    if (status && status !== 'all') {
      sql += ' AND lr.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY lr.created_at DESC';
    const items = await db.query(sql, params);

    let countSql = `
      SELECT lr.status, COUNT(*) AS cnt
      FROM leave_requests lr
      JOIN classes c ON lr.class_id = c.id
      WHERE c.lecturer_id = ?
    `;
    const countParams = [lecturerId];
    if (semesterId) {
      countSql += ' AND c.semester_id = ?';
      countParams.push(semesterId);
    }
    if (classId) {
      countSql += ' AND lr.class_id = ?';
      countParams.push(classId);
    }
    countSql += ' GROUP BY lr.status';
    const countRows = await db.query(countSql, countParams);
    const counts = { all: 0, pending: 0, approved: 0, rejected: 0, cancelled: 0 };
    for (const r of countRows) {
      counts[r.status] = Number(r.cnt);
      counts.all += Number(r.cnt);
    }

    return res.json({ success: true, data: { items, counts } });
  } catch (err) {
    next(err);
  }
}

async function batchApproveVerifiedLeaves(req, res, next) {
  const conn = await db.pool.getConnection();
  try {
    const lecturerId = req.user.id;
    await conn.beginTransaction();

    const [pendingWithFile] = await conn.execute(
      `SELECT lr.*, c.class_code, sub.name AS subject_name, se.session_date
       FROM leave_requests lr
       JOIN classes c ON lr.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN sessions se ON lr.session_id = se.id
       WHERE c.lecturer_id = ? AND lr.status = 'pending' AND lr.attachment_name IS NOT NULL AND lr.attachment_name <> ''
       FOR UPDATE`,
      [lecturerId]
    );

    if (!pendingWithFile.length) {
      await conn.rollback();
      conn.release();
      return res.json({ success: true, approvedCount: 0, message: 'Không có đơn chờ duyệt nào có tệp minh chứng đính kèm.' });
    }

    const now = new Date();
    for (const leave of pendingWithFile) {
      await conn.execute(
        `UPDATE leave_requests SET status = 'approved', review_note = 'Đã duyệt tự động (có minh chứng đính kèm)', reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
        [lecturerId, now, leave.id]
      );
      const [attRows] = await conn.execute(
        'SELECT id, status FROM attendances WHERE session_id = ? AND student_id = ? LIMIT 1',
        [leave.session_id, leave.student_id]
      );
      if (!attRows.length) {
        await conn.execute(
          `INSERT INTO attendances (session_id, student_id, status, method, marked_by, note)
           VALUES (?, ?, 'excused', 'leave_approved', ?, ?)`,
          [leave.session_id, leave.student_id, lecturerId, `Duyệt đơn ${leave.request_code}`]
        );
      } else if (attRows[0].status !== 'present') {
        await conn.execute(
          `UPDATE attendances SET status = 'excused', method = 'leave_approved', marked_by = ?, note = ? WHERE id = ?`,
          [lecturerId, `Duyệt đơn ${leave.request_code}`, attRows[0].id]
        );
      }
    }

    await conn.commit();
    conn.release();

    for (const leave of pendingWithFile) {
      broadcastSessionUpdate(leave.session_id, {
        event: 'leave_approved',
        studentId: leave.student_id,
        status: 'excused',
      });
      await createNotification({
        userId: leave.student_id,
        title: 'Đơn xin phép nghỉ đã được duyệt',
        message: `Đơn ${leave.request_code} (${leave.class_code} - ${leave.subject_name}, ngày ${formatVnDate(leave.session_date)}) đã được chấp thuận.`,
        type: 'leave',
        relatedUrl: '/student/leave-requests',
      });
    }

    return res.json({
      success: true,
      approvedCount: pendingWithFile.length,
      message: `Đã duyệt nhanh ${pendingWithFile.length} đơn có minh chứng đính kèm.`,
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}
    conn.release();
    next(err);
  }
}

async function reviewLeaveRequest(req, res, next) {
  const conn = await db.pool.getConnection();
  try {
    const lecturerId = req.user.id;
    const { id } = req.params;
    const { decision, reviewNote } = req.body || {};

    if (!['approved', 'rejected'].includes(decision)) {
      conn.release();
      return res.status(400).json({ success: false, message: 'Quyết định xử lý không hợp lệ.' });
    }

    if (decision === 'rejected' && !isNonEmpty(reviewNote)) {
      conn.release();
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lý do khi từ chối đơn xin phép nghỉ.',
      });
    }

    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT lr.*, c.lecturer_id, c.class_code, sub.name AS subject_name, se.session_date
       FROM leave_requests lr
       JOIN classes c ON lr.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN sessions se ON lr.session_id = se.id
       WHERE lr.id = ? AND c.lecturer_id = ?
       FOR UPDATE`,
      [id, lecturerId]
    );

    if (!rows.length) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn xin phép nghỉ.' });
    }

    const leave = rows[0];
    if (leave.status !== 'pending') {
      await conn.rollback();
      conn.release();
      return res.status(409).json({
        success: false,
        message: 'Đơn đã được xử lý trước đó, không thể xử lý lại.',
      });
    }

    const now = new Date();
    await conn.execute(
      `UPDATE leave_requests SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
      [decision, reviewNote ? reviewNote.trim() : null, lecturerId, now, id]
    );

    if (decision === 'approved') {
      const [attRows] = await conn.execute(
        'SELECT id, status FROM attendances WHERE session_id = ? AND student_id = ? LIMIT 1',
        [leave.session_id, leave.student_id]
      );
      if (!attRows.length) {
        await conn.execute(
          `INSERT INTO attendances (session_id, student_id, status, method, marked_by, note)
           VALUES (?, ?, 'excused', 'leave_approved', ?, ?)`,
          [leave.session_id, leave.student_id, lecturerId, `Duyệt đơn ${leave.request_code}`]
        );
      } else if (attRows[0].status !== 'present') {
        await conn.execute(
          `UPDATE attendances SET status = 'excused', method = 'leave_approved', marked_by = ?, note = ? WHERE id = ?`,
          [lecturerId, `Duyệt đơn ${leave.request_code}`, attRows[0].id]
        );
      }
    }

    await conn.commit();
    conn.release();

    if (decision === 'approved') {
      broadcastSessionUpdate(leave.session_id, {
        event: 'leave_approved',
        studentId: leave.student_id,
        status: 'excused',
      });
    }

    // UC-08 Ext e: gửi thông báo cho sinh viên; nếu thất bại vẫn giữ nguyên kết quả xử lý
    const notifResult = await createNotification({
      userId: leave.student_id,
      title: decision === 'approved' ? 'Đơn xin phép nghỉ đã được duyệt' : 'Đơn xin phép nghỉ bị từ chối',
      message:
        decision === 'approved'
          ? `Đơn ${leave.request_code} (${leave.class_code} - ${leave.subject_name}, ngày ${formatVnDate(leave.session_date)}) đã được chấp thuận.`
          : `Đơn ${leave.request_code} (${leave.class_code} - ${leave.subject_name}) bị từ chối. Lý do: ${reviewNote.trim()}`,
      type: 'leave',
      relatedUrl: '/student/leave-requests',
    });

    await logAudit({
      userId: lecturerId,
      action: decision === 'approved' ? 'APPROVE_LEAVE_REQUEST' : 'REJECT_LEAVE_REQUEST',
      targetType: 'leave_request',
      targetId: id,
      details: { requestCode: leave.request_code, decision },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message:
        decision === 'approved'
          ? 'Đã duyệt đơn xin phép nghỉ.'
          : 'Đã từ chối đơn xin phép nghỉ.',
      notificationWarning: notifResult.ok ? null : 'Đã lưu kết quả nhưng gửi thông báo cho sinh viên gặp lỗi.',
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}
    conn.release();
    next(err);
  }
}

async function computeAttendanceReportData(lecturerId, { semesterId, classId, subjectId, department, riskFilter, fromDate, toDate }) {
  if (fromDate && toDate && new Date(fromDate) > new Date(toDate)) {
    const err = new Error('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
    err.statusCode = 400;
    throw err;
  }

  let classSql = `
    SELECT c.id, c.class_code, c.name AS class_name, sub.subject_code, sub.name AS subject_name,
           sem.name AS semester_name, sem.academic_year
    FROM classes c
    JOIN subjects sub ON c.subject_id = sub.id
    JOIN semesters sem ON c.semester_id = sem.id
    WHERE c.lecturer_id = ?
  `;
  const classParams = [lecturerId];
  if (semesterId) {
    classSql += ' AND c.semester_id = ?';
    classParams.push(semesterId);
  }
  if (classId) {
    classSql += ' AND c.id = ?';
    classParams.push(classId);
  }
  if (subjectId) {
    classSql += ' AND c.subject_id = ?';
    classParams.push(subjectId);
  }

  const classes = await db.query(classSql, classParams);
  if (!classes.length) {
    return { hasData: false, incompleteDataWarning: false, rows: [], totalSessions: 0 };
  }

  const classIds = classes.map((c) => c.id);
  const placeholders = classIds.map(() => '?').join(',');

  let sessSql = `
    SELECT se.id, se.class_id, se.session_date, se.start_time, se.end_time, se.status
    FROM sessions se
    WHERE se.class_id IN (${placeholders}) AND se.status <> 'cancelled'
  `;
  const sessParams = [...classIds];
  if (fromDate) {
    sessSql += ' AND se.session_date >= ?';
    sessParams.push(fromDate);
  }
  if (toDate) {
    sessSql += ' AND se.session_date <= ?';
    sessParams.push(toDate);
  }
  sessSql += ' ORDER BY se.start_time ASC';

  const sessions = await db.query(sessSql, sessParams);
  if (!sessions.length) {
    return { hasData: false, incompleteDataWarning: false, rows: [], totalSessions: 0 };
  }

  let enrollSql = `
    SELECT ce.class_id, u.id AS student_id, u.user_code, u.full_name, u.department, u.email
    FROM class_enrollments ce
    JOIN users u ON ce.student_id = u.id
    WHERE ce.class_id IN (${placeholders})
  `;
  const enrollParams = [...classIds];
  if (department && department.trim()) {
    enrollSql += ' AND u.department = ?';
    enrollParams.push(department.trim());
  }
  enrollSql += ' ORDER BY u.user_code ASC';

  const enrollments = await db.query(enrollSql, enrollParams);

  const departmentsRows = await db.query(
    `SELECT DISTINCT u.department
     FROM class_enrollments ce
     JOIN users u ON ce.student_id = u.id
     WHERE ce.class_id IN (${placeholders}) AND u.department IS NOT NULL AND u.department <> ''
     ORDER BY u.department ASC`,
    classIds
  );
  const availableDepartments = departmentsRows.map((d) => d.department);

  if (!enrollments.length) {
    return { hasData: false, incompleteDataWarning: false, rows: [], totalSessions: sessions.length, availableDepartments };
  }

  const sessionIds = sessions.map((s) => s.id);
  const sessPlaceholders = sessionIds.map(() => '?').join(',');
  const attRows = await db.query(
    `SELECT session_id, student_id, status FROM attendances WHERE session_id IN (${sessPlaceholders})`,
    sessionIds
  );

  const attMap = new Map();
  for (const a of attRows) {
    attMap.set(`${a.session_id}:${a.student_id}`, a.status);
  }

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const now = new Date();
  let anyIncomplete = false;

  const reportRows = enrollments.map((enr) => {
    const classSessions = sessions.filter((s) => s.class_id === enr.class_id);
    const records = classSessions.map((s) => {
      const explicit = attMap.get(`${s.id}:${enr.student_id}`);
      if (explicit) return { status: explicit };
      const runtime = computeSessionRuntimeStatus(s, now);
      // UC-10 Ext c: Nếu buổi chưa kết thúc (upcoming/active) mà chưa có bản ghi -> undetermined (KHÔNG coi là vắng)
      if (runtime === 'closed') {
        return { status: 'absent' };
      }
      return { status: 'undetermined' };
    });

    const stats = calculateStudentAttendanceStats(records);
    if (stats.hasIncompleteData) anyIncomplete = true;
    const cls = classMap.get(enr.class_id);

    return {
      student_id: enr.student_id,
      user_code: enr.user_code,
      full_name: enr.full_name,
      department: enr.department || '',
      email: enr.email,
      class_id: enr.class_id,
      class_code: cls.class_code,
      class_name: cls.class_name,
      subject_name: cls.subject_name,
      ...stats,
    };
  });

  let filteredRows = reportRows;
  if (riskFilter === 'at_risk') {
    filteredRows = reportRows.filter((r) => r.atRisk);
  } else if (riskFilter === 'compliant') {
    filteredRows = reportRows.filter((r) => r.attendanceRate !== null && !r.atRisk);
  } else if (riskFilter === 'excellent') {
    filteredRows = reportRows.filter((r) => r.attendanceRate === 100);
  }

  return {
    hasData: filteredRows.length > 0,
    incompleteDataWarning: anyIncomplete,
    totalSessions: sessions.length,
    availableDepartments,
    rows: filteredRows,
  };
}

async function getAttendanceReport(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const data = await computeAttendanceReportData(lecturerId, req.query);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function exportAttendanceReport(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const data = await computeAttendanceReportData(lecturerId, req.query);

    if (!data.hasData || !data.rows.length) {
      return res.status(400).json({
        success: false,
        message: 'Chưa có dữ liệu điểm danh trong tiêu chí đã chọn để xuất báo cáo.',
      });
    }

    const sheetRows = data.rows.map((r, index) => ({
      STT: index + 1,
      'Mã sinh viên': r.user_code,
      'Họ và tên': r.full_name,
      'Lớp sinh hoạt': r.department,
      'Lớp học phần': r.class_code,
      'Môn học': r.subject_name,
      'Tổng buổi đã chốt': r.finalizedSessions,
      'Có mặt': r.presentCount,
      'Đi trễ': r.lateCount || 0,
      'Có phép': r.excusedCount,
      'Vắng': r.absentCount,
      'Chưa xác định': r.undeterminedCount,
      'Tỷ lệ chuyên cần (%)': r.attendanceRate !== null ? `${r.attendanceRate}%` : 'Chưa xác định',
      'Cảnh báo': r.atRisk ? 'Nguy cơ cấm thi (<80%)' : 'Đạt',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCaoChuyenCan');

    const dateTag = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Disposition', `attachment; filename="SQAS_BaoCaoChuyenCan_${dateTag}.csv"`);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send('\uFEFF' + csv);
    }

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', `attachment; filename="SQAS_BaoCaoChuyenCan_${dateTag}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return res.send(buf);
  } catch (err) {
    next(err);
  }
}

async function downloadLeaveAttachment(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await db.query(
      `SELECT lr.attachment_name, lr.attachment_path, lr.student_id, c.lecturer_id
       FROM leave_requests lr
       JOIN classes c ON lr.class_id = c.id
       WHERE lr.id = ? LIMIT 1`,
      [id]
    );
    if (!rows.length || !rows[0].attachment_path) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tệp đính kèm.' });
    }
    const item = rows[0];
    if (req.user.role === 'student' && item.student_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập tệp này.' });
    }
    if (req.user.role === 'lecturer' && item.lecturer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập tệp này.' });
    }

    const filePath = path.join(env.paths.uploadDir, path.basename(item.attachment_path));
    return res.download(filePath, item.attachment_name || 'minh-chung');
  } catch (err) {
    next(err);
  }
}

async function warnAtRiskStudents(req, res, next) {
  try {
    const lecturerId = req.user.id;
    const data = await computeAttendanceReportData(lecturerId, {
      ...(req.body || {}),
      riskFilter: 'at_risk',
    });

    const atRiskRows = data.rows || [];
    if (!atRiskRows.length) {
      return res.json({
        success: true,
        notifiedCount: 0,
        message: 'Không có sinh viên nào thuộc diện nguy cơ cấm thi trong bộ lọc hiện tại.',
      });
    }

    let notifiedCount = 0;
    for (const row of atRiskRows) {
      const resNotif = await createNotification({
        userId: row.student_id,
        title: `Cảnh báo chuyên cần — ${row.class_code}`,
        message: `Tỷ lệ chuyên cần môn ${row.subject_name} (${row.class_code}) của bạn hiện là ${row.attendanceRate}% (dưới ngưỡng 80%). Vui lòng đi học đầy đủ để tránh bị cấm thi.`,
        type: 'warning',
        relatedUrl: '/student/attendance',
      });
      if (resNotif.ok) notifiedCount += 1;
    }

    await logAudit({
      userId: lecturerId,
      action: 'WARN_AT_RISK_STUDENTS',
      targetType: 'report',
      details: { notifiedCount, classId: req.body?.classId || null },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      notifiedCount,
      message: `Đã gửi thông báo cảnh báo chuyên cần tới ${notifiedCount} sinh viên có nguy cơ cấm thi.`,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getCatalogOptions,
  listClasses,
  createClass,
  updateClass,
  deleteClass,
  getClassDetail,
  addStudentToClass,
  removeStudentFromClass,
  downloadImportTemplate,
  importStudentsFromExcel,
  listSessions,
  createSession,
  updateSession,
  deleteSession,
  getSessionQr,
  togglePauseSession,
  closeSession,
  getRealtimeAttendance,
  manualAttendance,
  listLeaveRequests,
  reviewLeaveRequest,
  batchApproveVerifiedLeaves,
  getAttendanceReport,
  exportAttendanceReport,
  warnAtRiskStudents,
  downloadLeaveAttachment,
};

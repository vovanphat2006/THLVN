const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('../config/db');
const env = require('../config/env');
const { verifyQrPayload } = require('../utils/qrToken');
const { calculateStudentAttendanceStats } = require('../utils/attendanceStats');
const { formatVnTime } = require('../utils/dateTime');
const { isNonEmpty } = require('../utils/validators');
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

function resolveStudentSessionAttendance(session, attRow, now = new Date()) {
  if (attRow) return attRow.status; // present | excused | absent
  const runtime = computeSessionRuntimeStatus(session, now);
  if (runtime === 'closed') return 'absent';
  return 'undetermined';
}

async function getDashboard(req, res, next) {
  try {
    const studentId = req.user.id;
    const now = new Date();

    const enrolledClasses = await db.query(
      `SELECT c.id, c.class_code, c.name AS class_name, s.subject_code, s.name AS subject_name, s.credits
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN subjects s ON c.subject_id = s.id
       WHERE ce.student_id = ?`,
      [studentId]
    );

    const todaySessions = await db.query(
      `SELECT se.*, c.class_code, c.name AS class_name, sub.subject_code, sub.name AS subject_name,
              u.full_name AS lecturer_name, a.status AS attendance_status, a.checked_in_at, a.method
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN users u ON c.lecturer_id = u.id
       JOIN sessions se ON se.class_id = c.id
       LEFT JOIN attendances a ON a.session_id = se.id AND a.student_id = ?
       WHERE ce.student_id = ? AND DATE(se.start_time) = CURDATE() AND se.status <> 'cancelled'
       ORDER BY se.start_time ASC`,
      [studentId, studentId]
    );

    const allSessionRows = await db.query(
      `SELECT se.id, se.start_time, se.end_time, se.status, a.status AS attendance_status
       FROM class_enrollments ce
       JOIN sessions se ON se.class_id = ce.class_id
       LEFT JOIN attendances a ON a.session_id = se.id AND a.student_id = ?
       WHERE ce.student_id = ? AND se.status <> 'cancelled'`,
      [studentId, studentId]
    );

    const normalized = allSessionRows.map((row) => ({
      status: resolveStudentSessionAttendance(row, row.attendance_status ? { status: row.attendance_status } : null, now),
    }));
    const stats = calculateStudentAttendanceStats(normalized);

    const pendingLeaveRows = await db.query(
      "SELECT COUNT(*) AS count FROM leave_requests WHERE student_id = ? AND status = 'pending'",
      [studentId]
    );

    const recentNotifications = await db.query(
      'SELECT id, title, message, type, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
      [studentId]
    );

    return res.json({
      success: true,
      data: {
        enrolledClassesCount: enrolledClasses.length,
        totalCredits: enrolledClasses.reduce((sum, c) => sum + Number(c.credits || 0), 0),
        enrolledClasses,
        todaySessions: todaySessions.map((s) => ({
          ...s,
          runtimeStatus: computeSessionRuntimeStatus(s, now),
          studentStatus: resolveStudentSessionAttendance(s, s.attendance_status ? { status: s.attendance_status } : null, now),
        })),
        attendanceStats: stats,
        pendingLeavesCount: pendingLeaveRows[0]?.count || 0,
        recentNotifications,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getSchedule(req, res, next) {
  try {
    const studentId = req.user.id;
    const { semesterId, subjectId } = req.query;
    const now = new Date();

    const enrollments = await db.query(
      `SELECT c.id, c.class_code, c.name AS class_name, c.room, c.schedule_note,
              sub.id AS subject_id, sub.subject_code, sub.name AS subject_name, sub.credits,
              sem.id AS semester_id, sem.name AS semester_name, sem.academic_year,
              u.full_name AS lecturer_name
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN semesters sem ON c.semester_id = sem.id
       JOIN users u ON c.lecturer_id = u.id
       WHERE ce.student_id = ?`,
      [studentId]
    );

    if (!enrollments.length) {
      return res.json({
        success: true,
        data: {
          hasClasses: false,
          classes: [],
          sessions: [],
          semesters: [],
        },
      });
    }

    let sql = `
      SELECT se.id, se.session_code, se.class_id, se.title, se.session_date, se.start_time, se.end_time,
             COALESCE(se.room, c.room) AS room, se.session_type, se.notes, se.status,
             c.class_code, c.name AS class_name,
             sub.id AS subject_id, sub.subject_code, sub.name AS subject_name, sub.credits,
             sem.id AS semester_id, sem.name AS semester_name, sem.academic_year,
             u.full_name AS lecturer_name,
             a.status AS attendance_status, a.checked_in_at, a.method
      FROM class_enrollments ce
      JOIN classes c ON ce.class_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN semesters sem ON c.semester_id = sem.id
      JOIN users u ON c.lecturer_id = u.id
      JOIN sessions se ON se.class_id = c.id
      LEFT JOIN attendances a ON a.session_id = se.id AND a.student_id = ?
      WHERE ce.student_id = ? AND se.status <> 'cancelled'
    `;
    const params = [studentId, studentId];

    if (semesterId) {
      sql += ' AND sem.id = ?';
      params.push(semesterId);
    }
    if (subjectId) {
      sql += ' AND sub.id = ?';
      params.push(subjectId);
    }

    sql += ' ORDER BY se.start_time ASC';
    const rows = await db.query(sql, params);

    const sessions = rows.map((row) => ({
      ...row,
      runtimeStatus: computeSessionRuntimeStatus(row, now),
      studentStatus: resolveStudentSessionAttendance(
        row,
        row.attendance_status ? { status: row.attendance_status } : null,
        now
      ),
    }));

    const semesters = await db.query('SELECT id, semester_code, name, academic_year, is_current FROM semesters ORDER BY start_date DESC');

    const normalizedForStats = sessions.map((s) => ({ status: s.studentStatus }));
    const attendanceStats = calculateStudentAttendanceStats(normalizedForStats);
    const totalCredits = enrollments.reduce((sum, c) => sum + Number(c.credits || 0), 0);

    return res.json({
      success: true,
      data: {
        hasClasses: true,
        classes: enrollments,
        sessions,
        semesters,
        totalCredits,
        attendanceStats,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function checkInWithQr(req, res, next) {
  try {
    const studentId = req.user.id;
    const { qrToken, sessionCode } = req.body || {};

    let session = null;
    let qrIssuedAt = null;
    let checkInNote = null;

    if (isNonEmpty(sessionCode) && !isNonEmpty(qrToken)) {
      let normalizedCode = String(sessionCode).trim().toUpperCase().replace(/\s+/g, '');
      if (/^SQ[A-Z0-9]{4}$/.test(normalizedCode)) {
        normalizedCode = `SQ-${normalizedCode.slice(2)}`;
      }
      if (!/^SQ-[A-Z0-9]{4}$/.test(normalizedCode)) {
        return res.status(400).json({
          success: false,
          code: 'SESSION_CODE_INVALID',
          message: 'Mã buổi học không hợp lệ (định dạng đúng: SQ-XXXX hoặc 6 ký tự SQXXXX).',
        });
      }

      const sessions = await db.query(
        `SELECT se.*, c.id AS class_id, c.class_code, c.name AS class_name, sub.name AS subject_name
         FROM sessions se
         JOIN classes c ON se.class_id = c.id
         JOIN subjects sub ON c.subject_id = sub.id
         WHERE se.session_code = ? LIMIT 1`,
        [normalizedCode]
      );

      if (!sessions.length) {
        return res.status(400).json({
          success: false,
          code: 'SESSION_CODE_INVALID',
          message: 'Mã buổi học không hợp lệ hoặc không tồn tại.',
        });
      }

      session = sessions[0];
      checkInNote = `Mã buổi học ${normalizedCode}`;
    } else {
      const verification = verifyQrPayload({
        token: qrToken,
        secret: env.qr.hmacSecret,
        nowMs: Date.now(),
      });

      if (!verification.valid) {
        return res.status(400).json({
          success: false,
          code: verification.reason === 'expired' ? 'QR_EXPIRED' : 'QR_INVALID',
          message: verification.message,
        });
      }

      const sessions = await db.query(
        `SELECT se.*, c.id AS class_id, c.class_code, c.name AS class_name, sub.name AS subject_name
         FROM sessions se
         JOIN classes c ON se.class_id = c.id
         JOIN subjects sub ON c.subject_id = sub.id
         WHERE se.id = ? LIMIT 1`,
        [verification.sessionId]
      );

      if (!sessions.length) {
        return res.status(400).json({
          success: false,
          code: 'QR_INVALID',
          message: 'Mã QR không hợp lệ',
        });
      }

      session = sessions[0];
      qrIssuedAt = verification.issuedAt;
    }

    const sessionId = session.id;
    const now = new Date();
    const runtimeStatus = computeSessionRuntimeStatus(session, now);

    if (runtimeStatus === 'active' && session.qr_paused) {
      return res.status(400).json({
        success: false,
        code: 'QR_PAUSED',
        message: 'Phiên điểm danh QR đang được giảng viên tạm dừng quét.',
      });
    }

    if (runtimeStatus !== 'active') {
      return res.status(400).json({
        success: false,
        code: runtimeStatus === 'closed' ? 'SESSION_CLOSED' : 'SESSION_NOT_ACTIVE',
        message:
          runtimeStatus === 'closed'
            ? isNonEmpty(sessionCode) && !isNonEmpty(qrToken)
              ? 'Buổi học đã kết thúc, không thể điểm danh bằng mã buổi học.'
              : 'Mã QR đã hết hạn, vui lòng quét mã mới'
            : 'Buổi học chưa đến giờ điểm danh hoặc đã bị hủy.',
      });
    }

    const enrolled = await db.query(
      'SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ? LIMIT 1',
      [session.class_id, studentId]
    );

    if (!enrolled.length) {
      return res.status(403).json({
        success: false,
        code: 'NOT_ENROLLED',
        message: 'Mã QR không hợp lệ: Bạn không thuộc lớp học của buổi học này.',
      });
    }

    try {
      await db.query(
        `INSERT INTO attendances (session_id, student_id, status, method, checked_in_at, qr_token_step, note)
         VALUES (?, ?, 'present', 'qr', ?, ?, ?)`,
        [sessionId, studentId, now, qrIssuedAt, checkInNote]
      );
    } catch (insertErr) {
      if (insertErr && insertErr.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          success: false,
          code: 'ALREADY_CHECKED_IN',
          message: 'Bạn đã điểm danh buổi học này',
        });
      }
      throw insertErr;
    }

    const checkedInTime = formatVnTime(now);

    broadcastSessionUpdate(sessionId, {
      event: 'checkin',
      studentId,
      studentCode: req.user.user_code,
      fullName: req.user.full_name,
      status: 'present',
      method: 'qr',
      checkedInAt: now.toISOString(),
    });

    await logAudit({
      userId: studentId,
      action: 'QR_CHECKIN',
      targetType: 'session',
      targetId: sessionId,
      details: { classCode: session.class_code, checkedInTime, via: checkInNote ? 'session_code' : 'qr' },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: `Điểm danh thành công lúc ${checkedInTime}`,
      data: {
        sessionId,
        sessionCode: session.session_code,
        classCode: session.class_code,
        className: session.class_name,
        subjectName: session.subject_name,
        status: 'present',
        method: 'qr',
        checkedInAt: now.toISOString(),
        checkedInTime,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getTodayCheckins(req, res, next) {
  try {
    const studentId = req.user.id;
    const now = new Date();
    const rows = await db.query(
      `SELECT se.id AS session_id, se.session_code, se.session_type, se.start_time, se.end_time,
              COALESCE(se.room, c.room) AS room, se.status,
              c.class_code, c.name AS class_name,
              sub.subject_code, sub.name AS subject_name, sub.credits,
              u.full_name AS lecturer_name,
              a.status AS attendance_status, a.method, a.checked_in_at,
              (SELECT COUNT(*) FROM class_enrollments ce2 WHERE ce2.class_id = c.id) AS total_students,
              (SELECT COUNT(*) FROM attendances a2 WHERE a2.session_id = se.id AND a2.status IN ('present', 'late', 'excused')) AS attended_count
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN users u ON c.lecturer_id = u.id
       JOIN sessions se ON se.class_id = c.id
       LEFT JOIN attendances a ON a.session_id = se.id AND a.student_id = ?
       WHERE ce.student_id = ? AND DATE(se.start_time) = CURDATE() AND se.status <> 'cancelled'
       ORDER BY se.start_time ASC`,
      [studentId, studentId]
    );

    return res.json({
      success: true,
      data: {
        rotationSeconds: env.qr.rotationSeconds,
        items: rows.map((r) => ({
          ...r,
          runtimeStatus: computeSessionRuntimeStatus(r, now),
          studentStatus: resolveStudentSessionAttendance(
            r,
            r.attendance_status ? { status: r.attendance_status } : null,
            now
          ),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getAttendanceHistory(req, res, next) {
  try {
    const studentId = req.user.id;
    const { semesterId, subjectId, month } = req.query;
    const now = new Date();

    let sql = `
      SELECT se.id AS session_id, se.session_code, se.title, se.session_date, se.start_time, se.end_time,
             COALESCE(se.room, c.room) AS room, se.status AS session_status,
             c.id AS class_id, c.class_code, c.name AS class_name,
             sub.id AS subject_id, sub.subject_code, sub.name AS subject_name, sub.credits,
             sem.id AS semester_id, sem.name AS semester_name, sem.academic_year,
             a.status AS attendance_status, a.method, a.checked_in_at, a.note
      FROM class_enrollments ce
      JOIN classes c ON ce.class_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN semesters sem ON c.semester_id = sem.id
      JOIN sessions se ON se.class_id = c.id
      LEFT JOIN attendances a ON a.session_id = se.id AND a.student_id = ?
      WHERE ce.student_id = ? AND se.status <> 'cancelled'
    `;
    const params = [studentId, studentId];

    if (semesterId) {
      sql += ' AND sem.id = ?';
      params.push(semesterId);
    }
    if (subjectId) {
      sql += ' AND sub.id = ?';
      params.push(subjectId);
    }
    if (month && /^\d{4}-\d{2}$/.test(String(month))) {
      sql += " AND DATE_FORMAT(se.start_time, '%Y-%m') = ?";
      params.push(String(month));
    }

    sql += ' ORDER BY se.start_time DESC';
    const rows = await db.query(sql, params);

    const detailedRecords = rows.map((row) => {
      const resolvedStatus = resolveStudentSessionAttendance(
        { start_time: row.start_time, end_time: row.end_time, status: row.session_status },
        row.attendance_status ? { status: row.attendance_status } : null,
        now
      );
      return {
        ...row,
        status: resolvedStatus,
      };
    });

    const overallStats = calculateStudentAttendanceStats(detailedRecords);

    // Nhóm theo từng môn học
    const subjectMap = new Map();
    for (const rec of detailedRecords) {
      if (!subjectMap.has(rec.subject_id)) {
        subjectMap.set(rec.subject_id, {
          subject_id: rec.subject_id,
          subject_code: rec.subject_code,
          subject_name: rec.subject_name,
          credits: rec.credits,
          class_code: rec.class_code,
          records: [],
        });
      }
      subjectMap.get(rec.subject_id).records.push(rec);
    }

    const subjectsSummary = Array.from(subjectMap.values()).map((sub) => ({
      subject_id: sub.subject_id,
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
      credits: sub.credits,
      class_code: sub.class_code,
      stats: calculateStudentAttendanceStats(sub.records),
      sessions: sub.records,
    }));

    const semesters = await db.query('SELECT id, semester_code, name, academic_year, is_current FROM semesters ORDER BY start_date DESC');

    return res.json({
      success: true,
      data: {
        hasData: detailedRecords.length > 0,
        overallStats,
        subjectsSummary,
        records: detailedRecords,
        semesters,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function listLeaveRequests(req, res, next) {
  try {
    const studentId = req.user.id;
    const { status } = req.query;

    let sql = `
      SELECT lr.*, c.class_code, c.name AS class_name, c.semester_id,
             sem.name AS semester_name, sem.academic_year,
             sub.subject_code, sub.name AS subject_name,
             u.full_name AS lecturer_name,
             se.session_date, se.start_time, se.end_time, COALESCE(se.room, c.room) AS room
      FROM leave_requests lr
      JOIN classes c ON lr.class_id = c.id
      JOIN semesters sem ON c.semester_id = sem.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN users u ON c.lecturer_id = u.id
      JOIN sessions se ON lr.session_id = se.id
      WHERE lr.student_id = ?
    `;
    const params = [studentId];

    if (status && status !== 'all') {
      sql += ' AND lr.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY lr.created_at DESC';
    const items = await db.query(sql, params);

    // Lấy danh sách các buổi học sắp tới hoặc gần đây để sinh viên chọn khi tạo đơn
    const availableSessions = await db.query(
      `SELECT se.id, se.class_id, se.title, se.session_date, se.start_time, se.end_time,
              COALESCE(se.room, c.room) AS room, c.class_code, c.name AS class_name,
              sub.name AS subject_name, u.full_name AS lecturer_name
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN users u ON c.lecturer_id = u.id
       JOIN sessions se ON se.class_id = c.id
       WHERE ce.student_id = ? AND se.status <> 'cancelled'
       ORDER BY se.start_time DESC
       LIMIT 60`,
      [studentId]
    );

    const semesters = await db.query(
      'SELECT id, semester_code, name, academic_year, is_current FROM semesters ORDER BY start_date DESC'
    );

    return res.json({
      success: true,
      data: { items, availableSessions, semesters },
    });
  } catch (err) {
    next(err);
  }
}

async function createLeaveRequest(req, res, next) {
  try {
    const studentId = req.user.id;
    const { sessionId, reason } = req.body || {};

    if (!sessionId || !isNonEmpty(reason)) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn buổi học và nhập lý do xin phép nghỉ.',
      });
    }

    if (String(reason).trim().length > 300) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Lý do xin phép nghỉ tối đa 300 ký tự.',
      });
    }

    const sessions = await db.query(
      `SELECT se.id, se.class_id, se.session_date, c.lecturer_id, c.class_code, sub.name AS subject_name
       FROM sessions se
       JOIN classes c ON se.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN class_enrollments ce ON ce.class_id = c.id AND ce.student_id = ?
       WHERE se.id = ? AND se.status <> 'cancelled'
       LIMIT 1`,
      [studentId, sessionId]
    );

    if (!sessions.length) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(404).json({
        success: false,
        message: 'Buổi học không tồn tại hoặc bạn không thuộc lớp học phần này.',
      });
    }

    const session = sessions[0];

    const existingPending = await db.query(
      "SELECT id FROM leave_requests WHERE student_id = ? AND session_id = ? AND status IN ('pending', 'approved') LIMIT 1",
      [studentId, sessionId]
    );
    if (existingPending.length) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(409).json({
        success: false,
        message: 'Bạn đã gửi đơn xin phép cho buổi học này rồi.',
      });
    }

    const requestCode = `NP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const attachmentName = req.file ? req.file.originalname : null;
    const attachmentPath = req.file ? path.basename(req.file.path) : null;

    const result = await db.query(
      `INSERT INTO leave_requests (request_code, student_id, class_id, session_id, reason, attachment_name, attachment_path, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [requestCode, studentId, session.class_id, sessionId, String(reason).trim(), attachmentName, attachmentPath]
    );

    await createNotification({
      userId: session.lecturer_id,
      title: 'Đơn xin phép nghỉ mới',
      message: `Sinh viên ${req.user.full_name} (${req.user.user_code}) đã gửi đơn xin phép nghỉ lớp ${session.class_code} - ${session.subject_name}.`,
      type: 'leave',
      relatedUrl: '/lecturer/leave-requests',
    });

    await logAudit({
      userId: studentId,
      action: 'CREATE_LEAVE_REQUEST',
      targetType: 'leave_request',
      targetId: result.insertId,
      details: { requestCode, sessionId },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: 'Gửi đơn xin phép nghỉ thành công.',
      data: { id: result.insertId, requestCode },
    });
  } catch (err) {
    next(err);
  }
}

async function cancelLeaveRequest(req, res, next) {
  try {
    const studentId = req.user.id;
    const { id } = req.params;

    const rows = await db.query(
      'SELECT id, status FROM leave_requests WHERE id = ? AND student_id = ? LIMIT 1',
      [id, studentId]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn xin phép.' });
    }
    if (rows[0].status !== 'pending') {
      return res.status(409).json({
        success: false,
        message: 'Chỉ có thể hủy đơn đang ở trạng thái chờ duyệt.',
      });
    }

    await db.query("UPDATE leave_requests SET status = 'cancelled' WHERE id = ?", [id]);
    return res.json({ success: true, message: 'Đã hủy đơn xin phép nghỉ.' });
  } catch (err) {
    next(err);
  }
}

async function submitAttendanceComplaint(req, res, next) {
  try {
    const studentId = req.user.id;
    const { sessionId, message } = req.body || {};

    if (!sessionId || !isNonEmpty(message)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn buổi học và nhập nội dung thắc mắc / khiếu nại.',
      });
    }
    if (String(message).trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Nội dung phản hồi tối đa 500 ký tự.',
      });
    }

    const rows = await db.query(
      `SELECT se.id, se.session_date, c.lecturer_id, c.class_code, sub.name AS subject_name
       FROM sessions se
       JOIN classes c ON se.class_id = c.id
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN class_enrollments ce ON ce.class_id = c.id AND ce.student_id = ?
       WHERE se.id = ? LIMIT 1`,
      [studentId, sessionId]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy buổi học trong lớp học phần của bạn.',
      });
    }

    const sess = rows[0];
    await createNotification({
      userId: sess.lecturer_id,
      title: `Phản hồi điểm danh — ${sess.class_code}`,
      message: `Sinh viên ${req.user.full_name} (${req.user.user_code}) phản hồi về buổi học ${sess.subject_name}: "${String(message).trim()}"`,
      type: 'warning',
      relatedUrl: `/lecturer/realtime?sessionId=${sess.id}`,
    });

    await logAudit({
      userId: studentId,
      action: 'ATTENDANCE_COMPLAINT',
      targetType: 'session',
      targetId: sess.id,
      details: { classCode: sess.class_code, message: String(message).trim() },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: 'Đã gửi phản hồi kết quả điểm danh tới giảng viên phụ trách.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getSchedule,
  checkInWithQr,
  getTodayCheckins,
  getAttendanceHistory,
  listLeaveRequests,
  createLeaveRequest,
  cancelLeaveRequest,
  submitAttendanceComplaint,
};

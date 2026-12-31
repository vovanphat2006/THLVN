const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const db = require('../config/db');
const env = require('../config/env');
const { isNonEmpty, isValidEmail, isValidPhone } = require('../utils/validators');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

const restoreOtpStore = new Map();
const BACKUP_SCHEDULE_KEY = 'backup_schedule';
const DEFAULT_BACKUP_SCHEDULE = {
  enabled: true,
  frequency: 'daily',
  runTime: '02:00',
  retentionDays: 30,
  notifyEmail: 'admin.fit@qnu.edu.vn',
};

async function getDashboard(_req, res, next) {
  try {
    const [studentsCount] = await db.query("SELECT COUNT(*) AS count FROM users WHERE role = 'student'");
    const [lecturersCount] = await db.query("SELECT COUNT(*) AS count FROM users WHERE role = 'lecturer'");
    const [classesCount] = await db.query("SELECT COUNT(*) AS count FROM classes");
    const [todaySessionsCount] = await db.query(
      "SELECT COUNT(*) AS count FROM sessions WHERE DATE(start_time) = CURDATE() AND status <> 'cancelled'"
    );
    const [subjectsCount] = await db.query("SELECT COUNT(*) AS count FROM subjects");
    const [semestersCount] = await db.query("SELECT COUNT(*) AS count FROM semesters");

    const recentLogs = await db.query(
      `SELECT al.id, al.action, al.target_type, al.target_id, al.details, al.created_at,
              u.username, u.full_name, u.role
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT 12`
    );

    return res.json({
      success: true,
      data: {
        stats: {
          studentsCount: studentsCount.count,
          lecturersCount: lecturersCount.count,
          classesCount: classesCount.count,
          todaySessionsCount: todaySessionsCount.count,
          subjectsCount: subjectsCount.count,
          semestersCount: semestersCount.count,
        },
        recentLogs,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// UC-11 & UC-13: Quản lý người dùng & Phân quyền
// ==========================================

async function listUsers(req, res, next) {
  try {
    const { role, status, search, department } = req.query;
    let sql = `
      SELECT id, user_code, username, full_name, email, phone, department, role, status, created_at
      FROM users WHERE 1=1
    `;
    const params = [];

    if (role && role !== 'all') {
      sql += ' AND role = ?';
      params.push(role);
    }
    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (department && department !== 'all') {
      sql += ' AND department = ?';
      params.push(department);
    }
    if (search && search.trim()) {
      sql += ' AND (user_code LIKE ? OR username LIKE ? OR full_name LIKE ? OR email LIKE ?)';
      const q = `%${search.trim()}%`;
      params.push(q, q, q, q);
    }

    sql += ' ORDER BY created_at DESC';
    const items = await db.query(sql, params);

    const countsRows = await db.query(
      `SELECT role, COUNT(*) AS count FROM users GROUP BY role`
    );
    const counts = { all: 0, admin: 0, lecturer: 0, student: 0 };
    for (const r of countsRows) {
      counts[r.role] = Number(r.count);
      counts.all += Number(r.count);
    }

    const deptRows = await db.query(
      "SELECT DISTINCT department FROM users WHERE department IS NOT NULL AND department <> '' ORDER BY department ASC"
    );
    const departments = deptRows.map((d) => d.department);

    return res.json({ success: true, data: { items, counts, departments } });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const { user_code, username, password, full_name, email, phone, department, role, status } = req.body || {};

    if (!isNonEmpty(user_code) || !isNonEmpty(full_name) || !isNonEmpty(email)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mã người dùng, họ tên và email.',
      });
    }

    const cleanCode = String(user_code).trim();
    const cleanUsername = isNonEmpty(username) ? String(username).trim() : cleanCode.toLowerCase();
    const rawPassword = isNonEmpty(password) ? String(password) : '123456@';

    if (rawPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Email không đúng định dạng.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không đúng định dạng.' });
    }
    if (!['admin', 'lecturer', 'student'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
    }

    const dup = await db.query(
      'SELECT user_code, username, email FROM users WHERE user_code = ? OR username = ? OR email = ? LIMIT 1',
      [cleanCode, cleanUsername, email.trim()]
    );
    if (dup.length) {
      if (dup[0].user_code === cleanCode) {
        return res.status(409).json({ success: false, message: 'Mã người dùng đã tồn tại trong hệ thống.' });
      }
      if (dup[0].username === cleanUsername) {
        return res.status(409).json({ success: false, message: 'Tên đăng nhập đã tồn tại trong hệ thống.' });
      }
      return res.status(409).json({ success: false, message: 'Email đã tồn tại trong hệ thống.' });
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const result = await db.query(
      `INSERT INTO users (user_code, username, password_hash, full_name, email, phone, department, role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cleanCode,
        cleanUsername,
        passwordHash,
        full_name.trim(),
        email.trim(),
        phone ? String(phone).trim() : null,
        department ? String(department).trim() : null,
        role,
        status === 'locked' ? 'locked' : 'active',
      ]
    );

    await logAudit({
      userId: req.user.id,
      action: 'CREATE_USER',
      targetType: 'user',
      targetId: result.insertId,
      details: { user_code: cleanCode, username: cleanUsername, role },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo tài khoản người dùng thành công.',
      data: {
        id: result.insertId,
        username: cleanUsername,
        ...(isNonEmpty(password) ? {} : { temporaryPassword: rawPassword }),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const { user_code, full_name, email, phone, department, role, status, new_password } = req.body || {};

    const existing = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    if (!isNonEmpty(user_code) || !isNonEmpty(full_name) || !isNonEmpty(email)) {
      return res.status(400).json({ success: false, message: 'Mã người dùng, họ tên và email không được để trống.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Email không hợp lệ.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ.' });
    }

    const dup = await db.query(
      'SELECT id, user_code, email FROM users WHERE (user_code = ? OR email = ?) AND id <> ? LIMIT 1',
      [user_code.trim(), email.trim(), id]
    );
    if (dup.length) {
      return res.status(409).json({
        success: false,
        message: dup[0].user_code === user_code.trim() ? 'Mã người dùng bị trùng.' : 'Email đã được sử dụng.',
      });
    }

    const nextRole = ['admin', 'lecturer', 'student'].includes(role) ? role : existing[0].role;
    const nextStatus = ['active', 'locked'].includes(status) ? status : existing[0].status;

    await db.query(
      `UPDATE users SET user_code = ?, full_name = ?, email = ?, phone = ?, department = ?, role = ?, status = ? WHERE id = ?`,
      [
        user_code.trim(),
        full_name.trim(),
        email.trim(),
        phone ? String(phone).trim() : null,
        department ? String(department).trim() : null,
        nextRole,
        nextStatus,
        id,
      ]
    );

    if (isNonEmpty(new_password)) {
      if (String(new_password).length < 6) {
        return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      }
      const hash = await bcrypt.hash(String(new_password), 10);
      await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id]);
    }

    await logAudit({
      userId: req.user.id,
      action: 'UPDATE_USER',
      targetType: 'user',
      targetId: id,
      details: { role: nextRole, status: nextStatus },
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'Cập nhật thông tin người dùng thành công.' });
  } catch (err) {
    next(err);
  }
}

async function assignUserRole(req, res, next) {
  try {
    const { id } = req.params;
    const { role } = req.body || {};

    if (!['admin', 'lecturer', 'student'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
    }

    const existing = await db.query('SELECT id, username, role FROM users WHERE id = ? LIMIT 1', [id]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    await db.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);

    await logAudit({
      userId: req.user.id,
      action: 'ASSIGN_ROLE',
      targetType: 'user',
      targetId: id,
      details: { oldRole: existing[0].role, newRole: role },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Cập nhật phân quyền thành công. Quyền truy cập mới có hiệu lực ngay lập tức.',
    });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;
    const confirm = req.query.confirm === 'true';

    if (Number(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'Không thể tự xóa tài khoản đang đăng nhập.' });
    }

    const existing = await db.query('SELECT id, user_code, full_name, role FROM users WHERE id = ? LIMIT 1', [id]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    const [classCnt] = await db.query('SELECT COUNT(*) AS cnt FROM classes WHERE lecturer_id = ?', [id]);
    const [enrollCnt] = await db.query('SELECT COUNT(*) AS cnt FROM class_enrollments WHERE student_id = ?', [id]);
    const [attCnt] = await db.query('SELECT COUNT(*) AS cnt FROM attendances WHERE student_id = ?', [id]);
    const [leaveCnt] = await db.query('SELECT COUNT(*) AS cnt FROM leave_requests WHERE student_id = ?', [id]);

    const relatedTotal = classCnt.cnt + enrollCnt.cnt + attCnt.cnt + leaveCnt.cnt;

    if (classCnt.cnt > 0) {
      return res.status(409).json({
        success: false,
        message: `Giảng viên này đang phụ trách ${classCnt.cnt} lớp học phần. Vui lòng chuyển giảng viên phụ trách cho lớp trước khi xóa tài khoản.`,
      });
    }

    // UC-11 Ext b: Xóa tài khoản đang có dữ liệu liên quan -> cảnh báo và yêu cầu xác nhận
    if (relatedTotal > 0 && !confirm) {
      return res.status(409).json({
        success: false,
        requiresConfirmation: true,
        relatedCounts: {
          enrollments: enrollCnt.cnt,
          attendances: attCnt.cnt,
          leaveRequests: leaveCnt.cnt,
        },
        message: `Tài khoản ${existing[0].full_name} đang có dữ liệu liên quan (${enrollCnt.cnt} lớp đăng ký, ${attCnt.cnt} lượt điểm danh, ${leaveCnt.cnt} đơn xin phép). Bạn có chắc chắn muốn xóa toàn bộ dữ liệu liên quan không?`,
      });
    }

    await db.query('DELETE FROM users WHERE id = ?', [id]);

    await logAudit({
      userId: req.user.id,
      action: 'DELETE_USER',
      targetType: 'user',
      targetId: id,
      details: { user_code: existing[0].user_code, hadRelatedData: relatedTotal > 0 },
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'Đã xóa tài khoản người dùng.' });
  } catch (err) {
    next(err);
  }
}

function downloadUserImportTemplate(_req, res) {
  const sampleRows = [
    {
      'Mã người dùng': '4651050010',
      'Tên đăng nhập': 'sv.nguyenvanb',
      'Họ và tên': 'Nguyễn Văn B',
      'Email': 'sv.nguyenvanb@student.qnu.edu.vn',
      'Số điện thoại': '0912345678',
      'Đơn vị': 'CNTT K46A',
      'Vai trò': 'student',
      'Mật khẩu tạm': '123456@',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'NguoiDung');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="SQAS_Mau_Import_Nguoi_Dung.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

async function importUsersFromExcel(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn tệp Excel hoặc CSV.' });
    }

    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheet = wb.SheetNames[0];
    const rows = firstSheet ? XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' }) : [];
    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'Tệp không có dữ liệu.' });
    }

    let importedCount = 0;
    const skipped = [];

    for (let idx = 0; idx < rows.length; idx += 1) {
      const r = rows[idx];
      const userCode = String(r['Mã người dùng'] || r['user_code'] || '').trim();
      const username = String(r['Tên đăng nhập'] || r['username'] || userCode.toLowerCase()).trim();
      const fullName = String(r['Họ và tên'] || r['full_name'] || '').trim();
      const email = String(r['Email'] || r['email'] || `${username}@qnu.edu.vn`).trim();
      const phone = String(r['Số điện thoại'] || r['phone'] || '').trim();
      const department = String(r['Đơn vị'] || r['department'] || '').trim();
      const rawRole = String(r['Vai trò'] || r['role'] || 'student').trim().toLowerCase();
      const role = ['admin', 'lecturer', 'student'].includes(rawRole) ? rawRole : 'student';
      const rawPass = String(r['Mật khẩu tạm'] || r['password'] || '').trim() || '123456@';

      if (!userCode || !fullName || !isValidEmail(email)) {
        skipped.push({ row: idx + 2, userCode, reason: 'Thiếu thông tin bắt buộc hoặc email không hợp lệ' });
        continue;
      }

      const dup = await db.query(
        'SELECT id FROM users WHERE user_code = ? OR username = ? OR email = ? LIMIT 1',
        [userCode, username, email]
      );
      if (dup.length) {
        skipped.push({ row: idx + 2, userCode, reason: 'Trùng mã người dùng, tên đăng nhập hoặc email' });
        continue;
      }

      const hash = await bcrypt.hash(rawPass, 10);
      await db.query(
        `INSERT INTO users (user_code, username, password_hash, full_name, email, phone, department, role, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [userCode, username, hash, fullName, email, phone || null, department || null, role]
      );
      importedCount += 1;
    }

    return res.json({
      success: true,
      message: `Đã nhập ${importedCount} người dùng.${skipped.length ? ` Bỏ qua ${skipped.length} dòng lỗi/trùng.` : ''}`,
      data: { importedCount, skipped },
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// UC-12: Quản lý Môn học, Học kỳ, Lớp học
// ==========================================

async function listCatalog(_req, res, next) {
  try {
    const semesters = await db.query(
      `SELECT s.*, (SELECT COUNT(*) FROM classes c WHERE c.semester_id = s.id) AS class_count
       FROM semesters s ORDER BY s.start_date DESC`
    );
    const subjects = await db.query(
      `SELECT sub.*, (SELECT COUNT(*) FROM classes c WHERE c.subject_id = sub.id) AS class_count
       FROM subjects sub ORDER BY sub.subject_code ASC`
    );
    const classes = await db.query(
      `SELECT c.*, sub.subject_code, sub.name AS subject_name, sem.name AS semester_name, sem.academic_year,
              u.full_name AS lecturer_name, u.user_code AS lecturer_code,
              (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS student_count,
              (SELECT COUNT(*) FROM sessions se WHERE se.class_id = c.id) AS session_count
       FROM classes c
       JOIN subjects sub ON c.subject_id = sub.id
       JOIN semesters sem ON c.semester_id = sem.id
       JOIN users u ON c.lecturer_id = u.id
       ORDER BY c.created_at DESC`
    );
    const lecturers = await db.query(
      "SELECT id, user_code, full_name, department FROM users WHERE role = 'lecturer' AND status = 'active' ORDER BY full_name ASC"
    );

    return res.json({
      success: true,
      data: { semesters, subjects, classes, lecturers },
    });
  } catch (err) {
    next(err);
  }
}

async function createSemester(req, res, next) {
  try {
    const { semester_code, name, academic_year, start_date, end_date, is_current } = req.body || {};
    if (!isNonEmpty(semester_code) || !isNonEmpty(name) || !isNonEmpty(academic_year) || !start_date || !end_date) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ thông tin học kỳ.' });
    }
    if (new Date(end_date) <= new Date(start_date)) {
      return res.status(400).json({ success: false, message: 'Ngày kết thúc học kỳ phải sau ngày bắt đầu.' });
    }

    const dup = await db.query('SELECT id FROM semesters WHERE semester_code = ? LIMIT 1', [semester_code.trim()]);
    if (dup.length) {
      return res.status(409).json({ success: false, message: 'Mã học kỳ đã tồn tại.' });
    }

    if (is_current) {
      await db.query('UPDATE semesters SET is_current = 0');
    }

    const resInsert = await db.query(
      `INSERT INTO semesters (semester_code, name, academic_year, start_date, end_date, is_current)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [semester_code.trim(), name.trim(), academic_year.trim(), start_date, end_date, is_current ? 1 : 0]
    );
    return res.status(201).json({ success: true, message: 'Thêm học kỳ thành công.', data: { id: resInsert.insertId } });
  } catch (err) {
    next(err);
  }
}

async function updateSemester(req, res, next) {
  try {
    const { id } = req.params;
    const { semester_code, name, academic_year, start_date, end_date, is_current } = req.body || {};
    if (!isNonEmpty(semester_code) || !isNonEmpty(name) || !isNonEmpty(academic_year) || !start_date || !end_date) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ thông tin học kỳ.' });
    }
    if (new Date(end_date) <= new Date(start_date)) {
      return res.status(400).json({ success: false, message: 'Ngày kết thúc học kỳ phải sau ngày bắt đầu.' });
    }

    const dup = await db.query('SELECT id FROM semesters WHERE semester_code = ? AND id <> ? LIMIT 1', [semester_code.trim(), id]);
    if (dup.length) {
      return res.status(409).json({ success: false, message: 'Mã học kỳ đã tồn tại.' });
    }

    if (is_current) {
      await db.query('UPDATE semesters SET is_current = 0');
    }

    await db.query(
      `UPDATE semesters SET semester_code = ?, name = ?, academic_year = ?, start_date = ?, end_date = ?, is_current = ? WHERE id = ?`,
      [semester_code.trim(), name.trim(), academic_year.trim(), start_date, end_date, is_current ? 1 : 0, id]
    );
    return res.json({ success: true, message: 'Cập nhật học kỳ thành công.' });
  } catch (err) {
    next(err);
  }
}

async function deleteSemester(req, res, next) {
  try {
    const { id } = req.params;
    const [used] = await db.query('SELECT COUNT(*) AS cnt FROM classes WHERE semester_id = ?', [id]);
    if (used.cnt > 0) {
      return res.status(409).json({
        success: false,
        message: 'Học kỳ đang được sử dụng (đã có lớp học liên quan), không thể xóa.',
      });
    }
    await db.query('DELETE FROM semesters WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Đã xóa học kỳ.' });
  } catch (err) {
    next(err);
  }
}

async function createSubject(req, res, next) {
  try {
    const { subject_code, name, credits, department, status } = req.body || {};
    if (!isNonEmpty(subject_code) || !isNonEmpty(name)) {
      return res.status(400).json({ success: false, message: 'Mã môn học và tên môn học không được để trống.' });
    }

    const dup = await db.query('SELECT id FROM subjects WHERE subject_code = ? LIMIT 1', [subject_code.trim()]);
    if (dup.length) {
      return res.status(409).json({ success: false, message: 'Mã môn học đã tồn tại.' });
    }

    const resInsert = await db.query(
      `INSERT INTO subjects (subject_code, name, credits, department, status) VALUES (?, ?, ?, ?, ?)`,
      [
        subject_code.trim(),
        name.trim(),
        Number(credits) > 0 ? Number(credits) : 3,
        department ? department.trim() : 'Khoa Công nghệ Thông tin',
        status === 'inactive' ? 'inactive' : 'active',
      ]
    );
    return res.status(201).json({ success: true, message: 'Thêm môn học thành công.', data: { id: resInsert.insertId } });
  } catch (err) {
    next(err);
  }
}

async function updateSubject(req, res, next) {
  try {
    const { id } = req.params;
    const { subject_code, name, credits, department, status } = req.body || {};
    if (!isNonEmpty(subject_code) || !isNonEmpty(name)) {
      return res.status(400).json({ success: false, message: 'Mã môn học và tên môn học không được để trống.' });
    }

    const dup = await db.query('SELECT id FROM subjects WHERE subject_code = ? AND id <> ? LIMIT 1', [subject_code.trim(), id]);
    if (dup.length) {
      return res.status(409).json({ success: false, message: 'Mã môn học đã tồn tại.' });
    }

    await db.query(
      `UPDATE subjects SET subject_code = ?, name = ?, credits = ?, department = ?, status = ? WHERE id = ?`,
      [
        subject_code.trim(),
        name.trim(),
        Number(credits) > 0 ? Number(credits) : 3,
        department ? department.trim() : 'Khoa Công nghệ Thông tin',
        status === 'inactive' ? 'inactive' : 'active',
        id,
      ]
    );
    return res.json({ success: true, message: 'Cập nhật môn học thành công.' });
  } catch (err) {
    next(err);
  }
}

async function deleteSubject(req, res, next) {
  try {
    const { id } = req.params;
    const [used] = await db.query('SELECT COUNT(*) AS cnt FROM classes WHERE subject_id = ?', [id]);
    if (used.cnt > 0) {
      return res.status(409).json({
        success: false,
        message: 'Môn học đang được sử dụng (đã có lớp học liên quan), không thể xóa.',
      });
    }
    await db.query('DELETE FROM subjects WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Đã xóa môn học.' });
  } catch (err) {
    next(err);
  }
}

async function importSubjectsFromCsv(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn tệp CSV hoặc Excel.' });
    }
    let rows;
    try {
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const firstSheet = wb.SheetNames[0];
      rows = firstSheet ? XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' }) : [];
    } catch {
      return res.status(400).json({ success: false, message: 'Tệp không đúng định dạng CSV/Excel. Vui lòng chọn lại file.' });
    }
    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'Tệp không có dòng dữ liệu nào.' });
    }

    const headers = Object.keys(rows[0]).map((h) => h.trim().toLowerCase());
    const hasCode = headers.some((h) => ['mã môn', 'ma mon', 'mã môn học', 'subject_code'].includes(h));
    const hasName = headers.some((h) => ['tên môn', 'ten mon', 'tên môn học', 'name'].includes(h));
    if (!hasCode || !hasName) {
      return res.status(400).json({
        success: false,
        message: 'File thiếu cột bắt buộc ("Mã môn học" và "Tên môn học"). Vui lòng kiểm tra và chọn lại file.',
      });
    }

    let importedCount = 0;
    let skippedCount = 0;
    for (const r of rows) {
      const code = String(r['Mã môn học'] || r['Mã môn'] || r['subject_code'] || '').trim();
      const name = String(r['Tên môn học'] || r['Tên môn'] || r['name'] || '').trim();
      const credits = Number(r['Số tín chỉ'] || r['Số TC'] || r['credits'] || 3) || 3;
      const department = String(r['Bộ môn'] || r['Bộ môn phụ trách'] || r['department'] || 'Khoa Công nghệ Thông tin').trim();
      if (!code || !name) {
        skippedCount += 1;
        continue;
      }
      const dup = await db.query('SELECT id FROM subjects WHERE subject_code = ? LIMIT 1', [code]);
      if (dup.length) {
        skippedCount += 1;
        continue;
      }
      await db.query(
        'INSERT INTO subjects (subject_code, name, credits, department, status) VALUES (?, ?, ?, ?, "active")',
        [code, name, credits, department]
      );
      importedCount += 1;
    }

    return res.json({
      success: true,
      message: `Đã nhập ${importedCount} môn học.${skippedCount ? ` Bỏ qua ${skippedCount} dòng trùng hoặc thiếu thông tin.` : ''}`,
      data: { importedCount, skippedCount },
    });
  } catch (err) {
    next(err);
  }
}

async function adminCreateClass(req, res, next) {
  try {
    const { class_code, name, subject_id, semester_id, lecturer_id, room, schedule_note } = req.body || {};
    if (!isNonEmpty(class_code) || !isNonEmpty(name) || !subject_id || !semester_id || !lecturer_id) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin lớp học.' });
    }

    const dup = await db.query('SELECT id FROM classes WHERE class_code = ? LIMIT 1', [class_code.trim()]);
    if (dup.length) {
      return res.status(409).json({ success: false, message: 'Mã lớp học phần đã tồn tại.' });
    }

    const resInsert = await db.query(
      `INSERT INTO classes (class_code, name, subject_id, semester_id, lecturer_id, room, schedule_note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [class_code.trim(), name.trim(), subject_id, semester_id, lecturer_id, room || null, schedule_note || null]
    );
    return res.status(201).json({ success: true, message: 'Tạo lớp học thành công.', data: { id: resInsert.insertId } });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateClass(req, res, next) {
  try {
    const { id } = req.params;
    const { class_code, name, subject_id, semester_id, lecturer_id, room, schedule_note, status } = req.body || {};
    if (!isNonEmpty(class_code) || !isNonEmpty(name) || !subject_id || !semester_id || !lecturer_id) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin lớp học.' });
    }

    const dup = await db.query('SELECT id FROM classes WHERE class_code = ? AND id <> ? LIMIT 1', [class_code.trim(), id]);
    if (dup.length) {
      return res.status(409).json({ success: false, message: 'Mã lớp học phần đã tồn tại.' });
    }

    await db.query(
      `UPDATE classes SET class_code = ?, name = ?, subject_id = ?, semester_id = ?, lecturer_id = ?, room = ?, schedule_note = ?, status = ? WHERE id = ?`,
      [class_code.trim(), name.trim(), subject_id, semester_id, lecturer_id, room || null, schedule_note || null, status || 'active', id]
    );
    return res.json({ success: true, message: 'Cập nhật lớp học thành công.' });
  } catch (err) {
    next(err);
  }
}

async function adminDeleteClass(req, res, next) {
  try {
    const { id } = req.params;
    const [sessUsed] = await db.query('SELECT COUNT(*) AS cnt FROM sessions WHERE class_id = ?', [id]);
    const [enrollUsed] = await db.query('SELECT COUNT(*) AS cnt FROM class_enrollments WHERE class_id = ?', [id]);
    if (sessUsed.cnt > 0 || enrollUsed.cnt > 0) {
      return res.status(409).json({
        success: false,
        message: 'Lớp học đang được sử dụng (đã có buổi học hoặc sinh viên đăng ký), không thể xóa.',
      });
    }
    await db.query('DELETE FROM classes WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Đã xóa lớp học.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// UC-14: Sao lưu & Khôi phục dữ liệu
// ==========================================

function runMysqldump(targetFilePath) {
  return new Promise((resolve, reject) => {
    const args = [
      `-h${env.db.host}`,
      `-P${env.db.port}`,
      `-u${env.db.user}`,
      '--single-transaction',
      '--routines',
      '--triggers',
      env.db.database,
    ];
    if (env.db.password) {
      args.unshift(`-p${env.db.password}`);
    }
    execFile('mysqldump', args, { maxBuffer: 50 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        return reject(new Error(stderr || error.message));
      }
      fs.writeFileSync(targetFilePath, stdout, 'utf8');
      resolve();
    });
  });
}

function escapeSqlVal(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' || typeof val === 'bigint') return String(val);
  if (val instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `'${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())} ${pad(val.getHours())}:${pad(val.getMinutes())}:${pad(val.getSeconds())}'`;
  }
  if (typeof val === 'object') {
    val = JSON.stringify(val);
  }
  return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

async function runNodeSqlFallbackDump(targetFilePath, backupType = 'full') {
  const tablesRows = await db.query('SHOW TABLES');
  const key = Object.keys(tablesRows[0])[0];
  const attendanceOnlyTables = new Set(['attendances', 'sessions', 'leave_requests']);
  const lines = [
    `-- SQAS SQL Backup (${backupType}) (${new Date().toISOString()})`,
    `SET FOREIGN_KEY_CHECKS = 0;`,
    '',
  ];

  for (const tRow of tablesRows) {
    const tableName = tRow[key];
    if (backupType === 'attendance' && !attendanceOnlyTables.has(tableName)) {
      continue;
    }
    const createRows = await db.query(`SHOW CREATE TABLE \`${tableName}\``);
    lines.push(`DROP TABLE IF EXISTS \`${tableName}\`;`);
    lines.push(`${createRows[0]['Create Table']};`);
    const rows = await db.query(`SELECT * FROM \`${tableName}\``);
    if (rows.length) {
      const cols = Object.keys(rows[0]).map((c) => `\`${c}\``).join(', ');
      for (const r of rows) {
        const vals = Object.values(r).map(escapeSqlVal).join(', ');
        lines.push(`INSERT INTO \`${tableName}\` (${cols}) VALUES (${vals});`);
      }
    }
    lines.push('');
  }
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  fs.writeFileSync(targetFilePath, lines.join('\n'), 'utf8');
}

async function listBackups(_req, res, next) {
  try {
    const items = await db.query(
      `SELECT b.*, u.full_name AS created_by_name
       FROM backups b
       LEFT JOIN users u ON b.created_by = u.id
       ORDER BY b.created_at DESC, b.id DESC`
    );
    const schedRows = await db.query(
      'SELECT setting_value FROM system_settings WHERE setting_key = ? LIMIT 1',
      [BACKUP_SCHEDULE_KEY]
    );
    let schedule = DEFAULT_BACKUP_SCHEDULE;
    if (schedRows.length && schedRows[0].setting_value) {
      const raw = schedRows[0].setting_value;
      schedule = typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
    return res.json({ success: true, data: { items, schedule } });
  } catch (err) {
    next(err);
  }
}

async function getBackupSchedule(_req, res, next) {
  try {
    const rows = await db.query(
      'SELECT setting_value FROM system_settings WHERE setting_key = ? LIMIT 1',
      [BACKUP_SCHEDULE_KEY]
    );
    let schedule = DEFAULT_BACKUP_SCHEDULE;
    if (rows.length && rows[0].setting_value) {
      const raw = rows[0].setting_value;
      schedule = typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
    return res.json({ success: true, data: { schedule } });
  } catch (err) {
    next(err);
  }
}

async function saveBackupSchedule(req, res, next) {
  try {
    const {
      enabled = true,
      frequency = 'daily',
      runTime = '02:00',
      retentionDays = 30,
      notifyEmail = '',
    } = req.body || {};

    const cleanSchedule = {
      enabled: Boolean(enabled),
      frequency: ['daily', 'weekly', 'hourly'].includes(frequency) ? frequency : 'daily',
      runTime: /^\d{2}:\d{2}$/.test(String(runTime)) ? String(runTime) : '02:00',
      retentionDays: Math.max(1, Math.min(365, Number(retentionDays) || 30)),
      notifyEmail: String(notifyEmail || '').trim(),
    };

    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [BACKUP_SCHEDULE_KEY, JSON.stringify(cleanSchedule), req.user.id]
    );

    await logAudit({
      userId: req.user.id,
      action: 'UPDATE_BACKUP_SCHEDULE',
      targetType: 'system_settings',
      targetId: BACKUP_SCHEDULE_KEY,
      details: cleanSchedule,
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Đã lưu cấu hình lịch sao lưu tự động.',
      data: { schedule: cleanSchedule },
    });
  } catch (err) {
    next(err);
  }
}

async function createBackup(req, res, next) {
  try {
    if (req.body?.simulateFailure || process.env.SIMULATE_BACKUP_FAILURE === 'true') {
      throw new Error('Sự cố giả lập: Không thể kết nối ổ lưu trữ hoặc hết dung lượng đĩa.');
    }

    if (!fs.existsSync(env.paths.backupDir)) {
      fs.mkdirSync(env.paths.backupDir, { recursive: true });
    }

    const rawType = req.body?.backupType;
    const backupType = ['full', 'diff', 'attendance', 'manual'].includes(rawType) ? rawType : 'full';
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const fileName = `backup_sqas_${backupType}_${stamp}.sql`;
    const fullPath = path.join(env.paths.backupDir, fileName);

    if (backupType === 'attendance') {
      await runNodeSqlFallbackDump(fullPath, 'attendance');
    } else {
      try {
        await runMysqldump(fullPath);
      } catch {
        await runNodeSqlFallbackDump(fullPath, backupType);
      }
    }

    const stat = fs.statSync(fullPath);
    const insertRes = await db.query(
      `INSERT INTO backups (file_name, file_path, file_size_bytes, backup_type, status, created_by)
       VALUES (?, ?, ?, ?, 'success', ?)`,
      [fileName, fullPath, stat.size, backupType, req.user.id]
    );

    await logAudit({
      userId: req.user.id,
      action: 'CREATE_BACKUP',
      targetType: 'backup',
      targetId: insertRes.insertId,
      details: { fileName, filePath: fullPath, backupType, size: stat.size },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: `Sao lưu dữ liệu hoàn tất. Tệp được lưu tại: ${fullPath}`,
      data: {
        id: insertRes.insertId,
        fileName,
        filePath: fullPath,
        backupType,
        fileSizeBytes: stat.size,
      },
    });
  } catch (err) {
    console.error('[SQAS Backup Error]', err?.message || err);
    return res.status(500).json({
      success: false,
      message: 'Sao lưu dữ liệu thất bại. Vui lòng kiểm tra quyền ghi thư mục hoặc kết nối CSDL.',
    });
  }
}

async function downloadBackup(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await db.query('SELECT * FROM backups WHERE id = ? LIMIT 1', [id]);
    if (!rows.length || !fs.existsSync(rows[0].file_path)) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tệp sao lưu.' });
    }
    await logAudit({
      userId: req.user.id,
      action: 'DOWNLOAD_BACKUP',
      targetType: 'backup',
      targetId: id,
      details: { fileName: rows[0].file_name },
      ipAddress: req.ip,
    });
    return res.download(rows[0].file_path, rows[0].file_name);
  } catch (err) {
    next(err);
  }
}

async function requestRestoreOtp(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await db.query('SELECT id, file_name FROM backups WHERE id = ? AND status = "success" LIMIT 1', [id]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bản sao lưu hợp lệ.' });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const key = `${req.user.id}:${id}`;
    restoreOtpStore.set(key, {
      otp: code,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    await createNotification({
      userId: req.user.id,
      title: 'Mã OTP xác thực khôi phục CSDL',
      message: `Mã OTP để khôi phục từ bản ${rows[0].file_name} là: ${code} (hiệu lực 5 phút).`,
      type: 'warning',
      relatedUrl: '/admin/backup',
    });

    await logAudit({
      userId: req.user.id,
      action: 'REQUEST_RESTORE_OTP',
      targetType: 'backup',
      targetId: id,
      details: { fileName: rows[0].file_name },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: `Đã cấp mã OTP xác thực tới ${req.user.email} và hộp thông báo hệ thống.`,
      data: {
        otpPreview: code,
        expiresInSeconds: 300,
        email: req.user.email,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function restoreBackup(req, res, next) {
  try {
    const { id } = req.params;
    const { otp } = req.body || {};

    const key = `${req.user.id}:${id}`;
    const stored = restoreOtpStore.get(key);
    if (!stored || stored.expiresAt < Date.now() || String(otp || '').trim() !== stored.otp) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP xác thực khôi phục không hợp lệ hoặc đã hết hạn.',
      });
    }
    restoreOtpStore.delete(key);

    const rows = await db.query('SELECT * FROM backups WHERE id = ? AND status = "success" LIMIT 1', [id]);
    if (!rows.length || !fs.existsSync(rows[0].file_path)) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bản sao lưu hợp lệ.' });
    }

    const sqlContent = fs.readFileSync(rows[0].file_path, 'utf8');
    const mysql = require('mysql2/promise');
    const conn = await mysql.createConnection({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      multipleStatements: true,
      timezone: '+07:00',
    });

    try {
      await conn.query(sqlContent);
    } finally {
      await conn.end();
    }

    await logAudit({
      userId: req.user.id,
      action: 'RESTORE_BACKUP',
      targetType: 'backup',
      targetId: id,
      details: { fileName: rows[0].file_name },
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: `Khôi phục dữ liệu từ bản sao lưu ${rows[0].file_name} thành công.`,
    });
  } catch (err) {
    next(err);
  }
}

async function exportBackupAuditLogs(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT al.id, al.action, al.target_id, al.details, al.ip_address, al.created_at,
              u.username, u.full_name
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       WHERE al.action IN ('CREATE_BACKUP', 'DOWNLOAD_BACKUP', 'RESTORE_BACKUP', 'REQUEST_RESTORE_OTP', 'UPDATE_BACKUP_SCHEDULE')
       ORDER BY al.created_at DESC
       LIMIT 300`
    );

    const sheetRows = rows.map((r, idx) => ({
      STT: idx + 1,
      'Thao tác': r.action,
      'ID đối tượng': r.target_id || '',
      'Người thực hiện': r.full_name ? `${r.full_name} (${r.username})` : 'Hệ thống',
      'Chi tiết': typeof r.details === 'object' ? JSON.stringify(r.details) : r.details || '',
      'Địa chỉ IP': r.ip_address || '',
      'Thời điểm': r.created_at,
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(
      sheetRows.length ? sheetRows : [{ 'Thông báo': 'Chưa có nhật ký sao lưu / khôi phục nào.' }]
    );
    XLSX.utils.book_append_sheet(wb, ws, 'BackupAuditLog');
    const csv = XLSX.utils.sheet_to_csv(ws);
    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="SQAS_BackupAuditLog_${dateTag}.csv"`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    return res.send('\uFEFF' + csv);
  } catch (err) {
    next(err);
  }
}

async function listAuditLogs(req, res, next) {
  try {
    const { action } = req.query;
    let sql = `
      SELECT al.*, u.username, u.full_name, u.role
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
    const params = [];
    if (action && action !== 'all') {
      sql += ' AND al.action = ?';
      params.push(action);
    }
    sql += ' ORDER BY al.created_at DESC LIMIT 150';
    const items = await db.query(sql, params);
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  listUsers,
  createUser,
  updateUser,
  assignUserRole,
  deleteUser,
  downloadUserImportTemplate,
  importUsersFromExcel,
  listCatalog,
  createSemester,
  updateSemester,
  deleteSemester,
  createSubject,
  updateSubject,
  deleteSubject,
  importSubjectsFromCsv,
  adminCreateClass,
  adminUpdateClass,
  adminDeleteClass,
  listBackups,
  getBackupSchedule,
  saveBackupSchedule,
  createBackup,
  downloadBackup,
  requestRestoreOtp,
  restoreBackup,
  exportBackupAuditLogs,
  listAuditLogs,
};

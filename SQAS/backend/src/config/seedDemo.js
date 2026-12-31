const bcrypt = require('bcryptjs');
const db = require('./db');
const env = require('./env');
const { generateUniqueSessionCode } = require('./ensureSchema');

function formatMysqlDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatMysqlDateTime(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${formatMysqlDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Khởi tạo dữ liệu mẫu chuẩn (idempotent) giúp hệ thống sẵn sàng sử dụng ngay
 * cho cả 3 vai trò: Sinh viên (sv.tranvanb), Giảng viên (gv.nguyenvanan), Quản trị viên (admin.fit).
 */
async function ensureDemoData() {
  // 1. Đảm bảo học kỳ & môn học cơ bản tồn tại
  await db.query(
    `INSERT IGNORE INTO semesters (semester_code, name, academic_year, start_date, end_date, is_current) VALUES
     ('HK1-2526', 'Học kỳ 1', '2025-2026', '2025-09-01', '2026-01-15', 0),
     ('HK2-2526', 'Học kỳ 2', '2025-2026', '2026-01-20', '2026-12-31', 1),
     ('HK1-2627', 'Học kỳ 1', '2026-2027', '2026-09-01', '2027-01-15', 0)`
  );

  await db.query(
    `INSERT IGNORE INTO subjects (subject_code, name, credits, department, status) VALUES
     ('INT3306', 'Phát triển ứng dụng Web', 3, 'Công nghệ phần mềm', 'active'),
     ('INT2208', 'Cơ sở dữ liệu nâng cao', 3, 'Hệ thống thông tin', 'active'),
     ('INT3110', 'Mạng máy tính & Truyền thông', 4, 'Mạng & An toàn thông tin', 'active'),
     ('INT3208', 'An toàn & Bảo mật thông tin', 3, 'Mạng & An toàn thông tin', 'active'),
     ('INT3401', 'Phát triển ứng dụng di động', 3, 'Công nghệ phần mềm', 'active')`
  );

  // Kiểm tra nhanh nếu đã có đủ tài khoản demo chính & lớp mẫu thì chỉ đảm bảo có buổi học hôm nay
  const existingDemo = await db.query(
    "SELECT username, id FROM users WHERE username IN ('admin.fit', 'gv.nguyenvanan', 'sv.tranvanb')"
  );
  const userByUsername = new Map(existingDemo.map((u) => [u.username, u.id]));

  let demoPassHash = null;
  const getDemoPassHash = async () => {
    if (!demoPassHash) {
      demoPassHash = await bcrypt.hash(process.env.DEMO_PASSWORD || '123456@', 8);
    }
    return demoPassHash;
  };

  // 2. Tài khoản Admin
  if (!userByUsername.has('admin.fit')) {
    const adminPass = process.env.ADMIN_PASSWORD || '123456@';
    const adminHash = await bcrypt.hash(adminPass, 8);
    await db.query(
      `INSERT IGNORE INTO users (user_code, username, password_hash, full_name, email, department, role, status)
       VALUES (?, 'admin.fit', ?, ?, ?, 'Khoa Công nghệ Thông tin', 'admin', 'active')`,
      [
        process.env.ADMIN_CODE || 'ADM001',
        adminHash,
        process.env.ADMIN_FULLNAME || 'Quản trị viên Khoa CNTT',
        process.env.ADMIN_EMAIL || 'admin.fit@qnu.edu.vn',
      ]
    );
  }

  // 3. Tài khoản Giảng viên mẫu & Sinh viên mẫu
  const demoUsers = [
    {
      user_code: 'GV10293',
      username: 'gv.nguyenvanan',
      full_name: 'TS. Nguyễn Văn An',
      email: 'gv.nguyenvanan@qnu.edu.vn',
      phone: '0914123456',
      department: 'Bộ môn Công nghệ Phần mềm',
      role: 'lecturer',
    },
    {
      user_code: 'GV10294',
      username: 'gv.lethikim',
      full_name: 'ThS. Lê Thị Kim',
      email: 'gv.lethikim@qnu.edu.vn',
      phone: '0914223344',
      department: 'Bộ môn Hệ thống Thông tin',
      role: 'lecturer',
    },
    {
      user_code: '4651050002',
      username: 'sv.tranvanb',
      full_name: 'Trần Văn B',
      email: 'sv.tranvanb@student.qnu.edu.vn',
      phone: '0987654321',
      department: 'CNTT K46A',
      role: 'student',
    },
    {
      user_code: '4651050003',
      username: 'sv.lethic',
      full_name: 'Lê Thị Cẩm',
      email: 'sv.lethic@student.qnu.edu.vn',
      phone: '0987111222',
      department: 'CNTT K46A',
      role: 'student',
    },
    {
      user_code: '4651050004',
      username: 'sv.phamminhd',
      full_name: 'Phạm Minh Dũng',
      email: 'sv.phamminhd@student.qnu.edu.vn',
      phone: '0987111333',
      department: 'CNTT K46A',
      role: 'student',
    },
    {
      user_code: '4651050005',
      username: 'sv.hoangthie',
      full_name: 'Hoàng Thị Yến',
      email: 'sv.hoangthie@student.qnu.edu.vn',
      phone: '0987111444',
      department: 'CNTT K46B',
      role: 'student',
    },
    {
      user_code: '4651050006',
      username: 'sv.vovanf',
      full_name: 'Võ Văn Phúc',
      email: 'sv.vovanf@student.qnu.edu.vn',
      phone: '0987111555',
      department: 'CNTT K46B',
      role: 'student',
    },
    {
      user_code: '4651050099',
      username: 'sv.chuacolich',
      full_name: 'Nguyễn Chưa Có Lịch',
      email: 'sv.chuacolich@student.qnu.edu.vn',
      phone: '0987999000',
      department: 'CNTT K46C',
      role: 'student',
    },
  ];

  for (const u of demoUsers) {
    const found = await db.query('SELECT id FROM users WHERE username = ? OR user_code = ? LIMIT 1', [
      u.username,
      u.user_code,
    ]);
    if (!found.length) {
      const hash = await getDemoPassHash();
      await db.query(
        `INSERT INTO users (user_code, username, password_hash, full_name, email, phone, department, role, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [u.user_code, u.username, hash, u.full_name, u.email, u.phone, u.department, u.role]
      );
    }
  }

  const [lecturer] = await db.query("SELECT id FROM users WHERE username = 'gv.nguyenvanan' LIMIT 1");
  const [studentB] = await db.query("SELECT id FROM users WHERE username = 'sv.tranvanb' LIMIT 1");
  if (!lecturer || !studentB) return;

  const [sem] = await db.query('SELECT id FROM semesters ORDER BY is_current DESC, start_date DESC LIMIT 1');
  const subjects = await db.query(
    "SELECT id, subject_code FROM subjects WHERE subject_code IN ('INT3306', 'INT2208', 'INT3110')"
  );
  const subMap = new Map(subjects.map((s) => [s.subject_code, s.id]));
  if (!sem || !subMap.has('INT3306')) return;

  // 4. Lớp học phần mẫu
  const demoClasses = [
    {
      class_code: 'INT3306_K46A',
      name: 'CNTT K46A - Nhóm 1',
      subject_id: subMap.get('INT3306'),
      room: 'A3.106',
      schedule_note: 'Thứ 2, Thứ 5 (07:30 - 10:00)',
    },
    {
      class_code: 'INT2208_K46A',
      name: 'CNTT K46A - CSDL Nâng cao',
      subject_id: subMap.get('INT2208'),
      room: 'B2.204',
      schedule_note: 'Thứ 3, Thứ 6 (13:30 - 16:00)',
    },
    {
      class_code: 'INT3110_K46B',
      name: 'CNTT K46B - Mạng máy tính',
      subject_id: subMap.get('INT3110'),
      room: 'PM.302',
      schedule_note: 'Thứ 4 (07:30 - 11:00)',
    },
  ];

  for (const c of demoClasses) {
    if (!c.subject_id) continue;
    await db.query(
      `INSERT IGNORE INTO classes (class_code, name, subject_id, semester_id, lecturer_id, room, schedule_note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [c.class_code, c.name, c.subject_id, sem.id, lecturer.id, c.room, c.schedule_note]
    );
  }

  const classes = await db.query(
    "SELECT id, class_code, room FROM classes WHERE class_code IN ('INT3306_K46A', 'INT2208_K46A', 'INT3110_K46B')"
  );
  const classMap = new Map(classes.map((c) => [c.class_code, c]));

  // Ghi danh sinh viên mẫu (trừ sv.chuacolich để phục vụ TC_09)
  const enrolledStudents = await db.query(
    "SELECT id, username FROM users WHERE role = 'student' AND username <> 'sv.chuacolich'"
  );
  for (const cls of classes) {
    for (const st of enrolledStudents) {
      await db.query('INSERT IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)', [cls.id, st.id]);
    }
  }

  // 5. Tạo buổi học mẫu nếu lớp chưa có dữ liệu buổi học
  const webClass = classMap.get('INT3306_K46A');
  const dbClass = classMap.get('INT2208_K46A');
  const netClass = classMap.get('INT3110_K46B');

  const now = new Date();
  const todayStr = formatMysqlDate(now);

  if (webClass) {
    const existingWebSess = await db.query('SELECT id FROM sessions WHERE class_id = ? LIMIT 1', [webClass.id]);
    if (!existingWebSess.length) {
      // 3 buổi quá khứ (closed) + 1 buổi đang diễn ra hôm nay + 2 buổi sắp tới
      const pastOffsets = [-10, -7, -3];
      const pastSessionIds = [];
      for (let i = 0; i < pastOffsets.length; i += 1) {
        const d = new Date(now.getTime() + pastOffsets[i] * 24 * 60 * 60 * 1000);
        const start = new Date(d);
        start.setHours(7, 30, 0, 0);
        const end = new Date(d);
        end.setHours(10, 0, 0, 0);
        const code = await generateUniqueSessionCode();
        const resSess = await db.query(
          `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, status, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'closed', ?)`,
          [
            code,
            webClass.id,
            `Buổi ${i + 1}: ${i === 1 ? 'Thực hành REST API' : 'Kiến trúc Web & Bảo mật'}`,
            formatMysqlDate(d),
            formatMysqlDateTime(start),
            formatMysqlDateTime(end),
            i === 1 ? 'PM.201' : webClass.room,
            i === 1 ? 'lab' : 'theory',
            lecturer.id,
          ]
        );
        pastSessionIds.push({ id: resSess.insertId, date: start });
      }

      // Điểm danh mẫu cho các buổi quá khứ
      for (const st of enrolledStudents) {
        const isLateStudent = st.username === 'sv.lethic';
        const isRiskStudent = st.username === 'sv.vovanf';
        for (let idx = 0; idx < pastSessionIds.length; idx += 1) {
          const ps = pastSessionIds[idx];
          if (isRiskStudent && idx < 2) {
            // 2 buổi vắng -> tỷ lệ 33% (Nguy cơ cấm thi)
            await db.query(
              `INSERT IGNORE INTO attendances (session_id, student_id, status, method, marked_by)
               VALUES (?, ?, 'absent', 'manual', ?)`,
              [ps.id, st.id, lecturer.id]
            );
          } else {
            const stStatus = isLateStudent && idx === 1 ? 'late' : 'present';
            const checkedAt = new Date(ps.date.getTime() + (stStatus === 'late' ? 20 : 5) * 60 * 1000);
            await db.query(
              `INSERT IGNORE INTO attendances (session_id, student_id, status, method, checked_in_at)
               VALUES (?, ?, ?, 'qr', ?)`,
              [ps.id, st.id, stStatus, formatMysqlDateTime(checkedAt)]
            );
          }
        }
      }

      // 2 buổi sắp tới (1 lý thuyết, 1 thực hành)
      for (let i = 1; i <= 2; i += 1) {
        const d = new Date(now.getTime() + i * 2 * 24 * 60 * 60 * 1000);
        const start = new Date(d);
        start.setHours(i === 1 ? 7 : 13, 30, 0, 0);
        const end = new Date(d);
        end.setHours(i === 1 ? 10 : 16, 0, 0, 0);
        const code = await generateUniqueSessionCode();
        await db.query(
          `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, status, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`,
          [
            code,
            webClass.id,
            i === 1 ? 'Buổi 5: React Hooks & WebSocket' : 'Buổi 6: Thực hành Triển khai Docker',
            formatMysqlDate(d),
            formatMysqlDateTime(start),
            formatMysqlDateTime(end),
            i === 1 ? webClass.room : 'PM.201',
            i === 1 ? 'theory' : 'lab',
            lecturer.id,
          ]
        );
      }
    }

    // Luôn đảm bảo có 1 buổi học đang diễn ra hôm nay cho lớp INT3306_K46A để test QR & Realtime tức thì
    const todayActive = await db.query(
      `SELECT id FROM sessions WHERE class_id = ? AND session_date = ? AND status = 'active' LIMIT 1`,
      [webClass.id, todayStr]
    );
    if (!todayActive.length) {
      const start = new Date(now.getTime() - 15 * 60 * 1000);
      const end = new Date(now.getTime() + 180 * 60 * 1000);
      const code = await generateUniqueSessionCode();
      await db.query(
        `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, status, created_by)
         VALUES (?, ?, 'Buổi học hôm nay — Điểm danh QR động', ?, ?, ?, ?, 'theory', 'active', ?)`,
        [code, webClass.id, todayStr, formatMysqlDateTime(start), formatMysqlDateTime(end), webClass.room, lecturer.id]
      );
    }
  }

  if (dbClass) {
    const existingDbSess = await db.query('SELECT id FROM sessions WHERE class_id = ? LIMIT 1', [dbClass.id]);
    if (!existingDbSess.length) {
      const dPast = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
      const sPast = new Date(dPast);
      sPast.setHours(13, 30, 0, 0);
      const ePast = new Date(dPast);
      ePast.setHours(16, 0, 0, 0);
      const code1 = await generateUniqueSessionCode();
      const resDbPast = await db.query(
        `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, status, created_by)
         VALUES (?, ?, 'Tối ưu hóa truy vấn SQL', ?, ?, ?, ?, 'theory', 'closed', ?)`,
        [code1, dbClass.id, formatMysqlDate(dPast), formatMysqlDateTime(sPast), formatMysqlDateTime(ePast), dbClass.room, lecturer.id]
      );

      for (const st of enrolledStudents) {
        await db.query(
          `INSERT IGNORE INTO attendances (session_id, student_id, status, method, checked_in_at)
           VALUES (?, ?, 'present', 'qr', ?)`,
          [resDbPast.insertId, st.id, formatMysqlDateTime(new Date(sPast.getTime() + 4 * 60 * 1000))]
        );
      }

      const dNext = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
      const sNext = new Date(dNext);
      sNext.setHours(13, 30, 0, 0);
      const eNext = new Date(dNext);
      eNext.setHours(16, 0, 0, 0);
      const code2 = await generateUniqueSessionCode();
      const resDbNext = await db.query(
        `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, status, created_by)
         VALUES (?, ?, 'Thực hành Index & Partitioning', ?, ?, ?, 'PM.301', 'lab', 'scheduled', ?)`,
        [code2, dbClass.id, formatMysqlDate(dNext), formatMysqlDateTime(sNext), formatMysqlDateTime(eNext), lecturer.id]
      );

      // Tạo 1 đơn xin phép chờ duyệt mẫu cho sv.tranvanb
      await db.query(
        `INSERT IGNORE INTO leave_requests (request_code, student_id, class_id, session_id, reason, status)
         VALUES ('NP-2026-DEMO1', ?, ?, ?, 'Em bị sốt cao có giấy khám bệnh của trạm y tế, xin phép giảng viên cho nghỉ buổi thực hành.', 'pending')`,
        [studentB.id, dbClass.id, resDbNext.insertId]
      );
    }
  }

  if (netClass) {
    const existingNetSess = await db.query('SELECT id FROM sessions WHERE class_id = ? LIMIT 1', [netClass.id]);
    if (!existingNetSess.length) {
      const dNext = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      const sNext = new Date(dNext);
      sNext.setHours(7, 30, 0, 0);
      const eNext = new Date(dNext);
      eNext.setHours(11, 0, 0, 0);
      const code = await generateUniqueSessionCode();
      await db.query(
        `INSERT INTO sessions (session_code, class_id, title, session_date, start_time, end_time, room, session_type, status, created_by)
         VALUES (?, ?, 'Thực hành cấu hình Routing & VLAN', ?, ?, ?, ?, 'lab', 'scheduled', ?)`,
        [code, netClass.id, formatMysqlDate(dNext), formatMysqlDateTime(sNext), formatMysqlDateTime(eNext), netClass.room, lecturer.id]
      );
    }
  }

  // 6. Thông báo mẫu cho sv.tranvanb nếu chưa có
  const existingNotif = await db.query('SELECT id FROM notifications WHERE user_id = ? LIMIT 1', [studentB.id]);
  if (!existingNotif.length) {
    await db.query(
      `INSERT INTO notifications (user_id, title, message, type, related_url)
       VALUES (?, 'Chào mừng đến với SQAS', 'Bạn đã được xếp lịch học kỳ 2 năm học 2025-2026. Kiểm tra Thời khóa biểu và điểm danh bằng mã QR động mỗi buổi học.', 'info', '/student/schedule')`,
      [studentB.id]
    );
  }
}

if (require.main === module) {
  const { ensureSchema } = require('./ensureSchema');
  ensureSchema()
    .then(() => ensureDemoData())
    .then(() => {
      console.log('[SQAS] Đã khởi tạo dữ liệu mẫu thành công.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[SQAS] Lỗi seed dữ liệu mẫu:', err);
      process.exit(1);
    });
}

module.exports = {
  ensureDemoData,
};

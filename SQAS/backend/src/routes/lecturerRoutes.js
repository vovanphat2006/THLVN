const express = require('express');
const lecturerController = require('../controllers/lecturerController');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { excelUpload } = require('../middlewares/upload');

const router = express.Router();

router.use(requireAuth, requireRole('lecturer'));

router.get('/dashboard', lecturerController.getDashboard);
router.get('/catalog-options', lecturerController.getCatalogOptions);

// UC-05: Quản lý lớp học & danh sách sinh viên
router.get('/classes', lecturerController.listClasses);
router.post('/classes', lecturerController.createClass);
router.get('/classes/import-template', lecturerController.downloadImportTemplate);
router.get('/classes/:id', lecturerController.getClassDetail);
router.put('/classes/:id', lecturerController.updateClass);
router.delete('/classes/:id', lecturerController.deleteClass);
router.post('/classes/:id/students', lecturerController.addStudentToClass);
router.delete('/classes/:id/students/:studentId', lecturerController.removeStudentFromClass);
router.post('/classes/:id/import-students', excelUpload.single('file'), lecturerController.importStudentsFromExcel);

// UC-06, UC-07, UC-09: Buổi học, QR động & điểm danh realtime/thủ công
router.get('/sessions', lecturerController.listSessions);
router.post('/sessions', lecturerController.createSession);
router.put('/sessions/:id', lecturerController.updateSession);
router.delete('/sessions/:id', lecturerController.deleteSession);
router.get('/sessions/:id/qr', lecturerController.getSessionQr);
router.post('/sessions/:id/toggle-pause', lecturerController.togglePauseSession);
router.post('/sessions/:id/close', lecturerController.closeSession);
router.get('/sessions/:id/realtime', lecturerController.getRealtimeAttendance);
router.post('/sessions/:id/manual-attendance', lecturerController.manualAttendance);

// UC-08: Duyệt đơn xin phép nghỉ
router.get('/leave-requests', lecturerController.listLeaveRequests);
router.post('/leave-requests/batch-approve', lecturerController.batchApproveVerifiedLeaves);
router.patch('/leave-requests/:id/review', lecturerController.reviewLeaveRequest);
router.get('/leave-requests/:id/attachment', lecturerController.downloadLeaveAttachment);

// UC-10: Thống kê chuyên cần & xuất báo cáo
router.get('/reports/attendance', lecturerController.getAttendanceReport);
router.get('/reports/export', lecturerController.exportAttendanceReport);
router.post('/reports/warn-at-risk', lecturerController.warnAtRiskStudents);

module.exports = router;

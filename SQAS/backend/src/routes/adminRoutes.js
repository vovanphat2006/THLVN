const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { excelUpload } = require('../middlewares/upload');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/dashboard', adminController.getDashboard);

// UC-11 & UC-13: Quản lý người dùng & phân quyền
router.get('/users', adminController.listUsers);
router.post('/users', adminController.createUser);
router.get('/users/import-template', adminController.downloadUserImportTemplate);
router.post('/users/import', excelUpload.single('file'), adminController.importUsersFromExcel);
router.put('/users/:id', adminController.updateUser);
router.patch('/users/:id/role', adminController.assignUserRole);
router.delete('/users/:id', adminController.deleteUser);

// UC-12: Quản lý môn học, lớp học, học kỳ
router.get('/catalog', adminController.listCatalog);
router.post('/semesters', adminController.createSemester);
router.put('/semesters/:id', adminController.updateSemester);
router.delete('/semesters/:id', adminController.deleteSemester);
router.post('/subjects', adminController.createSubject);
router.post('/subjects/import', excelUpload.single('file'), adminController.importSubjectsFromCsv);
router.put('/subjects/:id', adminController.updateSubject);
router.delete('/subjects/:id', adminController.deleteSubject);
router.post('/classes', adminController.adminCreateClass);
router.put('/classes/:id', adminController.adminUpdateClass);
router.delete('/classes/:id', adminController.adminDeleteClass);

// UC-14: Sao lưu & khôi phục dữ liệu
router.get('/backups', adminController.listBackups);
router.get('/backups/schedule', adminController.getBackupSchedule);
router.post('/backups/schedule', adminController.saveBackupSchedule);
router.get('/backups/audit-logs/export', adminController.exportBackupAuditLogs);
router.post('/backups', adminController.createBackup);
router.get('/backups/:id/download', adminController.downloadBackup);
router.post('/backups/:id/request-otp', adminController.requestRestoreOtp);
router.post('/backups/:id/restore', adminController.restoreBackup);

// Nhật ký hệ thống
router.get('/audit-logs', adminController.listAuditLogs);

module.exports = router;

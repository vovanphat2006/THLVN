const express = require('express');
const studentController = require('../controllers/studentController');
const { downloadLeaveAttachment } = require('../controllers/lecturerController');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { leaveAttachmentUpload } = require('../middlewares/upload');

const router = express.Router();

router.use(requireAuth, requireRole('student'));

router.get('/dashboard', studentController.getDashboard);
router.get('/schedule', studentController.getSchedule);
router.post('/checkin', studentController.checkInWithQr);
router.get('/today-checkins', studentController.getTodayCheckins);
router.get('/attendance-history', studentController.getAttendanceHistory);
router.post('/attendance-complaint', studentController.submitAttendanceComplaint);
router.get('/leave-requests', studentController.listLeaveRequests);
router.post('/leave-requests', leaveAttachmentUpload.single('attachment'), studentController.createLeaveRequest);
router.patch('/leave-requests/:id/cancel', studentController.cancelLeaveRequest);
router.get('/leave-requests/:id/attachment', downloadLeaveAttachment);

module.exports = router;

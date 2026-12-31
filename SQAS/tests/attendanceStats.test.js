const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { calculateStudentAttendanceStats } = require('../backend/src/utils/attendanceStats');

describe('Tính tỷ lệ chuyên cần (calculateStudentAttendanceStats)', () => {
  it('tính đúng số buổi có mặt, có phép, vắng và tỷ lệ phần trăm', () => {
    const records = [
      { status: 'present' },
      { status: 'present' },
      { status: 'excused' },
      { status: 'absent' },
    ];
    const stats = calculateStudentAttendanceStats(records);

    assert.equal(stats.totalSessions, 4);
    assert.equal(stats.finalizedSessions, 4);
    assert.equal(stats.presentCount, 2);
    assert.equal(stats.excusedCount, 1);
    assert.equal(stats.absentCount, 1);
    assert.equal(stats.undeterminedCount, 0);
    assert.equal(stats.attendanceRate, 75);
    assert.equal(stats.hasIncompleteData, false);
    assert.equal(stats.atRisk, true);
  });

  it('tuân thủ UC-10: không coi buổi chưa xác định là vắng mặt khi dữ liệu chưa đầy đủ', () => {
    const records = [
      { status: 'present' },
      { status: 'present' },
      { status: 'undetermined' },
      { status: 'undetermined' },
    ];
    const stats = calculateStudentAttendanceStats(records);

    assert.equal(stats.totalSessions, 4);
    assert.equal(stats.finalizedSessions, 2);
    assert.equal(stats.absentCount, 0);
    assert.equal(stats.undeterminedCount, 2);
    assert.equal(stats.hasIncompleteData, true);
    assert.equal(stats.attendanceRate, 100);
    assert.equal(stats.atRisk, false);
  });

  it('trả về attendanceRate = null khi chưa có buổi nào chốt dữ liệu', () => {
    const stats = calculateStudentAttendanceStats([{ status: 'undetermined' }]);
    assert.equal(stats.attendanceRate, null);
    assert.equal(stats.hasIncompleteData, true);
    assert.equal(stats.atRisk, false);
  });
});

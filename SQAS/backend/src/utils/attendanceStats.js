/**
 * Tính toán thống kê chuyên cần cho một sinh viên qua danh sách buổi học.
 * Tuân thủ UC-10 (Ext c): nếu buổi học chưa chốt / chưa đầy đủ dữ liệu
 * (status === 'undetermined' hoặc buổi học chưa kết thúc và sinh viên chưa có bản ghi),
 * KHÔNG tự động coi là vắng mặt mà tách vào `undeterminedCount` và đặt `hasIncompleteData = true`.
 */
function calculateStudentAttendanceStats(records = []) {
  let presentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let absentCount = 0;
  let undeterminedCount = 0;

  for (const item of records) {
    if (item.status === 'present') {
      presentCount += 1;
    } else if (item.status === 'late') {
      lateCount += 1;
    } else if (item.status === 'excused') {
      excusedCount += 1;
    } else if (item.status === 'absent') {
      absentCount += 1;
    } else {
      undeterminedCount += 1;
    }
  }

  const finalizedSessions = presentCount + lateCount + excusedCount + absentCount;
  const totalSessions = finalizedSessions + undeterminedCount;

  // Tỷ lệ chuyên cần tính trên số buổi đã chốt (có mặt + đi trễ + có phép / tổng số buổi đã chốt)
  // Nếu không có buổi nào đã chốt -> null (hiển thị "Chưa có dữ liệu" / "--")
  const attendanceRate =
    finalizedSessions > 0
      ? Number((((presentCount + lateCount + excusedCount) / finalizedSessions) * 100).toFixed(1))
      : null;

  const hasIncompleteData = undeterminedCount > 0;
  const atRisk = attendanceRate !== null && attendanceRate < 80;

  return {
    totalSessions,
    finalizedSessions,
    presentCount,
    lateCount,
    excusedCount,
    absentCount,
    undeterminedCount,
    attendanceRate,
    hasIncompleteData,
    atRisk,
  };
}

module.exports = {
  calculateStudentAttendanceStats,
};

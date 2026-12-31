const VN_TZ = 'Asia/Ho_Chi_Minh';

export function formatVnDate(dateInput) {
  if (!dateInput) return '--/--/----';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '--/--/----';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatVnTime(dateInput, withSeconds = false) {
  if (!dateInput) return withSeconds ? '--:--:--' : '--:--';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return withSeconds ? '--:--:--' : '--:--';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(d);
}

export function formatVnDateTime(dateInput) {
  if (!dateInput) return '';
  return `${formatVnDate(dateInput)} ${formatVnTime(dateInput, true)}`;
}

export function getRoleHomePath(role) {
  if (role === 'admin') return '/admin/users';
  if (role === 'lecturer') return '/lecturer';
  return '/student';
}

export function getRoleLabel(role) {
  if (role === 'admin') return 'Quản trị viên';
  if (role === 'lecturer') return 'Giảng viên';
  return 'Sinh viên';
}

export function getSessionTypeLabel(type) {
  return type === 'lab' ? 'Thực hành' : 'Lý thuyết';
}

export function getAttendanceMethodLabel(method) {
  if (method === 'qr') return 'Quét mã QR động';
  if (method === 'manual') return 'Giảng viên điểm danh tay';
  if (method === 'leave_approved') return 'Đơn xin phép được duyệt';
  return '--';
}

export const ATTENDANCE_STATUS_META = {
  present: {
    label: 'Có mặt',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  late: {
    label: 'Đi trễ',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  excused: {
    label: 'Có phép',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  absent: {
    label: 'Vắng',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  undetermined: {
    label: 'Chưa xác định',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export const LEAVE_STATUS_META = {
  pending: {
    label: 'Đang chờ duyệt',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  approved: {
    label: 'Đã duyệt',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  rejected: {
    label: 'Bị từ chối',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const SESSION_STATUS_META = {
  active: {
    label: 'Đang điểm danh',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  upcoming: {
    label: 'Chưa diễn ra',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  closed: {
    label: 'Đã kết thúc',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

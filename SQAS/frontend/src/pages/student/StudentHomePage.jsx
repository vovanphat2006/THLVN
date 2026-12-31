import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  Clock,
  FileText,
  History,
  MapPin,
  QrCode,
  ScanLine,
  TrendingUp,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import {
  ATTENDANCE_STATUS_META,
  SESSION_STATUS_META,
  formatVnTime,
  getSessionTypeLabel,
} from '../../utils/formatters';

export default function StudentHomePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/student/dashboard')
      .then((res) => setData(res.data.data))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [toast]);

  const stats = data?.attendanceStats;
  const todaySessions = data?.todaySessions || [];
  const activeSessions = todaySessions.filter((s) => s.runtimeStatus === 'active');
  const pendingActiveSession = activeSessions.find((s) => s.studentStatus !== 'present') || activeSessions[0];

  return (
    <AppShell
      title="Trang chủ"
      subtitle={`Xin chào, ${user?.full_name} · MSSV: ${user?.user_code}${user?.department ? ` · ${user.department}` : ''}`}
      actions={
        <Link to="/student/scan" className="btn-primary">
          <ScanLine className="h-4 w-4" />
          Quét mã QR điểm danh
        </Link>
      }
    >
      {loading ? (
        <div className="card p-12 text-center text-sm text-slate-500">Đang tải dữ liệu tổng quan...</div>
      ) : (
        <div className="space-y-6">
          {pendingActiveSession && (
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#081529] via-[#0c2344] to-brand-700 p-5 sm:p-6 text-white shadow-elevated">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky-400/20 blur-2xl" />
              <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-400/15 border border-emerald-400/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Buổi học đang mở điểm danh
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                    {pendingActiveSession.subject_name} ({pendingActiveSession.class_code})
                  </h2>
                  <p className="text-xs sm:text-sm text-sky-100/90">
                    {formatVnTime(pendingActiveSession.start_time)} – {formatVnTime(pendingActiveSession.end_time)} · Phòng{' '}
                    {pendingActiveSession.room || 'Chưa xếp'} · GV: {pendingActiveSession.lecturer_name}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {pendingActiveSession.studentStatus === 'present' ? (
                    <span className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-4 py-2.5 text-xs font-bold text-emerald-200">
                      Đã ghi nhận có mặt
                    </span>
                  ) : (
                    <Link
                      to="/student/scan"
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#081529] shadow-lg hover:bg-sky-50 transition"
                    >
                      <QrCode className="h-4 w-4 text-brand-600" />
                      Quét QR điểm danh ngay
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          {stats?.atRisk && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
              <span>
                <strong>Cảnh báo chuyên cần:</strong> Tỷ lệ chuyên cần hiện tại là{' '}
                <strong>{stats.attendanceRate}%</strong> (dưới ngưỡng 80%). Hãy chú ý điểm danh đầy đủ các buổi học.
              </span>
            </div>
          )}

          {/* 4 Summary KPI Cards (SQAS-IF-002) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link to="/student/schedule" className="card p-5 hover:border-brand-300 hover:shadow-elevated transition group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Lớp học phần</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                  <BookOpen className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-slate-900">{data?.enrolledClassesCount || 0}</span>
                <span className="text-xs font-medium text-slate-500">
                  lớp ({data?.totalCredits || 0} tín chỉ)
                </span>
              </div>
              <div className="mt-1.5 text-xs font-semibold text-brand-600 group-hover:underline">
                Xem thời khóa biểu →
              </div>
            </Link>

            <Link to="/student/schedule" className="card p-5 hover:border-sky-300 hover:shadow-elevated transition group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Buổi học hôm nay</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <CalendarDays className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-slate-900">{todaySessions.length}</span>
                <span className="text-xs font-medium text-slate-500">buổi</span>
              </div>
              <div className="mt-1.5 text-xs font-medium text-slate-500">
                {todaySessions.some((s) => s.runtimeStatus === 'active')
                  ? 'Có buổi đang mở điểm danh'
                  : 'Theo lịch học trong ngày'}
              </div>
            </Link>

            <Link to="/student/leave-requests" className="card p-5 hover:border-amber-300 hover:shadow-elevated transition group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Đơn xin nghỉ chờ duyệt</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <FileText className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-amber-600">{data?.pendingLeavesCount || 0}</span>
                <span className="text-xs font-medium text-slate-500">đơn chờ xử lý</span>
              </div>
              <div className="mt-1.5 text-xs font-semibold text-amber-700 group-hover:underline">
                Quản lý đơn xin phép →
              </div>
            </Link>

            <Link to="/student/attendance" className="card p-5 hover:border-emerald-300 hover:shadow-elevated transition group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Tỷ lệ chuyên cần</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <TrendingUp className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-extrabold text-emerald-600">
                {stats?.attendanceRate !== null && stats?.attendanceRate !== undefined
                  ? `${stats.attendanceRate}%`
                  : '--'}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${
                    stats?.attendanceRate >= 80 ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${stats?.attendanceRate ?? 0}%` }}
                />
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                Có mặt {stats?.presentCount || 0} · Phép {stats?.excusedCount || 0} · Vắng {stats?.absentCount || 0}
              </div>
            </Link>
          </div>

          {/* Tác vụ truy cập nhanh */}
          <div>
            <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tác vụ truy cập nhanh
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  to: '/student/scan',
                  label: 'Quét mã QR điểm danh',
                  desc: 'Mở camera hoặc nhập mã 6 ký tự',
                  icon: QrCode,
                  tone: 'bg-sky-50 text-brand-600',
                },
                {
                  to: '/student/schedule',
                  label: 'Xem thời khóa biểu',
                  desc: 'Lịch học theo tuần, tháng & phòng',
                  icon: CalendarDays,
                  tone: 'bg-indigo-50 text-indigo-600',
                },
                {
                  to: '/student/attendance',
                  label: 'Lịch sử & chuyên cần',
                  desc: 'Theo dõi chi tiết từng môn học',
                  icon: History,
                  tone: 'bg-emerald-50 text-emerald-600',
                },
                {
                  to: '/student/leave-requests',
                  label: 'Gửi đơn xin phép nghỉ',
                  desc: 'Nộp lý do và tệp minh chứng',
                  icon: FileText,
                  tone: 'bg-amber-50 text-amber-600',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="card flex items-center gap-3.5 p-4 hover:border-brand-300 hover:shadow-elevated transition group"
                  >
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 truncate group-hover:text-brand-700">
                        {item.label}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">{item.desc}</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition shrink-0" />
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Lịch học hôm nay (Table style matching SQAS-IF-002) */}
            <div className="card overflow-hidden lg:col-span-8">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Lịch học hôm nay</h2>
                  <p className="text-xs text-slate-500">Các ca học được thiết lập trong ngày của bạn</p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                  {todaySessions.length} buổi
                </span>
              </div>

              {!todaySessions.length ? (
                <div className="py-12 px-5 text-center text-sm font-medium text-slate-500">
                  Hôm nay không có buổi học
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                    <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Lớp học phần</th>
                        <th className="px-4 py-3">Thời gian</th>
                        <th className="px-4 py-3">Phòng</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-5 py-3 text-right">Điểm danh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {todaySessions.map((s) => {
                        const sessMeta = SESSION_STATUS_META[s.runtimeStatus] || SESSION_STATUS_META.upcoming;
                        const attMeta = ATTENDANCE_STATUS_META[s.studentStatus] || ATTENDANCE_STATUS_META.undetermined;
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/60 transition">
                            <td className="px-5 py-3.5">
                              <div className="font-bold text-slate-900">{s.subject_name}</div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {s.class_code} · {getSessionTypeLabel(s.session_type)} · GV: {s.lecturer_name}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs">
                              <div className="font-semibold text-slate-800 inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-slate-400" />
                                {formatVnTime(s.start_time)} – {formatVnTime(s.end_time)}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-700">
                              <span className="inline-flex items-center gap-1 font-medium">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                {s.room || 'Chưa xếp'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1.5">
                                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sessMeta.badgeClass}`}>
                                  {sessMeta.label}
                                </span>
                                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${attMeta.badgeClass}`}>
                                  {attMeta.label}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              {s.runtimeStatus === 'active' && s.studentStatus !== 'present' ? (
                                <Link to="/student/scan" className="btn-primary py-1.5 px-3 text-xs">
                                  <QrCode className="h-3.5 w-3.5" />
                                  Quét QR
                                </Link>
                              ) : (
                                <Link to="/student/schedule" className="btn-secondary py-1.5 px-3 text-xs">
                                  Chi tiết
                                </Link>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Thông báo mới */}
            <div className="card p-5 lg:col-span-4 flex flex-col">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <h2 className="text-base font-bold text-slate-900">Thông báo mới</h2>
                <Link to="/student/notifications" className="text-xs font-semibold text-brand-600 hover:underline">
                  Xem tất cả
                </Link>
              </div>
              {!data?.recentNotifications?.length ? (
                <div className="py-10 text-center text-sm text-slate-500">Chưa có thông báo mới</div>
              ) : (
                <div className="mt-3.5 space-y-2.5 flex-1">
                  {data.recentNotifications.map((n) => (
                    <Link
                      key={n.id}
                      to="/student/notifications"
                      className="block rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs hover:border-brand-200 hover:bg-sky-50/40 transition"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-800">
                        <Bell className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                        <span className="truncate">{n.title}</span>
                      </div>
                      <p className="mt-1 text-slate-600 line-clamp-2 leading-relaxed">{n.message}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Calendar, DatabaseBackup, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { formatVnDateTime } from '../../utils/formatters';

export default function AdminDashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data.data))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [toast]);

  const stats = data?.stats;

  return (
    <AppShell
      title="Tổng quan Quản trị hệ thống"
      subtitle="Giám sát số liệu người dùng, lớp học, buổi điểm danh trong ngày và nhật ký vận hành."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/users" className="btn-secondary">
            <Users className="h-4 w-4" />
            Quản lý người dùng
          </Link>
          <Link to="/admin/backup" className="btn-primary">
            <DatabaseBackup className="h-4 w-4" />
            Sao lưu dữ liệu
          </Link>
        </div>
      }
    >
      {loading ? (
        <div className="card p-12 text-center text-sm text-slate-500">Đang tải tổng quan...</div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link to="/admin/users" className="card p-5 hover:border-brand-300 transition">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Tổng số sinh viên</span>
                <Users className="h-5 w-5 text-brand-600" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats?.studentsCount || 0}</div>
              <div className="mt-1 text-xs text-slate-500">Tài khoản sinh viên</div>
            </Link>

            <Link to="/admin/users" className="card p-5 hover:border-indigo-300 transition">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Tổng số giảng viên</span>
                <GraduationCap className="h-5 w-5 text-indigo-600" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats?.lecturersCount || 0}</div>
              <div className="mt-1 text-xs text-slate-500">Cán bộ giảng dạy</div>
            </Link>

            <Link to="/admin/catalog" className="card p-5 hover:border-emerald-300 transition">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Số lớp học phần</span>
                <BookOpen className="h-5 w-5 text-emerald-600" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats?.classesCount || 0}</div>
              <div className="mt-1 text-xs text-slate-500">
                {stats?.subjectsCount || 0} môn · {stats?.semestersCount || 0} học kỳ
              </div>
            </Link>

            <div className="card p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Buổi học hôm nay</span>
                <Calendar className="h-5 w-5 text-amber-600" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-amber-600">{stats?.todaySessionsCount || 0}</div>
              <div className="mt-1 text-xs text-slate-500">Phiên điểm danh trong ngày</div>
            </div>
          </div>

          {/* Tác vụ quản trị nhanh */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                to: '/admin/users',
                title: 'Quản lý người dùng & PQ',
                desc: 'Tài khoản, vai trò RBAC & Import Excel',
                icon: Users,
                tone: 'bg-sky-50 text-brand-600',
              },
              {
                to: '/admin/catalog',
                title: 'Quản lý Đào tạo & Lớp',
                desc: 'Học kỳ, môn học & phân công giảng dạy',
                icon: GraduationCap,
                tone: 'bg-indigo-50 text-indigo-600',
              },
              {
                to: '/admin/backup',
                title: 'Sao lưu & Khôi phục',
                desc: 'Backup SQL, lịch tự động & xác thực OTP',
                icon: DatabaseBackup,
                tone: 'bg-emerald-50 text-emerald-600',
              },
              {
                to: '/admin/audit-logs',
                title: 'Nhật ký hệ thống',
                desc: 'Tra cứu kiểm toán bảo mật & thao tác',
                icon: ShieldCheck,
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
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{item.desc}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition shrink-0" />
                </Link>
              );
            })}
          </div>

          {/* Recent audit logs */}
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-600" />
                <h2 className="text-base font-bold text-slate-900">Hoạt động hệ thống gần đây</h2>
              </div>
              <Link to="/admin/audit-logs" className="text-xs font-semibold text-brand-600 hover:underline">
                Xem toàn bộ nhật ký →
              </Link>
            </div>
            {!data?.recentLogs?.length ? (
              <div className="p-10 text-center text-sm text-slate-500">Chưa có nhật ký hoạt động</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{log.action}</span>
                      <span className="text-slate-500">
                        {' '}
                        · {log.full_name ? `${log.full_name} (${log.username})` : 'Hệ thống'}
                      </span>
                    </div>
                    <span className="text-slate-400">{formatVnDateTime(log.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

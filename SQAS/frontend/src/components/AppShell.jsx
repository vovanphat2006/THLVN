import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  DatabaseBackup,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Radio,
  ScanLine,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath, getRoleLabel } from '../utils/formatters';

const MENUS = {
  student: [
    { to: '/student', label: 'Trang chủ', icon: LayoutDashboard, end: true },
    { to: '/student/schedule', label: 'Thời khóa biểu', icon: CalendarDays },
    { to: '/student/scan', label: 'Điểm danh & Quét QR', icon: ScanLine },
    { to: '/student/attendance', label: 'Lịch sử & chuyên cần', icon: CheckSquare },
    { to: '/student/leave-requests', label: 'Đơn xin phép nghỉ', icon: FileText },
    { to: '/student/notifications', label: 'Thông báo', icon: Bell },
    { to: '/profile', label: 'Thông tin cá nhân', icon: UserCircle },
  ],
  lecturer: [
    { to: '/lecturer', label: 'Lớp học', icon: BookOpen, end: true },
    { to: '/lecturer/sessions', label: 'Tạo buổi học & mã QR', icon: QrCode },
    { to: '/lecturer/realtime', label: 'Điểm danh realtime', icon: Radio },
    { to: '/lecturer/leave-requests', label: 'Duyệt đơn xin phép nghỉ', icon: FileText },
    { to: '/lecturer/reports', label: 'Thống kê chuyên cần', icon: BarChart3 },
    { to: '/notifications', label: 'Thông báo', icon: Bell },
    { to: '/profile', label: 'Thông tin cá nhân', icon: UserCircle },
  ],
  admin: [
    { to: '/admin/overview', label: 'Tổng quan hệ thống', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Quản lý người dùng & PQ', icon: Users },
    { to: '/admin/catalog', label: 'Quản lý Đào tạo & Lớp', icon: GraduationCap },
    { to: '/admin/backup', label: 'Sao lưu dữ liệu', icon: DatabaseBackup },
    { to: '/admin/audit-logs', label: 'Nhật ký hệ thống', icon: ShieldCheck },
    { to: '/profile', label: 'Thông tin cá nhân', icon: UserCircle },
  ],
};

function getInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AppShell({ title, subtitle, breadcrumb = [], actions = null, badge = null, children }) {
  const { user, logout, unreadNotifications, currentSemester } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const role = user?.role || 'student';
  const menuItems = MENUS[role] || MENUS.student;
  const homePath = getRoleHomePath(role);

  const semesterLabel = currentSemester
    ? `${currentSemester.name} · ${currentSemester.academic_year}`
    : 'Học kỳ 2 · 2025–2026';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#081529] text-slate-200 select-none">
      <Link
        to={homePath}
        onClick={() => setSidebarOpen(false)}
        className="flex items-center gap-3 px-5 py-5 border-b border-white/10 group"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-brand-600 text-white shadow-lg shadow-sky-500/20 group-hover:scale-105 transition">
          <QrCode className="h-5.5 w-5.5" />
        </div>
        <div>
          <div className="text-base font-extrabold tracking-tight text-white leading-tight">SQAS</div>
          <div className="text-[11px] font-medium text-slate-400">Student QR Attendance System</div>
        </div>
      </Link>

      <div className="px-5 pt-5 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        CHỨC NĂNG
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isNotif = item.to.includes('notifications');
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium transition ${
                  isActive
                    ? 'bg-gradient-to-r from-brand-600 to-sky-500 text-white font-semibold shadow-md shadow-brand-600/25'
                    : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {isNotif && unreadNotifications > 0 && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.05] px-3.5 py-2.5 text-xs text-slate-300 border border-white/5">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
          <div className="min-w-0">
            <div className="font-semibold text-white truncate">Khoa Công nghệ Thông tin</div>
            <div className="text-[11px] text-slate-400 truncate">Hệ thống đang hoạt động</div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f7fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 w-68 max-w-[82vw]">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              aria-label="Đóng menu"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
                aria-label="Mở menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <Link to={homePath} className="inline-flex items-center gap-2 lg:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#081529] text-sky-400 shadow-xs">
                  <QrCode className="h-4 w-4" />
                </span>
                <span className="text-sm font-extrabold tracking-tight text-slate-900">SQAS</span>
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 sm:px-3.5 py-1.5 text-xs font-bold text-brand-700 border border-sky-200/80">
                <CalendarDays className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                <span className="truncate max-w-[160px] sm:max-w-none">{semesterLabel}</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3.5">
              {role !== 'admin' && (
                <Link
                  to={role === 'student' ? '/student/notifications' : '/notifications'}
                  className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 transition"
                  title="Thông báo"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>
              )}

              <Link
                to="/profile"
                className="flex items-center gap-2.5 rounded-xl px-2 py-1 hover:bg-slate-50 transition"
              >
                <div className="hidden md:block text-right">
                  <div className="text-[11px] font-medium text-slate-400 leading-none">Xin chào,</div>
                  <div className="mt-0.5 text-xs font-extrabold text-slate-900 leading-tight">{user?.full_name}</div>
                  <div className="text-[10.5px] font-medium text-slate-500">
                    {getRoleLabel(role)} · {user?.user_code}
                  </div>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0a192f] text-xs font-bold text-white shadow-sm">
                  {getInitials(user?.full_name)}
                </div>
              </Link>

              <div className="h-6 w-px bg-slate-200 hidden sm:block" />

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1400px] w-full mx-auto">
          {/* Breadcrumb + Header */}
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <nav className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
                <Link to={homePath} className="inline-flex items-center gap-1 text-brand-600 hover:underline font-bold">
                  <Home className="h-3.5 w-3.5" />
                  <span>Trang chủ</span>
                </Link>
                {breadcrumb.map((b, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5">
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    {b.to ? (
                      <Link to={b.to} className="hover:text-brand-600">
                        {b.label}
                      </Link>
                    ) : (
                      <span className="text-slate-700 font-semibold">{b.label}</span>
                    )}
                  </span>
                ))}
              </nav>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
                {badge}
              </div>
              {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}

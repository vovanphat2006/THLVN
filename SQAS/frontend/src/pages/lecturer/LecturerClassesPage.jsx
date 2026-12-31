import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Filter,
  GraduationCap,
  MapPin,
  Plus,
  QrCode,
  Radio,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { SESSION_STATUS_META, formatVnDate, formatVnTime } from '../../utils/formatters';

export default function LecturerClassesPage() {
  const { user, currentSemester } = useAuth();
  const toast = useToast();

  const [dashboard, setDashboard] = useState(null);
  const [classes, setClasses] = useState([]);
  const [options, setOptions] = useState({ semesters: [], subjects: [] });
  const [loading, setLoading] = useState(true);

  const [semesterFilter, setSemesterFilter] = useState('');
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('all'); // all | active | completed

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    class_code: '',
    name: '',
    subject_id: '',
    semester_id: '',
    room: '',
    schedule_note: '',
    status: 'active',
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, clsRes, optRes] = await Promise.all([
        api.get('/lecturer/dashboard'),
        api.get('/lecturer/classes', { params: semesterFilter ? { semesterId: semesterFilter } : {} }),
        api.get('/lecturer/catalog-options'),
      ]);
      setDashboard(dashRes.data.data);
      setClasses(clsRes.data.data.items || []);
      setOptions(optRes.data.data || { semesters: [], subjects: [] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const statusCounts = useMemo(() => {
    const active = classes.filter((c) => c.status === 'active').length;
    const completed = classes.filter((c) => c.status !== 'active').length;
    return { all: classes.length, active, completed };
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((c) => {
      if (statusTab === 'active' && c.status !== 'active') return false;
      if (statusTab === 'completed' && c.status === 'active') return false;
      if (q) {
        const hit =
          c.class_code?.toLowerCase().includes(q) ||
          c.name?.toLowerCase().includes(q) ||
          c.subject_name?.toLowerCase().includes(q) ||
          c.subject_code?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [classes, statusTab, search]);

  const quickStats = useMemo(() => {
    const activeList = classes.filter((c) => c.status === 'active');
    const totalCredits = activeList.reduce((acc, c) => acc + Number(c.credits || 0), 0);
    const rated = classes.filter((c) => c.attendanceRate !== null && c.attendanceRate !== undefined);
    const avgRate = rated.length
      ? (rated.reduce((acc, c) => acc + Number(c.attendanceRate), 0) / rated.length).toFixed(1)
      : null;
    return { totalCredits, activeCount: activeList.length, avgRate };
  }, [classes]);

  const handleExportClasses = () => {
    if (!filteredClasses.length) {
      toast.warning('Chưa có dữ liệu lớp học để xuất.');
      return;
    }
    const rows = filteredClasses.map((c, idx) => ({
      STT: idx + 1,
      'Mã lớp': c.class_code,
      'Tên lớp': c.name,
      'Mã môn': c.subject_code,
      'Tên môn học': c.subject_name,
      'Số TC': c.credits,
      'Học kỳ': `${c.semester_name} (${c.academic_year})`,
      'Phòng học': c.room || '--',
      'Lịch học': c.schedule_note || '--',
      'Sĩ số SV': c.student_count,
      'Số buổi': c.session_count,
      'Tỷ lệ chuyên cần': c.attendanceRate !== null ? `${c.attendanceRate}%` : 'Chưa có dữ liệu',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'LopHocPhan');
    XLSX.writeFile(wb, `SQAS_DanhSachLopHoc_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Đã xuất danh sách lớp học phần.');
  };

  const openCreateModal = () => {
    setEditing(null);
    const currentSem = options.semesters.find((s) => s.is_current) || options.semesters[0];
    setForm({
      class_code: '',
      name: '',
      subject_id: options.subjects[0]?.id ? String(options.subjects[0].id) : '',
      semester_id: currentSem?.id ? String(currentSem.id) : '',
      room: '',
      schedule_note: '',
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEditModal = (cls) => {
    setEditing(cls);
    setForm({
      class_code: cls.class_code,
      name: cls.name,
      subject_id: String(cls.subject_id),
      semester_id: String(cls.semester_id),
      room: cls.room || '',
      schedule_note: cls.schedule_note || '',
      status: cls.status || 'active',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.class_code.trim() || !form.name.trim() || !form.subject_id || !form.semester_id) {
      toast.error('Vui lòng nhập đầy đủ mã lớp, tên lớp, môn học và học kỳ.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/lecturer/classes/${editing.id}`, form);
        toast.success('Cập nhật lớp học thành công.');
      } else {
        await api.post('/lecturer/classes', form);
        toast.success('Tạo lớp học mới thành công.');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/lecturer/classes/${deleteTarget.id}`);
      toast.success('Đã xóa lớp học.');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setDeleteTarget(null);
    }
  };

  const semesterPill = currentSemester
    ? `${currentSemester.name} · ${currentSemester.academic_year}`
    : 'Học kỳ hiện tại';

  return (
    <AppShell
      title="Lớp học"
      subtitle="Quản lý lớp học phần và danh sách sinh viên."
      badge={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-bold text-brand-700">
          <span className="h-2 w-2 rounded-full bg-brand-600" />
          {statusCounts.active} Lớp hoạt động
        </span>
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/lecturer/sessions" className="btn-secondary">
            <QrCode className="h-4 w-4" />
            Tạo buổi &amp; mã QR
          </Link>
          <button type="button" onClick={openCreateModal} className="btn-primary">
            <Plus className="h-4 w-4" />
            Tạo lớp học
          </button>
        </div>
      }
    >
      {/* Top 4 KPI Cards & 3 Quick Action Cards (matching SQAS-IF-002 / SQAS-IF-007) */}
      <div className="mb-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Lớp học phần</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                <GraduationCap className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-slate-900">{statusCounts.active}</span>
              <span className="text-xs font-medium text-slate-500">lớp đang dạy ({quickStats.totalCredits} TC)</span>
            </div>
          </div>

          <Link to="/lecturer/sessions" className="card p-5 hover:border-sky-300 hover:shadow-elevated transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Buổi dạy hôm nay</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Calendar className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-slate-900">{dashboard?.todaySessionsCount || 0}</span>
              <span className="text-xs font-medium text-slate-500">buổi trong ngày</span>
            </div>
          </Link>

          <Link to="/lecturer/leave-requests" className="card p-5 hover:border-amber-300 hover:shadow-elevated transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Đơn xin nghỉ chờ duyệt</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <FileText className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-amber-600">{dashboard?.pendingLeavesCount || 0}</span>
              <span className="text-xs font-medium text-slate-500">đơn mới</span>
            </div>
          </Link>

          <Link to="/lecturer/reports" className="card p-5 hover:border-emerald-300 hover:shadow-elevated transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Tỷ lệ chuyên cần TB</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <TrendingUp className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-emerald-600">
                {quickStats.avgRate !== null ? `${quickStats.avgRate}%` : '--'}
              </span>
              <span className="text-xs font-medium text-slate-500">toàn khóa phụ trách</span>
            </div>
          </Link>
        </div>

        <div>
          <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Tác vụ truy cập nhanh
          </div>
          <div className="grid gap-3.5 sm:grid-cols-3">
            <Link
              to="/lecturer/sessions"
              className="card flex items-center gap-3.5 p-4 hover:border-brand-300 hover:shadow-elevated transition group"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                <QrCode className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-900 group-hover:text-brand-700">
                  Tạo buổi &amp; QR Code ngay
                </div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  Sinh mã QR động đổi mỗi 45s cho sinh viên quét
                </div>
              </div>
            </Link>

            <Link
              to="/lecturer/realtime"
              className="card flex items-center gap-3.5 p-4 hover:border-emerald-300 hover:shadow-elevated transition group"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Radio className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                  Vào phòng realtime
                </div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  Theo dõi danh sách sinh viên có mặt tức thời
                </div>
              </div>
            </Link>

            <Link
              to="/lecturer/reports"
              className="card flex items-center gap-3.5 p-4 hover:border-indigo-300 hover:shadow-elevated transition group"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                  Thống kê chuyên cần
                </div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  Kiểm tra điều kiện dự thi &amp; xuất báo cáo Excel
                </div>
              </div>
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Bộ lọc & Thống kê nhanh (SQAS-IF-007) */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                <Filter className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Bộ lọc &amp; Tìm kiếm</h2>
                <p className="text-[11px] text-slate-500">Thông tin học kỳ &amp; truy vấn</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Học kỳ</label>
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                className="input-field py-2.5 text-xs"
              >
                <option value="">Tất cả học kỳ</option>
                {options.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.academic_year}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tìm kiếm lớp</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên môn, mã lớp..."
                  className="input-field pl-9 py-2.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">Trạng thái lớp</label>
              <div className="space-y-1.5">
                {[
                  { key: 'all', label: 'Tất cả', count: statusCounts.all, dot: 'bg-brand-600' },
                  { key: 'active', label: 'Đang học', count: statusCounts.active, dot: 'bg-emerald-500' },
                  { key: 'completed', label: 'Đã kết thúc', count: statusCounts.completed, dot: 'bg-slate-400' },
                ].map((tab) => {
                  const active = statusTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusTab(tab.key)}
                      className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition border ${
                        active
                          ? 'border-sky-200 bg-sky-50 text-brand-700'
                          : 'border-slate-100 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${tab.dot}`} />
                        {tab.label}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-xs">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Thống kê nhanh */}
          <div className="card p-5 space-y-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Thống kê nhanh</h2>
              <p className="text-[11px] text-slate-500">Tổng quan giảng dạy kỳ hiện tại</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Tổng tín chỉ</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">{quickStats.totalCredits} TC</div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Tổng sinh viên</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {dashboard?.totalStudentsCount || 0} SV
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Buổi hôm nay</div>
                <div className="mt-1 text-lg font-extrabold text-brand-600">
                  {dashboard?.todaySessionsCount || 0} buổi
                </div>
              </div>
              <Link
                to="/lecturer/leave-requests"
                className="rounded-xl border border-amber-100 bg-amber-50/60 p-3 hover:border-amber-300 transition"
              >
                <div className="text-[11px] font-semibold text-amber-800">Đơn chờ duyệt</div>
                <div className="mt-1 text-lg font-extrabold text-amber-600">
                  {dashboard?.pendingLeavesCount || 0} đơn
                </div>
              </Link>
            </div>

            <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600">Chuyên cần TB</span>
                <span className="text-brand-700">
                  {quickStats.avgRate !== null ? `${quickStats.avgRate}%` : '--'}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-600 to-sky-400"
                  style={{ width: `${quickStats.avgRate !== null ? quickStats.avgRate : 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* Dark QR Quick Banner (matching SQAS-IF-007 screenshot) */}
          <Link
            to="/lecturer/sessions"
            className="block relative overflow-hidden rounded-2xl bg-[#081529] p-5 text-white shadow-elevated group"
          >
            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-sky-500/20 blur-xl" />
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-sky-300 group-hover:scale-105 transition">
                <QrCode className="h-6 w-6" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">Mã QR Động SQAS</div>
                <div className="text-xs text-slate-300">Tự động xoay vòng 45s bảo mật</div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-sky-300 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                Tạo buổi học &amp; trình chiếu QR
              </span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>
        </aside>

        {/* Right Main Column: Today Sessions + Class Cards */}
        <div className="space-y-5 lg:col-span-8">
          {/* Today's teaching schedule table (matching SQAS-IF-002) */}
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Lịch trình dạy hôm nay</h2>
                <p className="text-xs text-slate-500">Các ca học đã thiết lập trong ngày</p>
              </div>
              <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-brand-700">
                {dashboard?.todaySessions?.length || 0} buổi
              </span>
            </div>
            {!dashboard?.todaySessions?.length ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500">
                Hôm nay chưa có lịch dạy nào. Bạn có thể bấm &ldquo;Tạo buổi &amp; mã QR&rdquo; để mở phiên điểm danh mới.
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
                      <th className="px-5 py-3 text-right">Mã QR &amp; Realtime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {dashboard.todaySessions.map((s) => {
                      const meta = SESSION_STATUS_META[s.runtimeStatus] || SESSION_STATUS_META.upcoming;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/60 transition">
                          <td className="px-5 py-3.5">
                            <div className="font-bold text-slate-900">{s.class_name || s.class_code}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {s.class_code} – {s.subject_name} · {s.attended_count}/{s.total_students} SV
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                            <div>Hôm nay</div>
                            <div className="text-slate-500 font-medium">
                              {formatVnTime(s.start_time)} – {formatVnTime(s.end_time)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-700">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {s.room || '--'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Link to={`/lecturer/sessions/${s.id}/qr`} className="btn-secondary py-1.5 px-2.5 text-xs">
                                <QrCode className="h-3.5 w-3.5 text-brand-600" />
                                Mở QR
                              </Link>
                              <Link to={`/lecturer/realtime?sessionId=${s.id}`} className="btn-primary py-1.5 px-2.5 text-xs">
                                <Radio className="h-3.5 w-3.5" />
                                Realtime
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Danh sách lớp học phần card */}
          <div className="card p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-extrabold text-slate-900">Danh sách lớp học phần</h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {semesterPill}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Theo dõi sĩ số, tỷ lệ chuyên cần và truy cập nhanh chức năng điểm danh theo từng lớp.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleExportClasses} className="btn-secondary py-2 px-3 text-xs">
                  <Download className="h-3.5 w-3.5" />
                  Xuất DS lớp
                </button>
                <Link to="/lecturer/realtime" className="btn-primary py-2 px-3 text-xs">
                  <Radio className="h-3.5 w-3.5" />
                  Điểm danh realtime
                </Link>
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách lớp học...</div>
            ) : !filteredClasses.length ? (
              <div className="py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <BookOpen className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-slate-700">Chưa có dữ liệu</p>
                <p className="mt-1 text-xs text-slate-500">
                  Không tìm thấy lớp học phần nào phù hợp với bộ lọc hiện tại.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredClasses.map((cls) => {
                  const rate = cls.attendanceRate;
                  const barColor =
                    rate === null
                      ? 'bg-slate-300'
                      : rate >= 95
                      ? 'bg-emerald-500'
                      : rate >= 80
                      ? 'bg-brand-600'
                      : 'bg-amber-500';
                  const rateTextColor =
                    rate === null
                      ? 'text-slate-500'
                      : rate >= 95
                      ? 'text-emerald-600'
                      : rate >= 80
                      ? 'text-brand-700'
                      : 'text-amber-600';
                  const evalLabel =
                    rate === null
                      ? 'Chưa có buổi chốt'
                      : rate >= 95
                      ? 'Chuyên cần xuất sắc'
                      : rate >= 80
                      ? 'Đủ điều kiện dự thi'
                      : 'Cần theo dõi chuyên cần';

                  return (
                    <div
                      key={cls.id}
                      className={`rounded-2xl border p-4 sm:p-5 transition ${
                        cls.isLiveNow
                          ? 'border-brand-300 bg-sky-50/25 shadow-sm'
                          : 'border-slate-200/80 bg-white hover:border-brand-200'
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-bold text-brand-700">
                              {cls.credits} TC
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                              {cls.class_code}
                            </span>
                            {cls.isLiveNow ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Đang diễn ra
                              </span>
                            ) : cls.status === 'active' ? (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                                Đang giảng dạy
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                                Đã kết thúc
                              </span>
                            )}
                          </div>

                          <Link
                            to={`/lecturer/classes/${cls.id}`}
                            className="mt-2 block text-base font-extrabold text-slate-900 hover:text-brand-700 transition"
                          >
                            {cls.name} — {cls.subject_name}
                          </Link>

                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                              Giảng viên: <strong className="text-slate-700">{user?.full_name}</strong>
                            </span>
                            {cls.schedule_note && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-slate-400" />
                                {cls.schedule_note}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              Phòng {cls.room || 'Chưa xếp'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              {cls.student_count} SV · {cls.session_count} buổi
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar Column */}
                        <div className="sm:w-44 shrink-0 sm:text-right">
                          <div className="flex sm:justify-end items-baseline gap-1.5">
                            <span className={`text-lg font-extrabold ${rateTextColor}`}>
                              {rate !== null ? `${rate}%` : '--'}
                            </span>
                            <span className="text-xs text-slate-400">({cls.session_count} buổi)</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${rate !== null ? rate : 0}%` }}
                            />
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-slate-500">{evalLabel}</div>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          {cls.latestSession ? (
                            <span>
                              Buổi gần nhất: {formatVnDate(cls.latestSession.start_time)} (
                              {cls.latestSession.attended_count}/{cls.student_count} SV)
                            </span>
                          ) : (
                            <span>Chưa có buổi điểm danh nào</span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {cls.isLiveNow && cls.activeSessionId ? (
                            <Link
                              to={`/lecturer/sessions/${cls.activeSessionId}/qr`}
                              className="btn-primary py-1.5 px-3 text-xs"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              Tạo mã QR / Điểm danh
                            </Link>
                          ) : (
                            <Link to="/lecturer/sessions" className="btn-secondary py-1.5 px-3 text-xs">
                              <QrCode className="h-3.5 w-3.5" />
                              Tạo buổi &amp; QR
                            </Link>
                          )}

                          <Link to={`/lecturer/classes/${cls.id}`} className="btn-secondary py-1.5 px-3 text-xs">
                            Chi tiết &amp; SV
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => openEditModal(cls)}
                            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                            title="Sửa lớp"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cls)}
                            className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                            title="Xóa lớp"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Shortcut to Leave Requests */}
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-slate-200 text-brand-600">
                <FileText className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="font-bold text-slate-800">Có {dashboard?.pendingLeavesCount || 0} đơn xin phép nghỉ đang chờ duyệt</div>
                <div>Kiểm tra minh chứng và phản hồi kịp thời cho sinh viên các lớp phụ trách.</div>
              </div>
            </div>
            <Link to="/lecturer/leave-requests" className="btn-secondary py-2 text-xs">
              Duyệt đơn xin phép →
            </Link>
          </div>
        </div>
      </div>

      {/* Create/Edit Class Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Chỉnh sửa lớp học' : 'Tạo lớp học phần mới'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã lớp học phần *</label>
                  <input
                    type="text"
                    disabled={Boolean(editing)}
                    value={form.class_code}
                    onChange={(e) => setForm({ ...form, class_code: e.target.value })}
                    placeholder="VD: INT3306_K46A"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tên lớp *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="VD: CNTT K46A"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Môn học *</label>
                  <select
                    value={form.subject_id}
                    onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
                    className="input-field"
                  >
                    <option value="">-- Chọn môn học --</option>
                    {options.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.subject_code} — {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Học kỳ *</label>
                  <select
                    value={form.semester_id}
                    onChange={(e) => setForm({ ...form, semester_id: e.target.value })}
                    className="input-field"
                  >
                    <option value="">-- Chọn học kỳ --</option>
                    {options.semesters.map((sem) => (
                      <option key={sem.id} value={sem.id}>
                        {sem.name} ({sem.academic_year})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giảng viên phụ trách</label>
                <input
                  type="text"
                  disabled
                  value={user?.full_name ? `${user.full_name} (${user.user_code})` : ''}
                  className="input-field bg-slate-50 text-slate-600"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng học</label>
                  <input
                    type="text"
                    value={form.room}
                    onChange={(e) => setForm({ ...form, room: e.target.value })}
                    placeholder="VD: A3.106"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lịch học dự kiến</label>
                  <input
                    type="text"
                    value={form.schedule_note}
                    onChange={(e) => setForm({ ...form, schedule_note: e.target.value })}
                    placeholder="VD: Thứ 3 (13:00 - 15:30)"
                    className="input-field"
                  />
                </div>
              </div>

              {editing && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái lớp</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="input-field"
                  >
                    <option value="active">Đang giảng dạy</option>
                    <option value="completed">Đã kết thúc</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Đang lưu...' : editing ? 'Lưu cập nhật' : 'Tạo lớp học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa lớp học"
        message={`Bạn có chắc muốn xóa lớp ${deleteTarget?.class_code} (${deleteTarget?.name})?`}
        confirmLabel="Xóa lớp"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}

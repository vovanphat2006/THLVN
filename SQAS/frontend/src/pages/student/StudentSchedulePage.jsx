import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  BellRing,
  Building2,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  List,
  MapPin,
  Printer,
  RotateCcw,
  ScanLine,
  User,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import {
  ATTENDANCE_STATUS_META,
  SESSION_STATUS_META,
  formatVnDate,
  formatVnTime,
  getAttendanceMethodLabel,
  getSessionTypeLabel,
} from '../../utils/formatters';

const WEEKDAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

function toLocalIsoDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getMondayOfWeek(anchor) {
  const d = new Date(anchor);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export default function StudentSchedulePage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [semesterId, setSemesterId] = useState('');
  const [viewMode, setViewMode] = useState('week'); // week | month | list
  const [sessionTypeFilter, setSessionTypeFilter] = useState('all'); // all | theory | lab
  const [selectedSubjectIds, setSelectedSubjectIds] = useState(null); // null = all selected
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [selectedSession, setSelectedSession] = useState(null);
  const [mapModalOpen, setMapModalOpen] = useState(false);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/student/schedule', {
        params: semesterId ? { semesterId } : {},
      });
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [semesterId, toast]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const uniqueSubjects = useMemo(() => {
    if (!data?.classes) return [];
    const map = new Map();
    data.classes.forEach((c) => {
      if (!map.has(c.subject_id)) {
        map.set(c.subject_id, {
          id: String(c.subject_id),
          code: c.subject_code,
          name: c.subject_name,
          credits: c.credits,
        });
      }
    });
    return Array.from(map.values());
  }, [data]);

  const activeSubjectSet = useMemo(() => {
    if (selectedSubjectIds === null) {
      return new Set(uniqueSubjects.map((s) => s.id));
    }
    return new Set(selectedSubjectIds);
  }, [selectedSubjectIds, uniqueSubjects]);

  const toggleSubject = (subId) => {
    const current = new Set(activeSubjectSet);
    if (current.has(subId)) {
      current.delete(subId);
    } else {
      current.add(subId);
    }
    setSelectedSubjectIds(Array.from(current));
  };

  const resetFilters = () => {
    setSemesterId('');
    setSessionTypeFilter('all');
    setSelectedSubjectIds(null);
    setAnchorDate(new Date());
  };

  const baseFilteredSessions = useMemo(() => {
    const list = data?.sessions || [];
    return list.filter((s) => {
      if (!activeSubjectSet.has(String(s.subject_id))) return false;
      if (sessionTypeFilter !== 'all' && s.session_type !== sessionTypeFilter) return false;
      return true;
    });
  }, [data, activeSubjectSet, sessionTypeFilter]);

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      return {
        date: d,
        iso: toLocalIsoDate(d),
        label: WEEKDAY_LABELS[i],
        shortDate: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      };
    });
  }, [anchorDate]);

  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
    const totalDays = lastDay.getDate();

    const cells = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let day = 1; day <= totalDays; day += 1) {
      const d = new Date(year, month, day);
      cells.push({ date: d, iso: toLocalIsoDate(d), day });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [anchorDate]);

  const sessionsByDate = useMemo(() => {
    const map = new Map();
    baseFilteredSessions.forEach((s) => {
      const iso = toLocalIsoDate(new Date(s.start_time));
      if (!map.has(iso)) map.set(iso, []);
      map.get(iso).push(s);
    });
    return map;
  }, [baseFilteredSessions]);

  const visibleWeekSessionsCount = useMemo(
    () => weekDays.reduce((acc, day) => acc + (sessionsByDate.get(day.iso)?.length || 0), 0),
    [weekDays, sessionsByDate]
  );

  const visibleMonthSessionsCount = useMemo(
    () => monthCells.reduce((acc, cell) => acc + (cell ? sessionsByDate.get(cell.iso)?.length || 0 : 0), 0),
    [monthCells, sessionsByDate]
  );

  const nextTodayOrActiveSession = useMemo(() => {
    const list = data?.sessions || [];
    return (
      list.find((s) => s.runtimeStatus === 'active') ||
      list.find((s) => s.runtimeStatus === 'upcoming') ||
      null
    );
  }, [data]);

  const shiftPeriod = (dir) => {
    const next = new Date(anchorDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + dir);
    } else {
      next.setDate(next.getDate() + dir * 7);
    }
    setAnchorDate(next);
  };

  const formatIcsUtc = (val) => {
    const d = new Date(val);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(
      d.getUTCMinutes()
    )}${pad(d.getUTCSeconds())}Z`;
  };

  const handleExportIcal = () => {
    if (!baseFilteredSessions.length) {
      toast.warning('Chưa có lịch học phù hợp bộ lọc để xuất.');
      return;
    }
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SQAS//Student Schedule//VI',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
    ];
    baseFilteredSessions.forEach((s) => {
      const summary = `${s.subject_name} (${s.class_code})`.replace(/[,;]/g, ' ');
      const loc = (s.room || 'Chua xep').replace(/[,;]/g, ' ');
      const desc = `GV: ${s.lecturer_name || ''} | Hinh thuc: ${getSessionTypeLabel(s.session_type)}`;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:sqas-session-${s.id}@sqas.local`);
      lines.push(`DTSTAMP:${formatIcsUtc(new Date())}`);
      lines.push(`DTSTART:${formatIcsUtc(s.start_time)}`);
      lines.push(`DTEND:${formatIcsUtc(s.end_time)}`);
      lines.push(`SUMMARY:${summary}`);
      lines.push(`LOCATION:${loc}`);
      lines.push(`DESCRIPTION:${desc}`);
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SQAS_ThoiKhoaBieu_${new Date().toISOString().slice(0, 10)}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Đã xuất thời khóa biểu định dạng iCal (.ics).');
  };

  const handleExportSchedule = () => {
    if (!baseFilteredSessions.length) {
      toast.warning('Chưa có lịch học phù hợp bộ lọc để xuất.');
      return;
    }
    const rows = baseFilteredSessions.map((s, idx) => ({
      STT: idx + 1,
      'Mã lớp': s.class_code,
      'Mã môn': s.subject_code,
      'Môn học': s.subject_name,
      'Hình thức': getSessionTypeLabel(s.session_type),
      Ngày: formatVnDate(s.start_time),
      'Giờ học': `${formatVnTime(s.start_time)} - ${formatVnTime(s.end_time)}`,
      'Phòng học': s.room || 'Chưa xếp',
      'Giảng viên': s.lecturer_name,
      'Trạng thái điểm danh': ATTENDANCE_STATUS_META[s.studentStatus]?.label || s.studentStatus,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'ThoiKhoaBieu');
    XLSX.writeFile(wb, `SQAS_ThoiKhoaBieu_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Đã xuất thời khóa biểu ra file Excel.');
  };

  const handleSyncGoogleCalendar = () => {
    const target = nextTodayOrActiveSession || baseFilteredSessions[0];
    if (!target) {
      toast.warning('Chưa có lịch học để đồng bộ Google Calendar.');
      return;
    }
    const startUtc = formatIcsUtc(target.start_time);
    const endUtc = formatIcsUtc(target.end_time);
    const text = encodeURIComponent(`${target.subject_name} (${target.class_code})`);
    const location = encodeURIComponent(`Phòng ${target.room || '--'} - Khoa CNTT`);
    const details = encodeURIComponent(`Giảng viên: ${target.lecturer_name || ''}`);
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${startUtc}/${endUtc}&location=${location}&details=${details}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    toast.success('Đã mở Google Calendar để đồng bộ lịch buổi học.');
  };

  const todayIso = toLocalIsoDate(new Date());

  const periodTitle =
    viewMode === 'month'
      ? `Tháng ${anchorDate.getMonth() + 1} / ${anchorDate.getFullYear()}`
      : `Tuần ${weekDays[0].shortDate} – ${weekDays[6].shortDate}/${weekDays[6].date.getFullYear()}`;

  return (
    <AppShell
      title="Thời khóa biểu"
      subtitle="Lịch học các lớp học phần và lịch điểm danh theo tuần, tháng hoặc danh sách."
      breadcrumb={[{ label: 'Thời khóa biểu' }]}
      actions={
        data?.hasClasses ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
              <div className="text-[10.5px] font-semibold text-slate-400">Tổng số tín chỉ</div>
              <div className="font-extrabold text-slate-900">{data?.totalCredits || 0} Tín chỉ</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
              <div className="text-[10.5px] font-semibold text-slate-400">Tỷ lệ chuyên cần</div>
              <div className="font-extrabold text-brand-700">
                {data?.attendanceStats?.attendanceRate !== null && data?.attendanceStats?.attendanceRate !== undefined
                  ? `${data.attendanceStats.attendanceRate}%`
                  : '--'}
              </div>
            </div>
            <Link to="/student/scan" className="btn-primary">
              <ScanLine className="h-4 w-4" />
              Quét QR điểm danh
            </Link>
          </div>
        ) : null
      }
    >
      {loading ? (
        <div className="card p-12 text-center text-sm text-slate-500">Đang tải thời khóa biểu...</div>
      ) : !data?.hasClasses ? (
        <div className="card flex flex-col items-center justify-center py-16 text-center px-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <CalendarDays className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-800">Bạn chưa có lịch học</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md">
            Chưa có lịch học trong hệ thống vì bạn chưa được xếp vào lớp học phần nào. Vui lòng liên hệ giảng viên hoặc
            phòng đào tạo.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Filter Sidebar */}
          <aside className="space-y-4 lg:col-span-3">
            <div className="card p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">Bộ lọc thời khóa biểu</h2>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Làm mới
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Học kỳ giảng dạy
                </label>
                <select
                  value={semesterId}
                  onChange={(e) => setSemesterId(e.target.value)}
                  className="input-field py-2 text-xs"
                >
                  <option value="">Tất cả học kỳ</option>
                  {data.semesters.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.name} · {sem.academic_year}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Môn học học phần ({uniqueSubjects.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectIds(null)}
                    className="text-[11px] font-semibold text-brand-600 hover:underline"
                  >
                    Chọn tất cả
                  </button>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {uniqueSubjects.map((sub) => {
                    const checked = activeSubjectSet.has(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                          checked ? 'border-brand-200 bg-brand-50/40' : 'border-slate-200 bg-white opacity-70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSubject(sub.id)}
                          className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{sub.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {sub.code} · {sub.credits} TC
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Hình thức học tập
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { key: 'all', label: 'Tất cả' },
                    { key: 'theory', label: 'Lý thuyết' },
                    { key: 'lab', label: 'Thực hành' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSessionTypeFilter(opt.key)}
                      className={`rounded-lg py-1.5 px-2 text-xs font-semibold transition ${
                        sessionTypeFilter === opt.key
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handleExportIcal} className="btn-secondary w-full py-2.5 text-xs">
                  <Calendar className="h-3.5 w-3.5" />
                  Xuất iCal (.ics)
                </button>
                <button type="button" onClick={handleExportSchedule} className="btn-primary w-full py-2.5 text-xs">
                  <Download className="h-3.5 w-3.5" />
                  Xuất Excel
                </button>
              </div>
            </div>

            {/* Ghi chú phòng học (SQAS-IF-003) */}
            <div className="card p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-brand-600" />
                Ghi chú phòng học
              </div>
              <div className="space-y-2 text-[11.5px] text-slate-600">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="font-bold text-slate-800">Khu A: Giảng đường chính</div>
                  <div>Hội trường, dãy phòng lý thuyết A1, A2, A3.</div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="font-bold text-slate-800">Khu B: Phòng học lý thuyết</div>
                  <div>Phòng seminar, học nhóm tương tác (B1, B2).</div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="font-bold text-slate-800">Khu PM / Tòa D &amp; C</div>
                  <div>Phòng máy thực hành cấu hình cao &amp; Lab mạng.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMapModalOpen(true)}
                className="w-full rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-sky-100 transition text-center"
              >
                Bản đồ sơ đồ phân tầng khoa →
              </button>
            </div>
          </aside>

          {/* Main Schedule Area */}
          <div className="space-y-4 lg:col-span-9">
            <div className="card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {[
                  { key: 'week', label: 'Xem theo tuần', icon: CalendarDays },
                  { key: 'month', label: 'Xem theo tháng', icon: Calendar },
                  { key: 'list', label: 'Xem dạng danh sách', icon: List },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setViewMode(t.key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        viewMode === t.key ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {viewMode !== 'list' && (
                  <>
                    <button
                      type="button"
                      onClick={() => shiftPeriod(-1)}
                      aria-label="Tuần trước"
                      className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnchorDate(new Date())}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      {periodTitle}
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftPeriod(1)}
                      aria-label="Tuần sau"
                      className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnchorDate(new Date())}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      Trở về hôm nay
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Weekly Grid View */}
            {viewMode === 'week' && (
              <div className="card p-4">
                {visibleWeekSessionsCount === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-bold text-slate-700">Chưa có lịch học</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Không có buổi học nào trong {periodTitle.toLowerCase()} với bộ lọc hiện tại.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {[
                      { key: 'morning', label: 'BUỔI SÁNG (CA 1 & CA 2 · 07:00 – 12:00)', filter: (s) => new Date(s.start_time).getHours() < 12 },
                      { key: 'afternoon', label: 'BUỔI CHIỀU & TỐI (CA 3 & CA 4 · TỪ 12:00)', filter: (s) => new Date(s.start_time).getHours() >= 12 },
                    ].map((band) => (
                      <div key={band.key} className="space-y-2">
                        <div className="flex items-center justify-between rounded-lg bg-slate-100/80 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                          <span>{band.label}</span>
                        </div>
                        <div className="grid gap-3 md:grid-cols-7">
                          {weekDays.map((day) => {
                            const daySessions = (sessionsByDate.get(day.iso) || []).filter(band.filter);
                            const isToday = day.iso === todayIso;
                            return (
                              <div
                                key={`${band.key}-${day.iso}`}
                                className={`rounded-xl border p-2.5 min-h-[140px] flex flex-col ${
                                  isToday ? 'border-brand-300 bg-sky-50/40' : 'border-slate-200/80 bg-slate-50/40'
                                }`}
                              >
                                <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 mb-2">
                                  <span className={`text-xs font-bold ${isToday ? 'text-brand-700' : 'text-slate-700'}`}>
                                    {day.label}
                                  </span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                                      isToday ? 'bg-brand-600 text-white' : 'text-slate-500'
                                    }`}
                                  >
                                    {day.shortDate}
                                  </span>
                                </div>
                                <div className="space-y-2 flex-1">
                                  {daySessions.length === 0 ? (
                                    <div className="text-[11px] text-slate-400 text-center pt-5">Trống</div>
                                  ) : (
                                    daySessions.map((s) => {
                                      const sessMeta = SESSION_STATUS_META[s.runtimeStatus] || SESSION_STATUS_META.upcoming;
                                      const attMeta =
                                        ATTENDANCE_STATUS_META[s.studentStatus] || ATTENDANCE_STATUS_META.undetermined;
                                      const isLab = s.session_type === 'lab';
                                      return (
                                        <button
                                          key={s.id}
                                          type="button"
                                          onClick={() => setSelectedSession(s)}
                                          className={`w-full text-left rounded-xl border p-2.5 shadow-sm hover:shadow transition space-y-1 ${
                                            isLab
                                              ? 'border-indigo-200 bg-indigo-50/40 hover:border-indigo-400'
                                              : 'border-slate-200 bg-white hover:border-brand-400'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="text-[10px] font-bold text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">
                                              {s.class_code}
                                            </span>
                                            <span className="text-[10px] font-semibold text-indigo-700">
                                              {getSessionTypeLabel(s.session_type)}
                                            </span>
                                          </div>
                                          <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                                            {s.subject_name}
                                          </div>
                                          <div className="text-[11px] text-slate-500">
                                            {formatVnTime(s.start_time)}–{formatVnTime(s.end_time)}
                                          </div>
                                          <div className="text-[11px] text-slate-500 truncate">
                                            P.{s.room || '--'} · {s.lecturer_name}
                                          </div>
                                          <div className="flex flex-wrap gap-1 pt-0.5">
                                            <span
                                              className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${sessMeta.badgeClass}`}
                                            >
                                              {sessMeta.label}
                                            </span>
                                            <span
                                              className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${attMeta.badgeClass}`}
                                            >
                                              {s.studentStatus === 'undetermined' ? 'Chưa điểm danh' : attMeta.label}
                                            </span>
                                          </div>
                                          {s.runtimeStatus === 'active' && s.studentStatus !== 'present' && (
                                            <div className="pt-1">
                                              <Link
                                                to="/student/scan"
                                                onClick={(e) => e.stopPropagation()}
                                                className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-brand-600 px-2 py-1 text-[10.5px] font-bold text-white hover:bg-brand-700"
                                              >
                                                <ScanLine className="h-3 w-3" />
                                                Mở QR điểm danh
                                              </Link>
                                            </div>
                                          )}
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Monthly Calendar View */}
            {viewMode === 'month' && (
              <div className="card p-4">
                {visibleMonthSessionsCount === 0 && (
                  <div className="mb-3 rounded-xl bg-slate-50 border border-slate-200 py-3 px-4 text-center text-xs font-semibold text-slate-600">
                    Chưa có lịch học trong {periodTitle.toLowerCase()} với bộ lọc hiện tại.
                  </div>
                )}
                <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-500 pb-2">
                  {WEEKDAY_LABELS.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {monthCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="min-h-[92px] rounded-xl bg-slate-50/50" />;
                    }
                    const items = sessionsByDate.get(cell.iso) || [];
                    const isToday = cell.iso === todayIso;
                    return (
                      <div
                        key={cell.iso}
                        className={`min-h-[92px] rounded-xl border p-1.5 ${
                          isToday ? 'border-brand-400 bg-brand-50/30' : 'border-slate-200/80 bg-white'
                        }`}
                      >
                        <div className={`text-[11px] font-bold mb-1 ${isToday ? 'text-brand-700' : 'text-slate-600'}`}>
                          {cell.day}
                        </div>
                        <div className="space-y-1">
                          {items.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedSession(s)}
                              className="w-full text-left rounded-md bg-brand-50 border border-brand-200 px-1.5 py-1 text-[10px] font-semibold text-brand-800 hover:bg-brand-100 truncate"
                              title={`${s.subject_name} (${formatVnTime(s.start_time)})`}
                            >
                              {formatVnTime(s.start_time)} {s.subject_code}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* List View */}
            {viewMode === 'list' && (
              <div className="card p-5">
                <h2 className="text-base font-bold text-slate-900 mb-4">
                  Danh sách các buổi học ({baseFilteredSessions.length} buổi)
                </h2>
                {!baseFilteredSessions.length ? (
                  <div className="py-10 text-center text-sm font-semibold text-slate-500">Chưa có lịch học</div>
                ) : (
                  <div className="space-y-3">
                    {baseFilteredSessions.map((s) => {
                      const sessMeta = SESSION_STATUS_META[s.runtimeStatus] || SESSION_STATUS_META.upcoming;
                      const attMeta = ATTENDANCE_STATUS_META[s.studentStatus] || ATTENDANCE_STATUS_META.undetermined;
                      return (
                        <div
                          key={s.id}
                          onClick={() => setSelectedSession(s)}
                          className="cursor-pointer rounded-xl border border-slate-200/80 p-4 hover:border-brand-300 hover:bg-slate-50/60 transition flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                                {s.class_code}
                              </span>
                              <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                                {getSessionTypeLabel(s.session_type)}
                              </span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sessMeta.badgeClass}`}>
                                {sessMeta.label}
                              </span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${attMeta.badgeClass}`}>
                                {s.studentStatus === 'undetermined' ? 'Chưa điểm danh' : attMeta.label}
                              </span>
                            </div>
                            <div className="mt-1.5 text-sm font-bold text-slate-900">
                              {s.subject_name} {s.title ? `— ${s.title}` : ''}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                              <span>Ngày: {formatVnDate(s.start_time)}</span>
                              <span>
                                Giờ: {formatVnTime(s.start_time)} – {formatVnTime(s.end_time)}
                              </span>
                              <span>Phòng: {s.room || 'Chưa xếp'}</span>
                              <span>GV: {s.lecturer_name}</span>
                            </div>
                          </div>
                          <button type="button" className="btn-secondary py-1.5 text-xs shrink-0">
                            Xem chi tiết
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Schedule notice + Sync + Print */}
            <div className="card p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Thời gian quét mã QR hợp lệ: trong vòng <strong>45 giây</strong> kể từ khi giảng viên kích hoạt.
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleSyncGoogleCalendar} className="btn-secondary py-1.5 px-3 text-xs">
                  <Calendar className="h-3.5 w-3.5" />
                  Đồng bộ Google Calendar
                </button>
                <button type="button" onClick={() => window.print()} className="btn-secondary py-1.5 px-3 text-xs">
                  <Printer className="h-3.5 w-3.5" />
                  In thời khóa biểu
                </button>
              </div>
            </div>

            {/* Bottom Banner: Lớp học tiếp theo sắp mở (SQAS-IF-003) */}
            {nextTodayOrActiveSession && (
              <div className="rounded-2xl bg-gradient-to-r from-[#0b4f8a] to-brand-600 p-4 sm:p-5 text-white flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shadow-elevated">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <BellRing className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      {nextTodayOrActiveSession.runtimeStatus === 'active'
                        ? `Đang mở điểm danh: ${nextTodayOrActiveSession.subject_name}`
                        : `Lớp học tiếp theo sắp mở: ${nextTodayOrActiveSession.subject_name}`}
                    </div>
                    <div className="text-xs text-sky-100 mt-0.5">
                      {formatVnDate(nextTodayOrActiveSession.start_time)} ·{' '}
                      {formatVnTime(nextTodayOrActiveSession.start_time)} –{' '}
                      {formatVnTime(nextTodayOrActiveSession.end_time)} tại Phòng{' '}
                      {nextTodayOrActiveSession.room || '--'}
                    </div>
                  </div>
                </div>
                <Link
                  to="/student/scan"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-brand-700 shadow-sm hover:bg-sky-50 transition shrink-0"
                >
                  <ScanLine className="h-4 w-4" />
                  Sẵn sàng quét mã
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Session Detail Modal (TC_10) */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-bold text-brand-600">
                  {selectedSession.class_code}{' '}
                  {selectedSession.session_code ? `· Mã buổi: ${selectedSession.session_code}` : ''}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">{selectedSession.subject_name}</h3>
                {selectedSession.title && <p className="text-xs text-slate-500 mt-0.5">{selectedSession.title}</p>}
              </div>
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">Giảng viên:</span>
                <span className="font-semibold">{selectedSession.lecturer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hình thức học tập:</span>
                <span className="font-semibold">{getSessionTypeLabel(selectedSession.session_type)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ngày học:</span>
                <span className="font-semibold">{formatVnDate(selectedSession.start_time)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Khung giờ điểm danh:</span>
                <span className="font-semibold">
                  {formatVnTime(selectedSession.start_time)} – {formatVnTime(selectedSession.end_time)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phòng học:</span>
                <span className="font-semibold">{selectedSession.room || 'Chưa xếp'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trạng thái buổi:</span>
                <span className="font-semibold">{SESSION_STATUS_META[selectedSession.runtimeStatus]?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trạng thái điểm danh của bạn:</span>
                <span className="font-semibold">
                  {selectedSession.studentStatus === 'undetermined'
                    ? 'Chưa điểm danh'
                    : ATTENDANCE_STATUS_META[selectedSession.studentStatus]?.label}
                </span>
              </div>
              {selectedSession.method && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Hình thức ghi nhận:</span>
                  <span className="font-semibold">{getAttendanceMethodLabel(selectedSession.method)}</span>
                </div>
              )}
              {selectedSession.notes && (
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <strong>Ghi chú:</strong> {selectedSession.notes}
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button type="button" onClick={() => setSelectedSession(null)} className="btn-secondary">
                Đóng
              </button>
              {selectedSession.runtimeStatus === 'active' && selectedSession.studentStatus !== 'present' && (
                <Link to="/student/scan" className="btn-primary">
                  <ScanLine className="h-4 w-4" />
                  Mở QR điểm danh
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Campus Map Modal (SQAS-IF-003 item 11) */}
      {mapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-brand-600" />
                <h3 className="text-base font-bold text-slate-900">Bản đồ sơ đồ phân tầng Khoa CNTT</h3>
              </div>
              <button
                type="button"
                onClick={() => setMapModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-700">
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">
                <div className="font-bold text-brand-800">Khu A — Giảng đường chính (Tầng 1–3)</div>
                <p className="mt-1 text-slate-600">Phòng lý thuyết A1.101–A3.108, Hội trường lớn, Văn phòng Khoa CNTT (Tầng 2).</p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                <div className="font-bold text-indigo-800">Khu B — Phòng học lý thuyết &amp; Seminar</div>
                <p className="mt-1 text-slate-600">Các phòng B1.101–B2.206 phục vụ lớp học phần lý thuyết và thảo luận nhóm.</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <div className="font-bold text-emerald-800">Khu PM / Tòa C &amp; D — Khu Thực hành &amp; Lab</div>
                <p className="mt-1 text-slate-600">Phòng máy PM.201–PM.305, Lab Mạng &amp; An toàn thông tin (C1.102), Lab Di động.</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setMapModalOpen(false)} className="btn-primary">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

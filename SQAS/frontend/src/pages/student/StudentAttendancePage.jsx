import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Download,
  HelpCircle,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import DataTable from '../../components/DataTable';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import {
  ATTENDANCE_STATUS_META,
  formatVnDate,
  formatVnTime,
  getAttendanceMethodLabel,
} from '../../utils/formatters';

export default function StudentAttendancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [semesterId, setSemesterId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [complaintSessionId, setComplaintSessionId] = useState('');
  const [complaintMessage, setComplaintMessage] = useState('');
  const [sendingComplaint, setSendingComplaint] = useState(false);

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    if (!complaintSessionId || !complaintMessage.trim()) {
      toast.error('Vui lòng chọn buổi học và nhập nội dung khiếu nại.');
      return;
    }
    setSendingComplaint(true);
    try {
      await api.post('/student/attendance-complaint', {
        sessionId: complaintSessionId,
        message: complaintMessage.trim(),
      });
      toast.success('Đã gửi khiếu nại điểm danh tới giảng viên phụ trách.');
      setComplaintOpen(false);
      setComplaintMessage('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSendingComplaint(false);
    }
  };

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/student/attendance-history', {
        params: {
          ...(semesterId ? { semesterId } : {}),
          ...(monthFilter ? { month: monthFilter } : {}),
        },
      });
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [semesterId, monthFilter, toast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const resetFilters = () => {
    setSemesterId('');
    setSelectedSubjectId('all');
    setMonthFilter('');
    setStatusFilter('all');
  };

  const filteredRecords = useMemo(() => {
    let list = data?.records || [];
    if (selectedSubjectId !== 'all') {
      list = list.filter((r) => String(r.subject_id) === String(selectedSubjectId));
    }
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    return list;
  }, [data, selectedSubjectId, statusFilter]);

  const activeStats = useMemo(() => {
    if (!data) return null;
    if (selectedSubjectId === 'all') return data.overallStats;
    const sub = data.subjectsSummary?.find((s) => String(s.subject_id) === String(selectedSubjectId));

    return (
      sub?.stats || {
        totalSessions: 0,
        finalizedSessions: 0,
        presentCount: 0,
        lateCount: 0,
        excusedCount: 0,
        absentCount: 0,
        undeterminedCount: 0,
        attendanceRate: null,
        atRisk: false,
      }
    );
  }, [data, selectedSubjectId]);

  const handleExportExcel = () => {
    if (!filteredRecords.length) {
      toast.warning('Chưa có dữ liệu để xuất.');
      return;
    }
    const rows = filteredRecords.map((r, idx) => ({
      STT: idx + 1,
      'Mã môn': r.subject_code,
      'Tên môn học': r.subject_name,
      Lớp: r.class_code,
      'Ngày học': formatVnDate(r.start_time),
      'Giờ học': `${formatVnTime(r.start_time)} - ${formatVnTime(r.end_time)}`,
      'Trạng thái': ATTENDANCE_STATUS_META[r.status]?.label || r.status,
      'Hình thức': getAttendanceMethodLabel(r.method),
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'LichSuDiemDanh');
    XLSX.writeFile(wb, `SQAS_LichSuDiemDanh_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const columns = [
    {
      key: 'stt',
      label: 'STT',
      render: (_r, idx) => <span className="text-slate-500 font-medium">{idx + 1}</span>,
    },
    {
      key: 'subject_name',
      label: 'Môn học / Lớp',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-bold text-slate-900">{r.subject_name}</div>
          <div className="text-xs text-slate-500">
            {r.subject_code} · {r.class_code} · P.{r.room || '--'}
          </div>
        </div>
      ),
    },
    {
      key: 'start_time',
      label: 'Ngày & Giờ học',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-800">{formatVnDate(r.start_time)}</div>
          <div className="text-xs text-slate-500">
            {formatVnTime(r.start_time)} – {formatVnTime(r.end_time)}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Trạng thái',
      sortable: true,
      render: (r) => {
        const meta = ATTENDANCE_STATUS_META[r.status] || ATTENDANCE_STATUS_META.undetermined;

        return (
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        );
      },
    },
    {
      key: 'method',
      label: 'Hình thức',
      render: (r) => (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700">
            {r.method ? (
              <>
                {getAttendanceMethodLabel(r.method)}
                {r.checked_in_at ? ` (${formatVnTime(r.checked_in_at, true)})` : ''}
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </span>
          {r.status === 'excused' && (
            <Link
              to="/student/leave-requests"
              className="rounded-lg border border-slate-200 p-1 text-brand-600 hover:bg-sky-50"
              title="Xem đơn xin phép nghỉ"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      ),
    },
  ];

  const subjectsList = data?.subjectsSummary || [];
  const rateNum = activeStats?.attendanceRate ?? 0;
  const circleRadius = 46;
  const circleCircumference = 2 * Math.PI * circleRadius;
  const strokeOffset = circleCircumference - (Math.min(100, Math.max(0, rateNum)) / 100) * circleCircumference;

  const hasAnyFilteredData = filteredRecords.length > 0 || statusFilter !== 'all';

  return (
    <AppShell
      title="Lịch sử & chuyên cần"
      subtitle="Theo dõi lịch sử điểm danh chi tiết từng buổi học và thống kê tỷ lệ chuyên cần."
      breadcrumb={[{ label: 'Lịch sử & chuyên cần' }]}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
            <span className="text-slate-400">Mã sinh viên: </span>
            <strong className="text-slate-900">
              {user?.user_code} {user?.department ? `· ${user.department}` : ''}
            </strong>
          </div>
          <button type="button" onClick={handleExportExcel} className="btn-secondary">
            <Download className="h-4 w-4" />
            Xuất Excel
          </button>
        </div>
      }
    >
      {/* Filter bar */}
      <div className="card p-4 mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-[180px] flex-1">
          <label className="block text-xs font-bold text-slate-600 mb-1">Học kỳ</label>
          <select
            value={semesterId}
            onChange={(e) => setSemesterId(e.target.value)}
            className="input-field py-2 text-xs"
          >
            <option value="">Tất cả học kỳ</option>
            {(data?.semesters || []).map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.name} ({sem.academic_year})
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[220px] flex-1">
          <label htmlFor="subjectSelect" className="block text-xs font-bold text-slate-600 mb-1">
            Môn học
          </label>
          <select
            id="subjectSelect"
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="input-field py-2 text-xs"
          >
            <option value="all">Tất cả môn học</option>
            {subjectsList.map((sub) => (
              <option key={sub.subject_id} value={String(sub.subject_id)}>
                {sub.subject_code} — {sub.subject_name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[180px]">
          <label htmlFor="monthSelect" className="block text-xs font-bold text-slate-600 mb-1">
            Khung thời gian (Tháng)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="monthSelect"
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="input-field py-2 text-xs"
            />
            {monthFilter && (
              <button
                type="button"
                onClick={() => setMonthFilter('')}
                className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
                title="Xóa lọc tháng"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <button type="button" onClick={resetFilters} className="btn-secondary py-2 px-3 text-xs">
          <RotateCcw className="h-3.5 w-3.5" />
          Đặt lại
        </button>
      </div>

      {loading ? (
        <div className="card p-12 text-center text-sm text-slate-500">Đang tải lịch sử điểm danh...</div>
      ) : !data?.hasData || !hasAnyFilteredData ? (
        <div className="card py-16 text-center">
          <p className="text-base font-bold text-slate-700">Chưa có dữ liệu</p>
          <p className="mt-1 text-sm text-slate-500">
            Chưa có dữ liệu điểm danh nào trong môn học / khoảng thời gian đã chọn.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: Donut Chart + FIT Rule + Subject Filter */}
          <div className="space-y-4 lg:col-span-4">
            <div className="card p-5 text-center">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tỷ lệ tích lũy chuyên cần
              </div>

              {/* SVG Donut Chart */}
              <div className="relative mx-auto mt-4 flex h-32 w-32 items-center justify-center">
                <svg className="h-32 w-32 -rotate-90" viewBox="0 0 112 112">
                  <circle cx="56" cy="56" r={circleRadius} stroke="#e2e8f0" strokeWidth="10" fill="none" />
                  <circle
                    cx="56"
                    cy="56"
                    r={circleRadius}
                    stroke={activeStats?.atRisk ? '#e11d48' : '#0274c5'}
                    strokeWidth="10"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={circleCircumference}
                    strokeDashoffset={activeStats?.attendanceRate === null ? circleCircumference : strokeOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className={`text-2xl font-extrabold ${
                      activeStats?.atRisk ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {activeStats?.attendanceRate !== null && activeStats?.attendanceRate !== undefined
                      ? `${activeStats.attendanceRate}%`
                      : '--'}
                  </span>
                  <span className="text-[10.5px] font-medium text-slate-500">Tỷ lệ có mặt</span>
                </div>
              </div>

              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border bg-slate-50">
                {activeStats?.attendanceRate === null ? (
                  <span className="text-slate-500">Chưa có buổi chốt dữ liệu</span>
                ) : activeStats?.atRisk ? (
                  <span className="text-rose-600 inline-flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Nguy cơ cấm thi (&lt; 80%)
                  </span>
                ) : (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Đạt chuẩn dự thi (≥ 80%)
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <div className="text-lg font-extrabold text-emerald-700">{activeStats?.presentCount || 0}</div>
                  <div className="text-[11px] font-medium text-emerald-800">Có mặt</div>
                </div>
                <div className="rounded-xl bg-orange-50 p-2.5">
                  <div className="text-lg font-extrabold text-orange-700">{activeStats?.lateCount || 0}</div>
                  <div className="text-[11px] font-medium text-orange-800">Đi trễ</div>
                </div>
                <div className="rounded-xl bg-amber-50 p-2.5">
                  <div className="text-lg font-extrabold text-amber-700">{activeStats?.excusedCount || 0}</div>
                  <div className="text-[11px] font-medium text-amber-800">Có phép</div>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5">
                  <div className="text-lg font-extrabold text-rose-700">{activeStats?.absentCount || 0}</div>
                  <div className="text-[11px] font-medium text-rose-800">Vắng</div>
                </div>
              </div>
            </div>

            {/* Quy chế chuyên cần FIT */}
            <div className="card p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-brand-600" />
                Quy chế chuyên cần FIT
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sinh viên vắng quá <strong className="text-rose-600">20%</strong> tổng số tiết quy định của học phần
                sẽ bị <strong className="text-rose-600">cấm thi kết thúc môn</strong> theo quy định đào tạo.
              </p>
              <div>
                <div className="flex justify-between text-[11px] font-bold mb-1">
                  <span className="text-slate-600">Mức an toàn hiện tại</span>
                  <span className={activeStats?.atRisk ? 'text-rose-600' : 'text-brand-700'}>
                    {activeStats?.attendanceRate !== null && activeStats?.attendanceRate !== undefined
                      ? `${activeStats.attendanceRate}% / 80%`
                      : '-- / 80%'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${activeStats?.atRisk ? 'bg-rose-500' : 'bg-brand-600'}`}
                    style={{ width: `${Math.min(100, rateNum)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Subject List */}
            <div className="card p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                Môn học ({subjectsList.length})
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubjectId('all')}
                className={`w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                  selectedSubjectId === 'all'
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Tất cả các môn
              </button>
              {subjectsList.map((sub) => (
                <button
                  key={sub.subject_id}
                  type="button"
                  onClick={() => setSelectedSubjectId(String(sub.subject_id))}
                  className={`w-full rounded-xl px-3.5 py-2.5 text-left transition ${
                    String(selectedSubjectId) === String(sub.subject_id)
                      ? 'bg-brand-600 text-white'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">{sub.subject_name}</span>
                    <span className="text-xs font-extrabold shrink-0">
                      {sub.stats.attendanceRate !== null ? `${sub.stats.attendanceRate}%` : '--'}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      String(selectedSubjectId) === String(sub.subject_id) ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    {sub.subject_code} · {sub.credits} TC · {sub.stats.totalSessions} buổi
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right column: Detailed table */}
          <div className="lg:col-span-8 space-y-4">
            <DataTable
              columns={columns}
              data={filteredRecords}
              searchKeys={['subject_name', 'subject_code', 'class_code', 'room']}
              searchPlaceholder="Tìm theo tên môn, phòng học hoặc mã lớp..."
              emptyMessage="Chưa có dữ liệu"
              filterSlot={
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'all', label: 'Tất cả' },
                    { key: 'present', label: 'Có mặt' },
                    { key: 'late', label: 'Đi trễ' },
                    { key: 'excused', label: 'Có phép' },
                    { key: 'absent', label: 'Vắng' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        statusFilter === tab.key
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              }
            />

            <div className="card p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <HelpCircle className="h-5 w-5 text-brand-600 shrink-0" />
                <div>
                  <div className="font-bold text-slate-800">Bạn có thắc mắc về kết quả điểm danh?</div>
                  <div>Nếu có sai sót về giờ quét QR hoặc đơn phép chưa cập nhật, hãy liên hệ giảng viên hoặc gửi đơn.</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link to="/student/leave-requests" className="btn-secondary py-2 text-xs">
                  Đơn xin phép nghỉ →
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setComplaintSessionId(filteredRecords[0]?.session_id ? String(filteredRecords[0].session_id) : '');
                    setComplaintOpen(true);
                  }}
                  className="btn-primary py-2 text-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  Gửi khiếu nại
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Complaint Modal (SQAS-IF-005) */}
      {complaintOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Gửi khiếu nại / Phản hồi điểm danh</h3>
              <button
                type="button"
                onClick={() => setComplaintOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitComplaint} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Buổi học cần phản hồi *</label>
                <select
                  value={complaintSessionId}
                  onChange={(e) => setComplaintSessionId(e.target.value)}
                  className="input-field text-xs"
                >
                  <option value="">-- Chọn buổi học --</option>
                  {(data?.records || []).map((r) => (
                    <option key={r.session_id} value={r.session_id}>
                      [{r.class_code}] {r.subject_name} · {formatVnDate(r.start_time)} ({ATTENDANCE_STATUS_META[r.status]?.label})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung giải trình *</label>
                <textarea
                  rows={4}
                  maxLength={400}
                  value={complaintMessage}
                  onChange={(e) => setComplaintMessage(e.target.value)}
                  placeholder="Mô tả sai sót về giờ quét QR, thiết bị hoặc yêu cầu đối chiếu lại..."
                  className="input-field resize-none text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setComplaintOpen(false)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" disabled={sendingComplaint} className="btn-primary">
                  <Send className="h-4 w-4" />
                  {sendingComplaint ? 'Đang gửi...' : 'Gửi phản hồi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

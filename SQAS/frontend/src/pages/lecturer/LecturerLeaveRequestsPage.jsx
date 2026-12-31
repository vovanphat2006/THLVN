import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Filter,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { downloadBlob, getErrorMessage } from '../../services/api';
import { LEAVE_STATUS_META, formatVnDate, formatVnDateTime, formatVnTime } from '../../utils/formatters';

export default function LecturerLeaveRequestsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [classes, setClasses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [detailTarget, setDetailTarget] = useState(null);

  const [reviewTarget, setReviewTarget] = useState(null); // { item, decision }
  const [reviewNote, setReviewNote] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [batchConfirm, setBatchConfirm] = useState(false);
  const [batchLoading, setBatchLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lrRes, clsRes, optRes] = await Promise.all([
        api.get('/lecturer/leave-requests', {
          params: {
            ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
            ...(semesterFilter ? { semesterId: semesterFilter } : {}),
            ...(classFilter ? { classId: classFilter } : {}),
          },
        }),
        api.get('/lecturer/classes'),
        api.get('/lecturer/catalog-options'),
      ]);
      setItems(lrRes.data.data.items || []);
      setCounts(lrRes.data.data.counts || { all: 0, pending: 0, approved: 0, rejected: 0 });
      setClasses(clsRes.data.data.items || []);
      setSemesters(optRes.data.data?.semesters || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, semesterFilter, classFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((r) => {
      if (!q) return true;
      return (
        r.request_code?.toLowerCase().includes(q) ||
        r.student_name?.toLowerCase().includes(q) ||
        r.student_code?.toLowerCase().includes(q) ||
        r.class_code?.toLowerCase().includes(q) ||
        r.reason?.toLowerCase().includes(q)
      );
    });
    if (sortOrder === 'oldest') {
      list = [...list].reverse();
    }
    return list;
  }, [items, search, sortOrder]);

  const openReviewModal = (item, decision) => {
    setReviewTarget({ item, decision });
    setReviewNote('');
    setModalError('');
  };

  const handleConfirmReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setModalError('');
    if (reviewTarget.decision === 'rejected' && !reviewNote.trim()) {
      const msg = 'Vui lòng nhập lý do khi từ chối đơn xin phép nghỉ.';
      setModalError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.patch(`/lecturer/leave-requests/${reviewTarget.item.id}/review`, {
        decision: reviewTarget.decision,
        reviewNote: reviewNote.trim(),
      });
      toast.success(res.data.message);
      if (res.data.notificationWarning) {
        toast.warning(res.data.notificationWarning);
      }
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      const msg = getErrorMessage(err);
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchApprove = async () => {
    setBatchLoading(true);
    try {
      const res = await api.post('/lecturer/leave-requests/batch-approve');
      toast.success(res.data.message);
      setBatchConfirm(false);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBatchLoading(false);
    }
  };

  const handleExportReport = () => {
    if (!filteredItems.length) {
      toast.warning('Chưa có dữ liệu đơn xin phép để xuất.');
      return;
    }
    const rows = filteredItems.map((r, idx) => ({
      STT: idx + 1,
      'Mã đơn': r.request_code,
      'Thời gian nộp': formatVnDateTime(r.created_at),
      MSSV: r.student_code,
      'Sinh viên': r.student_name,
      Lớp: r.class_code,
      'Môn học': r.subject_name,
      'Buổi nghỉ': `${formatVnDate(r.start_time)} (${formatVnTime(r.start_time)}-${formatVnTime(r.end_time)})`,
      'Lý do': r.reason,
      'Minh chứng': r.attachment_name || 'Không có',
      'Trạng thái': LEAVE_STATUS_META[r.status]?.label || r.status,
      'Phản hồi': r.review_note || '',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'DonXinPhep');
    XLSX.writeFile(wb, `SQAS_DonXinPhepNghi_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Đã xuất báo cáo nghỉ phép.');
  };

  const decidedTotal = counts.approved + counts.rejected;
  const approvalRate = decidedTotal > 0 ? Math.round((counts.approved / decidedTotal) * 100) : 0;
  const resolvedPct = counts.all > 0 ? Math.round((decidedTotal / counts.all) * 100) : 0;

  const columns = [
    {
      key: 'request_code',
      label: 'Mã đơn & Nộp lúc',
      render: (r) => (
        <div>
          <div className="font-bold text-brand-700">#{r.request_code}</div>
          <div className="text-xs text-slate-500">{formatVnDateTime(r.created_at)}</div>
        </div>
      ),
    },
    {
      key: 'student_name',
      label: 'Sinh viên',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-bold text-slate-900">{r.student_name}</div>
          <div className="text-xs text-slate-500">
            MSSV: {r.student_code} {r.student_department ? `· ${r.student_department}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'class_code',
      label: 'Ca học xin nghỉ',
      render: (r) => (
        <div className="text-xs">
          <div className="font-bold text-slate-900">
            {r.subject_name} ({r.class_code})
          </div>
          <div className="text-slate-600 mt-0.5">
            {formatVnDate(r.start_time)} ({formatVnTime(r.start_time)}–{formatVnTime(r.end_time)}) · P.{r.room || '--'}
          </div>
        </div>
      ),
    },
    {
      key: 'reason',
      label: 'Lý do & Minh chứng',
      render: (r) => (
        <div className="max-w-xs space-y-1">
          <p className="text-xs text-slate-700 leading-relaxed">{r.reason}</p>
          {r.attachment_name ? (
            <button
              type="button"
              onClick={() => downloadBlob(`/lecturer/leave-requests/${r.id}/attachment`, r.attachment_name)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
            >
              <Paperclip className="h-3.5 w-3.5" />
              {r.attachment_name}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 font-medium">
              <AlertTriangle className="h-3 w-3" />
              Không có minh chứng
            </span>
          )}
          {r.review_note && <div className="text-[11px] text-slate-500 italic">Phản hồi: {r.review_note}</div>}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Trạng thái / Xử lý',
      render: (r) => {
        const meta = LEAVE_STATUS_META[r.status] || LEAVE_STATUS_META.pending;
        return (
          <div className="space-y-2">
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
              {meta.label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDetailTarget(r)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5" />
                Chi tiết
              </button>
              {r.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => openReviewModal(r, 'approved')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Duyệt
                  </button>
                  <button
                    type="button"
                    onClick={() => openReviewModal(r, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Từ chối
                  </button>
                </>
              )}
            </div>
          </div>
        );
      },
    },
  ];

  return (
    <AppShell
      title="Duyệt đơn xin phép nghỉ"
      subtitle="Xét duyệt, xác thực minh chứng và phản hồi đơn xin phép nghỉ của sinh viên theo lớp học phần."
      breadcrumb={[{ label: 'Duyệt đơn xin phép nghỉ' }]}
      actions={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-brand-700">
          <span className="h-2 w-2 rounded-full bg-brand-600" />
          Chờ xử lý: {counts.pending} đơn mới
        </span>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Filters, Stats, Quick Actions (SQAS-IF-010) */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Filter className="h-4 w-4 text-brand-600" />
                Bộ lọc &amp; Tìm kiếm
              </div>
              <button
                type="button"
                onClick={() => {
                  setSemesterFilter('');
                  setClassFilter('');
                  setStatusFilter('pending');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Đặt lại
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Học kỳ áp dụng</label>
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                className="input-field py-2.5 text-xs"
              >
                <option value="">Tất cả học kỳ</option>
                {semesters.map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.name} ({sem.academic_year})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Lớp học phần phụ trách</label>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="input-field py-2.5 text-xs"
              >
                <option value="">Tất cả lớp học</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.class_code} — {c.subject_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tìm kiếm trực tiếp</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên SV, MSSV, mã đơn..."
                  className="input-field pl-9 py-2.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">Trạng thái phê duyệt</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'pending', label: 'Chờ duyệt', count: counts.pending },
                  { key: 'approved', label: 'Đã duyệt', count: counts.approved },
                  { key: 'rejected', label: 'Đã từ chối', count: counts.rejected },
                  { key: 'all', label: 'Tất cả', count: counts.all },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition border ${
                      statusFilter === tab.key
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${
                        statusFilter === tab.key ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Thống kê kỳ này */}
          <div className="card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Thống kê kỳ này</h2>
              <span className="text-[11px] font-semibold text-emerald-600">Realtime</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Tiếp nhận</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">{counts.all}</div>
              </div>
              <div className="rounded-xl bg-sky-50 p-2.5">
                <div className="text-[11px] text-brand-700">Tỷ lệ duyệt</div>
                <div className="mt-1 text-lg font-extrabold text-brand-700">{approvalRate}%</div>
              </div>
              <div className="rounded-xl bg-amber-50 p-2.5">
                <div className="text-[11px] text-amber-800">Đang chờ</div>
                <div className="mt-1 text-lg font-extrabold text-amber-700">{counts.pending}</div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1.5">
                <span className="text-slate-600">Tiến độ giải quyết hồ sơ</span>
                <span className="text-slate-900">
                  {decidedTotal}/{counts.all} đơn ({resolvedPct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${resolvedPct}%` }} />
              </div>
            </div>
          </div>

          {/* Thao tác nhanh */}
          <div className="card p-5 space-y-2.5">
            <div className="text-sm font-bold text-slate-900 mb-1">Thao tác nhanh</div>
            <button
              type="button"
              onClick={() => setBatchConfirm(true)}
              disabled={counts.pending === 0}
              className="w-full flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-left text-xs font-bold text-brand-700 hover:bg-sky-100 transition disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Duyệt nhanh tất cả đơn có minh chứng
              </span>
              <span>→</span>
            </button>
            <button
              type="button"
              onClick={handleExportReport}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <span className="inline-flex items-center gap-2">
                <Download className="h-4 w-4 shrink-0" />
                Xuất báo cáo nghỉ phép (Excel)
              </span>
              <span>→</span>
            </button>
          </div>
        </aside>

        {/* Right List */}
        <div className="lg:col-span-8 space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">Danh sách đơn xin nghỉ</h2>
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                {filteredItems.length} đơn
              </span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="input-field py-1.5 text-xs w-44"
              >
                <option value="newest">Thời gian nộp: Mới nhất</option>
                <option value="oldest">Thời gian nộp: Cũ nhất</option>
              </select>
              <button type="button" onClick={loadData} className="btn-secondary py-1.5 px-3 text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Làm mới
              </button>
            </div>
          </div>

          <DataTable
            columns={columns}
            data={filteredItems}
            loading={loading}
            emptyMessage={
              statusFilter === 'pending' ? 'Hiện không có đơn cần xử lý' : 'Chưa có dữ liệu đơn xin phép'
            }
          />

          <div className="card p-4 text-xs text-slate-600 space-y-1 bg-slate-50/70">
            <div className="font-bold text-slate-900">Quy chuẩn xét duyệt đơn nghỉ phép của Khoa CNTT</div>
            <p>• Đơn hợp lệ được khuyến khích gửi tối thiểu 24 giờ trước khi ca học diễn ra.</p>
            <p>• Đơn nghỉ vì lý do y tế / nhập viện cần đính kèm ảnh chụp minh chứng hợp lệ.</p>
            <p>• Sinh viên vắng phép quá 20% tổng số tiết sẽ được cảnh báo ngưỡng cấm thi.</p>
          </div>
        </div>
      </div>

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-brand-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {reviewTarget.decision === 'approved' ? 'Xác nhận duyệt đơn' : 'Từ chối đơn xin phép'}
                </h3>
              </div>
              <button type="button" onClick={() => setReviewTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReview} className="mt-4 space-y-3">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                <div>
                  <strong>Sinh viên:</strong> {reviewTarget.item.student_name} ({reviewTarget.item.student_code})
                </div>
                <div>
                  <strong>Lớp:</strong> {reviewTarget.item.class_code} · {formatVnDate(reviewTarget.item.start_time)}
                </div>
                <div>
                  <strong>Lý do SV:</strong> {reviewTarget.item.reason}
                </div>
              </div>

              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  {modalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {reviewTarget.decision === 'rejected'
                    ? 'Lý do từ chối * (bắt buộc)'
                    : 'Ghi chú phản hồi (không bắt buộc)'}
                </label>
                <textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => {
                    setModalError('');
                    setReviewNote(e.target.value);
                  }}
                  placeholder={
                    reviewTarget.decision === 'rejected'
                      ? 'Nhập lý do từ chối đơn để sinh viên nắm rõ...'
                      : 'VD: Đã duyệt nghỉ có phép.'
                  }
                  className="input-field resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReviewTarget(null)} className="btn-secondary">
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={reviewTarget.decision === 'rejected' ? 'btn-danger' : 'btn-primary'}
                >
                  {submitting
                    ? 'Đang xử lý...'
                    : reviewTarget.decision === 'approved'
                    ? 'Xác nhận duyệt'
                    : 'Xác nhận từ chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Preview Modal */}
      {detailTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Chi tiết đơn #{detailTarget.request_code}</h3>
              <button type="button" onClick={() => setDetailTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs text-slate-700">
              <div>
                <strong>Sinh viên:</strong> {detailTarget.student_name} ({detailTarget.student_code})
              </div>
              <div>
                <strong>Lớp học phần:</strong> {detailTarget.subject_name} ({detailTarget.class_code})
              </div>
              <div>
                <strong>Buổi xin nghỉ:</strong> {formatVnDate(detailTarget.start_time)} ({formatVnTime(detailTarget.start_time)}–
                {formatVnTime(detailTarget.end_time)}) · Phòng {detailTarget.room || '--'}
              </div>
              <div>
                <strong>Trạng thái:</strong> {LEAVE_STATUS_META[detailTarget.status]?.label}
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <strong>Lý do SV:</strong> {detailTarget.reason}
              </div>
              {detailTarget.attachment_name && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
                  <span className="font-semibold text-slate-700 truncate">{detailTarget.attachment_name}</span>
                  <button
                    type="button"
                    onClick={() => downloadBlob(`/lecturer/leave-requests/${detailTarget.id}/attachment`, detailTarget.attachment_name)}
                    className="font-bold text-brand-600 hover:underline shrink-0 ml-2"
                  >
                    Tải minh chứng
                  </button>
                </div>
              )}
              {detailTarget.review_note && (
                <div className="rounded-xl bg-sky-50 p-3 text-brand-900">
                  <strong>Phản hồi:</strong> {detailTarget.review_note}
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDetailTarget(null)} className="btn-secondary">
                Đóng
              </button>
              {detailTarget.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const item = detailTarget;
                      setDetailTarget(null);
                      openReviewModal(item, 'rejected');
                    }}
                    className="btn-danger"
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const item = detailTarget;
                      setDetailTarget(null);
                      openReviewModal(item, 'approved');
                    }}
                    className="btn-primary"
                  >
                    Duyệt đơn
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={batchConfirm}
        title="Duyệt nhanh đơn có minh chứng"
        message="Hệ thống sẽ duyệt tất cả các đơn đang chờ duyệt có đính kèm tệp minh chứng và cập nhật trạng thái điểm danh thành Có phép. Tiếp tục?"
        confirmLabel="Xác nhận duyệt nhanh"
        loading={batchLoading}
        onConfirm={handleBatchApprove}
        onCancel={() => setBatchConfirm(false)}
      />
    </AppShell>
  );
}

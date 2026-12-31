import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Eye,
  FileText,
  Info,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import api, { downloadBlob, getErrorMessage } from '../../services/api';
import { LEAVE_STATUS_META, formatVnDate, formatVnDateTime, formatVnTime } from '../../utils/formatters';

const ALLOWED_EXTS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB

export default function StudentLeaveRequestsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [availableSessions, setAvailableSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [search, setSearch] = useState('');

  const [selectedClassId, setSelectedClassId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [reason, setReason] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [fileError, setFileError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [detailTarget, setDetailTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/student/leave-requests');
      const list = res.data.data.items || [];
      setAllItems(list);
      setItems(list);
      setAvailableSessions(res.data.data.availableSessions || []);
      setSemesters(res.data.data.semesters || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    const pending = allItems.filter((i) => i.status === 'pending').length;
    const approved = allItems.filter((i) => i.status === 'approved').length;
    const rejected = allItems.filter((i) => i.status === 'rejected').length;
    const decided = approved + rejected;
    const approvalRate = decided > 0 ? Math.round((approved / decided) * 100) : 0;
    return { all: allItems.length, pending, approved, rejected, approvalRate };
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (semesterFilter && String(i.semester_id) !== String(semesterFilter)) return false;
      if (q) {
        const hit =
          i.request_code?.toLowerCase().includes(q) ||
          i.class_code?.toLowerCase().includes(q) ||
          i.subject_name?.toLowerCase().includes(q) ||
          i.lecturer_name?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [items, statusFilter, semesterFilter, search]);

  const classOptions = useMemo(() => {
    const map = new Map();
    availableSessions.forEach((s) => {
      if (!map.has(String(s.class_id))) {
        map.set(String(s.class_id), {
          id: String(s.class_id),
          class_code: s.class_code,
          subject_name: s.subject_name,
        });
      }
    });
    return Array.from(map.values());
  }, [availableSessions]);

  const filteredSessions = useMemo(() => {
    if (!selectedClassId) return availableSessions;
    return availableSessions.filter((s) => String(s.class_id) === String(selectedClassId));
  }, [availableSessions, selectedClassId]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setFileError('');
    if (!file) {
      setAttachment(null);
      return;
    }
    const lowerName = file.name.toLowerCase();
    const dotIdx = lowerName.lastIndexOf('.');
    const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';

    if (!ALLOWED_EXTS.includes(ext)) {
      setAttachment(null);
      setFileError('Tệp minh chứng không hợp lệ. Chỉ chấp nhận định dạng PDF, JPG hoặc PNG.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setAttachment(null);
      setFileError('Dung lượng tệp vượt quá giới hạn tối đa 10MB. Vui lòng chọn tệp nhỏ hơn.');
      e.target.value = '';
      return;
    }

    setAttachment(file);
  };

  const canSubmit = Boolean(sessionId && reason.trim() && !fileError && !submitting);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!sessionId || !reason.trim() || fileError) {
      toast.error('Vui lòng chọn buổi học, nhập lý do và kiểm tra tệp minh chứng hợp lệ.');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('sessionId', sessionId);
      formData.append('reason', reason.trim());
      if (attachment) {
        formData.append('attachment', attachment);
      }
      await api.post('/student/leave-requests', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Đã gửi đơn xin phép nghỉ tới giảng viên.');
      setSessionId('');
      setReason('');
      setAttachment(null);
      setFileError('');
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    try {
      await api.patch(`/student/leave-requests/${cancelTarget.id}/cancel`);
      toast.success('Đã hủy đơn xin phép nghỉ.');
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Đơn xin phép nghỉ"
      subtitle="Quản lý và gửi đơn xin nghỉ có minh chứng đến giảng viên phụ trách Khoa CNTT."
      breadcrumb={[{ label: 'Đơn xin phép nghỉ' }]}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
            <span className="text-slate-400">Tổng đơn kỳ này: </span>
            <strong className="text-slate-900">{String(counts.all).padStart(2, '0')}</strong>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
            <span className="text-slate-400">Tỉ lệ duyệt: </span>
            <strong className="text-emerald-600">{counts.approvalRate}%</strong>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Form + Guidelines (SQAS-IF-006) */}
        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleSubmit} className="card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Tạo đơn xin nghỉ mới</h2>
                  <p className="text-xs text-slate-500">Đang học {classOptions.length} lớp học phần</p>
                </div>
              </div>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-brand-700">
                SV chính quy
              </span>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Lớp học phần cần xin nghỉ *</label>
              <select
                value={selectedClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setSessionId('');
                }}
                className="input-field"
              >
                <option value="">Tất cả lớp học phần</option>
                {classOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.class_code} — {c.subject_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Ngày nghỉ &amp; Ca học / Buổi *</label>
              <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="input-field">
                <option value="">-- Chọn ngày nghỉ và ca học --</option>
                {filteredSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.class_code}] {s.subject_name} · {formatVnDate(s.start_time)} ({formatVnTime(s.start_time)}–
                    {formatVnTime(s.end_time)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between mb-1.5">
                <label className="text-sm font-semibold text-slate-700">Lý do xin phép nghỉ *</label>
                <span className="text-xs text-slate-400">{reason.length}/300</span>
              </div>
              <textarea
                rows={4}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập rõ lý do xin nghỉ..."
                className="input-field resize-none"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-sm font-semibold text-slate-700">Tệp đính kèm / Minh chứng</label>
                <span className="text-[11px] text-slate-400">PDF, JPG, PNG ≤ 10MB</span>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-4 text-center hover:border-brand-400 transition">
                <Upload className="h-5 w-5 text-brand-600" />
                <span className="mt-1.5 text-xs font-semibold text-slate-700">
                  {attachment ? attachment.name : 'Kéo thả minh chứng hoặc chọn tệp từ thiết bị'}
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">
                  Giấy triệu tập, toa thuốc, giấy nhập viện hợp lệ
                </span>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={handleFileChange} className="hidden" />
              </label>
              {attachment && (
                <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-700 truncate">{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachment(null);
                      setFileError('');
                    }}
                    className="inline-flex items-center gap-1 text-rose-600 hover:underline shrink-0 ml-2"
                  >
                    <X className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                </div>
              )}
              {fileError && (
                <div
                  role="alert"
                  className="mt-2 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{fileError}</span>
                </div>
              )}
            </div>

            {!canSubmit && !fileError && (
              <p className="text-[11px] text-slate-500">
                Vui lòng chọn buổi học và nhập lý do xin phép nghỉ (trường có dấu *) để kích hoạt nút gửi đơn.
              </p>
            )}

            <button type="submit" disabled={!canSubmit} className="btn-primary w-full py-3">
              <Send className="h-4 w-4" />
              {submitting ? 'Đang gửi đơn...' : 'Gửi đơn xin nghỉ phép'}
            </button>
          </form>

          <div className="card p-4 space-y-2 bg-sky-50/40 border-sky-100">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Info className="h-4 w-4 text-brand-600" />
              Quy định gửi minh chứng xin nghỉ phép
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sinh viên cần nộp đơn <strong>trước buổi học ít nhất 24 giờ</strong> (đối với việc có kế hoạch trước) hoặc
              tối đa <strong>48 giờ sau buổi học</strong> (đối với sự cố sức khỏe cấp bách).
            </p>
          </div>
        </div>

        {/* Right: List */}
        <div className="card p-5 sm:p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Danh sách đơn xin nghỉ phép của bạn</h2>
              <p className="text-xs text-slate-500">Theo dõi tiến trình phê duyệt của giảng viên phụ trách</p>
            </div>
            <button type="button" onClick={loadData} className="btn-secondary py-1.5 px-3 text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              Cập nhật
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: `Tất cả (${counts.all})` },
                { key: 'pending', label: `Chờ duyệt (${counts.pending})` },
                { key: 'approved', label: `Đã chấp thuận (${counts.approved})` },
                { key: 'rejected', label: `Từ chối (${counts.rejected})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === t.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                className="input-field py-1.5 text-xs w-auto min-w-[160px]"
              >
                <option value="">Tất cả học kỳ</option>
                {semesters.map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.name} ({sem.academic_year})
                  </option>
                ))}
              </select>
              <div className="relative min-w-[190px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm mã đơn, mã lớp, GV..."
                  className="input-field pl-8 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách đơn...</div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm font-semibold text-slate-500">Chưa có dữ liệu</div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((lr) => {
                const meta = LEAVE_STATUS_META[lr.status] || LEAVE_STATUS_META.pending;
                return (
                  <div key={lr.id} className="rounded-xl border border-slate-200/90 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-brand-700">#{lr.request_code}</span>
                        <span className="text-xs text-slate-400">· Gửi lúc {formatVnDateTime(lr.created_at)}</span>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                    </div>

                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {lr.subject_name} ({lr.class_code})
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        GV: {lr.lecturer_name} · Buổi nghỉ: {formatVnDate(lr.start_time)} ({formatVnTime(lr.start_time)}–
                        {formatVnTime(lr.end_time)}) · Phòng {lr.room || '--'}
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-2.5">
                      <strong>Lý do:</strong> {lr.reason}
                    </p>

                    {lr.review_note && (
                      <div
                        className={`rounded-lg p-2.5 text-xs ${
                          lr.status === 'rejected'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        <strong>{lr.status === 'rejected' ? 'Lý do từ chối:' : 'Phản hồi giảng viên:'}</strong>{' '}
                        {lr.review_note}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {lr.attachment_name ? (
                        <button
                          type="button"
                          onClick={() => downloadBlob(`/student/leave-requests/${lr.id}/attachment`, lr.attachment_name)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {lr.attachment_name}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Không có tệp đính kèm</span>
                      )}

                      <div className="flex items-center gap-2">
                        {lr.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(lr)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hủy đơn
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailTarget(lr)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0a192f] px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detail Modal */}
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
                <strong>Môn học:</strong> {detailTarget.subject_name} ({detailTarget.class_code})
              </div>
              <div>
                <strong>Giảng viên:</strong> {detailTarget.lecturer_name}
              </div>
              <div>
                <strong>Buổi nghỉ:</strong> {formatVnDate(detailTarget.start_time)} ({formatVnTime(detailTarget.start_time)}–
                {formatVnTime(detailTarget.end_time)}) · Phòng {detailTarget.room || '--'}
              </div>
              <div>
                <strong>Trạng thái:</strong> {LEAVE_STATUS_META[detailTarget.status]?.label}
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <strong>Lý do:</strong> {detailTarget.reason}
              </div>
              {detailTarget.review_note && (
                <div className="rounded-xl bg-sky-50 p-3 text-brand-900">
                  <strong>Phản hồi:</strong> {detailTarget.review_note}
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setDetailTarget(null)} className="btn-primary">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Hủy đơn xin phép nghỉ"
        message={`Bạn có chắc muốn hủy đơn #${cancelTarget?.request_code}?`}
        confirmLabel="Hủy đơn"
        onConfirm={handleCancelConfirm}
        onCancel={() => setCancelTarget(null)}
      />
    </AppShell>
  );
}

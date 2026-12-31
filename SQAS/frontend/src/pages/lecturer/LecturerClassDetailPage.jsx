import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Download,
  Edit3,
  FileSpreadsheet,
  QrCode,
  Radio,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { downloadBlob, getErrorMessage } from '../../services/api';
import { SESSION_STATUS_META, formatVnDate, formatVnTime, getSessionTypeLabel } from '../../utils/formatters';

export default function LecturerClassDetailPage() {
  const { id } = useParams();
  const toast = useToast();

  const [classInfo, setClassInfo] = useState(null);
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [addModal, setAddModal] = useState(false);
  const [studentForm, setStudentForm] = useState({
    student_code: '',
    full_name: '',
    email: '',
    department: '',
  });
  const [adding, setAdding] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [importError, setImportError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  // Edit & delete session inside class detail (TC_22)
  const [editSession, setEditSession] = useState(null);
  const [editSessionError, setEditSessionError] = useState('');
  const [savingSession, setSavingSession] = useState(false);
  const [deleteSessionTarget, setDeleteSessionTarget] = useState(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/lecturer/classes/${id}`);
      setClassInfo(res.data.data.classInfo);
      setStudents(res.data.data.students || []);
      setSessions(res.data.data.sessions || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleAddStudent = async (e) => {
    e.preventDefault();
    if (!studentForm.student_code.trim()) {
      toast.error('Vui lòng nhập mã sinh viên.');
      return;
    }
    setAdding(true);
    try {
      const res = await api.post(`/lecturer/classes/${id}/students`, studentForm);
      toast.success(res.data.message);
      setAddModal(false);
      setStudentForm({ student_code: '', full_name: '', email: '', department: '' });
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportSummary(null);
    setImportError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post(`/lecturer/classes/${id}/import-students`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data.message);
      setImportSummary(res.data.data);
      await loadDetail();
    } catch (err) {
      const msg = getErrorMessage(err);
      setImportError(msg);
      toast.error(msg);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleRemoveStudent = async () => {
    if (!removeTarget) return;
    try {
      await api.delete(`/lecturer/classes/${id}/students/${removeTarget.id}`);
      toast.success('Đã xóa sinh viên khỏi lớp.');
      setRemoveTarget(null);
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openEditSessionModal = (s) => {
    setEditSessionError('');
    const pad = (n) => String(n).padStart(2, '0');
    const st = new Date(s.start_time);
    const en = new Date(s.end_time);
    setEditSession({
      id: s.id,
      title: s.title || '',
      session_date: `${st.getFullYear()}-${pad(st.getMonth() + 1)}-${pad(st.getDate())}`,
      start_time: `${pad(st.getHours())}:${pad(st.getMinutes())}`,
      end_time: `${pad(en.getHours())}:${pad(en.getMinutes())}`,
      room: s.room || '',
      session_type: s.session_type || 'theory',
      notes: s.notes || '',
      status: s.status || 'scheduled',
    });
  };

  const handleUpdateSession = async (e) => {
    e.preventDefault();
    if (!editSession) return;
    setEditSessionError('');
    if (!editSession.session_date || !editSession.start_time || !editSession.end_time) {
      setEditSessionError('Vui lòng nhập đầy đủ ngày học, giờ bắt đầu và giờ kết thúc.');
      return;
    }
    const startDt = new Date(`${editSession.session_date}T${editSession.start_time}`);
    const endDt = new Date(`${editSession.session_date}T${editSession.end_time}`);
    if (endDt <= startDt) {
      setEditSessionError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    setSavingSession(true);
    try {
      await api.put(`/lecturer/sessions/${editSession.id}`, editSession);
      toast.success('Cập nhật buổi học thành công.');
      setEditSession(null);
      await loadDetail();
    } catch (err) {
      const msg = getErrorMessage(err);
      setEditSessionError(msg);
      toast.error(msg);
    } finally {
      setSavingSession(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!deleteSessionTarget) return;
    try {
      await api.delete(`/lecturer/sessions/${deleteSessionTarget.id}`);
      toast.success('Đã xóa buổi học khỏi lớp.');
      setDeleteSessionTarget(null);
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setDeleteSessionTarget(null);
    }
  };

  const columns = [
    { key: 'stt', label: 'STT', render: (_r, idx) => idx + 1 },
    {
      key: 'user_code',
      label: 'Mã sinh viên',
      sortable: true,
      render: (r) => <span className="font-bold text-slate-900">{r.user_code}</span>,
    },
    { key: 'full_name', label: 'Họ và tên', sortable: true },
    { key: 'department', label: 'Lớp SH', render: (r) => r.department || '--' },
    { key: 'email', label: 'Email' },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (r) => (
        <button
          type="button"
          onClick={() => setRemoveTarget(r)}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Xóa khỏi lớp
        </button>
      ),
    },
  ];

  return (
    <AppShell
      title={classInfo ? `${classInfo.class_code} — ${classInfo.subject_name}` : 'Chi tiết lớp học'}
      subtitle={
        classInfo
          ? `${classInfo.name} · ${classInfo.semester_name} (${classInfo.academic_year}) · Phòng ${classInfo.room || '--'}`
          : ''
      }
      breadcrumb={[{ label: 'Lớp học', to: '/lecturer' }, { label: classInfo?.class_code || 'Chi tiết' }]}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/lecturer" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Link>
          <button
            type="button"
            onClick={() => downloadBlob('/lecturer/classes/import-template', 'SQAS_Mau_Danh_Sach_Sinh_Vien.xlsx')}
            className="btn-secondary"
          >
            <Download className="h-4 w-4" />
            Tải file Excel mẫu
          </button>
          <label className="btn-secondary cursor-pointer">
            <Upload className="h-4 w-4" />
            {importing ? 'Đang nhập...' : 'Import Excel'}
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
          </label>
          <button type="button" onClick={() => setAddModal(true)} className="btn-primary">
            <UserPlus className="h-4 w-4" />
            Thêm sinh viên
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {importError && (
          <div
            role="alert"
            className="card border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Lỗi nhập danh sách từ file Excel</div>
                <div className="text-xs mt-0.5">{importError}</div>
              </div>
            </div>
            <button type="button" onClick={() => setImportError('')} className="text-rose-500 hover:text-rose-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {importSummary && (
          <div className="card border-amber-200 bg-amber-50/70 p-4 text-sm">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <FileSpreadsheet className="h-4.5 w-4.5 text-brand-600" />
              Kết quả nhập danh sách từ Excel: Đã thêm {importSummary.importedCount} sinh viên
            </div>
            {importSummary.skippedDuplicates?.length > 0 && (
              <div className="mt-2 text-xs text-amber-900">
                <div className="font-semibold inline-flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Cảnh báo: Đã phát hiện và bỏ qua {importSummary.skippedDuplicates.length} dòng trùng mã sinh viên:
                </div>
                <ul className="mt-1 list-disc pl-5">
                  {importSummary.skippedDuplicates.slice(0, 8).map((d, i) => (
                    <li key={i}>
                      Dòng {d.row}: {d.studentCode} ({d.reason})
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {importSummary.warnings?.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-xs text-rose-700">
                {importSummary.warnings.slice(0, 8).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div>
          <h2 className="text-base font-bold text-slate-900 mb-3">
            Danh sách sinh viên trong lớp ({students.length} sinh viên)
          </h2>
          <DataTable
            columns={columns}
            data={students}
            loading={loading}
            searchKeys={['user_code', 'full_name', 'email', 'department']}
            searchPlaceholder="Tìm sinh viên theo MSSV, họ tên..."
            emptyMessage="Chưa có sinh viên nào trong lớp"
          />
        </div>

        {/* Sessions of class (TC_22: Sửa & xóa buổi học trực tiếp tại chi tiết lớp) */}
        <div className="card p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <h2 className="text-base font-bold text-slate-900">Buổi học của lớp ({sessions.length})</h2>
            <Link to="/lecturer/sessions" className="btn-primary py-1.5 px-3 text-xs">
              <QrCode className="h-3.5 w-3.5" />
              Quản lý & Tạo buổi học
            </Link>
          </div>
          {sessions.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">Chưa có buổi học nào cho lớp này.</p>
          ) : (
            <div className="space-y-2.5">
              {sessions.map((s) => {
                const meta = SESSION_STATUS_META[s.runtimeStatus] || SESSION_STATUS_META.upcoming;
                return (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {s.session_code && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                            {s.session_code}
                          </span>
                        )}
                        <span className="font-bold text-sm text-slate-900">
                          {formatVnDate(s.start_time)} ({formatVnTime(s.start_time)} – {formatVnTime(s.end_time)})
                        </span>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {getSessionTypeLabel(s.session_type)}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {s.title ? `${s.title} · ` : ''}Phòng {s.room || '--'} · Đã điểm danh: {s.attended_count}/{students.length}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link to={`/lecturer/sessions/${s.id}/qr`} className="btn-primary py-1.5 px-2.5 text-xs">
                        <QrCode className="h-3.5 w-3.5" />
                        Mở QR
                      </Link>
                      <Link to={`/lecturer/realtime?sessionId=${s.id}`} className="btn-secondary py-1.5 px-2.5 text-xs">
                        <Radio className="h-3.5 w-3.5" />
                        Realtime
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditSessionModal(s)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Sửa buổi học"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteSessionTarget(s)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Xóa buổi học"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add Student Modal */}
      {addModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Thêm sinh viên vào lớp</h3>
              <button type="button" onClick={() => setAddModal(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã sinh viên *</label>
                <input
                  type="text"
                  value={studentForm.student_code}
                  onChange={(e) => setStudentForm({ ...studentForm, student_code: e.target.value })}
                  placeholder="VD: 4651050001"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên (nếu sinh viên chưa có tài khoản)
                </label>
                <input
                  type="text"
                  value={studentForm.full_name}
                  onChange={(e) => setStudentForm({ ...studentForm, full_name: e.target.value })}
                  placeholder="Nguyễn Văn A"
                  className="input-field"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lớp sinh hoạt</label>
                  <input
                    type="text"
                    value={studentForm.department}
                    onChange={(e) => setStudentForm({ ...studentForm, department: e.target.value })}
                    placeholder="CNTT K46A"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={studentForm.email}
                    onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                    placeholder="sv@student.qnu.edu.vn"
                    className="input-field"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddModal(false)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" disabled={adding} className="btn-primary">
                  {adding ? 'Đang thêm...' : 'Thêm vào lớp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Session Modal (TC_22) */}
      {editSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Chỉnh sửa buổi học</h3>
              <button type="button" onClick={() => setEditSession(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateSession} className="mt-4 space-y-3">
              {editSessionError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  {editSessionError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chủ đề buổi học</label>
                <input
                  type="text"
                  value={editSession.title}
                  onChange={(e) => setEditSession({ ...editSession, title: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày học *</label>
                <input
                  type="date"
                  value={editSession.session_date}
                  onChange={(e) => setEditSession({ ...editSession, session_date: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ bắt đầu *</label>
                  <input
                    type="time"
                    value={editSession.start_time}
                    onChange={(e) => setEditSession({ ...editSession, start_time: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ kết thúc *</label>
                  <input
                    type="time"
                    value={editSession.end_time}
                    onChange={(e) => setEditSession({ ...editSession, end_time: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng học</label>
                  <input
                    type="text"
                    value={editSession.room}
                    onChange={(e) => setEditSession({ ...editSession, room: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hình thức</label>
                  <select
                    value={editSession.session_type}
                    onChange={(e) => setEditSession({ ...editSession, session_type: e.target.value })}
                    className="input-field"
                  >
                    <option value="theory">Lý thuyết</option>
                    <option value="lab">Thực hành</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={editSession.status}
                    onChange={(e) => setEditSession({ ...editSession, status: e.target.value })}
                    className="input-field"
                  >
                    <option value="scheduled">Theo lịch</option>
                    <option value="active">Đang mở</option>
                    <option value="closed">Đã đóng</option>
                    <option value="cancelled">Đã hủy</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditSession(null)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" disabled={savingSession} className="btn-primary">
                  {savingSession ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Xóa sinh viên khỏi lớp"
        message={`Bạn có chắc muốn xóa sinh viên ${removeTarget?.full_name} (${removeTarget?.user_code}) khỏi lớp học này?`}
        confirmLabel="Xóa khỏi lớp"
        onConfirm={handleRemoveStudent}
        onCancel={() => setRemoveTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteSessionTarget)}
        title="Xóa buổi học"
        message="Bạn có chắc muốn xóa buổi học này khỏi lớp? Dữ liệu điểm danh liên quan của buổi cũng sẽ bị xóa."
        confirmLabel="Xóa buổi học"
        onConfirm={handleDeleteSession}
        onCancel={() => setDeleteSessionTarget(null)}
      />
    </AppShell>
  );
}

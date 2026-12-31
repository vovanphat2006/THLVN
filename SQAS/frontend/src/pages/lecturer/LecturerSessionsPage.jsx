import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CalendarPlus, Edit3, QrCode, Radio, Trash2, X, Zap } from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { SESSION_STATUS_META, formatVnDate, formatVnTime, getSessionTypeLabel } from '../../utils/formatters';

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function LecturerSessionsPage() {
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [classFilter, setClassFilter] = useState('');

  const [form, setForm] = useState({
    class_id: '',
    title: '',
    session_date: getTodayIsoDate(),
    start_time: '07:00',
    end_time: '09:30',
    room: '',
    session_type: 'theory',
    notes: '',
  });
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const [editItem, setEditItem] = useState(null);
  const [editError, setEditError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [clsRes, sessRes] = await Promise.all([
        api.get('/lecturer/classes'),
        api.get('/lecturer/sessions', { params: classFilter ? { classId: classFilter } : {} }),
      ]);
      const clsList = clsRes.data.data.items || [];
      setClasses(clsList);
      setSessions(sessRes.data.data.items || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [classFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setNowWindow = () => {
    const now = new Date();
    const start = new Date(now.getTime() - 5 * 60 * 1000);
    const end = new Date(now.getTime() + 90 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    setForm((prev) => ({
      ...prev,
      session_date: getTodayIsoDate(),
      start_time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
      end_time: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.class_id || !form.session_date || !form.start_time || !form.end_time) {
      const msg = 'Vui lòng chọn lớp học và nhập đầy đủ ngày học, giờ bắt đầu, giờ kết thúc.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const startDt = new Date(`${form.session_date}T${form.start_time}`);
    const endDt = new Date(`${form.session_date}T${form.end_time}`);
    if (endDt <= startDt) {
      const msg = 'Giờ kết thúc phải sau giờ bắt đầu.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setCreating(true);
    try {
      const res = await api.post('/lecturer/sessions', form);
      toast.success(res.data.message || 'Đã tạo buổi học thành công.');
      setForm((p) => ({ ...p, title: '', notes: '' }));
      await loadData();
    } catch (err) {
      const msg = getErrorMessage(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editItem) return;
    setEditError('');
    if (!editItem.session_date || !editItem.start_time || !editItem.end_time) {
      setEditError('Vui lòng nhập đầy đủ ngày học, giờ bắt đầu và giờ kết thúc.');
      return;
    }
    const startDt = new Date(`${editItem.session_date}T${editItem.start_time}`);
    const endDt = new Date(`${editItem.session_date}T${editItem.end_time}`);
    if (endDt <= startDt) {
      setEditError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    try {
      await api.put(`/lecturer/sessions/${editItem.id}`, editItem);
      toast.success('Cập nhật buổi học thành công.');
      setEditItem(null);
      await loadData();
    } catch (err) {
      const msg = getErrorMessage(err);
      setEditError(msg);
      toast.error(msg);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/lecturer/sessions/${deleteTarget.id}`);
      toast.success('Đã xóa buổi học.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'class_code',
      label: 'Lớp học phần & Mã buổi',
      sortable: true,
      render: (r) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {r.session_code && (
              <span className="rounded bg-brand-50 border border-brand-200 px-1.5 py-0.5 font-mono text-[11px] font-bold text-brand-700">
                {r.session_code}
              </span>
            )}
            <span className="font-bold text-slate-900">
              {r.class_code} — {r.subject_name}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {r.title || r.class_name} · {getSessionTypeLabel(r.session_type)}
          </div>
        </div>
      ),
    },
    {
      key: 'start_time',
      label: 'Thời gian',
      sortable: true,
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-800">{formatVnDate(r.start_time)}</div>
          <div className="text-slate-500">
            {formatVnTime(r.start_time)} – {formatVnTime(r.end_time)}
          </div>
        </div>
      ),
    },
    { key: 'room', label: 'Phòng', render: (r) => r.room || '--' },
    {
      key: 'runtimeStatus',
      label: 'Trạng thái',
      render: (r) => {
        const meta = SESSION_STATUS_META[r.runtimeStatus] || SESSION_STATUS_META.upcoming;
        return (
          <div>
            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
              {meta.label}
            </span>
            <div className="text-[11px] text-slate-500 mt-1">
              {r.attended_count}/{r.total_students} SV
            </div>
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'QR & Theo dõi',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link to={`/lecturer/sessions/${r.id}/qr`} className="btn-primary py-1.5 px-2.5 text-xs">
            <QrCode className="h-3.5 w-3.5" />
            Mở QR
          </Link>
          <Link to={`/lecturer/realtime?sessionId=${r.id}`} className="btn-secondary py-1.5 px-2.5 text-xs">
            <Radio className="h-3.5 w-3.5" />
            Realtime
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditError('');
              const pad = (n) => String(n).padStart(2, '0');
              const st = new Date(r.start_time);
              const en = new Date(r.end_time);
              setEditItem({
                id: r.id,
                title: r.title || '',
                session_date: `${st.getFullYear()}-${pad(st.getMonth() + 1)}-${pad(st.getDate())}`,
                start_time: `${pad(st.getHours())}:${pad(st.getMinutes())}`,
                end_time: `${pad(en.getHours())}:${pad(en.getMinutes())}`,
                room: r.room || '',
                session_type: r.session_type || 'theory',
                notes: r.notes || '',
                status: r.status,
              });
            }}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            title="Sửa buổi học"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(r)}
            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
            title="Xóa buổi học"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell
      title="Tạo buổi học & Mã QR điểm danh"
      subtitle="Thiết lập khung giờ điểm danh và chiếu mã QR động (tự đổi mỗi 45 giây) kèm mã buổi học 6 ký tự."
      breadcrumb={[{ label: 'Buổi học & Mã QR' }]}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleCreate} className="card p-5 sm:p-6 lg:col-span-4 space-y-3.5 h-fit">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">Buổi học mới</h2>
            </div>
            <button
              type="button"
              onClick={setNowWindow}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              title="Đặt khung giờ đang diễn ra ngay lúc này"
            >
              <Zap className="h-3.5 w-3.5" />
              Mở ngay
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Lớp học *</label>
            <select
              value={form.class_id}
              onChange={(e) => {
                setFormError('');
                const selected = classes.find((c) => String(c.id) === e.target.value);
                setForm({ ...form, class_id: e.target.value, room: selected?.room || form.room });
              }}
              className="input-field"
            >
              <option value="">-- Chọn lớp học --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.class_code} — {c.subject_name} ({c.student_count} SV)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên buổi / Chủ đề</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="VD: Buổi 5 - Kiến trúc REST API"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày học *</label>
            <input
              type="date"
              value={form.session_date}
              onChange={(e) => setForm({ ...form, session_date: e.target.value })}
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ bắt đầu *</label>
              <input
                type="time"
                value={form.start_time}
                onChange={(e) => {
                  setFormError('');
                  setForm({ ...form, start_time: e.target.value });
                }}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ kết thúc *</label>
              <input
                type="time"
                value={form.end_time}
                onChange={(e) => {
                  setFormError('');
                  setForm({ ...form, end_time: e.target.value });
                }}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng học</label>
              <input
                type="text"
                value={form.room}
                onChange={(e) => setForm({ ...form, room: e.target.value })}
                placeholder="A3.106"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hình thức</label>
              <select
                value={form.session_type}
                onChange={(e) => setForm({ ...form, session_type: e.target.value })}
                className="input-field"
              >
                <option value="theory">Lý thuyết</option>
                <option value="lab">Thực hành</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Không bắt buộc"
              className="input-field resize-none"
            />
          </div>

          <button type="submit" disabled={creating} className="btn-primary w-full">
            <QrCode className="h-4 w-4" />
            {creating ? 'Đang tạo...' : 'Tạo buổi học & mã QR'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Buổi học đã tạo ({sessions.length})</h2>
          <DataTable
            columns={columns}
            data={sessions}
            loading={loading}
            searchKeys={['class_code', 'subject_name', 'title', 'room', 'session_code']}
            searchPlaceholder="Tìm theo lớp, mã buổi, môn học, phòng..."
            emptyMessage="Chưa có buổi học nào được tạo"
            filterSlot={
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="input-field py-2 text-xs w-52"
              >
                <option value="">Tất cả lớp học</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.class_code} — {c.subject_name}
                  </option>
                ))}
              </select>
            }
          />
        </div>
      </div>

      {/* Edit Session Modal */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Chỉnh sửa buổi học</h3>
              <button type="button" onClick={() => setEditItem(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="mt-4 space-y-3">
              {editError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  {editError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chủ đề buổi học</label>
                <input
                  type="text"
                  value={editItem.title}
                  onChange={(e) => setEditItem({ ...editItem, title: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày học *</label>
                <input
                  type="date"
                  value={editItem.session_date}
                  onChange={(e) => setEditItem({ ...editItem, session_date: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ bắt đầu *</label>
                  <input
                    type="time"
                    value={editItem.start_time}
                    onChange={(e) => setEditItem({ ...editItem, start_time: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ kết thúc *</label>
                  <input
                    type="time"
                    value={editItem.end_time}
                    onChange={(e) => setEditItem({ ...editItem, end_time: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng học</label>
                  <input
                    type="text"
                    value={editItem.room}
                    onChange={(e) => setEditItem({ ...editItem, room: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={editItem.status}
                    onChange={(e) => setEditItem({ ...editItem, status: e.target.value })}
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
                <button type="button" onClick={() => setEditItem(null)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" className="btn-primary">
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa buổi học"
        message="Bạn có chắc muốn xóa buổi học này? Dữ liệu điểm danh liên quan của buổi cũng sẽ bị xóa."
        confirmLabel="Xóa buổi học"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}

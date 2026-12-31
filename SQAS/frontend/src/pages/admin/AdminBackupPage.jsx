import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  Download,
  HardDrive,
  History,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { downloadBlob, getErrorMessage } from '../../services/api';
import { formatVnDateTime } from '../../utils/formatters';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const BACKUP_TYPE_LABELS = {
  full: { label: 'Toàn phần (Full)', cls: 'bg-sky-50 border-sky-200 text-brand-700' },
  diff: { label: 'Vi sai (Diff)', cls: 'bg-purple-50 border-purple-200 text-purple-700' },
  attendance: { label: 'Chỉ điểm danh', cls: 'bg-amber-50 border-amber-200 text-amber-800' },
  manual: { label: 'Thủ công (SQL)', cls: 'bg-slate-100 border-slate-200 text-slate-700' },
};

const FREQ_LABELS = {
  daily: 'Hàng ngày',
  weekly: 'Hàng tuần',
  hourly: 'Mỗi giờ',
};

export default function AdminBackupPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [schedule, setSchedule] = useState({
    enabled: true,
    frequency: 'daily',
    runTime: '02:00',
    retentionDays: 30,
    notifyEmail: 'admin@sqas.edu.vn',
  });
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [backupType, setBackupType] = useState('full');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);
  const [backupError, setBackupError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState(schedule);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // 2-step OTP Restore Modal
  const [otpModal, setOtpModal] = useState({
    open: false,
    backup: null,
    step: 'confirm', // confirm | verify
    requesting: false,
    verifying: false,
    otpInput: '',
    otpPreview: '',
    email: '',
    error: '',
  });

  const loadBackups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/backups');
      setItems(res.data.data.items || []);
      if (res.data.data.schedule) {
        setSchedule(res.data.data.schedule);
        setScheduleForm(res.data.data.schedule);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const totalBytes = useMemo(() => items.reduce((sum, i) => sum + Number(i.file_size_bytes || 0), 0), [items]);
  const latestSuccess = useMemo(() => items.find((i) => i.status === 'success') || null, [items]);
  const filteredItems = useMemo(() => {
    return items.filter((i) => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (typeFilter !== 'all' && i.backup_type !== typeFilter) return false;
      return true;
    });
  }, [items, statusFilter, typeFilter]);

  const handleCreateBackup = async (overrideType) => {
    const selectedType = typeof overrideType === 'string' ? overrideType : backupType;
    setCreating(true);
    setBackupError('');
    try {
      const res = await api.post('/admin/backups', {
        backupType: selectedType,
        ...(simulateFailure ? { simulateFailure: true } : {}),
      });
      toast.success('Đã tạo bản sao lưu cơ sở dữ liệu thành công.');
      setLastCreated(res.data.data);
      await loadBackups();
    } catch (err) {
      const msg = getErrorMessage(err, 'Sao lưu dữ liệu thất bại.');
      setBackupError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      const res = await api.post('/admin/backups/schedule', scheduleForm);
      setSchedule(res.data.data.schedule);
      toast.success(res.data.message);
      setScheduleModalOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingSchedule(false);
    }
  };

  const openRestoreOtpModal = (backup) => {
    setOtpModal({
      open: true,
      backup,
      step: 'confirm',
      requesting: false,
      verifying: false,
      otpInput: '',
      otpPreview: '',
      email: '',
      error: '',
    });
  };

  const handleRequestRestoreOtp = async () => {
    if (!otpModal.backup) return;
    setOtpModal((prev) => ({ ...prev, requesting: true, error: '' }));
    try {
      const res = await api.post(`/admin/backups/${otpModal.backup.id}/request-otp`);
      const d = res.data.data || {};
      toast.info(res.data.message);
      setOtpModal((prev) => ({
        ...prev,
        requesting: false,
        step: 'verify',
        otpPreview: d.otpPreview || '',
        email: d.email || '',
      }));
    } catch (err) {
      setOtpModal((prev) => ({
        ...prev,
        requesting: false,
        error: getErrorMessage(err),
      }));
    }
  };

  const handleConfirmRestore = async (e) => {
    e.preventDefault();
    if (!otpModal.backup) return;
    if (!otpModal.otpInput.trim()) {
      setOtpModal((prev) => ({ ...prev, error: 'Vui lòng nhập mã OTP 6 chữ số.' }));
      return;
    }
    setOtpModal((prev) => ({ ...prev, verifying: true, error: '' }));
    try {
      const res = await api.post(`/admin/backups/${otpModal.backup.id}/restore`, {
        otp: otpModal.otpInput.trim(),
      });
      toast.success(res.data.message);
      setOtpModal((prev) => ({ ...prev, open: false, verifying: false }));
    } catch (err) {
      const msg = getErrorMessage(err);
      setOtpModal((prev) => ({ ...prev, verifying: false, error: msg }));
      toast.error(msg);
    }
  };

  const columns = [
    {
      key: 'file_name',
      label: 'Tên bản sao lưu',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-bold text-slate-900">{r.file_name}</div>
          <div className="text-[11px] text-slate-400 break-all">{r.file_path}</div>
        </div>
      ),
    },
    {
      key: 'backup_type',
      label: 'Loại bản lưu',
      render: (r) => {
        const meta = BACKUP_TYPE_LABELS[r.backup_type] || BACKUP_TYPE_LABELS.manual;
        return (
          <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.cls}`}>
            {meta.label}
          </span>
        );
      },
    },
    { key: 'file_size_bytes', label: 'Dung lượng', render: (r) => formatBytes(r.file_size_bytes) },
    { key: 'created_at', label: 'Thời điểm tạo', sortable: true, render: (r) => formatVnDateTime(r.created_at) },
    { key: 'created_by_name', label: 'Người thực hiện', render: (r) => r.created_by_name || 'Hệ thống tự động' },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (r) => (
        <span
          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            r.status === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {r.status === 'success' ? 'Thành công' : 'Thất bại'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (r) =>
        r.status === 'success' ? (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => downloadBlob(`/admin/backups/${r.id}/download`, r.file_name)}
              className="btn-secondary py-1.5 px-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Tải về
            </button>
            <button
              type="button"
              onClick={() => openRestoreOtpModal(r)}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Khôi phục
            </button>
          </div>
        ) : (
          <span className="text-xs text-rose-600">{r.error_message || '--'}</span>
        ),
    },
  ];

  return (
    <AppShell
      title="Sao lưu & Phục hồi dữ liệu"
      subtitle="Quản lý sao lưu cơ sở dữ liệu điểm danh, hồ sơ sinh viên và khôi phục dữ liệu hệ thống SQAS."
      breadcrumb={[{ label: 'Quản trị hệ thống' }, { label: 'Sao lưu & Phục hồi' }]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setScheduleForm(schedule);
              setScheduleModalOpen(true);
            }}
            className="btn-secondary text-xs"
          >
            <CalendarClock className="h-4 w-4" />
            Lên lịch tự động
          </button>
          <select
            value={backupType}
            onChange={(e) => setBackupType(e.target.value)}
            aria-label="Chọn loại sao lưu"
            className="input-field py-2 text-xs w-40"
          >
            <option value="full">Loại: Toàn phần (Full)</option>
            <option value="diff">Loại: Vi sai (Diff)</option>
            <option value="attendance">Loại: Chỉ điểm danh</option>
            <option value="manual">Loại: Thủ công (SQL)</option>
          </select>
          <label
            title="Bật để giả lập lỗi kết nối CSDL / hết dung lượng lưu trữ (kiểm thử TC_44)"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition ${
              simulateFailure
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            <span>Giả lập sự cố</span>
          </label>
          <button type="button" onClick={() => handleCreateBackup()} disabled={creating} className="btn-primary">
            <DatabaseBackup className="h-4 w-4" />
            {creating ? 'Đang sao lưu...' : 'Tạo bản sao lưu ngay'}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {backupError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-sm text-rose-900">
                <div className="font-bold">Sao lưu dữ liệu thất bại</div>
                <div className="mt-0.5 text-xs">{backupError}</div>
              </div>
            </div>
            <button type="button" onClick={() => setBackupError('')} className="text-rose-500 hover:text-rose-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {lastCreated && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-sm text-emerald-900">
              <div className="font-bold">Sao lưu dữ liệu hoàn tất!</div>
              <div className="mt-1 text-xs">
                Tệp <strong>{lastCreated.fileName}</strong> ({formatBytes(lastCreated.fileSizeBytes)}) đã được lưu tại:
                <code className="ml-1.5 rounded bg-white/80 px-2 py-0.5 font-mono text-[11px]">
                  {lastCreated.filePath}
                </code>
              </div>
            </div>
          </div>
        )}

        {/* 4 Overview Cards (SQAS-IF-014) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Dung lượng lưu trữ</span>
              <HardDrive className="h-4.5 w-4.5 text-brand-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{formatBytes(totalBytes)}</div>
            <div className="mt-1 text-xs text-slate-500">Tổng dung lượng các tệp SQL</div>
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Bản sao lưu gần nhất</span>
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
            </div>
            <div className="mt-2 text-base font-extrabold text-emerald-700">
              {latestSuccess ? formatVnDateTime(latestSuccess.created_at) : 'Chưa có'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {latestSuccess ? 'Hoàn tất thành công' : 'Nhấn Tạo bản sao lưu ngay'}
            </div>
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Điểm phục hồi an toàn</span>
              <DatabaseBackup className="h-4.5 w-4.5 text-indigo-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              {items.filter((i) => i.status === 'success').length} <span className="text-xs font-medium text-slate-500">bản ghi</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">Định dạng SQL chuẩn MySQL</div>
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Lịch sao lưu tự động</span>
              <CalendarClock className="h-4.5 w-4.5 text-amber-600" />
            </div>
            <div className="mt-2 text-lg font-extrabold text-slate-900">
              {schedule.enabled ? `${FREQ_LABELS[schedule.frequency] || 'Hàng ngày'} (${schedule.runTime})` : 'Đang tạm tắt'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Lưu giữ {schedule.retentionDays} ngày · Nhấn để{' '}
              <button
                type="button"
                onClick={() => {
                  setScheduleForm(schedule);
                  setScheduleModalOpen(true);
                }}
                className="font-bold text-brand-600 hover:underline"
              >
                cấu hình
              </button>
            </div>
          </div>
        </div>

        {/* 3 Quick Action Cards */}
        <div>
          <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Tác vụ truy cập nhanh
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <button
              type="button"
              onClick={handleCreateBackup}
              disabled={creating}
              className="card p-4 text-left hover:border-brand-300 hover:shadow-elevated transition flex items-start gap-3.5"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                <DatabaseBackup className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Tạo bản sao lưu thủ công</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Sao lưu ngay toàn bộ CSDL lớp học, buổi học, điểm danh và người dùng.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setScheduleForm(schedule);
                setScheduleModalOpen(true);
              }}
              className="card p-4 text-left hover:border-indigo-300 hover:shadow-elevated transition flex items-start gap-3.5"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <SlidersHorizontal className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Cấu hình lịch tự động</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Thiết lập chu kỳ định kỳ, thời gian lưu giữ (retention) và email thông báo quản trị.
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={!latestSuccess}
              onClick={() => latestSuccess && openRestoreOtpModal(latestSuccess)}
              className="card p-4 text-left hover:border-amber-300 hover:shadow-elevated transition flex items-start gap-3.5 disabled:opacity-50"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <RotateCcw className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Khôi phục dữ liệu (Restore)</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Phục hồi hệ thống về trạng thái từ bản lưu dự phòng gần nhất hoặc tùy chọn bên dưới.
                </div>
              </div>
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredItems}
          loading={loading}
          searchKeys={['file_name', 'file_path', 'created_by_name']}
          searchPlaceholder="Tìm tên tệp bản lưu..."
          emptyMessage="Chưa có bản sao lưu nào"
          pageSizeOptions={[5, 10, 20]}
          defaultPageSize={5}
          filterSlot={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="input-field py-2 text-xs w-40"
              >
                <option value="all">Tất cả loại sao lưu</option>
                <option value="full">Toàn phần (Full)</option>
                <option value="diff">Vi sai (Diff)</option>
                <option value="attendance">Chỉ điểm danh</option>
                <option value="manual">Thủ công (SQL)</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field py-2 text-xs w-36"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="success">Thành công</option>
                <option value="failed">Thất bại</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    '/admin/backups/audit-logs/export',
                    `SQAS_BackupAuditLog_${new Date().toISOString().slice(0, 10)}.csv`
                  )
                }
                className="btn-secondary py-2 px-3 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Tải log kiểm toán
              </button>
              <Link to="/admin/audit-logs" className="btn-secondary py-2 px-3 text-xs">
                <History className="h-3.5 w-3.5" />
                Nhật ký
              </Link>
            </div>
          }
        />

        <div className="card p-4 flex items-start gap-3 bg-sky-50/50 border-sky-100 text-xs text-slate-600">
          <ShieldCheck className="h-5 w-5 text-brand-600 shrink-0 mt-0.5" />
          <div>
            <strong className="text-slate-900">Lưu ý bảo mật:</strong> Các bản sao lưu chứa dữ liệu cá nhân sinh viên
            và lịch sử điểm danh. Mọi hành động tạo, tải về hoặc khôi phục đều được ghi vết vào{' '}
            <Link to="/admin/audit-logs" className="font-semibold text-brand-700 hover:underline">
              Nhật ký hệ thống (Audit Log)
            </Link>
            .
          </div>
        </div>
      </div>

      {/* Auto-schedule modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Cấu hình lịch sao lưu tự động</h3>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSchedule} className="mt-4 space-y-3.5 text-xs">
              <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 cursor-pointer">
                <span className="font-bold text-slate-800">Kích hoạt sao lưu định kỳ tự động</span>
                <input
                  type="checkbox"
                  checked={Boolean(scheduleForm.enabled)}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, enabled: e.target.checked })}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chu kỳ thực hiện</label>
                  <select
                    value={scheduleForm.frequency}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, frequency: e.target.value })}
                    className="input-field py-2 text-xs"
                  >
                    <option value="daily">Hàng ngày</option>
                    <option value="weekly">Hàng tuần</option>
                    <option value="hourly">Mỗi giờ</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Giờ chạy (24h)</label>
                  <input
                    type="time"
                    value={scheduleForm.runTime}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, runTime: e.target.value })}
                    className="input-field py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lưu giữ (ngày)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={scheduleForm.retentionDays}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, retentionDays: Number(e.target.value) })}
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email nhận thông báo</label>
                  <input
                    type="email"
                    value={scheduleForm.notifyEmail || ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, notifyEmail: e.target.value })}
                    placeholder="admin@sqas.edu.vn"
                    className="input-field py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setScheduleModalOpen(false)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" disabled={savingSchedule} className="btn-primary">
                  {savingSchedule ? 'Đang lưu...' : 'Lưu cấu hình'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2-step OTP Restore Modal (SQAS-IF-014) */}
      {otpModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900">Khôi phục cơ sở dữ liệu (OTP)</h3>
              </div>
              <button
                type="button"
                onClick={() => setOtpModal((prev) => ({ ...prev, open: false }))}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {otpModal.error && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
              >
                {otpModal.error}
              </div>
            )}

            {otpModal.step === 'confirm' ? (
              <div className="mt-4 space-y-4 text-xs text-slate-700">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <strong>Cảnh báo an toàn:</strong> Khôi phục từ bản <strong>{otpModal.backup?.file_name}</strong> sẽ ghi đè dữ liệu hiện tại. Yêu cầu xác thực OTP quản trị viên trước khi thực thi.
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpModal((prev) => ({ ...prev, open: false }))}
                    className="btn-secondary"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={otpModal.requesting}
                    onClick={handleRequestRestoreOtp}
                    className="btn-primary"
                  >
                    {otpModal.requesting ? 'Đang tạo OTP...' : 'Nhận mã OTP xác thực'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmRestore} className="mt-4 space-y-3.5 text-xs">
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-sky-900 space-y-1">
                  <div>
                    Mã OTP 6 chữ số đã được gửi tới hộp thông báo hệ thống ({otpModal.email || 'Quản trị viên'}).
                  </div>
                  {otpModal.otpPreview && (
                    <div className="font-mono font-extrabold text-brand-700">
                      Mã OTP xác thực (hộp thông báo): {otpModal.otpPreview}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nhập mã OTP 6 chữ số *</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={otpModal.otpInput}
                    onChange={(e) => setOtpModal((prev) => ({ ...prev, otpInput: e.target.value, error: '' }))}
                    placeholder="Nhập 6 chữ số OTP..."
                    className="input-field font-mono text-center text-base tracking-widest"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOtpModal((prev) => ({ ...prev, open: false }))}
                    className="btn-secondary"
                  >
                    Hủy
                  </button>
                  <button type="submit" disabled={otpModal.verifying} className="btn-danger">
                    <RotateCcw className="h-4 w-4" />
                    {otpModal.verifying ? 'Đang khôi phục...' : 'Xác thực & Khôi phục'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

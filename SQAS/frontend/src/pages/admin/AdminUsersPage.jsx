import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import api, { downloadBlob, getErrorMessage } from '../../services/api';
import { getRoleLabel } from '../../utils/formatters';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const ROLE_AVATAR_BG = {
  lecturer: 'bg-sky-100 text-brand-700',
  student: 'bg-emerald-100 text-emerald-700',
  admin: 'bg-violet-100 text-violet-700',
};

const INITIAL_CREATE_FORM = {
  full_name: '',
  user_code: '',
  phone: '',
  username: '',
  email: '',
  role: 'lecturer',
  department: '',
  password: '',
  activateNow: true,
};

export default function AdminUsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [counts, setCounts] = useState({ all: 0, admin: 0, lecturer: 0, student: 0 });
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Inline create form (left panel - SQAS-IF-012)
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [showCreatePwd, setShowCreatePwd] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [importing, setImporting] = useState(false);

  const [deleteDialog, setDeleteDialog] = useState({ open: false, user: null, message: '', forceConfirm: false });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users', {
        params: {
          ...(roleFilter !== 'all' ? { role: roleFilter } : {}),
          ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
          ...(deptFilter !== 'all' ? { department: deptFilter } : {}),
        },
      });
      setUsers(res.data.data.items || []);
      setCounts(res.data.data.counts || { all: 0, admin: 0, lecturer: 0, student: 0 });
      setDepartments(res.data.data.departments || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, deptFilter, toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (r) =>
        r.full_name?.toLowerCase().includes(q) ||
        r.user_code?.toLowerCase().includes(q) ||
        r.username?.toLowerCase().includes(q) ||
        r.email?.toLowerCase().includes(q) ||
        r.department?.toLowerCase().includes(q)
    );
  }, [users, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreateSuccess('');

    if (!createForm.full_name.trim() || !createForm.user_code.trim() || !createForm.email.trim()) {
      const msg = 'Vui lòng nhập đầy đủ các trường bắt buộc (*): họ tên, mã số và email.';
      setCreateError(msg);
      toast.error(msg);
      return;
    }

    setCreating(true);
    try {
      const res = await api.post('/admin/users', {
        user_code: createForm.user_code.trim(),
        username: createForm.username.trim() || undefined,
        password: createForm.password || undefined,
        full_name: createForm.full_name.trim(),
        email: createForm.email.trim(),
        phone: createForm.phone.trim(),
        department: createForm.department.trim(),
        role: createForm.role,
        status: createForm.activateNow ? 'active' : 'locked',
      });
      const createdData = res.data?.data || {};
      const successMsg = createdData.temporaryPassword
        ? `Đã tạo tài khoản (${createdData.username}) · Mật khẩu tạm: ${createdData.temporaryPassword}`
        : `Đã tạo tài khoản (${createdData.username || createForm.username.trim()}) và cấp quyền thành công.`;
      setCreateSuccess(successMsg);
      toast.success(successMsg);
      setCreateForm(INITIAL_CREATE_FORM);
      await loadUsers();
    } catch (err) {
      const msg = getErrorMessage(err);
      setCreateError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (u) => {
    setEditTarget(u);
    setEditError('');
    setEditForm({
      user_code: u.user_code,
      username: u.username,
      password: '',
      full_name: u.full_name,
      email: u.email,
      phone: u.phone || '',
      department: u.department || '',
      role: u.role,
      status: u.status,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget || !editForm) return;
    setEditError('');
    if (!editForm.user_code.trim() || !editForm.full_name.trim() || !editForm.email.trim()) {
      const msg = 'Vui lòng nhập đầy đủ mã số, họ tên và email (*).';
      setEditError(msg);
      return;
    }
    setSavingEdit(true);
    try {
      await api.put(`/admin/users/${editTarget.id}`, {
        ...editForm,
        new_password: editForm.password || undefined,
      });
      toast.success('Cập nhật người dùng thành công.');
      setEditTarget(null);
      await loadUsers();
    } catch (err) {
      const msg = getErrorMessage(err);
      setEditError(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleLock = async (userItem) => {
    const nextStatus = userItem.status === 'active' ? 'locked' : 'active';
    try {
      await api.put(`/admin/users/${userItem.id}`, {
        user_code: userItem.user_code,
        full_name: userItem.full_name,
        email: userItem.email,
        phone: userItem.phone || '',
        department: userItem.department || '',
        role: userItem.role,
        status: nextStatus,
      });
      toast.success(
        nextStatus === 'locked'
          ? `Đã tạm khóa tài khoản ${userItem.username}.`
          : `Đã mở khóa tài khoản ${userItem.username}.`
      );
      await loadUsers();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRoleChange = async (userItem, newRole) => {
    try {
      const res = await api.patch(`/admin/users/${userItem.id}/role`, { role: newRole });
      toast.success(res.data.message);
      await loadUsers();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const requestDelete = (u) => {
    setDeleteDialog({
      open: true,
      user: u,
      forceConfirm: false,
      message: `Bạn có chắc muốn xóa tài khoản ${u.full_name} (${u.user_code})?`,
    });
  };

  const confirmDelete = async () => {
    const target = deleteDialog.user;
    if (!target) return;
    try {
      await api.delete(`/admin/users/${target.id}`, {
        params: deleteDialog.forceConfirm ? { confirm: 'true' } : {},
      });
      toast.success('Đã xóa tài khoản người dùng.');
      setDeleteDialog({ open: false, user: null, message: '', forceConfirm: false });
      await loadUsers();
    } catch (err) {
      const data = err?.response?.data;
      if (data?.requiresConfirmation) {
        setDeleteDialog({
          open: true,
          user: target,
          forceConfirm: true,
          message: data.message,
        });
      } else {
        toast.error(getErrorMessage(err));
        setDeleteDialog({ open: false, user: null, message: '', forceConfirm: false });
      }
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/admin/users/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data.message);
      await loadUsers();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleExportExcel = () => {
    if (!filteredUsers.length) {
      toast.warning('Chưa có dữ liệu người dùng để xuất.');
      return;
    }
    const rows = filteredUsers.map((u, idx) => ({
      STT: idx + 1,
      'Mã số': u.user_code,
      'Tên đăng nhập': u.username,
      'Họ và tên': u.full_name,
      Email: u.email,
      'Số điện thoại': u.phone || '--',
      'Đơn vị / Lớp SH': u.department || '--',
      'Vai trò': getRoleLabel(u.role),
      'Trạng thái': u.status === 'active' ? 'Đang hoạt động' : 'Tạm khóa',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'NguoiDung');
    XLSX.writeFile(wb, `SQAS_DanhSachNguoiDung_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Đã xuất danh sách người dùng.');
  };

  return (
    <AppShell
      title="Quản lý người dùng & Phân quyền"
      subtitle="Quản lý danh sách tài khoản giảng viên, sinh viên, cán bộ quản lý và thiết lập phân quyền truy cập hệ thống."
      breadcrumb={[{ label: 'Quản lý người dùng & phân quyền' }]}
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBlob('/admin/users/import-template', 'SQAS_Mau_Import_Nguoi_Dung.xlsx')}
            className="btn-secondary text-xs"
          >
            <Download className="h-4 w-4" />
            Tải mẫu Excel
          </button>
          <label className="btn-secondary cursor-pointer text-xs">
            <Upload className="h-4 w-4" />
            {importing ? 'Đang import...' : 'Import Excel'}
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
          </label>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Inline Form Thêm người dùng mới (SQAS-IF-012) */}
        <form onSubmit={handleCreateSubmit} className="card p-5 sm:p-6 lg:col-span-4 space-y-3.5 h-fit">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
              <UserPlus className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Thêm người dùng mới</h2>
              <p className="text-[11px] text-slate-500">Cấp tài khoản và phân quyền truy cập</p>
            </div>
          </div>

          {createError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{createError}</span>
            </div>
          )}

          {createSuccess && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800"
            >
              {createSuccess}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên *</label>
            <input
              type="text"
              value={createForm.full_name}
              onChange={(e) => {
                setCreateError('');
                setCreateForm({ ...createForm, full_name: e.target.value });
              }}
              placeholder="VD: Nguyễn Văn An"
              className="input-field py-2.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mã số (MSSV/MSGV) *</label>
              <input
                type="text"
                value={createForm.user_code}
                onChange={(e) => {
                  setCreateError('');
                  setCreateForm({ ...createForm, user_code: e.target.value });
                }}
                placeholder="GV10499 / 2202..."
                className="input-field py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
              <input
                type="text"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                placeholder="09xx xxx xxx"
                className="input-field py-2.5 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đăng nhập (tùy chọn)</label>
              <input
                type="text"
                value={createForm.username}
                onChange={(e) => {
                  setCreateError('');
                  setCreateForm({ ...createForm, username: e.target.value });
                }}
                placeholder="Mặc định theo mã số"
                className="input-field py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu tạm (tùy chọn)</label>
              <div className="relative">
                <input
                  type={showCreatePwd ? 'text' : 'password'}
                  value={createForm.password}
                  onChange={(e) => {
                    setCreateError('');
                    setCreateForm({ ...createForm, password: e.target.value });
                  }}
                  placeholder="Tự sinh nếu để trống"
                  className="input-field py-2.5 pr-8 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showCreatePwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email học viện / trường *</label>
            <input
              type="email"
              value={createForm.email}
              onChange={(e) => {
                setCreateError('');
                setCreateForm({ ...createForm, email: e.target.value });
              }}
              placeholder="tentaikhoan@qnu.edu.vn"
              className="input-field py-2.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Vai trò &amp; Phân quyền *</label>
            <select
              value={createForm.role}
              onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
              className="input-field py-2.5 text-xs"
            >
              <option value="lecturer">Giảng viên bộ môn (Tạo QR, điểm danh, duyệt đơn)</option>
              <option value="student">Sinh viên (Xem TKB, quét QR, gửi đơn phép)</option>
              <option value="admin">Quản trị viên (Quản lý người dùng, đào tạo, sao lưu)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Khoa / Đơn vị trực thuộc</label>
            <input
              type="text"
              list="sqas-dept-options"
              value={createForm.department}
              onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
              placeholder="VD: Khoa CNTT - Bộ môn Công nghệ phần mềm"
              className="input-field py-2.5 text-xs"
            />
            <datalist id="sqas-dept-options">
              <option value="Bộ môn Công nghệ Phần mềm" />
              <option value="Bộ môn Hệ thống Thông tin" />
              <option value="Bộ môn Mạng & An toàn thông tin" />
              <option value="CNTT K46A" />
              <option value="CNTT K46B" />
              <option value="Khoa Công nghệ Thông tin" />
            </datalist>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={createForm.activateNow}
              onChange={(e) => setCreateForm({ ...createForm, activateNow: e.target.checked })}
              className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>Kích hoạt tài khoản ngay để người dùng có thể đăng nhập hệ thống</span>
          </label>

          <button type="submit" disabled={creating} className="btn-primary w-full py-3">
            <Plus className="h-4 w-4" />
            {creating ? 'Đang tạo tài khoản...' : 'Thêm người dùng & Cấp quyền'}
          </button>
        </form>

        {/* Right Column: Danh sách người dùng (SQAS-IF-012) */}
        <div className="card overflow-hidden lg:col-span-8 flex flex-col">
          {/* Header + Role Tabs */}
          <div className="border-b border-slate-100 p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-extrabold text-slate-900">Danh sách người dùng</h2>
                <span className="rounded-full bg-sky-50 border border-sky-200 px-3 py-0.5 text-xs font-bold text-brand-700">
                  {counts.all} tài khoản
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
                {[
                  { key: 'all', label: `Tất cả (${counts.all})` },
                  { key: 'lecturer', label: `Giảng viên (${counts.lecturer})` },
                  { key: 'student', label: `Sinh viên (${counts.student})` },
                  { key: 'admin', label: `Admin (${counts.admin})` },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setRoleFilter(t.key);
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      roleFilter === t.key
                        ? 'bg-white text-brand-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tìm theo tên, MSSV, MSGV, email..."
                  className="input-field pl-9 py-2 text-xs"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setPage(1);
                }}
                className="input-field py-2 text-xs w-44"
              >
                <option value="all">Tất cả đơn vị / Bộ môn</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="input-field py-2 text-xs w-36"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Đang hoạt động</option>
                <option value="locked">Tạm khóa</option>
              </select>

              <button type="button" onClick={handleExportExcel} className="btn-secondary py-2 px-3 text-xs">
                <Download className="h-3.5 w-3.5" />
                Xuất Excel
              </button>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Đang tải danh sách người dùng...</div>
          ) : paginatedUsers.length === 0 ? (
            <div className="py-16 text-center text-sm font-semibold text-slate-500">Chưa có dữ liệu người dùng</div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Người dùng</th>
                    <th className="px-4 py-3">Email &amp; Đơn vị</th>
                    <th className="px-4 py-3">Vai trò</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedUsers.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              ROLE_AVATAR_BG[r.role] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {getInitials(r.full_name)}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 leading-snug">{r.full_name}</div>
                            <div className="text-[11.5px] text-slate-500">
                              {r.user_code} · @{r.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-medium text-slate-800">{r.email}</div>
                        <div className="text-slate-400 mt-0.5">{r.department || '--'}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Phân quyền cho ${r.full_name}`}
                          value={r.role}
                          onChange={(e) => handleRoleChange(r, e.target.value)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                            r.role === 'admin'
                              ? 'border-violet-200 bg-violet-50 text-violet-700'
                              : r.role === 'lecturer'
                              ? 'border-sky-200 bg-sky-50 text-brand-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <option value="student">Sinh viên</option>
                          <option value="lecturer">Giảng viên</option>
                          <option value="admin">Quản trị viên</option>
                        </select>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            r.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              r.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {r.status === 'active' ? 'Đang hoạt động' : 'Tạm khóa'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Sửa người dùng"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLock(r)}
                            className={`rounded-lg border p-1.5 transition ${
                              r.status === 'active'
                                ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                            title={r.status === 'active' ? 'Tạm khóa tài khoản' : 'Mở khóa tài khoản'}
                          >
                            {r.status === 'active' ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(r)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Xóa người dùng"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {!loading && filteredUsers.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span>Hiển thị</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold"
                >
                  {[5, 10, 20].map((n) => (
                    <option key={n} value={n}>
                      {n} hàng
                    </option>
                  ))}
                </select>
                <span>
                  trong tổng số <strong>{filteredUsers.length}</strong> bản ghi
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-semibold">
                  Trang {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit User Modal */}
      {editTarget && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-elevated border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Chỉnh sửa tài khoản ({getRoleLabel(editTarget.role)})
              </h3>
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã số (MSSV/MSGV) *</label>
                  <input
                    type="text"
                    value={editForm.user_code}
                    onChange={(e) => setEditForm({ ...editForm, user_code: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đăng nhập</label>
                  <input type="text" disabled value={editForm.username} className="input-field bg-slate-100" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  value={editForm.full_name}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                  className="input-field"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vai trò *</label>
                  <select
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    className="input-field"
                  >
                    <option value="student">Sinh viên</option>
                    <option value="lecturer">Giảng viên</option>
                    <option value="admin">Quản trị viên</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="input-field"
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="locked">Tạm khóa</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị / Lớp SH</label>
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đặt mật khẩu mới (để trống nếu giữ nguyên)
                </label>
                <input
                  type="password"
                  value={editForm.password}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  className="input-field"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditTarget(null)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" disabled={savingEdit} className="btn-primary">
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteDialog.open}
        title={deleteDialog.forceConfirm ? 'Cảnh báo: Tài khoản có dữ liệu liên quan' : 'Xóa tài khoản người dùng'}
        message={deleteDialog.message}
        confirmLabel={deleteDialog.forceConfirm ? 'Xác nhận xóa tất cả' : 'Xóa tài khoản'}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteDialog({ open: false, user: null, message: '', forceConfirm: false })}
      />
    </AppShell>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  BookOpen,
  CalendarRange,
  Download,
  Edit3,
  Eye,
  GraduationCap,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { formatVnDate } from '../../utils/formatters';

export default function AdminCatalogPage() {
  const toast = useToast();
  const [tab, setTab] = useState('subjects'); // subjects | classes | semesters
  const [data, setData] = useState({ subjects: [], classes: [], semesters: [], lecturers: [] });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  const [modal, setModal] = useState({ open: false, type: 'subjects', editing: null });
  const [form, setForm] = useState({});
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deptFilter, setDeptFilter] = useState('');
  const [creditFilter, setCreditFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [subjectDetail, setSubjectDetail] = useState(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/catalog');
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setSelectedIds([]);
    setCatalogError('');
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openCreateModal = (type) => {
    setModalError('');
    setModal({ open: true, type, editing: null });
    if (type === 'subjects') {
      setForm({ subject_code: '', name: '', credits: 3, department: 'Khoa Công nghệ Thông tin', status: 'active' });
    } else if (type === 'semesters') {
      setForm({ semester_code: '', name: '', academic_year: '2026-2027', start_date: '', end_date: '', is_current: false });
    } else {
      setForm({
        class_code: '',
        name: '',
        subject_id: data.subjects[0]?.id || '',
        semester_id: data.semesters[0]?.id || '',
        lecturer_id: data.lecturers[0]?.id || '',
        room: '',
        schedule_note: '',
        status: 'active',
      });
    }
  };

  const openEditModal = (type, item) => {
    setModalError('');
    setModal({ open: true, type, editing: item });
    if (type === 'semesters') {
      setForm({
        ...item,
        start_date: item.start_date ? String(item.start_date).slice(0, 10) : '',
        end_date: item.end_date ? String(item.end_date).slice(0, 10) : '',
        is_current: Boolean(item.is_current),
      });
    } else {
      setForm({ ...item });
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');
    const { type, editing } = modal;

    if (type === 'subjects') {
      if (!String(form.subject_code || '').trim() || !String(form.name || '').trim()) {
        setModalError('Vui lòng nhập đầy đủ mã môn học và tên môn học.');
        return;
      }
    } else if (type === 'semesters') {
      if (
        !String(form.semester_code || '').trim() ||
        !String(form.name || '').trim() ||
        !String(form.academic_year || '').trim() ||
        !form.start_date ||
        !form.end_date
      ) {
        setModalError('Vui lòng nhập đầy đủ thông tin học kỳ.');
        return;
      }
      if (new Date(form.end_date) <= new Date(form.start_date)) {
        setModalError('Ngày kết thúc học kỳ phải sau ngày bắt đầu.');
        return;
      }
    } else if (type === 'classes') {
      if (
        !String(form.class_code || '').trim() ||
        !String(form.name || '').trim() ||
        !form.subject_id ||
        !form.semester_id ||
        !form.lecturer_id
      ) {
        setModalError('Vui lòng điền đầy đủ mã lớp, tên lớp, môn học, học kỳ và giảng viên.');
        return;
      }
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/admin/${type}/${editing.id}`, form);
        toast.success('Cập nhật thành công.');
      } else {
        await api.post(`/admin/${type}`, form);
        toast.success('Thêm mới thành công.');
      }
      setModal({ open: false, type, editing: null });
      await loadCatalog();
    } catch (err) {
      const msg = getErrorMessage(err);
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const requestBulkDelete = () => {
    if (!selectedIds.length) return;
    setCatalogError('');
    const list = data[tab] || [];
    const items = list.filter((i) => selectedIds.includes(i.id));
    setDeleteTarget({
      type: tab,
      items,
      label: items.map((i) => i.subject_code || i.class_code || i.semester_code).join(', '),
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setCatalogError('');
    try {
      for (const item of deleteTarget.items) {
        await api.delete(`/admin/${deleteTarget.type}/${item.id}`);
      }
      toast.success('Đã xóa thành công.');
      setDeleteTarget(null);
      setSelectedIds([]);
      await loadCatalog();
    } catch (err) {
      const msg = getErrorMessage(err);
      setCatalogError(msg);
      toast.error(msg);
      setDeleteTarget(null);
    }
  };

  const handleImportCsv = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingCsv(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/admin/subjects/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data.message);
      await loadCatalog();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setImportingCsv(false);
      e.target.value = '';
    }
  };

  const handleExportExcel = () => {
    const list = data[tab] || [];
    if (!list.length) {
      toast.warning('Chưa có dữ liệu để xuất.');
      return;
    }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(list);
    XLSX.utils.book_append_sheet(wb, ws, tab);
    XLSX.writeFile(wb, `SQAS_DanhMuc_${tab}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Đã xuất danh mục ra file Excel.');
  };

  const currentSem = data.semesters.find((s) => s.is_current) || data.semesters[0];
  const totalEnrolledStudents = data.classes.reduce((acc, c) => acc + Number(c.student_count || 0), 0);

  const uniqueDepts = useMemo(
    () => Array.from(new Set((data.subjects || []).map((s) => s.department).filter(Boolean))),
    [data.subjects]
  );
  const uniqueCredits = useMemo(
    () => Array.from(new Set((data.subjects || []).map((s) => Number(s.credits)).filter(Boolean))).sort((a, b) => a - b),
    [data.subjects]
  );
  const filteredSubjects = useMemo(() => {
    return (data.subjects || []).filter((s) => {
      if (deptFilter && s.department !== deptFilter) return false;
      if (creditFilter && String(s.credits) !== String(creditFilter)) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      return true;
    });
  }, [data.subjects, deptFilter, creditFilter, statusFilter]);

  const checkboxCol = {
    key: 'select',
    label: 'Chọn',
    render: (r) => (
      <input
        type="checkbox"
        aria-label={`Chọn ${r.subject_code || r.class_code || r.semester_code}`}
        checked={selectedIds.includes(r.id)}
        onChange={() => toggleSelect(r.id)}
        className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
      />
    ),
  };

  const subjectCols = [
    checkboxCol,
    { key: 'subject_code', label: 'Mã môn học', sortable: true, render: (r) => <span className="font-bold text-brand-700">{r.subject_code}</span> },
    { key: 'name', label: 'Tên môn học', sortable: true },
    { key: 'department', label: 'Bộ môn phụ trách' },
    { key: 'credits', label: 'Số TC', sortable: true },
    {
      key: 'class_count',
      label: 'Số lớp mở',
      sortable: true,
      render: (r) => (
        <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-bold text-brand-700">{r.class_count} lớp</span>
      ),
    },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (r) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            r.status === 'active'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}
        >
          {r.status === 'active' ? 'Đang giảng dạy' : 'Ngừng'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (r) => (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSubjectDetail(r)}
            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
            title="Xem chi tiết môn học"
          >
            <Eye className="h-4 w-4 text-brand-600" />
          </button>
          <button type="button" onClick={() => openEditModal('subjects', r)} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100" title="Sửa">
            <Edit3 className="h-4 w-4 text-slate-600" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'subjects', items: [r], label: `${r.subject_code} - ${r.name}` })}
            className="rounded-lg border border-rose-200 p-1.5 hover:bg-rose-50"
            title="Xóa"
          >
            <Trash2 className="h-4 w-4 text-rose-600" />
          </button>
        </div>
      ),
    },
  ];

  const classCols = [
    checkboxCol,
    { key: 'class_code', label: 'Mã lớp', sortable: true, render: (r) => <span className="font-bold text-brand-700">{r.class_code}</span> },
    {
      key: 'name',
      label: 'Tên lớp & Môn học',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.name}</div>
          <div className="text-xs text-slate-500">
            {r.subject_code} · {r.subject_name}
          </div>
        </div>
      ),
    },
    { key: 'lecturer_name', label: 'Giảng viên', sortable: true },
    { key: 'semester_name', label: 'Học kỳ', render: (r) => `${r.semester_name} (${r.academic_year})` },
    { key: 'student_count', label: 'SV / Buổi', render: (r) => `${r.student_count} SV · ${r.session_count} buổi` },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (r) => (
        <div className="flex gap-1.5">
          <button type="button" onClick={() => openEditModal('classes', r)} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100" title="Sửa">
            <Edit3 className="h-4 w-4 text-slate-600" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'classes', items: [r], label: r.class_code })}
            className="rounded-lg border border-rose-200 p-1.5 hover:bg-rose-50"
            title="Xóa"
          >
            <Trash2 className="h-4 w-4 text-rose-600" />
          </button>
        </div>
      ),
    },
  ];

  const semesterCols = [
    checkboxCol,
    { key: 'semester_code', label: 'Mã học kỳ', sortable: true, render: (r) => <span className="font-bold text-brand-700">{r.semester_code}</span> },
    {
      key: 'name',
      label: 'Tên học kỳ & Năm học',
      render: (r) => (
        <div>
          <span className="font-semibold text-slate-900">
            {r.name} ({r.academic_year})
          </span>
          {Boolean(r.is_current) && (
            <span className="ml-2 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-700">
              Hiện tại
            </span>
          )}
        </div>
      ),
    },
    { key: 'start_date', label: 'Bắt đầu', render: (r) => formatVnDate(r.start_date) },
    { key: 'end_date', label: 'Kết thúc', render: (r) => formatVnDate(r.end_date) },
    { key: 'class_count', label: 'Số lớp' },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (r) => (
        <div className="flex gap-1.5">
          <button type="button" onClick={() => openEditModal('semesters', r)} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100" title="Sửa">
            <Edit3 className="h-4 w-4 text-slate-600" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'semesters', items: [r], label: `${r.name} (${r.academic_year})` })}
            className="rounded-lg border border-rose-200 p-1.5 hover:bg-rose-50"
            title="Xóa"
          >
            <Trash2 className="h-4 w-4 text-rose-600" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell
      title="Quản lý môn học, lớp học & học kỳ"
      subtitle="Thiết lập cấu hình học kỳ, danh mục học phần đào tạo và phân bổ lớp sinh viên."
      breadcrumb={[{ label: 'Quản lý đào tạo' }, { label: 'Môn học, Lớp học & Học kỳ' }]}
      actions={
        <div className="flex flex-wrap gap-2">
          {selectedIds.length > 0 && (
            <button type="button" onClick={requestBulkDelete} className="btn-danger text-xs">
              <Trash2 className="h-4 w-4" />
              Xóa ({selectedIds.length})
            </button>
          )}
          <button type="button" onClick={() => openCreateModal('semesters')} className="btn-secondary text-xs">
            <CalendarRange className="h-4 w-4" />
            Cấu hình học kỳ
          </button>
          <button type="button" onClick={() => openCreateModal('classes')} className="btn-secondary text-xs">
            <GraduationCap className="h-4 w-4" />
            + Mở lớp học phần
          </button>
          <button type="button" onClick={() => openCreateModal('subjects')} className="btn-primary text-xs">
            <Plus className="h-4 w-4" />
            + Thêm môn học mới
          </button>
        </div>
      }
    >
      {/* 4 Overview KPI Cards (SQAS-IF-013) */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tổng số môn học</span>
            <BookOpen className="h-4.5 w-4.5 text-brand-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {data.subjects.length} <span className="text-xs font-medium text-slate-500">môn</span>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Lớp học phần kỳ này</span>
            <GraduationCap className="h-4.5 w-4.5 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {data.classes.length} <span className="text-xs font-medium text-slate-500">lớp ({totalEnrolledStudents} lượt SV)</span>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Học kỳ hiện tại</span>
            <CalendarRange className="h-4.5 w-4.5 text-amber-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-amber-600 truncate">
            {currentSem ? `${currentSem.name} · ${currentSem.academic_year}` : 'Chưa thiết lập'}
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Giảng viên phụ trách</span>
            <Users className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {data.lecturers.length} <span className="text-xs font-medium text-slate-500">cán bộ</span>
          </div>
        </div>
      </div>

      {catalogError && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Không thể xóa mục danh mục đang được sử dụng</div>
              <div className="text-xs mt-0.5">{catalogError}</div>
            </div>
          </div>
          <button type="button" onClick={() => setCatalogError('')} className="text-amber-700 hover:text-amber-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'subjects', label: `Danh mục Môn học (${data.subjects.length})`, icon: BookOpen },
            { key: 'classes', label: `Lớp học phần (${data.classes.length})`, icon: GraduationCap },
            { key: 'semesters', label: `Quản lý Học kỳ & Năm học (${data.semesters.length})`, icon: CalendarRange },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => switchTab(item.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  tab === item.key
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'subjects' && (
            <label className="btn-secondary cursor-pointer py-2 px-3 text-xs">
              <Upload className="h-3.5 w-3.5" />
              {importingCsv ? 'Đang nhập...' : 'Import CSV'}
              <input type="file" accept=".csv,.xlsx,.xls" onChange={handleImportCsv} className="hidden" />
            </label>
          )}
          <button type="button" onClick={handleExportExcel} className="btn-secondary py-2 px-3 text-xs">
            <Download className="h-3.5 w-3.5" />
            Xuất Excel
          </button>
        </div>
      </div>

      {tab === 'subjects' && (
        <DataTable
          columns={subjectCols}
          data={filteredSubjects}
          loading={loading}
          searchKeys={['subject_code', 'name', 'department']}
          searchPlaceholder="Tìm kiếm mã môn, tên môn học, bộ môn..."
          emptyMessage="Chưa có dữ liệu"
          pageSizeOptions={[4, 10, 20]}
          defaultPageSize={10}
          filterSlot={
            <div className="flex flex-wrap gap-2">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="input-field py-1.5 text-xs w-44"
              >
                <option value="">Tất cả Bộ môn</option>
                {uniqueDepts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={creditFilter}
                onChange={(e) => setCreditFilter(e.target.value)}
                className="input-field py-1.5 text-xs w-28"
              >
                <option value="">Số tín chỉ</option>
                {uniqueCredits.map((c) => (
                  <option key={c} value={c}>
                    {c} Tín chỉ
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field py-1.5 text-xs w-36"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="active">Đang giảng dạy</option>
                <option value="inactive">Ngừng</option>
              </select>
            </div>
          }
        />
      )}

      {tab === 'classes' && (
        <DataTable
          columns={classCols}
          data={data.classes}
          loading={loading}
          searchKeys={['class_code', 'name', 'subject_name', 'lecturer_name']}
          searchPlaceholder="Tìm theo mã lớp, tên lớp, giảng viên..."
          emptyMessage="Chưa có dữ liệu"
          pageSizeOptions={[4, 10, 20]}
          defaultPageSize={10}
        />
      )}

      {tab === 'semesters' && (
        <DataTable
          columns={semesterCols}
          data={data.semesters}
          loading={loading}
          searchKeys={['semester_code', 'name', 'academic_year']}
          searchPlaceholder="Tìm học kỳ..."
          emptyMessage="Chưa có dữ liệu"
          pageSizeOptions={[4, 10, 20]}
          defaultPageSize={10}
        />
      )}

      {/* Create/Edit Modal */}
      {modal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {modal.editing ? 'Cập nhật danh mục' : 'Thêm mới danh mục'}
              </h3>
              <button
                type="button"
                onClick={() => setModal({ open: false, type: modal.type, editing: null })}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  {modalError}
                </div>
              )}
              {modal.type === 'subjects' && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mã môn học *</label>
                      <input
                        type="text"
                        value={form.subject_code || ''}
                        onChange={(e) => setForm({ ...form, subject_code: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Số tín chỉ *</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={form.credits || 3}
                        onChange={(e) => setForm({ ...form, credits: Number(e.target.value) })}
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên môn học *</label>
                    <input
                      type="text"
                      value={form.name || ''}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Bộ môn phụ trách</label>
                      <input
                        type="text"
                        value={form.department || ''}
                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái</label>
                      <select
                        value={form.status || 'active'}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className="input-field"
                      >
                        <option value="active">Đang giảng dạy</option>
                        <option value="inactive">Ngừng</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {modal.type === 'semesters' && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mã học kỳ *</label>
                      <input
                        type="text"
                        value={form.semester_code || ''}
                        onChange={(e) => setForm({ ...form, semester_code: e.target.value })}
                        placeholder="VD: HK2-2526"
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Năm học *</label>
                      <input
                        type="text"
                        value={form.academic_year || ''}
                        onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                        placeholder="2025-2026"
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên học kỳ *</label>
                    <input
                      type="text"
                      value={form.name || ''}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Học kỳ 2"
                      className="input-field"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày bắt đầu *</label>
                      <input
                        type="date"
                        value={form.start_date || ''}
                        onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày kết thúc *</label>
                      <input
                        type="date"
                        value={form.end_date || ''}
                        onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                        className="input-field"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(form.is_current)}
                      onChange={(e) => setForm({ ...form, is_current: e.target.checked })}
                    />
                    Đặt làm học kỳ hiện tại
                  </label>
                </>
              )}

              {modal.type === 'classes' && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mã lớp học phần *</label>
                      <input
                        type="text"
                        value={form.class_code || ''}
                        onChange={(e) => setForm({ ...form, class_code: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tên lớp *</label>
                      <input
                        type="text"
                        value={form.name || ''}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Môn học *</label>
                      <select
                        value={form.subject_id || ''}
                        onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
                        className="input-field"
                      >
                        <option value="">-- Chọn môn --</option>
                        {data.subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.subject_code} — {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Học kỳ *</label>
                      <select
                        value={form.semester_id || ''}
                        onChange={(e) => setForm({ ...form, semester_id: e.target.value })}
                        className="input-field"
                      >
                        <option value="">-- Chọn học kỳ --</option>
                        {data.semesters.map((sem) => (
                          <option key={sem.id} value={sem.id}>
                            {sem.name} ({sem.academic_year})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Giảng viên phụ trách *</label>
                      <select
                        value={form.lecturer_id || ''}
                        onChange={(e) => setForm({ ...form, lecturer_id: e.target.value })}
                        className="input-field"
                      >
                        <option value="">-- Chọn giảng viên --</option>
                        {data.lecturers.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.full_name} ({l.user_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng học</label>
                      <input
                        type="text"
                        value={form.room || ''}
                        onChange={(e) => setForm({ ...form, room: e.target.value })}
                        placeholder="VD: A3.106"
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Lịch học dự kiến</label>
                      <input
                        type="text"
                        value={form.schedule_note || ''}
                        onChange={(e) => setForm({ ...form, schedule_note: e.target.value })}
                        placeholder="VD: Thứ 3 (13:00 - 15:30)"
                        className="input-field"
                      />
                    </div>
                    {modal.editing && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái lớp</label>
                        <select
                          value={form.status || 'active'}
                          onChange={(e) => setForm({ ...form, status: e.target.value })}
                          className="input-field"
                        >
                          <option value="active">Đang hoạt động</option>
                          <option value="completed">Đã kết thúc</option>
                          <option value="cancelled">Đã hủy</option>
                        </select>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal({ open: false, type: modal.type, editing: null })}
                  className="btn-secondary"
                >
                  Hủy
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Detail Modal (SQAS-IF-013) */}
      {subjectDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Chi tiết môn học: {subjectDetail.subject_code}
              </h3>
              <button
                type="button"
                onClick={() => setSubjectDetail(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs text-slate-700">
              <div>
                <strong>Tên môn học:</strong> {subjectDetail.name}
              </div>
              <div>
                <strong>Bộ môn phụ trách:</strong> {subjectDetail.department || '--'}
              </div>
              <div>
                <strong>Số tín chỉ:</strong> {subjectDetail.credits} Tín chỉ
              </div>
              <div>
                <strong>Số lớp đang mở:</strong> {subjectDetail.class_count} lớp
              </div>
              <div>
                <strong>Trạng thái:</strong>{' '}
                {subjectDetail.status === 'active' ? 'Đang giảng dạy' : 'Ngừng giảng dạy'}
              </div>
              <div className="pt-2">
                <div className="font-bold text-slate-800 mb-1.5">Lớp học phần thuộc môn này:</div>
                {data.classes.filter((c) => c.subject_id === subjectDetail.id).length === 0 ? (
                  <div className="text-slate-400">Chưa có lớp học phần nào mở cho môn này.</div>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {data.classes
                      .filter((c) => c.subject_id === subjectDetail.id)
                      .map((c) => (
                        <div key={c.id} className="rounded-lg bg-slate-50 px-3 py-2 flex justify-between">
                          <span className="font-bold text-brand-700">{c.class_code}</span>
                          <span className="text-slate-600">{c.lecturer_name}</span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setSubjectDetail(null)} className="btn-secondary">
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const item = subjectDetail;
                  setSubjectDetail(null);
                  openEditModal('subjects', item);
                }}
                className="btn-primary"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Chỉnh sửa
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa danh mục"
        message={`Bạn có chắc muốn xóa "${deleteTarget?.label}"? Nếu mục đang được sử dụng, hệ thống sẽ từ chối và cảnh báo.`}
        confirmLabel="Xóa"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}

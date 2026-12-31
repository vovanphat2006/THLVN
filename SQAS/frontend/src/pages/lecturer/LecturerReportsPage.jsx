import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, BellRing, Download, FileSpreadsheet, Filter, Printer, ShieldCheck } from 'lucide-react';
import AppShell from '../../components/AppShell';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { downloadBlob, getErrorMessage } from '../../services/api';

export default function LecturerReportsPage() {
  const toast = useToast();
  const [options, setOptions] = useState({ semesters: [], subjects: [] });
  const [classes, setClasses] = useState([]);
  const [filters, setFilters] = useState({
    semesterId: '',
    subjectId: '',
    classId: '',
    department: '',
    riskFilter: 'all',
    fromDate: '',
    toDate: '',
  });
  const [report, setReport] = useState(null);
  const [filterError, setFilterError] = useState('');
  const [exportError, setExportError] = useState('');
  const [lastExportFormat, setLastExportFormat] = useState('xlsx');
  const [loading, setLoading] = useState(true);
  const [warningAll, setWarningAll] = useState(false);
  const [sortMode, setSortMode] = useState('default'); // default | rate_asc | rate_desc | code_asc

  const loadInit = useCallback(async () => {
    try {
      const [optRes, clsRes] = await Promise.all([
        api.get('/lecturer/catalog-options'),
        api.get('/lecturer/classes'),
      ]);
      setOptions(optRes.data.data || { semesters: [], subjects: [] });
      setClasses(clsRes.data.data.items || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [toast]);

  const loadReport = useCallback(async () => {
    setFilterError('');
    if (filters.fromDate && filters.toDate && new Date(filters.fromDate) > new Date(filters.toDate)) {
      const msg = 'Tiêu chí thời gian không hợp lệ: Ngày bắt đầu không được lớn hơn ngày kết thúc.';
      setFilterError(msg);
      setReport({ hasData: false, rows: [], incompleteDataWarning: false });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v && !(k === 'riskFilter' && v === 'all')) params[k] = v;
      });
      const res = await api.get('/lecturer/reports/attendance', { params });
      setReport(res.data.data);
    } catch (err) {
      const msg = getErrorMessage(err);
      setFilterError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => {
    loadInit();
  }, [loadInit]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format) => {
    setExportError('');
    setLastExportFormat(format);
    if (filterError || !report?.hasData || !report?.rows?.length) {
      toast.warning('Chưa có dữ liệu hợp lệ trong tiêu chí đã chọn để xuất báo cáo.');
      return;
    }
    const qs = new URLSearchParams({ format });
    Object.entries(filters).forEach(([k, v]) => {
      if (v && !(k === 'riskFilter' && v === 'all')) qs.set(k, v);
    });
    try {
      const dateTag = new Date().toISOString().slice(0, 10);
      await downloadBlob(`/lecturer/reports/export?${qs.toString()}`, `SQAS_BaoCaoChuyenCan_${dateTag}.${format}`);
      toast.success(`Đã xuất báo cáo ${format.toUpperCase()} thành công.`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Lỗi tạo hoặc tải tệp báo cáo.');
      setExportError(msg);
      toast.error(msg);
    }
  };

  const handleWarnAllAtRisk = async () => {
    setWarningAll(true);
    try {
      const payload = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v && k !== 'riskFilter') payload[k] = v;
      });
      const res = await api.post('/lecturer/reports/warn-at-risk', payload);
      if (res.data.notifiedCount > 0) {
        toast.success(res.data.message);
      } else {
        toast.info(res.data.message);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setWarningAll(false);
    }
  };

  const tierStats = useMemo(() => {
    const rows = report?.rows || [];
    const total = rows.length;
    const perfect = rows.filter((r) => r.attendanceRate === 100).length;
    const good = rows.filter((r) => r.attendanceRate !== null && r.attendanceRate >= 90 && r.attendanceRate < 100).length;
    const average = rows.filter((r) => r.attendanceRate !== null && r.attendanceRate >= 80 && r.attendanceRate < 90).length;
    const atRisk = rows.filter((r) => r.atRisk).length;
    const rated = rows.filter((r) => r.attendanceRate !== null);
    const avgRate = rated.length ? (rated.reduce((s, r) => s + r.attendanceRate, 0) / rated.length).toFixed(1) : null;
    const eligible = rows.filter((r) => !r.atRisk).length;
    return { total, perfect, good, average, atRisk, avgRate, eligible };
  }, [report]);

  const sortedRows = useMemo(() => {
    const list = [...(report?.rows || [])];
    if (sortMode === 'rate_asc') {
      return list.sort((a, b) => (a.attendanceRate ?? 101) - (b.attendanceRate ?? 101));
    }
    if (sortMode === 'rate_desc') {
      return list.sort((a, b) => (b.attendanceRate ?? -1) - (a.attendanceRate ?? -1));
    }
    if (sortMode === 'code_asc') {
      return list.sort((a, b) => String(a.user_code || '').localeCompare(String(b.user_code || '')));
    }
    return list;
  }, [report, sortMode]);

  const columns = [
    {
      key: 'user_code',
      label: 'Sinh viên',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-bold text-slate-900">{r.full_name}</div>
          <div className="text-xs text-slate-500">
            {r.user_code} {r.department ? `· ${r.department}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'class_code',
      label: 'Lớp học phần',
      sortable: true,
      render: (r) => (
        <div className="text-xs">
          <div className="font-bold text-brand-700">{r.class_code}</div>
          <div className="text-slate-500">{r.subject_name}</div>
        </div>
      ),
    },
    {
      key: 'presentCount',
      label: 'Có mặt',
      sortable: true,
      render: (r) => <span className="font-bold text-emerald-600">{r.presentCount}</span>,
    },
    {
      key: 'lateCount',
      label: 'Đi trễ',
      sortable: true,
      render: (r) => <span className="font-bold text-orange-600">{r.lateCount || 0}</span>,
    },
    {
      key: 'excusedCount',
      label: 'Phép',
      sortable: true,
      render: (r) => <span className="font-bold text-amber-600">{r.excusedCount}</span>,
    },
    {
      key: 'absentCount',
      label: 'Không phép',
      sortable: true,
      render: (r) => <span className="font-bold text-rose-600">{r.absentCount}</span>,
    },
    {
      key: 'undeterminedCount',
      label: 'Chưa XĐ',
      render: (r) => <span className="text-xs text-slate-500">{r.undeterminedCount}</span>,
    },
    {
      key: 'attendanceRate',
      label: 'Tỷ lệ chuyên cần (%)',
      sortable: true,
      render: (r) => (
        <div className="min-w-[125px]">
          {r.attendanceRate === null ? (
            <span className="text-xs font-medium text-slate-400">Chưa có dữ liệu chốt</span>
          ) : (
            <div>
              <div className="flex items-center justify-between text-xs font-bold mb-1">
                <span className={r.atRisk ? 'text-rose-600' : 'text-emerald-700'}>{r.attendanceRate}%</span>
                {r.atRisk && <span className="text-[10px] text-rose-600">Nguy cơ cấm thi</span>}
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full ${r.atRisk ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  style={{ width: `${r.attendanceRate}%` }}
                />
              </div>
            </div>
          )}
        </div>
      ),
    },
  ];

  const departments = report?.availableDepartments || [];

  return (
    <AppShell
      title="Thống kê chuyên cần"
      subtitle="Báo cáo tỷ lệ chuyên cần học phần, danh sách sinh viên nguy cơ cấm thi và xuất dữ liệu điểm danh."
      breadcrumb={[{ label: 'Thống kê chuyên cần' }]}
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!report?.hasData || Boolean(filterError)}
            onClick={() => handleExport('csv')}
            className="btn-secondary text-xs"
          >
            <Download className="h-4 w-4" />
            Xuất CSV
          </button>
          <button
            type="button"
            disabled={!report?.hasData || Boolean(filterError)}
            onClick={() => handleExport('xlsx')}
            className="btn-primary text-xs"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Xuất báo cáo chuyên cần (Excel)
          </button>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Bộ lọc & Chỉ số học phần (SQAS-IF-011) */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="card p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              <Filter className="h-4 w-4 text-brand-600" />
              Bộ lọc &amp; Xuất dữ liệu
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Học kỳ áp dụng
              </label>
              <select
                value={filters.semesterId}
                onChange={(e) => setFilters({ ...filters, semesterId: e.target.value })}
                className="input-field py-2 text-xs"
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
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Môn học
              </label>
              <select
                value={filters.subjectId}
                onChange={(e) => setFilters({ ...filters, subjectId: e.target.value })}
                className="input-field py-2 text-xs"
              >
                <option value="">Tất cả môn học</option>
                {options.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.subject_code} — {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Lớp học phần
              </label>
              <select
                value={filters.classId}
                onChange={(e) => setFilters({ ...filters, classId: e.target.value })}
                className="input-field py-2 text-xs"
              >
                <option value="">Tất cả lớp học phần</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.class_code} — {c.subject_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Khoa / Lớp sinh hoạt
              </label>
              <select
                value={filters.department}
                onChange={(e) => setFilters({ ...filters, department: e.target.value })}
                className="input-field py-2 text-xs"
              >
                <option value="">Tất cả khoa / lớp SH</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Từ ngày
                </label>
                <input
                  type="date"
                  value={filters.fromDate}
                  onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
                  className="input-field py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Đến ngày
                </label>
                <input
                  type="date"
                  value={filters.toDate}
                  onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
                  className="input-field py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Tiêu chí phân loại
              </label>
              <div className="space-y-1.5">
                {[
                  { key: 'all', label: 'Tất cả sinh viên' },
                  { key: 'at_risk', label: 'Nguy cơ cấm thi (Vắng > 20%)', danger: true },
                  { key: 'compliant', label: 'Đạt chuẩn dự thi (≥ 80%)' },
                  { key: 'excellent', label: 'Chuyên cần xuất sắc (100%)' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition ${
                      filters.riskFilter === opt.key
                        ? 'border-brand-500 bg-sky-50/70 text-brand-700'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="riskFilter"
                      checked={filters.riskFilter === opt.key}
                      onChange={() => setFilters({ ...filters, riskFilter: opt.key })}
                    />
                    <span className={opt.danger ? 'text-rose-700' : ''}>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={!report?.hasData || Boolean(filterError)}
                className="btn-danger w-full py-2.5 text-xs"
              >
                <Printer className="h-4 w-4" />
                In / Xuất danh sách cấm thi (PDF)
              </button>
              <button
                type="button"
                disabled={!report?.hasData || Boolean(filterError)}
                onClick={() => handleExport('xlsx')}
                className="btn-secondary w-full py-2.5 text-xs"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Xuất báo cáo chuyên cần (Excel)
              </button>
            </div>
          </div>

          {/* Chỉ số học phần */}
          <div className="card p-5 space-y-3">
            <div className="text-sm font-bold text-slate-900">Chỉ số học phần</div>
            <div className="rounded-xl bg-sky-50/70 border border-sky-100 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-600">Tỷ lệ chuyên cần chung</div>
                <div className="mt-1 text-2xl font-extrabold text-brand-700">
                  {tierStats.avgRate !== null ? `${tierStats.avgRate}%` : '--'}
                </div>
              </div>
              <svg className="h-14 w-14 -rotate-90 shrink-0" viewBox="0 0 56 56">
                <circle cx="28" cy="28" r="22" stroke="#e2e8f0" strokeWidth="6" fill="none" />
                <circle
                  cx="28"
                  cy="28"
                  r="22"
                  stroke="#0284c7"
                  strokeWidth="6"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={2 * Math.PI * 22}
                  strokeDashoffset={
                    tierStats.avgRate === null
                      ? 2 * Math.PI * 22
                      : 2 * Math.PI * 22 * (1 - Math.min(100, Number(tierStats.avgRate)) / 100)
                  }
                />
              </svg>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-500">Tổng bản ghi</div>
                <div className="mt-0.5 text-base font-extrabold text-slate-900">{tierStats.total} SV</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <div className="text-emerald-700">Đủ ĐK thi</div>
                <div className="mt-0.5 text-base font-extrabold text-emerald-700">{tierStats.eligible} SV</div>
              </div>
              <div className="rounded-xl bg-rose-50 p-3 col-span-2 flex items-center justify-between">
                <span className="font-semibold text-rose-700">Nguy cơ cấm thi (&lt; 80%)</span>
                <span className="text-base font-extrabold text-rose-700">{tierStats.atRisk} SV</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Area: 4 Tier Cards + Table + Rule */}
        <div className="lg:col-span-8 space-y-5">
          {/* 4 Tier Distribution Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <div className="text-xs font-semibold text-slate-500">Chuyên cần 100%</div>
              <div className="mt-1.5 text-2xl font-extrabold text-emerald-600">{tierStats.perfect} SV</div>
            </div>
            <div className="card p-4">
              <div className="text-xs font-semibold text-slate-500">Khá tốt 90–99%</div>
              <div className="mt-1.5 text-2xl font-extrabold text-brand-700">{tierStats.good} SV</div>
            </div>
            <div className="card p-4">
              <div className="text-xs font-semibold text-slate-500">Trung bình 80–89%</div>
              <div className="mt-1.5 text-2xl font-extrabold text-amber-600">{tierStats.average} SV</div>
            </div>
            <div className="card p-4 border-rose-200 bg-rose-50/40">
              <div className="text-xs font-semibold text-rose-700">&lt; 80% (Nguy cơ)</div>
              <div className="mt-1.5 text-2xl font-extrabold text-rose-600">{tierStats.atRisk} SV</div>
            </div>
          </div>

          {filterError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 flex items-center gap-2.5"
            >
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
              <span>{filterError}</span>
            </div>
          )}

          {exportError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
                <span>Lỗi xuất tệp báo cáo: {exportError}</span>
              </div>
              <button
                type="button"
                onClick={() => handleExport(lastExportFormat)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* UC-10 Ext c Warning */}
          {report?.incompleteDataWarning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Cảnh báo dữ liệu chưa đầy đủ:</strong> Một số buổi học đang diễn ra hoặc chưa kết thúc nên chưa
                có kết quả chốt điểm danh. Hệ thống giữ trạng thái <em>Chưa xác định</em> và{' '}
                <strong>không mặc định coi là vắng mặt</strong>.
              </div>
            </div>
          )}

          <div className="hidden print:block border-b border-slate-300 pb-3 mb-3">
            <h2 className="text-lg font-extrabold text-slate-900">BÁO CÁO CHUYÊN CẦN &amp; DANH SÁCH CẤM THI — SQAS</h2>
            <p className="text-xs text-slate-600">
              Tổng số bản ghi: {tierStats.total} · Đủ ĐK thi: {tierStats.eligible} · Nguy cơ cấm thi: {tierStats.atRisk}
            </p>
          </div>

          <DataTable
            columns={columns}
            data={sortedRows}
            loading={loading}
            searchKeys={['user_code', 'full_name', 'class_code', 'subject_name', 'department']}
            searchPlaceholder="Tìm theo MSSV, họ tên, lớp..."
            emptyMessage="Chưa có dữ liệu"
            rowClassName={(r) => (r.atRisk ? 'bg-rose-50/40' : '')}
            filterSlot={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={warningAll || !report?.hasData || tierStats.atRisk === 0}
                  onClick={handleWarnAllAtRisk}
                  className="btn-secondary py-2 px-3 text-xs border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  {warningAll ? 'Đang gửi cảnh báo...' : `Cảnh báo tất cả SV vắng (${tierStats.atRisk})`}
                </button>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value)}
                  className="input-field py-2 text-xs w-56"
                >
                  <option value="default">Sắp xếp: Mặc định</option>
                  <option value="rate_asc">Sắp xếp: Chuyên cần (Tăng dần)</option>
                  <option value="rate_desc">Sắp xếp: Chuyên cần (Giảm dần)</option>
                  <option value="code_asc">Sắp xếp: MSSV (A → Z)</option>
                </select>
              </div>
            }
          />

          <div className="card p-4 flex items-start gap-3 bg-slate-50/70 text-xs text-slate-600">
            <ShieldCheck className="h-5 w-5 text-brand-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">Quy chế chuyên cần Khoa Công nghệ Thông tin</div>
              <p className="mt-0.5 leading-relaxed">
                Sinh viên vắng quá <strong>20% tổng số tiết</strong> quy định của học phần sẽ bị cảnh báo nguy cơ cấm
                thi kết thúc học phần. Giảng viên xuất danh sách cấm thi trước tuần thi theo quy định đào tạo.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

import { useCallback, useEffect, useState } from 'react';
import AppShell from '../../components/AppShell';
import DataTable from '../../components/DataTable';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { formatVnDateTime } from '../../utils/formatters';

export default function AdminAuditLogsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/audit-logs', {
        params: actionFilter !== 'all' ? { action: actionFilter } : {},
      });
      setItems(res.data.data.items || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns = [
    { key: 'created_at', label: 'Thời gian', sortable: true, render: (r) => formatVnDateTime(r.created_at) },
    {
      key: 'action',
      label: 'Hành động',
      sortable: true,
      render: (r) => (
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">{r.action}</span>
      ),
    },
    {
      key: 'username',
      label: 'Người thực hiện',
      render: (r) => (r.full_name ? `${r.full_name} (@${r.username})` : 'Hệ thống / Khách'),
    },
    {
      key: 'details',
      label: 'Chi tiết',
      render: (r) => (
        <span className="text-xs text-slate-600 font-mono break-all">
          {r.details ? (typeof r.details === 'string' ? r.details : JSON.stringify(r.details)) : '--'}
        </span>
      ),
    },
    { key: 'ip_address', label: 'IP', render: (r) => <span className="text-xs text-slate-400">{r.ip_address || '--'}</span> },
  ];

  return (
    <AppShell
      title="Nhật ký thao tác hệ thống"
      subtitle="Theo dõi các sự kiện đăng nhập, tạo buổi học, điểm danh, duyệt đơn, phân quyền và sao lưu dữ liệu."
      breadcrumb={[{ label: 'Nhật ký hệ thống' }]}
    >
      <DataTable
        columns={columns}
        data={items}
        loading={loading}
        searchKeys={['action', 'username', 'full_name']}
        searchPlaceholder="Tìm theo hành động hoặc tài khoản..."
        emptyMessage="Chưa có nhật ký thao tác"
        filterSlot={
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="input-field py-2 text-xs w-52"
          >
            <option value="all">Tất cả hành động</option>
            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="QR_CHECKIN">QR_CHECKIN</option>
            <option value="MANUAL_ATTENDANCE">MANUAL_ATTENDANCE</option>
            <option value="CREATE_SESSION">CREATE_SESSION</option>
            <option value="APPROVE_LEAVE_REQUEST">APPROVE_LEAVE_REQUEST</option>
            <option value="REJECT_LEAVE_REQUEST">REJECT_LEAVE_REQUEST</option>
            <option value="ASSIGN_ROLE">ASSIGN_ROLE</option>
            <option value="CREATE_BACKUP">CREATE_BACKUP</option>
          </select>
        }
      />
    </AppShell>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, FileText, Info } from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { formatVnDateTime } from '../../utils/formatters';

export default function NotificationsPage() {
  const { setUnreadNotifications } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setItems(res.data.data.items || []);
      setUnreadNotifications(res.data.data.unreadCount || 0);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotifications, toast]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      setUnreadNotifications((c) => Math.max(0, c - 1));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadNotifications(0);
      toast.success('Đã đánh dấu tất cả là đã đọc.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const visible = filter === 'unread' ? items.filter((i) => !i.is_read) : items;

  return (
    <AppShell
      title="Thông báo cá nhân"
      subtitle="Cập nhật kết quả duyệt đơn xin phép nghỉ và thông tin từ giảng viên."
      breadcrumb={[{ label: 'Thông báo' }]}
      actions={
        <button type="button" onClick={markAllRead} className="btn-secondary">
          <CheckCheck className="h-4 w-4" />
          Đánh dấu tất cả đã đọc
        </button>
      }
    >
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            filter === 'all' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Tất cả ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            filter === 'unread' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Chưa đọc ({items.filter((i) => !i.is_read).length})
        </button>
      </div>

      <div className="card divide-y divide-slate-100">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Đang tải thông báo...</div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Bell className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-600">Chưa có dữ liệu</p>
          </div>
        ) : (
          visible.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.is_read && markRead(n.id)}
              className={`flex items-start gap-4 p-4 sm:p-5 transition cursor-pointer ${
                n.is_read ? 'bg-white' : 'bg-sky-50/50 hover:bg-sky-50'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  n.type === 'leave' ? 'bg-amber-50 text-amber-600' : 'bg-brand-50 text-brand-600'
                }`}
              >
                {n.type === 'leave' ? <FileText className="h-5 w-5" /> : <Info className="h-5 w-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                  {!n.is_read && (
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-600 shrink-0" title="Chưa đọc" />
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">{n.message}</p>
                <div className="mt-1.5 text-xs text-slate-400">{formatVnDateTime(n.created_at)}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}

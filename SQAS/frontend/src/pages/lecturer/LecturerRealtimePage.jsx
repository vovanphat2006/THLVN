import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Maximize2,
  PauseCircle,
  PlayCircle,
  Radio,
  RefreshCw,
  Search,
  UserCheck,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import {
  ATTENDANCE_STATUS_META,
  SESSION_STATUS_META,
  formatVnDate,
  formatVnTime,
  getAttendanceMethodLabel,
} from '../../utils/formatters';

export default function LecturerRealtimePage() {
  const { token } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(searchParams.get('sessionId') || '');
  const [realtimeData, setRealtimeData] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsLostBanner, setWsLostBanner] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [networkOffline, setNetworkOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  const [activeGroup, setActiveGroup] = useState('all'); // all | checkedIn | notCheckedIn
  const [search, setSearch] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [togglingPause, setTogglingPause] = useState(false);

  // Manual attendance edit modal (TC_26, TC_27)
  const [manualTarget, setManualTarget] = useState(null);
  const [manualStatus, setManualStatus] = useState('present');
  const [manualNote, setManualNote] = useState('');
  const [manualWarning, setManualWarning] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const wsRef = useRef(null);
  const wsLostRef = useRef(false);
  const fetchRealtimeRef = useRef(null);
  const fetchQrRef = useRef(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await api.get('/lecturer/sessions');
      const items = res.data.data.items || [];
      setSessions(items);
      if (!selectedSessionId && items.length) {
        const activeFirst = items.find((s) => s.runtimeStatus === 'active') || items[0];
        setSelectedSessionId(String(activeFirst.id));
        setSearchParams({ sessionId: String(activeFirst.id) }, { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedSessionId, setSearchParams, toast]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const fetchRealtime = useCallback(async () => {
    if (!selectedSessionId) return;
    setLoadError('');
    try {
      const res = await api.get(`/lecturer/sessions/${selectedSessionId}/realtime`);
      setRealtimeData(res.data.data);
    } catch (err) {
      const msg = getErrorMessage(err, 'Không tải được dữ liệu danh sách điểm danh.');
      setLoadError(msg);
      toast.error(msg);
    }
  }, [selectedSessionId, toast]);

  const fetchQr = useCallback(async () => {
    if (!selectedSessionId) return;
    try {
      const res = await api.get(`/lecturer/sessions/${selectedSessionId}/qr`);
      const d = res.data.data;
      setQrData(d);
      if (d.active && d.expiresAt && d.serverTime) {
        setSecondsLeft(Math.max(1, Math.ceil((d.expiresAt - d.serverTime) / 1000)));
      }
    } catch {
      // ignore
    }
  }, [selectedSessionId]);

  useEffect(() => {
    fetchRealtimeRef.current = fetchRealtime;
    fetchQrRef.current = fetchQr;
  }, [fetchRealtime, fetchQr]);

  useEffect(() => {
    if (!selectedSessionId) return;
    fetchRealtime();
    fetchQr();
  }, [selectedSessionId, fetchRealtime, fetchQr]);

  // Monitor browser online/offline for TC_34
  useEffect(() => {
    const onOffline = () => setNetworkOffline(true);
    const onOnline = () => {
      setNetworkOffline(false);
      fetchRealtime();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [fetchRealtime]);

  // Countdown QR rotation & auto-stop realtime when session end_time expires (TC_34)
  useEffect(() => {
    const endMs = realtimeData?.session?.end_time ? new Date(realtimeData.session.end_time).getTime() : null;
    const isCurrentlyActive = realtimeData?.session?.runtimeStatus === 'active';
    if (!qrData?.active && !isCurrentlyActive) return undefined;
    const t = setInterval(() => {
      if (endMs && Date.now() > endMs && isCurrentlyActive) {
        fetchRealtime();
        fetchQr();
        toast.info('Buổi học đã hết khung giờ điểm danh — Đã dừng theo dõi thời gian thực.');
        return;
      }
      if (qrData?.active) {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            fetchQr();
            return qrData.rotationSeconds || 45;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [qrData?.active, qrData?.rotationSeconds, realtimeData?.session?.end_time, realtimeData?.session?.runtimeStatus, fetchQr, fetchRealtime, toast]);

  // WebSocket kết nối realtime (UC-09) + tự động đồng bộ lại khi khôi phục kết nối
  useEffect(() => {
    if (!selectedSessionId || !token) return undefined;
    const sessionStatus = realtimeData?.session?.runtimeStatus;
    if (sessionStatus === 'closed' || sessionStatus === 'cancelled') {
      setWsConnected(false);
      return undefined;
    }

    let closedByUser = false;
    let reconnectTimer = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        if (wsLostRef.current) {
          wsLostRef.current = false;
          setWsLostBanner(false);
          fetchRealtimeRef.current?.();
        }
        ws.send(JSON.stringify({ type: 'subscribe', sessionId: Number(selectedSessionId) }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'attendance:updated' && String(msg.sessionId) === String(selectedSessionId)) {
            fetchRealtimeRef.current?.();
            if (msg.event === 'qr_paused' || msg.event === 'qr_resumed') {
              fetchQrRef.current?.();
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUser) {
          wsLostRef.current = true;
          setWsLostBanner(true);
          reconnectTimer = setTimeout(connect, 3000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [selectedSessionId, token, realtimeData?.session?.runtimeStatus]);

  // Fallback polling 3s nếu mất WS
  useEffect(() => {
    if (!selectedSessionId || wsConnected) return undefined;
    if (realtimeData?.session?.runtimeStatus !== 'active') return undefined;
    const poll = setInterval(fetchRealtime, 3000);
    return () => clearInterval(poll);
  }, [selectedSessionId, wsConnected, realtimeData?.session?.runtimeStatus, fetchRealtime]);

  const openManualModal = (student) => {
    setManualTarget(student);
    setManualStatus(student.status && ['present', 'late', 'excused', 'absent'].includes(student.status) ? student.status : 'present');
    setManualNote(student.note || '');
    setManualWarning('');
  };

  const handleSaveManualModal = async (e) => {
    e.preventDefault();
    if (!manualTarget) return;
    setSavingManual(true);
    setManualWarning('');
    try {
      const res = await api.post(`/lecturer/sessions/${selectedSessionId}/manual-attendance`, {
        studentId: manualTarget.student_id,
        status: manualStatus,
        note: manualNote,
      });
      toast.success(res.data.message);
      setManualTarget(null);
      await fetchRealtime();
    } catch (err) {
      const msg = getErrorMessage(err);
      setManualWarning(msg);
      toast.warning(msg);
    } finally {
      setSavingManual(false);
    }
  };

  const handleQuickMarkPresent = async (student) => {
    setMarkingId(student.student_id);
    try {
      const res = await api.post(`/lecturer/sessions/${selectedSessionId}/manual-attendance`, {
        studentId: student.student_id,
        status: 'present',
      });
      toast.success(res.data.message);
      await fetchRealtime();
    } catch (err) {
      toast.warning(getErrorMessage(err));
    } finally {
      setMarkingId(null);
    }
  };

  const handleTogglePause = async () => {
    if (!selectedSessionId) return;
    setTogglingPause(true);
    try {
      const res = await api.post(`/lecturer/sessions/${selectedSessionId}/toggle-pause`);
      toast.info(res.data.message);
      await Promise.all([fetchRealtime(), fetchQr()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setTogglingPause(false);
    }
  };

  const handleCloseSession = async () => {
    if (!selectedSessionId) return;
    try {
      await api.post(`/lecturer/sessions/${selectedSessionId}/close`);
      toast.info('Buổi học đã kết thúc — Đã dừng theo dõi thời gian thực.');
      await fetchRealtime();
      await fetchQr();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleExportRealtime = () => {
    const allStudents = [...(realtimeData?.checkedIn || []), ...(realtimeData?.notCheckedIn || [])];
    if (!allStudents.length) {
      toast.warning('Chưa có danh sách sinh viên để xuất.');
      return;
    }
    const rows = allStudents.map((st, idx) => ({
      STT: idx + 1,
      MSSV: st.user_code,
      'Họ và tên': st.full_name,
      'Lớp sinh hoạt': st.department || '--',
      'Trạng thái': ATTENDANCE_STATUS_META[st.status]?.label || 'Chưa điểm danh',
      'Phương thức': st.method ? getAttendanceMethodLabel(st.method) : '--',
      'Giờ quét': st.checked_in_at ? formatVnTime(st.checked_in_at, true) : '--',
      'Ghi chú': st.note || '',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'DiemDanhRealtime');
    XLSX.writeFile(wb, `SQAS_Realtime_${session?.class_code || selectedSessionId}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Đã xuất danh sách điểm danh buổi học ra Excel.');
  };

  const filterList = useCallback(
    (list = []) => {
      const q = search.trim().toLowerCase();
      if (!q) return list;
      return list.filter(
        (r) =>
          r.user_code?.toLowerCase().includes(q) ||
          r.full_name?.toLowerCase().includes(q) ||
          r.department?.toLowerCase().includes(q)
      );
    },
    [search]
  );

  const checkedInList = useMemo(
    () => filterList(realtimeData?.checkedIn || []),
    [realtimeData, filterList]
  );
  const notCheckedInList = useMemo(
    () => filterList(realtimeData?.notCheckedIn || []),
    [realtimeData, filterList]
  );

  const session = realtimeData?.session;
  const summary = realtimeData?.summary;
  const isSessionEnded = session?.runtimeStatus === 'closed' || session?.runtimeStatus === 'cancelled';
  const isQrPaused = Boolean(session?.qr_paused || qrData?.paused);

  const arrivalBuckets = useMemo(() => {
    const list = realtimeData?.checkedIn || [];
    const timed = list.filter((s) => s.checked_in_at);
    if (!timed.length || !session?.start_time) return [];
    const startMs = new Date(session.start_time).getTime();
    const bucketDefs = [
      { label: 'Trước giờ', min: -Infinity, max: 0 },
      { label: '0–5p', min: 0, max: 5 },
      { label: '5–10p', min: 5, max: 10 },
      { label: '10–15p', min: 10, max: 15 },
      { label: '>15p', min: 15, max: Infinity },
    ];
    const counts = bucketDefs.map((b) => ({ ...b, count: 0 }));
    timed.forEach((item) => {
      const diffMin = (new Date(item.checked_in_at).getTime() - startMs) / 60000;
      const target = counts.find((b) => diffMin >= b.min && diffMin < b.max) || counts[counts.length - 1];
      target.count += 1;
    });
    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c) => ({ ...c, pct: Math.round((c.count / maxCount) * 100) }));
  }, [realtimeData, session?.start_time]);

  return (
    <AppShell
      title="Điểm danh Realtime & Bổ sung thủ công"
      subtitle="Theo dõi sinh viên đã điểm danh / chưa điểm danh theo thời gian thực và điểm danh bổ sung thủ công."
      breadcrumb={[{ label: 'Điểm danh Realtime' }]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setSearchParams({ sessionId: e.target.value });
            }}
            className="input-field py-2 text-xs max-w-xs"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.class_code}] {formatVnDate(s.start_time)} ({formatVnTime(s.start_time)}–{formatVnTime(s.end_time)})
              </option>
            ))}
          </select>
          <button type="button" onClick={fetchRealtime} className="btn-secondary py-2 text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Đồng bộ
          </button>
          <button type="button" onClick={handleExportRealtime} className="btn-secondary py-2 text-xs">
            <Download className="h-3.5 w-3.5" />
            Xuất Excel
          </button>
          {session?.runtimeStatus === 'active' && (
            <button
              type="button"
              disabled={togglingPause}
              onClick={handleTogglePause}
              className={`btn-secondary py-2 text-xs ${
                isQrPaused ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-amber-300 bg-amber-50 text-amber-800'
              }`}
            >
              {isQrPaused ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
              {isQrPaused ? 'Tiếp tục quét QR' : 'Tạm dừng quét QR'}
            </button>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="card p-12 text-center text-sm text-slate-500">Đang tải dữ liệu buổi học...</div>
      ) : !selectedSessionId ? (
        <div className="card py-16 text-center text-sm font-semibold text-slate-500">
          Chưa có buổi học nào. Hãy tạo buổi học trước khi theo dõi điểm danh.
        </div>
      ) : (
        <div className="space-y-5">
          {loadError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4.5 w-4.5 text-rose-600 shrink-0" />
                <span>Không tải được dữ liệu: {loadError}</span>
              </div>
              <button type="button" onClick={fetchRealtime} className="btn-secondary py-1.5 px-3 text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Tải lại danh sách
              </button>
            </div>
          )}

          {(wsLostBanner || networkOffline) && !isSessionEnded && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center gap-2.5">
              <WifiOff className="h-4.5 w-4.5 shrink-0" />
              <span>
                Mất kết nối cập nhật thời gian thực — Hệ thống đang thử kết nối lại và sẽ tự động đồng bộ dữ liệu khi mạng khôi phục...
              </span>
            </div>
          )}

          {isSessionEnded && (
            <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700 flex items-center gap-2.5">
              <AlertTriangle className="h-4.5 w-4.5 text-amber-600 shrink-0" />
              <span>
                Buổi học đã kết thúc — Đã dừng theo dõi thời gian thực; bạn vẫn có thể điểm danh bổ sung thủ công nếu cần.
              </span>
            </div>
          )}

          {/* KPI Summary */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <div className="text-xs font-semibold text-slate-500">Tổng sĩ số lớp</div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{summary?.totalStudents || 0}</div>
            </div>
            <div className="card p-4 border-emerald-200/80">
              <div className="text-xs font-semibold text-emerald-700">Đã có mặt / Đi trễ / Có phép</div>
              <div className="mt-1.5 text-2xl font-extrabold text-emerald-600">{summary?.checkedInCount || 0}</div>
            </div>
            <div className="card p-4 border-rose-200/80">
              <div className="text-xs font-semibold text-rose-700">Chưa quét / Vắng</div>
              <div className="mt-1.5 text-2xl font-extrabold text-rose-600">{summary?.notCheckedInCount || 0}</div>
            </div>
            <div className="card p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-500">Trạng thái luồng</div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-bold">
                  {isSessionEnded ? (
                    <span className="text-slate-600">Đã dừng realtime</span>
                  ) : wsConnected && !networkOffline ? (
                    <span className="text-emerald-600 inline-flex items-center gap-1">
                      <Wifi className="h-4 w-4" /> Realtime đang chạy
                    </span>
                  ) : (
                    <span className="text-amber-600 inline-flex items-center gap-1">
                      <Radio className="h-4 w-4" /> Đồng bộ dự phòng
                    </span>
                  )}
                </div>
              </div>
              {session?.runtimeStatus === 'active' && (
                <button type="button" onClick={handleCloseSession} className="btn-danger py-1.5 px-3 text-xs shrink-0">
                  Kết thúc buổi học
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Two-group attendance list */}
            <div className="lg:col-span-8 space-y-5">
              <div className="card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    aria-label="Tìm sinh viên"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm sinh viên (MSSV hoặc họ tên)..."
                    className="input-field pl-9 py-2"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'all', label: `Tất cả (${summary?.totalStudents || 0})` },
                    { key: 'checkedIn', label: `Đã điểm danh (${summary?.checkedInCount || 0})` },
                    { key: 'notCheckedIn', label: `Chưa quét (${summary?.notCheckedInCount || 0})` },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveGroup(tab.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeGroup === tab.key
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Group 1: Đã điểm danh */}
              {(activeGroup === 'all' || activeGroup === 'checkedIn') && (
                <div className="card overflow-hidden">
                  <div className="flex items-center justify-between bg-emerald-50/70 border-b border-emerald-100 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                      Nhóm Đã điểm danh ({checkedInList.length})
                    </div>
                  </div>
                  {checkedInList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">Chưa có sinh viên nào điểm danh</div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {checkedInList.map((st) => {
                        const attMeta = ATTENDANCE_STATUS_META[st.status] || ATTENDANCE_STATUS_META.present;
                        return (
                          <div key={st.student_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                            <div>
                              <div className="text-sm font-bold text-slate-900">
                                {st.full_name} <span className="text-xs font-medium text-slate-500">({st.user_code})</span>
                              </div>
                              <div className="text-xs text-slate-500">
                                {st.department || '--'} · {getAttendanceMethodLabel(st.method)}
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <div className="text-right">
                                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${attMeta.badgeClass}`}>
                                  {attMeta.label}
                                </span>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {st.checked_in_at ? formatVnTime(st.checked_in_at, true) : '--:--:--'}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openManualModal(st)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1"
                                title="Sửa / Điểm danh bù"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Sửa
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Group 2: Chưa điểm danh */}
              {(activeGroup === 'all' || activeGroup === 'notCheckedIn') && (
                <div className="card overflow-hidden">
                  <div className="flex items-center justify-between bg-rose-50/70 border-b border-rose-100 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                      <XCircle className="h-4.5 w-4.5 text-rose-600" />
                      Nhóm Chưa quét / Vắng mặt ({notCheckedInList.length})
                    </div>
                    <span className="text-[11px] text-rose-700 font-medium">Có thể điểm danh bổ sung thủ công</span>
                  </div>
                  {notCheckedInList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-emerald-600 font-semibold">
                      Tất cả sinh viên trong lớp đã điểm danh!
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {notCheckedInList.map((st) => (
                        <div key={st.student_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                          <div>
                            <div className="text-sm font-bold text-slate-900">
                              {st.full_name} <span className="text-xs font-medium text-slate-500">({st.user_code})</span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {st.department || '--'} · {st.status === 'absent' ? 'Vắng mặt' : 'Chưa điểm danh'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openManualModal(st)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              disabled={markingId === st.student_id}
                              onClick={() => handleQuickMarkPresent(st)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition disabled:opacity-50"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              {markingId === st.student_id ? 'Đang lưu...' : 'Điểm danh bù (Có mặt)'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Live QR Preview */}
            <div className="lg:col-span-4 space-y-4">
              <div className="card p-5 text-center">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold text-slate-900">Mã QR đang chiếu</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      SESSION_STATUS_META[session?.runtimeStatus]?.badgeClass || ''
                    }`}
                  >
                    {SESSION_STATUS_META[session?.runtimeStatus]?.label || ''}
                  </span>
                </div>

                {qrData?.active ? (
                  <>
                    <div className="inline-block rounded-2xl bg-white p-4 border border-slate-200 shadow-sm">
                      <QRCodeSVG value={qrData.qrToken} size={200} level="M" />
                    </div>
                    {qrData.sessionCode && (
                      <div className="mt-3 rounded-xl bg-brand-50 border border-brand-200 py-2 px-3">
                        <div className="text-[11px] text-slate-500">Mã buổi học (6 ký tự)</div>
                        <div className="font-mono text-base font-extrabold tracking-widest text-brand-700">
                          {qrData.sessionCode}
                        </div>
                      </div>
                    )}
                    <div className="mt-3 flex items-center justify-center gap-1.5 text-xs font-bold text-brand-600">
                      <Clock className="h-3.5 w-3.5" />
                      Tự đổi sau {secondsLeft} giây
                    </div>
                    <Link to={`/lecturer/sessions/${selectedSessionId}/qr`} className="btn-primary w-full mt-4 text-xs">
                      <Maximize2 className="h-4 w-4" />
                      Mở màn hình chiếu lớn
                    </Link>
                  </>
                ) : (
                  <div className="py-8 text-xs text-slate-500">
                    {qrData?.message || 'Chưa đến giờ hoặc đã hết giờ điểm danh'}
                  </div>
                )}
              </div>

              {/* Phân bố giờ quét thực tế (SQAS-IF-009) */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <BarChart3 className="h-4 w-4 text-brand-600" />
                    Phân bố giờ quét
                  </div>
                  <span className="text-xs font-bold text-slate-500">
                    {summary?.checkedInCount || 0} / {summary?.totalStudents || 0} SV
                  </span>
                </div>
                {!arrivalBuckets.length ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    Chưa có sinh viên nào quét mã trong buổi này.
                  </div>
                ) : (
                  <div className="grid grid-cols-5 gap-2 items-end h-28 pt-2">
                    {arrivalBuckets.map((b) => (
                      <div key={b.label} className="flex flex-col items-center justify-end h-full">
                        <span className="text-[10px] font-bold text-slate-600 mb-1">{b.count}</span>
                        <div className="w-full max-w-[30px] rounded-t-md bg-slate-100 h-16 flex items-end overflow-hidden">
                          <div
                            className={`w-full rounded-t-md transition-all ${
                              b.label === '>15p' ? 'bg-amber-500' : 'bg-brand-600'
                            }`}
                            style={{ height: `${b.count > 0 ? Math.max(16, b.pct) : 0}%` }}
                          />
                        </div>
                        <span className="mt-1.5 text-[10px] font-semibold text-slate-500 truncate w-full text-center">
                          {b.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Attendance Edit Modal (TC_26, TC_27) */}
      {manualTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Điểm danh bổ sung thủ công</h3>
              <button type="button" onClick={() => setManualTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveManualModal} className="mt-4 space-y-3.5">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                <div className="font-bold text-slate-900">
                  {manualTarget.full_name} ({manualTarget.user_code})
                </div>
                <div className="mt-0.5 text-slate-500">
                  Hiện tại:{' '}
                  {manualTarget.status
                    ? `${ATTENDANCE_STATUS_META[manualTarget.status]?.label || manualTarget.status} (${getAttendanceMethodLabel(manualTarget.method)})`
                    : 'Chưa điểm danh'}
                </div>
              </div>

              {manualWarning && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800"
                >
                  {manualWarning}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái điểm danh *</label>
                <select
                  value={manualStatus}
                  onChange={(e) => setManualStatus(e.target.value)}
                  className="input-field"
                >
                  <option value="present">Có mặt</option>
                  <option value="late">Đi trễ</option>
                  <option value="excused">Có phép</option>
                  <option value="absent">Vắng mặt</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú (tùy chọn)</label>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="VD: SV lỗi camera, giảng viên xác nhận có mặt"
                  className="input-field"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setManualTarget(null)} className="btn-secondary">
                  Đóng
                </button>
                <button type="submit" disabled={savingManual} className="btn-primary">
                  {savingManual ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

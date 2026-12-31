import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Copy,
  Maximize2,
  Minimize2,
  PauseCircle,
  Radio,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import { formatVnDate, formatVnTime } from '../../utils/formatters';

export default function LecturerQrDisplayPage() {
  const { id } = useParams();
  const toast = useToast();
  const projectorRef = useRef(null);

  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [attendanceCount, setAttendanceCount] = useState({ checkedIn: 0, total: 0 });

  const fetchAttendanceSummary = useCallback(async () => {
    try {
      const res = await api.get(`/lecturer/sessions/${id}/realtime`);
      const sum = res.data?.data?.summary;
      if (sum) {
        setAttendanceCount({ checkedIn: sum.checkedInCount || 0, total: sum.totalStudents || 0 });
      }
    } catch {
      // ignore background count error
    }
  }, [id]);

  const fetchQr = useCallback(async () => {
    try {
      const res = await api.get(`/lecturer/sessions/${id}/qr`);
      const d = res.data.data;
      setQrData(d);
      if (d.active && d.expiresAt && d.serverTime) {
        const diff = Math.max(1, Math.ceil((d.expiresAt - d.serverTime) / 1000));
        setSecondsLeft(diff);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    fetchQr();
    fetchAttendanceSummary();
  }, [fetchQr, fetchAttendanceSummary]);

  useEffect(() => {
    if (!qrData?.active) return undefined;
    const t = setInterval(fetchAttendanceSummary, 5000);
    return () => clearInterval(t);
  }, [qrData?.active, fetchAttendanceSummary]);

  // Đếm ngược mỗi giây và tự động đổi mã QR khi hết chu kỳ (mặc định 45 giây) hoặc hết giờ điểm danh
  useEffect(() => {
    if (!qrData?.active) return undefined;
    const endMs = qrData?.session?.end_time ? new Date(qrData.session.end_time).getTime() : null;
    const timer = setInterval(() => {
      if (endMs && Date.now() > endMs) {
        fetchQr();
        return;
      }
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          fetchQr();
          return qrData.rotationSeconds || 45;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [qrData?.active, qrData?.rotationSeconds, qrData?.session?.end_time, fetchQr]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await projectorRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast.warning('Trình duyệt không hỗ trợ chế độ toàn màn hình.');
    }
  };

  const session = qrData?.session;
  const rotationTotal = qrData?.rotationSeconds || 45;
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / rotationTotal) * 100));

  return (
    <AppShell
      title={session ? `Mã QR điểm danh — ${session.class_code}` : 'Hiển thị mã QR điểm danh'}
      subtitle={
        session
          ? `${session.subject_name} · ${formatVnDate(session.start_time)} (${formatVnTime(session.start_time)} – ${formatVnTime(session.end_time)}) · Phòng ${session.room || '--'}`
          : ''
      }
      breadcrumb={[
        { label: 'Buổi học & Mã QR', to: '/lecturer/sessions' },
        { label: 'Chiếu mã QR' },
      ]}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/lecturer/sessions" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Link>
          <Link to={`/lecturer/realtime?sessionId=${id}`} className="btn-secondary">
            <Radio className="h-4 w-4" />
            Danh sách Realtime
          </Link>
          <button type="button" onClick={toggleFullscreen} className="btn-primary">
            <Maximize2 className="h-4 w-4" />
            Chế độ toàn màn hình
          </button>
        </div>
      }
    >
      <div
        ref={projectorRef}
        className={`card flex flex-col items-center justify-center p-6 sm:p-10 ${
          isFullscreen ? 'min-h-screen rounded-none bg-slate-950 text-white' : ''
        }`}
      >
        {isFullscreen && (
          <div className="mb-6 flex w-full max-w-4xl items-center justify-between">
            <div>
              <div className="text-sm font-bold text-sky-300">{session?.class_code}</div>
              <div className="text-2xl font-extrabold">{session?.subject_name}</div>
              <div className="text-sm text-slate-300">
                Phòng {session?.room || '--'} · {formatVnTime(session?.start_time)} – {formatVnTime(session?.end_time)}
              </div>
            </div>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20"
            >
              <Minimize2 className="h-4 w-4" />
              Thoát toàn màn hình
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-16 text-sm text-slate-500">Đang khởi tạo mã QR động...</div>
        ) : !qrData?.active ? (
          <div className="max-w-md text-center py-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              {qrData?.paused ? <PauseCircle className="h-8 w-8" /> : <AlertTriangle className="h-8 w-8" />}
            </div>
            <h2 className={`mt-4 text-xl font-extrabold ${isFullscreen ? 'text-white' : 'text-slate-900'}`}>
              {qrData?.paused ? 'Đã tạm dừng quét mã QR' : 'Không hiển thị mã QR hợp lệ'}
            </h2>
            <p className={`mt-2 text-sm ${isFullscreen ? 'text-slate-300' : 'text-slate-600'}`}>
              {qrData?.message || 'Chưa đến giờ hoặc đã hết giờ điểm danh.'}
            </p>
            <button type="button" onClick={fetchQr} className="btn-primary mt-5">
              <RefreshCw className="h-4 w-4" />
              Kiểm tra lại
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center max-w-xl w-full">
            <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-4 py-1.5 text-xs font-bold text-emerald-600">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                ĐANG MỞ ĐIỂM DANH · TỰ ĐỔI MỖI {rotationTotal} GIÂY
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/30 px-3.5 py-1.5 text-xs font-bold text-brand-600">
                <Users className="h-3.5 w-3.5" />
                Đã điểm danh: {attendanceCount.checkedIn} / {attendanceCount.total} SV
              </div>
            </div>

            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-elevated border-4 border-brand-500/20">
              <QRCodeSVG
                value={qrData.qrToken}
                size={isFullscreen ? 360 : 280}
                level="M"
                includeMargin={false}
              />
            </div>

            {qrData.sessionCode && (
              <div className="mt-5 inline-flex items-center gap-2.5 rounded-2xl border border-brand-200 bg-brand-50/90 px-4 py-2.5 text-slate-900">
                <span className="text-xs font-semibold text-slate-600">Mã buổi học (6 ký tự):</span>
                <span className="font-mono text-lg font-extrabold tracking-widest text-brand-700">
                  {qrData.sessionCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(qrData.sessionCode);
                    toast.info(`Đã sao chép mã buổi học ${qrData.sessionCode}.`);
                  }}
                  className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-brand-700 border border-brand-200 hover:bg-brand-100"
                >
                  Copy
                </button>
              </div>
            )}

            {/* Countdown */}
            <div className="mt-6 w-full max-w-sm">
              <div className="flex items-center justify-between text-sm font-bold mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-brand-500" />
                  Làm mới sau:
                </span>
                <span className={secondsLeft <= 10 ? 'text-rose-500' : 'text-brand-500'}>
                  {secondsLeft} giây
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full transition-all duration-1000 ${
                    secondsLeft <= 10 ? 'bg-rose-500' : 'bg-brand-600'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button type="button" onClick={fetchQr} className="btn-secondary text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Tạo mã mới ngay
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(qrData.qrToken);
                  toast.info('Đã sao chép chuỗi mã QR hiện tại.');
                }}
                className="btn-secondary text-xs"
              >
                <Copy className="h-3.5 w-3.5" />
                Sao chép chuỗi QR
              </button>
            </div>

            <div
              className={`mt-5 flex items-center gap-2 text-xs ${
                isFullscreen ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
              <span>Mã QR gắn chữ ký bảo mật theo buổi học, mã cũ tự động hết hiệu lực.</span>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

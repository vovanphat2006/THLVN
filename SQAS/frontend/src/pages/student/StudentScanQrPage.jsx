import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Flashlight,
  GraduationCap,
  Hash,
  ImageUp,
  Keyboard,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import { useToast } from '../../context/ToastContext';
import api, { getErrorMessage } from '../../services/api';
import {
  ATTENDANCE_STATUS_META,
  SESSION_STATUS_META,
  formatVnDate,
  formatVnTime,
  getAttendanceMethodLabel,
  getSessionTypeLabel,
} from '../../utils/formatters';

export default function StudentScanQrPage() {
  const toast = useToast();
  const scannerRef = useRef(null);
  const submittingRef = useRef(false);
  const codeInputRef = useRef(null);

  const [scanning, setScanning] = useState(false);
  const [cameras, setCameras] = useState([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [cameraError, setCameraError] = useState('');

  const [sessionCode, setSessionCode] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [todayItems, setTodayItems] = useState([]);
  const [rotationSeconds, setRotationSeconds] = useState(45);
  const [loadingToday, setLoadingToday] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [geoInfo, setGeoInfo] = useState({ status: 'idle', accuracy: null });
  const [qrWindowRemaining, setQrWindowRemaining] = useState(45);

  const loadTodayCheckins = useCallback(async () => {
    setLoadingToday(true);
    try {
      const res = await api.get('/student/today-checkins');
      setTodayItems(res.data.data.items || []);
      if (res.data.data.rotationSeconds) {
        setRotationSeconds(res.data.data.rotationSeconds);
      }
    } catch {
      // ignore
    } finally {
      setLoadingToday(false);
    }
  }, []);

  useEffect(() => {
    loadTodayCheckins();
  }, [loadTodayCheckins]);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    const updateTick = () => {
      const period = Math.max(30, Number(rotationSeconds || 45));
      const elapsed = Math.floor((Date.now() / 1000) % period);
      setQrWindowRemaining(period - elapsed);
    };
    updateTick();
    const timer = setInterval(updateTick, 1000);
    return () => clearInterval(timer);
  }, [rotationSeconds]);

  const checkLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoInfo({ status: 'unsupported', accuracy: null });
      return;
    }
    setGeoInfo({ status: 'checking', accuracy: null });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoInfo({
          status: 'ready',
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      () => {
        setGeoInfo({ status: 'denied', accuracy: null });
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
    );
  }, []);

  const toggleTorch = async () => {
    if (!scanning || !scannerRef.current) {
      toast.info('Vui lòng bật camera trước khi dùng đèn flash.');
      return;
    }
    const next = !torchOn;
    try {
      await scannerRef.current.applyVideoConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      toast.warning('Thiết bị hoặc trình duyệt hiện tại không hỗ trợ điều khiển đèn flash.');
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const submitCheckin = useCallback(
    async (payloadBody) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setResult(null);

      try {
        const res = await api.post('/student/checkin', payloadBody);
        const payload = res.data;
        setResult({
          ok: true,
          message: payload.message || 'Điểm danh thành công',
          data: payload.data,
        });
        toast.success(payload.message || 'Điểm danh thành công');
        setSessionCode('');
        await stopCamera();
        await loadTodayCheckins();
      } catch (err) {
        const msg = getErrorMessage(err, 'Mã QR không hợp lệ');
        const code = err?.response?.data?.code || 'ERROR';
        setResult({
          ok: false,
          code,
          message: msg,
        });
        toast.error(msg);
      } finally {
        setSubmitting(false);
        setTimeout(() => {
          submittingRef.current = false;
        }, 900);
      }
    },
    [loadTodayCheckins, stopCamera, toast]
  );

  const submitQrToken = useCallback(
    async (tokenText) => {
      if (!tokenText || !tokenText.trim()) {
        setResult({ ok: false, code: 'QR_INVALID', message: 'Mã QR không hợp lệ' });
        return;
      }
      await submitCheckin({ qrToken: tokenText.trim() });
    },
    [submitCheckin]
  );

  const handleSessionCodeSubmit = async (e) => {
    e.preventDefault();
    const cleaned = sessionCode.trim().toUpperCase();
    if (!cleaned) {
      setResult({
        ok: false,
        code: 'SESSION_CODE_INVALID',
        message: 'Vui lòng nhập mã buổi học 6 ký tự (VD: SQ-A1B2).',
      });
      return;
    }
    await submitCheckin({ sessionCode: cleaned });
  };

  const startCamera = async (idx = cameraIndex) => {
    setCameraError('');
    setResult(null);
    await stopCamera();

    try {
      const devices = await Html5Qrcode.getCameras();
      if (!devices || devices.length === 0) {
        setCameraError('Không tìm thấy camera trên thiết bị. Bạn có thể nhập mã buổi học 6 ký tự hoặc quét từ ảnh.');
        return;
      }
      setCameras(devices);

      let selectedIdx = idx;
      if (idx === 0 && devices.length > 1) {
        const backIdx = devices.findIndex((d) => /back|rear|environment/i.test(d.label));
        if (backIdx >= 0) selectedIdx = backIdx;
      }
      setCameraIndex(selectedIdx);

      const html5Qr = new Html5Qrcode('sqas-qr-reader');
      scannerRef.current = html5Qr;

      await html5Qr.start(
        devices[selectedIdx].id,
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          submitQrToken(decodedText);
        },
        () => {}
      );
      setScanning(true);
    } catch {
      setCameraError(
        'Không thể truy cập camera. Vui lòng cấp quyền camera trên trình duyệt (HTTPS hoặc localhost) hoặc nhập mã buổi học.'
      );
      setScanning(false);
    }
  };

  const switchCamera = async () => {
    if (cameras.length <= 1) return;
    const nextIdx = (cameraIndex + 1) % cameras.length;
    await startCamera(nextIdx);
  };

  const handleScanImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const tempScanner = new Html5Qrcode('sqas-qr-file-helper');
      const decoded = await tempScanner.scanFile(file, true);
      await tempScanner.clear();
      await submitQrToken(decoded);
    } catch {
      toast.error('Không đọc được mã QR từ ảnh đã chọn.');
    } finally {
      e.target.value = '';
    }
  };

  const activeSession = useMemo(() => {
    return (
      todayItems.find((i) => i.runtimeStatus === 'active') ||
      todayItems.find((i) => i.runtimeStatus === 'upcoming') ||
      todayItems[0] ||
      null
    );
  }, [todayItems]);

  return (
    <AppShell
      title="Điểm danh & Quét QR"
      subtitle="Quét mã QR động từ màn hình giảng viên hoặc nhập mã buổi học 6 ký tự (SQ-XXXX)."
      breadcrumb={[{ label: 'Điểm danh & Quét QR' }]}
      actions={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-brand-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          KẾT NỐI REALTIME: ON-AIR
        </span>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Cổng quét mã & Xác thực */}
        <div className="card p-5 sm:p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Cổng quét mã &amp; Xác thực</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Sẵn sàng
            </span>
          </div>

          <div className="relative overflow-hidden rounded-2xl bg-[#071528] min-h-[260px] flex flex-col items-center justify-center">
            <div id="sqas-qr-reader" className="w-full" />
            <div id="sqas-qr-file-helper" className="hidden" />
            {!scanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 mb-3">
                  <Camera className="h-7 w-7 text-sky-300" />
                </div>
                <p className="text-sm font-semibold">Camera sẵn sàng – Căn chỉnh mã QR vào khung</p>
                <p className="mt-1 text-xs text-slate-300 max-w-xs">
                  Nhấn &quot;Bật camera quét QR&quot; hoặc nhập mã buổi học 6 ký tự bên dưới.
                </p>
                <button type="button" onClick={() => startCamera(cameraIndex)} className="btn-primary mt-4">
                  <Camera className="h-4 w-4" />
                  Bật camera quét QR
                </button>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {scanning ? (
              <>
                <button type="button" onClick={stopCamera} className="btn-secondary flex-1">
                  <CameraOff className="h-4 w-4" />
                  Tắt camera
                </button>
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`btn-secondary ${torchOn ? 'border-amber-300 bg-amber-50 text-amber-700' : ''}`}
                >
                  <Flashlight className="h-4 w-4" />
                  {torchOn ? 'Tắt đèn' : 'Đèn flash'}
                </button>
                {cameras.length > 1 && (
                  <button type="button" onClick={switchCamera} className="btn-secondary">
                    <RefreshCw className="h-4 w-4" />
                    Chuyển Camera Trước / Sau
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={() => startCamera(cameraIndex)} className="btn-primary flex-1">
                <Camera className="h-4 w-4" />
                Mở camera
              </button>
            )}

            <label className="btn-secondary cursor-pointer">
              <ImageUp className="h-4 w-4" />
              Quét từ ảnh
              <input type="file" accept="image/*" onChange={handleScanImageFile} className="hidden" />
            </label>

            <button type="button" onClick={() => setShowManual((v) => !v)} className="btn-secondary">
              <Keyboard className="h-4 w-4" />
              Chuỗi QR
            </button>
          </div>

          {/* 6-character Session Code Check-in (TC_12) */}
          <form
            onSubmit={handleSessionCodeSubmit}
            className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <label htmlFor="sessionCodeInput" className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Hash className="h-4 w-4 text-brand-600" />
                Mã buổi học (6 ký tự)
              </label>
              <span className="text-[11px] text-slate-500">Giảng viên đọc trực tiếp</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={codeInputRef}
                id="sessionCodeInput"
                type="text"
                maxLength={10}
                value={sessionCode}
                onChange={(e) => setSessionCode(e.target.value.toUpperCase())}
                placeholder="VD: SQ-A1B2"
                className="input-field py-2.5 font-mono font-bold uppercase tracking-wider"
              />
                <button type="submit" disabled={submitting} className="btn-primary py-2.5 shrink-0">
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Đang xác nhận...' : 'Xác nhận điểm danh ngay'}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white/90 px-3 py-2.5 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <LocateFixed className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                <div>
                  <div className="font-bold text-slate-800">
                    Vị trí hiện tại của thiết bị{activeSession?.room ? ` — Phòng ${activeSession.room}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {geoInfo.status === 'ready'
                      ? `Độ lệch GPS: ±${geoInfo.accuracy} mét`
                      : geoInfo.status === 'checking'
                      ? 'Đang xác định tọa độ thiết bị...'
                      : geoInfo.status === 'denied'
                      ? 'Chưa cấp quyền vị trí (không bắt buộc khi điểm danh QR)'
                      : 'Nhấn Kiểm tra GPS để đối chiếu phạm vi phòng học'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {geoInfo.status === 'ready' && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                      geoInfo.accuracy <= 100
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {geoInfo.accuracy <= 100 ? 'Khớp phòng' : 'Ngoài vùng'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={checkLocation}
                  className="font-bold text-brand-600 hover:underline shrink-0"
                >
                  {geoInfo.status === 'ready' ? 'Kiểm tra lại' : 'Kiểm tra GPS'}
                </button>
              </div>
            </div>
          </form>

          {showManual && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQrToken(manualToken);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
            >
              <label className="block text-xs font-semibold text-slate-700">
                Dán chuỗi mã QR động (khi thiết bị không dùng camera)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="SQAS1...."
                  className="input-field py-2 text-xs font-mono"
                />
                <button type="submit" disabled={submitting} className="btn-primary py-2 text-xs shrink-0">
                  Xác nhận
                </button>
              </div>
            </form>
          )}

          {/* Result banner */}
          {result && (
            <div
              role="status"
              className={`rounded-2xl border p-4 flex items-start gap-3 ${
                result.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="h-6 w-6 text-rose-600 shrink-0" />
              )}
              <div>
                <div className="text-sm font-bold">{result.message}</div>
                {result.ok && result.data && (
                  <div className="mt-1 text-xs text-emerald-800">
                    Lớp {result.data.classCode} — {result.data.subjectName} · Ghi nhận lúc{' '}
                    <strong>{result.data.checkedInTime}</strong>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-sky-50/70 border border-sky-100 p-4 text-xs text-slate-600 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-brand-600" />
              Hướng dẫn điểm danh hợp lệ
            </div>
            <p>
              <strong>1. Quét trực tiếp mã QR động</strong> trên màn hình giảng viên. Mã QR tự đổi chu kỳ sau mỗi{' '}
              <strong>{rotationSeconds} giây</strong>.
            </p>
            <p>
              <strong>2. Mỗi tài khoản chỉ điểm danh 1 lần / buổi</strong>, ảnh chụp mã cũ không thể sử dụng lại.
            </p>
            <p>
              <strong>3. Gặp sự cố thiết bị?</strong> Nhập mã buổi học 6 ký tự hoặc báo giảng viên điểm danh bổ sung.
            </p>
          </div>
        </div>

        {/* Right: Active Session Card + Today's Check-in History (SQAS-IF-004) */}
        <div className="lg:col-span-6 space-y-5">
          {activeSession && (
            <div className="card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                    Thông tin buổi học
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                    {activeSession.subject_name} ({activeSession.class_code})
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {activeSession.credits && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                      {activeSession.credits} Tín chỉ
                    </span>
                  )}
                  <span className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 text-xs font-bold text-brand-700">
                    {getSessionTypeLabel(activeSession.session_type)}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                      SESSION_STATUS_META[activeSession.runtimeStatus]?.badgeClass || ''
                    }`}
                  >
                    {SESSION_STATUS_META[activeSession.runtimeStatus]?.label}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="text-slate-400 font-semibold flex items-center gap-1">
                    <GraduationCap className="h-3.5 w-3.5" /> Giảng viên phụ trách
                  </div>
                  <div className="mt-1 font-bold text-slate-900">{activeSession.lecturer_name}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="text-slate-400 font-semibold flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> Địa điểm giảng đường
                  </div>
                  <div className="mt-1 font-bold text-slate-900">Phòng {activeSession.room || 'Chưa xếp'}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="text-slate-400 font-semibold flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> Khung giờ ca học
                  </div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatVnTime(activeSession.start_time)} – {formatVnTime(activeSession.end_time)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="text-slate-400 font-semibold flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" /> Ngày học hiện tại
                  </div>
                  <div className="mt-1 font-bold text-slate-900">{formatVnDate(activeSession.start_time)}</div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 p-3 text-xs flex items-center justify-between">
                  <span className="text-slate-500 font-semibold">Chu kỳ làm mới mã ({rotationSeconds}s)</span>
                  <span className="rounded-md bg-sky-50 px-2.5 py-1 font-bold text-brand-700 tabular-nums">
                    Đổi sau {qrWindowRemaining} giây
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3 text-xs flex items-center justify-between">
                  <span className="text-slate-500 font-semibold inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> Quân số hiện tại
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {activeSession.attended_count ?? 0} / {activeSession.total_students ?? 0} Sinh viên
                  </span>
                </div>
              </div>

              {activeSession.runtimeStatus === 'active' && activeSession.studentStatus !== 'present' && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-rose-800">
                    <AlertTriangle className="h-4.5 w-4.5 text-rose-600 shrink-0" />
                    <div>
                      <div className="font-bold">Bạn chưa điểm danh ca học này</div>
                      <div>Hướng camera quét mã trên bảng hoặc nhập mã buổi học 6 ký tự.</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => codeInputRef.current?.focus()}
                    className="btn-secondary py-1.5 px-3 text-xs shrink-0"
                  >
                    Điểm danh ngay
                  </button>
                </div>
              )}

              {activeSession.studentStatus === 'present' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-800 font-semibold">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                  <span>
                    Bạn đã điểm danh ca học này
                    {activeSession.checked_in_at ? ` lúc ${formatVnTime(activeSession.checked_in_at, true)}` : ''}.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Today's check-in history */}
          <div className="card p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Lịch sử điểm danh trong ngày</h2>
                <p className="text-xs text-slate-500">Tự động cập nhật ngay sau khi quét mã hợp lệ</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={loadTodayCheckins} className="btn-secondary py-1.5 px-3 text-xs">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Làm mới
                </button>
                <Link
                  to="/student/attendance"
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline"
                >
                  Toàn bộ học kỳ
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {loadingToday ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải dữ liệu...</div>
            ) : todayItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">Hôm nay bạn chưa có buổi học nào</div>
            ) : (
              <div className="mt-4 space-y-3">
                {todayItems.map((item) => {
                  const sessMeta = SESSION_STATUS_META[item.runtimeStatus] || SESSION_STATUS_META.upcoming;
                  const attMeta = ATTENDANCE_STATUS_META[item.studentStatus] || ATTENDANCE_STATUS_META.undetermined;
                  return (
                    <div
                      key={item.session_id}
                      className="rounded-xl border border-slate-200/80 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                            {item.class_code}
                          </span>
                          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${sessMeta.badgeClass}`}>
                            {sessMeta.label}
                          </span>
                        </div>
                        <div className="mt-1.5 text-sm font-bold text-slate-900">{item.subject_name}</div>
                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatVnTime(item.start_time)} – {formatVnTime(item.end_time)}
                          </span>
                          <span>Phòng {item.room || '--'}</span>
                          <span>GV: {item.lecturer_name}</span>
                        </div>
                      </div>

                      <div className="text-left sm:text-right">
                        <span className={`inline-block rounded-full border px-3 py-1 text-xs font-bold ${attMeta.badgeClass}`}>
                          {attMeta.label}
                        </span>
                        {item.checked_in_at && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Lúc {formatVnTime(item.checked_in_at, true)} ({getAttendanceMethodLabel(item.method)})
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

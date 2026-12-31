import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogIn,
  QrCode,
  Radio,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../services/api';
import { getRoleHomePath } from '../../utils/formatters';

export default function LoginPage() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(getRoleHomePath(user.role), { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!username.trim() || !password) {
      setErrorMessage('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(username.trim(), password);
      toast.success(`Chào mừng ${loggedUser.full_name} đã đăng nhập!`);
      navigate(getRoleHomePath(loggedUser.role), { replace: true });
    } catch (err) {
      const msg = getErrorMessage(err, 'Tên đăng nhập hoặc mật khẩu không đúng');
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white">
      {/* Left Panel: Brand & System Showcase (SQAS-IF-001) */}
      <div className="relative overflow-hidden lg:col-span-6 bg-[#071528] text-white flex flex-col justify-between p-8 sm:p-12 lg:p-14">
        {/* Subtle atmospheric lighting & grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(12,146,231,0.28),transparent_48%),radial-gradient(circle_at_85%_85%,rgba(16,185,129,0.16),transparent_45%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.1] bg-[linear-gradient(to_right,#38bdf8_1px,transparent_1px),linear-gradient(to_bottom,#38bdf8_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_50%,#000_40%,transparent_100%)]"
        />

        {/* Top Logo & Unit */}
        <div className="relative flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-brand-600 text-white shadow-lg shadow-sky-500/30">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight text-white leading-none">SQAS</div>
              <div className="mt-1 text-xs font-medium text-slate-300">Khoa Công nghệ Thông tin</div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Trực tuyến
          </span>
        </div>

        {/* Center Hero */}
        <div className="relative my-10 lg:my-0 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Trường Đại học Quy Nhơn
          </div>

          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[40px] lg:leading-[1.16]">
            Điểm danh bằng mã QR động —{' '}
            <span className="bg-gradient-to-r from-sky-300 to-cyan-200 bg-clip-text text-transparent">
              nhanh, chính xác, chống gian lận.
            </span>
          </h1>

          <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-slate-300">
            Hệ thống quản lý lớp học, buổi học, điểm danh thời gian thực và thống kê chuyên cần dành cho sinh viên,
            giảng viên và quản trị viên.
          </p>

          {/* Authentic Interactive Live QR Architecture Showcase */}
          <div className="mt-8 rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.08] to-white/[0.03] p-5 backdrop-blur-md shadow-2xl">
            <div className="flex items-center gap-4">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white p-2.5 shadow-lg">
                <QrCode className="h-14 w-14 text-[#071528]" />
                <span className="animate-scan-beam pointer-events-none absolute inset-x-2 top-1/2 h-0.5 rounded-full bg-sky-500 shadow-[0_0_10px_#0ea5e9]" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">Mã QR động tự làm mới</span>
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-200">
                    Chu kỳ 45s
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>Chống điểm danh hộ, tự hết hạn khi kết thúc ca học</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <Radio className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  <span>Đồng bộ danh sách điểm danh theo thời gian thực</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="text-base font-extrabold text-sky-300">HMAC-SHA256</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Ký số chống giả mạo</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="text-base font-extrabold text-emerald-300">&le; 2 giây</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Phản hồi điểm danh</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="text-base font-extrabold text-amber-300">3 Vai trò</div>
              <div className="text-[11px] text-slate-400 mt-0.5">SV · GV · Quản trị</div>
            </div>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-slate-400">
          <span className="font-mono tracking-wide">Student QR Attendance System</span>
          <span>Phiên bản 2.0 · UTC+7</span>
        </div>
      </div>

      {/* Right Panel: Clean Authentic Login Form */}
      <div className="lg:col-span-6 flex flex-col justify-center bg-[#f8fafc] px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Đăng nhập</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Nhập tài khoản được Khoa Công nghệ Thông tin cấp để truy cập hệ thống.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-elevated">
            {errorMessage && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5" />
                <span className="font-medium">{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="username" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setErrorMessage('');
                      setUsername(e.target.value);
                    }}
                    placeholder="Nhập tên đăng nhập"
                    className="input-field pl-10 py-3 bg-slate-50/70 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="password" className="block text-sm font-semibold text-slate-700">
                    Mật khẩu
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-xs font-semibold text-brand-600 hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setErrorMessage('');
                      setPassword(e.target.value);
                    }}
                    placeholder="Nhập mật khẩu"
                    className="input-field pl-10 pr-10 py-3 bg-slate-50/70 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-sky-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-600/25 transition hover:from-brand-700 hover:to-sky-600 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:opacity-50"
              >
                <LogIn className="h-4.5 w-4.5" />
                {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
              </button>
            </form>
          </div>

          <p className="mt-8 text-center text-xs text-slate-400">
            © {new Date().getFullYear()} SQAS · Khoa Công nghệ Thông tin — Trường Đại học Quy Nhơn
          </p>
        </div>
      </div>

      {/* Modal Quên mật khẩu */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-elevated border border-slate-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-brand-600">
                  <Info className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Hỗ trợ cấp lại mật khẩu</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Vui lòng liên hệ trực tiếp Quản trị viên hệ thống (Khoa Công nghệ Thông tin) để xác minh thông tin và cấp
              lại mật khẩu mới cho tài khoản của bạn.
            </p>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setShowForgotModal(false)} className="btn-primary">
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

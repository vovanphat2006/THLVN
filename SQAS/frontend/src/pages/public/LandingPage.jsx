import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  QrCode,
  Radio,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../utils/formatters';

export default function LandingPage() {
  const { user } = useAuth();

  const highlights = [
    {
      icon: QrCode,
      title: 'Mã QR động đổi mỗi 45 giây',
      desc: 'Mã QR tự động làm mới định kỳ bằng chữ ký HMAC-SHA256 gắn với buổi học và dấu thời gian, vô hiệu hóa ảnh chụp màn hình cũ.',
      color: 'bg-sky-50 text-sky-600 border-sky-100',
    },
    {
      icon: ShieldCheck,
      title: 'Chống điểm danh hộ tuyệt đối',
      desc: 'Kiểm tra sinh viên thuộc danh sách lớp, thời gian hiệu lực buổi học và ràng buộc duy nhất một lần điểm danh mỗi buổi ở mức CSDL.',
      color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    },
    {
      icon: Radio,
      title: 'Theo dõi danh sách Realtime',
      desc: 'Giảng viên quan sát danh sách sinh viên Đã điểm danh / Chưa điểm danh cập nhật tức thì qua WebSocket mà không cần tải lại trang.',
      color: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    },
    {
      icon: FileSpreadsheet,
      title: 'Thống kê & Xuất báo cáo Excel',
      desc: 'Tổng hợp số buổi có mặt, vắng, có phép và tỷ lệ chuyên cần theo lớp học phần, xuất báo cáo Excel/CSV nhanh chóng và chính xác.',
      color: 'bg-amber-50 text-amber-600 border-amber-100',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">SQAS</span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium text-slate-500 border-l border-slate-200 pl-2">
                Khoa Công nghệ Thông tin — ĐH Quy Nhơn
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to={getRoleHomePath(user.role)} className="btn-primary">
                Vào trang làm việc
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link to="/login" className="btn-primary">
                Đăng nhập hệ thống
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 text-white">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/15 px-3.5 py-1.5 text-xs font-semibold text-sky-200">
                <Clock className="h-3.5 w-3.5" />
                Student QR Attendance System · Phiên bản 2.0
              </div>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-tight">
                Điểm danh sinh viên bằng{' '}
                <span className="text-sky-300">mã QR động</span> nhanh chóng, chính xác
              </h1>
              <p className="mt-5 max-w-2xl text-base text-slate-200 leading-relaxed sm:text-lg">
                Giải pháp số hóa quy trình điểm danh trên nền web cho giảng đường đại học: tự động xoay vòng mã QR mỗi
                45 giây, cập nhật danh sách theo thời gian thực, quản lý đơn xin phép nghỉ và xuất thống kê chuyên cần
                chỉ với một cú nhấp chuột.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={user ? getRoleHomePath(user.role) : '/login'}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-brand-900 shadow-lg transition hover:bg-sky-50"
                >
                  {user ? 'Truy cập bảng điều khiển' : 'Đăng nhập ngay'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/15"
                >
                  Tìm hiểu tính năng
                </a>
              </div>
              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/15 pt-6 max-w-lg">
                <div>
                  <div className="text-2xl font-extrabold text-sky-300">45 giây</div>
                  <div className="text-xs text-slate-300">Chu kỳ đổi mã QR</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-emerald-300">≤ 2 giây</div>
                  <div className="text-xs text-slate-300">Phản hồi điểm danh</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-amber-300">100+ SV</div>
                  <div className="text-xs text-slate-300">Quét đồng thời / buổi</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md shadow-2xl">
                <div className="rounded-2xl bg-white p-6 text-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-brand-600">
                        Quy trình 3 bước
                      </div>
                      <div className="text-base font-bold text-slate-900">Trải nghiệm trên mọi thiết bị</div>
                    </div>
                    <Smartphone className="h-6 w-6 text-brand-600" />
                  </div>
                  <div className="mt-4 space-y-4">
                    {[
                      {
                        step: '01',
                        title: 'Giảng viên mở buổi học',
                        desc: 'Hệ thống sinh mã QR lớn chiếu lên màn hình, tự đổi mỗi 45 giây.',
                      },
                      {
                        step: '02',
                        title: 'Sinh viên quét QR bằng điện thoại',
                        desc: 'Trình duyệt mở camera, xác thực mã hợp lệ và ghi nhận ngay tức thì.',
                      },
                      {
                        step: '03',
                        title: 'Theo dõi Realtime & Thống kê',
                        desc: 'Danh sách tự động cập nhật; giảng viên duyệt phép và xuất báo cáo Excel.',
                      },
                    ].map((item) => (
                      <div key={item.step} className="flex items-start gap-3.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-xs font-extrabold text-brand-700">
                          {item.step}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-slate-800">{item.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Highlights */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Tính năng nổi bật</span>
          <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Thiết kế chuyên biệt cho giảng dạy & quản lý chuyên cần
          </h2>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Đáp ứng đầy đủ nghiệp vụ cho 3 nhóm người dùng: Sinh viên, Giảng viên và Quản trị viên.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map((h) => {
            const Icon = h.icon;
            return (
              <div key={h.title} className="card p-6 transition hover:-translate-y-0.5 hover:shadow-elevated">
                <div className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border ${h.color}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{h.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{h.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Role cards */}
        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {[
            {
              icon: Smartphone,
              role: 'Dành cho Sinh viên',
              items: [
                'Xem thời khóa biểu & trạng thái điểm danh từng buổi',
                'Quét mã QR động nhanh bằng camera điện thoại',
                'Theo dõi lịch sử điểm danh & tỷ lệ chuyên cần theo môn',
                'Gửi đơn xin phép nghỉ trực tuyến kèm tệp minh chứng',
              ],
            },
            {
              icon: Users,
              role: 'Dành cho Giảng viên',
              items: [
                'Tạo lớp học & nhập danh sách sinh viên từ file Excel',
                'Hiển thị mã QR động toàn màn hình tự đổi mỗi 45 giây',
                'Theo dõi danh sách Đã / Chưa điểm danh theo thời gian thực',
                'Điểm danh thủ công, duyệt đơn nghỉ & xuất báo cáo Excel',
              ],
            },
            {
              icon: BarChart3,
              role: 'Dành cho Quản trị viên',
              items: [
                'Quản lý tài khoản giảng viên, sinh viên & import Excel',
                'Quản lý danh mục môn học, lớp học phần và học kỳ',
                'Phân quyền linh hoạt theo 3 vai trò với hiệu lực tức thì',
                'Sao lưu cơ sở dữ liệu an toàn & ghi nhận nhật ký hệ thống',
              ],
            },
          ].map((box) => {
            const Icon = box.icon;
            return (
              <div key={box.role} className="card p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{box.role}</h3>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-600">
                  {box.items.map((text) => (
                    <li key={text} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <div className="font-bold text-slate-900">
              Khoa Công nghệ Thông tin – Trường Đại học Quy Nhơn
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Hệ thống điểm danh sinh viên bằng mã QR động (SQAS)
            </div>
          </div>
          <div className="text-xs text-slate-500 sm:text-right">
            <div>Phát triển bởi <strong className="text-slate-700">IT Solution</strong></div>
            <div className="mt-0.5">© {new Date().getFullYear()} SQAS. Bảo lưu mọi quyền.</div>
          </div>
        </div>
      </footer>
    </div>
  );
}

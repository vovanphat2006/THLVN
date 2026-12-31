# SQAS — Student QR Attendance System

Hệ thống điểm danh sinh viên bằng mã QR động trên nền tảng web (đồ án Khoa Công nghệ Thông tin – Trường Đại học Quy Nhơn & IT Solution).

## 1. Công nghệ sử dụng
- **Frontend:** React 18 + Vite + Tailwind CSS + Lucide Icons + `html5-qrcode` (quét camera điện thoại) + `qrcode.react` + SheetJS (`xlsx`).
- **Backend:** Node.js + Express + WebSocket (`ws`) + `bcryptjs` + `jsonwebtoken` + `multer` + `xlsx`.
- **Cơ sở dữ liệu:** MySQL 8.0+ (UTF8MB4, múi giờ `Asia/Ho_Chi_Minh` UTC+7).
- **Realtime:** WebSocket (`/ws`) kết nối theo từng buổi học, tự động kết nối lại và đồng bộ khi mất mạng (kèm cơ chế fallback polling mỗi 3 giây khi WebSocket bị gián đoạn).

## 2. Cấu trúc thư mục
```text
SQAS/
├── database/
│   ├── schema.sql          # Script tạo CSDL & 11 bảng (ràng buộc unique, FK, index)
│   └── seed.sql            # Dữ liệu danh mục mẫu (Học kỳ & Môn học)
├── backend/
│   ├── src/
│   │   ├── config/         # Cấu hình env & MySQL pool
│   │   ├── controllers/    # Xử lý nghiệp vụ theo UC-01..UC-14
│   │   ├── middlewares/    # Xác thực JWT, phân quyền 3 vai trò, upload, xử lý lỗi
│   │   ├── routes/         # Định tuyến REST API
│   │   ├── services/       # WebSocket Hub, Audit Log, Thông báo
│   │   └── utils/          # Sinh/kiểm tra QR HMAC, thống kê chuyên cần, UTC+7
│   └── scripts/
│       └── seedAdmin.js    # Khởi tạo tài khoản Quản trị viên từ .env
├── frontend/
│   └── src/
│       ├── components/     # AppShell, DataTable, ConfirmDialog
│       ├── context/        # AuthContext, ToastContext
│       ├── pages/          # Public, Student, Lecturer, Admin, Shared
│       ├── services/       # Axios client & download blob
│       └── styles/         # Tailwind CSS & Be Vietnam Pro font
├── tests/                  # Kiểm thử đơn vị & tích hợp (100 SV đồng thời)
├── .env.example            # Mẫu biến môi trường (không chứa thông tin thật)
└── README.md
```

## 3. Hướng dẫn cài đặt & chạy hệ thống (Windows 10+ / Linux / macOS)

### Bước 1: Chuẩn bị môi trường
- Cài đặt **Node.js** phiên bản `>= 20.x` (khuyến nghị Node 22/24 LTS).
- Cài đặt **MySQL Server 8.0+** và đảm bảo dịch vụ MySQL đang chạy.

### Bước 2: Tạo cấu hình `.env`
Sao chép file mẫu `.env.example` thành `.env` tại thư mục gốc `SQAS/`:
```bash
cp .env.example .env
```
Mở file `.env` và điền thông tin thực tế:
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET`, `QR_HMAC_SECRET` (chuỗi ngẫu nhiên tối thiểu 32 ký tự)
- `QR_ROTATION_SECONDS=45` (nằm trong khoảng `30` – `60` giây, mặc định `45`)
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_FULLNAME` (dùng để khởi tạo tài khoản quản trị đầu tiên)

### Bước 3: Khởi tạo Cơ sở dữ liệu MySQL
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

### Bước 4: Cài đặt thư viện và tạo tài khoản Quản trị viên đầu tiên
```bash
cd backend
npm install
npm run seed:admin
```
> Script `seed:admin` đọc thông tin từ `.env`, băm mật khẩu bằng `bcryptjs` và lưu tài khoản quản trị viên đầu tiên vào bảng `users`. Không có bất kỳ mật khẩu hay tài khoản mẫu nào hiển thị trên giao diện.

### Bước 5: Khởi động Backend & Frontend
Mở 2 cửa sổ terminal tại thư mục `SQAS/`:

**Terminal 1 (Backend API + WebSocket):**
```bash
cd backend
npm run dev
```
Backend chạy mặc định tại `http://localhost:5000`.

**Terminal 2 (Frontend Vite React):**
```bash
cd frontend
npm install
npm run dev
```
Frontend chạy mặc định tại `http://localhost:5173` (có proxy `/api` và `/ws` tới cổng `5000`).

> **Lưu ý khi thử nghiệm quét QR bằng camera điện thoại:** Trình duyệt di động yêu cầu HTTPS (hoặc `localhost`) để cấp quyền camera. Nếu kiểm thử trên máy tính/LAN không có HTTPS, bạn có thể dùng nút **"Quét từ ảnh"** hoặc **"Nhập chuỗi QR"** trên màn hình sinh viên, hoặc truy cập qua tunnel HTTPS (ví dụ Cloudflare Tunnel / ngrok).

## 4. Hướng dẫn chạy web bằng XAMPP (macOS & Windows)

SQAS sử dụng **MySQL** làm cơ sở dữ liệu và **Node.js (Express + WebSocket)** làm API/Realtime server, do đó kết hợp rất mượt với **XAMPP**:

### Cách 1 (Khuyên dùng — Dùng MySQL + phpMyAdmin của XAMPP)
1. Mở **XAMPP Control Panel** (Windows) hoặc **XAMPP Manager (`manager-osx`)** (macOS) → bấm **Start** cho **MySQL Database** (cổng `3306`) và **Apache** (nếu muốn mở `http://localhost/phpmyadmin`).
2. Kiểm tra file `.env` ở thư mục gốc `SQAS/`:
   ```env
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=sqas_app
   ```
   *(Mặc định XAMPP `root` không có mật khẩu; nếu bạn đặt mật khẩu cho MySQL trong XAMPP thì điền vào `DB_PASSWORD`)*.
3. Nạp CSDL & tài khoản mẫu vào MySQL của XAMPP (chỉ cần chạy lần đầu — hoặc mở `http://localhost/phpmyadmin` tạo DB `sqas_app` rồi Import lần lượt `database/schema.sql`, `database/seed.sql` và `database/seed_accounts.sql`):
   - **macOS:**
     ```bash
     /Applications/XAMPP/xamppfiles/bin/mysql -u root < database/schema.sql
     /Applications/XAMPP/xamppfiles/bin/mysql -u root < database/seed.sql
     /Applications/XAMPP/xamppfiles/bin/mysql -u root < database/seed_accounts.sql
     ```
   - **Windows (CMD/Git Bash):**
     ```bash
     C:\xampp\mysql\bin\mysql.exe -u root < database\schema.sql
     C:\xampp\mysql\bin\mysql.exe -u root < database\seed.sql
     C:\xampp\mysql\bin\mysql.exe -u root < database\seed_accounts.sql
     ```
   > Mọi tài khoản & mật khẩu mẫu đều nằm riêng trong file `database/seed_accounts.sql` (nạp vào MySQL trên XAMPP) — không hiển thị trên màn hình Đăng nhập.
4. Khởi chạy toàn bộ ứng dụng từ thư mục `SQAS/`:
   ```bash
   npm start
   ```
   *(Hoặc trên macOS nhấp đúp `Chay_SQAS.command`)*. Script sẽ tự kết nối MySQL của XAMPP, khởi tạo dữ liệu mẫu và mở trình duyệt tại `http://localhost:5173`.

### Cách 2 (Chạy Web Production qua Apache của XAMPP)
1. Build giao diện React thành file tĩnh trong `frontend/dist`:
   ```bash
   cd frontend && npm run build
   ```
2. Bật `mod_proxy`, `mod_proxy_http`, `mod_proxy_wstunnel`, `mod_rewrite` trong `httpd.conf` của XAMPP, thêm `Listen 8080` và dòng `Include "/Users/vanphat/Documents/THLVN/SQAS/xampp/httpd-sqas-vhost.conf"` (hoặc sửa đường dẫn tương ứng trên Windows).
3. Khởi động **MySQL + Apache** trong XAMPP, chạy Node Backend:
   ```bash
   cd backend && npm start
   ```
4. Truy cập `http://localhost:8080` trên trình duyệt (Apache phục vụ React SPA, đồng thời proxy `/api` và `/ws` về Backend `127.0.0.1:5001`).

### Cách 3 (Chạy 1 cổng duy nhất bằng Node Backend + XAMPP MySQL)
Sau khi đã bật **MySQL trong XAMPP** và build `frontend/dist`:
```bash
npm run start:single
```
Truy cập trực tiếp `http://localhost:5001` (Backend tự phục vụ cả giao diện React lẫn API & WebSocket).

## 5. Cấu hình thời gian đổi mã QR
Chỉnh biến `QR_ROTATION_SECONDS` trong file `.env` (giá trị hợp lệ từ `30` đến `60`, mặc định `45` giây), sau đó khởi động lại backend.

## 5. Chạy kiểm thử tự động
Tại thư mục gốc `SQAS/`:
```bash
node --test tests/*.test.js
```
Bộ test kiểm tra:
- Sinh và xác thực mã QR động HMAC-SHA256, hết hạn sau 45 giây, từ chối mã giả mạo.
- Tính tỷ lệ chuyên cần và quy tắc không coi buổi chưa xác định là vắng mặt (UC-10).
- Tích hợp CSDL: điểm danh 1 lần/buổi (chặn trùng QR & điểm danh tay) và kiểm thử tải **100 sinh viên điểm danh đồng thời** trong `< 2 giây`.

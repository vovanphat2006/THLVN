import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { getRoleHomePath } from './utils/formatters';

import LoginPage from './pages/public/LoginPage';
import ProfilePage from './pages/shared/ProfilePage';
import NotificationsPage from './pages/shared/NotificationsPage';

import StudentHomePage from './pages/student/StudentHomePage';
import StudentSchedulePage from './pages/student/StudentSchedulePage';
import StudentScanQrPage from './pages/student/StudentScanQrPage';
import StudentAttendancePage from './pages/student/StudentAttendancePage';
import StudentLeaveRequestsPage from './pages/student/StudentLeaveRequestsPage';

import LecturerClassesPage from './pages/lecturer/LecturerClassesPage';
import LecturerClassDetailPage from './pages/lecturer/LecturerClassDetailPage';
import LecturerSessionsPage from './pages/lecturer/LecturerSessionsPage';
import LecturerQrDisplayPage from './pages/lecturer/LecturerQrDisplayPage';
import LecturerRealtimePage from './pages/lecturer/LecturerRealtimePage';
import LecturerLeaveRequestsPage from './pages/lecturer/LecturerLeaveRequestsPage';
import LecturerReportsPage from './pages/lecturer/LecturerReportsPage';

import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminCatalogPage from './pages/admin/AdminCatalogPage';
import AdminBackupPage from './pages/admin/AdminBackupPage';
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public: Trang chủ chính là Đăng nhập */}
            <Route path="/" element={<LoginPage />} />
            <Route path="/login" element={<LoginPage />} />

            {/* Shared authenticated routes */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['student', 'lecturer', 'admin']}>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute allowedRoles={['student', 'lecturer', 'admin']}>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />

            {/* Student */}
            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentHomePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/schedule"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentSchedulePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/scan"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentScanQrPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/attendance"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentAttendancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/leave-requests"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentLeaveRequestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/notifications"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />

            {/* Lecturer */}
            <Route
              path="/lecturer"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerClassesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lecturer/classes/:id"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerClassDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lecturer/sessions"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerSessionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lecturer/sessions/:id/qr"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerQrDisplayPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lecturer/realtime"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerRealtimePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lecturer/leave-requests"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerLeaveRequestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lecturer/reports"
              element={
                <ProtectedRoute allowedRoles={['lecturer']}>
                  <LecturerReportsPage />
                </ProtectedRoute>
              }
            />

            {/* Admin */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <Navigate to="/admin/users" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/overview"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/catalog"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminCatalogPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/backup"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminBackupPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminAuditLogsPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

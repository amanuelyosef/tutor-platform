import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { PrototypeRoleSwitcher } from '@/components/layout/PrototypeRoleSwitcher';
import { ProtectedRoute } from '@/components/routing/ProtectedRoute';
import { RoleRoute } from '@/components/routing/RoleRoute';
import { AuthProvider } from '@/context/AuthContext';
import { AdminBookingsPage } from '@/pages/admin/AdminBookingsPage';
import { AdminCurriculaPage } from '@/pages/admin/AdminCurriculaPage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminRankingPage } from '@/pages/admin/AdminRankingPage';
import { AdminSafetyPage } from '@/pages/admin/AdminSafetyPage';
import { AdminVerificationsPage } from '@/pages/admin/AdminVerificationsPage';
import { ParentBookingsPage } from '@/pages/parent/ParentBookingsPage';
import { ParentChildrenPage } from '@/pages/parent/ParentChildrenPage';
import { ParentDashboardPage } from '@/pages/parent/ParentDashboardPage';
import { ParentMessagesPage } from '@/pages/parent/ParentMessagesPage';
import { ParentProgressPage } from '@/pages/parent/ParentProgressPage';
import { TutorDetailPage } from '@/pages/parent/TutorDetailPage';
import { TutorDiscoveryPage } from '@/pages/parent/TutorDiscoveryPage';
import { ForgotPasswordPage } from '@/pages/public/ForgotPasswordPage';
import { LandingPage } from '@/pages/public/LandingPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { PublicTutorDiscoveryPage } from '@/pages/public/PublicTutorDiscoveryPage';
import { RegisterPage } from '@/pages/public/RegisterPage';
import { UnauthorizedPage } from '@/pages/public/UnauthorizedPage';
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage';
import { StudentMaterialsPage } from '@/pages/student/StudentMaterialsPage';
import { StudentProgressPage } from '@/pages/student/StudentProgressPage';
import { StudentSchedulePage } from '@/pages/student/StudentSchedulePage';
import { TutorDashboardPage } from '@/pages/tutor/TutorDashboardPage';
import { TutorMessagesPage } from '@/pages/tutor/TutorMessagesPage';
import { TutorPerformancePage } from '@/pages/tutor/TutorPerformancePage';
import { TutorProfilePage } from '@/pages/tutor/TutorProfilePage';
import { TutorReportsPage } from '@/pages/tutor/TutorReportsPage';
import { TutorRequestsPage } from '@/pages/tutor/TutorRequestsPage';
import { TutorSchedulePage } from '@/pages/tutor/TutorSchedulePage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public & Auth Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/tutors" element={<PublicTutorDiscoveryPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Parent Portal (Strict RBAC) */}
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute allowedRoles={['PARENT']} />}>
              <Route path="/parent" element={<AppShell />}>
                <Route index element={<Navigate to="/parent/dashboard" replace />} />
                <Route path="dashboard" element={<ParentDashboardPage />} />
                <Route path="children" element={<ParentChildrenPage />} />
                <Route path="discover" element={<TutorDiscoveryPage />} />
                <Route path="tutors/:tutorId" element={<TutorDetailPage />} />
                <Route path="bookings" element={<ParentBookingsPage />} />
                <Route path="progress" element={<ParentProgressPage />} />
                <Route path="messages" element={<ParentMessagesPage />} />
                <Route path="*" element={<Navigate to="/parent/dashboard" replace />} />
              </Route>
            </Route>

            {/* Tutor Portal (Strict RBAC) */}
            <Route element={<RoleRoute allowedRoles={['TUTOR']} />}>
              <Route path="/tutor" element={<AppShell />}>
                <Route index element={<Navigate to="/tutor/dashboard" replace />} />
                <Route path="dashboard" element={<TutorDashboardPage />} />
                <Route path="profile" element={<TutorProfilePage />} />
                <Route path="requests" element={<TutorRequestsPage />} />
                <Route path="schedule" element={<TutorSchedulePage />} />
                <Route path="reports" element={<TutorReportsPage />} />
                <Route path="performance" element={<TutorPerformancePage />} />
                <Route path="messages" element={<TutorMessagesPage />} />
                <Route path="*" element={<Navigate to="/tutor/dashboard" replace />} />
              </Route>
            </Route>

            {/* Student Space (Strict RBAC) */}
            <Route element={<RoleRoute allowedRoles={['STUDENT']} />}>
              <Route path="/student" element={<AppShell />}>
                <Route index element={<Navigate to="/student/dashboard" replace />} />
                <Route path="dashboard" element={<StudentDashboardPage />} />
                <Route path="schedule" element={<StudentSchedulePage />} />
                <Route path="progress" element={<StudentProgressPage />} />
                <Route path="materials" element={<StudentMaterialsPage />} />
                <Route path="*" element={<Navigate to="/student/dashboard" replace />} />
              </Route>
            </Route>

            {/* Admin Console (Strict RBAC) */}
            <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
              <Route path="/admin" element={<AppShell />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboardPage />} />
                <Route path="verifications" element={<AdminVerificationsPage />} />
                <Route path="curricula" element={<AdminCurriculaPage />} />
                <Route path="bookings" element={<AdminBookingsPage />} />
                <Route path="ranking" element={<AdminRankingPage />} />
                <Route path="safety" element={<AdminSafetyPage />} />
                <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <PrototypeRoleSwitcher />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

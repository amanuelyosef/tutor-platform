import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BookOpen,
  ClipboardCheck,
  MessageSquare,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PhasePlaceholderPage } from '@/components/layout/PhasePlaceholderPage';
import { PrototypeRoleSwitcher } from '@/components/layout/PrototypeRoleSwitcher';
import { ProtectedRoute } from '@/components/routing/ProtectedRoute';
import { RoleRoute } from '@/components/routing/RoleRoute';
import { AuthProvider } from '@/context/AuthContext';
import { AdminBookingsPage } from '@/pages/admin/AdminBookingsPage';
import { AdminCurriculaPage } from '@/pages/admin/AdminCurriculaPage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminVerificationsPage } from '@/pages/admin/AdminVerificationsPage';
import { ParentBookingsPage } from '@/pages/parent/ParentBookingsPage';
import { ParentChildrenPage } from '@/pages/parent/ParentChildrenPage';
import { ParentDashboardPage } from '@/pages/parent/ParentDashboardPage';
import { TutorDetailPage } from '@/pages/parent/TutorDetailPage';
import { TutorDiscoveryPage } from '@/pages/parent/TutorDiscoveryPage';
import { ForgotPasswordPage } from '@/pages/public/ForgotPasswordPage';
import { LandingPage } from '@/pages/public/LandingPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { RegisterPage } from '@/pages/public/RegisterPage';
import { UnauthorizedPage } from '@/pages/public/UnauthorizedPage';
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage';
import { StudentSchedulePage } from '@/pages/student/StudentSchedulePage';
import { TutorDashboardPage } from '@/pages/tutor/TutorDashboardPage';
import { TutorProfilePage } from '@/pages/tutor/TutorProfilePage';
import { TutorRequestsPage } from '@/pages/tutor/TutorRequestsPage';
import { TutorSchedulePage } from '@/pages/tutor/TutorSchedulePage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public & Auth Routes */}
          <Route path="/" element={<LandingPage />} />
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
                <Route
                  path="progress"
                  element={
                    <PhasePlaceholderPage
                      title="Progress Reports & Verified Feedback"
                      phase={4}
                      icon={TrendingUp}
                      description="Visualize subject mastery trends via interactive charts and submit verified feedback after completed lessons."
                      requirements={[
                        {
                          code: 'FR-029 – FR-031',
                          text: 'Access periodic student progress summaries with time-series performance charts.',
                        },
                        {
                          code: 'FR-032',
                          text: 'View structured educational engagement observations with mandatory non-clinical disclaimers.',
                        },
                        {
                          code: 'FR-033 – FR-036',
                          text: 'Submit or update verified 6-dimension parent feedback gated by minimum completed lessons.',
                        },
                      ]}
                    />
                  }
                />
                <Route
                  path="messages"
                  element={
                    <PhasePlaceholderPage
                      title="Messages & Notifications"
                      phase={5}
                      icon={MessageSquare}
                      description="Parent-visible tutor messaging threads, notification history, and offline payment confirmation stubs."
                      requirements={[
                        {
                          code: 'Sec 3.9',
                          text: 'View booking updates, lesson reminders, and new progress report notifications.',
                        },
                        {
                          code: 'Sec 4.2',
                          text: 'Maintain full parent oversight and visibility across all tutor–student communications.',
                        },
                      ]}
                    />
                  }
                />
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
                <Route
                  path="reports"
                  element={
                    <PhasePlaceholderPage
                      title="Student Progress Reports"
                      phase={4}
                      icon={ClipboardCheck}
                      description="Submit structured periodic mastery reports and non-clinical classroom engagement observations."
                      requirements={[
                        {
                          code: 'FR-027 / FR-028',
                          text: 'Submit topics covered, mastery scores (1–5), areas of improvement, and recommendations.',
                        },
                        {
                          code: 'FR-032',
                          text: 'Record structured behavioral observations clearly labeled as non-clinical educational notes.',
                        },
                      ]}
                    />
                  }
                />
                <Route
                  path="performance"
                  element={
                    <PhasePlaceholderPage
                      title="Performance Score & Reviews"
                      phase={4}
                      icon={Award}
                      description="Inspect your composite Bayesian score breakdown and anonymized parent feedback."
                      requirements={[
                        {
                          code: 'FR-038 – FR-042',
                          text: 'View Bayesian rating, completion reliability, punctuality rate, student progress delta, and rank.',
                        },
                        {
                          code: 'Sec 3 / RBAC',
                          text: 'Read aggregated parent evaluations without exposing private reviewer controls.',
                        },
                      ]}
                    />
                  }
                />
                <Route
                  path="messages"
                  element={
                    <PhasePlaceholderPage
                      title="Parent & Student Messaging"
                      phase={5}
                      icon={MessageSquare}
                      description="Logged parent–tutor communication threads with automatic child safeguarding oversight."
                      requirements={[
                        {
                          code: 'Sec 3.9',
                          text: 'Receive booking alerts and coordinate session logistics with parents.',
                        },
                        {
                          code: 'Sec 4.2',
                          text: 'Ensure all student communications remain visible to the supervising parent.',
                        },
                      ]}
                    />
                  }
                />
                <Route path="*" element={<Navigate to="/tutor/dashboard" replace />} />
              </Route>
            </Route>

            {/* Student Space (Strict RBAC) */}
            <Route element={<RoleRoute allowedRoles={['STUDENT']} />}>
              <Route path="/student" element={<AppShell />}>
                <Route index element={<Navigate to="/student/dashboard" replace />} />
                <Route path="dashboard" element={<StudentDashboardPage />} />
                <Route path="schedule" element={<StudentSchedulePage />} />
                <Route
                  path="progress"
                  element={
                    <PhasePlaceholderPage
                      title="My Academic Progress"
                      phase={4}
                      icon={TrendingUp}
                      description="See age-appropriate summaries of your mastery milestones and tutor study recommendations."
                      requirements={[
                        {
                          code: 'FR-029 / FR-031',
                          text: 'Review topic mastery progress and study focus areas shared by your tutor.',
                        },
                      ]}
                    />
                  }
                />
                <Route
                  path="materials"
                  element={
                    <PhasePlaceholderPage
                      title="Learning Materials & Supervised Updates"
                      phase={5}
                      icon={BookOpen}
                      description="Access shared study worksheets, assignments, and parent-supervised tutor messages."
                      requirements={[
                        {
                          code: 'Sec 2.1 / 3.10',
                          text: 'View digital learning materials and assignments provided for your sessions.',
                        },
                        {
                          code: 'Sec 4.2',
                          text: 'Operate within a parent-supervised K–12 communication environment.',
                        },
                      ]}
                    />
                  }
                />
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
                <Route
                  path="ranking"
                  element={
                    <PhasePlaceholderPage
                      title="Ranking Formula & Review Moderation"
                      phase={4}
                      icon={SlidersHorizontal}
                      description="Configure Bayesian ranking weights (PO-03), audit score anomalies, and moderate flagged parent feedback."
                      requirements={[
                        {
                          code: 'FR-037',
                          text: 'Review and hide abusive or flagged parent feedback without altering lesson logs.',
                        },
                        {
                          code: 'FR-043 / FR-045',
                          text: 'Adjust scoring weights (w1–w5, prior mean C, minimum reviews m) and detect anomalies.',
                        },
                      ]}
                    />
                  }
                />
                <Route
                  path="safety"
                  element={
                    <PhasePlaceholderPage
                      title="Child Safeguarding & Audit Logs"
                      phase={5}
                      icon={AlertTriangle}
                      description="Respond to priority safety reports, enforce data-retention rules (PO-06), and inspect platform audit trails."
                      requirements={[
                        {
                          code: 'Sec 4.2 / PO-06',
                          text: 'Manage priority safeguarding conduct reports and child-protection retention settings.',
                        },
                      ]}
                    />
                  }
                />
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

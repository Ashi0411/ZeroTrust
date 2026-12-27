import { BrowserRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
import {
  ADMIN_ONLY_ROLES,
  SOC_ROLES,
  USER_DIRECTORY_ROLES,
} from './config/navigation'
import AuthProvider from './context/AuthProvider'
import ToastProvider from './context/ToastProvider'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import AccessLogsPage from './pages/AccessLogsPage'
import AccessPoliciesPage from './pages/AccessPoliciesPage'
import AccessRequestsHistoryPage from './pages/AccessRequestsHistoryPage'
import BehaviourAnalyticsPage from './pages/BehaviourAnalyticsPage'
import DashboardPage from './pages/DashboardPage'
import DeviceManagementPage from './pages/DeviceManagementPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import IamManagementPage from './pages/IamManagementPage'
import LoginPage from './pages/LoginPage'
import MfaSetupPage from './pages/MfaSetupPage'
import MfaVerifyPage from './pages/MfaVerifyPage'
import NotFoundPage from './pages/NotFoundPage'
import ProfilePage from './pages/ProfilePage'
import ProtectedResourcesPage from './pages/ProtectedResourcesPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import RiskAssessmentPage from './pages/RiskAssessmentPage'
import SecurityAlertsPage from './pages/SecurityAlertsPage'
import SecurityEventsPage from './pages/SecurityEventsPage'
import SecurityMonitoringPage from './pages/SecurityMonitoringPage'
import SettingsPage from './pages/SettingsPage'
import UserBehaviourDetailsPage from './pages/UserBehaviourDetailsPage'
import UserDetailsPage from './pages/UserDetailsPage'
import UserManagementPage from './pages/UserManagementPage'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Public Auth & Login MFA Verification Routes */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/mfa-verify" element={<MfaVerifyPage />} />
            </Route>

            {/* Protected ZeroTrust Application Routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route index element={<DashboardPage />} />

                <Route path="resources" element={<ProtectedResourcesPage />} />
                <Route path="access-requests" element={<AccessRequestsHistoryPage />} />
                <Route path="devices" element={<DeviceManagementPage />} />

                <Route element={<ProtectedRoute allowedRoles={SOC_ROLES} />}>
                  <Route path="risk" element={<RiskAssessmentPage />} />
                  <Route path="behaviour" element={<BehaviourAnalyticsPage />} />
                  <Route path="behaviour/users/:userId" element={<UserBehaviourDetailsPage />} />
                  <Route path="monitoring" element={<SecurityMonitoringPage />} />
                  <Route path="monitoring/events" element={<SecurityEventsPage />} />
                  <Route path="monitoring/alerts" element={<SecurityAlertsPage />} />
                  <Route path="logs" element={<AccessLogsPage />} />
                  <Route path="policies" element={<AccessPoliciesPage />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={USER_DIRECTORY_ROLES} />}>
                  <Route path="users" element={<UserManagementPage />} />
                  <Route path="users/:userId" element={<UserDetailsPage />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={ADMIN_ONLY_ROLES} />}>
                  <Route path="iam" element={<IamManagementPage />} />
                </Route>

                <Route path="mfa" element={<MfaSetupPage />} />
                <Route path="profile" element={<ProfilePage />} />

                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

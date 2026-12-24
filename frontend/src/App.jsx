import { BrowserRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
import ModulePlaceholderPage from './components/common/ModulePlaceholderPage'
import AuthProvider from './context/AuthProvider'
import ToastProvider from './context/ToastProvider'
import {
  ADMIN_ONLY_ROLES,
  SOC_ROLES,
  USER_DIRECTORY_ROLES,
} from './data/navigation'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import AccessLogsPage from './pages/AccessLogsPage'
import BehaviourAnalyticsPage from './pages/BehaviourAnalyticsPage'
import DashboardPage from './pages/DashboardPage'
import DeviceManagementPage from './pages/DeviceManagementPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import IamManagementPage from './pages/IamManagementPage'
import LoginPage from './pages/LoginPage'
import MfaSetupPage from './pages/MfaSetupPage'
import MfaVerifyPage from './pages/MfaVerifyPage'
import NotFoundPage from './pages/NotFoundPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import RiskAssessmentPage from './pages/RiskAssessmentPage'
import SecurityMonitoringPage from './pages/SecurityMonitoringPage'
import SettingsPage from './pages/SettingsPage'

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

                <Route
                  path="resources"
                  element={
                    <ModulePlaceholderPage
                      title="ABC Technologies Protected Resources"
                      description="Access HR, Finance, IT Admin, Confidential Documents, and Project Management portals via real-time PDP/PEP evaluation and Step-Up MFA."
                      apiPrefix="/api/resources · /api/access/request"
                      plannedPrompt="Prompt 12"
                      roles={['Admin', 'Security Analyst', 'Manager', 'Employee']}
                    />
                  }
                />

                <Route path="devices" element={<DeviceManagementPage />} />

                <Route element={<ProtectedRoute allowedRoles={SOC_ROLES} />}>
                  <Route path="risk" element={<RiskAssessmentPage />} />
                  <Route path="behaviour" element={<BehaviourAnalyticsPage />} />
                  <Route path="monitoring" element={<SecurityMonitoringPage />} />
                  <Route path="logs" element={<AccessLogsPage />} />
                  <Route
                    path="policies"
                    element={
                      <ModulePlaceholderPage
                        title="Zero Trust Access Policies"
                        description="Manage dynamic access policies (allowed roles, permissions, minimum device trust, maximum risk score, allowed hours)."
                        apiPrefix="/api/policies"
                        plannedPrompt="Prompt 12"
                        roles={SOC_ROLES}
                      />
                    }
                  />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={USER_DIRECTORY_ROLES} />}>
                  <Route
                    path="users"
                    element={
                      <ModulePlaceholderPage
                        title="Admin User Management"
                        description="Search, create, update, activate/deactivate enterprise users and assign existing IAM roles."
                        apiPrefix="/api/users"
                        plannedPrompt="Prompt 08"
                        roles={USER_DIRECTORY_ROLES}
                      />
                    }
                  />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={ADMIN_ONLY_ROLES} />}>
                  <Route path="iam" element={<IamManagementPage />} />
                </Route>

                <Route path="mfa" element={<MfaSetupPage />} />

                <Route
                  path="profile"
                  element={
                    <ModulePlaceholderPage
                      title="My Profile"
                      description="View assigned roles/permissions and update safe identity fields (full name, department)."
                      apiPrefix="/api/users/me/profile"
                      plannedPrompt="Prompt 08"
                      roles={['Admin', 'Security Analyst', 'Manager', 'Employee']}
                    />
                  }
                />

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

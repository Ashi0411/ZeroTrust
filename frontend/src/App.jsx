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
import NotFoundPage from './pages/NotFoundPage'
import RiskAssessmentPage from './pages/RiskAssessmentPage'
import SecurityMonitoringPage from './pages/SecurityMonitoringPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Public Auth & MFA Verification Routes */}
            <Route element={<AuthLayout />}>
              <Route
                path="/login"
                element={
                  <ModulePlaceholderPage
                    title="Sign in to ZeroTrust"
                    description="Authenticate with your ABC Technologies credentials and persistent browser X-Device-Id."
                    apiPrefix="/api/auth/login"
                    plannedPrompt="Prompt 07"
                    actions={[
                      { label: 'Register', to: '/register' },
                      { label: 'Forgot password', to: '/forgot-password' },
                      { label: 'Console', to: '/' },
                    ]}
                  />
                }
              />
              <Route
                path="/register"
                element={
                  <ModulePlaceholderPage
                    title="Employee Self-Registration"
                    description="Creates a least-privilege Employee account via Minal's Auth backend."
                    apiPrefix="/api/auth/register"
                    plannedPrompt="Prompt 07"
                    actions={[{ label: 'Back to sign in', to: '/login' }]}
                  />
                }
              />
              <Route
                path="/forgot-password"
                element={
                  <ModulePlaceholderPage
                    title="Reset Password Request"
                    description="Initiates password recovery through the authentication service."
                    apiPrefix="/api/auth/forgot-password"
                    plannedPrompt="Prompt 07"
                    actions={[{ label: 'Back to sign in', to: '/login' }]}
                  />
                }
              />
              <Route
                path="/reset-password"
                element={
                  <ModulePlaceholderPage
                    title="Complete Password Reset"
                    description="Submit recovery token and strong new password."
                    apiPrefix="/api/auth/reset-password"
                    plannedPrompt="Prompt 07"
                    actions={[{ label: 'Back to sign in', to: '/login' }]}
                  />
                }
              />
              <Route
                path="/mfa-verify"
                element={
                  <ModulePlaceholderPage
                    title="MFA Verification Challenge"
                    description="Verify your 6-digit TOTP authenticator code or recovery code to complete sign-in."
                    apiPrefix="/api/mfa/verify-login"
                    plannedPrompt="Prompt 07"
                    actions={[{ label: 'Back to sign in', to: '/login' }]}
                  />
                }
              />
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
                        plannedPrompt="Prompt 09"
                        roles={USER_DIRECTORY_ROLES}
                      />
                    }
                  />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={ADMIN_ONLY_ROLES} />}>
                  <Route
                    path="iam"
                    element={
                      <ModulePlaceholderPage
                        title="IAM Roles & Permissions"
                        description="Manage RBAC roles, permission catalog, and role-permission assignments."
                        apiPrefix="/api/iam"
                        plannedPrompt="Prompt 08"
                        roles={ADMIN_ONLY_ROLES}
                      />
                    }
                  />
                </Route>

                <Route
                  path="mfa"
                  element={
                    <ModulePlaceholderPage
                      title="Multi-Factor Authentication Setup"
                      description="Enroll TOTP authenticator app, verify setup, view recovery codes, or disable MFA."
                      apiPrefix="/api/mfa"
                      plannedPrompt="Prompt 07"
                      roles={['Admin', 'Security Analyst', 'Manager', 'Employee']}
                    />
                  }
                />

                <Route
                  path="profile"
                  element={
                    <ModulePlaceholderPage
                      title="My Profile"
                      description="View assigned roles/permissions and update safe identity fields (full name, department)."
                      apiPrefix="/api/users/me/profile"
                      plannedPrompt="Prompt 09"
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

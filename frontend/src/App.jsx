import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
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
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="devices" element={<DeviceManagementPage />} />
          <Route path="risk" element={<RiskAssessmentPage />} />
          <Route path="behaviour" element={<BehaviourAnalyticsPage />} />
          <Route path="monitoring" element={<SecurityMonitoringPage />} />
          <Route path="logs" element={<AccessLogsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

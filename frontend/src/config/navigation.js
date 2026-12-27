import {
  Activity,
  Building2,
  History,
  KeyRound,
  Laptop,
  LayoutDashboard,
  Radar,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCircle2,
  Users,
} from 'lucide-react'

export const ALL_ROLES = ['Admin', 'Security Analyst', 'Manager', 'Employee']
export const SOC_ROLES = ['Admin', 'Security Analyst']
export const USER_DIRECTORY_ROLES = ['Admin', 'Security Analyst', 'Manager']
export const ADMIN_ONLY_ROLES = ['Admin']

export const navigation = [
  {
    label: 'Dashboard',
    to: '/',
    end: true,
    section: 'Operations',
    roles: ALL_ROLES,
    icon: LayoutDashboard,
    title: 'Security Dashboard',
    description: 'Identity, device trust, and risk in one operational view.',
  },
  {
    label: 'Protected Resources',
    to: '/resources',
    section: 'Operations',
    roles: ALL_ROLES,
    icon: Building2,
    title: 'Protected Resources',
    description: 'ABC Technologies portals protected by continuous PDP/PEP verification.',
  },
  {
    label: 'Access Requests',
    to: '/access-requests',
    section: 'Operations',
    roles: ALL_ROLES,
    icon: History,
    title: 'Access Request History',
    description: 'Chronological Zero Trust PDP decisions (ALLOW, STEP_UP_MFA, DENY) and reasons.',
  },
  {
    label: 'Device Management',
    to: '/devices',
    section: 'Zero Trust Controls',
    roles: ALL_ROLES,
    icon: Laptop,
    title: 'Device Management',
    description: 'Registered endpoints and their authoritative backend trust posture.',
  },
  {
    label: 'Risk Assessment',
    to: '/risk',
    section: 'Zero Trust Controls',
    roles: SOC_ROLES,
    icon: ShieldAlert,
    title: 'Risk Assessment',
    description: 'Authoritative backend contextual risk scores and risk-scoped alerts.',
  },
  {
    label: 'Behaviour Analytics',
    to: '/behaviour',
    section: 'Zero Trust Controls',
    roles: SOC_ROLES,
    icon: Activity,
    title: 'Behaviour Analytics',
    description: 'Deviations from established user and service baselines.',
  },
  {
    label: 'Security Monitoring',
    to: '/monitoring',
    section: 'Zero Trust Controls',
    roles: SOC_ROLES,
    icon: Radar,
    title: 'Security Monitoring',
    description: 'Alerts raised by continuous verification and policy checks.',
  },
  {
    label: 'Access & Audit Logs',
    to: '/logs',
    section: 'Zero Trust Controls',
    roles: SOC_ROLES,
    icon: ScrollText,
    title: 'Access & Audit Logs',
    description: 'Audit trail of access decisions and immutable administrative actions.',
  },
  {
    label: 'User Management',
    to: '/users',
    section: 'Identity & Policy',
    roles: USER_DIRECTORY_ROLES,
    icon: Users,
    title: 'User Management',
    description: 'Enterprise user directory, account status, and IAM role assignment.',
  },
  {
    label: 'IAM Roles',
    to: '/iam',
    section: 'Identity & Policy',
    roles: ADMIN_ONLY_ROLES,
    icon: ShieldCheck,
    title: 'IAM Roles & Permissions',
    description: 'Role-based access control definitions and permission matrices.',
  },
  {
    label: 'Access Policies',
    to: '/policies',
    section: 'Identity & Policy',
    roles: SOC_ROLES,
    icon: SlidersHorizontal,
    title: 'Zero Trust Policies',
    description: 'Dynamic PDP access rules governing resources, trust levels, and risk caps.',
  },
  {
    label: 'MFA Security',
    to: '/mfa',
    section: 'Account',
    roles: ALL_ROLES,
    icon: KeyRound,
    title: 'Multi-Factor Authentication',
    description: 'Configure TOTP authenticator, recovery codes, and step-up readiness.',
  },
  {
    label: 'My Profile',
    to: '/profile',
    section: 'Account',
    roles: ALL_ROLES,
    icon: UserCircle2,
    title: 'My Profile',
    description: 'Manage your identity attributes, active roles, and device posture.',
  },
  {
    label: 'Settings',
    to: '/settings',
    section: 'Account',
    roles: ALL_ROLES,
    icon: Settings,
    title: 'Settings',
    description: 'API integration status, decision outcomes, and operator console state.',
  },
]

export function matchNavigation(pathname) {
  const exact = navigation.find((item) => item.to === pathname)
  if (exact) return exact
  if (pathname.startsWith('/users/')) {
    return {
      label: 'User Details',
      to: '/users',
      title: 'User Details',
      description: 'Inspect identity standing, account status, and assigned IAM roles.',
    }
  }
  if (pathname.startsWith('/behaviour/users/')) {
    return {
      label: 'User Behaviour Profile',
      to: '/behaviour',
      title: 'User Behaviour Profile',
      description: 'Computed behavioural baseline, login history, activities, and detected anomalies.',
    }
  }
  if (pathname === '/monitoring/events') {
    return {
      label: 'Security Events',
      to: '/monitoring',
      title: 'Security Events',
      description: 'Real-time PDP access decisions (ALLOW / STEP_UP_MFA / DENY) and security telemetry.',
    }
  }
  if (pathname === '/monitoring/alerts') {
    return {
      label: 'Security Alerts',
      to: '/monitoring',
      title: 'Security Alerts',
      description: 'Unified active and historical alerts across RISK, UBA, PDP, and AUTH sources.',
    }
  }
  return null
}

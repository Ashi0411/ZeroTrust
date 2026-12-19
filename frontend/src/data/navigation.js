import {
  Activity,
  Laptop,
  LayoutDashboard,
  Radar,
  ScrollText,
  Settings,
  ShieldAlert,
} from 'lucide-react'

export const navigation = [
  {
    label: 'Dashboard',
    to: '/',
    end: true,
    icon: LayoutDashboard,
    title: 'Security Dashboard',
    description: 'Identity, device trust, and risk in one operational view.',
  },
  {
    label: 'Device Management',
    to: '/devices',
    icon: Laptop,
    title: 'Device Management',
    description: 'Registered endpoints and their current trust posture.',
  },
  {
    label: 'Risk Assessment',
    to: '/risk',
    icon: ShieldAlert,
    title: 'Risk Assessment',
    description: 'Contextual scores used by the policy decision point.',
  },
  {
    label: 'Behaviour Analytics',
    to: '/behaviour',
    icon: Activity,
    title: 'Behaviour Analytics',
    description: 'Deviations from established user and service baselines.',
  },
  {
    label: 'Security Monitoring',
    to: '/monitoring',
    icon: Radar,
    title: 'Security Monitoring',
    description: 'Alerts raised by continuous verification and policy checks.',
  },
  {
    label: 'Access Logs',
    to: '/logs',
    icon: ScrollText,
    title: 'Access Logs',
    description: 'Audit trail of access decisions and resource requests.',
  },
  {
    label: 'Settings',
    to: '/settings',
    icon: Settings,
    title: 'Settings',
    description: 'How this console will connect to the FastAPI services.',
  },
]

export function matchNavigation(pathname) {
  return navigation.find((item) => item.to === pathname) ?? null
}

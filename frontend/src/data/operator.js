export const operator = {
  name: 'Security Administrator',
  role: 'SOC lead',
  unit: 'Security operations',
  initials: 'SA',
}

export const notifications = [
  {
    id: 'NTF-4418',
    title: 'Critical deny on vault-api',
    detail: 'svc-backup failed token replay checks.',
    time: '2m ago',
    level: 'Critical',
  },
  {
    id: 'NTF-4417',
    title: 'Step-up required',
    detail: 'Privileged activation requested for finance-ledger.',
    time: '5m ago',
    level: 'High',
  },
  {
    id: 'NTF-4412',
    title: 'Device pending approval',
    detail: 'PH-HR-0088 is waiting on a trust review.',
    time: '26m ago',
    level: 'Medium',
  },
  {
    id: 'NTF-4404',
    title: 'Monitoring nominal',
    detail: 'No policy-engine degradation in the last hour.',
    time: '1h ago',
    level: 'Low',
  },
]

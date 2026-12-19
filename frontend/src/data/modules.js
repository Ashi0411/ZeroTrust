export const deviceModule = {
  metrics: [
    { label: 'Registered', value: '3,416', detail: 'Known to the device trust inventory' },
    { label: 'Pending approval', value: '146', detail: 'Waiting on an administrator review' },
    { label: 'Revoked', value: '61', detail: 'Blocked from new access decisions' },
  ],
  rows: [
    { id: 'LT-FIN-0142', owner: 'mira.chen', platform: 'Windows 11', seen: '2 min ago', trust: 92, status: 'Trusted' },
    { id: 'MB-ENG-2201', owner: 'owen.patel', platform: 'macOS 15', seen: '11 min ago', trust: 88, status: 'Trusted' },
    { id: 'PH-HR-0088', owner: 'priya.nair', platform: 'iOS 18', seen: '26 min ago', trust: 74, status: 'Pending' },
    { id: 'WS-SEC-0104', owner: 'helen.cho', platform: 'Windows 11', seen: '34 min ago', trust: 95, status: 'Trusted' },
    { id: 'AND-GUEST-04', owner: 'unassigned', platform: 'Android 14', seen: '1 hr ago', trust: 21, status: 'Untrusted' },
    { id: 'LT-DEV-3310', owner: 'lars.berg', platform: 'Ubuntu 24.04', seen: '2 hr ago', trust: 63, status: 'Pending' },
    { id: 'SRV-BACKUP', owner: 'svc-backup', platform: 'Linux', seen: '3 hr ago', trust: 8, status: 'Revoked' },
    { id: 'MB-OPS-1180', owner: 'nadia.okonkwo', platform: 'macOS 15', seen: '4 hr ago', trust: 81, status: 'Trusted' },
  ],
}

export const riskModule = {
  metrics: [
    { label: 'Open assessments', value: '300', detail: 'Scored in the current window' },
    { label: 'Mean risk score', value: '42', detail: 'Scale 0–100, lower is safer' },
    { label: 'Critical', value: '12', detail: 'Recommended for immediate deny' },
  ],
  rows: [
    { id: 'RSK-2201', subject: 'mira.chen', context: 'finance-ledger · privileged role', score: 78, level: 'High', recommendation: 'STEP_UP' },
    { id: 'RSK-2200', subject: 'svc-backup', context: 'vault-api · unseen source address', score: 94, level: 'Critical', recommendation: 'DENY' },
    { id: 'RSK-2196', subject: 'nadia.okonkwo', context: 'iam-admin · outside baseline hours', score: 71, level: 'High', recommendation: 'STEP_UP' },
    { id: 'RSK-2194', subject: 'lars.berg', context: 'code-repos · unregistered device', score: 58, level: 'Medium', recommendation: 'DENY' },
    { id: 'RSK-2191', subject: 'dev-runner', context: 'ci-artifacts · new network path', score: 49, level: 'Medium', recommendation: 'STEP_UP' },
    { id: 'RSK-2188', subject: 'owen.patel', context: 'hr-portal · trusted device', score: 18, level: 'Low', recommendation: 'ALLOW' },
    { id: 'RSK-2184', subject: 'priya.nair', context: 'crm-prod · continuous session', score: 22, level: 'Low', recommendation: 'ALLOW' },
    { id: 'RSK-2180', subject: 'helen.cho', context: 'wiki-internal · standard read', score: 11, level: 'Low', recommendation: 'ALLOW' },
  ],
}

export const behaviourModule = {
  metrics: [
    { label: 'Baselines tracked', value: '1,284', detail: 'Users and service identities' },
    { label: 'Open anomalies', value: '14', detail: 'Outside the learned activity band' },
    { label: 'High severity', value: '5', detail: 'Passed to the risk engine' },
  ],
  rows: [
    { id: 'UBA-118', principal: 'nadia.okonkwo', signal: 'Admin console outside baseline hours', deviation: '+3.4σ', severity: 'High' },
    { id: 'UBA-117', principal: 'svc-backup', signal: 'Token use from a new autonomous system', deviation: '+4.1σ', severity: 'Critical' },
    { id: 'UBA-114', principal: 'mira.chen', signal: 'Privileged role used twice in 10 minutes', deviation: '+2.6σ', severity: 'High' },
    { id: 'UBA-109', principal: 'dev-runner', signal: 'Artifact pull from an unfamiliar runner', deviation: '+2.2σ', severity: 'Medium' },
    { id: 'UBA-104', principal: 'lars.berg', signal: 'Repository access from an unknown device', deviation: '+2.0σ', severity: 'Medium' },
    { id: 'UBA-098', principal: 'helen.cho', signal: 'Read volume within weekday baseline', deviation: '+0.4σ', severity: 'Low' },
  ],
}

export const monitoringModule = {
  metrics: [
    { label: 'Open alerts', value: '23', detail: 'Across identity, device, and policy' },
    { label: 'Investigating', value: '9', detail: 'Assigned to the operations queue' },
    { label: 'Critical', value: '4', detail: 'Require a decision before the hour ends' },
  ],
  rows: [
    { id: 'ALR-551', alert: 'Repeated deny from a service identity', source: 'Policy engine', severity: 'Critical', state: 'Investigating' },
    { id: 'ALR-548', alert: 'Privileged activation without a trusted device', source: 'Device trust', severity: 'High', state: 'Open' },
    { id: 'ALR-544', alert: 'After-hours identity administration', source: 'Behaviour analytics', severity: 'High', state: 'Investigating' },
    { id: 'ALR-539', alert: 'Unregistered endpoint requested source code', source: 'Policy engine', severity: 'Medium', state: 'Contained' },
    { id: 'ALR-533', alert: 'New source address for a build identity', source: 'Risk engine', severity: 'Medium', state: 'Open' },
    { id: 'ALR-528', alert: 'Policy engine heartbeat restored', source: 'Platform', severity: 'Low', state: 'Contained' },
  ],
}

export const accessLogModule = {
  metrics: [
    { label: 'Decisions since 00:00', value: '64', detail: 'Sunday snapshot, 02:16 UTC' },
    { label: 'Denied', value: '9', detail: 'Policy or device trust failed' },
    { label: 'Step-up', value: '12', detail: 'Held for additional verification' },
  ],
  rows: [
    { id: 'LOG-88321', time: '02:14:08', actor: 'mira.chen', action: 'ADMIN', resource: 'finance-ledger/journal', outcome: 'STEP_UP' },
    { id: 'LOG-88318', time: '02:11:44', actor: 'svc-backup', action: 'READ', resource: 'vault-api/secrets', outcome: 'DENY' },
    { id: 'LOG-88312', time: '02:08:15', actor: 'owen.patel', action: 'READ', resource: 'hr-portal/directory', outcome: 'ALLOW' },
    { id: 'LOG-88304', time: '01:56:36', actor: 'nadia.okonkwo', action: 'ADMIN', resource: 'iam-admin/roles', outcome: 'STEP_UP' },
    { id: 'LOG-88291', time: '01:44:11', actor: 'lars.berg', action: 'READ', resource: 'code-repos/platform', outcome: 'DENY' },
    { id: 'LOG-88280', time: '01:31:58', actor: 'priya.nair', action: 'WRITE', resource: 'crm-prod/accounts', outcome: 'ALLOW' },
    { id: 'LOG-88266', time: '01:18:25', actor: 'dev-runner', action: 'READ', resource: 'ci-artifacts/build-441', outcome: 'STEP_UP' },
    { id: 'LOG-88251', time: '01:02:49', actor: 'helen.cho', action: 'READ', resource: 'wiki-internal/runbooks', outcome: 'ALLOW' },
  ],
}

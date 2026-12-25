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

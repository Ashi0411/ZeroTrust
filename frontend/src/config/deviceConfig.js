/**
 * Static UI metadata for Device Trust Management.
 *
 * Canonical backend enum values per docs/architecture/INTEGRATION_CONTRACT.md:
 * `TRUSTED`, `PENDING`, `UNTRUSTED`, `REVOKED`.
 */

export const DEVICE_TRUST_STATUSES = ['TRUSTED', 'PENDING', 'UNTRUSTED', 'REVOKED']

export const DEVICE_STATUS_LABELS = {
  TRUSTED: 'Trusted',
  PENDING: 'Pending',
  UNTRUSTED: 'Unverified',
  REVOKED: 'Revoked',
}

export const DEVICE_OS_FAMILIES = ['Windows', 'macOS', 'Linux', 'iOS', 'Android']

export const DEVICE_TYPES = ['Laptop', 'Workstation', 'Browser', 'Mobile', 'Tablet', 'Server']

import { AlertTriangle, Info, Laptop, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { DEVICE_OS_FAMILIES, DEVICE_TYPES } from '../../config/deviceConfig'
import { getDeviceClientMetadata } from '../../utils/deviceId'
import Modal from '../ui/Modal'

function DeviceRegisterContent({ busy, onSubmit, onClose }) {
  const detected = getDeviceClientMetadata()
  const [name, setName] = useState(`${detected.os_family}-${detected.browser}-Endpoint`)
  const [deviceType, setDeviceType] = useState(detected.device_type || 'Browser')
  const [osFamily, setOsFamily] = useState(
    DEVICE_OS_FAMILIES.includes(detected.os_family) ? detected.os_family : 'Windows',
  )
  const [osVersion, setOsVersion] = useState('')
  const [browser, setBrowser] = useState(detected.browser || '')
  const [networkZone, setNetworkZone] = useState('Corporate Web')
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)
    if (name.trim().length < 2) {
      setError('Device name must be at least 2 characters.')
      return
    }
    try {
      await onSubmit({
        clientDeviceUuid: detected.client_device_uuid,
        name: name.trim(),
        deviceType,
        osFamily,
        osVersion: osVersion.trim() || null,
        browser: browser.trim() || null,
        networkZone: networkZone.trim() || null,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register device.')
    }
  }

  return (
    <Modal
      open
      title="Register Current Browser Device"
      description="Enroll this browser's persistent X-Device-Id with the backend Device Trust inventory."
      size="md"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="device-register-form"
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Laptop className="size-3.5" aria-hidden="true" />
            )}
            Register device
          </button>
        </>
      }
    >
      <form id="device-register-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="dev-uuid" className="block text-xs font-medium text-muted">
            Browser Client Device ID (X-Device-Id)
          </label>
          <input
            id="dev-uuid"
            type="text"
            disabled
            value={detected.client_device_uuid}
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950/60 px-3 py-2 font-mono text-xs text-cyan-300"
          />
        </div>

        <div>
          <label htmlFor="dev-name" className="block text-xs font-medium text-muted">
            Device name
          </label>
          <input
            id="dev-name"
            type="text"
            required
            disabled={busy}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. LT-FIN-0142"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="dev-type" className="block text-xs font-medium text-muted">
              Device type
            </label>
            <select
              id="dev-type"
              disabled={busy}
              value={deviceType}
              onChange={(event) => setDeviceType(event.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
            >
              {DEVICE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dev-os" className="block text-xs font-medium text-muted">
              OS family
            </label>
            <select
              id="dev-os"
              disabled={busy}
              value={osFamily}
              onChange={(event) => setOsFamily(event.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
            >
              {DEVICE_OS_FAMILIES.map((family) => (
                <option key={family} value={family}>
                  {family}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="dev-os-ver" className="block text-xs font-medium text-muted">
              OS version (optional)
            </label>
            <input
              id="dev-os-ver"
              type="text"
              disabled={busy}
              value={osVersion}
              onChange={(event) => setOsVersion(event.target.value)}
              placeholder="e.g. Windows 11 24H2"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="dev-browser" className="block text-xs font-medium text-muted">
              Browser
            </label>
            <input
              id="dev-browser"
              type="text"
              disabled={busy}
              value={browser}
              onChange={(event) => setBrowser(event.target.value)}
              placeholder="e.g. Chrome 131"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="dev-zone" className="block text-xs font-medium text-muted">
            Network zone (optional)
          </label>
          <input
            id="dev-zone"
            type="text"
            disabled={busy}
            value={networkZone}
            onChange={(event) => setNetworkZone(event.target.value)}
            placeholder="e.g. Corp LAN · Remote VPN"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-faint">
          <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
          <span>
            Zero Trust enforcement: newly registered browser devices always start in{' '}
            <strong className="text-amber-300">PENDING</strong> status and require an Admin or
            Security Analyst to approve them to <strong className="text-emerald-300">TRUSTED</strong>.
          </span>
        </div>
      </form>
    </Modal>
  )
}

export default function DeviceRegisterModal({ open, busy = false, onSubmit, onClose }) {
  if (!open) return null
  return <DeviceRegisterContent busy={busy} onSubmit={onSubmit} onClose={onClose} />
}

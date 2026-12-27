import { Check, Copy, QrCode } from 'lucide-react'
import { useMemo, useState } from 'react'

/**
 * Privacy-safe QR / TOTP enrollment visualizer.
 *
 * When FastAPI supplies `qrCodeDataUrl` (base64 data URI), renders it directly.
 * Otherwise displays a deterministic local SVG matrix preview alongside the
 * exact copyable Base32 secret and `otpauth://` provisioning URI (never sends
 * secrets to third-party QR image services).
 */
export default function TotpQrDisplay({ secret, otpauthUri, qrCodeDataUrl }) {
  const [copiedSecret, setCopiedSecret] = useState(false)

  const matrixCells = useMemo(() => {
    const seed = `${secret || ''}${otpauthUri || ''}`
    const size = 21
    const cells = []
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const isFinder =
          (row < 7 && col < 7) ||
          (row < 7 && col >= size - 7) ||
          (row >= size - 7 && col < 7)

        let filled = false
        if (isFinder) {
          const r = row >= size - 7 ? row - (size - 7) : row
          const c = col >= size - 7 ? col - (size - 7) : col
          filled =
            r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        } else {
          const charCode = seed.charCodeAt((row * size + col) % Math.max(1, seed.length)) || 42
          filled = ((charCode * (row + 3) + col * 17) % 5) < 2
        }

        if (filled) {
          cells.push({ key: `${row}-${col}`, x: col, y: row })
        }
      }
    }
    return cells
  }, [secret, otpauthUri])

  async function handleCopySecret() {
    if (!secret) return
    try {
      await navigator.clipboard.writeText(secret)
      setCopiedSecret(true)
      window.setTimeout(() => setCopiedSecret(false), 2500)
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-navy-950/60 p-5 sm:flex-row sm:items-start">
      <div className="flex shrink-0 flex-col items-center">
        <div className="flex size-40 items-center justify-center rounded-xl border border-line bg-white p-2.5">
          {qrCodeDataUrl ? (
            <img
              src={qrCodeDataUrl}
              alt="Scan this QR code with your TOTP authenticator app"
              className="size-full object-contain"
            />
          ) : (
            <svg
              viewBox="0 0 21 21"
              className="size-full text-navy-950"
              role="img"
              aria-label="Local TOTP QR preview"
            >
              {matrixCells.map((cell) => (
                <rect
                  key={cell.key}
                  x={cell.x}
                  y={cell.y}
                  width="1"
                  height="1"
                  fill="currentColor"
                />
              ))}
            </svg>
          )}
        </div>
        <span className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-faint">
          <QrCode className="size-3 text-cyan-300" aria-hidden="true" />
          {qrCodeDataUrl ? 'Server-generated QR' : 'Local preview · use secret key'}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <p className="text-xs font-semibold text-ink">Scan or enter setup key manually</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            Add ZeroTrust in Google Authenticator, Microsoft Authenticator, or Authy using the
            Base32 setup key below, then enter the 6-digit code to activate MFA.
          </p>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-faint">Manual Base32 Secret</p>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-line bg-navy-900 px-3 py-2 font-mono text-xs text-cyan-300">
              {secret}
            </code>
            <button
              type="button"
              onClick={handleCopySecret}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-850 px-3 py-2 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
            >
              {copiedSecret ? (
                <>
                  <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        {otpauthUri && (
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-faint">Provisioning URI</p>
            <p className="mt-1 break-all rounded-lg border border-line/70 bg-navy-900/70 px-3 py-1.5 font-mono text-[10px] text-faint">
              {otpauthUri}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

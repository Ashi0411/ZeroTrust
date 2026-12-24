import { Link, Outlet } from 'react-router-dom'
import brandMark from '../assets/brand-mark.svg'
import { getOrCreateDeviceId } from '../utils/deviceId'

export default function AuthLayout() {
  const deviceId = getOrCreateDeviceId()

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-navy-950 px-4 py-10 text-ink">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link to="/" className="inline-flex items-center gap-3">
            <img src={brandMark} alt="" width={36} height={36} className="size-9" />
            <div className="text-left">
              <p className="text-base font-semibold tracking-wide text-ink">ZeroTrust</p>
              <p className="text-[11px] uppercase tracking-[0.16em] text-faint">
                ABC Technologies · Never Trust, Always Verify
              </p>
            </div>
          </Link>
        </div>

        <main className="rounded-2xl border border-line bg-navy-900 p-6 shadow-2xl shadow-black/50 sm:p-7">
          <Outlet />
        </main>

        <p className="mt-5 text-center font-mono text-[11px] text-faint">
          Browser Device ID: {deviceId.slice(0, 8)}… · Attached via X-Device-Id
        </p>
      </div>
    </div>
  )
}

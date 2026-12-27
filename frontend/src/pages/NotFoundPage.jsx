import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-line bg-navy-900 px-6 py-10 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-cyan-300">404</p>
      <h2 className="mt-3 text-xl font-semibold text-ink">This view is not on the console</h2>
      <p className="mt-2 text-sm text-muted">The route does not match a ZeroTrust operations page.</p>
      <Link
        to="/"
        className="mt-6 inline-flex rounded-lg border border-line bg-navy-800 px-4 py-2 text-sm font-medium text-ink hover:border-line-strong"
      >
        Return to dashboard
      </Link>
    </div>
  )
}

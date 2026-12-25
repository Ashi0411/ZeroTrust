import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from '../components/sidebar/Sidebar'
import Topbar from '../components/topbar/Topbar'
import { matchNavigation } from '../config/navigation'

function readCollapsed() {
  try {
    return sessionStorage.getItem('zt-sidebar') === 'collapsed'
  } catch {
    return false
  }
}

export default function AppLayout() {
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [navPath, setNavPath] = useState(location.pathname)
  const page = matchNavigation(location.pathname)

  if (navPath !== location.pathname) {
    setNavPath(location.pathname)
    setMobileOpen(false)
  }

  useEffect(() => {
    document.title = `${page?.title ?? 'Not found'} · ZeroTrust`
  }, [page])

  useEffect(() => {
    try {
      sessionStorage.setItem('zt-sidebar', collapsed ? 'collapsed' : 'expanded')
    } catch {
      // Preference is optional when storage is blocked.
    }
  }, [collapsed])

  return (
    <div className="flex h-dvh overflow-hidden bg-navy-950 text-ink">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-navy-800 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onNavigate={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((value) => !value)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar page={page} onMenu={() => setMobileOpen(true)} />
        <main id="content" className="app-scroll flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

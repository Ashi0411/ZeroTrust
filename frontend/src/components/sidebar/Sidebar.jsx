import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import brandMark from '../../assets/brand-mark.svg'
import { navigation } from '../../config/navigation'
import { useAuth } from '../../hooks/useAuth'
import { cx } from '../../utils/cx'

const SECTION_ORDER = ['Operations', 'Zero Trust Controls', 'Identity & Policy', 'Account']

export default function Sidebar({ collapsed, mobileOpen, onNavigate, onToggleCollapse }) {
  const { hasAnyRole, isPreviewMode } = useAuth()

  const visibleItems = navigation.filter((item) => !item.roles || hasAnyRole(...item.roles))
  const groupedSections = SECTION_ORDER.map((section) => ({
    section,
    items: visibleItems.filter((item) => item.section === section),
  })).filter((group) => group.items.length > 0)

  return (
    <aside
      className={cx(
        'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-line bg-navy-900 transition-[transform,width] duration-200 lg:static lg:translate-x-0',
        mobileOpen ? 'translate-x-0' : '-translate-x-full',
        collapsed ? 'lg:w-[76px]' : 'lg:w-64',
      )}
    >
      <NavLink
        to="/"
        end
        onClick={onNavigate}
        className="flex items-center gap-3 px-4 py-5"
      >
        <img src={brandMark} alt="" width={32} height={32} className="size-8 shrink-0" />
        <span className={cx('min-w-0', collapsed && 'lg:hidden')}>
          <span className="block text-sm font-semibold tracking-wide text-ink">ZeroTrust</span>
          <span className="block text-[11px] uppercase tracking-[0.16em] text-faint">
            Security Platform
          </span>
        </span>
      </NavLink>

      <nav aria-label="Primary" className="app-scroll flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {groupedSections.map((group) => (
          <div key={group.section} className="space-y-1">
            <p
              className={cx(
                'px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint/80',
                collapsed && 'lg:hidden',
              )}
            >
              {group.section}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                      collapsed && 'lg:justify-center lg:px-0',
                      isActive
                        ? 'bg-navy-800 text-ink shadow-[inset_0_0_0_1px_rgba(34,211,238,0.16)]'
                        : 'text-muted hover:bg-navy-850 hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cx(
                          'absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-cyan-400',
                          !isActive && 'opacity-0',
                        )}
                      />
                      <Icon
                        className={cx(
                          'size-[18px] shrink-0',
                          isActive ? 'text-cyan-300' : 'text-faint group-hover:text-violet-300',
                        )}
                        aria-hidden="true"
                      />
                      <span className={cx('truncate', collapsed && 'lg:sr-only')}>{item.label}</span>
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={cx(
            'hidden w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-navy-850 hover:text-ink lg:flex',
            collapsed && 'lg:justify-center lg:px-0',
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-[18px] shrink-0" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-[18px] shrink-0" aria-hidden="true" />
          )}
          <span className={cx(collapsed && 'lg:sr-only')}>Collapse</span>
        </button>
        <p className={cx('px-3 pt-2 text-[11px] text-faint lg:pt-3', collapsed && 'lg:hidden')}>
          {isPreviewMode ? 'Console preview · mock mode' : 'Live FastAPI · Zero Trust'}
        </p>
      </div>
    </aside>
  )
}

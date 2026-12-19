import { Menu } from 'lucide-react'
import NotificationMenu from './NotificationMenu'
import ProfileMenu from './ProfileMenu'

export default function Topbar({ page, onMenu }) {
  const title = page?.title ?? 'Not found'
  const description = page?.description ?? 'The requested view is not part of this console.'

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-navy-900 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-navy-800 hover:text-ink lg:hidden"
          aria-label="Open navigation"
          onClick={onMenu}
        >
          <Menu className="size-[18px]" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-ink sm:text-lg">{title}</h1>
          <p className="hidden truncate text-xs text-faint sm:block">{description}</p>
        </div>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <div className="mr-1 hidden items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-muted md:flex">
          <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          Monitoring nominal
        </div>
        <NotificationMenu />
        <ProfileMenu />
      </div>
    </header>
  )
}

import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useClockNavStatus } from '../hooks/useClockNavStatus'

/**
 * Slim brand header for all breakpoints.
 * Primary navigation lives in AppBottomNav — this is not a second nav system.
 */
export default function TopBrandBar() {
  const { user } = useAuth()
  const { isClockedIn, onBreak } = useClockNavStatus()

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-surface/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          <img src="/logo-icon.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg font-bold tracking-tight text-ink">Hourly</span>
        </Link>

        <div className="flex items-center gap-2.5">
          {isClockedIn && (
            <Link
              to="/"
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                onBreak
                  ? 'bg-warning-soft text-warning-ink hover:brightness-95'
                  : 'bg-success-soft text-success-ink hover:brightness-95'
              }`}
            >
              <span className="relative flex h-2 w-2" aria-hidden>
                {!onBreak && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                )}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${onBreak ? 'bg-warning' : 'bg-success'}`} />
              </span>
              {onBreak ? 'On break' : 'On the clock'}
            </Link>
          )}

          <Link
            to="/settings"
            className="flex items-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
            aria-label="Settings"
          >
            {user?.profileImage ? (
              <img src={user.profileImage} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-line" />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent-ink">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  )
}

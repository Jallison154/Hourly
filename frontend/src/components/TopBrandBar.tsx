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
    <header className="sticky top-0 z-40 border-b border-okami-border bg-okami-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-okami-accent rounded-lg">
          <img src="/logo-icon.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg font-bold text-okami-text">
            Hourly
          </span>
        </Link>

        <div className="flex items-center gap-3">
          {isClockedIn && (
            <Link
              to="/"
              className={`hidden items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold transition-colors sm:inline-flex ${
                onBreak
                  ? 'bg-okami-warning/15 text-okami-warning hover:bg-okami-warning/20'
                  : 'bg-okami-success/10 text-okami-success hover:bg-okami-success/15'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  onBreak ? 'bg-okami-warning' : 'bg-okami-success animate-pulse'
                }`}
                aria-hidden
              />
              {onBreak ? 'On break' : 'Clocked in'}
            </Link>
          )}

          <Link
            to="/settings"
            className="flex items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-okami-accent"
            aria-label="Settings"
          >
            {user?.profileImage ? (
              <img
                src={user.profileImage}
                alt=""
                className="h-9 w-9 rounded-full border border-okami-border object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-okami-accent/15 text-sm font-bold text-okami-accent">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
            )}
          </Link>
        </div>
      </div>
    </header>
  )
}

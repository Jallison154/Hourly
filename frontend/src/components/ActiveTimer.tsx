import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { TimeEntry, User } from '../types'
import { Badge } from './ui'

interface ActiveTimerProps {
  entry: TimeEntry
  user: User
  /** Controls rendered under the timer (clock out, custom time, cancel). */
  children?: ReactNode
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The shift in progress. entry.clockIn is already rounded by the backend, so elapsed
 * time is measured from the stored value.
 */
export default function ActiveTimer({ entry, user, children }: ActiveTimerProps) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const start = new Date(entry.clockIn)
  const elapsed = Math.max(0, (now - start.getTime()) / 1000)
  const hours = Math.floor(elapsed / 3600)
  const minutes = Math.floor((elapsed % 3600) / 60)
  const seconds = Math.floor(elapsed % 60)
  const earnings = (elapsed / 3600) * (user.hourlyRate || 0)
  const startedAt = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const startedToday = start.toDateString() === new Date(now).toDateString()

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative mb-4 overflow-hidden rounded-card border border-line bg-surface shadow-card"
      aria-label="Current shift"
    >
      {/* Brand wash behind the timer */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-brand/15 to-transparent"
      />

      <div className="relative px-5 pb-5 pt-5 text-center sm:px-8 sm:pt-7">
        <Badge tone="success" dot pulse>
          On the clock
        </Badge>

        <p
          className="tabular mt-4 font-display text-6xl font-bold tracking-tight text-ink sm:text-7xl"
          role="timer"
          aria-live="off"
        >
          {pad(hours)}
          <span className="text-ink-subtle">:</span>
          {pad(minutes)}
          <span className="text-3xl text-ink-subtle sm:text-4xl">:{pad(seconds)}</span>
        </p>

        <div className="mt-3 flex items-center justify-center gap-4 text-sm text-ink-muted">
          <span>
            Started {startedToday ? '' : `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} `}
            {startedAt}
          </span>
          {user.hourlyRate ? (
            <>
              <span aria-hidden className="h-1 w-1 rounded-full bg-line-strong" />
              <span>
                <span className="tabular font-semibold text-ink">${earnings.toFixed(2)}</span> earned
              </span>
            </>
          ) : null}
        </div>
      </div>

      {children && <div className="relative border-t border-line px-5 py-5 sm:px-8">{children}</div>}
    </motion.section>
  )
}

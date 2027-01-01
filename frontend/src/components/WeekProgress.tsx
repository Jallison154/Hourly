import { useCallback, useEffect, useMemo, useState } from 'react'
import { timeEntriesAPI } from '../services/api'
import { useAuth } from '../hooks/useAuth'
import { useNow } from '../hooks/useNow'
import { formatHours } from '../utils/date'
import type { TimeEntry } from '../types'
import { Card, Stat, cx } from './ui'

function localDayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function workweekBounds(now: Date, startDay: number) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - ((now.getDay() - startDay + 7) % 7))
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  return { start, end }
}

function payPeriodEnd(now: Date, type: string, endDay: number, weekStartDay: number) {
  if (type === 'weekly') {
    return workweekBounds(now, weekStartDay).end
  }
  const y = now.getFullYear()
  const m = now.getMonth()
  return now.getDate() > endDay ? new Date(y, m + 1, endDay + 1) : new Date(y, m, endDay + 1)
}

function workedHours(entry: TimeEntry, now: Date) {
  const end = entry.clockOut ? new Date(entry.clockOut) : now
  const raw = (end.getTime() - new Date(entry.clockIn).getTime()) / 3_600_000
  return Math.max(0, raw - (entry.totalBreakMinutes || 0) / 60)
}

/**
 * This week's hours against the overtime threshold, with a progress bar.
 * Entries reload once a minute; the open shift ticks locally (no per-second API calls).
 */
export default function WeekProgress({ liveEntry }: { liveEntry: TimeEntry | null }) {
  const { user } = useAuth()
  const threshold = user?.overtimeThresholdHours || 40
  const weekStartDay = user?.workweekStartDay ?? 0
  const now = useNow(liveEntry ? 1000 : 30_000)
  const [entries, setEntries] = useState<TimeEntry[] | null>(null)
  const [streak, setStreak] = useState(0)

  const load = useCallback(async () => {
    try {
      const { start, end } = workweekBounds(new Date(), weekStartDay)
      const since = new Date()
      since.setDate(since.getDate() - 30)
      since.setHours(0, 0, 0, 0)
      const [week, recent] = await Promise.all([
        timeEntriesAPI.getEntries(start.toISOString(), new Date(end.getTime() - 1).toISOString()),
        timeEntriesAPI.getEntries(since.toISOString(), new Date().toISOString()),
      ])
      setEntries(week)

      const worked = new Set(recent.filter((e) => e.clockOut).map((e) => localDayKey(new Date(e.clockIn))))
      const cursor = new Date()
      cursor.setHours(0, 0, 0, 0)
      if (!worked.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
      let days = 0
      while (days < 60 && worked.has(localDayKey(cursor))) {
        days++
        cursor.setDate(cursor.getDate() - 1)
      }
      setStreak(days)
    } catch {
      // keep last values; Clock still works offline
    }
  }, [weekStartDay])

  useEffect(() => {
    load()
    const id = setInterval(load, 60_000)
    return () => clearInterval(id)
  }, [load, liveEntry?.id, liveEntry?.clockOut])

  const summary = useMemo(() => {
    if (!entries) return null
    let hours = 0
    const days = new Set<string>()
    const seen = new Set<string>()
    for (const e of entries) {
      seen.add(e.id)
      hours += workedHours(e, now)
      if (e.clockOut) days.add(localDayKey(new Date(e.clockIn)))
    }
    if (liveEntry && !seen.has(liveEntry.id)) hours += workedHours(liveEntry, now)
    if (liveEntry) days.add(localDayKey(new Date(liveEntry.clockIn)))
    const periodEnds = payPeriodEnd(now, user?.payPeriodType || 'monthly', user?.payPeriodEndDay ?? 10, weekStartDay)
    const daysLeft = Math.max(0, Math.ceil((periodEnds.getTime() - now.getTime()) / 86_400_000))
    return { hours, days: days.size, daysLeft }
  }, [entries, liveEntry, now, user?.payPeriodType, user?.payPeriodEndDay, weekStartDay])

  if (!summary) {
    return (
      <Card>
        <div className="h-[104px] animate-pulse rounded-lg bg-okami-subtle" aria-hidden />
      </Card>
    )
  }

  const overtime = Math.max(0, summary.hours - threshold)
  const left = Math.max(0, threshold - summary.hours)
  const pct = Math.min(100, (summary.hours / threshold) * 100)

  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold text-okami-text">This week</h2>
        <p className="text-sm text-okami-muted tabular">
          {formatHours(summary.hours)} <span className="text-okami-muted/70">/ {threshold}h</span>
        </p>
      </div>

      <div
        className="mb-4 h-2.5 overflow-hidden rounded-full bg-okami-subtle"
        role="progressbar"
        aria-label="Hours toward overtime"
        aria-valuemin={0}
        aria-valuemax={threshold}
        aria-valuenow={Math.round(summary.hours * 10) / 10}
      >
        <div
          className={cx('h-full rounded-full transition-[width] duration-500', overtime > 0 ? 'bg-okami-warning' : 'bg-okami-accent')}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        {overtime > 0 ? (
          <Stat size="sm" label="Overtime" value={formatHours(overtime)} tone="warning" />
        ) : (
          <Stat size="sm" label="Until overtime" value={formatHours(left)} />
        )}
        <Stat
          size="sm"
          label="Days worked"
          value={summary.days}
          hint={streak >= 2 ? `${streak} in a row` : undefined}
        />
        <Stat
          size="sm"
          label="Pay period ends"
          value={summary.daysLeft === 0 ? 'Today' : `${summary.daysLeft} ${summary.daysLeft === 1 ? 'day' : 'days'}`}
        />
      </div>
    </Card>
  )
}

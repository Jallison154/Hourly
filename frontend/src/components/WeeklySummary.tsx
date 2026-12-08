import { useCallback, useEffect, useMemo, useState } from 'react'
import { timeEntriesAPI } from '../services/api'
import { useAuth } from '../hooks/useAuth'
import { formatHours } from '../utils/date'
import type { TimeEntry } from '../types'
import { Card, Stat } from './ui'

const WEEK_TARGET_HOURS = 40

function localDayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function currentWeekBounds(now = new Date()) {
  const sunday = new Date(now)
  sunday.setDate(now.getDate() - now.getDay())
  sunday.setHours(0, 0, 0, 0)
  const saturday = new Date(sunday)
  saturday.setDate(sunday.getDate() + 6)
  saturday.setHours(23, 59, 59, 999)
  return { sunday, saturday }
}

/** Days left in the current pay period (monthly: ends on payPeriodEndDay; weekly: Saturday). */
function daysLeftInPayPeriod(now: Date, payPeriodType: string, payPeriodEndDay: number) {
  let end: Date
  if (payPeriodType === 'weekly') {
    end = currentWeekBounds(now).saturday
  } else {
    const y = now.getFullYear()
    const m = now.getMonth()
    end =
      now.getDate() > payPeriodEndDay
        ? new Date(y, m + 1, payPeriodEndDay, 23, 59, 59, 999)
        : new Date(y, m, payPeriodEndDay, 23, 59, 59, 999)
  }
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86_400_000))
}

function workedHours(entry: TimeEntry, now: Date) {
  const end = entry.clockOut ? new Date(entry.clockOut) : now
  const span = (end.getTime() - new Date(entry.clockIn).getTime()) / 3_600_000
  return Math.max(0, span - (entry.totalBreakMinutes || 0) / 60)
}

/**
 * This week at a glance. The page passes the open shift (if any) so this component
 * doesn't poll clock status itself; entries refresh every 30s and live hours tick locally.
 */
export default function WeeklySummary({ activeEntry }: { activeEntry: TimeEntry | null }) {
  const { user } = useAuth()
  const [weekEntries, setWeekEntries] = useState<TimeEntry[] | null>(null)
  const [streak, setStreak] = useState(0)
  const [now, setNow] = useState(() => new Date())

  const load = useCallback(async () => {
    try {
      const { sunday, saturday } = currentWeekBounds()
      const since = new Date()
      since.setDate(since.getDate() - 30)
      since.setHours(0, 0, 0, 0)
      const [week, recent] = await Promise.all([
        timeEntriesAPI.getEntries(sunday.toISOString(), saturday.toISOString()),
        timeEntriesAPI.getEntries(since.toISOString(), new Date().toISOString()),
      ])
      setWeekEntries(week.filter((e) => e.clockOut))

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
    } catch (error) {
      console.error('Failed to load weekly summary:', error)
      setWeekEntries((prev) => prev ?? [])
    }
  }, [])

  // Reload when the shift starts/ends, and every 30s
  const activeId = activeEntry?.id ?? null
  useEffect(() => {
    void load()
    const interval = setInterval(load, 30_000)
    return () => clearInterval(interval)
  }, [load, activeId])

  // Tick once a second only while a shift is running
  useEffect(() => {
    if (!activeEntry) return
    const interval = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(interval)
  }, [activeEntry])

  const summary = useMemo(() => {
    if (!weekEntries) return null
    const { sunday, saturday } = currentWeekBounds(now)
    let hours = weekEntries.reduce((sum, e) => sum + workedHours(e, now), 0)
    const days = new Set(weekEntries.map((e) => localDayKey(new Date(e.clockIn))))
    if (activeEntry) {
      const start = new Date(activeEntry.clockIn)
      if (start >= sunday && start <= saturday) {
        hours += workedHours(activeEntry, now)
        days.add(localDayKey(start))
      }
    }
    return {
      hours,
      overtime: Math.max(0, hours - WEEK_TARGET_HOURS),
      remaining: WEEK_TARGET_HOURS - hours,
      days: days.size,
    }
  }, [weekEntries, activeEntry, now])

  const periodDaysLeft = user
    ? daysLeftInPayPeriod(now, user.payPeriodType || 'monthly', user.payPeriodEndDay || 10)
    : null

  if (!summary) {
    return (
      <Card className="mb-4 animate-pulse" padding="md">
        <div className="h-4 w-24 rounded bg-surface-2" />
        <div className="mt-4 h-3 rounded-full bg-surface-2" />
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-surface-2" />
          ))}
        </div>
      </Card>
    )
  }

  const pct = Math.min(100, (summary.hours / WEEK_TARGET_HOURS) * 100)
  const over = summary.overtime > 0

  return (
    <Card className="mb-4" padding="md">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">This week</h2>
        <p className="tabular text-sm text-ink-muted">
          <span className="font-semibold text-ink">{formatHours(summary.hours)}</span> of {WEEK_TARGET_HOURS}h
        </p>
      </div>

      <div
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label="Hours this week"
        aria-valuemin={0}
        aria-valuemax={WEEK_TARGET_HOURS}
        aria-valuenow={Math.round(summary.hours * 10) / 10}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-700 ${over ? 'bg-warning' : 'bg-brand'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        {over
          ? `${formatHours(summary.overtime)} of overtime so far`
          : summary.remaining <= 0.01
            ? 'You hit 40 hours'
            : `${formatHours(summary.remaining)} until overtime`}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
        <Stat label="Days worked" value={summary.days} />
        <Stat label="Day streak" value={streak} tone={streak >= 5 ? 'success' : undefined} />
        {periodDaysLeft !== null && (
          <Stat label="Pay period ends" value={periodDaysLeft === 0 ? 'Today' : `${periodDaysLeft}d`} />
        )}
      </div>
    </Card>
  )
}

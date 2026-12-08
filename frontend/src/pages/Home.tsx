import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  metricsAPI,
  timeEntriesAPI,
  timesheetAPI,
  timesheetsAPI,
  userAPI,
} from '../services/api'
import { useAuth } from '../hooks/useAuth'
import { formatHours } from '../utils/date'
import type { Metrics, TimeEntry, WeeklySchedule } from '../types'
import PullToRefresh from '../components/PullToRefresh'
import Button from '../components/Button'
import { Badge, Card, EmptyState, LoadingState, Page, PageHeader, Stat } from '../components/ui'
import { CalendarDaysIcon, ChevronRightIcon, ClockIcon, DocumentTextIcon } from '@heroicons/react/24/outline'

const DAY_KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const

function startOfLocalDay(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function endOfLocalDay(d = new Date()) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

function weekBounds(now = new Date(), workweekStartDay = 0) {
  const day = now.getDay()
  const delta = (day - workweekStartDay + 7) % 7
  const start = startOfLocalDay(now)
  start.setDate(start.getDate() - delta)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function hoursFromEntry(entry: TimeEntry, now = new Date()) {
  const clockIn = new Date(entry.clockIn)
  const clockOut = entry.clockOut ? new Date(entry.clockOut) : now
  const raw = (clockOut.getTime() - clockIn.getTime()) / (1000 * 60 * 60)
  return Math.max(0, raw - (entry.totalBreakMinutes || 0) / 60)
}

export default function Home() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [isClockedIn, setIsClockedIn] = useState(false)
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null)
  const [todayHours, setTodayHours] = useState(0)
  const [weekHours, setWeekHours] = useState(0)
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null)
  const [timesheetStatus, setTimesheetStatus] = useState<string | null>(null)
  const [recent, setRecent] = useState<TimeEntry[]>([])
  const [now, setNow] = useState(() => new Date())

  const otThreshold = user?.overtimeThresholdHours ?? 40
  const hoursLeft = otThreshold - weekHours

  const nextShiftLabel = useMemo(() => {
    if (!schedule) return 'No schedule set'
    const today = new Date().getDay()
    for (let i = 0; i < 7; i++) {
      const dayIndex = (today + i) % 7
      const key = DAY_KEYS[dayIndex]
      const hours = Number(schedule[key] ?? 0)
      if (hours > 0) {
        const date = new Date()
        date.setDate(date.getDate() + i)
        const dayName = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
        return i === 0
          ? `Today · ${formatHours(hours)} planned`
          : `${dayName} · ${formatHours(hours)} planned`
      }
    }
    return 'No upcoming planned hours'
  }, [schedule])

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const status = await timeEntriesAPI.getStatus()
      setIsClockedIn(Boolean(status.isClockedIn))
      setActiveEntry(status.isClockedIn ? status.entry : null)

      const { start: weekStart, end: weekEnd } = weekBounds(
        new Date(),
        user?.workweekStartDay ?? 0
      )
      const todayStart = startOfLocalDay()
      const todayEnd = endOfLocalDay()

      const [weekEntries, metricsData, scheduleData, periods] = await Promise.all([
        timeEntriesAPI.getEntries(weekStart.toISOString(), weekEnd.toISOString()),
        metricsAPI.getMetrics().catch(() => null),
        userAPI.getSchedule().catch(() => null),
        timesheetAPI.getPayPeriods().catch(() => []),
      ])

      setMetrics(metricsData)
      setSchedule(scheduleData)

      const current = new Date()
      let todayTotal = 0
      let weekTotal = 0
      const seen = new Set<string>()
      for (const entry of weekEntries) {
        seen.add(entry.id)
        const h = hoursFromEntry(entry, current)
        weekTotal += h
        const cin = new Date(entry.clockIn)
        if (cin >= todayStart && cin <= todayEnd) todayTotal += h
      }
      if (status.isClockedIn && status.entry && !seen.has(status.entry.id)) {
        const h = hoursFromEntry(status.entry, current)
        weekTotal += h
        const cin = new Date(status.entry.clockIn)
        if (cin >= todayStart && cin <= todayEnd) todayTotal += h
      }
      setTodayHours(todayTotal)
      setWeekHours(weekTotal)

      const sorted = [...weekEntries]
        .sort((a, b) => new Date(b.clockIn).getTime() - new Date(a.clockIn).getTime())
        .slice(0, 5)
      setRecent(sorted)

      if (periods.length > 0) {
        const currentPeriod = periods[0]
        try {
          const ts = await timesheetsAPI.getCurrent(currentPeriod.start, currentPeriod.end)
          setTimesheetStatus(ts?.status ?? ts?.timesheet?.status ?? null)
        } catch {
          setTimesheetStatus(null)
        }
      }
    } catch (err) {
      console.error('Failed to load home:', err)
    } finally {
      setLoading(false)
    }
  }, [user?.workweekStartDay])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!isClockedIn) return
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [isClockedIn])

  const liveShiftLabel = useMemo(() => {
    if (!activeEntry) return null
    const elapsed = Math.max(0, Math.floor((now.getTime() - new Date(activeEntry.clockIn).getTime()) / 1000))
    const h = Math.floor(elapsed / 3600)
    const m = Math.floor((elapsed % 3600) / 60)
    const s = elapsed % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }, [activeEntry, now])

  const payPeriodProgress = metrics?.currentPeriod
  const periodHours = payPeriodProgress?.totalHours ?? 0

  if (loading) {
    return (
      <Page>
        <LoadingState />
      </Page>
    )
  }

  const shortDate = (d: string | Date) =>
    new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const timeOf = (d: string | Date) =>
    new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const weekPct = Math.min(100, (weekHours / otThreshold) * 100)

  return (
    <PullToRefresh onRefresh={load}>
      <Page>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <PageHeader
            eyebrow={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
            title={user?.name ? `Hi, ${user.name.split(' ')[0]}` : 'Home'}
            subtitle="Your week at a glance"
          />

          {/* Clock status */}
          <Link
            to="/"
            className="group mb-4 flex items-center justify-between gap-4 rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <div className="min-w-0">
              <Badge tone={isClockedIn ? 'success' : 'neutral'} dot pulse={isClockedIn}>
                {isClockedIn ? 'On the clock' : 'Off the clock'}
              </Badge>
              <p className="tabular mt-2 font-display text-3xl font-bold tracking-tight text-ink">
                {liveShiftLabel ?? formatHours(todayHours)}
              </p>
              <p className="mt-0.5 text-sm text-ink-muted">
                {activeEntry ? `Shift started ${timeOf(activeEntry.clockIn)}` : 'Worked today'}
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1 rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent transition-colors group-hover:bg-accent-hover">
              {isClockedIn ? 'Open clock' : 'Clock in'}
              <ChevronRightIcon className="h-4 w-4" aria-hidden />
            </span>
          </Link>

          {/* Week progress */}
          <Card className="mb-4" padding="md">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">This week</h2>
              <p className="tabular text-sm text-ink-muted">
                <span className="font-semibold text-ink">{formatHours(weekHours)}</span> of {otThreshold}h
              </p>
            </div>
            <div
              className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-label="Hours this week"
              aria-valuemin={0}
              aria-valuemax={otThreshold}
              aria-valuenow={Math.round(weekHours * 10) / 10}
            >
              <div
                className={`h-full rounded-full transition-[width] duration-700 ${hoursLeft <= 0 ? 'bg-warning' : 'bg-brand'}`}
                style={{ width: `${weekPct}%` }}
              />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
              <Stat label="Today" value={formatHours(todayHours)} />
              <Stat
                label={hoursLeft > 0 ? 'Until overtime' : 'Overtime'}
                value={formatHours(Math.abs(hoursLeft))}
                tone={hoursLeft <= 0 ? 'warning' : undefined}
              />
              <Stat
                label="Pay period"
                value={formatHours(periodHours)}
                hint={metrics?.payPeriod ? `${shortDate(metrics.payPeriod.start)} – ${shortDate(metrics.payPeriod.end)}` : undefined}
              />
            </div>
          </Card>

          {/* Next shift + timesheet */}
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <ShortcutCard to="/schedule" icon={CalendarDaysIcon} label="Next scheduled" value={nextShiftLabel} />
            <ShortcutCard
              to="/timesheet"
              icon={DocumentTextIcon}
              label="Timesheet"
              value={timesheetStatus ? String(timesheetStatus).toLowerCase() : 'Open'}
              capitalize
            />
          </div>

          {/* Recent activity */}
          <Card className="mb-4" padding="none">
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <h2 className="text-base font-semibold text-ink">Recent shifts</h2>
              <Link to="/timesheet" className="text-sm font-semibold text-accent-ink hover:underline">
                See all
              </Link>
            </div>
            {recent.length === 0 ? (
              <EmptyState icon={ClockIcon} title="No shifts this week yet" description="Clock in and they’ll show up here." />
            ) : (
              <ul className="divide-y divide-line px-5 pb-2">
                {recent.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        {new Date(entry.clockIn).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
                      </p>
                      <p className="tabular text-ink-muted">
                        {timeOf(entry.clockIn)} – {entry.clockOut ? timeOf(entry.clockOut) : 'now'}
                      </p>
                    </div>
                    <span className="tabular shrink-0 font-semibold text-ink">{formatHours(hoursFromEntry(entry, now))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Link to="/dashboard" className="block">
            <Button variant="secondary" size="md" fullWidth>
              Detailed metrics
            </Button>
          </Link>
        </motion.div>
      </Page>
    </PullToRefresh>
  )
}

function ShortcutCard({
  to,
  icon: Icon,
  label,
  value,
  capitalize,
}: {
  to: string
  icon: typeof ClockIcon
  label: string
  value: string
  capitalize?: boolean
}) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        <p className={`truncate font-semibold text-ink ${capitalize ? 'capitalize' : ''}`}>{value}</p>
      </div>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  )
}

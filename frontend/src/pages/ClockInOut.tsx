import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { PlusIcon, ClockIcon, CalendarDaysIcon } from '@heroicons/react/24/outline'
import TimePicker from '../components/TimePicker'
import ManualEntryForm from '../components/ManualEntryForm'
import WeekProgress from '../components/WeekProgress'
import Dialog from '../components/Dialog'
import Button from '../components/Button'
import Sheet from '../components/Sheet'
import PullToRefresh from '../components/PullToRefresh'
import { Badge, Card, Input, List, ListRow, Page, PageSkeleton, Stat } from '../components/ui'
import { timeEntriesAPI } from '../services/api'
import { useAuth } from '../hooks/useAuth'
import { useDialog } from '../hooks/useDialog'
import { useNow, formatClock } from '../hooks/useNow'
import { formatCurrency } from '../utils/date'
import type { TimeEntry } from '../types'

const BREAK_PRESETS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
]

/** Same limit the server uses to flag a long shift. */
const LONG_SHIFT_HOURS = 12

function errorMessage(error: unknown, fallback: string) {
  const e = error as { response?: { data?: { error?: unknown }; status?: number } }
  const raw = e.response?.data?.error
  if (typeof raw === 'string') return raw
  if (e.response?.status === 500) return 'Server error. Please try again.'
  return fallback
}

function timeLabel(d: Date) {
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export default function ClockInOut() {
  const { user } = useAuth()
  const [status, setStatus] = useState<{ isClockedIn: boolean; entry: TimeEntry | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [customTimeOpen, setCustomTimeOpen] = useState(false)
  const [customTime, setCustomTime] = useState(() => new Date())
  const [manualOpen, setManualOpen] = useState(false)
  const [breakSheetOpen, setBreakSheetOpen] = useState(false)
  const [customBreak, setCustomBreak] = useState('')
  const [busy, setBusy] = useState<'in' | 'out' | null>(null)
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await timeEntriesAPI.getStatus())
    } catch {
      // keep last known status
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
    const id = setInterval(loadStatus, 15_000)
    return () => clearInterval(id)
  }, [loadStatus])

  const entry = status?.isClockedIn ? status.entry : null
  const isClockedIn = Boolean(entry)
  const onBreak = Boolean(entry?.breaks?.some((b) => !b.endTime))
  // Tick every second while clocked in; once a minute otherwise (for the wall clock)
  const now = useNow(isClockedIn ? 1000 : 15_000)

  const toggleCustomTime = () => {
    if (!customTimeOpen) setCustomTime(new Date())
    setCustomTimeOpen((o) => !o)
  }

  const handleClockIn = async () => {
    if (busy) return
    setBusy('in')
    try {
      await timeEntriesAPI.clockIn(customTimeOpen ? customTime.toISOString() : undefined)
      setCustomTimeOpen(false)
      await loadStatus()
    } catch (error) {
      await showAlert('Could not clock in', errorMessage(error, 'Failed to clock in. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  // A shift this long usually means someone forgot to clock out
  const startClockOut = async () => {
    if (!entry) return
    const clockIn = new Date(entry.clockIn)
    const hours = ((customTimeOpen ? customTime : new Date()).getTime() - clockIn.getTime()) / 3_600_000
    if (hours > LONG_SHIFT_HOURS) {
      const keep = await showConfirm(
        'Did you forget to clock out?',
        `This would record a ${Math.floor(hours)}-hour shift, starting ${clockIn.toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        })}.`,
        'Hours are right',
        'Change finish time'
      )
      if (!keep) {
        if (!customTimeOpen) {
          setCustomTime(new Date(clockIn.getTime() + 8 * 3_600_000))
          setCustomTimeOpen(true)
        }
        return
      }
    }
    setBreakSheetOpen(true)
  }

  const finishClockOut = async (minutes: number | null) => {
    if (busy) return
    if (minutes != null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 24 * 60)) {
      await showAlert('Invalid break', 'Enter break time as whole minutes, for example 90 for 1 hour 30 minutes.')
      return
    }
    setBreakSheetOpen(false)
    setBusy('out')
    try {
      await timeEntriesAPI.clockOut(customTimeOpen ? customTime.toISOString() : undefined, minutes ?? undefined)
      setCustomTimeOpen(false)
      setCustomBreak('')
      await loadStatus()
    } catch (error) {
      await showAlert('Could not clock out', errorMessage(error, 'Failed to clock out. Please try again.'))
      setBreakSheetOpen(true)
    } finally {
      setBusy(null)
    }
  }

  const handleCancelClockIn = async () => {
    if (!entry) return
    const confirmed = await showConfirm(
      'Cancel this clock-in?',
      'The current shift will be deleted. Use this if you clocked in by mistake.',
      'Delete shift',
      'Keep clocked in'
    )
    if (!confirmed) return
    try {
      await timeEntriesAPI.deleteEntry(entry.id)
      await loadStatus()
    } catch (error) {
      await showAlert('Could not cancel', errorMessage(error, 'Failed to cancel clock-in.'))
    }
  }

  if (loading) return <PageSkeleton />

  const clockIn = entry ? new Date(entry.clockIn) : null
  const finishedBreakMinutes =
    entry?.breaks?.reduce((sum, b) => sum + (b.endTime ? b.duration || 0 : 0), 0) ?? 0
  const elapsedSeconds = clockIn ? (now.getTime() - clockIn.getTime()) / 1000 : 0
  const workedHours = Math.max(0, elapsedSeconds / 3600 - finishedBreakMinutes / 60)
  const earnings = workedHours * (user?.hourlyRate || 0)
  const customBreakValue = Number.parseInt(customBreak.trim(), 10)

  return (
    <PullToRefresh onRefresh={loadStatus}>
      <Page width="sm">
        {/* Hero: the one thing this screen is for */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card padded={false} className="mb-4 overflow-hidden">
            <div
              className={
                isClockedIn
                  ? 'bg-gradient-to-b from-okami-accent/15 to-transparent px-5 pb-2 pt-5 sm:px-6'
                  : 'px-5 pb-2 pt-5 sm:px-6'
              }
            >
              <div className="flex items-center justify-between gap-3">
                {isClockedIn ? (
                  <Badge tone={onBreak ? 'warning' : 'success'} dot>
                    {onBreak ? 'On break' : 'Clocked in'}
                  </Badge>
                ) : (
                  <Badge tone="neutral" dot>
                    Clocked out
                  </Badge>
                )}
                <p className="text-sm text-okami-muted">
                  {now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
                </p>
              </div>

              <div className="py-6 text-center sm:py-8">
                {isClockedIn && clockIn ? (
                  <>
                    <p className="font-display text-6xl font-bold tracking-tight text-okami-text tabular sm:text-7xl">
                      {formatClock(elapsedSeconds)}
                    </p>
                    <p className="mt-2 text-sm text-okami-muted">
                      Since {timeLabel(clockIn)}
                      {clockIn.toDateString() !== now.toDateString() &&
                        ` on ${clockIn.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-display text-6xl font-bold tracking-tight text-okami-text tabular sm:text-7xl">
                      {timeLabel(now)}
                    </p>
                    <p className="mt-2 text-sm text-okami-muted">Ready when you are</p>
                  </>
                )}
              </div>

              {isClockedIn && (
                <div className="mb-3 grid grid-cols-2 gap-3 rounded-xl bg-okami-subtle/70 px-4 py-3">
                  <Stat size="sm" label="Earned so far" value={formatCurrency(earnings)} tone="accent" />
                  <Stat
                    size="sm"
                    label="Breaks"
                    value={finishedBreakMinutes > 0 ? `${finishedBreakMinutes} min` : 'None yet'}
                  />
                </div>
              )}
            </div>

            <div className="space-y-3 px-5 pb-5 sm:px-6 sm:pb-6">
              <AnimatePresence initial={false}>
                {customTimeOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <TimePicker
                      value={customTime}
                      onChange={setCustomTime}
                      label={isClockedIn ? 'Clock-out time' : 'Clock-in time'}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {isClockedIn ? (
                <Button
                  variant="danger"
                  size="lg"
                  fullWidth
                  loading={busy === 'out'}
                  onClick={startClockOut}
                >
                  {busy === 'out'
                    ? 'Clocking out…'
                    : customTimeOpen
                      ? `Clock out at ${timeLabel(customTime)}`
                      : 'Clock out'}
                </Button>
              ) : (
                <Button variant="primary" size="lg" fullWidth loading={busy === 'in'} onClick={handleClockIn}>
                  {busy === 'in'
                    ? 'Clocking in…'
                    : customTimeOpen
                      ? `Clock in at ${timeLabel(customTime)}`
                      : 'Clock in'}
                </Button>
              )}

              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={toggleCustomTime}>
                  {customTimeOpen ? 'Use current time' : 'Use a different time'}
                </Button>
                {isClockedIn && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelClockIn}
                    className="!text-okami-danger hover:!bg-okami-danger/10"
                  >
                    Cancel clock-in
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </motion.div>

        <div className="mb-4">
          <WeekProgress liveEntry={entry} />
        </div>

        {!isClockedIn && (
          <List className="mb-4">
            <ListRow
              icon={<PlusIcon className="h-5 w-5" />}
              title="Add a missed shift"
              subtitle="Forgot to clock in or out? Enter it here."
              onClick={() => setManualOpen(true)}
            />
            <ListRow
              icon={<ClockIcon className="h-5 w-5" />}
              title="Timesheet"
              subtitle="Review and edit this pay period"
              to="/timesheet"
            />
            <ListRow
              icon={<CalendarDaysIcon className="h-5 w-5" />}
              title="Schedule"
              subtitle="Planned hours for the week"
              to="/schedule"
            />
          </List>
        )}
      </Page>

      <Sheet open={manualOpen} onClose={() => setManualOpen(false)} title="Add a missed shift">
        <ManualEntryForm
          onSuccess={() => {
            setManualOpen(false)
            loadStatus()
          }}
        />
      </Sheet>

      <Sheet open={breakSheetOpen} onClose={() => setBreakSheetOpen(false)} title="Any breaks this shift?">
        <p className="mb-4 text-sm text-okami-muted">Unpaid break time is subtracted from your hours.</p>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {BREAK_PRESETS.map((preset) => (
            <Button key={preset.minutes} variant="secondary" size="md" onClick={() => finishClockOut(preset.minutes)}>
              {preset.label}
            </Button>
          ))}
        </div>
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!Number.isNaN(customBreakValue)) finishClockOut(customBreakValue)
          }}
        >
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={24 * 60}
            step={1}
            value={customBreak}
            onChange={(e) => setCustomBreak(e.target.value)}
            placeholder="Other (minutes)"
            aria-label="Break minutes"
          />
          <Button type="submit" variant="secondary" disabled={Number.isNaN(customBreakValue)}>
            Use
          </Button>
        </form>
        <Button variant="primary" size="lg" fullWidth onClick={() => finishClockOut(null)}>
          No break, clock out
        </Button>
      </Sheet>

      <Dialog
        open={dialog.open}
        onClose={closeDialog}
        title={dialog.title}
        message={dialog.message}
        type={dialog.type}
        confirmText={dialog.confirmText}
        cancelText={dialog.cancelText}
        onConfirm={dialog.onConfirm}
        onCancel={dialog.onCancel}
      />
    </PullToRefresh>
  )
}

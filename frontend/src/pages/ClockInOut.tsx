import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import TimePicker from '../components/TimePicker'
import ManualEntryForm from '../components/ManualEntryForm'
import ActiveTimer from '../components/ActiveTimer'
import WeeklySummary from '../components/WeeklySummary'
import Dialog from '../components/Dialog'
import Button from '../components/Button'
import PullToRefresh from '../components/PullToRefresh'
import { Badge, Card, CardHeader, LoadingState, Page, PageHeader } from '../components/ui'
import { timeEntriesAPI } from '../services/api'
import { useAuth } from '../hooks/useAuth'
import { useDialog } from '../hooks/useDialog'
import type { TimeEntry } from '../types'

export default function ClockInOut() {
  const { user } = useAuth()
  const [status, setStatus] = useState<{ isClockedIn: boolean; entry: TimeEntry | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [showManualEntry, setShowManualEntry] = useState(false)
  const [showTimePicker, setShowTimePicker] = useState(false)
  const [clockInTime, setClockInTime] = useState(new Date())
  const [clockOutTime, setClockOutTime] = useState(new Date())
  const [useCustomTime, setUseCustomTime] = useState(false)
  const [showBreakDialog, setShowBreakDialog] = useState(false)
  const [customBreakMinutes, setCustomBreakMinutes] = useState('')
  const [isClockingIn, setIsClockingIn] = useState(false)
  const [isClockingOut, setIsClockingOut] = useState(false)
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()

  useEffect(() => {
    loadStatus()
    const interval = setInterval(loadStatus, 5000) // Refresh every 5 seconds for real-time updates
    return () => clearInterval(interval)
  }, [])

  const loadStatus = async () => {
    try {
      const data = await timeEntriesAPI.getStatus()
      setStatus(data)
    } catch (error) {
      console.error('Failed to load status:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleClockIn = async () => {
    if (isClockingIn) return
    setIsClockingIn(true)
    try {
      const time = useCustomTime ? clockInTime.toISOString() : undefined
      await timeEntriesAPI.clockIn(time)
      await loadStatus()
      setUseCustomTime(false)
      setShowTimePicker(false)
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { error?: string }; status?: number }; message?: string }
      const message =
        axiosError.response?.data?.error ||
        (axiosError.response?.status === 500 ? 'Server error. Please try again.' : 'Failed to clock in. Please try again.')
      await showAlert('Error', message)
    } finally {
      setIsClockingIn(false)
    }
  }

  const handleClockOut = async () => {
    // Show break dialog first
    setShowBreakDialog(true)
  }

  const handleBreakSelected = async (minutes: number | null) => {
    if (isClockingOut) return

    if (minutes != null) {
      if (!Number.isFinite(minutes) || minutes < 0 || !Number.isInteger(minutes)) {
        await showAlert('Invalid break', 'Enter break time as whole minutes (for example 90 for 1 hour 30 minutes).')
        return
      }
      if (minutes > 24 * 60) {
        await showAlert('Invalid break', 'Break cannot be more than 24 hours.')
        return
      }
    }

    setShowBreakDialog(false)
    setIsClockingOut(true)
    try {
      const time = useCustomTime ? clockOutTime.toISOString() : undefined
      // Use nullish coalescing so 0 minutes is sent correctly
      await timeEntriesAPI.clockOut(time, minutes ?? undefined)
      await loadStatus()
      setUseCustomTime(false)
      setShowTimePicker(false)
      setCustomBreakMinutes('')
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { error?: string | unknown }; status?: number } }
      const raw = axiosError.response?.data?.error
      const message =
        typeof raw === 'string'
          ? raw
          : Array.isArray(raw)
            ? 'Invalid break or clock-out time. Please try again.'
            : axiosError.response?.status === 500
              ? 'Server error. Please try again.'
              : 'Failed to clock out. Please try again.'
      await showAlert('Error', message)
      setShowBreakDialog(true)
    } finally {
      setIsClockingOut(false)
    }
  }

  const applyCustomBreakMinutes = () => {
    const minutes = Number.parseInt(String(customBreakMinutes).trim(), 10)
    if (!customBreakMinutes.trim() || Number.isNaN(minutes) || minutes < 0) {
      void showAlert('Invalid break', 'Enter break time as whole minutes (for example 90 for 1 hour 30 minutes).')
      return
    }
    void handleBreakSelected(minutes)
  }

  const handleCancelClockIn = async () => {
    if (!currentEntry) return
    
    const confirmed = await showConfirm(
      'Cancel Clock In',
      'Are you sure you want to cancel this clock-in? This will delete the current time entry.',
      'Cancel Clock In',
      'Keep Clocked In'
    )
    
    if (confirmed) {
      try {
        await timeEntriesAPI.deleteEntry(currentEntry.id)
        await loadStatus()
        await showAlert('Success', 'Clock-in cancelled successfully')
      } catch (error: unknown) {
        const axiosError = error as { response?: { data?: { error?: string } } }
        await showAlert('Error', axiosError.response?.data?.error || 'Failed to cancel clock-in')
      }
    }
  }

  const isClockedIn = status?.isClockedIn || false
  const currentEntry = status?.entry ?? null

  if (loading) {
    return (
      <Page width="sm">
        <LoadingState />
      </Page>
    )
  }

  const toggleCustomTime = () => {
    setShowTimePicker(!showTimePicker)
    setUseCustomTime(!showTimePicker)
  }

  const customTimeSection = (value: Date, onChange: (d: Date) => void, label: string) => (
    <AnimatePresence initial={false}>
      {showTimePicker && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div className="mb-4 rounded-xl bg-surface-2 p-3">
            <TimePicker value={value} onChange={onChange} label={label} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = user?.name?.split(' ')[0]

  return (
    <PullToRefresh onRefresh={loadStatus}>
      <Page width="sm">
        <PageHeader
          eyebrow={new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
          title={firstName ? `${greeting}, ${firstName}` : greeting}
        />

        {isClockedIn && currentEntry && user ? (
          <ActiveTimer entry={currentEntry} user={user}>
            {customTimeSection(clockOutTime, setClockOutTime, 'Clock out time')}
            <Button
              type="button"
              variant="danger"
              size="lg"
              fullWidth
              loading={isClockingOut}
              onClick={handleClockOut}
            >
              {isClockingOut ? 'Clocking out…' : 'Clock out'}
            </Button>
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={toggleCustomTime}>
                {showTimePicker ? 'Use current time' : 'Set a different time'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCancelClockIn}
                className="!text-danger-ink hover:!bg-danger-soft"
              >
                Cancel shift
              </Button>
            </div>
          </ActiveTimer>
        ) : (
          <Card className="mb-4" padding="lg">
            <div className="mb-5 text-center">
              <Badge tone="neutral" dot>
                Off the clock
              </Badge>
              <p className="mt-3 text-sm text-ink-muted">
                {useCustomTime ? 'Pick when you started, then clock in.' : 'Start a shift whenever you’re ready.'}
              </p>
            </div>

            {customTimeSection(clockInTime, setClockInTime, 'Clock in time')}

            <Button
              type="button"
              variant="success"
              size="lg"
              fullWidth
              loading={isClockingIn}
              onClick={handleClockIn}
            >
              {isClockingIn ? 'Clocking in…' : useCustomTime ? 'Clock in at this time' : 'Clock in'}
            </Button>
            <div className="mt-3 text-center">
              <Button type="button" variant="ghost" size="sm" onClick={toggleCustomTime}>
                {showTimePicker ? 'Use current time' : 'Started earlier? Set a time'}
              </Button>
            </div>
          </Card>
        )}

        <WeeklySummary activeEntry={isClockedIn ? currentEntry : null} />

        {!isClockedIn && (
          <Card padding="md">
            <CardHeader
              title="Missed a punch?"
              description="Add a past shift by hand."
              action={
                <Button
                  type="button"
                  variant={showManualEntry ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setShowManualEntry(!showManualEntry)}
                >
                  {showManualEntry ? 'Close' : 'Add entry'}
                </Button>
              }
            />
            <AnimatePresence initial={false}>
              {showManualEntry && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="pt-4">
                    <ManualEntryForm
                      onSuccess={() => {
                        setShowManualEntry(false)
                        loadStatus()
                      }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </Card>
        )}

      {/* Break Selection Sheet — portaled so fixed centering uses the viewport */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showBreakDialog && (
              <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
                <motion.button
                  type="button"
                  aria-label="Close"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                  onClick={() => setShowBreakDialog(false)}
                />
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="break-sheet-title"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                  className="
                    relative z-10 flex max-h-[min(92dvh,100%)] w-full max-w-md flex-col
                    overflow-hidden rounded-t-card border border-line bg-surface shadow-pop
                    pb-[env(safe-area-inset-bottom)]
                    sm:rounded-card sm:pb-0
                  "
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex-1 overflow-y-auto px-5 py-6">
                    <h2
                      id="break-sheet-title"
                      className="mb-1 text-xl font-bold text-ink"
                    >
                      Did you take a break today?
                    </h2>
                    <p className="mb-5 text-sm text-ink-muted">
                      Pick a duration to subtract from your shift.
                    </p>

                    <div className="mb-4 grid grid-cols-3 gap-2">
                      <Button variant="outline" size="lg" onClick={() => handleBreakSelected(15)}>
                        15 min
                      </Button>
                      <Button variant="outline" size="lg" onClick={() => handleBreakSelected(30)}>
                        30 min
                      </Button>
                      <Button variant="outline" size="lg" onClick={() => handleBreakSelected(60)}>
                        1 hour
                      </Button>
                    </div>

                    <div className="mb-4 rounded-xl bg-surface-2 p-3">
                      <label htmlFor="custom-break" className="field-label">
                        Other amount (minutes)
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={24 * 60}
                          step={1}
                          value={customBreakMinutes}
                          onChange={(e) => setCustomBreakMinutes(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              applyCustomBreakMinutes()
                            }
                          }}
                          id="custom-break"
                          placeholder="e.g. 90 for 1h 30m"
                          className="field flex-1"
                        />
                        <Button
                          variant="primary"
                          size="md"
                          disabled={!String(customBreakMinutes).trim() || Number.isNaN(Number.parseInt(String(customBreakMinutes).trim(), 10))}
                          onClick={applyCustomBreakMinutes}
                        >
                          Use
                        </Button>
                      </div>
                    </div>

                    <Button
                      variant="secondary"
                      size="md"
                      fullWidth
                      onClick={() => handleBreakSelected(null)}
                    >
                      No break
                    </Button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Dialog */}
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
      </Page>
    </PullToRefresh>
  )
}

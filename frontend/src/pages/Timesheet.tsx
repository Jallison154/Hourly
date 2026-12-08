import { useEffect, useState, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { timesheetAPI, timeEntriesAPI, paycheckAPI } from '../services/api'
import { formatDate, formatDateWithDay, formatTime, formatHours, formatCurrency } from '../utils/date'
import { formatTimesheetAsText } from '../utils/timesheetFormatter'
import Dialog from '../components/Dialog'
import Sheet from '../components/Sheet'
import { useDialog } from '../hooks/useDialog'
import { useAuth } from '../hooks/useAuth'
import TimePicker from '../components/TimePicker'
import PullToRefresh from '../components/PullToRefresh'
import type { TimesheetData, Break } from '../types'
import { TrashIcon, PencilIcon, PlusIcon, EnvelopeIcon, Bars3Icon, ClipboardDocumentIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline'

/** Per-shift regular/overtime split and pay come from the server so they always match the week totals. */
function shiftPay(entry: { clockOut?: string | null; regularHours?: number; overtimeHours?: number; pay?: number | null }) {
  const regularHoursInEntry = entry.regularHours ?? 0
  const overtimeHoursInEntry = entry.overtimeHours ?? 0
  return {
    regularHoursInEntry,
    overtimeHoursInEntry,
    isOvertime: overtimeHoursInEntry > 0,
    entryPay: entry.clockOut && entry.pay != null ? entry.pay : null,
  }
}

export default function Timesheet() {
  const [timesheet, setTimesheet] = useState<TimesheetData | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [payPeriods, setPayPeriods] = useState<Array<{ start: string; end: string }>>([])
  const [selectedPeriod, setSelectedPeriod] = useState<{ start: string; end: string } | null>(null)
  const [isClockedIn, setIsClockedIn] = useState(false)
  const [editingEntry, setEditingEntry] = useState<{ id: string; clockIn: string; clockOut: string | null; notes?: string | null; breaks?: Array<{ id: string; breakType: string; startTime: string; endTime: string | null; duration: number | null; notes: string | null }> } | null>(null)
  const [creatingEntry, setCreatingEntry] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  
  // Pay Summary state
  const [calculation, setCalculation] = useState<any>(null)
  
  const { user } = useAuth()
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()
  const tz = user?.timezone ?? undefined
  const prevClockedInRef = useRef<boolean>(false)

  useEffect(() => {
    const initialize = async () => {
      try {
        const periods = await timesheetAPI.getPayPeriods()
        setPayPeriods(periods)
        if (periods.length > 0) {
          setSelectedPeriod(periods[0])
          // Load timesheet for first period
          await loadTimesheet(periods[0].start, periods[0].end)
        } else {
          setLoading(false)
        }
      } catch (error) {
        console.error('Failed to load pay periods:', error)
        setLoading(false)
      }
    }
    initialize()
  }, [])

  useEffect(() => {
    if (selectedPeriod && payPeriods.length > 0) {
      loadTimesheet(selectedPeriod.start, selectedPeriod.end)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod])

  // Check clock status periodically and refresh timesheet if clocked in
  useEffect(() => {
    const checkClockStatus = async () => {
      try {
        const status = await timeEntriesAPI.getStatus()
        const wasClockedIn = prevClockedInRef.current
        const isNowClockedIn = status.isClockedIn
        
        // Update ref before state to capture transition
        prevClockedInRef.current = isNowClockedIn
        setIsClockedIn(isNowClockedIn)
        
        // If we just clocked in and are viewing current period, refresh immediately
        if (isNowClockedIn && !wasClockedIn && selectedPeriod && payPeriods.length > 0) {
          const isCurrentPeriod = payPeriods[0] && 
            selectedPeriod.start === payPeriods[0].start && 
            selectedPeriod.end === payPeriods[0].end
          if (isCurrentPeriod) {
            loadTimesheet(selectedPeriod.start, selectedPeriod.end, true)
          }
        }
      } catch (error) {
        console.error('Failed to check clock status:', error)
      }
    }

    // Check immediately
    checkClockStatus()

    // Check every 3 seconds to detect clock in/out changes quickly
    const interval = setInterval(checkClockStatus, 3000)

    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod, payPeriods])

  // Auto-refresh timesheet when clocked in and viewing current period
  useEffect(() => {
    if (!isClockedIn || !selectedPeriod || payPeriods.length === 0) {
      return
    }

    // Only auto-refresh if viewing the current pay period (first period)
    const currentPeriod = payPeriods[0]
    const isCurrentPeriod = currentPeriod && 
      selectedPeriod.start === currentPeriod.start && 
      selectedPeriod.end === currentPeriod.end

    if (!isCurrentPeriod) {
      return
    }

    // Refresh timesheet every 2 seconds when clocked in (silent refresh - no loading state)
    // This allows you to see your pay increase in real-time
    const refreshInterval = setInterval(() => {
      loadTimesheet(selectedPeriod.start, selectedPeriod.end, true) // silent = true to avoid loading state
    }, 2000)

    return () => clearInterval(refreshInterval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClockedIn, selectedPeriod?.start, selectedPeriod?.end, payPeriods])

  const loadTimesheet = async (startDate?: string, endDate?: string, silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    try {
      const data = await timesheetAPI.getTimesheet(startDate, endDate)
      setTimesheet(data)
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } }; message?: string }
      console.error('Failed to load timesheet:', error)
      console.error('Error details:', axiosError.response?.data || axiosError.message)
      // Show error to user
      showAlert('Failed to load timesheet', axiosError.response?.data?.message || axiosError.message || 'An error occurred')
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }

  const refetchPayPeriodsAndTimesheet = useCallback(async () => {
    try {
      setLoading(true)
      const periods = await timesheetAPI.getPayPeriods()
      setPayPeriods(periods)
      if (periods.length > 0) {
        setSelectedPeriod((current) => {
          const stillValid = current && periods.some(
            p => p.start === current.start && p.end === current.end
          )
          return stillValid ? current : periods[0]
        })
        const current = selectedPeriod
        const stillValid = current && periods.some(
          p => p.start === current.start && p.end === current.end
        )
        const periodToLoad = stillValid ? current : periods[0]
        await loadTimesheet(periodToLoad.start, periodToLoad.end, true)
      }
    } catch (error) {
      console.error('Failed to refetch pay periods:', error)
    } finally {
      setLoading(false)
    }
  }, [selectedPeriod])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refetchPayPeriodsAndTimesheet()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refetchPayPeriodsAndTimesheet])

  const handleEditEntry = async (entry: { id: string; clockIn: string; clockOut: string | null; notes?: string | null }) => {
    try {
      // Fetch full entry with breaks
      const fullEntry = await timeEntriesAPI.getEntry(entry.id)
      setEditingEntry({
        id: fullEntry.id,
        clockIn: fullEntry.clockIn,
        clockOut: fullEntry.clockOut,
        notes: fullEntry.notes || null,
        breaks: fullEntry.breaks || []
      })
    } catch (error) {
      // Fallback to basic entry if fetch fails
    setEditingEntry(entry)
    }
  }

  const handleCreateEntry = () => {
    // Set default times for new entry (today, current time)
    const now = new Date()
    const defaultClockOut = new Date(now)
    defaultClockOut.setHours(defaultClockOut.getHours() + 8) // Default 8 hour shift
    
    setCreatingEntry(true)
    setEditingEntry({
      id: 'new',
      clockIn: now.toISOString(),
      clockOut: defaultClockOut.toISOString(),
      notes: null
    })
  }

  const handleSaveEdit = async (updates: { clockIn: string; clockOut: string | null; notes?: string | null }) => {
    if (!editingEntry) return

    try {
      if (editingEntry.id === 'new') {
        // Create new entry
        await timeEntriesAPI.createEntry({
          clockIn: updates.clockIn,
          clockOut: updates.clockOut || undefined,
          notes: updates.notes || undefined,
          isManualEntry: true
        })
        setCreatingEntry(false)
      } else {
        // Update existing entry
        await timeEntriesAPI.updateEntry(editingEntry.id, {
          clockIn: updates.clockIn,
          clockOut: updates.clockOut,
          notes: updates.notes || null
        })
      }
      setEditingEntry(null)
      // Reload data
      if (selectedPeriod) {
        await loadTimesheet(selectedPeriod.start, selectedPeriod.end)
        await loadPaycheckCalculation(selectedPeriod.start, selectedPeriod.end)
      }
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { error?: string } } }
      await showAlert('Error', axiosError.response?.data?.error || 'Failed to save entry')
    }
  }

  const handleDeleteEntry = async (entryId: string) => {
    const confirmed = await showConfirm(
      'Delete Time Entry',
      'Are you sure you want to delete this time entry? This action cannot be undone.',
      'Delete',
      'Cancel'
    )

    if (!confirmed) return

    try {
      await timeEntriesAPI.deleteEntry(entryId)
      // Reload the timesheet for the current period
      if (selectedPeriod) {
        await loadTimesheet(selectedPeriod.start, selectedPeriod.end)
      }
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { error?: string } } }
      await showAlert('Error', axiosError.response?.data?.error || 'Failed to delete entry')
    }
  }

  const handleCopyToClipboard = async () => {
    if (!timesheet) return
    
    try {
      const text = formatTimesheetAsText(timesheet)
      
      // Try modern clipboard API first (with proper undefined checks)
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
          return
        } catch (clipboardError) {
          console.warn('Clipboard API failed, trying fallback:', clipboardError)
          // Continue to fallback
        }
      }
      
      // Fallback for older browsers or when clipboard API isn't available
      const textArea = document.createElement('textarea')
      textArea.value = text
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      textArea.style.opacity = '0'
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      
      try {
        const successful = document.execCommand('copy')
        if (successful) {
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } else {
          throw new Error('execCommand copy failed')
        }
      } catch (execError) {
        console.error('Fallback copy method failed:', execError)
        throw execError
      } finally {
        document.body.removeChild(textArea)
      }
    } catch (error) {
      console.error('Failed to copy to clipboard:', error)
      await showAlert('Error', 'Failed to copy to clipboard. Please ensure you have clipboard permissions enabled.')
    }
  }

  const handleExportCsv = async () => {
    if (!selectedPeriod) return
    try {
      const blob = await timesheetAPI.exportCsv(selectedPeriod.start, selectedPeriod.end)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      const start = new Date(selectedPeriod.start)
      const end = new Date(selectedPeriod.end)
      const startStr = start.toISOString().slice(0, 10)
      const endStr = end.toISOString().slice(0, 10)
      const rawName = user?.name || 'user'
      const safeName = rawName.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'user'
      a.href = url
      a.download = `${safeName}-timesheet-${startStr}_to_${endStr}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Failed to export CSV:', error)
      await showAlert('Error', 'Failed to export CSV. Please try again.')
    }
  }

  const handleEmailTimesheet = () => {
    if (!timesheet || !selectedPeriod) return
    
    const text = formatTimesheetAsText(timesheet)
    
    // Get the months from the pay period for the subject
    const startDate = new Date(selectedPeriod.start)
    const endDate = new Date(selectedPeriod.end)
    const startMonth = startDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    const endMonth = endDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    
    let subject = ''
    if (startMonth === endMonth) {
      subject = `${startMonth} Timesheet`
    } else {
      subject = `${startMonth} - ${endMonth} Timesheet`
    }
    
    // Encode the email body and subject
    const encodedSubject = encodeURIComponent(subject)
    const encodedBody = encodeURIComponent(text)
    
    // Create mailto link
    const mailtoLink = `mailto:?subject=${encodedSubject}&body=${encodedBody}`
    
    // Open email client
    window.location.href = mailtoLink
  }

  // Load paycheck calculation when timesheet loads
  const loadPaycheckCalculation = async (startDate?: string, endDate?: string) => {
    try {
      const data = await paycheckAPI.getEstimate(startDate, endDate)
      setCalculation(data)
    } catch (error) {
      console.error('Failed to load paycheck calculation:', error)
      // Don't show error to user, just log it
    }
  }

  // Load paycheck calculation when period changes
  useEffect(() => {
    if (selectedPeriod) {
      loadPaycheckCalculation(selectedPeriod.start, selectedPeriod.end)
    }
  }, [selectedPeriod])

  const handleRefresh = async () => {
    await refetchPayPeriodsAndTimesheet()
    if (selectedPeriod) {
      await loadPaycheckCalculation(selectedPeriod.start, selectedPeriod.end)
    }
  }

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 page-with-nav">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-ink-muted">Loading...</div>
          </div>
        ) : !timesheet ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="text-danger-ink mb-2">Couldn’t load this timesheet</div>
              <div className="text-sm text-ink-muted">
                Pull down to try again.
              </div>
            </div>
          </div>
        ) : (
          <>
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <h1 className="text-2xl font-bold text-ink sm:text-3xl">
                Timesheet
              </h1>
              {/* Hamburger Menu Button */}
              <div className="relative">
                <motion.button
                  onClick={() => setShowMenu(!showMenu)}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-surface-3 text-ink transition-colors hover:bg-line-strong"
                  aria-label="Menu"
                >
                  <Bars3Icon className="h-6 w-6" />
                </motion.button>
                
                {/* Dropdown Menu */}
                {showMenu && (
                  <>
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowMenu(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      className="absolute right-0 z-50 mt-2 w-52 max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-surface py-1 shadow-xl"
                    >
                      <button
                        onClick={() => {
                          handleCreateEntry()
                          setShowMenu(false)
                        }}
                        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm text-ink hover:bg-surface-2"
                      >
                        <PlusIcon className="h-5 w-5" />
                        <span>Add Entry</span>
                      </button>
                      <button
                        onClick={async () => {
                          await handleCopyToClipboard()
                          setShowMenu(false)
                        }}
                        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm text-ink hover:bg-surface-2"
                      >
                        <ClipboardDocumentIcon className="h-5 w-5" />
                        <span>{copied ? 'Copied!' : 'Copy as Text'}</span>
                      </button>
                      <button
                        onClick={() => {
                          handleEmailTimesheet()
                          setShowMenu(false)
                        }}
                        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm text-ink hover:bg-surface-2"
                      >
                        <EnvelopeIcon className="h-5 w-5" />
                        <span>Email</span>
                      </button>
                      <button
                        onClick={async () => {
                          await handleExportCsv()
                          setShowMenu(false)
                        }}
                        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm text-ink hover:bg-surface-2"
                      >
                        <ArrowDownTrayIcon className="h-5 w-5" />
                        <span>Export CSV</span>
                      </button>
                    </motion.div>
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div>
                <label className="block text-sm font-medium text-ink mb-1">
                  Pay Period
                </label>
                <select
                  value={selectedPeriod ? `${selectedPeriod.start}|${selectedPeriod.end}` : ''}
                  onChange={(e) => {
                    const [start, end] = e.target.value.split('|')
                    if (start && end) {
                      setSelectedPeriod({ start, end })
                    }
                  }}
                  className="field sm:w-auto sm:min-w-[16rem]"
                >
                  {payPeriods.map((period, index) => {
                    const startDate = new Date(period.start)
                    const endDate = new Date(period.end)
                    const isCurrent = index === 0
                    return (
                      <option key={`${period.start}|${period.end}`} value={`${period.start}|${period.end}`}>
                        {formatDate(startDate, tz)} - {formatDate(endDate, tz)} {isCurrent ? '(Current)' : ''}
                      </option>
                    )
                  })}
                </select>
              </div>
              <div>
                <p className="text-sm text-ink-muted">
                  Hourly Rate: {formatCurrency(timesheet.user.hourlyRate)}/hr
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Weekly Breakdown */}
        {timesheet.weeks.map((week, weekIndex) => (
            <motion.div
              key={week.weekNumber}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: weekIndex * 0.1 }}
              className="mb-6 rounded-lg bg-surface p-4 shadow-lg sm:p-6"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <h2 className="text-xl font-semibold text-ink">
                  Week {week.weekNumber}
                </h2>
                <div className="text-right">
                  <div className="text-sm text-ink-muted">Total Hours</div>
                  <div className="text-2xl font-bold text-ink">
                    {formatHours(week.totalHours)}
                  </div>
                </div>
              </div>

              <div className="mb-4 text-sm text-ink-muted">
                {formatDate(week.start, tz)} - {formatDate(week.end, tz)}
              </div>

              {/* Phone: one card per shift. Wide screens keep the table. */}
              <div className="mb-4 space-y-2 md:hidden">
                {week.entries.map((entry) => {
                  const { regularHoursInEntry, overtimeHoursInEntry, isOvertime, entryPay } = shiftPay(entry)
                  const breakLabel = entry.breakHours > 0
                    ? `${formatHours(entry.breakHours)} break`
                    : entry.breaks.length > 0
                      ? entry.breaks.map((b) => `${b.breakType} ${b.duration || 0}m`).join(', ')
                      : null

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-lg border border-line p-3 ${isOvertime ? 'bg-danger-soft' : 'bg-surface-2'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink">
                            {formatDateWithDay(entry.clockIn, tz)}
                          </div>
                          <div className="mt-0.5 text-sm text-ink-muted">
                            {formatTime(entry.clockIn, tz)} – {entry.clockOut ? formatTime(entry.clockOut, tz) : 'Open'}
                          </div>
                          <div className={`mt-1 text-sm font-semibold ${isOvertime ? 'text-danger-ink' : 'text-ink'}`}>
                            {formatHours(entry.hours)} worked
                            {breakLabel ? <span className="font-normal text-ink-muted"> · {breakLabel}</span> : null}
                            {entryPay != null ? (
                              <span className={`font-semibold ${isOvertime ? 'text-danger-ink' : 'text-success-ink'}`}>
                                {' '}· {formatCurrency(entryPay)}
                              </span>
                            ) : null}
                          </div>
                          {isOvertime && overtimeHoursInEntry > 0 && (
                            <div className="mt-0.5 text-xs text-danger-ink">
                              {formatHours(regularHoursInEntry)} regular + {formatHours(overtimeHoursInEntry)} overtime
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditEntry({
                              id: entry.id,
                              clockIn: entry.clockIn,
                              clockOut: entry.clockOut,
                              notes: entry.notes || null
                            })}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-accent hover:bg-accent-soft"
                            aria-label="Edit entry"
                          >
                            <PencilIcon className="h-5 w-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-danger-ink hover:bg-danger-soft"
                            aria-label="Delete entry"
                          >
                            <TrashIcon className="h-5 w-5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="mb-4 hidden overflow-x-auto md:block">
                <table className="min-w-full divide-y divide-line">
                  <thead className="bg-surface-2">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Clock In
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Clock Out
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Hours
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Breaks
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Daily Pay
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-surface divide-y divide-line">
                    {week.entries.map((entry) => {
                      const { regularHoursInEntry, overtimeHoursInEntry, isOvertime, entryPay } = shiftPay(entry)
                      
                      const rowClass = isOvertime 
                        ? 'bg-danger-soft' 
                        : ''
                      
                      return (
                        <tr key={entry.id} className={rowClass}>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-ink">
                          <div>{formatDateWithDay(entry.clockIn, tz)}</div>
                        </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-ink">
                            {formatTime(entry.clockIn, tz)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-ink">
                            {entry.clockOut ? formatTime(entry.clockOut, tz) : '-'}
                          </td>
                          <td className={`px-4 py-3 whitespace-nowrap text-sm font-semibold ${isOvertime ? 'text-danger-ink' : 'text-ink'}`}>
                            {formatHours(entry.hours)}
                            {isOvertime && overtimeHoursInEntry > 0 && (
                              <span className="text-xs ml-1 text-danger-ink">
                                ({formatHours(regularHoursInEntry)} reg + {formatHours(overtimeHoursInEntry)} OT)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-ink-muted">
                            {entry.breaks.length > 0 ? (
                              <div>
                                {entry.breaks.map((b) => (
                                  <div key={b.id} className="text-xs">
                                    {b.breakType}: {b.duration || 0}m
                                  </div>
                                ))}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className={`px-4 py-3 whitespace-nowrap text-sm font-semibold ${isOvertime ? 'text-danger-ink' : 'text-success-ink'}`}>
                            {entryPay != null ? formatCurrency(entryPay) : '-'}
                          </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm">
                          <div className="flex items-center gap-3">
                            <motion.button
                              onClick={() => handleEditEntry({
                                id: entry.id,
                                clockIn: entry.clockIn,
                                clockOut: entry.clockOut,
                                notes: entry.notes || null
                              })}
                              whileTap={{ scale: 0.97, opacity: 0.8 }}
                              transition={{ duration: 0.1 }}
                              className="p-1.5 text-accent hover:text-accent-hover hover:bg-accent-soft rounded transition-colors"
                              title="Edit entry"
                            >
                              <PencilIcon className="h-5 w-5" />
                            </motion.button>
                            <motion.button
                              onClick={() => handleDeleteEntry(entry.id)}
                              whileTap={{ scale: 0.97, opacity: 0.8 }}
                              transition={{ duration: 0.1 }}
                              className="p-1.5 text-danger-ink hover:text-danger hover:bg-danger-soft rounded transition-colors"
                              title="Delete entry"
                            >
                              <TrashIcon className="h-5 w-5" />
                            </motion.button>
                          </div>
                        </td>
                      </tr>
                      )
                    })}
                    </tbody>
                </table>
              </div>

              {/* Week Pay Summary */}
              <div className="bg-surface-2 rounded-lg p-4">
                {(() => {
                  // Use backend-calculated values from week.pay
                  const weekPay = week.pay
                  const totalGrossPay = weekPay.grossPay
                  const totalNetPay = weekPay.netPay
                  const totalRegularHours = weekPay.regularHours
                  const totalOvertimeHours = weekPay.overtimeHours
                  const totalRegularPay = weekPay.regularPay
                  const totalOvertimePay = weekPay.overtimePay
                  
                  return (
                    <>
                      <div className="mb-3">
                        <div className="text-xs text-ink-muted mb-2">Hours Breakdown</div>
                        <div className="flex gap-4 text-sm">
                          <div>
                            <span className="text-ink-muted">Regular: </span>
                            <span className="font-semibold text-ink">
                              {formatHours(totalRegularHours)}
                            </span>
                          </div>
                          {totalOvertimeHours > 0 && (
                            <div>
                              <span className="text-accent">Overtime: </span>
                              <span className="font-semibold text-accent">
                                {formatHours(totalOvertimeHours)} (1.5x)
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <div className="text-ink-muted">Regular Pay</div>
                          <div className="font-semibold text-ink">
                            {formatCurrency(totalRegularPay)}
                          </div>
                        </div>
                        {totalOvertimePay > 0 && (
                          <div className="border-l-4 border-accent pl-3">
                            <div className="text-accent font-medium">Overtime Pay</div>
                            <div className="font-semibold text-accent">
                              {formatCurrency(totalOvertimePay)}
                            </div>
                          </div>
                        )}
                        <div>
                          <div className="text-ink-muted">Gross Pay</div>
                          <div className="font-semibold text-ink">
                            {formatCurrency(totalGrossPay)}
                          </div>
                        </div>
                        <div>
                          <div className="text-ink-muted">Net Pay</div>
                          <div className="font-semibold text-accent">
                            {formatCurrency(totalNetPay)}
                          </div>
                        </div>
                      </div>
                    </>
                  )
                })()}
            </div>
          </motion.div>
        ))}

        {/* Pay Summary */}
        {calculation && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: timesheet.weeks.length * 0.1 }}
            className="bg-surface rounded-lg shadow-lg p-6 mb-6"
          >
            <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-xl font-bold text-ink sm:text-2xl">
                Pay Summary
              </h2>
              {calculation.payPeriod && (
                <div className="text-sm text-ink-muted">
                  {formatDate(calculation.payPeriod.start, tz)} – {formatDate(calculation.payPeriod.end, tz)}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div>
                <div className="text-sm text-ink-muted mb-1">Regular Hours</div>
                <div className="text-xl font-bold text-ink">
                  {formatHours(calculation.regularHours)}
                </div>
              </div>
              {calculation.overtimeHours > 0 && (
                <div>
                  <div className="text-sm text-ink-muted mb-1">Overtime Hours</div>
                  <div className="text-xl font-bold text-ink">
                    {formatHours(calculation.overtimeHours)}
                  </div>
                </div>
              )}
              <div>
                <div className="text-sm text-ink-muted mb-1">Gross Pay</div>
                <div className="text-xl font-bold text-ink">
                  {formatCurrency(calculation.grossPay)}
                </div>
              </div>
              <div>
                <div className="text-sm text-ink-muted mb-1">Net Pay</div>
                <div className="text-2xl font-bold text-accent">
                  {formatCurrency(calculation.netPay)}
                </div>
              </div>
            </div>

            {/* Tax Breakdown */}
            <div className="border-t pt-4">
              <h3 className="text-lg font-semibold text-ink mb-3">
                Tax Breakdown
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Federal Tax</span>
                  <span className="text-ink">
                    {formatCurrency(calculation.federalTax)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">
                    Montana state tax
                  </span>
                  <span className="text-ink">
                    {formatCurrency(calculation.stateTax)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">FICA (Social Security + Medicare)</span>
                  <span className="text-ink">
                    {formatCurrency(calculation.fica)}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2 font-bold">
                  <span className="text-ink">Total Taxes</span>
                  <span className="text-ink">
                    {formatCurrency(
                      calculation.federalTax + calculation.stateTax + calculation.fica
                    )}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
          </>
        )}
      </motion.div>

      {/* Edit/Create Entry Modal */}
      <Sheet
        open={!!editingEntry}
        title={creatingEntry ? 'Add Time Entry' : 'Edit Time Entry'}
        onClose={() => {
          setEditingEntry(null)
          setCreatingEntry(false)
        }}
      >
        {editingEntry && (
          <EditEntryForm
            entry={editingEntry}
            timeZone={tz}
            isCreating={creatingEntry}
            onSave={handleSaveEdit}
            onCancel={() => {
              setEditingEntry(null)
              setCreatingEntry(false)
            }}
          />
        )}
      </Sheet>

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
      </div>
    </PullToRefresh>
  )
}

// Edit Entry Form Component
function EditEntryForm({
  entry,
  timeZone,
  isCreating = false,
  onSave,
  onCancel
}: {
  entry: { id: string; clockIn: string; clockOut: string | null; notes?: string | null; breaks?: Array<{ id: string; breakType: string; startTime: string; endTime: string | null; duration: number | null; notes: string | null }> }
  timeZone?: string
  isCreating?: boolean
  onSave: (updates: { clockIn: string; clockOut: string | null; notes?: string | null }) => void
  onCancel: () => void
}) {
  const [clockIn, setClockIn] = useState(() => new Date(entry.clockIn))
  const [clockOut, setClockOut] = useState(() => {
    if (entry.clockOut) {
      return new Date(entry.clockOut)
    }
    // Default to 1 hour after clock in if no clock out
    const defaultOut = new Date(entry.clockIn)
    defaultOut.setHours(defaultOut.getHours() + 1)
    return defaultOut
  })
  const [hasClockOut, setHasClockOut] = useState(!!entry.clockOut)
  const [notes, setNotes] = useState(entry.notes || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [breaks, setBreaks] = useState<Break[]>(() => {
    // Ensure breaks match the Break type structure
    if (!entry.breaks) return []
    return entry.breaks.map(breakItem => ({
      id: breakItem.id,
      timeEntryId: entry.id,
      breakType: breakItem.breakType as 'lunch' | 'rest' | 'other',
      startTime: breakItem.startTime,
      endTime: breakItem.endTime,
      duration: breakItem.duration,
      notes: breakItem.notes,
      createdAt: (breakItem as any).createdAt || new Date().toISOString(),
      updatedAt: (breakItem as any).updatedAt || new Date().toISOString()
    }))
  })
  const [showAddBreak, setShowAddBreak] = useState(false)
  const makeDefaultBreak = () => {
    const start = new Date(entry.clockIn)
    return {
      breakType: 'lunch' as 'lunch' | 'rest' | 'other',
      startTime: start,
      endTime: new Date(start.getTime() + 30 * 60 * 1000),
      hasEndTime: true,
      duration: 30,
      notes: '',
    }
  }
  const [newBreak, setNewBreak] = useState(makeDefaultBreak)
  const [loadingBreaks, setLoadingBreaks] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSaving(true)

    try {
      // Validate clock out is after clock in
      if (hasClockOut && clockOut <= clockIn) {
        setError('Clock out time must be after clock in time')
        setSaving(false)
        return
      }

      await onSave({
        clockIn: clockIn.toISOString(),
        clockOut: hasClockOut ? clockOut.toISOString() : null,
        notes: notes || null
      })
      
      // Reload breaks after save to ensure we have latest data
      if (entry.id !== 'new') {
        try {
          const updatedEntry = await timeEntriesAPI.getEntry(entry.id)
          setBreaks(updatedEntry.breaks || [])
        } catch (err) {
          console.error('Failed to reload breaks:', err)
        }
      }
    } catch (error) {
      console.error('Error saving entry:', error)
      setError('Failed to save entry')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-danger-soft border border-danger/50 text-danger-ink rounded">
          {error}
        </div>
      )}

      <TimePicker
        value={clockIn}
        onChange={setClockIn}
        label="Clock In"
      />

      <div className="flex items-center space-x-2">
        <input
          type="checkbox"
          id="hasClockOut"
          checked={hasClockOut}
          onChange={(e) => setHasClockOut(e.target.checked)}
          className="h-5 w-5 rounded accent-[rgb(var(--c-accent))]"
        />
        <label htmlFor="hasClockOut" className="text-sm text-ink">
          Has clock out time
        </label>
      </div>

      {hasClockOut && (
        <TimePicker
          value={clockOut}
          onChange={setClockOut}
          label="Clock Out"
        />
      )}

      {/* Break Management */}
      {entry.id !== 'new' && (
        <div className="border-t pt-4">
          <div className="flex justify-between items-center mb-3">
            <label className="block text-sm font-medium text-ink">
              Breaks
            </label>
            <motion.button
              type="button"
              onClick={() => {
                const next = !showAddBreak
                setShowAddBreak(next)
                if (next) {
                  setError('')
                  setNewBreak(makeDefaultBreak())
                }
              }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-3 py-1 bg-success hover:bg-success/90 text-on-success text-sm rounded-lg transition-colors"
            >
              + Add Break
            </motion.button>
          </div>

          {breaks.length > 0 && (
            <div className="space-y-2 mb-3">
              {breaks.map((b) => (
                <div
                  key={b.id}
                  className="bg-surface-2 rounded-lg p-3 flex justify-between items-center"
                >
                  <div className="flex-1">
                    <div className="font-semibold text-ink capitalize text-sm">
                      {b.breakType}
                    </div>
                    <div className="text-xs text-ink-muted">
                      {formatTime(b.startTime, timeZone)}
                      {b.endTime && ` - ${formatTime(b.endTime, timeZone)}`}
                      {b.duration !== null && b.duration !== undefined && ` (${b.duration}m)`}
                    </div>
                    {b.notes && (
                      <div className="text-xs text-ink-muted mt-1">{b.notes}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        setLoadingBreaks(true)
                        await timeEntriesAPI.deleteBreak(b.id)
                        setBreaks(breaks.filter(br => br.id !== b.id))
                      } catch (err: unknown) {
                        const axiosError = err as { response?: { data?: { error?: string } } }
                        setError(axiosError.response?.data?.error || 'Failed to delete break')
                      } finally {
                        setLoadingBreaks(false)
                      }
                    }}
                    disabled={loadingBreaks}
                    className="px-2 py-1 bg-danger hover:bg-danger/90 text-on-danger text-xs rounded transition-colors disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}

          <AnimatePresence>
            {showAddBreak && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-surface-2 rounded-lg p-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Break Type
                  </label>
                  <select
                    value={newBreak.breakType}
                    onChange={(e) => setNewBreak({ ...newBreak, breakType: e.target.value as 'lunch' | 'rest' | 'other' })}
                    className="field text-sm"
                  >
                    <option value="lunch">Lunch</option>
                    <option value="rest">Rest Break</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Start Time
                    </label>
                    <TimePicker
                      value={newBreak.startTime}
                      onChange={(date) => setNewBreak({ ...newBreak, startTime: date })}
                      label=""
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Duration (min)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={24 * 60}
                      step={1}
                      value={newBreak.duration}
                      onChange={(e) =>
                        setNewBreak({
                          ...newBreak,
                          duration: Number.parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="field text-sm"
                    />
                    <p className="mt-1 text-[11px] text-ink-muted">
                      90 = 1h 30m
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={newBreak.notes}
                    onChange={(e) => setNewBreak({ ...newBreak, notes: e.target.value })}
                    className="field text-sm"
                    placeholder="Break notes..."
                  />
                </div>

                <div className="flex gap-2">
                  <motion.button
                    type="button"
                    onClick={async () => {
                      try {
                        setError('')
                        setLoadingBreaks(true)
                        const duration = Number(newBreak.duration)
                        if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(duration)) {
                          setError('Enter break duration as whole minutes (for example 90).')
                          return
                        }

                        const shiftStart = new Date(entry.clockIn)
                        const shiftEnd = hasClockOut
                          ? clockOut
                          : entry.clockOut
                            ? new Date(entry.clockOut)
                            : null

                        let breakStart = new Date(newBreak.startTime)
                        // Keep the break inside this entry's shift (not "now")
                        if (breakStart < shiftStart || (shiftEnd && breakStart > shiftEnd)) {
                          breakStart = new Date(shiftStart)
                        }

                        const breakEnd = new Date(breakStart.getTime() + duration * 60 * 1000)
                        if (shiftEnd && breakEnd > shiftEnd) {
                          const maxMinutes = Math.max(
                            0,
                            Math.floor((shiftEnd.getTime() - breakStart.getTime()) / 60000)
                          )
                          setError(
                            maxMinutes > 0
                              ? `Break of ${duration} minutes is too long for this shift. Max is ${maxMinutes} minutes.`
                              : 'Break does not fit inside this shift. Adjust the entry times first.'
                          )
                          return
                        }

                        const addedBreak = await timeEntriesAPI.addBreak(entry.id, {
                          breakType: newBreak.breakType,
                          startTime: breakStart.toISOString(),
                          endTime: breakEnd.toISOString(),
                          duration,
                          notes: newBreak.notes || undefined,
                        })
                        setBreaks([...breaks, addedBreak])
                        setNewBreak(makeDefaultBreak())
                        setShowAddBreak(false)
                      } catch (err: unknown) {
                        const axiosError = err as { response?: { data?: { error?: string } } }
                        setError(axiosError.response?.data?.error || 'Failed to add break')
                      } finally {
                        setLoadingBreaks(false)
                      }
                    }}
                    disabled={loadingBreaks}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex-1 px-3 py-2 bg-accent hover:bg-accent-hover text-on-accent text-sm rounded-lg transition-colors disabled:opacity-50"
                  >
                    Add Break
                  </motion.button>
                  <motion.button
                    type="button"
                    onClick={() => {
                      setShowAddBreak(false)
                      setNewBreak(makeDefaultBreak())
                    }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="px-3 py-2 bg-surface-3 hover:bg-line-strong text-ink text-sm rounded-lg transition-colors"
                  >
                    Cancel
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-ink mb-2">
          Notes (optional)
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="field"
          placeholder="Add any notes about this entry..."
        />
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 px-4 py-2 border border-line rounded-lg text-ink hover:bg-surface-2 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 px-4 py-2 bg-accent hover:bg-accent-hover text-on-accent rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving...' : isCreating ? 'Create Entry' : 'Save Changes'}
        </button>
      </div>
    </form>
  )
}


import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { paycheckAPI, userAPI, timesheetAPI, timeEntriesAPI } from '../services/api'
import Dialog from '../components/Dialog'
import Sheet from '../components/Sheet'
import { useDialog } from '../hooks/useDialog'
import { formatCurrency, formatHours, formatDate, formatTime, formatDateWithDay } from '../utils/date'
import TimePicker from '../components/TimePicker'
import type { PayCalculation, Break } from '../types'

export default function PaycheckCalculator() {
  const [hourlyRate, setHourlyRate] = useState(0)
  const [hours, setHours] = useState('')
  const [calculation, setCalculation] = useState<PayCalculation & {
    hourlyRate?: number
    weeklyBreakdown?: Array<PayCalculation & { weekNumber: number; start: string; end: string }>
    payPeriod?: { start: string; end: string }
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [useCurrentPeriod, setUseCurrentPeriod] = useState(true)
  const [payPeriods, setPayPeriods] = useState<Array<{ start: string; end: string }>>([])
  const [selectedPeriod, setSelectedPeriod] = useState<{ start: string; end: string } | null>(null)
  const [selectedWeek, setSelectedWeek] = useState<(PayCalculation & { weekNumber: number; start: string; end: string; entries?: Array<{ id: string; clockIn: string; clockOut: string | null; totalBreakMinutes: number; notes: string | null; breaks: Array<{ id: string; breakType: string; startTime: string; endTime: string | null; duration: number | null; notes: string | null }>; hours: number }> }) | null>(null)
  const [editingEntry, setEditingEntry] = useState<{ id: string; clockIn: string; clockOut: string | null; notes?: string | null; breaks?: Array<{ id: string; breakType: string; startTime: string; endTime: string | null; duration: number | null; notes: string | null }> } | null>(null)
  const { dialog, showAlert, closeDialog } = useDialog()

  useEffect(() => {
    loadUserProfile()
    loadPayPeriods()
  }, [])

  useEffect(() => {
    if (useCurrentPeriod && selectedPeriod) {
      loadPeriodEstimate(selectedPeriod.start, selectedPeriod.end)
    } else if (!useCurrentPeriod && hours) {
      // Don't auto-load if manually entering hours
    }
  }, [useCurrentPeriod, selectedPeriod])

  const loadUserProfile = async () => {
    try {
      const user = await userAPI.getProfile()
      setHourlyRate(user.hourlyRate)
    } catch (error) {
      console.error('Failed to load user profile:', error)
    }
  }

  const loadPayPeriods = async () => {
    try {
      const periods = await timesheetAPI.getPayPeriods()
      setPayPeriods(periods)
      if (periods.length > 0) {
        setSelectedPeriod(periods[0])
      }
    } catch (error) {
      console.error('Failed to load pay periods:', error)
    }
  }

  const loadPeriodEstimate = async (startDate?: string, endDate?: string) => {
    setLoading(true)
    try {
      const data = await paycheckAPI.getEstimate(startDate, endDate)
      setCalculation(data)
    } catch (error) {
      console.error('Failed to load estimate:', error)
      await showAlert('Error', 'Failed to load paycheck estimate')
    } finally {
      setLoading(false)
    }
  }

  const handleCalculate = async () => {
    if (!hours || !hourlyRate) {
      await showAlert('Validation Error', 'Please enter hours and hourly rate')
      return
    }

    setLoading(true)
    try {
      const data = await paycheckAPI.getEstimate(undefined, undefined, {
        hours: parseFloat(hours),
        hourlyRate
      })
      setCalculation(data)
    } catch (error) {
      console.error('Failed to calculate:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading && !calculation) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-ink-muted">Loading...</div>
      </div>
    )
  }

  return (
    <>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 page-with-nav">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="mb-6 text-2xl font-bold text-ink sm:mb-8 sm:text-3xl">
            Paycheck Calculator
          </h1>

        {/* Calculator Input */}
        <div className="bg-surface rounded-lg shadow-lg p-6 mb-6">
          <div className="space-y-4">
            <div className="flex items-center space-x-2 mb-4">
              <input
                type="checkbox"
                id="useCurrentPeriod"
                checked={useCurrentPeriod}
                onChange={(e) => setUseCurrentPeriod(e.target.checked)}
                className="h-5 w-5 rounded accent-[rgb(var(--c-accent))]"
              />
              <label htmlFor="useCurrentPeriod" className="text-sm text-ink">
                Use pay period hours
              </label>
            </div>

            {useCurrentPeriod && payPeriods.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  Select Pay Period
                </label>
                <select
                  value={selectedPeriod ? `${selectedPeriod.start}|${selectedPeriod.end}` : ''}
                  onChange={(e) => {
                    const [start, end] = e.target.value.split('|')
                    setSelectedPeriod({ start, end })
                  }}
                  className="field"
                >
                  {payPeriods.map((period, index) => (
                    <option key={`${period.start}|${period.end}`} value={`${period.start}|${period.end}`}>
                      {formatDate(period.start)} - {formatDate(period.end)}
                      {index === 0 ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!useCurrentPeriod && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-ink mb-2">
                    Hours
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    className="field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink mb-2">
                    Hourly Rate
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(parseFloat(e.target.value))}
                    className="field"
                  />
                </div>
              </div>
            )}

            {!useCurrentPeriod && (
              <motion.button
                onClick={handleCalculate}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full bg-accent hover:bg-accent-hover text-on-accent font-semibold py-3 rounded-lg transition-colors"
              >
                Calculate
              </motion.button>
            )}
          </div>
        </div>

        {/* Calculation Results */}
        {calculation && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Summary */}
            <div className="bg-surface rounded-lg shadow-lg p-6">
              <div className="mb-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-bold text-ink sm:text-2xl">
                  Pay Summary
                </h2>
                {calculation.payPeriod && (
                  <div className="text-sm text-ink-muted">
                    {formatDate(calculation.payPeriod.start)} - {formatDate(calculation.payPeriod.end)}
                  </div>
                )}
              </div>
              <p className="mb-4 text-xs text-okami-muted leading-relaxed">
                Tax year {calculation.taxYear ?? new Date().getFullYear()} estimate. Results may not match payroll
                withholding because of W-4 selections, pretax benefits, retirement deductions,
                dependents, additional withholding, local taxes, and employer payroll rules.
                Montana income tax uses progressive brackets (not a flat rate) for this tax year.
              </p>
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
                      Montana State Tax {calculation.stateTaxRate ? `(${(calculation.stateTaxRate * 100).toFixed(2)}%)` : '(Progressive: 4.7% up to $21,100, 5.9% above)'}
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
            </div>

            {/* Weekly Breakdown */}
            {calculation.weeklyBreakdown && calculation.weeklyBreakdown.length > 0 && (
              <div className="bg-surface rounded-lg shadow-lg p-6">
                <h2 className="text-2xl font-bold text-ink mb-6">
                  Weekly Breakdown
                </h2>
                <div className="space-y-4">
                  {calculation.weeklyBreakdown.map((week) => (
                    <motion.div
                      key={week.weekNumber}
                      onClick={() => setSelectedWeek(week)}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className="bg-surface-2 rounded-lg p-4 cursor-pointer transition-shadow hover:shadow-md"
                    >
                      <div className="flex justify-between items-center mb-2">
                        <h3 className="font-semibold text-ink">
                          Week {week.weekNumber}
                        </h3>
                        <div className="text-right">
                          <div className="text-sm text-ink-muted">Net Pay</div>
                          <div className="text-lg font-bold text-accent">
                            {formatCurrency(week.netPay)}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <div className="text-ink-muted">Hours</div>
                          <div className="font-semibold text-ink">
                            {formatHours(week.regularHours + week.overtimeHours)}
                          </div>
                        </div>
                        <div>
                          <div className="text-ink-muted">Gross</div>
                          <div className="font-semibold text-ink">
                            {formatCurrency(week.grossPay)}
                          </div>
                        </div>
                        <div>
                          <div className="text-ink-muted">Taxes</div>
                          <div className="font-semibold text-ink">
                            {formatCurrency(week.federalTax + week.stateTax + week.fica)}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 text-center text-xs text-ink-muted">
                        Tap for details
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
        </motion.div>
      </div>

      {/* Week Breakdown Modal */}
      <Sheet
        open={!!selectedWeek}
        wide
        title={selectedWeek ? `Week ${selectedWeek.weekNumber}` : 'Week'}
        onClose={() => setSelectedWeek(null)}
      >
        {selectedWeek && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="bg-surface-2 rounded-lg p-4">
                  <div className="text-sm text-ink-muted mb-1">Date Range</div>
                  <div className="break-words text-base font-semibold text-ink">
                    {formatDate(selectedWeek.start)} – {formatDate(selectedWeek.end)}
                  </div>
                </div>
                <div className="bg-surface-2 rounded-lg p-4">
                  <div className="text-sm text-ink-muted mb-1">Total Hours</div>
                  <div className="text-lg font-semibold text-ink">
                    {formatHours(selectedWeek.regularHours + selectedWeek.overtimeHours)}
                  </div>
                </div>
              </div>

              <div className="bg-surface-2 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-ink mb-3">Hours Breakdown</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Regular Hours</span>
                    <span className="font-semibold text-ink">
                      {formatHours(selectedWeek.regularHours)}
                    </span>
                  </div>
                  {selectedWeek.overtimeHours > 0 && (
                    <div className="flex justify-between">
                      <span className="text-accent">Overtime Hours</span>
                      <span className="font-semibold text-accent">
                        {formatHours(selectedWeek.overtimeHours)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-surface-2 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-ink mb-3">Pay Breakdown</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Regular Pay</span>
                    <span className="font-semibold text-ink">
                      {formatCurrency(selectedWeek.regularPay)}
                    </span>
                  </div>
                  {selectedWeek.overtimePay > 0 && (
                    <div className="flex justify-between">
                      <span className="text-accent">Overtime Pay</span>
                      <span className="font-semibold text-accent">
                        {formatCurrency(selectedWeek.overtimePay)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-2 mt-2">
                    <span className="text-ink font-semibold">Gross Pay</span>
                    <span className="font-bold text-ink">
                      {formatCurrency(selectedWeek.grossPay)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-surface-2 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-ink mb-3">Tax Breakdown</h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Federal Tax</span>
                    <span className="font-semibold text-ink">
                      {formatCurrency(selectedWeek.federalTax)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">State Tax</span>
                    <span className="font-semibold text-ink">
                      {formatCurrency(selectedWeek.stateTax)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">FICA</span>
                    <span className="font-semibold text-ink">
                      {formatCurrency(selectedWeek.fica)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t pt-2 mt-2">
                    <span className="text-ink font-semibold">Total Taxes</span>
                    <span className="font-bold text-ink">
                      {formatCurrency(selectedWeek.federalTax + selectedWeek.stateTax + selectedWeek.fica)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-accent-soft rounded-lg p-4 border-2 border-accent">
                <div className="flex justify-between items-center">
                  <span className="text-lg font-semibold text-accent-ink">Net Pay</span>
                  <span className="text-2xl font-bold text-accent">
                    {formatCurrency(selectedWeek.netPay)}
                  </span>
                </div>
              </div>

              {/* Time Entries */}
              {selectedWeek.entries && selectedWeek.entries.length > 0 && (
                <div className="bg-surface-2 rounded-lg p-4">
                  <h3 className="text-lg font-semibold text-ink mb-3">Time Entries</h3>
                  <div className="space-y-2">
                    {selectedWeek.entries.map((entry) => (
                      <motion.div
                        key={entry.id}
                        onClick={async () => {
                          try {
                            const fullEntry = await timeEntriesAPI.getEntry(entry.id)
                            setEditingEntry({
                              id: fullEntry.id,
                              clockIn: fullEntry.clockIn,
                              clockOut: fullEntry.clockOut,
                              notes: fullEntry.notes || null,
                              breaks: fullEntry.breaks || []
                            })
                          } catch (error) {
                            console.error('Failed to load entry:', error)
                          }
                        }}
                        whileHover={{ scale: 1.01 }}
                        className="bg-surface rounded-lg p-3 cursor-pointer border border-line hover:border-accent transition-colors"
                      >
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <div className="font-semibold text-ink text-sm">
                              {formatDateWithDay(entry.clockIn)}
                            </div>
                            <div className="text-xs text-ink-muted mt-1">
                              {formatTime(entry.clockIn)} - {entry.clockOut ? formatTime(entry.clockOut) : 'Open'}
                            </div>
                            <div className="text-xs text-ink-muted mt-1">
                              {formatHours(entry.hours)} worked
                              {entry.totalBreakMinutes > 0 && ` • ${entry.totalBreakMinutes}m break`}
                            </div>
                            {entry.notes && (
                              <div className="text-xs text-ink-muted mt-1 italic">
                                {entry.notes}
                              </div>
                            )}
                          </div>
                            <div className="text-right">
                            <div className="text-xs text-ink-muted">Edit</div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}
            </div>
        )}
      </Sheet>

      <Sheet
        open={!!editingEntry}
        title="Edit Entry"
        onClose={() => setEditingEntry(null)}
      >
        {editingEntry && (
            <EditEntryForm
              entry={editingEntry}
              onSave={async (updates) => {
                try {
                  await timeEntriesAPI.updateEntry(editingEntry.id, updates)
                  setEditingEntry(null)
                  if (useCurrentPeriod && selectedPeriod) {
                    await loadPeriodEstimate(selectedPeriod.start, selectedPeriod.end)
                  }
                } catch (error: unknown) {
                  const axiosError = error as { response?: { data?: { error?: string } } }
                  await showAlert('Error', axiosError.response?.data?.error || 'Failed to save entry')
                }
              }}
              onCancel={() => setEditingEntry(null)}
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
    </>
  )
}

// Edit Entry Form Component (reused from Timesheet)
function EditEntryForm({ 
  entry, 
  onSave, 
  onCancel 
}: { 
  entry: { id: string; clockIn: string; clockOut: string | null; notes?: string | null; breaks?: Array<{ id: string; breakType: string; startTime: string; endTime: string | null; duration: number | null; notes: string | null }> }
  onSave: (updates: { clockIn: string; clockOut: string | null; notes?: string | null }) => void
  onCancel: () => void
}) {
  const [clockIn, setClockIn] = useState(() => new Date(entry.clockIn))
  const [clockOut, setClockOut] = useState(() => {
    if (entry.clockOut) {
      return new Date(entry.clockOut)
    }
    const defaultOut = new Date(entry.clockIn)
    defaultOut.setHours(defaultOut.getHours() + 1)
    return defaultOut
  })
  const [hasClockOut, setHasClockOut] = useState(!!entry.clockOut)
  const [notes, setNotes] = useState(entry.notes || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [breaks, setBreaks] = useState<Break[]>(() => {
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
                      {formatTime(b.startTime)}
                      {b.endTime && ` - ${formatTime(b.endTime)}`}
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
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </form>
  )
}

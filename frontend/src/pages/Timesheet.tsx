import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowDownTrayIcon,
  ClipboardDocumentIcon,
  EllipsisHorizontalIcon,
  EnvelopeIcon,
  PlusIcon,
} from '@heroicons/react/24/outline'
import { paycheckAPI, timeEntriesAPI, timesheetAPI } from '../services/api'
import { formatCurrency, formatDate } from '../utils/date'
import { formatTimesheetAsText } from '../utils/timesheetFormatter'
import Dialog from '../components/Dialog'
import Sheet from '../components/Sheet'
import Button from '../components/Button'
import PullToRefresh from '../components/PullToRefresh'
import WeekCard from '../components/timesheet/WeekCard'
import PeriodSummary from '../components/timesheet/PeriodSummary'
import EditEntryForm, { type EditableEntry, type EntryUpdates } from '../components/timesheet/EditEntryForm'
import { EmptyState, Notice, Page, PageHeader, PageSkeleton, Select } from '../components/ui'
import { useDialog } from '../hooks/useDialog'
import { useAuth } from '../hooks/useAuth'
import type { PayCalculation, TimesheetData } from '../types'

type Period = { start: string; end: string }
const periodKey = (p: Period) => `${p.start}|${p.end}`

function apiError(error: unknown, fallback: string) {
  const e = error as { response?: { data?: { error?: string; message?: string } }; message?: string }
  return e.response?.data?.error || e.response?.data?.message || fallback
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // fall through to the textarea fallback
    }
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.cssText = 'position:fixed;left:-9999px;opacity:0'
  document.body.appendChild(ta)
  ta.select()
  try {
    if (!document.execCommand('copy')) throw new Error('copy failed')
  } finally {
    ta.remove()
  }
}

export default function Timesheet() {
  const { user } = useAuth()
  const tz = user?.timezone ?? undefined
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()

  const [periods, setPeriods] = useState<Period[]>([])
  const [selected, setSelected] = useState<Period | null>(null)
  const [timesheet, setTimesheet] = useState<TimesheetData | null>(null)
  const [estimate, setEstimate] = useState<PayCalculation | null>(null)
  const [initialLoading, setInitialLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [isClockedIn, setIsClockedIn] = useState(false)
  const [editing, setEditing] = useState<EditableEntry | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const selectedRef = useRef<Period | null>(null)
  selectedRef.current = selected
  const isCurrent = !!selected && periods.length > 0 && periodKey(selected) === periodKey(periods[0])
  const creating = editing?.id === 'new'

  /** Timesheet + paycheck estimate for a period. Silent loads keep the current view on screen. */
  const loadPeriod = useCallback(
    async (period: Period, silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const [data, est] = await Promise.all([
          timesheetAPI.getTimesheet(period.start, period.end),
          paycheckAPI.getEstimate(period.start, period.end).catch(() => null),
        ])
        // Ignore responses for a period the user has already switched away from
        if (selectedRef.current && periodKey(selectedRef.current) !== periodKey(period)) return
        setTimesheet(data)
        setEstimate(est)
        setLoadError(false)
      } catch (error) {
        setLoadError(true)
        if (!silent) await showAlert('Could not load timesheet', apiError(error, 'Please try again.'))
      } finally {
        if (!silent) setRefreshing(false)
      }
    },
    [showAlert]
  )

  /** Reload the period list (it can change after edits or settings changes) and the selected period. */
  const reloadAll = useCallback(
    async (silent = true) => {
      try {
        const list = await timesheetAPI.getPayPeriods()
        setPeriods(list)
        if (list.length === 0) return
        const current = selectedRef.current
        const next = current && list.some((p) => periodKey(p) === periodKey(current)) ? current : list[0]
        selectedRef.current = next
        setSelected(next)
        await loadPeriod(next, silent)
      } catch {
        setLoadError(true)
      } finally {
        setInitialLoading(false)
      }
    },
    [loadPeriod]
  )

  useEffect(() => {
    reloadAll(true)
  }, [reloadAll])

  // Refresh when the app comes back to the foreground
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && reloadAll(true)
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reloadAll])

  // Watch clock status; reload when it flips so a new or finished shift appears
  useEffect(() => {
    let prev: boolean | null = null
    const check = async () => {
      try {
        const { isClockedIn: now } = await timeEntriesAPI.getStatus()
        setIsClockedIn(now)
        if (prev !== null && prev !== now) reloadAll(true)
        prev = now
      } catch {
        // offline: keep last state
      }
    }
    check()
    const id = setInterval(check, 15_000)
    return () => clearInterval(id)
  }, [reloadAll])

  // While a shift is open, keep the current period's hours and pay fresh
  useEffect(() => {
    if (!isClockedIn || !isCurrent || !selected) return
    const id = setInterval(() => loadPeriod(selected, true), 30_000)
    return () => clearInterval(id)
  }, [isClockedIn, isCurrent, selected, loadPeriod])

  const selectPeriod = (key: string) => {
    const next = periods.find((p) => periodKey(p) === key)
    if (!next) return
    selectedRef.current = next
    setSelected(next)
    loadPeriod(next)
  }

  const startCreate = () => {
    // Start from 8 hours that are already worked: ending now, or on the last day of a past period
    const end = new Date()
    if (selected && !isCurrent) {
      const last = new Date(selected.end)
      end.setFullYear(last.getFullYear(), last.getMonth(), last.getDate())
      end.setHours(17, 0, 0, 0)
    }
    const start = new Date(end.getTime() - 8 * 3_600_000)
    setEditing({ id: 'new', clockIn: start.toISOString(), clockOut: end.toISOString(), notes: null })
  }

  const closeEditor = () => {
    // Breaks save as soon as they are added or removed, so refresh even without "Save changes"
    if (editing && !creating) reloadAll(true)
    setEditing(null)
  }

  const startEdit = async (entry: EditableEntry) => {
    try {
      const full = await timeEntriesAPI.getEntry(entry.id)
      setEditing({ id: full.id, clockIn: full.clockIn, clockOut: full.clockOut, notes: full.notes, breaks: full.breaks ?? [] })
    } catch {
      setEditing(entry)
    }
  }

  const saveEdit = async (updates: EntryUpdates) => {
    if (!editing) return
    try {
      if (editing.id === 'new') {
        await timeEntriesAPI.createEntry({
          clockIn: updates.clockIn,
          clockOut: updates.clockOut || undefined,
          notes: updates.notes || undefined,
          isManualEntry: true,
        })
      } else {
        await timeEntriesAPI.updateEntry(editing.id, updates)
      }
      setEditing(null)
      await reloadAll(true)
    } catch (error) {
      await showAlert('Could not save shift', apiError(error, 'Failed to save shift'))
    }
  }

  const deleteEntry = async (id: string) => {
    const ok = await showConfirm('Delete this shift?', 'This cannot be undone.', 'Delete', 'Cancel')
    if (!ok) return
    try {
      await timeEntriesAPI.deleteEntry(id)
      setEditing(null)
      await reloadAll(true)
    } catch (error) {
      await showAlert('Could not delete shift', apiError(error, 'Failed to delete shift'))
    }
  }

  const handleCopy = async () => {
    if (!timesheet) return
    try {
      await copyText(formatTimesheetAsText(timesheet))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      await showAlert('Could not copy', 'Check that clipboard access is allowed and try again.')
    }
  }

  const handleEmail = () => {
    if (!timesheet || !selected) return
    const month = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    const a = month(selected.start)
    const b = month(selected.end)
    const subject = a === b ? `${a} Timesheet` : `${a} - ${b} Timesheet`
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      formatTimesheetAsText(timesheet)
    )}`
  }

  const handleExportCsv = async () => {
    if (!selected) return
    try {
      const blob = await timesheetAPI.exportCsv(selected.start, selected.end)
      const url = URL.createObjectURL(blob)
      const safeName = (user?.name || 'user').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'user'
      const a = document.createElement('a')
      a.href = url
      a.download = `${safeName}-timesheet-${selected.start.slice(0, 10)}_to_${selected.end.slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      await showAlert('Could not export', 'Failed to export CSV. Please try again.')
    }
  }

  if (initialLoading) return <PageSkeleton />

  const menuItems = [
    { icon: ClipboardDocumentIcon, label: copied ? 'Copied!' : 'Copy as text', run: handleCopy },
    { icon: EnvelopeIcon, label: 'Email', run: handleEmail },
    { icon: ArrowDownTrayIcon, label: 'Export CSV', run: handleExportCsv },
  ]
  const summaryPay = estimate ?? timesheet?.totals ?? null
  const hasShifts = !!timesheet?.weeks.some((w) => w.entries.length > 0)

  return (
    <PullToRefresh onRefresh={() => reloadAll(true)}>
      <Page width="lg">
        <PageHeader
          title="Timesheet"
          subtitle={timesheet ? `${formatCurrency(timesheet.user.hourlyRate)}/hr` : undefined}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={startCreate}
                leftIcon={<PlusIcon className="h-4 w-4" />}
                aria-label="Add shift"
                className="!gap-0 sm:!gap-2"
              >
                <span className="hidden sm:inline">Add shift</span>
              </Button>
              <div className="relative">
                <Button variant="secondary" size="sm" aria-label="More actions" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
                  <EllipsisHorizontalIcon className="h-5 w-5" />
                </Button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden />
                    <div
                      role="menu"
                      className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-xl border border-okami-border bg-okami-panel py-1 shadow-xl"
                    >
                      {menuItems.map(({ icon: Icon, label, run }) => (
                        <button
                          key={label}
                          role="menuitem"
                          type="button"
                          onClick={async () => {
                            await run()
                            setMenuOpen(false)
                          }}
                          className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-okami-text hover:bg-okami-subtle"
                        >
                          <Icon className="h-5 w-5 text-okami-muted" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          }
        />

        {periods.length > 0 && (
          <div className="mb-5">
            <label htmlFor="pay-period" className="sr-only">
              Pay period
            </label>
            <Select
              id="pay-period"
              value={selected ? periodKey(selected) : ''}
              onChange={(e) => selectPeriod(e.target.value)}
              className="sm:max-w-sm"
            >
              {periods.map((p, i) => (
                <option key={periodKey(p)} value={periodKey(p)}>
                  {formatDate(p.start, tz)} – {formatDate(p.end, tz)}
                  {i === 0 ? ' (current)' : ''}
                </option>
              ))}
            </Select>
          </div>
        )}

        {!timesheet ? (
          loadError ? (
            <Notice tone="danger" title="Couldn’t load this timesheet">
              Pull down to try again.
            </Notice>
          ) : (
            <EmptyState title="No pay periods yet" body="Clock in or add a shift to get started." />
          )
        ) : (
          <motion.div
            key={selected ? periodKey(selected) : 'none'}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: refreshing ? 0.6 : 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"
          >
            {summaryPay && (
              <div className="min-w-0 lg:sticky lg:top-20 lg:order-2">
                <PeriodSummary pay={summaryPay} totalHours={timesheet.totals.totalHours} stateLabel={user?.state} />
              </div>
            )}

            <div className="min-w-0 space-y-4 lg:order-1">
              {hasShifts ? (
                timesheet.weeks.map((week) => (
                  <WeekCard
                    key={week.weekNumber}
                    week={week}
                    timeZone={tz}
                    onEdit={(e) => startEdit({ id: e.id, clockIn: e.clockIn, clockOut: e.clockOut, notes: e.notes })}
                    onDelete={(e) => deleteEntry(e.id)}
                  />
                ))
              ) : (
                <EmptyState
                  title="No shifts in this period"
                  body="Shifts you clock or add will show up here."
                  action={
                    <Button variant="primary" onClick={startCreate}>
                      Add a shift
                    </Button>
                  }
                />
              )}
            </div>
          </motion.div>
        )}
      </Page>

      <Sheet open={!!editing} title={creating ? 'Add a shift' : 'Edit shift'} onClose={closeEditor}>
        {editing && (
          <EditEntryForm
            key={editing.id + (editing.breaks ? ':full' : '')}
            entry={editing}
            timeZone={tz}
            isCreating={creating}
            onSave={saveEdit}
            onCancel={closeEditor}
            onDelete={creating ? undefined : () => deleteEntry(editing.id)}
          />
        )}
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

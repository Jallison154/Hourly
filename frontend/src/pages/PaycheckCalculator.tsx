import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarDaysIcon } from '@heroicons/react/24/outline'
import { paycheckAPI, timeEntriesAPI, timesheetAPI } from '../services/api'
import { formatCurrency, formatDate, formatDateWithDay, formatHours, formatTime } from '../utils/date'
import Dialog from '../components/Dialog'
import Sheet from '../components/Sheet'
import Button from '../components/Button'
import PayBreakdown from '../components/PayBreakdown'
import EditEntryForm, { type EditableEntry } from '../components/timesheet/EditEntryForm'
import {
  Card,
  EmptyState,
  Field,
  Input,
  List,
  ListRow,
  Page,
  PageHeader,
  Section,
  Segmented,
  Select,
  Skeleton,
  Stat,
  StatGrid,
} from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDialog } from '../hooks/useDialog'
import type { PayCalculation } from '../types'

type Period = { start: string; end: string }
type WeekEntry = {
  id: string
  clockIn: string
  clockOut: string | null
  totalBreakMinutes: number
  notes: string | null
  hours: number
}
type WeekBreakdown = PayCalculation & { weekNumber: number; start: string; end: string; entries?: WeekEntry[] }
type Estimate = PayCalculation & { hourlyRate?: number; weeklyBreakdown?: WeekBreakdown[]; payPeriod?: Period }
type Mode = 'period' | 'custom'

const periodKey = (p: Period) => `${p.start}|${p.end}`
const shortRange = (start: string, end: string, timeZone?: string) => {
  const f = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })
  return `${f(start)} – ${f(end)}`
}

export default function PaycheckCalculator() {
  const { user } = useAuth()
  const tz = user?.timezone ?? undefined
  const { dialog, showAlert, closeDialog } = useDialog()

  const [mode, setMode] = useState<Mode>('period')
  const [periods, setPeriods] = useState<Period[]>([])
  const [selected, setSelected] = useState<Period | null>(null)
  const [hours, setHours] = useState('')
  const [rate, setRate] = useState(() => (user?.hourlyRate ? String(user.hourlyRate) : ''))
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [loading, setLoading] = useState(true)
  const [week, setWeek] = useState<WeekBreakdown | null>(null)
  const [editing, setEditing] = useState<EditableEntry | null>(null)

  useEffect(() => {
    if (user?.hourlyRate && !rate) setRate(String(user.hourlyRate))
  }, [user?.hourlyRate, rate])

  const loadPeriod = useCallback(
    async (period: Period) => {
      setLoading(true)
      try {
        setEstimate(await paycheckAPI.getEstimate(period.start, period.end))
      } catch {
        await showAlert('Could not load estimate', 'Failed to load the paycheck estimate. Please try again.')
      } finally {
        setLoading(false)
      }
    },
    [showAlert]
  )

  useEffect(() => {
    timesheetAPI
      .getPayPeriods()
      .then((list) => {
        setPeriods(list)
        if (list.length > 0) {
          setSelected(list[0])
          return loadPeriod(list[0])
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [loadPeriod])

  const switchMode = (next: Mode) => {
    setMode(next)
    setEstimate(null)
    if (next === 'period' && selected) loadPeriod(selected)
  }

  const calculateCustom = async (e: React.FormEvent) => {
    e.preventDefault()
    const h = Number.parseFloat(hours)
    const r = Number.parseFloat(rate)
    if (!(h > 0) || !(r > 0)) {
      await showAlert('Missing numbers', 'Enter both hours and an hourly rate above zero.')
      return
    }
    setLoading(true)
    try {
      setEstimate(await paycheckAPI.getEstimate(undefined, undefined, { hours: h, hourlyRate: r }))
    } catch {
      await showAlert('Could not calculate', 'Please check the numbers and try again.')
    } finally {
      setLoading(false)
    }
  }

  const openEntry = async (id: string) => {
    try {
      const full = await timeEntriesAPI.getEntry(id)
      setEditing({ id: full.id, clockIn: full.clockIn, clockOut: full.clockOut, notes: full.notes, breaks: full.breaks ?? [] })
    } catch {
      await showAlert('Could not open shift', 'Failed to load this shift.')
    }
  }

  const taxes = estimate ? estimate.federalTax + estimate.stateTax + estimate.fica : 0

  return (
    <>
      <Page width="md">
        <PageHeader title="Paycheck" subtitle="Estimate your take-home pay" />

        <Card className="mb-4">
          <Segmented<Mode>
            ariaLabel="Estimate from"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'period', label: 'Pay period' },
              { value: 'custom', label: 'What if…' },
            ]}
          />

          <div className="mt-4">
            {mode === 'period' ? (
              periods.length > 0 ? (
                <Field label="Pay period" htmlFor="paycheck-period">
                  <Select
                    id="paycheck-period"
                    value={selected ? periodKey(selected) : ''}
                    onChange={(e) => {
                      const next = periods.find((p) => periodKey(p) === e.target.value)
                      if (next) {
                        setSelected(next)
                        loadPeriod(next)
                      }
                    }}
                  >
                    {periods.map((p, i) => (
                      <option key={periodKey(p)} value={periodKey(p)}>
                        {formatDate(p.start, tz)} – {formatDate(p.end, tz)}
                        {i === 0 ? ' (current)' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                !loading && <p className="text-sm text-okami-muted">No pay periods yet. Try “What if…” instead.</p>
              )
            ) : (
              <form onSubmit={calculateCustom} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Hours" htmlFor="paycheck-hours">
                    <Input
                      id="paycheck-hours"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={1000}
                      step="0.25"
                      value={hours}
                      onChange={(e) => setHours(e.target.value)}
                      placeholder="80"
                    />
                  </Field>
                  <Field label="Hourly rate" htmlFor="paycheck-rate">
                    <Input
                      id="paycheck-rate"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={rate}
                      onChange={(e) => setRate(e.target.value)}
                    />
                  </Field>
                </div>
                <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
                  Calculate
                </Button>
              </form>
            )}
          </div>
        </Card>

        {loading && !estimate ? (
          <Card>
            <Skeleton className="mb-3 h-4 w-32" />
            <Skeleton className="mb-6 h-12 w-48" />
            <Skeleton className="h-24 w-full" />
          </Card>
        ) : estimate ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: loading ? 0.6 : 1, y: 0 }} className="space-y-4">
            <Card>
              <Stat
                size="hero"
                label="Estimated take-home"
                value={formatCurrency(estimate.netPay)}
                tone="accent"
                hint={
                  estimate.payPeriod
                    ? `${formatDate(estimate.payPeriod.start, tz)} – ${formatDate(estimate.payPeriod.end, tz)}`
                    : undefined
                }
              />
              <div className="mt-5">
                <StatGrid cols={3}>
                  <Stat size="sm" label="Hours" value={formatHours(estimate.regularHours + estimate.overtimeHours)} />
                  <Stat size="sm" label="Gross" value={formatCurrency(estimate.grossPay)} />
                  <Stat size="sm" label="Taxes" value={formatCurrency(taxes)} tone="muted" />
                </StatGrid>
              </div>
              <PayBreakdown pay={estimate} stateLabel={user?.state} className="mt-5 border-t border-okami-border pt-4" />
            </Card>

            {estimate.weeklyBreakdown && estimate.weeklyBreakdown.length > 0 && (
              <Section title="By week">
                <List>
                  {estimate.weeklyBreakdown.map((w) => (
                    <ListRow
                      key={w.weekNumber}
                      icon={<CalendarDaysIcon className="h-5 w-5" />}
                      title={`Week ${w.weekNumber}`}
                      subtitle={`${shortRange(w.start, w.end, tz)} · ${formatHours(w.regularHours + w.overtimeHours)}`}
                      trailing={<span className="font-semibold text-okami-text tabular">{formatCurrency(w.netPay)}</span>}
                      onClick={() => setWeek(w)}
                    />
                  ))}
                </List>
              </Section>
            )}

            <p className="px-1 text-xs leading-relaxed text-okami-muted">
              {estimate.taxYear ? `${estimate.taxYear} tax year estimate. ` : 'Estimate. '}
              Your actual paycheck can differ because of W-4 choices, pre-tax benefits, retirement contributions,
              dependents, extra withholding, local taxes and employer payroll rules.
            </p>
          </motion.div>
        ) : (
          mode === 'custom' && (
            <EmptyState title="Try a what-if" body="Enter hours and a rate to see what you’d take home." />
          )
        )}
      </Page>

      <Sheet open={!!week} wide title={week ? `Week ${week.weekNumber}` : 'Week'} onClose={() => setWeek(null)}>
        {week && (
          <div className="space-y-5">
            <div>
              <p className="text-sm text-okami-muted">
                {formatDate(week.start, tz)} – {formatDate(week.end, tz)}
              </p>
              <div className="mt-3">
                <StatGrid cols={3}>
                  <Stat size="sm" label="Take-home" value={formatCurrency(week.netPay)} tone="accent" />
                  <Stat size="sm" label="Hours" value={formatHours(week.regularHours + week.overtimeHours)} />
                  <Stat size="sm" label="Gross" value={formatCurrency(week.grossPay)} />
                </StatGrid>
              </div>
            </div>

            <PayBreakdown pay={week} stateLabel={user?.state} className="rounded-xl bg-okami-subtle/60 p-4" />

            {week.entries && week.entries.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-medium text-okami-text">Shifts</h3>
                <List>
                  {week.entries.map((entry) => (
                    <ListRow
                      key={entry.id}
                      title={formatDateWithDay(entry.clockIn, tz)}
                      subtitle={`${formatTime(entry.clockIn, tz)} – ${entry.clockOut ? formatTime(entry.clockOut, tz) : 'now'}${
                        entry.totalBreakMinutes > 0 ? ` · ${entry.totalBreakMinutes}m break` : ''
                      }`}
                      trailing={<span className="font-medium text-okami-text tabular">{formatHours(entry.hours)}</span>}
                      onClick={() => openEntry(entry.id)}
                    />
                  ))}
                </List>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={!!editing} title="Edit shift" onClose={() => setEditing(null)}>
        {editing && (
          <EditEntryForm
            key={editing.id}
            entry={editing}
            timeZone={tz}
            onSave={async (updates) => {
              try {
                await timeEntriesAPI.updateEntry(editing.id, updates)
                setEditing(null)
                setWeek(null)
                if (mode === 'period' && selected) await loadPeriod(selected)
              } catch (error) {
                const msg = (error as { response?: { data?: { error?: string } } }).response?.data?.error
                await showAlert('Could not save shift', msg || 'Failed to save shift')
              }
            }}
            onCancel={() => setEditing(null)}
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
    </>
  )
}

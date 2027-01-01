import { useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import Button from '../components/Button'
import InviteForm from '../components/InviteForm'
import { Notice, Segmented } from '../components/ui'
import { companyAPI, userAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import type { User } from '../types'

type StepId = 'password' | 'you' | 'hours' | 'pay' | 'team' | 'invite'

const STEP_COPY: Record<StepId, [string, string]> = {
  password: ['Choose your password', 'Replace the temporary password you were given.'],
  you: ['About you', 'Your time zone decides where each day and week begins.'],
  hours: ['Your hours', 'How your week and pay period are laid out.'],
  pay: ['Your pay', 'Used to estimate what you earn. Only you can see it, not your manager or admin.'],
  team: ['Your team', 'You are the administrator, so you decide who gets in.'],
  invite: ['Invite people', 'Optional. You can do this later from Settings, under Users.'],
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DEFAULT_COMPANY_NAME = 'Hourly Company'

function timeZones(current: string): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }
  const zones = intl.supportedValuesOf?.('timeZone') ?? []
  return zones.includes(current) ? zones : [current, ...zones]
}

export default function Setup() {
  const { user, logout } = useAuth()
  // Password first if needed, then the rest. Fixed for the visit so steps don't shift underneath.
  const [steps] = useState<StepId[]>(() => [
    ...(user?.mustResetPassword ? (['password'] as const) : []),
    ...(user?.needsSetup ? (['you', 'hours', 'pay'] as const) : []),
    ...(user?.needsSetup && user.role === 'ADMIN' ? (['team', 'invite'] as const) : []),
  ])
  if (!user) return null
  return <Wizard user={user} steps={steps} onLogout={logout} />
}

function Wizard({ user, steps, onLogout }: { user: User; steps: StepId[]; onLogout: () => Promise<void> }) {
  const { updateUser, refreshUser, completeSetup } = useAuth()
  const [index, setIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [password, setPassword] = useState({ current: '', next: '', confirm: '' })
  const [company, setCompany] = useState({ name: '', registrationEnabled: false })
  const [form, setForm] = useState({
    name: user.name,
    timezone: user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    workweekStartDay: user.workweekStartDay ?? 0,
    payPeriodType: user.payPeriodType ?? 'monthly',
    payPeriodEndDay: String(user.payPeriodEndDay ?? 10),
    timeRoundingInterval: user.timeRoundingInterval ?? 5,
    hourlyRate: user.hourlyRate ? String(user.hourlyRate) : '',
    overtimeRate: String(user.overtimeRate ?? 1.5),
    overtimeThresholdHours: String(user.overtimeThresholdHours ?? 40),
  })
  const set = (changes: Partial<typeof form>) => setForm((f) => ({ ...f, ...changes }))
  const zones = useMemo(() => timeZones(form.timezone), [form.timezone])

  const step = steps[index]
  const isLast = index === steps.length - 1
  const [title, description] = STEP_COPY[step]

  const saveStep = async () => {
    switch (step) {
      case 'password':
        if (password.next !== password.confirm) throw { userMessage: 'The new passwords do not match.' }
        await userAPI.changePassword(password.current, password.next)
        return
      case 'you':
        return updateUser({ name: form.name.trim(), timezone: form.timezone })
      case 'hours':
        return updateUser({
          workweekStartDay: form.workweekStartDay,
          payPeriodType: form.payPeriodType,
          payPeriodEndDay: Number(form.payPeriodEndDay),
          timeRoundingInterval: form.timeRoundingInterval,
        })
      case 'pay':
        await updateUser({
          hourlyRate: Number(form.hourlyRate) || 0,
          overtimeRate: Number(form.overtimeRate),
          overtimeThresholdHours: Number(form.overtimeThresholdHours),
        })
        if (steps.includes('team')) {
          const current = await companyAPI.getSettings()
          setCompany({
            name: current.name === DEFAULT_COMPANY_NAME ? '' : current.name,
            registrationEnabled: current.registrationEnabled,
          })
        }
        return
      case 'team':
        await companyAPI.updateSettings({
          name: company.name.trim(),
          registrationEnabled: company.registrationEnabled,
          // New people start from the admin's own work and pay period settings
          timezone: form.timezone,
          workWeekStartDay: form.workweekStartDay,
          defaultPayPeriodType: form.payPeriodType,
          payPeriodEndDay: Number(form.payPeriodEndDay),
          overtimeMultiplier: Number(form.overtimeRate),
          overtimeThresholdMinutes: Math.round(Number(form.overtimeThresholdHours) * 60),
        })
        return
    }
  }

  const run = async (work: () => Promise<void>) => {
    setError('')
    setSaving(true)
    try {
      await work()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  // Leaving the wizard: the route guard sends people to the clock once nothing is left to set up
  const finish = () => (user.needsSetup ? completeSetup() : refreshUser())

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await saveStep()
      if (isLast) await finish()
      else {
        setIndex(index + 1)
        window.scrollTo({ top: 0 })
      }
    })
  }

  const canGoBack = index > 0 && steps[index - 1] !== 'password'

  return (
    <div className="min-h-dvh bg-canvas px-4 py-8 sm:py-14">
      <main className="mx-auto w-full max-w-lg">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <img src="/logo-icon.svg" alt="" className="h-8 w-8" />
            <span className="font-display text-lg font-bold text-ink">Hourly</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void onLogout()}>
            Sign out
          </Button>
        </div>

        {steps.length > 1 && (
          <div className="mb-6">
            <p className="text-sm font-medium text-ink-muted">
              Step {index + 1} of {steps.length}
            </p>
            <div
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={1}
              aria-valuemax={steps.length}
              aria-valuenow={index + 1}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width]"
                style={{ width: `${((index + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-7">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{description}</p>

          {error && (
            <Notice tone="danger" className="mt-5">
              {error}
            </Notice>
          )}

          {/* The invite step has its own form, so it sits outside the wizard's */}
          {step === 'invite' && (
            <div className="mt-6">
              <InviteForm />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {step === 'password' && (
              <>
                <input type="email" autoComplete="username" value={user.email} readOnly hidden />
                <PasswordField
                  id="current"
                  label="Temporary password"
                  autoComplete="current-password"
                  value={password.current}
                  onChange={(current) => setPassword({ ...password, current })}
                />
                <PasswordField
                  id="next"
                  label="New password"
                  hint="At least 10 characters."
                  autoComplete="new-password"
                  value={password.next}
                  onChange={(next) => setPassword({ ...password, next })}
                />
                <PasswordField
                  id="confirm"
                  label="New password again"
                  autoComplete="new-password"
                  value={password.confirm}
                  onChange={(confirm) => setPassword({ ...password, confirm })}
                />
              </>
            )}

            {step === 'you' && (
              <>
                <div>
                  <label htmlFor="setup-name" className="field-label">
                    Name
                  </label>
                  <input
                    id="setup-name"
                    value={form.name}
                    onChange={(e) => set({ name: e.target.value })}
                    required
                    autoComplete="name"
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="setup-timezone" className="field-label">
                    Time zone
                  </label>
                  <select
                    id="setup-timezone"
                    value={form.timezone}
                    onChange={(e) => set({ timezone: e.target.value })}
                    className="field"
                  >
                    {zones.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {step === 'hours' && (
              <>
                <div>
                  <label htmlFor="setup-week" className="field-label">
                    Work week starts on
                  </label>
                  <select
                    id="setup-week"
                    value={form.workweekStartDay}
                    onChange={(e) => set({ workweekStartDay: Number(e.target.value) })}
                    className="field"
                  >
                    {DAYS.map((day, i) => (
                      <option key={day} value={i}>
                        {day}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <p className="field-label">Pay period</p>
                  <Segmented
                    label="Pay period"
                    value={form.payPeriodType}
                    onChange={(payPeriodType) => set({ payPeriodType })}
                    options={[
                      { value: 'weekly', label: 'Weekly' },
                      { value: 'monthly', label: 'Monthly' },
                    ]}
                  />
                </div>
                {form.payPeriodType === 'monthly' && (
                  <NumberField
                    id="period-end"
                    label="Last day of the pay period"
                    hint="Day of the month. With 10, a period runs from the 11th to the 10th."
                    min={1}
                    max={31}
                    step={1}
                    value={form.payPeriodEndDay}
                    onChange={(payPeriodEndDay) => set({ payPeriodEndDay })}
                  />
                )}
                <div>
                  <label htmlFor="setup-rounding" className="field-label">
                    Round clock times up to
                  </label>
                  <select
                    id="setup-rounding"
                    value={form.timeRoundingInterval}
                    onChange={(e) => set({ timeRoundingInterval: Number(e.target.value) })}
                    className="field"
                  >
                    {[...new Set([5, 10, 15, 30, form.timeRoundingInterval])]
                      .sort((a, b) => a - b)
                      .map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes} minutes
                        </option>
                      ))}
                  </select>
                </div>
              </>
            )}

            {step === 'pay' && (
              <>
                <NumberField
                  id="rate"
                  label="Hourly rate ($)"
                  min={0}
                  step={0.01}
                  required={false}
                  placeholder="0.00"
                  value={form.hourlyRate}
                  onChange={(hourlyRate) => set({ hourlyRate })}
                />
                <NumberField
                  id="ot-after"
                  label="Overtime starts after (hours a week)"
                  min={1}
                  max={168}
                  step={0.5}
                  value={form.overtimeThresholdHours}
                  onChange={(overtimeThresholdHours) => set({ overtimeThresholdHours })}
                />
                <NumberField
                  id="ot-rate"
                  label="Overtime multiplier"
                  hint="1.5 is time and a half."
                  min={1}
                  max={3}
                  step={0.01}
                  value={form.overtimeRate}
                  onChange={(overtimeRate) => set({ overtimeRate })}
                />
              </>
            )}

            {step === 'team' && (
              <>
                <div>
                  <label htmlFor="setup-company" className="field-label">
                    Company or team name
                  </label>
                  <input
                    id="setup-company"
                    value={company.name}
                    onChange={(e) => setCompany({ ...company, name: e.target.value })}
                    required
                    maxLength={120}
                    autoComplete="organization"
                    className="field"
                  />
                  <p className="field-hint">Shown to people you invite.</p>
                </div>
                <div>
                  <p className="field-label">Who can create an account</p>
                  <Segmented
                    label="Who can create an account"
                    value={company.registrationEnabled ? 'open' : 'invite'}
                    onChange={(value) => setCompany({ ...company, registrationEnabled: value === 'open' })}
                    options={[
                      { value: 'invite', label: 'Invited people' },
                      { value: 'open', label: 'Anyone' },
                    ]}
                  />
                </div>
                <p className="text-sm text-ink-muted">
                  New people start with your time zone, work week, pay period and overtime settings. They set
                  their own hourly rate, which only they can see.
                </p>
              </>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
              {canGoBack ? (
                <Button
                  variant="ghost"
                  disabled={saving}
                  onClick={() => {
                    setError('')
                    setIndex(index - 1)
                  }}
                >
                  Back
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" loading={saving}>
                {isLast ? (step === 'password' ? 'Save password' : 'Finish') : 'Continue'}
              </Button>
            </div>
          </form>
        </div>

        {step !== 'password' && !isLast && (
          <div className="mt-4 text-center">
            <Button variant="ghost" size="sm" disabled={saving} onClick={() => void run(finish)}>
              Skip setup
            </Button>
          </div>
        )}
      </main>
    </div>
  )
}

function PasswordField({
  id,
  label,
  hint,
  autoComplete,
  value,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  autoComplete: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div>
      <label htmlFor={`setup-${id}`} className="field-label">
        {label}
      </label>
      <input
        id={`setup-${id}`}
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        minLength={id === 'current' ? undefined : 10}
        autoComplete={autoComplete}
        className="field"
      />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

function NumberField({
  id,
  label,
  hint,
  value,
  onChange,
  required = true,
  ...input
}: {
  id: string
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  min?: number
  max?: number
  step?: number
  placeholder?: string
}) {
  return (
    <div>
      <label htmlFor={`setup-${id}`} className="field-label">
        {label}
      </label>
      <input
        id={`setup-${id}`}
        type="number"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="field"
        {...input}
      />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useDialog } from '../hooks/useDialog'
import Dialog from '../components/Dialog'
import Button from '../components/Button'
import PullToRefresh from '../components/PullToRefresh'
import { paycheckAPI, userAPI, type TaxTableSummary } from '../services/api'

export default function Profile() {
  const { user, updateUser, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()
  const [taxTable, setTaxTable] = useState<TaxTableSummary | null>(null)
  useEffect(() => {
    paycheckAPI.getTaxTable().then(setTaxTable).catch(() => setTaxTable(null))
  }, [])
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    name: user?.name || '',
    hourlyRate: user?.hourlyRate || 0,
    overtimeRate: user?.overtimeRate || 1.5,
    overtimeThresholdHours: user?.overtimeThresholdHours || 40,
    workweekStartDay: user?.workweekStartDay ?? 0,
    timeRoundingInterval: user?.timeRoundingInterval || 5,
    profileImage: user?.profileImage || '',
    payPeriodType: (user?.payPeriodType || 'monthly') as 'weekly' | 'monthly',
    payPeriodEndDay: user?.payPeriodEndDay || 10,
    paycheckAdjustment: user?.paycheckAdjustment || 0,
    state: user?.state || '',
    stateTaxRate: user?.stateTaxRate || null,
    filingStatus: (user?.filingStatus || 'single') as 'single' | 'married',
    timezone: user?.timezone ?? (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '')
  })
  const [imagePreview, setImagePreview] = useState<string | null>(user?.profileImage || null)
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [changingPassword, setChangingPassword] = useState(false)

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        hourlyRate: user.hourlyRate || 0,
        overtimeRate: user.overtimeRate || 1.5,
        overtimeThresholdHours: user.overtimeThresholdHours || 40,
        workweekStartDay: user.workweekStartDay ?? 0,
        timeRoundingInterval: user.timeRoundingInterval || 5,
        profileImage: user.profileImage || '',
        payPeriodType: (user.payPeriodType || 'monthly') as 'weekly' | 'monthly',
        payPeriodEndDay: user.payPeriodEndDay || 10,
        paycheckAdjustment: user.paycheckAdjustment || 0,
        state: user.state || '',
        stateTaxRate: user.stateTaxRate || null,
        filingStatus: (user.filingStatus || 'single') as 'single' | 'married',
        timezone: user.timezone ?? (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '')
      })
      setImagePreview(user.profileImage || null)
    }
  }, [user])

  useEffect(() => {
    if (!location.hash) return
    const id = location.hash.slice(1)
    const el = document.getElementById(id)
    if (el) {
      requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
  }, [location.hash, user])

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      // For now, we'll just store the file name or URL
      // In a real app, you'd upload to a storage service
      const reader = new FileReader()
      reader.onloadend = () => {
        const result = reader.result as string
        setImagePreview(result)
        setFormData({ ...formData, profileImage: result })
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await updateUser(formData)
      await showAlert('Success', 'Profile updated successfully!')
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { error?: string } } }
      await showAlert('Error', (axiosError as { userMessage?: string }).userMessage || axiosError.response?.data?.error || 'Failed to update profile')
    } finally {
      setLoading(false)
    }
  }

  const handleChangePassword = async () => {
    if (!passwordData.currentPassword || !passwordData.newPassword || !passwordData.confirmPassword) {
      await showAlert('Error', 'Please fill in all password fields')
      return
    }
    
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      await showAlert('Error', 'New passwords do not match')
      return
    }
    
    if (passwordData.newPassword.length < 10) {
      await showAlert('Error', 'New password must be at least 10 characters long')
      return
    }
    
    setChangingPassword(true)
    try {
      await userAPI.changePassword(passwordData.currentPassword, passwordData.newPassword)
      await showAlert('Success', 'Password changed successfully!')
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { error?: string } } }
      await showAlert('Error', (axiosError as { userMessage?: string }).userMessage || axiosError.response?.data?.error || 'Failed to change password')
    } finally {
      setChangingPassword(false)
    }
  }

  const roundingOptions = [5, 10, 15, 30]

  const handleRefresh = async () => {
    try {
      const updatedUser = await userAPI.getProfile()
      updateUser(updatedUser)
    } catch (error) {
      console.error('Failed to refresh profile:', error)
    }
  }

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div className="mx-auto w-full max-w-3xl px-4 pt-5 page-with-nav sm:px-6 sm:pt-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="mb-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-bold text-okami-text sm:text-3xl">
              Profile
            </h1>
            <Link
              to="/settings"
              className="text-sm font-medium text-okami-accent"
            >
              ← Settings
            </Link>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Profile Image */}
          <div className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Profile Image
            </h2>
            <div className="flex items-center gap-6">
              <div className="flex-shrink-0">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Profile"
                    className="w-24 h-24 rounded-full object-cover border-4 border-okami-border"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-okami-subtle flex items-center justify-center text-okami-muted text-2xl">
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
                )}
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Upload Image
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="block w-full text-sm text-okami-muted
 file:mr-4 file:py-2 file:px-4
                    file:rounded-lg file:border-0
                    file:text-sm file:font-semibold
                    file:bg-okami-accent/10 file:text-okami-accent hover:file:bg-okami-accent/15"
                />
                <p className="mt-2 text-xs text-okami-muted">
                  JPG, PNG or GIF. Max size 5MB.
                </p>
              </div>
            </div>
          </div>

          {/* Personal Information */}
          <div className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Personal Information
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Email
                </label>
                <input
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <p className="mt-1 text-xs text-okami-muted">
                  Email cannot be changed
                </p>
              </div>
            </div>
          </div>

          {/* Change Password */}
          <div className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Change Password
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Current Password
                </label>
                <input
                  type="password"
                  value={passwordData.currentPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  New Password
                </label>
                <input
                  type="password"
                  value={passwordData.newPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  minLength={10}
                />
                <p className="mt-1 text-xs text-okami-muted">
                  Must be at least 10 characters
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={passwordData.confirmPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  minLength={10}
                />
              </div>
              <Button
                type="button"
                variant="primary"
                size="md"
                fullWidth
                loading={changingPassword}
                onClick={handleChangePassword}
              >
                {changingPassword ? 'Changing Password...' : 'Change Password'}
              </Button>
            </div>
          </div>

          {/* Pay Settings */}
          <div id="pay" className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5 scroll-mt-24">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Pay Settings
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Hourly Rate ($/hr)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.hourlyRate}
                  onChange={(e) => setFormData({ ...formData, hourlyRate: parseFloat(e.target.value) || 0 })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Overtime Rate (multiplier)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  value={formData.overtimeRate}
                  onChange={(e) => setFormData({ ...formData, overtimeRate: parseFloat(e.target.value) || 1.5 })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  required
                />
                <p className="mt-1 text-xs text-okami-muted">
                  Default: 1.5x (time and a half)
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Overtime threshold (hours/week)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="168"
                  value={formData.overtimeThresholdHours}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      overtimeThresholdHours: parseFloat(e.target.value) || 40,
                    })
                  }
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Workweek starts on
                </label>
                <select
                  value={formData.workweekStartDay}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      workweekStartDay: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full min-h-[44px] px-4 py-2 border border-okami-border rounded-lg bg-okami-panel text-okami-text"
                >
                  {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
                    (day, i) => (
                      <option key={day} value={i}>
                        {day}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* Time Rounding */}
          <div id="rounding" className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5 scroll-mt-24">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Time Rounding
            </h2>
            <div>
              <label className="block text-sm font-medium text-okami-text mb-2">
                Rounding Interval (minutes)
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {roundingOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setFormData({ ...formData, timeRoundingInterval: option })}
                    className={`px-4 py-2 rounded-lg border-2 transition-colors ${
                      formData.timeRoundingInterval === option
                        ? 'border-okami-accent bg-okami-accent/10 text-okami-accent font-semibold'
                        : 'border-okami-border bg-okami-panel text-okami-text hover:border-okami-muted/50'
                    }`}
                  >
                    {option} min
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-okami-muted">
                Times will be rounded up to the next interval (e.g., 5 min rounds 8:03 → 8:05)
              </p>
            </div>
          </div>

          {/* Pay Period Settings */}
          <div className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Pay Period Settings
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Pay Period Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, payPeriodType: 'weekly' })}
                    className={`px-4 py-2 rounded-lg border-2 transition-colors ${
                      formData.payPeriodType === 'weekly'
                        ? 'border-okami-accent bg-okami-accent/10 text-okami-accent font-semibold'
                        : 'border-okami-border bg-okami-panel text-okami-text hover:border-okami-muted/50'
                    }`}
                  >
                    Weekly
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, payPeriodType: 'monthly' })}
                    className={`px-4 py-2 rounded-lg border-2 transition-colors ${
                      formData.payPeriodType === 'monthly'
                        ? 'border-okami-accent bg-okami-accent/10 text-okami-accent font-semibold'
                        : 'border-okami-border bg-okami-panel text-okami-text hover:border-okami-muted/50'
                    }`}
                  >
                    Monthly
                  </button>
                </div>
              </div>
              {formData.payPeriodType === 'monthly' && (
                <div>
                  <label className="block text-sm font-medium text-okami-text mb-2">
                    Pay Period End Day (day of month)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={formData.payPeriodEndDay}
                    onChange={(e) => setFormData({ ...formData, payPeriodEndDay: parseInt(e.target.value) || 10 })}
                    className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                    required
                  />
                  <p className="mt-1 text-xs text-okami-muted">
                    Pay period runs from (end day + 1) to end day of next month (e.g., end day 10 = 11th to 10th)
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Paycheck Adjustment */}
          <div className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Paycheck Adjustment
            </h2>
            <div>
              <label className="block text-sm font-medium text-okami-text mb-2">
                Adjustment Amount ($)
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.paycheckAdjustment}
                onChange={(e) => setFormData({ ...formData, paycheckAdjustment: parseFloat(e.target.value) || 0 })}
                className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                placeholder="0.00"
              />
              <p className="mt-1 text-xs text-okami-muted">
                This amount will be added to your gross and net pay calculations. Use negative values to subtract.
              </p>
            </div>
          </div>

          {/* Time zone */}
          <div id="timezone" className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5 scroll-mt-24">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Time zone
            </h2>
            <div>
              <label className="block text-sm font-medium text-okami-text mb-2">
                Time zone (for day/week/pay period boundaries)
              </label>
              <input
                type="text"
                value={formData.timezone ?? ''}
                onChange={(e) => setFormData({ ...formData, timezone: e.target.value || '' })}
                className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                placeholder={typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'e.g. America/Denver'}
                list="tz-suggestions"
              />
              <datalist id="tz-suggestions">
                {['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'UTC', 'Europe/London', 'Europe/Paris', 'Asia/Tokyo'].map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
              <p className="mt-1 text-xs text-okami-muted">
                IANA timezone (e.g. America/Denver). Defaults to your browser. Used to group entries by day and week and to compute pay period boundaries.
              </p>
            </div>
          </div>

          {/* Tax Settings */}
          <div className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-okami-text mb-4">
              Tax Settings
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  Filing Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, filingStatus: 'single' })}
                    className={`px-4 py-2 rounded-lg border-2 transition-colors ${
                      formData.filingStatus === 'single'
                        ? 'border-okami-accent bg-okami-accent/10 text-okami-accent font-semibold'
                        : 'border-okami-border bg-okami-panel text-okami-text hover:border-okami-muted/50'
                    }`}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, filingStatus: 'married' })}
                    className={`px-4 py-2 rounded-lg border-2 transition-colors ${
                      formData.filingStatus === 'married'
                        ? 'border-okami-accent bg-okami-accent/10 text-okami-accent font-semibold'
                        : 'border-okami-border bg-okami-panel text-okami-text hover:border-okami-muted/50'
                    }`}
                  >
                    Married
                  </button>
                </div>
                <p className="mt-1 text-xs text-okami-muted">
                  Your filing status affects standard deductions and tax brackets for federal and state taxes.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  State (2-letter code)
                </label>
                <input
                  type="text"
                  maxLength={2}
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value.toUpperCase() })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  placeholder="MT"
                />
                <p className="mt-1 text-xs text-okami-muted">
                  Enter your state code (e.g., MT, CA, TX). Used for state tax calculations.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-okami-text mb-2">
                  State Tax Rate (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={formData.stateTaxRate !== null && formData.stateTaxRate !== undefined ? (formData.stateTaxRate * 100) : ''}
                  onChange={(e) => setFormData({ ...formData, stateTaxRate: e.target.value ? parseFloat(e.target.value) / 100 : null })}
                  className="block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text placeholder:text-okami-muted/70 shadow-sm transition-colors focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                  placeholder="5.9"
                />
                <p className="mt-1 text-xs text-okami-muted">
                  Enter your state tax rate as a percentage (e.g., 5.9 for 5.9%). Leave empty to use default rate for your state.
                </p>
              </div>
            </div>
            
            {/* Tax Calculation Display */}
            <div className="mt-6 pt-6 border-t border-okami-border">
              <h3 className="text-sm font-semibold text-okami-text mb-3">
                Current Tax Calculations
              </h3>
              <div className="space-y-2 text-sm">
                {(() => {
                  const status = formData.filingStatus === 'married' ? 'married' : 'single'
                  const money = (n: number) => '$' + n.toLocaleString()
                  const pct = (r: number) => +(r * 100).toFixed(2) + '%'
                  const rows: Array<[string, string]> = taxTable
                    ? [
                        ['Tax year', String(taxTable.year)],
                        ['Federal standard deduction', money(taxTable.federalStandardDeduction[status]) + ' (' + status + ')'],
                        ['Federal tax', 'Progressive brackets'],
                        [
                          'State tax',
                          formData.stateTaxRate != null
                            ? pct(formData.stateTaxRate)
                            : !formData.state || formData.state === 'MT'
                              ? 'Montana: ' + pct(taxTable.montana.lowerRate) + ' up to ' +
                                money(taxTable.montana.threshold[status]) + ', ' + pct(taxTable.montana.upperRate) + ' above'
                              : 'Default for ' + formData.state + ' (varies by state)',
                        ],
                        ['Social Security', pct(taxTable.socialSecurityRate) + ' (up to ' + money(taxTable.socialSecurityWageBase) + '/year)'],
                        ['Medicare', pct(taxTable.medicareRate) + ' (no cap)'],
                      ]
                    : [['Tax tables', 'Loading…']]
                  return rows.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3">
                      <span className="text-okami-muted">{label}</span>
                      <span className="text-right font-medium text-okami-text">{value}</span>
                    </div>
                  ))
                })()}
                <div className="flex justify-between">
                  <span className="text-okami-muted">Additional Medicare:</span>
                  <span className="text-okami-text font-medium">0.9% (over $200,000/year)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Submit Button and Logout */}
          <div className="flex justify-between items-center pt-4 border-t border-okami-border">
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={async () => {
                const confirmed = await showConfirm('Logout', 'Are you sure you want to logout?', 'Logout', 'Cancel')
                if (confirmed) {
                  logout()
                  navigate('/login')
                }
              }}
            >
              Logout
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={loading}
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>

        {(user?.role === 'ADMIN' || user?.role === 'MANAGER') && (
          <div className="mt-6">
            <a
              href="/admin"
              className="block w-full text-center min-h-[44px] py-3 rounded-xl bg-okami-accent text-white font-semibold"
            >
              {user.role === 'ADMIN' ? 'Admin dashboard' : 'Team dashboard'}
            </a>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-okami-muted">
          Hourly v1.2.0 · Okami Designs
          {user?.role ? ` · ${user.role}` : ''}
        </p>

        {/* Danger Zone - Outside form to prevent submission */}
        <div className="mt-4 rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5">
          <h3 className="text-lg font-semibold text-okami-danger mb-4">
            Danger Zone
          </h3>
          <div className="space-y-4">
            <div className="bg-okami-danger/10 border border-okami-danger/40 rounded-lg p-4">
              <h4 className="text-sm font-medium text-okami-danger mb-2">
                Delete All Time Entries
              </h4>
              <p className="text-xs text-okami-danger mb-3">
                This will permanently delete all your time entries. This action cannot be undone. 
                Use this if you want to re-import your data from CSV.
              </p>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={async (e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  const confirmed = await showConfirm(
                    'Delete All Time Entries',
                    'Are you sure you want to delete ALL time entries? This action cannot be undone. You can re-import your data after deletion.',
                    'Delete All',
                    'Cancel'
                  )
                  if (confirmed) {
                    try {
                      const { timeEntriesAPI } = await import('../services/api')
                      const result = await timeEntriesAPI.deleteAllEntries()
                      await showAlert('Success', `${result.message} You can now re-import your data.`)
                    } catch (error: unknown) {
                      const axiosError = error as { response?: { data?: { error?: string } } }
                      await showAlert('Error', axiosError.response?.data?.error || 'Failed to delete time entries')
                    }
                  }
                }}
              >
                Delete All Time Entries
              </Button>
            </div>
          </div>
        </div>
      </motion.div>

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


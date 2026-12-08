import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import TimePicker from './TimePicker'
import Dialog from './Dialog'
import { useDialog } from '../hooks/useDialog'
import { timeEntriesAPI } from '../services/api'
import { formatTime } from '../utils/date'
import type { TimeEntry } from '../types'

interface BreakManagerProps {
  entry: TimeEntry
  onUpdate: () => void
}

export default function BreakManager({ entry, onUpdate }: BreakManagerProps) {
  const [showAddBreak, setShowAddBreak] = useState(false)
  const [breakType, setBreakType] = useState<'lunch' | 'rest' | 'other'>('lunch')
  const [startTime, setStartTime] = useState(new Date())
  const [endTime, setEndTime] = useState(new Date())
  const [hasEndTime, setHasEndTime] = useState(true)
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()

  const handleAddBreak = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await timeEntriesAPI.addBreak(entry.id, {
        breakType,
        startTime: startTime.toISOString(),
        endTime: hasEndTime ? endTime.toISOString() : undefined,
        notes: notes || undefined
      })
      setShowAddBreak(false)
      setNotes('')
      onUpdate()
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      setError(axiosError.response?.data?.error || 'Failed to add break')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteBreak = async (breakId: string) => {
    const confirmed = await showConfirm('Delete Break', 'Delete this break?', 'Delete', 'Cancel')
    if (!confirmed) return

    try {
      await timeEntriesAPI.deleteBreak(breakId)
      onUpdate()
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      await showAlert('Error', axiosError.response?.data?.error || 'Failed to delete break')
    }
  }

  return (
    <div className="mt-4">
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-lg font-semibold text-ink">Breaks</h3>
        {!entry.clockOut && (
          <motion.button
            onClick={() => setShowAddBreak(!showAddBreak)}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="px-3 py-1 bg-success hover:bg-success/90 text-on-success text-sm rounded-lg transition-colors"
          >
            + Add Break
          </motion.button>
        )}
      </div>

      {entry.breaks.length > 0 && (
        <div className="space-y-2 mb-4">
          {entry.breaks.map((b) => (
            <div
              key={b.id}
              className="bg-surface-2 rounded-lg p-3 flex justify-between items-center"
            >
              <div>
                <div className="font-semibold text-ink capitalize">
                  {b.breakType}
                </div>
                <div className="text-sm text-ink-muted">
                  {formatTime(b.startTime)}
                  {b.endTime && ` - ${formatTime(b.endTime)}`}
                  {b.duration && ` (${b.duration}m)`}
                </div>
                {b.notes && (
                  <div className="text-xs text-ink-muted mt-1">{b.notes}</div>
                )}
              </div>
              {!entry.clockOut && (
                <button
                  onClick={() => handleDeleteBreak(b.id)}
                  className="px-2 py-1 bg-danger hover:bg-danger/90 text-on-danger text-xs rounded transition-colors"
                >
                  Delete
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showAddBreak && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleAddBreak}
            className="bg-surface-2 rounded-lg p-4 space-y-4"
          >
            {error && (
              <div className="p-2 bg-danger-soft border border-danger/50 text-danger-ink rounded text-sm">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-ink mb-2">
                Break Type
              </label>
              <select
                value={breakType}
                onChange={(e) => setBreakType(e.target.value as 'lunch' | 'rest' | 'other')}
                className="field"
              >
                <option value="lunch">Lunch</option>
                <option value="rest">Rest Break</option>
                <option value="other">Other</option>
              </select>
            </div>

            <TimePicker
              value={startTime}
              onChange={setStartTime}
              label="Start Time"
            />

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="hasEndTime"
                checked={hasEndTime}
                onChange={(e) => setHasEndTime(e.target.checked)}
                className="h-5 w-5 rounded accent-[rgb(var(--c-accent))]"
              />
              <label htmlFor="hasEndTime" className="text-sm text-ink">
                Has end time
              </label>
            </div>

            {hasEndTime && (
              <TimePicker
                value={endTime}
                onChange={setEndTime}
                label="End Time"
              />
            )}

            <div>
              <label className="block text-sm font-medium text-ink mb-2">
                Notes (optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="field"
              />
            </div>

            <div className="flex space-x-2">
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex-1 bg-accent hover:bg-accent-hover text-on-accent font-semibold py-2 rounded-lg transition-colors disabled:opacity-50"
              >
                {loading ? 'Adding...' : 'Add Break'}
              </motion.button>
              <motion.button
                type="button"
                onClick={() => {
                  setShowAddBreak(false)
                  setError('')
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-4 py-2 bg-surface-3 hover:bg-line-strong text-ink font-semibold rounded-lg transition-colors"
              >
                Cancel
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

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
  )
}



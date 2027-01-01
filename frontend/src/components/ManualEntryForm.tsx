import { useState } from 'react'
import TimePicker from './TimePicker'
import Button from './Button'
import { Field, Notice, Textarea, Toggle } from './ui'
import { timeEntriesAPI } from '../services/api'
import type { TimeEntry } from '../types'

interface ManualEntryFormProps {
  onSuccess: () => void
  entry?: TimeEntry
}

export default function ManualEntryForm({ onSuccess, entry }: ManualEntryFormProps) {
  const [clockIn, setClockIn] = useState(entry ? new Date(entry.clockIn) : new Date())
  const [clockOut, setClockOut] = useState(entry?.clockOut ? new Date(entry.clockOut) : new Date())
  const [hasClockOut, setHasClockOut] = useState(entry ? !!entry.clockOut : true)
  const [notes, setNotes] = useState(entry?.notes || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (entry) {
        await timeEntriesAPI.updateEntry(entry.id, {
          clockIn: clockIn.toISOString(),
          clockOut: hasClockOut ? clockOut.toISOString() : null,
          notes: notes || null,
        })
      } else {
        await timeEntriesAPI.createEntry({
          clockIn: clockIn.toISOString(),
          clockOut: hasClockOut ? clockOut.toISOString() : undefined,
          notes: notes || undefined,
          isManualEntry: true,
        })
      }
      onSuccess()
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      setError(axiosError.response?.data?.error || 'Failed to save entry')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}

      <TimePicker value={clockIn} onChange={setClockIn} label="Clock in" />

      <Toggle
        checked={hasClockOut}
        onChange={setHasClockOut}
        label="Shift has ended"
        description={hasClockOut ? undefined : 'Leave off to keep this shift open'}
      />

      {hasClockOut && <TimePicker value={clockOut} onChange={setClockOut} label="Clock out" />}

      <Field label="Notes" hint="Optional" htmlFor="manual-entry-notes">
        <Textarea
          id="manual-entry-notes"
          value={notes}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
        />
      </Field>

      <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
        {loading ? 'Saving…' : entry ? 'Save changes' : 'Add shift'}
      </Button>
    </form>
  )
}

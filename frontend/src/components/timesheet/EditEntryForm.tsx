import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import TimePicker from '../TimePicker'
import Button from '../Button'
import { Field, Input, Notice, Select, Textarea, Toggle } from '../ui'
import { timeEntriesAPI } from '../../services/api'
import { formatTime } from '../../utils/date'
import type { Break } from '../../types'

type BreakType = 'lunch' | 'rest' | 'other'

export interface EditableEntry {
  id: string
  clockIn: string
  clockOut: string | null
  notes?: string | null
  breaks?: Break[]
}

export interface EntryUpdates {
  clockIn: string
  clockOut: string | null
  notes?: string | null
}

function apiError(err: unknown, fallback: string) {
  return (err as { response?: { data?: { error?: string } } }).response?.data?.error || fallback
}

export default function EditEntryForm({
  entry,
  timeZone,
  isCreating = false,
  onSave,
  onCancel,
  onDelete,
}: {
  entry: EditableEntry
  timeZone?: string
  isCreating?: boolean
  onSave: (updates: EntryUpdates) => Promise<void> | void
  onCancel: () => void
  onDelete?: () => void
}) {
  const [clockIn, setClockIn] = useState(() => new Date(entry.clockIn))
  const [clockOut, setClockOut] = useState(() => {
    if (entry.clockOut) return new Date(entry.clockOut)
    const d = new Date(entry.clockIn)
    d.setHours(d.getHours() + 1)
    return d
  })
  const [hasClockOut, setHasClockOut] = useState(!!entry.clockOut)
  const [notes, setNotes] = useState(entry.notes || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [breaks, setBreaks] = useState<Break[]>(entry.breaks ?? [])
  const [showAddBreak, setShowAddBreak] = useState(false)
  const makeDefaultBreak = () => ({
    breakType: 'lunch' as BreakType,
    startTime: new Date(entry.clockIn),
    duration: 30,
    notes: '',
  })
  const [newBreak, setNewBreak] = useState(makeDefaultBreak)
  const [breakBusy, setBreakBusy] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (hasClockOut && clockOut <= clockIn) {
      setError('Clock-out must be after clock-in.')
      return
    }
    setSaving(true)
    try {
      await onSave({
        clockIn: clockIn.toISOString(),
        clockOut: hasClockOut ? clockOut.toISOString() : null,
        notes: notes || null,
      })
    } catch {
      setError('Failed to save shift')
    } finally {
      setSaving(false)
    }
  }

  const deleteBreak = async (id: string) => {
    setBreakBusy(true)
    try {
      await timeEntriesAPI.deleteBreak(id)
      setBreaks((list) => list.filter((b) => b.id !== id))
    } catch (err) {
      setError(apiError(err, 'Failed to delete break'))
    } finally {
      setBreakBusy(false)
    }
  }

  const addBreak = async () => {
    setError('')
    const duration = Number(newBreak.duration)
    if (!Number.isInteger(duration) || duration <= 0) {
      setError('Enter break length as whole minutes (for example 90).')
      return
    }
    const shiftStart = new Date(entry.clockIn)
    const shiftEnd = hasClockOut ? clockOut : entry.clockOut ? new Date(entry.clockOut) : null
    let breakStart = new Date(newBreak.startTime)
    // Keep the break inside this shift
    if (breakStart < shiftStart || (shiftEnd && breakStart > shiftEnd)) breakStart = new Date(shiftStart)
    const breakEnd = new Date(breakStart.getTime() + duration * 60_000)
    if (shiftEnd && breakEnd > shiftEnd) {
      const max = Math.max(0, Math.floor((shiftEnd.getTime() - breakStart.getTime()) / 60_000))
      setError(
        max > 0
          ? `A ${duration}-minute break is too long for this shift. The most is ${max} minutes.`
          : 'This break does not fit inside the shift. Adjust the shift times first.'
      )
      return
    }
    setBreakBusy(true)
    try {
      const added = await timeEntriesAPI.addBreak(entry.id, {
        breakType: newBreak.breakType,
        startTime: breakStart.toISOString(),
        endTime: breakEnd.toISOString(),
        duration,
        notes: newBreak.notes || undefined,
      })
      setBreaks((list) => [...list, added])
      setNewBreak(makeDefaultBreak())
      setShowAddBreak(false)
    } catch (err) {
      setError(apiError(err, 'Failed to add break'))
    } finally {
      setBreakBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}

      <TimePicker value={clockIn} onChange={setClockIn} label="Clock in" />
      <Toggle checked={hasClockOut} onChange={setHasClockOut} label="Shift has ended" />
      {hasClockOut && <TimePicker value={clockOut} onChange={setClockOut} label="Clock out" />}

      {!isCreating && (
        <div className="border-t border-okami-border pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-okami-text">Breaks</span>
            {!showAddBreak && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<PlusIcon className="h-4 w-4" />}
                onClick={() => {
                  setError('')
                  setNewBreak(makeDefaultBreak())
                  setShowAddBreak(true)
                }}
              >
                Add break
              </Button>
            )}
          </div>

          {breaks.length === 0 && !showAddBreak && <p className="text-sm text-okami-muted">No breaks recorded.</p>}

          {breaks.length > 0 && (
            <ul className="mb-3 divide-y divide-okami-border overflow-hidden rounded-xl border border-okami-border">
              {breaks.map((b) => (
                <li key={b.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-okami-text">
                      <span className="capitalize">{b.breakType}</span>
                      {b.duration != null && <span className="font-normal text-okami-muted"> · {b.duration} min</span>}
                    </p>
                    <p className="truncate text-xs text-okami-muted">
                      {formatTime(b.startTime, timeZone)}
                      {b.endTime && ` – ${formatTime(b.endTime, timeZone)}`}
                      {b.notes && ` · ${b.notes}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBreak(b.id)}
                    disabled={breakBusy}
                    aria-label={`Delete ${b.breakType} break`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-okami-muted hover:bg-okami-danger/10 hover:text-okami-danger disabled:opacity-50"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <AnimatePresence initial={false}>
            {showAddBreak && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="space-y-3 rounded-xl bg-okami-subtle/60 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Type" htmlFor="break-type">
                      <Select
                        id="break-type"
                        value={newBreak.breakType}
                        onChange={(e) => setNewBreak({ ...newBreak, breakType: e.target.value as BreakType })}
                      >
                        <option value="lunch">Lunch</option>
                        <option value="rest">Rest</option>
                        <option value="other">Other</option>
                      </Select>
                    </Field>
                    <Field label="Minutes" hint="90 = 1h 30m" htmlFor="break-minutes">
                      <Input
                        id="break-minutes"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={24 * 60}
                        step={1}
                        value={newBreak.duration}
                        onChange={(e) =>
                          setNewBreak({ ...newBreak, duration: Number.parseInt(e.target.value, 10) || 0 })
                        }
                      />
                    </Field>
                  </div>
                  <TimePicker
                    value={newBreak.startTime}
                    onChange={(date) => setNewBreak({ ...newBreak, startTime: date })}
                    label="Started at"
                  />
                  <Field label="Notes" hint="Optional" htmlFor="break-notes">
                    <Input
                      id="break-notes"
                      value={newBreak.notes}
                      maxLength={500}
                      onChange={(e) => setNewBreak({ ...newBreak, notes: e.target.value })}
                    />
                  </Field>
                  <div className="flex gap-2">
                    <Button type="button" variant="secondary" onClick={() => setShowAddBreak(false)}>
                      Cancel
                    </Button>
                    <Button type="button" variant="primary" fullWidth loading={breakBusy} onClick={addBreak}>
                      Add break
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <Field label="Notes" hint="Optional" htmlFor="entry-notes">
        <Textarea
          id="entry-notes"
          value={notes}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Anything to remember about this shift"
        />
      </Field>

      <div className="flex gap-3 pt-1">
        <Button type="button" variant="secondary" size="lg" onClick={onCancel} className="flex-1">
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="lg" loading={saving} className="flex-1">
          {saving ? 'Saving…' : isCreating ? 'Add shift' : 'Save changes'}
        </Button>
      </div>

      {onDelete && (
        <Button
          type="button"
          variant="ghost"
          fullWidth
          leftIcon={<TrashIcon className="h-4 w-4" />}
          onClick={onDelete}
          className="!text-okami-danger hover:!bg-okami-danger/10"
        >
          Delete shift
        </Button>
      )}
    </form>
  )
}

import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline'
import { formatCurrency, formatHours, formatTime } from '../../utils/date'
import type { TimesheetData } from '../../types'
import { Badge, cx } from '../ui'

export type TimesheetEntry = TimesheetData['weeks'][number]['entries'][number]

function dayParts(iso: string, timeZone?: string) {
  const d = new Date(iso)
  return {
    weekday: d.toLocaleDateString(undefined, { weekday: 'short', timeZone }),
    day: d.toLocaleDateString(undefined, { day: 'numeric', timeZone }),
  }
}

function breakLabel(entry: TimesheetEntry) {
  if (entry.breakHours > 0) return `${formatHours(entry.breakHours)} break`
  if (entry.breaks.length > 0) return entry.breaks.map((b) => `${b.breakType} ${b.duration || 0}m`).join(', ')
  return null
}

/**
 * One shift: date tile, times, hours and pay. Regular/overtime split and pay come from the
 * server so they always add up to the week totals.
 */
export default function ShiftRow({
  entry,
  timeZone,
  onEdit,
  onDelete,
}: {
  entry: TimesheetEntry
  timeZone?: string
  onEdit: () => void
  onDelete: () => void
}) {
  const { weekday, day } = dayParts(entry.clockIn, timeZone)
  const overtime = entry.overtimeHours ?? 0
  const regular = entry.regularHours ?? 0
  const pay = entry.clockOut && entry.pay != null ? entry.pay : null
  const open = !entry.clockOut
  const breaks = breakLabel(entry)

  return (
    <li className="group flex items-center gap-3 px-4 py-3 sm:gap-4">
      <button
        type="button"
        onClick={onEdit}
        className="flex min-w-0 flex-1 items-center gap-3 text-left sm:gap-4"
        aria-label={`Edit shift on ${weekday} ${day}`}
      >
        <div
          className={cx(
            'flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl leading-none',
            open ? 'bg-okami-success/15 text-okami-success' : 'bg-okami-subtle text-okami-text'
          )}
        >
          <span className="text-[11px] font-medium uppercase tracking-wide text-current opacity-70">{weekday}</span>
          <span className="mt-0.5 text-lg font-bold tabular">{day}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="whitespace-nowrap font-medium text-okami-text tabular">
              {formatTime(entry.clockIn, timeZone)} – {open ? 'now' : formatTime(entry.clockOut!, timeZone)}
            </span>
            {open && (
              <Badge tone="success" dot>
                Open
              </Badge>
            )}
            {overtime > 0 && <Badge tone="warning">OT</Badge>}
          </div>
          <p className="mt-0.5 truncate text-sm text-okami-muted">
            {overtime > 0
              ? `${formatHours(regular)} reg + ${formatHours(overtime)} OT`
              : breaks ?? (entry.notes ? entry.notes : 'No breaks')}
            {overtime > 0 && breaks ? ` · ${breaks}` : ''}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className={cx('font-semibold tabular', overtime > 0 ? 'text-okami-warning' : 'text-okami-text')}>
            {formatHours(entry.hours)}
          </p>
          <p className="text-sm text-okami-muted tabular">{pay != null ? formatCurrency(pay) : '—'}</p>
        </div>
      </button>

      <div className="hidden shrink-0 items-center sm:flex sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <button
          type="button"
          onClick={onEdit}
          className="hidden h-10 w-10 items-center justify-center rounded-lg text-okami-muted hover:bg-okami-subtle hover:text-okami-text sm:inline-flex"
          aria-label="Edit shift"
        >
          <PencilIcon className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="hidden h-10 w-10 sm:inline-flex items-center justify-center rounded-lg text-okami-muted hover:bg-okami-danger/10 hover:text-okami-danger"
          aria-label="Delete shift"
        >
          <TrashIcon className="h-5 w-5" />
        </button>
      </div>
    </li>
  )
}

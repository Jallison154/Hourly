import { formatCurrency, formatDate, formatHours } from '../../utils/date'
import type { TimesheetData } from '../../types'
import { Card } from '../ui'
import ShiftRow, { type TimesheetEntry } from './ShiftRow'

type Week = TimesheetData['weeks'][number]

export default function WeekCard({
  week,
  timeZone,
  onEdit,
  onDelete,
}: {
  week: Week
  timeZone?: string
  onEdit: (entry: TimesheetEntry) => void
  onDelete: (entry: TimesheetEntry) => void
}) {
  const { pay } = week

  return (
    <Card padded={false} as="section" className="overflow-hidden">
      <header className="flex items-end justify-between gap-3 px-4 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-okami-text">Week {week.weekNumber}</h2>
          <p className="text-sm text-okami-muted">
            {formatDate(week.start, timeZone)} – {formatDate(week.end, timeZone)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-xl font-bold text-okami-text tabular">{formatHours(week.totalHours)}</p>
          <p className="text-sm text-okami-muted tabular">{formatCurrency(pay.grossPay)} gross</p>
        </div>
      </header>

      {week.entries.length > 0 ? (
        <ul className="divide-y divide-okami-border border-y border-okami-border">
          {week.entries.map((entry) => (
            <ShiftRow
              key={entry.id}
              entry={entry}
              timeZone={timeZone}
              onEdit={() => onEdit(entry)}
              onDelete={() => onDelete(entry)}
            />
          ))}
        </ul>
      ) : (
        <p className="border-y border-okami-border px-4 py-6 text-center text-sm text-okami-muted">
          No shifts this week
        </p>
      )}

      <footer className="flex flex-wrap items-center gap-x-5 gap-y-1 bg-okami-subtle/50 px-4 py-3 text-sm">
        <span className="text-okami-muted">
          Regular <span className="font-medium text-okami-text tabular">{formatHours(pay.regularHours)}</span>
        </span>
        {pay.overtimeHours > 0 && (
          <span className="text-okami-muted">
            Overtime{' '}
            <span className="font-medium text-okami-warning tabular">
              {formatHours(pay.overtimeHours)} · {formatCurrency(pay.overtimePay)}
            </span>
          </span>
        )}
        <span className="ml-auto text-okami-muted">
          Net <span className="font-semibold text-okami-text tabular">{formatCurrency(pay.netPay)}</span>
        </span>
      </footer>
    </Card>
  )
}

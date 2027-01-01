import { formatCurrency, formatHours } from '../../utils/date'
import type { PayCalculation } from '../../types'
import { Card, Stat, StatGrid } from '../ui'
import PayBreakdown from '../PayBreakdown'

/** Hero totals for the selected pay period, with an expandable tax breakdown. */
export default function PeriodSummary({
  pay,
  totalHours,
  stateLabel,
}: {
  pay: PayCalculation
  totalHours: number
  stateLabel?: string | null
}) {
  const taxes = pay.federalTax + pay.stateTax + pay.fica

  return (
    <Card>
      <Stat
        size="hero"
        label="Estimated take-home"
        value={formatCurrency(pay.netPay)}
        tone="accent"
        hint={`${formatHours(totalHours)} worked this period`}
      />

      <div className="mt-5">
        <StatGrid cols={2}>
          <Stat size="sm" label="Regular" value={formatHours(pay.regularHours)} />
          {pay.overtimeHours > 0 && (
            <Stat size="sm" label="Overtime" value={formatHours(pay.overtimeHours)} tone="warning" />
          )}
          <Stat size="sm" label="Gross" value={formatCurrency(pay.grossPay)} />
          <Stat size="sm" label="Taxes" value={formatCurrency(taxes)} tone="muted" />
        </StatGrid>
      </div>

      <details className="group mt-4 rounded-xl bg-okami-subtle/60">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-okami-text">
          Tax breakdown
          <span className="text-okami-muted transition-transform group-open:rotate-180" aria-hidden>
            ▾
          </span>
        </summary>
        <div className="px-4 pb-4">
          <PayBreakdown pay={pay} stateLabel={stateLabel} showEarnings={false} showNet={false} />
          {pay.taxYear && <p className="pt-3 text-xs text-okami-muted">Estimated with {pay.taxYear} tax tables.</p>}
        </div>
      </details>
    </Card>
  )
}

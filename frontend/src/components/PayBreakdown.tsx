import { formatCurrency, formatHours } from '../utils/date'
import type { PayCalculation } from '../types'
import { cx } from './ui'

function Row({
  label,
  value,
  tone,
  strong,
  divider,
}: {
  label: string
  value: string
  tone?: 'warning' | 'muted' | 'accent'
  strong?: boolean
  divider?: boolean
}) {
  return (
    <div className={cx('flex justify-between gap-3', divider && 'mt-1 border-t border-okami-border pt-2')}>
      <dt className={cx(strong ? 'font-semibold text-okami-text' : 'text-okami-muted', tone === 'warning' && 'text-okami-warning')}>
        {label}
      </dt>
      <dd
        className={cx(
          'tabular',
          strong ? 'font-semibold' : '',
          tone === 'warning' ? 'text-okami-warning' : tone === 'accent' ? 'text-okami-accent' : 'text-okami-text'
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/** Gross → taxes → net, as a definition list. Shared by Timesheet and Paycheck. */
export default function PayBreakdown({
  pay,
  stateLabel,
  showEarnings = true,
  showNet = true,
  className,
}: {
  pay: PayCalculation
  stateLabel?: string | null
  showEarnings?: boolean
  showNet?: boolean
  className?: string
}) {
  const taxes = pay.federalTax + pay.stateTax + pay.fica
  const rate = pay.stateTaxRate ? ` (${(pay.stateTaxRate * 100).toFixed(2)}%)` : ''

  return (
    <dl className={cx('space-y-2 text-sm', className)}>
      {showEarnings && (
        <>
          <Row label={`Regular · ${formatHours(pay.regularHours)}`} value={formatCurrency(pay.regularPay)} />
          {pay.overtimeHours > 0 && (
            <Row label={`Overtime · ${formatHours(pay.overtimeHours)}`} value={formatCurrency(pay.overtimePay)} tone="warning" />
          )}
          <Row label="Gross pay" value={formatCurrency(pay.grossPay)} strong divider />
        </>
      )}
      <Row label="Federal income tax" value={`−${formatCurrency(pay.federalTax)}`} />
      <Row label={`${stateLabel ? `${stateLabel} state` : 'State'} tax${rate}`} value={`−${formatCurrency(pay.stateTax)}`} />
      <Row label="Social Security + Medicare" value={`−${formatCurrency(pay.fica)}`} />
      <Row label="Total taxes" value={`−${formatCurrency(taxes)}`} strong={!showNet} divider />
      {showNet && <Row label="Take-home" value={formatCurrency(pay.netPay)} tone="accent" strong divider />}
    </dl>
  )
}

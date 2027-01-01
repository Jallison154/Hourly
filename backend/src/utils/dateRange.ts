import { getDateRangeUtc } from './timezone'

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export type ParsedRange = { start: Date; end: Date } | { error: string }

/**
 * Parse a start/end pair from a request.
 * - Both `YYYY-MM-DD`: whole local days in the user's timezone (start of first day → end of last day).
 * - Otherwise: exact ISO instants.
 */
export function parseDateRange(startRaw: unknown, endRaw: unknown, timezone: string): ParsedRange {
  const startStr = String(startRaw ?? '').trim()
  const endStr = String(endRaw ?? '').trim()
  if (!startStr || !endStr) return { error: 'Start date and end date are required' }

  let start: Date
  let end: Date
  if (DATE_ONLY.test(startStr) && DATE_ONLY.test(endStr)) {
    ;({ start, end } = getDateRangeUtc(startStr, endStr, timezone))
  } else {
    start = new Date(startStr)
    end = new Date(endStr)
  }

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { error: 'Invalid date format' }
  }
  if (start.getTime() > end.getTime()) {
    return { error: 'Start date must be before or equal to end date' }
  }
  return { start, end }
}

export function isDateOnlyRange(startRaw: unknown, endRaw: unknown): boolean {
  return DATE_ONLY.test(String(startRaw ?? '').trim()) && DATE_ONLY.test(String(endRaw ?? '').trim())
}

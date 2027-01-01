import { DateTime } from 'luxon'
import { normalizeTimezone } from './timezone'

/**
 * Time rounding happens on the user's local wall clock (minute within the local hour), not the
 * server's. That matters for half- and quarter-hour offset zones (e.g. India +5:30, Nepal +5:45),
 * where the server's minute and the user's minute differ.
 */

function toLocal(date: Date, timezone?: string | null): DateTime {
  return DateTime.fromJSDate(date, { zone: normalizeTimezone(timezone ?? 'UTC') })
}

/**
 * Round down to the previous interval mark in the local hour (seconds dropped).
 * @param intervalMinutes - The rounding interval in minutes (default: 5)
 */
export function roundTimeDown(date: Date, intervalMinutes: number = 5, timezone?: string | null): Date {
  const local = toLocal(date, timezone).startOf('minute')
  const remainder = local.minute % intervalMinutes
  return local.minus({ minutes: remainder }).toJSDate()
}

/**
 * Round up to the next interval mark in the local hour (seconds dropped).
 * A time already on a mark stays there, so 8:05:40 → 8:05 with a 5-minute interval.
 */
export function roundTimeUp(date: Date, intervalMinutes: number = 5, timezone?: string | null): Date {
  const local = toLocal(date, timezone).startOf('minute')
  const remainder = local.minute % intervalMinutes
  if (remainder === 0) return local.toJSDate()
  return local.plus({ minutes: intervalMinutes - remainder }).toJSDate()
}

/** Round to the next interval (kept for compatibility; rounds up). */
export function roundTime(date: Date, intervalMinutes: number = 5, timezone?: string | null): Date {
  return roundTimeUp(date, intervalMinutes, timezone)
}

/** Clock-in times round DOWN to the previous interval in the user's timezone. */
export function applyClockInRounding(
  date: Date,
  roundingInterval: number = 5,
  timezone?: string | null
): Date {
  if (roundingInterval <= 0) return date
  return roundTimeDown(date, roundingInterval, timezone)
}

/** Clock-out times round UP to the next interval in the user's timezone. */
export function applyClockOutRounding(
  date: Date,
  roundingInterval: number = 5,
  timezone?: string | null
): Date {
  if (roundingInterval <= 0) return date
  return roundTimeUp(date, roundingInterval, timezone)
}

/**
 * @deprecated Use applyClockInRounding or applyClockOutRounding instead
 */
export function applyTimeRounding(
  date: Date,
  roundingInterval: number = 5,
  timezone?: string | null
): Date {
  if (roundingInterval <= 0) return date
  return roundTimeUp(date, roundingInterval, timezone)
}

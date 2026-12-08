import type { Prisma } from '@prisma/client'

type BreakLike = { duration?: number | null; endTime?: Date | null; startTime?: Date }

/**
 * Minutes for one break: the stored duration when set (> 0), otherwise end − start.
 * An open break (no end, no duration) counts as 0.
 */
export function breakDurationMinutes(b: BreakLike): number {
  if (b.duration) return b.duration
  if (b.endTime && b.startTime) {
    return Math.round((b.endTime.getTime() - b.startTime.getTime()) / 60000)
  }
  return 0
}

export function sumBreakMinutes(breaks: BreakLike[]): number {
  return breaks.reduce((total, b) => total + breakDurationMinutes(b), 0)
}

/**
 * Single source of truth for break minutes in pay/hours calculations.
 * Use sum(breaks) when entry has breaks, else stored totalBreakMinutes.
 */
export function getEffectiveBreakMinutes(entry: {
  breaks?: BreakLike[]
  totalBreakMinutes: number
}): number {
  if (entry.breaks && entry.breaks.length > 0) {
    return sumBreakMinutes(entry.breaks)
  }
  return entry.totalBreakMinutes
}

/**
 * Recompute and store an entry's totalBreakMinutes from its breaks.
 * Pass the transaction client so the break write and the total land together.
 */
export async function syncEntryBreakTotal(
  tx: Prisma.TransactionClient,
  timeEntryId: string
): Promise<number> {
  const breaks = await tx.break.findMany({ where: { timeEntryId } })
  const totalBreakMinutes = sumBreakMinutes(breaks)
  await tx.timeEntry.update({ where: { id: timeEntryId }, data: { totalBreakMinutes } })
  return totalBreakMinutes
}

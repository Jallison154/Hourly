import prisma from './prisma'

/** Timesheet states that freeze the entries inside their period. */
export const FROZEN_TIMESHEET_STATUSES = ['SUBMITTED', 'APPROVED', 'LOCKED'] as const

export interface FrozenPeriod {
  periodStart: Date
  periodEnd: Date
  status: string
}

function messageFor(status: string): string | null {
  if (status === 'LOCKED') {
    return 'This pay period is locked. Submit a correction request or ask an administrator to reopen it.'
  }
  if (status === 'APPROVED') {
    return 'This timesheet is approved. Submit a correction request to change entries.'
  }
  if (status === 'SUBMITTED') {
    return 'This timesheet is submitted for approval. Withdraw it before editing, or wait for review.'
  }
  return null
}

/** Returns an error message if the user's period is locked/approved and edits are blocked. */
export async function assertEditablePeriod(
  userId: string,
  clockIn: Date
): Promise<string | null> {
  const sheet = await prisma.timesheet.findFirst({
    where: {
      userId,
      periodStart: { lte: clockIn },
      periodEnd: { gte: clockIn },
      status: { in: [...FROZEN_TIMESHEET_STATUSES] },
    },
  })
  return sheet ? messageFor(sheet.status) : null
}

/**
 * Checks several clock-in times at once (e.g. an entry's old and new start when it moves).
 * Returns the first block message, or null when every date is editable.
 */
export async function assertEditablePeriods(
  userId: string,
  clockIns: Date[]
): Promise<string | null> {
  for (const clockIn of clockIns) {
    const block = await assertEditablePeriod(userId, clockIn)
    if (block) return block
  }
  return null
}

/** All frozen periods for a user, for bulk operations that skip rather than refuse. */
export async function getFrozenPeriods(userId: string): Promise<FrozenPeriod[]> {
  return prisma.timesheet.findMany({
    where: { userId, status: { in: [...FROZEN_TIMESHEET_STATUSES] } },
    select: { periodStart: true, periodEnd: true, status: true },
  })
}

export function isInFrozenPeriod(clockIn: Date, periods: FrozenPeriod[]): boolean {
  return periods.some((p) => clockIn >= p.periodStart && clockIn <= p.periodEnd)
}

/** Prisma `where` fragment that excludes entries starting inside any frozen period. */
export function excludeFrozenPeriods(periods: FrozenPeriod[]) {
  if (periods.length === 0) return {}
  return {
    NOT: periods.map((p) => ({ clockIn: { gte: p.periodStart, lte: p.periodEnd } })),
  }
}

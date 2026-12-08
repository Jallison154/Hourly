import express from 'express'
import type { Prisma } from '@prisma/client'
import { authenticate, type AuthRequest } from '../middleware/auth'
import { z } from 'zod'
import prisma from '../utils/prisma'
import { getCurrentPayPeriodInTimezone, isDateInPayPeriod } from '../utils/payPeriod'
import { applyClockInRounding, applyClockOutRounding } from '../utils/timeRounding'
import { formatInTimezone } from '../utils/timezone'
import { parseDateRange, isDateOnlyRange } from '../utils/dateRange'
import { collectClockWarnings, validateBreakWithinShift } from '../utils/clockSafety'
import {
  assertEditablePeriod,
  assertEditablePeriods,
  excludeFrozenPeriods,
  getFrozenPeriods,
} from '../utils/timesheetGuard'
import { writeAudit } from '../utils/audit'
import { MAX_NOTES_LENGTH } from '../constants/limits'
import { getEffectiveBreakMinutes, sumBreakMinutes, syncEntryBreakTotal } from '../utils/breakMinutes'

const router = express.Router()

const notesField = z.string().max(MAX_NOTES_LENGTH, `Notes must be ${MAX_NOTES_LENGTH} characters or fewer`)

async function getUserTimezone(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } })
  return user?.timezone ?? 'UTC'
}

const clockInSchema = z.object({
  clockInTime: z.string().datetime().optional() // ISO string, defaults to now
})

const clockOutSchema = z.object({
  clockOutTime: z.string().datetime().optional(), // ISO string, defaults to now
  // coerce so string values from clients ("90") still parse
  breakMinutes: z.coerce.number().int().min(0).max(24 * 60).optional(),
})

const createEntrySchema = z.object({
  clockIn: z.string().datetime(),
  clockOut: z.string().datetime().optional(),
  notes: notesField.optional(),
  isManualEntry: z.boolean().default(true)
})

const updateEntrySchema = z.object({
  clockIn: z.string().datetime().optional(),
  clockOut: z.string().datetime().optional().nullable(),
  notes: notesField.optional().nullable(),
  totalBreakMinutes: z.number().int().min(0).optional()
})

const addBreakSchema = z.object({
  breakType: z.enum(['lunch', 'rest', 'other']),
  startTime: z.string().datetime(),
  endTime: z.string().datetime().optional(),
  duration: z.coerce.number().int().min(0).max(24 * 60).optional(),
  notes: notesField.optional()
})

const updateBreakSchema = z.object({
  breakType: z.enum(['lunch', 'rest', 'other']).optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional().nullable(),
  duration: z.number().int().min(0).optional().nullable(),
  notes: notesField.optional().nullable()
})

// Clock in
router.post('/clock-in', authenticate, async (req: AuthRequest, res) => {
  try {
    const { clockInTime } = clockInSchema.parse(req.body)
    let clockIn = clockInTime ? new Date(clockInTime) : new Date()
    
    // Get user's rounding interval
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { timeRoundingInterval: true, timezone: true }
    })
    
    // Apply time rounding (round DOWN for clock-in)
    const roundingInterval = user?.timeRoundingInterval || 5
    clockIn = applyClockInRounding(clockIn, roundingInterval, user?.timezone)
    
    // Idempotent: if already have an open entry, return it (200) instead of 400
    const openEntry = await prisma.timeEntry.findFirst({
      where: {
        userId: req.userId!,
        clockOut: null
      },
      include: { breaks: true }
    })
    if (openEntry) {
      const warnings = collectClockWarnings({ clockIn: openEntry.clockIn, clockOut: null })
      return res.status(200).json({ ...openEntry, warnings, alreadyClockedIn: true })
    }
    const periodBlock = await assertEditablePeriod(req.userId!, clockIn)
    if (periodBlock) {
      return res.status(403).json({ error: periodBlock })
    }
    const warnings = collectClockWarnings({ clockIn, clockOut: null })
    let entry
    try {
      entry = await prisma.timeEntry.create({
        data: {
          userId: req.userId!,
          companyId: req.auth?.companyId ?? null,
          clockIn,
          isManualEntry: !!clockInTime
        },
        include: {
          breaks: true
        }
      })
    } catch (dbError: unknown) {
      // Two clock-in requests raced: the one-open-entry index rejected the second.
      // Answer like the idempotent path above instead of a 500.
      if ((dbError as { code?: string }).code === 'P2002') {
        const existing = await prisma.timeEntry.findFirst({
          where: { userId: req.userId!, clockOut: null },
          include: { breaks: true }
        })
        if (existing) {
          const existingWarnings = collectClockWarnings({ clockIn: existing.clockIn, clockOut: null })
          return res.status(200).json({ ...existing, warnings: existingWarnings, alreadyClockedIn: true })
        }
      }
      throw dbError
    }
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'TimeEntry',
      entityId: entry.id,
      action: 'time_entry.clock_in',
      newValues: { clockIn: entry.clockIn },
      req,
    })
    res.status(201).json({ ...entry, warnings })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Clock in error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Clock out
router.post('/clock-out', authenticate, async (req: AuthRequest, res) => {
  try {
    const { clockOutTime, breakMinutes: providedBreakMinutes } = clockOutSchema.parse(req.body)
    let clockOut = clockOutTime ? new Date(clockOutTime) : new Date()
    
    // Get user's rounding interval
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { timeRoundingInterval: true, timezone: true }
    })
    
    // Apply time rounding (round UP for clock-out)
    const roundingInterval = user?.timeRoundingInterval || 5
    clockOut = applyClockOutRounding(clockOut, roundingInterval, user?.timezone)
    
    // Find open entry
    const openEntry = await prisma.timeEntry.findFirst({
      where: {
        userId: req.userId!,
        clockOut: null
      },
      include: {
        breaks: true
      }
    })
    
    if (!openEntry) {
      // Idempotent: already clocked out — return last closed entry (200) or null
      const lastClosed = await prisma.timeEntry.findFirst({
        where: {
          userId: req.userId!,
          clockOut: { not: null }
        },
        orderBy: { clockOut: 'desc' },
        include: { breaks: true }
      })
      return res.status(200).json(lastClosed ?? null)
    }
    if (clockOut <= openEntry.clockIn) {
      return res.status(400).json({ error: 'Clock out time must be after clock in time' })
    }

    // Calculate total break minutes
    // If breakMinutes provided, use it; otherwise calculate from existing breaks
    let breakMinutes = providedBreakMinutes
    if (breakMinutes === undefined) {
      breakMinutes = sumBreakMinutes(openEntry.breaks)
    }

    const warnings = collectClockWarnings({
      clockIn: openEntry.clockIn,
      clockOut,
    })

    // Update entry
    const entry = await prisma.timeEntry.update({
      where: { id: openEntry.id },
      data: {
        clockOut,
        totalBreakMinutes: breakMinutes
      },
      include: {
        breaks: true
      }
    })
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'TimeEntry',
      entityId: entry.id,
      action: 'time_entry.clock_out',
      previousValues: { clockOut: null, totalBreakMinutes: openEntry.totalBreakMinutes },
      newValues: { clockOut: entry.clockOut, totalBreakMinutes: entry.totalBreakMinutes },
      req,
    })

    res.json({ ...entry, warnings })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: error.errors.map((e) => e.message).join('; ') || 'Invalid clock-out data',
      })
    }
    console.error('Clock out error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get current status
router.get('/status', authenticate, async (req: AuthRequest, res) => {
  try {
    const openEntry = await prisma.timeEntry.findFirst({
      where: {
        userId: req.userId!,
        clockOut: null
      },
      include: {
        breaks: true
      }
    })
    
    res.json({ isClockedIn: !!openEntry, entry: openEntry })
  } catch (error) {
    console.error('Get status error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Create manual time entry
router.post('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const { clockIn, clockOut, notes, isManualEntry } = createEntrySchema.parse(req.body)
    
    // Get user's rounding interval
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { timeRoundingInterval: true, timezone: true }
    })
    
    const roundingInterval = user?.timeRoundingInterval || 5
    let clockInDate = applyClockInRounding(new Date(clockIn), roundingInterval, user?.timezone)
    let clockOutDate = clockOut ? applyClockOutRounding(new Date(clockOut), roundingInterval, user?.timezone) : null
    
    if (clockOutDate && clockOutDate <= clockInDate) {
      return res.status(400).json({ error: 'Clock out time must be after clock in time' })
    }

    const periodBlock = await assertEditablePeriod(req.userId!, clockInDate)
    if (periodBlock) {
      return res.status(403).json({ error: periodBlock })
    }

    // Check for overlapping entries
    // Two time ranges [A_start, A_end] and [B_start, B_end] overlap if:
    // A_start < B_end AND B_start < A_end
    const newEntryStart = clockInDate
    const newEntryEnd = clockOutDate || new Date()

    // Get all entries that might overlap
    // For past entries, only check entries that could actually overlap in time
    // For future entries, check a wider window
    const windowDays = newEntryEnd < new Date() ? 1 : 2 // Smaller window for past entries
    const windowStart = new Date(newEntryStart.getTime() - windowDays * 24 * 60 * 60 * 1000)
    const windowEnd = new Date(newEntryEnd.getTime() + windowDays * 24 * 60 * 60 * 1000)
    
    const potentialOverlaps = await prisma.timeEntry.findMany({
      where: {
        userId: req.userId!,
        clockIn: {
          gte: windowStart,
          lte: windowEnd
        }
      }
    })

    // Check each entry for actual overlap
    const overlapping = potentialOverlaps.find(existing => {
      const existingStart = existing.clockIn
      // For open entries (no clock out), only consider them as overlapping if:
      // - They started before the new entry ends, AND
      // - The new entry is in the future (not in the past)
      // For closed entries, use their actual clock out time
      let existingEnd: Date
      if (existing.clockOut) {
        existingEnd = existing.clockOut
      } else {
        // Open entry - only overlaps if new entry is in the future
        // If new entry is in the past, an open entry can't overlap with it
        if (newEntryEnd <= new Date()) {
          // New entry is in the past, open entry can't overlap
          return false
        }
        // New entry is in the future, treat open entry as extending indefinitely
        existingEnd = new Date()
      }
      
      // Two ranges overlap if: start1 < end2 AND start2 < end1
      return existingStart < newEntryEnd && newEntryStart < existingEnd
    })
    
    if (overlapping) {
      const overlapStart = overlapping.clockIn.toISOString()
      const overlapEnd = overlapping.clockOut ? overlapping.clockOut.toISOString() : 'still open'
      return res.status(400).json({ 
        error: 'Time entry overlaps with existing entry',
        details: `Overlaps with entry from ${overlapStart} to ${overlapEnd}`
      })
    }
    
    // Normalize empty string notes to null
    const normalizedNotes = notes && notes.trim() ? notes.trim() : null
    
    const entry = await prisma.timeEntry.create({
      data: {
        userId: req.userId!,
        companyId: req.auth?.companyId ?? null,
        clockIn: clockInDate,
        clockOut: clockOutDate,
        notes: normalizedNotes,
        isManualEntry: isManualEntry ?? true
      },
      include: {
        breaks: true
      }
    })
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'TimeEntry',
      entityId: entry.id,
      action: 'time_entry.create',
      newValues: { clockIn: entry.clockIn, clockOut: entry.clockOut, notes: entry.notes, manual: true },
      req,
    })

    res.status(201).json(entry)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Create entry error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get time entries
router.get('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = req.query
    
    if (startDate && endDate) {
      const range = parseDateRange(startDate, endDate, await getUserTimezone(req.userId!))
      if ('error' in range) {
        return res.status(400).json({ error: range.error })
      }
      const { start, end } = range

      const entries = await prisma.timeEntry.findMany({
        where: {
          userId: req.userId!,
          clockIn: {
            gte: start,
            lte: end
          }
        },
        include: {
          breaks: true
        },
        orderBy: {
          clockIn: 'desc'
        }
      })

      return res.json(entries)
    }
    
    // If no dates provided, default to current pay period (in user timezone)
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { payPeriodType: true, payPeriodEndDay: true, timezone: true }
    })
    const payPeriod = getCurrentPayPeriodInTimezone(
      new Date(),
      user?.payPeriodType || 'monthly',
      user?.payPeriodEndDay ?? 10,
      user?.timezone ?? 'UTC'
    )
    
    const start = payPeriod.start
    const end = payPeriod.end
    
    const entries = await prisma.timeEntry.findMany({
      where: {
        userId: req.userId!,
        clockIn: {
          gte: start,
          lte: end
        }
      },
      include: {
        breaks: true
      },
      orderBy: {
        clockIn: 'desc'
      }
    })
    
    res.json(entries)
  } catch (error) {
    console.error('Get entries error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Export time entries as CSV
// IMPORTANT: This must be defined BEFORE /:id route, otherwise "export" will be treated as an ID
router.get('/export', authenticate, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = req.query
    const tz = await getUserTimezone(req.userId!)

    const where: Prisma.TimeEntryWhereInput = {
      userId: req.userId!
    }

    let range: { start: Date; end: Date } | null = null
    if (startDate && endDate) {
      const parsed = parseDateRange(startDate, endDate, tz)
      if ('error' in parsed) {
        return res.status(400).json({ error: parsed.error })
      }
      range = parsed
      where.clockIn = { gte: parsed.start, lte: parsed.end }
    }

    const entries = await prisma.timeEntry.findMany({
      where,
      include: {
        breaks: true
      },
      orderBy: {
        clockIn: 'asc'
      }
    })

    function formatBreakTime(minutes: number): string {
      const hours = Math.floor(minutes / 60)
      const mins = minutes % 60
      return `${hours}h ${mins.toString().padStart(2, '0')}m`
    }

    let csv = 'Date Range\n'
    if (range) {
      csv += isDateOnlyRange(startDate, endDate)
        ? `${formatInTimezone(range.start, tz, 'MMMM d, yyyy')} - ${formatInTimezone(range.end, tz, 'MMMM d, yyyy')}\n`
        : `${formatInTimezone(range.start, tz)} - ${formatInTimezone(range.end, tz)}\n`
    } else {
      csv += 'All Entries\n'
    }
    csv += '\n'
    csv += '"Client Name","Start Time","End Time","Break Time","Worked Hours","Rate/h","Amount","Note"\n'

    entries.forEach((entry) => {
      const clockInStr = entry.clockIn ? formatInTimezone(entry.clockIn, tz) : ''
      const clockOutStr = entry.clockOut ? formatInTimezone(entry.clockOut, tz) : 'Open'
      const totalBreakMinutes = getEffectiveBreakMinutes(entry)
      const breakTimeStr = totalBreakMinutes > 0 ? formatBreakTime(totalBreakMinutes) : '0h 00m'
      let workedHours = '0:00'
      if (entry.clockIn && entry.clockOut) {
        const diffMs = entry.clockOut.getTime() - entry.clockIn.getTime()
        const diffMinutes = Math.floor((diffMs - (totalBreakMinutes * 60 * 1000)) / (1000 * 60))
        const hours = Math.floor(diffMinutes / 60)
        const minutes = diffMinutes % 60
        workedHours = `${hours}:${minutes.toString().padStart(2, '0')}`
      }
      const notes = (entry.notes || '').replace(/"/g, '""')
      csv += `"","${clockInStr}","${clockOutStr}","${breakTimeStr}","${workedHours}","","","${notes}"\n`
    })
    
    // Set headers for CSV download
    const filename = startDate && endDate
      ? `time-entries-${startDate}-${endDate}.csv`
      : `time-entries-${new Date().toISOString().split('T')[0]}.csv`
    
    res.setHeader('Content-Type', 'text/csv')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(csv)
  } catch (error) {
    console.error('Export error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Delete all time entries for the user
// IMPORTANT: This must be defined BEFORE /:id route, otherwise "all" will be treated as an ID
router.delete('/all', authenticate, async (req: AuthRequest, res) => {
  try {
    // Entries in submitted/approved/locked periods are kept, not deleted
    const frozen = await getFrozenPeriods(req.userId!)
    const where = { userId: req.userId!, ...excludeFrozenPeriods(frozen) }
    const total = await prisma.timeEntry.count({ where: { userId: req.userId! } })

    // Breaks are cascade deleted
    const result = await prisma.timeEntry.deleteMany({ where })
    const skippedLocked = total - result.count

    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'TimeEntry',
      action: 'time_entry.delete_all',
      previousValues: { count: total },
      newValues: { deletedCount: result.count, skippedLocked },
      req,
    })

    const lockedNote = skippedLocked > 0
      ? ` ${skippedLocked} entr${skippedLocked === 1 ? 'y' : 'ies'} in submitted, approved or locked pay periods were kept.`
      : ''
    res.json({
      message: (result.count === 0
        ? 'No time entries found to delete.'
        : `Deleted ${result.count} time entries.`) + lockedNote,
      deletedCount: result.count,
      skippedLocked,
    })
  } catch (error) {
    console.error('Delete all entries error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get single entry
router.get('/:id', authenticate, async (req: AuthRequest, res) => {
  try {
    const entry = await prisma.timeEntry.findFirst({
      where: {
        id: req.params.id,
        userId: req.userId!
      },
      include: {
        breaks: true
      }
    })
    
    if (!entry) {
      return res.status(404).json({ error: 'Time entry not found' })
    }
    
    res.json(entry)
  } catch (error) {
    console.error('Get entry error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Update time entry
router.put('/:id', authenticate, async (req: AuthRequest, res) => {
  try {
    const data = updateEntrySchema.parse(req.body)
    const updateData: any = {}
    
    if (data.clockIn) updateData.clockIn = new Date(data.clockIn)
    if (data.clockOut !== undefined) updateData.clockOut = data.clockOut ? new Date(data.clockOut) : null
    // Normalize empty string notes to null
    if (data.notes !== undefined) {
      updateData.notes = data.notes && data.notes.trim() ? data.notes.trim() : null
    }
    if (data.totalBreakMinutes !== undefined) updateData.totalBreakMinutes = data.totalBreakMinutes
    
    // Check if entry exists and belongs to user
    const existing = await prisma.timeEntry.findFirst({
      where: {
        id: req.params.id,
        userId: req.userId!
      }
    })
    
    if (!existing) {
      return res.status(404).json({ error: 'Time entry not found' })
    }
    // Block if the entry sits in a frozen period now, or would be moved into one
    const periodBlock = await assertEditablePeriods(
      req.userId!,
      updateData.clockIn ? [existing.clockIn, updateData.clockIn] : [existing.clockIn]
    )
    if (periodBlock) {
      return res.status(403).json({ error: periodBlock })
    }
    if (updateData.clockOut === null) {
      const otherOpen = await prisma.timeEntry.findFirst({
        where: {
          userId: req.userId!,
          clockOut: null,
          id: { not: req.params.id }
        }
      })
      if (otherOpen) {
        return res.status(409).json({
          error: 'You already have an open time entry. Close it or use that entry before opening another.'
        })
      }
    }
    const clockIn = updateData.clockIn || existing.clockIn
    const clockOut = updateData.clockOut !== undefined ? updateData.clockOut : existing.clockOut
    if (clockOut && clockOut <= clockIn) {
      return res.status(400).json({ error: 'Clock out time must be after clock in time' })
    }
    try {
        const entry = await prisma.timeEntry.update({
        where: { id: req.params.id },
        data: updateData,
        include: {
          breaks: true
        }
      })
      await writeAudit({
        actor: req.auth,
        targetUserId: req.userId,
        entityType: 'TimeEntry',
        entityId: entry.id,
        action: 'time_entry.update',
        previousValues: {
          clockIn: existing.clockIn,
          clockOut: existing.clockOut,
          notes: existing.notes,
          totalBreakMinutes: existing.totalBreakMinutes,
        },
        newValues: updateData,
        req,
      })
      res.json(entry)
    } catch (dbError: unknown) {
      const prismaError = dbError as { code?: string }
      if (prismaError.code === 'P2002') {
        return res.status(409).json({
          error: 'You already have an open time entry. Close it or use that entry before opening another.'
        })
      }
      throw dbError
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Update entry error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Delete time entry
router.delete('/:id', authenticate, async (req: AuthRequest, res) => {
  try {
    const entry = await prisma.timeEntry.findFirst({
      where: {
        id: req.params.id,
        userId: req.userId!
      }
    })
    
    if (!entry) {
      return res.status(404).json({ error: 'Time entry not found' })
    }
    const periodBlock = await assertEditablePeriod(req.userId!, entry.clockIn)
    if (periodBlock) {
      return res.status(403).json({ error: periodBlock })
    }

    await prisma.timeEntry.delete({
      where: { id: req.params.id }
    })
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'TimeEntry',
      entityId: entry.id,
      action: 'time_entry.delete',
      previousValues: {
        clockIn: entry.clockIn,
        clockOut: entry.clockOut,
        notes: entry.notes,
        totalBreakMinutes: entry.totalBreakMinutes,
      },
      req,
    })

    res.json({ message: 'Time entry deleted' })
  } catch (error) {
    console.error('Delete entry error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Add break to time entry
router.post('/:id/breaks', authenticate, async (req: AuthRequest, res) => {
  try {
    const { breakType, startTime, endTime, duration, notes } = addBreakSchema.parse(req.body)
    
    // Check if entry exists and belongs to user
    const entry = await prisma.timeEntry.findFirst({
      where: {
        id: req.params.id,
        userId: req.userId!
      }
    })
    
    if (!entry) {
      return res.status(404).json({ error: 'Time entry not found' })
    }
    const periodBlock = await assertEditablePeriod(req.userId!, entry.clockIn)
    if (periodBlock) {
      return res.status(403).json({ error: periodBlock })
    }

    let start = new Date(startTime)
    let end = endTime ? new Date(endTime) : null

    // If a duration is provided but the start is outside the shift (common when the
    // client defaults to "now" while editing a past entry), place the break at clock-in.
    if (
      duration != null &&
      duration > 0 &&
      (start < entry.clockIn || (entry.clockOut && start > entry.clockOut))
    ) {
      start = new Date(entry.clockIn)
      end = new Date(start.getTime() + duration * 60 * 1000)
      if (entry.clockOut && end > entry.clockOut) {
        return res.status(400).json({
          error: `Break of ${duration} minutes exceeds this shift. Shorten the break or adjust the entry times.`,
        })
      }
    }

    const breakError = validateBreakWithinShift(start, end, entry.clockIn, entry.clockOut)
    if (breakError) {
      return res.status(400).json({ error: breakError })
    }
    
    // Calculate duration if not provided
    let breakDuration = duration
    if ((breakDuration == null || breakDuration === 0) && end) {
      breakDuration = Math.round((end.getTime() - start.getTime()) / 60000)
    }
    
    // Normalize empty string notes to null
    const normalizedNotes = notes && notes.trim() ? notes.trim() : null
    
    const breakEntry = await prisma.$transaction(async (tx) => {
      const created = await tx.break.create({
        data: {
          timeEntryId: req.params.id,
          breakType,
          startTime: start,
          endTime: end,
          duration: breakDuration || 0,
          notes: normalizedNotes
        }
      })
      await syncEntryBreakTotal(tx, req.params.id)
      return created
    })
    
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'Break',
      entityId: breakEntry.id,
      action: 'break.create',
      newValues: {
        timeEntryId: breakEntry.timeEntryId,
        breakType: breakEntry.breakType,
        startTime: breakEntry.startTime,
        endTime: breakEntry.endTime,
        duration: breakEntry.duration,
      },
      req,
    })

    res.status(201).json(breakEntry)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: error.errors.map((e) => e.message).join('; ') || 'Invalid break data',
      })
    }
    console.error('Add break error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Update break
router.put('/breaks/:breakId', authenticate, async (req: AuthRequest, res) => {
  try {
    const data = updateBreakSchema.parse(req.body)
    const updateData: any = {}
    
    if (data.breakType) updateData.breakType = data.breakType
    if (data.startTime) updateData.startTime = new Date(data.startTime)
    if (data.endTime !== undefined) updateData.endTime = data.endTime ? new Date(data.endTime) : null
    if (data.duration !== undefined) updateData.duration = data.duration
    // Normalize empty string notes to null
    if (data.notes !== undefined) {
      updateData.notes = data.notes && data.notes.trim() ? data.notes.trim() : null
    }
    
    // Check if break exists and belongs to user's entry
    const breakEntry = await prisma.break.findFirst({
      where: { id: req.params.breakId },
      include: {
        timeEntry: true
      }
    })
    
    if (!breakEntry || breakEntry.timeEntry.userId !== req.userId) {
      return res.status(404).json({ error: 'Break not found' })
    }
    // A shift that is still open can always end its break (like clock-out);
    // finished shifts in a frozen period cannot be changed.
    if (breakEntry.timeEntry.clockOut) {
      const periodBlock = await assertEditablePeriod(req.userId!, breakEntry.timeEntry.clockIn)
      if (periodBlock) {
        return res.status(403).json({ error: periodBlock })
      }
    }

    // Recalculate duration if endTime changed
    if (updateData.endTime !== undefined && updateData.endTime) {
      const start = updateData.startTime || breakEntry.startTime
      updateData.duration = Math.round((updateData.endTime.getTime() - start.getTime()) / 60000)
    }
    
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.break.update({
        where: { id: req.params.breakId },
        data: updateData
      })
      await syncEntryBreakTotal(tx, breakEntry.timeEntryId)
      return saved
    })
    
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'Break',
      entityId: updated.id,
      action: 'break.update',
      previousValues: {
        breakType: breakEntry.breakType,
        startTime: breakEntry.startTime,
        endTime: breakEntry.endTime,
        duration: breakEntry.duration,
      },
      newValues: updateData,
      req,
    })

    res.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Update break error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Delete break
router.delete('/breaks/:breakId', authenticate, async (req: AuthRequest, res) => {
  try {
    const breakEntry = await prisma.break.findFirst({
      where: { id: req.params.breakId },
      include: {
        timeEntry: true
      }
    })
    
    if (!breakEntry || breakEntry.timeEntry.userId !== req.userId) {
      return res.status(404).json({ error: 'Break not found' })
    }
    const periodBlock = await assertEditablePeriod(req.userId!, breakEntry.timeEntry.clockIn)
    if (periodBlock) {
      return res.status(403).json({ error: periodBlock })
    }

    await prisma.$transaction(async (tx) => {
      await tx.break.delete({ where: { id: req.params.breakId } })
      await syncEntryBreakTotal(tx, breakEntry.timeEntryId)
    })
    
    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'Break',
      entityId: breakEntry.id,
      action: 'break.delete',
      previousValues: {
        timeEntryId: breakEntry.timeEntryId,
        breakType: breakEntry.breakType,
        startTime: breakEntry.startTime,
        endTime: breakEntry.endTime,
        duration: breakEntry.duration,
      },
      req,
    })

    res.json({ message: 'Break deleted' })
  } catch (error) {
    console.error('Delete break error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Delete multiple time entries by date range
// Using POST instead of DELETE because some HTTP clients don't support DELETE with body
router.post('/bulk-delete', authenticate, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = req.body
    const range = parseDateRange(startDate, endDate, await getUserTimezone(req.userId!))
    if ('error' in range) {
      return res.status(400).json({ error: range.error })
    }
    const { start, end } = range

    const inRange = { userId: req.userId!, clockIn: { gte: start, lte: end } }
    const frozen = await getFrozenPeriods(req.userId!)
    const total = await prisma.timeEntry.count({ where: inRange })
    const result = await prisma.timeEntry.deleteMany({
      where: { ...inRange, ...excludeFrozenPeriods(frozen) }
    })
    const skippedLocked = total - result.count

    await writeAudit({
      actor: req.auth,
      targetUserId: req.userId,
      entityType: 'TimeEntry',
      action: 'time_entry.delete_bulk',
      previousValues: { start, end, count: total },
      newValues: { deletedCount: result.count, skippedLocked },
      req,
    })

    const lockedNote = skippedLocked > 0
      ? ` ${skippedLocked} entr${skippedLocked === 1 ? 'y' : 'ies'} in submitted, approved or locked pay periods were kept.`
      : ''
    res.json({
      message: `Deleted ${result.count} time entries.` + lockedNote,
      deletedCount: result.count,
      skippedLocked,
    })
  } catch (error) {
    console.error('Bulk delete error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router


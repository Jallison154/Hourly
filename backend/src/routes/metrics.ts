import express from 'express'
import { authenticate, AuthRequest } from '../middleware/auth'
import prisma from '../utils/prisma'
import { getCurrentPayPeriodInTimezone, getWeeksInPayPeriodTz } from '../utils/payPeriod'
import { toLocalDayKey, getWeekStartSundayUtc } from '../utils/timezone'
import { getEffectiveBreakMinutes } from '../utils/breakMinutes'
import { summarizePayPeriod } from '../utils/payCalculator'

const router = express.Router()

// Get dashboard metrics
router.get('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { 
        id: true,
        hourlyRate: true,
        overtimeRate: true,
        overtimeThresholdHours: true,
        paycheckAdjustment: true,
        workweekStartDay: true,
        payPeriodType: true,
        payPeriodEndDay: true,
        state: true,
        stateTaxRate: true,
        filingStatus: true,
        timezone: true
      }
    })
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    const tz = user.timezone ?? 'UTC'
    const payPeriod = getCurrentPayPeriodInTimezone(
      new Date(),
      user.payPeriodType || 'monthly',
      user.payPeriodEndDay ?? 10,
      tz
    )
    const weeks = getWeeksInPayPeriodTz(payPeriod, tz)
    const rangeStart = weeks.length > 0 ? weeks[0].start : payPeriod.start

    // In-period entries (for totals / patterns)
    const entries = await prisma.timeEntry.findMany({
      where: {
        userId: req.userId!,
        clockIn: { gte: payPeriod.start, lte: payPeriod.end }
      },
      include: { breaks: true }
    })
    // Span includes the start of the first week so prior-week hours count toward OT
    const spanEntries = await prisma.timeEntry.findMany({
      where: {
        userId: req.userId!,
        clockIn: { gte: rangeStart, lte: payPeriod.end },
        clockOut: { not: null }
      },
      include: { breaks: true }
    })
    const allEntries = await prisma.timeEntry.findMany({
      where: {
        userId: req.userId!,
        clockOut: { not: null }
      },
      include: { breaks: true }
    })

    const workedHoursFor = (entry: {
      clockIn: Date
      clockOut: Date | null
      breaks?: Array<{ duration?: number | null; endTime?: Date | null; startTime?: Date }>
      totalBreakMinutes: number
    }) => {
      if (!entry.clockOut) return 0
      const span = (entry.clockOut.getTime() - entry.clockIn.getTime()) / (1000 * 60 * 60)
      return Math.max(0, span - getEffectiveBreakMinutes(entry) / 60)
    }
    
    // Calculate totals for current period
    let totalHours = 0
    let completedEntries = 0
    const dailyHours: { [key: string]: number } = {}
    
    entries.forEach(entry => {
      if (entry.clockOut) {
        const workedHours = workedHoursFor(entry)
        
        totalHours += workedHours
        completedEntries++
        
        // Group by local date in user timezone (YYYY-MM-DD)
        const dateKey = toLocalDayKey(entry.clockIn, tz)
        dailyHours[dateKey] = (dailyHours[dateKey] || 0) + workedHours
      }
    })
    
    // Calculate weekly and yearly hours from all entries
    const weeklyHours: { [key: string]: number } = {}
    const yearlyHours: { [key: string]: number } = {}
    
    allEntries.forEach(entry => {
      if (entry.clockOut) {
        const workedHours = workedHoursFor(entry)
        
        // Group by week and month in user timezone
        const dayKey = toLocalDayKey(entry.clockIn, tz)
        const [y, m] = dayKey.split('-')
        const sundayUtc = getWeekStartSundayUtc(entry.clockIn, tz)
        const weekKey = toLocalDayKey(sundayUtc, tz)
        weeklyHours[weekKey] = (weeklyHours[weekKey] || 0) + workedHours
        const monthKey = `${y}-${m}`
        yearlyHours[monthKey] = (yearlyHours[monthKey] || 0) + workedHours
      }
    })
    
    // Same pay path as timesheet / paycheck estimate (includes boundary-week OT)
    const filingStatus = (user.filingStatus === 'married' ? 'married' : 'single') as 'single' | 'married'
    const paySummary = summarizePayPeriod({
      entries: spanEntries.map((entry) => ({
        id: entry.id,
        clockIn: entry.clockIn,
        clockOut: entry.clockOut,
        workedHours: workedHoursFor(entry),
      })),
      weeks,
      periodStart: payPeriod.start,
      periodEnd: payPeriod.end,
      hourlyRate: user.hourlyRate || 0,
      overtimeRate: user.overtimeRate || 1.5,
      overtimeThresholdHours: user.overtimeThresholdHours || 40,
      payPeriodType: user.payPeriodType || 'monthly',
      state: user.state,
      stateTaxRate: user.stateTaxRate,
      filingStatus,
      timezone: tz,
      adjustment: user.paycheckAdjustment || 0,
    })
    const payCalculation = paySummary.period
    
    // Get average hours per day
    const daysWorked = Object.keys(dailyHours).length
    const avgHoursPerDay = daysWorked > 0 ? totalHours / daysWorked : 0
    
    // Get clock in/out patterns
    const clockInTimes = entries.map(e => {
      const hour = e.clockIn.getHours()
      const minute = e.clockIn.getMinutes()
      return hour * 60 + minute // minutes since midnight
    })
    
    const clockOutTimes = entries
      .filter(e => e.clockOut)
      .map(e => {
        const hour = e.clockOut!.getHours()
        const minute = e.clockOut!.getMinutes()
        return hour * 60 + minute
      })
    
    const avgClockIn = clockInTimes.length > 0
      ? clockInTimes.reduce((a, b) => a + b, 0) / clockInTimes.length
      : 0
    
    const avgClockOut = clockOutTimes.length > 0
      ? clockOutTimes.reduce((a, b) => a + b, 0) / clockOutTimes.length
      : 0
    
    // Get entries from last 30 days for trends
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    
    const recentEntries = await prisma.timeEntry.findMany({
      where: {
        userId: req.userId!,
        clockIn: { gte: thirtyDaysAgo },
        clockOut: { not: null }
      },
      include: { breaks: true }
    })
    const recentHours = recentEntries.reduce((total, entry) => {
      if (!entry.clockOut) return total
      return total + workedHoursFor(entry)
    }, 0)
    
    res.json({
      payPeriod,
      currentPeriod: {
        totalHours,
        completedEntries,
        avgHoursPerDay,
        daysWorked,
        ...payCalculation
      },
      patterns: {
        avgClockIn: avgClockIn > 0 ? {
          hour: Math.floor(avgClockIn / 60),
          minute: Math.round(avgClockIn % 60)
        } : null,
        avgClockOut: avgClockOut > 0 ? {
          hour: Math.floor(avgClockOut / 60),
          minute: Math.round(avgClockOut % 60)
        } : null
      },
      dailyHours,
      weeklyHours,
      yearlyHours,
      recentActivity: {
        last30DaysHours: recentHours,
        last30DaysEntries: recentEntries.length
      }
    })
  } catch (error) {
    console.error('Get metrics error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

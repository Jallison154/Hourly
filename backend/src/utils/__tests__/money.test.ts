import { describe, it, expect } from 'vitest'
import { toCents, fromCents, mulHoursRate, roundMoney } from '../money'
import { calculatePay, splitEntriesInWeek, splitOvertimeHours, summarizePayPeriod } from '../payCalculator'

describe('money', () => {
  it('rounds to cents without float drift', () => {
    expect(toCents(19.99)).toBe(1999)
    expect(fromCents(1999)).toBe(19.99)
    expect(roundMoney(0.1 + 0.2)).toBe(0.3)
  })

  it('multiplies hours × rate accurately', () => {
    expect(mulHoursRate(40, 25)).toBe(1000)
    expect(mulHoursRate(1.5, 33.33)).toBe(50)
  })

  it('calculatePay: 40h at $20 is $800 regular', () => {
    const pay = calculatePay(40, 20, 0, 1.5, 'TX', 0, 'single', 40)
    expect(pay.regularHours).toBe(40)
    expect(pay.overtimeHours).toBe(0)
    expect(pay.regularPay).toBe(800)
    expect(pay.grossPay).toBe(800)
  })

  it('calculatePay: 45h at $20 with 1.5x OT', () => {
    const pay = calculatePay(45, 20, 0, 1.5, 'TX', 0, 'single', 40)
    expect(pay.regularHours).toBe(40)
    expect(pay.overtimeHours).toBe(5)
    expect(pay.regularPay).toBe(800)
    expect(pay.overtimePay).toBe(150)
    expect(pay.grossPay).toBe(950)
  })

  it('respects custom overtime threshold', () => {
    const pay = calculatePay(45, 20, 0, 1.5, 'TX', 0, 'single', 50)
    expect(pay.regularHours).toBe(45)
    expect(pay.overtimeHours).toBe(0)
  })

  it('summarizePayPeriod applies weekly OT within one week', () => {
    // Sun Jul 12 2026 00:00 Denver (06:00 UTC) → next Sunday
    const weekStart = new Date('2026-07-12T06:00:00.000Z')
    const weekEnd = new Date('2026-07-19T06:00:00.000Z')
    const clockIn = new Date('2026-07-13T15:00:00.000Z')
    const clockOut = new Date(clockIn.getTime() + 45 * 60 * 60 * 1000)
    const { period } = summarizePayPeriod({
      entries: [{ id: 'long', clockIn, clockOut, workedHours: 45 }],
      weeks: [{ start: weekStart, endExclusive: weekEnd, weekNumber: 1 }],
      periodStart: weekStart,
      periodEnd: new Date(weekEnd.getTime() - 1),
      hourlyRate: 20,
      overtimeRate: 1.5,
      overtimeThresholdHours: 40,
      payPeriodType: 'weekly',
      state: 'TX',
      stateTaxRate: 0,
    })
    expect(period.regularHours + period.overtimeHours).toBeCloseTo(45, 5)
    expect(period.overtimeHours).toBeCloseTo(5, 5)
    expect(period.grossPay).toBeCloseTo(950, 2)
  })

  it('summarizePayPeriod picks the tax year from the period end in the user timezone', () => {
    // Week ending Dec 31 2025 23:59:59.999 in Denver is Jan 1 2026 06:59 UTC
    const weekStart = new Date('2025-12-25T07:00:00.000Z')
    const weekEnd = new Date('2026-01-01T07:00:00.000Z')
    const base = {
      entries: [],
      weeks: [{ start: weekStart, endExclusive: weekEnd, weekNumber: 1 }],
      periodStart: weekStart,
      periodEnd: new Date(weekEnd.getTime() - 1),
      hourlyRate: 20,
      payPeriodType: 'weekly',
      state: 'TX',
      stateTaxRate: 0,
    }
    expect(summarizePayPeriod({ ...base, timezone: 'America/Denver' }).period.taxYear).toBe(2025)
    expect(summarizePayPeriod({ ...base, timezone: 'UTC' }).period.taxYear).toBe(2026)
  })

  it('annualizes a monthly check 12 times, so a $800 month has no federal tax', () => {
    const pay = calculatePay(40, 20, 0, 1.5, 'TX', 0, 'single', 40, 'monthly')
    expect(pay.regularHours).toBe(40)
    expect(pay.grossPay).toBe(800)
    expect(pay.federalTax).toBe(0)
    expect(pay.fica).toBe(61.2)
  })

  it('does not treat a normal month of hours as one overtime week', () => {
    const pay = calculatePay(80, 20, 0, 1.5, 'TX', 0, 'single', 40, 'monthly')
    expect(pay.regularHours).toBe(80)
    expect(pay.overtimeHours).toBe(0)
    expect(pay.grossPay).toBe(1600)
  })

  it('uses earlier hours in the same week before paying overtime', () => {
    expect(splitOvertimeHours(20, 30, 40)).toEqual({ regularHours: 10, overtimeHours: 10 })
  })

  it('summarizePayPeriod pays boundary overtime once and splits one tax bill across weeks', () => {
    const weekStart = new Date('2026-09-06T00:00:00.000Z')
    const nextWeek = new Date('2026-09-13T00:00:00.000Z')
    const periodStart = new Date('2026-09-11T00:00:00.000Z')
    const periodEnd = new Date('2026-09-19T23:59:59.000Z')
    const summary = summarizePayPeriod({
      entries: [
        {
          id: 'prior',
          clockIn: new Date('2026-09-07T12:00:00.000Z'),
          clockOut: new Date('2026-09-08T18:00:00.000Z'),
          workedHours: 30,
        },
        {
          id: 'current',
          clockIn: new Date('2026-09-11T12:00:00.000Z'),
          clockOut: new Date('2026-09-12T08:00:00.000Z'),
          workedHours: 20,
        },
      ],
      weeks: [
        { start: weekStart, endExclusive: nextWeek, weekNumber: 1 },
        { start: nextWeek, endExclusive: new Date('2026-09-20T00:00:00.000Z'), weekNumber: 2 },
      ],
      periodStart,
      periodEnd,
      hourlyRate: 20,
      overtimeRate: 1.5,
      overtimeThresholdHours: 40,
      payPeriodType: 'monthly',
      state: 'TX',
      stateTaxRate: 0,
      filingStatus: 'single',
      adjustment: 10,
    })

    expect(summary.weeks[0].priorWeekHours).toBe(30)
    expect(summary.weeks[0].regularHours).toBe(10)
    expect(summary.weeks[0].overtimeHours).toBe(10)
    expect(summary.weeks[0].regularPay).toBe(200)
    expect(summary.weeks[0].overtimePay).toBe(300)
    expect(summary.period.grossPay).toBe(510)
    expect(summary.period.federalTax).toBe(0)

    const weekGross = summary.weeks.reduce((sum, week) => sum + week.grossPay, 0)
    const weekFederal = summary.weeks.reduce((sum, week) => sum + week.federalTax, 0)
    const weekNet = summary.weeks.reduce((sum, week) => sum + week.netPay, 0)
    expect(roundMoney(weekGross)).toBe(summary.period.grossPay)
    expect(roundMoney(weekFederal)).toBe(summary.period.federalTax)
    expect(roundMoney(weekNet)).toBe(summary.period.netPay)
  })

  it('metrics and timesheet agree: prior-week hours push in-period hours into OT', () => {
    // Period starts mid-week. 18.25h before the period in the same week + 40h in-period
    // → 21.75 regular / 18.25 OT for paid hours (matches the Sep 11 boundary gap).
    const weekStart = new Date('2026-09-06T06:00:00.000Z')
    const nextWeek = new Date('2026-09-13T06:00:00.000Z')
    const periodStart = new Date('2026-09-11T06:00:00.000Z')
    const periodEnd = new Date('2026-10-10T05:59:59.999Z')

    const priorHours = 18.25
    const inPeriodHours = 40
    const rate = 34

    const summary = summarizePayPeriod({
      entries: [
        {
          id: 'prior',
          clockIn: new Date('2026-09-08T15:00:00.000Z'),
          clockOut: new Date('2026-09-09T09:15:00.000Z'),
          workedHours: priorHours,
        },
        {
          id: 'boundary',
          clockIn: new Date('2026-09-11T15:00:00.000Z'),
          clockOut: new Date('2026-09-13T07:00:00.000Z'),
          workedHours: inPeriodHours,
        },
      ],
      weeks: [{ start: weekStart, endExclusive: nextWeek, weekNumber: 1 }],
      periodStart,
      periodEnd,
      hourlyRate: rate,
      overtimeRate: 1.5,
      overtimeThresholdHours: 40,
      payPeriodType: 'monthly',
      state: 'MT',
      filingStatus: 'single',
    })

    // Old metrics path ignored prior-week hours: same week, in-period entry only
    const { period: periodOnly } = summarizePayPeriod({
      entries: [
        {
          id: 'boundary',
          clockIn: new Date('2026-09-11T15:00:00.000Z'),
          clockOut: new Date('2026-09-13T07:00:00.000Z'),
          workedHours: inPeriodHours,
        },
      ],
      weeks: [{ start: weekStart, endExclusive: nextWeek, weekNumber: 1 }],
      periodStart,
      periodEnd,
      hourlyRate: rate,
      overtimeRate: 1.5,
      overtimeThresholdHours: 40,
      payPeriodType: 'monthly',
      state: 'MT',
      filingStatus: 'single',
    })

    expect(summary.weeks[0].priorWeekHours).toBe(priorHours)
    expect(summary.period.regularHours).toBeCloseTo(21.75, 5)
    expect(summary.period.overtimeHours).toBeCloseTo(18.25, 5)
    expect(summary.period.regularHours + summary.period.overtimeHours).toBeCloseTo(inPeriodHours, 5)

    expect(periodOnly.regularHours).toBeCloseTo(40, 5)
    expect(periodOnly.overtimeHours).toBeCloseTo(0, 5)
    expect(roundMoney(summary.period.overtimeHours - periodOnly.overtimeHours)).toBe(18.25)

    // Extra OT premium vs period-only: 18.25h × $17 (half of $34) = $310.25
    expect(roundMoney(summary.period.grossPay - periodOnly.grossPay)).toBe(310.25)

    const expectedGross = roundMoney(
      mulHoursRate(21.75, rate) + mulHoursRate(18.25, rate * 1.5)
    )
    expect(summary.period.grossPay).toBe(expectedGross)
    expect(summary.period.netPay).toBe(
      roundMoney(
        summary.period.grossPay -
          summary.period.federalTax -
          summary.period.stateTax -
          summary.period.fica
      )
    )
  })
})

describe('splitEntriesInWeek', () => {
  const at = (iso: string) => new Date(iso)

  it('prior-week hours fill the regular room first', () => {
    // 35h already worked before the period → only 5h of regular room left
    const slices = splitEntriesInWeek(
      [{ id: 'a', clockIn: at('2026-07-15T15:00:00Z'), workedHours: 8 }],
      35,
      40,
      20,
      1.5,
      mulHoursRate(5, 20) + mulHoursRate(3, 30)
    )
    expect(slices[0].regularHours).toBe(5)
    expect(slices[0].overtimeHours).toBe(3)
    expect(slices[0].pay).toBe(190)
  })

  it('sorts shifts by clock-in before splitting', () => {
    const slices = splitEntriesInWeek(
      [
        { id: 'late', clockIn: at('2026-07-17T15:00:00Z'), workedHours: 10 },
        { id: 'early', clockIn: at('2026-07-13T15:00:00Z'), workedHours: 35 },
      ],
      0,
      40,
      20,
      1.5,
      mulHoursRate(40, 20) + mulHoursRate(5, 30)
    )
    expect(slices.map((s) => s.id)).toEqual(['early', 'late'])
    expect(slices[0]).toMatchObject({ regularHours: 35, overtimeHours: 0 })
    expect(slices[1]).toMatchObject({ regularHours: 5, overtimeHours: 5 })
  })

  it('shift pays add up exactly to the week gross', () => {
    // Odd fractional hours and rate so per-shift rounding drifts
    const rate = 17.37
    const entries = [
      { id: '1', clockIn: at('2026-07-13T15:00:00Z'), workedHours: 7.3333 },
      { id: '2', clockIn: at('2026-07-14T15:00:00Z'), workedHours: 9.1667 },
      { id: '3', clockIn: at('2026-07-15T15:00:00Z'), workedHours: 11.4167 },
      { id: '4', clockIn: at('2026-07-16T15:00:00Z'), workedHours: 13.0833 },
    ]
    const { weeks } = summarizePayPeriod({
      entries: entries.map((e) => ({ ...e, clockOut: new Date(e.clockIn.getTime() + 3600_000) })),
      weeks: [{ start: at('2026-07-12T06:00:00Z'), endExclusive: at('2026-07-19T06:00:00Z'), weekNumber: 1 }],
      periodStart: at('2026-07-12T06:00:00Z'),
      periodEnd: at('2026-07-19T05:59:59Z'),
      hourlyRate: rate,
      overtimeThresholdHours: 40,
      payPeriodType: 'weekly',
      state: 'TX',
      stateTaxRate: 0,
    })
    const week = weeks[0]
    const shiftTotal = roundMoney(week.entries.reduce((sum, e) => sum + e.pay, 0))
    expect(shiftTotal).toBe(roundMoney(week.regularPay + week.overtimePay))
    const hours = week.entries.reduce((sum, e) => sum + e.regularHours + e.overtimeHours, 0)
    expect(hours).toBeCloseTo(41, 3)
    expect(week.entries.reduce((sum, e) => sum + e.overtimeHours, 0)).toBeCloseTo(1, 3)
  })
})

export interface WeeklySchedule {
  monday?: number
  tuesday?: number
  wednesday?: number
  thursday?: number
  friday?: number
  saturday?: number
  sunday?: number
}

export type UserRole = 'EMPLOYEE' | 'MANAGER' | 'ADMIN'

export interface User {
  id: string
  email: string
  name: string
  role?: UserRole
  isActive?: boolean
  companyId?: string | null
  managerId?: string | null
  mustResetPassword?: boolean
  /** Show the setup wizard before the app */
  needsSetup?: boolean
  hourlyRate: number
  overtimeRate?: number
  overtimeThresholdHours?: number
  workweekStartDay?: number // 0=Sunday … 6=Saturday
  timeRoundingInterval?: number
  profileImage?: string | null
  payPeriodType?: 'weekly' | 'monthly'
  payPeriodEndDay?: number
  paycheckAdjustment?: number
  state?: string | null
  stateTaxRate?: number | null
  filingStatus?: 'single' | 'married'
  weeklySchedule?: string | null // JSON string
  timezone?: string | null // IANA timezone e.g. America/Denver
}

export interface TimeEntry {
  id: string
  userId: string
  clockIn: string
  clockOut: string | null
  totalBreakMinutes: number
  notes: string | null
  isManualEntry: boolean
  createdAt: string
  updatedAt: string
  breaks: Break[]
}

export interface Break {
  id: string
  timeEntryId: string
  breakType: 'lunch' | 'rest' | 'other'
  startTime: string
  endTime: string | null
  duration: number | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface PayCalculation {
  regularHours: number
  overtimeHours: number
  regularPay: number
  overtimePay: number
  grossPay: number
  federalTax: number
  stateTax: number
  fica: number
  socialSecurity?: number
  medicare?: number
  netPay: number
  stateTaxRate?: number // The state tax rate used for calculations (for display)
  taxYear?: number
}

export interface PayPeriod {
  start: string
  end: string
}

export interface Week {
  start: string
  end: string
  weekNumber: number
}

export interface TimesheetData {
  payPeriod: PayPeriod
  user: {
    name: string
    hourlyRate: number
    overtimeRate?: number
  }
  weeks: Array<{
    weekNumber: number
    start: string
    end: string
    entries: Array<TimeEntry & {
      hours: number
      breakHours: number
      /** Server-computed split at the weekly OT threshold, in clock-in order */
      regularHours?: number
      overtimeHours?: number
      /** Earned pay for the shift; null while the shift is open */
      pay?: number | null
    }>
    totalHours: number
    previousPayPeriodHours?: number // Hours from previous pay period in this week (for accurate overtime calculation)
    pay: PayCalculation
  }>
  totals: PayCalculation & { totalHours: number }
  entries: Array<TimeEntry & { hours: number; breakHours: number }>
}

export interface Metrics {
  payPeriod: PayPeriod
  currentPeriod: {
    totalHours: number
    completedEntries: number
    avgHoursPerDay: number
    daysWorked: number
  } & PayCalculation
  patterns: {
    avgClockIn: { hour: number; minute: number } | null
    avgClockOut: { hour: number; minute: number } | null
  }
  dailyHours: { [key: string]: number }
  weeklyHours: { [key: string]: number }
  yearlyHours: { [key: string]: number }
  recentActivity: {
    last30DaysHours: number
    last30DaysEntries: number
  }
}



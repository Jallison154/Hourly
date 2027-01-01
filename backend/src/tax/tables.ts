/**
 * Year-keyed tax tables used for paycheck ESTIMATES (not payroll withholding).
 *
 * Sources:
 * - Federal brackets / standard deduction: IRS (Rev. Proc. 2023-34 for 2024; 2025 tables as amended
 *   by the One Big Beautiful Bill; Rev. Proc. 2025-32 for 2026; Rev. Proc. 2026-35 for 2027).
 * - Social Security wage base: SSA "Contribution and Benefit Base" (2027: 91 FR 67380, Oct 26 2026,
 *   doc. 2026-21796). Social Security and Medicare rates: IRS Tax Topic 751.
 * - Montana: MT Department of Revenue. Since tax year 2024 Montana taxable income starts from
 *   federal taxable income, so there is no separate Montana standard deduction — the federal
 *   one applies. 2026 and 2027 rates/thresholds from HB 337 (2025), which sets both years'
 *   thresholds directly; inflation indexing resumes with tax year 2028.
 *
 * To add a year: copy the latest entry, update the numbers, and the calculator picks it up.
 */

export type FilingStatus = 'single' | 'married'

export interface TaxBracket {
  min: number
  max: number
  rate: number
}

export interface TaxYearTable {
  federal: {
    standardDeduction: Record<FilingStatus, number>
    brackets: Record<FilingStatus, TaxBracket[]>
  }
  fica: {
    socialSecurityWageBase: number
    socialSecurityRate: number
    medicareRate: number
    additionalMedicareThreshold: number
    additionalMedicareRate: number
  }
  montana: {
    /** Montana taxable income at which the upper rate starts */
    threshold: Record<FilingStatus, number>
    lowerRate: number
    upperRate: number
  }
}

/** Build contiguous brackets from upper limits: [limit10, limit12, ...] with the last rate open-ended. */
function brackets(limits: number[], rates: number[]): TaxBracket[] {
  return rates.map((rate, i) => ({
    min: i === 0 ? 0 : limits[i - 1],
    max: i < limits.length ? limits[i] : Infinity,
    rate,
  }))
}

const FEDERAL_RATES = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]

const FICA_RATES = {
  socialSecurityRate: 0.062,
  medicareRate: 0.0145,
  additionalMedicareThreshold: 200000,
  additionalMedicareRate: 0.009,
}

export const TAX_TABLES: Record<number, TaxYearTable> = {
  2024: {
    federal: {
      standardDeduction: { single: 14600, married: 29200 },
      brackets: {
        single: brackets([11600, 47150, 100525, 191950, 243725, 609350], FEDERAL_RATES),
        married: brackets([23200, 94300, 201050, 383900, 487450, 731200], FEDERAL_RATES),
      },
    },
    fica: { socialSecurityWageBase: 168600, ...FICA_RATES },
    montana: { threshold: { single: 20500, married: 41000 }, lowerRate: 0.047, upperRate: 0.059 },
  },
  2025: {
    federal: {
      standardDeduction: { single: 15750, married: 31500 },
      brackets: {
        single: brackets([11925, 48475, 103350, 197300, 250525, 626350], FEDERAL_RATES),
        married: brackets([23850, 96950, 206700, 394600, 501050, 751600], FEDERAL_RATES),
      },
    },
    fica: { socialSecurityWageBase: 176100, ...FICA_RATES },
    montana: { threshold: { single: 21100, married: 42200 }, lowerRate: 0.047, upperRate: 0.059 },
  },
  2026: {
    federal: {
      standardDeduction: { single: 16100, married: 32200 },
      brackets: {
        single: brackets([12400, 50400, 105700, 201775, 256225, 640600], FEDERAL_RATES),
        married: brackets([24800, 100800, 211400, 403550, 512450, 768700], FEDERAL_RATES),
      },
    },
    fica: { socialSecurityWageBase: 184500, ...FICA_RATES },
    montana: { threshold: { single: 47500, married: 95000 }, lowerRate: 0.047, upperRate: 0.0565 },
  },
  2027: {
    federal: {
      standardDeduction: { single: 16600, married: 33200 },
      brackets: {
        single: brackets([12800, 52025, 109125, 208325, 264550, 661375], FEDERAL_RATES),
        married: brackets([25600, 104050, 218250, 416650, 529100, 793650], FEDERAL_RATES),
      },
    },
    fica: { socialSecurityWageBase: 192300, ...FICA_RATES },
    montana: { threshold: { single: 65000, married: 130000 }, lowerRate: 0.047, upperRate: 0.054 },
  },
}

export const TAX_YEARS = Object.keys(TAX_TABLES)
  .map(Number)
  .sort((a, b) => a - b)

export const LATEST_TAX_YEAR = TAX_YEARS[TAX_YEARS.length - 1]
export const EARLIEST_TAX_YEAR = TAX_YEARS[0]

/**
 * The table year to use for a given calendar year: that year if we have it, otherwise the
 * closest year we have (latest for future years, earliest for older ones).
 */
export function resolveTaxYear(year?: number | null): number {
  const wanted = year ?? new Date().getUTCFullYear()
  if (TAX_TABLES[wanted]) return wanted
  if (wanted > LATEST_TAX_YEAR) return LATEST_TAX_YEAR
  const earlier = TAX_YEARS.filter((y) => y <= wanted)
  return earlier.length > 0 ? earlier[earlier.length - 1] : EARLIEST_TAX_YEAR
}

export function getTaxTable(year?: number | null): { year: number; table: TaxYearTable } {
  const resolved = resolveTaxYear(year)
  return { year: resolved, table: TAX_TABLES[resolved] }
}

/** Flat fallback rates for states without progressive tables (approximate, estimate-only). */
export const OTHER_STATE_FLAT_RATES: Record<string, number> = {
  MT: 0.059, // display fallback only; MT uses progressive brackets
  CA: 0.013,
  TX: 0.0,
  FL: 0.0,
  NY: 0.04,
  WA: 0.0,
  NV: 0.0,
  TN: 0.0,
  SD: 0.0,
  WY: 0.0,
  NH: 0.0,
  AK: 0.0,
}

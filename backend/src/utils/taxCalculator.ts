import {
  getTaxTable,
  resolveTaxYear,
  OTHER_STATE_FLAT_RATES,
  type FilingStatus,
} from '../tax/tables'
import { roundMoney } from './money'

/** Tax year used when none is given (this calendar year, or the latest table we have). */
export const ACTIVE_TAX_YEAR = resolveTaxYear()

export const TAX_ESTIMATE_DISCLAIMER =
  'Paycheck tax amounts are estimates only and may not match payroll withholding due to W-4 selections, pretax benefits, retirement deductions, dependents, additional withholding, local taxes, and employer payroll rules.'

/**
 * Calculate federal income tax based on versioned brackets.
 * Applies standard deduction before calculating tax.
 */
export function calculateFederalTax(
  annualIncome: number,
  filingStatus: FilingStatus = 'single',
  taxYear?: number | null
): number {
  const { table } = getTaxTable(taxYear)
  const standardDeduction = table.federal.standardDeduction[filingStatus]
  const taxableIncome = Math.max(0, annualIncome - standardDeduction)
  if (taxableIncome <= 0) return 0

  let tax = 0
  let remainingIncome = taxableIncome
  for (const bracket of table.federal.brackets[filingStatus]) {
    if (remainingIncome <= 0) break
    const taxableInBracket = Math.min(remainingIncome, bracket.max - bracket.min)
    tax += taxableInBracket * bracket.rate
    remainingIncome -= taxableInBracket
  }
  return tax
}

function getDefaultStateTaxRate(state: string | null | undefined): number {
  if (!state) return OTHER_STATE_FLAT_RATES.MT
  return OTHER_STATE_FLAT_RATES[state.toUpperCase()] ?? OTHER_STATE_FLAT_RATES.MT
}

/**
 * Montana progressive state tax (not a flat rate).
 * Montana taxable income starts from federal taxable income, so the federal standard deduction applies.
 */
function calculateMontanaStateTax(
  annualIncome: number,
  filingStatus: FilingStatus = 'single',
  taxYear?: number | null
): number {
  const { table } = getTaxTable(taxYear)
  const taxableIncome = Math.max(0, annualIncome - table.federal.standardDeduction[filingStatus])
  if (taxableIncome <= 0) return 0

  const { lowerRate, upperRate } = table.montana
  const threshold = table.montana.threshold[filingStatus]
  if (taxableIncome <= threshold) {
    return taxableIncome * lowerRate
  }
  return threshold * lowerRate + (taxableIncome - threshold) * upperRate
}

export function calculateStateTax(
  annualIncome: number,
  state: string | null | undefined,
  customRate: number | null | undefined,
  filingStatus: FilingStatus = 'single',
  taxYear?: number | null
): number {
  if (customRate !== null && customRate !== undefined) {
    return annualIncome * customRate
  }
  if (state && state.toUpperCase() === 'MT') {
    return calculateMontanaStateTax(annualIncome, filingStatus, taxYear)
  }
  return annualIncome * getDefaultStateTaxRate(state)
}

export function calculateFICA(annualIncome: number, taxYear?: number | null): number {
  const {
    socialSecurityWageBase,
    socialSecurityRate,
    medicareRate,
    additionalMedicareThreshold,
    additionalMedicareRate,
  } = getTaxTable(taxYear).table.fica

  let fica = Math.min(annualIncome, socialSecurityWageBase) * socialSecurityRate
  fica += annualIncome * medicareRate
  if (annualIncome > additionalMedicareThreshold) {
    fica += (annualIncome - additionalMedicareThreshold) * additionalMedicareRate
  }
  return fica
}

/**
 * Taxes for one paycheck, estimated by annualizing and scaling back.
 * `taxYear` picks the table (defaults to the current year; falls back to the nearest table we have).
 * The returned `taxYear` is the table year actually used.
 */
export function calculateNetPay(
  grossPay: number,
  annualGrossPay: number,
  state?: string | null,
  stateTaxRate?: number | null,
  filingStatus: FilingStatus = 'single',
  taxYear?: number | null
): {
  federalTax: number
  stateTax: number
  fica: number
  netPay: number
  socialSecurity: number
  medicare: number
  stateTaxRate: number
  taxYear: number
} {
  const { year, table } = getTaxTable(taxYear)
  const annualFederalTax = calculateFederalTax(annualGrossPay, filingStatus, year)
  const annualStateTax = calculateStateTax(annualGrossPay, state, stateTaxRate, filingStatus, year)
  const annualFICA = calculateFICA(annualGrossPay, year)

  const annualSocialSecurity =
    Math.min(annualGrossPay, table.fica.socialSecurityWageBase) * table.fica.socialSecurityRate
  const annualMedicare = annualGrossPay * table.fica.medicareRate

  const scale = annualGrossPay > 0 ? grossPay / annualGrossPay : 0
  const federalTax = roundMoney(annualFederalTax * scale)
  const stateTax = roundMoney(annualStateTax * scale)
  const fica = roundMoney(annualFICA * scale)
  const socialSecurity = roundMoney(annualSocialSecurity * scale)
  const medicare = roundMoney(annualMedicare * scale)
  const netPay = roundMoney(grossPay - federalTax - stateTax - fica)

  return {
    federalTax,
    stateTax,
    fica,
    netPay,
    socialSecurity,
    medicare,
    stateTaxRate:
      stateTaxRate != null
        ? stateTaxRate
        : state && state.toUpperCase() === 'MT'
          ? 0
          : getDefaultStateTaxRate(state),
    taxYear: year,
  }
}

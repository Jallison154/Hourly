import { describe, it, expect } from 'vitest'
import {
  calculateFederalTax,
  calculateStateTax,
  calculateFICA,
  calculateNetPay,
  ACTIVE_TAX_YEAR,
} from '../taxCalculator'
import { resolveTaxYear, LATEST_TAX_YEAR, EARLIEST_TAX_YEAR } from '../../tax/tables'

describe('taxCalculator', () => {
  it('active tax year is a year we have tables for', () => {
    expect(ACTIVE_TAX_YEAR).toBeGreaterThanOrEqual(EARLIEST_TAX_YEAR)
    expect(ACTIVE_TAX_YEAR).toBeLessThanOrEqual(LATEST_TAX_YEAR)
  })

  it('resolves missing years to the nearest table', () => {
    expect(resolveTaxYear(2025)).toBe(2025)
    expect(resolveTaxYear(2099)).toBe(LATEST_TAX_YEAR)
    expect(resolveTaxYear(1999)).toBe(EARLIEST_TAX_YEAR)
  })

  it('federal tax: income under standard deduction is zero', () => {
    expect(calculateFederalTax(10000, 'single', 2024)).toBe(0)
    expect(calculateFederalTax(16000, 'single', 2026)).toBe(0) // 2026 std deduction is 16,100
  })

  it('federal tax 2024: known single bracket example', () => {
    // $50,000 - $14,600 = $35,400 taxable; 10% × 11,600 = 1,160; 12% × 23,800 = 2,856 → 4,016
    expect(calculateFederalTax(50000, 'single', 2024)).toBeCloseTo(4016, 0)
  })

  it('federal tax 2026: known single bracket example', () => {
    // $50,000 - $16,100 = $33,900 taxable; 10% × 12,400 = 1,240; 12% × 21,500 = 2,580 → 3,820
    expect(calculateFederalTax(50000, 'single', 2026)).toBeCloseTo(3820, 0)
  })

  it('federal tax 2025: married uses joint brackets and deduction', () => {
    // $100,000 - $31,500 = $68,500; 10% × 23,850 = 2,385; 12% × 44,650 = 5,358 → 7,743
    expect(calculateFederalTax(100000, 'married', 2025)).toBeCloseTo(7743, 0)
  })

  it('Montana uses progressive brackets on federal taxable income', () => {
    // 2026: $80,000 - $16,100 = $63,900; 4.7% × 47,500 = 2,232.50; 5.65% × 16,400 = 926.60 → 3,159.10
    expect(calculateStateTax(80000, 'MT', null, 'single', 2026)).toBeCloseTo(3159.1, 1)
    // 2024: $80,000 - $14,600 = $65,400; 4.7% × 20,500 = 963.50; 5.9% × 44,900 = 2,649.10 → 3,612.60
    expect(calculateStateTax(80000, 'MT', null, 'single', 2024)).toBeCloseTo(3612.6, 1)
    const flatCustom = calculateStateTax(80000, 'MT', 0.059, 'single', 2026)
    expect(calculateStateTax(80000, 'MT', null, 'single', 2026)).toBeLessThan(flatCustom)
  })

  it('Social Security stops at that year’s wage base', () => {
    // Above every wage base: SS is capped, Medicare is not
    expect(calculateFICA(300000, 2024)).toBeCloseTo(168600 * 0.062 + 300000 * 0.0145 + 100000 * 0.009, 2)
    expect(calculateFICA(300000, 2026)).toBeCloseTo(184500 * 0.062 + 300000 * 0.0145 + 100000 * 0.009, 2)
  })

  it('net pay reports the table year used and rounds money', () => {
    const net = calculateNetPay(1000, 24000, 'TX', 0, 'single', 2025)
    expect(net.taxYear).toBe(2025)
    expect(Number.isFinite(net.netPay)).toBe(true)
    expect(net.netPay).toBeLessThanOrEqual(1000)
    expect(calculateNetPay(1000, 24000, 'TX', 0, 'single', 2099).taxYear).toBe(LATEST_TAX_YEAR)
  })
})

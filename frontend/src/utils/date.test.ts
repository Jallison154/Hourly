import { describe, it, expect } from 'vitest'
import { formatHours } from './date'

describe('formatHours', () => {
  it('formats whole and fractional hours', () => {
    expect(formatHours(0)).toBe('0:00')
    expect(formatHours(8.5)).toBe('8:30')
    expect(formatHours(7.75)).toBe('7:45')
  })

  it('carries rounded minutes into the hour instead of showing :60', () => {
    expect(formatHours(19.995)).toBe('20:00')
    expect(formatHours(0.9999)).toBe('1:00')
  })
})

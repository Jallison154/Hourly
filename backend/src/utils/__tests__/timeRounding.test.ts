import { describe, it, expect } from 'vitest'
import { applyClockInRounding, applyClockOutRounding } from '../timeRounding'

describe('time rounding uses the user timezone', () => {
  // 03:52:30 UTC = 09:22:30 in Kolkata (+5:30) = 09:37:30 in Kathmandu (+5:45)
  const instant = new Date('2026-03-10T03:52:30.000Z')

  it('UTC: 15-minute interval rounds on the UTC clock', () => {
    expect(applyClockInRounding(instant, 15, 'UTC').toISOString()).toBe('2026-03-10T03:45:00.000Z')
    expect(applyClockOutRounding(instant, 15, 'UTC').toISOString()).toBe('2026-03-10T04:00:00.000Z')
  })

  it('India (+5:30): rounds to :15 marks on the local clock', () => {
    // Local 09:22:30 → in 09:15 (03:45Z), out 09:30 (04:00Z)
    expect(applyClockInRounding(instant, 15, 'Asia/Kolkata').toISOString()).toBe('2026-03-10T03:45:00.000Z')
    expect(applyClockOutRounding(instant, 15, 'Asia/Kolkata').toISOString()).toBe('2026-03-10T04:00:00.000Z')
  })

  it('Nepal (+5:45): local marks differ from UTC marks', () => {
    // Local 09:37:30 → in 09:30 (03:45Z), out 09:45 (04:00Z); 30-min: in 09:30, out 10:00 (04:15Z)
    expect(applyClockInRounding(instant, 30, 'Asia/Kathmandu').toISOString()).toBe('2026-03-10T03:45:00.000Z')
    expect(applyClockOutRounding(instant, 30, 'Asia/Kathmandu').toISOString()).toBe('2026-03-10T04:15:00.000Z')
    // The same instant on the UTC clock would round to 03:30Z / 04:00Z
    expect(applyClockInRounding(instant, 30, 'UTC').toISOString()).toBe('2026-03-10T03:30:00.000Z')
  })

  it('a time already on a mark keeps its minute and drops seconds', () => {
    const onMark = new Date('2026-03-10T15:05:40.000Z')
    expect(applyClockOutRounding(onMark, 5, 'America/Denver').toISOString()).toBe('2026-03-10T15:05:00.000Z')
    expect(applyClockInRounding(onMark, 5, 'America/Denver').toISOString()).toBe('2026-03-10T15:05:00.000Z')
  })

  it('interval 0 leaves the time untouched', () => {
    expect(applyClockInRounding(instant, 0, 'UTC')).toBe(instant)
  })
})

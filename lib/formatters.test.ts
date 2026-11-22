import { formatDuration, formatRecordingDate } from './formatters'

describe('formatDuration', () => {
  it('returns 0:00 for zero, negative-free invalid, and NaN input', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(NaN)).toBe('0:00')
  })

  it('pads seconds below ten', () => {
    expect(formatDuration(59)).toBe('0:59')
    expect(formatDuration(65)).toBe('1:05')
  })

  it('handles exact minutes and long sessions', () => {
    expect(formatDuration(60)).toBe('1:00')
    expect(formatDuration(3661)).toBe('61:01')
  })

  it('floors fractional seconds', () => {
    expect(formatDuration(89.9)).toBe('1:29')
  })
})

describe('formatRecordingDate', () => {
  it('formats a local date as day month year', () => {
    expect(formatRecordingDate('2026-01-05T00:00:00')).toBe('5 January 2026')
  })
})

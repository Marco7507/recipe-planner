import { describe, expect, it } from 'vitest'
import { formatDuration, formatMonth, formatRelativeDate } from './date'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(2026, 8, 15, 12).getTime()

describe('formatRelativeDate', () => {
  it.each([
    [NOW, "aujourd'hui"],
    [NOW - 2 * 60 * 60 * 1000, "aujourd'hui"],
    [NOW - DAY, 'hier'],
    [NOW - 3 * DAY, 'il y a 3 jours'],
    [NOW - 8 * DAY, 'la semaine dernière'],
    [NOW - 21 * DAY, 'il y a 3 semaines'],
    [NOW - 90 * DAY, 'il y a 3 mois'],
  ])('renders %i as "%s"', (at, expected) => {
    expect(formatRelativeDate(at, NOW)).toBe(expected)
  })

  it('falls back to a plain date beyond a year', () => {
    expect(formatRelativeDate(new Date(2024, 2, 3).getTime(), NOW)).toContain('2024')
  })

  it('treats a date in the future as today rather than as negative days', () => {
    expect(formatRelativeDate(NOW + DAY, NOW)).toBe("aujourd'hui")
  })
})

describe('formatDuration', () => {
  it.each([
    [25, '25 min'],
    [60, '1 h'],
    [90, '1 h 30'],
    [125, '2 h 05'],
  ])('renders %i minutes as "%s"', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected)
  })

  it('renders nothing when the duration is unknown', () => {
    expect(formatDuration(null)).toBe('')
    expect(formatDuration(0)).toBe('')
  })
})

describe('formatMonth', () => {
  it('renders a statistics month key', () => {
    expect(formatMonth('2026-09')).toContain('2026')
    expect(formatMonth('2026-09')).toContain('sept')
  })

  it('passes anything else straight through', () => {
    expect(formatMonth('oops')).toBe('oops')
  })
})

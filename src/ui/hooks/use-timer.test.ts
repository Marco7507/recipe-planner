import { describe, expect, it } from 'vitest'
import { formatCountdown, readStepDuration } from './use-timer'

describe('readStepDuration', () => {
  it.each([
    ['Laisser cuire 20 minutes à feu doux.', 20],
    ['Enfourner 35 min.', 35],
    ['Cuire 1 heure au four.', 60],
    ['Laisser reposer 2 h.', 120],
    ['Mélanger 30 minutes puis 10 minutes de repos', 30],
  ])('reads "%s" as %i minutes', (step, expected) => {
    expect(readStepDuration(step)).toBe(expected)
  })

  it('finds no timer where there is no duration', () => {
    expect(readStepDuration('Éplucher les pommes de terre.')).toBeNull()
    expect(readStepDuration('Préchauffer le four à 180 °C.')).toBeNull()
    expect(readStepDuration('Cuire 0 minute')).toBeNull()
  })
})

describe('formatCountdown', () => {
  it.each([
    [0, '0:00'],
    [9, '0:09'],
    [75, '1:15'],
    [600, '10:00'],
  ])('renders %i seconds as "%s"', (seconds, expected) => {
    expect(formatCountdown(seconds)).toBe(expected)
  })
})

import { describe, expect, it } from 'vitest'
import { scaleFactor, type Recipe } from './recipe'

const recipe = (servings: number): Recipe => ({
  id: 'r1',
  name: 'Gratin',
  servings,
  lines: [],
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
})

describe('scaleFactor', () => {
  it('is the ratio of wanted to reference servings', () => {
    expect(scaleFactor(recipe(4), 2)).toBe(0.5)
    expect(scaleFactor(recipe(4), 3)).toBe(0.75)
  })

  it('degrades to 1 rather than dividing by zero', () => {
    expect(scaleFactor(recipe(0), 6)).toBe(1)
  })
})

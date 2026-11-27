import { describe, expect, it } from 'vitest'
import type { CookLog } from '../model/cook-log'
import type { Recipe } from '../model/recipe'
import { Tag } from '../model/tag'
import {
  DEFAULT_EXCLUDE_SELECTED_WITHIN_DAYS,
  DEFAULT_MAX_PER_FAMILY,
  generateMealSelection,
  RelaxedConstraint,
  Weighting,
  type GenerateMealSelectionInput,
} from './generate-meal-selection'
import { mulberry32 } from './random'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_700_000_000_000

const recipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
  id,
  name: id,
  servings: 2,
  lines: [],
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
  ...over,
})

/** Twelve dishes, two per family tag, so diversity is genuinely testable. */
const CATALOGUE: readonly Recipe[] = [
  recipe('pasta-1', { tags: [Tag.FamilyPasta, Tag.DietVegetarian], durationMinutes: 20 }),
  recipe('pasta-2', { tags: [Tag.FamilyPasta, Tag.DietMeat], durationMinutes: 40 }),
  recipe('rice-1', { tags: [Tag.FamilyRice, Tag.DietVegan], durationMinutes: 25 }),
  recipe('rice-2', { tags: [Tag.FamilyRice, Tag.DietFish], durationMinutes: 50 }),
  recipe('soup-1', { tags: [Tag.FamilySoup, Tag.DietVegetarian], durationMinutes: 30 }),
  recipe('soup-2', { tags: [Tag.FamilySoup, Tag.DietVegan], durationMinutes: 60 }),
  recipe('oven-1', { tags: [Tag.FamilyOven, Tag.DietMeat], durationMinutes: 75 }),
  recipe('oven-2', { tags: [Tag.FamilyOven, Tag.DietVegetarian], durationMinutes: 90 }),
]

const generate = (over: Partial<GenerateMealSelectionInput> = {}) =>
  generateMealSelection({
    count: 4,
    candidates: CATALOGUE,
    cookLogs: [],
    recentSelections: [],
    filters: {},
    excludeSelectedWithinDays: DEFAULT_EXCLUDE_SELECTED_WITHIN_DAYS,
    maxPerFamily: DEFAULT_MAX_PER_FAMILY,
    weighting: Weighting.FairRotation,
    lockedRecipeIds: [],
    now: NOW,
    random: mulberry32(1),
    ...over,
  })

const ids = (recipes: readonly Recipe[]) => recipes.map((item) => item.id)

describe('generateMealSelection — determinism', () => {
  it('returns the same menu for the same seed', () => {
    expect(ids(generate().picked)).toEqual(ids(generate().picked))
  })

  it('returns a different menu for a different seed', () => {
    const a = ids(generate({ random: mulberry32(1) }).picked)
    const b = ids(generate({ random: mulberry32(99) }).picked)
    expect(a).not.toEqual(b)
  })

  it('never picks the same recipe twice', () => {
    const picked = ids(generate({ count: 8 }).picked)
    expect(new Set(picked).size).toBe(picked.length)
  })
})

describe('generateMealSelection — counts', () => {
  it('picks nothing for a count of zero', () => {
    expect(generate({ count: 0 })).toEqual({ picked: [], relaxedConstraints: [], shortfall: 0 })
  })

  it('picks nothing from an empty catalogue and reports the shortfall', () => {
    const result = generate({ candidates: [] })
    expect(result.picked).toEqual([])
    expect(result.shortfall).toBe(4)
  })

  it('reports the shortfall when the catalogue is too small', () => {
    const result = generate({ count: 12, maxPerFamily: 99 })
    expect(result.picked).toHaveLength(8)
    expect(result.shortfall).toBe(4)
  })
})

describe('generateMealSelection — filters', () => {
  it('keeps only recipes matching the tag filter', () => {
    const tags: readonly Tag[] = [Tag.DietVegetarian, Tag.DietVegan]
    const result = generate({ count: 3, filters: { tags } })
    expect(result.picked.every((item) => tags.some((tag) => item.tags.includes(tag)))).toBe(true)
    expect(result.relaxedConstraints).toEqual([])
  })

  it('keeps only recipes within the maximum duration', () => {
    const result = generate({ count: 3, filters: { maxDurationMinutes: 30 } })
    expect(result.picked.every((item) => (item.durationMinutes ?? 0) <= 30)).toBe(true)
  })

  it('lets a recipe with no stated duration through a duration filter', () => {
    const unknown = recipe('mystery', { tags: [Tag.FamilyPan] })
    const result = generate({
      count: 1,
      candidates: [unknown, recipe('slow', { durationMinutes: 300, tags: [Tag.FamilyOven] })],
      filters: { maxDurationMinutes: 30 },
    })
    expect(ids(result.picked)).toEqual(['mystery'])
  })

  it('excludes recipes selected within the exclusion window', () => {
    const result = generate({
      count: 4,
      recentSelections: [
        { recipeId: 'pasta-1', at: NOW - 2 * DAY },
        { recipeId: 'rice-1', at: NOW - 20 * DAY },
      ],
    })
    expect(ids(result.picked)).not.toContain('pasta-1')
    expect(ids(result.picked)).not.toContain('rice-1')
  })

  it('accepts a recipe selected before the window', () => {
    const result = generate({
      count: 8,
      maxPerFamily: 99,
      recentSelections: [{ recipeId: 'pasta-1', at: NOW - 22 * DAY }],
    })
    expect(ids(result.picked)).toContain('pasta-1')
  })
})

describe('generateMealSelection — diversity', () => {
  it('picks at most maxPerFamily dishes sharing a family tag', () => {
    const picked = generate({ count: 4 }).picked
    const families = picked.flatMap((item) => item.tags.filter((tag) => tag.startsWith('family:')))
    expect(new Set(families).size).toBe(families.length)
  })

  it('honours a higher maxPerFamily', () => {
    const picked = generate({ count: 6, maxPerFamily: 2 }).picked
    expect(picked).toHaveLength(6)
  })

  it('leaves recipes without a family tag unconstrained', () => {
    const plain = [recipe('a'), recipe('b'), recipe('c')]
    expect(generate({ count: 3, candidates: plain }).picked).toHaveLength(3)
  })
})

describe('generateMealSelection — locked recipes', () => {
  it('keeps locked recipes and draws the rest around them', () => {
    const result = generate({ count: 3, lockedRecipeIds: ['oven-2', 'soup-1'] })
    expect(ids(result.picked).slice(0, 2)).toEqual(['oven-2', 'soup-1'])
    expect(result.picked).toHaveLength(3)
  })

  it('never draws a locked recipe a second time', () => {
    const result = generate({ count: 8, maxPerFamily: 99, lockedRecipeIds: ['pasta-1'] })
    expect(ids(result.picked).filter((id) => id === 'pasta-1')).toHaveLength(1)
  })

  it('counts locked recipes against the family limit', () => {
    const result = generate({ count: 2, lockedRecipeIds: ['pasta-1'] })
    expect(ids(result.picked)).not.toContain('pasta-2')
  })

  it('ignores an unknown locked id', () => {
    expect(generate({ count: 2, lockedRecipeIds: ['ghost'] }).picked).toHaveLength(2)
  })

  it('never returns more than count, even with more locks than slots', () => {
    const result = generate({ count: 1, lockedRecipeIds: ['pasta-1', 'rice-1'] })
    expect(ids(result.picked)).toEqual(['pasta-1'])
  })
})

describe('generateMealSelection — relaxation order', () => {
  it('relaxes nothing when the constraints are satisfiable', () => {
    expect(generate({ count: 2 }).relaxedConstraints).toEqual([])
  })

  it('relaxes the exclusion window first', () => {
    const result = generate({
      count: 2,
      candidates: CATALOGUE.slice(0, 2),
      maxPerFamily: 2,
      recentSelections: CATALOGUE.slice(0, 2).map((item) => ({ recipeId: item.id, at: NOW })),
    })
    expect(result.relaxedConstraints).toEqual([RelaxedConstraint.RecentSelection])
    expect(result.shortfall).toBe(0)
  })

  it('relaxes family diversity second', () => {
    const result = generate({ count: 2, candidates: CATALOGUE.slice(0, 2) })
    expect(result.relaxedConstraints).toEqual([
      RelaxedConstraint.RecentSelection,
      RelaxedConstraint.FamilyDiversity,
    ])
    expect(ids(result.picked).sort()).toEqual(['pasta-1', 'pasta-2'])
  })

  it('relaxes the duration third', () => {
    const result = generate({
      count: 3,
      filters: { maxDurationMinutes: 20 },
      maxPerFamily: 99,
    })
    expect(result.relaxedConstraints).toEqual([
      RelaxedConstraint.RecentSelection,
      RelaxedConstraint.FamilyDiversity,
      RelaxedConstraint.MaxDuration,
    ])
  })

  it('relaxes the tag filter last, because it is the most intentional', () => {
    const result = generate({
      count: 3,
      filters: { tags: [Tag.DietFish] },
      maxPerFamily: 99,
    })
    expect(result.relaxedConstraints).toEqual([
      RelaxedConstraint.RecentSelection,
      RelaxedConstraint.FamilyDiversity,
      RelaxedConstraint.MaxDuration,
      RelaxedConstraint.Tags,
    ])
    expect(result.picked).toHaveLength(3)
    expect(ids(result.picked)[0]).toBe('rice-2')
  })

  it('reports a shortfall rather than inventing dishes once everything is relaxed', () => {
    const result = generate({ count: 3, candidates: CATALOGUE.slice(0, 1) })
    expect(result.picked).toHaveLength(1)
    expect(result.shortfall).toBe(2)
  })

  it('reports no relaxation when relaxing bought nothing', () => {
    const result = generate({ count: 3, candidates: [], filters: { tags: [Tag.DietFish] } })
    expect(result.relaxedConstraints).toEqual([])
  })
})

describe('generateMealSelection — weighting', () => {
  const runMany = (over: Partial<GenerateMealSelectionInput>, runs = 200) => {
    const counts = new Map<string, number>()
    for (let seed = 0; seed < runs; seed += 1) {
      for (const item of generate({ count: 1, maxPerFamily: 99, random: mulberry32(seed), ...over })
        .picked) {
        counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
      }
    }
    return counts
  }

  it('fair-rotation favours the dish left alone the longest', () => {
    const recentSelections = CATALOGUE.map((item, index) => ({
      recipeId: item.id,
      at: NOW - (index === 0 ? 400 : 25) * DAY,
    }))
    const counts = runMany({ weighting: Weighting.FairRotation, recentSelections })
    expect(counts.get('pasta-1') ?? 0).toBeGreaterThan((counts.get('pasta-2') ?? 0) * 2)
  })

  it('fair-rotation gives a never-selected dish the maximum weight', () => {
    const recentSelections = CATALOGUE.slice(1).map((item) => ({
      recipeId: item.id,
      at: NOW - 30 * DAY,
    }))
    const counts = runMany({ weighting: Weighting.FairRotation, recentSelections })
    expect(counts.get('pasta-1') ?? 0).toBeGreaterThan((counts.get('pasta-2') ?? 0) * 2)
  })

  it('favorites favours a well-rated, often-selected dish', () => {
    const cookLogs: readonly CookLog[] = [
      { id: 'c1', recipeId: 'pasta-1', at: NOW - 100 * DAY, rating: 3, updatedAt: 0 },
      { id: 'c2', recipeId: 'pasta-2', at: NOW - 100 * DAY, rating: 1, updatedAt: 0 },
    ]
    const recentSelections = [
      ...Array.from({ length: 10 }, (_, index) => ({
        recipeId: 'pasta-1',
        at: NOW - (60 + index) * DAY,
      })),
      { recipeId: 'pasta-2', at: NOW - 60 * DAY },
    ]
    const counts = runMany({ weighting: Weighting.Favorites, cookLogs, recentSelections })
    expect(counts.get('pasta-1') ?? 0).toBeGreaterThan(counts.get('pasta-2') ?? 0)
  })

  it('uniform gives every dish a turn', () => {
    const counts = runMany({ weighting: Weighting.Uniform })
    expect(counts.size).toBe(CATALOGUE.length)
  })
})

describe('generateMealSelection — excluded dishes', () => {
  it('never draws an excluded dish, even once every constraint is relaxed', () => {
    const excluded = ['pasta-1', 'pasta-2', 'rice-1', 'rice-2', 'soup-1', 'soup-2']
    const result = generate({ count: 4, excludedRecipeIds: excluded })

    expect(ids(result.picked).sort()).toEqual(['oven-1', 'oven-2'])
    expect(result.shortfall).toBe(2)
  })

  it('draws another dish when one is rerolled', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const result = generate({ count: 1, random: mulberry32(seed), excludedRecipeIds: ['soup-1'] })
      expect(ids(result.picked)).not.toContain('soup-1')
    }
  })
})

import { describe, expect, it } from 'vitest'
import type { CookLog } from '../model/cook-log'
import type { Ingredient } from '../model/ingredient'
import type { Recipe } from '../model/recipe'
import type { ShoppingList } from '../model/shopping-list'
import { Tag } from '../model/tag'
import { computeStatistics, periodStart, type ComputeStatisticsInput } from './compute-statistics'
import { Aisle } from '../model/aisle'
import { Unit } from '../model/unit'
import { ShoppingListStatus } from '../model/shopping-list'
import { StatisticsPeriod } from '../services/compute-statistics'

const DAY = 24 * 60 * 60 * 1000
/** 2026-09-15T12:00:00Z — a fixed clock, injected everywhere. */
const NOW = Date.UTC(2026, 8, 15, 12)

const recipe = (id: string, tags: Tag[] = [], name = id): Recipe => ({
  id,
  name,
  servings: 2,
  lines: [],
  steps: [],
  tags,
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
})

const ingredient = (id: string, name = id): Ingredient => ({
  id,
  name,
  aliases: [],
  aisle: Aisle.Produce,
  defaultUnit: Unit.Gram,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
})

const list = (
  id: string,
  entries: [string, number][],
  over: Partial<ShoppingList> = {},
): ShoppingList => ({
  id,
  status: ShoppingListStatus.Archived,
  recipeEntries: entries.map(([recipeId, addedAt]) => ({ recipeId, servings: 2, addedAt })),
  freeItems: [],
  checkedLines: [],
  createdAt: 0,
  updatedAt: 0,
  ...over,
})

const RECIPES = [
  recipe('pasta', [Tag.DietVegetarian], 'Pâtes'),
  recipe('beef', [Tag.DietMeat], 'Bœuf'),
  recipe('fish', [Tag.DietFish], 'Poisson'),
  recipe('salad', [], 'Salade'),
]

const compute = (over: Partial<ComputeStatisticsInput> = {}) =>
  computeStatistics({
    period: StatisticsPeriod.AllTime,
    now: NOW,
    recipes: RECIPES,
    ingredients: new Map([ingredient('tomato'), ingredient('pasta-i')].map((i) => [i.id, i])),
    lists: [],
    cookLogs: [],
    ...over,
  })

describe('periodStart', () => {
  it('has no lower bound for all time', () => {
    expect(periodStart(StatisticsPeriod.AllTime, NOW)).toBeNull()
  })

  it('goes back three or twelve calendar months', () => {
    expect(periodStart(StatisticsPeriod.ThreeMonths, NOW)).toBe(Date.UTC(2026, 5, 15, 12))
    expect(periodStart(StatisticsPeriod.TwelveMonths, NOW)).toBe(Date.UTC(2025, 8, 15, 12))
  })
})

describe('computeStatistics — top selections', () => {
  it('ranks recipes by how often they were put on a list', () => {
    const stats = compute({
      lists: [
        list('l1', [
          ['pasta', NOW - DAY],
          ['beef', NOW - DAY],
        ]),
        list('l2', [['pasta', NOW - 2 * DAY]]),
      ],
    })
    expect(stats.topSelected.map((entry) => [entry.recipe.id, entry.count])).toEqual([
      ['pasta', 2],
      ['beef', 1],
    ])
  })

  it('counts selections only inside the period', () => {
    const lists = [list('l1', [['pasta', NOW - 10 * DAY]]), list('l2', [['beef', NOW - 200 * DAY]])]
    expect(
      compute({ period: StatisticsPeriod.ThreeMonths, lists }).topSelected.map((e) => e.recipe.id),
    ).toEqual(['pasta'])
    expect(compute({ period: StatisticsPeriod.AllTime, lists }).topSelected).toHaveLength(2)
  })

  it('drops a recipe deleted since it was selected', () => {
    const stats = compute({
      lists: [
        list('l1', [
          ['ghost', NOW - DAY],
          ['pasta', NOW - DAY],
        ]),
      ],
    })
    expect(stats.topSelected.map((entry) => entry.recipe.id)).toEqual(['pasta'])
  })

  it('keeps at most ten', () => {
    const many = Array.from({ length: 14 }, (_, index) => recipe(`r${index}`))
    const stats = compute({
      recipes: many,
      lists: [
        list(
          'l1',
          many.map((item) => [item.id, NOW - DAY]),
        ),
      ],
    })
    expect(stats.topSelected).toHaveLength(10)
  })

  it('is empty when nothing was ever selected', () => {
    expect(compute().topSelected).toEqual([])
  })
})

describe('computeStatistics — cooking history', () => {
  const cookLogs: readonly CookLog[] = [
    { id: 'c1', recipeId: 'pasta', at: NOW - 5 * DAY, updatedAt: 0 },
    { id: 'c2', recipeId: 'pasta', at: NOW - 40 * DAY, updatedAt: 0 },
    { id: 'c3', recipeId: 'beef', at: NOW - 300 * DAY, updatedAt: 0 },
  ]

  it('lists the recipes with no cook log at all', () => {
    expect(compute({ cookLogs }).neverCooked.map((item) => item.id)).toEqual(['fish', 'salad'])
  })

  it('keeps "never cooked" a statement about the whole history', () => {
    // The 300-day-old log is outside a three-month window, yet the recipe has
    // been cooked, so it must not show up as never cooked.
    expect(
      compute({ period: StatisticsPeriod.ThreeMonths, cookLogs }).neverCooked.map((i) => i.id),
    ).toEqual(['fish', 'salad'])
  })

  it('gives the latest cook date per recipe, oldest first, never-cooked leading', () => {
    expect(compute({ cookLogs }).lastCooked.map((entry) => [entry.recipe.id, entry.at])).toEqual([
      ['fish', null],
      ['salad', null],
      ['beef', NOW - 300 * DAY],
      ['pasta', NOW - 5 * DAY],
    ])
  })
})

describe('computeStatistics — diet split', () => {
  it('reports each diet as a share of the selections that declare one', () => {
    const stats = compute({
      lists: [
        list('l1', [
          ['pasta', NOW - DAY],
          ['beef', NOW - DAY],
          ['fish', NOW - DAY],
          ['salad', NOW - DAY],
        ]),
      ],
    })
    expect(stats.dietSplit).toEqual([
      { diet: Tag.DietMeat, count: 1, share: 1 / 3 },
      { diet: Tag.DietFish, count: 1, share: 1 / 3 },
      { diet: Tag.DietVegetarian, count: 1, share: 1 / 3 },
      { diet: Tag.DietVegan, count: 0, share: 0 },
    ])
  })

  it('reports zeros rather than dividing by zero on an empty period', () => {
    expect(compute().dietSplit.every((entry) => entry.count === 0 && entry.share === 0)).toBe(true)
  })
})

describe('computeStatistics — monthly diversity', () => {
  it('counts distinct recipes per month, with no holes in the series', () => {
    const stats = compute({
      period: StatisticsPeriod.ThreeMonths,
      lists: [
        list('l1', [
          ['pasta', Date.UTC(2026, 7, 3)],
          ['pasta', Date.UTC(2026, 7, 20)],
          ['beef', Date.UTC(2026, 7, 21)],
          ['fish', Date.UTC(2026, 8, 1)],
        ]),
      ],
    })
    expect(stats.monthlyDiversity).toEqual([
      { month: '2026-06', distinctRecipes: 0 },
      { month: '2026-07', distinctRecipes: 0 },
      { month: '2026-08', distinctRecipes: 2 },
      { month: '2026-09', distinctRecipes: 1 },
    ])
  })

  it('starts the all-time series at the first selection', () => {
    const stats = compute({ lists: [list('l1', [['pasta', Date.UTC(2026, 6, 9)]])] })
    expect(stats.monthlyDiversity.map((entry) => entry.month)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
    ])
  })

  it('is empty when nothing was ever selected', () => {
    expect(compute().monthlyDiversity).toEqual([])
  })
})

describe('computeStatistics — purchased ingredients', () => {
  const withLines = [
    {
      ...recipe('pasta'),
      lines: [{ ingredientId: 'tomato', quantity: null, unit: null, isOptional: false }],
    },
    {
      ...recipe('beef'),
      lines: [{ ingredientId: 'tomato', quantity: null, unit: null, isOptional: false }],
    },
  ]

  it('counts an ingredient once per list, however many recipes asked for it', () => {
    const stats = compute({
      recipes: withLines,
      lists: [
        list('l1', [
          ['pasta', NOW - DAY],
          ['beef', NOW - DAY],
        ]),
        list('l2', [['pasta', NOW - 2 * DAY]]),
      ],
    })
    expect(stats.topPurchasedIngredients).toEqual([
      { ingredient: expect.objectContaining({ id: 'tomato' }), count: 2 },
    ])
  })

  it('does not count an ingredient struck off the list as bought', () => {
    const struckOff = list('l1', [])
    const stats = compute({
      recipes: withLines,
      lists: [
        {
          ...struckOff,
          recipeEntries: [
            {
              recipeId: 'pasta',
              servings: 2,
              addedAt: NOW - DAY,
              excludedIngredientIds: ['tomato'],
            },
          ],
        },
      ],
    })
    expect(stats.topPurchasedIngredients).toEqual([])
  })

  it('counts a dish on the day the shopping was done', () => {
    // Started long ago, completed yesterday: it belongs to the last 3 months.
    const stats = compute({
      period: StatisticsPeriod.ThreeMonths,
      lists: [list('l1', [['pasta', NOW - 200 * DAY]], { closedAt: NOW - DAY })],
    })
    expect(stats.topSelected.map((entry) => entry.recipe.id)).toEqual(['pasta'])
  })

  it('leaves out the pantry staples a recipe merely mentions', () => {
    const salted = [
      {
        ...recipe('pasta'),
        lines: [{ ingredientId: 'salt', quantity: null, unit: null, isOptional: false }],
      },
    ]
    const stats = compute({
      recipes: salted,
      ingredients: new Map([['salt', { ...ingredient('salt'), isPantryStaple: true }]]),
      lists: [list('l1', [['pasta', NOW - DAY]])],
    })
    expect(stats.topPurchasedIngredients).toEqual([])
  })

  it('counts resolved free items too', () => {
    const stats = compute({
      lists: [
        list('l1', [], {
          freeItems: [
            {
              id: 'f1',
              label: 'tomates',
              quantity: null,
              unit: null,
              ingredientId: 'tomato',
              addedAt: NOW - DAY,
            },
          ],
        }),
      ],
    })
    expect(stats.topPurchasedIngredients[0]?.count).toBe(1)
  })

  it('ignores an ingredient that no longer exists', () => {
    const withGhost = [
      {
        ...recipe('pasta'),
        lines: [{ ingredientId: 'ghost', quantity: null, unit: null, isOptional: false }],
      },
    ]
    const stats = compute({ recipes: withGhost, lists: [list('l1', [['pasta', NOW - DAY]])] })
    expect(stats.topPurchasedIngredients).toEqual([])
  })
})

describe('computeStatistics — only completed shopping counts', () => {
  const pastaOnly = (status: ShoppingListStatus) =>
    compute({
      lists: [{ ...list('l1', [['pasta', NOW - DAY]]), status }],
      cookLogs: [],
    })

  it('ignores the list still being filled', () => {
    // A dish you might still remove before going shopping has not been chosen.
    expect(pastaOnly(ShoppingListStatus.Active).topSelected).toEqual([])
    expect(pastaOnly(ShoppingListStatus.Active).monthlyDiversity).toEqual([])
  })

  it('counts it once the shopping is done', () => {
    expect(pastaOnly(ShoppingListStatus.Archived).topSelected).toHaveLength(1)
  })

  it('ignores ingredients of a list still being filled', () => {
    const withLines = [
      {
        ...recipe('pasta'),
        lines: [{ ingredientId: 'tomato', quantity: null, unit: null, isOptional: false }],
      },
    ]
    const active = computeStatistics({
      period: StatisticsPeriod.AllTime,
      now: NOW,
      recipes: withLines,
      ingredients: new Map([[ingredient('tomato').id, ingredient('tomato')]]),
      lists: [{ ...list('l1', [['pasta', NOW - DAY]]), status: ShoppingListStatus.Active }],
      cookLogs: [],
    })
    expect(active.topPurchasedIngredients).toEqual([])
  })
})

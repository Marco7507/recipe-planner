import { describe, expect, it } from 'vitest'
import { DEFAULT_AISLE_ORDER } from '../model/aisle'
import type { AppSettings } from '../model/app-settings'
import type { Ingredient } from '../model/ingredient'
import type { Recipe, RecipeLine } from '../model/recipe'
import {
  ShoppingListStatus,
  type FreeItem,
  type ShoppingList,
  withLineChecked,
} from '../model/shopping-list'
import { aggregateShoppingList, type AggregatedLine } from './aggregate-shopping-list'
import { Aisle } from '../model/aisle'
import { Unit } from '../model/unit'

const ingredient = (id: string, name: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id,
  name,
  aliases: [],
  aisle: Aisle.Produce,
  defaultUnit: Unit.Gram,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
  ...over,
})

const INGREDIENTS = [
  ingredient('i-tomato', 'tomates'),
  ingredient('i-onion', 'oignons', { defaultUnit: Unit.Piece }),
  ingredient('i-basil', 'basilic'),
  ingredient('i-milk', 'lait', { aisle: Aisle.Dairy, defaultUnit: Unit.Millilitre }),
  ingredient('i-salt', 'sel', { aisle: Aisle.CondimentsSpices, isPantryStaple: true }),
  ingredient('i-oil', "huile d'olive", { aisle: Aisle.SavoryGrocery, isPantryStaple: true }),
  ingredient('i-endive', 'endives'),
]

const ingredientMap = new Map(INGREDIENTS.map((item) => [item.id, item]))

const line = (ingredientId: string, over: Partial<RecipeLine> = {}): RecipeLine => ({
  ingredientId,
  quantity: null,
  unit: null,
  isOptional: false,
  ...over,
})

const recipe = (id: string, name: string, servings: number, lines: RecipeLine[]): Recipe => ({
  id,
  name,
  servings,
  lines,
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
})

const RECIPES = [
  recipe('r-sauce', 'Sauce tomate', 4, [
    line('i-tomato', { quantity: 400, unit: Unit.Gram }),
    line('i-onion', { quantity: 1, unit: Unit.Piece }),
    line('i-basil'),
    line('i-salt', { quantity: 1, unit: Unit.Pinch }),
  ]),
  recipe('r-gratin', 'Gratin', 2, [
    line('i-tomato', { quantity: 200, unit: Unit.Gram }),
    line('i-milk', { quantity: 25, unit: Unit.Centilitre }),
  ]),
  recipe('r-salad', 'Salade', 4, [
    line('i-tomato', { quantity: 2, unit: Unit.Tablespoon }),
    line('i-endive', { quantity: 1, unit: Unit.Piece }),
  ]),
]

const recipeMap = new Map(RECIPES.map((item) => [item.id, item]))

const settings = (over: Partial<AppSettings> = {}): AppSettings => ({
  aisleOrder: DEFAULT_AISLE_ORDER,
  defaultServings: 2,
  hidePantryStaples: false,
  importProxyUrl: null,
  seedVersion: 1,
  updatedAt: 0,
  ...over,
})

const list = (over: Partial<ShoppingList> = {}): ShoppingList => ({
  id: 'l1',
  status: ShoppingListStatus.Active,
  recipeEntries: [],
  freeItems: [],
  checkedKeys: [],
  checkedSnapshots: [],
  createdAt: 0,
  updatedAt: 0,
  ...over,
})

const freeItem = (over: Partial<FreeItem> = {}): FreeItem => ({
  id: 'f1',
  label: 'papier toilette',
  quantity: null,
  unit: null,
  addedAt: 0,
  ...over,
})

const aggregate = (shoppingList: ShoppingList, appSettings = settings()) =>
  aggregateShoppingList({
    list: shoppingList,
    recipes: recipeMap,
    ingredients: ingredientMap,
    settings: appSettings,
  })

const lineFor = (lines: readonly AggregatedLine[], key: string) =>
  lines.find((item) => item.key === key)

describe('aggregateShoppingList — quantities', () => {
  it('sums the same ingredient across two recipes', () => {
    const lines = aggregate(
      list({
        recipeEntries: [
          { recipeId: 'r-sauce', servings: 4, addedAt: 0 },
          { recipeId: 'r-gratin', servings: 2, addedAt: 0 },
        ],
      }),
    )
    expect(lineFor(lines, 'ingredient:i-tomato')?.quantities).toEqual([
      { value: 600, unit: Unit.Gram },
    ])
  })

  it('scales by a non-integer factor', () => {
    const lines = aggregate(
      list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 3, addedAt: 0 }] }),
    )
    expect(lineFor(lines, 'ingredient:i-tomato')?.quantities).toEqual([
      { value: 300, unit: Unit.Gram },
    ])
    expect(lineFor(lines, 'ingredient:i-onion')?.quantities).toEqual([
      { value: 0.75, unit: Unit.Piece },
    ])
  })

  it('lists mixed families side by side rather than converting between them', () => {
    const lines = aggregate(
      list({
        recipeEntries: [
          { recipeId: 'r-sauce', servings: 4, addedAt: 0 },
          { recipeId: 'r-salad', servings: 4, addedAt: 0 },
        ],
      }),
    )
    expect(lineFor(lines, 'ingredient:i-tomato')?.quantities).toEqual([
      { value: 400, unit: Unit.Gram },
      { value: 2, unit: Unit.Tablespoon },
    ])
  })

  it('returns quantities in the base unit of their family', () => {
    const lines = aggregate(
      list({ recipeEntries: [{ recipeId: 'r-gratin', servings: 2, addedAt: 0 }] }),
    )
    expect(lineFor(lines, 'ingredient:i-milk')?.quantities).toEqual([
      { value: 250, unit: Unit.Millilitre },
    ])
  })
})

describe('aggregateShoppingList — unspecified quantities', () => {
  it('keeps an unquantified line as presence only and never scales it', () => {
    const lines = aggregate(
      list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 12, addedAt: 0 }] }),
    )
    const basil = lineFor(lines, 'ingredient:i-basil')
    expect(basil?.quantities).toEqual([])
    expect(basil?.hasUnspecifiedQuantity).toBe(true)
  })

  it('reports both the sum and the flag when sources disagree', () => {
    const withUnquantified = recipe('r-extra', 'Tartine', 1, [line('i-tomato')])
    const lines = aggregateShoppingList({
      list: list({
        recipeEntries: [
          { recipeId: 'r-sauce', servings: 4, addedAt: 0 },
          { recipeId: 'r-extra', servings: 1, addedAt: 0 },
        ],
      }),
      recipes: new Map([...recipeMap, ['r-extra', withUnquantified]]),
      ingredients: ingredientMap,
      settings: settings(),
    })
    const tomato = lineFor(lines, 'ingredient:i-tomato')
    expect(tomato?.quantities).toEqual([{ value: 400, unit: Unit.Gram }])
    expect(tomato?.hasUnspecifiedQuantity).toBe(true)
  })
})

describe('aggregateShoppingList — free items', () => {
  it('merges a resolved free item into the recipe line', () => {
    const lines = aggregate(
      list({
        recipeEntries: [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }],
        freeItems: [
          freeItem({
            label: 'tomates',
            ingredientId: 'i-tomato',
            quantity: 2,
            unit: Unit.Kilogram,
          }),
        ],
      }),
    )
    const tomato = lineFor(lines, 'ingredient:i-tomato')
    expect(tomato?.quantities).toEqual([{ value: 2400, unit: Unit.Gram }])
    expect(tomato?.fromFreeItem).toBe(true)
    expect(lines.filter((item) => item.label === 'tomates')).toHaveLength(1)
  })

  it('gives an unresolved free item its own line in the other aisle', () => {
    const lines = aggregate(list({ freeItems: [freeItem()] }))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      key: 'free:f1',
      ingredientId: null,
      label: 'papier toilette',
      aisle: Aisle.Other,
      fromFreeItem: true,
      hasUnspecifiedQuantity: true,
      sources: [],
    })
  })

  it('keeps the quantity of an unresolved free item', () => {
    const lines = aggregate(list({ freeItems: [freeItem({ quantity: 6, unit: Unit.Piece })] }))
    expect(lines[0]?.quantities).toEqual([{ value: 6, unit: Unit.Piece }])
    expect(lines[0]?.hasUnspecifiedQuantity).toBe(false)
  })
})

describe('aggregateShoppingList — pantry staples', () => {
  const entries = [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }]

  it('hides them when the setting says so', () => {
    const lines = aggregate(list({ recipeEntries: entries }), settings({ hidePantryStaples: true }))
    expect(lineFor(lines, 'ingredient:i-salt')).toBeUndefined()
  })

  it('shows them when the setting is off', () => {
    const lines = aggregate(
      list({ recipeEntries: entries }),
      settings({ hidePantryStaples: false }),
    )
    expect(lineFor(lines, 'ingredient:i-salt')).toBeDefined()
  })

  it('keeps one the user explicitly asked for, because intent wins', () => {
    const lines = aggregate(
      list({
        recipeEntries: entries,
        freeItems: [freeItem({ id: 'f-salt', label: 'sel', ingredientId: 'i-salt' })],
      }),
      settings({ hidePantryStaples: true }),
    )
    expect(lineFor(lines, 'ingredient:i-salt')).toBeDefined()
  })
})

describe('aggregateShoppingList — ordering', () => {
  it('follows the aisle order, then the alphabet inside an aisle', () => {
    const lines = aggregate(
      list({
        recipeEntries: [
          { recipeId: 'r-sauce', servings: 4, addedAt: 0 },
          { recipeId: 'r-gratin', servings: 2, addedAt: 0 },
        ],
        freeItems: [freeItem()],
      }),
    )
    expect(lines.map((item) => item.label)).toEqual([
      'basilic',
      'oignons',
      'tomates',
      'lait',
      'sel',
      'papier toilette',
    ])
  })

  it('respects a reordered aisle list', () => {
    const lines = aggregate(
      list({
        recipeEntries: [{ recipeId: 'r-gratin', servings: 2, addedAt: 0 }],
      }),
      settings({
        aisleOrder: [Aisle.Dairy, ...DEFAULT_AISLE_ORDER.filter((a) => a !== Aisle.Dairy)],
      }),
    )
    expect(lines.map((item) => item.label)).toEqual(['lait', 'tomates'])
  })

  it('sorts accented labels as if unaccented', () => {
    const lines = aggregate(
      list({ recipeEntries: [{ recipeId: 'r-salad', servings: 4, addedAt: 0 }] }),
    )
    expect(lines.map((item) => item.label)).toEqual(['endives', 'tomates'])
  })
})

describe('aggregateShoppingList — provenance', () => {
  it('records which recipe contributed what', () => {
    const lines = aggregate(
      list({
        recipeEntries: [
          { recipeId: 'r-sauce', servings: 4, addedAt: 0 },
          { recipeId: 'r-gratin', servings: 4, addedAt: 0 },
        ],
      }),
    )
    expect(lineFor(lines, 'ingredient:i-tomato')?.sources).toEqual([
      {
        recipeId: 'r-sauce',
        recipeName: 'Sauce tomate',
        quantity: { value: 400, unit: Unit.Gram },
      },
      { recipeId: 'r-gratin', recipeName: 'Gratin', quantity: { value: 400, unit: Unit.Gram } },
    ])
  })

  it('records an unquantified contribution as null', () => {
    const lines = aggregate(
      list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }] }),
    )
    expect(lineFor(lines, 'ingredient:i-basil')?.sources).toEqual([
      { recipeId: 'r-sauce', recipeName: 'Sauce tomate', quantity: null },
    ])
  })

  it('drops the contribution with the recipe', () => {
    const lines = aggregate(list({ recipeEntries: [] }))
    expect(lines).toEqual([])
  })
})

describe('aggregateShoppingList — line keys and ticks', () => {
  it('keeps the key stable across adding then removing a recipe', () => {
    const withOne = list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }] })
    const withTwo = list({
      recipeEntries: [
        { recipeId: 'r-sauce', servings: 4, addedAt: 0 },
        { recipeId: 'r-gratin', servings: 2, addedAt: 0 },
      ],
    })
    expect(lineFor(aggregate(withOne), 'ingredient:i-tomato')).toBeDefined()
    expect(lineFor(aggregate(withTwo), 'ingredient:i-tomato')).toBeDefined()
    expect(lineFor(aggregate(withOne), 'ingredient:i-tomato')?.key).toBe(
      lineFor(aggregate(withTwo), 'ingredient:i-tomato')?.key,
    )
  })

  it('keeps a ticked line ticked and shows what was added since', () => {
    const ticked = withLineChecked(
      list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }] }),
      'ingredient:i-tomato',
      true,
      [{ value: 400, unit: Unit.Gram }],
      5,
    )
    const grown = {
      ...ticked,
      recipeEntries: [...ticked.recipeEntries, { recipeId: 'r-gratin', servings: 2, addedAt: 6 }],
    }
    const tomato = lineFor(aggregate(grown), 'ingredient:i-tomato')
    expect(tomato?.isChecked).toBe(true)
    expect(tomato?.addedQuantities).toEqual([{ value: 200, unit: Unit.Gram }])
  })

  it('shows no badge while nothing was added', () => {
    const ticked = withLineChecked(
      list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }] }),
      'ingredient:i-tomato',
      true,
      [{ value: 400, unit: Unit.Gram }],
      5,
    )
    expect(lineFor(aggregate(ticked), 'ingredient:i-tomato')?.addedQuantities).toEqual([])
  })

  it('shows no badge on a line that was never ticked', () => {
    const lines = aggregate(
      list({ recipeEntries: [{ recipeId: 'r-sauce', servings: 4, addedAt: 0 }] }),
    )
    expect(lineFor(lines, 'ingredient:i-tomato')?.addedQuantities).toEqual([])
  })
})

describe('aggregateShoppingList — edge cases', () => {
  it('returns nothing for an empty list', () => {
    expect(aggregate(list())).toEqual([])
  })

  it('ignores a recipe entry whose recipe is gone', () => {
    expect(
      aggregate(list({ recipeEntries: [{ recipeId: 'ghost', servings: 2, addedAt: 0 }] })),
    ).toEqual([])
  })

  it('ignores a line whose ingredient is gone', () => {
    const orphan = recipe('r-orphan', 'Orpheline', 2, [
      line('i-ghost', { quantity: 1, unit: Unit.Gram }),
    ])
    const lines = aggregateShoppingList({
      list: list({ recipeEntries: [{ recipeId: 'r-orphan', servings: 2, addedAt: 0 }] }),
      recipes: new Map([['r-orphan', orphan]]),
      ingredients: ingredientMap,
      settings: settings(),
    })
    expect(lines).toEqual([])
  })

  it('treats a recipe with no reference servings as unscaled', () => {
    const broken = recipe('r-zero', 'Sans portions', 0, [
      line('i-tomato', { quantity: 100, unit: Unit.Gram }),
    ])
    const lines = aggregateShoppingList({
      list: list({ recipeEntries: [{ recipeId: 'r-zero', servings: 4, addedAt: 0 }] }),
      recipes: new Map([['r-zero', broken]]),
      ingredients: ingredientMap,
      settings: settings(),
    })
    expect(lines[0]?.quantities).toEqual([{ value: 100, unit: Unit.Gram }])
  })
})

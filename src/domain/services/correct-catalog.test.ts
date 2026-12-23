import { describe, expect, it } from 'vitest'
import type { Recipe } from '../model/recipe'
import { ShoppingListStatus, type ShoppingList } from '../model/shopping-list'
import { Unit } from '../model/unit'
import { mergeInList } from './correct-catalog'

const MERGE = { from: 'twin', to: 'kept' }

const recipe = (id: string, ingredientIds: readonly string[]): Recipe => ({
  id,
  name: id,
  servings: 4,
  lines: ingredientIds.map((ingredientId) => ({
    ingredientId,
    quantity: 100,
    unit: Unit.Gram,
    isOptional: false,
  })),
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
})

const recipes = new Map(
  [
    recipe('both', ['twin', 'kept']),
    recipe('twin-only', ['twin']),
    recipe('kept-only', ['kept']),
  ].map((item) => [item.id, item] as const),
)

const list = (over: Partial<ShoppingList>): ShoppingList => ({
  id: 'l',
  status: ShoppingListStatus.Active,
  recipeEntries: [],
  freeItems: [],
  checkedLines: [],
  createdAt: 0,
  updatedAt: 0,
  ...over,
})

const entry = (recipeId: string, excludedIngredientIds: readonly string[] = []) => ({
  recipeId,
  servings: 4,
  addedAt: 0,
  excludedIngredientIds,
})

const tick = (id: string, value: number) => ({
  key: `ingredient:${id}`,
  quantities: [{ value, unit: Unit.Gram }],
})

const merged = (over: Partial<ShoppingList>) => mergeInList(list(over), MERGE, recipes, 9)

describe('mergeInList', () => {
  it('returns the same list when it never held the merged ingredient', () => {
    const untouched = list({ recipeEntries: [entry('kept-only', ['kept'])] })
    expect(mergeInList(untouched, MERGE, recipes, 9)).toBe(untouched)
  })

  it('carries the tick over when it was the only line', () => {
    expect(
      merged({ recipeEntries: [entry('twin-only')], checkedLines: [tick('twin', 100)] })
        .checkedLines,
    ).toEqual([tick('kept', 100)])
  })

  it('stays ticked, with both quantities, only when both lines were', () => {
    const recipeEntries = [entry('twin-only'), entry('kept-only')]

    expect(
      merged({ recipeEntries, checkedLines: [tick('twin', 100), tick('kept', 50)] }).checkedLines,
    ).toEqual([tick('kept', 150)])
    expect(merged({ recipeEntries, checkedLines: [tick('kept', 50)] }).checkedLines).toEqual([])
    expect(merged({ recipeEntries, checkedLines: [tick('twin', 50)] }).checkedLines).toEqual([])
  })

  it('stays struck off a dish only when every line it had was', () => {
    const excludedAfter = (recipeId: string, excluded: readonly string[]) =>
      merged({ recipeEntries: [entry(recipeId, excluded)] }).recipeEntries[0]?.excludedIngredientIds

    expect(excludedAfter('twin-only', ['twin', 'other'])).toEqual(['other', 'kept'])
    expect(excludedAfter('both', ['twin', 'kept'])).toEqual(['kept'])
    expect(excludedAfter('both', ['twin'])).toEqual([])
    expect(excludedAfter('both', ['kept'])).toEqual([])
  })

  it('does not move the date of an archive that is dated by its last write', () => {
    const archived = merged({
      status: ShoppingListStatus.Archived,
      recipeEntries: [entry('twin-only')],
      freeItems: [
        { id: 'f', label: 'x', quantity: null, unit: null, ingredientId: 'twin', addedAt: 0 },
      ],
      updatedAt: 5,
    })
    expect(archived.updatedAt).toBe(5)
    expect(archived.freeItems[0]?.ingredientId).toBe('kept')
  })
})

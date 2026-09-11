import { describe, expect, it } from 'vitest'
import type { Ingredient } from '../model/ingredient'
import type { Recipe, RecipeLine } from '../model/recipe'
import { findCookableRecipes } from './find-cookable-recipes'
import { Aisle } from '../model/aisle'
import { Unit } from '../model/unit'

const ingredient = (id: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id,
  name: id,
  aliases: [],
  aisle: Aisle.Produce,
  defaultUnit: Unit.Gram,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
  ...over,
})

const INGREDIENTS = new Map(
  [
    ingredient('pasta'),
    ingredient('tomato'),
    ingredient('basil'),
    ingredient('cream'),
    ingredient('cheese'),
    ingredient('salt', { isPantryStaple: true }),
    ingredient('oil', { isPantryStaple: true }),
  ].map((item) => [item.id, item]),
)

const line = (ingredientId: string, isOptional = false): RecipeLine => ({
  ingredientId,
  quantity: null,
  unit: null,
  isOptional,
})

const recipe = (id: string, lines: RecipeLine[]): Recipe => ({
  id,
  name: id,
  servings: 2,
  lines,
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
})

const find = (recipes: Recipe[], available: string[], maxMissing?: number) =>
  findCookableRecipes({
    recipes,
    ingredients: INGREDIENTS,
    availableIngredientIds: available,
    ...(maxMissing === undefined ? {} : { maxMissing }),
  })

describe('findCookableRecipes', () => {
  it('reports a recipe with everything available as cookable', () => {
    const result = find([recipe('a', [line('pasta'), line('tomato')])], ['pasta', 'tomato'])
    expect(result[0]).toMatchObject({ missingCount: 0, ratio: 1 })
    expect(result[0]?.missing).toEqual([])
  })

  it('names what is missing', () => {
    const result = find([recipe('a', [line('pasta'), line('tomato')])], ['pasta'])
    expect(result[0]?.missing.map((item) => item.id)).toEqual(['tomato'])
    expect(result[0]?.ratio).toBe(0.5)
  })

  it('treats pantry staples as always available', () => {
    const result = find([recipe('a', [line('pasta'), line('salt'), line('oil')])], ['pasta'])
    expect(result[0]).toMatchObject({ missingCount: 0, ratio: 1 })
  })

  it('ignores optional lines', () => {
    const result = find([recipe('a', [line('pasta'), line('cheese', true)])], ['pasta'])
    expect(result[0]).toMatchObject({ missingCount: 0, ratio: 1 })
  })

  it('drops anything missing more than two ingredients', () => {
    const recipes = [
      recipe('none', [line('pasta'), line('tomato')]),
      recipe('one', [line('pasta'), line('cream')]),
      recipe('two', [line('pasta'), line('cream'), line('cheese')]),
      recipe('three', [line('basil'), line('cream'), line('cheese'), line('tomato')]),
    ]
    expect(find(recipes, ['pasta', 'tomato']).map((entry) => entry.recipe.id)).toEqual([
      'none',
      'one',
      'two',
    ])
  })

  it('accepts a different ceiling', () => {
    const recipes = [recipe('three', [line('basil'), line('cream'), line('cheese')])]
    expect(find(recipes, [], 3)).toHaveLength(1)
    expect(find(recipes, [], 2)).toHaveLength(0)
  })

  it('sorts by missing count, then by ratio, then by name', () => {
    const recipes = [
      recipe('b-one-missing-of-two', [line('pasta'), line('cream')]),
      recipe('a-one-missing-of-four', [
        line('pasta'),
        line('tomato'),
        line('basil'),
        line('cream'),
      ]),
      recipe('c-nothing-missing', [line('pasta')]),
    ]
    expect(find(recipes, ['pasta', 'tomato', 'basil']).map((entry) => entry.recipe.id)).toEqual([
      'c-nothing-missing',
      'a-one-missing-of-four',
      'b-one-missing-of-two',
    ])
  })

  it('treats a recipe with no required ingredient as cookable', () => {
    expect(find([recipe('a', []), recipe('b', [line('cream', true)])], [])).toHaveLength(2)
    expect(find([recipe('a', [])], [])[0]?.ratio).toBe(1)
  })

  it('ignores a line whose ingredient no longer exists', () => {
    const result = find([recipe('a', [line('pasta'), line('ghost')])], ['pasta'])
    expect(result[0]).toMatchObject({ missingCount: 0, ratio: 1 })
  })

  it('returns nothing for an empty catalogue', () => {
    expect(find([], ['pasta'])).toEqual([])
  })
})

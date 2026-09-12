import { DEFAULT_AISLE_ORDER, Aisle } from '../../src/domain/model/aisle'
import type { AppSettings } from '../../src/domain/model/app-settings'
import type { CookLog } from '../../src/domain/model/cook-log'
import type { Ingredient } from '../../src/domain/model/ingredient'
import type { Recipe } from '../../src/domain/model/recipe'
import { ShoppingListStatus, type ShoppingList } from '../../src/domain/model/shopping-list'
import { Tag } from '../../src/domain/model/tag'
import { Unit } from '../../src/domain/model/unit'

/** Valid entities with sensible defaults, so a test states only what it is about. */

export const aRecipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
  id,
  name: `Recette ${id}`,
  servings: 4,
  lines: [{ ingredientId: 'i-1', quantity: 400, unit: Unit.Gram, isOptional: false }],
  steps: ['Mélanger', 'Cuire'],
  tags: [Tag.TypeMain, Tag.FamilyPasta],
  durationMinutes: 30,
  createdAt: 1000,
  updatedAt: 1000,
  ...over,
})

export const anIngredient = (id: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id,
  name: `ingrédient ${id}`,
  aliases: ['alias'],
  aisle: Aisle.Produce,
  defaultUnit: Unit.Gram,
  isPantryStaple: false,
  isAisleInferred: true,
  updatedAt: 1000,
  ...over,
})

export const aList = (id: string, over: Partial<ShoppingList> = {}): ShoppingList => ({
  id,
  status: ShoppingListStatus.Active,
  recipeEntries: [{ recipeId: 'r1', servings: 4, addedAt: 100 }],
  freeItems: [{ id: 'f1', label: 'papier toilette', quantity: null, unit: null, addedAt: 100 }],
  checkedLines: [{ key: 'ingredient:i1', quantities: [{ value: 400, unit: Unit.Gram }] }],
  createdAt: 100,
  updatedAt: 100,
  ...over,
})

export const aCookLog = (id: string, over: Partial<CookLog> = {}): CookLog => ({
  id,
  recipeId: 'r1',
  at: 1000,
  updatedAt: 1000,
  ...over,
})

export const someSettings = (over: Partial<AppSettings> = {}): AppSettings => ({
  aisleOrder: DEFAULT_AISLE_ORDER,
  defaultServings: 2,
  hidePantryStaples: true,
  importProxyUrl: null,
  seedVersion: 1,
  updatedAt: 1000,
  ...over,
})

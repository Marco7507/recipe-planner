import type { IngredientId, PhotoId, RecipeId } from './identifiers'
import type { Tag } from './tag'
import type { Unit } from './unit'

/**
 * One ingredient line of a recipe. See SPEC.md §5.2.
 *
 * `quantity: null` means "unspecified", not "zero": the ingredient still goes on
 * the shopping list, it is simply never scaled (§1.1).
 */
export interface RecipeLine {
  readonly ingredientId: IngredientId
  readonly quantity: number | null
  readonly unit: Unit | null
  readonly note?: string
  readonly isOptional: boolean
}

/** The only required field is `name` (§1.1 and §14.12). */
export interface Recipe {
  readonly id: RecipeId
  readonly name: string
  readonly servings: number
  readonly lines: readonly RecipeLine[]
  readonly steps: readonly string[]
  readonly tags: readonly Tag[]
  readonly durationMinutes: number | null
  readonly photoId?: PhotoId
  readonly sourceUrl?: string
  readonly createdAt: number
  readonly updatedAt: number
  readonly deletedAt?: number
}

/**
 * How much a recipe's quantities must be multiplied by to serve `wanted`
 * people. A recipe with no reference servings would divide by zero, so it
 * degrades to 1 — scaling is simply a no-op then (§14.10).
 */
export function scaleFactor(recipe: Recipe, wantedServings: number): number {
  if (recipe.servings <= 0) {
    return 1
  }

  return wantedServings / recipe.servings
}

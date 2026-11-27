import type { IngredientId } from '../model/identifiers'
import type { Ingredient } from '../model/ingredient'
import type { Recipe } from '../model/recipe'
import { matchKey } from '../text'

/**
 * "What can I cook with what I have?" — SPEC.md §5.9.
 *
 * Pantry staples count as always available, optional lines are ignored, and
 * nothing beyond two missing ingredients is worth showing: at three you are
 * doing the shopping, not cooking tonight.
 */

export interface CookableRecipe {
  readonly recipe: Recipe
  readonly missing: readonly Ingredient[]
  readonly missingCount: number
  /** Available required ingredients over total required. 1 when nothing is required. */
  readonly ratio: number
}

export interface FindCookableRecipesInput {
  readonly recipes: readonly Recipe[]
  readonly ingredients: ReadonlyMap<IngredientId, Ingredient>
  readonly availableIngredientIds: readonly IngredientId[]
  /** Defaults to 2, the last section the UI shows. */
  readonly maxMissing?: number
}

export const DEFAULT_MAX_MISSING = 2

export function findCookableRecipes(input: FindCookableRecipesInput): readonly CookableRecipe[] {
  const { recipes, ingredients, availableIngredientIds } = input
  const maxMissing = input.maxMissing ?? DEFAULT_MAX_MISSING
  const available = new Set(availableIngredientIds)

  // A recipe with no required ingredient (only its name so far, §1.1) says
  // nothing about what you can cook with what you have: it would top the
  // "ready" list for anyone.
  const judged = recipes.filter((recipe) => recipe.lines.some((line) => !line.isOptional))

  return judged
    .map((recipe): CookableRecipe => {
      const required = recipe.lines
        .filter((line) => !line.isOptional)
        .map((line) => ingredients.get(line.ingredientId))
        // An ingredient that no longer exists cannot be required, and cannot be
        // shown as missing either — there is nothing to name.
        .filter((ingredient): ingredient is Ingredient => ingredient !== undefined)

      const missing = required.filter(
        (ingredient) => !ingredient.isPantryStaple && !available.has(ingredient.id),
      )

      return {
        recipe,
        missing,
        missingCount: missing.length,
        ratio: required.length === 0 ? 1 : (required.length - missing.length) / required.length,
      }
    })
    .filter((entry) => entry.missingCount <= maxMissing)
    .sort((a, b) => {
      if (a.missingCount !== b.missingCount) {
        return a.missingCount - b.missingCount
      }
      if (a.ratio !== b.ratio) {
        return b.ratio - a.ratio
      }

      const left = matchKey(a.recipe.name)
      const right = matchKey(b.recipe.name)
      return left < right ? -1 : left > right ? 1 : 0
    })
}

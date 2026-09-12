import type { AppSettings } from '../../domain/model/app-settings'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Recipe } from '../../domain/model/recipe'
import {
  checkedLineOf,
  type RecipeEntry,
  type ShoppingList,
} from '../../domain/model/shopping-list'
import type { Quantity } from '../../domain/model/unit'
import {
  aggregateShoppingList,
  type AggregatedLine,
} from '../../domain/services/aggregate-shopping-list'
import { quantitiesAddedSince } from '../../domain/units/convert'

/**
 * The read model behind the Liste screen (SPEC.md §5.5 and §8.1).
 *
 * The domain aggregates: it turns recipes and free items into lines with summed
 * quantities. What a screen needs on top of that — whether a line is ticked,
 * what has been added since, which recipe is missing — is decided here, because
 * it is about presenting the list rather than computing it.
 */

/**
 * An aggregated line plus what the screen needs to draw it: whether it is
 * ticked, and what has been added since it was. The domain aggregates; deciding
 * what the shop-floor view looks like is this layer's job.
 */
export interface ShoppingListLine extends AggregatedLine {
  readonly isChecked: boolean
  /** The "+200 g" badge of §5.5. Empty when nothing was added since ticking. */
  readonly addedQuantities: readonly Quantity[]
}

export interface ShoppingListEntryView {
  readonly entry: RecipeEntry
  /** null when the recipe was deleted after being added (§14.2). */
  readonly recipe: Recipe | null
}

export interface ShoppingListView {
  readonly list: ShoppingList | null
  readonly lines: readonly ShoppingListLine[]
  readonly entries: readonly ShoppingListEntryView[]
  readonly checkedCount: number
  readonly totalCount: number
}

export function buildShoppingListView(
  list: ShoppingList | null,
  recipes: readonly Recipe[],
  ingredients: readonly Ingredient[],
  settings: AppSettings,
): ShoppingListView {
  if (!list) {
    return { list: null, lines: [], entries: [], checkedCount: 0, totalCount: 0 }
  }

  const recipeMap = new Map(recipes.map((recipe) => [recipe.id, recipe]))

  const aggregated = aggregateShoppingList({
    list,
    recipes: recipeMap,
    ingredients: new Map(ingredients.map((ingredient) => [ingredient.id, ingredient])),
    settings,
  })

  const lines = aggregated.map((line): ShoppingListLine => {
    const checked = checkedLineOf(list, line.key)

    return {
      ...line,
      isChecked: checked !== null,
      addedQuantities: checked ? quantitiesAddedSince(checked.quantities, line.quantities) : [],
    }
  })

  return {
    list,
    lines,
    entries: list.recipeEntries.map((entry) => ({
      entry,
      recipe: recipeMap.get(entry.recipeId) ?? null,
    })),
    checkedCount: lines.filter((line) => line.isChecked).length,
    totalCount: lines.length,
  }
}

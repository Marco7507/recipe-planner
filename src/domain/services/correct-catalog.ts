import type { IngredientId, RecipeId } from '../model/identifiers'
import type { Ingredient } from '../model/ingredient'
import type { Recipe } from '../model/recipe'
import {
  assertMutable,
  checkedLineOf,
  contributesIngredient,
  ShoppingListStatus,
  type ShoppingList,
} from '../model/shopping-list'
import { matchKey } from '../text'
import { addQuantities } from '../units/convert'
import { ingredientLineKey } from './aggregate-shopping-list'
import { isVariantOf } from './find-similar-ingredients'

/**
 * What correcting the catalogue does to the recipes and lists built on it. See
 * SPEC.md §8.6. Two entries that turn out to be the same product become one:
 * whatever pointed at `from` points at `to`.
 *
 * The merge functions return the value they were given when there is nothing to
 * change, so the caller only writes what moved.
 */

export interface IngredientMerge {
  readonly from: IngredientId
  readonly to: IngredientId
}

/**
 * The aliases of an ingredient that takes over `names`.
 *
 * A misspelling or a more detailed name is kept, so that importing the same
 * recipe again finds this ingredient instead of recreating the other. Any other
 * name is dropped: once "lait" has been corrected into "beurre", typing "lait"
 * must not put butter on the list.
 */
export function aliasesTakingOver(
  ingredient: Pick<Ingredient, 'name' | 'aliases'>,
  names: readonly string[],
): readonly string[] {
  const aliases = [...ingredient.aliases]
  const known = new Set([ingredient.name, ...aliases].map(matchKey))

  for (const name of names) {
    const key = matchKey(name)

    if (!known.has(key) && isVariantOf(name, ingredient.name)) {
      known.add(key)
      aliases.push(name)
    }
  }

  return aliases
}

export function mergeInRecipe(recipe: Recipe, { from, to }: IngredientMerge, at: number): Recipe {
  if (!usesIngredient(recipe, from)) {
    return recipe
  }

  return {
    ...recipe,
    lines: recipe.lines.map((line) =>
      line.ingredientId === from ? { ...line, ingredientId: to } : line,
    ),
    updatedAt: at,
  }
}

/**
 * `recipes` are the recipes as they were before the merge.
 *
 * When the two lines disagree — one ticked or struck off, the other not — the
 * merged line is one to buy: an item too many on the list is seen in the shop,
 * a missing one only back in the kitchen.
 */
export function mergeInList(
  list: ShoppingList,
  { from, to }: IngredientMerge,
  recipes: ReadonlyMap<RecipeId, Recipe>,
  at: number,
): ShoppingList {
  const both = [from, to]

  const isOnList = (id: IngredientId): boolean =>
    list.freeItems.some((item) => item.ingredientId === id) ||
    list.recipeEntries.some((entry) => {
      const recipe = recipes.get(entry.recipeId)
      return recipe !== undefined && usesIngredient(recipe, id) && contributesIngredient(entry, id)
    })

  const isMentioned =
    isOnList(from) ||
    checkedLineOf(list, ingredientLineKey(from)) !== null ||
    list.recipeEntries.some((entry) => !contributesIngredient(entry, from))

  if (!isMentioned) {
    return list
  }

  const recipeEntries = list.recipeEntries.map((entry) => {
    const excluded = entry.excludedIngredientIds ?? []

    if (!both.some((id) => excluded.includes(id))) {
      return entry
    }

    const recipe = recipes.get(entry.recipeId)
    const used = both.filter((id) => recipe !== undefined && usesIngredient(recipe, id))
    const staysExcluded = used.every((id) => excluded.includes(id))
    const others = excluded.filter((id) => !both.includes(id))

    return { ...entry, excludedIngredientIds: staysExcluded ? [...others, to] : others }
  })

  const checked = both
    .filter(isOnList)
    .map((id) => checkedLineOf(list, ingredientLineKey(id))?.quantities ?? null)
  const quantities = checked.flatMap((line) => line ?? [])
  const isChecked = checked.length > 0 && checked.every((line) => line !== null)
  const keys = both.map(ingredientLineKey)

  return {
    ...list,
    freeItems: list.freeItems.map((item) =>
      item.ingredientId === from ? { ...item, ingredientId: to } : item,
    ),
    recipeEntries,
    checkedLines: [
      ...list.checkedLines.filter((line) => !keys.includes(line.key)),
      ...(isChecked ? [{ key: ingredientLineKey(to), quantities: addQuantities(quantities) }] : []),
    ],
    // An archive from before closing times were stored is dated by `updatedAt`:
    // moving it would move the shopping trip to today.
    updatedAt: list.status === ShoppingListStatus.Archived ? list.updatedAt : at,
  }
}

/** Takes off what was typed for this ingredient, its tick included. */
export function withoutIngredient(
  list: ShoppingList,
  ingredientId: IngredientId,
  at: number,
): ShoppingList {
  assertMutable(list)

  return {
    ...list,
    freeItems: list.freeItems.filter((item) => item.ingredientId !== ingredientId),
    checkedLines: list.checkedLines.filter((line) => line.key !== ingredientLineKey(ingredientId)),
    updatedAt: at,
  }
}

function usesIngredient(recipe: Recipe, id: IngredientId): boolean {
  return recipe.lines.some((line) => line.ingredientId === id)
}

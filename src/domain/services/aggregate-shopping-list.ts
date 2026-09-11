import { Aisle } from '../model/aisle'
import type { AppSettings } from '../model/app-settings'
import type { IngredientId, RecipeId } from '../model/identifiers'
import type { Ingredient } from '../model/ingredient'
import { scaleFactor, type Recipe } from '../model/recipe'
import { snapshotOf, type ShoppingList } from '../model/shopping-list'
import type { Quantity, Unit } from '../model/unit'
import { matchKey } from '../text'
import { addQuantities, familyOf, toBaseValue } from '../units/convert'

/**
 * Turns a shopping list into the lines you actually read in the shop.
 * See SPEC.md §5.5. Pure: every input arrives as an argument.
 *
 * Quantities come out in their family's base unit (grams, millilitres, or the
 * count unit itself). Choosing a readable unit is `units/normalize.ts`, and
 * rendering it in French is `ui/format/quantity.ts`.
 */

/** Which recipe contributed what to a line, so the UI can show provenance. */
export interface LineSource {
  readonly recipeId: RecipeId
  readonly recipeName: string
  /** null when that recipe listed the ingredient without a quantity. */
  readonly quantity: Quantity | null
}

export interface AggregatedLine {
  /** Stable across adding and removing recipes, so ticks survive. */
  readonly key: string
  readonly ingredientId: IngredientId | null
  readonly label: string
  readonly aisle: Aisle
  readonly isPantryStaple: boolean
  /** Empty when nothing was quantified. One entry per unit family. */
  readonly quantities: readonly Quantity[]
  readonly hasUnspecifiedQuantity: boolean
  /** Empty for a pure free item. */
  readonly sources: readonly LineSource[]
  readonly fromFreeItem: boolean
  readonly isChecked: boolean
  /** What has been added since the line was ticked — the §5.5 "+200 g" badge. */
  readonly addedQuantities: readonly Quantity[]
}

export interface AggregateShoppingListInput {
  readonly list: ShoppingList
  readonly recipes: ReadonlyMap<RecipeId, Recipe>
  readonly ingredients: ReadonlyMap<IngredientId, Ingredient>
  readonly settings: AppSettings
}

export function ingredientLineKey(ingredientId: IngredientId): string {
  return `ingredient:${ingredientId}`
}

export function freeItemLineKey(freeItemId: string): string {
  return `free:${freeItemId}`
}

interface Group {
  readonly key: string
  readonly ingredientId: IngredientId | null
  readonly label: string
  readonly aisle: Aisle
  readonly isPantryStaple: boolean
  readonly quantities: Quantity[]
  hasUnspecifiedQuantity: boolean
  readonly sources: LineSource[]
  fromFreeItem: boolean
}

/** Positive part of `current` minus `baseline`, family by family. */
function quantitiesAdded(
  current: readonly Quantity[],
  baseline: readonly Quantity[],
): readonly Quantity[] {
  const before = new Map<string, number>()
  for (const quantity of baseline) {
    before.set(familyOf(quantity.unit), toBaseValue(quantity))
  }

  const added: Quantity[] = []
  for (const quantity of current) {
    const delta = toBaseValue(quantity) - (before.get(familyOf(quantity.unit)) ?? 0)
    if (delta > 0) {
      added.push({ value: delta, unit: quantity.unit })
    }
  }
  return added
}

export function aggregateShoppingList(
  input: AggregateShoppingListInput,
): readonly AggregatedLine[] {
  const { list, recipes, ingredients, settings } = input
  const groups = new Map<string, Group>()

  const groupFor = (ingredient: Ingredient): Group => {
    const key = ingredientLineKey(ingredient.id)
    const existing = groups.get(key)
    if (existing) {
      return existing
    }

    const created: Group = {
      key,
      ingredientId: ingredient.id,
      label: ingredient.name,
      aisle: ingredient.aisle,
      isPantryStaple: ingredient.isPantryStaple,
      quantities: [],
      hasUnspecifiedQuantity: false,
      sources: [],
      fromFreeItem: false,
    }
    groups.set(key, created)
    return created
  }

  // 1. Expand every recipe entry, scaled to the servings actually wanted.
  for (const entry of list.recipeEntries) {
    const recipe = recipes.get(entry.recipeId)
    if (!recipe) {
      continue
    }

    const factor = scaleFactor(recipe, entry.servings)

    for (const line of recipe.lines) {
      const ingredient = ingredients.get(line.ingredientId)
      // The ingredient no longer exists. §14.1 blocks deleting one that is in
      // use, so this only happens to data edited outside the app; there is
      // nothing to show but an id, so the line is dropped.
      if (!ingredient) {
        continue
      }

      const group = groupFor(ingredient)

      if (line.quantity === null || line.unit === null) {
        // Presence only: never scaled, per §5.5.
        group.hasUnspecifiedQuantity = true
        group.sources.push({ recipeId: recipe.id, recipeName: recipe.name, quantity: null })
        continue
      }

      const scaled: Quantity = { value: line.quantity * factor, unit: line.unit }
      group.quantities.push(scaled)
      group.sources.push({ recipeId: recipe.id, recipeName: recipe.name, quantity: scaled })
    }
  }

  // 3. Merge free items — resolved ones join their group, the rest stand alone.
  for (const item of list.freeItems) {
    const ingredient = item.ingredientId ? ingredients.get(item.ingredientId) : undefined

    if (ingredient) {
      const group = groupFor(ingredient)
      group.fromFreeItem = true
      if (item.quantity === null || item.unit === null) {
        group.hasUnspecifiedQuantity = true
      } else group.quantities.push({ value: item.quantity, unit: item.unit })
      continue
    }

    const key = freeItemLineKey(item.id)
    const quantities: Quantity[] =
      item.quantity !== null && item.unit !== null
        ? [{ value: item.quantity, unit: item.unit as Unit }]
        : []
    groups.set(key, {
      key,
      ingredientId: null,
      label: item.label,
      aisle: Aisle.Other,
      isPantryStaple: false,
      quantities,
      hasUnspecifiedQuantity: quantities.length === 0,
      sources: [],
      fromFreeItem: true,
    })
  }

  const aisleRank = new Map<Aisle, number>(settings.aisleOrder.map((aisle, at) => [aisle, at]))
  const rankOf = (aisle: Aisle) => aisleRank.get(aisle) ?? settings.aisleOrder.length

  return [...groups.values()]
    .filter((group) => {
      // 4. Pantry staples are hidden unless the user explicitly asked for one.
      if (!settings.hidePantryStaples) {
        return true
      }

      return !group.isPantryStaple || group.fromFreeItem
    })
    .map((group): AggregatedLine => {
      const quantities = addQuantities(group.quantities)
      const snapshot = snapshotOf(list, group.key)
      return {
        key: group.key,
        ingredientId: group.ingredientId,
        label: group.label,
        aisle: group.aisle,
        isPantryStaple: group.isPantryStaple,
        quantities,
        hasUnspecifiedQuantity: group.hasUnspecifiedQuantity,
        sources: group.sources,
        fromFreeItem: group.fromFreeItem,
        isChecked: list.checkedKeys.includes(group.key),
        addedQuantities: snapshot ? quantitiesAdded(quantities, snapshot.quantities) : [],
      }
    })
    .sort((a, b) => {
      // 5. Aisle order first, then alphabetically. Comparison runs on folded
      // labels so accents do not push "Épinards" to the end of the aisle.
      const byAisle = rankOf(a.aisle) - rankOf(b.aisle)
      if (byAisle !== 0) {
        return byAisle
      }

      const left = matchKey(a.label)
      const right = matchKey(b.label)
      if (left < right) {
        return -1
      }
      if (left > right) {
        return 1
      }

      return a.key < b.key ? -1 : 1
    })
}

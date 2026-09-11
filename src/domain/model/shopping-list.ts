import type { FreeItemId, IngredientId, RecipeId, ShoppingListId } from './identifiers'
import type { Unit } from './unit'

/** A recipe added to the list, with the servings actually wanted. */
export interface RecipeEntry {
  readonly recipeId: RecipeId
  readonly servings: number
  readonly addedAt: number
}

/**
 * A product typed straight into the list. `ingredientId` is set when quick-add
 * resolved the text against the catalogue; otherwise the item stands alone in
 * the `other` aisle.
 */
export interface FreeItem {
  readonly id: FreeItemId
  readonly label: string
  readonly quantity: number | null
  readonly unit: Unit | null
  readonly ingredientId?: IngredientId
  readonly addedAt: number
}

/**
 * One aggregate, always persisted whole (SPEC.md §5.2). No partial writes, so
 * atomicity stays inside the adapter and no transaction concept leaks into the
 * ports.
 */
export interface ShoppingList {
  readonly id: ShoppingListId
  readonly status: 'active' | 'archived'
  readonly recipeEntries: readonly RecipeEntry[]
  readonly freeItems: readonly FreeItem[]
  readonly checkedKeys: readonly string[]
  readonly createdAt: number
  readonly closedAt?: number
  readonly updatedAt: number
  readonly deletedAt?: number
}

export function isChecked(list: ShoppingList, lineKey: string): boolean {
  return list.checkedKeys.includes(lineKey)
}

/** Returns a new list with the line ticked or unticked. Entities are immutable. */
export function withLineChecked(
  list: ShoppingList,
  lineKey: string,
  checked: boolean,
  at: number,
): ShoppingList {
  if (isChecked(list, lineKey) === checked) return list
  return {
    ...list,
    checkedKeys: checked
      ? [...list.checkedKeys, lineKey]
      : list.checkedKeys.filter((key) => key !== lineKey),
    updatedAt: at,
  }
}

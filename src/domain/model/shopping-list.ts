import type { FreeItemId, IngredientId, RecipeId, ShoppingListId } from './identifiers'
import type { Quantity, Unit } from './unit'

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

export enum ShoppingListStatus {
  /** The list being filled right now. There is at most one. */
  Active = 'active',
  /** Closed by "Terminer les courses"; it is what statistics count. */
  Archived = 'archived',
}

/**
 * What a line held, in base units, when it was ticked. See SPEC.md §5.5: adding
 * a recipe that needs 200 g more of something already ticked must not silently
 * untick it — it shows a discreet "+200 g" badge instead, and dismissing the
 * badge re-takes the snapshot. Comparing against a snapshot rather than against
 * a tick timestamp also catches a servings change, not only an added recipe.
 */
export interface LineSnapshot {
  readonly key: string
  readonly quantities: readonly Quantity[]
}

/**
 * One aggregate, always persisted whole (SPEC.md §5.2). No partial writes, so
 * atomicity stays inside the adapter and no transaction concept leaks into the
 * ports.
 */
export interface ShoppingList {
  readonly id: ShoppingListId
  readonly status: ShoppingListStatus
  readonly recipeEntries: readonly RecipeEntry[]
  readonly freeItems: readonly FreeItem[]
  readonly checkedKeys: readonly string[]
  readonly checkedSnapshots: readonly LineSnapshot[]
  readonly createdAt: number
  readonly closedAt?: number
  readonly updatedAt: number
  readonly deletedAt?: number
}

export function isChecked(list: ShoppingList, lineKey: string): boolean {
  return list.checkedKeys.includes(lineKey)
}

/**
 * Returns a new list with the line ticked or unticked. Entities are immutable.
 * Ticking records what the line held, so a later increase can be shown as a
 * badge; unticking drops the snapshot with it.
 */
export function withLineChecked(
  list: ShoppingList,
  lineKey: string,
  checked: boolean,
  quantities: readonly Quantity[],
  at: number,
): ShoppingList {
  if (isChecked(list, lineKey) === checked) {
    return list
  }

  const others = list.checkedSnapshots.filter((snapshot) => snapshot.key !== lineKey)
  return {
    ...list,
    checkedKeys: checked
      ? [...list.checkedKeys, lineKey]
      : list.checkedKeys.filter((key) => key !== lineKey),
    checkedSnapshots: checked ? [...others, { key: lineKey, quantities }] : others,
    updatedAt: at,
  }
}

/** Accepts the current quantities as the new baseline, hiding the badge. */
export function withQuantityBadgeDismissed(
  list: ShoppingList,
  lineKey: string,
  quantities: readonly Quantity[],
  at: number,
): ShoppingList {
  if (!isChecked(list, lineKey)) {
    return list
  }

  return {
    ...list,
    checkedSnapshots: [
      ...list.checkedSnapshots.filter((snapshot) => snapshot.key !== lineKey),
      { key: lineKey, quantities },
    ],
    updatedAt: at,
  }
}

export function snapshotOf(list: ShoppingList, lineKey: string): LineSnapshot | null {
  return list.checkedSnapshots.find((snapshot) => snapshot.key === lineKey) ?? null
}

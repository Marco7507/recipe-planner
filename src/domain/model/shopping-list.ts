import { ArchivedListError } from '../errors'
import { isTimestamp } from '../timestamp'
import type { FreeItemId, IngredientId, RecipeId, ShoppingListId } from './identifiers'
import type { Quantity, Unit } from './unit'

export enum ShoppingListStatus {
  /** The list being filled right now. There is at most one. */
  Active = 'active',
  /** Closed by "Terminer les courses"; it is what the statistics count. */
  Archived = 'archived',
}

/** A recipe added to the list, with the servings actually wanted. */
export interface RecipeEntry {
  readonly recipeId: RecipeId
  readonly servings: number
  readonly addedAt: number
  /**
   * Ingredients of this recipe the user struck off the list — the onions they
   * already have. Deleting one line must not take the whole dish with it, so
   * the exclusion is recorded on the entry and the dish stays.
   */
  readonly excludedIngredientIds?: readonly IngredientId[]
}

/** Whether this entry still puts `ingredientId` on the list. */
export function contributesIngredient(entry: RecipeEntry, ingredientId: IngredientId): boolean {
  return !(entry.excludedIngredientIds ?? []).includes(ingredientId)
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
 * A ticked line, and what it held when it was ticked.
 *
 * The quantities are the baseline for the "+200 g" badge of SPEC.md §5.5:
 * adding a recipe that needs more of something already ticked must not silently
 * untick it. Comparing against a snapshot rather than against a tick timestamp
 * also catches a servings change, not only an added recipe.
 *
 * Tick state and baseline are one record on purpose: two parallel arrays can
 * disagree, and there is no meaning to a key without a baseline.
 */
export interface CheckedLine {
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
  readonly checkedLines: readonly CheckedLine[]
  readonly createdAt: number
  readonly closedAt?: number
  readonly updatedAt: number
  readonly deletedAt?: number
}

/** Older archives may not have a closing timestamp, or may predate validation. */
export function archiveDate(list: ShoppingList): number | null {
  if (isTimestamp(list.closedAt)) {
    return list.closedAt
  }

  return isTimestamp(list.updatedAt) ? list.updatedAt : null
}

export function compareArchiveDates(a: ShoppingList, b: ShoppingList): number {
  return (archiveDate(b) ?? Number.MIN_SAFE_INTEGER) - (archiveDate(a) ?? Number.MIN_SAFE_INTEGER)
}

/**
 * Guards the one transition that must not run backwards. Everything that
 * changes a list goes through the active one, so this should never fire — which
 * is exactly why it is worth stating: the invariant stops depending on every
 * future caller remembering it.
 */
export function assertMutable(list: ShoppingList): void {
  if (list.status === ShoppingListStatus.Archived) {
    throw new ArchivedListError()
  }
}

export function isChecked(list: ShoppingList, lineKey: string): boolean {
  return list.checkedLines.some((line) => line.key === lineKey)
}

export function checkedLineOf(list: ShoppingList, lineKey: string): CheckedLine | null {
  return list.checkedLines.find((line) => line.key === lineKey) ?? null
}

/**
 * Returns a new list with the line ticked or unticked. Entities are immutable.
 * Ticking records what the line held; unticking drops the record with it.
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

  const others = list.checkedLines.filter((line) => line.key !== lineKey)

  return {
    ...list,
    checkedLines: checked ? [...others, { key: lineKey, quantities }] : others,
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
    checkedLines: [
      ...list.checkedLines.filter((line) => line.key !== lineKey),
      { key: lineKey, quantities },
    ],
    updatedAt: at,
  }
}

/**
 * Drops ticks whose line no longer exists — the recipe that put it there was
 * removed, or the item was deleted. Without this, a list accumulates records
 * for lines nobody can see, and reviving the same line would revive a tick the
 * user never made.
 */
export function withStaleChecksRemoved(
  list: ShoppingList,
  liveKeys: ReadonlySet<string>,
  at: number,
): ShoppingList {
  const kept = list.checkedLines.filter((line) => liveKeys.has(line.key))

  if (kept.length === list.checkedLines.length) {
    return list
  }

  return { ...list, checkedLines: kept, updatedAt: at }
}

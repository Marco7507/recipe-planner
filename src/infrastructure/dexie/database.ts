import Dexie, { liveQuery, type Table } from 'dexie'
import type { AppSettings } from '../../domain/model/app-settings'
import type { CookLog } from '../../domain/model/cook-log'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Recipe } from '../../domain/model/recipe'
import type { CheckedLine, ShoppingList } from '../../domain/model/shopping-list'
import type { Observer, StoredPhoto, Subscribable, Subscription } from '../../application/ports'

/**
 * The one place that knows how data is stored. See SPEC.md §6.3: domain
 * entities go in as they are — plain immutable objects of primitives, arrays
 * and nested plain objects, which is exactly what structured clone accepts.
 * There is no record type and no mapper, because the mapping would be the
 * identity function.
 */

/** Settings are a single document under a fixed key, so the entity needs no id. */
export const SETTINGS_KEY = 'app'

export class RecipePlannerDatabase extends Dexie {
  declare recipes: Table<Recipe, string>
  declare ingredients: Table<Ingredient, string>
  declare shoppingLists: Table<ShoppingList, string>
  declare cookLogs: Table<CookLog, string>
  declare settings: Table<AppSettings, string>
  declare photos: Table<StoredPhoto, string>

  // The IndexedDB name predates the app's rename to Popote and must never
  // change: a new name opens an empty database, and every recipe and list on
  // the phone would look gone.
  constructor(name = 'recipe-planner') {
    super(name)

    // Versions start at 1 so later schema changes are painless (§14.7).
    this.version(1).stores({
      recipes: 'id, name, createdAt, updatedAt, deletedAt, *tags',
      ingredients: 'id, name, aisle, updatedAt, deletedAt',
      shoppingLists: 'id, status, createdAt, updatedAt, deletedAt',
      cookLogs: 'id, recipeId, at, updatedAt, deletedAt',
      // No key path: the value is the AppSettings entity itself.
      settings: '',
      photos: 'id',
    })

    /**
     * v2 merges a list's `checkedKeys` and `checkedSnapshots` into one
     * `checkedLines` array. Two parallel arrays could disagree — a key with no
     * baseline, a baseline with no key — and nothing but convention kept them
     * together.
     */
    this.version(2)
      .stores({})
      .upgrade((transaction) =>
        transaction
          .table<LegacyShoppingList>('shoppingLists')
          .toCollection()
          .modify((list) => {
            if (list.checkedLines) {
              return
            }

            const baselines = new Map(
              (list.checkedSnapshots ?? []).map((snapshot) => [snapshot.key, snapshot.quantities]),
            )

            list.checkedLines = (list.checkedKeys ?? []).map((key) => ({
              key,
              quantities: baselines.get(key) ?? [],
            }))

            delete list.checkedKeys
            delete list.checkedSnapshots
          }),
      )

    /** v3 drops the address of the import proxy, a feature the app no longer has. */
    this.version(3)
      .stores({})
      .upgrade((transaction) =>
        transaction
          .table<LegacyAppSettings>('settings')
          .toCollection()
          .modify((settings) => {
            delete settings.importProxyUrl
          }),
      )
  }
}

/** The v1 shape of a shopping list, as the upgrade above still finds it. */
interface LegacyShoppingList extends ShoppingList {
  checkedKeys?: readonly string[]
  checkedSnapshots?: readonly CheckedLine[]
  checkedLines: CheckedLine[]
}

/** The settings before v3, as the upgrade above still finds them. */
interface LegacyAppSettings extends AppSettings {
  importProxyUrl?: string | null
}

/** Records a repository read must never hand back. */
export function isLive<T extends { deletedAt?: number }>(record: T): boolean {
  return record.deletedAt === undefined
}

/**
 * Dexie's `liveQuery` already emits on every relevant write, so the adapter is
 * a thin wrapper rather than a cache of its own.
 */
export function observeQuery<T>(query: () => Promise<T>): Subscribable<T> {
  const observable = liveQuery(query)
  return {
    subscribe(observer: Observer<T>): Subscription {
      return observable.subscribe({
        next: (value) => observer.next(value),
        error: (cause: unknown) => observer.error?.(cause),
      })
    },
  }
}

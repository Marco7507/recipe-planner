import type { ShoppingListRepository } from '../../application/ports'
import type { ShoppingListId } from '../../domain/model/identifiers'
import {
  compareArchiveDates,
  ShoppingListStatus,
  type ShoppingList,
} from '../../domain/model/shopping-list'
import { isLive, observeQuery, type RecipePlannerDatabase } from './database'

export function createDexieShoppingListRepository(
  db: RecipePlannerDatabase,
): ShoppingListRepository {
  const findAll = async (): Promise<readonly ShoppingList[]> =>
    (await db.shoppingLists.toArray()).filter(isLive)

  /**
   * There is at most one active list. Should two ever exist — a restored backup,
   * a future sync conflict — the most recent one wins, deterministically.
   */
  const getActive = async (): Promise<ShoppingList | null> => {
    const active = (await findAll()).filter((list) => list.status === ShoppingListStatus.Active)
    return active.sort((a, b) => b.createdAt - a.createdAt)[0] ?? null
  }

  return {
    getActive,

    async findById(id: ShoppingListId): Promise<ShoppingList | null> {
      const found = await db.shoppingLists.get(id)
      return found && isLive(found) ? found : null
    },

    async findArchived(limit: number): Promise<readonly ShoppingList[]> {
      const lists = await findAll()
      return lists
        .filter((list) => list.status === ShoppingListStatus.Archived)
        .sort(compareArchiveDates)
        .slice(0, limit)
    },

    findAll,

    /** The whole aggregate in one write, so a nested array can never be lost. */
    async save(list: ShoppingList): Promise<void> {
      await db.shoppingLists.put(list)
    },

    async complete(archived, next, logs): Promise<void> {
      // The service queue serializes commands; this transaction also rolls back
      // earlier writes if the browser fails to save any list or cooking record.
      await db.transaction('rw', db.shoppingLists, db.cookLogs, async () => {
        await db.shoppingLists.put(archived)
        await db.shoppingLists.put(next)

        if (logs.length > 0) {
          await db.cookLogs.bulkAdd([...logs])
        }
      })
    },

    observeActive() {
      return observeQuery(getActive)
    },

    observeAll() {
      return observeQuery(findAll)
    },
  }
}

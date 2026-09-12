import type { DataSnapshot, SnapshotStore } from '../../application/ports'
import { SETTINGS_KEY, type RecipePlannerDatabase } from './database'

/**
 * The whole dataset, read and replaced in one transaction.
 *
 * Reads are raw: unlike the repositories, this one keeps soft-deleted records,
 * because a backup that forgets a deletion resurrects it on the next device.
 */
export function createDexieSnapshotStore(db: RecipePlannerDatabase): SnapshotStore {
  const everyTable = [
    db.recipes,
    db.ingredients,
    db.shoppingLists,
    db.cookLogs,
    db.photos,
    db.settings,
  ]

  return {
    async read(): Promise<DataSnapshot> {
      return db.transaction('r', everyTable, async () => ({
        recipes: await db.recipes.toArray(),
        ingredients: await db.ingredients.toArray(),
        shoppingLists: await db.shoppingLists.toArray(),
        cookLogs: await db.cookLogs.toArray(),
        settings: (await db.settings.get(SETTINGS_KEY)) ?? null,
        photos: await db.photos.toArray(),
      }))
    },

    async replaceAll(snapshot: DataSnapshot): Promise<void> {
      await db.transaction('rw', everyTable, async () => {
        await Promise.all(everyTable.map((table) => table.clear()))

        await db.recipes.bulkPut([...snapshot.recipes])
        await db.ingredients.bulkPut([...snapshot.ingredients])
        await db.shoppingLists.bulkPut([...snapshot.shoppingLists])
        await db.cookLogs.bulkPut([...snapshot.cookLogs])
        await db.photos.bulkPut([...snapshot.photos])

        if (snapshot.settings) {
          await db.settings.put(snapshot.settings, SETTINGS_KEY)
        }
      })
    },
  }
}

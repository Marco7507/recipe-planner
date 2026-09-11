import type { DatabaseMaintenance } from '../../application/ports'
import { SETTINGS_KEY, type RecipePlannerDatabase } from './database'

/**
 * Whole-database housekeeping. Tombstones are hard-deleted once they are old
 * enough that no offline client could still need them (§14.8), and `clearAll`
 * exists for restoring a backup over the current data.
 */
export function createDexieDatabaseMaintenance(db: RecipePlannerDatabase): DatabaseMaintenance {
  return {
    async purgeTombstones(deletedBefore: number): Promise<void> {
      const purgeable = <T extends { deletedAt?: number }>(record: T) =>
        record.deletedAt !== undefined && record.deletedAt < deletedBefore

      await db.transaction(
        'rw',
        db.recipes,
        db.ingredients,
        db.shoppingLists,
        db.cookLogs,
        async () => {
          await db.recipes.filter(purgeable).delete()
          await db.ingredients.filter(purgeable).delete()
          await db.shoppingLists.filter(purgeable).delete()
          await db.cookLogs.filter(purgeable).delete()
        },
      )
    },

    async clearAll(): Promise<void> {
      // Dexie's typed transaction helper tops out at five tables, so the whole
      // set is passed as an array.
      await db.transaction(
        'rw',
        [db.recipes, db.ingredients, db.shoppingLists, db.cookLogs, db.photos, db.settings],
        async () => {
          await Promise.all([
            db.recipes.clear(),
            db.ingredients.clear(),
            db.shoppingLists.clear(),
            db.cookLogs.clear(),
            db.photos.clear(),
            db.settings.delete(SETTINGS_KEY),
          ])
        },
      )
    },
  }
}

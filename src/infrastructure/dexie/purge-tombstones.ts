import type { RecipePlannerDatabase } from './database'

/**
 * Hard-deletes records whose tombstone is old enough that no offline client
 * could still need it (SPEC.md §14.8).
 *
 * Not a port: nothing outside this layer knows what a tombstone is, and the
 * composition root calls it directly on start-up. Expressing it as an
 * application-level capability would have been a mechanism dressed as an
 * intention.
 */
export async function purgeTombstones(
  db: RecipePlannerDatabase,
  deletedBefore: number,
): Promise<void> {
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
}

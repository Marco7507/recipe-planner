import { afterEach } from 'vitest'
import { RecipePlannerDatabase } from '../../src/infrastructure/dexie/database'

/**
 * A fresh database per test, deleted afterwards. `fake-indexeddb` keeps them in
 * memory, so this is both fast and genuinely isolated.
 */

const opened: RecipePlannerDatabase[] = []

afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.delete()))
})

export async function createTestDatabase(): Promise<RecipePlannerDatabase> {
  const db = new RecipePlannerDatabase(`test-${Math.random().toString(36).slice(2)}`)
  await db.open()
  opened.push(db)
  return db
}

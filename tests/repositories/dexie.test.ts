import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { createDexieCookLogRepository } from '../../src/infrastructure/dexie/cook-log-repository'
import { RecipePlannerDatabase } from '../../src/infrastructure/dexie/database'
import { createDexieIngredientRepository } from '../../src/infrastructure/dexie/ingredient-repository'
import { createDexieDatabaseMaintenance } from '../../src/infrastructure/dexie/maintenance'
import { createDexiePhotoStore } from '../../src/infrastructure/dexie/photo-store'
import { createDexieRecipeRepository } from '../../src/infrastructure/dexie/recipe-repository'
import { createDexieSettingsRepository } from '../../src/infrastructure/dexie/settings-repository'
import { createDexieShoppingListRepository } from '../../src/infrastructure/dexie/shopping-list-repository'
import { describeCookLogRepository } from './cook-log-repository.suite'
import { describeIngredientRepository } from './ingredient-repository.suite'
import { describePhotoStore } from './photo-store.suite'
import { describeRecipeRepository, aRecipe } from './recipe-repository.suite'
import { describeSettingsRepository } from './settings-repository.suite'
import { describeShoppingListRepository } from './shopping-list-repository.suite'
import { Aisle } from '../../src/domain/model/aisle'

/**
 * The suites of §11.3 pointed at the Dexie adapters running on fake-indexeddb —
 * fast, deterministic, and the acceptance criteria a future remote adapter will
 * have to meet.
 */

const databases: RecipePlannerDatabase[] = []
let counter = 0

export async function createTestDatabase(): Promise<RecipePlannerDatabase> {
  counter += 1
  const db = new RecipePlannerDatabase(`test-${counter}-${Math.random().toString(36).slice(2)}`)
  await db.open()
  databases.push(db)
  return db
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.delete()))
})

describeRecipeRepository('DexieRecipeRepository', async () =>
  createDexieRecipeRepository(await createTestDatabase()),
)
describeIngredientRepository('DexieIngredientRepository', async () =>
  createDexieIngredientRepository(await createTestDatabase()),
)
describeShoppingListRepository('DexieShoppingListRepository', async () =>
  createDexieShoppingListRepository(await createTestDatabase()),
)
describeCookLogRepository('DexieCookLogRepository', async () =>
  createDexieCookLogRepository(await createTestDatabase()),
)
describeSettingsRepository('DexieSettingsRepository', async () =>
  createDexieSettingsRepository(await createTestDatabase()),
)
describePhotoStore('DexiePhotoStore', async () => createDexiePhotoStore(await createTestDatabase()))

describe('DexieDatabaseMaintenance', () => {
  it('hard-deletes tombstones older than the cutoff, and nothing else', async () => {
    const db = await createTestDatabase()
    const recipes = createDexieRecipeRepository(db)
    const maintenance = createDexieDatabaseMaintenance(db)

    await recipes.saveAll([aRecipe('old'), aRecipe('recent'), aRecipe('alive')])
    await recipes.softDelete('old', 1000)
    await recipes.softDelete('recent', 9000)

    await maintenance.purgeTombstones(5000)

    expect((await db.recipes.toArray()).map((recipe) => recipe.id).sort()).toEqual([
      'alive',
      'recent',
    ])
  })

  it('wipes every table, which is what restoring a backup needs', async () => {
    const db = await createTestDatabase()
    await createDexieRecipeRepository(db).save(aRecipe('r1'))
    await createDexieSettingsRepository(db).save({
      aisleOrder: [Aisle.Produce],
      defaultServings: 2,
      hidePantryStaples: true,
      importProxyUrl: null,
      seedVersion: 1,
      updatedAt: 0,
    })

    await createDexieDatabaseMaintenance(db).clearAll()

    expect(await db.recipes.count()).toBe(0)
    expect(await createDexieSettingsRepository(db).get()).toBeNull()
  })
})

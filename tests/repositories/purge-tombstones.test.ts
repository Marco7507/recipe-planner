import { beforeEach, describe, expect, it } from 'vitest'
import type { RecipePlannerDatabase } from '../../src/infrastructure/dexie/database'
import { purgeTombstones } from '../../src/infrastructure/dexie/purge-tombstones'
import { createTestDatabase } from '../support/database'
import { aCookLog, aList, anIngredient, aRecipe } from '../support/entities'

describe('purgeTombstones', () => {
  let db: RecipePlannerDatabase

  beforeEach(async () => {
    db = await createTestDatabase()
  })

  it('hard-deletes records deleted before the cutoff, and nothing else', async () => {
    await db.recipes.bulkPut([
      aRecipe('old', { deletedAt: 1000 }),
      aRecipe('recent', { deletedAt: 9000 }),
      aRecipe('alive'),
    ])

    await purgeTombstones(db, 5000)

    expect((await db.recipes.toArray()).map((recipe) => recipe.id).sort()).toEqual([
      'alive',
      'recent',
    ])
  })

  it('sweeps every table that carries tombstones', async () => {
    await db.ingredients.put(anIngredient('i1', { deletedAt: 10 }))
    await db.shoppingLists.put(aList('l1', { deletedAt: 10 }))
    await db.cookLogs.put(aCookLog('c1', { deletedAt: 10 }))

    await purgeTombstones(db, 5000)

    expect(await db.ingredients.count()).toBe(0)
    expect(await db.shoppingLists.count()).toBe(0)
    expect(await db.cookLogs.count()).toBe(0)
  })

  it('does nothing to a database with no tombstones', async () => {
    await db.recipes.put(aRecipe('r1'))
    await purgeTombstones(db, Date.now())
    expect(await db.recipes.count()).toBe(1)
  })
})

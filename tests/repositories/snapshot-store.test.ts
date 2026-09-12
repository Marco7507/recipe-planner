import { beforeEach, describe, expect, it } from 'vitest'
import type { SnapshotStore } from '../../src/application/ports'
import { Unit } from '../../src/domain/model/unit'
import { createDexieSettingsRepository } from '../../src/infrastructure/dexie/settings-repository'
import { createDexieSnapshotStore } from '../../src/infrastructure/dexie/snapshot-store'
import type { RecipePlannerDatabase } from '../../src/infrastructure/dexie/database'
import { createTestDatabase } from '../support/database'
import { aCookLog, aList, anIngredient, aRecipe, someSettings } from '../support/entities'

describe('DexieSnapshotStore', () => {
  let db: RecipePlannerDatabase
  let store: SnapshotStore

  beforeEach(async () => {
    db = await createTestDatabase()
    store = createDexieSnapshotStore(db)
  })

  const fill = async () => {
    await db.recipes.bulkPut([aRecipe('r1'), aRecipe('r2', { deletedAt: 500 })])
    await db.ingredients.put(anIngredient('i1'))
    await db.shoppingLists.put(aList('l1'))
    await db.cookLogs.put(aCookLog('c1'))
    await db.photos.put({ id: 'p1', blob: new Blob(['bytes'], { type: 'image/webp' }) })
    await createDexieSettingsRepository(db).save(someSettings({ defaultServings: 6 }))
  }

  it('reads everything, tombstones included', async () => {
    await fill()

    const snapshot = await store.read()

    // A backup that forgets a deletion resurrects it on the next device.
    expect(snapshot.recipes.map((recipe) => recipe.id).sort()).toEqual(['r1', 'r2'])
    expect(snapshot.ingredients).toHaveLength(1)
    expect(snapshot.shoppingLists).toHaveLength(1)
    expect(snapshot.cookLogs).toHaveLength(1)
    expect(snapshot.photos).toHaveLength(1)
    expect(snapshot.settings?.defaultServings).toBe(6)
  })

  it('reads an empty database without inventing anything', async () => {
    expect(await store.read()).toEqual({
      recipes: [],
      ingredients: [],
      shoppingLists: [],
      cookLogs: [],
      settings: null,
      photos: [],
    })
  })

  it('replaces everything it finds', async () => {
    await fill()

    await store.replaceAll({
      recipes: [aRecipe('fresh')],
      ingredients: [],
      shoppingLists: [],
      cookLogs: [],
      settings: someSettings({ defaultServings: 2 }),
      photos: [{ id: 'p2', blob: new Blob(['other'], { type: 'image/webp' }) }],
    })

    const snapshot = await store.read()

    expect(snapshot.recipes.map((recipe) => recipe.id)).toEqual(['fresh'])
    expect(snapshot.ingredients).toEqual([])
    expect(snapshot.shoppingLists).toEqual([])
    expect(snapshot.cookLogs).toEqual([])
    expect(snapshot.photos.map((photo) => photo.id)).toEqual(['p2'])
    expect(snapshot.settings?.defaultServings).toBe(2)
  })

  it('round-trips a photo byte for byte', async () => {
    await store.replaceAll({
      recipes: [],
      ingredients: [],
      shoppingLists: [],
      cookLogs: [],
      settings: null,
      photos: [{ id: 'p1', blob: new Blob(['image-bytes'], { type: 'image/webp' }) }],
    })

    const [photo] = (await store.read()).photos
    expect(await photo?.blob.text()).toBe('image-bytes')
  })

  it('leaves the database untouched when the replacement fails', async () => {
    await fill()

    // A Blob is not structured-cloneable once revoked; a plain function never is.
    const broken = { id: 'p3', blob: (() => undefined) as unknown as Blob }

    await expect(
      store.replaceAll({
        recipes: [aRecipe('fresh')],
        ingredients: [],
        shoppingLists: [],
        cookLogs: [],
        settings: null,
        photos: [broken],
      }),
    ).rejects.toThrow()

    // The transaction rolled back: the old data is still there, all of it.
    const snapshot = await store.read()
    expect(snapshot.recipes.map((recipe) => recipe.id).sort()).toEqual(['r1', 'r2'])
    expect(snapshot.ingredients).toHaveLength(1)
  })

  it('keeps the nested arrays of a list intact through a round trip', async () => {
    const list = aList('l1', {
      checkedLines: [{ key: 'ingredient:i1', quantities: [{ value: 400, unit: Unit.Gram }] }],
    })

    await store.replaceAll({
      recipes: [],
      ingredients: [],
      shoppingLists: [list],
      cookLogs: [],
      settings: null,
      photos: [],
    })

    expect((await store.read()).shoppingLists[0]).toEqual(list)
  })
})

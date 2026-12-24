import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { Unit } from '../../src/domain/model/unit'
import { RecipePlannerDatabase, SETTINGS_KEY } from '../../src/infrastructure/dexie/database'
import { createDexieSettingsRepository } from '../../src/infrastructure/dexie/settings-repository'
import { createDexieShoppingListRepository } from '../../src/infrastructure/dexie/shopping-list-repository'
import { someSettings } from '../support/entities'

/**
 * Schema upgrades are the one piece of infrastructure that cannot be tested by
 * using the app: by the time you notice, the data is already wrong.
 */

const databases: string[] = []

afterEach(async () => {
  await Promise.all(databases.splice(0).map((name) => Dexie.delete(name)))
})

/** Opens a v1 database and writes a list in the v1 shape, then closes it. */
async function seedVersionOne(name: string, list: Record<string, unknown>): Promise<void> {
  const legacy = new Dexie(name)
  legacy.version(1).stores({
    recipes: 'id, name, createdAt, updatedAt, deletedAt, *tags',
    ingredients: 'id, name, aisle, updatedAt, deletedAt',
    shoppingLists: 'id, status, createdAt, updatedAt, deletedAt',
    cookLogs: 'id, recipeId, at, updatedAt, deletedAt',
    settings: '',
    photos: 'id',
  })

  await legacy.open()
  await legacy.table('shoppingLists').put(list)
  legacy.close()
}

describe('the database name', () => {
  it('stays the one installed phones already hold, whatever the app is called', () => {
    const db = new RecipePlannerDatabase()

    expect(db.name).toBe('recipe-planner')

    db.close()
  })
})

describe('upgrading a shopping list from v1 to v2', () => {
  it('merges the ticked keys and their baselines into one array', async () => {
    const name = `migration-${Math.random().toString(36).slice(2)}`
    databases.push(name)

    await seedVersionOne(name, {
      id: 'l1',
      status: 'active',
      recipeEntries: [],
      freeItems: [],
      checkedKeys: ['ingredient:tomato', 'ingredient:onion'],
      checkedSnapshots: [{ key: 'ingredient:tomato', quantities: [{ value: 400, unit: 'g' }] }],
      createdAt: 1,
      updatedAt: 1,
    })

    const db = new RecipePlannerDatabase(name)
    await db.open()

    const migrated = await createDexieShoppingListRepository(db).findById('l1')

    expect(migrated?.checkedLines).toEqual([
      { key: 'ingredient:tomato', quantities: [{ value: 400, unit: Unit.Gram }] },
      // A tick with no baseline keeps its tick and starts from nothing, which
      // is the same as having been ticked while empty.
      { key: 'ingredient:onion', quantities: [] },
    ])
    expect('checkedKeys' in (migrated ?? {})).toBe(false)
    expect('checkedSnapshots' in (migrated ?? {})).toBe(false)

    db.close()
  })

  it('leaves a list that was never ticked alone', async () => {
    const name = `migration-${Math.random().toString(36).slice(2)}`
    databases.push(name)

    await seedVersionOne(name, {
      id: 'l1',
      status: 'archived',
      recipeEntries: [{ recipeId: 'r1', servings: 2, addedAt: 1 }],
      freeItems: [],
      checkedKeys: [],
      checkedSnapshots: [],
      createdAt: 1,
      updatedAt: 1,
      closedAt: 2,
    })

    const db = new RecipePlannerDatabase(name)
    await db.open()

    const migrated = await createDexieShoppingListRepository(db).findById('l1')

    expect(migrated?.checkedLines).toEqual([])
    expect(migrated?.recipeEntries).toHaveLength(1)

    db.close()
  })
})

describe('upgrading the settings from v2 to v3', () => {
  it('drops the import proxy and keeps everything else', async () => {
    const name = `migration-${Math.random().toString(36).slice(2)}`
    databases.push(name)

    const legacy = new Dexie(name)
    legacy.version(2).stores({ settings: '' })
    await legacy.open()
    await legacy
      .table('settings')
      .put(
        { ...someSettings({ defaultServings: 5 }), importProxyUrl: 'https://proxy.test' },
        SETTINGS_KEY,
      )
    legacy.close()

    const db = new RecipePlannerDatabase(name)
    await db.open()

    expect(await createDexieSettingsRepository(db).get()).toEqual(
      someSettings({ defaultServings: 5 }),
    )

    db.close()
  })
})

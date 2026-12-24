import { beforeEach, describe, expect, it } from 'vitest'
import { Aisle } from '../../src/domain/model/aisle'
import { createHarness, T0, type Harness } from './harness'

describe('backup-service', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  const fillDatabase = async () => {
    const recipe = await harness.recipeBook.save({
      name: 'Sauce tomate',
      ingredientText: '400 g tomates',
      steps: ['Cuire'],
    })
    await harness.shoppingList.addRecipe(recipe.id)
    await harness.recipeBook.logCooking(recipe.id, 3)
    await harness.catalog.updateSettings({ defaultServings: 6 })
    await harness.repositories.photos.put('photo-1', new Blob(['bytes'], { type: 'image/webp' }))
    return recipe
  }

  it('exports everything, photos included', async () => {
    await fillDatabase()
    const backup = JSON.parse(await harness.backup.exportToJson())

    expect(backup).toMatchObject({ formatVersion: 2, exportedAt: T0 })
    expect(backup.recipes).toHaveLength(1)
    expect(backup.ingredients).toHaveLength(1)
    expect(backup.shoppingLists).toHaveLength(1)
    expect(backup.cookLogs).toHaveLength(1)
    expect(backup.settings.defaultServings).toBe(6)
    expect(backup.photos).toEqual([{ id: 'photo-1', type: 'image/webp', data: btoa('bytes') }])
  })

  it('says what a backup holds before anything is overwritten', async () => {
    await fillDatabase()
    const json = await harness.backup.exportToJson()

    expect(await harness.backup.summarize(json)).toEqual({
      recipes: 1,
      ingredients: 1,
      shoppingLists: 1,
      cookLogs: 1,
      photos: 1,
    })
  })

  it('restores into a different database, byte for byte', async () => {
    const recipe = await fillDatabase()
    const json = await harness.backup.exportToJson()

    const restored = await createHarness()
    await restored.backup.importFromJson(json)

    expect(await restored.repositories.recipes.findAll()).toEqual(
      await harness.repositories.recipes.findAll(),
    )
    expect(await restored.repositories.ingredients.findAll()).toHaveLength(1)
    expect((await restored.repositories.lists.getActive())?.recipeEntries[0]?.recipeId).toBe(
      recipe.id,
    )
    expect((await restored.repositories.settings.get())?.defaultServings).toBe(6)
    expect(await (await restored.repositories.photos.get('photo-1'))?.text()).toBe('bytes')
  })

  it('restores an export that still carries the removed import proxy', async () => {
    await harness.catalog.updateSettings({ defaultServings: 4 })
    const older = JSON.parse(await harness.backup.exportToJson())
    older.settings.importProxyUrl = 'https://proxy.test'

    await harness.backup.importFromJson(JSON.stringify(older))

    const restored = await harness.repositories.settings.get()
    expect(restored?.defaultServings).toBe(4)
    expect(restored).not.toHaveProperty('importProxyUrl')
  })

  it('restores custom aisle names, order and removed defaults together', async () => {
    await harness.catalog.saveAisle('Vrac')
    await harness.catalog.saveAisle('Produits frais', Aisle.Dairy)
    await harness.catalog.deleteAisle(Aisle.Frozen)

    const restored = await createHarness()
    await restored.backup.importFromJson(await harness.backup.exportToJson())

    expect(await restored.repositories.settings.get()).toEqual(
      await harness.repositories.settings.get(),
    )
  })

  it('replaces what was there rather than merging into it', async () => {
    const empty = await harness.backup.exportToJson()
    await fillDatabase()

    await harness.backup.importFromJson(empty)

    expect(await harness.repositories.recipes.findAll()).toEqual([])
    expect(await harness.repositories.ingredients.findAll()).toEqual([])
    expect((await harness.repositories.snapshots.read()).photos).toEqual([])
  })

  it('upgrades the tick state of a list exported before it was one array', async () => {
    await fillDatabase()
    const backup = JSON.parse(await harness.backup.exportToJson())
    backup.formatVersion = 1
    const [list] = backup.shoppingLists
    delete list.checkedLines
    list.checkedKeys = ['ingredient:x']
    list.checkedSnapshots = [{ key: 'ingredient:x', quantities: [{ value: 2, unit: 'kg' }] }]

    await harness.backup.importFromJson(JSON.stringify(backup))

    const restored = await harness.repositories.lists.getActive()
    expect(restored?.checkedLines).toEqual([
      { key: 'ingredient:x', quantities: [{ value: 2, unit: 'kg' }] },
    ])
    expect(restored).not.toHaveProperty('checkedKeys')
    expect(await harness.repositories.settings.get()).not.toHaveProperty('aisleNames')
  })

  it('announces only the records you would see, not deleted ones', async () => {
    const recipe = await fillDatabase()
    await harness.recipeBook.delete(recipe.id)

    const summary = await harness.backup.summarize(await harness.backup.exportToJson())

    expect(summary.recipes).toBe(0)
  })

  it('refuses a file that is not JSON', async () => {
    await expect(harness.backup.importFromJson('{ nope')).rejects.toThrow('not valid JSON')
  })

  it('refuses JSON that is not a backup', async () => {
    await expect(harness.backup.importFromJson('{"hello":"world"}')).rejects.toThrow(
      'does not look like',
    )
  })

  it('refuses a backup from a newer version of the app', async () => {
    const backup = JSON.parse(await harness.backup.exportToJson())
    await expect(
      harness.backup.importFromJson(JSON.stringify({ ...backup, formatVersion: 99 })),
    ).rejects.toThrow('newer version')
  })

  it.each([9e15, 'bad timestamp', null])(
    'rejects a corrupt archived date before previewing or replacing any data (%s)',
    async (closedAt) => {
      await fillDatabase()
      await harness.shoppingList.completeShopping()
      const original = await harness.backup.exportToJson()
      const file = JSON.parse(original)
      file.shoppingLists.find((list: { status: string }) => list.status === 'archived').closedAt =
        closedAt
      file.recipes[0].name = 'This must not replace the live recipe'
      const json = JSON.stringify(file)

      await expect(harness.backup.summarize(json)).rejects.toThrow('invalid shopping list date')
      await expect(harness.backup.importFromJson(json)).rejects.toThrow(
        'invalid shopping list date',
      )
      expect(await harness.backup.exportToJson()).toBe(original)
    },
  )

  it('leaves the database untouched when the file is rejected', async () => {
    await fillDatabase()
    await expect(harness.backup.importFromJson('nonsense')).rejects.toThrow()
    expect(await harness.repositories.recipes.findAll()).toHaveLength(1)
  })
})

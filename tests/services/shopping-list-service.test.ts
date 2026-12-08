import { beforeEach, describe, expect, it } from 'vitest'
import type { AggregatedLine } from '../../src/domain/services/aggregate-shopping-list'
import { collect, waitFor, waitForCount } from '../support/streams'
import { createHarness, DAY, T0, type Harness } from './harness'

describe('shopping-list-service', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  const lineFor = (lines: readonly AggregatedLine[], label: string) =>
    lines.find((line) => line.label === label)

  const aRecipe = async (name: string, ingredientText: string, servings = 4) =>
    harness.recipeBook.save({ name, servings, ingredientText })

  describe('quick-add', () => {
    it('adds a free item, creating the ingredient it did not know', async () => {
      await harness.shoppingList.addFreeItem('2 kg pommes de terre')

      const [ingredient] = await harness.repositories.ingredients.findAll()
      expect(ingredient).toMatchObject({
        name: 'pommes de terre',
        aisle: 'produce',
        defaultUnit: 'kg',
        isAisleInferred: true,
      })

      const list = await harness.repositories.lists.getActive()
      expect(list?.freeItems).toEqual([
        {
          id: expect.any(String),
          label: 'pommes de terre',
          quantity: 2,
          unit: 'kg',
          ingredientId: ingredient?.id,
          addedAt: T0,
        },
      ])
    })

    it('files an unknown product in the aisle its name suggests', async () => {
      await harness.shoppingList.addFreeItem('papier toilette')
      const [ingredient] = await harness.repositories.ingredients.findAll()
      expect(ingredient).toMatchObject({ name: 'papier toilette', aisle: 'household' })
    })

    it('reuses the ingredient the second time, rather than creating a twin', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      await harness.shoppingList.addFreeItem('3 tomates')
      expect(await harness.repositories.ingredients.findAll()).toHaveLength(1)
    })

    it('accepts an item with no quantity at all', async () => {
      await harness.shoppingList.addFreeItem('basilic')
      const list = await harness.repositories.lists.getActive()
      expect(list?.freeItems[0]).toMatchObject({ quantity: null, unit: null })
    })

    it('ignores an empty input', async () => {
      await harness.shoppingList.addFreeItem('   ')
      expect(await harness.repositories.lists.getActive()).toBeNull()
    })

    it('removes a free item', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      const list = await harness.repositories.lists.getActive()
      await harness.shoppingList.removeFreeItem(list?.freeItems[0]?.id ?? '')
      expect((await harness.repositories.lists.getActive())?.freeItems).toEqual([])
    })
  })

  describe('recipes on the list', () => {
    it('adds a recipe at the default servings and aggregates its ingredients', async () => {
      const recipe = await aRecipe('Sauce tomate', '400 g tomates\n1 oignon')
      await harness.shoppingList.addRecipe(recipe.id)

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 2)

      const view = stream.values.at(-1)
      expect(view?.entries[0]?.entry.servings).toBe(2)
      expect(lineFor(view?.lines ?? [], 'tomates')?.quantities).toEqual([{ value: 200, unit: 'g' }])
      stream.unsubscribe()
    })

    it('adds the same recipe only once', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.shoppingList.addRecipe(recipe.id)
      expect((await harness.repositories.lists.getActive())?.recipeEntries).toHaveLength(1)
    })

    it('ignores a recipe that does not exist', async () => {
      await harness.shoppingList.addRecipe('ghost')
      expect(await harness.repositories.lists.getActive()).toBeNull()
    })

    it('scales when the servings change, in half steps and never below a half', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id, 4)
      await harness.shoppingList.changeEntryServings(recipe.id, 6)

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(
        () => lineFor(stream.values.at(-1)?.lines ?? [], 'tomates')?.quantities[0]?.value === 600,
      )

      await harness.shoppingList.changeEntryServings(recipe.id, 0.2)
      await waitFor(() => stream.values.at(-1)?.entries[0]?.entry.servings === 0.5)
      stream.unsubscribe()
    })

    it('removes a recipe and its contribution with it', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.shoppingList.removeRecipe(recipe.id)

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitForCount(stream.values, 1)
      expect(stream.values.at(-1)?.lines).toEqual([])
      stream.unsubscribe()
    })
  })

  describe('ticking lines', () => {
    it('keeps a ticked line ticked and shows what a second recipe added', async () => {
      const sauce = await aRecipe('Sauce', '400 g tomates')
      const gratin = await aRecipe('Gratin', '200 g tomates', 2)
      await harness.shoppingList.addRecipe(sauce.id, 4)

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 1)
      const key = stream.values.at(-1)?.lines[0]?.key ?? ''

      await harness.shoppingList.toggleLineChecked(key, true)
      await waitFor(() => stream.values.at(-1)?.checkedCount === 1)

      await harness.shoppingList.addRecipe(gratin.id, 2)
      await waitFor(() => (stream.values.at(-1)?.lines[0]?.addedQuantities.length ?? 0) === 1)

      const line = stream.values.at(-1)?.lines[0]
      expect(line?.isChecked).toBe(true)
      expect(line?.addedQuantities).toEqual([{ value: 200, unit: 'g' }])

      await harness.shoppingList.dismissQuantityBadge(key)
      await waitFor(() => (stream.values.at(-1)?.lines[0]?.addedQuantities.length ?? 0) === 0)
      expect(stream.values.at(-1)?.lines[0]?.isChecked).toBe(true)
      stream.unsubscribe()
    })

    it('unticks a line and forgets its baseline', async () => {
      await harness.shoppingList.addFreeItem('400 g tomates')
      const list = await harness.repositories.lists.getActive()
      const key = `ingredient:${list?.freeItems[0]?.ingredientId ?? ''}`

      await harness.shoppingList.toggleLineChecked(key, true)
      await harness.shoppingList.toggleLineChecked(key, false)

      const updated = await harness.repositories.lists.getActive()
      expect(updated?.checkedLines).toEqual([])
    })

    it('removes one line and keeps the dish, with its other ingredients', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates\n1 oignon')
      await harness.shoppingList.addRecipe(recipe.id)

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 2)
      const key = lineFor(stream.values.at(-1)?.lines ?? [], 'tomates')?.key ?? ''

      await harness.shoppingList.removeLine(key)
      await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 1)

      expect(stream.values.at(-1)?.lines.map((line) => line.label)).toEqual(['oignon'])
      expect(stream.values.at(-1)?.entries.map((entry) => entry.recipe?.name)).toEqual(['Sauce'])
      stream.unsubscribe()
    })

    it('strikes a shared line off every dish that needed it, and only that line', async () => {
      const crepes = await aRecipe('Crêpes', '50 cl lait\n3 œufs')
      const croque = await aRecipe('Croque', '20 cl lait\n4 tranches pain de mie')
      await harness.shoppingList.addRecipe(crepes.id)
      await harness.shoppingList.addRecipe(croque.id)
      await harness.shoppingList.addFreeItem('1 l lait')

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 3)
      const key = lineFor(stream.values.at(-1)?.lines ?? [], 'lait')?.key ?? ''

      await harness.shoppingList.removeLine(key)
      await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 2)

      const view = stream.values.at(-1)
      expect(view?.lines.map((line) => line.label).sort()).toEqual(['pain de mie', 'œufs'])
      expect(view?.entries).toHaveLength(2)
      expect(view?.list?.freeItems).toEqual([])
      stream.unsubscribe()
    })

    it('puts back exactly what was removed when the removal is undone', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates\n1 oignon')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.shoppingList.addFreeItem('200 g tomates')

      const before = await harness.repositories.lists.getActive()
      const key = `ingredient:${before?.freeItems[0]?.ingredientId ?? ''}`
      await harness.shoppingList.toggleLineChecked(key, true)
      const ticked = await harness.repositories.lists.getActive()

      const removed = await harness.shoppingList.removeLine(key)
      expect(removed).not.toBeNull()
      await harness.shoppingList.restoreLine(removed!)

      const after = await harness.repositories.lists.getActive()
      expect(after?.recipeEntries).toEqual(ticked?.recipeEntries)
      expect(after?.freeItems).toEqual(ticked?.freeItems)
      expect(after?.checkedLines).toEqual(ticked?.checkedLines)
    })

    it('says nothing was removed when the line is already gone', async () => {
      expect(await harness.shoppingList.removeLine('ingredient:nope')).toBeNull()
    })

    it('unticks a line when the same thing is typed again', async () => {
      await harness.shoppingList.addFreeItem('2 kg pommes de terre')
      const list = await harness.repositories.lists.getActive()
      const key = `ingredient:${list?.freeItems[0]?.ingredientId ?? ''}`
      await harness.shoppingList.toggleLineChecked(key, true)

      await harness.shoppingList.addFreeItem('pommes de terre')

      const updated = await harness.repositories.lists.getActive()
      expect(updated?.checkedLines).toEqual([])
      expect(updated?.freeItems).toHaveLength(2)
    })

    it('does not tick a line that no longer exists', async () => {
      await harness.shoppingList.toggleLineChecked('ingredient:ghost', true)
      expect((await harness.repositories.lists.getActive())?.checkedLines).toEqual([])
    })
  })

  describe('completing the shopping', () => {
    it('archives the list, opens a fresh one and can log the dishes as cooked', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      harness.clock.advance(DAY)

      await harness.shoppingList.completeShopping({ logCooking: true })

      const all = await harness.repositories.lists.findAll()
      expect(all.filter((list) => list.status === 'archived')).toHaveLength(1)
      const active = await harness.repositories.lists.getActive()
      expect(active?.recipeEntries).toEqual([])
      expect(active?.freeItems).toEqual([])

      const logs = await harness.repositories.cookLogs.findAll()
      expect(logs).toEqual([
        { id: expect.any(String), recipeId: recipe.id, at: T0 + DAY, updatedAt: T0 + DAY },
      ])
    })

    it('rolls back both lists if recording the meals fails', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      const before = await harness.repositories.lists.getActive()
      const rejectCookLog = () => {
        throw new Error('Cook log could not be saved')
      }

      harness.db.cookLogs.hook('creating', rejectCookLog)
      await expect(harness.shoppingList.completeShopping({ logCooking: true })).rejects.toThrow(
        'Cook log could not be saved',
      )
      expect(await harness.repositories.lists.getActive()).toEqual(before)
      expect(await harness.repositories.lists.findArchived(10)).toEqual([])
      expect(await harness.repositories.cookLogs.findAll()).toEqual([])

      harness.db.cookLogs.hook('creating').unsubscribe(rejectCookLog)
      await harness.shoppingList.completeShopping({ logCooking: true })
      await harness.shoppingList.completeShopping({ logCooking: true })
      expect(await harness.repositories.lists.findArchived(10)).toHaveLength(1)
      expect(await harness.repositories.cookLogs.findAll()).toHaveLength(1)
    })

    it('falls back to the last valid date for a previously imported shopping list', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.shoppingList.completeShopping()
      const [archived] = await harness.repositories.lists.findArchived(1)

      if (!archived) {
        throw new Error('Missing fixture archive')
      }

      await harness.repositories.lists.save({ ...archived, closedAt: 9e15 })
      const stream = collect(harness.shoppingList.observeRecentShoppingRecipes())
      await waitForCount(stream.values, 1)
      expect(stream.values.at(-1)?.closedAt).toBe(T0)

      await harness.repositories.lists.save({ ...archived, closedAt: 9e15, updatedAt: 9e15 })
      await waitFor(() => stream.values.at(-1) === null)
      stream.unsubscribe()
    })

    it('writes no cook log when not asked to', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.shoppingList.completeShopping()
      expect(await harness.repositories.cookLogs.findAll()).toEqual([])
    })

    it('does nothing when there is no list to complete', async () => {
      await harness.shoppingList.completeShopping({ logCooking: true })
      expect(await harness.repositories.lists.findAll()).toEqual([])
    })

    it('lists archived lists, most recent first', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      await harness.shoppingList.completeShopping()
      harness.clock.advance(DAY)
      await harness.shoppingList.addFreeItem('basilic')
      await harness.shoppingList.completeShopping()

      const stream = collect(harness.shoppingList.observeArchivedLists())
      await waitFor(() => (stream.values.at(-1)?.length ?? 0) === 2)
      expect(stream.values.at(-1)?.map((list) => list.closedAt)).toEqual([T0 + DAY, T0])
      stream.unsubscribe()
    })

    it('shows the latest completed recipes even after an item-only trip', async () => {
      const first = await aRecipe('Sauce', '400 g tomates')
      const recent = await aRecipe('Gratin', '1 kg pommes de terre')
      const stream = collect(harness.shoppingList.observeRecentShoppingRecipes())

      await harness.shoppingList.addRecipe(first.id)
      await waitFor(() => stream.values.length > 0)
      expect(stream.values.at(-1)).toBeNull()

      await harness.shoppingList.completeShopping()
      await waitFor(() => stream.values.at(-1)?.entries[0]?.recipeId === first.id)

      harness.clock.advance(DAY)
      await harness.shoppingList.addRecipe(recent.id, 3.5)
      await harness.shoppingList.completeShopping({ logCooking: false })
      await waitFor(() => stream.values.at(-1)?.entries[0]?.recipeId === recent.id)

      harness.clock.advance(DAY)
      await harness.shoppingList.addFreeItem('basilic')
      await harness.shoppingList.completeShopping()
      expect(await harness.repositories.lists.findArchived(3)).toHaveLength(3)

      const refreshed = collect(harness.shoppingList.observeRecentShoppingRecipes())
      await waitForCount(refreshed.values, 1)
      expect(refreshed.values.at(-1)).toEqual({
        closedAt: T0 + DAY,
        entries: [{ recipeId: recent.id, name: 'Gratin', servings: 3.5 }],
      })
      expect(await harness.repositories.cookLogs.findAll()).toEqual([])

      await harness.recipeBook.delete(recent.id)
      await waitFor(() => refreshed.values.at(-1)?.entries[0]?.name === null)
      expect(refreshed.values.at(-1)?.entries).toEqual([
        { recipeId: recent.id, name: null, servings: 3.5 },
      ])
      refreshed.unsubscribe()
      stream.unsubscribe()
    })

    it('restores only what is not on the list yet, and skips deleted dishes', async () => {
      const kept = await aRecipe('Sauce', '400 g tomates')
      const gone = await aRecipe('Gratin', '1 kg pommes de terre')
      await harness.shoppingList.addRecipe(kept.id)
      await harness.shoppingList.addRecipe(gone.id)
      await harness.shoppingList.addFreeItem('2 l lait')
      await harness.shoppingList.completeShopping()
      await harness.recipeBook.delete(gone.id)

      const [archived] = await harness.repositories.lists.findArchived(1)
      expect(await harness.shoppingList.restoreArchivedList(archived?.id ?? '')).toBe(2)
      expect(await harness.shoppingList.restoreArchivedList(archived?.id ?? '')).toBe(0)

      const active = await harness.repositories.lists.getActive()
      expect(active?.recipeEntries.map((entry) => entry.recipeId)).toEqual([kept.id])
      expect(active?.freeItems).toHaveLength(1)
    })

    it('pours an archived list back into the active one', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.shoppingList.addFreeItem('papier toilette')
      await harness.shoppingList.completeShopping()

      const [archived] = await harness.repositories.lists.findArchived(1)
      await harness.shoppingList.restoreArchivedList(archived?.id ?? '')

      const active = await harness.repositories.lists.getActive()
      expect(active?.recipeEntries.map((entry) => entry.recipeId)).toEqual([recipe.id])
      expect(active?.freeItems).toHaveLength(1)
      expect(active?.freeItems[0]?.id).not.toBe(archived?.freeItems[0]?.id)
    })

    it('ignores a restore of a list that does not exist', async () => {
      await harness.shoppingList.restoreArchivedList('ghost')
      expect(await harness.repositories.lists.findAll()).toEqual([])
    })
  })

  describe('the read model', () => {
    it('starts empty, with no list written before anything is added', async () => {
      const stream = collect(harness.shoppingList.observeActiveList())
      await waitForCount(stream.values, 1)
      expect(stream.values[0]).toEqual({
        list: null,
        lines: [],
        entries: [],
        checkedCount: 0,
        totalCount: 0,
      })
      expect(await harness.repositories.lists.findAll()).toEqual([])
      stream.unsubscribe()
    })

    it('counts ticked lines against the total', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      await harness.shoppingList.addFreeItem('basilic')
      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(() => (stream.values.at(-1)?.totalCount ?? 0) === 2)

      await harness.shoppingList.toggleLineChecked(stream.values.at(-1)?.lines[0]?.key ?? '', true)
      await waitFor(() => stream.values.at(-1)?.checkedCount === 1)
      stream.unsubscribe()
    })

    it('reports an entry whose recipe was deleted as having none', async () => {
      const recipe = await aRecipe('Sauce', '400 g tomates')
      await harness.shoppingList.addRecipe(recipe.id)
      await harness.repositories.recipes.softDelete(recipe.id, T0)

      const stream = collect(harness.shoppingList.observeActiveList())
      await waitFor(() => (stream.values.at(-1)?.entries.length ?? 0) === 1)
      expect(stream.values.at(-1)?.entries[0]?.recipe).toBeNull()
      stream.unsubscribe()
    })
  })
})

describe('shopping-list-service — concurrent commands', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  it('keeps both items when two are typed without waiting', async () => {
    // Typing fast is all it takes: two read-modify-writes overlapping used to
    // lose one of the two items entirely.
    await Promise.all([
      harness.shoppingList.addFreeItem('2 kg pommes de terre'),
      harness.shoppingList.addFreeItem('papier toilette'),
    ])

    const list = await harness.repositories.lists.getActive()
    expect(list?.freeItems.map((item) => item.label).sort()).toEqual([
      'papier toilette',
      'pommes de terre',
    ])
  })

  it('creates an unknown ingredient once even when named twice at once', async () => {
    await Promise.all([
      harness.shoppingList.addFreeItem('tomates'),
      harness.shoppingList.addFreeItem('3 tomates'),
    ])
    expect(await harness.repositories.ingredients.findAll()).toHaveLength(1)
  })

  it('keeps every recipe added at once', async () => {
    const first = await harness.recipeBook.save({ name: 'A' })
    const second = await harness.recipeBook.save({ name: 'B' })

    await Promise.all([
      harness.shoppingList.addRecipe(first.id),
      harness.shoppingList.addRecipe(second.id),
    ])

    expect((await harness.repositories.lists.getActive())?.recipeEntries).toHaveLength(2)
  })
})

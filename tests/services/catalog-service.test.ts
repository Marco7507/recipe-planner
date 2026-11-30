import { beforeEach, describe, expect, it } from 'vitest'
import { AisleErrorReason, IngredientInUseError } from '../../src/domain/errors'
import { Aisle, DEFAULT_AISLE_ORDER } from '../../src/domain/model/aisle'
import { collect, waitFor, waitForCount } from '../support/streams'
import { createHarness, T0, type Harness } from './harness'
import { Unit } from '../../src/domain/model/unit'

describe('catalog-service', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  describe('parsing', () => {
    it('previews a block of ingredient lines against the catalogue', async () => {
      await harness.shoppingList.addFreeItem('farine')
      const parsed = await harness.catalog.parseIngredientText('200 g farine\ninconnu')

      expect(parsed.map((line) => line.name)).toEqual(['farine', 'inconnu'])
      expect(parsed[0]?.ingredient).not.toBeNull()
      expect(parsed[1]?.ingredient).toBeNull()
    })

    it('previews a single quick-add line', async () => {
      const parsed = await harness.catalog.parseQuickAddText('2 kg pommes de terre')
      expect(parsed).toMatchObject({ quantity: 2, unit: Unit.Kilogram, name: 'pommes de terre' })
    })

    it('creates what it could not resolve, once per distinct name', async () => {
      const parsed = await harness.catalog.parseIngredientText('tomates\ntomate\nbasilic')
      const resolved = await harness.catalog.resolveOrCreateIngredients(parsed)

      // The second line resolves to the entry the first one just created.
      expect(resolved.map((line) => line.wasCreated)).toEqual([true, false, true])
      expect(new Set(resolved.map((line) => line.ingredient.id)).size).toBe(2)
      expect(await harness.repositories.ingredients.findAll()).toHaveLength(2)
    })
  })

  describe('tidying up', () => {
    it('lists what was auto-filed and still waits for a confirmation', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      const stream = collect(harness.catalog.observeIngredientsToTidy())
      await waitFor(() => (stream.values.at(-1)?.length ?? 0) === 1)

      const ingredient = stream.values.at(-1)?.[0]
      await harness.catalog.confirmIngredientAisle(ingredient?.id ?? '', Aisle.Produce)
      await waitFor(() => (stream.values.at(-1)?.length ?? 0) === 0)
      stream.unsubscribe()
    })

    it('corrects the aisle when confirming it', async () => {
      await harness.shoppingList.addFreeItem('sauce mystère')
      const [ingredient] = await harness.repositories.ingredients.findAll()
      await harness.catalog.confirmIngredientAisle(ingredient?.id ?? '', Aisle.CondimentsSpices)

      expect(await harness.repositories.ingredients.findById(ingredient?.id ?? '')).toMatchObject({
        aisle: Aisle.CondimentsSpices,
        isAisleInferred: false,
      })
    })

    it('ignores a confirmation for an ingredient that does not exist', async () => {
      await expect(
        harness.catalog.confirmIngredientAisle('ghost', Aisle.Produce),
      ).resolves.toBeUndefined()
    })
  })

  describe('the catalogue', () => {
    it('lists ingredients in French alphabetical order', async () => {
      await harness.shoppingList.addFreeItem('œufs')
      await harness.shoppingList.addFreeItem('ail')
      await harness.shoppingList.addFreeItem('épinards')

      const stream = collect(harness.catalog.observeIngredients())
      await waitFor(() => (stream.values.at(-1)?.length ?? 0) === 3)
      expect(stream.values.at(-1)?.map((item) => item.name)).toEqual(['ail', 'épinards', 'œufs'])
      stream.unsubscribe()
    })

    it('marks an ingredient as a pantry staple', async () => {
      await harness.shoppingList.addFreeItem('sel')
      const [ingredient] = await harness.repositories.ingredients.findAll()
      await harness.catalog.setPantryStaple(ingredient?.id ?? '', true)
      expect((await harness.repositories.ingredients.findAll())[0]?.isPantryStaple).toBe(true)
    })

    it('patches an ingredient and stamps it', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      const [ingredient] = await harness.repositories.ingredients.findAll()

      await harness.catalog.updateIngredient(ingredient?.id ?? '', { aliases: ['tomate grappe'] })

      expect((await harness.repositories.ingredients.findAll())[0]).toMatchObject({
        aliases: ['tomate grappe'],
        updatedAt: T0,
      })
    })

    it('keeps an ingredient tidied when another field is edited afterwards', async () => {
      await harness.shoppingList.addFreeItem('sauce mystère')
      const [created] = (await harness.repositories.ingredients.findAll()).filter(
        (item) => item.isAisleInferred,
      )
      const id = created?.id ?? ''

      await harness.catalog.updateIngredient(id, { aisle: Aisle.CondimentsSpices })
      await harness.catalog.updateIngredient(id, { defaultUnit: Unit.Gram })
      await harness.catalog.updateIngredient(id, { aliases: ['sauce'] })

      expect(await harness.repositories.ingredients.findById(id)).toMatchObject({
        aisle: Aisle.CondimentsSpices,
        defaultUnit: Unit.Gram,
        aliases: ['sauce'],
        isAisleInferred: false,
      })
    })

    it('deletes an unused ingredient', async () => {
      await harness.shoppingList.addFreeItem('tomates')
      const [ingredient] = await harness.repositories.ingredients.findAll()
      await harness.catalog.deleteIngredient(ingredient?.id ?? '')
      expect(await harness.repositories.ingredients.findAll()).toEqual([])
    })

    it('refuses to delete one a recipe still uses, and says which', async () => {
      await harness.recipeBook.save({ name: 'Sauce tomate', ingredientText: '400 g tomates' })
      const [ingredient] = await harness.repositories.ingredients.findAll()

      await expect(harness.catalog.deleteIngredient(ingredient?.id ?? '')).rejects.toThrow(
        IngredientInUseError,
      )
      await expect(harness.catalog.deleteIngredient(ingredient?.id ?? '')).rejects.toMatchObject({
        recipeNames: ['Sauce tomate'],
      })
      expect(await harness.repositories.ingredients.findAll()).toHaveLength(1)
    })
  })

  describe('aisle management', () => {
    it('appends a custom aisle and keeps its id and ingredient assignments when renamed', async () => {
      await harness.catalog.saveAisle('  Vrac  ')
      const created = await harness.repositories.settings.get()
      const id = created?.aisleOrder.at(-1)
      if (id === undefined) {
        throw new Error('Expected a saved aisle')
      }

      expect(id).toMatch(/^custom-/)
      expect(created?.aisleOrder.slice(0, -1)).toEqual(DEFAULT_AISLE_ORDER)

      await harness.shoppingList.addFreeItem('tomates')
      const [tomato] = await harness.repositories.ingredients.findAll()
      if (!tomato) {
        throw new Error('Expected a saved ingredient')
      }

      await harness.catalog.confirmIngredientAisle(tomato.id, id)
      await harness.catalog.saveAisle('Produits en vrac', id)

      expect(await harness.repositories.settings.get()).toMatchObject({
        aisleOrder: created?.aisleOrder,
        aisleNames: { [id]: 'Produits en vrac' },
      })
      expect(await harness.repositories.ingredients.findById(tomato.id)).toMatchObject({
        aisle: id,
        isAisleInferred: false,
      })
    })

    it('rejects invalid names and duplicates of built-in or custom names', async () => {
      for (const name of ['  ', 'a'.repeat(61), 'Vrac\nBio']) {
        await expect(harness.catalog.saveAisle(name)).rejects.toMatchObject({
          reason: AisleErrorReason.InvalidName,
        })
      }

      await expect(harness.catalog.saveAisle('  CREMERIE  ')).rejects.toMatchObject({
        reason: AisleErrorReason.DuplicateName,
      })
      await harness.catalog.saveAisle('Vrac')
      await expect(harness.catalog.saveAisle('vrac', Aisle.Dairy)).rejects.toMatchObject({
        reason: AisleErrorReason.DuplicateName,
      })
      await harness.catalog.saveAisle('Produits frais', Aisle.Dairy)
      await expect(harness.catalog.saveAisle('Crèmerie')).resolves.toBeUndefined()
    })

    it('does not remove an assigned aisle or the fallback aisle', async () => {
      await harness.shoppingList.addFreeItem('tomates')

      await expect(harness.catalog.deleteAisle(Aisle.Produce)).rejects.toMatchObject({
        reason: AisleErrorReason.InUse,
      })
      await expect(harness.catalog.deleteAisle(Aisle.Other)).rejects.toMatchObject({
        reason: AisleErrorReason.Fallback,
      })
      expect(await harness.repositories.settings.get()).toBeNull()
    })

    it('keeps a removed aisle out of stale reorder requests and future guesses', async () => {
      await harness.catalog.saveAisle('Vrac')
      const saved = await harness.repositories.settings.get()
      const custom = saved?.aisleOrder.at(-1)
      await harness.catalog.deleteAisle(Aisle.Produce)
      await harness.catalog.reorderAisles([Aisle.Dairy, Aisle.Produce, Aisle.Dairy])

      expect((await harness.repositories.settings.get())?.aisleOrder).toEqual([
        Aisle.Dairy,
        ...DEFAULT_AISLE_ORDER.filter((aisle) => aisle !== Aisle.Produce && aisle !== Aisle.Dairy),
        custom,
      ])

      await harness.recipeBook.save({ name: 'Sauce tomate', ingredientText: 'tomates' })
      const [tomato] = await harness.repositories.ingredients.findAll()
      if (!tomato) {
        throw new Error('Expected a saved ingredient')
      }

      expect(tomato).toMatchObject({ aisle: Aisle.Other, isAisleInferred: true })
      await expect(
        harness.catalog.confirmIngredientAisle(tomato.id, Aisle.Produce),
      ).rejects.toMatchObject({ reason: AisleErrorReason.Unavailable })
    })
  })

  describe('settings', () => {
    it('serves defaults before anything was ever saved', async () => {
      const stream = collect(harness.catalog.observeSettings())
      await waitForCount(stream.values, 1)
      expect(stream.values[0]).toMatchObject({
        defaultServings: 2,
        hidePantryStaples: true,
        importProxyUrl: null,
        aisleOrder: DEFAULT_AISLE_ORDER,
      })
      stream.unsubscribe()
    })

    it('updates a single setting without touching the others', async () => {
      await harness.catalog.updateSettings({ defaultServings: 4 })
      await harness.catalog.updateSettings({ importProxyUrl: 'https://proxy.test' })

      expect(await harness.repositories.settings.get()).toMatchObject({
        defaultServings: 4,
        importProxyUrl: 'https://proxy.test',
        hidePantryStaples: true,
      })
    })

    it('reorders the aisles, keeping any the caller left out', async () => {
      await harness.catalog.reorderAisles([Aisle.Dairy, Aisle.Produce])
      const saved = await harness.repositories.settings.get()

      expect(saved?.aisleOrder.slice(0, 2)).toEqual([Aisle.Dairy, Aisle.Produce])
      expect([...(saved?.aisleOrder ?? [])].sort()).toEqual([...DEFAULT_AISLE_ORDER].sort())
    })
  })
})

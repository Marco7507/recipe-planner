import { beforeEach, describe, expect, it } from 'vitest'
import { Tag } from '../../src/domain/model/tag'
import { collect, waitFor, waitForCount } from '../repositories/support'
import { createHarness, DAY, T0, type Harness } from './harness'
import { Unit } from '../../src/domain/model/unit'

describe('recipe-service', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  describe('saving', () => {
    it('saves a recipe that has nothing but a name', async () => {
      const recipe = await harness.recipeBook.save({ name: 'Pâtes au beurre' })
      expect(recipe).toMatchObject({
        name: 'Pâtes au beurre',
        servings: 2,
        lines: [],
        steps: [],
        tags: [],
        durationMinutes: null,
        createdAt: T0,
      })
      expect(await harness.repositories.recipes.findById(recipe.id)).toEqual(recipe)
    })

    it('parses the ingredient textarea and creates what it does not know', async () => {
      const recipe = await harness.recipeBook.save({
        name: 'Sauce tomate',
        servings: 4,
        ingredientText: '- 400 g de tomates\n2 gousses d’ail\nun peu de basilic',
      })

      const ingredients = await harness.repositories.ingredients.findAll()
      expect(ingredients.map((item) => item.name)).toEqual(['tomates', 'ail', 'basilic'])
      expect(recipe.lines).toEqual([
        { ingredientId: ingredients[0]?.id, quantity: 400, unit: Unit.Gram, isOptional: false },
        { ingredientId: ingredients[1]?.id, quantity: 2, unit: Unit.Clove, isOptional: false },
        { ingredientId: ingredients[2]?.id, quantity: null, unit: null, isOptional: false },
      ])
    })

    it('reuses a known ingredient rather than creating a near duplicate', async () => {
      await harness.recipeBook.save({ name: 'A', ingredientText: 'tomates' })
      await harness.recipeBook.save({ name: 'B', ingredientText: 'Tomate' })
      expect(await harness.repositories.ingredients.findAll()).toHaveLength(1)
    })

    it('creates an ingredient named twice in one recipe only once', async () => {
      await harness.recipeBook.save({ name: 'A', ingredientText: '2 tomates\n400 g tomates' })
      expect(await harness.repositories.ingredients.findAll()).toHaveLength(1)
    })

    it('updates an existing recipe, keeping its creation date', async () => {
      const created = await harness.recipeBook.save({ name: 'Sauce' })
      harness.clock.advance(DAY)
      const updated = await harness.recipeBook.save({ id: created.id, name: 'Sauce tomate' })

      expect(updated.id).toBe(created.id)
      expect(updated.createdAt).toBe(T0)
      expect(updated.updatedAt).toBe(T0 + DAY)
      expect(await harness.repositories.recipes.findAll()).toHaveLength(1)
    })

    it('keeps the fields it was not given', async () => {
      const created = await harness.recipeBook.save({
        name: 'Sauce',
        ingredientText: '400 g tomates',
        steps: ['Cuire'],
        tags: [Tag.TypeMain],
        durationMinutes: 30,
      })
      const updated = await harness.recipeBook.save({ id: created.id, name: 'Sauce tomate' })

      expect(updated.lines).toEqual(created.lines)
      expect(updated.steps).toEqual(['Cuire'])
      expect(updated.tags).toEqual([Tag.TypeMain])
      expect(updated.durationMinutes).toBe(30)
    })

    it('lets the structured lines win over the textarea', async () => {
      const created = await harness.recipeBook.save({ name: 'Sauce', ingredientText: 'tomates' })
      const updated = await harness.recipeBook.save({
        id: created.id,
        name: 'Sauce',
        ingredientText: 'oignons',
        lines: [
          {
            ingredientId: created.lines[0]?.ingredientId ?? '',
            quantity: 1,
            unit: Unit.Kilogram,
            isOptional: true,
          },
        ],
      })
      expect(updated.lines).toHaveLength(1)
      expect(updated.lines[0]).toMatchObject({ quantity: 1, unit: Unit.Kilogram, isOptional: true })
    })

    it('clears the photo when asked explicitly', async () => {
      const created = await harness.recipeBook.save({ name: 'Sauce', photoId: 'photo-1' })
      expect(created.photoId).toBe('photo-1')
      const cleared = await harness.recipeBook.save({
        id: created.id,
        name: 'Sauce',
        photoId: null,
      })
      expect(cleared.photoId).toBeUndefined()
    })
  })

  describe('deleting', () => {
    it('soft-deletes the recipe and drops it from the active list', async () => {
      const recipe = await harness.recipeBook.save({ name: 'Sauce' })
      await harness.shoppingList.addRecipe(recipe.id)

      await harness.recipeBook.delete(recipe.id)

      expect(await harness.repositories.recipes.findById(recipe.id)).toBeNull()
      expect((await harness.repositories.lists.getActive())?.recipeEntries).toEqual([])
    })
  })

  describe('the catalogue read model', () => {
    it('lists recipes alphabetically with their cooking history', async () => {
      const sauce = await harness.recipeBook.save({ name: 'Sauce' })
      await harness.recipeBook.save({ name: 'Gratin' })
      await harness.recipeBook.logCooking(sauce.id, 3)

      const stream = collect(harness.recipeBook.observeCatalog())
      await waitFor(() => (stream.values.at(-1)?.length ?? 0) === 2)

      expect(stream.values.at(-1)?.map((card) => card.recipe.name)).toEqual(['Gratin', 'Sauce'])
      expect(stream.values.at(-1)?.[1]).toMatchObject({ lastCookedAt: T0, cookCount: 1 })
      expect(stream.values.at(-1)?.[0]).toMatchObject({ lastCookedAt: null, cookCount: 0 })
      stream.unsubscribe()
    })

    it('observes a single recipe', async () => {
      const recipe = await harness.recipeBook.save({ name: 'Sauce' })
      const stream = collect(harness.recipeBook.observeRecipe(recipe.id))
      await waitForCount(stream.values, 1)
      expect(stream.values.at(-1)?.name).toBe('Sauce')

      await harness.recipeBook.save({ id: recipe.id, name: 'Sauce tomate' })
      await waitFor(() => stream.values.at(-1)?.name === 'Sauce tomate')
      stream.unsubscribe()
    })
  })

  describe('cooking', () => {
    it('logs a cooking, with or without a rating', async () => {
      const recipe = await harness.recipeBook.save({ name: 'Sauce' })
      const plain = await harness.recipeBook.logCooking(recipe.id)
      const rated = await harness.recipeBook.logCooking(recipe.id, 2)

      expect(plain.rating).toBeUndefined()
      expect(rated.rating).toBe(2)
      expect(await harness.repositories.cookLogs.findByRecipe(recipe.id)).toHaveLength(2)
    })

    it('rates a cooking after the fact', async () => {
      const recipe = await harness.recipeBook.save({ name: 'Sauce' })
      const log = await harness.recipeBook.logCooking(recipe.id)
      await harness.recipeBook.rateCooking(log.id, 3)
      expect((await harness.repositories.cookLogs.findAll())[0]?.rating).toBe(3)
    })

    it('ignores a rating for a log that does not exist', async () => {
      await expect(harness.recipeBook.rateCooking('ghost', 1)).resolves.toBeUndefined()
    })
  })

  describe('generating a menu', () => {
    const FAMILIES: readonly Tag[] = [
      Tag.FamilyPasta,
      Tag.FamilyRice,
      Tag.FamilySoup,
      Tag.FamilyOven,
      Tag.FamilySalad,
      Tag.FamilyPan,
    ]

    const catalogue = async (count: number) => {
      for (let index = 0; index < count; index += 1) {
        await harness.recipeBook.save({
          name: `Plat ${index}`,
          tags: [FAMILIES[index % FAMILIES.length] ?? Tag.FamilyPan, Tag.TypeMain],
          durationMinutes: 20 + index,
        })
      }
    }

    it('draws the requested number of dishes, deterministically', async () => {
      await catalogue(6)
      const first = await harness.recipeBook.generateMeals({ count: 3 })
      const second = await (await createHarness()).recipeBook.generateMeals({ count: 3 })

      expect(first.picked).toHaveLength(3)
      expect(first.shortfall).toBe(0)
      expect(second.picked).toHaveLength(0)
    })

    it('excludes what is already on a recent list', async () => {
      await catalogue(6)
      const all = await harness.repositories.recipes.findAll()
      await harness.shoppingList.addRecipe(all[0]?.id ?? '')

      const result = await harness.recipeBook.generateMeals({ count: 5, maxPerFamily: 99 })
      expect(result.picked.map((recipe) => recipe.id)).not.toContain(all[0]?.id)
    })

    it('keeps locked dishes and reports what had to be relaxed', async () => {
      await catalogue(2)
      const all = await harness.repositories.recipes.findAll()
      const result = await harness.recipeBook.generateMeals({
        count: 4,
        lockedRecipeIds: [all[0]?.id ?? ''],
      })

      expect(result.picked[0]?.id).toBe(all[0]?.id)
      expect(result.shortfall).toBe(2)
    })

    it('adds the drawn dishes to the list, once each', async () => {
      await catalogue(4)
      const result = await harness.recipeBook.generateMeals({ count: 2 })
      const ids = result.picked.map((recipe) => recipe.id)

      await harness.recipeBook.commitGeneratedMeals(ids, 4)
      await harness.recipeBook.commitGeneratedMeals(ids, 4)

      const active = await harness.repositories.lists.getActive()
      expect(active?.recipeEntries).toHaveLength(2)
      expect(active?.recipeEntries[0]?.servings).toBe(4)
    })
  })

  describe('what can I cook', () => {
    it('answers from the ingredients on the active list when given none', async () => {
      const recipe = await harness.recipeBook.save({
        name: 'Sauce',
        ingredientText: 'tomates\noignons',
      })
      await harness.recipeBook.save({ name: 'Gratin', ingredientText: 'pommes de terre\ncrème' })

      await harness.shoppingList.addRecipe(recipe.id)

      const cookable = await harness.recipeBook.findCookableRecipes()
      expect(cookable[0]?.recipe.name).toBe('Sauce')
      expect(cookable[0]?.missingCount).toBe(0)
    })

    it('accepts an explicit pantry', async () => {
      await harness.recipeBook.save({ name: 'Sauce', ingredientText: 'tomates\noignons' })
      const tomatoes = (await harness.repositories.ingredients.findAll())[0]

      const cookable = await harness.recipeBook.findCookableRecipes([tomatoes?.id ?? ''])
      expect(cookable[0]?.missing.map((item) => item.name)).toEqual(['oignons'])
    })
  })
})

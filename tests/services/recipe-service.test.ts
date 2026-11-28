import { beforeEach, describe, expect, it } from 'vitest'
import { createRecipeService } from '../../src/application/services/recipe-service'
import { createTaskQueue, DataLock } from '../../src/application/task-queue'
import { Tag } from '../../src/domain/model/tag'
import { collect, waitFor, waitForCount } from '../support/streams'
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

    it('creates the unknown ingredients structured lines name, in place', async () => {
      const created = await harness.recipeBook.save({ name: 'Sauce', ingredientText: 'tomates' })
      const tomatoes = created.lines[0]?.ingredientId ?? ''

      const updated = await harness.recipeBook.save({
        id: created.id,
        name: 'Sauce',
        lines: [
          { name: 'yuzu', quantity: 2, unit: Unit.Piece, isOptional: true, note: 'zeste' },
          { ingredientId: tomatoes, quantity: 1, unit: Unit.Kilogram, isOptional: false },
          { name: '  ', quantity: null, unit: null, isOptional: false },
        ],
      })

      const yuzu = (await harness.repositories.ingredients.findAll()).find(
        (item) => item.name === 'yuzu',
      )
      expect(yuzu).toBeDefined()
      expect(updated.lines).toEqual([
        {
          ingredientId: yuzu?.id,
          quantity: 2,
          unit: Unit.Piece,
          isOptional: true,
          note: 'zeste',
        },
        { ingredientId: tomatoes, quantity: 1, unit: Unit.Kilogram, isOptional: false },
      ])
      // Only what the recipe holds is stored: no stray `name` on a line.
      expect(await harness.repositories.recipes.findById(created.id)).toEqual(updated)
    })

    it('carries the optional flag and the note over when the textarea is re-parsed', async () => {
      const created = await harness.recipeBook.save({
        name: 'Taboulé',
        ingredientText: 'semoule\npersil',
      })
      const [semolina, parsley] = created.lines
      await harness.recipeBook.save({
        id: created.id,
        name: 'Taboulé',
        lines: [
          { ...semolina!, isOptional: false },
          { ...parsley!, isOptional: true, note: 'plat' },
        ],
      })

      const updated = await harness.recipeBook.save({
        id: created.id,
        name: 'Taboulé',
        ingredientText: '200 g semoule\n1 botte persil\ncitron',
      })

      expect(updated.lines.map((line) => [line.isOptional, line.note])).toEqual([
        [false, undefined],
        [true, 'plat'],
        [false, undefined],
      ])
      expect(updated.lines[1]).toMatchObject({ quantity: 1, unit: Unit.Bunch })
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

  describe('saving several at once', () => {
    it('saves every recipe and creates an ingredient they share only once', async () => {
      const saved = await harness.recipeBook.saveMany([
        { name: 'Bol mystère', ingredientText: '100 g sauce mystère\n2 tomates' },
        { name: 'Tartine mystère', ingredientText: 'sauce mystère\n1 tranche pain', servings: 1 },
      ])

      expect(saved.map((recipe) => recipe.name)).toEqual(['Bol mystère', 'Tartine mystère'])

      const created = (await harness.repositories.ingredients.findAll()).filter(
        (ingredient) => ingredient.name === 'sauce mystère',
      )
      expect(created).toHaveLength(1)
      expect(saved[0]?.lines[0]?.ingredientId).toBe(saved[1]?.lines[0]?.ingredientId)
      expect(saved[1]?.servings).toBe(1)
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

  describe('photos', () => {
    const blob = () => new Blob(['jpeg'], { type: 'image/jpeg' })

    const withPhotos = () => {
      const { recipes, ingredients, cookLogs, lists, settings, photos } = harness.repositories
      const queue = createTaskQueue()
      const recipeBook = createRecipeService({
        recipes,
        ingredients,
        cookLogs,
        lists,
        settings,
        photos,
        clock: harness.clock,
        ids: harness.ids,
        random: harness.random,
        queue,
      })

      return { recipeBook, photos, queue }
    }

    it('deletes the old photo when it is replaced', async () => {
      const { recipeBook, photos } = withPhotos()
      await photos.put('p1', blob())
      await photos.put('p2', blob())
      const created = await recipeBook.save({ name: 'Sauce', photoId: 'p1' })

      await recipeBook.save({ id: created.id, name: 'Sauce', photoId: 'p2' })

      expect(await photos.get('p1')).toBeNull()
      expect(await photos.get('p2')).not.toBeNull()
    })

    it('deletes the photo when it is removed, and keeps it when it is not touched', async () => {
      const { recipeBook, photos } = withPhotos()
      await photos.put('p1', blob())
      const created = await recipeBook.save({ name: 'Sauce', photoId: 'p1' })

      await recipeBook.save({ id: created.id, name: 'Sauce tomate' })
      await recipeBook.save({ id: created.id, name: 'Sauce tomate', photoId: 'p1' })
      expect(await photos.get('p1')).not.toBeNull()

      await recipeBook.save({ id: created.id, name: 'Sauce tomate', photoId: null })
      expect(await photos.get('p1')).toBeNull()
    })

    it('deletes the photo with the recipe', async () => {
      const { recipeBook, photos } = withPhotos()
      await photos.put('p1', blob())
      const created = await recipeBook.save({ name: 'Sauce', photoId: 'p1' })

      await recipeBook.delete(created.id)

      expect(await photos.get('p1')).toBeNull()
    })

    it('logs a cooking through the queue, after any write already holding the logs', async () => {
      const { recipeBook, queue } = withPhotos()
      const recipe = await recipeBook.save({ name: 'Sauce' })

      let release = () => {}
      const held = queue.run(
        [DataLock.CookLogs],
        () => new Promise<void>((resolve) => (release = resolve)),
      )
      const logged = recipeBook.logCooking(recipe.id)

      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(await harness.repositories.cookLogs.findAll()).toHaveLength(0)

      release()
      await held
      await logged
      expect(await harness.repositories.cookLogs.findAll()).toHaveLength(1)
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

    it('never offers a dish already on the list, even once recency is relaxed', async () => {
      await catalogue(6)
      const all = await harness.repositories.recipes.findAll()

      for (const recipe of all.slice(0, 3)) {
        await harness.shoppingList.addRecipe(recipe.id)
      }

      const result = await harness.recipeBook.generateMeals({ count: 5, maxPerFamily: 99 })
      const listed = new Set(all.slice(0, 3).map((recipe) => recipe.id))

      expect(result.picked.some((recipe) => listed.has(recipe.id))).toBe(false)
      expect(result.shortfall).toBe(2)
    })

    it('draws another dish when one is rerolled', async () => {
      await catalogue(2)
      const all = await harness.repositories.recipes.findAll()

      const result = await harness.recipeBook.generateMeals({
        count: 1,
        excludedRecipeIds: [all[0]?.id ?? ''],
      })

      expect(result.picked.map((recipe) => recipe.id)).toEqual([all[1]?.id])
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

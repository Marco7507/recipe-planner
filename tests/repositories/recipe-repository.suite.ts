import { beforeEach, describe, expect, it } from 'vitest'
import type { RecipeRepository } from '../../src/application/ports'
import type { Recipe } from '../../src/domain/model/recipe'
import { collect, waitForCount } from './support'
import { Tag } from '../../src/domain/model/tag'
import { Unit } from '../../src/domain/model/unit'

export const aRecipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
  id,
  name: `Recette ${id}`,
  servings: 4,
  lines: [{ ingredientId: 'i-1', quantity: 400, unit: Unit.Gram, isOptional: false }],
  steps: ['Mélanger', 'Cuire'],
  tags: [Tag.TypeMain, Tag.FamilyPasta],
  durationMinutes: 30,
  createdAt: 1000,
  updatedAt: 1000,
  ...over,
})

export function describeRecipeRepository(
  name: string,
  createRepository: () => Promise<RecipeRepository>,
) {
  describe(name, () => {
    let repository: RecipeRepository

    beforeEach(async () => {
      repository = await createRepository()
    })

    it('reads back exactly what was saved', async () => {
      const recipe = aRecipe('r1', { sourceUrl: 'https://example.test/r1' })
      await repository.save(recipe)
      expect(await repository.findById('r1')).toEqual(recipe)
    })

    it('returns null for an id it does not know', async () => {
      expect(await repository.findById('missing')).toBeNull()
    })

    it('persists the aggregate whole, so a nested array is never lost', async () => {
      await repository.save(aRecipe('r1'))
      await repository.save(aRecipe('r1', { steps: ['Une seule étape'], lines: [] }))
      const found = await repository.findById('r1')
      expect(found?.steps).toEqual(['Une seule étape'])
      expect(found?.lines).toEqual([])
    })

    it('hides soft-deleted recipes from every read', async () => {
      await repository.save(aRecipe('r1'))
      await repository.save(aRecipe('r2'))
      await repository.softDelete('r1', 5000)

      expect(await repository.findById('r1')).toBeNull()
      expect((await repository.findAll()).map((recipe) => recipe.id)).toEqual(['r2'])
    })

    it('ignores a soft delete of an unknown id', async () => {
      await expect(repository.softDelete('missing', 1)).resolves.toBeUndefined()
    })

    it('saves many at once', async () => {
      await repository.saveAll([aRecipe('r1'), aRecipe('r2')])
      expect(await repository.findAll()).toHaveLength(2)
    })

    it('finds the recipes using an ingredient', async () => {
      await repository.save(aRecipe('r1'))
      await repository.save(
        aRecipe('r2', {
          lines: [{ ingredientId: 'i-2', quantity: null, unit: null, isOptional: false }],
        }),
      )
      expect((await repository.findByIngredient('i-2')).map((recipe) => recipe.id)).toEqual(['r2'])
      expect(await repository.findByIngredient('i-404')).toEqual([])
    })

    it('emits the current list on subscription, then again on every write', async () => {
      await repository.save(aRecipe('r1'))
      const stream = collect(repository.observeAll())
      await waitForCount(stream.values, 1)
      expect(stream.values[0]).toHaveLength(1)

      await repository.save(aRecipe('r2'))
      await waitForCount(stream.values, 2)
      expect(stream.values.at(-1)).toHaveLength(2)

      await repository.softDelete('r1', 6000)
      await waitForCount(stream.values, 3)
      expect(stream.values.at(-1)?.map((recipe) => recipe.id)).toEqual(['r2'])

      stream.unsubscribe()
    })

    it('stops emitting once unsubscribed', async () => {
      const stream = collect(repository.observeAll())
      await waitForCount(stream.values, 1)
      stream.unsubscribe()

      await repository.save(aRecipe('r9'))
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(stream.values).toHaveLength(1)
    })
  })
}

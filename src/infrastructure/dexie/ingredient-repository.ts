import type { IngredientRepository } from '../../application/ports'
import type { IngredientId } from '../../domain/model/identifiers'
import type { Ingredient } from '../../domain/model/ingredient'
import { isLive, observeQuery, type RecipePlannerDatabase } from './database'

export function createDexieIngredientRepository(db: RecipePlannerDatabase): IngredientRepository {
  const findAll = async (): Promise<readonly Ingredient[]> =>
    (await db.ingredients.toArray()).filter(isLive)

  return {
    async findById(id: IngredientId): Promise<Ingredient | null> {
      const found = await db.ingredients.get(id)
      return found && isLive(found) ? found : null
    },

    findAll,

    async save(ingredient: Ingredient): Promise<void> {
      await db.ingredients.put(ingredient)
    },

    async saveAll(ingredients: readonly Ingredient[]): Promise<void> {
      await db.ingredients.bulkPut([...ingredients])
    },

    async softDelete(id: IngredientId, at: number): Promise<void> {
      const found = await db.ingredients.get(id)
      if (!found) {
        return
      }

      await db.ingredients.put({ ...found, deletedAt: at, updatedAt: at })
    },

    async correct({ ingredients, recipes, lists }): Promise<void> {
      // A recipe pointing at an ingredient that is gone loses that line, so a
      // write that fails halfway must take the others back with it.
      await db.transaction('rw', db.ingredients, db.recipes, db.shoppingLists, async () => {
        await db.ingredients.bulkPut([...ingredients])
        await db.recipes.bulkPut([...recipes])
        await db.shoppingLists.bulkPut([...lists])
      })
    },

    observeAll() {
      return observeQuery(findAll)
    },
  }
}

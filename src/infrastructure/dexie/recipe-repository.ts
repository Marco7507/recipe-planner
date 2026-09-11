import type { RecipeRepository } from '../../application/ports'
import type { IngredientId, RecipeId } from '../../domain/model/identifiers'
import type { Recipe } from '../../domain/model/recipe'
import { isLive, observeQuery, type RecipePlannerDatabase } from './database'

export function createDexieRecipeRepository(db: RecipePlannerDatabase): RecipeRepository {
  const findAll = async (): Promise<readonly Recipe[]> =>
    (await db.recipes.toArray()).filter(isLive)

  return {
    async findById(id: RecipeId): Promise<Recipe | null> {
      const found = await db.recipes.get(id)
      return found && isLive(found) ? found : null
    },

    findAll,

    /**
     * Scans rather than indexes: IndexedDB cannot index a property of objects
     * nested in an array, and a personal recipe book is a few dozen documents.
     */
    async findByIngredient(id: IngredientId): Promise<readonly Recipe[]> {
      const recipes = await findAll()
      return recipes.filter((recipe) => recipe.lines.some((line) => line.ingredientId === id))
    },

    async save(recipe: Recipe): Promise<void> {
      await db.recipes.put(recipe)
    },

    async saveAll(recipes: readonly Recipe[]): Promise<void> {
      await db.recipes.bulkPut([...recipes])
    },

    async softDelete(id: RecipeId, at: number): Promise<void> {
      const found = await db.recipes.get(id)
      if (!found) {
        return
      }

      await db.recipes.put({ ...found, deletedAt: at, updatedAt: at })
    },

    observeAll() {
      return observeQuery(findAll)
    },
  }
}

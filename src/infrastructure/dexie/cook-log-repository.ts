import type { CookLogRepository } from '../../application/ports'
import type { CookLogId, RecipeId } from '../../domain/model/identifiers'
import type { CookLog } from '../../domain/model/cook-log'
import { isLive, observeQuery, type RecipePlannerDatabase } from './database'

export function createDexieCookLogRepository(db: RecipePlannerDatabase): CookLogRepository {
  const findAll = async (): Promise<readonly CookLog[]> =>
    (await db.cookLogs.toArray()).filter(isLive)

  return {
    findAll,

    async findByRecipe(recipeId: RecipeId): Promise<readonly CookLog[]> {
      const logs = await db.cookLogs.where('recipeId').equals(recipeId).toArray()
      return logs.filter(isLive).sort((a, b) => b.at - a.at)
    },

    async save(log: CookLog): Promise<void> {
      await db.cookLogs.put(log)
    },

    async saveAll(logs: readonly CookLog[]): Promise<void> {
      await db.cookLogs.bulkPut([...logs])
    },

    async softDelete(id: CookLogId, at: number): Promise<void> {
      const found = await db.cookLogs.get(id)
      if (!found) {
        return
      }

      await db.cookLogs.put({ ...found, deletedAt: at, updatedAt: at })
    },

    observeAll() {
      return observeQuery(findAll)
    },
  }
}

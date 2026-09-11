import {
  computeStatistics,
  type Statistics,
  type StatisticsPeriod,
} from '../../domain/services/compute-statistics'
import type {
  Clock,
  CookLogRepository,
  IngredientRepository,
  RecipeRepository,
  ShoppingListRepository,
  Subscribable,
} from '../ports'
import { combineLatest, mapSubscribable } from '../reactive'

/**
 * The statistics read model (SPEC.md §5.10), composed from the repositories
 * that already own the data. There is no separate read-model layer.
 */

export interface StatisticsServiceDeps {
  readonly recipes: RecipeRepository
  readonly ingredients: IngredientRepository
  readonly lists: ShoppingListRepository
  readonly cookLogs: CookLogRepository
  readonly clock: Clock
}

export function createStatisticsService(deps: StatisticsServiceDeps) {
  const { recipes, ingredients, lists, cookLogs, clock } = deps

  return {
    observeStatistics(period: StatisticsPeriod): Subscribable<Statistics> {
      return mapSubscribable(
        combineLatest([
          recipes.observeAll(),
          ingredients.observeAll(),
          lists.observeAll(),
          cookLogs.observeAll(),
        ]),
        ([allRecipes, allIngredients, allLists, logs]) =>
          computeStatistics({
            period,
            now: clock.now(),
            recipes: allRecipes,
            ingredients: new Map(allIngredients.map((item) => [item.id, item])),
            lists: allLists,
            cookLogs: logs,
          }),
      )
    },
  }
}

export type StatisticsService = ReturnType<typeof createStatisticsService>

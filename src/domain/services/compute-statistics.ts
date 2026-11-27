import type { CookLog } from '../model/cook-log'
import type { IngredientId, RecipeId } from '../model/identifiers'
import type { Ingredient } from '../model/ingredient'
import type { Recipe } from '../model/recipe'
import {
  contributesIngredient,
  ShoppingListStatus,
  type ShoppingList,
} from '../model/shopping-list'
import { dietTagOf, Tag, type DietTag } from '../model/tag'
import { matchKey } from '../text'

/**
 * The six statistics of SPEC.md §5.10, computed from shopping lists and cook
 * logs. There is no event table: a list's `recipeEntries` are the selections.
 *
 * Only *archived* lists count. A dish sitting in the list you are still filling
 * has not been chosen yet — you may well remove it before going shopping — so
 * counting it would make the statistics move as you browse. Completing the
 * shopping is what turns a plan into a fact.
 *
 * `now` is injected — the domain never reads the clock.
 */

export enum StatisticsPeriod {
  ThreeMonths = '3-months',
  TwelveMonths = '12-months',
  AllTime = 'all-time',
}

export interface RecipeCount {
  readonly recipe: Recipe
  readonly count: number
}

export interface LastCooked {
  readonly recipe: Recipe
  readonly at: number | null
}

export interface DietShare {
  readonly diet: DietTag
  readonly count: number
  /** Share of the selections that carry a diet tag at all, in [0, 1]. */
  readonly share: number
}

export interface MonthlyDiversity {
  /** `YYYY-MM`, UTC, so the series does not shift with the device timezone. */
  readonly month: string
  readonly distinctRecipes: number
}

export interface IngredientCount {
  readonly ingredient: Ingredient
  readonly count: number
}

export interface Statistics {
  readonly period: StatisticsPeriod
  readonly topSelected: readonly RecipeCount[]
  readonly neverCooked: readonly Recipe[]
  readonly lastCooked: readonly LastCooked[]
  readonly dietSplit: readonly DietShare[]
  readonly monthlyDiversity: readonly MonthlyDiversity[]
  readonly topPurchasedIngredients: readonly IngredientCount[]
}

export interface ComputeStatisticsInput {
  readonly period: StatisticsPeriod
  readonly now: number
  readonly recipes: readonly Recipe[]
  readonly ingredients: ReadonlyMap<IngredientId, Ingredient>
  readonly lists: readonly ShoppingList[]
  readonly cookLogs: readonly CookLog[]
}

const TOP_RECIPES = 10
const TOP_INGREDIENTS = 15
const DIETS: readonly DietTag[] = [Tag.DietMeat, Tag.DietFish, Tag.DietVegetarian, Tag.DietVegan]

/** Ties break on the folded name: deterministic, and free of any locale. */
function byName(left: string, right: string): number {
  const a = matchKey(left)
  const b = matchKey(right)
  return a < b ? -1 : a > b ? 1 : 0
}

/** Inclusive lower bound of the period, or null for all time. */
export function periodStart(period: StatisticsPeriod, now: number): number | null {
  if (period === StatisticsPeriod.AllTime) {
    return null
  }

  const months = period === StatisticsPeriod.ThreeMonths ? 3 : 12
  const start = new Date(now)
  start.setUTCMonth(start.getUTCMonth() - months)
  return start.getTime()
}

function monthKey(at: number): string {
  const date = new Date(at)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Every month from `from` to `to` inclusive, so the series has no holes. */
function monthRange(from: number, to: number): readonly string[] {
  const months: string[] = []
  const cursor = new Date(
    Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth(), 1),
  )
  const end = new Date(Date.UTC(new Date(to).getUTCFullYear(), new Date(to).getUTCMonth(), 1))
  while (cursor.getTime() <= end.getTime()) {
    months.push(monthKey(cursor.getTime()))
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return months
}

interface Selection {
  readonly recipeId: RecipeId
  readonly at: number
}

export function computeStatistics(input: ComputeStatisticsInput): Statistics {
  const { period, now, recipes, ingredients, lists, cookLogs } = input
  const start = periodStart(period, now)
  const inPeriod = (at: number) => start === null || at >= start

  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]))

  const completedLists = lists.filter((list) => list.status === ShoppingListStatus.Archived)

  const selections: Selection[] = []

  // A dish counts on the day the shopping was done, not the day it was added:
  // a list started late in February and completed in March is March's.
  const countedAt = (list: ShoppingList, addedAt: number) => list.closedAt ?? addedAt

  for (const list of completedLists) {
    for (const entry of list.recipeEntries) {
      const at = countedAt(list, entry.addedAt)

      if (inPeriod(at)) {
        selections.push({ recipeId: entry.recipeId, at })
      }
    }
  }

  // 1. Most selected recipes. A recipe deleted since then has no name to show,
  // so it drops out of the ranking rather than appearing as a blank row.
  const selectionCounts = new Map<RecipeId, number>()
  for (const selection of selections) {
    selectionCounts.set(selection.recipeId, (selectionCounts.get(selection.recipeId) ?? 0) + 1)
  }
  const topSelected = [...selectionCounts]
    .flatMap(([recipeId, count]) => {
      const recipe = recipeById.get(recipeId)
      return recipe ? [{ recipe, count }] : []
    })
    .sort((a, b) => b.count - a.count || byName(a.recipe.name, b.recipe.name))
    .slice(0, TOP_RECIPES)

  // 2 and 3. "Never" and "last" are statements about the whole history: slicing
  // them by the selected period would turn them into something else entirely.
  const lastCookedAt = new Map<RecipeId, number>()
  for (const log of cookLogs) {
    const previous = lastCookedAt.get(log.recipeId)
    if (previous === undefined || log.at > previous) {
      lastCookedAt.set(log.recipeId, log.at)
    }
  }

  const neverCooked = recipes.filter((recipe) => !lastCookedAt.has(recipe.id))

  const lastCooked = recipes
    .map((recipe): LastCooked => ({ recipe, at: lastCookedAt.get(recipe.id) ?? null }))
    .sort((a, b) => {
      if (a.at === b.at) {
        return byName(a.recipe.name, b.recipe.name)
      }
      if (a.at === null) {
        return -1
      }
      if (b.at === null) {
        return 1
      }

      return a.at - b.at
    })

  // 4. Diet split over the selections that say something about their diet.
  const dietCounts = new Map<DietTag, number>(DIETS.map((diet) => [diet, 0]))
  let taggedSelections = 0
  for (const selection of selections) {
    const recipe = recipeById.get(selection.recipeId)
    const diet = recipe ? dietTagOf(recipe.tags) : null
    if (!diet) {
      continue
    }

    dietCounts.set(diet, (dietCounts.get(diet) ?? 0) + 1)
    taggedSelections += 1
  }
  const dietSplit = DIETS.map((diet): DietShare => {
    const count = dietCounts.get(diet) ?? 0
    return { diet, count, share: taggedSelections === 0 ? 0 : count / taggedSelections }
  })

  // 5. Distinct recipes per month — the diversity series.
  const distinctByMonth = new Map<string, Set<RecipeId>>()
  for (const selection of selections) {
    const key = monthKey(selection.at)
    const bucket = distinctByMonth.get(key) ?? new Set<RecipeId>()
    bucket.add(selection.recipeId)
    distinctByMonth.set(key, bucket)
  }
  const earliest = selections.reduce<number | null>(
    (oldest, selection) => (oldest === null ? selection.at : Math.min(oldest, selection.at)),
    null,
  )
  const seriesFrom = start ?? earliest
  const monthlyDiversity =
    seriesFrom === null
      ? []
      : monthRange(seriesFrom, now).map((month) => ({
          month,
          distinctRecipes: distinctByMonth.get(month)?.size ?? 0,
        }))

  // 6. Most purchased ingredients — bought, so again only from completed lists.
  // An ingredient counts once per list, however many recipes put it there.
  const purchaseCounts = new Map<IngredientId, number>()

  for (const list of completedLists) {
    const onThisList = new Set<IngredientId>()
    for (const entry of list.recipeEntries) {
      if (!inPeriod(countedAt(list, entry.addedAt))) {
        continue
      }

      for (const line of recipeById.get(entry.recipeId)?.lines ?? []) {
        // Struck off the list, or a pantry staple a recipe merely mentions
        // (salt, oil): neither was bought. Typed in by hand, a staple counts.
        const isStaple = ingredients.get(line.ingredientId)?.isPantryStaple ?? false

        if (contributesIngredient(entry, line.ingredientId) && !isStaple) {
          onThisList.add(line.ingredientId)
        }
      }
    }

    for (const item of list.freeItems) {
      if (item.ingredientId && inPeriod(countedAt(list, item.addedAt))) {
        onThisList.add(item.ingredientId)
      }
    }
    for (const ingredientId of onThisList) {
      purchaseCounts.set(ingredientId, (purchaseCounts.get(ingredientId) ?? 0) + 1)
    }
  }
  const topPurchasedIngredients = [...purchaseCounts]
    .flatMap(([ingredientId, count]) => {
      const found = ingredients.get(ingredientId)
      return found ? [{ ingredient: found, count }] : []
    })
    .sort((a, b) => b.count - a.count || byName(a.ingredient.name, b.ingredient.name))
    .slice(0, TOP_INGREDIENTS)

  return {
    period,
    topSelected,
    neverCooked,
    lastCooked,
    dietSplit,
    monthlyDiversity,
    topPurchasedIngredients,
  }
}

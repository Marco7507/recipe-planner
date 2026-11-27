import type { CookLog } from '../model/cook-log'
import type { RecipeId } from '../model/identifiers'
import type { Recipe } from '../model/recipe'
import { familyTagsOf, matchesTagFilter, type Tag } from '../model/tag'
import { weightedIndex, type RandomSource } from './random'

/**
 * Draws a selection of dishes. See SPEC.md §5.6. Pure and deterministic: time
 * and randomness are injected, so a given seed always produces a given menu.
 */

export enum Weighting {
  /** Weight grows with the days since a dish was last selected. */
  FairRotation = 'fair-rotation',
  /** Weight grows with how well rated and how often chosen a dish is. */
  Favorites = 'favorites',
  Uniform = 'uniform',
}

/** The constraints that were given up on, in the order they were given up. */
export enum RelaxedConstraint {
  RecentSelection = 'recent-selection',
  FamilyDiversity = 'family-diversity',
  MaxDuration = 'max-duration',
  Tags = 'tags',
}

export interface RecentSelection {
  readonly recipeId: RecipeId
  readonly at: number
}

export interface GenerateMealSelectionInput {
  readonly count: number
  readonly candidates: readonly Recipe[]
  readonly cookLogs: readonly CookLog[]
  readonly recentSelections: readonly RecentSelection[]
  readonly filters: { readonly tags?: readonly Tag[]; readonly maxDurationMinutes?: number }
  readonly excludeSelectedWithinDays: number
  readonly maxPerFamily: number
  readonly weighting: Weighting
  readonly lockedRecipeIds: readonly RecipeId[]
  /**
   * Never drawn, whatever gets relaxed: dishes already on the list (adding
   * them again would do nothing, so the menu would come up short) and the dish
   * being rerolled (drawing it again is no reroll at all).
   */
  readonly excludedRecipeIds?: readonly RecipeId[]
  readonly now: number
  readonly random: RandomSource
}

export interface GenerateMealSelectionResult {
  readonly picked: readonly Recipe[]
  readonly relaxedConstraints: readonly RelaxedConstraint[]
  readonly shortfall: number
}

export const DEFAULT_EXCLUDE_SELECTED_WITHIN_DAYS = 21
export const DEFAULT_MAX_PER_FAMILY = 1

const DAY_MS = 24 * 60 * 60 * 1000

/** Days since last selection are capped here, so "long ago" plateaus. */
const FAIR_ROTATION_CAP_DAYS = 180

/**
 * Relaxation levels, applied in order until the selection is full. Tags come
 * last because they are the most intentional filter: someone asking for
 * vegetarian does not want beef.
 */
const RELAXATION_ORDER: readonly RelaxedConstraint[] = [
  RelaxedConstraint.RecentSelection,
  RelaxedConstraint.FamilyDiversity,
  RelaxedConstraint.MaxDuration,
  RelaxedConstraint.Tags,
]

interface RecipeStats {
  readonly lastSelectedAt: number | null
  readonly selectionCount: number
  readonly averageRating: number
}

function statsByRecipe(
  recipes: readonly Recipe[],
  cookLogs: readonly CookLog[],
  recentSelections: readonly RecentSelection[],
): ReadonlyMap<RecipeId, RecipeStats> {
  const stats = new Map<RecipeId, { lastSelectedAt: number | null; selectionCount: number }>()
  const ratings = new Map<RecipeId, { sum: number; count: number }>()

  for (const recipe of recipes) stats.set(recipe.id, { lastSelectedAt: null, selectionCount: 0 })

  for (const selection of recentSelections) {
    const entry = stats.get(selection.recipeId)
    if (!entry) {
      continue
    }

    entry.selectionCount += 1
    entry.lastSelectedAt = Math.max(entry.lastSelectedAt ?? selection.at, selection.at)
  }

  for (const log of cookLogs) {
    if (log.rating === undefined) {
      continue
    }

    const entry = ratings.get(log.recipeId) ?? { sum: 0, count: 0 }
    ratings.set(log.recipeId, { sum: entry.sum + log.rating, count: entry.count + 1 })
  }

  return new Map(
    [...stats].map(([recipeId, entry]) => {
      const rating = ratings.get(recipeId)
      return [
        recipeId,
        {
          lastSelectedAt: entry.lastSelectedAt,
          selectionCount: entry.selectionCount,
          averageRating: rating && rating.count > 0 ? rating.sum / rating.count : 0,
        },
      ]
    }),
  )
}

function weightOf(
  recipe: Recipe,
  stats: ReadonlyMap<RecipeId, RecipeStats>,
  weighting: Weighting,
  now: number,
): number {
  if (weighting === Weighting.Uniform) {
    return 1
  }

  const entry = stats.get(recipe.id)
  if (!entry) {
    return 1
  }

  if (weighting === Weighting.FairRotation) {
    if (entry.lastSelectedAt === null) {
      return FAIR_ROTATION_CAP_DAYS
    }

    const days = (now - entry.lastSelectedAt) / DAY_MS
    return Math.min(Math.max(days, 0), FAIR_ROTATION_CAP_DAYS)
  }

  return (1 + entry.averageRating) * Math.log(1 + entry.selectionCount)
}

/**
 * A recipe with no stated duration passes a duration filter: an unknown
 * duration is not evidence of a long recipe, and §1.1 guarantees plenty of
 * recipes will have none.
 */
function matchesDuration(recipe: Recipe, maxDurationMinutes: number | undefined): boolean {
  if (maxDurationMinutes === undefined) {
    return true
  }
  if (recipe.durationMinutes === null) {
    return true
  }

  return recipe.durationMinutes <= maxDurationMinutes
}

export function generateMealSelection(
  input: GenerateMealSelectionInput,
): GenerateMealSelectionResult {
  const {
    count,
    candidates,
    cookLogs,
    recentSelections,
    filters,
    excludeSelectedWithinDays,
    maxPerFamily,
    weighting,
    lockedRecipeIds,
    excludedRecipeIds = [],
    now,
    random,
  } = input

  const excluded = new Set(excludedRecipeIds)

  const byId = new Map(candidates.map((recipe) => [recipe.id, recipe]))
  const locked = lockedRecipeIds
    .map((id) => byId.get(id))
    .filter((recipe): recipe is Recipe => recipe !== undefined)
    .slice(0, Math.max(count, 0))

  const picked: Recipe[] = [...locked]
  const pickedIds = new Set(picked.map((recipe) => recipe.id))
  const familyUse = new Map<Tag, number>()
  const useFamilies = (recipe: Recipe) => {
    for (const tag of familyTagsOf(recipe.tags)) {
      familyUse.set(tag, (familyUse.get(tag) ?? 0) + 1)
    }
  }
  for (const recipe of picked) useFamilies(recipe)

  const stats = statsByRecipe(candidates, cookLogs, recentSelections)
  const lastSelectedCutoff = now - excludeSelectedWithinDays * DAY_MS
  // The deepest level that actually produced a dish. Everything up to it was
  // relaxed while drawing, so that is exactly what the UI has to disclose.
  let deepestProductiveLevel = 0

  for (let level = 0; level <= RELAXATION_ORDER.length; level += 1) {
    if (picked.length >= count) {
      break
    }

    const ignoreRecency = level > 0
    const ignoreFamily = level > 1
    const ignoreDuration = level > 2
    const ignoreTags = level > 3

    const eligible = candidates.filter((recipe) => {
      if (pickedIds.has(recipe.id) || excluded.has(recipe.id)) {
        return false
      }

      if (!ignoreTags && filters.tags && !matchesTagFilter(recipe.tags, filters.tags)) {
        return false
      }
      if (!ignoreDuration && !matchesDuration(recipe, filters.maxDurationMinutes)) {
        return false
      }
      if (!ignoreRecency) {
        const lastSelectedAt = stats.get(recipe.id)?.lastSelectedAt
        if (
          lastSelectedAt !== null &&
          lastSelectedAt !== undefined &&
          lastSelectedAt > lastSelectedCutoff
        ) {
          return false
        }
      }
      return true
    })

    const pool = [...eligible]
    let pickedAtThisLevel = 0

    while (picked.length < count && pool.length > 0) {
      const allowed = ignoreFamily
        ? pool
        : pool.filter((recipe) =>
            familyTagsOf(recipe.tags).every((tag) => (familyUse.get(tag) ?? 0) < maxPerFamily),
          )
      if (allowed.length === 0) {
        break
      }

      const weights = allowed.map((recipe) => weightOf(recipe, stats, weighting, now))
      const chosen = allowed[weightedIndex(weights, random)]
      if (!chosen) {
        break
      }

      picked.push(chosen)
      pickedIds.add(chosen.id)
      useFamilies(chosen)
      pool.splice(pool.indexOf(chosen), 1)
      pickedAtThisLevel += 1
    }

    // A relaxation that bought no dish changed nothing, so it is not reported.
    if (pickedAtThisLevel > 0) {
      deepestProductiveLevel = Math.max(deepestProductiveLevel, level)
    }
  }

  return {
    picked,
    relaxedConstraints: RELAXATION_ORDER.slice(0, deepestProductiveLevel),
    shortfall: Math.max(count - picked.length, 0),
  }
}

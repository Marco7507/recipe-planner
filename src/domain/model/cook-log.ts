import type { CookLogId, RecipeId } from './identifiers'

/** Ratings are deliberately coarse: meh, good, excellent. */
export type CookRating = 1 | 2 | 3

/** One "I cooked this" event. See SPEC.md §5.2. */
export interface CookLog {
  readonly id: CookLogId
  readonly recipeId: RecipeId
  readonly at: number
  readonly rating?: CookRating
  readonly updatedAt: number
  readonly deletedAt?: number
}

import type { CookLogId, RecipeId } from './identifiers'

/** Ratings are deliberately coarse. The numbers are what goes to storage. */
export enum CookRating {
  Meh = 1,
  Good = 2,
  Excellent = 3,
}

export const COOK_RATINGS: readonly CookRating[] = [
  CookRating.Meh,
  CookRating.Good,
  CookRating.Excellent,
]

/** One "I cooked this" event. See SPEC.md §5.2. */
export interface CookLog {
  readonly id: CookLogId
  readonly recipeId: RecipeId
  readonly at: number
  readonly rating?: CookRating
  readonly updatedAt: number
  readonly deletedAt?: number
}

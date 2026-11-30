import type { AisleId } from './aisle'
import type { IngredientId } from './identifiers'
import type { Unit } from './unit'

/**
 * An ingredient in the catalogue. See SPEC.md §5.2.
 *
 * Ingredients are never created through a form (§1.1): typing an unknown name
 * creates one on the spot with an inferred aisle, which is why
 * `isAisleInferred` exists — Réglages offers to tidy those up later.
 */
export interface Ingredient {
  readonly id: IngredientId
  readonly name: string
  readonly aliases: readonly string[]
  readonly aisle: AisleId
  readonly defaultUnit: Unit
  readonly isPantryStaple: boolean
  readonly isAisleInferred: boolean
  readonly updatedAt: number
  readonly deletedAt?: number
}

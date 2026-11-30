import { availableAisle } from '../../domain/model/aisle'
import type { Ingredient } from '../../domain/model/ingredient'
import { Unit } from '../../domain/model/unit'
import { inferAisle } from '../../domain/services/infer-aisle'
import type { QuickAddParse } from '../../domain/services/parse-quick-add'
import { resolveIngredient } from '../../domain/services/parse-quick-add'
import type { Clock, IdGenerator, IngredientRepository, SettingsRepository } from '../ports'

/**
 * Turning typed text into catalogue entries, shared by the three services that
 * accept free text. See SPEC.md §1.1: an unknown ingredient is created on the
 * spot with inferred defaults — no dialog, no confirmation, no interruption.
 * The catalogue is a by-product of use, never a prerequisite for it.
 */

export interface ResolvedLine {
  readonly parse: QuickAddParse
  readonly ingredient: Ingredient
  readonly wasCreated: boolean
}

export interface IngredientResolutionDeps {
  readonly ingredients: IngredientRepository
  readonly settings: SettingsRepository
  readonly clock: Clock
  readonly ids: IdGenerator
}

export async function resolveOrCreateIngredients(
  parses: readonly QuickAddParse[],
  deps: IngredientResolutionDeps,
): Promise<readonly ResolvedLine[]> {
  const [ingredients, settings] = await Promise.all([
    deps.ingredients.findAll(),
    deps.settings.get(),
  ])
  const known = [...ingredients]
  const created: Ingredient[] = []
  const resolved: ResolvedLine[] = []
  const now = deps.clock.now()

  for (const parse of parses) {
    // `known` grows as we go, so two lines naming the same unknown ingredient
    // create it once and the second one simply resolves to it.
    const existing = resolveIngredient(parse.name, known)
    if (existing) {
      resolved.push({ parse, ingredient: existing, wasCreated: false })
      continue
    }

    const ingredient: Ingredient = {
      id: deps.ids.generate(),
      name: parse.name,
      aliases: [],
      aisle: availableAisle(inferAisle(parse.name), settings?.aisleOrder),
      defaultUnit: parse.unit ?? Unit.Piece,
      isPantryStaple: false,
      // Flagged so "Ranger mes ingrédients" (§8.6) can offer a tidy-up later.
      isAisleInferred: true,
      updatedAt: now,
    }
    created.push(ingredient)
    known.push(ingredient)
    resolved.push({ parse, ingredient, wasCreated: true })
  }

  if (created.length > 0) {
    await deps.ingredients.saveAll(created)
  }

  return resolved
}

import type {
  Clock,
  IngredientRepository,
  RecipeRepository,
  SettingsRepository,
} from '../../application/ports'
import { availableAisle, isAisle, type AisleId } from '../../domain/model/aisle'
import { CURRENT_SEED_VERSION, defaultAppSettings } from '../../domain/model/app-settings'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Recipe, RecipeLine } from '../../domain/model/recipe'
import { isTag, type Tag } from '../../domain/model/tag'
import { isUnit } from '../../domain/model/unit'
import ingredientSeed from '../../../seed-data/ingredients.json'
import recipeSeed from '../../../seed-data/recipes.json'

/**
 * First-launch data, versioned by `AppSettings.seedVersion` (SPEC.md §9).
 *
 * Seeding is a `put` per record under a stable id, so re-running it on a bumped
 * version refreshes the shipped entries without touching anything the user
 * created — and without duplicating an ingredient they have since renamed.
 */

interface IngredientSeed {
  readonly id: string
  readonly name: string
  readonly aliases: readonly string[]
  readonly aisle: string
  readonly defaultUnit: string
  readonly isPantryStaple: boolean
}

interface RecipeLineSeed {
  readonly ingredient: string
  readonly quantity: number | null
  readonly unit: string | null
  readonly isOptional?: boolean
  readonly note?: string
}

interface RecipeSeed {
  readonly id: string
  readonly name: string
  readonly servings: number
  readonly durationMinutes: number | null
  readonly tags: readonly string[]
  readonly lines: readonly RecipeLineSeed[]
  readonly steps: readonly string[]
}

export interface SeedDatabaseDeps {
  readonly ingredients: IngredientRepository
  readonly recipes: RecipeRepository
  readonly settings: SettingsRepository
  readonly clock: Clock
}

/**
 * The seed files are JSON, so every value that stands for an enum is checked
 * rather than cast: a typo in the data fails the build's own tests, not a
 * user's shopping list.
 */
function toIngredient(
  seed: IngredientSeed,
  at: number,
  aisleOrder: readonly AisleId[],
): Ingredient {
  if (!isAisle(seed.aisle)) {
    throw new Error(`Seed ingredient ${seed.id} has an unknown aisle: ${seed.aisle}`)
  }

  if (!isUnit(seed.defaultUnit)) {
    throw new Error(`Seed ingredient ${seed.id} has an unknown unit: ${seed.defaultUnit}`)
  }

  return {
    id: seed.id,
    name: seed.name,
    aliases: seed.aliases,
    aisle: availableAisle(seed.aisle, aisleOrder),
    defaultUnit: seed.defaultUnit,
    isPantryStaple: seed.isPantryStaple,
    // Shipped ingredients are filed by hand, so there is nothing to tidy up.
    isAisleInferred: false,
    updatedAt: at,
  }
}

function toRecipe(seed: RecipeSeed, at: number): Recipe {
  const tags = seed.tags.filter((tag): tag is Tag => isTag(tag))
  if (tags.length !== seed.tags.length) {
    throw new Error(`Seed recipe ${seed.id} carries a tag outside the vocabulary`)
  }

  const lines: RecipeLine[] = seed.lines.map((line) => {
    if (line.unit !== null && !isUnit(line.unit)) {
      throw new Error(`Seed recipe ${seed.id} has an unknown unit: ${line.unit}`)
    }

    return {
      ingredientId: line.ingredient,
      quantity: line.quantity ?? null,
      unit: line.unit,
      isOptional: line.isOptional ?? false,
      ...(line.note === undefined ? {} : { note: line.note }),
    }
  })

  return {
    id: seed.id,
    name: seed.name,
    servings: seed.servings,
    lines,
    steps: seed.steps,
    tags,
    durationMinutes: seed.durationMinutes,
    createdAt: at,
    updatedAt: at,
  }
}

export const SEED_INGREDIENTS = ingredientSeed as readonly IngredientSeed[]
export const SEED_RECIPES = recipeSeed as readonly RecipeSeed[]

/** Returns true when it actually wrote something. */
export async function seedDatabaseIfNeeded(deps: SeedDatabaseDeps): Promise<boolean> {
  const at = deps.clock.now()
  const current = (await deps.settings.get()) ?? defaultAppSettings(at)
  if (current.seedVersion >= CURRENT_SEED_VERSION) {
    return false
  }

  await deps.ingredients.saveAll(
    SEED_INGREDIENTS.map((seed) => toIngredient(seed, at, current.aisleOrder)),
  )
  await deps.recipes.saveAll(SEED_RECIPES.map((seed) => toRecipe(seed, at)))
  await deps.settings.save({ ...current, seedVersion: CURRENT_SEED_VERSION, updatedAt: at })
  return true
}

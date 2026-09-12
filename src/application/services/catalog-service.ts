import { defaultAppSettings, type AppSettings } from '../../domain/model/app-settings'
import type { Aisle } from '../../domain/model/aisle'
import { DEFAULT_AISLE_ORDER } from '../../domain/model/aisle'
import { IngredientInUseError } from '../../domain/errors'
import type { IngredientId } from '../../domain/model/identifiers'
import type { Ingredient } from '../../domain/model/ingredient'
import {
  parseIngredientLines,
  type ParsedIngredientLine,
} from '../../domain/services/parse-ingredient-lines'
import { parseQuickAdd, type QuickAddParse } from '../../domain/services/parse-quick-add'
import type {
  Clock,
  IdGenerator,
  IngredientRepository,
  RecipeRepository,
  SettingsRepository,
  Subscribable,
} from '../ports'
import { mapSubscribable } from '../reactive'
import { DataLock, type TaskQueue } from '../task-queue'
import { resolveOrCreateIngredients, type ResolvedLine } from './ingredient-resolution'

/**
 * The ingredient catalogue and the app settings. See SPEC.md §6.2 and §8.6.
 */

export interface CatalogServiceDeps {
  readonly ingredients: IngredientRepository
  readonly recipes: RecipeRepository
  readonly settings: SettingsRepository
  readonly clock: Clock
  readonly ids: IdGenerator
  /** Shared with every other writing service, cf. task-queue.ts. */
  readonly queue: TaskQueue
}

export function createCatalogService(deps: CatalogServiceDeps) {
  const { ingredients, recipes, settings, clock, queue } = deps

  const currentSettings = async (): Promise<AppSettings> =>
    (await settings.get()) ?? defaultAppSettings(clock.now())

  return {
    observeIngredients(): Subscribable<readonly Ingredient[]> {
      return mapSubscribable(ingredients.observeAll(), (all) =>
        [...all].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      )
    },

    /** The ingredients still waiting for the tidy-up card of §8.6. */
    observeIngredientsToTidy(): Subscribable<readonly Ingredient[]> {
      return mapSubscribable(ingredients.observeAll(), (all) =>
        all.filter((ingredient) => ingredient.isAisleInferred),
      )
    },

    observeSettings(): Subscribable<AppSettings> {
      return mapSubscribable(settings.observe(), (found) => found ?? defaultAppSettings(0))
    },

    /** Live preview for the quick-add field and the recipe textarea. */
    async parseIngredientText(text: string): Promise<readonly ParsedIngredientLine[]> {
      return parseIngredientLines(text, await ingredients.findAll())
    },

    async parseQuickAddText(text: string): Promise<QuickAddParse> {
      return parseQuickAdd(text, await ingredients.findAll())
    },

    async resolveOrCreateIngredients(
      parses: readonly QuickAddParse[],
    ): Promise<readonly ResolvedLine[]> {
      return queue.run([DataLock.Ingredients], async () => resolveOrCreateIngredients(parses, deps))
    },

    async saveIngredient(ingredient: Ingredient): Promise<void> {
      await ingredients.save({ ...ingredient, updatedAt: clock.now() })
    },

    /** Confirming an aisle is what clears the "to tidy" flag (§8.6). */
    async confirmIngredientAisle(id: IngredientId, aisle: Aisle): Promise<void> {
      await queue.run([DataLock.Ingredients], async () => {
        const found = await ingredients.findById(id)
        if (!found) {
          return
        }

        await ingredients.save({ ...found, aisle, isAisleInferred: false, updatedAt: clock.now() })
      })
    },

    async setPantryStaple(id: IngredientId, isPantryStaple: boolean): Promise<void> {
      await queue.run([DataLock.Ingredients], async () => {
        const found = await ingredients.findById(id)
        if (!found) {
          return
        }

        await ingredients.save({ ...found, isPantryStaple, updatedAt: clock.now() })
      })
    },

    /** Blocked while a recipe still uses it, listing which ones (§14.1). */
    async deleteIngredient(id: IngredientId): Promise<void> {
      const users = await recipes.findByIngredient(id)
      if (users.length > 0) {
        throw new IngredientInUseError(users.map((recipe) => recipe.name))
      }
      await ingredients.softDelete(id, clock.now())
    },

    async reorderAisles(aisleOrder: readonly Aisle[]): Promise<void> {
      // Anything the caller forgot keeps its default place rather than vanishing.
      const complete = [
        ...aisleOrder,
        ...DEFAULT_AISLE_ORDER.filter((aisle) => !aisleOrder.includes(aisle)),
      ]
      await queue.run([DataLock.Settings], async () =>
        settings.save({
          ...(await currentSettings()),
          aisleOrder: complete,
          updatedAt: clock.now(),
        }),
      )
    },

    async updateSettings(patch: Partial<Omit<AppSettings, 'updatedAt'>>): Promise<void> {
      await queue.run([DataLock.Settings], async () =>
        settings.save({ ...(await currentSettings()), ...patch, updatedAt: clock.now() }),
      )
    },
  }
}

export type CatalogService = ReturnType<typeof createCatalogService>

import { defaultAppSettings, type AppSettings } from '../../domain/model/app-settings'
import { Aisle, isAisle, MAX_AISLE_NAME_LENGTH, type AisleId } from '../../domain/model/aisle'
import {
  AisleError,
  AisleErrorReason,
  IngredientInUseError,
  IngredientNameTakenError,
} from '../../domain/errors'
import { foldText, matchKey } from '../../domain/text'
import type { IngredientId } from '../../domain/model/identifiers'
import type { Ingredient } from '../../domain/model/ingredient'
import {
  aliasesTakingOver,
  mergeInList,
  mergeInRecipe,
  withoutIngredient,
} from '../../domain/services/correct-catalog'
import {
  parseIngredientLines,
  type ParsedIngredientLine,
} from '../../domain/services/parse-ingredient-lines'
import {
  parseQuickAdd,
  resolveIngredient,
  type QuickAddParse,
} from '../../domain/services/parse-quick-add'
import type {
  Clock,
  IdGenerator,
  IngredientRepository,
  RecipeRepository,
  SettingsRepository,
  ShoppingListRepository,
  Subscribable,
} from '../ports'
import { mapSubscribable } from '../reactive'
import { DataLock, type TaskQueue } from '../task-queue'
import { resolveOrCreateIngredients, type ResolvedLine } from './ingredient-resolution'

/**
 * The ingredient catalogue and the app settings. See SPEC.md §6.2 and §8.6.
 */

/** The fields of an ingredient the catalogue screen lets you change. */
export type IngredientPatch = Partial<
  Pick<Ingredient, 'aisle' | 'defaultUnit' | 'aliases' | 'isPantryStaple'>
>

export interface IngredientUse {
  /** The recipes that prevent deleting it (§14.1). */
  readonly recipeNames: readonly string[]
  readonly isOnList: boolean
}

export interface CatalogServiceDeps {
  readonly ingredients: IngredientRepository
  readonly recipes: RecipeRepository
  readonly lists: ShoppingListRepository
  readonly settings: SettingsRepository
  readonly clock: Clock
  readonly ids: IdGenerator
  readonly defaultAisleNames: Readonly<Record<Aisle, string>>
  /** Shared with every other writing service, cf. task-queue.ts. */
  readonly queue: TaskQueue
}

export function createCatalogService(deps: CatalogServiceDeps) {
  const { ingredients, recipes, lists, settings, clock, ids, defaultAisleNames, queue } = deps

  const currentSettings = async (): Promise<AppSettings> =>
    (await settings.get()) ?? defaultAppSettings(clock.now())

  const saveSettings = (current: AppSettings, patch: Partial<AppSettings>): Promise<void> =>
    settings.save({ ...current, ...patch, updatedAt: clock.now() })

  const requireAisle = (current: AppSettings, id: AisleId): void => {
    if (!current.aisleOrder.includes(id)) {
      throw new AisleError(AisleErrorReason.Unavailable)
    }
  }

  const requireUnused = async (id: IngredientId): Promise<void> => {
    const users = await recipes.findByIngredient(id)

    if (users.length > 0) {
      throw new IngredientInUseError(users.map((recipe) => recipe.name))
    }
  }

  /**
   * Changes some fields of an ingredient, read fresh inside the lock.
   *
   * The edit screen used to send back the whole ingredient it had loaded when
   * it opened, so changing the unit after the aisle wrote the stale
   * "aisle inferred" flag back and the ingredient reappeared in the tidy-up
   * list. A patch only carries what the user actually touched.
   *
   * Choosing an aisle, from anywhere, is what clears the "to tidy" flag.
   */
  const updateIngredient = async (id: IngredientId, patch: IngredientPatch): Promise<void> => {
    const locks =
      patch.aisle === undefined ? [DataLock.Ingredients] : [DataLock.Ingredients, DataLock.Settings]
    await queue.run(locks, async () => {
      const found = await ingredients.findById(id)

      if (!found) {
        return
      }

      if (patch.aisle !== undefined) {
        requireAisle(await currentSettings(), patch.aisle)
      }

      await ingredients.save({
        ...found,
        ...patch,
        ...(patch.aisle === undefined ? {} : { isAisleInferred: false }),
        updatedAt: clock.now(),
      })
    })
  }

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
      return queue.run([DataLock.Ingredients, DataLock.Settings], () =>
        resolveOrCreateIngredients(parses, deps),
      )
    },

    updateIngredient,

    /** Confirming an aisle is what clears the "to tidy" flag (§8.6). */
    async confirmIngredientAisle(id: IngredientId, aisle: AisleId): Promise<void> {
      await updateIngredient(id, { aisle })
    },

    async setPantryStaple(id: IngredientId, isPantryStaple: boolean): Promise<void> {
      await updateIngredient(id, { isPantryStaple })
    },

    /**
     * Recipes and lists point at the id, so they show the new name at once.
     * A name another ingredient already answers to is refused, naming that
     * ingredient: the two are the same product, which `mergeIngredient` settles.
     */
    async renameIngredient(id: IngredientId, name: string): Promise<void> {
      await queue.run([DataLock.Ingredients], async () => {
        const all = await ingredients.findAll()
        const found = all.find((ingredient) => ingredient.id === id)
        const trimmed = name.trim()

        if (!found || trimmed === '' || trimmed === found.name) {
          return
        }

        const taken = resolveIngredient(
          trimmed,
          all.filter((ingredient) => ingredient.id !== id),
        )

        if (taken) {
          throw new IngredientNameTakenError(taken.id)
        }

        const key = matchKey(trimmed)
        const aliases = found.aliases.filter((alias) => matchKey(alias) !== key)

        await ingredients.save({
          ...found,
          name: trimmed,
          aliases: aliasesTakingOver({ name: trimmed, aliases }, [found.name]),
          updatedAt: clock.now(),
        })
      })
    },

    /**
     * Makes two entries for the same product one: `to` keeps its name and its
     * aisle, and takes the place of `from` in every recipe and list. Archived
     * lists follow, or the statistics would forget what was bought.
     */
    async mergeIngredient(from: IngredientId, to: IngredientId): Promise<void> {
      await queue.run(
        [DataLock.Ingredients, DataLock.Recipes, DataLock.ShoppingLists],
        async () => {
          const [source, target] = await Promise.all([
            ingredients.findById(from),
            ingredients.findById(to),
          ])

          if (!source || !target || from === to) {
            return
          }

          const at = clock.now()
          const merge = { from, to }
          const allRecipes = await recipes.findAll()
          const allLists = await lists.findAll()
          const recipesById = new Map(allRecipes.map((recipe) => [recipe.id, recipe]))

          const changedRecipes = allRecipes
            .map((recipe) => mergeInRecipe(recipe, merge, at))
            .filter((recipe) => recipe !== recipesById.get(recipe.id))
          const changedLists = allLists
            .map((list) => mergeInList(list, merge, recipesById, at))
            .filter((list, index) => list !== allLists[index])

          await ingredients.correct({
            ingredients: [
              {
                ...target,
                aliases: aliasesTakingOver(target, [source.name, ...source.aliases]),
                updatedAt: at,
              },
              { ...source, deletedAt: at, updatedAt: at },
            ],
            recipes: changedRecipes,
            lists: changedLists,
          })
        },
      )
    },

    /** What deleting an ingredient would run into, or take with it. */
    async findIngredientUse(id: IngredientId): Promise<IngredientUse> {
      const [users, active] = await Promise.all([recipes.findByIngredient(id), lists.getActive()])

      return {
        recipeNames: users.map((recipe) => recipe.name),
        isOnList: active?.freeItems.some((item) => item.ingredientId === id) ?? false,
      }
    },

    /**
     * Deletes an ingredient nobody wants any more, off the shopping list too.
     * Refused while a recipe uses it, like `deleteIngredient`.
     */
    async discardIngredient(id: IngredientId): Promise<void> {
      await queue.run(
        [DataLock.Ingredients, DataLock.Recipes, DataLock.ShoppingLists],
        async () => {
          await requireUnused(id)
          const found = await ingredients.findById(id)

          if (!found) {
            return
          }

          const at = clock.now()
          const active = await lists.getActive()
          const isOnList = active?.freeItems.some((item) => item.ingredientId === id)

          await ingredients.correct({
            ingredients: [{ ...found, deletedAt: at, updatedAt: at }],
            recipes: [],
            lists: active && isOnList ? [withoutIngredient(active, id, at)] : [],
          })
        },
      )
    },

    /** Blocked while a recipe still uses it, listing which ones (§14.1). */
    async deleteIngredient(id: IngredientId): Promise<void> {
      // Both locks: a recipe saved in between must not start using an
      // ingredient this has just decided nobody uses.
      await queue.run([DataLock.Ingredients, DataLock.Recipes], async () => {
        await requireUnused(id)
        await ingredients.softDelete(id, clock.now())
      })
    },

    async saveAisle(name: string, id?: AisleId): Promise<void> {
      await queue.run([DataLock.Settings], async () => {
        const current = await currentSettings()
        const trimmed = name.trim()
        const key = foldText(trimmed)

        if (key === '' || trimmed.length > MAX_AISLE_NAME_LENGTH || /[\r\n\t]/.test(trimmed)) {
          throw new AisleError(AisleErrorReason.InvalidName)
        }

        if (id !== undefined) {
          requireAisle(current, id)
        }

        const names = current.aisleNames ?? {}
        const duplicate = current.aisleOrder.some((aisle) => {
          const label = names[aisle] ?? (isAisle(aisle) ? defaultAisleNames[aisle] : '')
          return aisle !== id && foldText(label) === key
        })

        if (duplicate) {
          throw new AisleError(AisleErrorReason.DuplicateName)
        }

        const aisle: AisleId = id ?? `custom-${ids.generate()}`
        await saveSettings(current, {
          aisleOrder: id === undefined ? [...current.aisleOrder, aisle] : current.aisleOrder,
          aisleNames: { ...names, [aisle]: trimmed },
        })
      })
    },

    async deleteAisle(id: AisleId): Promise<void> {
      await queue.run([DataLock.Ingredients, DataLock.Settings], async () => {
        const current = await currentSettings()

        if (id === Aisle.Other) {
          throw new AisleError(AisleErrorReason.Fallback)
        }

        requireAisle(current, id)

        if ((await ingredients.findAll()).some((ingredient) => ingredient.aisle === id)) {
          throw new AisleError(AisleErrorReason.InUse)
        }

        const aisleNames = { ...current.aisleNames }
        delete aisleNames[id]
        await saveSettings(current, {
          aisleOrder: current.aisleOrder.filter((aisle) => aisle !== id),
          aisleNames,
        })
      })
    },

    async reorderAisles(aisleOrder: readonly AisleId[]): Promise<void> {
      await queue.run([DataLock.Settings], async () => {
        const current = await currentSettings()
        // A stale reorder must neither restore deleted aisles nor drop newly added ones.
        const complete = [...new Set([...aisleOrder, ...current.aisleOrder])].filter((aisle) =>
          current.aisleOrder.includes(aisle),
        )
        await saveSettings(current, { aisleOrder: complete })
      })
    },

    async updateSettings(
      patch: Partial<Omit<AppSettings, 'updatedAt' | 'aisleOrder' | 'aisleNames'>>,
    ): Promise<void> {
      await queue.run([DataLock.Settings], async () => saveSettings(await currentSettings(), patch))
    },
  }
}

export type CatalogService = ReturnType<typeof createCatalogService>

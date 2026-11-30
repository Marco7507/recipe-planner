import { defaultAppSettings } from '../../domain/model/app-settings'
import type { CookLog, CookRating } from '../../domain/model/cook-log'
import type { IngredientId, PhotoId, RecipeId } from '../../domain/model/identifiers'
import type { Recipe, RecipeLine } from '../../domain/model/recipe'
import type { Tag } from '../../domain/model/tag'
import type { Unit } from '../../domain/model/unit'
import {
  findCookableRecipes,
  type CookableRecipe,
} from '../../domain/services/find-cookable-recipes'
import {
  DEFAULT_EXCLUDE_SELECTED_WITHIN_DAYS,
  DEFAULT_MAX_PER_FAMILY,
  generateMealSelection,
  Weighting,
  type GenerateMealSelectionResult,
} from '../../domain/services/generate-meal-selection'
import { parseIngredientLines } from '../../domain/services/parse-ingredient-lines'
import type { QuickAddParse } from '../../domain/services/parse-quick-add'
import type {
  Clock,
  CookLogRepository,
  IdGenerator,
  IngredientRepository,
  PhotoStore,
  RandomSource,
  RecipeRepository,
  SettingsRepository,
  ShoppingListRepository,
  Subscribable,
} from '../ports'
import { combineLatest, mapSubscribable } from '../reactive'
import { DataLock, type TaskQueue } from '../task-queue'
import { resolveOrCreateIngredients } from './ingredient-resolution'

/**
 * The recipe book: reading it, writing to it, cooking from it and drawing
 * dishes out of it. See SPEC.md §6.2.
 */

import { contributesIngredient, ShoppingListStatus } from '../../domain/model/shopping-list'
export interface RecipeCard {
  readonly recipe: Recipe
  readonly lastCookedAt: number | null
  readonly cookCount: number
}

/**
 * One ingredient line as the edit screen sends it. A line naming an ingredient
 * the catalogue does not have yet carries its `name` instead of an id, and the
 * ingredient is created on save (§1.1) — the structured view must never drop it.
 * A stored `RecipeLine` is a valid `RecipeLineInput` as it is.
 */
export interface RecipeLineInput {
  readonly ingredientId?: IngredientId
  /** Resolved, or created, when there is no `ingredientId`. */
  readonly name?: string
  readonly quantity: number | null
  readonly unit: Unit | null
  readonly note?: string
  readonly isOptional: boolean
}

/**
 * What the edit screen sends back. Only `name` is required (§1.1): ingredients
 * arrive either as structured lines or as raw textarea text parsed here, unknown
 * ones created with inferred defaults, never through a form.
 */
export interface RecipeInput {
  readonly id?: RecipeId
  readonly name: string
  readonly servings?: number
  readonly ingredientText?: string
  readonly lines?: readonly RecipeLineInput[]
  readonly steps?: readonly string[]
  readonly tags?: readonly Tag[]
  readonly durationMinutes?: number | null
  readonly photoId?: PhotoId | null
  readonly sourceUrl?: string | null
}

export interface GenerateMealsOptions {
  readonly count: number
  readonly tags?: readonly Tag[]
  readonly maxDurationMinutes?: number
  readonly weighting?: Weighting
  readonly lockedRecipeIds?: readonly RecipeId[]
  /** Never drawn — the dish being rerolled, typically. */
  readonly excludedRecipeIds?: readonly RecipeId[]
  readonly excludeSelectedWithinDays?: number
  readonly maxPerFamily?: number
}

export interface RecipeServiceDeps {
  readonly recipes: RecipeRepository
  readonly ingredients: IngredientRepository
  readonly cookLogs: CookLogRepository
  readonly lists: ShoppingListRepository
  readonly settings: SettingsRepository
  /**
   * A recipe owns its photo: replacing it or deleting the recipe deletes the
   * blob. Optional only until every composition root passes it.
   */
  readonly photos: PhotoStore
  readonly clock: Clock
  readonly ids: IdGenerator
  readonly random: RandomSource
  /** Shared with every other writing service, cf. task-queue.ts. */
  readonly queue: TaskQueue
}

export function createRecipeService(deps: RecipeServiceDeps) {
  const { recipes, ingredients, cookLogs, lists, settings, photos, clock, ids, random, queue } =
    deps

  const cookStats = (logs: readonly CookLog[]) => {
    const stats = new Map<RecipeId, { lastCookedAt: number; cookCount: number }>()
    for (const log of logs) {
      const entry = stats.get(log.recipeId)
      stats.set(log.recipeId, {
        lastCookedAt: Math.max(entry?.lastCookedAt ?? log.at, log.at),
        cookCount: (entry?.cookCount ?? 0) + 1,
      })
    }
    return stats
  }

  return {
    observeCatalog(): Subscribable<readonly RecipeCard[]> {
      return mapSubscribable(
        combineLatest([recipes.observeAll(), cookLogs.observeAll()]),
        ([allRecipes, logs]) => {
          const stats = cookStats(logs)
          return [...allRecipes]
            .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
            .map((recipe) => ({
              recipe,
              lastCookedAt: stats.get(recipe.id)?.lastCookedAt ?? null,
              cookCount: stats.get(recipe.id)?.cookCount ?? 0,
            }))
        },
      )
    },

    observeRecipe(id: RecipeId): Subscribable<Recipe | null> {
      return mapSubscribable(
        recipes.observeAll(),
        (all) => all.find((recipe) => recipe.id === id) ?? null,
      )
    },

    async findById(id: RecipeId): Promise<Recipe | null> {
      return recipes.findById(id)
    },

    /**
     * Creates or updates a recipe. Unknown ingredients in the textarea are
     * created as a side effect — that is the whole point of §1.1 — and the
     * structured `lines` win when both are given, since they come from the
     * detailed view the user just edited.
     */
    async save(input: RecipeInput): Promise<Recipe> {
      // Saving may create ingredients the textarea named for the first time.
      return queue.run([DataLock.Recipes, DataLock.Ingredients, DataLock.Settings], async () =>
        saveRecipe(input),
      )
    },

    /**
     * Several recipes at once — the bulk text import. Each one is saved exactly
     * as the edit screen would save it, unknown ingredients created on the way,
     * and all of them in one critical section, so an ingredient two recipes
     * share is created once.
     */
    async saveMany(inputs: readonly RecipeInput[]): Promise<readonly Recipe[]> {
      return queue.run([DataLock.Recipes, DataLock.Ingredients, DataLock.Settings], async () => {
        const saved: Recipe[] = []

        for (const input of inputs) {
          saved.push(await saveRecipe(input))
        }

        return saved
      })
    },

    /**
     * Deleting a recipe on the active list is allowed: its entry goes with it
     * and the UI says so (§14.2).
     */
    async delete(id: RecipeId): Promise<void> {
      // The recipe goes, and its entry on the active list goes with it (§14.2).
      await queue.run([DataLock.Recipes, DataLock.ShoppingLists], async () => {
        const at = clock.now()
        const recipe = await recipes.findById(id)
        await recipes.softDelete(id, at)

        if (recipe?.photoId) {
          await deletePhoto(recipe.photoId)
        }

        const active = await lists.getActive()
        if (!active?.recipeEntries.some((entry) => entry.recipeId === id)) {
          return
        }

        await lists.save({
          ...active,
          recipeEntries: active.recipeEntries.filter((entry) => entry.recipeId !== id),
          updatedAt: at,
        })
      })
    },

    async logCooking(recipeId: RecipeId, rating?: CookRating): Promise<CookLog> {
      return queue.run([DataLock.CookLogs], async () => {
        const at = clock.now()
        const log: CookLog = {
          id: ids.generate(),
          recipeId,
          at,
          ...(rating === undefined ? {} : { rating }),
          updatedAt: at,
        }

        await cookLogs.save(log)
        return log
      })
    },

    async rateCooking(cookLogId: string, rating: CookRating): Promise<void> {
      await queue.run([DataLock.CookLogs], async () => {
        const log = (await cookLogs.findAll()).find((candidate) => candidate.id === cookLogId)
        if (!log) {
          return
        }

        await cookLogs.save({ ...log, rating, updatedAt: clock.now() })
      })
    },

    /**
     * Draws a menu. Past selections come from the lists themselves — there is
     * no event table (§5.10).
     */
    async generateMeals(options: GenerateMealsOptions): Promise<GenerateMealSelectionResult> {
      const allLists = await lists.findAll()
      const recentSelections = allLists.flatMap((list) =>
        list.recipeEntries.map((entry) => ({ recipeId: entry.recipeId, at: entry.addedAt })),
      )

      // Dishes already on the list are never offered: adding them again does
      // nothing, so "Ajouter les 5 plats" used to add three.
      const onTheList = ((await lists.getActive())?.recipeEntries ?? []).map(
        (entry) => entry.recipeId,
      )

      return generateMealSelection({
        count: options.count,
        candidates: await recipes.findAll(),
        cookLogs: await cookLogs.findAll(),
        recentSelections,
        filters: {
          ...(options.tags === undefined ? {} : { tags: options.tags }),
          ...(options.maxDurationMinutes === undefined
            ? {}
            : { maxDurationMinutes: options.maxDurationMinutes }),
        },
        excludeSelectedWithinDays:
          options.excludeSelectedWithinDays ?? DEFAULT_EXCLUDE_SELECTED_WITHIN_DAYS,
        maxPerFamily: options.maxPerFamily ?? DEFAULT_MAX_PER_FAMILY,
        weighting: options.weighting ?? Weighting.FairRotation,
        lockedRecipeIds: options.lockedRecipeIds ?? [],
        excludedRecipeIds: [...onTheList, ...(options.excludedRecipeIds ?? [])],
        now: clock.now(),
        random,
      })
    },

    async commitGeneratedMeals(recipeIds: readonly RecipeId[], servings?: number): Promise<void> {
      await queue.run([DataLock.ShoppingLists], async () => commitMeals(recipeIds, servings))
    },

    /**
     * "What can I cook?" — with no explicit pantry, the answer is based on
     * what is already on the shopping list, which is the §8.6 shortcut.
     */
    async findCookableRecipes(
      availableIngredientIds?: readonly IngredientId[],
    ): Promise<readonly CookableRecipe[]> {
      const available = availableIngredientIds ?? (await ingredientsOnActiveList())
      return findCookableRecipes({
        recipes: await recipes.findAll(),
        ingredients: new Map((await ingredients.findAll()).map((item) => [item.id, item])),
        availableIngredientIds: available,
      })
    },
  }

  async function commitMeals(
    recipeIds: readonly RecipeId[],
    servings: number | undefined,
  ): Promise<void> {
    const at = clock.now()
    const defaults = (await settings.get()) ?? defaultAppSettings(at)
    const wanted = servings ?? defaults.defaultServings

    const active = (await lists.getActive()) ?? {
      id: ids.generate(),
      status: ShoppingListStatus.Active as const,
      recipeEntries: [],
      freeItems: [],
      checkedLines: [],
      createdAt: at,
      updatedAt: at,
    }

    const already = new Set(active.recipeEntries.map((entry) => entry.recipeId))
    await lists.save({
      ...active,
      recipeEntries: [
        ...active.recipeEntries,
        ...recipeIds
          .filter((recipeId) => !already.has(recipeId))
          .map((recipeId) => ({ recipeId, servings: wanted, addedAt: at })),
      ],
      updatedAt: at,
    })
  }

  async function saveRecipe(input: RecipeInput): Promise<Recipe> {
    const at = clock.now()
    const existing = input.id ? await recipes.findById(input.id) : null

    let lines: readonly RecipeLine[] = existing?.lines ?? []

    if (input.lines !== undefined) {
      lines = await resolveLines(input.lines)
    } else if (input.ingredientText !== undefined) {
      const parses = parseIngredientLines(input.ingredientText, await ingredients.findAll())
      const resolved = await resolveOrCreateIngredients(parses, deps)
      const parsed = resolved.map(({ parse, ingredient }) => ({
        ingredientId: ingredient.id,
        quantity: parse.quantity,
        unit: parse.unit,
        isOptional: false,
      }))

      lines = carryOverLineDetails(parsed, existing?.lines ?? [])
    }

    const defaults = (await settings.get()) ?? defaultAppSettings(at)
    const photoId = input.photoId === undefined ? existing?.photoId : (input.photoId ?? undefined)
    const sourceUrl =
      input.sourceUrl === undefined ? existing?.sourceUrl : (input.sourceUrl ?? undefined)

    const recipe: Recipe = {
      id: existing?.id ?? input.id ?? ids.generate(),
      name: input.name.trim(),
      servings: input.servings ?? existing?.servings ?? defaults.defaultServings,
      lines,
      steps: input.steps ?? existing?.steps ?? [],
      tags: input.tags ?? existing?.tags ?? [],
      durationMinutes:
        input.durationMinutes === undefined
          ? (existing?.durationMinutes ?? null)
          : input.durationMinutes,
      ...(photoId === undefined ? {} : { photoId }),
      ...(sourceUrl === undefined ? {} : { sourceUrl }),
      createdAt: existing?.createdAt ?? at,
      updatedAt: at,
    }

    await recipes.save(recipe)

    if (existing?.photoId && existing.photoId !== recipe.photoId) {
      await deletePhoto(existing.photoId)
    }

    return recipe
  }

  /**
   * Structured lines as sent by the edit screen. Lines without an id name an
   * ingredient that may not exist yet: they are resolved, or created, exactly
   * like textarea lines, and keep their place in the recipe.
   */
  async function resolveLines(inputs: readonly RecipeLineInput[]): Promise<readonly RecipeLine[]> {
    const unnamed = inputs.filter(
      (line) => line.ingredientId === undefined && (line.name ?? '').trim() !== '',
    )
    const parses: QuickAddParse[] = unnamed.map((line) => ({
      quantity: line.quantity,
      unit: line.unit,
      name: (line.name ?? '').trim(),
      ingredient: null,
      isVague: false,
    }))
    const resolved = await resolveOrCreateIngredients(parses, deps)

    let next = 0
    return inputs.flatMap((line): RecipeLine[] => {
      let ingredientId = line.ingredientId

      if (ingredientId === undefined) {
        if ((line.name ?? '').trim() === '') {
          return []
        }

        ingredientId = resolved[next]?.ingredient.id
        next += 1
      }

      if (ingredientId === undefined) {
        return []
      }

      return [
        {
          ingredientId,
          quantity: line.quantity,
          unit: line.unit,
          isOptional: line.isOptional,
          ...(line.note === undefined ? {} : { note: line.note }),
        },
      ]
    })
  }

  /**
   * A photo is only ever referenced by the recipe that took it, so once that
   * recipe lets go of it the blob is garbage. Best effort: the recipe is
   * already saved, and an orphan blob only costs space.
   */
  async function deletePhoto(photoId: PhotoId): Promise<void> {
    try {
      await photos.delete(photoId)
    } catch {
      // Nothing to tell the user: their change went through.
    }
  }

  async function ingredientsOnActiveList(): Promise<readonly IngredientId[]> {
    const active = await lists.getActive()
    if (!active) {
      return []
    }

    const found = new Set<IngredientId>()
    const byId = new Map((await recipes.findAll()).map((recipe) => [recipe.id, recipe]))
    for (const entry of active.recipeEntries) {
      for (const line of byId.get(entry.recipeId)?.lines ?? []) {
        if (contributesIngredient(entry, line.ingredientId)) {
          found.add(line.ingredientId)
        }
      }
    }
    for (const item of active.freeItems) {
      if (item.ingredientId) {
        found.add(item.ingredientId)
      }
    }
    return [...found]
  }
}

/**
 * Re-parsed text knows nothing of what the textarea cannot show — the optional
 * flag and the note. Each re-parsed line takes them back from the first unused
 * original line naming the same ingredient.
 */
function carryOverLineDetails(
  parsed: readonly RecipeLine[],
  original: readonly RecipeLine[],
): readonly RecipeLine[] {
  const unused = [...original]

  return parsed.map((line) => {
    const at = unused.findIndex((candidate) => candidate.ingredientId === line.ingredientId)
    if (at === -1) {
      return line
    }

    const [match] = unused.splice(at, 1)
    if (!match) {
      return line
    }

    return {
      ...line,
      isOptional: match.isOptional,
      ...(match.note === undefined ? {} : { note: match.note }),
    }
  })
}

export type RecipeService = ReturnType<typeof createRecipeService>

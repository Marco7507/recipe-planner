import { defaultAppSettings, type AppSettings } from '../../domain/model/app-settings'
import type { CookLog } from '../../domain/model/cook-log'
import type { FreeItemId, RecipeId, ShoppingListId } from '../../domain/model/identifiers'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Recipe } from '../../domain/model/recipe'
import {
  assertMutable,
  checkedLineOf,
  ShoppingListStatus,
  withLineChecked,
  withQuantityBadgeDismissed,
  withStaleChecksRemoved,
  type RecipeEntry,
  type ShoppingList,
} from '../../domain/model/shopping-list'
import type { Quantity } from '../../domain/model/unit'
import { quantitiesAddedSince } from '../../domain/units/convert'
import {
  aggregateShoppingList,
  type AggregatedLine,
} from '../../domain/services/aggregate-shopping-list'
import { parseQuickAdd } from '../../domain/services/parse-quick-add'
import type {
  Clock,
  CookLogRepository,
  IdGenerator,
  IngredientRepository,
  RecipeRepository,
  SettingsRepository,
  ShoppingListRepository,
  Subscribable,
} from '../ports'
import { combineLatest, mapSubscribable } from '../reactive'
import { DataLock, type TaskQueue } from '../task-queue'
import { resolveOrCreateIngredients } from './ingredient-resolution'

/**
 * Everything that happens to the active shopping list. See SPEC.md §6.2.
 * `observeActiveList` is the read model of §5.5 — there is no separate
 * read-model layer, the service that owns the data exposes it.
 */

/**
 * An aggregated line plus what the screen needs to draw it: whether it is
 * ticked, and what has been added since it was. The domain aggregates; deciding
 * what the shop-floor view looks like is this layer's job.
 */
export interface ShoppingListLine extends AggregatedLine {
  readonly isChecked: boolean
  /** The "+200 g" badge of §5.5. Empty when nothing was added since ticking. */
  readonly addedQuantities: readonly Quantity[]
}

export interface ShoppingListEntryView {
  readonly entry: RecipeEntry
  /** null when the recipe was deleted after being added (§14.2). */
  readonly recipe: Recipe | null
}

export interface ShoppingListView {
  readonly list: ShoppingList | null
  readonly lines: readonly ShoppingListLine[]
  readonly entries: readonly ShoppingListEntryView[]
  readonly checkedCount: number
  readonly totalCount: number
}

export interface ShoppingListServiceDeps {
  readonly lists: ShoppingListRepository
  readonly recipes: RecipeRepository
  readonly ingredients: IngredientRepository
  readonly cookLogs: CookLogRepository
  readonly settings: SettingsRepository
  readonly clock: Clock
  readonly ids: IdGenerator
  /** Shared with every other writing service, cf. task-queue.ts. */
  readonly queue: TaskQueue
}

function buildView(
  list: ShoppingList | null,
  recipes: readonly Recipe[],
  ingredients: readonly Ingredient[],
  settings: AppSettings,
): ShoppingListView {
  if (!list) {
    return { list: null, lines: [], entries: [], checkedCount: 0, totalCount: 0 }
  }

  const recipeMap = new Map(recipes.map((recipe) => [recipe.id, recipe]))

  const aggregated = aggregateShoppingList({
    list,
    recipes: recipeMap,
    ingredients: new Map(ingredients.map((ingredient) => [ingredient.id, ingredient])),
    settings,
  })

  const lines = aggregated.map((line): ShoppingListLine => {
    const checked = checkedLineOf(list, line.key)

    return {
      ...line,
      isChecked: checked !== null,
      addedQuantities: checked ? quantitiesAddedSince(checked.quantities, line.quantities) : [],
    }
  })

  return {
    list,
    lines,
    entries: list.recipeEntries.map((entry) => ({
      entry,
      recipe: recipeMap.get(entry.recipeId) ?? null,
    })),
    checkedCount: lines.filter((line) => line.isChecked).length,
    totalCount: lines.length,
  }
}

export function createShoppingListService(deps: ShoppingListServiceDeps) {
  const { lists, recipes, ingredients, cookLogs, settings, clock, ids, queue } = deps

  const emptyList = (at: number): ShoppingList => ({
    id: ids.generate(),
    status: ShoppingListStatus.Active,
    recipeEntries: [],
    freeItems: [],
    checkedLines: [],
    createdAt: at,
    updatedAt: at,
  })

  /** The active list is created lazily, so a fresh install has no empty row. */
  const ensureActive = async (): Promise<ShoppingList> => {
    const active = await lists.getActive()
    if (active) {
      return active
    }

    const created = emptyList(clock.now())
    await lists.save(created)
    return created
  }

  const currentSettings = async (): Promise<AppSettings> =>
    (await settings.get()) ?? defaultAppSettings(clock.now())

  /** Aggregates once, off the repositories, for the commands that need a line. */
  const currentLines = async (
    list: ShoppingList,
    overrides: Partial<AppSettings> = {},
  ): Promise<readonly AggregatedLine[]> =>
    aggregateShoppingList({
      list,
      recipes: new Map((await recipes.findAll()).map((recipe) => [recipe.id, recipe])),
      ingredients: new Map((await ingredients.findAll()).map((item) => [item.id, item])),
      settings: { ...(await currentSettings()), ...overrides },
    })

  /**
   * Every line the list holds, including the pantry staples the settings hide:
   * a hidden line is still a line, and its tick must survive.
   */
  const everyLineKey = async (list: ShoppingList): Promise<ReadonlySet<string>> => {
    const lines = await currentLines(list, { hidePantryStaples: false })
    return new Set(lines.map((line) => line.key))
  }

  /**
   * Read, change, write — as one critical section. Without the queue, two
   * commands overlapping would each read the list before the other wrote it,
   * and one of the two changes would simply vanish.
   */
  const update = (change: (list: ShoppingList, at: number) => ShoppingList): Promise<void> =>
    queue.run([DataLock.ShoppingLists], async () => {
      const at = clock.now()
      const active = await ensureActive()
      assertMutable(active)

      const next = change(active, at)
      if (next !== active) {
        await lists.save(next)
      }
    })

  /**
   * Applies a change, then drops the ticks whose line it removed. Only the
   * commands that can make a line disappear pay for the extra aggregation.
   */
  const updateAndPrune = async (
    change: (list: ShoppingList, at: number) => ShoppingList,
  ): Promise<void> => {
    await update(change)

    await queue.run([DataLock.ShoppingLists], async () => {
      const active = await lists.getActive()

      if (!active) {
        return
      }

      const pruned = withStaleChecksRemoved(active, await everyLineKey(active), clock.now())

      if (pruned !== active) {
        await lists.save(pruned)
      }
    })
  }

  return {
    observeActiveList(): Subscribable<ShoppingListView> {
      return mapSubscribable(
        combineLatest([
          lists.observeActive(),
          recipes.observeAll(),
          ingredients.observeAll(),
          settings.observe(),
        ]),
        ([list, allRecipes, allIngredients, appSettings]) =>
          buildView(list, allRecipes, allIngredients, appSettings ?? defaultAppSettings(0)),
      )
    },

    observeArchivedLists(limit = 20): Subscribable<readonly ShoppingList[]> {
      return mapSubscribable(lists.observeAll(), (all) =>
        all
          .filter((list) => list.status === ShoppingListStatus.Archived)
          .sort((a, b) => (b.closedAt ?? b.updatedAt) - (a.closedAt ?? a.updatedAt))
          .slice(0, limit),
      )
    },

    async addRecipe(recipeId: RecipeId, servings?: number): Promise<void> {
      const recipe = await recipes.findById(recipeId)
      if (!recipe) {
        return
      }

      const wanted = servings ?? (await currentSettings()).defaultServings
      await update((list, at) => {
        if (list.recipeEntries.some((entry) => entry.recipeId === recipeId)) {
          return list
        }

        return {
          ...list,
          recipeEntries: [...list.recipeEntries, { recipeId, servings: wanted, addedAt: at }],
          updatedAt: at,
        }
      })
    },

    async removeRecipe(recipeId: RecipeId): Promise<void> {
      await updateAndPrune((list, at) => ({
        ...list,
        recipeEntries: list.recipeEntries.filter((entry) => entry.recipeId !== recipeId),
        updatedAt: at,
      }))
    },

    /** Servings go in half steps, never below a half portion (§14.4). */
    async changeEntryServings(recipeId: RecipeId, servings: number): Promise<void> {
      const rounded = Math.max(0.5, Math.round(servings * 2) / 2)
      await update((list, at) => ({
        ...list,
        recipeEntries: list.recipeEntries.map((entry) =>
          entry.recipeId === recipeId ? { ...entry, servings: rounded } : entry,
        ),
        updatedAt: at,
      }))
    },

    /**
     * Quick-add. The text is parsed, and an unknown ingredient is created there
     * and then with an inferred aisle, so the second time you type it, it is
     * already filed in the right section (§8.1).
     */
    async addFreeItem(text: string): Promise<void> {
      // Resolving is inside the lock too: typing the same unknown name twice in
      // a row must create the ingredient once, not twice.
      const parsed = await queue.run([DataLock.Ingredients], async () => {
        const parse = parseQuickAdd(text, await ingredients.findAll())
        if (parse.name.trim() === '') {
          return null
        }

        const [resolved] = await resolveOrCreateIngredients([parse], deps)
        return { parse, ingredient: resolved?.ingredient ?? null }
      })
      if (!parsed) {
        return
      }

      const at = clock.now()
      await update((list) => ({
        ...list,
        freeItems: [
          ...list.freeItems,
          {
            id: ids.generate(),
            label: parsed.ingredient?.name ?? parsed.parse.name,
            quantity: parsed.parse.quantity,
            unit: parsed.parse.unit,
            ...(parsed.ingredient ? { ingredientId: parsed.ingredient.id } : {}),
            addedAt: at,
          },
        ],
        updatedAt: at,
      }))
    },

    async removeFreeItem(freeItemId: FreeItemId): Promise<void> {
      await updateAndPrune((list, at) => ({
        ...list,
        freeItems: list.freeItems.filter((item) => item.id !== freeItemId),
        updatedAt: at,
      }))
    },

    /**
     * Removes a whole aggregated line: its free items go, and so does its
     * contribution from every recipe on the list — which is what a swipe means.
     */
    async removeLine(lineKey: string): Promise<void> {
      const active = await lists.getActive()
      if (!active) {
        return
      }

      const line = (await currentLines(active)).find((candidate) => candidate.key === lineKey)
      if (!line) {
        return
      }

      await updateAndPrune((list, at) => ({
        ...list,
        freeItems: list.freeItems.filter(
          (item) =>
            `free:${item.id}` !== lineKey &&
            (line.ingredientId === null || item.ingredientId !== line.ingredientId),
        ),
        recipeEntries: list.recipeEntries.filter(
          (entry) => !line.sources.some((source) => source.recipeId === entry.recipeId),
        ),
        checkedLines: list.checkedLines.filter((line) => line.key !== lineKey),
        updatedAt: at,
      }))
    },

    async toggleLineChecked(lineKey: string, checked: boolean): Promise<void> {
      const active = await ensureActive()
      const line = (await currentLines(active)).find((candidate) => candidate.key === lineKey)
      await update((list, at) =>
        withLineChecked(list, lineKey, checked, line?.quantities ?? [], at),
      )
    },

    async dismissQuantityBadge(lineKey: string): Promise<void> {
      const active = await ensureActive()
      const line = (await currentLines(active)).find((candidate) => candidate.key === lineKey)
      if (!line) {
        return
      }

      await update((list, at) => withQuantityBadgeDismissed(list, lineKey, line.quantities, at))
    },

    /**
     * Archives the list, opens a fresh one and, if asked, records the selected
     * dishes as cooked. See §6.2.
     */
    async completeShopping(options: { logCooking?: boolean } = {}): Promise<void> {
      // Archiving one list, opening another and writing the cook logs is one
      // step: a reader must never see two active lists, or none.
      await queue.run([DataLock.ShoppingLists, DataLock.CookLogs], async () => {
        const at = clock.now()
        const active = await lists.getActive()
        if (!active) {
          return
        }

        await lists.save({
          ...active,
          status: ShoppingListStatus.Archived,
          closedAt: at,
          updatedAt: at,
        })
        await lists.save(emptyList(at))

        if (options.logCooking) {
          const logs: CookLog[] = active.recipeEntries.map((entry) => ({
            id: ids.generate(),
            recipeId: entry.recipeId,
            at,
            updatedAt: at,
          }))
          if (logs.length > 0) {
            await cookLogs.saveAll(logs)
          }
        }
      })
    },

    /** "Refaire cette liste": pours an archived list back into the active one. */
    async restoreArchivedList(listId: ShoppingListId): Promise<void> {
      const archived = await lists.findById(listId)
      if (!archived) {
        return
      }

      await update((list, at) => {
        const alreadyThere = new Set(list.recipeEntries.map((entry) => entry.recipeId))
        return {
          ...list,
          recipeEntries: [
            ...list.recipeEntries,
            ...archived.recipeEntries
              .filter((entry) => !alreadyThere.has(entry.recipeId))
              .map((entry) => ({ ...entry, addedAt: at })),
          ],
          freeItems: [
            ...list.freeItems,
            ...archived.freeItems.map((item) => ({ ...item, id: ids.generate(), addedAt: at })),
          ],
          updatedAt: at,
        }
      })
    },
  }
}

export type ShoppingListService = ReturnType<typeof createShoppingListService>

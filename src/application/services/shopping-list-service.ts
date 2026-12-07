import { defaultAppSettings, type AppSettings } from '../../domain/model/app-settings'
import type { CookLog } from '../../domain/model/cook-log'
import type {
  FreeItemId,
  IngredientId,
  RecipeId,
  ShoppingListId,
} from '../../domain/model/identifiers'
import {
  assertMutable,
  checkedLineOf,
  isChecked,
  ShoppingListStatus,
  type CheckedLine,
  type FreeItem,
  type RecipeEntry,
  withLineChecked,
  withQuantityBadgeDismissed,
  withStaleChecksRemoved,
  type ShoppingList,
} from '../../domain/model/shopping-list'
import {
  aggregateShoppingList,
  freeItemLineKey,
  ingredientLineKey,
  type AggregatedLine,
} from '../../domain/services/aggregate-shopping-list'
import { parseQuickAdd } from '../../domain/services/parse-quick-add'
import { matchKey } from '../../domain/text'
import { buildShoppingListView, type ShoppingListView } from './shopping-list-view'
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

/** What `removeLine` took off the list, so the undo toast can put it back. */
export interface RemovedLine {
  readonly lineKey: string
  readonly ingredientId: IngredientId | null
  readonly freeItems: readonly FreeItem[]
  /** The recipes whose entry now has this ingredient struck off. */
  readonly excludedFrom: readonly RecipeId[]
  readonly checkedLine: CheckedLine | null
}

export interface RecentShoppingRecipes {
  readonly closedAt: number
  readonly entries: readonly {
    readonly recipeId: RecipeId
    readonly name: string | null
    readonly servings: number
  }[]
}

const archiveDate = (list: ShoppingList): number => list.closedAt ?? list.updatedAt

const archivedByDate = (lists: readonly ShoppingList[]): ShoppingList[] =>
  lists
    .filter((list) => list.status === ShoppingListStatus.Archived)
    .sort((a, b) => archiveDate(b) - archiveDate(a))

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
   *
   * The change may read other data (the aggregated lines, say) — it does so
   * inside the lock, so what it read is still true when it writes. When
   * `prune` is set, ticks whose line the change removed are dropped in the
   * same step, so nobody ever sees the list half-updated.
   */
  const update = (
    change: (list: ShoppingList, at: number) => ShoppingList | Promise<ShoppingList>,
    options: { prune?: boolean } = {},
  ): Promise<void> =>
    queue.run([DataLock.ShoppingLists], async () => {
      const at = clock.now()
      const active = await ensureActive()
      assertMutable(active)

      let next = await change(active, at)

      if (options.prune && next !== active) {
        next = withStaleChecksRemoved(next, await everyLineKey(next), at)
      }

      if (next !== active) {
        await lists.save(next)
      }
    })

  /** The line as the screen shows it right now, or null once it is gone. */
  const lineOf = async (list: ShoppingList, lineKey: string): Promise<AggregatedLine | null> =>
    (await currentLines(list, { hidePantryStaples: false })).find(
      (candidate) => candidate.key === lineKey,
    ) ?? null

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
          buildShoppingListView(
            list,
            allRecipes,
            allIngredients,
            appSettings ?? defaultAppSettings(0),
          ),
      )
    },

    observeArchivedLists(limit = 20): Subscribable<readonly ShoppingList[]> {
      return mapSubscribable(lists.observeAll(), (all) => archivedByDate(all).slice(0, limit))
    },

    observeRecentShoppingRecipes(): Subscribable<RecentShoppingRecipes | null> {
      return mapSubscribable(
        combineLatest([lists.observeAll(), recipes.observeAll()]),
        ([allLists, allRecipes]) => {
          // A quick trip for loose items should not hide the last planned meals.
          const list = archivedByDate(allLists).find(
            (archived) => archived.recipeEntries.length > 0,
          )

          if (!list) {
            return null
          }

          const names = new Map(allRecipes.map(({ id, name }) => [id, name]))
          return {
            closedAt: archiveDate(list),
            entries: list.recipeEntries.map(({ recipeId, servings }) => ({
              recipeId,
              name: names.get(recipeId) ?? null,
              servings,
            })),
          }
        },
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
      await update(
        (list, at) => ({
          ...list,
          recipeEntries: list.recipeEntries.filter((entry) => entry.recipeId !== recipeId),
          updatedAt: at,
        }),
        { prune: true },
      )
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
      const parsed = await queue.run([DataLock.Ingredients, DataLock.Settings], async () => {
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

      await update((list, at) => {
        const item: FreeItem = {
          id: ids.generate(),
          label: parsed.ingredient?.name ?? parsed.parse.name,
          quantity: parsed.parse.quantity,
          unit: parsed.parse.unit,
          ...(parsed.ingredient ? { ingredientId: parsed.ingredient.id } : {}),
          addedAt: at,
        }

        // Typing something already ticked means you need it again: the line
        // comes back unticked, at the top of its aisle, instead of the new
        // item vanishing into a struck-through line nobody looks at.
        const key = parsed.ingredient
          ? ingredientLineKey(parsed.ingredient.id)
          : freeItemLineKey(item.id)

        return {
          ...list,
          freeItems: [...list.freeItems, item],
          checkedLines: list.checkedLines.filter((line) => line.key !== key),
          updatedAt: at,
        }
      })
    },

    async removeFreeItem(freeItemId: FreeItemId): Promise<void> {
      await update(
        (list, at) => ({
          ...list,
          freeItems: list.freeItems.filter((item) => item.id !== freeItemId),
          updatedAt: at,
        }),
        { prune: true },
      )
    },

    /**
     * Removes one aggregated line — and only that line. Its free items go; the
     * recipes that needed it stay on the list, with this ingredient struck off
     * their entry, so deleting the onions never takes the whole dish (and every
     * other ingredient of it) with them.
     *
     * Returns what was removed, for the undo toast, or null if the line was
     * already gone.
     */
    async removeLine(lineKey: string): Promise<RemovedLine | null> {
      let removed: RemovedLine | null = null

      await update(
        async (list, at) => {
          const line = await lineOf(list, lineKey)

          if (!line) {
            return list
          }

          const ingredientId = line.ingredientId

          const freeItems = list.freeItems.filter(
            (item) =>
              freeItemLineKey(item.id) === lineKey ||
              (ingredientId !== null && item.ingredientId === ingredientId),
          )

          const recipeIds = new Set(line.sources.map((source) => source.recipeId))

          removed = {
            lineKey,
            ingredientId,
            freeItems,
            excludedFrom: [...recipeIds],
            checkedLine: checkedLineOf(list, lineKey),
          }

          return {
            ...list,
            freeItems: list.freeItems.filter((item) => !freeItems.includes(item)),
            recipeEntries: list.recipeEntries.map((entry) => {
              if (ingredientId === null || !recipeIds.has(entry.recipeId)) {
                return entry
              }

              return {
                ...entry,
                excludedIngredientIds: [...(entry.excludedIngredientIds ?? []), ingredientId],
              }
            }),
            checkedLines: list.checkedLines.filter((checked) => checked.key !== lineKey),
            updatedAt: at,
          }
        },
        { prune: true },
      )

      return removed
    },

    /** The undo of `removeLine`: puts back exactly what it took. */
    async restoreLine(removed: RemovedLine): Promise<void> {
      await update((list, at) => {
        const present = new Set(list.freeItems.map((item) => item.id))
        const excludedFrom = new Set(removed.excludedFrom)
        const checkedLine = removed.checkedLine

        return {
          ...list,
          freeItems: [
            ...list.freeItems,
            ...removed.freeItems.filter((item) => !present.has(item.id)),
          ],
          recipeEntries: list.recipeEntries.map((entry) => {
            if (removed.ingredientId === null || !excludedFrom.has(entry.recipeId)) {
              return entry
            }

            const excluded = (entry.excludedIngredientIds ?? []).filter(
              (id) => id !== removed.ingredientId,
            )

            const restored: RecipeEntry = {
              recipeId: entry.recipeId,
              servings: entry.servings,
              addedAt: entry.addedAt,
            }

            return excluded.length > 0 ? { ...restored, excludedIngredientIds: excluded } : restored
          }),
          checkedLines:
            checkedLine && !isChecked(list, removed.lineKey)
              ? [...list.checkedLines, checkedLine]
              : list.checkedLines,
          updatedAt: at,
        }
      })
    },

    async toggleLineChecked(lineKey: string, checked: boolean): Promise<void> {
      await update(async (list, at) => {
        const line = await lineOf(list, lineKey)

        // A line that vanished in the meantime cannot be ticked; unticking is
        // always safe.
        if (!line && checked) {
          return list
        }

        return withLineChecked(list, lineKey, checked, line?.quantities ?? [], at)
      })
    },

    async dismissQuantityBadge(lineKey: string): Promise<void> {
      await update(async (list, at) => {
        const line = await lineOf(list, lineKey)

        if (!line) {
          return list
        }

        return withQuantityBadgeDismissed(list, lineKey, line.quantities, at)
      })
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

    /**
     * "Refaire cette liste": pours an archived list back into the active one.
     *
     * Only what is not there yet: restoring twice, or a list sharing items with
     * the current one, used to double the free items ("2 l lait" became 4 l).
     * Dishes deleted since are left out — they would show as a nameless row.
     * Returns how many dishes and items were added.
     */
    async restoreArchivedList(listId: ShoppingListId): Promise<number> {
      const archived = await lists.findById(listId)

      if (!archived) {
        return 0
      }

      const existing = new Set((await recipes.findAll()).map((recipe) => recipe.id))
      let added = 0

      await update((list, at) => {
        const entriesThere = new Set(list.recipeEntries.map((entry) => entry.recipeId))
        const itemsThere = new Set(list.freeItems.map(freeItemIdentity))

        const entries = archived.recipeEntries
          .filter((entry) => existing.has(entry.recipeId) && !entriesThere.has(entry.recipeId))
          .map((entry) => ({ ...entry, addedAt: at }))

        const items = archived.freeItems
          .filter((item) => !itemsThere.has(freeItemIdentity(item)))
          .map((item) => ({ ...item, id: ids.generate(), addedAt: at }))

        added = entries.length + items.length

        if (added === 0) {
          return list
        }

        return {
          ...list,
          recipeEntries: [...list.recipeEntries, ...entries],
          freeItems: [...list.freeItems, ...items],
          updatedAt: at,
        }
      })

      return added
    },
  }
}

/** Two free items are the same thing when they name the same ingredient. */
function freeItemIdentity(item: FreeItem): string {
  return item.ingredientId ?? `label:${matchKey(item.label)}`
}

export type ShoppingListService = ReturnType<typeof createShoppingListService>

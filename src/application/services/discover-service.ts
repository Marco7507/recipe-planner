import {
  catalogRecipeTags,
  type CatalogRecipe,
  type CatalogSource,
} from '../../domain/model/catalog-recipe'
import type { Recipe } from '../../domain/model/recipe'
import { searchCatalog, type CatalogCriteria } from '../../domain/services/search-catalog'
import type { CatalogFailure, RecipeCatalog, RecipeRepository, Subscribable } from '../ports'
import { mapSubscribable } from '../reactive'
import type { RecipeInput } from './recipe-service'

/**
 * « Découvrir » (SPEC.md §5.11): searching recipes the user does not have yet,
 * and adding one to their book in a single tap, like a favourite.
 *
 * The service knows the catalogue only through its port, and saves through the
 * recipe book's own command, so an added recipe is parsed, its unknown
 * ingredients created and its lines made shoppable exactly as if it had been
 * typed — nothing here duplicates that path.
 */

export type CatalogSearch =
  | {
      readonly ok: true
      readonly recipes: readonly CatalogRecipe[]
      readonly source: CatalogSource
    }
  | { readonly ok: false; readonly reason: CatalogFailure }

export enum AddToLibraryFailure {
  NotFound = 'catalog-recipe-not-found',
}

export type AddToLibraryResult =
  | {
      readonly ok: true
      readonly recipe: Recipe
      /** True when the book already had it: nothing was written. */
      readonly alreadyInLibrary: boolean
    }
  | { readonly ok: false; readonly reason: CatalogFailure | AddToLibraryFailure }

export interface DiscoverServiceDeps {
  readonly catalog: RecipeCatalog
  readonly recipes: RecipeRepository
  /** The recipe book's save command: queued, and creating unknown ingredients. */
  readonly saveRecipe: (input: RecipeInput) => Promise<Recipe>
}

/**
 * What adding a catalogue recipe saves. The ingredient lines go through the
 * same text parser as a pasted recipe (§5.7), which is what turns
 * "2càs - Moutarde" into a line the shopping list can add up.
 */
export function catalogRecipeToInput(recipe: CatalogRecipe): RecipeInput {
  return {
    name: recipe.name,
    ...(recipe.servings === null ? {} : { servings: recipe.servings }),
    ingredientText: recipe.ingredients.map((line) => line.text).join('\n'),
    steps: recipe.steps,
    tags: catalogRecipeTags(recipe),
    durationMinutes: recipe.durationMinutes,
    sourceUrl: recipe.sourceUrl,
  }
}

export function createDiscoverService(deps: DiscoverServiceDeps) {
  const { catalog, recipes, saveRecipe } = deps

  // A double tap on the heart must not add the recipe twice. The book is
  // checked before saving, and the save itself runs later in the write
  // queue, so two overlapping adds of one recipe share one promise.
  const adding = new Map<string, Promise<AddToLibraryResult>>()

  const findInLibrary = async (sourceUrl: string): Promise<Recipe | null> =>
    (await recipes.findAll()).find(
      (recipe) => recipe.deletedAt === undefined && recipe.sourceUrl === sourceUrl,
    ) ?? null

  const add = async (id: string): Promise<AddToLibraryResult> => {
    const loaded = await catalog.load()
    if (!loaded.ok) {
      return { ok: false, reason: loaded.reason }
    }

    const found = loaded.recipes.find((recipe) => recipe.id === id)
    if (!found) {
      return { ok: false, reason: AddToLibraryFailure.NotFound }
    }

    const existing = await findInLibrary(found.sourceUrl)
    if (existing) {
      return { ok: true, recipe: existing, alreadyInLibrary: true }
    }

    const recipe = await saveRecipe(catalogRecipeToInput(found))
    return { ok: true, recipe, alreadyInLibrary: false }
  }

  return {
    async searchCatalog(criteria: CatalogCriteria): Promise<CatalogSearch> {
      const loaded = await catalog.load()
      if (!loaded.ok) {
        return loaded
      }

      return { ok: true, recipes: searchCatalog(loaded.recipes, criteria), source: loaded.source }
    },

    /** One recipe for its detail screen; `null` when the catalogue has no such id. */
    async findCatalogRecipe(
      id: string,
    ): Promise<
      | { readonly ok: true; readonly recipe: CatalogRecipe | null; readonly source: CatalogSource }
      | { readonly ok: false; readonly reason: CatalogFailure }
    > {
      const loaded = await catalog.load()
      if (!loaded.ok) {
        return loaded
      }

      const recipe = loaded.recipes.find((candidate) => candidate.id === id) ?? null
      return { ok: true, recipe, source: loaded.source }
    },

    /** Source addresses already in the book, so a card can say « Dans ma bibliothèque ». */
    observeLibrarySources(): Subscribable<ReadonlySet<string>> {
      return mapSubscribable(recipes.observeAll(), (all) => {
        const sources = new Set<string>()
        for (const recipe of all) {
          if (recipe.deletedAt === undefined && recipe.sourceUrl !== undefined) {
            sources.add(recipe.sourceUrl)
          }
        }

        return sources
      })
    },

    /**
     * Adds a catalogue recipe to the book in one step. Undoing it is the
     * recipe book's ordinary delete, which the UI offers in its toast.
     */
    addToLibrary(id: string): Promise<AddToLibraryResult> {
      const pending = adding.get(id)
      if (pending) {
        return pending
      }

      const task = add(id).finally(() => adding.delete(id))
      adding.set(id, task)
      return task
    },
  }
}

export type DiscoverService = ReturnType<typeof createDiscoverService>

import { fr } from '../ui/i18n/fr'
import type { AppServices } from '../application/app-services'
import type { Clock, IdGenerator, RandomSource } from '../application/ports'
import { createBackupService } from '../application/services/backup-service'
import { createCatalogService } from '../application/services/catalog-service'
import { createDiscoverService } from '../application/services/discover-service'
import { createImportService } from '../application/services/import-service'
import { createRecipeService } from '../application/services/recipe-service'
import { createShoppingListService } from '../application/services/shopping-list-service'
import { createStatisticsService } from '../application/services/statistics-service'
import { createTaskQueue, EVERY_LOCK } from '../application/task-queue'
import { createDexieCookLogRepository } from '../infrastructure/dexie/cook-log-repository'
import { RecipePlannerDatabase } from '../infrastructure/dexie/database'
import { createDexieIngredientRepository } from '../infrastructure/dexie/ingredient-repository'
import { purgeTombstones } from '../infrastructure/dexie/purge-tombstones'
import { createDexiePhotoStore } from '../infrastructure/dexie/photo-store'
import { createDexieSnapshotStore } from '../infrastructure/dexie/snapshot-store'
import { createDexieRecipeRepository } from '../infrastructure/dexie/recipe-repository'
import { createDexieSettingsRepository } from '../infrastructure/dexie/settings-repository'
import { createDexieShoppingListRepository } from '../infrastructure/dexie/shopping-list-repository'
import { compressImage } from '../infrastructure/image-compression'
import { createProxyDocumentFetcher } from '../infrastructure/proxy-document-fetcher'
import { seedDatabaseIfNeeded } from '../infrastructure/seed/seed-database'
import { createStaticRecipeCatalog } from '../infrastructure/static-recipe-catalog'
import {
  createCryptoIdGenerator,
  createSystemClock,
  createWebCryptoRandomSource,
} from '../infrastructure/system'

/**
 * The composition root. See SPEC.md §6.4: the single place where concrete
 * adapters are instantiated. One function returning one object literal — a DI
 * framework would be ceremony (§2.3).
 */

export interface Container extends AppServices {
  /** Housekeeping to run once the app is up. */
  startup(): Promise<void>
}

export interface ContainerOverrides {
  readonly databaseName?: string
  readonly clock?: Clock
  readonly ids?: IdGenerator
  readonly random?: RandomSource
}

/** Tombstones older than this are hard-deleted on start-up (§14.8). */
const TOMBSTONE_RETENTION_DAYS = 90

export function buildContainer(overrides: ContainerOverrides = {}): Container {
  const db = new RecipePlannerDatabase(overrides.databaseName)

  const clock = overrides.clock ?? createSystemClock()
  const ids = overrides.ids ?? createCryptoIdGenerator()
  const random = overrides.random ?? createWebCryptoRandomSource()

  // One queue shared by every service, with a lock per group of data, so two
  // commands never interleave a read-modify-write on the same aggregate.
  const queue = createTaskQueue()

  const recipes = createDexieRecipeRepository(db)
  const ingredients = createDexieIngredientRepository(db)
  const lists = createDexieShoppingListRepository(db)
  const cookLogs = createDexieCookLogRepository(db)
  const settings = createDexieSettingsRepository(db)
  const photos = createDexiePhotoStore(db)
  const snapshots = createDexieSnapshotStore(db)

  const fetcher = createProxyDocumentFetcher(
    async () => (await settings.get())?.importProxyUrl ?? null,
  )

  const recipeBook = createRecipeService({
    recipes,
    ingredients,
    cookLogs,
    lists,
    settings,
    clock,
    ids,
    photos,
    random,
    queue,
  })

  // Served from the app's own origin and precached by the service worker
  // (vite.config.ts), so « Découvrir » works offline once the app is installed.
  const recipeCatalog = createStaticRecipeCatalog(
    `${import.meta.env.BASE_URL}catalog/metro-recipes.json`,
  )

  return {
    shoppingList: createShoppingListService({
      lists,
      recipes,
      ingredients,
      settings,
      clock,
      ids,
      queue,
    }),
    recipeBook,
    catalog: createCatalogService({
      ingredients,
      recipes,
      settings,
      clock,
      ids,
      queue,
      defaultAisleNames: fr.aisleNames,
    }),
    imports: createImportService({ fetcher, ingredients, settings }),
    discover: createDiscoverService({
      catalog: recipeCatalog,
      recipes,
      saveRecipe: (input) => recipeBook.save(input),
    }),
    statistics: createStatisticsService({ recipes, ingredients, lists, cookLogs, clock }),
    backup: createBackupService({ snapshots, clock, queue }),
    photos,
    compressImage,
    clock,

    async startup(): Promise<void> {
      // Ask the browser to keep the data: IndexedDB is the only copy there is.
      await navigator.storage?.persist?.().catch(() => false)
      // Under every lock: an item typed during the very first launch must not
      // create an ingredient the seed is about to add as well.
      await queue.run(EVERY_LOCK, () =>
        seedDatabaseIfNeeded({ ingredients, recipes, settings, clock }),
      )
      await purgeTombstones(db, clock.now() - TOMBSTONE_RETENTION_DAYS * 24 * 60 * 60 * 1000)
    },
  }
}

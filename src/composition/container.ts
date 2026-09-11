import type { Clock, IdGenerator, PhotoStore, RandomSource } from '../application/ports'
import { createBackupService, type BackupService } from '../application/services/backup-service'
import { createCatalogService, type CatalogService } from '../application/services/catalog-service'
import { createImportService, type ImportService } from '../application/services/import-service'
import { createRecipeService, type RecipeService } from '../application/services/recipe-service'
import {
  createShoppingListService,
  type ShoppingListService,
} from '../application/services/shopping-list-service'
import {
  createStatisticsService,
  type StatisticsService,
} from '../application/services/statistics-service'
import { createDexieCookLogRepository } from '../infrastructure/dexie/cook-log-repository'
import { RecipePlannerDatabase } from '../infrastructure/dexie/database'
import { createDexieIngredientRepository } from '../infrastructure/dexie/ingredient-repository'
import { createDexieDatabaseMaintenance } from '../infrastructure/dexie/maintenance'
import { createDexiePhotoStore } from '../infrastructure/dexie/photo-store'
import { createDexieRecipeRepository } from '../infrastructure/dexie/recipe-repository'
import { createDexieSettingsRepository } from '../infrastructure/dexie/settings-repository'
import { createDexieShoppingListRepository } from '../infrastructure/dexie/shopping-list-repository'
import { compressImage } from '../infrastructure/image-compression'
import { createProxyDocumentFetcher } from '../infrastructure/proxy-document-fetcher'
import { seedDatabaseIfNeeded } from '../infrastructure/seed/seed-database'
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

export interface Container {
  readonly shoppingList: ShoppingListService
  readonly recipeBook: RecipeService
  readonly catalog: CatalogService
  readonly imports: ImportService
  readonly statistics: StatisticsService
  readonly backup: BackupService
  readonly photos: PhotoStore
  /** Not a port (§2.3): a browser-only concern the UI calls through here. */
  readonly compressImage: typeof compressImage
  readonly clock: Clock
  readonly ids: IdGenerator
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

  const recipes = createDexieRecipeRepository(db)
  const ingredients = createDexieIngredientRepository(db)
  const lists = createDexieShoppingListRepository(db)
  const cookLogs = createDexieCookLogRepository(db)
  const settings = createDexieSettingsRepository(db)
  const photos = createDexiePhotoStore(db)
  const maintenance = createDexieDatabaseMaintenance(db)

  const fetcher = createProxyDocumentFetcher(
    async () => (await settings.get())?.importProxyUrl ?? null,
  )

  return {
    shoppingList: createShoppingListService({
      lists,
      recipes,
      ingredients,
      cookLogs,
      settings,
      clock,
      ids,
    }),
    recipeBook: createRecipeService({
      recipes,
      ingredients,
      cookLogs,
      lists,
      settings,
      clock,
      ids,
      random,
    }),
    catalog: createCatalogService({ ingredients, recipes, settings, clock, ids }),
    imports: createImportService({ fetcher, ingredients, settings }),
    statistics: createStatisticsService({ recipes, ingredients, lists, cookLogs, clock }),
    backup: createBackupService({
      recipes,
      ingredients,
      lists,
      cookLogs,
      settings,
      photos,
      maintenance,
      clock,
    }),
    photos,
    compressImage,
    clock,
    ids,

    async startup(): Promise<void> {
      // Ask the browser to keep the data: IndexedDB is the only copy there is.
      await navigator.storage?.persist?.().catch(() => false)
      await seedDatabaseIfNeeded({ ingredients, recipes, settings, clock })
      await maintenance.purgeTombstones(
        clock.now() - TOMBSTONE_RETENTION_DAYS * 24 * 60 * 60 * 1000,
      )
    },
  }
}

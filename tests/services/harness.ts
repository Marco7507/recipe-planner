import { fr } from '../../src/ui/i18n/fr'
import type { Clock, IdGenerator, RandomSource } from '../../src/application/ports'
import { createBackupService } from '../../src/application/services/backup-service'
import { createCatalogService } from '../../src/application/services/catalog-service'
import { createImportService } from '../../src/application/services/import-service'
import { createRecipeService } from '../../src/application/services/recipe-service'
import { createShoppingListService } from '../../src/application/services/shopping-list-service'
import { createStatisticsService } from '../../src/application/services/statistics-service'
import { createTaskQueue } from '../../src/application/task-queue'
import { mulberry32 } from '../../src/domain/services/random'
import { createDexieCookLogRepository } from '../../src/infrastructure/dexie/cook-log-repository'
import { createTestDatabase } from '../support/database'
import { createDexieIngredientRepository } from '../../src/infrastructure/dexie/ingredient-repository'
import { createDexiePhotoStore } from '../../src/infrastructure/dexie/photo-store'
import { createDexieSnapshotStore } from '../../src/infrastructure/dexie/snapshot-store'
import { createDexieRecipeRepository } from '../../src/infrastructure/dexie/recipe-repository'
import { createDexieSettingsRepository } from '../../src/infrastructure/dexie/settings-repository'
import { createDexieShoppingListRepository } from '../../src/infrastructure/dexie/shopping-list-repository'

/**
 * The application services wired to the Dexie adapters on fake-indexeddb, with
 * a fixed clock, sequential ids and a seeded random source (SPEC.md §11.4).
 * Fully deterministic, no DOM, fresh database per test.
 */

/** 2026-09-15T12:00:00Z */
export const T0 = Date.UTC(2026, 8, 15, 12)
export const DAY = 24 * 60 * 60 * 1000

export class FixedClock implements Clock {
  constructor(private current = T0) {}
  now(): number {
    return this.current
  }
  set(at: number): void {
    this.current = at
  }
  advance(by: number): void {
    this.current += by
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private count = 0
  constructor(private readonly prefix = 'id') {}
  generate(): string {
    this.count += 1
    return `${this.prefix}-${this.count}`
  }
}

export interface HarnessOptions {
  readonly seed?: number
  readonly fetchHtml?: (
    url: string,
  ) => Promise<{ ok: true; html: string } | { ok: false; reason: string }>
}

export async function createHarness(options: HarnessOptions = {}) {
  const db = await createTestDatabase()

  const clock = new FixedClock()
  const ids = new SequentialIdGenerator()
  const random: RandomSource = mulberry32(options.seed ?? 1)
  const queue = createTaskQueue()

  const recipes = createDexieRecipeRepository(db)
  const ingredients = createDexieIngredientRepository(db)
  const lists = createDexieShoppingListRepository(db)
  const cookLogs = createDexieCookLogRepository(db)
  const settings = createDexieSettingsRepository(db)
  const photos = createDexiePhotoStore(db)
  const snapshots = createDexieSnapshotStore(db)

  const fetcher = {
    fetchHtml:
      options.fetchHtml ?? (async () => ({ ok: false as const, reason: 'no-proxy-configured' })),
  }

  return {
    db,
    clock,
    ids,
    random,
    repositories: { recipes, ingredients, lists, cookLogs, settings, photos, snapshots },
    shoppingList: createShoppingListService({
      lists,
      recipes,
      ingredients,
      cookLogs,
      settings,
      clock,
      ids,
      queue,
    }),
    recipeBook: createRecipeService({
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
    }),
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
    statistics: createStatisticsService({ recipes, ingredients, lists, cookLogs, clock }),
    backup: createBackupService({ snapshots, clock, queue }),
  }
}

export type Harness = Awaited<ReturnType<typeof createHarness>>

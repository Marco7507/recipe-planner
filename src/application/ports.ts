import type { AppSettings } from '../domain/model/app-settings'
import type { CatalogRecipe, CatalogSource } from '../domain/model/catalog-recipe'
import type { CookLog } from '../domain/model/cook-log'
import type {
  CookLogId,
  IngredientId,
  PhotoId,
  RecipeId,
  ShoppingListId,
} from '../domain/model/identifiers'
import type { Ingredient } from '../domain/model/ingredient'
import type { Recipe } from '../domain/model/recipe'
import type { ShoppingList } from '../domain/model/shopping-list'

/**
 * Every port, in one file. See SPEC.md §6.1: they are interfaces, they are read
 * together, and splitting a dozen of them across a dozen files buys nothing.
 *
 * No port exposes a transaction, a query builder or anything else that smells
 * of a particular database. Method names state intent.
 */

export interface Subscription {
  unsubscribe(): void
}

export interface Observer<T> {
  next(value: T): void
  error?(cause: unknown): void
}

/**
 * The reactivity contract (§5.4). Dexie's `liveQuery()` already returns this
 * shape; a future HTTP adapter implements it with a cache and polling. The UI
 * never learns which.
 */
export interface Subscribable<T> {
  subscribe(observer: Observer<T>): Subscription
}

export interface Clock {
  now(): number
}

export interface IdGenerator {
  generate(): string
}

export type { RandomSource } from '../domain/services/random'

export interface RecipeRepository {
  findById(id: RecipeId): Promise<Recipe | null>
  findAll(): Promise<readonly Recipe[]>
  findByIngredient(id: IngredientId): Promise<readonly Recipe[]>
  save(recipe: Recipe): Promise<void>
  saveAll(recipes: readonly Recipe[]): Promise<void>
  softDelete(id: RecipeId, at: number): Promise<void>
  observeAll(): Subscribable<readonly Recipe[]>
}

export interface IngredientRepository {
  findById(id: IngredientId): Promise<Ingredient | null>
  findAll(): Promise<readonly Ingredient[]>
  save(ingredient: Ingredient): Promise<void>
  saveAll(ingredients: readonly Ingredient[]): Promise<void>
  softDelete(id: IngredientId, at: number): Promise<void>
  observeAll(): Subscribable<readonly Ingredient[]>
}

export interface ShoppingListRepository {
  getActive(): Promise<ShoppingList | null>
  findById(id: ShoppingListId): Promise<ShoppingList | null>
  findArchived(limit: number): Promise<readonly ShoppingList[]>
  /** Statistics read every list, active and archived alike. */
  findAll(): Promise<readonly ShoppingList[]>
  /** The whole aggregate, atomically. There are no partial writes (§5.2). */
  save(list: ShoppingList): Promise<void>
  /** Publishes all effects of closing the active list, or none of them. */
  complete(archived: ShoppingList, next: ShoppingList, logs: readonly CookLog[]): Promise<void>
  observeActive(): Subscribable<ShoppingList | null>
  observeAll(): Subscribable<readonly ShoppingList[]>
}

export interface CookLogRepository {
  findAll(): Promise<readonly CookLog[]>
  findByRecipe(recipeId: RecipeId): Promise<readonly CookLog[]>
  save(log: CookLog): Promise<void>
  saveAll(logs: readonly CookLog[]): Promise<void>
  softDelete(id: CookLogId, at: number): Promise<void>
  observeAll(): Subscribable<readonly CookLog[]>
}

export interface SettingsRepository {
  get(): Promise<AppSettings | null>
  save(settings: AppSettings): Promise<void>
  observe(): Subscribable<AppSettings | null>
}

export interface StoredPhoto {
  readonly id: PhotoId
  readonly blob: Blob
}

export interface PhotoStore {
  put(id: PhotoId, blob: Blob): Promise<void>
  get(id: PhotoId): Promise<Blob | null>
  delete(id: PhotoId): Promise<void>
}

/** Why the bundled catalogue could not be read. Never thrown: returned (§5.11). */
export enum CatalogFailure {
  /** The file could not be fetched — offline before it was ever cached, typically. */
  Unavailable = 'catalog-unavailable',
  /** The file arrived but is not a catalogue this build understands. */
  Invalid = 'catalog-invalid',
}

export type CatalogLoad =
  | {
      readonly ok: true
      readonly recipes: readonly CatalogRecipe[]
      readonly source: CatalogSource
    }
  | { readonly ok: false; readonly reason: CatalogFailure }

/**
 * A read-only collection of recipes to discover (§5.11). The application does
 * not know where it comes from — a file shipped with the app today, anything
 * else tomorrow — and an adapter never rejects: every failure is a value.
 */
export interface RecipeCatalog {
  load(): Promise<CatalogLoad>
}

export interface DocumentFetcher {
  fetchHtml(url: string): Promise<{ ok: true; html: string } | { ok: false; reason: string }>
}

/**
 * Everything the app owns, in one value. Tombstones are included on purpose: a
 * backup that forgets a deletion resurrects it on the next device.
 */
export interface DataSnapshot {
  readonly recipes: readonly Recipe[]
  readonly ingredients: readonly Ingredient[]
  readonly shoppingLists: readonly ShoppingList[]
  readonly cookLogs: readonly CookLog[]
  readonly settings: AppSettings | null
  readonly photos: readonly StoredPhoto[]
}

/**
 * Reading and replacing the whole dataset — what backup and restore are, said
 * as an intention rather than as "wipe the database, then write these rows".
 * `replaceAll` is one atomic step: a restore that fails halfway would otherwise
 * leave you with neither the old data nor the new.
 */
export interface SnapshotStore {
  read(): Promise<DataSnapshot>
  replaceAll(snapshot: DataSnapshot): Promise<void>
}

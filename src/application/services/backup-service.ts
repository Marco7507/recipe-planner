import type { AppSettings } from '../../domain/model/app-settings'
import type { CookLog } from '../../domain/model/cook-log'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Recipe } from '../../domain/model/recipe'
import type { ShoppingList } from '../../domain/model/shopping-list'
import type { TaskQueue } from '../task-queue'
import type {
  CookLogRepository,
  DatabaseMaintenance,
  IngredientRepository,
  PhotoStore,
  RecipeRepository,
  SettingsRepository,
  ShoppingListRepository,
} from '../ports'

/**
 * Export and restore. See SPEC.md §8.6: while the app is local-only this is the
 * single safety net, so it is non-negotiable and it carries everything, photos
 * included.
 */

export const BACKUP_FORMAT_VERSION = 1

export interface BackupPhoto {
  readonly id: string
  readonly type: string
  /** Base64, because JSON has no bytes. */
  readonly data: string
}

export interface Backup {
  readonly formatVersion: number
  readonly exportedAt: number
  readonly recipes: readonly Recipe[]
  readonly ingredients: readonly Ingredient[]
  readonly shoppingLists: readonly ShoppingList[]
  readonly cookLogs: readonly CookLog[]
  readonly settings: AppSettings | null
  readonly photos: readonly BackupPhoto[]
}

export interface BackupSummary {
  readonly recipes: number
  readonly ingredients: number
  readonly shoppingLists: number
  readonly cookLogs: number
  readonly photos: number
}

export interface BackupServiceDeps {
  readonly recipes: RecipeRepository
  readonly ingredients: IngredientRepository
  readonly lists: ShoppingListRepository
  readonly cookLogs: CookLogRepository
  readonly settings: SettingsRepository
  readonly photos: PhotoStore
  readonly maintenance: DatabaseMaintenance
  readonly clock: { now(): number }
  /** Shared with every other writing service, cf. task-queue.ts. */
  readonly queue: TaskQueue
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  // Chunked so a large photo cannot blow the argument limit of fromCharCode.
  const CHUNK = 0x8000
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK))
  }
  return btoa(binary)
}

function base64ToBlob(data: string, type: string): Blob {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type })
}

function isBackup(value: unknown): value is Backup {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Partial<Backup>
  return (
    typeof candidate.formatVersion === 'number' &&
    Array.isArray(candidate.recipes) &&
    Array.isArray(candidate.ingredients) &&
    Array.isArray(candidate.shoppingLists) &&
    Array.isArray(candidate.cookLogs)
  )
}

export function createBackupService(deps: BackupServiceDeps) {
  const { recipes, ingredients, lists, cookLogs, settings, photos, maintenance, clock, queue } =
    deps

  const read = async (json: string): Promise<Backup> => {
    let parsed: unknown
    try {
      parsed = JSON.parse(json)
    } catch {
      throw new Error('Backup file is not valid JSON')
    }
    if (!isBackup(parsed)) {
      throw new Error('Backup file does not look like a Recipe Planner export')
    }
    if (parsed.formatVersion > BACKUP_FORMAT_VERSION) {
      throw new Error('Backup file comes from a newer version of the app')
    }
    return parsed
  }

  return {
    async exportToJson(): Promise<string> {
      const stored = await photos.listAll()
      const backup: Backup = {
        formatVersion: BACKUP_FORMAT_VERSION,
        exportedAt: clock.now(),
        recipes: await recipes.findAll(),
        ingredients: await ingredients.findAll(),
        shoppingLists: await lists.findAll(),
        cookLogs: await cookLogs.findAll(),
        settings: await settings.get(),
        photos: await Promise.all(
          stored.map(async (photo) => ({
            id: photo.id,
            type: photo.blob.type,
            data: await blobToBase64(photo.blob),
          })),
        ),
      }
      return JSON.stringify(backup)
    },

    /** What the confirmation screen of §8.6 states before overwriting anything. */
    async summarize(json: string): Promise<BackupSummary> {
      const backup = await read(json)
      return {
        recipes: backup.recipes.length,
        ingredients: backup.ingredients.length,
        shoppingLists: backup.shoppingLists.length,
        cookLogs: backup.cookLogs.length,
        photos: backup.photos?.length ?? 0,
      }
    },

    /** Replaces everything. The user has confirmed; a merge would be worse. */
    async importFromJson(json: string): Promise<BackupSummary> {
      const backup = await read(json)

      // Wiping and refilling has to be one critical section: a command landing
      // halfway through would write into a database that no longer exists.
      return queue.run(async () => {
        await maintenance.clearAll()
        await recipes.saveAll(backup.recipes)
        await ingredients.saveAll(backup.ingredients)
        await lists.saveAll(backup.shoppingLists)
        await cookLogs.saveAll(backup.cookLogs)
        if (backup.settings) {
          await settings.save(backup.settings)
        }

        for (const photo of backup.photos ?? []) {
          await photos.put(photo.id, base64ToBlob(photo.data, photo.type))
        }

        return {
          recipes: backup.recipes.length,
          ingredients: backup.ingredients.length,
          shoppingLists: backup.shoppingLists.length,
          cookLogs: backup.cookLogs.length,
          photos: backup.photos?.length ?? 0,
        }
      })
    },
  }
}

export type BackupService = ReturnType<typeof createBackupService>

import type { AppSettings } from '../../domain/model/app-settings'
import type { CookLog } from '../../domain/model/cook-log'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Recipe } from '../../domain/model/recipe'
import type { ShoppingList } from '../../domain/model/shopping-list'
import { isTimestamp } from '../../domain/timestamp'
import type { Clock, DataSnapshot, SnapshotStore } from '../ports'
import { EVERY_LOCK, type TaskQueue } from '../task-queue'

/**
 * Export and restore. See SPEC.md §8.6: while the app is local-only this is the
 * single safety net, so it is non-negotiable and it carries everything, photos
 * included.
 */

// Earlier clients assume a fixed vocabulary and cannot safely restore custom aisles.
export const BACKUP_FORMAT_VERSION = 2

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
  readonly snapshots: SnapshotStore
  readonly clock: Clock
  readonly queue: TaskQueue
}

/** JSON has no bytes, so a photo travels as base64. */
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

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  return new Blob([bytes], { type })
}

function looksLikeBackup(value: unknown): value is Backup {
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

function hasValidShoppingListDates(list: unknown): boolean {
  if (list === null || typeof list !== 'object') {
    return false
  }

  const { createdAt, updatedAt, closedAt, deletedAt } = list as Partial<ShoppingList>
  return (
    isTimestamp(createdAt) &&
    isTimestamp(updatedAt) &&
    (closedAt === undefined || isTimestamp(closedAt)) &&
    (deletedAt === undefined || isTimestamp(deletedAt))
  )
}

/** What the confirmation screen announces: the records you would see, not tombstones. */
function summarize(backup: Backup): BackupSummary {
  const live = (records: readonly { deletedAt?: number }[]) =>
    records.filter((record) => record.deletedAt === undefined).length

  return {
    recipes: live(backup.recipes),
    ingredients: live(backup.ingredients),
    shoppingLists: live(backup.shoppingLists),
    cookLogs: live(backup.cookLogs),
    photos: backup.photos?.length ?? 0,
  }
}

/**
 * A list as an older export wrote it. Before the tick state became one
 * `checkedLines` array, it was two parallel ones; the database upgrade
 * converts stored lists, and a restore must convert the file's the same way —
 * restored raw, the list screen crashed on the missing array.
 */
interface LegacyList extends Omit<ShoppingList, 'checkedLines'> {
  readonly checkedLines?: ShoppingList['checkedLines']
  readonly checkedKeys?: readonly string[]
  readonly checkedSnapshots?: ShoppingList['checkedLines']
}

function upgradeList(list: LegacyList): ShoppingList {
  const { checkedKeys, checkedSnapshots, checkedLines, ...rest } = list

  if (checkedLines) {
    return { ...rest, checkedLines }
  }

  const baselines = new Map((checkedSnapshots ?? []).map((line) => [line.key, line.quantities]))

  return {
    ...rest,
    recipeEntries: rest.recipeEntries ?? [],
    freeItems: rest.freeItems ?? [],
    checkedLines: (checkedKeys ?? []).map((key) => ({ key, quantities: baselines.get(key) ?? [] })),
  }
}

/** Settings as an older export wrote them, with the address of the removed import proxy. */
interface LegacySettings extends AppSettings {
  importProxyUrl?: string | null
}

function upgradeSettings(settings: LegacySettings | null): AppSettings | null {
  if (!settings) {
    return null
  }

  const upgraded = { ...settings }
  delete upgraded.importProxyUrl

  return upgraded
}

export function createBackupService(deps: BackupServiceDeps) {
  const { snapshots, clock, queue } = deps

  const read = async (json: string): Promise<Backup> => {
    let parsed: unknown

    try {
      parsed = JSON.parse(json)
    } catch {
      throw new Error('Backup file is not valid JSON')
    }

    if (!looksLikeBackup(parsed)) {
      throw new Error('Backup file does not look like a Popote export')
    }

    if (parsed.formatVersion > BACKUP_FORMAT_VERSION) {
      throw new Error('Backup file comes from a newer version of the app')
    }

    if (!parsed.shoppingLists.every(hasValidShoppingListDates)) {
      throw new Error('Backup contains an invalid shopping list date')
    }

    return parsed
  }

  const toSnapshot = (backup: Backup): DataSnapshot => ({
    recipes: backup.recipes,
    ingredients: backup.ingredients,
    shoppingLists: (backup.shoppingLists as readonly LegacyList[]).map(upgradeList),
    cookLogs: backup.cookLogs,
    settings: upgradeSettings(backup.settings),
    photos: (backup.photos ?? []).map((photo) => ({
      id: photo.id,
      blob: base64ToBlob(photo.data, photo.type),
    })),
  })

  return {
    async exportToJson(): Promise<string> {
      const snapshot = await snapshots.read()

      const backup: Backup = {
        formatVersion: BACKUP_FORMAT_VERSION,
        exportedAt: clock.now(),
        recipes: snapshot.recipes,
        ingredients: snapshot.ingredients,
        shoppingLists: snapshot.shoppingLists,
        cookLogs: snapshot.cookLogs,
        settings: snapshot.settings,
        photos: await Promise.all(
          snapshot.photos.map(async (photo) => ({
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
      return summarize(await read(json))
    },

    /** Replaces everything, in one step. The user has confirmed; a merge would be worse. */
    async importFromJson(json: string): Promise<BackupSummary> {
      const backup = await read(json)

      // Restoring replaces the whole dataset, so it holds every lock.
      await queue.run(EVERY_LOCK, async () => snapshots.replaceAll(toSnapshot(backup)))

      return summarize(backup)
    },
  }
}

export type BackupService = ReturnType<typeof createBackupService>

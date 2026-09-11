import type { PhotoStore, StoredPhoto } from '../../application/ports'
import type { PhotoId } from '../../domain/model/identifiers'
import type { RecipePlannerDatabase } from './database'

/**
 * The one exception to "entities are stored as-is": photos are Blobs and live
 * in their own table, so loading a recipe never drags its picture along.
 */
export function createDexiePhotoStore(db: RecipePlannerDatabase): PhotoStore {
  return {
    async put(id: PhotoId, blob: Blob): Promise<void> {
      await db.photos.put({ id, blob })
    },

    async get(id: PhotoId): Promise<Blob | null> {
      return (await db.photos.get(id))?.blob ?? null
    },

    async delete(id: PhotoId): Promise<void> {
      await db.photos.delete(id)
    },

    async listAll(): Promise<readonly StoredPhoto[]> {
      return db.photos.toArray()
    },
  }
}

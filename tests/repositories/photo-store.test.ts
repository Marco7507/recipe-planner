import { beforeEach, describe, expect, it } from 'vitest'
import type { PhotoStore } from '../../src/application/ports'
import { createDexiePhotoStore } from '../../src/infrastructure/dexie/photo-store'
import { createTestDatabase } from '../support/database'

describe('DexiePhotoStore', () => {
  let store: PhotoStore

  beforeEach(async () => {
    store = createDexiePhotoStore(await createTestDatabase())
  })

  const blobOf = (text: string) => new Blob([text], { type: 'image/webp' })

  it('reads back the bytes it was given', async () => {
    await store.put('p1', blobOf('image-bytes'))
    const found = await store.get('p1')
    expect(await found?.text()).toBe('image-bytes')
    expect(found?.type).toBe('image/webp')
  })

  it('returns null for a photo it does not have', async () => {
    expect(await store.get('missing')).toBeNull()
  })

  it('replaces a photo under the same id', async () => {
    await store.put('p1', blobOf('first'))
    await store.put('p1', blobOf('second'))
    expect(await (await store.get('p1'))?.text()).toBe('second')
  })

  it('deletes a photo, and says nothing about deleting a missing one', async () => {
    await store.put('p1', blobOf('bytes'))
    await store.delete('p1')
    expect(await store.get('p1')).toBeNull()
    await expect(store.delete('p1')).resolves.toBeUndefined()
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import type { ShoppingListRepository } from '../../src/application/ports'
import type { ShoppingList } from '../../src/domain/model/shopping-list'
import { collect, waitForCount } from './support'

export const aList = (id: string, over: Partial<ShoppingList> = {}): ShoppingList => ({
  id,
  status: 'active',
  recipeEntries: [{ recipeId: 'r1', servings: 4, addedAt: 100 }],
  freeItems: [{ id: 'f1', label: 'papier toilette', quantity: null, unit: null, addedAt: 100 }],
  checkedKeys: ['ingredient:i1'],
  checkedSnapshots: [{ key: 'ingredient:i1', quantities: [{ value: 400, unit: 'g' }] }],
  createdAt: 100,
  updatedAt: 100,
  ...over,
})

export function describeShoppingListRepository(
  name: string,
  createRepository: () => Promise<ShoppingListRepository>,
) {
  describe(name, () => {
    let repository: ShoppingListRepository

    beforeEach(async () => {
      repository = await createRepository()
    })

    it('reads back exactly what was saved, nested arrays included', async () => {
      const list = aList('l1')
      await repository.save(list)
      expect(await repository.findById('l1')).toEqual(list)
    })

    it('persists the aggregate whole, so removing an entry really removes it', async () => {
      await repository.save(aList('l1'))
      await repository.save(aList('l1', { recipeEntries: [], checkedKeys: [] }))
      const found = await repository.findById('l1')
      expect(found?.recipeEntries).toEqual([])
      expect(found?.checkedKeys).toEqual([])
      expect(found?.freeItems).toHaveLength(1)
    })

    it('returns null when there is no active list', async () => {
      expect(await repository.getActive()).toBeNull()
      await repository.save(aList('l1', { status: 'archived' }))
      expect(await repository.getActive()).toBeNull()
    })

    it('returns the active list, the most recent one if ever there are two', async () => {
      await repository.save(aList('old', { createdAt: 1 }))
      await repository.save(aList('new', { createdAt: 2 }))
      expect((await repository.getActive())?.id).toBe('new')
    })

    it('lists archived lists most recently closed first, up to the limit', async () => {
      await repository.saveAll([
        aList('a', { status: 'archived', closedAt: 10 }),
        aList('b', { status: 'archived', closedAt: 30 }),
        aList('c', { status: 'archived', closedAt: 20 }),
        aList('d'),
      ])
      expect((await repository.findArchived(2)).map((list) => list.id)).toEqual(['b', 'c'])
    })

    it('hides soft-deleted lists from every read', async () => {
      const deleted = aList('gone', { status: 'archived', closedAt: 5, deletedAt: 6 })
      await repository.saveAll([aList('l1'), deleted])
      expect(await repository.findById('gone')).toBeNull()
      expect(await repository.findArchived(10)).toEqual([])
      expect(await repository.findAll()).toHaveLength(1)
    })

    it('emits the active list on subscription and again on every write', async () => {
      const stream = collect(repository.observeActive())
      await waitForCount(stream.values, 1)
      expect(stream.values[0]).toBeNull()

      await repository.save(aList('l1'))
      await waitForCount(stream.values, 2)
      expect(stream.values.at(-1)?.id).toBe('l1')

      await repository.save(aList('l1', { status: 'archived', closedAt: 200 }))
      await waitForCount(stream.values, 3)
      expect(stream.values.at(-1)).toBeNull()

      stream.unsubscribe()
    })

    it('stops emitting once unsubscribed', async () => {
      const stream = collect(repository.observeActive())
      await waitForCount(stream.values, 1)
      stream.unsubscribe()

      await repository.save(aList('l1'))
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(stream.values).toHaveLength(1)
    })
  })
}

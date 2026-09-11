import { beforeEach, describe, expect, it } from 'vitest'
import type { CookLogRepository } from '../../src/application/ports'
import type { CookLog } from '../../src/domain/model/cook-log'
import { collect, waitForCount } from './support'

export const aCookLog = (id: string, over: Partial<CookLog> = {}): CookLog => ({
  id,
  recipeId: 'r1',
  at: 1000,
  updatedAt: 1000,
  ...over,
})

export function describeCookLogRepository(
  name: string,
  createRepository: () => Promise<CookLogRepository>,
) {
  describe(name, () => {
    let repository: CookLogRepository

    beforeEach(async () => {
      repository = await createRepository()
    })

    it('reads back exactly what was saved, rating included', async () => {
      await repository.save(aCookLog('c1', { rating: 3 }))
      expect(await repository.findAll()).toEqual([aCookLog('c1', { rating: 3 })])
    })

    it('lists the logs of a recipe, most recent first', async () => {
      await repository.saveAll([
        aCookLog('c1', { at: 10 }),
        aCookLog('c2', { at: 30 }),
        aCookLog('c3', { recipeId: 'other', at: 20 }),
      ])
      expect((await repository.findByRecipe('r1')).map((log) => log.id)).toEqual(['c2', 'c1'])
      expect(await repository.findByRecipe('unknown')).toEqual([])
    })

    it('hides soft-deleted logs from every read', async () => {
      await repository.saveAll([aCookLog('c1'), aCookLog('c2')])
      await repository.softDelete('c1', 5000)
      expect((await repository.findAll()).map((log) => log.id)).toEqual(['c2'])
      expect(await repository.findByRecipe('r1')).toHaveLength(1)
    })

    it('emits on subscription and again on every write', async () => {
      const stream = collect(repository.observeAll())
      await waitForCount(stream.values, 1)

      await repository.save(aCookLog('c1'))
      await waitForCount(stream.values, 2)
      expect(stream.values.at(-1)).toHaveLength(1)

      stream.unsubscribe()
    })

    it('stops emitting once unsubscribed', async () => {
      const stream = collect(repository.observeAll())
      await waitForCount(stream.values, 1)
      stream.unsubscribe()

      await repository.save(aCookLog('c9'))
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(stream.values).toHaveLength(1)
    })
  })
}

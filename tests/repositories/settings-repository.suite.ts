import { beforeEach, describe, expect, it } from 'vitest'
import type { SettingsRepository } from '../../src/application/ports'
import { Aisle, DEFAULT_AISLE_ORDER } from '../../src/domain/model/aisle'
import type { AppSettings } from '../../src/domain/model/app-settings'
import { collect, waitForCount } from './support'

export const someSettings = (over: Partial<AppSettings> = {}): AppSettings => ({
  aisleOrder: DEFAULT_AISLE_ORDER,
  defaultServings: 2,
  hidePantryStaples: true,
  importProxyUrl: null,
  seedVersion: 1,
  updatedAt: 1000,
  ...over,
})

export function describeSettingsRepository(
  name: string,
  createRepository: () => Promise<SettingsRepository>,
) {
  describe(name, () => {
    let repository: SettingsRepository

    beforeEach(async () => {
      repository = await createRepository()
    })

    it('has nothing before the first launch', async () => {
      expect(await repository.get()).toBeNull()
    })

    it('reads back exactly what was saved', async () => {
      const settings = someSettings({ importProxyUrl: 'https://proxy.test' })
      await repository.save(settings)
      expect(await repository.get()).toEqual(settings)
    })

    it('keeps a single document rather than accumulating rows', async () => {
      await repository.save(someSettings({ defaultServings: 2 }))
      await repository.save(someSettings({ defaultServings: 6 }))
      expect((await repository.get())?.defaultServings).toBe(6)
    })

    it('persists a reordered aisle list in order', async () => {
      const aisleOrder = [Aisle.Dairy, Aisle.Produce, Aisle.Other] as const
      await repository.save(someSettings({ aisleOrder }))
      expect((await repository.get())?.aisleOrder).toEqual(aisleOrder)
    })

    it('emits on subscription and again on every write', async () => {
      const stream = collect(repository.observe())
      await waitForCount(stream.values, 1)
      expect(stream.values[0]).toBeNull()

      await repository.save(someSettings())
      await waitForCount(stream.values, 2)
      expect(stream.values.at(-1)?.defaultServings).toBe(2)

      stream.unsubscribe()
    })

    it('stops emitting once unsubscribed', async () => {
      const stream = collect(repository.observe())
      await waitForCount(stream.values, 1)
      stream.unsubscribe()

      await repository.save(someSettings())
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(stream.values).toHaveLength(1)
    })
  })
}

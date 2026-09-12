import { beforeEach, describe, expect, it } from 'vitest'
import type { SettingsRepository } from '../../src/application/ports'
import { createDexieSettingsRepository } from '../../src/infrastructure/dexie/settings-repository'
import { createTestDatabase } from '../support/database'
import { someSettings } from '../support/entities'
import { collect, settle, waitForCount } from '../support/streams'
import { Aisle } from '../../src/domain/model/aisle'

describe('DexieSettingsRepository', () => {
  let repository: SettingsRepository

  beforeEach(async () => {
    repository = createDexieSettingsRepository(await createTestDatabase())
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
    await settle()
    expect(stream.values).toHaveLength(1)
  })
})

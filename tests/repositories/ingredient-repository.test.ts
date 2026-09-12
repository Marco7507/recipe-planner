import { beforeEach, describe, expect, it } from 'vitest'
import type { IngredientRepository } from '../../src/application/ports'
import { createDexieIngredientRepository } from '../../src/infrastructure/dexie/ingredient-repository'
import { createTestDatabase } from '../support/database'
import { anIngredient } from '../support/entities'
import { collect, settle, waitForCount } from '../support/streams'

describe('DexieIngredientRepository', () => {
  let repository: IngredientRepository

  beforeEach(async () => {
    repository = createDexieIngredientRepository(await createTestDatabase())
  })

  it('reads back exactly what was saved, aliases included', async () => {
    const ingredient = anIngredient('i1', { aliases: ['tomate', 'tomate grappe'] })
    await repository.save(ingredient)
    expect(await repository.findById('i1')).toEqual(ingredient)
  })

  it('returns null for an id it does not know', async () => {
    expect(await repository.findById('missing')).toBeNull()
  })

  it('replaces the aliases array wholesale rather than merging it', async () => {
    await repository.save(anIngredient('i1', { aliases: ['a', 'b'] }))
    await repository.save(anIngredient('i1', { aliases: [] }))
    expect((await repository.findById('i1'))?.aliases).toEqual([])
  })

  it('hides soft-deleted ingredients from every read', async () => {
    await repository.saveAll([anIngredient('i1'), anIngredient('i2')])
    await repository.softDelete('i1', 5000)
    expect(await repository.findById('i1')).toBeNull()
    expect((await repository.findAll()).map((item) => item.id)).toEqual(['i2'])
  })

  it('emits on subscription and again on every write', async () => {
    const stream = collect(repository.observeAll())
    await waitForCount(stream.values, 1)
    expect(stream.values[0]).toEqual([])

    await repository.save(anIngredient('i1'))
    await waitForCount(stream.values, 2)
    expect(stream.values.at(-1)).toHaveLength(1)

    stream.unsubscribe()
  })

  it('stops emitting once unsubscribed', async () => {
    const stream = collect(repository.observeAll())
    await waitForCount(stream.values, 1)
    stream.unsubscribe()

    await repository.save(anIngredient('i9'))
    await settle()
    expect(stream.values).toHaveLength(1)
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { collect, waitFor } from '../repositories/support'
import { createHarness, DAY, type Harness } from './harness'
import { Tag } from '../../src/domain/model/tag'
import { StatisticsPeriod } from '../../src/domain/services/compute-statistics'

describe('statistics-service', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = await createHarness()
  })

  it('turns the lists and the cook logs into the six statistics', async () => {
    const pasta = await harness.recipeBook.save({
      name: 'Pâtes',
      tags: [Tag.DietVegetarian],
      ingredientText: '400 g tomates',
    })
    const beef = await harness.recipeBook.save({ name: 'Bœuf', tags: [Tag.DietMeat] })

    await harness.shoppingList.addRecipe(pasta.id)
    await harness.shoppingList.addRecipe(beef.id)
    await harness.shoppingList.completeShopping()

    harness.clock.advance(DAY)
    await harness.shoppingList.addRecipe(pasta.id)
    await harness.recipeBook.logCooking(pasta.id, 3)

    const stream = collect(harness.statistics.observeStatistics(StatisticsPeriod.AllTime))
    await waitFor(() => (stream.values.at(-1)?.topSelected.length ?? 0) === 2)

    const stats = stream.values.at(-1)
    expect(stats?.topSelected.map((entry) => [entry.recipe.name, entry.count])).toEqual([
      ['Pâtes', 2],
      ['Bœuf', 1],
    ])
    expect(stats?.neverCooked.map((recipe) => recipe.name)).toEqual(['Bœuf'])
    expect(stats?.lastCooked[0]?.recipe.name).toBe('Bœuf')
    expect(stats?.dietSplit.find((entry) => entry.diet === Tag.DietVegetarian)?.count).toBe(2)
    expect(stats?.monthlyDiversity.at(-1)?.distinctRecipes).toBe(2)
    expect(stats?.topPurchasedIngredients[0]?.ingredient.name).toBe('tomates')
    stream.unsubscribe()
  })

  it('re-emits when the data behind it changes', async () => {
    const stream = collect(harness.statistics.observeStatistics(StatisticsPeriod.TwelveMonths))
    await waitFor(() => stream.values.length >= 1)

    const recipe = await harness.recipeBook.save({ name: 'Sauce' })
    await harness.shoppingList.addRecipe(recipe.id)

    await waitFor(() => (stream.values.at(-1)?.topSelected.length ?? 0) === 1)
    stream.unsubscribe()
  })

  it('answers with empty statistics on a fresh install', async () => {
    const stream = collect(harness.statistics.observeStatistics(StatisticsPeriod.ThreeMonths))
    await waitFor(() => stream.values.length >= 1)

    expect(stream.values.at(-1)).toMatchObject({
      topSelected: [],
      neverCooked: [],
      lastCooked: [],
      topPurchasedIngredients: [],
    })
    stream.unsubscribe()
  })
})

import { describe, expect, it } from 'vitest'
import { CatalogFailure, type RecipeCatalog } from '../../src/application/ports'
import { AddToLibraryFailure } from '../../src/application/services/discover-service'
import {
  CatalogCategory,
  CatalogDifficulty,
  type CatalogRecipe,
} from '../../src/domain/model/catalog-recipe'
import { Tag } from '../../src/domain/model/tag'
import { Unit } from '../../src/domain/model/unit'
import { collect, waitFor } from '../support/streams'
import { createHarness } from './harness'

const soup: CatalogRecipe = {
  id: 'metro-rec-0282',
  name: 'Crème de butternut et croûtons',
  category: CatalogCategory.DishOfTheDay,
  chef: null,
  intro: null,
  servings: 4,
  durationMinutes: 45,
  difficulty: CatalogDifficulty.Easy,
  ingredients: [
    { section: null, text: '1 Butternut (environ 800 g)' },
    { section: null, text: '20cl Crème liquide' },
    { section: 'Les croûtons', text: '4tranches Pain' },
    { section: null, text: '2càs - Huile d’olive' },
  ],
  steps: ['La butternut : Peler et couper la butternut.', 'Mixer avec la crème.'],
  sourceUrl: 'https://www.metro.fr/inspiration/recette-chef/plat-du-jour/creme-de-butternut',
}

const source = {
  name: 'METRO France',
  url: 'https://example.org/metro',
  licence: 'Licence Ouverte 2.0',
}

const catalogOf = (recipes: readonly CatalogRecipe[]): RecipeCatalog => ({
  load: async () => ({ ok: true, recipes, source }),
})

const unavailable: RecipeCatalog = {
  load: async () => ({ ok: false, reason: CatalogFailure.Unavailable }),
}

describe('discover-service', () => {
  it('searches the catalogue and names its source', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })

    const result = await harness.discover.searchCatalog({
      search: 'butternut',
      tags: [Tag.TypeMain],
      maxDuration: 60,
    })

    expect(result).toEqual({ ok: true, recipes: [soup], source })
  })

  it('reports an unavailable catalogue instead of throwing', async () => {
    const harness = await createHarness({ recipeCatalog: unavailable })

    expect(
      await harness.discover.searchCatalog({ search: '', tags: [], maxDuration: null }),
    ).toEqual({ ok: false, reason: CatalogFailure.Unavailable })
    expect(await harness.discover.addToLibrary(soup.id)).toEqual({
      ok: false,
      reason: CatalogFailure.Unavailable,
    })
    expect(await harness.repositories.recipes.findAll()).toEqual([])
  })

  it('adds a recipe in one step, parsed like any import', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })

    const result = await harness.discover.addToLibrary(soup.id)

    expect(result.ok && result.alreadyInLibrary).toBe(false)
    const [saved] = await harness.repositories.recipes.findAll()
    expect(saved).toMatchObject({
      name: soup.name,
      servings: 4,
      durationMinutes: 45,
      tags: [Tag.TypeMain],
      steps: soup.steps,
      sourceUrl: soup.sourceUrl,
    })
    expect(saved?.lines.map((line) => [line.quantity, line.unit])).toEqual([
      [1, Unit.Piece],
      [20, Unit.Centilitre],
      [4, Unit.Slice],
      [2, Unit.Tablespoon],
    ])
  })

  it('makes an added recipe shoppable', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })
    const result = await harness.discover.addToLibrary(soup.id)
    if (!result.ok) {
      throw new Error('not added')
    }

    await harness.shoppingList.addRecipe(result.recipe.id, 8)

    const stream = collect(harness.shoppingList.observeActiveList())
    await waitFor(() => (stream.values.at(-1)?.lines.length ?? 0) === 4)
    const cream = stream.values.at(-1)?.lines.find((line) => line.label === 'Crème liquide')
    // 20 cl for 4, doubled for 8, summed in the volume family's base unit.
    expect(cream?.quantities).toEqual([{ value: 400, unit: Unit.Millilitre }])
    stream.unsubscribe()
  })

  it('never adds the same recipe twice, even on a double tap', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })

    const [first, second] = await Promise.all([
      harness.discover.addToLibrary(soup.id),
      harness.discover.addToLibrary(soup.id),
    ])
    const third = await harness.discover.addToLibrary(soup.id)

    expect(await harness.repositories.recipes.findAll()).toHaveLength(1)
    expect(first).toEqual(second)
    expect(third.ok && third.alreadyInLibrary).toBe(true)
  })

  it('adds it again once the copy in the book was deleted', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })
    const first = await harness.discover.addToLibrary(soup.id)
    if (!first.ok) {
      throw new Error('not added')
    }

    await harness.recipeBook.delete(first.recipe.id)
    const again = await harness.discover.addToLibrary(soup.id)

    expect(again.ok && again.alreadyInLibrary).toBe(false)
  })

  it('reports an id the catalogue does not have', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })

    expect(await harness.discover.addToLibrary('nope')).toEqual({
      ok: false,
      reason: AddToLibraryFailure.NotFound,
    })
  })

  it('tells which catalogue recipes are already in the book', async () => {
    const harness = await createHarness({ recipeCatalog: catalogOf([soup]) })
    const stream = collect(harness.discover.observeLibrarySources())

    await harness.discover.addToLibrary(soup.id)

    await waitFor(() => stream.values.at(-1)?.has(soup.sourceUrl) === true)
    stream.unsubscribe()
  })
})

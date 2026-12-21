import { describe, expect, it } from 'vitest'
import { CatalogCategory, CatalogDifficulty, type CatalogRecipe } from '../model/catalog-recipe'
import { Tag } from '../model/tag'
import { searchCatalog, type CatalogCriteria } from './search-catalog'

const recipe = (id: string, overrides: Partial<CatalogRecipe> = {}): CatalogRecipe => ({
  id,
  name: id,
  category: CatalogCategory.DishOfTheDay,
  chef: null,
  intro: null,
  servings: 4,
  durationMinutes: 30,
  difficulty: CatalogDifficulty.Easy,
  ingredients: [],
  steps: [],
  sourceUrl: `https://example.com/${id}`,
  ...overrides,
})

const soup = recipe('Crème de butternut et croûtons', {
  durationMinutes: 45,
  ingredients: [{ section: null, text: '1 Butternut (environ 800 g)' }],
})
const risotto = recipe('Risotto aux crevettes', {
  category: CatalogCategory.Seafood,
  ingredients: [{ section: null, text: '300g Riz arborio' }],
})
const tart = recipe('Tartelette de saison', {
  category: CatalogCategory.Dessert,
  durationMinutes: null,
  ingredients: [{ section: 'Pour la base', text: '200g Butternut' }],
})
const all = [tart, soup, risotto]

const none: CatalogCriteria = { search: '', tags: [], maxDuration: null }

describe('searchCatalog', () => {
  it('returns everything, in catalogue order, when nothing is asked', () => {
    expect(searchCatalog(all, none)).toEqual(all)
  })

  it('finds by name through accents, case and plurals', () => {
    expect(searchCatalog(all, { ...none, search: 'CREVETTE' })).toEqual([risotto])
    expect(searchCatalog(all, { ...none, search: 'creme' })).toEqual([soup])
  })

  it('finds by ingredient, listing name matches first', () => {
    expect(searchCatalog(all, { ...none, search: 'butternut' })).toEqual([soup, tart])
  })

  it('applies tags implied by the category', () => {
    expect(searchCatalog(all, { ...none, tags: [Tag.DietFish] })).toEqual([risotto])
    expect(searchCatalog(all, { ...none, tags: [Tag.TypeMain] })).toEqual([soup, risotto])
  })

  it('leaves out recipes with no time when a time limit is set', () => {
    expect(searchCatalog(all, { ...none, maxDuration: 60 })).toEqual([soup, risotto])
    expect(searchCatalog(all, { ...none, maxDuration: 30 })).toEqual([risotto])
  })
})

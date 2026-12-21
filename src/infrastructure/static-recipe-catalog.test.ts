import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { CatalogFailure } from '../application/ports'
import { CatalogCategory } from '../domain/model/catalog-recipe'
import { createStaticRecipeCatalog, parseCatalogFile } from './static-recipe-catalog'

const recipe = {
  id: 'metro-rec-0282',
  name: 'Crème de butternut et croûtons',
  category: 'plat-du-jour',
  chef: null,
  intro: null,
  servings: 4,
  durationMinutes: 45,
  difficulty: 'easy',
  ingredients: [{ section: null, text: '1 Butternut' }],
  steps: ['Peler la butternut.'],
  sourceUrl: 'https://www.metro.fr/x',
}

const file = {
  version: 1,
  source: { name: 'METRO France', url: 'https://example.org', licence: 'Licence Ouverte 2.0' },
  recipes: [recipe],
}

const respond = (body: unknown, init: ResponseInit = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), init)

describe('parseCatalogFile', () => {
  it('reads a valid file', () => {
    const result = parseCatalogFile(file)

    expect(result.ok && result.recipes[0]?.category).toBe(CatalogCategory.DishOfTheDay)
  })

  it('refuses a file of another format version', () => {
    expect(parseCatalogFile({ ...file, version: 2 })).toEqual({
      ok: false,
      reason: CatalogFailure.Invalid,
    })
  })

  it('refuses a file with no source, which the licence requires to show', () => {
    expect(parseCatalogFile({ ...file, source: null })).toEqual({
      ok: false,
      reason: CatalogFailure.Invalid,
    })
  })

  it('drops a malformed recipe and keeps the others', () => {
    const result = parseCatalogFile({
      ...file,
      recipes: [recipe, { ...recipe, id: 'bad', category: 'unknown' }, { name: 'no id' }],
    })

    expect(result.ok && result.recipes.map((item) => item.id)).toEqual(['metro-rec-0282'])
  })

  it('degrades odd fields to "unknown" rather than refusing the recipe', () => {
    const result = parseCatalogFile({
      ...file,
      recipes: [{ ...recipe, servings: 0, durationMinutes: 'long', difficulty: 'expert' }],
    })

    expect(result.ok && result.recipes[0]).toMatchObject({
      servings: null,
      durationMinutes: null,
      difficulty: null,
    })
  })

  it('reads the catalogue shipped with the app, whole', () => {
    const shipped = JSON.parse(readFileSync('public/catalog/metro-recipes.json', 'utf8'))

    const result = parseCatalogFile(shipped)

    expect(result.ok && result.recipes).toHaveLength(shipped.recipes.length)
  })
})

describe('createStaticRecipeCatalog', () => {
  it('fetches the file once and serves it from memory after', async () => {
    const fetchFile = vi.fn(async () => respond(file))
    const catalog = createStaticRecipeCatalog('/catalog.json', fetchFile)

    await catalog.load()
    const second = await catalog.load()

    expect(second.ok).toBe(true)
    expect(fetchFile).toHaveBeenCalledTimes(1)
  })

  it('reports an unavailable catalogue when offline, and tries again next time', async () => {
    const fetchFile = vi
      .fn<(url: string) => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(respond(file))
    const catalog = createStaticRecipeCatalog('/catalog.json', fetchFile)

    expect(await catalog.load()).toEqual({ ok: false, reason: CatalogFailure.Unavailable })
    expect((await catalog.load()).ok).toBe(true)
  })

  it('reports an HTTP error as unavailable', async () => {
    const catalog = createStaticRecipeCatalog('/catalog.json', async () =>
      respond('', { status: 404 }),
    )

    expect(await catalog.load()).toEqual({ ok: false, reason: CatalogFailure.Unavailable })
  })

  it('reports a file that is not JSON as invalid', async () => {
    const catalog = createStaticRecipeCatalog('/catalog.json', async () => respond('<html>'))

    expect(await catalog.load()).toEqual({ ok: false, reason: CatalogFailure.Invalid })
  })
})

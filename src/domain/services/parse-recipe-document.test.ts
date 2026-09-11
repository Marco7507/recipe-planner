import { describe, expect, it } from 'vitest'
import { parseIsoDuration, parseRecipeDocument, parseYield } from './parse-recipe-document'
import { Aisle } from '../model/aisle'
import { Unit } from '../model/unit'

const page = (jsonLd: string, type = 'application/ld+json') =>
  `<!doctype html><html><head><script type="${type}">${jsonLd}</script></head><body></body></html>`

const recipe = (body: Record<string, unknown>) =>
  page(JSON.stringify({ '@context': 'https://schema.org', '@type': 'Recipe', ...body }))

describe('parseIsoDuration', () => {
  it.each([
    ['PT30M', 30],
    ['PT1H30M', 90],
    ['PT2H', 120],
    ['P0DT45M', 45],
    ['P1DT2H', 1560],
    ['PT90S', 2],
  ])('reads %s as %i minutes', (value, expected) => {
    expect(parseIsoDuration(value)).toBe(expected)
  })

  it('refuses anything that is not a duration', () => {
    expect(parseIsoDuration('30 minutes')).toBeNull()
    expect(parseIsoDuration('')).toBeNull()
    expect(parseIsoDuration('P')).toBeNull()
    expect(parseIsoDuration('PT0M')).toBeNull()
  })
})

describe('parseYield', () => {
  it.each([
    ['4 personnes', 4],
    ['pour 6 personnes', 6],
    ['4', 4],
    [4, 4],
    [['2', '2 portions'], 2],
  ])('reads %o as %i', (value, expected) => {
    expect(parseYield(value as never)).toBe(expected)
  })

  it('returns null when there is no number to read', () => {
    expect(parseYield(undefined)).toBeNull()
    expect(parseYield('quelques parts' as never)).toBeNull()
  })
})

describe('parseRecipeDocument — failures', () => {
  it('reports a page with no JSON-LD block', () => {
    expect(parseRecipeDocument('<html><body>Tarte aux pommes</body></html>')).toEqual({
      ok: false,
      reason: 'no-json-ld',
    })
  })

  it('ignores a script block of another type', () => {
    expect(parseRecipeDocument(page('{"a":1}', 'text/javascript'))).toEqual({
      ok: false,
      reason: 'no-json-ld',
    })
  })

  it('reports JSON-LD that holds no recipe', () => {
    expect(parseRecipeDocument(page('{"@type":"Organization","name":"Marmiton"}'))).toEqual({
      ok: false,
      reason: 'no-recipe',
    })
  })

  it('reports JSON-LD it cannot read', () => {
    expect(parseRecipeDocument(page('{ this is not json }'))).toEqual({
      ok: false,
      reason: 'unreadable-json',
    })
  })

  it('reports a recipe with no name, the one field that is required', () => {
    expect(parseRecipeDocument(recipe({ recipeIngredient: ['sel'] }))).toEqual({
      ok: false,
      reason: 'no-name',
    })
  })

  it('skips an unreadable block and keeps looking', () => {
    const html = `${page('{ broken }')}${recipe({ name: 'Soupe' })}`
    expect(parseRecipeDocument(html).ok).toBe(true)
  })
})

describe('parseRecipeDocument — shapes', () => {
  it('finds a recipe nested in an @graph', () => {
    const html = page(
      JSON.stringify({
        '@graph': [{ '@type': 'WebSite' }, { '@type': 'Recipe', name: 'Riz cantonais' }],
      }),
    )
    const result = parseRecipeDocument(html)
    expect(result.ok && result.draft.name).toBe('Riz cantonais')
  })

  it('finds a recipe in an array at the root', () => {
    const html = page(JSON.stringify([{ '@type': 'Person' }, { '@type': 'Recipe', name: 'Chili' }]))
    const result = parseRecipeDocument(html)
    expect(result.ok && result.draft.name).toBe('Chili')
  })

  it('accepts @type given as an array', () => {
    const html = page(JSON.stringify({ '@type': ['Recipe', 'Article'], name: 'Curry' }))
    expect(parseRecipeDocument(html).ok).toBe(true)
  })

  it('is happy with a recipe that has nothing but a name', () => {
    const result = parseRecipeDocument(recipe({ name: 'Pâtes au beurre' }))
    expect(result).toEqual({
      ok: true,
      draft: {
        name: 'Pâtes au beurre',
        servings: null,
        lines: [],
        steps: [],
        durationMinutes: null,
        imageUrl: null,
        sourceUrl: null,
      },
    })
  })

  it('prefers totalTime over cookTime', () => {
    const result = parseRecipeDocument(
      recipe({ name: 'Ragoût', totalTime: 'PT2H', cookTime: 'PT1H' }),
    )
    expect(result.ok && result.draft.durationMinutes).toBe(120)
  })

  it('falls back to cookTime when there is no totalTime', () => {
    const result = parseRecipeDocument(recipe({ name: 'Ragoût', cookTime: 'PT1H' }))
    expect(result.ok && result.draft.durationMinutes).toBe(60)
  })

  it('decodes entities and strips markup from the text it keeps', () => {
    const result = parseRecipeDocument(
      recipe({
        name: 'Tarte &amp; co',
        recipeInstructions: ['<p>Cuire <b>20 minutes</b>.</p>'],
      }),
    )
    expect(result.ok && result.draft.name).toBe('Tarte & co')
    expect(result.ok && result.draft.steps).toEqual(['Cuire 20 minutes.'])
  })

  it('accepts instructions given as plain strings', () => {
    const result = parseRecipeDocument(
      recipe({ name: 'Omelette', recipeInstructions: ['Battre les œufs', 'Cuire'] }),
    )
    expect(result.ok && result.draft.steps).toEqual(['Battre les œufs', 'Cuire'])
  })

  it('resolves ingredients against the catalogue it is given', () => {
    const result = parseRecipeDocument(recipe({ name: 'Omelette', recipeIngredient: ['3 œufs'] }), {
      ingredients: [
        {
          id: 'i-egg',
          name: 'œufs',
          aliases: [],
          aisle: Aisle.Dairy,
          defaultUnit: Unit.Piece,
          isPantryStaple: false,
          isAisleInferred: false,
          updatedAt: 0,
        },
      ],
    })
    expect(result.ok && result.draft.lines[0]?.ingredient?.id).toBe('i-egg')
  })
})

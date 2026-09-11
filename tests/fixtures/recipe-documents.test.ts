import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseRecipeDocument } from '../../src/domain/services/parse-recipe-document'

/**
 * The parser of SPEC.md §5.8 against real page shapes. These live under tests/
 * rather than next to the code because reading a fixture needs `node:fs`, and
 * no file under src/domain/ may import a package (§2.2).
 */

const HERE = dirname(fileURLToPath(import.meta.url))
const fixture = (name: string) => readFileSync(resolve(HERE, name), 'utf8')

describe('a Marmiton-shaped page — a single Recipe object', () => {
  const result = parseRecipeDocument(fixture('marmiton-gratin-dauphinois.html'))

  it('parses', () => {
    expect(result.ok).toBe(true)
  })

  it('reads the name, the yield and the total time', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.name).toBe('Gratin dauphinois')
    expect(result.draft.servings).toBe(6)
    expect(result.draft.durationMinutes).toBe(80)
  })

  it('parses each ingredient line, quantities included', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.lines.map((line) => [line.quantity, line.unit, line.name])).toEqual([
      [1, 'kg', 'pommes de terre'],
      [50, 'cl', 'crème fraîche'],
      [25, 'cl', 'lait'],
      [2, 'clove', 'ail'],
      [50, 'g', 'beurre'],
      [null, null, 'sel'],
      [null, null, 'poivre'],
      [null, null, 'noix de muscade'],
    ])
  })

  it('keeps the steps in order', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.steps).toHaveLength(5)
    expect(result.draft.steps[0]).toBe('Préchauffer le four à 160°C.')
  })

  it('keeps the image and the source url', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.imageUrl).toContain('afcdn.com')
    expect(result.draft.sourceUrl).toContain('marmiton.org')
  })
})

describe('a CuisineAZ-shaped page — a Recipe nested in an @graph', () => {
  const result = parseRecipeDocument(fixture('cuisineaz-soupe-potiron.html'))

  it('finds the recipe among the other nodes of the graph', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.name).toBe('Soupe de potiron & châtaignes')
  })

  it('accepts a numeric yield and an array of images', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.servings).toBe(4)
    expect(result.draft.imageUrl).toBe('https://images.cuisineaz.com/soupe-potiron-1x1.jpg')
    expect(result.draft.durationMinutes).toBe(45)
  })

  it('flattens HowToSection groups into a single list of steps', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.steps).toEqual([
      'Éplucher le potiron et le couper en cubes.',
      'Emincer les oignons.',
      'Faire revenir les oignons puis ajouter le potiron.',
      "Couvrir d'eau, ajouter le cube et cuire 30 minutes.",
      'Mixer avec la crème et les châtaignes.',
    ])
  })

  it('treats a vague quantifier as no quantity', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.lines.at(-1)).toMatchObject({ quantity: null, name: 'persil' })
  })
})

describe('a blog page — an array at the root and a plain-text instruction block', () => {
  const result = parseRecipeDocument(fixture('blog-pates-citron.html'), {
    sourceUrl: 'https://blog.example/pates-au-citron',
  })

  it('finds the recipe among the other root entries', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.name).toBe('Pâtes au citron')
  })

  it('reads the first entry of an array yield and falls back to cookTime', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.servings).toBe(2)
    expect(result.draft.durationMinutes).toBe(12)
  })

  it('reads the url out of an ImageObject', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.imageUrl).toBe('https://blog.example/pates-citron.jpg')
  })

  it('splits a plain-text instruction block into steps', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.steps).toEqual([
      'Faire cuire les pâtes.',
      'Râper le zeste du citron.',
      "Mélanger l'huile, le jus et le zeste.",
      'Egoutter les pâtes et mélanger hors du feu.',
    ])
  })

  it('prefers the source url it was given', () => {
    if (!result.ok) {
      throw new Error(result.reason)
    }

    expect(result.draft.sourceUrl).toBe('https://blog.example/pates-au-citron')
  })
})

describe('a page without JSON-LD', () => {
  it('fails cleanly rather than scraping the markup', () => {
    const result = parseRecipeDocument(fixture('no-json-ld.html'))
    expect(result).toEqual({ ok: false, reason: 'no-json-ld' })
  })
})

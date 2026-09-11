import { describe, expect, it } from 'vitest'
import { CURRENT_SEED_VERSION } from '../../src/domain/model/app-settings'
import { DEFAULT_AISLE_ORDER, isAisle } from '../../src/domain/model/aisle'
import { isTag } from '../../src/domain/model/tag'
import { COUNT_UNITS, MASS_IN_GRAMS, VOLUME_IN_MILLILITRES } from '../../src/domain/model/unit'
import {
  SEED_INGREDIENTS,
  SEED_RECIPES,
  seedDatabaseIfNeeded,
} from '../../src/infrastructure/seed/seed-database'
import { createHarness } from './harness'

/**
 * The seed data is content, so it is checked like content: every reference must
 * resolve, and the coverage of SPEC.md §9 must hold — that coverage is what
 * makes the generator's diversity constraint genuinely testable.
 */

const KNOWN_UNITS = new Set<string>([
  ...Object.keys(MASS_IN_GRAMS),
  ...Object.keys(VOLUME_IN_MILLILITRES),
  ...COUNT_UNITS,
])

const countTag = (tag: string) => SEED_RECIPES.filter((recipe) => recipe.tags.includes(tag)).length

describe('seed-data/ingredients.json', () => {
  it('holds about 200 ingredients', () => {
    expect(SEED_INGREDIENTS.length).toBeGreaterThanOrEqual(200)
  })

  it('gives every ingredient a unique id and a name', () => {
    expect(new Set(SEED_INGREDIENTS.map((item) => item.id)).size).toBe(SEED_INGREDIENTS.length)
    expect(SEED_INGREDIENTS.every((item) => item.name.trim() !== '')).toBe(true)
  })

  it('uses only known aisles and units', () => {
    expect(SEED_INGREDIENTS.filter((item) => !isAisle(item.aisle))).toEqual([])
    expect(SEED_INGREDIENTS.filter((item) => !KNOWN_UNITS.has(item.defaultUnit))).toEqual([])
  })

  it('marks the pantry staples of §9', () => {
    const staples = SEED_INGREDIENTS.filter((item) => item.isPantryStaple).map((item) => item.name)
    for (const name of [
      'sel',
      'poivre',
      "huile d'olive",
      'huile de tournesol',
      'vinaigre',
      'farine',
      'sucre',
      'moutarde',
      'beurre',
    ]) {
      expect(staples).toContain(name)
    }
    expect(staples.some((name) => name.startsWith('levure'))).toBe(true)
  })

  it('covers every real aisle, so a fresh install shows a full shop', () => {
    // "other" is the fallback for what could not be filed, not a shelf.
    const aisles = new Set(SEED_INGREDIENTS.map((item) => item.aisle))
    expect(
      [...DEFAULT_AISLE_ORDER].filter((aisle) => aisle !== 'other' && !aisles.has(aisle)),
    ).toEqual([])
  })
})

describe('seed-data/recipes.json', () => {
  it('holds about 28 recipes, each with a unique id', () => {
    expect(SEED_RECIPES.length).toBeGreaterThanOrEqual(28)
    expect(new Set(SEED_RECIPES.map((recipe) => recipe.id)).size).toBe(SEED_RECIPES.length)
  })

  it('references only ingredients that exist', () => {
    const ids = new Set(SEED_INGREDIENTS.map((item) => item.id))
    const dangling = SEED_RECIPES.flatMap((recipe) =>
      recipe.lines.filter((line) => !ids.has(line.ingredient)).map((line) => line.ingredient),
    )
    expect(dangling).toEqual([])
  })

  it('uses only known tags and units', () => {
    expect(SEED_RECIPES.flatMap((recipe) => recipe.tags.filter((tag) => !isTag(tag)))).toEqual([])
    expect(
      SEED_RECIPES.flatMap((recipe) =>
        recipe.lines
          .filter((line) => line.unit !== null && !KNOWN_UNITS.has(line.unit))
          .map((line) => line.unit),
      ),
    ).toEqual([])
  })

  it('gives every recipe servings, steps and ingredients', () => {
    for (const recipe of SEED_RECIPES) {
      expect(recipe.servings).toBeGreaterThan(0)
      expect(recipe.steps.length).toBeGreaterThan(0)
      expect(recipe.lines.length).toBeGreaterThan(0)
    }
  })

  it('meets the §9 coverage the generator is tested against', () => {
    expect(countTag('diet:vegetarian')).toBeGreaterThanOrEqual(6)
    expect(countTag('diet:fish')).toBeGreaterThanOrEqual(3)
    expect(countTag('occasion:quick')).toBeGreaterThanOrEqual(5)
    expect(countTag('occasion:batch-cooking')).toBeGreaterThanOrEqual(3)
  })

  it('has at least two recipes per family tag, so diversity is testable', () => {
    const families = new Set(
      SEED_RECIPES.flatMap((recipe) => recipe.tags.filter((tag) => tag.startsWith('family:'))),
    )
    expect(families.size).toBe(9)
    for (const family of families) {
      expect(countTag(family)).toBeGreaterThanOrEqual(2)
    }
  })

  it('ships no photo, to keep the payload small', () => {
    expect(SEED_RECIPES.some((recipe) => 'photoId' in recipe)).toBe(false)
  })
})

describe('seedDatabaseIfNeeded', () => {
  it('fills an empty database and records the version', async () => {
    const harness = await createHarness()

    expect(await seedDatabaseIfNeeded({ ...harness.repositories, clock: harness.clock })).toBe(true)

    expect(await harness.repositories.ingredients.findAll()).toHaveLength(SEED_INGREDIENTS.length)
    expect(await harness.repositories.recipes.findAll()).toHaveLength(SEED_RECIPES.length)
    expect((await harness.repositories.settings.get())?.seedVersion).toBe(CURRENT_SEED_VERSION)
  })

  it('does nothing the second time', async () => {
    const harness = await createHarness()
    const deps = { ...harness.repositories, clock: harness.clock }

    await seedDatabaseIfNeeded(deps)
    expect(await seedDatabaseIfNeeded(deps)).toBe(false)
  })

  it('leaves what the user created alone', async () => {
    const harness = await createHarness()
    const mine = await harness.recipeBook.save({ name: 'Ma recette' })

    await seedDatabaseIfNeeded({ ...harness.repositories, clock: harness.clock })

    expect(await harness.repositories.recipes.findById(mine.id)).not.toBeNull()
  })

  it('produces recipes the generator can actually draw from', async () => {
    const harness = await createHarness()
    await seedDatabaseIfNeeded({ ...harness.repositories, clock: harness.clock })

    const result = await harness.recipeBook.generateMeals({ count: 5 })
    expect(result.picked).toHaveLength(5)
    expect(result.shortfall).toBe(0)
    expect(result.relaxedConstraints).toEqual([])

    const families = result.picked.flatMap((recipe) =>
      recipe.tags.filter((tag) => tag.startsWith('family:')),
    )
    expect(new Set(families).size).toBe(families.length)
  })
})

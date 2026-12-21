import { CatalogFailure, type CatalogLoad, type RecipeCatalog } from '../application/ports'
import {
  isCatalogCategory,
  isCatalogDifficulty,
  type CatalogIngredientLine,
  type CatalogRecipe,
  type CatalogSource,
} from '../domain/model/catalog-recipe'

/**
 * The chef catalogue as a JSON file shipped with the app (SPEC.md §5.11),
 * built by `scripts/build-recipe-catalog.mjs`. The service worker precaches it,
 * so after the first visit it loads in airplane mode like the rest of the app.
 *
 * The file is read lazily — most visits never open « Découvrir » — and checked
 * field by field: a malformed file is « catalogue indisponible », never a
 * crash. A failed load is not remembered, so the next search tries again.
 */

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

/** The file's format. A build that changes it bumps this, and old files are refused. */
const FORMAT_VERSION = 1

export function createStaticRecipeCatalog(
  url: string,
  fetchFile: (url: string) => Promise<Response> = (target) => fetch(target),
): RecipeCatalog {
  let loaded: Promise<CatalogLoad> | null = null

  const read = async (): Promise<CatalogLoad> => {
    let body: Json
    try {
      const response = await fetchFile(url)
      if (!response.ok) {
        return { ok: false, reason: CatalogFailure.Unavailable }
      }

      body = (await response.json()) as Json
    } catch (cause) {
      // Offline before the file was ever cached, or not JSON at all.
      return {
        ok: false,
        reason: cause instanceof SyntaxError ? CatalogFailure.Invalid : CatalogFailure.Unavailable,
      }
    }

    return parseCatalogFile(body)
  }

  return {
    load(): Promise<CatalogLoad> {
      if (loaded === null) {
        const attempt = read()
        loaded = attempt
        void attempt.then((result) => {
          if (!result.ok) {
            loaded = null
          }
        })
      }

      return loaded
    },
  }
}

/** Exported for its tests: the whole file, or the reason it cannot be used. */
export function parseCatalogFile(body: Json): CatalogLoad {
  const invalid = { ok: false, reason: CatalogFailure.Invalid } as const

  if (!isObject(body) || body.version !== FORMAT_VERSION || !Array.isArray(body.recipes)) {
    return invalid
  }

  const source = readSource(body.source)
  if (source === null) {
    return invalid
  }

  // One bad entry is dropped rather than losing the other four hundred.
  const recipes = body.recipes.map(readRecipe).filter((recipe) => recipe !== null)
  if (recipes.length === 0) {
    return invalid
  }

  return { ok: true, recipes, source }
}

function readSource(value: Json | undefined): CatalogSource | null {
  if (!isObject(value)) {
    return null
  }

  const { name, url, licence } = value
  if (typeof name !== 'string' || typeof url !== 'string' || typeof licence !== 'string') {
    return null
  }

  return { name, url, licence }
}

function readRecipe(value: Json): CatalogRecipe | null {
  if (!isObject(value)) {
    return null
  }

  const { id, name, category, sourceUrl } = value
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    name.trim() === '' ||
    typeof category !== 'string' ||
    !isCatalogCategory(category) ||
    typeof sourceUrl !== 'string' ||
    !Array.isArray(value.ingredients) ||
    !Array.isArray(value.steps)
  ) {
    return null
  }

  const difficulty = value.difficulty

  return {
    id,
    name,
    category,
    chef: optionalText(value.chef),
    intro: optionalText(value.intro),
    servings: positiveInteger(value.servings),
    durationMinutes: positiveInteger(value.durationMinutes),
    difficulty:
      typeof difficulty === 'string' && isCatalogDifficulty(difficulty) ? difficulty : null,
    ingredients: value.ingredients.map(readLine).filter((line) => line !== null),
    steps: value.steps.filter((step): step is string => typeof step === 'string' && step !== ''),
    sourceUrl,
  }
}

function readLine(value: Json): CatalogIngredientLine | null {
  if (!isObject(value) || typeof value.text !== 'string' || value.text.trim() === '') {
    return null
  }

  return { section: optionalText(value.section), text: value.text }
}

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function optionalText(value: Json | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function positiveInteger(value: Json | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
}

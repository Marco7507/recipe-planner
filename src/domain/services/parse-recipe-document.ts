import type { Ingredient } from '../model/ingredient'
import { parseIngredientLines, type ParsedIngredientLine } from './parse-ingredient-lines'

/**
 * Reads a recipe out of an HTML page's JSON-LD. See SPEC.md §5.8.
 *
 * No network access — fetching is a port (§7) — and no DOM: the domain has no
 * `document`, so the script blocks are pulled out with a regular expression and
 * handed to `JSON.parse`. There is deliberately no CSS-selector scraping
 * fallback: it breaks on every site redesign and would silently import rubbish.
 *
 * The result is a *draft*. It pre-fills the edit form and is never written
 * straight to the database.
 */

export interface RecipeDraft {
  readonly name: string
  readonly servings: number | null
  readonly lines: readonly ParsedIngredientLine[]
  readonly steps: readonly string[]
  readonly durationMinutes: number | null
  readonly imageUrl: string | null
  readonly sourceUrl: string | null
}

export enum ParseRecipeFailure {
  NoJsonLd = 'no-json-ld',
  NoRecipe = 'no-recipe',
  UnreadableJson = 'unreadable-json',
  NoName = 'no-name',
}

export type ParseRecipeDocumentResult =
  | { readonly ok: true; readonly draft: RecipeDraft }
  | { readonly ok: false; readonly reason: ParseRecipeFailure }

export interface ParseRecipeDocumentOptions {
  readonly ingredients?: readonly Ingredient[]
  readonly sourceUrl?: string
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }
type JsonObject = { [key: string]: JsonValue }

const SCRIPT_BLOCK =
  /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ccedil: 'ç',
  ocirc: 'ô',
  ecirc: 'ê',
  icirc: 'î',
  ugrave: 'ù',
  rsquo: '’',
  deg: '°',
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => HTML_ENTITIES[name.toLowerCase()] ?? whole)
}

/**
 * Instruction text often arrives wrapped in markup. Keep the words, and tidy up
 * the space a removed tag leaves in front of punctuation that never takes one.
 */
function plainText(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,)\]])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .trim()
}

function isObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Every node worth inspecting: arrays, `@graph` containers and their children. */
function flatten(value: JsonValue | undefined): JsonObject[] {
  if (Array.isArray(value)) {
    return value.flatMap(flatten)
  }
  if (!isObject(value)) {
    return []
  }

  const graph = value['@graph']
  return [value, ...(graph === undefined ? [] : flatten(graph))]
}

function hasType(node: JsonObject, type: string): boolean {
  const value = node['@type']
  if (typeof value === 'string') {
    return value === type
  }
  if (Array.isArray(value)) {
    return value.includes(type)
  }

  return false
}

function firstString(value: JsonValue | undefined): string | null {
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'number') {
    return String(value)
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstString(entry)
      if (found !== null) {
        return found
      }
    }
    return null
  }
  if (isObject(value)) {
    return firstString(value['url'] ?? value['text'] ?? value['name'] ?? null)
  }
  return null
}

/** `PT1H30M` → 90. Days are accepted because some feeds emit `P0DT45M`. */
export function parseIsoDuration(value: string): number | null {
  const match =
    /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
      value.trim(),
    )
  if (!match) {
    return null
  }

  const [, days, hours, minutes, seconds] = match
  if (!days && !hours && !minutes && !seconds) {
    return null
  }

  const total =
    Number(days ?? 0) * 24 * 60 +
    Number(hours ?? 0) * 60 +
    Number(minutes ?? 0) +
    Number(seconds ?? 0) / 60
  return total > 0 ? Math.round(total) : null
}

/** `"4 personnes"`, `4`, `["4"]` → 4. */
export function parseYield(value: JsonValue | undefined): number | null {
  const text = firstString(value)
  if (text === null) {
    return null
  }

  const digits = /\d+(?:[.,]\d+)?/.exec(text)
  if (!digits) {
    return null
  }

  const parsed = Number(digits[0].replace(',', '.'))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function readSteps(value: JsonValue | undefined): readonly string[] {
  if (value === undefined || value === null) {
    return []
  }

  if (typeof value === 'string') {
    // One block of prose. Line breaks separate steps; failing that, so do
    // sentence boundaries — the punctuation belongs to the step, not the split.
    return value
      .split(/\r?\n+/)
      .flatMap((chunk) => plainText(chunk).split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«"])/))
      .map((step) => step.trim())
      .filter((step) => step !== '')
  }

  if (Array.isArray(value)) {
    return value.flatMap(readSteps)
  }

  if (isObject(value)) {
    // A HowToSection groups steps under itemListElement.
    const nested = value['itemListElement']
    if (nested !== undefined) {
      return readSteps(nested)
    }

    const text = firstString(value['text'] ?? value['name'])
    const step = text === null ? '' : plainText(text)
    return step === '' ? [] : [step]
  }

  return []
}

function readIngredients(value: JsonValue | undefined): readonly string[] {
  if (value === undefined || value === null) {
    return []
  }
  if (typeof value === 'string') {
    return [plainText(value)]
  }
  if (Array.isArray(value)) {
    return value.flatMap(readIngredients)
  }
  if (isObject(value)) {
    const text = firstString(value)
    return text === null ? [] : [plainText(text)]
  }
  return []
}

function findRecipeNode(
  html: string,
): JsonObject | null | ParseRecipeFailure.NoJsonLd | ParseRecipeFailure.UnreadableJson {
  const blocks = [...html.matchAll(SCRIPT_BLOCK)].map((match) => match[1] ?? '')
  if (blocks.length === 0) {
    return ParseRecipeFailure.NoJsonLd
  }

  let anyParsed = false
  for (const block of blocks) {
    const body = block.replace(/^\s*<!\[CDATA\[/, '').replace(/\]\]>\s*$/, '')
    let parsed: JsonValue
    try {
      parsed = JSON.parse(body) as JsonValue
    } catch {
      continue
    }
    anyParsed = true
    const recipe = flatten(parsed).find((node) => hasType(node, 'Recipe'))
    if (recipe) {
      return recipe
    }
  }

  return anyParsed ? null : ParseRecipeFailure.UnreadableJson
}

export function parseRecipeDocument(
  html: string,
  options: ParseRecipeDocumentOptions = {},
): ParseRecipeDocumentResult {
  const found = findRecipeNode(html)
  if (found === ParseRecipeFailure.NoJsonLd)
    return { ok: false, reason: ParseRecipeFailure.NoJsonLd }
  if (found === ParseRecipeFailure.UnreadableJson)
    return { ok: false, reason: ParseRecipeFailure.UnreadableJson }
  if (found === null) {
    return { ok: false, reason: ParseRecipeFailure.NoRecipe }
  }

  const name = firstString(found['name'])

  if (name === null || plainText(name) === '') {
    return { ok: false, reason: ParseRecipeFailure.NoName }
  }

  const durationText = firstString(found['totalTime']) ?? firstString(found['cookTime'])
  const ingredientBlock = readIngredients(found['recipeIngredient']).join('\n')

  return {
    ok: true,
    draft: {
      name: plainText(name),
      servings: parseYield(found['recipeYield']),
      lines: parseIngredientLines(ingredientBlock, options.ingredients ?? []),
      steps: readSteps(found['recipeInstructions']),
      durationMinutes: durationText === null ? null : parseIsoDuration(durationText),
      imageUrl: firstString(found['image']),
      sourceUrl: options.sourceUrl ?? firstString(found['url']),
    },
  }
}

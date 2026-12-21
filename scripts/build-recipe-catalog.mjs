/**
 * Builds the bundled chef catalogue (SPEC.md §5.11) from the METRO open data
 * set published on data.gouv.fr:
 *
 *   https://www.data.gouv.fr/datasets/recettes-de-chefs-pour-professionnels
 *
 * Download its JSON resource, then run
 *   node scripts/build-recipe-catalog.mjs path/to/metro_chef_recipes.json
 *
 * It writes public/catalog/metro-recipes.json: only the fields the app reads,
 * brand names taken out of the ingredient lines, and durations written only as
 * text ("1h30") turned into minutes. The app validates the file again when it
 * loads it, so a bad build degrades to "catalogue unavailable", never a crash.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUTPUT = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'catalog',
  'metro-recipes.json',
)

const SOURCE = {
  name: 'METRO France',
  url: 'https://www.data.gouv.fr/datasets/recettes-de-chefs-pour-professionnels',
  licence: 'Licence Ouverte 2.0',
}

const DIFFICULTIES = { Facile: 'easy', Moyen: 'medium', Difficile: 'hard' }

/** Product ranges of the publisher: on a shopping list they mean nothing. */
const BRANDS = /\s*\b(?:METRO\s+(?:Chef|Premium)(?:\s+UHT)?|Rioba)\b/gi

function clean(text) {
  return text
    .replace(BRANDS, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** "1h30", "1 heure", "45 min", "12h (avec les temps de repos)" → minutes. */
function minutesFrom(duration) {
  if (Number.isInteger(duration?.minutes) && duration.minutes > 0) {
    return duration.minutes
  }

  const text = (duration?.text ?? '').toLowerCase()
  const hours = /(\d+)\s*h(?:eures?)?\s*(\d+)?/.exec(text)
  if (hours) {
    return Number(hours[1]) * 60 + Number(hours[2] ?? 0)
  }

  const minutes = /(\d+)\s*min/.exec(text)
  return minutes ? Number(minutes[1]) : null
}

/** "POUR LA GANACHE" → "Pour la ganache". */
function sentenceCase(text) {
  const lower = text.toLocaleLowerCase('fr-FR').trim()
  return lower.charAt(0).toLocaleUpperCase('fr-FR') + lower.slice(1)
}

/** A step keeps the sub-preparation it belongs to when the section changes. */
function steps(source) {
  let previous = null
  return source.map((step) => {
    const section = step.section ? sentenceCase(step.section) : null
    const text = clean(step.text)
    const prefixed = section !== null && section !== previous ? `${section} : ${text}` : text
    previous = section
    return prefixed
  })
}

function convert(recipe) {
  return {
    id: recipe.recipe_id.toLowerCase(),
    name: recipe.title.trim(),
    category: recipe.category.slug,
    chef: recipe.chef?.trim() || null,
    intro: recipe.intro?.trim() || null,
    servings: Number.isInteger(recipe.servings) && recipe.servings > 0 ? recipe.servings : null,
    durationMinutes: minutesFrom(recipe.duration),
    difficulty: DIFFICULTIES[recipe.difficulty?.fr] ?? null,
    ingredients: recipe.ingredients
      .map((line) => ({
        section: line.section ? sentenceCase(line.section) : null,
        text: clean(line.raw),
      }))
      .filter((line) => line.text !== ''),
    steps: steps(recipe.steps),
    sourceUrl: recipe.url,
  }
}

const input = process.argv[2]
if (!input) {
  console.error('Usage: node scripts/build-recipe-catalog.mjs <metro_chef_recipes.json>')
  process.exit(1)
}

const recipes = JSON.parse(readFileSync(input, 'utf8')).map(convert)
mkdirSync(dirname(OUTPUT), { recursive: true })
writeFileSync(OUTPUT, JSON.stringify({ version: 1, source: SOURCE, recipes }))
console.log(`${recipes.length} recipes → ${OUTPUT}`)

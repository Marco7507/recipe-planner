import type { Ingredient } from '../model/ingredient'
import { matchKey } from '../text'

/**
 * Which catalogue entries a name might really mean. See SPEC.md §8.6.
 *
 * Quick-add never matches partially — "filet de saumon" is not "saumon" — so an
 * imported recipe can bring in a near twin of an ingredient already there. This
 * only ever feeds suggestions a person confirms, so it may be generous.
 */

/** One slip of the keyboard per this many letters still reads as the same word. */
const LETTERS_PER_TYPO = 5

const wordsOf = (key: string): readonly string[] => key.split(' ')

const hasEveryWord = (key: string, of: string): boolean => {
  const words = new Set(wordsOf(key))
  return wordsOf(of).every((word) => words.has(word))
}

/** Levenshtein distance: how many letters to add, drop or change. */
function spellingDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)

  for (let row = 1; row <= a.length; row += 1) {
    const current = [row]

    for (let column = 1; column <= b.length; column += 1) {
      const substitution = (previous[column - 1] ?? 0) + (a[row - 1] === b[column - 1] ? 0 : 1)
      const insertion = (current[column - 1] ?? 0) + 1
      const deletion = (previous[column] ?? 0) + 1
      current.push(Math.min(substitution, insertion, deletion))
    }

    previous = current
  }

  return previous[b.length] ?? 0
}

const isMisspelling = (a: string, b: string): boolean =>
  spellingDistance(a, b) <= Math.floor(Math.max(a.length, b.length) / LETTERS_PER_TYPO)

/**
 * Whether `name` is `reference` misspelt or said with more detail: "tomatse" and
 * "tomates bien mûres" are variants of "tomates". The reverse is not true:
 * "lait" is no variant of "lait de coco".
 */
export function isVariantOf(name: string, reference: string): boolean {
  const key = matchKey(name)
  const referenceKey = matchKey(reference)

  if (key === '' || referenceKey === '') {
    return false
  }

  return hasEveryWord(key, referenceKey) || isMisspelling(key, referenceKey)
}

/** The closest entries first. `ingredients` should not contain the one being named. */
export function findSimilarIngredients(
  name: string,
  ingredients: readonly Ingredient[],
  limit: number,
): readonly Ingredient[] {
  const key = matchKey(name)

  if (key === '') {
    return []
  }

  const isSimilar = (candidate: string): boolean =>
    isVariantOf(name, candidate) ||
    isVariantOf(candidate, name) ||
    // The start of a word, while it is still being typed.
    ` ${matchKey(candidate)}`.includes(` ${key}`)

  return ingredients
    .filter((ingredient) => [ingredient.name, ...ingredient.aliases].some(isSimilar))
    .map((ingredient) => ({
      ingredient,
      distance: spellingDistance(key, matchKey(ingredient.name)),
    }))
    .sort(
      (a, b) => a.distance - b.distance || a.ingredient.name.localeCompare(b.ingredient.name, 'fr'),
    )
    .slice(0, limit)
    .map(({ ingredient }) => ingredient)
}

import { foldText, singularizeWord } from '../text'

/**
 * Finding a recipe from the few words one remembers of it (SPEC.md §8.3):
 * "ricotta épinard" has to find « Pâtes ricotta et épinards ». Every word
 * searched must be there, in any order, whatever stands between them.
 */

/** Words that link the others: people drop them, or remember the wrong one. */
const LINK_WORDS: ReadonlySet<string> = new Set([
  'a',
  'au',
  'aux',
  'avec',
  'd',
  'de',
  'des',
  'du',
  'en',
  'et',
  'l',
  'la',
  'le',
  'les',
  'un',
  'une',
])

/** The words a search is looked up by; none means "no search". */
export function searchWords(search: string): readonly string[] {
  const words = wordsOf(search)
  const meaningful = words.filter((word) => !LINK_WORDS.has(word))

  // "la" alone may be the start of "lasagnes": ignoring it would list the
  // whole book in the middle of typing.
  return meaningful.length > 0 ? meaningful : words
}

/** The words of everything a recipe can be found by, ready to be compared. */
export function searchableWords(texts: readonly string[]): readonly string[] {
  return texts.flatMap(wordsOf)
}

export function matchesSearch(searchable: readonly string[], wanted: readonly string[]): boolean {
  return wanted.every((word) => searchable.some((candidate) => matchesWord(candidate, word)))
}

/**
 * The start of a word is enough, so results follow the typing. The middle is
 * not: "œuf" is not looking for « bœuf ». The singulars are compared whole, not
 * by their start, or "pois" would become "poi" and find every « poireau ».
 */
function matchesWord(candidate: string, wanted: string): boolean {
  return candidate.startsWith(wanted) || singularizeWord(candidate) === singularizeWord(wanted)
}

function wordsOf(text: string): readonly string[] {
  return foldText(text)
    .split(' ')
    .filter((word) => word !== '')
}

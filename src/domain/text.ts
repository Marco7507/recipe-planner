/**
 * Text folding shared by ingredient matching, quick-add parsing and aisle
 * inference. Pure string work, no locale API: the same input must always fold
 * to the same output, on any device.
 */

/** Ligatures the French content actually uses. */
const LIGATURES: readonly (readonly [RegExp, string])[] = [
  [/œ/g, 'oe'],
  [/æ/g, 'ae'],
]

/** Apostrophes and dashes separate words as far as matching is concerned. */
const WORD_SEPARATORS = /[’'`\-_/,.;:!?()[\]{}"]+/g

/**
 * Lowercases, strips accents and collapses punctuation to single spaces, so
 * "Pommes de terre" and "pomme-de-terre" compare equal.
 */
export function foldText(text: string): string {
  let folded = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  for (const [pattern, replacement] of LIGATURES) folded = folded.replace(pattern, replacement)
  return folded.replace(WORD_SEPARATORS, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Naive singularisation: drop a trailing `s` or `x` from words long enough for
 * it to plausibly be a plural mark. It is applied to both sides of every
 * comparison, so "ananas" and "ananas" still meet — at "anana".
 */
export function singularizeWord(word: string): string {
  if (word.length > 3 && (word.endsWith('s') || word.endsWith('x'))) {
    return word.slice(0, -1)
  }

  return word
}

/** The comparison key of a name: folded, then singularised word by word. */
export function matchKey(text: string): string {
  return foldText(text).split(' ').map(singularizeWord).join(' ').trim()
}

/** True when `keyword` appears in `haystack` as a whole word or word group. */
export function containsWord(haystack: string, keyword: string): boolean {
  if (keyword === '') {
    return false
  }

  let from = 0
  for (;;) {
    const at = haystack.indexOf(keyword, from)
    if (at === -1) {
      return false
    }

    const before = at === 0 ? ' ' : haystack[at - 1]
    const after = haystack[at + keyword.length] ?? ' '
    if (before === ' ' && after === ' ') {
      return true
    }

    from = at + 1
  }
}

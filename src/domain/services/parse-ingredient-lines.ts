import type { Ingredient } from '../model/ingredient'
import { parseQuickAdd, type QuickAddParse } from './parse-quick-add'

/**
 * Applies the quick-add parser to a whole block of text, one ingredient per
 * line. See SPEC.md §5.7. This is what backs the recipe textarea (§8.3) and the
 * ingredient list of an imported recipe (§5.8) — bulk text beats structured
 * forms (§1.1).
 */

export interface ParsedIngredientLine extends QuickAddParse {
  /** Index among the kept lines, so the UI can key its preview chips. */
  readonly index: number
  /** The line as typed, bullet and surrounding spaces removed. */
  readonly source: string
}

/** Bullets people paste from recipe sites, plus the ones they type themselves. */
const LEADING_BULLET = /^[\s]*[-*•·–—+]+\s*/

export function parseIngredientLines(
  block: string,
  ingredients: readonly Ingredient[] = [],
): readonly ParsedIngredientLine[] {
  const results: ParsedIngredientLine[] = []

  for (const rawLine of block.split(/\r?\n/)) {
    const source = rawLine.replace(LEADING_BULLET, '').trim()
    if (source === '') {
      continue
    }

    const parsed = parseQuickAdd(source, ingredients)
    // A line that carries no name at all — stray digits, a leftover separator —
    // is not an ingredient. Dropping it silently beats showing an empty chip.
    if (parsed.name === '') {
      continue
    }

    results.push({ ...parsed, index: results.length, source })
  }

  return results
}

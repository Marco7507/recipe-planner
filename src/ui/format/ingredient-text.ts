import type { RecipeLineInput } from '../../application/services/recipe-service'
import type { Ingredient } from '../../domain/model/ingredient'
import { parseIngredientLines } from '../../domain/services/parse-ingredient-lines'
import { matchKey } from '../../domain/text'
import { formatNumber, formatQuantity } from './quantity'

/**
 * The two faces of a recipe's ingredients on the edit screen (§8.3): the
 * textarea and the structured view. Text is lossy — it cannot show the
 * optional flag or a note, and a rendered quantity is rounded — so converting
 * back never trusts the text alone: a line whose text did not change keeps its
 * original line untouched, and an edited one takes back what the text cannot
 * carry from the line naming the same ingredient.
 */

export type IngredientNames = ReadonlyMap<string, Ingredient>

/** The name a line shows: its catalogue entry's, or the one typed for a new ingredient. */
export function lineLabel(line: RecipeLineInput, byId: IngredientNames): string {
  const known = line.ingredientId === undefined ? undefined : byId.get(line.ingredientId)
  return known?.name ?? line.name ?? ''
}

export function renderIngredientLine(line: RecipeLineInput, byId: IngredientNames): string {
  const label = lineLabel(line, byId)

  if (line.quantity === null) {
    return label
  }

  const amount =
    line.unit === null
      ? formatNumber(line.quantity)
      : formatQuantity({ value: line.quantity, unit: line.unit })

  return `${amount} ${label}`.trim()
}

export function renderIngredientText(
  lines: readonly RecipeLineInput[],
  byId: IngredientNames,
): string {
  return lines.map((line) => renderIngredientLine(line, byId)).join('\n')
}

function sameIngredient(a: RecipeLineInput, b: RecipeLineInput): boolean {
  if (a.ingredientId !== undefined && b.ingredientId !== undefined) {
    return a.ingredientId === b.ingredientId
  }

  return a.name !== undefined && b.name !== undefined && matchKey(a.name) === matchKey(b.name)
}

/**
 * Text back to lines, `previous` being the lines the text was last rendered
 * from. Unknown ingredients are kept by name, never dropped: the service
 * creates them on save (§1.1).
 */
export function parseIngredientText(
  text: string,
  ingredients: readonly Ingredient[],
  previous: readonly RecipeLineInput[],
): readonly RecipeLineInput[] {
  const byId: IngredientNames = new Map(ingredients.map((item) => [item.id, item]))

  if (text === renderIngredientText(previous, byId)) {
    return previous
  }

  const unused = previous.map((line) => ({
    line,
    text: renderIngredientLine(line, byId),
  }))

  return parseIngredientLines(text, ingredients).map((parse) => {
    const untouched = unused.findIndex((candidate) => candidate.text === parse.source)
    if (untouched !== -1) {
      const [kept] = unused.splice(untouched, 1)
      if (kept) {
        return kept.line
      }
    }

    const parsed: RecipeLineInput = {
      ...(parse.ingredient ? { ingredientId: parse.ingredient.id } : { name: parse.name }),
      quantity: parse.quantity,
      unit: parse.unit,
      isOptional: false,
    }

    const named: RecipeLineInput = parse.ingredient ? { ...parsed, name: parse.name } : parsed
    const match = unused.findIndex((candidate) => sameIngredient(candidate.line, named))
    if (match === -1) {
      return parsed
    }

    const [origin] = unused.splice(match, 1)
    if (!origin) {
      return parsed
    }

    return {
      ...parsed,
      isOptional: origin.line.isOptional,
      ...(origin.line.note === undefined ? {} : { note: origin.line.note }),
    }
  })
}

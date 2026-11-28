import { matchKey } from '../text'

/**
 * Several recipes written as plain text — notes, a message, an AI's answer, a
 * .txt or .md file — split into drafts. The format is the loosest one a person
 * would write without being told:
 *
 *     # Gratin dauphinois
 *     4 personnes · 1 h 20
 *     1 kg pommes de terre
 *     50 cl crème
 *
 *     Étapes
 *     1. Éplucher et trancher les pommes de terre.
 *     2. Cuire 1 h à 160 °C.
 *
 * - A line starting with `#` opens a recipe; its text is the name. Without any
 *   `#`, the whole text is one recipe named by its first line.
 * - A line giving servings or a duration right under the name is read as such.
 * - "Ingrédients" and "Étapes" / "Préparation" headings split the two lists.
 *   Without them, the first paragraph is the ingredients and the rest the
 *   steps; a numbered line is always a step.
 * - Bullets and step numbers are dropped.
 *
 * Ingredient lines stay raw text: the recipe service parses them the same way
 * as the edit screen's textarea, unknown ingredients included (§1.1).
 */

export interface TextRecipe {
  readonly name: string
  readonly servings: number | null
  readonly durationMinutes: number | null
  readonly ingredientLines: readonly string[]
  readonly steps: readonly string[]
}

enum Section {
  Ingredients = 'ingredients',
  Steps = 'steps',
}

const HEADING = /^#{1,6}\s*(.+?)\s*#*$/
const BULLET = /^(?:[-*•–·]|\[[ x]\])\s+/i
const NUMBERED = /^(?:\d{1,2}|[a-z])\s*[.)]\s+/i
const SERVINGS = [
  /(?:^|\s)(\d{1,2})\s*(?:personnes?|pers\.?|portions?|parts?|couverts?)\b/i,
  /\bpour\s+(\d{1,2})\b/i,
  /\b(?:portions?|personnes?)\s*:\s*(\d{1,2})\b/i,
]
const HOURS_MINUTES =
  /(\d{1,2})\s*h(?:eures?)?(?![a-zà-ÿ])\s*(?:et\s*)?(\d{1,2})?\s*(?:min(?:utes?)?|mn)?/i
const MINUTES = /(\d{1,3})\s*(?:min(?:utes?)?|mn)\b/i

const INGREDIENT_HEADINGS = ['ingredients', 'ingredient', 'il faut', 'liste des ingredients']
const STEP_HEADINGS = [
  'etapes',
  'etape',
  'preparation',
  'instructions',
  'recette',
  'deroulement',
  'methode',
]

export function parseRecipeText(text: string): readonly TextRecipe[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const hasHeadings = lines.some((line) => HEADING.test(line.trim()))

  const blocks: { name: string; body: string[] }[] = []

  for (const raw of lines) {
    const line = raw.trim()
    const heading = HEADING.exec(line)

    if (heading?.[1] && !isSectionHeading(heading[1])) {
      blocks.push({ name: heading[1], body: [] })
      continue
    }

    if (blocks.length === 0) {
      if (hasHeadings || line === '') {
        // Text before the first recipe (an introduction, a blank line).
        continue
      }

      blocks.push({ name: stripMarkers(line), body: [] })
      continue
    }

    blocks.at(-1)?.body.push(heading?.[1] ? heading[1] : line)
  }

  return (
    blocks
      .map((block) => readRecipe(block.name, block.body))
      // A name made of nothing but markers ("#", "---") is no recipe.
      .filter((recipe) => /[\p{L}\p{N}]/u.test(recipe.name))
  )
}

function readRecipe(name: string, body: readonly string[]): TextRecipe {
  let servings: number | null = null
  let durationMinutes: number | null = null
  let section: Section | null = null
  let sawIngredient = false
  let paragraphEnded = false

  const ingredientLines: string[] = []
  const steps: string[] = []

  for (const line of body) {
    if (line === '') {
      paragraphEnded = sawIngredient || paragraphEnded
      continue
    }

    const heading = sectionOf(line)

    if (heading) {
      section = heading
      continue
    }

    // Servings and time come before anything else, right under the name.
    if (!sawIngredient && steps.length === 0 && section === null) {
      const meta = readMeta(line)

      if (meta) {
        servings = meta.servings ?? servings
        durationMinutes = meta.durationMinutes ?? durationMinutes
        continue
      }
    }

    const isNumbered = NUMBERED.test(line)
    const content = stripMarkers(line)

    if (content === '') {
      continue
    }

    const inSteps =
      section === Section.Steps || (section === null && (isNumbered || paragraphEnded))

    if (inSteps) {
      steps.push(content)
    } else {
      ingredientLines.push(content)
      sawIngredient = true
    }
  }

  return { name: stripMarkers(name), servings, durationMinutes, ingredientLines, steps }
}

function stripMarkers(line: string): string {
  return line.replace(BULLET, '').replace(NUMBERED, '').replace(/\*\*/g, '').trim()
}

function headingKey(line: string): string {
  return matchKey(line.replace(/[:：]\s*$/, '').replace(/^#+\s*/, ''))
}

function isSectionHeading(line: string): boolean {
  return sectionOf(line) !== null
}

function sectionOf(line: string): Section | null {
  const key = headingKey(line)

  if (INGREDIENT_HEADINGS.includes(key)) {
    return Section.Ingredients
  }

  if (STEP_HEADINGS.includes(key)) {
    return Section.Steps
  }

  return null
}

/** "4 personnes · 1 h 20", "Pour 6", "45 min" — or null for any other line. */
function readMeta(
  line: string,
): { servings: number | null; durationMinutes: number | null } | null {
  const servingsMatch = SERVINGS.map((pattern) => pattern.exec(line)).find((match) => match)
  const servings = servingsMatch?.[1] ? Number(servingsMatch[1]) : null

  const durationMinutes = readDuration(line)

  if (servings === null && durationMinutes === null) {
    return null
  }

  // A meta line is short and says nothing else: "Pour 4 personnes, 1 h". A
  // longer line mentioning a duration is a step ("Cuire 20 min à feu doux").
  const leftover = line
    .replace(servingsMatch?.[0] ?? '', ' ')
    .replace(HOURS_MINUTES, ' ')
    .replace(MINUTES, ' ')
    .replace(
      /[·,;|/()\-–:]|pour|personnes?|portions?|temps|total|cuisson|preparation|préparation/gi,
      ' ',
    )
    .trim()

  if (leftover.split(/\s+/).filter(Boolean).length > 1) {
    return null
  }

  return { servings, durationMinutes }
}

function readDuration(line: string): number | null {
  const hours = HOURS_MINUTES.exec(line)

  if (hours?.[1]) {
    return Number(hours[1]) * 60 + (hours[2] ? Number(hours[2]) : 0)
  }

  const minutes = MINUTES.exec(line)

  if (minutes?.[1]) {
    return Number(minutes[1])
  }

  return null
}

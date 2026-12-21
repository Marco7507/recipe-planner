import type { Ingredient } from '../model/ingredient'
import { Unit } from '../model/unit'
import { foldText, matchKey, singularizeWord } from '../text'

/**
 * Turns one line of free text into a quantity, a unit and a name, resolving the
 * name against the catalogue when it can. See SPEC.md §5.7.
 *
 * Nothing here ever fails: an unparseable quantity is simply no quantity, which
 * is a valid input (§1.1). The name is returned exactly as the user typed it,
 * accents, capitals and apostrophes included — only the matching is folded.
 */

export interface QuickAddParse {
  readonly quantity: number | null
  readonly unit: Unit | null
  /** As typed, minus the quantity, the unit and the article that joined them. */
  readonly name: string
  /** The catalogue entry this line resolved to, if any. */
  readonly ingredient: Ingredient | null
  /** True when a vague quantifier ("un peu de") stood in for a quantity. */
  readonly isVague: boolean
}

/** Imprecision is an input, not an error. These simply mean "no quantity". */
const VAGUE_QUANTIFIERS: readonly string[] = [
  'un peu de',
  'un petit peu de',
  'quelques',
  'une poignee de',
  'deux poignees de',
  'un filet de',
  'un trait de',
  'quelques gouttes de',
  'quelques gouttes',
  'selon le gout',
  'a volonte',
  'au gout',
  // Professional recipes: "pour mémoire" and "quantité suffisante".
  'pm',
  'qs',
  'q s',
]

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
}

const VULGAR_FRACTIONS: Readonly<Record<string, number>> = {
  '½': 0.5,
  '¼': 0.25,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
}

/** French spellings, folded, mapped to the English unit codes of §5.1. */
const UNIT_WORDS: readonly (readonly [string, Unit])[] = [
  ['g', Unit.Gram],
  ['gr', Unit.Gram],
  ['gramme', Unit.Gram],
  ['kg', Unit.Kilogram],
  ['kilo', Unit.Kilogram],
  ['kilogramme', Unit.Kilogram],
  ['ml', Unit.Millilitre],
  ['millilitre', Unit.Millilitre],
  ['cl', Unit.Centilitre],
  ['centilitre', Unit.Centilitre],
  ['dl', Unit.Decilitre],
  ['decilitre', Unit.Decilitre],
  ['l', Unit.Litre],
  ['litre', Unit.Litre],
  ['cuillere a soupe', Unit.Tablespoon],
  ['cuillere a soupe rase', Unit.Tablespoon],
  ['cuil a soupe', Unit.Tablespoon],
  ['cuil a soupe rase', Unit.Tablespoon],
  ['c a s', Unit.Tablespoon],
  ['cas', Unit.Tablespoon],
  ['cs', Unit.Tablespoon],
  ['cuillere a cafe', Unit.Teaspoon],
  ['cuil a cafe', Unit.Teaspoon],
  ['petite cuillere', Unit.Teaspoon],
  ['c a c', Unit.Teaspoon],
  ['cac', Unit.Teaspoon],
  ['cc', Unit.Teaspoon],
  ['pincee', Unit.Pinch],
  ['gousse', Unit.Clove],
  ['botte', Unit.Bunch],
  ['bouquet', Unit.Bunch],
  ['tranche', Unit.Slice],
  ['boite', Unit.Can],
  ['conserve', Unit.Can],
  ['brique', Unit.Can],
  ['paquet', Unit.Packet],
  ['pqt', Unit.Packet],
  ['barquette', Unit.Packet],
  ['sachet', Unit.Packet],
  ['pot', Unit.Packet],
  ['brin', Unit.Sprig],
  ['branche', Unit.Sprig],
  ['feuille', Unit.Leaf],
  ['tete', Unit.Head],
  ['piece', Unit.Piece],
  ['pce', Unit.Piece],
  ['pc', Unit.Piece],
  ['pcs', Unit.Piece],
  ['unite', Unit.Piece],
]

/** Stripped between a unit and the name it introduces. */
const ARTICLES = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'a'])

interface Token {
  readonly raw: string
  readonly fold: string
  readonly start: number
}

/**
 * Splits on whitespace and apostrophes, keeping each token's offset in the
 * original string so the name can be cut out of it verbatim.
 */
function tokenize(input: string): readonly Token[] {
  const tokens: Token[] = []
  const pattern = /[^\s'’`]+/g
  for (const match of input.matchAll(pattern)) {
    const raw = match[0]
    tokens.push({ raw, fold: foldText(raw), start: match.index })
  }
  return tokens
}

/** The folded, singularised phrase formed by `length` tokens from `at`. */
function phraseAt(tokens: readonly Token[], at: number, length: number): string | null {
  if (at + length > tokens.length) {
    return null
  }

  const words: string[] = []
  for (let index = at; index < at + length; index += 1) {
    const token = tokens[index]
    if (!token) {
      return null
    }

    words.push(singularizeWord(token.fold))
  }
  return words.join(' ')
}

const VAGUE_PHRASES: readonly string[] = VAGUE_QUANTIFIERS.map(matchKey).sort(
  (a, b) => b.split(' ').length - a.split(' ').length,
)

const UNIT_PHRASES: readonly (readonly [string, Unit])[] = UNIT_WORDS.map(
  ([word, unit]) => [matchKey(word), unit] as const,
).sort((a, b) => b[0].split(' ').length - a[0].split(' ').length)

function readVagueQuantifier(tokens: readonly Token[], at: number): number {
  for (const phrase of VAGUE_PHRASES) {
    const length = phrase.split(' ').length
    if (phraseAt(tokens, at, length) === phrase) {
      return length
    }
  }
  return 0
}

/**
 * Numbers are read from the raw token, not the folded one: folding turns "," and
 * "." into separators, which is right for words and fatal for "1,5".
 */
function readNumber(token: Token): number | null {
  const vulgar = VULGAR_FRACTIONS[token.raw]
  if (vulgar !== undefined) {
    return vulgar
  }

  const word = NUMBER_WORDS[token.fold]
  if (word !== undefined) {
    return word
  }

  const raw = token.raw.toLowerCase()

  // "½l", "½botte": the glyph glued to a unit, as professional recipes write it.
  const glyph = raw[0] === undefined ? undefined : VULGAR_FRACTIONS[raw[0]]
  if (glyph !== undefined) {
    return glyph
  }

  // A range is read at its upper bound: the list is for buying, and buying
  // the lower bound leaves the cook short.
  const range = RANGE.exec(raw)
  if (range?.[2]) {
    return Number(range[2].replace(',', '.'))
  }

  const fraction = /^(\d+)\/(\d+)(?![\d.,])/.exec(raw)
  if (fraction?.[1] && fraction[2]) {
    const denominator = Number(fraction[2])
    return denominator === 0 ? null : Number(fraction[1]) / denominator
  }

  // A glued unit ("200g") is handled by the caller; here only the digits count.
  const digits = /^(\d+(?:[.,]\d+)?)/.exec(raw)
  if (digits?.[1]) {
    return Number(digits[1].replace(',', '.'))
  }

  return null
}

/** "15-20g": a range written with a hyphen, possibly glued to its unit. */
const RANGE = /^(\d+(?:[.,]\d+)?)-(\d+(?:[.,]\d+)?)(?![\d.,])/

/** What a quantity token starts with; whatever follows it is a glued unit. */
const NUMBER_PREFIX = /^(?:\d+(?:[.,]\d+)?-\d+(?:[.,]\d+)?|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])/

/** "1 ½" or "1½": a whole number and a fraction glyph make one quantity. */
const MIXED_FRACTION = /^(\d+)([½¼¾⅓⅔])$/

/** "1 500 g": the leading group of a number written with thousands separators… */
const LEADING_GROUP = /^\d{1,3}$/

/** …and each following group, the last one possibly carrying decimals or a unit. */
const THOUSANDS_GROUP = /^\d{3}(?:[.,]\d+)?[a-z]*$/i

interface QuantityRead {
  readonly value: number
  /** A unit glued to the digits, as in "200g". */
  readonly unit: Unit | null
  /** How many tokens the quantity spans. */
  readonly length: number
}

/**
 * The quantity at the head of a line, which may span several tokens: French
 * groups thousands with a (narrow, no-break) space — "1 500" — and writes a
 * mixed number as "1 ½". Both are what `ui/format/quantity.ts` produces, so
 * reading them back is what makes a rendered line round-trip.
 */
function readQuantity(tokens: readonly Token[], at: number): QuantityRead | null {
  const first = tokens[at]
  if (!first) {
    return null
  }

  const mixed = MIXED_FRACTION.exec(first.raw)
  if (mixed?.[1] && mixed[2]) {
    return { value: Number(mixed[1]) + (VULGAR_FRACTIONS[mixed[2]] ?? 0), unit: null, length: 1 }
  }

  let raw = first.raw
  let length = 1

  if (LEADING_GROUP.test(raw)) {
    let next = tokens[at + length]
    while (next && THOUSANDS_GROUP.test(next.raw)) {
      raw += next.raw
      length += 1

      // Decimals or a glued unit can only close the number.
      if (!/^\d{3}$/.test(next.raw)) {
        break
      }

      next = tokens[at + length]
    }
  }

  const token = length === 1 ? first : { raw, fold: foldText(raw), start: first.start }
  const value = readNumber(token)
  if (value === null) {
    return null
  }

  const unit = readGluedUnit(token)
  const following = tokens[at + length]
  const fraction = following ? VULGAR_FRACTIONS[following.raw] : undefined

  if (unit === null && /^\d+$/.test(raw) && fraction !== undefined) {
    return { value: value + fraction, unit: null, length: length + 1 }
  }

  // "80 à 100 g": the upper bound, for the same reason as a hyphenated range.
  if (unit === null && following?.fold === 'a') {
    const upper = tokens[at + length + 1]
    const upperRead = upper && /^\d/.test(upper.raw) ? readQuantity(tokens, at + length + 1) : null
    if (upperRead) {
      return { ...upperRead, length: length + 1 + upperRead.length }
    }
  }

  return { value, unit, length }
}

/**
 * The unit glued to the digits, as in "200g", "1,5L", "2càs" or "6pincées".
 * Matched on its folded, singularised key, like a unit written apart.
 */
function readGluedUnit(token: Token): Unit | null {
  const rest = token.raw.replace(NUMBER_PREFIX, '')
  if (rest === token.raw || rest === '') {
    return null
  }

  const key = matchKey(rest)
  return UNIT_PHRASES.find(([phrase]) => phrase === key)?.[1] ?? null
}

function readUnit(tokens: readonly Token[], at: number): { unit: Unit; length: number } | null {
  for (const [phrase, unit] of UNIT_PHRASES) {
    const length = phrase.split(' ').length
    if (phraseAt(tokens, at, length) === phrase) {
      return { unit, length }
    }
  }
  return null
}

/** Articles, and the dash some sites put between a quantity and its name. */
function skipArticles(tokens: readonly Token[], at: number): number {
  let index = at
  while (index < tokens.length && isFiller(tokens[index])) {
    index += 1
  }

  return index
}

function isFiller(token: Token | undefined): boolean {
  if (!token) {
    return false
  }

  return ARTICLES.has(token.fold) || /^[-–—:]+$/.test(token.raw)
}

/** "1/3 de botte": a unit introduced by "de" after the quantity. */
function readUnitAfterQuantity(
  tokens: readonly Token[],
  at: number,
): { unit: Unit; length: number } | null {
  const direct = readUnit(tokens, at)
  if (direct) {
    return direct
  }

  if (tokens[at]?.fold !== 'de') {
    return null
  }

  const introduced = readUnit(tokens, at + 1)
  return introduced ? { unit: introduced.unit, length: introduced.length + 1 } : null
}

interface TrailingQuantity {
  readonly quantity: number
  readonly unit: Unit | null
  readonly name: string
}

/**
 * "Filet de canard 400g", "Pain brioché - 2 pcs": the quantity written after
 * the name. Only taken when a unit or a separating dash makes it unambiguous,
 * so "pizza 4 fromages" and "yaourt 0%" keep their number in the name.
 */
function readTrailingQuantity(input: string, tokens: readonly Token[]): TrailingQuantity | null {
  for (let at = tokens.length - 1; at >= 1; at -= 1) {
    const read = readQuantity(tokens, at)
    if (!read) {
      continue
    }

    let end = at + read.length
    let unit = read.unit
    if (unit === null && end < tokens.length) {
      const found = readUnit(tokens, end)
      if (found) {
        unit = found.unit
        end += found.length
      }
    }

    const start = tokens[at]?.start ?? 0
    const before = input.slice(0, start)
    const dashed = /[-–—]\s*$/.test(before)
    const name = before.replace(/[\s\-–—:]+$/, '').trim()
    if (end === tokens.length && (unit !== null || dashed) && name !== '') {
      return { quantity: read.value, unit, name }
    }
  }

  return null
}

/**
 * Exact name, then alias, then folded comparison — lowercased, accent-stripped
 * and naively singularised. Deliberately no partial matching: merging "filet de
 * saumon" into "saumon" would be a silent mistake, while creating a near
 * duplicate is one §14.11 explicitly accepts and §8.6 helps tidy up.
 */
export function resolveIngredient(
  name: string,
  ingredients: readonly Ingredient[],
): Ingredient | null {
  const trimmed = name.trim()
  if (trimmed === '') {
    return null
  }

  const exact = ingredients.find((ingredient) => ingredient.name === trimmed)
  if (exact) {
    return exact
  }

  const byAlias = ingredients.find((ingredient) => ingredient.aliases.includes(trimmed))
  if (byAlias) {
    return byAlias
  }

  const key = matchKey(trimmed)
  return (
    ingredients.find(
      (ingredient) =>
        matchKey(ingredient.name) === key ||
        ingredient.aliases.some((alias) => matchKey(alias) === key),
    ) ?? null
  )
}

/**
 * "un demi citron", "1 demi-botte de persil", "Demi-baguette": a half, said in
 * words. The count before it is optional; "demi-sel", "demi-écrémé" and
 * "demi-glace" describe an ingredient and are left alone.
 */
const HALF = /^\s*(?:(\d+)\s+|une?\s+)?demie?(?:-|\s+)(?!sel\b|[ée]cr[ée]m[ée]|glace\b)(?=\S)/i

export function parseQuickAdd(
  input: string,
  ingredients: readonly Ingredient[] = [],
): QuickAddParse {
  // Rewritten as a number, so the unit and the name after it are read as
  // usual: "1 demi-botte persil" is half a bunch, like "½ botte persil".
  const half = HALF.exec(input)
  if (half) {
    const count = half[1] === undefined ? 1 : Number(half[1])
    return parseQuickAdd(`${count / 2} ${input.slice(half[0].length)}`, ingredients)
  }

  const tokens = tokenize(input)
  let cursor = 0
  let quantity: number | null = null
  let unit: Unit | null = null
  let isVague = false
  let consumedQuantityOrUnit = false

  const vagueLength = readVagueQuantifier(tokens, cursor)
  if (vagueLength > 0) {
    isVague = true
    consumedQuantityOrUnit = true
    cursor += vagueLength
  } else {
    const read = readQuantity(tokens, cursor)
    if (read) {
      quantity = read.value
      cursor += read.length
      consumedQuantityOrUnit = true
      unit = read.unit
    }
  }

  // A unit only ever qualifies a quantity, so without one there is nothing to
  // read: "feuille de laurier" names an ingredient, it does not count leaves.
  if (consumedQuantityOrUnit && unit === null) {
    const found = readUnitAfterQuantity(tokens, cursor)
    if (found) {
      cursor += found.length
      consumedQuantityOrUnit = true
      // A vague quantifier leaves no number for a unit to qualify.
      if (!isVague) {
        unit = found.unit
      }
    }
  }

  if (consumedQuantityOrUnit) {
    cursor = skipArticles(tokens, cursor)
  }

  if (!consumedQuantityOrUnit) {
    const trailing = readTrailingQuantity(input, tokens)
    if (trailing) {
      const ingredient = resolveIngredient(trailing.name, ingredients)
      return {
        quantity: trailing.quantity,
        unit: trailing.unit ?? ingredient?.defaultUnit ?? Unit.Piece,
        name: trailing.name,
        ingredient,
        isVague: false,
      }
    }
  }

  const nameStart = tokens[cursor]?.start
  const name = nameStart === undefined ? '' : input.slice(nameStart).trim()

  // Digits with nothing after them are not an item; drop the quantity with them.
  if (name === '') {
    return { quantity: null, unit: null, name: '', ingredient: null, isVague }
  }

  const ingredient = resolveIngredient(name, ingredients)

  // An explicit unit always wins; the catalogue only suggests one (§14.3).
  if (quantity !== null && unit === null) {
    unit = ingredient?.defaultUnit ?? Unit.Piece
  }

  return { quantity, unit, name, ingredient, isVague }
}

import { describe, expect, it } from 'vitest'
import type { RecipeLineInput } from '../../application/services/recipe-service'
import { Aisle } from '../../domain/model/aisle'
import type { Ingredient } from '../../domain/model/ingredient'
import { ALL_UNITS, Unit } from '../../domain/model/unit'
import { parseQuickAdd } from '../../domain/services/parse-quick-add'
import { normalizeQuantity } from '../../domain/units/normalize'
import { parseIngredientText, renderIngredientLine, renderIngredientText } from './ingredient-text'
import { formatNumber, formatQuantity } from './quantity'

const ingredient = (id: string, name: string, defaultUnit = Unit.Piece): Ingredient => ({
  id,
  name,
  aliases: [],
  aisle: Aisle.Other,
  defaultUnit,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
})

const oil = ingredient('i-oil', 'huile', Unit.Tablespoon)
const tomatoes = ingredient('i-tomato', 'tomates', Unit.Kilogram)
const flour = ingredient('i-flour', 'farine', Unit.Gram)
const parsley = ingredient('i-parsley', 'persil')
const catalogue = [oil, tomatoes, flour, parsley]
const byId = new Map(catalogue.map((item) => [item.id, item]))

const stored: readonly RecipeLineInput[] = [
  { ingredientId: 'i-oil', quantity: 1.5, unit: Unit.Tablespoon, isOptional: false },
  // A count where the catalogue's default unit is a weight: rendered "3 tomates",
  // read back on its own it would be 3 kg.
  { ingredientId: 'i-tomato', quantity: 3, unit: Unit.Piece, isOptional: false },
  { ingredientId: 'i-flour', quantity: 1 / 3, unit: Unit.Kilogram, isOptional: false },
  { ingredientId: 'i-parsley', quantity: null, unit: null, isOptional: true, note: 'plat' },
]

describe('the text a quantity is rendered as reads back as the same quantity', () => {
  it.each(ALL_UNITS.flatMap((unit) => [0.5, 1, 1.5, 2, 1500].map((value) => [unit, value])))(
    '%s × %d',
    (unit, value) => {
      const rendered = `${formatQuantity({ value: value as number, unit: unit as Unit })} huile`
      const parsed = parseQuickAdd(rendered, [oil])
      const expected = normalizeQuantity({ value: value as number, unit: unit as Unit })

      expect(parsed.name).toBe('huile')
      expect(parsed.quantity).toBe(expected.value)
      // A bare count has no unit word, so the catalogue's default stands in.
      expect(parsed.unit).toBe(expected.unit === Unit.Piece ? oil.defaultUnit : expected.unit)
    },
  )

  it('reads back a large unitless count written with a narrow no-break space', () => {
    expect(parseQuickAdd(`${formatNumber(2500)} grains`).quantity).toBe(2500)
  })
})

describe('renderIngredientLine', () => {
  it('keeps the quantity of a line that has no unit', () => {
    const line: RecipeLineInput = {
      ingredientId: 'i-parsley',
      quantity: 2,
      unit: null,
      isOptional: false,
    }
    expect(renderIngredientLine(line, byId)).toBe('2 persil')
  })

  it('shows a not-yet-created ingredient by the name it was typed with', () => {
    const line: RecipeLineInput = { name: 'yuzu', quantity: null, unit: null, isOptional: false }
    expect(renderIngredientLine(line, byId)).toBe('yuzu')
  })
})

describe('parseIngredientText', () => {
  it('gives back the stored lines untouched when the text did not change', () => {
    const text = renderIngredientText(stored, byId)
    expect(parseIngredientText(text, catalogue, stored)).toBe(stored)
  })

  it('keeps every untouched line exactly, and re-reads only the edited one', () => {
    const text = renderIngredientText(stored, byId).replace('3 tomates', '4 tomates')
    const lines = parseIngredientText(text, catalogue, stored)

    expect(lines).toEqual([
      stored[0],
      // Edited: read back from the text, with the catalogue's unit.
      { ingredientId: 'i-tomato', quantity: 4, unit: Unit.Kilogram, isOptional: false },
      stored[2],
      stored[3],
    ])
  })

  it('carries the optional flag and the note over to an edited line', () => {
    const text = renderIngredientText(stored, byId).replace(/^persil$/m, '1 bouquet de persil')
    const lines = parseIngredientText(text, catalogue, stored)

    expect(lines[3]).toEqual({
      ingredientId: 'i-parsley',
      quantity: 1,
      unit: Unit.Bunch,
      isOptional: true,
      note: 'plat',
    })
  })

  it('keeps an unknown ingredient by name instead of dropping it', () => {
    const lines = parseIngredientText('200 g de yuzu\ntomates', catalogue, [])

    expect(lines).toEqual([
      { name: 'yuzu', quantity: 200, unit: Unit.Gram, isOptional: false },
      { ingredientId: 'i-tomato', quantity: null, unit: null, isOptional: false },
    ])
  })

  it('round-trips the lines of the detailed view, unknown ones included', () => {
    const edited: readonly RecipeLineInput[] = [
      ...stored,
      { name: 'yuzu', quantity: 2, unit: Unit.Piece, isOptional: true },
    ]
    const text = renderIngredientText(edited, byId)
    expect(parseIngredientText(text, catalogue, edited)).toBe(edited)

    const appended = parseIngredientText(`${text}\nsel`, catalogue, edited)
    expect(appended.slice(0, edited.length)).toEqual(edited)
    expect(appended[edited.length]).toEqual({
      name: 'sel',
      quantity: null,
      unit: null,
      isOptional: false,
    })
  })
})

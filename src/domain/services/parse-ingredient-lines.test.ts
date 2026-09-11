import { describe, expect, it } from 'vitest'
import type { Ingredient } from '../model/ingredient'
import { parseIngredientLines } from './parse-ingredient-lines'
import { Aisle } from '../model/aisle'
import { Unit } from '../model/unit'

const flour: Ingredient = {
  id: 'i-flour',
  name: 'farine',
  aliases: [],
  aisle: Aisle.SavoryGrocery,
  defaultUnit: Unit.Gram,
  isPantryStaple: true,
  isAisleInferred: false,
  updatedAt: 0,
}

describe('parseIngredientLines', () => {
  it('returns one result per line', () => {
    const lines = parseIngredientLines('2 kg pommes de terre\n200 g farine\nsel')
    expect(lines.map((line) => line.name)).toEqual(['pommes de terre', 'farine', 'sel'])
    expect(lines.map((line) => line.quantity)).toEqual([2, 200, null])
    expect(lines.map((line) => line.index)).toEqual([0, 1, 2])
  })

  it('skips blank lines, including a trailing newline', () => {
    const lines = parseIngredientLines('\n\ntomates\n   \n\nbasilic\n')
    expect(lines.map((line) => line.name)).toEqual(['tomates', 'basilic'])
  })

  it('strips leading bullets', () => {
    const lines = parseIngredientLines('- tomates\n* basilic\n• 2 gousses d’ail\n— persil')
    expect(lines.map((line) => line.name)).toEqual(['tomates', 'basilic', 'ail', 'persil'])
    expect(lines.map((line) => line.source)).toEqual([
      'tomates',
      'basilic',
      '2 gousses d’ail',
      'persil',
    ])
  })

  it('mixes quantified and unquantified lines without complaining', () => {
    const lines = parseIngredientLines('400 g de tomates\nun peu de basilic\nsel')
    expect(lines.map((line) => [line.quantity, line.unit])).toEqual([
      [400, Unit.Gram],
      [null, null],
      [null, null],
    ])
    expect(lines[1]?.isVague).toBe(true)
  })

  it('resolves against the catalogue it is given', () => {
    const lines = parseIngredientLines('250 farine', [flour])
    expect(lines[0]?.ingredient?.id).toBe('i-flour')
    expect(lines[0]?.unit).toBe(Unit.Gram)
  })

  it('drops a line that carries no name', () => {
    expect(parseIngredientLines('tomates\n---\n12\nbasilic').map((line) => line.name)).toEqual([
      'tomates',
      'basilic',
    ])
  })

  it('returns nothing for an empty block', () => {
    expect(parseIngredientLines('')).toEqual([])
    expect(parseIngredientLines('   \n  ')).toEqual([])
  })

  it('handles Windows line endings', () => {
    expect(parseIngredientLines('tomates\r\nbasilic').map((line) => line.name)).toEqual([
      'tomates',
      'basilic',
    ])
  })
})

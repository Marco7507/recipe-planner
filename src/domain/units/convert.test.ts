import { describe, expect, it } from 'vitest'
import { addQuantities, areConvertible, baseUnitOf, familyOf, fromBaseValue, toBaseValue } from './convert'

describe('familyOf', () => {
  it('groups mass units together', () => {
    expect(familyOf('g')).toBe('mass')
    expect(familyOf('kg')).toBe('mass')
  })

  it('groups volume units together', () => {
    expect(familyOf('ml')).toBe('volume')
    expect(familyOf('l')).toBe('volume')
  })

  it('gives every count unit its own family', () => {
    expect(familyOf('tbsp')).toBe('count:tbsp')
    expect(familyOf('tsp')).toBe('count:tsp')
    expect(familyOf('tbsp')).not.toBe(familyOf('tsp'))
  })
})

describe('areConvertible', () => {
  it('allows conversion inside a family', () => {
    expect(areConvertible('g', 'kg')).toBe(true)
    expect(areConvertible('ml', 'l')).toBe(true)
  })

  it('refuses conversion across families', () => {
    expect(areConvertible('g', 'ml')).toBe(false)
    expect(areConvertible('tbsp', 'ml')).toBe(false)
    expect(areConvertible('piece', 'g')).toBe(false)
  })
})

describe('toBaseValue', () => {
  it.each([
    [{ value: 2, unit: 'kg' } as const, 2000],
    [{ value: 500, unit: 'g' } as const, 500],
    [{ value: 1.5, unit: 'l' } as const, 1500],
    [{ value: 25, unit: 'cl' } as const, 250],
    [{ value: 2, unit: 'dl' } as const, 200],
    [{ value: 3, unit: 'piece' } as const, 3],
  ])('converts %o to %i in base units', (quantity, expected) => {
    expect(toBaseValue(quantity)).toBe(expected)
  })
})

describe('fromBaseValue', () => {
  it('round-trips through toBaseValue', () => {
    expect(fromBaseValue(toBaseValue({ value: 1.2, unit: 'kg' }), 'kg')).toBeCloseTo(1.2)
    expect(fromBaseValue(toBaseValue({ value: 75, unit: 'cl' }), 'cl')).toBeCloseTo(75)
  })
})

describe('baseUnitOf', () => {
  it('returns the base unit of each family', () => {
    expect(baseUnitOf('mass')).toBe('g')
    expect(baseUnitOf('volume')).toBe('ml')
    expect(baseUnitOf('count:clove')).toBe('clove')
  })
})

describe('addQuantities', () => {
  it('sums inside a family, converting to the base unit', () => {
    expect(addQuantities([
      { value: 1, unit: 'kg' },
      { value: 500, unit: 'g' },
    ])).toEqual([{ value: 1500, unit: 'g' }])
  })

  it('keeps incompatible families separate', () => {
    expect(addQuantities([
      { value: 500, unit: 'g' },
      { value: 2, unit: 'tbsp' },
    ])).toEqual([
      { value: 500, unit: 'g' },
      { value: 2, unit: 'tbsp' },
    ])
  })

  it('never merges spoons into millilitres', () => {
    const result = addQuantities([
      { value: 100, unit: 'ml' },
      { value: 1, unit: 'tbsp' },
    ])
    expect(result).toHaveLength(2)
  })

  it('sums repeated count units of the same kind', () => {
    expect(addQuantities([
      { value: 2, unit: 'clove' },
      { value: 3, unit: 'clove' },
    ])).toEqual([{ value: 5, unit: 'clove' }])
  })

  it('returns nothing for an empty input', () => {
    expect(addQuantities([])).toEqual([])
  })

  it('is stable in the order families first appear', () => {
    expect(addQuantities([
      { value: 1, unit: 'tbsp' },
      { value: 200, unit: 'g' },
      { value: 1, unit: 'tbsp' },
    ])).toEqual([
      { value: 2, unit: 'tbsp' },
      { value: 200, unit: 'g' },
    ])
  })
})

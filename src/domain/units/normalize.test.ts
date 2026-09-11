import { describe, expect, it } from 'vitest'
import type { Quantity } from '../model/unit'
import { normalizeQuantities, normalizeQuantity } from './normalize'

describe('normalizeQuantity', () => {
  it.each([
    // The normalisation side of the §8 rendering table.
    [{ value: 1200, unit: 'g' }, { value: 1.2, unit: 'kg' }],
    [{ value: 900, unit: 'g' }, { value: 900, unit: 'g' }],
    [{ value: 1500, unit: 'ml' }, { value: 1.5, unit: 'l' }],
    [{ value: 250, unit: 'ml' }, { value: 25, unit: 'cl' }],
    [{ value: 3, unit: 'piece' }, { value: 3, unit: 'piece' }],
    [{ value: 1, unit: 'clove' }, { value: 1, unit: 'clove' }],
    [{ value: 0.5, unit: 'tsp' }, { value: 0.5, unit: 'tsp' }],
  ] satisfies readonly (readonly [Quantity, Quantity])[])(
    'normalises %o to %o',
    (input, expected) => {
      expect(normalizeQuantity(input)).toEqual(expected)
    },
  )

  it('switches to kilograms at exactly one kilogram', () => {
    expect(normalizeQuantity({ value: 999, unit: 'g' })).toEqual({ value: 999, unit: 'g' })
    expect(normalizeQuantity({ value: 1000, unit: 'g' })).toEqual({ value: 1, unit: 'kg' })
  })

  it('switches to litres at exactly one litre', () => {
    expect(normalizeQuantity({ value: 999, unit: 'ml' })).toEqual({ value: 99.9, unit: 'cl' })
    expect(normalizeQuantity({ value: 1000, unit: 'ml' })).toEqual({ value: 1, unit: 'l' })
  })

  it('keeps small volumes in millilitres', () => {
    expect(normalizeQuantity({ value: 50, unit: 'ml' })).toEqual({ value: 50, unit: 'ml' })
    expect(normalizeQuantity({ value: 100, unit: 'ml' })).toEqual({ value: 10, unit: 'cl' })
  })

  it('accepts an input that is already in a large unit', () => {
    expect(normalizeQuantity({ value: 0.25, unit: 'kg' })).toEqual({ value: 250, unit: 'g' })
    expect(normalizeQuantity({ value: 0.75, unit: 'l' })).toEqual({ value: 75, unit: 'cl' })
    expect(normalizeQuantity({ value: 3, unit: 'dl' })).toEqual({ value: 30, unit: 'cl' })
  })

  it('never converts a count unit into another family', () => {
    expect(normalizeQuantity({ value: 3000, unit: 'tbsp' })).toEqual({
      value: 3000,
      unit: 'tbsp',
    })
  })

  it('rounds away binary float noise', () => {
    expect(normalizeQuantity({ value: 0.1 + 0.2, unit: 'piece' })).toEqual({
      value: 0.3,
      unit: 'piece',
    })
    expect(normalizeQuantity({ value: 1 / 3, unit: 'kg' })).toEqual({ value: 333.33, unit: 'g' })
  })

  it('handles zero', () => {
    expect(normalizeQuantity({ value: 0, unit: 'g' })).toEqual({ value: 0, unit: 'g' })
    expect(normalizeQuantity({ value: 0, unit: 'ml' })).toEqual({ value: 0, unit: 'ml' })
  })
})

describe('normalizeQuantities', () => {
  it('normalises each entry independently, preserving order', () => {
    expect(
      normalizeQuantities([
        { value: 1200, unit: 'g' },
        { value: 2, unit: 'tbsp' },
      ]),
    ).toEqual([
      { value: 1.2, unit: 'kg' },
      { value: 2, unit: 'tbsp' },
    ])
  })
})

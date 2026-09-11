import { describe, expect, it } from 'vitest'
import { Unit, type Quantity } from '../model/unit'
import { normalizeQuantities, normalizeQuantity } from './normalize'

describe('normalizeQuantity', () => {
  it.each([
    // The normalisation side of the §8 rendering table.
    [
      { value: 1200, unit: Unit.Gram },
      { value: 1.2, unit: Unit.Kilogram },
    ],
    [
      { value: 900, unit: Unit.Gram },
      { value: 900, unit: Unit.Gram },
    ],
    [
      { value: 1500, unit: Unit.Millilitre },
      { value: 1.5, unit: Unit.Litre },
    ],
    [
      { value: 250, unit: Unit.Millilitre },
      { value: 25, unit: Unit.Centilitre },
    ],
    [
      { value: 3, unit: Unit.Piece },
      { value: 3, unit: Unit.Piece },
    ],
    [
      { value: 1, unit: Unit.Clove },
      { value: 1, unit: Unit.Clove },
    ],
    [
      { value: 0.5, unit: Unit.Teaspoon },
      { value: 0.5, unit: Unit.Teaspoon },
    ],
  ] satisfies readonly (readonly [Quantity, Quantity])[])(
    'normalises %o to %o',
    (input, expected) => {
      expect(normalizeQuantity(input)).toEqual(expected)
    },
  )

  it('switches to kilograms at exactly one kilogram', () => {
    expect(normalizeQuantity({ value: 999, unit: Unit.Gram })).toEqual({
      value: 999,
      unit: Unit.Gram,
    })
    expect(normalizeQuantity({ value: 1000, unit: Unit.Gram })).toEqual({
      value: 1,
      unit: Unit.Kilogram,
    })
  })

  it('switches to litres at exactly one litre', () => {
    expect(normalizeQuantity({ value: 999, unit: Unit.Millilitre })).toEqual({
      value: 99.9,
      unit: Unit.Centilitre,
    })
    expect(normalizeQuantity({ value: 1000, unit: Unit.Millilitre })).toEqual({
      value: 1,
      unit: Unit.Litre,
    })
  })

  it('keeps small volumes in millilitres', () => {
    expect(normalizeQuantity({ value: 50, unit: Unit.Millilitre })).toEqual({
      value: 50,
      unit: Unit.Millilitre,
    })
    expect(normalizeQuantity({ value: 100, unit: Unit.Millilitre })).toEqual({
      value: 10,
      unit: Unit.Centilitre,
    })
  })

  it('accepts an input that is already in a large unit', () => {
    expect(normalizeQuantity({ value: 0.25, unit: Unit.Kilogram })).toEqual({
      value: 250,
      unit: Unit.Gram,
    })
    expect(normalizeQuantity({ value: 0.75, unit: Unit.Litre })).toEqual({
      value: 75,
      unit: Unit.Centilitre,
    })
    expect(normalizeQuantity({ value: 3, unit: Unit.Decilitre })).toEqual({
      value: 30,
      unit: Unit.Centilitre,
    })
  })

  it('never converts a count unit into another family', () => {
    expect(normalizeQuantity({ value: 3000, unit: Unit.Tablespoon })).toEqual({
      value: 3000,
      unit: Unit.Tablespoon,
    })
  })

  it('rounds away binary float noise', () => {
    expect(normalizeQuantity({ value: 0.1 + 0.2, unit: Unit.Piece })).toEqual({
      value: 0.3,
      unit: Unit.Piece,
    })
    expect(normalizeQuantity({ value: 1 / 3, unit: Unit.Kilogram })).toEqual({
      value: 333.33,
      unit: Unit.Gram,
    })
  })

  it('handles zero', () => {
    expect(normalizeQuantity({ value: 0, unit: Unit.Gram })).toEqual({ value: 0, unit: Unit.Gram })
    expect(normalizeQuantity({ value: 0, unit: Unit.Millilitre })).toEqual({
      value: 0,
      unit: Unit.Millilitre,
    })
  })
})

describe('normalizeQuantities', () => {
  it('normalises each entry independently, preserving order', () => {
    expect(
      normalizeQuantities([
        { value: 1200, unit: Unit.Gram },
        { value: 2, unit: Unit.Tablespoon },
      ]),
    ).toEqual([
      { value: 1.2, unit: Unit.Kilogram },
      { value: 2, unit: Unit.Tablespoon },
    ])
  })
})

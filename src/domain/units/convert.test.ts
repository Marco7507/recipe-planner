import { describe, expect, it } from 'vitest'
import { Unit, UnitFamilyKind } from '../model/unit'
import {
  addQuantities,
  areConvertible,
  baseUnitOf,
  familyOf,
  fromBaseValue,
  quantitiesAddedSince,
  toBaseValue,
} from './convert'

describe('familyOf', () => {
  it('groups mass units together', () => {
    expect(familyOf(Unit.Gram)).toBe(UnitFamilyKind.Mass)
    expect(familyOf(Unit.Kilogram)).toBe(UnitFamilyKind.Mass)
  })

  it('groups volume units together', () => {
    expect(familyOf(Unit.Millilitre)).toBe(UnitFamilyKind.Volume)
    expect(familyOf(Unit.Litre)).toBe(UnitFamilyKind.Volume)
  })

  it('gives every count unit its own family', () => {
    expect(familyOf(Unit.Tablespoon)).toBe(Unit.Tablespoon)
    expect(familyOf(Unit.Teaspoon)).toBe(Unit.Teaspoon)
    expect(familyOf(Unit.Tablespoon)).not.toBe(familyOf(Unit.Teaspoon))
  })
})

describe('areConvertible', () => {
  it('allows conversion inside a family', () => {
    expect(areConvertible(Unit.Gram, Unit.Kilogram)).toBe(true)
    expect(areConvertible(Unit.Millilitre, Unit.Litre)).toBe(true)
  })

  it('refuses conversion across families', () => {
    expect(areConvertible(Unit.Gram, Unit.Millilitre)).toBe(false)
    expect(areConvertible(Unit.Tablespoon, Unit.Millilitre)).toBe(false)
    expect(areConvertible(Unit.Piece, Unit.Gram)).toBe(false)
  })
})

describe('toBaseValue', () => {
  it.each([
    [{ value: 2, unit: Unit.Kilogram } as const, 2000],
    [{ value: 500, unit: Unit.Gram } as const, 500],
    [{ value: 1.5, unit: Unit.Litre } as const, 1500],
    [{ value: 25, unit: Unit.Centilitre } as const, 250],
    [{ value: 2, unit: Unit.Decilitre } as const, 200],
    [{ value: 3, unit: Unit.Piece } as const, 3],
  ])('converts %o to %i in base units', (quantity, expected) => {
    expect(toBaseValue(quantity)).toBe(expected)
  })
})

describe('fromBaseValue', () => {
  it('round-trips through toBaseValue', () => {
    expect(
      fromBaseValue(toBaseValue({ value: 1.2, unit: Unit.Kilogram }), Unit.Kilogram),
    ).toBeCloseTo(1.2)
    expect(
      fromBaseValue(toBaseValue({ value: 75, unit: Unit.Centilitre }), Unit.Centilitre),
    ).toBeCloseTo(75)
  })
})

describe('baseUnitOf', () => {
  it('returns the base unit of each family', () => {
    expect(baseUnitOf(UnitFamilyKind.Mass)).toBe(Unit.Gram)
    expect(baseUnitOf(UnitFamilyKind.Volume)).toBe(Unit.Millilitre)
    expect(baseUnitOf(Unit.Clove)).toBe(Unit.Clove)
  })
})

describe('addQuantities', () => {
  it('sums inside a family, converting to the base unit', () => {
    expect(
      addQuantities([
        { value: 1, unit: Unit.Kilogram },
        { value: 500, unit: Unit.Gram },
      ]),
    ).toEqual([{ value: 1500, unit: Unit.Gram }])
  })

  it('keeps incompatible families separate', () => {
    expect(
      addQuantities([
        { value: 500, unit: Unit.Gram },
        { value: 2, unit: Unit.Tablespoon },
      ]),
    ).toEqual([
      { value: 500, unit: Unit.Gram },
      { value: 2, unit: Unit.Tablespoon },
    ])
  })

  it('never merges spoons into millilitres', () => {
    const result = addQuantities([
      { value: 100, unit: Unit.Millilitre },
      { value: 1, unit: Unit.Tablespoon },
    ])
    expect(result).toHaveLength(2)
  })

  it('sums repeated count units of the same kind', () => {
    expect(
      addQuantities([
        { value: 2, unit: Unit.Clove },
        { value: 3, unit: Unit.Clove },
      ]),
    ).toEqual([{ value: 5, unit: Unit.Clove }])
  })

  it('returns nothing for an empty input', () => {
    expect(addQuantities([])).toEqual([])
  })

  it('is stable in the order families first appear', () => {
    expect(
      addQuantities([
        { value: 1, unit: Unit.Tablespoon },
        { value: 200, unit: Unit.Gram },
        { value: 1, unit: Unit.Tablespoon },
      ]),
    ).toEqual([
      { value: 2, unit: Unit.Tablespoon },
      { value: 200, unit: Unit.Gram },
    ])
  })
})

describe('quantitiesAddedSince', () => {
  it('reports what grew since the baseline was taken', () => {
    expect(
      quantitiesAddedSince([{ value: 400, unit: Unit.Gram }], [{ value: 600, unit: Unit.Gram }]),
    ).toEqual([{ value: 200, unit: Unit.Gram }])
  })

  it('reports nothing when nothing grew', () => {
    expect(
      quantitiesAddedSince([{ value: 400, unit: Unit.Gram }], [{ value: 400, unit: Unit.Gram }]),
    ).toEqual([])
  })

  it('never asks you to put something back', () => {
    expect(
      quantitiesAddedSince([{ value: 400, unit: Unit.Gram }], [{ value: 100, unit: Unit.Gram }]),
    ).toEqual([])
  })

  it('treats a family that was not there before as entirely new', () => {
    expect(
      quantitiesAddedSince(
        [{ value: 400, unit: Unit.Gram }],
        [
          { value: 400, unit: Unit.Gram },
          { value: 2, unit: Unit.Tablespoon },
        ],
      ),
    ).toEqual([{ value: 2, unit: Unit.Tablespoon }])
  })

  it('compares family by family, in base units', () => {
    expect(
      quantitiesAddedSince([{ value: 1, unit: Unit.Kilogram }], [{ value: 1200, unit: Unit.Gram }]),
    ).toEqual([{ value: 200, unit: Unit.Gram }])
  })
})

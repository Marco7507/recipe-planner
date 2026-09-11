import {
  isCountUnit,
  isMassUnit,
  isVolumeUnit,
  MASS_IN_GRAMS,
  Unit,
  UnitFamilyKind,
  VOLUME_IN_MILLILITRES,
  type Quantity,
  type UnitFamily,
} from '../model/unit'

/**
 * The family a unit belongs to. Mass and volume have one each; every count unit
 * stands for its own family, which is what makes it non-convertible.
 */
export function familyOf(unit: Unit): UnitFamily {
  if (isMassUnit(unit)) {
    return UnitFamilyKind.Mass
  }

  if (isVolumeUnit(unit)) {
    return UnitFamilyKind.Volume
  }

  return unit
}

export function baseUnitOf(family: UnitFamily): Unit {
  if (family === UnitFamilyKind.Mass) {
    return Unit.Gram
  }

  if (family === UnitFamilyKind.Volume) {
    return Unit.Millilitre
  }

  return family
}

export function areConvertible(a: Unit, b: Unit): boolean {
  return familyOf(a) === familyOf(b)
}

/** Value expressed in the family's base unit (grams, millilitres, or itself). */
export function toBaseValue(quantity: Quantity): number {
  const { value, unit } = quantity
  if (isMassUnit(unit)) {
    return value * MASS_IN_GRAMS[unit]
  }
  if (isVolumeUnit(unit)) {
    return value * VOLUME_IN_MILLILITRES[unit]
  }

  return value
}

export function fromBaseValue(value: number, unit: Unit): number {
  if (isMassUnit(unit)) {
    return value / MASS_IN_GRAMS[unit]
  }
  if (isVolumeUnit(unit)) {
    return value / VOLUME_IN_MILLILITRES[unit]
  }

  return value
}

/**
 * Sums quantities family by family, returning one quantity per family in its
 * base unit. Mixed families are never merged — `500 g` plus `2 tbsp` of the
 * same ingredient yields two entries, which the shopping list shows side by
 * side. Order of the result follows first appearance, so output is stable.
 */
export function addQuantities(quantities: readonly Quantity[]): readonly Quantity[] {
  const totals = new Map<UnitFamily, number>()

  for (const quantity of quantities) {
    const family = familyOf(quantity.unit)
    totals.set(family, (totals.get(family) ?? 0) + toBaseValue(quantity))
  }

  return [...totals].map(([family, value]) => ({ value, unit: baseUnitOf(family) }))
}

/** Exposed for exhaustiveness checks in tests and callers. */
export function assertKnownUnit(unit: Unit): void {
  if (!isMassUnit(unit) && !isVolumeUnit(unit) && !isCountUnit(unit)) {
    throw new Error(`Unknown unit: ${String(unit)}`)
  }
}

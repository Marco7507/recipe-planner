import {
  MASS_IN_GRAMS,
  VOLUME_IN_MILLILITRES,
  isCountUnit,
  isMassUnit,
  isVolumeUnit,
  type Quantity,
  type Unit,
  type UnitFamily,
} from '../model/unit'

/** The family a unit belongs to. Count units each form their own. */
export function familyOf(unit: Unit): UnitFamily {
  if (isMassUnit(unit)) return 'mass'
  if (isVolumeUnit(unit)) return 'volume'
  return `count:${unit}`
}

export function baseUnitOf(family: UnitFamily): Unit {
  if (family === 'mass') return 'g'
  if (family === 'volume') return 'ml'
  return family.slice('count:'.length) as Unit
}

export function areConvertible(a: Unit, b: Unit): boolean {
  return familyOf(a) === familyOf(b)
}

/** Value expressed in the family's base unit (grams, millilitres, or itself). */
export function toBaseValue(quantity: Quantity): number {
  const { value, unit } = quantity
  if (isMassUnit(unit)) return value * MASS_IN_GRAMS[unit]
  if (isVolumeUnit(unit)) return value * VOLUME_IN_MILLILITRES[unit]
  return value
}

export function fromBaseValue(value: number, unit: Unit): number {
  if (isMassUnit(unit)) return value / MASS_IN_GRAMS[unit]
  if (isVolumeUnit(unit)) return value / VOLUME_IN_MILLILITRES[unit]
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

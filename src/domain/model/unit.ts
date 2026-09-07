/**
 * Units of measure. See SPEC.md §5.1.
 *
 * Mass and volume convert within their family. Every CountUnit is its own
 * non-convertible family: converting tbsp to ml or piece to g depends on the
 * ingredient's density and silently produces wrong shopping lists.
 */

export type MassUnit = 'g' | 'kg'

export type VolumeUnit = 'ml' | 'cl' | 'dl' | 'l'

export type CountUnit =
  | 'piece'
  | 'tbsp'
  | 'tsp'
  | 'pinch'
  | 'clove'
  | 'bunch'
  | 'slice'
  | 'can'
  | 'packet'
  | 'sprig'
  | 'leaf'
  | 'head'

export type Unit = MassUnit | VolumeUnit | CountUnit

export interface Quantity {
  readonly value: number
  readonly unit: Unit
}

/** A count unit forms a family of its own, hence the templated variant. */
export type UnitFamily = 'mass' | 'volume' | `count:${CountUnit}`

export const MASS_IN_GRAMS: Record<MassUnit, number> = { g: 1, kg: 1000 }

export const VOLUME_IN_MILLILITRES: Record<VolumeUnit, number> = {
  ml: 1,
  cl: 10,
  dl: 100,
  l: 1000,
}

export const COUNT_UNITS: readonly CountUnit[] = [
  'piece',
  'tbsp',
  'tsp',
  'pinch',
  'clove',
  'bunch',
  'slice',
  'can',
  'packet',
  'sprig',
  'leaf',
  'head',
]

export function isMassUnit(unit: Unit): unit is MassUnit {
  return unit in MASS_IN_GRAMS
}

export function isVolumeUnit(unit: Unit): unit is VolumeUnit {
  return unit in VOLUME_IN_MILLILITRES
}

export function isCountUnit(unit: Unit): unit is CountUnit {
  return !isMassUnit(unit) && !isVolumeUnit(unit)
}

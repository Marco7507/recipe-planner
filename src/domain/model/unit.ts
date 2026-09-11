/**
 * Units of measure. See SPEC.md §5.1.
 *
 * Mass and volume convert within their family. Every count unit is its own
 * non-convertible family: converting tbsp to ml or piece to g depends on the
 * ingredient's density and silently produces wrong shopping lists.
 */

export enum Unit {
  Gram = 'g',
  Kilogram = 'kg',
  Millilitre = 'ml',
  Centilitre = 'cl',
  Decilitre = 'dl',
  Litre = 'l',
  Piece = 'piece',
  Tablespoon = 'tbsp',
  Teaspoon = 'tsp',
  Pinch = 'pinch',
  Clove = 'clove',
  Bunch = 'bunch',
  Slice = 'slice',
  Can = 'can',
  Packet = 'packet',
  Sprig = 'sprig',
  Leaf = 'leaf',
  Head = 'head',
}

/**
 * The three groups are types over the enum's own members, so a function that
 * only makes sense for a mass still refuses a teaspoon at compile time.
 */
export type MassUnit = Unit.Gram | Unit.Kilogram

export type VolumeUnit = Unit.Millilitre | Unit.Centilitre | Unit.Decilitre | Unit.Litre

export type CountUnit = Exclude<Unit, MassUnit | VolumeUnit>

export interface Quantity {
  readonly value: number
  readonly unit: Unit
}

/** The two convertible families. A count unit is a family of its own. */
export enum UnitFamilyKind {
  Mass = 'mass',
  Volume = 'volume',
}

/**
 * A family is either mass, volume, or one particular count unit. The count
 * units stand for themselves, which is exactly what "non-convertible" means —
 * and none of their values collide with `mass` or `volume`.
 */
export type UnitFamily = UnitFamilyKind | CountUnit

export const MASS_IN_GRAMS: Record<MassUnit, number> = {
  [Unit.Gram]: 1,
  [Unit.Kilogram]: 1000,
}

export const VOLUME_IN_MILLILITRES: Record<VolumeUnit, number> = {
  [Unit.Millilitre]: 1,
  [Unit.Centilitre]: 10,
  [Unit.Decilitre]: 100,
  [Unit.Litre]: 1000,
}

export const MASS_UNITS: readonly MassUnit[] = [Unit.Gram, Unit.Kilogram]

export const VOLUME_UNITS: readonly VolumeUnit[] = [
  Unit.Millilitre,
  Unit.Centilitre,
  Unit.Decilitre,
  Unit.Litre,
]

export const COUNT_UNITS: readonly CountUnit[] = [
  Unit.Piece,
  Unit.Tablespoon,
  Unit.Teaspoon,
  Unit.Pinch,
  Unit.Clove,
  Unit.Bunch,
  Unit.Slice,
  Unit.Can,
  Unit.Packet,
  Unit.Sprig,
  Unit.Leaf,
  Unit.Head,
]

export const ALL_UNITS: readonly Unit[] = [...MASS_UNITS, ...VOLUME_UNITS, ...COUNT_UNITS]

export function isMassUnit(unit: Unit): unit is MassUnit {
  return unit in MASS_IN_GRAMS
}

export function isVolumeUnit(unit: Unit): unit is VolumeUnit {
  return unit in VOLUME_IN_MILLILITRES
}

export function isCountUnit(unit: Unit): unit is CountUnit {
  return !isMassUnit(unit) && !isVolumeUnit(unit)
}

/** Narrows a string read from storage or from the seed files. */
export function isUnit(value: string): value is Unit {
  return (Object.values(Unit) as string[]).includes(value)
}

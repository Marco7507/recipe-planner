import { isMassUnit, isVolumeUnit, Unit, type Quantity } from '../model/unit'
import { fromBaseValue, toBaseValue } from './convert'

/**
 * Picks the unit a human would read the quantity in. Locale-free on purpose:
 * `1200 g` becomes `{ value: 1.2, unit: 'kg' }` here, and `ui/format/quantity.ts`
 * turns that into `"1,2 kg"`. See SPEC.md §8.
 *
 * Count units are left alone — there is no larger or smaller clove.
 */

/** Decimals kept, enough for cooking and enough to hide binary float noise. */
const PRECISION = 2

function round(value: number): number {
  const factor = 10 ** PRECISION
  return Math.round(value * factor) / factor
}

function massUnitFor(grams: number): Unit.Gram | Unit.Kilogram {
  return Math.abs(grams) >= 1000 ? Unit.Kilogram : Unit.Gram
}

/**
 * Millilitres up to 10 cl stay millilitres — that is how small amounts are
 * written. Between 10 cl and 1 L centilitres read best (`25 cl`), and a litre or
 * more becomes litres. Decilitres are never chosen: French recipes rarely use
 * them, and offering two candidates in the same range would make the output
 * depend on tie-breaking rather than on the value.
 */
function volumeUnitFor(millilitres: number): Unit.Millilitre | Unit.Centilitre | Unit.Litre {
  const magnitude = Math.abs(millilitres)
  if (magnitude >= 1000) {
    return Unit.Litre
  }
  if (magnitude >= 100) {
    return Unit.Centilitre
  }

  return Unit.Millilitre
}

export function normalizeQuantity(quantity: Quantity): Quantity {
  const { unit } = quantity

  if (isMassUnit(unit)) {
    const grams = toBaseValue(quantity)
    const target = massUnitFor(grams)
    return { value: round(fromBaseValue(grams, target)), unit: target }
  }

  if (isVolumeUnit(unit)) {
    const millilitres = toBaseValue(quantity)
    const target = volumeUnitFor(millilitres)
    return { value: round(fromBaseValue(millilitres, target)), unit: target }
  }

  return { value: round(quantity.value), unit }
}

export function normalizeQuantities(quantities: readonly Quantity[]): readonly Quantity[] {
  return quantities.map(normalizeQuantity)
}

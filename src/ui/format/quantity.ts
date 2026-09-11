import type { Quantity } from '../../domain/model/unit'
import { isCountUnit } from '../../domain/model/unit'
import { normalizeQuantity } from '../../domain/units/normalize'
import { formatUnit } from './unit-label'

/**
 * Renders a quantity the way a French kitchen writes it. See SPEC.md §8: the
 * domain normalises (`1200 g` → `{ 1.2, 'kg' }`), this renders (`"1,2 kg"`).
 */

const NUMBER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

const FRACTIONS: readonly (readonly [number, string])[] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
]

/**
 * Counts read better as fractions — "½ c. à c." — while weights and volumes
 * read better as decimals: nobody writes "½ kg de farine" on a shopping list.
 */
function formatCount(value: number): string {
  const whole = Math.floor(value)
  const rest = Math.round((value - whole) * 100) / 100
  const glyph = FRACTIONS.find(([fraction]) => fraction === rest)?.[1]
  if (!glyph) {
    return NUMBER.format(value)
  }

  return whole === 0 ? glyph : `${NUMBER.format(whole)} ${glyph}`
}

export function formatNumber(value: number): string {
  return NUMBER.format(value)
}

export function formatQuantity(quantity: Quantity): string {
  const normalized = normalizeQuantity(quantity)
  const amount = isCountUnit(normalized.unit)
    ? formatCount(normalized.value)
    : NUMBER.format(normalized.value)
  const unit = formatUnit(normalized.unit, normalized.value)
  return unit === '' ? amount : `${amount} ${unit}`
}

/** The quantities of one shopping list line, side by side across families. */
export function formatQuantities(quantities: readonly Quantity[]): string {
  return quantities.map(formatQuantity).join(' + ')
}

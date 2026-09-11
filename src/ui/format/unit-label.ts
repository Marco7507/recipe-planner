import type { Unit } from '../../domain/model/unit'

/** French unit names. See the rendering table of SPEC.md §8. */

interface UnitLabel {
  readonly one: string
  readonly many: string
}

const LABELS: Record<Unit, UnitLabel> = {
  g: { one: 'g', many: 'g' },
  kg: { one: 'kg', many: 'kg' },
  ml: { one: 'ml', many: 'ml' },
  cl: { one: 'cl', many: 'cl' },
  dl: { one: 'dl', many: 'dl' },
  l: { one: 'L', many: 'L' },
  // A bare count reads better without a noun: "3 œufs", not "3 pièces d'œufs".
  piece: { one: '', many: '' },
  tbsp: { one: 'c. à s.', many: 'c. à s.' },
  tsp: { one: 'c. à c.', many: 'c. à c.' },
  pinch: { one: 'pincée', many: 'pincées' },
  clove: { one: 'gousse', many: 'gousses' },
  bunch: { one: 'botte', many: 'bottes' },
  slice: { one: 'tranche', many: 'tranches' },
  can: { one: 'boîte', many: 'boîtes' },
  packet: { one: 'paquet', many: 'paquets' },
  sprig: { one: 'brin', many: 'brins' },
  leaf: { one: 'feuille', many: 'feuilles' },
  head: { one: 'tête', many: 'têtes' },
}

/** French pluralises from two: "1,5 gousse", "2 gousses". */
export function formatUnit(unit: Unit, value = 1): string {
  const label = LABELS[unit]
  return value >= 2 ? label.many : label.one
}

/** The name used on its own, in a picker for instance. */
export function unitName(unit: Unit): string {
  return LABELS[unit].many === '' ? 'unité' : LABELS[unit].many
}

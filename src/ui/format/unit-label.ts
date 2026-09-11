import { Unit } from '../../domain/model/unit'

/** French unit names. See the rendering table of SPEC.md §8. */

interface UnitLabel {
  readonly one: string
  readonly many: string
}

const LABELS: Record<Unit, UnitLabel> = {
  [Unit.Gram]: { one: 'g', many: 'g' },
  [Unit.Kilogram]: { one: 'kg', many: 'kg' },
  [Unit.Millilitre]: { one: 'ml', many: 'ml' },
  [Unit.Centilitre]: { one: 'cl', many: 'cl' },
  [Unit.Decilitre]: { one: 'dl', many: 'dl' },
  [Unit.Litre]: { one: 'L', many: 'L' },
  // A bare count reads better without a noun: "3 œufs", not "3 pièces d'œufs".
  [Unit.Piece]: { one: '', many: '' },
  [Unit.Tablespoon]: { one: 'c. à s.', many: 'c. à s.' },
  [Unit.Teaspoon]: { one: 'c. à c.', many: 'c. à c.' },
  [Unit.Pinch]: { one: 'pincée', many: 'pincées' },
  [Unit.Clove]: { one: 'gousse', many: 'gousses' },
  [Unit.Bunch]: { one: 'botte', many: 'bottes' },
  [Unit.Slice]: { one: 'tranche', many: 'tranches' },
  [Unit.Can]: { one: 'boîte', many: 'boîtes' },
  [Unit.Packet]: { one: 'paquet', many: 'paquets' },
  [Unit.Sprig]: { one: 'brin', many: 'brins' },
  [Unit.Leaf]: { one: 'feuille', many: 'feuilles' },
  [Unit.Head]: { one: 'tête', many: 'têtes' },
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

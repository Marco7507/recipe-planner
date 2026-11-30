/** Built-in aisle identifiers, also used by seed data and inference (SPEC.md §5.3). */
export enum Aisle {
  Produce = 'produce',
  Butcher = 'butcher',
  Fishmonger = 'fishmonger',
  Dairy = 'dairy',
  Bakery = 'bakery',
  SavoryGrocery = 'savory-grocery',
  SweetGrocery = 'sweet-grocery',
  CannedGoods = 'canned-goods',
  Frozen = 'frozen',
  Drinks = 'drinks',
  CondimentsSpices = 'condiments-spices',
  Household = 'household',
  Other = 'other',
}

/** Default order, overridable per user to match their own store. */
export const DEFAULT_AISLE_ORDER: readonly Aisle[] = [
  Aisle.Produce,
  Aisle.Butcher,
  Aisle.Fishmonger,
  Aisle.Dairy,
  Aisle.Bakery,
  Aisle.SavoryGrocery,
  Aisle.SweetGrocery,
  Aisle.CannedGoods,
  Aisle.Frozen,
  Aisle.Drinks,
  Aisle.CondimentsSpices,
  Aisle.Household,
  Aisle.Other,
]

/** Custom ids never collide with the built-in ids or change when renamed. */
export type AisleId = Aisle | `custom-${string}`

export const MAX_AISLE_NAME_LENGTH = 60

/** Inference can still suggest a built-in aisle the user has removed. */
export function availableAisle(
  aisle: AisleId,
  order: readonly AisleId[] = DEFAULT_AISLE_ORDER,
): AisleId {
  return order.includes(aisle) ? aisle : Aisle.Other
}

/** Narrows an identifier from the seed files to a built-in aisle. */
export function isAisle(value: string): value is Aisle {
  return (Object.values(Aisle) as string[]).includes(value)
}

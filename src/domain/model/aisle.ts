/**
 * Store aisles, in the default walking order of SPEC.md §5.3.
 *
 * An enum rather than a union of string literals: the values are a closed
 * vocabulary the whole app names explicitly, and `Aisle.Produce` says what it
 * means at every call site. The values are the strings that go to IndexedDB, so
 * the stored shape is unchanged.
 */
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

/** Narrows a string read from storage or from the seed files. */
export function isAisle(value: string): value is Aisle {
  return (Object.values(Aisle) as string[]).includes(value)
}

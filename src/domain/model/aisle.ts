/** Store aisles, in the default walking order of SPEC.md §5.3. */

export type Aisle =
  | 'produce'
  | 'butcher'
  | 'fishmonger'
  | 'dairy'
  | 'bakery'
  | 'savory-grocery'
  | 'sweet-grocery'
  | 'canned-goods'
  | 'frozen'
  | 'drinks'
  | 'condiments-spices'
  | 'household'
  | 'other'

/** Default order, overridable per user to match their own store. */
export const DEFAULT_AISLE_ORDER: readonly Aisle[] = [
  'produce',
  'butcher',
  'fishmonger',
  'dairy',
  'bakery',
  'savory-grocery',
  'sweet-grocery',
  'canned-goods',
  'frozen',
  'drinks',
  'condiments-spices',
  'household',
  'other',
]

export function isAisle(value: string): value is Aisle {
  return (DEFAULT_AISLE_ORDER as readonly string[]).includes(value)
}

import type { Aisle } from '../../domain/model/aisle'

/** Aisle names as they are written on the signs. */
const LABELS: Record<Aisle, string> = {
  produce: 'Fruits & légumes',
  butcher: 'Boucherie',
  fishmonger: 'Poissonnerie',
  dairy: 'Crèmerie',
  bakery: 'Boulangerie',
  'savory-grocery': 'Épicerie salée',
  'sweet-grocery': 'Épicerie sucrée',
  'canned-goods': 'Conserves',
  frozen: 'Surgelés',
  drinks: 'Boissons',
  'condiments-spices': 'Condiments & épices',
  household: 'Maison',
  other: 'Autres',
}

export function formatAisle(aisle: Aisle): string {
  return LABELS[aisle]
}

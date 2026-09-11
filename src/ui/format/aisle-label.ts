import { Aisle } from '../../domain/model/aisle'

/** Aisle names as they are written on the signs. */
const LABELS: Record<Aisle, string> = {
  [Aisle.Produce]: 'Fruits & légumes',
  [Aisle.Butcher]: 'Boucherie',
  [Aisle.Fishmonger]: 'Poissonnerie',
  [Aisle.Dairy]: 'Crèmerie',
  [Aisle.Bakery]: 'Boulangerie',
  [Aisle.SavoryGrocery]: 'Épicerie salée',
  [Aisle.SweetGrocery]: 'Épicerie sucrée',
  [Aisle.CannedGoods]: 'Conserves',
  [Aisle.Frozen]: 'Surgelés',
  [Aisle.Drinks]: 'Boissons',
  [Aisle.CondimentsSpices]: 'Condiments & épices',
  [Aisle.Household]: 'Maison',
  [Aisle.Other]: 'Autres',
}

export function formatAisle(aisle: Aisle): string {
  return LABELS[aisle]
}

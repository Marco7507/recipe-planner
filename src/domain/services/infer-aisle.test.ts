import { describe, expect, it } from 'vitest'
import { Aisle } from '../model/aisle'
import { inferAisle } from './infer-aisle'

describe('inferAisle', () => {
  it.each([
    ['tomates', Aisle.Produce],
    ['pommes de terre', Aisle.Produce],
    ['poulet rôti', Aisle.Butcher],
    ['lardons fumés', Aisle.Butcher],
    ['filet de saumon', Aisle.Fishmonger],
    ['crevettes roses', Aisle.Fishmonger],
    ['lait entier', Aisle.Dairy],
    ['crème fraîche', Aisle.Dairy],
    ['beurre doux', Aisle.Dairy],
    ['yaourt nature', Aisle.Dairy],
    ['fromage râpé', Aisle.Dairy],
    ['baguette', Aisle.Bakery],
    ['pâtes', Aisle.SavoryGrocery],
    ['farine de blé', Aisle.SavoryGrocery],
    ["huile d'olive", Aisle.SavoryGrocery],
    ['chocolat noir', Aisle.SweetGrocery],
    ['confiture de fraises', Aisle.SweetGrocery],
    ['tomates pelées', Aisle.CannedGoods],
    ['petits pois surgelés', Aisle.Frozen],
    ['jus d’orange', Aisle.Drinks],
    ['sel fin', Aisle.CondimentsSpices],
    ['poivre noir', Aisle.CondimentsSpices],
    ['papier toilette', Aisle.Household],
    ['éponges', Aisle.Household],
    ['PQ', Aisle.Household],
    ['sopalin', Aisle.Household],
    ['litière', Aisle.Household],
    ['croquettes chat', Aisle.Household],
    ['rasoirs', Aisle.Household],
    ['coton', Aisle.Household],
    ['coca', Aisle.Drinks],
    ['mozza', Aisle.Dairy],
    ['lessive liquide', Aisle.Household],
  ] satisfies readonly (readonly [string, Aisle])[])('files "%s" under %s', (name, aisle) => {
    expect(inferAisle(name)).toBe(aisle)
  })

  it('ignores accents and casing', () => {
    expect(inferAisle('CRÈME')).toBe(Aisle.Dairy)
    expect(inferAisle('creme')).toBe(Aisle.Dairy)
    expect(inferAisle('Épinards')).toBe(Aisle.Produce)
  })

  it('resolves an ambiguous name deterministically, longest keyword winning', () => {
    // "lait de coco" is grocery, not dairy, although it contains "lait".
    expect(inferAisle('lait de coco')).toBe(Aisle.SavoryGrocery)
    expect(inferAisle('lait')).toBe(Aisle.Dairy)
    // Equal-length keywords fall back to declaration order, so this is stable.
    expect(inferAisle('sucre glace')).toBe(inferAisle('sucre glace'))
    expect(inferAisle('sucre glace')).toBe(Aisle.SweetGrocery)
  })

  it('never matches a keyword hidden inside a longer word', () => {
    expect(inferAisle('laitue')).toBe(Aisle.Produce)
    expect(inferAisle('persil')).toBe(Aisle.Produce)
  })

  it('falls back to other for an unknown name', () => {
    expect(inferAisle('licorne en peluche')).toBe(Aisle.Other)
    expect(inferAisle('')).toBe(Aisle.Other)
    expect(inferAisle('   ')).toBe(Aisle.Other)
  })
})

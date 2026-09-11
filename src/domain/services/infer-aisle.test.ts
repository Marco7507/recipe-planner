import { describe, expect, it } from 'vitest'
import type { Aisle } from '../model/aisle'
import { inferAisle } from './infer-aisle'

describe('inferAisle', () => {
  it.each([
    ['tomates', 'produce'],
    ['pommes de terre', 'produce'],
    ['poulet rôti', 'butcher'],
    ['lardons fumés', 'butcher'],
    ['filet de saumon', 'fishmonger'],
    ['crevettes roses', 'fishmonger'],
    ['lait entier', 'dairy'],
    ['crème fraîche', 'dairy'],
    ['beurre doux', 'dairy'],
    ['yaourt nature', 'dairy'],
    ['fromage râpé', 'dairy'],
    ['baguette', 'bakery'],
    ['pâtes', 'savory-grocery'],
    ['farine de blé', 'savory-grocery'],
    ["huile d'olive", 'savory-grocery'],
    ['chocolat noir', 'sweet-grocery'],
    ['confiture de fraises', 'sweet-grocery'],
    ['tomates pelées', 'canned-goods'],
    ['petits pois surgelés', 'frozen'],
    ['jus d’orange', 'drinks'],
    ['sel fin', 'condiments-spices'],
    ['poivre noir', 'condiments-spices'],
    ['papier toilette', 'household'],
    ['éponges', 'household'],
    ['lessive liquide', 'household'],
  ] satisfies readonly (readonly [string, Aisle])[])('files "%s" under %s', (name, aisle) => {
    expect(inferAisle(name)).toBe(aisle)
  })

  it('ignores accents and casing', () => {
    expect(inferAisle('CRÈME')).toBe('dairy')
    expect(inferAisle('creme')).toBe('dairy')
    expect(inferAisle('Épinards')).toBe('produce')
  })

  it('resolves an ambiguous name deterministically, longest keyword winning', () => {
    // "lait de coco" is grocery, not dairy, although it contains "lait".
    expect(inferAisle('lait de coco')).toBe('savory-grocery')
    expect(inferAisle('lait')).toBe('dairy')
    // Equal-length keywords fall back to declaration order, so this is stable.
    expect(inferAisle('sucre glace')).toBe(inferAisle('sucre glace'))
    expect(inferAisle('sucre glace')).toBe('sweet-grocery')
  })

  it('never matches a keyword hidden inside a longer word', () => {
    expect(inferAisle('laitue')).toBe('produce')
    expect(inferAisle('persil')).toBe('produce')
  })

  it('falls back to other for an unknown name', () => {
    expect(inferAisle('licorne en peluche')).toBe('other')
    expect(inferAisle('')).toBe('other')
    expect(inferAisle('   ')).toBe('other')
  })
})

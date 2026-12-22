import { describe, expect, it } from 'vitest'
import { matchesSearch, searchableWords, searchWords } from './match-search'

const finds = (search: string, ...texts: string[]) =>
  matchesSearch(searchableWords(texts), searchWords(search))

describe('matchesSearch', () => {
  it('finds a dish from its main words, without the ones between them', () => {
    expect(finds('Ricotta épinard', 'Pâtes ricotta et épinards')).toBe(true)
  })

  it('ignores the order of the words', () => {
    expect(finds('épinards ricotta', 'Pâtes ricotta et épinards')).toBe(true)
  })

  it('ignores link words that differ from the name', () => {
    expect(finds('pâtes à la ricotta', 'Pâtes ricotta et épinards')).toBe(true)
    expect(finds("gratin d'aubergines", 'Gratin aubergine')).toBe(true)
  })

  it('looks for each word in the name or in the ingredients', () => {
    expect(finds('lasagnes épinard', 'Lasagnes vertes', 'Ricotta', 'Épinards')).toBe(true)
  })

  it('requires every word', () => {
    expect(finds('ricotta courgette', 'Pâtes ricotta et épinards')).toBe(false)
  })

  it('follows the typing, from the start of a word', () => {
    expect(finds('ric épi', 'Pâtes ricotta et épinards')).toBe(true)
    expect(finds('la', 'Lasagnes')).toBe(true)
    expect(finds('la', 'Soupe du jour')).toBe(false)
  })

  it('does not match the middle of a word', () => {
    expect(finds('œuf', 'Bœuf bourguignon')).toBe(false)
    expect(finds('riz', 'Chorizo grillé')).toBe(false)
  })

  it('makes singular and plural meet without shortening the word searched', () => {
    expect(finds('tomate', 'Tomates farcies')).toBe(true)
    expect(finds('tomates', 'Tarte à la tomate')).toBe(true)
    expect(finds('pois', 'Soupe de poireaux')).toBe(false)
  })

  it('finds everything when nothing is searched', () => {
    expect(finds('  ', 'Soupe du jour')).toBe(true)
  })
})

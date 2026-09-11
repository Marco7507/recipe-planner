import { describe, expect, it } from 'vitest'
import { containsWord, foldText, matchKey, singularizeWord } from './text'

describe('foldText', () => {
  it('lowercases and strips accents', () => {
    expect(foldText('Crème Fraîche')).toBe('creme fraiche')
    expect(foldText('ŒUF')).toBe('oeuf')
  })

  it('turns apostrophes, dashes and punctuation into spaces', () => {
    expect(foldText("Huile d'olive")).toBe('huile d olive')
    expect(foldText('pomme-de-terre')).toBe('pomme de terre')
  })

  it('collapses whitespace', () => {
    expect(foldText('  sel   fin \n')).toBe('sel fin')
  })
})

describe('singularizeWord', () => {
  it('drops a plural mark from a long enough word', () => {
    expect(singularizeWord('tomates')).toBe('tomate')
    expect(singularizeWord('gateaux')).toBe('gateau')
  })

  it('leaves short words alone, so "riz" and "pois" stay usable', () => {
    expect(singularizeWord('riz')).toBe('riz')
    expect(singularizeWord('sel')).toBe('sel')
  })
})

describe('matchKey', () => {
  it('makes singular and plural spellings meet', () => {
    expect(matchKey('Pommes de terre')).toBe(matchKey('pomme de terre'))
    expect(matchKey('Ananas')).toBe(matchKey('ananas'))
  })
})

describe('containsWord', () => {
  it('matches a whole word', () => {
    expect(containsWord('papier toilette', 'papier')).toBe(true)
    expect(containsWord('sauce tomate maison', 'tomate')).toBe(true)
  })

  it('refuses a match inside a longer word', () => {
    expect(containsWord('laitue', 'lait')).toBe(false)
    expect(containsWord('boeuf', 'oeuf')).toBe(false)
    expect(containsWord('persil', 'sel')).toBe(false)
  })

  it('matches a multi-word keyword', () => {
    expect(containsWord('lait de coco bio', 'lait de coco')).toBe(true)
  })

  it('keeps looking after a false start', () => {
    expect(containsWord('laitue et lait', 'lait')).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { Aisle } from '../model/aisle'
import type { Ingredient } from '../model/ingredient'
import { Unit } from '../model/unit'
import { findSimilarIngredients, isVariantOf } from './find-similar-ingredients'

const named = (name: string, aliases: readonly string[] = []): Ingredient => ({
  id: name,
  name,
  aliases,
  aisle: Aisle.Other,
  defaultUnit: Unit.Piece,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
})

const similarTo = (name: string, catalogue: readonly Ingredient[]) =>
  findSimilarIngredients(name, catalogue, 3).map((item) => item.name)

describe('findSimilarIngredients', () => {
  const catalogue = [
    named('tomates'),
    named('tomates cerises'),
    named('lait'),
    named('lait de coco'),
    named('échalotes'),
    named('crème fraîche', ['crème épaisse']),
  ]

  it('finds a more detailed name, a plainer one and a misspelling', () => {
    expect(similarTo('échalotes émincées', catalogue)).toEqual(['échalotes'])
    expect(similarTo('tomatse', catalogue)).toEqual(['tomates'])
    expect(similarTo('coco', catalogue)).toEqual(['lait de coco'])
  })

  it('puts the closest first and stops at the limit', () => {
    expect(similarTo('tomate', catalogue)).toEqual(['tomates', 'tomates cerises'])
    expect(findSimilarIngredients('tomate', catalogue, 1)).toHaveLength(1)
  })

  it('looks at aliases, and at a word still being typed', () => {
    expect(similarTo('crème épaisse bio', catalogue)).toEqual(['crème fraîche'])
    expect(similarTo('écha', catalogue)).toEqual(['échalotes'])
  })

  it('suggests nothing for an unrelated or blank name', () => {
    expect(similarTo('papier toilette', catalogue)).toEqual([])
    expect(similarTo('  ', catalogue)).toEqual([])
  })
})

describe('isVariantOf', () => {
  it('goes from the detailed name to the plain one, not back', () => {
    expect(isVariantOf('tomates bien mûres', 'tomates')).toBe(true)
    expect(isVariantOf('lait', 'lait de coco')).toBe(false)
  })

  it('does not take short words one letter apart for each other', () => {
    expect(isVariantOf('eau', 'veau')).toBe(false)
  })
})

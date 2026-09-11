import { describe, expect, it } from 'vitest'
import {
  ALL_TAGS,
  dietTagOf,
  familyTagsOf,
  isTag,
  matchesTagFilter,
  Tag,
  tagFamilyOf,
  TagFamily,
} from './tag'

describe('isTag', () => {
  it('accepts every tag of the vocabulary', () => {
    expect(ALL_TAGS.every(isTag)).toBe(true)
  })

  it('rejects anything outside it', () => {
    expect(isTag('family:tacos')).toBe(false)
    expect(isTag('main')).toBe(false)
  })
})

describe('tagFamilyOf', () => {
  it('reads the prefix', () => {
    expect(tagFamilyOf(Tag.TypeMain)).toBe(TagFamily.Type)
    expect(tagFamilyOf(Tag.FamilyPasta)).toBe(TagFamily.Family)
    expect(tagFamilyOf(Tag.OccasionBatchCooking)).toBe(TagFamily.Occasion)
  })
})

describe('familyTagsOf', () => {
  it('keeps only the family tags', () => {
    expect(familyTagsOf([Tag.TypeMain, Tag.FamilyPasta, Tag.DietVegan])).toEqual([Tag.FamilyPasta])
  })

  it('returns an empty list when the recipe has no family tag', () => {
    expect(familyTagsOf([Tag.TypeDessert])).toEqual([])
  })
})

describe('dietTagOf', () => {
  it('returns the diet tag when there is one', () => {
    expect(dietTagOf([Tag.TypeMain, Tag.DietFish])).toBe(Tag.DietFish)
  })

  it('returns null otherwise', () => {
    expect(dietTagOf([Tag.TypeMain])).toBeNull()
  })
})

describe('matchesTagFilter', () => {
  const recipe: readonly Tag[] = [
    Tag.TypeMain,
    Tag.DietVegetarian,
    Tag.FamilyPasta,
    Tag.OccasionQuick,
  ]

  it('matches everything when the filter is empty', () => {
    expect(matchesTagFilter(recipe, [])).toBe(true)
    expect(matchesTagFilter([], [])).toBe(true)
  })

  it('is OR within a family', () => {
    expect(matchesTagFilter(recipe, [Tag.DietVegetarian, Tag.DietVegan])).toBe(true)
  })

  it('is AND across families', () => {
    expect(matchesTagFilter(recipe, [Tag.DietVegetarian, Tag.OccasionQuick])).toBe(true)
    expect(matchesTagFilter(recipe, [Tag.DietVegetarian, Tag.OccasionGuests])).toBe(false)
  })

  it('rejects a recipe carrying none of the requested tags', () => {
    expect(matchesTagFilter(recipe, [Tag.DietMeat])).toBe(false)
  })
})

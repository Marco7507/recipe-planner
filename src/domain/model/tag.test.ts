import { describe, expect, it } from 'vitest'
import {
  ALL_TAGS,
  dietTagOf,
  familyTagsOf,
  isTag,
  matchesTagFilter,
  tagFamilyOf,
  type Tag,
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
    expect(tagFamilyOf('type:main')).toBe('type')
    expect(tagFamilyOf('family:pasta')).toBe('family')
    expect(tagFamilyOf('occasion:batch-cooking')).toBe('occasion')
  })
})

describe('familyTagsOf', () => {
  it('keeps only the family tags', () => {
    expect(familyTagsOf(['type:main', 'family:pasta', 'diet:vegan'])).toEqual(['family:pasta'])
  })

  it('returns an empty list when the recipe has no family tag', () => {
    expect(familyTagsOf(['type:dessert'])).toEqual([])
  })
})

describe('dietTagOf', () => {
  it('returns the diet tag when there is one', () => {
    expect(dietTagOf(['type:main', 'diet:fish'])).toBe('diet:fish')
  })

  it('returns null otherwise', () => {
    expect(dietTagOf(['type:main'])).toBeNull()
  })
})

describe('matchesTagFilter', () => {
  const recipe: readonly Tag[] = ['type:main', 'diet:vegetarian', 'family:pasta', 'occasion:quick']

  it('matches everything when the filter is empty', () => {
    expect(matchesTagFilter(recipe, [])).toBe(true)
    expect(matchesTagFilter([], [])).toBe(true)
  })

  it('is OR within a family', () => {
    expect(matchesTagFilter(recipe, ['diet:vegetarian', 'diet:vegan'])).toBe(true)
  })

  it('is AND across families', () => {
    expect(matchesTagFilter(recipe, ['diet:vegetarian', 'occasion:quick'])).toBe(true)
    expect(matchesTagFilter(recipe, ['diet:vegetarian', 'occasion:guests'])).toBe(false)
  })

  it('rejects a recipe carrying none of the requested tags', () => {
    expect(matchesTagFilter(recipe, ['diet:meat'])).toBe(false)
  })
})

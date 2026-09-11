import { describe, expect, it } from 'vitest'
import { DEFAULT_AISLE_ORDER } from '../../domain/model/aisle'
import { ALL_TAGS } from '../../domain/model/tag'
import {
  COUNT_UNITS,
  MASS_IN_GRAMS,
  VOLUME_IN_MILLILITRES,
  type Unit,
} from '../../domain/model/unit'
import { formatAisle } from './aisle-label'
import { formatTag, formatTagFamily } from './tag-label'
import { formatUnit, unitName } from './unit-label'

describe('formatAisle', () => {
  it('names every aisle in French', () => {
    expect(DEFAULT_AISLE_ORDER.map(formatAisle)).not.toContain('')
    expect(formatAisle('produce')).toBe('Fruits & légumes')
    expect(formatAisle('condiments-spices')).toBe('Condiments & épices')
  })
})

describe('formatTag', () => {
  it('names every tag of the vocabulary', () => {
    expect(ALL_TAGS.map(formatTag).filter((label) => !label)).toEqual([])
    expect(formatTag('diet:vegan')).toBe('Végétalien')
    expect(formatTag('family:potatoes')).toBe('Pommes de terre')
  })

  it('names every tag family', () => {
    expect(formatTagFamily('occasion')).toBe('Occasion')
  })
})

describe('formatUnit', () => {
  it('names every unit', () => {
    const units: readonly Unit[] = [
      ...(Object.keys(MASS_IN_GRAMS) as Unit[]),
      ...(Object.keys(VOLUME_IN_MILLILITRES) as Unit[]),
      ...COUNT_UNITS,
    ]
    for (const unit of units) {
      expect(unitName(unit)).not.toBe('')
    }
  })

  it('leaves a plain count unnamed', () => {
    expect(formatUnit('piece', 3)).toBe('')
    expect(unitName('piece')).toBe('unité')
  })
})

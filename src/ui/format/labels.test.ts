import { describe, expect, it } from 'vitest'
import { Aisle, DEFAULT_AISLE_ORDER } from '../../domain/model/aisle'
import { ALL_TAGS, Tag, TagFamily } from '../../domain/model/tag'
import { COUNT_UNITS, MASS_IN_GRAMS, VOLUME_IN_MILLILITRES, Unit } from '../../domain/model/unit'
import { formatAisle } from './aisle-label'
import { formatTag, formatTagFamily } from './tag-label'
import { formatUnit, unitName } from './unit-label'

describe('formatAisle', () => {
  it('names every aisle in French', () => {
    expect(DEFAULT_AISLE_ORDER.map((aisle) => formatAisle(aisle))).not.toContain('')
    expect(formatAisle(Aisle.Produce)).toBe('Fruits & légumes')
    expect(formatAisle(Aisle.CondimentsSpices)).toBe('Condiments & épices')
  })
})

describe('formatTag', () => {
  it('names every tag of the vocabulary', () => {
    expect(ALL_TAGS.map(formatTag).filter((label) => !label)).toEqual([])
    expect(formatTag(Tag.DietVegan)).toBe('Végétalien')
    expect(formatTag(Tag.FamilyPotatoes)).toBe('Pommes de terre')
  })

  it('names every tag family', () => {
    expect(formatTagFamily(TagFamily.Occasion)).toBe('Occasion')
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
    expect(formatUnit(Unit.Piece, 3)).toBe('')
    expect(unitName(Unit.Piece)).toBe('unité')
  })
})

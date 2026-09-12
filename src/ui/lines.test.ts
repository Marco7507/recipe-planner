import { describe, expect, it } from 'vitest'
import type { ShoppingListLine } from '../application/services/shopping-list-service'
import { Aisle } from '../domain/model/aisle'
import { groupByAisle } from './lines'

const line = (key: string, aisle: Aisle, isChecked = false): ShoppingListLine => ({
  key,
  ingredientId: key,
  label: key,
  aisle,
  isPantryStaple: false,
  quantities: [],
  hasUnspecifiedQuantity: true,
  sources: [],
  fromFreeItem: false,
  isChecked,
  addedQuantities: [],
})

describe('groupByAisle', () => {
  it('keeps the aisles in the order the lines arrived in', () => {
    const grouped = groupByAisle([
      line('a', Aisle.Produce),
      line('b', Aisle.Dairy),
      line('c', Aisle.Produce),
    ])

    expect(grouped.map(([aisle]) => aisle)).toEqual([Aisle.Produce, Aisle.Dairy])
    expect(grouped[0]?.[1].map((item) => item.key)).toEqual(['a', 'c'])
  })

  it('sinks ticked lines to the bottom of their own aisle', () => {
    const grouped = groupByAisle([
      line('a', Aisle.Produce, true),
      line('b', Aisle.Produce),
      line('c', Aisle.Produce, true),
      line('d', Aisle.Produce),
    ])

    expect(grouped[0]?.[1].map((item) => item.key)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('does not move a ticked line into another aisle', () => {
    const grouped = groupByAisle([line('a', Aisle.Produce, true), line('b', Aisle.Dairy)])

    expect(grouped).toHaveLength(2)
    expect(grouped[0]?.[1].map((item) => item.key)).toEqual(['a'])
  })

  it('keeps the relative order of lines that are both unticked', () => {
    const grouped = groupByAisle([
      line('avocat', Aisle.Produce),
      line('banane', Aisle.Produce),
      line('carotte', Aisle.Produce),
    ])

    expect(grouped[0]?.[1].map((item) => item.key)).toEqual(['avocat', 'banane', 'carotte'])
  })

  it('returns nothing for an empty list', () => {
    expect(groupByAisle([])).toEqual([])
  })
})

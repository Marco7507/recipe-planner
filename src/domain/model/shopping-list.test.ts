import { describe, expect, it } from 'vitest'
import { Unit } from './unit'
import {
  isChecked,
  snapshotOf,
  withLineChecked,
  withQuantityBadgeDismissed,
  type ShoppingList,
} from './shopping-list'
import { ShoppingListStatus } from '../model/shopping-list'

const list: ShoppingList = {
  id: 'l1',
  status: ShoppingListStatus.Active,
  recipeEntries: [],
  freeItems: [],
  checkedKeys: ['ingredient:tomato'],
  checkedSnapshots: [{ key: 'ingredient:tomato', quantities: [{ value: 400, unit: Unit.Gram }] }],
  createdAt: 0,
  updatedAt: 0,
}

describe('isChecked', () => {
  it('reports whether a line key is ticked', () => {
    expect(isChecked(list, 'ingredient:tomato')).toBe(true)
    expect(isChecked(list, 'ingredient:onion')).toBe(false)
  })
})

describe('withLineChecked', () => {
  it('ticks a line and records what it held, without mutating the original', () => {
    const next = withLineChecked(
      list,
      'ingredient:onion',
      true,
      [{ value: 2, unit: Unit.Piece }],
      10,
    )
    expect(next.checkedKeys).toEqual(['ingredient:tomato', 'ingredient:onion'])
    expect(snapshotOf(next, 'ingredient:onion')?.quantities).toEqual([
      { value: 2, unit: Unit.Piece },
    ])
    expect(next.updatedAt).toBe(10)
    expect(list.checkedKeys).toEqual(['ingredient:tomato'])
  })

  it('unticks a line and drops its snapshot with it', () => {
    const next = withLineChecked(list, 'ingredient:tomato', false, [], 10)
    expect(next.checkedKeys).toEqual([])
    expect(snapshotOf(next, 'ingredient:tomato')).toBeNull()
  })

  it('returns the same list when nothing changes, so no write is triggered', () => {
    expect(withLineChecked(list, 'ingredient:tomato', true, [], 10)).toBe(list)
    expect(withLineChecked(list, 'ingredient:onion', false, [], 10)).toBe(list)
  })
})

describe('withQuantityBadgeDismissed', () => {
  it('accepts the current quantities as the new baseline', () => {
    const next = withQuantityBadgeDismissed(
      list,
      'ingredient:tomato',
      [{ value: 600, unit: Unit.Gram }],
      20,
    )
    expect(snapshotOf(next, 'ingredient:tomato')?.quantities).toEqual([
      { value: 600, unit: Unit.Gram },
    ])
    expect(next.checkedKeys).toEqual(['ingredient:tomato'])
    expect(next.updatedAt).toBe(20)
  })

  it('ignores a line that is not ticked', () => {
    expect(withQuantityBadgeDismissed(list, 'ingredient:onion', [], 20)).toBe(list)
  })
})

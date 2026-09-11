import { describe, expect, it } from 'vitest'
import { isChecked, withLineChecked, type ShoppingList } from './shopping-list'

const list: ShoppingList = {
  id: 'l1',
  status: 'active',
  recipeEntries: [],
  freeItems: [],
  checkedKeys: ['ingredient:tomato'],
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
  it('ticks a line without mutating the original', () => {
    const next = withLineChecked(list, 'ingredient:onion', true, 10)
    expect(next.checkedKeys).toEqual(['ingredient:tomato', 'ingredient:onion'])
    expect(next.updatedAt).toBe(10)
    expect(list.checkedKeys).toEqual(['ingredient:tomato'])
  })

  it('unticks a line', () => {
    expect(withLineChecked(list, 'ingredient:tomato', false, 10).checkedKeys).toEqual([])
  })

  it('returns the same list when nothing changes, so no write is triggered', () => {
    expect(withLineChecked(list, 'ingredient:tomato', true, 10)).toBe(list)
    expect(withLineChecked(list, 'ingredient:onion', false, 10)).toBe(list)
  })
})

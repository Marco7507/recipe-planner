import { describe, expect, it } from 'vitest'
import { Unit } from './unit'
import { ArchivedListError } from '../errors'
import {
  assertMutable,
  checkedLineOf,
  isChecked,
  ShoppingListStatus,
  withLineChecked,
  withQuantityBadgeDismissed,
  withStaleChecksRemoved,
  type ShoppingList,
} from './shopping-list'

const list: ShoppingList = {
  id: 'l1',
  status: ShoppingListStatus.Active,
  recipeEntries: [],
  freeItems: [],
  checkedLines: [{ key: 'ingredient:tomato', quantities: [{ value: 400, unit: Unit.Gram }] }],
  createdAt: 0,
  updatedAt: 0,
}

describe('isChecked', () => {
  it('reports whether a line is ticked', () => {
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

    expect(next.checkedLines.map((line) => line.key)).toEqual([
      'ingredient:tomato',
      'ingredient:onion',
    ])
    expect(checkedLineOf(next, 'ingredient:onion')?.quantities).toEqual([
      { value: 2, unit: Unit.Piece },
    ])
    expect(next.updatedAt).toBe(10)
    expect(list.checkedLines).toHaveLength(1)
  })

  it('unticks a line and drops its baseline with it', () => {
    const next = withLineChecked(list, 'ingredient:tomato', false, [], 10)

    expect(next.checkedLines).toEqual([])
    expect(checkedLineOf(next, 'ingredient:tomato')).toBeNull()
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

    expect(checkedLineOf(next, 'ingredient:tomato')?.quantities).toEqual([
      { value: 600, unit: Unit.Gram },
    ])
    expect(isChecked(next, 'ingredient:tomato')).toBe(true)
    expect(next.updatedAt).toBe(20)
  })

  it('ignores a line that is not ticked', () => {
    expect(withQuantityBadgeDismissed(list, 'ingredient:onion', [], 20)).toBe(list)
  })
})

describe('withStaleChecksRemoved', () => {
  it('drops a tick whose line no longer exists', () => {
    const next = withStaleChecksRemoved(list, new Set(['ingredient:onion']), 30)

    expect(next.checkedLines).toEqual([])
    expect(next.updatedAt).toBe(30)
  })

  it('keeps a tick whose line is still there, and writes nothing', () => {
    expect(withStaleChecksRemoved(list, new Set(['ingredient:tomato']), 30)).toBe(list)
  })
})

describe('assertMutable', () => {
  it('accepts the list being filled', () => {
    expect(() => assertMutable(list)).not.toThrow()
  })

  it('refuses an archived one, because the statistics read it as a fact', () => {
    const archived = { ...list, status: ShoppingListStatus.Archived }
    expect(() => assertMutable(archived)).toThrow(ArchivedListError)
  })
})

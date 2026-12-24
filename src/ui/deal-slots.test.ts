import { describe, expect, it } from 'vitest'
import { dealSlots } from './deal-slots'

const locked = (slot: string) => slot === slot.toUpperCase()

describe('dealSlots', () => {
  it('deals a first menu in the order it was drawn', () => {
    expect(dealSlots([], locked, ['a', 'b'])).toEqual(['a', 'b'])
  })

  it('leaves the locked dishes where they are', () => {
    expect(dealSlots(['a', 'B', 'c', 'D'], locked, ['x', 'y'])).toEqual(['x', 'B', 'y', 'D'])
  })

  it('replaces one dish where it stood', () => {
    expect(dealSlots(['a', 'b', 'c'], (_, index) => index !== 1, ['x'])).toEqual(['a', 'x', 'c'])
  })

  it('adds the extra dishes of a longer menu at the end', () => {
    expect(dealSlots(['a', 'B'], locked, ['x', 'y', 'z'])).toEqual(['x', 'B', 'y', 'z'])
  })

  it('keeps every locked dish when the menu gets shorter', () => {
    expect(dealSlots(['a', 'b', 'c', 'D', 'E'], locked, ['x'])).toEqual(['x', 'D', 'E'])
  })

  it('closes the gap when there are not enough dishes to draw', () => {
    expect(dealSlots(['a', 'B', 'c', 'D'], locked, [])).toEqual(['B', 'D'])
  })
})

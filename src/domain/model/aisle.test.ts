import { describe, expect, it } from 'vitest'
import { DEFAULT_AISLE_ORDER, isAisle } from './aisle'

describe('DEFAULT_AISLE_ORDER', () => {
  it('walks the store from produce to other', () => {
    expect(DEFAULT_AISLE_ORDER[0]).toBe('produce')
    expect(DEFAULT_AISLE_ORDER.at(-1)).toBe('other')
  })

  it('lists every aisle exactly once', () => {
    expect(new Set(DEFAULT_AISLE_ORDER).size).toBe(DEFAULT_AISLE_ORDER.length)
    expect(DEFAULT_AISLE_ORDER).toHaveLength(13)
  })
})

describe('isAisle', () => {
  it('accepts a known aisle and rejects anything else', () => {
    expect(isAisle('fishmonger')).toBe(true)
    expect(isAisle('cheesemonger')).toBe(false)
  })
})

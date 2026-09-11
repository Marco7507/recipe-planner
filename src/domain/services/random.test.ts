import { describe, expect, it } from 'vitest'
import { mulberry32, weightedIndex } from './random'

describe('mulberry32', () => {
  it('returns the same sequence for the same seed', () => {
    const first = mulberry32(42)
    const second = mulberry32(42)
    const take = (source: { next(): number }) => [source.next(), source.next(), source.next()]
    expect(take(first)).toEqual(take(second))
  })

  it('returns a different sequence for a different seed', () => {
    expect(mulberry32(1).next()).not.toBe(mulberry32(2).next())
  })

  it('stays within [0, 1)', () => {
    const random = mulberry32(7)
    for (let index = 0; index < 1000; index += 1) {
      const value = random.next()
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })

  it('spreads values across the range', () => {
    const random = mulberry32(3)
    const buckets = [0, 0, 0, 0]
    for (let index = 0; index < 4000; index += 1) {
      const bucket = Math.floor(random.next() * 4)
      buckets[bucket] = (buckets[bucket] ?? 0) + 1
    }
    for (const count of buckets) expect(count).toBeGreaterThan(800)
  })
})

describe('weightedIndex', () => {
  it('never returns an index whose weight is zero', () => {
    const random = mulberry32(11)
    for (let index = 0; index < 200; index += 1) {
      expect(weightedIndex([0, 5, 0], random)).toBe(1)
    }
  })

  it('favours the heavier weight', () => {
    const random = mulberry32(5)
    let heavy = 0
    for (let index = 0; index < 1000; index += 1) {
      if (weightedIndex([9, 1], random) === 0) {
        heavy += 1
      }
    }
    expect(heavy).toBeGreaterThan(800)
  })

  it('falls back to a uniform draw when every weight is zero', () => {
    const random = mulberry32(2)
    const seen = new Set<number>()
    for (let index = 0; index < 100; index += 1) seen.add(weightedIndex([0, 0, 0], random))
    expect(seen.size).toBe(3)
  })
})

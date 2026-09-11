/**
 * Randomness as a port. See SPEC.md §5.6 and §2.1: the domain never reaches for
 * ambient randomness, so the generator is deterministic under test and the
 * production source lives in infrastructure.
 */

export interface RandomSource {
  /** A number in [0, 1). */
  next(): number
}

/**
 * Mulberry32 — a small, fast, well-distributed PRNG. Chosen because it is a
 * dozen lines of arithmetic with no dependency, and the same seed gives the
 * same sequence on every engine, which is what the tests need.
 */
export function mulberry32(seed: number): RandomSource {
  let state = seed | 0
  return {
    next(): number {
      state = (state + 0x6d2b79f5) | 0
      let t = Math.imul(state ^ (state >>> 15), 1 | state)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
  }
}

/** Picks an index with probability proportional to its weight. */
export function weightedIndex(weights: readonly number[], random: RandomSource): number {
  const total = weights.reduce((sum, weight) => sum + Math.max(weight, 0), 0)

  // All weights zero — the formula has nothing to say, so treat them as equal
  // rather than always returning the first entry.
  if (total <= 0) {
    return Math.floor(random.next() * weights.length)
  }

  let threshold = random.next() * total
  for (let index = 0; index < weights.length; index += 1) {
    threshold -= Math.max(weights[index] ?? 0, 0)
    if (threshold < 0) {
      return index
    }
  }
  return weights.length - 1
}

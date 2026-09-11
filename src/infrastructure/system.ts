import type { Clock, IdGenerator, RandomSource } from '../application/ports'

/**
 * The three ambient capabilities the domain refuses to reach for itself:
 * time, identity and randomness (SPEC.md §2.1). Injecting them is what makes
 * the generator and the statistics deterministically testable.
 */

export function createSystemClock(): Clock {
  return { now: () => Date.now() }
}

export function createCryptoIdGenerator(): IdGenerator {
  return {
    generate(): string {
      // randomUUID needs a secure context; the fallback keeps a plain-http dev
      // server working without weakening anything that matters.
      if (typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID()
      }

      const bytes = crypto.getRandomValues(new Uint8Array(16))
      return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
    },
  }
}

export function createWebCryptoRandomSource(): RandomSource {
  return {
    next(): number {
      const [value] = crypto.getRandomValues(new Uint32Array(1))
      return (value ?? 0) / 2 ** 32
    },
  }
}

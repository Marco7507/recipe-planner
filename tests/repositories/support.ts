import type { Subscribable } from '../../src/application/ports'

/**
 * Helpers shared by the repository suites of SPEC.md §11.3. The suites are
 * factories so that a future remote adapter inherits these acceptance criteria
 * for free; today there is exactly one implementation to run them against.
 */

/** Collects everything a subscribable emits, and stops when told to. */
export function collect<T>(source: Subscribable<T>) {
  const values: T[] = []
  let error: unknown = null
  const subscription = source.subscribe({
    next: (value) => values.push(value),
    error: (cause) => {
      error = cause
    },
  })
  return {
    values,
    get error() {
      return error
    },
    unsubscribe: () => subscription.unsubscribe(),
  }
}

/** Waits for a condition, polling the microtask queue rather than sleeping. */
export async function waitFor(
  predicate: () => boolean,
  message = 'condition never became true',
  timeoutMs = 2000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting: ${message}`)
    }

    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

export const waitForCount = (values: readonly unknown[], count: number, what = 'emissions') =>
  waitFor(() => values.length >= count, `${count} ${what}, saw ${values.length}`)

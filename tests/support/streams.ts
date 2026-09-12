import type { Subscribable } from '../../src/application/ports'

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

/** Waits for a condition, polling rather than guessing at a delay. */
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

/** Lets any pending emission arrive, to assert that none did. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

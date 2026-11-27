import { useEffect, useState, type DependencyList } from 'react'
import type { Subscribable } from '../../application/ports'

/**
 * The only bridge between the reactive contract and React (SPEC.md §5.4).
 * Everything else in the UI sees plain values, and nothing in the UI knows
 * that Dexie — or anything else — is behind them.
 */

export interface SubscribableState<T> {
  readonly data: T | undefined
  readonly error: unknown
  readonly isLoading: boolean
}

const MAX_RETRIES = 3
const RETRY_DELAY_MS = 1000

export function useSubscribable<T>(
  create: () => Subscribable<T>,
  deps: DependencyList,
): SubscribableState<T> {
  const [state, setState] = useState<SubscribableState<T>>({
    data: undefined,
    error: null,
    isLoading: true,
  })

  // Bumped to subscribe again after a failure. A live query whose first read
  // fails never runs again by itself, so the screen would stay empty for good.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    let retry: ReturnType<typeof setTimeout> | undefined

    const subscription = create().subscribe({
      next: (value) => {
        if (live) {
          setState({ data: value, error: null, isLoading: false })
        }
      },
      error: (cause) => {
        if (!live) {
          return
        }

        setState((previous) => ({ ...previous, error: cause, isLoading: false }))

        if (attempt < MAX_RETRIES) {
          retry = setTimeout(() => setAttempt((current) => current + 1), RETRY_DELAY_MS)
        }
      },
    })

    return () => {
      live = false
      clearTimeout(retry)
      subscription.unsubscribe()
    }
    // The caller states what the subscription depends on; re-creating it on
    // every render would tear down and rebuild the query each time.
  }, [...deps, attempt])

  return state
}

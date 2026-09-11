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

export function useSubscribable<T>(
  create: () => Subscribable<T>,
  deps: DependencyList,
): SubscribableState<T> {
  const [state, setState] = useState<SubscribableState<T>>({
    data: undefined,
    error: null,
    isLoading: true,
  })

  useEffect(() => {
    let live = true
    const subscription = create().subscribe({
      next: (value) => {
        if (live) {
          setState({ data: value, error: null, isLoading: false })
        }
      },
      error: (cause) => {
        if (live) {
          setState((previous) => ({ ...previous, error: cause, isLoading: false }))
        }
      },
    })
    return () => {
      live = false
      subscription.unsubscribe()
    }
    // The caller states what the subscription depends on; re-creating it on
    // every render would tear down and rebuild the query each time.
  }, deps)

  return state
}

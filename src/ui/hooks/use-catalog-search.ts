import { useEffect, useState } from 'react'
import { CatalogFailure } from '../../application/ports'
import type { CatalogRecipe, CatalogSource } from '../../domain/model/catalog-recipe'
import type { Tag } from '../../domain/model/tag'
import { useContainer } from '../container-context'

/**
 * The catalogue search behind « Découvrir » (SPEC.md §5.11), as React state.
 *
 * A failure is a state the screen shows, never a throw: the catalogue file can
 * be missing (first opening offline) or unreadable, and the rest of the app
 * must not notice.
 */

export enum CatalogSearchStatus {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed',
}

export type CatalogSearchState =
  | { readonly status: CatalogSearchStatus.Loading }
  | {
      readonly status: CatalogSearchStatus.Ready
      readonly recipes: readonly CatalogRecipe[]
      readonly source: CatalogSource
    }
  | { readonly status: CatalogSearchStatus.Failed; readonly reason: CatalogFailure }

export function useCatalogSearch(criteria: {
  readonly enabled: boolean
  readonly search: string
  readonly tags: readonly Tag[]
  readonly maxDuration: number | null
}): { readonly state: CatalogSearchState; readonly retry: () => void } {
  const { discover } = useContainer()
  const [state, setState] = useState<CatalogSearchState>({ status: CatalogSearchStatus.Loading })
  const [attempt, setAttempt] = useState(0)

  const { enabled, search, maxDuration } = criteria
  // Read from the URL on every render, so compared by value, not identity.
  const tagsKey = criteria.tags.join(',')

  useEffect(() => {
    if (!enabled) {
      return
    }

    // Keystrokes overtake each other: only the latest answer may land.
    let current = true
    const tags = tagsKey === '' ? [] : (tagsKey.split(',') as Tag[])

    discover
      .searchCatalog({ search, tags, maxDuration })
      .then((result) => {
        if (!current) {
          return
        }

        setState(
          result.ok
            ? { status: CatalogSearchStatus.Ready, recipes: result.recipes, source: result.source }
            : { status: CatalogSearchStatus.Failed, reason: result.reason },
        )
      })
      .catch((cause: unknown) => {
        // The port returns its failures; anything thrown is a bug, still shown
        // as "unavailable" rather than a list that never stops loading.
        console.error(cause)

        if (current) {
          setState({ status: CatalogSearchStatus.Failed, reason: CatalogFailure.Unavailable })
        }
      })

    return () => {
      current = false
    }
  }, [discover, enabled, search, tagsKey, maxDuration, attempt])

  return {
    state,
    retry: () => {
      setState({ status: CatalogSearchStatus.Loading })
      setAttempt((value) => value + 1)
    },
  }
}

import { Heart, SearchX, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useContainer } from '../container-context'
import { formatCatalogCategory, formatCatalogMeta } from '../format/catalog-label'
import { useAddToLibrary } from '../hooks/use-add-to-library'
import { CatalogSearchStatus, type CatalogSearchState } from '../hooks/use-catalog-search'
import { useSubscribable } from '../hooks/use-subscribable'
import { fr } from '../i18n/fr'
import { Button, IconButton } from './button'
import { EmptyState } from './layout'
import { NameTile } from './recipe-thumb'

/**
 * « Découvrir »: the chef catalogue, searched with the book's own filters
 * (SPEC.md §5.11). Hundreds of cards at once would make a phone stutter, so
 * they come a page at a time.
 */

const PAGE_SIZE = 30

export function DiscoverResults(props: { state: CatalogSearchState; onRetry: () => void }) {
  const { discover } = useContainer()
  const library = useSubscribable(() => discover.observeLibrarySources(), [discover])
  const { add, pending } = useAddToLibrary()
  const [shown, setShown] = useState(PAGE_SIZE)
  const { state } = props

  if (state.status === CatalogSearchStatus.Loading) {
    return <p className="py-6 text-center text-sm text-ink-muted">{fr.common.loading}</p>
  }

  if (state.status === CatalogSearchStatus.Failed) {
    return (
      <EmptyState
        icon={<WifiOff size={26} />}
        title={fr.discover.failures[state.reason]}
        hint={fr.discover.failureHints[state.reason]}
      >
        <Button variant="secondary" onClick={props.onRetry}>
          {fr.discover.retry}
        </Button>
      </EmptyState>
    )
  }

  const visible = state.recipes.slice(0, shown)
  const remaining = state.recipes.length - visible.length

  return (
    <section className="pb-6">
      <div className="flex items-baseline justify-between gap-3 pt-3">
        <h2 className="font-semibold">
          {fr.discover.catalogTitle}
          <span className="ml-1.5 text-sm font-normal text-ink-muted">
            · {fr.discover.catalogBadge}
          </span>
        </h2>
        <p className="shrink-0 text-sm text-ink-muted">{fr.discover.count(state.recipes.length)}</p>
      </div>

      {state.recipes.length === 0 ? (
        <EmptyState
          icon={<SearchX size={26} />}
          title={fr.discover.noResults}
          hint={fr.discover.noResultsHint}
        />
      ) : (
        <ul className="space-y-2.5 py-3">
          {visible.map((recipe) => {
            const inLibrary = library.data?.has(recipe.sourceUrl) ?? false

            return (
              <li
                key={recipe.id}
                className="flex items-center gap-3 rounded-2xl border border-line bg-surface-raised p-2.5 shadow-sm transition-shadow hover:shadow-card"
              >
                <Link
                  to={`/recipes/discover/${recipe.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <NameTile name={recipe.name} size={56} initial />

                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-base font-semibold">
                      {recipe.name}
                    </span>
                    <span className="block truncate text-sm text-ink-muted">
                      {formatCatalogMeta(recipe) || formatCatalogCategory(recipe)}
                    </span>
                    {formatCatalogMeta(recipe) ? (
                      <span className="block truncate text-xs text-ink-faint">
                        {formatCatalogCategory(recipe)}
                      </span>
                    ) : null}
                  </span>
                </Link>

                <IconButton
                  label={
                    inLibrary
                      ? fr.discover.inLibraryNamed(recipe.name)
                      : fr.discover.addNamed(recipe.name)
                  }
                  aria-pressed={inLibrary}
                  variant={inLibrary ? 'soft' : 'ghost'}
                  disabled={pending.has(recipe.id)}
                  onClick={() => void add(recipe.id)}
                >
                  <Heart
                    size={20}
                    strokeWidth={2.2}
                    className={inLibrary ? 'fill-current' : undefined}
                  />
                </IconButton>
              </li>
            )
          })}
        </ul>
      )}

      {remaining > 0 ? (
        <Button variant="secondary" fullWidth onClick={() => setShown(shown + PAGE_SIZE)}>
          {fr.discover.showMore(Math.min(remaining, PAGE_SIZE))}
        </Button>
      ) : null}

      <p className="pt-4 text-center text-xs text-ink-faint">
        <a
          href={state.source.url}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-line-strong underline-offset-2"
        >
          {fr.discover.sourceLine(state.source.name, state.source.licence)}
        </a>
      </p>
    </section>
  )
}

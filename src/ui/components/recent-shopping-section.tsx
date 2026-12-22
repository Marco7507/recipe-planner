import { ChevronDown, ChevronRight, ShoppingBasket } from 'lucide-react'
import { Link } from 'react-router'
import { useShoppingListService } from '../container-context'
import { formatNumericDate } from '../format/date'
import { formatNumber } from '../format/quantity'
import { useSubscribable } from '../hooks/use-subscribable'
import { fr } from '../i18n/fr'
import { TestId } from '../test-ids'

export function RecentShoppingSection() {
  const shoppingList = useShoppingListService()
  const { data } = useSubscribable(
    () => shoppingList.observeRecentShoppingRecipes(),
    [shoppingList],
  )

  if (!data) {
    return null
  }

  return (
    <section
      data-testid={TestId.RecentShopping}
      aria-labelledby="recent-shopping-heading"
      className="mt-4"
    >
      <details className="group rounded-2xl border border-line bg-surface-raised shadow-sm">
        <summary
          data-testid={TestId.RecentShoppingToggle}
          className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 rounded-2xl px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-ink">
            <ShoppingBasket size={17} aria-hidden="true" />
          </span>
          <span
            id="recent-shopping-heading"
            className="min-w-0 flex-1 wrap-break-word font-display text-base font-semibold leading-tight"
          >
            {fr.recipes.recentShopping}
          </span>
          <time
            dateTime={new Date(data.closedAt).toISOString()}
            className="shrink-0 text-xs font-medium text-ink-muted tabular-nums"
          >
            {formatNumericDate(data.closedAt)}
          </time>
          <ChevronDown
            size={17}
            className="shrink-0 text-ink-muted motion-safe:transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <ul className="mx-3 divide-y divide-line border-t border-line">
          {data.entries.map(({ recipeId, name, servings }) => (
            <li key={recipeId}>
              {name === null ? (
                <span className="flex min-h-11 items-center text-sm text-ink-muted">
                  {fr.recipes.unavailableRecipe}
                </span>
              ) : (
                <Link
                  to={`/recipes/${recipeId}`}
                  data-testid={TestId.RecentShoppingRecipe}
                  className="flex min-h-11 items-center gap-2 rounded-md py-2 hover:text-accent"
                >
                  <span className="min-w-0 flex-1 wrap-break-word text-sm font-semibold">
                    {name}
                  </span>
                  <span className="shrink-0 rounded-full bg-surface-sunken px-2 py-0.5 text-xs text-ink-muted">
                    {fr.recipes.recentShoppingServings(servings, formatNumber(servings))}
                  </span>
                  <ChevronRight size={15} className="shrink-0 text-ink-faint" aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

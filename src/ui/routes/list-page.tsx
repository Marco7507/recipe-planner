import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCatalogService, useShoppingListService } from '../container-context'
import type { Aisle } from '../../domain/model/aisle'
import type { AggregatedLine } from '../../domain/services/aggregate-shopping-list'
import { inferAisle } from '../../domain/services/infer-aisle'
import { parseQuickAdd } from '../../domain/services/parse-quick-add'
import type { ShoppingListView } from '../../application/services/shopping-list-service'
import { EmptyState, Screen } from '../components/layout'
import { GenerationSheet } from '../components/generation-sheet'
import { Sheet } from '../components/sheet'
import { Stepper } from '../components/stepper'
import { SwipeableRow } from '../components/swipeable-row'
import { useToast } from '../components/toast'
import { formatAisle } from '../format/aisle-label'
import { formatQuantities, formatQuantity } from '../format/quantity'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/** Liste (SPEC.md §8.1) — the default screen. */

export function ListPage() {
  const shoppingList = useShoppingListService()
  const catalog = useCatalogService()
  const toast = useToast()

  const view = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])

  const [draft, setDraft] = useState('')
  const [dishesOpen, setDishesOpen] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [provenance, setProvenance] = useState<AggregatedLine | null>(null)
  const [completing, setCompleting] = useState(false)

  // The preview parses locally against the live catalogue, so it updates on
  // every keystroke without a round trip.
  const preview = useMemo(() => {
    if (draft.trim() === '') return null
    const parsed = parseQuickAdd(draft, ingredients.data ?? [])
    if (parsed.name === '') return null
    return {
      ...parsed,
      aisle: parsed.ingredient?.aisle ?? inferAisle(parsed.name),
    }
  }, [draft, ingredients.data])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const text = draft
    if (text.trim() === '') return
    setDraft('')
    await shoppingList.addFreeItem(text)
  }

  const data = view.data
  const byAisle = useMemo(() => groupByAisle(data?.lines ?? []), [data?.lines])

  return (
    <Screen
      title={fr.list.title}
      actions={
        data && data.totalCount > 0 ? (
          <span className="shrink-0 text-sm tabular-nums text-ink-muted">
            {fr.list.counter(data.checkedCount, data.totalCount)}
          </span>
        ) : null
      }
      sticky={
        <form onSubmit={(event) => void submit(event)} className="px-4 pb-3">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={fr.list.quickAddPlaceholder}
            aria-label={fr.list.quickAddPlaceholder}
            enterKeyHint="done"
            autoComplete="off"
            className="min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4"
          />
          {preview ? (
            <p className="mt-2 truncate text-sm text-ink-muted">
              <span className="rounded-full bg-surface-raised px-2 py-1">
                {[
                  preview.quantity === null || preview.unit === null
                    ? null
                    : formatQuantity({ value: preview.quantity, unit: preview.unit }),
                  preview.ingredient?.name ?? preview.name,
                  formatAisle(preview.aisle),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </p>
          ) : (
            <p className="mt-2 truncate text-xs text-ink-muted">{fr.list.quickAddHint}</p>
          )}
        </form>
      }
    >
      <section className="py-3">
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between font-semibold"
          onClick={() => setDishesOpen(!dishesOpen)}
          aria-expanded={dishesOpen}
        >
          <span>
            {fr.list.dishes}
            {data && data.entries.length > 0 ? ` (${data.entries.length})` : ''}
          </span>
          <span aria-hidden>{dishesOpen ? '▾' : '▸'}</span>
        </button>

        {dishesOpen ? (
          <div className="mt-2 space-y-2">
            {data?.entries.length === 0 ? (
              <p className="text-sm text-ink-muted">{fr.list.dishesEmpty}</p>
            ) : null}

            {data?.entries.map(({ entry, recipe }) => (
              <div
                key={entry.recipeId}
                className="flex items-center gap-2 rounded-xl border border-line bg-surface-raised p-2"
              >
                <Link to={`/recipes/${entry.recipeId}`} className="min-w-0 flex-1 truncate">
                  {recipe?.name ?? '—'}
                </Link>
                <Stepper
                  value={entry.servings}
                  label={fr.common.servings}
                  onChange={(servings) =>
                    void shoppingList.changeEntryServings(entry.recipeId, servings)
                  }
                />
                <button
                  type="button"
                  className="min-h-11 min-w-11 text-ink-muted"
                  aria-label={fr.common.delete}
                  onClick={() => void shoppingList.removeRecipe(entry.recipeId)}
                >
                  ×
                </button>
              </div>
            ))}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                className="min-h-12 flex-1 rounded-xl bg-accent font-semibold text-accent-ink"
                onClick={() => setGenerating(true)}
              >
                {fr.list.generate}
              </button>
              <Link
                to="/recipes"
                className="flex min-h-12 flex-1 items-center justify-center rounded-xl border border-line font-medium"
              >
                {fr.list.addRecipe}
              </Link>
            </div>
          </div>
        ) : null}
      </section>

      {data && data.lines.length === 0 ? (
        <EmptyState title={fr.list.empty} hint={fr.list.emptyHint} />
      ) : null}

      {byAisle.map(([aisle, lines]) => (
        <section key={aisle} className="pb-4">
          <h2 className="sticky top-[104px] z-10 bg-surface/95 py-2 text-sm font-semibold uppercase tracking-wide text-ink-muted backdrop-blur">
            {formatAisle(aisle)}
          </h2>
          <ul className="space-y-1">
            {lines.map((line) => (
              <li key={line.key}>
                <SwipeableRow
                  onSwipedAway={() => {
                    void shoppingList.removeLine(line.key)
                    toast({ message: fr.list.removed(line.label) })
                  }}
                >
                  <div className="flex items-center gap-3 rounded-xl bg-surface-raised px-3 py-2">
                    <input
                      type="checkbox"
                      checked={line.isChecked}
                      onChange={(event) =>
                        void shoppingList.toggleLineChecked(line.key, event.target.checked)
                      }
                      aria-label={line.label}
                      className="size-6 shrink-0 accent-[var(--color-accent)]"
                    />
                    <button
                      type="button"
                      className="min-h-11 min-w-0 flex-1 text-left"
                      onClick={() => setProvenance(line)}
                    >
                      <span
                        className={`block truncate ${line.isChecked ? 'text-ink-muted line-through' : ''}`}
                      >
                        {line.label}
                      </span>
                      <span className="block truncate text-sm text-ink-muted">
                        {line.quantities.length > 0
                          ? formatQuantities(line.quantities)
                          : fr.list.unspecifiedQuantity}
                      </span>
                    </button>
                    {line.addedQuantities.length > 0 ? (
                      <button
                        type="button"
                        className="min-h-11 shrink-0 rounded-full bg-accent px-2 text-xs font-semibold text-accent-ink"
                        onClick={() => void shoppingList.dismissQuantityBadge(line.key)}
                      >
                        {fr.list.added(formatQuantities(line.addedQuantities))}
                      </button>
                    ) : null}
                  </div>
                </SwipeableRow>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {data && data.totalCount > 0 ? (
        <button
          type="button"
          className="mb-6 min-h-12 w-full rounded-xl border border-line font-medium"
          onClick={() => setCompleting(true)}
        >
          {fr.list.complete}
        </button>
      ) : null}

      <GenerationSheet open={generating} onClose={() => setGenerating(false)} />

      <Sheet
        open={provenance !== null}
        title={provenance?.label ?? ''}
        onClose={() => setProvenance(null)}
      >
        {provenance?.sources.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.list.provenanceFree}</p>
        ) : (
          <ul className="space-y-2">
            {provenance?.sources.map((source, index) => (
              <li key={`${source.recipeId}-${index}`} className="flex justify-between gap-3">
                <span className="truncate">{source.recipeName}</span>
                <span className="shrink-0 text-ink-muted">
                  {source.quantity ? formatQuantity(source.quantity) : fr.list.unspecifiedQuantity}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <CompleteSheet open={completing} onClose={() => setCompleting(false)} view={data} />
    </Screen>
  )
}

function CompleteSheet(props: {
  open: boolean
  onClose: () => void
  view: ShoppingListView | undefined
}) {
  const shoppingList = useShoppingListService()
  const [logCooking, setLogCooking] = useState(true)
  const hasDishes = (props.view?.entries.length ?? 0) > 0

  return (
    <Sheet
      open={props.open}
      title={fr.list.completeTitle}
      onClose={props.onClose}
      footer={
        <button
          type="button"
          className="min-h-12 w-full rounded-xl bg-accent font-semibold text-accent-ink"
          onClick={() => {
            void shoppingList.completeShopping({ logCooking: hasDishes && logCooking })
            props.onClose()
          }}
        >
          {fr.list.complete}
        </button>
      }
    >
      <p className="text-sm text-ink-muted">{fr.list.completeExplain}</p>
      {hasDishes ? (
        <label className="mt-4 flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={logCooking}
            onChange={(event) => setLogCooking(event.target.checked)}
            className="size-6 accent-[var(--color-accent)]"
          />
          {fr.list.completeLogCooking}
        </label>
      ) : null}
    </Sheet>
  )
}

/**
 * The lines arrive sorted by aisle then alphabetically; ticked ones sink to the
 * bottom of their own aisle so the shop order still reads top to bottom (§8.1).
 */
function groupByAisle(
  lines: readonly AggregatedLine[],
): readonly (readonly [Aisle, AggregatedLine[]])[] {
  const groups = new Map<Aisle, AggregatedLine[]>()
  for (const line of lines) {
    const bucket = groups.get(line.aisle)
    if (bucket) bucket.push(line)
    else groups.set(line.aisle, [line])
  }
  for (const bucket of groups.values()) {
    bucket.sort((a, b) => Number(a.isChecked) - Number(b.isChecked))
  }
  return [...groups]
}

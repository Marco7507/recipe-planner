import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { ChevronDown, ListPlus, Plus, ShoppingBasket, Sparkles, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import type { ShoppingListView } from '../../application/services/shopping-list-service'
import { useCatalogService, useShoppingListService } from '../container-context'
import { Aisle } from '../../domain/model/aisle'
import type { AggregatedLine } from '../../domain/services/aggregate-shopping-list'
import { Button, IconButton } from '../components/button'
import { GenerationSheet } from '../components/generation-sheet'
import { EmptyState, Screen } from '../components/layout'
import { QuickAddField } from '../components/quick-add-field'
import { Sheet } from '../components/sheet'
import { Stepper } from '../components/stepper'
import { useToast } from '../components/toast'
import { formatAisle } from '../format/aisle-label'
import { formatQuantities } from '../format/quantity'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/** Liste (SPEC.md §8.1) — the default screen. */

export function ListPage() {
  const shoppingList = useShoppingListService()
  const catalog = useCatalogService()

  const view = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])

  const [dishesOpen, setDishesOpen] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [completing, setCompleting] = useState(false)

  const data = view.data
  const byAisle = useMemo(() => groupByAisle(data?.lines ?? []), [data?.lines])
  const hasLines = (data?.lines.length ?? 0) > 0

  return (
    <Screen
      title={fr.list.title}
      actions={
        hasLines ? (
          <span className="shrink-0 rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-ink-muted tabular-nums">
            {fr.list.counter(data?.checkedCount ?? 0, data?.totalCount ?? 0)}
          </span>
        ) : null
      }
      sticky={
        <QuickAddField
          ingredients={ingredients.data ?? []}
          onSubmit={(text) => void shoppingList.addFreeItem(text)}
        />
      }
    >
      <DishesSection
        view={data}
        open={dishesOpen}
        onToggle={() => setDishesOpen(!dishesOpen)}
        onGenerate={() => setGenerating(true)}
      />

      {data && !hasLines ? (
        <EmptyState
          icon={<ShoppingBasket size={26} />}
          title={fr.list.empty}
          hint={fr.list.emptyHint}
        />
      ) : null}

      {byAisle.map(([aisle, lines]) => (
        <section key={aisle} className="pb-5">
          <h2 className="sticky top-[124px] z-10 -mx-4 bg-surface/90 px-4 py-2 text-xs font-semibold tracking-[0.08em] text-ink-faint uppercase backdrop-blur">
            {formatAisle(aisle)}
          </h2>

          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {lines.map((line) => (
                <LineRow
                  key={line.key}
                  line={line}
                  onToggle={() => void shoppingList.toggleLineChecked(line.key, !line.isChecked)}
                  onRemove={() => void shoppingList.removeLine(line.key)}
                  onDismissBadge={() => void shoppingList.dismissQuantityBadge(line.key)}
                />
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ))}

      {hasLines ? (
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          className="mb-6"
          onClick={() => setCompleting(true)}
        >
          {fr.list.complete}
        </Button>
      ) : null}

      <GenerationSheet open={generating} onClose={() => setGenerating(false)} />
      <CompleteSheet open={completing} onClose={() => setCompleting(false)} view={data} />
    </Screen>
  )
}

/**
 * One shopping line. Tapping anywhere on it ticks it — that is the only thing
 * you do with a line while standing in a shop — and the whole row then slides
 * to the bottom of its aisle, which is what `layout` animates.
 */
function LineRow(props: {
  line: AggregatedLine
  onToggle: () => void
  onRemove: () => void
  onDismissBadge: () => void
}) {
  const { line } = props
  const toast = useToast()

  const sources = line.sources.map((source) => source.recipeName)
  const uniqueSources = [...new Set(sources)]

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -24, height: 0, marginBottom: 0 }}
      transition={{ layout: { type: 'spring', stiffness: 380, damping: 34 }, duration: 0.2 }}
    >
      <div
        className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${
          line.isChecked
            ? 'border-transparent bg-surface-sunken'
            : 'border-line bg-surface-raised shadow-sm'
        }`}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={line.isChecked}
          aria-label={line.label}
          onClick={props.onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
              line.isChecked ? 'border-success bg-success text-white' : 'border-line-strong'
            }`}
          >
            <AnimatePresence>
              {line.isChecked ? (
                <motion.svg
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </motion.svg>
              ) : null}
            </AnimatePresence>
          </span>

          <span className="min-w-0 flex-1">
            <span
              className={`block truncate font-medium transition-colors ${
                line.isChecked ? 'text-ink-faint line-through' : ''
              }`}
            >
              {line.label}
            </span>

            <span className="block truncate text-sm text-ink-muted">
              {line.quantities.length > 0
                ? formatQuantities(line.quantities)
                : fr.list.unspecifiedQuantity}
              {uniqueSources.length > 0 ? (
                <span className="text-ink-faint"> · {uniqueSources.join(', ')}</span>
              ) : null}
            </span>
          </span>
        </button>

        {line.addedQuantities.length > 0 ? (
          <button
            type="button"
            onClick={props.onDismissBadge}
            className="shrink-0 rounded-full bg-accent-soft px-2 py-1 text-xs font-semibold text-accent-soft-ink tabular-nums"
          >
            {fr.list.added(formatQuantities(line.addedQuantities))}
          </button>
        ) : null}

        <IconButton
          label={`${fr.common.delete} ${line.label}`}
          onClick={() => {
            props.onRemove()
            toast({ message: fr.list.removed(line.label) })
          }}
          className="size-10 text-ink-faint hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={17} />
        </IconButton>
      </div>
    </motion.li>
  )
}

/** The collapsible "Plats" section, with the two actions that fill the list. */
function DishesSection(props: {
  view: ShoppingListView | undefined
  open: boolean
  onToggle: () => void
  onGenerate: () => void
}) {
  const shoppingList = useShoppingListService()
  const entries = props.view?.entries ?? []

  return (
    <section className="py-4">
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between rounded-xl text-left"
        onClick={props.onToggle}
        aria-expanded={props.open}
      >
        <span className="font-display text-lg font-semibold">
          {fr.list.dishes}
          {entries.length > 0 ? (
            <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 align-middle text-xs font-semibold text-accent-soft-ink">
              {entries.length}
            </span>
          ) : null}
        </span>

        <motion.span animate={{ rotate: props.open ? 0 : -90 }} className="text-ink-faint">
          <ChevronDown size={20} />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {props.open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-2 pt-2">
              {entries.length === 0 ? (
                <p className="py-1 text-sm text-ink-muted">{fr.list.dishesEmpty}</p>
              ) : null}

              <AnimatePresence initial={false}>
                {entries.map(({ entry, recipe }) => (
                  <motion.div
                    key={entry.recipeId}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 rounded-2xl border border-line bg-surface-raised p-2 pl-3 shadow-sm"
                  >
                    <Link
                      to={`/recipes/${entry.recipeId}`}
                      className="min-w-0 flex-1 truncate font-medium hover:text-accent"
                    >
                      {recipe?.name ?? '—'}
                    </Link>

                    <Stepper
                      value={entry.servings}
                      label={fr.common.servings}
                      onChange={(servings) =>
                        void shoppingList.changeEntryServings(entry.recipeId, servings)
                      }
                    />

                    <IconButton
                      label={`${fr.common.delete} ${recipe?.name ?? ''}`}
                      onClick={() => void shoppingList.removeRecipe(entry.recipeId)}
                      className="size-10 text-ink-faint hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </motion.div>
                ))}
              </AnimatePresence>

              {/* Stacked, not side by side: "Ajouter une recette" wraps onto
                  three lines in a half-width button on a phone. */}
              <div className="flex flex-col gap-2 pt-1">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Sparkles size={17} />}
                  onClick={props.onGenerate}
                >
                  {fr.list.generate}
                </Button>

                <Link to="/recipes" className="block">
                  <Button
                    variant="secondary"
                    size="lg"
                    fullWidth
                    icon={<ListPlus size={17} />}
                    tabIndex={-1}
                  >
                    {fr.list.addRecipe}
                  </Button>
                </Link>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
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

  const complete = () => {
    void shoppingList.completeShopping({ logCooking: hasDishes && logCooking })
    props.onClose()
  }

  return (
    <Sheet
      open={props.open}
      title={fr.list.completeTitle}
      onClose={props.onClose}
      footer={
        <Button variant="primary" size="lg" fullWidth icon={<Plus size={17} />} onClick={complete}>
          {fr.list.complete}
        </Button>
      }
    >
      <p className="text-sm text-ink-muted">{fr.list.completeExplain}</p>

      {hasDishes ? (
        <label className="mt-4 flex min-h-12 items-center gap-3 rounded-xl bg-surface-sunken px-3">
          <input
            type="checkbox"
            checked={logCooking}
            onChange={(event) => setLogCooking(event.target.checked)}
            className="size-5"
          />
          <span className="text-sm">{fr.list.completeLogCooking}</span>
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

    if (bucket) {
      bucket.push(line)
    } else {
      groups.set(line.aisle, [line])
    }
  }

  for (const bucket of groups.values()) {
    bucket.sort((a, b) => Number(a.isChecked) - Number(b.isChecked))
  }

  return [...groups]
}

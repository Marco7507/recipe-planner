import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Plus, ShoppingBasket } from 'lucide-react'
import type {
  ShoppingListLine,
  ShoppingListView,
} from '../../application/services/shopping-list-view'
import { useCatalogService, useShoppingListService } from '../container-context'
import { Button } from '../components/button'
import { GenerationSheet } from '../components/generation-sheet'
import { DishesSection } from '../components/dishes-section'
import { EmptyState, Screen } from '../components/layout'
import { ShoppingLineRow } from '../components/shopping-line-row'
import { QuickAddField } from '../components/quick-add-field'
import { Sheet } from '../components/sheet'
import { useToast } from '../components/toast'
import { formatAisle } from '../format/aisle-label'
import { groupByAisle } from '../lines'
import { buzzDone, buzzTick } from '../haptics'
import { fr } from '../i18n/fr'
import { useListTab } from '../list-tab-context'
import { useSubscribable } from '../hooks/use-subscribable'
import { TestId } from '../test-ids'

/** Liste (SPEC.md §8.1) — the default screen. */

export function ListPage() {
  const shoppingList = useShoppingListService()
  const catalog = useCatalogService()
  const toast = useToast()
  const listTab = useListTab()

  const view = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])

  const [dishesOpen, setDishesOpen] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [completing, setCompleting] = useState(false)

  const data = view.data
  const byAisle = useMemo(() => groupByAisle(data?.lines ?? []), [data?.lines])
  const hasLines = (data?.lines.length ?? 0) > 0
  // A dish with no ingredient yet (only its name, §1.1) still makes a list
  // worth completing — otherwise it could never count in the statistics.
  const hasContent = hasLines || (data?.entries.length ?? 0) > 0

  const toggleLine = async (line: ShoppingListLine) => {
    const isLast =
      !line.isChecked && data !== undefined && data.checkedCount + 1 === data.totalCount

    if (isLast) {
      buzzDone()
    } else {
      buzzTick()
    }

    await shoppingList.toggleLineChecked(line.key, !line.isChecked)

    if (isLast) {
      listTab.celebrate()
      toast({ message: fr.list.allChecked })
    }
  }

  const removeLine = async (key: string, label: string) => {
    const removed = await shoppingList.removeLine(key)

    if (!removed) {
      return
    }

    toast({
      message: fr.list.removed(label),
      actionLabel: fr.common.undo,
      onAction: () => void shoppingList.restoreLine(removed),
    })
  }

  return (
    <Screen
      title={fr.list.title}
      actions={
        hasLines ? (
          <span
            className="shrink-0 rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-ink-muted tabular-nums"
            data-testid={TestId.ShoppingCounter}
          >
            {fr.list.counter(data?.checkedCount ?? 0, data?.totalCount ?? 0)}
          </span>
        ) : null
      }
      sticky={
        <>
          <QuickAddField
            ingredients={ingredients.data ?? []}
            settings={settings.data}
            onSubmit={(text) => void shoppingList.addFreeItem(text)}
          />

          {/* The counter in the header says the same in figures. */}
          {hasLines ? (
            <motion.div
              aria-hidden
              className="absolute inset-x-0 -bottom-px h-0.75 origin-left bg-success"
              initial={false}
              animate={{ scaleX: (data?.checkedCount ?? 0) / (data?.totalCount ?? 1) }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            />
          ) : null}
        </>
      }
    >
      <DishesSection
        view={data}
        open={dishesOpen}
        onToggle={() => setDishesOpen(!dishesOpen)}
        onGenerate={() => setGenerating(true)}
      />

      {data && !hasContent ? (
        <EmptyState
          icon={<ShoppingBasket size={26} />}
          title={fr.list.empty}
          hint={fr.list.emptyHint}
        />
      ) : null}

      {byAisle.map(([aisle, lines]) => (
        <section key={aisle} data-testid={TestId.AisleSection} className="pb-5">
          <h2 className="sticky top-(--header-height) z-10 -mx-4 bg-surface/90 px-4 py-2 text-xs font-semibold tracking-[0.08em] wrap-break-word text-ink-faint uppercase backdrop-blur">
            {formatAisle(aisle, settings.data)}
          </h2>

          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {lines.map((line) => (
                <ShoppingLineRow
                  key={line.key}
                  line={line}
                  onToggle={() => void toggleLine(line)}
                  onRemove={() => void removeLine(line.key, line.label)}
                  onDismissBadge={() => void shoppingList.dismissQuantityBadge(line.key)}
                />
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ))}

      {hasContent ? (
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          className="mb-6"
          onClick={() => setCompleting(true)}
          data-testid={TestId.CompleteShopping}
        >
          {fr.list.complete}
        </Button>
      ) : null}

      <GenerationSheet open={generating} onClose={() => setGenerating(false)} />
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
  const toast = useToast()
  const [logCooking, setLogCooking] = useState(true)
  const [saving, setSaving] = useState(false)
  const hasDishes = (props.view?.entries.length ?? 0) > 0

  const complete = async () => {
    if (saving) {
      return
    }

    setSaving(true)

    try {
      await shoppingList.completeShopping({ logCooking: hasDishes && logCooking })
      props.onClose()
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={props.open}
      title={fr.list.completeTitle}
      onClose={props.onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Plus size={17} />}
          disabled={saving}
          onClick={() => void complete()}
          data-testid={TestId.CompleteShoppingConfirm}
        >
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
            disabled={saving}
            onChange={(event) => setLogCooking(event.target.checked)}
            className="size-5"
          />
          <span className="text-sm">{fr.list.completeLogCooking}</span>
        </label>
      ) : null}
    </Sheet>
  )
}

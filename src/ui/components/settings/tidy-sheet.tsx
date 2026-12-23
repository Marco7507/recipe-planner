import { AnimatePresence, motion } from 'motion/react'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useCatalogService } from '../../container-context'
import { availableAisle, DEFAULT_AISLE_ORDER, type AisleId } from '../../../domain/model/aisle'
import type { IngredientId } from '../../../domain/model/identifiers'
import type { Ingredient } from '../../../domain/model/ingredient'
import { formatAisle } from '../../format/aisle-label'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Button, IconButton } from '../button'
import { useToast } from '../toast'
import { Sheet } from '../sheet'
import { IngredientNameForm } from './ingredient-name-form'
import type { SettingsSheetProps } from './sheet-props'

/**
 * "Ranger mes ingrédients" — the deferred half of §1.1: one tap per item, the
 * aisle already suggested, never a nag.
 *
 * A tap moves on to the next ingredient at once, without waiting for the write
 * to come back through the database: waiting left the same ingredient on
 * screen for a moment, so the next tap filed it a second time or — once it did
 * change under the finger — filed the following one without it being read.
 * The short transition between two ingredients absorbs an accidental double
 * tap for the same reason.
 */
export function TidySheet(props: SettingsSheetProps) {
  return (
    <Sheet open={props.open} title={fr.settings.tidy} onClose={props.onClose}>
      <TidyRun />
    </Sheet>
  )
}

function TidyRun() {
  const catalog = useCatalogService()
  const toast = useToast()
  const toTidy = useSubscribable(() => catalog.observeIngredientsToTidy(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])

  const [editingId, setEditingId] = useState<IngredientId | null>(null)

  // Filed, deleted or merged into another: either way, done with.
  const [filed, setFiled] = useState<ReadonlySet<IngredientId>>(new Set())

  // The run is mounted inside the sheet, so passing never changes the catalogue
  // and the next opening offers the skipped ingredients again.
  const [skipped, setSkipped] = useState<ReadonlySet<IngredientId>>(new Set())
  const pending = (toTidy.data ?? []).filter(
    (ingredient) => !filed.has(ingredient.id) && !skipped.has(ingredient.id),
  )
  const hasSkipped = toTidy.data?.some((ingredient) => skipped.has(ingredient.id))
  const current = pending[0]
  const aisles = settings.data?.aisleOrder ?? DEFAULT_AISLE_ORDER
  const selected = current && availableAisle(current.aisle, aisles)

  // No toast: it would sit on the aisles of the next ingredient.
  const leave = (ingredient: Ingredient) => {
    setFiled((previous) => new Set(previous).add(ingredient.id))
    setEditingId(null)
  }

  const file = (ingredient: Ingredient, aisle: AisleId) => {
    setFiled((previous) => new Set(previous).add(ingredient.id))

    void catalog.confirmIngredientAisle(ingredient.id, aisle).catch(() => {
      toast({ message: fr.common.error })
      setFiled((previous) => {
        const next = new Set(previous)
        next.delete(ingredient.id)
        return next
      })
    })
  }

  if (toTidy.isLoading || settings.isLoading) {
    return null
  }

  return (
    <>
      {editingId === null ? (
        <p className="mb-4 text-sm text-ink-muted">{fr.settings.tidyExplain}</p>
      ) : null}

      <AnimatePresence mode="wait" initial={false}>
        {!current ? (
          <motion.p
            key="done"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="py-8 text-center"
          >
            {hasSkipped ? fr.settings.tidySkipped : fr.settings.tidyDone}
          </motion.p>
        ) : (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24, pointerEvents: 'none' }}
            transition={{ duration: 0.16 }}
          >
            {editingId === current.id ? (
              <IngredientNameForm
                ingredient={current}
                canDelete
                onClose={() => setEditingId(null)}
                onGone={() => leave(current)}
              />
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-xl font-semibold wrap-break-word">
                      {current.name}
                    </p>
                    <p className="mt-1 text-sm text-ink-muted">
                      {fr.settings.tidyCount(pending.length)}
                    </p>
                  </div>
                  <IconButton
                    className="-mr-2 ml-auto"
                    label={fr.settings.ingredientEditLabel(current.name)}
                    onClick={() => setEditingId(current.id)}
                  >
                    <Pencil size={18} />
                  </IconButton>
                  <Button
                    className="shrink-0"
                    onClick={() => setSkipped((previous) => new Set(previous).add(current.id))}
                  >
                    {fr.settings.tidySkip}
                  </Button>
                </div>

                <ul className="mt-4 grid grid-cols-2 gap-2">
                  {aisles.map((aisle) => (
                    <li key={aisle}>
                      <button
                        type="button"
                        aria-pressed={aisle === selected}
                        className={`min-h-12 w-full rounded-xl border px-2 py-1 text-sm wrap-break-word transition-colors active:scale-[0.98] ${
                          aisle === selected
                            ? 'border-accent bg-accent text-accent-ink'
                            : 'border-line hover:bg-surface-sunken'
                        }`}
                        onClick={() => file(current, aisle)}
                      >
                        {formatAisle(aisle, settings.data)}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ListPlus, Sparkles, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import type { ShoppingListView } from '../../application/services/shopping-list-view'
import { useShoppingListService } from '../container-context'
import { Button, ButtonLink, IconButton } from './button'
import { Stepper } from './stepper'
import { fr } from '../i18n/fr'
import { TestId } from '../test-ids'

/** The collapsible "Plats" section, with the two actions that fill the list. */
export function DishesSection(props: {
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
        data-testid={TestId.DishesToggle}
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
                    data-testid={TestId.DishRow}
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
                  data-testid={TestId.GenerateDishes}
                >
                  {fr.list.generate}
                </Button>

                <ButtonLink
                  to="/recipes"
                  data-testid={TestId.AddRecipeLink}
                  variant="secondary"
                  size="lg"
                  fullWidth
                  icon={<ListPlus size={17} aria-hidden="true" />}
                >
                  {fr.list.addRecipe}
                </ButtonLink>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  )
}

import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { BookOpen, ClipboardPaste, Files, Link2, Plus, Search, X } from 'lucide-react'
import { Link } from 'react-router'
import { useCatalogService, useRecipeService, useShoppingListService } from '../container-context'
import { matchesTagFilter } from '../../domain/model/tag'
import { matchesSearch, searchableWords, searchWords } from '../../domain/services/match-search'
import { IconButton } from '../components/button'
import { BulkImportSheet } from '../components/bulk-import-sheet'
import { ImportSheet } from '../components/import-sheet'
import {
  RecipeFilterBar,
  RecipeFiltersSheet,
  Sort,
  useRecipeFilters,
} from '../components/recipe-filters'
import { EmptyState, Screen } from '../components/layout'
import { RecentShoppingSection } from '../components/recent-shopping-section'
import { RecipeThumb } from '../components/recipe-thumb'
import { useToast } from '../components/toast'
import { formatDuration, formatRelativeDate } from '../format/date'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { TestId } from '../test-ids'

/** Recettes (SPEC.md §8.3). */

export function RecipesPage() {
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()
  const shoppingList = useShoppingListService()
  const toast = useToast()

  const cards = useSubscribable(() => recipeBook.observeCatalog(), [recipeBook])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const activeList = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])

  const [filters, setFilters] = useRecipeFilters()
  const { search, sort, tags, maxDuration } = filters
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [importing, setImporting] = useState<'url' | 'paste' | null>(null)
  const [importingMany, setImportingMany] = useState(false)

  // Path A of §7 needs a proxy; path B — pasting — never does.
  const canImportFromUrl = (settings.data?.importProxyUrl ?? '').trim() !== ''

  // Searching by ingredient is what makes a recipe book usable when you have
  // half a cauliflower to use up.
  const wordsByRecipe = useMemo(() => {
    const namesById = new Map((ingredients.data ?? []).map((item) => [item.id, item.name]))

    return new Map(
      (cards.data ?? []).map(({ recipe }) => [
        recipe.id,
        searchableWords([
          recipe.name,
          ...recipe.lines.map((line) => namesById.get(line.ingredientId) ?? ''),
        ]),
      ]),
    )
  }, [cards.data, ingredients.data])

  const visible = useMemo(() => {
    const wanted = searchWords(search)

    const filtered = (cards.data ?? []).filter((card) => {
      if (!matchesTagFilter(card.recipe.tags, tags)) {
        return false
      }

      // A recipe with no time given cannot be said to be quick.
      if (
        maxDuration !== null &&
        (card.recipe.durationMinutes === null || card.recipe.durationMinutes > maxDuration)
      ) {
        return false
      }

      return matchesSearch(wordsByRecipe.get(card.recipe.id) ?? [], wanted)
    })

    const sorted = [...filtered]

    if (sort === Sort.Recent) {
      sorted.sort((a, b) => b.recipe.createdAt - a.recipe.createdAt)
    }

    if (sort === Sort.NeverCooked) {
      sorted.sort((a, b) => (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0))
    }

    return sorted
  }, [cards.data, wordsByRecipe, search, sort, tags, maxDuration])

  const now = Date.now()

  const onList = useMemo(
    () => new Set((activeList.data?.entries ?? []).map((item) => item.entry.recipeId)),
    [activeList.data],
  )

  // A dish already on the list stays as it is: the card has no servings to
  // change it to, so saying "added" would be a lie.
  const addToList = async (recipeId: string, name: string) => {
    if (onList.has(recipeId)) {
      toast({ message: `${name} · ${fr.recipes.alreadyOnList}` })
      return
    }

    try {
      await shoppingList.addRecipe(recipeId)
      toast({ message: `${name} · ${fr.recipes.addedToList}` })
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
    }
  }

  const hasRecipes = (cards.data ?? []).length > 0

  return (
    <Screen
      title={fr.recipes.title}
      sticky={
        <RecipeFilterBar
          filters={filters}
          onChange={setFilters}
          onOpenPanel={() => setFiltersOpen(true)}
        />
      }
    >
      <RecentShoppingSection />

      {cards.data !== undefined && !hasRecipes ? (
        <EmptyState
          icon={<BookOpen size={26} />}
          title={fr.recipes.empty}
          hint={fr.recipes.emptyHint}
        />
      ) : null}

      {hasRecipes && visible.length > 0 ? (
        <p className="pt-3 text-sm text-ink-muted">{fr.recipes.count(visible.length)}</p>
      ) : null}

      {hasRecipes && visible.length === 0 ? (
        <EmptyState icon={<Search size={26} />} title={fr.recipes.noResults} />
      ) : null}

      <ul className="space-y-2.5 py-3">
        <AnimatePresence initial={false}>
          {visible.map((card) => (
            <motion.li
              key={card.recipe.id}
              data-testid={TestId.RecipeCard}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-3 rounded-2xl border border-line bg-surface-raised p-2.5 shadow-sm transition-shadow hover:shadow-card"
            >
              <Link
                to={`/recipes/${card.recipe.id}`}
                data-testid={TestId.RecipeCardLink}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <RecipeThumb recipe={card.recipe} size={56} />

                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-base font-semibold">
                    {card.recipe.name}
                  </span>
                  <span className="block truncate text-sm text-ink-muted">
                    {[
                      formatDuration(card.recipe.durationMinutes),
                      card.lastCookedAt === null
                        ? fr.recipes.neverCooked
                        : fr.recipes.lastCooked(formatRelativeDate(card.lastCookedAt, now)),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </Link>

              <IconButton
                label={`${fr.recipes.addToList} — ${card.recipe.name}`}
                variant="soft"
                data-testid={TestId.RecipeCardAdd}
                onClick={() => void addToList(card.recipe.id, card.recipe.name)}
              >
                <Plus size={19} strokeWidth={2.5} />
              </IconButton>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <div
        className="fixed inset-x-0 z-20 mx-auto flex max-w-xl flex-col items-end gap-2 px-4"
        style={{ bottom: 'calc(92px + env(safe-area-inset-bottom))' }}
      >
        <AnimatePresence>
          {menuOpen ? (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="flex w-60 flex-col items-stretch gap-1 rounded-2xl border border-line bg-surface-overlay p-1.5 shadow-float"
            >
              <Link
                to="/recipes/new"
                data-testid={TestId.RecipeMenuNew}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 hover:bg-surface-sunken"
                onClick={() => setMenuOpen(false)}
              >
                <Plus size={17} className="text-ink-faint" />
                {fr.recipes.new}
              </Link>

              <button
                type="button"
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left hover:bg-surface-sunken disabled:opacity-40"
                disabled={!canImportFromUrl}
                title={canImportFromUrl ? undefined : fr.import.failures['no-proxy-configured']}
                onClick={() => {
                  setMenuOpen(false)
                  setImporting('url')
                }}
              >
                <Link2 size={17} className="text-ink-faint" />
                {fr.recipes.importUrl}
              </button>

              <button
                type="button"
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left hover:bg-surface-sunken"
                onClick={() => {
                  setMenuOpen(false)
                  setImporting('paste')
                }}
              >
                <ClipboardPaste size={17} className="text-ink-faint" />
                {fr.recipes.importPaste}
              </button>

              <button
                type="button"
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left hover:bg-surface-sunken"
                data-testid={TestId.RecipeMenuImportMany}
                onClick={() => {
                  setMenuOpen(false)
                  setImportingMany(true)
                }}
              >
                <Files size={17} className="text-ink-faint" />
                {fr.recipes.importMany}
              </button>

              {canImportFromUrl ? null : (
                <p className="px-3 pt-1 pb-2 text-xs text-ink-faint">
                  {fr.import.failures['no-proxy-configured']}
                </p>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>

        <motion.button
          type="button"
          aria-label={menuOpen ? fr.common.close : fr.recipes.new}
          aria-expanded={menuOpen}
          data-testid={TestId.RecipeMenuToggle}
          whileTap={{ scale: 0.92 }}
          className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-float"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <motion.span animate={{ rotate: menuOpen ? 45 : 0 }} className="flex">
            {menuOpen ? <X size={24} /> : <Plus size={24} strokeWidth={2.6} />}
          </motion.span>
        </motion.button>
      </div>

      <RecipeFiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onChange={setFilters}
        resultCount={visible.length}
      />
      <ImportSheet mode={importing} onClose={() => setImporting(null)} />
      <BulkImportSheet
        open={importingMany}
        onClose={() => setImportingMany(false)}
        existingNames={(cards.data ?? []).map((card) => card.recipe.name)}
      />
    </Screen>
  )
}

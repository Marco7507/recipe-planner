import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { BookOpen, ClipboardPaste, Files, Link2, Plus, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { useCatalogService, useRecipeService, useShoppingListService } from '../container-context'
import {
  DIET_TAGS,
  FAMILY_TAGS,
  matchesTagFilter,
  OCCASION_TAGS,
  Tag,
  TYPE_TAGS,
} from '../../domain/model/tag'
import { matchKey } from '../../domain/text'
import { IconButton } from '../components/button'
import { Chip } from '../components/chip'
import { BulkImportSheet } from '../components/bulk-import-sheet'
import { ImportSheet } from '../components/import-sheet'
import { EmptyState, Screen } from '../components/layout'
import { RecipeThumb } from '../components/recipe-thumb'
import { useToast } from '../components/toast'
import { formatDuration, formatRelativeDate } from '../format/date'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/** Recettes (SPEC.md §8.3). */

enum Sort {
  Alphabetical = 'alphabetical',
  Recent = 'recent',
  NeverCooked = 'never-cooked',
}

const SORTS: readonly (readonly [Sort, string])[] = [
  [Sort.Alphabetical, fr.recipes.sortAlphabetical],
  [Sort.Recent, fr.recipes.sortRecent],
  [Sort.NeverCooked, fr.recipes.sortNeverCooked],
]

const FILTERS: readonly Tag[] = [...TYPE_TAGS, ...DIET_TAGS, ...OCCASION_TAGS, ...FAMILY_TAGS]

/** "Ready in at most…", in minutes. */
const MAX_DURATIONS: readonly number[] = [15, 30, 45, 60]

const SORT_VALUES: readonly string[] = Object.values(Sort)
const TAG_VALUES: readonly string[] = Object.values(Tag)

interface Filters {
  readonly search: string
  readonly sort: Sort
  readonly tags: readonly Tag[]
  readonly maxDuration: number | null
}

/**
 * The search, sort and filters live in the URL rather than in the screen's
 * state. Opening a recipe unmounts this screen, and coming back used to start
 * from scratch; with the URL as the source of truth, Back returns to exactly
 * the list that was left — and a filtered list can be bookmarked.
 */
function useFilters(): [Filters, (patch: Partial<Filters>) => void] {
  const [params, setParams] = useSearchParams()

  const sortParam = params.get('sort') ?? ''
  const maxParam = Number(params.get('max'))

  const filters: Filters = {
    search: params.get('q') ?? '',
    sort: SORT_VALUES.includes(sortParam) ? (sortParam as Sort) : Sort.Alphabetical,
    tags: (params.get('tags') ?? '')
      .split(',')
      .filter((tag): tag is Tag => TAG_VALUES.includes(tag)),
    maxDuration: MAX_DURATIONS.includes(maxParam) ? maxParam : null,
  }

  const update = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch }
    const search = new URLSearchParams()

    if (next.search !== '') {
      search.set('q', next.search)
    }

    if (next.sort !== Sort.Alphabetical) {
      search.set('sort', next.sort)
    }

    if (next.tags.length > 0) {
      search.set('tags', next.tags.join(','))
    }

    if (next.maxDuration !== null) {
      search.set('max', String(next.maxDuration))
    }

    // Replaced, not pushed: Back leaves the screen, it does not undo a chip.
    setParams(search, { replace: true, preventScrollReset: true })
  }

  return [filters, update]
}

export function RecipesPage() {
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()
  const shoppingList = useShoppingListService()
  const toast = useToast()

  const cards = useSubscribable(() => recipeBook.observeCatalog(), [recipeBook])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const activeList = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])

  const [filters, setFilters] = useFilters()
  const { search, sort, tags, maxDuration } = filters
  const activeFilters = tags.length + (maxDuration === null ? 0 : 1)
  const [menuOpen, setMenuOpen] = useState(false)
  const [importing, setImporting] = useState<'url' | 'paste' | null>(null)
  const [importingMany, setImportingMany] = useState(false)

  // Path A of §7 needs a proxy; path B — pasting — never does.
  const canImportFromUrl = (settings.data?.importProxyUrl ?? '').trim() !== ''

  const namesById = useMemo(
    () => new Map((ingredients.data ?? []).map((item) => [item.id, matchKey(item.name)])),
    [ingredients.data],
  )

  const visible = useMemo(() => {
    const needle = matchKey(search)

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

      if (needle === '') {
        return true
      }

      if (matchKey(card.recipe.name).includes(needle)) {
        return true
      }

      // Searching by ingredient is what makes a recipe book usable when you
      // have half a cauliflower to use up.
      return card.recipe.lines.some((line) => namesById.get(line.ingredientId)?.includes(needle))
    })

    const sorted = [...filtered]

    if (sort === Sort.Recent) {
      sorted.sort((a, b) => b.recipe.createdAt - a.recipe.createdAt)
    }

    if (sort === Sort.NeverCooked) {
      sorted.sort((a, b) => (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0))
    }

    return sorted
  }, [cards.data, namesById, search, sort, tags, maxDuration])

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
        <div className="space-y-2.5 px-4 pb-3">
          <div className="relative flex items-center">
            <Search size={18} className="pointer-events-none absolute left-4 text-ink-faint" />

            <input
              value={search}
              onChange={(event) => setFilters({ search: event.target.value })}
              placeholder={fr.recipes.searchPlaceholder}
              aria-label={fr.recipes.searchPlaceholder}
              type="search"
              className="min-h-12 w-full rounded-2xl border border-line bg-surface-raised pr-4 pl-11 shadow-sm outline-none placeholder:text-ink-faint focus:border-accent focus:ring-4 focus:ring-accent/12"
            />
          </div>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {SORTS.map(([value, label]) => (
              <Chip
                key={value}
                selected={sort === value}
                onClick={() => setFilters({ sort: value })}
              >
                {label}
              </Chip>
            ))}

            <span className="my-1 w-px shrink-0 bg-line" aria-hidden />

            {MAX_DURATIONS.map((minutes) => (
              <Chip
                key={minutes}
                selected={maxDuration === minutes}
                onClick={() =>
                  setFilters({ maxDuration: maxDuration === minutes ? null : minutes })
                }
              >
                {fr.recipes.maxDuration(formatDuration(minutes))}
              </Chip>
            ))}

            <span className="my-1 w-px shrink-0 bg-line" aria-hidden />

            {FILTERS.map((tag) => (
              <Chip
                key={tag}
                selected={tags.includes(tag)}
                onClick={() =>
                  setFilters({
                    tags: tags.includes(tag) ? tags.filter((item) => item !== tag) : [...tags, tag],
                  })
                }
              >
                {formatTag(tag)}
              </Chip>
            ))}
          </div>

          {/* The chips that are on may be scrolled out of sight: say so. */}
          {activeFilters > 0 ? (
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-muted">{fr.recipes.activeFilters(activeFilters)}</span>
              <button
                type="button"
                className="min-h-9 rounded-lg px-2 font-medium text-accent hover:bg-accent-soft"
                onClick={() => setFilters({ tags: [], maxDuration: null })}
              >
                {fr.recipes.clearFilters}
              </button>
            </div>
          ) : null}
        </div>
      }
    >
      {cards.data !== undefined && !hasRecipes ? (
        <EmptyState
          icon={<BookOpen size={26} />}
          title={fr.recipes.empty}
          hint={fr.recipes.emptyHint}
        />
      ) : null}

      {hasRecipes && visible.length === 0 ? (
        <EmptyState icon={<Search size={26} />} title={fr.recipes.noResults} />
      ) : null}

      <ul className="space-y-2.5 py-3">
        <AnimatePresence initial={false}>
          {visible.map((card) => (
            <motion.li
              key={card.recipe.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-3 rounded-2xl border border-line bg-surface-raised p-2.5 shadow-sm transition-shadow hover:shadow-card"
            >
              <Link
                to={`/recipes/${card.recipe.id}`}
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
          whileTap={{ scale: 0.92 }}
          className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-float"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <motion.span animate={{ rotate: menuOpen ? 45 : 0 }} className="flex">
            {menuOpen ? <X size={24} /> : <Plus size={24} strokeWidth={2.6} />}
          </motion.span>
        </motion.button>
      </div>

      <ImportSheet mode={importing} onClose={() => setImporting(null)} />
      <BulkImportSheet
        open={importingMany}
        onClose={() => setImportingMany(false)}
        existingNames={(cards.data ?? []).map((card) => card.recipe.name)}
      />
    </Screen>
  )
}

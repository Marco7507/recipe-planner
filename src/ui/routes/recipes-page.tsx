import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCatalogService, useRecipeService } from '../container-context'
import { matchesTagFilter, type Tag } from '../../domain/model/tag'
import { DIET_TAGS, FAMILY_TAGS, OCCASION_TAGS, TYPE_TAGS } from '../../domain/model/tag'
import { matchKey } from '../../domain/text'
import { EmptyState, Screen } from '../components/layout'
import { ImportSheet } from '../components/import-sheet'
import { RecipeThumb } from '../components/recipe-thumb'
import { formatDuration, formatRelativeDate } from '../format/date'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/** Recettes (SPEC.md §8.3). */

type Sort = 'alphabetical' | 'recent' | 'never-cooked'

const SORTS: readonly (readonly [Sort, string])[] = [
  ['alphabetical', fr.recipes.sortAlphabetical],
  ['recent', fr.recipes.sortRecent],
  ['never-cooked', fr.recipes.sortNeverCooked],
]

const FILTERS: readonly Tag[] = [...TYPE_TAGS, ...DIET_TAGS, ...OCCASION_TAGS, ...FAMILY_TAGS]

export function RecipesPage() {
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()

  const cards = useSubscribable(() => recipeBook.observeCatalog(), [recipeBook])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])

  // Path A of §7 needs a proxy; path B — pasting — never does.
  const canImportFromUrl = (settings.data?.importProxyUrl ?? '').trim() !== ''

  const [search, setSearch] = useState('')
  const [tags, setTags] = useState<readonly Tag[]>([])
  const [sort, setSort] = useState<Sort>('alphabetical')
  const [menuOpen, setMenuOpen] = useState(false)
  const [importing, setImporting] = useState<'url' | 'paste' | null>(null)

  const namesById = useMemo(
    () => new Map((ingredients.data ?? []).map((item) => [item.id, matchKey(item.name)])),
    [ingredients.data],
  )

  const visible = useMemo(() => {
    const needle = matchKey(search)
    const filtered = (cards.data ?? []).filter((card) => {
      if (!matchesTagFilter(card.recipe.tags, tags)) return false
      if (needle === '') return true
      if (matchKey(card.recipe.name).includes(needle)) return true
      // Searching by ingredient is what makes a recipe book usable when you
      // have half a cauliflower to use up.
      return card.recipe.lines.some((line) => namesById.get(line.ingredientId)?.includes(needle))
    })

    const sorted = [...filtered]
    if (sort === 'recent') sorted.sort((a, b) => b.recipe.createdAt - a.recipe.createdAt)
    if (sort === 'never-cooked') {
      sorted.sort((a, b) => (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0))
    }
    return sorted
  }, [cards.data, namesById, search, sort, tags])

  const now = Date.now()

  return (
    <Screen
      title={fr.recipes.title}
      sticky={
        <div className="space-y-2 px-4 pb-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={fr.recipes.searchPlaceholder}
            aria-label={fr.recipes.searchPlaceholder}
            type="search"
            className="min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4"
          />
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {SORTS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={sort === value}
                onClick={() => setSort(value)}
                className={`min-h-9 shrink-0 rounded-full border px-3 text-sm ${
                  sort === value ? 'border-accent bg-accent text-accent-ink' : 'border-line'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="w-px shrink-0 bg-line" aria-hidden />
            {FILTERS.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={tags.includes(tag)}
                onClick={() =>
                  setTags((current) =>
                    current.includes(tag)
                      ? current.filter((item) => item !== tag)
                      : [...current, tag],
                  )
                }
                className={`min-h-9 shrink-0 rounded-full border px-3 text-sm ${
                  tags.includes(tag) ? 'border-accent bg-accent text-accent-ink' : 'border-line'
                }`}
              >
                {formatTag(tag)}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {visible.length === 0 ? <EmptyState title={fr.recipes.empty} /> : null}

      <ul className="space-y-2 py-3">
        {visible.map((card) => (
          <li key={card.recipe.id}>
            <Link
              to={`/recipes/${card.recipe.id}`}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-raised p-2"
            >
              <RecipeThumb recipe={card.recipe} size={56} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{card.recipe.name}</p>
                <p className="truncate text-sm text-ink-muted">
                  {[
                    formatDuration(card.recipe.durationMinutes),
                    card.lastCookedAt === null
                      ? fr.recipes.neverCooked
                      : fr.recipes.lastCooked(formatRelativeDate(card.lastCookedAt, now)),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <div
        className="fixed inset-x-0 z-20 mx-auto flex max-w-xl flex-col items-end gap-2 px-4"
        style={{ bottom: 'calc(80px + env(safe-area-inset-bottom))' }}
      >
        {menuOpen ? (
          <div className="flex flex-col items-stretch gap-2 rounded-xl border border-line bg-surface-raised p-2 shadow-lg">
            <Link
              to="/recipes/new"
              className="flex min-h-11 items-center px-3"
              onClick={() => setMenuOpen(false)}
            >
              {fr.recipes.new}
            </Link>
            <button
              type="button"
              className="flex min-h-11 items-center px-3 text-left disabled:opacity-40"
              disabled={!canImportFromUrl}
              title={canImportFromUrl ? undefined : fr.import.failures['no-proxy-configured']}
              onClick={() => {
                setMenuOpen(false)
                setImporting('url')
              }}
            >
              {fr.recipes.importUrl}
            </button>
            {!canImportFromUrl ? (
              <p className="px-3 pb-1 text-xs text-ink-muted">
                {fr.import.failures['no-proxy-configured']}
              </p>
            ) : null}
            <button
              type="button"
              className="flex min-h-11 items-center px-3 text-left"
              onClick={() => {
                setMenuOpen(false)
                setImporting('paste')
              }}
            >
              {fr.recipes.importPaste}
            </button>
          </div>
        ) : null}
        <button
          type="button"
          aria-label={fr.recipes.new}
          aria-expanded={menuOpen}
          className="size-14 rounded-full bg-accent text-2xl font-semibold text-accent-ink shadow-lg"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          +
        </button>
      </div>

      <ImportSheet mode={importing} onClose={() => setImporting(null)} />
    </Screen>
  )
}

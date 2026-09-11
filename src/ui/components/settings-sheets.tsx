import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  useBackupService,
  useCatalogService,
  useRecipeService,
  useShoppingListService,
} from '../container-context'
import { DEFAULT_AISLE_ORDER, type Aisle } from '../../domain/model/aisle'
import { IngredientInUseError } from '../../domain/errors'
import type { Ingredient } from '../../domain/model/ingredient'
import { COUNT_UNITS, Unit } from '../../domain/model/unit'
import { matchKey } from '../../domain/text'
import type { CookableRecipe } from '../../domain/services/find-cookable-recipes'
import type { BackupSummary } from '../../application/services/backup-service'
import { ArrowDown, ArrowUp, Download, Plus, Trash2, Upload, X } from 'lucide-react'
import { Button, IconButton } from './button'
import { formatAisle } from '../format/aisle-label'
import { formatDate } from '../format/date'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { Sheet } from './sheet'
import { useToast } from './toast'

/** The sheets behind the Réglages index (SPEC.md §8.6). */

const UNITS: readonly Unit[] = [
  Unit.Gram,
  Unit.Kilogram,
  Unit.Millilitre,
  Unit.Centilitre,
  Unit.Decilitre,
  Unit.Litre,
  ...COUNT_UNITS,
]

interface SheetProps {
  open: boolean
  onClose: () => void
}

/**
 * Aisle order. Reordering is done with buttons rather than drag-and-drop:
 * HTML drag events do not fire on touch, and a 44 px arrow works with one
 * thumb, with a screen reader, and on a desktop alike.
 */
export function AisleOrderSheet(props: SheetProps) {
  const catalog = useCatalogService()
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const order = settings.data?.aisleOrder ?? DEFAULT_AISLE_ORDER

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) {
      return
    }

    const next = [...order]
    const [moved] = next.splice(from, 1)
    if (!moved) {
      return
    }

    next.splice(to, 0, moved)
    void catalog.reorderAisles(next)
  }

  return (
    <Sheet open={props.open} title={fr.settings.aisleOrder} onClose={props.onClose}>
      <p className="mb-3 text-sm text-ink-muted">{fr.settings.aisleOrderHint}</p>
      <ul className="space-y-1">
        {order.map((aisle, index) => (
          <li
            key={aisle}
            className="flex items-center gap-1 rounded-2xl border border-line bg-surface-raised px-3"
          >
            <span className="flex-1 truncate py-2">{formatAisle(aisle)}</span>

            <IconButton
              label={`${formatAisle(aisle)} ↑`}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp size={17} />
            </IconButton>

            <IconButton
              label={`${formatAisle(aisle)} ↓`}
              disabled={index === order.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown size={17} />
            </IconButton>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/** Pantry staples: what you always have, and whether to hide it. */
export function PantrySheet(props: SheetProps) {
  const catalog = useCatalogService()
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const [search, setSearch] = useState('')

  const staples = (ingredients.data ?? []).filter((item) => item.isPantryStaple)
  const needle = matchKey(search)
  const matches =
    needle === ''
      ? []
      : (ingredients.data ?? [])
          .filter((item) => !item.isPantryStaple && matchKey(item.name).includes(needle))
          .slice(0, 20)

  return (
    <Sheet open={props.open} title={fr.settings.pantry} onClose={props.onClose}>
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span>{fr.settings.pantryHide}</span>
        <input
          type="checkbox"
          checked={settings.data?.hidePantryStaples ?? true}
          className="size-6 accent-[var(--color-accent)]"
          onChange={(event) =>
            void catalog.updateSettings({ hidePantryStaples: event.target.checked })
          }
        />
      </label>
      <p className="text-sm text-ink-muted">{fr.settings.pantryHint}</p>

      <ul className="mt-4 space-y-1">
        {staples.map((item) => (
          <li key={item.id} className="flex items-center gap-2 rounded-2xl bg-surface-sunken px-3">
            <span className="flex-1 truncate py-2">{item.name}</span>

            <IconButton
              label={`${fr.common.delete} ${item.name}`}
              className="text-ink-faint hover:bg-danger-soft hover:text-danger"
              onClick={() => void catalog.setPantryStaple(item.id, false)}
            >
              <X size={17} />
            </IconButton>
          </li>
        ))}
      </ul>

      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={fr.common.search}
        aria-label={fr.common.search}
        className="mt-4 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
      />
      <ul className="mt-2 space-y-1">
        {matches.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="min-h-11 w-full truncate rounded-xl px-3 text-left"
              onClick={() => {
                void catalog.setPantryStaple(item.id, true)
                setSearch('')
              }}
            >
              + {item.name}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/** The ingredient catalogue: search, edit, delete. */
export function CatalogSheet(props: SheetProps) {
  const catalog = useCatalogService()
  const toast = useToast()
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Ingredient | null>(null)

  const needle = matchKey(search)
  const visible = (ingredients.data ?? [])
    .filter((item) => needle === '' || matchKey(item.name).includes(needle))
    .slice(0, 60)

  // Nothing came back for what was typed: offer to create it, with an inferred
  // aisle, exactly as typing it anywhere else in the app would (§1.1).
  const canCreate =
    search.trim() !== '' && !(ingredients.data ?? []).some((item) => matchKey(item.name) === needle)

  const create = async () => {
    const [created] = await catalog.resolveOrCreateIngredients([
      { quantity: null, unit: null, name: search.trim(), ingredient: null, isVague: false },
    ])
    setSearch('')
    if (created) {
      setEditing(created.ingredient)
    }
  }

  const remove = async (ingredient: Ingredient) => {
    try {
      await catalog.deleteIngredient(ingredient.id)
      setEditing(null)
    } catch (cause) {
      toast({
        message:
          cause instanceof IngredientInUseError
            ? fr.settings.ingredientInUse(cause.recipeNames)
            : fr.common.error,
      })
    }
  }

  return (
    <Sheet open={props.open} title={fr.settings.catalog} onClose={props.onClose}>
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={fr.common.search}
        aria-label={fr.common.search}
        type="search"
        className="min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
      />

      {canCreate ? (
        <Button
          variant="soft"
          size="lg"
          fullWidth
          className="mt-2 justify-start"
          icon={<Plus size={17} />}
          onClick={() => void create()}
        >
          {search.trim()}
        </Button>
      ) : null}

      <ul className="mt-3 space-y-1">
        {visible.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 text-left hover:bg-surface-sunken"
              onClick={() => setEditing(item)}
            >
              <span className="truncate">{item.name}</span>
              <span className="shrink-0 text-sm text-ink-muted">{formatAisle(item.aisle)}</span>
            </button>
          </li>
        ))}
      </ul>

      <Sheet
        open={editing !== null}
        title={editing?.name ?? ''}
        onClose={() => setEditing(null)}
        footer={
          <Button
            variant="danger"
            size="lg"
            fullWidth
            icon={<Trash2 size={17} />}
            onClick={() => editing && void remove(editing)}
          >
            {fr.common.delete}
          </Button>
        }
      >
        {editing ? (
          <div className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium">{fr.settings.ingredientAisle}</span>
              <select
                value={editing.aisle}
                className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-3 outline-none focus:border-accent"
                onChange={(event) => {
                  const next = { ...editing, aisle: event.target.value as Aisle }
                  setEditing(next)
                  void catalog.confirmIngredientAisle(next.id, next.aisle)
                }}
              >
                {DEFAULT_AISLE_ORDER.map((aisle) => (
                  <option key={aisle} value={aisle}>
                    {formatAisle(aisle)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-sm font-medium">{fr.settings.ingredientUnit}</span>
              <select
                value={editing.defaultUnit}
                className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-3 outline-none focus:border-accent"
                onChange={(event) => {
                  const next = { ...editing, defaultUnit: event.target.value as Unit }
                  setEditing(next)
                  void catalog.saveIngredient(next)
                }}
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-sm font-medium">{fr.settings.ingredientAliases}</span>
              <input
                value={editing.aliases.join(', ')}
                className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-3 outline-none focus:border-accent"
                onChange={(event) =>
                  setEditing({ ...editing, aliases: splitAliases(event.target.value) })
                }
                onBlur={() => void catalog.saveIngredient(editing)}
              />
            </label>

            <label className="flex min-h-12 items-center justify-between gap-3">
              <span>{fr.settings.ingredientPantry}</span>
              <input
                type="checkbox"
                checked={editing.isPantryStaple}
                className="size-6 accent-[var(--color-accent)]"
                onChange={(event) => {
                  setEditing({ ...editing, isPantryStaple: event.target.checked })
                  void catalog.setPantryStaple(editing.id, event.target.checked)
                }}
              />
            </label>
          </div>
        ) : null}
      </Sheet>
    </Sheet>
  )
}

function splitAliases(value: string): readonly string[] {
  return value
    .split(',')
    .map((alias) => alias.trim())
    .filter((alias) => alias !== '')
}

/**
 * "Ranger mes ingrédients" — the deferred half of §1.1: one tap per item, the
 * aisle already suggested, never a nag.
 */
export function TidySheet(props: SheetProps) {
  const catalog = useCatalogService()
  const toTidy = useSubscribable(() => catalog.observeIngredientsToTidy(), [catalog])
  const pending = toTidy.data ?? []
  const current = pending[0]

  return (
    <Sheet open={props.open} title={fr.settings.tidy} onClose={props.onClose}>
      <p className="mb-4 text-sm text-ink-muted">{fr.settings.tidyExplain}</p>

      {!current ? (
        <p className="py-8 text-center">{fr.settings.tidyDone}</p>
      ) : (
        <div>
          <p className="font-display text-xl font-semibold">{current.name}</p>
          <p className="mt-1 text-sm text-ink-muted">{fr.settings.tidyCount(pending.length)}</p>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {DEFAULT_AISLE_ORDER.map((aisle) => (
              <li key={aisle}>
                <button
                  type="button"
                  className={`min-h-12 w-full rounded-xl border px-2 text-sm ${
                    aisle === current.aisle
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line'
                  }`}
                  onClick={() => void catalog.confirmIngredientAisle(current.id, aisle)}
                >
                  {formatAisle(aisle)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  )
}

/** "Qu'est-ce que je peux cuisiner ?" (§5.9) */
export function CookableSheet(props: SheetProps) {
  const recipeBook = useRecipeService()
  const [results, setResults] = useState<readonly CookableRecipe[] | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      setResults(await recipeBook.findCookableRecipes())
    } finally {
      setBusy(false)
    }
  }

  const sections = useMemo(
    () =>
      [
        [fr.settings.cookableReady, (results ?? []).filter((entry) => entry.missingCount === 0)],
        [
          fr.settings.cookableMissingOne,
          (results ?? []).filter((entry) => entry.missingCount === 1),
        ],
        [
          fr.settings.cookableMissingTwo,
          (results ?? []).filter((entry) => entry.missingCount === 2),
        ],
      ] as const,
    [results],
  )

  return (
    <Sheet open={props.open} title={fr.settings.cookable} onClose={props.onClose}>
      <Button variant="secondary" size="lg" fullWidth onClick={() => void run()} disabled={busy}>
        {fr.settings.cookableFromList}
      </Button>

      {results !== null && results.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">{fr.settings.cookableEmpty}</p>
      ) : null}

      {sections.map(([title, entries]) =>
        entries.length === 0 ? null : (
          <section key={title} className="mt-5">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
              {title}
            </h3>
            <ul className="mt-2 space-y-1">
              {entries.map((entry) => (
                <li key={entry.recipe.id}>
                  <Link
                    to={`/recipes/${entry.recipe.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised px-3 hover:border-accent"
                    onClick={props.onClose}
                  >
                    <span className="truncate">{entry.recipe.name}</span>
                    <span className="shrink-0 text-sm text-ink-muted">
                      {entry.missing.map((item) => item.name).join(', ')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </Sheet>
  )
}

/** Archived lists, with "Refaire cette liste". */
export function HistorySheet(props: SheetProps) {
  const shoppingList = useShoppingListService()
  const toast = useToast()
  const archived = useSubscribable(() => shoppingList.observeArchivedLists(30), [shoppingList])
  const lists = archived.data ?? []

  return (
    <Sheet open={props.open} title={fr.settings.history} onClose={props.onClose}>
      {lists.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">{fr.settings.historyEmpty}</p>
      ) : null}
      <ul className="space-y-2">
        {lists.map((list) => (
          <li
            key={list.id}
            className="flex items-center gap-3 rounded-2xl border border-line bg-surface-raised p-3"
          >
            <span className="min-w-0 flex-1 truncate text-sm">
              {fr.settings.historyEntry(
                formatDate(list.closedAt ?? list.updatedAt),
                list.recipeEntries.length + list.freeItems.length,
              )}
            </span>
            <Button
              variant="secondary"
              onClick={() => {
                void shoppingList.restoreArchivedList(list.id)
                toast({ message: fr.settings.historyRestore })
              }}
            >
              {fr.settings.historyRestore}
            </Button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/** Export and restore — the only safety net while the app is local-only. */
export function BackupSheet(props: SheetProps) {
  const backup = useBackupService()
  const toast = useToast()
  const [pending, setPending] = useState<{ json: string; summary: BackupSummary } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const download = async () => {
    const json = await backup.exportToJson()
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `recipe-planner-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const pick = async (file: File) => {
    setError(null)
    const json = await file.text()
    try {
      setPending({ json, summary: await backup.summarize(json) })
    } catch {
      setError(fr.common.error)
    }
  }

  return (
    <Sheet open={props.open} title={fr.settings.backup} onClose={props.onClose}>
      <Button
        variant="secondary"
        size="lg"
        fullWidth
        icon={<Download size={17} />}
        onClick={() => void download()}
      >
        {fr.settings.backupExport}
      </Button>

      <label className="mt-2 flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised font-medium hover:border-line-strong hover:bg-surface-sunken">
        <Upload size={17} />
        {fr.settings.backupImport}
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) {
              void pick(file)
            }
          }}
        />
      </label>

      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}

      <Sheet
        open={pending !== null}
        title={fr.settings.backupImportConfirm}
        onClose={() => setPending(null)}
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="bg-danger"
            onClick={() => {
              if (!pending) {
                return
              }

              void backup.importFromJson(pending.json).then(() => {
                setPending(null)
                props.onClose()
                toast({ message: fr.settings.backupDone })
              })
            }}
          >
            {fr.common.confirm}
          </Button>
        }
      >
        {pending ? (
          <>
            <p className="text-sm">
              {fr.settings.backupImportExplain(
                `${pending.summary.recipes} recettes, ${pending.summary.ingredients} ingrédients, ${pending.summary.shoppingLists} listes, ${pending.summary.photos} photos`,
              )}
            </p>
            <p className="mt-3 text-sm text-danger">{fr.settings.backupImportWarning}</p>
          </>
        ) : null}
      </Sheet>
    </Sheet>
  )
}

import { useState } from 'react'
import { useCatalogService } from '../../container-context'
import { availableAisle, DEFAULT_AISLE_ORDER, type AisleId } from '../../../domain/model/aisle'
import { IngredientInUseError } from '../../../domain/errors'
import type { IngredientId } from '../../../domain/model/identifiers'
import type { Ingredient } from '../../../domain/model/ingredient'
import { COUNT_UNITS, Unit } from '../../../domain/model/unit'
import { matchKey } from '../../../domain/text'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '../button'
import { Field, SelectInput, TextInput } from '../form-field'
import { formatAisle } from '../../format/aisle-label'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import { IngredientNameForm } from './ingredient-name-form'
import type { SettingsSheetProps } from './sheet-props'
import { useToast } from '../toast'

/** The ingredient catalogue: search, create, edit, delete (SPEC.md §8.6). */

/** Mass and volume first, then the count units, as a cook would scan them. */
const UNITS: readonly Unit[] = [
  Unit.Gram,
  Unit.Kilogram,
  Unit.Millilitre,
  Unit.Centilitre,
  Unit.Decilitre,
  Unit.Litre,
  ...COUNT_UNITS,
]

/** The ingredient catalogue: search, edit, delete. */
export function CatalogSheet(props: SettingsSheetProps) {
  const catalog = useCatalogService()
  const toast = useToast()
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const aisles = settings.data?.aisleOrder ?? DEFAULT_AISLE_ORDER
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const [search, setSearch] = useState('')
  // The id only: the ingredient itself is read from the live catalogue, so
  // what the sheet shows is always what is stored, never a copy taken when it
  // opened and quietly written back later.
  const [editingId, setEditingId] = useState<IngredientId | null>(null)
  // Null until typed in: renaming can add an alias, and a draft taken when the
  // editor opened would write the list back without it on closing.
  const [aliasDraft, setAliasDraft] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const editing = (ingredients.data ?? []).find((item) => item.id === editingId) ?? null

  const openEditor = (ingredient: Ingredient) => {
    setEditingId(ingredient.id)
    setAliasDraft(null)
    setRenaming(false)
  }

  const closeEditor = () => {
    if (editing) {
      saveAliases(editing)
    }

    setEditingId(null)
  }

  const saveAliases = (ingredient: Ingredient) => {
    if (aliasDraft === null) {
      return
    }

    const aliases = splitAliases(aliasDraft)

    if (aliases.join(',') !== ingredient.aliases.join(',')) {
      void catalog.updateIngredient(ingredient.id, { aliases })
    }
  }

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
      openEditor(created.ingredient)
    }
  }

  const remove = async (ingredient: Ingredient) => {
    try {
      await catalog.deleteIngredient(ingredient.id)
      setEditingId(null)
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
              onClick={() => openEditor(item)}
            >
              <span className="truncate">{item.name}</span>
              <span className="max-w-[50%] shrink-0 truncate text-sm text-ink-muted">
                {formatAisle(item.aisle, settings.data)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Sheet
        open={editing !== null}
        title={editing?.name ?? ''}
        onClose={closeEditor}
        footer={
          renaming ? null : (
            <Button
              variant="danger"
              size="lg"
              fullWidth
              icon={<Trash2 size={17} />}
              onClick={() => editing && void remove(editing)}
            >
              {fr.common.delete}
            </Button>
          )
        }
      >
        {editing && renaming ? (
          <IngredientNameForm
            ingredient={editing}
            onClose={() => setRenaming(false)}
            onGone={() => setEditingId(null)}
          />
        ) : null}

        {editing && !renaming ? (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium">{fr.settings.ingredientName}</p>
              <button
                type="button"
                aria-label={fr.settings.ingredientEditLabel(editing.name)}
                className="mt-1 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised px-3 py-2 text-left hover:bg-surface-sunken"
                onClick={() => setRenaming(true)}
              >
                <span className="min-w-0 wrap-break-word">{editing.name}</span>
                <Pencil size={16} className="shrink-0 text-ink-muted" aria-hidden />
              </button>
            </div>

            <Field label={fr.settings.ingredientAisle}>
              <SelectInput
                value={availableAisle(editing.aisle, aisles)}
                className="mt-1 w-full"
                onChange={(event) =>
                  void catalog.updateIngredient(editing.id, {
                    aisle: event.target.value as AisleId,
                  })
                }
              >
                {aisles.map((aisle) => (
                  <option key={aisle} value={aisle}>
                    {formatAisle(aisle, settings.data)}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <Field label={fr.settings.ingredientUnit}>
              <SelectInput
                value={editing.defaultUnit}
                className="mt-1 w-full"
                onChange={(event) =>
                  void catalog.updateIngredient(editing.id, {
                    defaultUnit: event.target.value as Unit,
                  })
                }
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <Field label={fr.settings.ingredientAliases}>
              <TextInput
                // A draft string, not the parsed list: parsing on every
                // keystroke trimmed away the space in "tomate grappe" and the
                // comma before a second alias as soon as they were typed.
                value={aliasDraft ?? editing.aliases.join(', ')}
                className="mt-1 w-full"
                onChange={(event) => setAliasDraft(event.target.value)}
                onBlur={() => saveAliases(editing)}
              />
            </Field>

            <label className="flex min-h-12 items-center justify-between gap-3">
              <span>{fr.settings.ingredientPantry}</span>
              <input
                type="checkbox"
                checked={editing.isPantryStaple}
                className="size-6 accent-[var(--color-accent)]"
                onChange={(event) =>
                  void catalog.updateIngredient(editing.id, {
                    isPantryStaple: event.target.checked,
                  })
                }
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

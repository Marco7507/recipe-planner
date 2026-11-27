import { useMemo } from 'react'
import type { RecipeLineInput } from '../../application/services/recipe-service'
import type { Ingredient } from '../../domain/model/ingredient'
import { ALL_UNITS, type Unit } from '../../domain/model/unit'
import { Trash2 } from 'lucide-react'
import { IconButton } from './button'
import { lineLabel } from '../format/ingredient-text'
import { unitName } from '../format/unit-label'
import { fr } from '../i18n/fr'

/**
 * The structured half of the ingredient field (§8.3): quantity, unit, optional
 * flag. It is a toggle away from the textarea, never a step on the way to
 * saving — the textarea alone is a complete way to enter a recipe. A line may
 * name an ingredient that does not exist yet: it is shown by name and created
 * on save (§1.1).
 */
export function IngredientEditor(props: {
  lines: readonly RecipeLineInput[]
  ingredients: readonly Ingredient[]
  onChange: (lines: readonly RecipeLineInput[]) => void
}) {
  const byId = useMemo(
    () => new Map(props.ingredients.map((item) => [item.id, item])),
    [props.ingredients],
  )

  const update = (index: number, change: (line: RecipeLineInput) => RecipeLineInput) =>
    props.onChange(props.lines.map((line, at) => (at === index ? change(line) : line)))

  return (
    <ul className="mt-2 space-y-2">
      {props.lines.map((line, index) => (
        <li
          key={`${line.ingredientId ?? line.name ?? ''}-${index}`}
          className="rounded-2xl border border-line bg-surface-raised p-3"
        >
          <p className="truncate font-medium">
            {lineLabel(line, byId) || '—'}
            {line.ingredientId === undefined ? (
              <span className="text-sm font-normal text-ink-faint"> · {fr.edit.newIngredient}</span>
            ) : null}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={line.quantity ?? ''}
              aria-label={fr.edit.quantity}
              placeholder={fr.edit.quantity}
              className="min-h-11 w-24 rounded-lg border border-line bg-surface px-2 outline-none focus:border-accent"
              onChange={(event) =>
                update(index, (current) => ({
                  ...current,
                  quantity: event.target.value === '' ? null : Number(event.target.value),
                }))
              }
            />

            <select
              value={line.unit ?? ''}
              aria-label={fr.edit.unit}
              className="min-h-11 rounded-lg border border-line bg-surface px-2 outline-none focus:border-accent"
              onChange={(event) =>
                update(index, (current) => ({
                  ...current,
                  unit: (event.target.value || null) as Unit | null,
                }))
              }
            >
              <option value="">—</option>
              {ALL_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unitName(unit)}
                </option>
              ))}
            </select>

            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={line.isOptional}
                className="size-5"
                onChange={(event) =>
                  update(index, (current) => ({ ...current, isOptional: event.target.checked }))
                }
              />
              {fr.edit.markOptional}
            </label>

            <IconButton
              label={fr.common.delete}
              className="ml-auto size-10 text-ink-faint hover:bg-danger-soft hover:text-danger"
              onClick={() => props.onChange(props.lines.filter((_, at) => at !== index))}
            >
              <Trash2 size={16} />
            </IconButton>
          </div>
        </li>
      ))}
    </ul>
  )
}

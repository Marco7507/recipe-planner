import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useCatalogService, useContainer, useRecipeService } from '../container-context'
import type { PhotoId } from '../../domain/model/identifiers'
import type { RecipeLine } from '../../domain/model/recipe'
import { ALL_TAGS, type Tag } from '../../domain/model/tag'
import { COUNT_UNITS, Unit } from '../../domain/model/unit'
import { parseIngredientLines } from '../../domain/services/parse-ingredient-lines'
import { inferAisle } from '../../domain/services/infer-aisle'
import type { ImportedDraftState } from '../components/import-sheet'
import { Screen } from '../components/layout'
import { Stepper } from '../components/stepper'
import { formatAisle } from '../format/aisle-label'
import { formatQuantity } from '../format/quantity'
import { formatTag } from '../format/tag-label'
import { unitName } from '../format/unit-label'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/**
 * New and edit are the same screen (SPEC.md §8.3). The only required field is
 * the name: `Enregistrer` lights up as soon as it is non-empty, and nothing
 * else ever blocks the save (§1.1).
 */

const UNITS: readonly Unit[] = [
  Unit.Gram,
  Unit.Kilogram,
  Unit.Millilitre,
  Unit.Centilitre,
  Unit.Decilitre,
  Unit.Litre,
  ...COUNT_UNITS,
]

export function RecipeEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()
  const container = useContainer()

  const existing = useSubscribable(() => recipeBook.observeRecipe(id ?? ''), [recipeBook, id])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const catalogue = useSubscribable(() => recipeBook.observeCatalog(), [recipeBook])

  const imported = (location.state as ImportedDraftState | null)?.draft ?? null

  const [name, setName] = useState('')
  const [servings, setServings] = useState(2)
  const [ingredientText, setIngredientText] = useState('')
  const [stepText, setStepText] = useState('')
  const [duration, setDuration] = useState('')
  const [tags, setTags] = useState<readonly Tag[]>([])
  const [photoId, setPhotoId] = useState<PhotoId | null>(null)
  const [detailed, setDetailed] = useState(false)
  const [lines, setLines] = useState<readonly RecipeLine[] | null>(null)
  const [showMore, setShowMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)

  // Fill the form once: from the recipe being edited, or from an import draft.
  useEffect(() => {
    if (loaded) return
    const byId = new Map((ingredients.data ?? []).map((item) => [item.id, item]))

    if (id && existing.data) {
      const recipe = existing.data
      setName(recipe.name)
      setServings(recipe.servings)
      setIngredientText(
        recipe.lines
          .map((line) => {
            const label = byId.get(line.ingredientId)?.name ?? ''
            if (line.quantity === null || line.unit === null) return label
            return `${formatQuantity({ value: line.quantity, unit: line.unit })} ${label}`
          })
          .join('\n'),
      )
      setStepText(recipe.steps.join('\n'))
      setDuration(recipe.durationMinutes === null ? '' : String(recipe.durationMinutes))
      setTags(recipe.tags)
      setPhotoId(recipe.photoId ?? null)
      setLoaded(true)
      return
    }

    if (!id) {
      if (imported) {
        setName(imported.name)
        if (imported.servings !== null) setServings(imported.servings)
        setIngredientText(imported.lines.map((line) => line.source).join('\n'))
        setStepText(imported.steps.join('\n'))
        setDuration(imported.durationMinutes === null ? '' : String(imported.durationMinutes))
      } else if (settings.data) {
        setServings(settings.data.defaultServings)
      }
      if (imported || settings.data) setLoaded(true)
    }
  }, [existing.data, id, imported, ingredients.data, loaded, settings.data])

  // Live chips under the textarea, parsed against the catalogue (§8.3).
  const preview = useMemo(
    () => parseIngredientLines(ingredientText, ingredients.data ?? []),
    [ingredientText, ingredients.data],
  )

  const structured: readonly RecipeLine[] =
    lines ??
    preview.flatMap((line) =>
      line.ingredient
        ? [
            {
              ingredientId: line.ingredient.id,
              quantity: line.quantity,
              unit: line.unit,
              isOptional: false,
            },
          ]
        : [],
    )

  // Allowed, but worth mentioning — you may be about to duplicate a recipe by
  // accident (§14.5). It never blocks the save.
  const isDuplicateName =
    name.trim() !== '' &&
    (catalogue.data ?? []).some(
      (card) =>
        card.recipe.id !== id &&
        card.recipe.name.trim().toLowerCase() === name.trim().toLowerCase(),
    )

  const save = async () => {
    setSaving(true)
    try {
      const saved = await recipeBook.save({
        ...(id ? { id } : {}),
        name,
        servings,
        // The structured view wins when it was actually opened and edited.
        ...(detailed && lines ? { lines } : { ingredientText }),
        steps: stepText
          .split('\n')
          .map((step) => step.trim())
          .filter((step) => step !== ''),
        tags,
        durationMinutes: duration.trim() === '' ? null : Number(duration),
        photoId,
        ...(imported?.sourceUrl ? { sourceUrl: imported.sourceUrl } : {}),
      })
      void navigate(`/recipes/${saved.id}`, { replace: true })
    } finally {
      setSaving(false)
    }
  }

  const pickPhoto = async (file: File) => {
    const compressed = await container.compressImage(file)
    const nextId = crypto.randomUUID()
    await container.photos.put(nextId, compressed)
    setPhotoId(nextId)
  }

  return (
    <Screen
      title={id ? fr.edit.editTitle : fr.edit.newTitle}
      actions={
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-xl bg-accent px-3 font-semibold text-accent-ink disabled:opacity-40"
          disabled={name.trim() === '' || saving}
          onClick={() => void save()}
        >
          {fr.common.save}
        </button>
      }
    >
      <div className="space-y-5 py-4">
        <label className="block">
          <span className="text-sm font-medium">{fr.edit.name}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={fr.edit.namePlaceholder}
            className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4"
          />
          {isDuplicateName ? (
            <span className="mt-1 block text-sm text-ink-muted">{fr.recipes.duplicateName}</span>
          ) : null}
        </label>

        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">{fr.edit.servings}</span>
          <Stepper value={servings} onChange={setServings} label={fr.edit.servings} />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">{fr.edit.ingredients}</span>
            <button
              type="button"
              className="min-h-11 text-sm text-accent"
              onClick={() => {
                if (!detailed) setLines(structured)
                setDetailed(!detailed)
              }}
            >
              {detailed ? fr.edit.simpleView : fr.edit.detailedView}
            </button>
          </div>

          {detailed ? (
            <ul className="mt-2 space-y-2">
              {(lines ?? []).map((line, index) => (
                <li
                  key={`${line.ingredientId}-${index}`}
                  className="rounded-xl border border-line bg-surface-raised p-2"
                >
                  <p className="truncate font-medium">
                    {(ingredients.data ?? []).find((item) => item.id === line.ingredientId)?.name ??
                      '—'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={line.quantity ?? ''}
                      aria-label={fr.edit.quantity}
                      placeholder={fr.edit.quantity}
                      className="min-h-11 w-24 rounded-lg border border-line bg-surface px-2"
                      onChange={(event) =>
                        setLines((current) =>
                          (current ?? []).map((item, at) =>
                            at === index
                              ? {
                                  ...item,
                                  quantity:
                                    event.target.value === '' ? null : Number(event.target.value),
                                }
                              : item,
                          ),
                        )
                      }
                    />
                    <select
                      value={line.unit ?? ''}
                      aria-label={fr.edit.unit}
                      className="min-h-11 rounded-lg border border-line bg-surface px-2"
                      onChange={(event) =>
                        setLines((current) =>
                          (current ?? []).map((item, at) =>
                            at === index
                              ? { ...item, unit: (event.target.value || null) as Unit | null }
                              : item,
                          ),
                        )
                      }
                    >
                      <option value="">—</option>
                      {UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unitName(unit)}
                        </option>
                      ))}
                    </select>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={line.isOptional}
                        className="size-5 accent-[var(--color-accent)]"
                        onChange={(event) =>
                          setLines((current) =>
                            (current ?? []).map((item, at) =>
                              at === index ? { ...item, isOptional: event.target.checked } : item,
                            ),
                          )
                        }
                      />
                      {fr.edit.markOptional}
                    </label>
                    <button
                      type="button"
                      className="ml-auto min-h-11 min-w-11 text-ink-muted"
                      aria-label={fr.common.delete}
                      onClick={() =>
                        setLines((current) => (current ?? []).filter((_, at) => at !== index))
                      }
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <textarea
                value={ingredientText}
                onChange={(event) => setIngredientText(event.target.value)}
                placeholder={fr.edit.ingredientsPlaceholder}
                aria-label={fr.edit.ingredients}
                rows={6}
                className="mt-1 w-full rounded-xl border border-line bg-surface-raised p-3"
              />
              <ul className="mt-2 flex flex-wrap gap-1">
                {preview.map((line) => (
                  <li
                    key={line.index}
                    className="rounded-full bg-surface-raised px-2 py-1 text-xs text-ink-muted"
                  >
                    {line.quantity !== null && line.unit !== null
                      ? `${formatQuantity({ value: line.quantity, unit: line.unit })} `
                      : ''}
                    {line.name}
                    {line.ingredient ? null : (
                      <span title={fr.edit.newIngredient}>
                        {' · '}
                        {formatAisle(inferAisle(line.name))} •
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <label className="block">
          <span className="text-sm font-medium">{fr.edit.steps}</span>
          <textarea
            value={stepText}
            onChange={(event) => setStepText(event.target.value)}
            placeholder={fr.edit.stepsPlaceholder}
            rows={6}
            className="mt-1 w-full rounded-xl border border-line bg-surface-raised p-3"
          />
        </label>

        <button
          type="button"
          className="min-h-11 w-full text-left text-sm text-accent"
          onClick={() => setShowMore(!showMore)}
          aria-expanded={showMore}
        >
          {showMore ? fr.common.less : fr.common.more}
        </button>

        {showMore ? (
          <div className="space-y-5">
            <label className="block">
              <span className="text-sm font-medium">{fr.edit.duration}</span>
              <input
                type="number"
                inputMode="numeric"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4"
              />
            </label>

            <div>
              <span className="text-sm font-medium">{fr.edit.tags}</span>
              <div className="mt-1 flex flex-wrap gap-2">
                {ALL_TAGS.map((tag) => (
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
                    className={`min-h-11 rounded-full border px-3 text-sm ${
                      tags.includes(tag) ? 'border-accent bg-accent text-accent-ink' : 'border-line'
                    }`}
                  >
                    {formatTag(tag)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-sm font-medium">{fr.edit.photo}</span>
              <div className="mt-1 flex items-center gap-3">
                <label className="flex min-h-12 flex-1 items-center justify-center rounded-xl border border-line">
                  {fr.edit.photoAdd}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) void pickPhoto(file)
                    }}
                  />
                </label>
                {photoId ? (
                  <button
                    type="button"
                    className="min-h-12 px-3 text-danger"
                    onClick={() => setPhotoId(null)}
                  >
                    {fr.edit.photoRemove}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Screen>
  )
}

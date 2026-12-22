import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useCatalogService, useContainer, useRecipeService } from '../container-context'
import type { RecipeLineInput } from '../../application/services/recipe-service'
import type { PhotoId } from '../../domain/model/identifiers'
import { ALL_TAGS, type Tag } from '../../domain/model/tag'
import { parseIngredientLines } from '../../domain/services/parse-ingredient-lines'
import { inferAisle } from '../../domain/services/infer-aisle'
import type { ImportedDraftState } from '../components/import-sheet'
import { Camera, Check, ChevronDown } from 'lucide-react'
import { Button } from '../components/button'
import { Chip } from '../components/chip'
import { IngredientEditor } from '../components/ingredient-editor'
import { Screen } from '../components/layout'
import { Stepper } from '../components/stepper'
import { useToast } from '../components/toast'
import { formatAisle } from '../format/aisle-label'
import { parseIngredientText, renderIngredientText } from '../format/ingredient-text'
import { formatQuantity } from '../format/quantity'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { TestId } from '../test-ids'

/**
 * New and edit are the same screen (SPEC.md §8.3). The only required field is
 * the name: `Enregistrer` lights up as soon as it is non-empty, and nothing
 * else ever blocks the save (§1.1).
 *
 * Ingredients have two faces, the textarea and the detailed view, and only one
 * is live at a time: `draft` holds the detailed view's lines while it is open,
 * `ingredientText` the text otherwise. `baseLines` are the lines the text was
 * last rendered from, so converting the text back keeps what text cannot show
 * (see `format/ingredient-text.ts`).
 */

export function RecipeEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()
  const container = useContainer()
  const toast = useToast()

  const existing = useSubscribable(() => recipeBook.observeRecipe(id ?? ''), [recipeBook, id])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const catalogue = useSubscribable(() => recipeBook.observeCatalog(), [recipeBook])

  const imported = (location.state as ImportedDraftState | null)?.draft ?? null

  const [name, setName] = useState('')
  const [servings, setServings] = useState(2)
  const [ingredientText, setIngredientText] = useState('')
  const [baseLines, setBaseLines] = useState<readonly RecipeLineInput[]>([])
  const [draft, setDraft] = useState<readonly RecipeLineInput[] | null>(null)
  const [stepText, setStepText] = useState('')
  const [duration, setDuration] = useState('')
  const [tags, setTags] = useState<readonly Tag[]>([])
  const [photoId, setPhotoId] = useState<PhotoId | null>(null)
  const [showMore, setShowMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  // State updates land on the next render; a second tap can come before that.
  const savingRef = useRef(false)

  const detailed = draft !== null
  const byId = useMemo(
    () => new Map((ingredients.data ?? []).map((item) => [item.id, item])),
    [ingredients.data],
  )

  // Fill the form once: from the recipe being edited, or from an import draft.
  // Not before the catalogue is in, though: rendering lines without their
  // ingredient names would turn them into nameless lines, and saving would then
  // wipe them.
  useEffect(() => {
    if (loaded || !ingredients.data || !settings.data) {
      return
    }

    if (id) {
      if (!existing.data) {
        return
      }

      const recipe = existing.data
      setName(recipe.name)
      setServings(recipe.servings)
      setBaseLines(recipe.lines)
      setIngredientText(renderIngredientText(recipe.lines, byId))
      setStepText(recipe.steps.join('\n'))
      setDuration(recipe.durationMinutes === null ? '' : String(recipe.durationMinutes))
      setTags(recipe.tags)
      setPhotoId(recipe.photoId ?? null)
      setLoaded(true)
      return
    }

    if (imported) {
      setName(imported.name)
      setServings(imported.servings ?? settings.data.defaultServings)
      setIngredientText(imported.lines.map((line) => line.source).join('\n'))
      setStepText(imported.steps.join('\n'))
      setDuration(imported.durationMinutes === null ? '' : String(imported.durationMinutes))
    } else {
      setServings(settings.data.defaultServings)
    }

    setLoaded(true)
  }, [byId, existing.data, id, imported, ingredients.data, loaded, settings.data])

  // Live chips under the textarea, parsed against the catalogue (§8.3).
  const preview = useMemo(
    () => parseIngredientLines(ingredientText, ingredients.data ?? []),
    [ingredientText, ingredients.data],
  )

  /** The lines as they stand, whichever face is live. */
  const currentLines = (): readonly RecipeLineInput[] =>
    draft ?? parseIngredientText(ingredientText, ingredients.data ?? [], baseLines)

  const toggleDetailed = () => {
    if (draft === null) {
      setDraft(currentLines())
      return
    }

    setBaseLines(draft)
    setIngredientText(renderIngredientText(draft, byId))
    setDraft(null)
  }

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
    if (savingRef.current) {
      return
    }

    savingRef.current = true
    setSaving(true)

    try {
      const saved = await recipeBook.save({
        ...(id ? { id } : {}),
        name,
        servings,
        lines: currentLines(),
        steps: stepText
          .split('\n')
          .map((step) => step.trim())
          .filter((step) => step !== ''),
        tags,
        durationMinutes: duration.trim() === '' ? null : Number(duration),
        photoId,
        ...(imported?.sourceUrl ? { sourceUrl: imported.sourceUrl } : {}),
      })

      // Editing came from the recipe's page: going back returns to it, rather
      // than stacking a second copy of it on the history. A new recipe has no
      // page behind it yet — nor has a form opened straight from a link — so
      // the form gives way to it.
      if (id && location.key !== 'default') {
        void navigate(-1)
      } else {
        void navigate(`/recipes/${saved.id}`, { replace: true })
      }
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const pickPhoto = async (file: File) => {
    try {
      const compressed = await container.compressImage(file)
      const nextId = crypto.randomUUID()
      await container.photos.put(nextId, compressed)
      setPhotoId(nextId)
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.edit.photoError })
    }
  }

  return (
    <Screen
      title={id ? fr.edit.editTitle : fr.edit.newTitle}
      back
      actions={
        <Button
          variant="primary"
          icon={<Check size={17} />}
          disabled={!loaded || name.trim() === '' || saving}
          onClick={() => void save()}
          data-testid={TestId.RecipeFormSave}
        >
          {fr.common.save}
        </Button>
      }
    >
      <div className="space-y-5 py-4">
        <label className="block">
          <span className="text-sm font-medium">{fr.edit.name}</span>
          <input
            value={name}
            data-testid={TestId.RecipeFormName}
            onChange={(event) => setName(event.target.value)}
            placeholder={fr.edit.namePlaceholder}
            className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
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
              className="min-h-11 rounded-lg px-2 text-sm font-medium text-accent hover:bg-accent-soft"
              onClick={toggleDetailed}
            >
              {detailed ? fr.edit.simpleView : fr.edit.detailedView}
            </button>
          </div>

          {draft !== null ? (
            <IngredientEditor
              lines={draft}
              ingredients={ingredients.data ?? []}
              onChange={setDraft}
            />
          ) : (
            <>
              <textarea
                value={ingredientText}
                data-testid={TestId.RecipeFormIngredients}
                onChange={(event) => setIngredientText(event.target.value)}
                placeholder={fr.edit.ingredientsPlaceholder}
                aria-label={fr.edit.ingredients}
                rows={6}
                className="mt-1.5 w-full rounded-xl border border-line bg-surface-raised p-3 leading-relaxed outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
              />
              <ul className="mt-2 flex flex-wrap gap-1">
                {preview.map((line) => (
                  <li
                    key={line.index}
                    className="rounded-full border border-line bg-surface-raised px-2.5 py-1 text-xs text-ink-muted"
                  >
                    {line.quantity !== null && line.unit !== null
                      ? `${formatQuantity({ value: line.quantity, unit: line.unit })} `
                      : ''}
                    {line.name}
                    {line.ingredient ? null : (
                      <span title={fr.edit.newIngredient}>
                        {' · '}
                        {formatAisle(inferAisle(line.name), settings.data)} •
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
            data-testid={TestId.RecipeFormSteps}
            onChange={(event) => setStepText(event.target.value)}
            placeholder={fr.edit.stepsPlaceholder}
            rows={6}
            className="mt-1.5 w-full rounded-xl border border-line bg-surface-raised p-3 leading-relaxed outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
          />
        </label>

        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-1.5 text-left text-sm font-medium text-accent"
          onClick={() => setShowMore(!showMore)}
          aria-expanded={showMore}
          data-testid={TestId.RecipeFormMore}
        >
          <ChevronDown
            size={16}
            className={showMore ? 'rotate-180 transition-transform' : 'transition-transform'}
          />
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
                data-testid={TestId.RecipeFormDuration}
                onChange={(event) => setDuration(event.target.value)}
                className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
              />
            </label>

            <div>
              <span className="text-sm font-medium">{fr.edit.tags}</span>
              <div className="mt-1 flex flex-wrap gap-2">
                {ALL_TAGS.map((tag) => (
                  <Chip
                    key={tag}
                    selected={tags.includes(tag)}
                    testId={TestId.RecipeFormTag}
                    onClick={() =>
                      setTags((current) =>
                        current.includes(tag)
                          ? current.filter((item) => item !== tag)
                          : [...current, tag],
                      )
                    }
                  >
                    {formatTag(tag)}
                  </Chip>
                ))}
              </div>
            </div>

            <div>
              <span className="text-sm font-medium">{fr.edit.photo}</span>
              <div className="mt-1 flex items-center gap-3">
                <label className="flex min-h-13 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised font-medium hover:border-line-strong hover:bg-surface-sunken">
                  <Camera size={17} />
                  {fr.edit.photoAdd}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      // Cleared so picking the same file again still fires a change.
                      event.target.value = ''

                      if (file) {
                        void pickPhoto(file)
                      }
                    }}
                  />
                </label>
                {photoId ? (
                  <Button variant="danger" onClick={() => setPhotoId(null)}>
                    {fr.edit.photoRemove}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Screen>
  )
}

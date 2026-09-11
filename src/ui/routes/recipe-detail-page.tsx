import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCatalogService, useRecipeService, useShoppingListService } from '../container-context'
import type { CookRating } from '../../domain/model/cook-log'
import { EmptyState, Screen } from '../components/layout'
import { RecipeThumb } from '../components/recipe-thumb'
import { Sheet } from '../components/sheet'
import { Stepper } from '../components/stepper'
import { useToast } from '../components/toast'
import { formatDuration } from '../format/date'
import { formatQuantity } from '../format/quantity'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'

/** Recipe detail (SPEC.md §8.3). */

const RATINGS: readonly CookRating[] = [1, 2, 3]

export function RecipeDetailPage() {
  const { id = '' } = useParams()
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()
  const shoppingList = useShoppingListService()
  const navigate = useNavigate()
  const toast = useToast()

  const recipe = useSubscribable(() => recipeBook.observeRecipe(id), [recipeBook, id])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])

  const [servings, setServings] = useState<number | null>(null)
  const [rating, setRating] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const byId = useMemo(
    () => new Map((ingredients.data ?? []).map((item) => [item.id, item])),
    [ingredients.data],
  )

  const found = recipe.data
  const wanted = servings ?? settings.data?.defaultServings ?? found?.servings ?? 2

  if (recipe.isLoading) return <Screen title={fr.common.loading}>{null}</Screen>
  if (!found) {
    return (
      <Screen title={fr.recipes.title}>
        <EmptyState title={fr.recipes.empty} />
      </Screen>
    )
  }

  return (
    <Screen
      title={found.name}
      actions={
        <Link to={`/recipes/${found.id}/edit`} className="min-h-11 shrink-0 px-2 text-accent">
          {fr.common.edit}
        </Link>
      }
    >
      <RecipeThumb recipe={found} className="mt-3 h-40 w-full" />

      <p className="mt-3 text-sm text-ink-muted">
        {[`${found.servings} ${fr.common.servings}`, formatDuration(found.durationMinutes)]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {found.tags.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {found.tags.map((tag) => (
            <li key={tag} className="rounded-full border border-line px-2 py-1 text-xs">
              {formatTag(tag)}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex items-center gap-2">
        <Stepper value={wanted} onChange={setServings} label={fr.common.servings} />
        <button
          type="button"
          className="min-h-12 flex-1 rounded-xl bg-accent font-semibold text-accent-ink"
          onClick={() => {
            void shoppingList.addRecipe(found.id, wanted)
            toast({ message: fr.recipes.addedToList })
          }}
        >
          {fr.recipes.addToList}
        </button>
      </div>

      <section className="mt-6">
        <h2 className="font-semibold">{fr.recipes.ingredients}</h2>
        {found.lines.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.recipes.noIngredients}</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {found.lines.map((line, index) => {
              const scale = found.servings > 0 ? wanted / found.servings : 1
              const ingredient = byId.get(line.ingredientId)
              return (
                <li key={`${line.ingredientId}-${index}`} className="flex justify-between gap-3">
                  <span className={line.isOptional ? 'text-ink-muted' : ''}>
                    {ingredient?.name ?? '—'}
                    {line.isOptional ? ` (${fr.common.optional})` : ''}
                    {line.note ? <span className="text-ink-muted"> — {line.note}</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-muted">
                    {line.quantity === null || line.unit === null
                      ? ''
                      : formatQuantity({ value: line.quantity * scale, unit: line.unit })}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-semibold">{fr.recipes.steps}</h2>
        {found.steps.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.recipes.noSteps}</p>
        ) : (
          <ol className="mt-2 list-inside list-decimal space-y-2">
            {found.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        )}
      </section>

      <div className="mt-8 mb-6 space-y-2">
        {found.steps.length > 0 ? (
          <Link
            to={`/recipes/${found.id}/cook`}
            className="flex min-h-12 items-center justify-center rounded-xl border border-line font-medium"
          >
            {fr.recipes.cookMode}
          </Link>
        ) : null}
        <button
          type="button"
          className="min-h-12 w-full rounded-xl border border-line font-medium"
          onClick={() => setRating(true)}
        >
          {fr.recipes.logCooking}
        </button>
        <button
          type="button"
          className="min-h-12 w-full rounded-xl text-danger"
          onClick={() => setConfirmDelete(true)}
        >
          {fr.common.delete}
        </button>
      </div>

      <Sheet open={rating} title={fr.recipes.rating} onClose={() => setRating(false)}>
        <div className="flex gap-2">
          {RATINGS.map((value) => (
            <button
              key={value}
              type="button"
              className="min-h-12 flex-1 rounded-xl border border-line"
              onClick={() => {
                void recipeBook.logCooking(found.id, value)
                setRating(false)
              }}
            >
              {fr.recipes.ratings[value]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mt-3 min-h-12 w-full rounded-xl bg-accent font-semibold text-accent-ink"
          onClick={() => {
            void recipeBook.logCooking(found.id)
            setRating(false)
          }}
        >
          {fr.recipes.logCooking}
        </button>
      </Sheet>

      <Sheet
        open={confirmDelete}
        title={fr.recipes.deleteTitle}
        onClose={() => setConfirmDelete(false)}
        footer={
          <button
            type="button"
            className="min-h-12 w-full rounded-xl bg-danger font-semibold text-surface"
            onClick={() => {
              void recipeBook.delete(found.id).then(() => navigate('/recipes'))
            }}
          >
            {fr.common.delete}
          </button>
        }
      >
        <p className="text-sm text-ink-muted">{fr.recipes.deleteExplain}</p>
      </Sheet>
    </Screen>
  )
}

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChefHat, Pencil, Plus, Trash2, UtensilsCrossed } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCatalogService, useRecipeService, useShoppingListService } from '../container-context'
import { COOK_RATINGS, type CookRating } from '../../domain/model/cook-log'
import { Button, IconButton } from '../components/button'
import { Tagline } from '../components/chip'
import { EmptyState, Screen, Section } from '../components/layout'
import { RecipeThumb } from '../components/recipe-thumb'
import { closeSheetBeforeLeaving, Sheet } from '../components/sheet'
import { Stepper } from '../components/stepper'
import { useToast } from '../components/toast'
import { formatDuration } from '../format/date'
import { formatNumber, formatQuantity } from '../format/quantity'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useListTab } from '../list-tab-context'
import { landOnRecipe, leaveRecipe } from '../photo-flight'
import { RollingNumber } from '../components/rolling-number'
import { useSubscribable } from '../hooks/use-subscribable'
import { TestId } from '../test-ids'

/** Recipe detail (SPEC.md §8.3). */

export function RecipeDetailPage() {
  const { id = '' } = useParams()
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()
  const shoppingList = useShoppingListService()
  const navigate = useNavigate()
  const toast = useToast()
  const listTab = useListTab()

  const recipe = useSubscribable(() => recipeBook.observeRecipe(id), [recipeBook, id])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const activeList = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])

  const [servings, setServings] = useState<number | null>(null)
  const [rating, setRating] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const byId = useMemo(
    () => new Map((ingredients.data ?? []).map((item) => [item.id, item])),
    [ingredients.data],
  )

  const found = recipe.data
  const wanted = servings ?? settings.data?.defaultServings ?? found?.servings ?? 2

  const photoRef = useRef<HTMLDivElement>(null)

  // All of it at once: shown before the default servings and the names are
  // known, the quantities would roll to their real value on every opening.
  const isLoading = recipe.isLoading || settings.isLoading || ingredients.isLoading
  const isShown = !isLoading && found !== undefined && found !== null

  // The picture comes from the card that was tapped, and goes back to it.
  useLayoutEffect(() => {
    const holder = photoRef.current

    if (!isShown || !holder) {
      return
    }

    const picture = () => holder.firstElementChild as HTMLElement | null
    const arriving = picture()

    if (arriving) {
      landOnRecipe(id, arriving)
    }

    return () => {
      const leaving = picture()

      if (leaving) {
        leaveRecipe(id, leaving)
      }
    }
  }, [id, isShown])

  if (isLoading) {
    return (
      <Screen title={fr.common.loading} back>
        {null}
      </Screen>
    )
  }

  if (!found) {
    return (
      <Screen title={fr.recipes.title} back>
        <EmptyState title={fr.recipes.empty} />
      </Screen>
    )
  }

  const scale = found.servings > 0 ? wanted / found.servings : 1

  const isOnList = (activeList.data?.entries ?? []).some((item) => item.entry.recipeId === found.id)

  /** Runs a command, and only then says how it went. */
  const run = async (command: () => Promise<unknown>, success: string) => {
    setBusy(true)

    try {
      await command()
      toast({ message: success })
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
    } finally {
      setBusy(false)
    }
  }

  // Adding a dish already on the list would be a silent no-op: the stepper's
  // servings are what the user is asking for, so they replace the entry's.
  const addToList = () =>
    isOnList
      ? run(() => shoppingList.changeEntryServings(found.id, wanted), fr.recipes.servingsUpdated)
      : run(async () => {
          await shoppingList.addRecipe(found.id, wanted)
          listTab.receiveDish()
        }, fr.recipes.addedToList)

  const logCooking = (value?: CookRating) => {
    setRating(false)
    void run(() => recipeBook.logCooking(found.id, value), fr.recipes.cookingLogged)
  }

  const remove = async () => {
    setBusy(true)

    try {
      // Deleting empties this page, which would close the sheet at the same
      // moment as the navigation below — and leave you on the deleted recipe.
      await closeSheetBeforeLeaving(() => setConfirmDelete(false))
      await recipeBook.delete(found.id)
      toast({ message: fr.recipes.deleted(found.name) })
      // Replaced, so going back does not land on the page of a deleted recipe.
      void navigate('/recipes', { replace: true })
    } catch (cause) {
      console.error(cause)
      toast({ message: fr.common.error })
      setBusy(false)
    }
  }

  return (
    <Screen
      title={found.name}
      back
      actions={
        <Link to={`/recipes/${found.id}/edit`} data-testid={TestId.RecipeEdit}>
          <IconButton label={fr.common.edit} tabIndex={-1}>
            <Pencil size={18} />
          </IconButton>
        </Link>
      }
    >
      <div ref={photoRef} className="pt-3">
        <RecipeThumb recipe={found} className="h-44 w-full" />
      </div>

      <p className="mt-3 text-sm text-ink-muted" data-testid={TestId.RecipeSummary}>
        {[`${found.servings} ${fr.common.servings}`, formatDuration(found.durationMinutes)]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {found.tags.length > 0 ? (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {found.tags.map((tag) => (
            <li key={tag}>
              <Tagline testId={TestId.RecipeTag}>{formatTag(tag)}</Tagline>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 flex items-center gap-2">
        <Stepper value={wanted} onChange={setServings} label={fr.common.servings} />

        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Plus size={18} />}
          disabled={busy}
          onClick={() => void addToList()}
          data-testid={TestId.RecipeAddToList}
        >
          {fr.recipes.addToList}
        </Button>
      </div>

      <Section title={fr.recipes.ingredients}>
        {found.lines.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.recipes.noIngredients}</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface-raised px-3">
            {found.lines.map((line, index) => {
              const ingredient = byId.get(line.ingredientId)

              return (
                <li
                  key={`${line.ingredientId}-${index}`}
                  data-testid={TestId.RecipeIngredient}
                  className="flex justify-between gap-3 py-2.5"
                >
                  <span className={line.isOptional ? 'text-ink-muted' : ''}>
                    {ingredient?.name ?? '—'}
                    {line.isOptional ? ` (${fr.common.optional})` : ''}
                    {line.note ? <span className="text-ink-faint"> — {line.note}</span> : null}
                  </span>

                  <span className="shrink-0 font-medium text-ink-muted tabular-nums">
                    {line.quantity === null ? null : (
                      <RollingNumber
                        value={line.quantity * scale}
                        delay={Math.min(index * 0.03, 0.3)}
                      >
                        {line.unit === null
                          ? formatNumber(line.quantity * scale)
                          : formatQuantity({ value: line.quantity * scale, unit: line.unit })}
                      </RollingNumber>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section title={fr.recipes.steps}>
        {found.steps.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.recipes.noSteps}</p>
        ) : (
          <ol className="space-y-3">
            {found.steps.map((step, index) => (
              <li key={index} data-testid={TestId.RecipeStep} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-soft-ink">
                  {index + 1}
                </span>
                <span className="pt-0.5 leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <div className="mt-6 mb-8 space-y-2">
        {found.steps.length > 0 ? (
          <Link to={`/recipes/${found.id}/cook`} data-testid={TestId.RecipeCook} className="block">
            <Button variant="soft" size="lg" fullWidth icon={<ChefHat size={18} />} tabIndex={-1}>
              {fr.recipes.cookMode}
            </Button>
          </Link>
        ) : null}

        <Button
          variant="secondary"
          size="lg"
          fullWidth
          icon={<UtensilsCrossed size={18} />}
          onClick={() => setRating(true)}
          data-testid={TestId.RecipeLogCooking}
        >
          {fr.recipes.logCooking}
        </Button>

        <Button
          variant="ghost"
          size="lg"
          fullWidth
          icon={<Trash2 size={17} />}
          className="text-danger hover:bg-danger-soft"
          onClick={() => setConfirmDelete(true)}
          data-testid={TestId.RecipeDelete}
        >
          {fr.common.delete}
        </Button>
      </div>

      <Sheet open={rating} title={fr.recipes.rating} onClose={() => setRating(false)}>
        <div className="grid grid-cols-3 gap-2">
          {COOK_RATINGS.map((value: CookRating) => (
            <Button
              key={value}
              variant="secondary"
              size="lg"
              disabled={busy}
              onClick={() => logCooking(value)}
              data-testid={TestId.RecipeRating}
            >
              {fr.recipes.ratings[value]}
            </Button>
          ))}
        </div>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          className="mt-3"
          disabled={busy}
          onClick={() => logCooking()}
        >
          {fr.recipes.logCooking}
        </Button>
      </Sheet>

      <Sheet
        open={confirmDelete}
        title={fr.recipes.deleteTitle}
        onClose={() => setConfirmDelete(false)}
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="bg-danger"
            disabled={busy}
            onClick={() => void remove()}
            data-testid={TestId.RecipeDeleteConfirm}
          >
            {fr.common.delete}
          </Button>
        }
      >
        <p className="text-sm text-ink-muted">{fr.recipes.deleteExplain}</p>
      </Sheet>
    </Screen>
  )
}

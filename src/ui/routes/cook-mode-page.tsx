import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useCatalogService, useRecipeService } from '../container-context'
import { containsWord, matchKey } from '../../domain/text'
import { EmptyState, Screen } from '../components/layout'
import { SwipeableRow } from '../components/swipeable-row'
import { formatQuantity } from '../format/quantity'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { formatCountdown, readStepDuration, useTimer } from '../hooks/use-timer'
import { useWakeLock } from '../hooks/use-wake-lock'

/**
 * Cook mode (SPEC.md §8.4): full screen, one step at a time, very large type,
 * and the screen kept awake. No tab bar — hands are busy.
 */
export function CookModePage() {
  const { id = '' } = useParams()
  const recipeBook = useRecipeService()
  const catalog = useCatalogService()

  const recipe = useSubscribable(() => recipeBook.observeRecipe(id), [recipeBook, id])
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])

  const [index, setIndex] = useState(0)
  const timer = useTimer()
  useWakeLock(true)

  const found = recipe.data
  const steps = found?.steps ?? []
  const step = steps[index] ?? ''

  /** The ingredients this step actually names, when they can be spotted. */
  const relevant = useMemo(() => {
    if (!found || step === '') return []
    const haystack = matchKey(step)
    return found.lines.flatMap((line) => {
      const ingredient = (ingredients.data ?? []).find((item) => item.id === line.ingredientId)
      if (!ingredient) return []
      return containsWord(haystack, matchKey(ingredient.name)) ? [{ line, ingredient }] : []
    })
  }, [found, ingredients.data, step])

  const minutes = readStepDuration(step)

  if (!found || steps.length === 0) {
    return (
      <Screen title={fr.recipes.cookMode}>
        <EmptyState title={fr.recipes.noSteps} />
      </Screen>
    )
  }

  const go = (next: number) => {
    if (next < 0 || next >= steps.length) return
    timer.stop()
    setIndex(next)
  }

  return (
    <div
      className="flex min-h-dvh flex-col bg-surface"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <header className="flex items-center justify-between px-4 py-3">
        <span className="text-sm text-ink-muted">{fr.cook.step(index + 1, steps.length)}</span>
        <Link to={`/recipes/${found.id}`} className="min-h-11 px-2 text-accent">
          {fr.cook.exit}
        </Link>
      </header>

      <SwipeableRow onSwipedAway={() => go(index + 1)}>
        <main className="flex-1 px-6 py-6">
          <p className="text-2xl leading-relaxed">{step}</p>

          {minutes !== null ? (
            <div className="mt-6">
              {timer.remainingSeconds === null ? (
                <button
                  type="button"
                  className="min-h-14 w-full rounded-xl border border-accent text-lg font-semibold text-accent"
                  onClick={() => timer.start(minutes * 60)}
                >
                  {fr.cook.startTimer(minutes)}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <span
                    className={`flex-1 text-center text-4xl tabular-nums ${
                      timer.isDone ? 'text-accent' : ''
                    }`}
                  >
                    {timer.isDone ? fr.cook.timerDone : formatCountdown(timer.remainingSeconds)}
                  </span>
                  <button
                    type="button"
                    className="min-h-14 rounded-xl border border-line px-4"
                    onClick={timer.stop}
                  >
                    {fr.cook.stopTimer}
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {relevant.length > 0 ? (
            <section className="mt-8">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                {fr.cook.ingredientsForStep}
              </h2>
              <ul className="mt-2 space-y-1 text-lg">
                {relevant.map(({ line, ingredient }) => (
                  <li key={ingredient.id} className="flex justify-between gap-3">
                    <span>{ingredient.name}</span>
                    <span className="text-ink-muted">
                      {line.quantity === null || line.unit === null
                        ? ''
                        : formatQuantity({ value: line.quantity, unit: line.unit })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </main>
      </SwipeableRow>

      <nav className="mt-auto flex gap-3 p-4">
        <button
          type="button"
          className="min-h-16 flex-1 rounded-xl border border-line text-lg font-medium disabled:opacity-40"
          onClick={() => go(index - 1)}
          disabled={index === 0}
        >
          {fr.cook.previous}
        </button>
        {index === steps.length - 1 ? (
          <Link
            to={`/recipes/${found.id}`}
            className="flex min-h-16 flex-1 items-center justify-center rounded-xl bg-accent text-lg font-semibold text-accent-ink"
          >
            {fr.cook.finished}
          </Link>
        ) : (
          <button
            type="button"
            className="min-h-16 flex-1 rounded-xl bg-accent text-lg font-semibold text-accent-ink"
            onClick={() => go(index + 1)}
          >
            {fr.cook.next}
          </button>
        )}
      </nav>
    </div>
  )
}

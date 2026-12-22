import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Timer, X } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useCatalogService, useRecipeService } from '../container-context'
import { containsWord, matchKey } from '../../domain/text'
import { Button, IconButton } from '../components/button'
import { EmptyState, Screen } from '../components/layout'
import { formatNumber, formatQuantity } from '../format/quantity'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { formatCountdown, readStepDuration, useTimer } from '../hooks/use-timer'
import { useWakeLock } from '../hooks/use-wake-lock'
import { TestId } from '../test-ids'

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
  const [direction, setDirection] = useState(1)
  const timer = useTimer()
  useWakeLock(true)

  const found = recipe.data
  const steps = found?.steps ?? []
  const step = steps[index] ?? ''

  /** The ingredients this step actually names, when they can be spotted. */
  const relevant = useMemo(() => {
    if (!found || step === '') {
      return []
    }

    const haystack = matchKey(step)

    return found.lines.flatMap((line) => {
      const ingredient = (ingredients.data ?? []).find((item) => item.id === line.ingredientId)

      if (!ingredient) {
        return []
      }

      return containsWord(haystack, matchKey(ingredient.name)) ? [{ line, ingredient }] : []
    })
  }, [found, ingredients.data, step])

  const minutes = readStepDuration(step)

  // Nothing until the recipe is in: "no steps" would flash on every opening.
  if (recipe.isLoading) {
    return null
  }

  if (!found || steps.length === 0) {
    return (
      <Screen title={fr.recipes.cookMode} back>
        <EmptyState title={fr.recipes.noSteps} />
      </Screen>
    )
  }

  const go = (next: number) => {
    if (next < 0 || next >= steps.length) {
      return
    }

    // The timer keeps running: the oven does not care which step is on screen.
    setDirection(next > index ? 1 : -1)
    setIndex(next)
  }

  const isLast = index === steps.length - 1

  return (
    <div
      className="flex min-h-dvh flex-col bg-surface"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <header className="flex items-center gap-3 px-4 py-3">
        <div className="flex flex-1 gap-1">
          {steps.map((_, at) => (
            <span
              key={at}
              className={`h-1 flex-1 rounded-full transition-colors ${
                at <= index ? 'bg-accent' : 'bg-line'
              }`}
            />
          ))}
        </div>

        <Link to={`/recipes/${found.id}`}>
          <IconButton label={fr.cook.exit} tabIndex={-1}>
            <X size={20} />
          </IconButton>
        </Link>
      </header>

      <motion.main
        className="flex-1 px-6 py-4"
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          if (info.offset.x < -80) {
            go(index + 1)
          }

          if (info.offset.x > 80) {
            go(index - 1)
          }
        }}
      >
        <p
          className="text-sm font-semibold tracking-wide text-ink-faint uppercase"
          data-testid={TestId.CookProgress}
        >
          {fr.cook.step(index + 1, steps.length)}
        </p>

        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={index}
            data-testid={TestId.CookStep}
            initial={{ opacity: 0, x: direction * 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -32 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 font-display text-3xl leading-snug"
          >
            {step}
          </motion.p>
        </AnimatePresence>

        {minutes !== null || timer.remainingSeconds !== null ? (
          <div className="mt-8">
            {timer.remainingSeconds === null && minutes !== null ? (
              <Button
                variant="soft"
                size="lg"
                fullWidth
                icon={<Timer size={18} />}
                onClick={() => timer.start(minutes * 60)}
              >
                {fr.cook.startTimer(minutes)}
              </Button>
            ) : timer.remainingSeconds !== null ? (
              <div className="flex items-center gap-3 rounded-2xl bg-surface-sunken p-3">
                <motion.span
                  key={timer.isDone ? 'done' : 'running'}
                  animate={timer.isDone ? { scale: [1, 1.08, 1] } : {}}
                  transition={{ repeat: timer.isDone ? Infinity : 0, duration: 1.1 }}
                  className={`flex-1 text-center font-display text-4xl tabular-nums ${
                    timer.isDone ? 'text-accent' : ''
                  }`}
                >
                  {timer.isDone ? fr.cook.timerDone : formatCountdown(timer.remainingSeconds)}
                </motion.span>

                <Button variant="secondary" onClick={timer.stop}>
                  {fr.cook.stopTimer}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {relevant.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xs font-semibold tracking-[0.08em] text-ink-faint uppercase">
              {fr.cook.ingredientsForStep}
            </h2>

            <ul className="mt-3 space-y-2 text-lg">
              {relevant.map(({ line, ingredient }) => (
                <li key={ingredient.id} className="flex justify-between gap-3">
                  <span>{ingredient.name}</span>
                  <span className="text-ink-muted tabular-nums">
                    {line.quantity === null
                      ? ''
                      : line.unit === null
                        ? formatNumber(line.quantity)
                        : formatQuantity({ value: line.quantity, unit: line.unit })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </motion.main>

      <nav className="mt-auto flex gap-3 p-4">
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          className="min-h-16"
          icon={<ChevronLeft size={20} />}
          onClick={() => go(index - 1)}
          data-testid={TestId.CookPrevious}
          disabled={index === 0}
        >
          {fr.cook.previous}
        </Button>

        {isLast ? (
          <Link to={`/recipes/${found.id}`} className="flex-1" data-testid={TestId.CookFinish}>
            <Button variant="primary" size="lg" fullWidth className="min-h-16" tabIndex={-1}>
              {fr.cook.finished}
            </Button>
          </Link>
        ) : (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="min-h-16"
            icon={<ChevronRight size={20} />}
            onClick={() => go(index + 1)}
            data-testid={TestId.CookNext}
          >
            {fr.cook.next}
          </Button>
        )}
      </nav>
    </div>
  )
}

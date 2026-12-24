import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Dices, Lock, LockOpen, RefreshCw, TriangleAlert } from 'lucide-react'
import { useRecipeService } from '../container-context'
import type { Recipe } from '../../domain/model/recipe'
import { DIET_TAGS, FAMILY_TAGS, OCCASION_TAGS, Tag } from '../../domain/model/tag'
import { RelaxedConstraint, Weighting } from '../../domain/services/generate-meal-selection'
import { Button, IconButton } from './button'
import { Chip } from './chip'
import { dealSlots } from '../deal-slots'
import { formatDuration } from '../format/date'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { RecipeThumb } from './recipe-thumb'
import { Sheet } from './sheet'
import { Stepper } from './stepper'
import { TestId } from '../test-ids'

/** The generation sheet of SPEC.md §8.2. */

interface Slot {
  readonly recipe: Recipe
  readonly locked: boolean
  /** Which draw brought it: a dish drawn again is a new card, and turns over too. */
  readonly draw: number
}

/** Turning a card over: the old dish to its edge, then the new one from there. */
const TURN_AWAY_S = 0.13
const TURN_BACK_S = 0.2

/** The cards turn one after another, without making a long menu wait. */
const turnDelay = (index: number) => Math.min(index, 6) * 0.045

const isLocked = (slot: Slot) => slot.locked

const DURATIONS = [30, 45, 60] as const

const WEIGHTINGS: readonly (readonly [Weighting, string])[] = [
  [Weighting.FairRotation, fr.generate.weightingFair],
  [Weighting.Favorites, fr.generate.weightingFavorites],
  [Weighting.Uniform, fr.generate.weightingUniform],
]

const FILTER_TAGS: readonly Tag[] = [...DIET_TAGS, ...OCCASION_TAGS, ...FAMILY_TAGS]

export function GenerationSheet(props: { open: boolean; onClose: () => void }) {
  const recipeBook = useRecipeService()

  const [count, setCount] = useState(5)
  const [tags, setTags] = useState<readonly Tag[]>([])
  const [maxDuration, setMaxDuration] = useState<number | null>(null)
  const [weighting, setWeighting] = useState<Weighting>(Weighting.FairRotation)
  const [slots, setSlots] = useState<readonly Slot[]>([])
  const [relaxed, setRelaxed] = useState<readonly RelaxedConstraint[]>([])
  const [shortfall, setShortfall] = useState(0)
  const [busy, setBusy] = useState(false)
  const [hasDrawn, setHasDrawn] = useState(false)
  const [failed, setFailed] = useState(false)
  const drawnForThisOpening = useRef(false)
  const draws = useRef(0)

  /**
   * Draws dishes for every slot that does not stay. A reroll passes the dish it
   * replaces as `rerolled`, so the dice never bring the same dish back.
   */
  const draw = async (stays: (slot: Slot, index: number) => boolean, rerolled?: Recipe) => {
    setBusy(true)
    setFailed(false)

    try {
      const keepIds = slots.filter(stays).map((slot) => slot.recipe.id)
      const result = await recipeBook.generateMeals({
        count,
        ...(tags.length > 0 ? { tags } : {}),
        ...(maxDuration === null ? {} : { maxDurationMinutes: maxDuration }),
        weighting,
        lockedRecipeIds: keepIds,
        ...(rerolled ? { excludedRecipeIds: [rerolled.id] } : {}),
      })

      const picked = result.picked.filter((recipe) => !keepIds.includes(recipe.id))
      // Nothing else to offer: keep the dish rather than lose the slot.
      const recipes = rerolled ? [picked[0] ?? rerolled] : picked

      draws.current += 1
      const drawn = recipes.map((recipe) => ({ recipe, locked: false, draw: draws.current }))
      setSlots(dealSlots(slots, stays, drawn))

      setRelaxed(result.relaxedConstraints)
      setShortfall(rerolled ? 0 : result.shortfall)
      setHasDrawn(true)
    } catch (cause) {
      console.error(cause)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  /**
   * Opening the sheet draws straight away: you asked for dishes, here they are.
   * Nothing to press first, and no empty state to mistake for a failure — which
   * is exactly how the old version read. Closing it forgets the draw, so the
   * next opening is a fresh menu.
   */
  const isOpen = props.open

  useEffect(() => {
    if (!isOpen) {
      drawnForThisOpening.current = false
      setHasDrawn(false)
      setSlots([])
      setRelaxed([])
      setShortfall(0)
      setFailed(false)
      return
    }

    if (!drawnForThisOpening.current) {
      drawnForThisOpening.current = true
      void draw(isLocked)
    }
    // `draw` closes over the filters; reopening redraws with whatever they are now.
  }, [isOpen])

  /**
   * Changing a filter or the number of dishes redraws, keeping the locked
   * dishes. The menu on screen used to stay as it was, so picking
   * "Végétarien" and then "Ajouter" added the meat dishes anyway.
   */
  const filtersKey = JSON.stringify([count, tags, maxDuration, weighting])
  const drawnFilters = useRef(filtersKey)

  useEffect(() => {
    if (!isOpen || !hasDrawn || drawnFilters.current === filtersKey) {
      drawnFilters.current = filtersKey
      return
    }

    drawnFilters.current = filtersKey
    void draw(isLocked)
  }, [filtersKey, isOpen, hasDrawn])

  const toggleTag = (tag: Tag) => {
    setTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    )
  }

  const toggleLock = (index: number) => {
    setSlots((current) =>
      current.map((slot, at) => (at === index ? { ...slot, locked: !slot.locked } : slot)),
    )
  }

  const commit = async () => {
    setBusy(true)

    try {
      await recipeBook.commitGeneratedMeals(slots.map((slot) => slot.recipe.id))
      props.onClose()
    } catch (cause) {
      console.error(cause)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={props.open}
      title={fr.generate.title}
      onClose={props.onClose}
      footer={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            icon={<RefreshCw size={17} />}
            onClick={() => void draw(isLocked)}
            data-testid={TestId.GenerationRerollAll}
            disabled={busy}
          >
            {fr.generate.rerollAll}
          </Button>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => void commit()}
            data-testid={TestId.GenerationCommit}
            disabled={busy || slots.length === 0}
          >
            {fr.generate.commit(slots.length)}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <ul className="space-y-2">
          <AnimatePresence initial={false} mode="popLayout">
            {slots.map((slot, index) => (
              // A place in the menu, not a dish: what changes in it turns over.
              <motion.li
                key={index}
                data-testid={TestId.GeneratedDish}
                layout
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              >
                <AnimatePresence initial={false} mode="wait">
                  <motion.div
                    key={`${slot.draw}-${slot.recipe.id}`}
                    style={{ transformPerspective: 900 }}
                    initial={{ rotateX: -90 }}
                    animate={{
                      rotateX: 0,
                      transition: { duration: TURN_BACK_S, ease: 'easeOut' },
                    }}
                    // The dish turning away is already replaced: a tap on its
                    // lock would lock the one not shown yet.
                    exit={{
                      rotateX: 90,
                      pointerEvents: 'none',
                      transition: {
                        duration: TURN_AWAY_S,
                        ease: 'easeIn',
                        delay: turnDelay(index),
                        pointerEvents: { duration: 0 },
                      },
                    }}
                    className={`flex items-center gap-3 rounded-2xl border p-2 ${
                      slot.locked
                        ? 'border-accent bg-accent-soft/40'
                        : 'border-line bg-surface-raised'
                    }`}
                  >
                    <RecipeThumb recipe={slot.recipe} size={52} />

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{slot.recipe.name}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {[
                          formatDuration(slot.recipe.durationMinutes),
                          ...slot.recipe.tags.map(formatTag),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    <IconButton
                      label={slot.locked ? fr.generate.unlock : fr.generate.lock}
                      aria-pressed={slot.locked}
                      data-testid={TestId.GeneratedDishLock}
                      onClick={() => toggleLock(index)}
                      className={slot.locked ? 'text-accent' : 'text-ink-faint'}
                    >
                      {slot.locked ? <Lock size={17} /> : <LockOpen size={17} />}
                    </IconButton>

                    <IconButton
                      label={fr.generate.reroll}
                      disabled={busy}
                      onClick={() => void draw((_, at) => at !== index, slot.recipe)}
                      className="text-ink-faint"
                    >
                      <Dices size={18} />
                    </IconButton>
                  </motion.div>
                </AnimatePresence>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        {hasDrawn && slots.length === 0 && !busy ? (
          <p className="rounded-2xl bg-surface-sunken p-4 text-center text-sm text-ink-muted">
            {fr.generate.empty}
          </p>
        ) : null}

        {relaxed.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-accent/40 bg-accent-soft/50 p-3 text-sm"
          >
            <p className="flex items-center gap-2 font-semibold text-accent-soft-ink">
              <TriangleAlert size={16} />
              {fr.generate.relaxedTitle}
            </p>
            <ul className="mt-1 list-inside list-disc text-ink-muted">
              {relaxed.map((constraint) => (
                <li key={constraint}>{fr.generate.relaxed[constraint]}</li>
              ))}
            </ul>
          </motion.div>
        ) : null}

        {failed ? <p className="text-sm text-danger">{fr.common.error}</p> : null}

        {shortfall > 0 ? (
          <p className="text-sm text-danger">{fr.generate.shortfall(shortfall)}</p>
        ) : null}

        <div className="flex items-center justify-between">
          <span className="font-medium">{fr.generate.count}</span>
          <Stepper
            value={count}
            onChange={setCount}
            label={fr.generate.count}
            step={1}
            min={1}
            max={14}
          />
        </div>

        <Filters
          title={fr.generate.maxDuration}
          items={[
            ...DURATIONS.map((minutes) => ({
              key: String(minutes),
              label: formatDuration(minutes),
              selected: maxDuration === minutes,
              onClick: () => setMaxDuration(maxDuration === minutes ? null : minutes),
            })),
            {
              key: 'none',
              label: fr.generate.noLimit,
              selected: maxDuration === null,
              onClick: () => setMaxDuration(null),
            },
          ]}
        />

        <Filters
          title={fr.generate.weighting}
          items={WEIGHTINGS.map(([value, label]) => ({
            key: value,
            label,
            selected: weighting === value,
            onClick: () => setWeighting(value),
          }))}
        />

        <Filters
          title={fr.edit.tags}
          items={FILTER_TAGS.map((tag) => ({
            key: tag,
            label: formatTag(tag),
            selected: tags.includes(tag),
            onClick: () => toggleTag(tag),
          }))}
        />
      </div>
    </Sheet>
  )
}

interface FilterItem {
  readonly key: string
  readonly label: string
  readonly selected: boolean
  readonly onClick: () => void
}

function Filters(props: { title: string; items: readonly FilterItem[] }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-ink-muted">{props.title}</p>
      <div className="flex flex-wrap gap-2">
        {props.items.map((item) => (
          <Chip key={item.key} selected={item.selected} onClick={item.onClick}>
            {item.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}

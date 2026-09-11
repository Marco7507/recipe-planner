import { useState } from 'react'
import type { Recipe } from '../../domain/model/recipe'
import { Weighting, type RelaxedConstraint } from '../../domain/services/generate-meal-selection'
import { FAMILY_TAGS, DIET_TAGS, OCCASION_TAGS, type Tag } from '../../domain/model/tag'
import { useRecipeService } from '../container-context'
import { formatDuration } from '../format/date'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { RecipeThumb } from './recipe-thumb'
import { Sheet } from './sheet'
import { Stepper } from './stepper'

/** The generation sheet of SPEC.md §8.2. */

interface Slot {
  readonly recipe: Recipe
  readonly locked: boolean
}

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

  const draw = async (keep: readonly Slot[]) => {
    setBusy(true)
    try {
      const keepIds = keep.map((slot) => slot.recipe.id)
      const result = await recipeBook.generateMeals({
        count,
        ...(tags.length > 0 ? { tags } : {}),
        ...(maxDuration === null ? {} : { maxDurationMinutes: maxDuration }),
        weighting,
        lockedRecipeIds: keepIds,
      })
      const fresh = result.picked.filter((recipe) => !keepIds.includes(recipe.id))
      setSlots([...keep, ...fresh.map((recipe) => ({ recipe, locked: false }))])
      setRelaxed(result.relaxedConstraints)
      setShortfall(result.shortfall)
    } finally {
      setBusy(false)
    }
  }

  const toggleTag = (tag: Tag) =>
    setTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    )

  const commit = async () => {
    await recipeBook.commitGeneratedMeals(slots.map((slot) => slot.recipe.id))
    props.onClose()
  }

  return (
    <Sheet
      open={props.open}
      title={fr.generate.title}
      onClose={props.onClose}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            className="min-h-12 flex-1 rounded-xl border border-line font-medium disabled:opacity-40"
            onClick={() => void draw(slots.filter((slot) => slot.locked))}
            disabled={busy}
          >
            {slots.length === 0 ? fr.generate.title : fr.generate.rerollAll}
          </button>
          <button
            type="button"
            className="min-h-12 flex-1 rounded-xl bg-accent font-semibold text-accent-ink disabled:opacity-40"
            onClick={() => void commit()}
            disabled={busy || slots.length === 0}
          >
            {fr.generate.commit(slots.length)}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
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

        <div>
          <p className="mb-2 font-medium">{fr.generate.maxDuration}</p>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((minutes) => (
              <Chip
                key={minutes}
                selected={maxDuration === minutes}
                onClick={() => setMaxDuration(maxDuration === minutes ? null : minutes)}
              >
                {formatDuration(minutes)}
              </Chip>
            ))}
            <Chip selected={maxDuration === null} onClick={() => setMaxDuration(null)}>
              {fr.generate.noLimit}
            </Chip>
          </div>
        </div>

        <div>
          <p className="mb-2 font-medium">{fr.generate.weighting}</p>
          <div className="flex flex-wrap gap-2">
            {WEIGHTINGS.map(([value, label]) => (
              <Chip key={value} selected={weighting === value} onClick={() => setWeighting(value)}>
                {label}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 font-medium">{fr.edit.tags}</p>
          <div className="flex flex-wrap gap-2">
            {FILTER_TAGS.map((tag) => (
              <Chip key={tag} selected={tags.includes(tag)} onClick={() => toggleTag(tag)}>
                {formatTag(tag)}
              </Chip>
            ))}
          </div>
        </div>

        {relaxed.length > 0 ? (
          <div className="rounded-xl border border-line bg-surface-raised p-3 text-sm">
            <p className="font-medium">{fr.generate.relaxedTitle}</p>
            <ul className="mt-1 list-inside list-disc text-ink-muted">
              {relaxed.map((constraint) => (
                <li key={constraint}>{fr.generate.relaxed[constraint]}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {shortfall > 0 ? (
          <p className="text-sm text-danger">{fr.generate.shortfall(shortfall)}</p>
        ) : null}

        <ul className="space-y-2">
          {slots.map((slot, index) => (
            <li
              key={slot.recipe.id}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-raised p-2"
            >
              <RecipeThumb recipe={slot.recipe} size={48} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{slot.recipe.name}</p>
                <p className="truncate text-xs text-ink-muted">
                  {[formatDuration(slot.recipe.durationMinutes), ...slot.recipe.tags.map(formatTag)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                className="min-h-11 min-w-11 text-lg"
                aria-label={slot.locked ? fr.generate.unlock : fr.generate.lock}
                aria-pressed={slot.locked}
                onClick={() =>
                  setSlots((current) =>
                    current.map((item, at) =>
                      at === index ? { ...item, locked: !item.locked } : item,
                    ),
                  )
                }
              >
                {slot.locked ? '🔒' : '🔓'}
              </button>
              <button
                type="button"
                className="min-h-11 min-w-11 text-lg disabled:opacity-40"
                aria-label={fr.generate.reroll}
                disabled={busy}
                onClick={() => void draw(slots.filter((_, at) => at !== index))}
              >
                🎲
              </button>
            </li>
          ))}
        </ul>

        {slots.length === 0 && !busy ? (
          <p className="py-6 text-center text-sm text-ink-muted">{fr.generate.empty}</p>
        ) : null}
      </div>
    </Sheet>
  )
}

function Chip(props: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.selected}
      className={`min-h-11 rounded-full border px-3 text-sm ${
        props.selected
          ? 'border-accent bg-accent text-accent-ink'
          : 'border-line bg-surface-raised text-ink'
      }`}
    >
      {props.children}
    </button>
  )
}

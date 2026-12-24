import { AnimatePresence, motion } from 'motion/react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import {
  DIET_TAGS,
  FAMILY_TAGS,
  OCCASION_TAGS,
  Tag,
  TagFamily,
  TYPE_TAGS,
} from '../../domain/model/tag'
import { formatDuration } from '../format/date'
import { formatTag, formatTagFamily } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useIsTabActive } from '../tab-active-context'
import { Button } from './button'
import { Chip } from './chip'
import { Sheet } from './sheet'
import { TestId } from '../test-ids'

/**
 * Searching and filtering the recipe book, built for a phone.
 *
 * It used to be one horizontal strip of 26 chips — sorts, times and every tag —
 * so most of them sat off screen, and so did the ones that were on. It is now
 * two levels:
 *
 * - under the search field, the few filters people reach for most, or — once
 *   anything is on — exactly what is on, each removable with its ×;
 * - a "Filtres" panel with everything, grouped, wrapping onto as many lines as
 *   it needs, and a button that says how many recipes are left.
 *
 * The state lives in the URL, so Back from a recipe returns to the same list.
 */

export enum Sort {
  Alphabetical = 'alphabetical',
  Recent = 'recent',
  NeverCooked = 'never-cooked',
}

const SORTS: readonly (readonly [Sort, string])[] = [
  [Sort.Alphabetical, fr.recipes.sortAlphabetical],
  [Sort.Recent, fr.recipes.sortRecent],
  [Sort.NeverCooked, fr.recipes.sortNeverCooked],
]

/** "Ready in at most…", in minutes. */
const MAX_DURATIONS: readonly number[] = [15, 30, 45, 60]

/** Offered under the search field while nothing is on: the common asks. */
const QUICK_DURATION = 30
const QUICK_TAGS: readonly Tag[] = [Tag.DietVegetarian, Tag.TypeMain]

const TAG_GROUPS: readonly (readonly [TagFamily, readonly Tag[]])[] = [
  [TagFamily.Type, TYPE_TAGS],
  [TagFamily.Diet, DIET_TAGS],
  [TagFamily.Occasion, OCCASION_TAGS],
  [TagFamily.Family, FAMILY_TAGS],
]

const SORT_VALUES: readonly string[] = Object.values(Sort)
const TAG_VALUES: readonly string[] = Object.values(Tag)

export interface RecipeFilters {
  readonly search: string
  readonly sort: Sort
  readonly tags: readonly Tag[]
  readonly maxDuration: number | null
}

export type SetRecipeFilters = (patch: Partial<RecipeFilters>) => void

/**
 * The search, sort and filters, read from and written to the URL. Updates
 * replace the history entry rather than pushing one: Back leaves the screen, it
 * does not undo a chip.
 */
export function useRecipeFilters(): [RecipeFilters, SetRecipeFilters] {
  const [current, setParams] = useSearchParams()
  const isActive = useIsTabActive()

  // The page stays mounted while another one is on screen, whose address says
  // nothing about these filters: it keeps the last ones that were its own.
  const [own, setOwn] = useState(current)

  if (isActive && own !== current) {
    setOwn(current)
  }

  const params = isActive ? current : own

  const sortParam = params.get('sort') ?? ''
  const maxParam = Number(params.get('max'))

  const filters: RecipeFilters = {
    search: params.get('q') ?? '',
    sort: SORT_VALUES.includes(sortParam) ? (sortParam as Sort) : Sort.Alphabetical,
    tags: (params.get('tags') ?? '')
      .split(',')
      .filter((tag): tag is Tag => TAG_VALUES.includes(tag)),
    maxDuration: MAX_DURATIONS.includes(maxParam) ? maxParam : null,
  }

  const update: SetRecipeFilters = (patch) => {
    const next = { ...filters, ...patch }
    const search = new URLSearchParams()

    if (next.search !== '') {
      search.set('q', next.search)
    }

    if (next.sort !== Sort.Alphabetical) {
      search.set('sort', next.sort)
    }

    if (next.tags.length > 0) {
      search.set('tags', next.tags.join(','))
    }

    if (next.maxDuration !== null) {
      search.set('max', String(next.maxDuration))
    }

    // Rendered at once, not as the low-priority update a navigation is by
    // default: on a slow phone the next key or tap came before that render and
    // started from the old filters, dropping letters and undoing « Tout effacer ».
    setParams(search, { replace: true, preventScrollReset: true, flushSync: true })
  }

  return [filters, update]
}

/** How many filters are on — the sort counts when it is not the default. */
export function countActiveFilters(filters: RecipeFilters): number {
  return (
    filters.tags.length +
    (filters.maxDuration === null ? 0 : 1) +
    (filters.sort === Sort.Alphabetical ? 0 : 1)
  )
}

const toggled = (tags: readonly Tag[], tag: Tag): readonly Tag[] =>
  tags.includes(tag) ? tags.filter((item) => item !== tag) : [...tags, tag]

const durationLabel = (minutes: number) => fr.recipes.maxDuration(formatDuration(minutes))

const sortLabel = (sort: Sort) => SORTS.find(([value]) => value === sort)?.[1] ?? ''

/** Search field, the "Filtres" button, and the row of quick or active filters. */
export function RecipeFilterBar(props: {
  filters: RecipeFilters
  onChange: SetRecipeFilters
  onOpenPanel: () => void
}) {
  const { filters, onChange } = props
  const active = countActiveFilters(filters)

  return (
    <div className="space-y-2.5 px-4 pb-3">
      <div className="flex items-center gap-2">
        <div className="relative flex flex-1 items-center">
          <Search size={18} className="pointer-events-none absolute left-4 text-ink-faint" />

          <input
            value={filters.search}
            onChange={(event) => onChange({ search: event.target.value })}
            placeholder={fr.recipes.searchPlaceholder}
            aria-label={fr.recipes.searchPlaceholder}
            type="search"
            data-testid={TestId.RecipeSearch}
            className="min-h-12 w-full rounded-2xl border border-line bg-surface-raised pr-4 pl-11 shadow-sm outline-none placeholder:text-ink-faint focus:border-accent focus:ring-4 focus:ring-accent/12"
          />
        </div>

        <button
          type="button"
          onClick={props.onOpenPanel}
          data-testid={TestId.FiltersOpen}
          aria-label={active > 0 ? fr.recipes.filtersWithCount(active) : fr.recipes.filters}
          className={`relative flex min-h-12 shrink-0 items-center gap-2 rounded-2xl border px-3.5 font-medium shadow-sm active:scale-[0.97] ${
            active > 0
              ? 'border-accent bg-accent-soft text-accent-soft-ink'
              : 'border-line bg-surface-raised text-ink hover:bg-surface-sunken'
          }`}
        >
          <SlidersHorizontal size={18} />
          <span>{fr.recipes.filters}</span>

          {active > 0 ? (
            <span className="flex size-5 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-ink tabular-nums">
              {active}
            </span>
          ) : null}
        </button>
      </div>

      {/* Wraps instead of scrolling sideways: everything here is in view. */}
      <div className="flex flex-wrap items-center gap-2">
        {active > 0 ? (
          <ActiveFilters filters={filters} onChange={onChange} />
        ) : (
          <>
            <Chip selected={false} onClick={() => onChange({ maxDuration: QUICK_DURATION })}>
              {durationLabel(QUICK_DURATION)}
            </Chip>

            {QUICK_TAGS.map((tag) => (
              <Chip key={tag} selected={false} onClick={() => onChange({ tags: [tag] })}>
                {formatTag(tag)}
              </Chip>
            ))}
          </>
        )}
      </div>
    </div>
  )
}

/** What is on, each with its ×, and a way to clear everything. */
function ActiveFilters(props: { filters: RecipeFilters; onChange: SetRecipeFilters }) {
  const { filters, onChange } = props

  return (
    <>
      <AnimatePresence initial={false} mode="popLayout">
        {filters.sort === Sort.Alphabetical ? null : (
          <RemovableChip
            key="sort"
            label={sortLabel(filters.sort)}
            onRemove={() => onChange({ sort: Sort.Alphabetical })}
          />
        )}

        {filters.maxDuration === null ? null : (
          <RemovableChip
            key="duration"
            label={durationLabel(filters.maxDuration)}
            onRemove={() => onChange({ maxDuration: null })}
          />
        )}

        {filters.tags.map((tag) => (
          <RemovableChip
            key={tag}
            label={formatTag(tag)}
            onRemove={() => onChange({ tags: toggled(filters.tags, tag) })}
          />
        ))}
      </AnimatePresence>

      <button
        type="button"
        className="min-h-10 rounded-full px-3 text-sm font-medium text-accent hover:bg-accent-soft"
        data-testid={TestId.FiltersClear}
        onClick={() => onChange({ sort: Sort.Alphabetical, tags: [], maxDuration: null })}
      >
        {fr.recipes.clearFilters}
      </button>
    </>
  )
}

function RemovableChip(props: { label: string; onRemove: () => void }) {
  return (
    <motion.button
      layout
      type="button"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.15 }}
      onClick={props.onRemove}
      aria-label={fr.recipes.removeFilter(props.label)}
      className="inline-flex min-h-10 items-center gap-1 rounded-full border border-accent bg-accent pr-2 pl-3.5 text-sm font-medium text-accent-ink shadow-sm active:scale-[0.97]"
    >
      {props.label}
      <X size={15} strokeWidth={2.4} aria-hidden />
    </motion.button>
  )
}

/** Every filter, grouped, with the number of recipes they leave. */
export function RecipeFiltersSheet(props: {
  open: boolean
  onClose: () => void
  filters: RecipeFilters
  onChange: SetRecipeFilters
  resultCount: number
}) {
  const { filters, onChange } = props

  return (
    <Sheet
      open={props.open}
      title={fr.recipes.filters}
      onClose={props.onClose}
      footer={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="lg"
            disabled={countActiveFilters(filters) === 0}
            onClick={() => onChange({ sort: Sort.Alphabetical, tags: [], maxDuration: null })}
          >
            {fr.recipes.resetFilters}
          </Button>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={props.onClose}
            data-testid={TestId.FiltersApply}
          >
            {fr.recipes.showResults(props.resultCount)}
          </Button>
        </div>
      }
    >
      <div className="space-y-6 pb-2">
        <Group title={fr.recipes.sort}>
          {SORTS.map(([value, label]) => (
            <Chip
              key={value}
              selected={filters.sort === value}
              onClick={() => onChange({ sort: value })}
            >
              {label}
            </Chip>
          ))}
        </Group>

        <Group title={fr.recipes.prepTime}>
          {MAX_DURATIONS.map((minutes) => (
            <Chip
              key={minutes}
              selected={filters.maxDuration === minutes}
              testId={TestId.FilterDuration}
              onClick={() =>
                onChange({ maxDuration: filters.maxDuration === minutes ? null : minutes })
              }
            >
              {durationLabel(minutes)}
            </Chip>
          ))}
        </Group>

        {TAG_GROUPS.map(([family, tags]) => (
          <Group key={family} title={formatTagFamily(family)}>
            {tags.map((tag) => (
              <Chip
                key={tag}
                selected={filters.tags.includes(tag)}
                testId={TestId.FilterTag}
                onClick={() => onChange({ tags: toggled(filters.tags, tag) })}
              >
                {formatTag(tag)}
              </Chip>
            ))}
          </Group>
        ))}
      </div>
    </Sheet>
  )
}

function Group(props: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-ink-muted">{props.title}</h3>
      <div className="flex flex-wrap gap-2">{props.children}</div>
    </section>
  )
}

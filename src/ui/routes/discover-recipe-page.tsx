import { useEffect, useMemo, useState } from 'react'
import { BookOpen, ExternalLink, Heart, Plus, SearchX } from 'lucide-react'
import type { CatalogSource, CatalogRecipe } from '../../domain/model/catalog-recipe'
import type { Ingredient } from '../../domain/model/ingredient'
import type { Unit } from '../../domain/model/unit'
import { inferAisle } from '../../domain/services/infer-aisle'
import { parseIngredientLines } from '../../domain/services/parse-ingredient-lines'
import { AddToLibraryFailure } from '../../application/services/discover-service'
import { CatalogFailure } from '../../application/ports'
import type { AppSettings } from '../../domain/model/app-settings'
import { useParams } from 'react-router'
import { useContainer } from '../container-context'
import { Button, ButtonLink } from '../components/button'
import { EmptyState, Screen, Section } from '../components/layout'
import { NameTile } from '../components/recipe-thumb'
import { Stepper } from '../components/stepper'
import { formatAisle } from '../format/aisle-label'
import { formatCatalogCategory, formatCatalogMeta } from '../format/catalog-label'
import { formatNumber, formatQuantity } from '../format/quantity'
import { useAddToLibrary } from '../hooks/use-add-to-library'
import { useSubscribable } from '../hooks/use-subscribable'
import { fr } from '../i18n/fr'

/**
 * A catalogue recipe, read-only, before it is in the book (SPEC.md §5.11).
 *
 * Its lines are shown as the app will understand them once added — quantity,
 * ingredient and the aisle it will land in on the list — so what one tap is
 * about to save is visible first.
 */

enum LoadStatus {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed',
}

type Loaded =
  | { readonly status: LoadStatus.Loading }
  | {
      readonly status: LoadStatus.Ready
      readonly recipe: CatalogRecipe
      readonly source: CatalogSource
    }
  | { readonly status: LoadStatus.Failed; readonly reason: CatalogFailure | AddToLibraryFailure }

export function DiscoverRecipePage() {
  const { id = '' } = useParams()
  const { discover } = useContainer()
  const [loaded, setLoaded] = useState<Loaded>({ status: LoadStatus.Loading })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true

    discover
      .findCatalogRecipe(id)
      .then((result) => {
        if (!current) {
          return
        }

        if (!result.ok) {
          setLoaded({ status: LoadStatus.Failed, reason: result.reason })
          return
        }

        setLoaded(
          result.recipe === null
            ? { status: LoadStatus.Failed, reason: AddToLibraryFailure.NotFound }
            : { status: LoadStatus.Ready, recipe: result.recipe, source: result.source },
        )
      })
      .catch((cause: unknown) => {
        console.error(cause)

        if (current) {
          setLoaded({ status: LoadStatus.Failed, reason: CatalogFailure.Unavailable })
        }
      })

    return () => {
      current = false
    }
  }, [discover, id, attempt])

  if (loaded.status === LoadStatus.Loading) {
    return (
      <Screen title={fr.common.loading} back>
        {null}
      </Screen>
    )
  }

  if (loaded.status === LoadStatus.Failed) {
    return (
      <Screen title={fr.discover.discover} back>
        <EmptyState
          icon={<SearchX size={26} />}
          title={fr.discover.failures[loaded.reason]}
          hint={fr.discover.failureHints[loaded.reason]}
        >
          {loaded.reason === AddToLibraryFailure.NotFound ? null : (
            <Button
              variant="secondary"
              onClick={() => {
                setLoaded({ status: LoadStatus.Loading })
                setAttempt(attempt + 1)
              }}
            >
              {fr.discover.retry}
            </Button>
          )}
        </EmptyState>
      </Screen>
    )
  }

  return <CatalogRecipeView recipe={loaded.recipe} source={loaded.source} />
}

function CatalogRecipeView(props: { recipe: CatalogRecipe; source: CatalogSource }) {
  const { recipe, source } = props
  const { catalog, discover, shoppingList } = useContainer()
  const { add, pending } = useAddToLibrary()

  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const library = useSubscribable(() => discover.observeLibrarySources(), [discover])
  const activeList = useSubscribable(() => shoppingList.observeActiveList(), [shoppingList])

  const [servings, setServings] = useState<number | null>(null)
  const [stepsOpen, setStepsOpen] = useState(false)

  // A professional recipe is written for ten or for forty: shown at the
  // household's usual size, it is a recipe for home. With no size given there
  // is nothing to scale from, so the quantities stay as written.
  const wanted = servings ?? settings.data?.defaultServings ?? recipe.servings ?? 2
  const scale = recipe.servings === null ? 1 : wanted / recipe.servings

  const sections = useMemo(
    () => groupLines(recipe, ingredients.data ?? [], settings.data),
    [recipe, ingredients.data, settings.data],
  )

  const inLibrary = library.data?.has(recipe.sourceUrl) ?? false
  const busy = pending.has(recipe.id)
  const meta = [formatCatalogMeta(recipe), formatCatalogCategory(recipe)].filter(Boolean)

  // The dish goes on the list at the stepper's servings — replacing them if it
  // is already there, as on any recipe (§8.3).
  const addToList = () =>
    add(recipe.id, {
      message: fr.discover.addedAndListed,
      then: async (recipeId) => {
        const listed = (activeList.data?.entries ?? []).some(
          (item) => item.entry.recipeId === recipeId,
        )

        if (listed) {
          await shoppingList.changeEntryServings(recipeId, wanted)
          return
        }

        await shoppingList.addRecipe(recipeId, wanted)
      },
    })

  return (
    <Screen title={recipe.name} back>
      <div className="relative mt-3">
        <NameTile name={recipe.name} className="h-36 w-full" initial />
        <p className="absolute inset-x-3 bottom-2.5 truncate rounded-lg bg-black/45 px-2.5 py-1 text-xs font-medium text-white">
          {fr.discover.noPhoto}
        </p>
      </div>

      <p className="mt-3 text-sm text-ink-muted">{meta.join(' · ')}</p>

      {recipe.chef ? (
        <p className="mt-1 text-sm text-ink-muted">{fr.discover.chef(recipe.chef)}</p>
      ) : null}

      {recipe.intro ? <p className="mt-3 leading-relaxed">{recipe.intro}</p> : null}

      <div className="mt-5">
        {inLibrary ? (
          <LibraryLink sourceUrl={recipe.sourceUrl} />
        ) : (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Heart size={18} />}
            disabled={busy}
            onClick={() => void add(recipe.id)}
          >
            {fr.discover.add}
          </Button>
        )}
      </div>

      {/* Servings only matter to the list, so they sit with it (§8.3). */}
      <div className="mt-2 flex items-center gap-2">
        {recipe.servings === null ? null : (
          <Stepper value={wanted} onChange={setServings} label={fr.common.servings} />
        )}

        <Button
          variant="soft"
          size="lg"
          fullWidth
          icon={<Plus size={18} />}
          disabled={busy}
          onClick={() => void addToList()}
        >
          {fr.recipes.addToList}
        </Button>
      </div>

      <Section title={fr.recipes.ingredients} hint={fr.discover.inferredAisle}>
        {sections.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.recipes.noIngredients}</p>
        ) : (
          <div className="space-y-4">
            {sections.map((section, sectionIndex) => (
              <div key={sectionIndex}>
                {section.title ? (
                  <h3 className="mb-1.5 text-sm font-semibold text-ink-muted">{section.title}</h3>
                ) : null}

                <ul className="divide-y divide-line rounded-2xl border border-line bg-surface-raised px-3">
                  {section.lines.map((line, index) => (
                    <li key={index} className="flex justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="block">{line.name}</span>
                        <span className="block text-xs text-ink-faint">{line.aisle}</span>
                      </span>

                      <span className="shrink-0 font-medium text-ink-muted tabular-nums">
                        {formatLineQuantity(line, scale)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title={fr.recipes.steps}>
        {recipe.steps.length === 0 ? (
          <p className="text-sm text-ink-muted">{fr.recipes.noSteps}</p>
        ) : (
          <>
            {stepsOpen ? (
              <ol className="mb-3 space-y-3">
                {recipe.steps.map((step, index) => (
                  <li key={index} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-soft-ink">
                      {index + 1}
                    </span>
                    <span className="pt-0.5 leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            ) : null}

            <Button
              variant="secondary"
              fullWidth
              aria-expanded={stepsOpen}
              onClick={() => setStepsOpen(!stepsOpen)}
            >
              {stepsOpen ? fr.discover.hideSteps : fr.discover.showSteps(recipe.steps.length)}
            </Button>
          </>
        )}
      </Section>

      {/* Owed to the licence, but not what the page is for: it closes it. */}
      <p className="border-t border-line pt-4 text-xs text-ink-faint">
        {fr.discover.source(source.name, source.licence)} ·{' '}
        <a
          href={recipe.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 underline decoration-line-strong underline-offset-2"
        >
          {fr.discover.viewSource}
          <ExternalLink size={12} aria-hidden />
        </a>
      </p>

      <div className="h-6" />
    </Screen>
  )
}

/** « Dans mes recettes », leading to the book's own copy of the recipe. */
function LibraryLink(props: { sourceUrl: string }) {
  const { recipeBook } = useContainer()
  const cards = useSubscribable(() => recipeBook.observeCatalog(), [recipeBook])
  const own = (cards.data ?? []).find((card) => card.recipe.sourceUrl === props.sourceUrl)

  if (!own) {
    return (
      <Button variant="secondary" size="lg" fullWidth icon={<Heart size={18} />} disabled>
        {fr.discover.inLibrary}
      </Button>
    )
  }

  return (
    <ButtonLink
      to={`/recipes/${own.recipe.id}`}
      variant="secondary"
      size="lg"
      fullWidth
      icon={<BookOpen size={18} />}
    >
      {fr.discover.inLibrary}
    </ButtonLink>
  )
}

interface ShownLine {
  readonly name: string
  readonly aisle: string
  readonly quantity: number | null
  readonly unit: Unit | null
}

interface ShownSection {
  readonly title: string | null
  readonly lines: readonly ShownLine[]
}

/**
 * The lines as the book will read them once added: through the same parser
 * (§5.7) and the same aisle rule as typing them, grouped by sub-preparation.
 */
function groupLines(
  recipe: CatalogRecipe,
  ingredients: readonly Ingredient[],
  settings: AppSettings | undefined,
): readonly ShownSection[] {
  const sections: { title: string | null; lines: ShownLine[] }[] = []

  for (const line of recipe.ingredients) {
    const [parsed] = parseIngredientLines(line.text, ingredients)

    if (!parsed) {
      continue
    }

    const last = sections.at(-1)
    const section = last && last.title === line.section ? last : { title: line.section, lines: [] }

    if (section !== last) {
      sections.push(section)
    }

    section.lines.push({
      name: parsed.ingredient?.name ?? parsed.name,
      aisle: formatAisle(parsed.ingredient?.aisle ?? inferAisle(parsed.name), settings),
      quantity: parsed.quantity,
      unit: parsed.unit,
    })
  }

  return sections
}

function formatLineQuantity(line: ShownLine, scale: number): string {
  if (line.quantity === null) {
    return ''
  }

  if (line.unit === null) {
    return formatNumber(line.quantity * scale)
  }

  return formatQuantity({ value: line.quantity * scale, unit: line.unit })
}

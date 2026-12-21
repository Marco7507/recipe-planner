// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import { CatalogFailure, type Subscribable } from '../../src/application/ports'
import type { CatalogSearch } from '../../src/application/services/discover-service'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import {
  CatalogCategory,
  CatalogDifficulty,
  type CatalogRecipe,
  type CatalogSource,
} from '../../src/domain/model/catalog-recipe'
import { ToastProvider } from '../../src/ui/components/toast'
import { ContainerProvider } from '../../src/ui/container-context'
import { DiscoverRecipePage } from '../../src/ui/routes/discover-recipe-page'
import { RecipesPage } from '../../src/ui/routes/recipes-page'
import { aRecipe } from '../support/entities'
import { stubServices } from '../support/ui'

/**
 * « Découvrir » (SPEC.md §5.11): the catalogue sits beside the book, a heart
 * keeps a recipe and the toast takes it back, and a catalogue that cannot be
 * read says so instead of leaving an empty screen.
 */

afterEach(cleanup)

const of = <T,>(value: T): Subscribable<T> => ({
  subscribe: (observer) => {
    observer.next(value)
    return { unsubscribe: () => undefined }
  },
})

const SOURCE: CatalogSource = {
  name: 'METRO France',
  url: 'https://www.data.gouv.fr/datasets/recettes',
  licence: 'Licence Ouverte 2.0',
}

const TART: CatalogRecipe = {
  id: 'metro-rec-0001',
  name: 'Tarte aux pommes',
  category: CatalogCategory.Dessert,
  chef: null,
  intro: null,
  servings: 10,
  durationMinutes: 45,
  difficulty: CatalogDifficulty.Easy,
  ingredients: [
    { section: 'Pour la pâte', text: '500g Farine' },
    { section: 'Pour la garniture', text: '1 demi-botte Menthe' },
  ],
  steps: ['Étaler la pâte.', 'Cuire 30 min.'],
  sourceUrl: 'https://www.metro.fr/recettes/tarte',
}

const found = (recipes: readonly CatalogRecipe[]): CatalogSearch => ({
  ok: true,
  recipes,
  source: SOURCE,
})

function setup(options: {
  url: string
  searchCatalog?: (criteria: unknown) => Promise<CatalogSearch>
  library?: ReadonlySet<string>
}) {
  const discover = {
    searchCatalog: vi.fn(options.searchCatalog ?? (async () => found([TART]))),
    findCatalogRecipe: vi.fn(async (id: string) => ({
      ok: true,
      recipe: id === TART.id ? TART : null,
      source: SOURCE,
    })),
    observeLibrarySources: () => of(options.library ?? new Set<string>()),
    addToLibrary: vi.fn(async () => ({
      ok: true,
      recipe: aRecipe('book-1', { name: TART.name, sourceUrl: TART.sourceUrl }),
      alreadyInLibrary: false,
    })),
  }

  const recipeBook = {
    observeCatalog: () => of([]),
    delete: vi.fn(async () => undefined),
  }

  const services = stubServices({
    discover: discover as unknown as AppServices['discover'],
    recipeBook: recipeBook as unknown as AppServices['recipeBook'],
    catalog: {
      observeIngredients: () => of([]),
      observeSettings: () => of(defaultAppSettings(0)),
    } as unknown as AppServices['catalog'],
    shoppingList: {
      observeRecentShoppingRecipes: () => of(null),
      observeActiveList: () =>
        of({ list: null, lines: [], entries: [], checkedCount: 0, totalCount: 0 }),
      addRecipe: vi.fn(async () => undefined),
    } as unknown as AppServices['shoppingList'],
  })

  const router = createMemoryRouter(
    [
      { path: '/recipes', element: <RecipesPage /> },
      { path: '/recipes/discover/:id', element: <DiscoverRecipePage /> },
      { path: '/recipes/:id', element: <p>détail</p> },
    ],
    { initialEntries: [options.url] },
  )

  render(
    <ContainerProvider container={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ContainerProvider>,
  )

  return { discover, recipeBook, services, router, user: userEvent.setup() }
}

describe('Recettes — Découvrir', () => {
  it('switches to the catalogue and keeps the search that was typed', async () => {
    const { discover, router, user } = setup({ url: '/recipes' })

    await user.type(screen.getByRole('searchbox'), 'pomme')
    await user.click(screen.getByRole('button', { name: 'Découvrir' }))

    expect(await screen.findByRole('link', { name: /Tarte aux pommes/ })).toBeDefined()
    expect(screen.getByText('45 min · 10 pers. · Facile')).toBeDefined()
    expect(discover.searchCatalog).toHaveBeenLastCalledWith({
      search: 'pomme',
      tags: [],
      maxDuration: null,
    })
    expect(router.state.location.search).toContain('view=discover')
  })

  it('keeps « Découvrir » on when a filter changes', async () => {
    const { router, user } = setup({ url: '/recipes?view=discover' })

    await user.click(await screen.findByRole('button', { name: 'Végétarien' }))

    expect(router.state.location.search).toContain('view=discover')
    expect(router.state.location.search).toContain('tags=')
    expect(screen.getByRole('button', { name: 'Découvrir' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('adds a recipe with the heart, and the toast takes it back', async () => {
    const { discover, recipeBook, user } = setup({ url: '/recipes?view=discover' })

    await user.click(
      await screen.findByRole('button', { name: 'Ajouter « Tarte aux pommes » à mes recettes' }),
    )

    const toast = await screen.findByRole('status')
    expect(toast.textContent).toContain('Ajoutée à vos recettes')
    expect(discover.addToLibrary).toHaveBeenCalledWith(TART.id)

    await user.click(within(toast).getByRole('button', { name: 'Annuler' }))
    expect(recipeBook.delete).toHaveBeenCalledWith('book-1')
  })

  it('shows a recipe already in the book as kept', async () => {
    setup({ url: '/recipes?view=discover', library: new Set([TART.sourceUrl]) })

    const heart = await screen.findByRole('button', {
      name: '« Tarte aux pommes » est dans mes recettes',
    })
    expect(heart.getAttribute('aria-pressed')).toBe('true')
  })

  it('explains a catalogue that cannot be loaded, and tries again on request', async () => {
    const searchCatalog = vi
      .fn<() => Promise<CatalogSearch>>()
      .mockResolvedValueOnce({ ok: false, reason: CatalogFailure.Unavailable })
      .mockResolvedValue(found([TART]))
    const { user } = setup({ url: '/recipes?view=discover', searchCatalog })

    expect(
      await screen.findByText('Le catalogue de recettes n’a pas pu être chargé.'),
    ).toBeDefined()

    await user.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByRole('link', { name: /Tarte aux pommes/ })).toBeDefined()
  })

  it('pages a long catalogue instead of drawing every card at once', async () => {
    const many = Array.from({ length: 45 }, (_, index) => ({
      ...TART,
      id: `metro-rec-${index}`,
      name: `Recette ${String(index).padStart(2, '0')}`,
    }))
    const { user } = setup({
      url: '/recipes?view=discover',
      searchCatalog: async () => found(many),
    })

    await screen.findByText('45 recettes')
    expect(screen.getAllByRole('link', { name: /^Recette \d/ })).toHaveLength(30)

    await user.click(screen.getByRole('button', { name: 'Voir 15 recettes de plus' }))
    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: /^Recette \d/ })).toHaveLength(45),
    )
  })
})

describe('a catalogue recipe', () => {
  it('shows its lines as the list will read them, at the household’s servings', async () => {
    setup({ url: `/recipes/discover/${TART.id}` })

    expect(await screen.findByRole('heading', { name: 'Tarte aux pommes' })).toBeDefined()
    // 500 g for 10, shown for the default 2.
    expect(await screen.findByText('100 g')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Pour la pâte' })).toBeDefined()
    expect(screen.getByText('Farine')).toBeDefined()
    // "1 demi-botte" is half a bunch, scaled like the rest.
    expect(screen.getByText('Menthe')).toBeDefined()
    expect(
      screen.getByText('Source : METRO France, Licence Ouverte 2.0 ·', { exact: false }),
    ).toBeDefined()
  })

  it('names its source at the very end, after the steps', async () => {
    setup({ url: `/recipes/discover/${TART.id}` })

    const steps = await screen.findByRole('button', { name: 'Voir les 2 étapes' })
    const source = screen.getByText('Source : METRO France, Licence Ouverte 2.0 ·', {
      exact: false,
    })

    expect(steps.compareDocumentPosition(source) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('reveals the steps on request', async () => {
    const { user } = setup({ url: `/recipes/discover/${TART.id}` })

    await user.click(await screen.findByRole('button', { name: 'Voir les 2 étapes' }))

    expect(screen.getByText('Étaler la pâte.')).toBeDefined()
  })

  it('adds it to the book and to the list in one tap', async () => {
    const { services, user } = setup({ url: `/recipes/discover/${TART.id}` })

    await user.click(await screen.findByRole('button', { name: 'Ajouter à la liste' }))

    await waitFor(() => expect(services.shoppingList.addRecipe).toHaveBeenCalledWith('book-1', 2))
    expect((await screen.findByRole('status')).textContent).toContain(
      'Ajoutée à vos recettes et à la liste',
    )
  })

  it('says so when the catalogue no longer has the recipe', async () => {
    setup({ url: '/recipes/discover/gone' })

    expect(await screen.findByText('Cette recette n’est plus dans le catalogue.')).toBeDefined()
  })
})

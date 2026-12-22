// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import type { RecentShoppingRecipes } from '../../src/application/services/shopping-list-service'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import { Tag } from '../../src/domain/model/tag'
import { Unit } from '../../src/domain/model/unit'
import { ContainerProvider } from '../../src/ui/container-context'
import { ToastProvider } from '../../src/ui/components/toast'
import { RecipesPage } from '../../src/ui/routes/recipes-page'
import { anIngredient, aRecipe } from '../support/entities'
import { stubServices } from '../support/ui'

/**
 * The recipe list is where you come back to after every recipe you open, so
 * what you had narrowed it down to has to still be there.
 */

afterEach(cleanup)

const of = <T,>(value: T): Subscribable<T> => ({
  subscribe: (observer) => {
    observer.next(value)
    return { unsubscribe: () => undefined }
  },
})

const RECIPES = [
  aRecipe('quick', { name: 'Salade express', durationMinutes: 10, tags: [Tag.DietVegetarian] }),
  aRecipe('slow', { name: 'Bœuf bourguignon', durationMinutes: 180, tags: [Tag.DietMeat] }),
  aRecipe('unknown', { name: 'Soupe du jour', durationMinutes: null, tags: [Tag.DietVegetarian] }),
]

const RICOTTA_PASTA = aRecipe('ricotta', {
  name: 'Pâtes ricotta et épinards',
  lines: [{ ingredientId: 'parmesan', quantity: 40, unit: Unit.Gram, isOptional: false }],
})

const setup = (recent: RecentShoppingRecipes | null = null, recipes = RECIPES) => {
  const services = stubServices({
    recipeBook: {
      observeCatalog: () =>
        of(recipes.map((recipe) => ({ recipe, lastCookedAt: null, cookCount: 0 }))),
    } as unknown as AppServices['recipeBook'],
    catalog: {
      observeIngredients: () => of([anIngredient('parmesan', { name: 'Parmesan' })]),
      observeSettings: () => of(defaultAppSettings(0)),
    } as unknown as AppServices['catalog'],
    shoppingList: {
      observeRecentShoppingRecipes: () => of(recent),
      observeActiveList: () =>
        of({ list: null, lines: [], entries: [], checkedCount: 0, totalCount: 0 }),
    } as unknown as AppServices['shoppingList'],
  })

  const router = createMemoryRouter(
    [
      { path: '/recipes', element: <RecipesPage /> },
      { path: '/recipes/:id', element: <p>détail</p> },
    ],
    { initialEntries: ['/recipes'] },
  )

  render(
    <ContainerProvider container={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ContainerProvider>,
  )

  return { router, user: userEvent.setup() }
}

const shown = () =>
  screen
    .queryAllByRole('link')
    .map((link) => link.textContent ?? '')
    .filter(Boolean)

describe('RecipesPage', () => {
  it('offers quick filters in view, and shows what is on with a way to remove it', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('button', { name: 'Végétarien' }))

    await waitFor(() => expect(shown()).toHaveLength(2))
    const active = screen.getByRole('button', { name: 'Retirer le filtre Végétarien' })

    await user.click(active)

    await waitFor(() => expect(shown()).toHaveLength(3))
  })

  it('groups every filter in a panel that says how many recipes are left', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('button', { name: 'Filtres' }))
    const panel = await screen.findByRole('dialog')

    expect(within(panel).getByRole('heading', { name: 'Temps de préparation' })).toBeDefined()
    expect(within(panel).getByRole('heading', { name: 'Régime' })).toBeDefined()

    await user.click(within(panel).getByRole('button', { name: '≤ 30 min' }))

    // A recipe with no time given cannot be said to be quick.
    await user.click(within(panel).getByRole('button', { name: 'Voir 1 recette' }))

    await waitFor(() => expect(shown()).toHaveLength(1))
    expect(shown()[0]).toContain('Salade express')
    expect(screen.getByRole('button', { name: 'Filtres, 1 actif' })).toBeDefined()
  })

  it('finds a dish from the words one remembers of it', async () => {
    const { user } = setup(null, [...RECIPES, RICOTTA_PASTA])

    await user.type(screen.getByRole('searchbox'), 'Ricotta épinard')

    await waitFor(() => expect(shown()).toHaveLength(1))
    expect(shown()[0]).toContain('Pâtes ricotta et épinards')
  })

  it('looks for each word in the name or the ingredients', async () => {
    const { user } = setup(null, [...RECIPES, RICOTTA_PASTA])

    await user.type(screen.getByRole('searchbox'), 'pâtes parmesan')

    await waitFor(() => expect(shown()).toHaveLength(1))
    expect(shown()[0]).toContain('Pâtes ricotta et épinards')
  })

  it('keeps the search and filters when coming back from a recipe', async () => {
    const { router, user } = setup()

    await user.type(screen.getByRole('searchbox'), 'sa')
    await user.click(screen.getByRole('button', { name: 'Végétarien' }))
    await user.click(screen.getByRole('link', { name: /Salade express/ }))
    expect(await screen.findByText('détail')).toBeDefined()

    await act(() => router.navigate(-1))

    expect(screen.getByRole('searchbox')).toHaveProperty('value', 'sa')
    expect(screen.getByRole('button', { name: 'Retirer le filtre Végétarien' })).toBeDefined()
    expect(shown().some((text) => text.includes('Salade express'))).toBe(true)
  })

  it('clears every filter in one tap', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('button', { name: '≤ 30 min' }))
    await user.click(screen.getByRole('button', { name: 'Tout effacer' }))

    await waitFor(() => expect(shown()).toHaveLength(3))
    expect(screen.queryByRole('button', { name: /Retirer le filtre/ })).toBeNull()
  })
})

describe('input faster than the phone can render', () => {
  // Real events, without the wait for React that the testing helpers add: that
  // wait is exactly what a slow phone does not give.
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const actEnvironment = environment.IS_REACT_ACT_ENVIRONMENT

  afterEach(() => {
    environment.IS_REACT_ACT_ENVIRONMENT = actEnvironment ?? true
  })

  /** Lets the navigation finish, but not a render put off until later. */
  const navigationDone = async () => {
    for (let turn = 0; turn < 20; turn += 1) {
      await Promise.resolve()
    }
  }

  const typeKey = async (input: HTMLInputElement, key: string) => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setValue?.call(input, input.value + key)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await navigationDone()
  }

  it('keeps every letter typed in the search', async () => {
    setup()
    const input = screen.getByRole<HTMLInputElement>('searchbox')
    environment.IS_REACT_ACT_ENVIRONMENT = false

    for (const key of 'salade') {
      await typeKey(input, key)
    }

    expect(input.value).toBe('salade')
  })

  it('does not bring cleared filters back when the search changes right after', async () => {
    const { router, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Végétarien' }))
    const input = screen.getByRole<HTMLInputElement>('searchbox')
    environment.IS_REACT_ACT_ENVIRONMENT = false

    screen.getByRole('button', { name: 'Tout effacer' }).click()
    await navigationDone()
    await typeKey(input, 'b')

    expect(router.state.location.search).toBe('?q=b')
  })
})

describe('recent shopping recipes', () => {
  it('keeps the catalog order with archived recipes in a collapsed card', async () => {
    const { user, router } = setup({
      closedAt: Date.UTC(2026, 11, 7, 12),
      entries: [
        { recipeId: 'slow', name: 'Bœuf bourguignon', servings: 3.5 },
        { recipeId: 'quick', name: 'Salade express', servings: 1 },
        { recipeId: 'deleted', name: null, servings: 2 },
        { recipeId: 'unknown', name: 'Soupe du jour', servings: 2 },
      ],
    })

    const region = screen.getByRole('region', { name: 'Dernières courses' })
    const recent = within(region)
    expect(recent.getByText('07/12/2026')).toBeDefined()
    expect(region.querySelector('details')?.open).toBe(false)

    const catalogNames = () =>
      screen
        .getAllByRole('link')
        .filter((link) => !region.contains(link))
        .map((link) => link.textContent)
    expect(catalogNames()).toEqual([
      expect.stringContaining('Salade express'),
      expect.stringContaining('Bœuf bourguignon'),
      expect.stringContaining('Soupe du jour'),
    ])

    await user.click(recent.getByText('Dernières courses'))
    expect(region.querySelector('details')?.open).toBe(true)
    expect(recent.getByRole('link', { name: /Bœuf bourguignon/ }).textContent).toContain(
      '3,5 portions',
    )
    expect(recent.getByText('Recette supprimée')).toBeDefined()
    await user.click(recent.getByRole('link', { name: /Soupe du jour/ }))
    expect(router.state.location.pathname).toBe('/recipes/unknown')
  })
})

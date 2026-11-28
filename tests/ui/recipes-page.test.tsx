// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import { Tag } from '../../src/domain/model/tag'
import { ContainerProvider } from '../../src/ui/container-context'
import { ToastProvider } from '../../src/ui/components/toast'
import { RecipesPage } from '../../src/ui/routes/recipes-page'
import { aRecipe } from '../support/entities'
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

const setup = () => {
  const services = stubServices({
    recipeBook: {
      observeCatalog: () =>
        of(RECIPES.map((recipe) => ({ recipe, lastCookedAt: null, cookCount: 0 }))),
    } as unknown as AppServices['recipeBook'],
    catalog: {
      observeIngredients: () => of([]),
      observeSettings: () => of(defaultAppSettings(0)),
    } as unknown as AppServices['catalog'],
    shoppingList: {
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
  it('filters by preparation time, leaving out recipes with no time given', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('button', { name: '≤ 30 min' }))

    // The cards that leave animate out first.
    await waitFor(() => expect(shown()).toHaveLength(1))
    expect(shown()[0]).toContain('Salade express')
  })

  it('keeps the search and filters when coming back from a recipe', async () => {
    const { router, user } = setup()

    await user.type(screen.getByRole('searchbox'), 'sa')
    await user.click(screen.getByRole('button', { name: 'Végétarien' }))
    await user.click(screen.getByRole('link', { name: /Salade express/ }))
    expect(await screen.findByText('détail')).toBeDefined()

    await act(() => router.navigate(-1))

    expect(screen.getByRole('searchbox')).toHaveProperty('value', 'sa')
    expect(screen.getByRole('button', { name: 'Végétarien' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(shown().some((text) => text.includes('Salade express'))).toBe(true)
    expect(screen.getByText('1 filtre actif')).toBeDefined()
  })

  it('clears the filters in one tap', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('button', { name: '≤ 30 min' }))
    await user.click(screen.getByRole('button', { name: 'Effacer' }))

    await waitFor(() => expect(shown()).toHaveLength(3))
    expect(screen.queryByText(/filtre actif/)).toBeNull()
  })
})

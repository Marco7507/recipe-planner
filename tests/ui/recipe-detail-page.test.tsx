// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import type { ShoppingListView } from '../../src/application/services/shopping-list-view'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import type { Recipe } from '../../src/domain/model/recipe'
import { ToastProvider } from '../../src/ui/components/toast'
import { ContainerProvider } from '../../src/ui/container-context'
import { RecipeDetailPage } from '../../src/ui/routes/recipe-detail-page'
import { stubServices } from '../support/ui'

/** "Ajouter à la liste" must do what it says, or say what it did instead. */

afterEach(cleanup)

const of = <T,>(value: T): Subscribable<T> => ({
  subscribe: (observer) => {
    observer.next(value)
    return { unsubscribe: () => undefined }
  },
})

const recipe: Recipe = {
  id: 'r1',
  name: 'Taboulé',
  servings: 4,
  lines: [],
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
}

const listView = (recipeIds: readonly string[]): ShoppingListView =>
  ({
    list: null,
    lines: [],
    entries: recipeIds.map((recipeId) => ({
      entry: { recipeId, servings: 2, addedAt: 0 },
      recipe: null,
    })),
    checkedCount: 0,
    totalCount: 0,
  }) as unknown as ShoppingListView

function setup(onList: readonly string[], overrides: Record<string, unknown> = {}) {
  const shoppingList = {
    observeActiveList: () => of(listView(onList)),
    addRecipe: vi.fn().mockResolvedValue(undefined),
    changeEntryServings: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }

  const services = stubServices({
    shoppingList: shoppingList as unknown as AppServices['shoppingList'],
    recipeBook: { observeRecipe: () => of(recipe) } as unknown as AppServices['recipeBook'],
    catalog: {
      observeIngredients: () => of([]),
      observeSettings: () => of(defaultAppSettings(0)),
    } as unknown as AppServices['catalog'],
    photos: { get: async () => null } as unknown as AppServices['photos'],
  })

  render(
    <ContainerProvider container={services}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/recipes/r1']}>
          <Routes>
            <Route path="/recipes/:id" element={<RecipeDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </ContainerProvider>,
  )

  return { shoppingList, user: userEvent.setup() }
}

describe('RecipeDetailPage — adding to the list', () => {
  it('adds a recipe that is not on the list yet', async () => {
    const { shoppingList, user } = setup([])

    await user.click(screen.getByRole('button', { name: 'Ajouter à la liste' }))

    expect(shoppingList.addRecipe).toHaveBeenCalledWith('r1', 2)
    expect(await screen.findByText('Ajouté à la liste')).toBeDefined()
  })

  it('updates the servings of a recipe already on the list, and says so', async () => {
    const { shoppingList, user } = setup(['r1'])

    await user.click(screen.getByRole('button', { name: 'portions +' }))
    await user.click(screen.getByRole('button', { name: 'Ajouter à la liste' }))

    expect(shoppingList.addRecipe).not.toHaveBeenCalled()
    expect(shoppingList.changeEntryServings).toHaveBeenCalledWith('r1', 2.5)
    expect(await screen.findByText('Déjà dans la liste — portions mises à jour')).toBeDefined()
  })

  it('reports a failed write instead of claiming success', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { user } = setup([], { addRecipe: vi.fn().mockRejectedValue(new Error('quota')) })

    await user.click(screen.getByRole('button', { name: 'Ajouter à la liste' }))

    expect(await screen.findByText('Une erreur est survenue')).toBeDefined()
    expect(screen.queryByText('Ajouté à la liste')).toBeNull()
  })
})

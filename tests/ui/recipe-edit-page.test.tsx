// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import { Aisle } from '../../src/domain/model/aisle'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import type { Ingredient } from '../../src/domain/model/ingredient'
import type { Recipe } from '../../src/domain/model/recipe'
import { Unit } from '../../src/domain/model/unit'
import { ToastProvider } from '../../src/ui/components/toast'
import { ContainerProvider } from '../../src/ui/container-context'
import { RecipeEditPage } from '../../src/ui/routes/recipe-edit-page'
import { stubServices } from '../support/ui'

/**
 * The edit form must never lose what it was given: not when the catalogue is
 * slower than the recipe, not across the text and detailed views, and not when
 * the text cannot express a line's optional flag or note.
 */

afterEach(cleanup)

/** A stream the test pushes values into, emitting the latest to late subscribers. */
function subject<T>(initial?: T) {
  let current = initial
  let hasValue = initial !== undefined
  const observers = new Set<(value: T) => void>()

  const stream: Subscribable<T> = {
    subscribe: (observer) => {
      const next = (value: T) => observer.next(value)
      observers.add(next)

      if (hasValue) {
        next(current as T)
      }

      return { unsubscribe: () => observers.delete(next) }
    },
  }

  const push = (value: T) => {
    current = value
    hasValue = true
    act(() => observers.forEach((next) => next(value)))
  }

  return { stream, push }
}

const ingredient = (id: string, name: string): Ingredient => ({
  id,
  name,
  aliases: [],
  aisle: Aisle.Other,
  defaultUnit: Unit.Piece,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
})

const catalogue = [ingredient('i-oil', 'huile'), ingredient('i-parsley', 'persil')]

const recipe: Recipe = {
  id: 'r1',
  name: 'Taboulé',
  servings: 4,
  lines: [
    { ingredientId: 'i-oil', quantity: 1.5, unit: Unit.Tablespoon, isOptional: false },
    { ingredientId: 'i-parsley', quantity: null, unit: null, isOptional: true, note: 'plat' },
  ],
  steps: [],
  tags: [],
  durationMinutes: null,
  createdAt: 0,
  updatedAt: 0,
}

function setup(options: { ingredientsLoaded?: boolean; save?: ReturnType<typeof vi.fn> } = {}) {
  const ingredients = subject<readonly Ingredient[]>(
    options.ingredientsLoaded === false ? undefined : catalogue,
  )
  const save = options.save ?? vi.fn().mockResolvedValue(recipe)

  const services = stubServices({
    recipeBook: {
      observeRecipe: () => subject(recipe).stream,
      observeCatalog: () => subject([]).stream,
      save,
    } as unknown as AppServices['recipeBook'],
    catalog: {
      observeIngredients: () => ingredients.stream,
      observeSettings: () => subject(defaultAppSettings(0)).stream,
    } as unknown as AppServices['catalog'],
  })

  render(
    <ContainerProvider container={services}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/recipes/r1', '/recipes/r1/edit']} initialIndex={1}>
          <Routes>
            <Route path="/recipes/:id" element={<p>page de la recette</p>} />
            <Route path="/recipes/:id/edit" element={<RecipeEditPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </ContainerProvider>,
  )

  return { save, ingredients, user: userEvent.setup() }
}

const saveButton = () => screen.getByRole('button', { name: 'Enregistrer' })
const textarea = () => screen.getByRole('textbox', { name: 'Ingrédients' }) as HTMLTextAreaElement

describe('RecipeEditPage', () => {
  it('waits for the catalogue before filling the form, so no line loses its name', async () => {
    const { save, ingredients, user } = setup({ ingredientsLoaded: false })

    expect((saveButton() as HTMLButtonElement).disabled).toBe(true)

    ingredients.push(catalogue)

    await waitFor(() => expect(textarea().value).toContain('huile'))
    expect(textarea().value.replace(/[\u00a0\u202f]/g, ' ')).toBe('1 ½ c. à s. huile\npersil')

    await user.click(saveButton())

    // Untouched text: the stored lines go back as they were, flag and note included.
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', lines: recipe.lines }))
    await screen.findByText('page de la recette')
  })

  it('keeps a new ingredient and the detailed view’s edits across both views', async () => {
    const { save, user } = setup()
    await waitFor(() => expect(textarea().value).toContain('persil'))

    await user.type(textarea(), '\nyuzu')
    await user.click(screen.getByRole('button', { name: 'Vue détaillée' }))

    expect(screen.getByText('yuzu')).toBeDefined()
    const optional = screen.getAllByRole('checkbox', { name: 'Facultatif' })
    expect(optional).toHaveLength(3)
    await user.click(optional[2]!)

    await user.click(screen.getByRole('button', { name: 'Vue texte' }))
    expect(textarea().value).toContain('yuzu')

    await user.click(saveButton())

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [
          recipe.lines[0],
          recipe.lines[1],
          { name: 'yuzu', quantity: null, unit: null, isOptional: true },
        ],
      }),
    )
  })

  it('stays on the form and says so when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const save = vi.fn().mockRejectedValue(new Error('quota'))
    const { user } = setup({ save })
    await waitFor(() => expect(textarea().value).toContain('persil'))

    await user.click(saveButton())

    expect(await screen.findByText('Une erreur est survenue')).toBeDefined()
    expect(screen.queryByText('page de la recette')).toBeNull()
    expect((saveButton() as HTMLButtonElement).disabled).toBe(false)
  })
})

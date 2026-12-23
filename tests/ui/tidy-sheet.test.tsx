// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import { Aisle } from '../../src/domain/model/aisle'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import type { Ingredient } from '../../src/domain/model/ingredient'
import { IngredientNameTakenError } from '../../src/domain/errors'
import { TidySheet } from '../../src/ui/components/settings/tidy-sheet'
import { ToastProvider } from '../../src/ui/components/toast'
import { anIngredient } from '../support/entities'
import { renderInApp } from '../support/ui'

/**
 * "Ranger mes ingrédients" is a run of single taps. Each tap must file the
 * ingredient on screen, once, and move straight on to the next one.
 */

afterEach(cleanup)

const of = <T,>(value: T): Subscribable<T> => ({
  subscribe: (observer) => {
    observer.next(value)
    return { unsubscribe: () => undefined }
  },
})

const setup = (toTidy: readonly Ingredient[], filed: readonly Ingredient[] = []) => {
  const catalog = {
    observeIngredientsToTidy: () => of(toTidy),
    observeIngredients: () => of([...toTidy, ...filed]),
    observeSettings: () => of(defaultAppSettings(0)),
    confirmIngredientAisle: vi.fn().mockResolvedValue(undefined),
    renameIngredient: vi.fn().mockResolvedValue(undefined),
    mergeIngredient: vi.fn().mockResolvedValue(undefined),
    discardIngredient: vi.fn().mockResolvedValue(undefined),
    findIngredientUse: vi.fn().mockResolvedValue({ recipeNames: [], isOnList: true }),
  }

  renderInApp(
    <ToastProvider>
      <TidySheet open onClose={() => undefined} />
    </ToastProvider>,
    { services: { catalog: catalog as unknown as AppServices['catalog'] } },
  )

  return { catalog, user: userEvent.setup() }
}

describe('TidySheet', () => {
  it('files the ingredient on screen and moves on to the next one at once', async () => {
    const { catalog, user } = setup([
      anIngredient('a', { name: 'sauce mystère', aisle: Aisle.Other, isAisleInferred: true }),
      anIngredient('b', { name: 'truc bizarre', aisle: Aisle.Other, isAisleInferred: true }),
    ])

    expect(screen.getByText('sauce mystère')).toBeDefined()

    await user.click(screen.getByRole('button', { name: 'Condiments & épices' }))

    expect(catalog.confirmIngredientAisle).toHaveBeenCalledTimes(1)
    expect(catalog.confirmIngredientAisle).toHaveBeenCalledWith('a', Aisle.CondimentsSpices)
    expect(await screen.findByText('truc bizarre')).toBeDefined()
  })

  it('passes without saving and distinguishes skipped ingredients from a finished tidy-up', async () => {
    const { catalog, user } = setup([
      anIngredient('a', { name: 'sauce mystère', isAisleInferred: true }),
      anIngredient('b', { name: 'truc bizarre', isAisleInferred: true }),
    ])

    await user.click(screen.getByRole('button', { name: 'Passer' }))

    expect(catalog.confirmIngredientAisle).not.toHaveBeenCalled()
    expect(await screen.findByText('truc bizarre')).toBeDefined()
    await user.click(screen.getByRole('button', { name: 'Autres' }))
    expect(catalog.confirmIngredientAisle).toHaveBeenCalledExactlyOnceWith('b', Aisle.Other)
    expect(await screen.findByText(/à la prochaine ouverture/)).toBeDefined()
  })

  it('says when everything is filed', async () => {
    const { user } = setup([
      anIngredient('a', { name: 'sauce mystère', aisle: Aisle.Other, isAisleInferred: true }),
    ])

    await user.click(screen.getByRole('button', { name: 'Autres' }))

    expect(await screen.findByText('Tout est rangé.')).toBeDefined()
  })

  describe('correcting the ingredient on screen', () => {
    const typo = anIngredient('a', { name: 'tomatse', aliases: [], isAisleInferred: true })
    const next = anIngredient('b', { name: 'truc bizarre', aliases: [], isAisleInferred: true })
    const tomatoes = anIngredient('t', { name: 'tomates', aliases: [], isAisleInferred: false })

    it('renames it, then lets it be filed', async () => {
      const { catalog, user } = setup([typo, next])

      await user.click(screen.getByRole('button', { name: 'Modifier tomatse' }))
      const field = screen.getByRole('textbox', { name: 'Nom de l’ingrédient' })
      await user.clear(field)
      await user.type(field, 'courgettes{Enter}')

      expect(catalog.renameIngredient).toHaveBeenCalledExactlyOnceWith('a', 'courgettes')
      await user.click(await screen.findByRole('button', { name: 'Autres' }))
      expect(catalog.confirmIngredientAisle).toHaveBeenCalledExactlyOnceWith('a', Aisle.Other)
    })

    it('replaces it by a similar ingredient, after asking', async () => {
      const { catalog, user } = setup([typo, next], [tomatoes])

      await user.click(screen.getByRole('button', { name: 'Modifier tomatse' }))
      await user.click(await screen.findByRole('button', { name: 'tomates' }))
      expect(catalog.mergeIngredient).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: 'Remplacer' }))

      expect(catalog.mergeIngredient).toHaveBeenCalledExactlyOnceWith('a', 't')
      expect(await screen.findByText('truc bizarre')).toBeDefined()
    })

    it('offers the replacement when the new name is already taken', async () => {
      const { catalog, user } = setup([typo], [tomatoes])
      catalog.renameIngredient.mockRejectedValue(new IngredientNameTakenError('t'))

      await user.click(screen.getByRole('button', { name: 'Modifier tomatse' }))
      await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

      expect(await screen.findByText('Remplacer « tomatse » par « tomates » ?')).toBeDefined()
    })

    it('deletes it after a confirmation that mentions the shopping list', async () => {
      const { catalog, user } = setup([typo, next])

      await user.click(screen.getByRole('button', { name: 'Modifier tomatse' }))
      await user.click(screen.getByRole('button', { name: 'Supprimer l’ingrédient' }))
      expect(await screen.findByText(/retiré de votre liste de courses/)).toBeDefined()
      expect(catalog.discardIngredient).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: 'Supprimer' }))

      expect(catalog.discardIngredient).toHaveBeenCalledExactlyOnceWith('a')
      expect(await screen.findByText('truc bizarre')).toBeDefined()
    })

    it('says which recipes keep it from being deleted', async () => {
      const { catalog, user } = setup([typo])
      catalog.findIngredientUse.mockResolvedValue({ recipeNames: ['Sauce'], isOnList: false })

      await user.click(screen.getByRole('button', { name: 'Modifier tomatse' }))
      await user.click(screen.getByRole('button', { name: 'Supprimer l’ingrédient' }))

      await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toContain('Utilisé par : Sauce'),
      )
      expect(catalog.discardIngredient).not.toHaveBeenCalled()
    })
  })
})

// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import { Aisle } from '../../src/domain/model/aisle'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import type { Ingredient } from '../../src/domain/model/ingredient'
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

const setup = (toTidy: readonly Ingredient[]) => {
  const catalog = {
    observeIngredientsToTidy: () => of(toTidy),
    observeSettings: () => of(defaultAppSettings(0)),
    confirmIngredientAisle: vi.fn().mockResolvedValue(undefined),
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
})

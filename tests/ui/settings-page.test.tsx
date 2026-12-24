// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import type { Ingredient } from '../../src/domain/model/ingredient'
import { ToastProvider } from '../../src/ui/components/toast'
import { SettingsPage } from '../../src/ui/routes/settings-page'
import { anIngredient } from '../support/entities'
import { renderInApp } from '../support/ui'

afterEach(cleanup)

const of = <T,>(value: T): Subscribable<T> => ({
  subscribe: (observer) => {
    observer.next(value)
    return { unsubscribe: () => undefined }
  },
})

const setup = (toTidy: readonly Ingredient[] = []) => {
  const catalog = {
    observeSettings: () => of(defaultAppSettings(0)),
    observeIngredients: () => of(toTidy),
    observeIngredientsToTidy: () => of(toTidy),
  }

  renderInApp(
    <ToastProvider>
      <SettingsPage />
    </ToastProvider>,
    {
      services: {
        catalog: catalog as unknown as AppServices['catalog'],
        shoppingList: {
          observeArchivedLists: () => of([]),
        } as unknown as AppServices['shoppingList'],
      },
    },
  )

  return userEvent.setup()
}

const rowsUnder = (heading: string) => {
  const group = screen.getByRole('heading', { name: heading }).parentElement as HTMLElement

  return within(group)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-labelledby'))
    .map((id) => (id === null ? null : document.getElementById(id)?.textContent))
}

describe('SettingsPage', () => {
  it('files every entry under the heading it belongs to', () => {
    setup()

    expect(rowsUnder('Au quotidien')).toEqual(['Que puis-je cuisiner ?', 'Historique des listes'])
    expect(rowsUnder('Ingrédients et rayons')).toEqual([
      'Ranger mes ingrédients',
      'Catalogue d’ingrédients',
      'Placard',
      'Gérer les rayons',
    ])
    expect(rowsUnder('Mes données')).toEqual(['Sauvegarde'])
  })

  it('says on the row itself how many ingredients wait to be tidied', async () => {
    const user = setup([
      anIngredient('a', { name: 'sumac', isAisleInferred: true }),
      anIngredient('b', { name: 'miso', isAisleInferred: true }),
    ])

    const row = screen.getByRole('button', {
      name: 'Ranger mes ingrédients',
      description: '2 ingrédients à ranger',
    })
    await user.click(row)

    expect(within(await screen.findByRole('dialog')).getByText('sumac')).toBeDefined()
  })
})

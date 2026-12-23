// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import { CatalogSheet } from '../../src/ui/components/settings/catalog-sheet'
import { ToastProvider } from '../../src/ui/components/toast'
import { createHarness } from '../services/harness'
import { renderInApp } from '../support/ui'

/** Renaming from the catalogue, wired to the real service: what is stored is the point. */

afterEach(cleanup)

const setup = async (...names: readonly string[]) => {
  const harness = await createHarness()

  for (const name of names) {
    await harness.shoppingList.addFreeItem(name)
  }

  renderInApp(
    <ToastProvider>
      <CatalogSheet open onClose={() => undefined} />
    </ToastProvider>,
    { services: { catalog: harness.catalog as AppServices['catalog'] } },
  )

  const user = userEvent.setup()

  const rename = async (from: string, to: string) => {
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${from}`) }))
    await user.click(await screen.findByRole('button', { name: `Modifier ${from}` }))
    const field = screen.getByRole('textbox', { name: 'Nom de l’ingrédient' })
    await user.clear(field)
    await user.type(field, `${to}{Enter}`)
  }

  return { user, rename, findAll: () => harness.repositories.ingredients.findAll() }
}

describe('CatalogSheet', () => {
  it('renames an ingredient, and closing the editor keeps the old name as an alias', async () => {
    const { user, rename, findAll } = await setup('tomatse')

    await rename('tomatse', 'tomates')
    const aliases = await screen.findByRole('textbox', { name: 'Autres noms' })
    await waitFor(() => expect((aliases as HTMLInputElement).value).toBe('tomatse'))
    await user.click(screen.getAllByRole('button', { name: 'Fermer' }).at(-1) as HTMLElement)

    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Autres noms' })).toBeNull())
    expect(await findAll()).toMatchObject([{ name: 'tomates', aliases: ['tomatse'] }])
  })

  it('offers to replace the ingredient when the name is already taken', async () => {
    const { user, rename, findAll } = await setup('courgettes', 'zucchini')

    await rename('zucchini', 'courgettes')
    expect(await screen.findByText('Remplacer « zucchini » par « courgettes » ?')).toBeDefined()
    expect(await findAll()).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Remplacer' }))

    await waitFor(async () => expect(await findAll()).toMatchObject([{ name: 'courgettes' }]))
  })
})

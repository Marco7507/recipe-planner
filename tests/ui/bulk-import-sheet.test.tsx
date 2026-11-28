// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import { parseRecipeText } from '../../src/domain/services/parse-recipe-text'
import { BulkImportSheet } from '../../src/ui/components/bulk-import-sheet'
import { ToastProvider } from '../../src/ui/components/toast'
import { renderInApp } from '../support/ui'

/**
 * Importing several recipes is two steps — the text, then what was found in
 * it — and nothing is written before the second one is confirmed.
 */

afterEach(cleanup)

const TEXT = `# Crêpes
250 g farine
4 œufs

# Gratin dauphinois
1 kg pommes de terre`

const setup = () => {
  const recipeBook = { saveMany: vi.fn().mockResolvedValue([]) }
  const onClose = vi.fn()

  renderInApp(
    <ToastProvider>
      <BulkImportSheet open onClose={onClose} existingNames={['Gratin Dauphinois']} />
    </ToastProvider>,
    {
      services: {
        recipeBook: recipeBook as unknown as AppServices['recipeBook'],
        imports: {
          readRecipesFromText: parseRecipeText,
        } as unknown as AppServices['imports'],
      },
    },
  )

  return { recipeBook, onClose, user: userEvent.setup() }
}

const paste = (text: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Importer plusieurs recettes' }), {
    target: { value: text },
  })

describe('BulkImportSheet', () => {
  it('lists what it found and leaves a recipe already in the book unticked', async () => {
    const { user } = setup()

    paste(TEXT)
    await user.click(screen.getByRole('button', { name: 'Analyser' }))

    expect(await screen.findByText('2 recettes trouvées. Décochez celles à ignorer.')).toBeDefined()
    expect(screen.getByRole('checkbox', { name: /Crêpes/ })).toHaveProperty('checked', true)
    expect(screen.getByRole('checkbox', { name: /Gratin dauphinois/ })).toHaveProperty(
      'checked',
      false,
    )
    expect(screen.getByText('Déjà dans le carnet')).toBeDefined()
  })

  it('saves only the ticked recipes, then closes', async () => {
    const { recipeBook, onClose, user } = setup()

    paste(TEXT)
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await user.click(await screen.findByRole('button', { name: 'Importer 1 recette' }))

    expect(recipeBook.saveMany).toHaveBeenCalledExactlyOnceWith([
      {
        name: 'Crêpes',
        ingredientText: '250 g farine\n4 œufs',
        steps: [],
        durationMinutes: null,
      },
    ])
    expect(onClose).toHaveBeenCalled()
  })

  it('says so when the text holds no recipe, and writes nothing', async () => {
    const { recipeBook, user } = setup()

    paste('   ')
    expect(screen.getByRole('button', { name: 'Analyser' })).toHaveProperty('disabled', true)

    paste('# ')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))

    expect(await screen.findByText(/Aucune recette trouvée/)).toBeDefined()
    expect(recipeBook.saveMany).not.toHaveBeenCalled()
  })
})

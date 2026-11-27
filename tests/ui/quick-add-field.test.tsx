// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Aisle } from '../../src/domain/model/aisle'
import type { Ingredient } from '../../src/domain/model/ingredient'
import { Unit } from '../../src/domain/model/unit'
import { QuickAddField } from '../../src/ui/components/quick-add-field'

/**
 * The quick-add field is where the app's promise lives: type anything, get it
 * on the list. Its ranking and its parse preview are logic, not markup.
 */

afterEach(cleanup)

const ingredient = (name: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id: name,
  name,
  aliases: [],
  aisle: Aisle.Produce,
  defaultUnit: Unit.Piece,
  isPantryStaple: false,
  isAisleInferred: false,
  updatedAt: 0,
  ...over,
})

const CATALOGUE: readonly Ingredient[] = [
  ingredient('papier toilette', { aisle: Aisle.Household }),
  ingredient('papier aluminium', { aisle: Aisle.Household }),
  ingredient('pommes de terre', { defaultUnit: Unit.Kilogram }),
  ingredient('tomates cerises'),
  ingredient('tomates'),
]

const setup = (ingredients: readonly Ingredient[] = CATALOGUE) => {
  const onSubmit = vi.fn()
  render(<QuickAddField ingredients={ingredients} onSubmit={onSubmit} />)
  return { onSubmit, field: screen.getByLabelText('Ajouter un article…'), user: userEvent.setup() }
}

const suggestions = () => {
  const listbox = screen.queryByRole('listbox')

  if (!listbox) {
    return []
  }

  return within(listbox)
    .getAllByRole('option')
    .map((option) => option.textContent ?? '')
}

/**
 * French number formatting puts a narrow no-break space before the unit, which
 * is right on screen and unreadable in an assertion.
 */
const withText = (expected: string) => (_: string, element: Element | null) =>
  (element?.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ') === expected

describe('the parse preview', () => {
  it('shows the quantity, the name and the aisle it will land in', async () => {
    const { field, user } = setup()

    await user.type(field, '2 kg pommes de terre')

    expect(screen.getAllByText(withText('2 kg')).length).toBeGreaterThan(0)
    expect(screen.getByText('pommes de terre')).toBeDefined()
    expect(screen.getByText('· Fruits & légumes')).toBeDefined()
  })

  it('guesses the aisle of something the catalogue has never seen', async () => {
    const { field, user } = setup([])

    await user.type(field, 'lessive')

    expect(screen.getByText('· Maison')).toBeDefined()
    expect(screen.getByText('lessive')).toBeDefined()
  })

  it('shows the hint while the field is empty', () => {
    setup()
    expect(screen.getByText(/2 kg pommes de terre/)).toBeDefined()
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('suggestions', () => {
  it('offers what the catalogue already knows, names starting with the text first', async () => {
    const { field, user } = setup()

    await user.type(field, 'tomate')

    expect(suggestions()[0]).toContain('tomates')
  })

  it('waits for two characters before suggesting anything', async () => {
    const { field, user } = setup()

    await user.type(field, 'p')
    expect(screen.queryByRole('listbox')).toBeNull()

    await user.type(field, 'a')
    expect(screen.getByRole('listbox')).toBeDefined()
  })

  it('does not suggest what has already been typed in full', async () => {
    const { field, user } = setup()

    await user.type(field, 'papier toilette')

    expect(suggestions().some((text) => text.startsWith('papier toilette'))).toBe(false)
  })

  it('matches through accents and plurals', async () => {
    const { field, user } = setup([ingredient('épinards')])

    await user.type(field, 'epinar')

    expect(suggestions()[0]).toContain('épinards')
  })

  it('stops suggesting once the text already resolves to a known ingredient', async () => {
    const { field, user } = setup([ingredient('épinards')])

    // "epinard" folds to the same key as "épinards": there is nothing to add.
    await user.type(field, 'epinard')

    expect(suggestions()).toEqual([])
  })
})

describe('submitting', () => {
  it('sends what was typed', async () => {
    const { field, onSubmit, user } = setup()

    await user.type(field, 'sel{Enter}')

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('sel')
  })

  it('keeps the quantity when a suggestion completes the name', async () => {
    const { field, onSubmit, user } = setup()

    await user.type(field, '2 kg pomme')
    await user.click(screen.getByRole('option', { name: /pommes de terre/ }))

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('2 kg pommes de terre')
  })

  it('ignores the space a phone keyboard adds after a predicted word', async () => {
    const { field, onSubmit, user } = setup()

    await user.type(field, '2 kg pomme ')
    await user.click(screen.getByRole('option', { name: /pommes de terre/ }))

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('2 kg pommes de terre')
  })

  it('takes the suggestion the arrow keys moved to', async () => {
    const { field, onSubmit, user } = setup()

    await user.type(field, 'papier')
    await user.keyboard('{ArrowDown}{Enter}')

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('papier aluminium')
  })

  it('sends the raw text when no suggestion was moved to', async () => {
    const { field, onSubmit, user } = setup()

    await user.type(field, 'papier{Enter}')

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('papier')
  })

  it('clears the field and keeps the focus, so the next item is one keystroke away', async () => {
    const { field, user } = setup()

    await user.type(field, 'sel{Enter}')

    expect((field as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(field)
  })

  it('refuses to submit nothing', async () => {
    const { field, onSubmit, user } = setup()

    await user.type(field, '   {Enter}')

    expect(onSubmit).not.toHaveBeenCalled()
  })
})

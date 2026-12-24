// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '../../src/application/app-services'
import type { Subscribable } from '../../src/application/ports'
import type {
  ShoppingListLine,
  ShoppingListView,
} from '../../src/application/services/shopping-list-view'
import { Aisle } from '../../src/domain/model/aisle'
import { defaultAppSettings } from '../../src/domain/model/app-settings'
import { ShoppingListStatus } from '../../src/domain/model/shopping-list'
import { Unit } from '../../src/domain/model/unit'
import { ListPage } from '../../src/ui/routes/list-page'
import { ToastProvider } from '../../src/ui/components/toast'
import { renderInApp } from '../support/ui'

/**
 * The shop-floor screen. What matters here is that a tap ticks a line, that the
 * ticked ones move out of the way, and that every line can be removed — the
 * three things you do while holding a basket.
 */

afterEach(cleanup)

const of = <T,>(value: T): Subscribable<T> => ({
  subscribe: (observer) => {
    observer.next(value)
    return { unsubscribe: () => undefined }
  },
})

const line = (label: string, over: Partial<ShoppingListLine> = {}): ShoppingListLine => ({
  key: `ingredient:${label}`,
  ingredientId: label,
  label,
  aisle: Aisle.Produce,
  isPantryStaple: false,
  quantities: [{ value: 400, unit: Unit.Gram }],
  hasUnspecifiedQuantity: false,
  sources: [],
  fromFreeItem: false,
  isChecked: false,
  addedQuantities: [],
  ...over,
})

const view = (lines: readonly ShoppingListLine[]): ShoppingListView => ({
  list: {
    id: 'l1',
    status: ShoppingListStatus.Active,
    recipeEntries: [],
    freeItems: [],
    checkedLines: [],
    createdAt: 0,
    updatedAt: 0,
  },
  lines,
  entries: [],
  checkedCount: lines.filter((item) => item.isChecked).length,
  totalCount: lines.length,
})

const REMOVED = {
  lineKey: 'ingredient:tomates',
  ingredientId: 'tomates',
  freeItems: [],
  excludedFrom: [],
  checkedLine: null,
}

const setup = (lines: readonly ShoppingListLine[], overrides: Partial<AppServices> = {}) => {
  const shoppingList = {
    observeActiveList: () => of(view(lines)),
    toggleLineChecked: vi.fn().mockResolvedValue(undefined),
    removeLine: vi.fn().mockResolvedValue(REMOVED),
    restoreLine: vi.fn().mockResolvedValue(undefined),
    dismissQuantityBadge: vi.fn().mockResolvedValue(undefined),
    addFreeItem: vi.fn().mockResolvedValue(undefined),
    completeShopping: vi.fn().mockResolvedValue(undefined),
    changeEntryServings: vi.fn(),
    removeRecipe: vi.fn(),
  }

  renderInApp(
    <ToastProvider>
      <ListPage />
    </ToastProvider>,
    {
      services: {
        shoppingList: shoppingList as unknown as AppServices['shoppingList'],
        catalog: {
          observeIngredients: () => of([]),
          observeSettings: () => of(defaultAppSettings(0)),
        } as unknown as AppServices['catalog'],
        ...overrides,
      },
    },
  )

  return { shoppingList, user: userEvent.setup() }
}

describe('the shopping lines', () => {
  it('groups them under their aisle', () => {
    setup([line('tomates'), line('lait', { aisle: Aisle.Dairy })])

    expect(screen.getByRole('heading', { name: 'Fruits & légumes' })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Crèmerie' })).toBeDefined()
  })

  it('shows the quantity, and says so when there is none', () => {
    setup([line('tomates'), line('basilic', { quantities: [], hasUnspecifiedQuantity: true })])

    expect(screen.getByText('400 g')).toBeDefined()
    expect(screen.getByText('quantité libre')).toBeDefined()
  })

  it('names the recipes that put a line there', () => {
    setup([
      line('tomates', {
        sources: [
          { recipeId: 'r1', recipeName: 'Gratin', quantity: null },
          { recipeId: 'r2', recipeName: 'Sauce', quantity: null },
        ],
      }),
    ])

    expect(screen.getByText('· Gratin, Sauce')).toBeDefined()
  })

  it('names each contributing recipe once, however many lines it gave', () => {
    setup([
      line('tomates', {
        sources: [
          { recipeId: 'r1', recipeName: 'Gratin', quantity: null },
          { recipeId: 'r1', recipeName: 'Gratin', quantity: null },
        ],
      }),
    ])

    expect(screen.getByText('· Gratin')).toBeDefined()
  })
})

describe('ticking', () => {
  it('ticks a line when it is tapped, without needing the box itself', async () => {
    const { shoppingList, user } = setup([line('tomates')])

    await user.click(screen.getByRole('checkbox', { name: 'tomates' }))

    expect(shoppingList.toggleLineChecked).toHaveBeenCalledWith('ingredient:tomates', true)
  })

  it('says when the last line goes in the basket, and only then', async () => {
    const { user } = setup([line('tomates'), line('lait'), line('pain', { isChecked: true })])
    await user.click(screen.getByRole('checkbox', { name: 'tomates' }))
    expect(screen.queryByText('Tout est dans le panier')).toBeNull()
    cleanup()

    const last = setup([line('lait'), line('pain', { isChecked: true })])
    await last.user.click(screen.getByRole('checkbox', { name: 'lait' }))
    expect(await screen.findByText('Tout est dans le panier')).toBeDefined()
  })

  it('unticks a line that is already ticked', async () => {
    const { shoppingList, user } = setup([line('tomates', { isChecked: true })])

    await user.click(screen.getByRole('checkbox', { name: 'tomates' }))

    expect(shoppingList.toggleLineChecked).toHaveBeenCalledWith('ingredient:tomates', false)
  })

  it('announces the tick state, so it is not a matter of colour', () => {
    setup([line('tomates', { isChecked: true }), line('oignons')])

    expect(screen.getByRole('checkbox', { name: 'tomates' }).getAttribute('aria-checked')).toBe(
      'true',
    )
    expect(screen.getByRole('checkbox', { name: 'oignons' }).getAttribute('aria-checked')).toBe(
      'false',
    )
  })

  it('sinks ticked lines to the bottom of their aisle', () => {
    setup([
      line('avocat', { isChecked: true }),
      line('banane'),
      line('carotte', { isChecked: true }),
      line('datte'),
    ])

    const produce = screen
      .getByRole('heading', { name: 'Fruits & légumes' })
      .closest('section') as HTMLElement

    const order = within(produce)
      .getAllByRole('checkbox')
      .map((box) => box.getAttribute('aria-label'))

    expect(order).toEqual(['banane', 'datte', 'avocat', 'carotte'])
  })

  it('counts what is left to find', () => {
    setup([line('tomates', { isChecked: true }), line('oignons')])
    expect(screen.getByText('1 / 2 articles')).toBeDefined()
  })
})

describe('removing and badges', () => {
  it('removes a line from its own button', async () => {
    const { shoppingList, user } = setup([line('tomates')])

    await user.click(screen.getByRole('button', { name: 'Supprimer tomates' }))

    expect(shoppingList.removeLine).toHaveBeenCalledWith('ingredient:tomates')
  })

  it('says what was removed, so the action is never silent', async () => {
    const { user } = setup([line('tomates')])

    await user.click(screen.getByRole('button', { name: 'Supprimer tomates' }))

    expect(await screen.findByRole('status')).toBeDefined()
    expect(screen.getByRole('status').textContent).toContain('tomates')
  })

  it('undoes a removal from the toast', async () => {
    const { shoppingList, user } = setup([line('tomates')])

    await user.click(screen.getByRole('button', { name: 'Supprimer tomates' }))
    await user.click(await screen.findByRole('button', { name: 'Annuler' }))

    expect(shoppingList.restoreLine).toHaveBeenCalledWith(REMOVED)
  })

  it('says nothing when the line was already gone', async () => {
    const { shoppingList, user } = setup([line('tomates')])
    shoppingList.removeLine.mockResolvedValue(null)

    await user.click(screen.getByRole('button', { name: 'Supprimer tomates' }))

    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows what a later recipe added to a ticked line, and lets it be dismissed', async () => {
    const { shoppingList, user } = setup([
      line('tomates', { isChecked: true, addedQuantities: [{ value: 200, unit: Unit.Gram }] }),
    ])

    const badge = screen.getByRole('button', { name: /200 g/ })
    await user.click(badge)

    expect(shoppingList.dismissQuantityBadge).toHaveBeenCalledWith('ingredient:tomates')
  })
})

describe('an empty list', () => {
  it('says so instead of showing an empty frame', () => {
    setup([])
    expect(screen.getByText('Votre liste est vide.')).toBeDefined()
  })
})

describe('completing the shopping', () => {
  it('keeps the confirmation open after a failed save and lets the user retry', async () => {
    const { shoppingList, user } = setup([line('tomates')])
    shoppingList.completeShopping.mockRejectedValueOnce(new Error('Cannot save'))
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    try {
      await user.click(screen.getByRole('button', { name: 'Terminer les courses' }))
      const dialog = within(screen.getByRole('dialog'))
      await user.click(dialog.getByRole('button', { name: 'Terminer les courses' }))
      expect((await screen.findByRole('status')).textContent).toContain('Une erreur est survenue')

      await user.click(dialog.getByRole('button', { name: 'Terminer les courses' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(shoppingList.completeShopping).toHaveBeenCalledTimes(2)
    } finally {
      logError.mockRestore()
    }
  })
})

// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from '../../src/ui/components/sheet'

/**
 * Every secondary screen is a sheet, so the ways out of one — the close button,
 * the backdrop, Escape — are worth asserting once here rather than never.
 */

afterEach(cleanup)

const setup = (open = true) => {
  const onClose = vi.fn()

  render(
    <Sheet open={open} title="Générer des plats" onClose={onClose}>
      <p>contenu</p>
    </Sheet>,
  )

  return { onClose, user: userEvent.setup() }
}

describe('Sheet', () => {
  it('shows nothing while closed', () => {
    setup(false)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('announces itself as a modal dialog with its title', () => {
    setup()

    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(screen.getByRole('heading', { name: 'Générer des plats' })).toBeDefined()
    expect(screen.getByText('contenu')).toBeDefined()
  })

  it('offers exactly one control named "Fermer"', () => {
    setup()
    expect(screen.getAllByRole('button', { name: 'Fermer' })).toHaveLength(1)
  })

  it('closes on the close button', async () => {
    const { onClose, user } = setup()

    await user.click(screen.getByRole('button', { name: 'Fermer' }))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes when the backdrop is tapped', async () => {
    const { onClose, user } = setup()

    const backdrop = screen.getByRole('dialog').parentElement?.firstElementChild
    await user.click(backdrop as Element)

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes on Escape', async () => {
    const { onClose, user } = setup()

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes on the back gesture', () => {
    const { onClose } = setup()

    window.dispatchEvent(new PopStateEvent('popstate'))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('lets only the innermost of two sheets answer Escape and the back gesture', async () => {
    const outer = vi.fn()
    const inner = vi.fn()
    const user = userEvent.setup()

    // As in the app: the outer sheet is open first, the inner one on top of it.
    const nested = (innerOpen: boolean) => (
      <Sheet open title="Catalogue" onClose={outer}>
        <Sheet open={innerOpen} title="tomates" onClose={inner}>
          <p>contenu</p>
        </Sheet>
      </Sheet>
    )
    const view = render(nested(false))
    view.rerender(nested(true))

    await user.keyboard('{Escape}')
    window.dispatchEvent(new PopStateEvent('popstate'))

    expect(inner).toHaveBeenCalledTimes(2)
    expect(outer).not.toHaveBeenCalled()
  })

  it('keeps the page locked while an outer sheet is still open', () => {
    const view = render(
      <Sheet open title="Catalogue" onClose={() => undefined}>
        <Sheet open title="tomates" onClose={() => undefined}>
          <p>contenu</p>
        </Sheet>
      </Sheet>,
    )

    view.rerender(
      <Sheet open title="Catalogue" onClose={() => undefined}>
        <Sheet open={false} title="tomates" onClose={() => undefined}>
          <p>contenu</p>
        </Sheet>
      </Sheet>,
    )

    expect(document.body.style.overflow).toBe('hidden')
    view.unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('locks the page behind it, and lets go when it closes', () => {
    const view = render(
      <Sheet open title="Titre" onClose={() => undefined}>
        <p>contenu</p>
      </Sheet>,
    )

    expect(document.body.style.overflow).toBe('hidden')

    view.unmount()

    expect(document.body.style.overflow).toBe('')
  })

  it('does not listen for Escape while closed', async () => {
    const { onClose, user } = setup(false)

    await user.keyboard('{Escape}')

    expect(onClose).not.toHaveBeenCalled()
  })
})

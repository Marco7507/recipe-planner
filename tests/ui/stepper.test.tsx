// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Stepper } from '../../src/ui/components/stepper'

/** Servings go in half steps and never below a half portion (§14.4). */

afterEach(cleanup)

const setup = (props: Partial<Parameters<typeof Stepper>[0]> = {}) => {
  const onChange = vi.fn()

  render(<Stepper value={2} onChange={onChange} label="portions" {...props} />)

  return {
    onChange,
    user: userEvent.setup(),
    plus: screen.getByLabelText('portions +'),
    minus: screen.getByLabelText('portions −'),
  }
}

describe('Stepper', () => {
  it('steps up and down by a half by default', async () => {
    const { plus, minus, onChange, user } = setup()

    await user.click(plus)
    expect(onChange).toHaveBeenLastCalledWith(2.5)

    await user.click(minus)
    expect(onChange).toHaveBeenLastCalledWith(1.5)
  })

  it('takes a whole-number step when asked', async () => {
    const { plus, onChange, user } = setup({ value: 5, step: 1 })

    await user.click(plus)
    expect(onChange).toHaveBeenLastCalledWith(6)
  })

  it('stops at the minimum rather than going below it', async () => {
    const { minus } = setup({ value: 0.5 })
    expect(minus).toHaveProperty('disabled', true)
  })

  it('stops at the maximum', async () => {
    const { plus } = setup({ value: 14, max: 14 })
    expect(plus).toHaveProperty('disabled', true)
  })

  it('shows the value with a French decimal comma', () => {
    setup({ value: 2.5 })
    expect(screen.getByText('2,5')).toBeDefined()
  })

  it('is announced as one control, not two loose buttons', () => {
    setup()
    expect(screen.getByRole('group', { name: 'portions' })).toBeDefined()
  })
})

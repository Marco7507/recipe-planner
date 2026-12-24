// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { RollingNumber } from '../../src/ui/components/rolling-number'

afterEach(cleanup)

it('never leaves the old figure beside the new one', () => {
  const { rerender } = render(<RollingNumber value={2}>2 parts</RollingNumber>)

  rerender(<RollingNumber value={3}>3 parts</RollingNumber>)

  expect(screen.getByText('3 parts')).toBeDefined()
  expect(screen.queryByText('2 parts')).toBeNull()
})

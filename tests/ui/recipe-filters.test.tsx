// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, Outlet, useLocation } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, expect, it } from 'vitest'
import { useRecipeFilters } from '../../src/ui/components/recipe-filters'
import { TabActiveContext } from '../../src/ui/tab-active-context'

afterEach(cleanup)

/** Recettes stays mounted beside the tab on screen, whose address is not its own. */
it('keeps the filters while another tab is on screen, and follows the address again after', async () => {
  let content: ReactNode = null

  function Shell() {
    const { pathname } = useLocation()

    return (
      <TabActiveContext value={pathname === '/recipes'}>
        {content}
        <Outlet />
      </TabActiveContext>
    )
  }

  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: '/recipes', element: null },
          { path: '/', element: null },
        ],
      },
    ],
    { initialEntries: ['/recipes?q=salade&max=30'] },
  )

  const { result } = renderHook(() => useRecipeFilters()[0], {
    wrapper: ({ children }) => {
      content = children
      return <RouterProvider router={router} />
    },
  })
  expect(result.current).toMatchObject({ search: 'salade', maxDuration: 30 })

  await act(() => router.navigate('/'))
  expect(result.current).toMatchObject({ search: 'salade', maxDuration: 30 })

  await act(() => router.navigate('/recipes'))
  expect(result.current).toMatchObject({ search: '', maxDuration: null })
})

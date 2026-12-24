import { useMotionValue } from 'motion/react'
import { useRef, useState } from 'react'
import { createBrowserRouter, Outlet, ScrollRestoration, useLocation, useMatch } from 'react-router'
// From `/dom`: the other one ignores `flushSync`, which the recipe search needs.
import { RouterProvider } from 'react-router/dom'
import { TabBar } from './components/tab-bar'
import { scrollTabToTop, TabPager } from './components/tab-pager'
import { CookModePage } from './routes/cook-mode-page'
import { RecipeDetailPage } from './routes/recipe-detail-page'
import { RecipeEditPage } from './routes/recipe-edit-page'
import { useListTabEffects } from './hooks/use-list-tab-effects'
import { ListTabContext } from './list-tab-context'
import { isTabPath, tabIndexOf, TabPath, TABS } from './tabs'

/** Each tab's address as it was last left: Recettes keeps its filters there. */
function useTabHrefs(): readonly string[] {
  const { pathname, search } = useLocation()
  const [searches, setSearches] = useState<Readonly<Record<string, string>>>({})

  if (isTabPath(pathname)) {
    const { path } = TABS[tabIndexOf(pathname)]!

    if ((searches[path] ?? '') !== search) {
      setSearches({ ...searches, [path]: search })
    }
  }

  return TABS.map(({ path }) => path + (searches[path] ?? ''))
}

/**
 * What every screen sits in. The tabs and their bar live here, once, and stay
 * mounted: the pages slide between each other, the pill follows them, and a tab
 * is found again where it was left. The screens opened from a tab come through
 * the outlet, over the hidden pager.
 */
function Shell() {
  // Cook mode is full screen: no tab bar, no header (§8.4).
  const cooking = useMatch('/recipes/:id/cook')
  const { pathname } = useLocation()
  const pagerRef = useRef<HTMLDivElement>(null)
  const progress = useMotionValue(tabIndexOf(pathname))
  const hrefs = useTabHrefs()
  const isListOpen = tabIndexOf(pathname) === tabIndexOf(TabPath.List)
  const { listTab, iconRef, added } = useListTabEffects(isListOpen)

  const backToTop = (index: number) => {
    if (isTabPath(pathname) && index === tabIndexOf(pathname)) {
      scrollTabToTop(pagerRef.current, index)
    }
  }

  return (
    <ListTabContext value={listTab}>
      <TabPager ref={pagerRef} progress={progress} hrefs={hrefs} />
      <Outlet />
      {cooking ? null : (
        <TabBar
          progress={progress}
          hrefs={hrefs}
          onTap={backToTop}
          listIconRef={iconRef}
          addedDishes={added}
        />
      )}
      <ScrollRestoration />
    </ListTabContext>
  )
}

/** The four tabs of SPEC.md §8, drawn by the pager, plus the screens they open. */
const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: TabPath.List, element: null },
      { path: TabPath.Recipes, element: null },
      { path: '/recipes/new', element: <RecipeEditPage /> },
      { path: '/recipes/:id', element: <RecipeDetailPage /> },
      { path: '/recipes/:id/edit', element: <RecipeEditPage /> },
      { path: '/recipes/:id/cook', element: <CookModePage /> },
      { path: TabPath.Stats, element: null },
      { path: TabPath.Settings, element: null },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}

import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  useMatch,
} from 'react-router'
import { TabBar } from './components/tab-bar'
import { CookModePage } from './routes/cook-mode-page'
import { DiscoverRecipePage } from './routes/discover-recipe-page'
import { ListPage } from './routes/list-page'
import { RecipeDetailPage } from './routes/recipe-detail-page'
import { RecipeEditPage } from './routes/recipe-edit-page'
import { RecipesPage } from './routes/recipes-page'
import { SettingsPage } from './routes/settings-page'
import { StatsPage } from './routes/stats-page'

/**
 * What every screen sits in. The tab bar lives here, once, rather than inside
 * each screen: rebuilt on every navigation, its sliding pill was measured
 * against the scroll position of the page being left, and from the bottom of a
 * long page it flew in from off screen. Each screen also opens at the top, the
 * way a tab is expected to.
 */
function Shell() {
  // Cook mode is full screen: no tab bar, no header (§8.4).
  const cooking = useMatch('/recipes/:id/cook')

  return (
    <>
      <Outlet />
      {cooking ? null : <TabBar />}
      <ScrollRestoration />
    </>
  )
}

/** The four tabs of SPEC.md §8, plus the screens they open. */
const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: '/', element: <ListPage /> },
      { path: '/recipes', element: <RecipesPage /> },
      { path: '/recipes/new', element: <RecipeEditPage /> },
      { path: '/recipes/discover/:id', element: <DiscoverRecipePage /> },
      { path: '/recipes/:id', element: <RecipeDetailPage /> },
      { path: '/recipes/:id/edit', element: <RecipeEditPage /> },
      { path: '/recipes/:id/cook', element: <CookModePage /> },
      { path: '/stats', element: <StatsPage /> },
      { path: '/settings', element: <SettingsPage /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}

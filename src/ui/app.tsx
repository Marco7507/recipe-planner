import { createBrowserRouter, RouterProvider } from 'react-router'
import { CookModePage } from './routes/cook-mode-page'
import { ListPage } from './routes/list-page'
import { RecipeDetailPage } from './routes/recipe-detail-page'
import { RecipeEditPage } from './routes/recipe-edit-page'
import { RecipesPage } from './routes/recipes-page'
import { SettingsPage } from './routes/settings-page'
import { StatsPage } from './routes/stats-page'

/** The four tabs of SPEC.md §8, plus the screens they open. */
const router = createBrowserRouter([
  { path: '/', element: <ListPage /> },
  { path: '/recipes', element: <RecipesPage /> },
  { path: '/recipes/new', element: <RecipeEditPage /> },
  { path: '/recipes/:id', element: <RecipeDetailPage /> },
  { path: '/recipes/:id/edit', element: <RecipeEditPage /> },
  // Cook mode is full screen: no tab bar, no header (§8.4).
  { path: '/recipes/:id/cook', element: <CookModePage /> },
  { path: '/stats', element: <StatsPage /> },
  { path: '/settings', element: <SettingsPage /> },
])

export function App() {
  return <RouterProvider router={router} />
}

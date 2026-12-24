import { BarChart3, BookOpen, Settings, ShoppingBasket, type LucideIcon } from 'lucide-react'
import { fr } from './i18n/fr'
import { TestId } from './test-ids'

/** The four tabs of SPEC.md §8, in the order the bar shows them and a swipe crosses them. */

export enum TabPath {
  List = '/',
  Recipes = '/recipes',
  Stats = '/stats',
  Settings = '/settings',
}

interface Tab {
  readonly path: TabPath
  readonly label: string
  readonly testId: TestId
  readonly Icon: LucideIcon
}

export const TABS: readonly Tab[] = [
  { path: TabPath.List, label: fr.tabs.list, testId: TestId.TabList, Icon: ShoppingBasket },
  { path: TabPath.Recipes, label: fr.tabs.recipes, testId: TestId.TabRecipes, Icon: BookOpen },
  { path: TabPath.Stats, label: fr.tabs.stats, testId: TestId.TabStats, Icon: BarChart3 },
  { path: TabPath.Settings, label: fr.tabs.settings, testId: TestId.TabSettings, Icon: Settings },
]

const withoutTrailingSlash = (pathname: string) => pathname.replace(/(?<=.)\/+$/, '')

/** Whether the address is a tab itself, rather than a screen opened from one. */
export function isTabPath(pathname: string): boolean {
  return TABS.some((tab) => tab.path === withoutTrailingSlash(pathname))
}

/** The tab an address belongs to: a recipe's own screens belong to Recettes. */
export function tabIndexOf(pathname: string): number {
  const index = TABS.findIndex(
    ({ path }) =>
      withoutTrailingSlash(pathname) === path ||
      (path !== TabPath.List && pathname.startsWith(`${path}/`)),
  )

  return Math.max(0, index)
}

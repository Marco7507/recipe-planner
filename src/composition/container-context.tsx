import { createContext, useContext, type ReactNode } from 'react'
import type { Container } from './container'

/**
 * How the UI reaches the services without ever importing an adapter (§2.1).
 */

const ContainerContext = createContext<Container | null>(null)

export function ContainerProvider(props: { container: Container; children: ReactNode }) {
  return (
    <ContainerContext.Provider value={props.container}>{props.children}</ContainerContext.Provider>
  )
}

export function useContainer(): Container {
  const container = useContext(ContainerContext)
  if (!container) throw new Error('useContainer must be used inside a ContainerProvider')
  return container
}

export const useShoppingListService = () => useContainer().shoppingList
export const useRecipeService = () => useContainer().recipeBook
export const useCatalogService = () => useContainer().catalog
export const useImportService = () => useContainer().imports
export const useStatisticsService = () => useContainer().statistics
export const useBackupService = () => useContainer().backup

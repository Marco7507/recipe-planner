import { createContext, useContext } from 'react'

/**
 * Whether the address on screen is this tab's own. All four tabs stay mounted
 * side by side, so a tab that keeps state in the URL must not read the URL of
 * its neighbour. True outside the pager: a screen on its own owns the address.
 */
export const TabActiveContext = createContext(true)

export function useIsTabActive(): boolean {
  return useContext(TabActiveContext)
}

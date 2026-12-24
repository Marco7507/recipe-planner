import { createContext, useContext } from 'react'

/** What a screen can make the Liste tab of the bar do. */
export interface ListTab {
  /** A dish was added: it flies there from `picture`, if given, and is counted. */
  readonly receiveDish: (picture?: HTMLElement | null) => void
  /** Everything is ticked: the basket jumps. */
  readonly celebrate: () => void
}

/** Nothing happens without a bar: in cook mode, or a component test. */
export const ListTabContext = createContext<ListTab>({
  receiveDish: () => undefined,
  celebrate: () => undefined,
})

export function useListTab(): ListTab {
  return useContext(ListTabContext)
}

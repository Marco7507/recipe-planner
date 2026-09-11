import type { ReactNode } from 'react'
import { TabBar } from './tab-bar'

/** The scrolling frame every tab shares: a sticky header and room for the bar. */
export function Screen(props: {
  title: ReactNode
  actions?: ReactNode
  sticky?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-[calc(72px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex min-h-[52px] items-center justify-between gap-3 px-4">
          <h1 className="truncate text-lg font-semibold">{props.title}</h1>
          {props.actions}
        </div>
        {props.sticky}
      </header>
      <main className="px-4">{props.children}</main>
      <TabBar />
    </div>
  )
}

export function EmptyState(props: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center">
      <p className="font-medium">{props.title}</p>
      {props.hint ? <p className="text-sm text-ink-muted">{props.hint}</p> : null}
      {props.children}
    </div>
  )
}

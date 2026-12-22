import clsx from 'clsx'
import type { ReactNode } from 'react'

/** A filter or choice pill. Pressed state is announced, not only coloured. */
export function Chip(props: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  className?: string
  testId?: string
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.selected}
      data-testid={props.testId}
      className={clsx(
        'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium',
        'active:scale-[0.97]',
        props.selected
          ? 'border-accent bg-accent text-accent-ink shadow-sm'
          : 'border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink',
        props.className,
      )}
    >
      {props.children}
    </button>
  )
}

/** A read-only label, for tags shown on a recipe. */
export function Tagline(props: { children: ReactNode; testId?: string }) {
  return (
    <span
      data-testid={props.testId}
      className="inline-flex items-center rounded-full border border-line bg-surface-sunken px-2.5 py-1 text-xs font-medium text-ink-muted"
    >
      {props.children}
    </span>
  )
}

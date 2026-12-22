import clsx from 'clsx'
import { motion } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router'
import { fr } from '../i18n/fr'
import { IconButton } from './button'
import { TestId } from '../test-ids'

/** The scrolling frame every tab shares: a sticky header and room for the tab bar. */
export function Screen(props: {
  title: ReactNode
  actions?: ReactNode
  sticky?: ReactNode
  /** Shows a back arrow on screens you reach from somewhere else. */
  back?: boolean
  children: ReactNode
}) {
  const navigate = useNavigate()
  const headerRef = useRef<HTMLElement>(null)
  const [headerHeight, setHeaderHeight] = useState(0)

  // Content that sticks below the header (the aisle titles) needs its real
  // height: it changes with the safe area, the quick-add preview and the
  // suggestions, and a fixed guess left the titles half hidden under it.
  useEffect(() => {
    const header = headerRef.current

    if (!header || typeof ResizeObserver === 'undefined') {
      return
    }

    const observer = new ResizeObserver(() => setHeaderHeight(header.offsetHeight))
    observer.observe(header)
    setHeaderHeight(header.offsetHeight)

    return () => observer.disconnect()
  }, [])

  return (
    <div
      className="mx-auto min-h-dvh max-w-xl pb-[calc(84px+env(safe-area-inset-bottom))]"
      style={{ '--header-height': `${headerHeight}px` } as CSSProperties}
    >
      <header
        ref={headerRef}
        className="sticky top-0 z-20 border-b border-line/70 bg-surface/85 backdrop-blur-xl"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex min-h-14 items-center gap-2 px-4">
          {props.back ? (
            <IconButton label={fr.common.back} onClick={() => void navigate(-1)} className="-ml-2">
              <ChevronLeft size={22} />
            </IconButton>
          ) : null}

          <h1
            data-testid={TestId.ScreenTitle}
            className="min-w-0 flex-1 truncate text-xl font-semibold"
          >
            {props.title}
          </h1>

          {props.actions}
        </div>

        {props.sticky}
      </header>

      <motion.main
        className="px-4"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        {props.children}
      </motion.main>
    </div>
  )
}

export function EmptyState(props: {
  icon?: ReactNode
  title: string
  hint?: string
  children?: ReactNode
}) {
  return (
    <motion.div
      className="flex flex-col items-center gap-3 py-16 text-center"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25 }}
    >
      {props.icon ? (
        <span className="flex size-14 items-center justify-center rounded-2xl bg-surface-sunken text-ink-faint">
          {props.icon}
        </span>
      ) : null}

      <p className="font-display text-lg font-semibold">{props.title}</p>

      {props.hint ? <p className="max-w-xs text-sm text-ink-muted">{props.hint}</p> : null}

      {props.children}
    </motion.div>
  )
}

/** A titled block of content, used on every settings-like screen. */
export function Section(props: {
  title?: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={clsx('py-4', props.className)}>
      {props.title ? <h2 className="text-base font-semibold">{props.title}</h2> : null}
      {props.hint ? <p className="mt-0.5 text-sm text-ink-muted">{props.hint}</p> : null}
      <div className={props.title ? 'mt-3' : undefined}>{props.children}</div>
    </section>
  )
}

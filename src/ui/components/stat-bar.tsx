import { motion } from 'motion/react'
import type { ReactNode } from 'react'

/**
 * One row of a ranked list: the label, the value in words, and a bar that
 * reinforces the comparison. The bar is decoration — every value is written
 * out, so nothing here is encoded in colour alone.
 */
export function StatBar(props: {
  label: string
  value: string
  ratio: number
  muted?: boolean
  index?: number
}) {
  return (
    // Grows each time it comes into view, not once when mounted: the tab is
    // mounted off screen, before anyone has swiped to it.
    <motion.li className="py-1.5" initial="empty" whileInView="full">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm">{props.label}</span>
        <span className="shrink-0 text-sm font-medium text-ink-muted tabular-nums">
          {props.value}
        </span>
      </div>

      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-sunken">
        <motion.div
          className={`h-full rounded-full ${props.muted ? 'bg-line-strong' : 'bg-accent'}`}
          variants={{
            empty: { width: 0 },
            full: {
              width: `${Math.max(2, Math.round(props.ratio * 100))}%`,
              transition: {
                duration: 0.5,
                delay: Math.min((props.index ?? 0) * 0.04, 0.4),
                ease: [0.22, 1, 0.36, 1],
              },
            },
          }}
        />
      </div>
    </motion.li>
  )
}

export function StatCard(props: {
  title: string
  hint?: string
  testId?: string
  children: ReactNode
}) {
  return (
    <motion.section
      data-testid={props.testId}
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.3 }}
      className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 shadow-sm"
    >
      <h2 className="font-display text-base font-semibold">{props.title}</h2>
      {props.hint ? <p className="mt-0.5 text-sm text-ink-muted">{props.hint}</p> : null}
      <div className="mt-2">{props.children}</div>
    </motion.section>
  )
}

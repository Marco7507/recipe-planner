import { AnimatePresence, motion } from 'motion/react'
import { Trash2 } from 'lucide-react'
import type { ShoppingListLine } from '../../application/services/shopping-list-view'
import { IconButton } from './button'
import { formatQuantities } from '../format/quantity'
import { fr } from '../i18n/fr'
import { TestId } from '../test-ids'

/** The row waits for its tick to be drawn before it goes to the bottom of the aisle. */
const TICK_SHOWN_S = 0.22

/**
 * One shopping line. Tapping anywhere on it ticks it — that is the only thing
 * you do with a line while standing in a shop — and the whole row then slides
 * to the bottom of its aisle, which is what `layout` animates.
 */
export function ShoppingLineRow(props: {
  line: ShoppingListLine
  onToggle: () => void
  onRemove: () => void
  onDismissBadge: () => void
}) {
  const { line } = props

  const sources = line.sources.map((source) => source.recipeName)
  const uniqueSources = [...new Set(sources)]

  return (
    <motion.li
      data-testid={TestId.ShoppingLine}
      layout
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      // While it leaves, the row collapses with its content clipped and stops
      // taking taps: a second tap on a row already on its way out used to land
      // on a ghost and look like the delete had not worked.
      exit={{ opacity: 0, x: -24, height: 0, marginTop: 0, pointerEvents: 'none' }}
      transition={{
        layout: { type: 'spring', stiffness: 380, damping: 34, delay: TICK_SHOWN_S },
        duration: 0.2,
      }}
      className="overflow-hidden"
    >
      <div
        className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${
          line.isChecked
            ? 'border-transparent bg-surface-sunken'
            : 'border-line bg-surface-raised shadow-sm'
        }`}
      >
        <button
          type="button"
          role="checkbox"
          data-testid={TestId.ShoppingLineToggle}
          aria-checked={line.isChecked}
          aria-label={line.label}
          onClick={props.onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
              line.isChecked ? 'border-success bg-success text-white' : 'border-ink-faint'
            }`}
          >
            <AnimatePresence>
              {line.isChecked ? (
                <motion.svg
                  exit={{ scale: 0 }}
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {/* Drawn the way a pen would, from the short stroke. */}
                  <motion.path
                    d="m4 12 5 5L20 6"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                  />
                </motion.svg>
              ) : null}
            </AnimatePresence>
          </span>

          <span className="min-w-0 flex-1">
            <span
              className={`block truncate font-medium transition-colors ${
                line.isChecked ? 'text-ink-faint' : ''
              }`}
            >
              {/* A background, not `line-through`, which cannot be drawn across. */}
              <span
                className={`bg-[linear-gradient(currentColor,currentColor)] bg-position-[0_55%] bg-no-repeat transition-[background-size] duration-300 ease-out ${
                  line.isChecked ? 'bg-size-[100%_1.5px]' : 'bg-size-[0%_1.5px]'
                }`}
              >
                {line.label}
              </span>
            </span>

            <span className="block truncate text-sm text-ink-muted">
              {line.quantities.length > 0
                ? formatQuantities(line.quantities)
                : fr.list.unspecifiedQuantity}
              {uniqueSources.length > 0 ? (
                <span className="text-ink-faint"> · {uniqueSources.join(', ')}</span>
              ) : null}
            </span>
          </span>
        </button>

        {line.addedQuantities.length > 0 ? (
          <button
            type="button"
            onClick={props.onDismissBadge}
            className="shrink-0 rounded-full bg-accent-soft px-2 py-1 text-xs font-semibold text-accent-soft-ink tabular-nums"
          >
            {fr.list.added(formatQuantities(line.addedQuantities))}
          </button>
        ) : null}

        <IconButton
          label={`${fr.common.delete} ${line.label}`}
          onClick={props.onRemove}
          className="size-10 text-ink-faint hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={17} />
        </IconButton>
      </div>
    </motion.li>
  )
}

import clsx from 'clsx'
import { motion, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { useState } from 'react'
import { NavLink } from 'react-router'
import { TABS } from '../tabs'

/**
 * The four tabs of SPEC.md §8, sitting above the home indicator thanks to
 * `env(safe-area-inset-bottom)`. One pill, placed by how far the pages have
 * slid, so it moves with the finger rather than after it.
 */
export function TabBar(props: {
  /** Position between the tabs, 0 to 3: see `TabPager`. */
  progress: MotionValue<number>
  hrefs: readonly string[]
  onTap: (index: number) => void
}) {
  const { progress, hrefs } = props
  const [nearest, setNearest] = useState(() => Math.round(progress.get()))
  const pillX = useTransform(progress, (at) => `${at * 100}%`)

  useMotionValueEvent(progress, 'change', (at) => setNearest(Math.round(at)))

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised/85 backdrop-blur-xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="relative mx-auto max-w-xl px-2">
        <div aria-hidden className="absolute inset-x-2 inset-y-0">
          <motion.div className="h-full w-1/4 px-2 py-1" style={{ x: pillX }}>
            <div className="h-full rounded-2xl bg-accent-soft" />
          </motion.div>
        </div>

        <ul className="relative flex">
          {TABS.map(({ path, label, testId, Icon }, index) => {
            const isLit = index === nearest

            return (
              <li key={path} className="flex-1">
                <NavLink
                  to={hrefs[index] ?? path}
                  end={path === '/'}
                  className="flex min-h-15 flex-col items-center justify-center gap-1 py-2"
                  onClick={() => props.onTap(index)}
                  data-testid={testId}
                >
                  <Icon
                    size={21}
                    strokeWidth={isLit ? 2.4 : 1.9}
                    className={clsx(
                      'transition-colors',
                      isLit ? 'text-accent-soft-ink' : 'text-ink-faint',
                    )}
                  />
                  <span
                    className={clsx(
                      'text-[11px] leading-none font-medium transition-colors',
                      isLit ? 'text-accent-soft-ink' : 'text-ink-faint',
                    )}
                  >
                    {label}
                  </span>
                </NavLink>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}

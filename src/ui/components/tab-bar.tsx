import clsx from 'clsx'
import { motion } from 'motion/react'
import { BarChart3, BookOpen, Settings, ShoppingBasket } from 'lucide-react'
import { NavLink } from 'react-router'
import { fr } from '../i18n/fr'
import { TestId } from '../test-ids'

/**
 * The four tabs of SPEC.md §8, sitting above the home indicator thanks to
 * `env(safe-area-inset-bottom)`. The active pill slides between tabs with a
 * shared layout animation, so the move reads as one object, not four states.
 */

const TABS = [
  { to: '/', label: fr.tabs.list, testId: TestId.TabList, Icon: ShoppingBasket },
  { to: '/recipes', label: fr.tabs.recipes, testId: TestId.TabRecipes, Icon: BookOpen },
  { to: '/stats', label: fr.tabs.stats, testId: TestId.TabStats, Icon: BarChart3 },
  { to: '/settings', label: fr.tabs.settings, testId: TestId.TabSettings, Icon: Settings },
] as const

export function TabBar() {
  return (
    // `layoutRoot`: the bar is fixed, so the pill's position must be measured
    // against the bar itself, not against a page that may be scrolled.
    <motion.nav
      layoutRoot
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised/85 backdrop-blur-xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-xl px-2">
        {TABS.map(({ to, label, testId, Icon }) => (
          <li key={to} className="flex-1">
            <NavLink to={to} end={to === '/'} className="block" data-testid={testId}>
              {({ isActive }) => (
                <span className="relative flex min-h-15 flex-col items-center justify-center gap-1 py-2">
                  {isActive ? (
                    <motion.span
                      layoutId="tab-pill"
                      className="absolute inset-x-2 inset-y-1 rounded-2xl bg-accent-soft"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  ) : null}
                  <Icon
                    size={21}
                    strokeWidth={isActive ? 2.4 : 1.9}
                    className={clsx(
                      'relative transition-colors',
                      isActive ? 'text-accent-soft-ink' : 'text-ink-faint',
                    )}
                  />
                  <span
                    className={clsx(
                      'relative text-[11px] leading-none font-medium transition-colors',
                      isActive ? 'text-accent-soft-ink' : 'text-ink-faint',
                    )}
                  >
                    {label}
                  </span>
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </motion.nav>
  )
}

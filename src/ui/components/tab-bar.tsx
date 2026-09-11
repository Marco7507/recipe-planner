import { NavLink } from 'react-router'
import { fr } from '../i18n/fr'

/**
 * The four tabs of SPEC.md §8, sitting above the home indicator thanks to
 * `env(safe-area-inset-bottom)`. Tap targets are comfortably past 44 px.
 */

const TABS = [
  { to: '/', label: fr.tabs.list, icon: '🧺' },
  { to: '/recipes', label: fr.tabs.recipes, icon: '📖' },
  { to: '/stats', label: fr.tabs.stats, icon: '📊' },
  { to: '/settings', label: fr.tabs.settings, icon: '⚙️' },
] as const

export function TabBar() {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((tab) => (
          <li key={tab.to} className="flex-1">
            <NavLink
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs ${
                  isActive ? 'font-semibold text-accent' : 'text-ink-muted'
                }`
              }
            >
              <span aria-hidden className="text-lg leading-none">
                {tab.icon}
              </span>
              {tab.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

import { useState } from 'react'
import { useCatalogService } from '../../container-context'
import { matchKey } from '../../../domain/text'
import { X } from 'lucide-react'
import { IconButton } from '../button'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'

/** Pantry staples: what you always have, and whether to hide it (§8.6). */

/** Pantry staples: what you always have, and whether to hide it. */
export function PantrySheet(props: SettingsSheetProps) {
  const catalog = useCatalogService()
  const ingredients = useSubscribable(() => catalog.observeIngredients(), [catalog])
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const [search, setSearch] = useState('')

  const staples = (ingredients.data ?? []).filter((item) => item.isPantryStaple)
  const needle = matchKey(search)
  const matches =
    needle === ''
      ? []
      : (ingredients.data ?? [])
          .filter((item) => !item.isPantryStaple && matchKey(item.name).includes(needle))
          .slice(0, 20)

  return (
    <Sheet open={props.open} title={fr.settings.pantry} onClose={props.onClose}>
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span>{fr.settings.pantryHide}</span>
        <input
          type="checkbox"
          checked={settings.data?.hidePantryStaples ?? true}
          className="size-6 accent-[var(--color-accent)]"
          onChange={(event) =>
            void catalog.updateSettings({ hidePantryStaples: event.target.checked })
          }
        />
      </label>
      <p className="text-sm text-ink-muted">{fr.settings.pantryHint}</p>

      <ul className="mt-4 space-y-1">
        {staples.map((item) => (
          <li key={item.id} className="flex items-center gap-2 rounded-2xl bg-surface-sunken px-3">
            <span className="flex-1 truncate py-2">{item.name}</span>

            <IconButton
              label={`${fr.common.delete} ${item.name}`}
              className="text-ink-faint hover:bg-danger-soft hover:text-danger"
              onClick={() => void catalog.setPantryStaple(item.id, false)}
            >
              <X size={17} />
            </IconButton>
          </li>
        ))}
      </ul>

      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={fr.common.search}
        aria-label={fr.common.search}
        className="mt-4 min-h-12 w-full rounded-xl border border-line bg-surface-raised px-4 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12"
      />
      <ul className="mt-2 space-y-1">
        {matches.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="min-h-11 w-full truncate rounded-xl px-3 text-left"
              onClick={() => {
                void catalog.setPantryStaple(item.id, true)
                setSearch('')
              }}
            >
              + {item.name}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

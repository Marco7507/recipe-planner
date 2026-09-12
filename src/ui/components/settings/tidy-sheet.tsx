import { useCatalogService } from '../../container-context'
import { DEFAULT_AISLE_ORDER } from '../../../domain/model/aisle'
import { formatAisle } from '../../format/aisle-label'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'

/** "Ranger mes ingrédients": one tap per item, the aisle already guessed (§8.6). */

/**
 * "Ranger mes ingrédients" — the deferred half of §1.1: one tap per item, the
 * aisle already suggested, never a nag.
 */
export function TidySheet(props: SettingsSheetProps) {
  const catalog = useCatalogService()
  const toTidy = useSubscribable(() => catalog.observeIngredientsToTidy(), [catalog])
  const pending = toTidy.data ?? []
  const current = pending[0]

  return (
    <Sheet open={props.open} title={fr.settings.tidy} onClose={props.onClose}>
      <p className="mb-4 text-sm text-ink-muted">{fr.settings.tidyExplain}</p>

      {!current ? (
        <p className="py-8 text-center">{fr.settings.tidyDone}</p>
      ) : (
        <div>
          <p className="font-display text-xl font-semibold">{current.name}</p>
          <p className="mt-1 text-sm text-ink-muted">{fr.settings.tidyCount(pending.length)}</p>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {DEFAULT_AISLE_ORDER.map((aisle) => (
              <li key={aisle}>
                <button
                  type="button"
                  className={`min-h-12 w-full rounded-xl border px-2 text-sm ${
                    aisle === current.aisle
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line'
                  }`}
                  onClick={() => void catalog.confirmIngredientAisle(current.id, aisle)}
                >
                  {formatAisle(aisle)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  )
}

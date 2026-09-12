import { useCatalogService } from '../../container-context'
import { DEFAULT_AISLE_ORDER } from '../../../domain/model/aisle'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { IconButton } from '../button'
import { formatAisle } from '../../format/aisle-label'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'

/** The order you walk your own shop (SPEC.md §8.6). */

/**
 * Aisle order. Reordering is done with buttons rather than drag-and-drop:
 * HTML drag events do not fire on touch, and a 44 px arrow works with one
 * thumb, with a screen reader, and on a desktop alike.
 */
export function AisleOrderSheet(props: SettingsSheetProps) {
  const catalog = useCatalogService()
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const order = settings.data?.aisleOrder ?? DEFAULT_AISLE_ORDER

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) {
      return
    }

    const next = [...order]
    const [moved] = next.splice(from, 1)
    if (!moved) {
      return
    }

    next.splice(to, 0, moved)
    void catalog.reorderAisles(next)
  }

  return (
    <Sheet open={props.open} title={fr.settings.aisleOrder} onClose={props.onClose}>
      <p className="mb-3 text-sm text-ink-muted">{fr.settings.aisleOrderHint}</p>
      <ul className="space-y-1">
        {order.map((aisle, index) => (
          <li
            key={aisle}
            className="flex items-center gap-1 rounded-2xl border border-line bg-surface-raised px-3"
          >
            <span className="flex-1 truncate py-2">{formatAisle(aisle)}</span>

            <IconButton
              label={`${formatAisle(aisle)} ↑`}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp size={17} />
            </IconButton>

            <IconButton
              label={`${formatAisle(aisle)} ↓`}
              disabled={index === order.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown size={17} />
            </IconButton>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

import { Reorder, useDragControls } from 'motion/react'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { useCatalogService } from '../../container-context'
import { DEFAULT_AISLE_ORDER, type Aisle } from '../../../domain/model/aisle'
import { IconButton } from '../button'
import { formatAisle } from '../../format/aisle-label'
import { fr } from '../../i18n/fr'
import { useSubscribable } from '../../hooks/use-subscribable'
import { Sheet } from '../sheet'
import type { SettingsSheetProps } from './sheet-props'

/**
 * The order you walk your own shop (SPEC.md §8.6).
 *
 * Drag an aisle by its handle — Motion's reorder works with a finger, where
 * HTML drag events do not fire on touch. The arrows stay, for a screen reader
 * and for a one-step nudge. The order is kept locally while you move things and
 * saved when a drag ends, so the rows never jump under the finger.
 */
export function AisleOrderSheet(props: SettingsSheetProps) {
  const catalog = useCatalogService()
  const settings = useSubscribable(() => catalog.observeSettings(), [catalog])
  const saved = settings.data?.aisleOrder ?? DEFAULT_AISLE_ORDER

  const [order, setOrder] = useState<readonly Aisle[]>(saved)
  const savedKey = saved.join(',')

  useEffect(() => {
    setOrder(saved)
  }, [savedKey])

  const save = (next: readonly Aisle[]) => {
    if (next.join(',') !== savedKey) {
      void catalog.reorderAisles(next)
    }
  }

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
    setOrder(next)
    save(next)
  }

  return (
    <Sheet open={props.open} title={fr.settings.aisleOrder} onClose={props.onClose}>
      <p className="mb-3 text-sm text-ink-muted">{fr.settings.aisleOrderHint}</p>

      <Reorder.Group
        axis="y"
        values={[...order]}
        onReorder={(next: Aisle[]) => setOrder(next)}
        className="space-y-1"
      >
        {order.map((aisle, index) => (
          <AisleRow
            key={aisle}
            aisle={aisle}
            isFirst={index === 0}
            isLast={index === order.length - 1}
            onUp={() => move(index, index - 1)}
            onDown={() => move(index, index + 1)}
            onDrop={() => save(order)}
          />
        ))}
      </Reorder.Group>
    </Sheet>
  )
}

function AisleRow(props: {
  aisle: Aisle
  isFirst: boolean
  isLast: boolean
  onUp: () => void
  onDown: () => void
  onDrop: () => void
}) {
  const controls = useDragControls()
  const label = formatAisle(props.aisle)

  return (
    <Reorder.Item
      value={props.aisle}
      dragListener={false}
      dragControls={controls}
      onDragEnd={props.onDrop}
      className="flex items-center gap-1 rounded-2xl border border-line bg-surface-raised px-1"
    >
      <span
        aria-hidden
        className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-ink-faint active:cursor-grabbing"
        onPointerDown={(event) => controls.start(event)}
      >
        <GripVertical size={18} />
      </span>

      <span className="flex-1 truncate py-2">{label}</span>

      <IconButton label={`${label} ↑`} disabled={props.isFirst} onClick={props.onUp}>
        <ArrowUp size={17} />
      </IconButton>

      <IconButton label={`${label} ↓`} disabled={props.isLast} onClick={props.onDown}>
        <ArrowDown size={17} />
      </IconButton>
    </Reorder.Item>
  )
}

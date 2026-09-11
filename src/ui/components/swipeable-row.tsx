import { useRef, useState, type ReactNode } from 'react'

/**
 * Horizontal swipe to delete, with the row following the finger. Touch only:
 * the action it triggers is always available another way, so nothing is lost
 * on a device without a touchscreen.
 */

const THRESHOLD_PX = 96

export function SwipeableRow(props: { onSwipedAway: () => void; children: ReactNode }) {
  const startX = useRef<number | null>(null)
  const [offset, setOffset] = useState(0)

  return (
    <div className="relative overflow-hidden">
      <div
        className="absolute inset-y-0 right-4 flex items-center text-sm text-danger"
        aria-hidden
        style={{ opacity: Math.min(Math.abs(offset) / THRESHOLD_PX, 1) }}
      >
        🗑
      </div>
      <div
        style={{
          transform: `translateX(${offset}px)`,
          transition: offset === 0 ? 'transform .15s' : undefined,
        }}
        onTouchStart={(event) => {
          startX.current = event.touches[0]?.clientX ?? null
        }}
        onTouchMove={(event) => {
          if (startX.current === null) return
          const current = event.touches[0]?.clientX ?? startX.current
          setOffset(current - startX.current)
        }}
        onTouchEnd={() => {
          if (Math.abs(offset) >= THRESHOLD_PX) props.onSwipedAway()
          startX.current = null
          setOffset(0)
        }}
      >
        {props.children}
      </div>
    </div>
  )
}
